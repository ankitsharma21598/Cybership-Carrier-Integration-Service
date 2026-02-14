import { config as dotenvConfig } from 'dotenv';
import { CarrierConfig } from './domain/types';
import { createError, ErrorCode } from './domain/errors';

/**
 * Configuration - Pure Functions
 * Load and validate configuration from environment variables
 */

// Load environment variables
dotenvConfig();

export type AppConfig = {
  carriers: {
    ups: CarrierConfig;
    // Future carriers
    // fedex?: CarrierConfig;
    // usps?: CarrierConfig;
  };
  http: {
    timeout: number;
    maxRetries: number;
  };
  logging: {
    level: string;
  };
};

// ==================== Configuration Loading ====================

export const loadConfig = (): AppConfig => {
  return {
    carriers: {
      ups: loadUPSConfig(),
    },
    http: {
      timeout: parseInt(process.env.HTTP_TIMEOUT_MS || '30000', 10),
      maxRetries: parseInt(process.env.HTTP_MAX_RETRIES || '3', 10),
    },
    logging: {
      level: process.env.LOG_LEVEL || 'info',
    },
  };
};

const loadUPSConfig = (): CarrierConfig => {
  const useDemoMode = process.env.USE_DEMO_MODE === 'true';

  if (useDemoMode) {
    return {
      name: 'UPS',
      enabled: true,
      credentials: {
        clientId: 'demo',
        clientSecret: 'demo',
      },
      endpoints: {
        baseUrl: 'https://onlinetools.ups.com/api',
        authUrl: 'https://onlinetools.ups.com/security/v1',
      },
      timeout: parseInt(process.env.HTTP_TIMEOUT_MS || '30000', 10),
      maxRetries: parseInt(process.env.HTTP_MAX_RETRIES || '3', 10),
    };
  }

  const clientId = process.env.UPS_CLIENT_ID;
  const clientSecret = process.env.UPS_CLIENT_SECRET;
  const apiBaseUrl = process.env.UPS_API_BASE_URL;
  const authBaseUrl = process.env.UPS_AUTH_BASE_URL;

  const enabled = !!(clientId && clientSecret && apiBaseUrl && authBaseUrl);

  if (!enabled) {
    console.warn(
      'UPS carrier is not configured. Set USE_DEMO_MODE=true for demo (no API key), or set ' +
      'UPS_CLIENT_ID, UPS_CLIENT_SECRET, UPS_API_BASE_URL, and UPS_AUTH_BASE_URL.'
    );
  }

  return {
    name: 'UPS',
    enabled,
    credentials: {
      clientId: clientId || '',
      clientSecret: clientSecret || '',
    },
    endpoints: {
      baseUrl: apiBaseUrl || 'https://onlinetools.ups.com/api',
      authUrl: authBaseUrl || 'https://onlinetools.ups.com/security/v1',
    },
    timeout: parseInt(process.env.HTTP_TIMEOUT_MS || '30000', 10),
    maxRetries: parseInt(process.env.HTTP_MAX_RETRIES || '3', 10),
  };
};

// ==================== Configuration Validation ====================

export const validateConfig = (config: AppConfig): void => {
  const errors: string[] = [];

  // Check if at least one carrier is configured
  const enabledCarriers = Object.entries(config.carriers)
    .filter(([_, carrierConfig]) => carrierConfig.enabled)
    .map(([name]) => name);

  if (enabledCarriers.length === 0) {
    errors.push('No carriers are configured. At least one carrier must be enabled.');
  }

  // Validate each enabled carrier
  Object.entries(config.carriers).forEach(([name, carrierConfig]) => {
    if (!carrierConfig.enabled) {
      return;
    }

    if (!carrierConfig.credentials.clientId) {
      errors.push(`${name.toUpperCase()}: Missing client ID`);
    }

    if (!carrierConfig.credentials.clientSecret) {
      errors.push(`${name.toUpperCase()}: Missing client secret`);
    }

    if (!carrierConfig.endpoints.baseUrl) {
      errors.push(`${name.toUpperCase()}: Missing API base URL`);
    }

    if (!carrierConfig.endpoints.authUrl) {
      errors.push(`${name.toUpperCase()}: Missing auth URL`);
    }
  });

  if (errors.length > 0) {
    throw createError(
      ErrorCode.CONFIGURATION_ERROR,
      'Configuration validation failed',
      { context: { errors } }
    );
  }
};

// ==================== Helpers ====================

export const getEnabledCarriers = (config: AppConfig): CarrierConfig[] => {
  return Object.values(config.carriers).filter(c => c.enabled);
};

export const isCarrierConfigured = (config: AppConfig, carrierName: string): boolean => {
  const carriers = config.carriers as Record<string, CarrierConfig>;
  const carrier = carriers[carrierName.toLowerCase()];
  return carrier?.enabled || false;
};