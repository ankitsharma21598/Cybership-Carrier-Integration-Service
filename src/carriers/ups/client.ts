import axios from 'axios';
import { RateRequest, RateResponse } from '../../domain/types';
import { CarrierError, createAPIError } from '../../domain/errors';
import {
  createHttpClient,
  createMockHttpClient,
  handleHttpError,
  HttpClient,
} from '../../http/client';
import {
  AuthConfig,
  AuthState,
  getAccessToken,
  createAuthState,
} from './auth';
import {
  mapRateRequestToUPS,
  mapUPSResponseToRateResponse,
} from './mapper';
import {
  UPSRateResponse,
  UPSRateResponseSchema,
  UPSErrorResponseSchema,
} from './types';

/**
 * UPS Client - Pure Functions
 * No classes, just functions that take dependencies as parameters
 */

export type UPSConfig = {
  clientId: string;
  clientSecret: string;
  apiBaseUrl: string;
  authBaseUrl: string;
  timeout?: number;
  /** Optional: inject for testing - when provided, used instead of creating HTTP client */
  httpClient?: HttpClient;
};

export type UPSClientState = {
  httpClient: HttpClient;
  authState: AuthState;
  config: UPSConfig;
};

// ==================== Demo Mode Stub ====================

const DEMO_RATE_RESPONSE: UPSRateResponse = {
  RateResponse: {
    Response: {
      ResponseStatus: { Code: '1', Description: 'Success' },
    },
    RatedShipment: [
      {
        Service: { Code: '03', Description: 'Ground' },
        TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '15.42' },
        GuaranteedDelivery: { BusinessDaysInTransit: '5' },
        TimeInTransit: {
          ServiceSummary: {
            EstimatedArrival: {
              Arrival: { Date: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10) },
            },
            Service: { Description: 'Ground' },
          },
        },
        TransportationCharges: { CurrencyCode: 'USD', MonetaryValue: '12.85' },
        ServiceOptionsCharges: { CurrencyCode: 'USD', MonetaryValue: '2.57' },
      },
      {
        Service: { Code: '07', Description: 'Express' },
        TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '42.18' },
        GuaranteedDelivery: { BusinessDaysInTransit: '1' },
        TimeInTransit: {
          ServiceSummary: {
            EstimatedArrival: {
              Arrival: { Date: new Date(Date.now() + 86400000).toISOString().slice(0, 10) },
            },
            Service: { Description: 'Express' },
          },
        },
        TransportationCharges: { CurrencyCode: 'USD', MonetaryValue: '38.50' },
        ServiceOptionsCharges: { CurrencyCode: 'USD', MonetaryValue: '3.68' },
      },
      {
        Service: { Code: '02', Description: 'Second Day Air' },
        TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '28.95' },
        GuaranteedDelivery: { BusinessDaysInTransit: '2' },
        TimeInTransit: {
          ServiceSummary: {
            EstimatedArrival: {
              Arrival: { Date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10) },
            },
            Service: { Description: 'Second Day Air' },
          },
        },
        TransportationCharges: { CurrencyCode: 'USD', MonetaryValue: '25.20' },
        ServiceOptionsCharges: { CurrencyCode: 'USD', MonetaryValue: '3.75' },
      },
    ],
  },
};

// ==================== Client State Management ====================

export const createUPSClient = (config: UPSConfig): UPSClientState => {
  const baseConfig = {
    baseURL: config.apiBaseUrl,
    timeout: config.timeout || 30000,
  };

  const httpClient =
    config.httpClient ??
    (config.clientId === 'demo' && config.clientSecret === 'demo'
      ? createMockHttpClient(baseConfig, DEMO_RATE_RESPONSE)
      : createHttpClient(baseConfig));

  if (config.clientId !== 'demo' && !config.httpClient) {
    setupAuthRetryInterceptor(httpClient, config);
  }

  return {
    httpClient,
    authState: createAuthState(),
    config,
  };
};

// ==================== Rate Request ====================

export const getRates = async (
  client: UPSClientState,
  request: RateRequest
): Promise<{ response: RateResponse; newState: UPSClientState }> => {
  // Convert to UPS format
  const upsRequest = mapRateRequestToUPS(request);

  // Make the API call
  const { upsResponse, newState } = await callRatingAPI(client, upsRequest);

  // Convert back to domain format
  const response = mapUPSResponseToRateResponse(upsResponse);

  return {
    response,
    newState,
  };
};

// ==================== API Call ====================

const callRatingAPI = async (
  client: UPSClientState,
  request: any
): Promise<{ upsResponse: UPSRateResponse; newState: UPSClientState }> => {
  try {
    // Get valid access token
    const authConfig: AuthConfig = {
      clientId: client.config.clientId,
      clientSecret: client.config.clientSecret,
      authBaseUrl: client.config.authBaseUrl,
      timeout: client.config.timeout,
    };

    const { token, newState: newAuthState } = await getAccessToken(
      authConfig,
      client.authState
    );

    // Make the request
    const response = await client.httpClient.post(
      '/rating/v1/rate',
      request,
      {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        params: {
          additionalinfo: 'timeintransit',
        },
      }
    );

    // Validate and parse response
    const upsResponse = UPSRateResponseSchema.parse(response.data);

    return {
      upsResponse,
      newState: {
        ...client,
        authState: newAuthState,
      },
    };
  } catch (error) {
    throw handleUPSError(error);
  }
};

// ==================== Error Handling ====================

const handleUPSError = (error: unknown): CarrierError => {
  if (!axios.isAxiosError(error)) {
    return handleHttpError(error, 'UPS');
  }

  const axiosError = error;
  const status = axiosError.response?.status;
  const responseData = axiosError.response?.data;

  // Try to parse UPS error response
  if (status && responseData) {
    try {
      const upsError = UPSErrorResponseSchema.parse(responseData);
      const errorMessage = upsError.response.errors
        .map(e => `${e.code}: ${e.message}`)
        .join('; ');

      return createAPIError(
        `UPS API error: ${errorMessage}`,
        'UPS',
        status,
        error
      );
    } catch {
      // Fall through to generic handling
    }
  }

  return handleHttpError(error, 'UPS');
};

// ==================== Auth Retry Interceptor ====================

const setupAuthRetryInterceptor = (
  httpClient: HttpClient,
  config: UPSConfig
): void => {
  let isRetrying = false;

  httpClient.interceptors.response.use(
    response => response,
    async error => {
      const originalRequest = error.config;

      // If we get a 401 and haven't retried yet, refresh token and retry
      if (error.response?.status === 401 && !isRetrying && !originalRequest._retry) {
        isRetrying = true;
        originalRequest._retry = true;

        try {
          // Note: In a pure functional approach, we'd need to pass state explicitly
          // For the interceptor, we accept this small impurity for convenience
          const authConfig: AuthConfig = {
            clientId: config.clientId,
            clientSecret: config.clientSecret,
            authBaseUrl: config.authBaseUrl,
            timeout: config.timeout,
          };

          const authState = createAuthState();
          const { token } = await getAccessToken(authConfig, authState);

          // Update the failed request with new token
          originalRequest.headers['Authorization'] = `Bearer ${token}`;

          // Retry the request
          return httpClient(originalRequest);
        } catch (refreshError) {
          throw refreshError;
        } finally {
          isRetrying = false;
        }
      }

      return Promise.reject(error);
    }
  );
};