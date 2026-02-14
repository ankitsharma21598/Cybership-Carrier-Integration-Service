/**
 * Error Types - Pure Data Structures
 * No classes, just data types and factory functions
 */

export enum ErrorCode {
    // Authentication
    AUTH_FAILED = 'AUTH_FAILED',
    TOKEN_EXPIRED = 'TOKEN_EXPIRED',
    INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  
    // Validation
    VALIDATION_ERROR = 'VALIDATION_ERROR',
    INVALID_ADDRESS = 'INVALID_ADDRESS',
    INVALID_PACKAGE = 'INVALID_PACKAGE',
  
    // Network
    NETWORK_ERROR = 'NETWORK_ERROR',
    TIMEOUT = 'TIMEOUT',
    CONNECTION_REFUSED = 'CONNECTION_REFUSED',
  
    // API
    API_ERROR = 'API_ERROR',
    RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
    SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
    INVALID_RESPONSE = 'INVALID_RESPONSE',
  
    // Business logic
    NO_RATES_AVAILABLE = 'NO_RATES_AVAILABLE',
    CARRIER_NOT_SUPPORTED = 'CARRIER_NOT_SUPPORTED',
    OPERATION_NOT_SUPPORTED = 'OPERATION_NOT_SUPPORTED',
  
    // Generic
    UNKNOWN_ERROR = 'UNKNOWN_ERROR',
    CONFIGURATION_ERROR = 'CONFIGURATION_ERROR',
  }
  
  export type CarrierError = {
    code: ErrorCode;
    message: string;
    carrier?: string;
    httpStatus?: number;
    originalError?: unknown;
    context?: Record<string, unknown>;
    timestamp: Date;
  };
  
  // ==================== Error Factory Functions ====================
  
  export const createError = (
    code: ErrorCode,
    message: string,
    options?: {
      carrier?: string;
      httpStatus?: number;
      originalError?: unknown;
      context?: Record<string, unknown>;
    }
  ): CarrierError => {
    return {
      code,
      message,
      carrier: options?.carrier,
      httpStatus: options?.httpStatus,
      originalError: options?.originalError,
      context: options?.context,
      timestamp: new Date(),
    };
  };
  
  export const createAuthError = (
    message: string,
    carrier?: string,
    originalError?: unknown
  ): CarrierError => {
    return createError(ErrorCode.AUTH_FAILED, message, {
      carrier,
      originalError,
    });
  };
  
  export const createValidationError = (
    message: string,
    context?: Record<string, unknown>
  ): CarrierError => {
    return createError(ErrorCode.VALIDATION_ERROR, message, {
      context,
    });
  };
  
  export const createNetworkError = (
    message: string,
    carrier?: string,
    originalError?: unknown
  ): CarrierError => {
    return createError(ErrorCode.NETWORK_ERROR, message, {
      carrier,
      originalError,
    });
  };
  
  export const createRateLimitError = (
    message: string,
    carrier: string,
    retryAfter?: number
  ): CarrierError => {
    return createError(ErrorCode.RATE_LIMIT_EXCEEDED, message, {
      carrier,
      httpStatus: 429,
      context: { retryAfter },
    });
  };
  
  export const createAPIError = (
    message: string,
    carrier: string,
    httpStatus: number,
    originalError?: unknown
  ): CarrierError => {
    return createError(ErrorCode.API_ERROR, message, {
      carrier,
      httpStatus,
      originalError,
    });
  };
  
  export const createCarrierNotSupportedError = (
    carrier: string,
    availableCarriers: string[]
  ): CarrierError => {
    return createError(
      ErrorCode.CARRIER_NOT_SUPPORTED,
      `Carrier '${carrier}' is not supported or not configured`,
      {
        context: { availableCarriers },
      }
    );
  };
  
  // ==================== Error Utilities ====================
  
  export const isCarrierError = (error: unknown): error is CarrierError => {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      'message' in error &&
      'timestamp' in error
    );
  };
  
  export const formatError = (error: CarrierError): string => {
    const parts = [
      `[${error.code}]`,
      error.carrier ? `${error.carrier}:` : '',
      error.message,
    ];
  
    if (error.httpStatus) {
      parts.push(`(HTTP ${error.httpStatus})`);
    }
  
    return parts.filter(Boolean).join(' ');
  };
  
  export const errorToJSON = (error: CarrierError): Record<string, unknown> => {
    return {
      code: error.code,
      message: error.message,
      carrier: error.carrier,
      httpStatus: error.httpStatus,
      context: error.context,
      timestamp: error.timestamp.toISOString(),
    };
  };