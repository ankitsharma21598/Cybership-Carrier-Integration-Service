import axios from 'axios';
import { TokenCache, UPSTokenResponse, UPSTokenResponseSchema } from './types';
import { createAuthError } from '../../domain/errors';

/**
 * UPS Authentication - Pure Functions
 * Token acquisition and management without classes
 */

export type AuthConfig = {
  clientId: string;
  clientSecret: string;
  authBaseUrl: string;
  timeout?: number;
};

export type AuthState = {
  cache: TokenCache | null;
  pendingRefresh: Promise<string> | null;
};

// ==================== Token Cache Functions ====================

export const isTokenValid = (cache: TokenCache | null): boolean => {
  if (!cache) {
    return false;
  }

  const now = new Date();
  const bufferMs = 60 * 1000; // 60 second buffer
  const expiresWithBuffer = new Date(cache.expiresAt.getTime() - bufferMs);

  return now < expiresWithBuffer;
};

export const createTokenCache = (tokenData: UPSTokenResponse): TokenCache => {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + tokenData.expires_in * 1000);

  return {
    accessToken: tokenData.access_token,
    expiresAt,
  };
};

// ==================== Token Acquisition ====================

export const fetchAccessToken = async (
  config: AuthConfig
): Promise<UPSTokenResponse> => {
  // Demo mode: return mock token without making HTTP call
  if (config.clientId === 'demo' && config.clientSecret === 'demo') {
    return {
      access_token: 'demo-access-token',
      token_type: 'Bearer',
      expires_in: 3600,
    };
  }

  try {
    const credentials = Buffer.from(
      `${config.clientId}:${config.clientSecret}`
    ).toString('base64');

    const httpClient = axios.create({
      timeout: config.timeout || 10000,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });

    const response = await httpClient.post(
      `${config.authBaseUrl}/oauth/token`,
      'grant_type=client_credentials',
      {
        headers: {
          'Authorization': `Basic ${credentials}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );

    return UPSTokenResponseSchema.parse(response.data);
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const message = error.response?.data?.error_description 
        || error.response?.data?.message 
        || error.message;

      if (status === 401 || status === 403) {
        throw createAuthError(
          `UPS authentication failed: ${message}`,
          'UPS',
          error
        );
      }

      throw createAuthError(
        `Failed to obtain UPS access token: ${message}`,
        'UPS',
        error
      );
    }

    throw createAuthError(
      'Unexpected error during UPS authentication',
      'UPS',
      error
    );
  }
};

// ==================== Token Management ====================

export const getAccessToken = async (
  config: AuthConfig,
  state: AuthState
): Promise<{ token: string; newState: AuthState }> => {
  // Return cached token if still valid
  if (isTokenValid(state.cache)) {
    return {
      token: state.cache!.accessToken,
      newState: state,
    };
  }

  // If a refresh is already in progress, wait for it
  if (state.pendingRefresh) {
    const token = await state.pendingRefresh;
    return {
      token,
      newState: state,
    };
  }

  // Start new token refresh
  const refreshPromise = fetchNewToken(config, state);
  state.pendingRefresh = refreshPromise;

  try {
    const token = await refreshPromise;
    return {
      token,
      newState: {
        ...state,
        pendingRefresh: null,
      },
    };
  } catch (error) {
    throw error;
  }
};

const fetchNewToken = async (
  config: AuthConfig,
  state: AuthState
): Promise<string> => {
  const tokenData = await fetchAccessToken(config);
  const cache = createTokenCache(tokenData);
  
  // Update state is handled by caller
  state.cache = cache;
  
  return tokenData.access_token;
};

// ==================== State Initialization ====================

export const createAuthState = (): AuthState => {
  return {
    cache: null,
    pendingRefresh: null,
  };
};

// ==================== Utility Functions ====================

export const clearTokenCache = (state: AuthState): AuthState => {
  return {
    ...state,
    cache: null,
  };
};

export const setTokenForTesting = (
  state: AuthState,
  token: string,
  expiresInSeconds: number
): AuthState => {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + expiresInSeconds * 1000);
  
  return {
    ...state,
    cache: {
      accessToken: token,
      expiresAt,
    },
  };
};