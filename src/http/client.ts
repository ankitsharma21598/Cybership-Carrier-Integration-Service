import axios, {
  AxiosInstance,
  AxiosError,
  AxiosRequestConfig,
  InternalAxiosRequestConfig,
} from 'axios';
import {
  createNetworkError,
  createRateLimitError,
  createAPIError,
  CarrierError,
} from '../domain/errors';

/**
 * HTTP Client - Functional Layer
 * Pure functions for HTTP operations
 */

export type HttpClient = AxiosInstance;

export type HttpConfig = {
  baseURL: string;
  timeout?: number;
  headers?: Record<string, string>;
};

export type HttpResponse<T = any> = {
  data: T;
  status: number;
  headers: Record<string, string>;
};

// ==================== HTTP Client Factory ====================

export const createHttpClient = (config: HttpConfig): HttpClient => {
  return axios.create({
    baseURL: config.baseURL,
    timeout: config.timeout || 30000,
    headers: {
      'Content-Type': 'application/json',
      ...config.headers,
    },
  });
};

export const createMockHttpClient = (
  config: HttpConfig,
  stubResponse: unknown
): HttpClient => {
  const client = axios.create({
    baseURL: config.baseURL,
    timeout: config.timeout || 30000,
    headers: {
      'Content-Type': 'application/json',
      ...config.headers,
    },
    adapter: (req) => {
      return Promise.resolve({
        data: stubResponse,
        status: 200,
        statusText: 'OK',
        headers: {},
        config: req,
      });
    },
  });
  return client;
};

// ==================== HTTP Request Functions ====================

export const httpGet = async <T = any>(
  client: HttpClient,
  url: string,
  config?: AxiosRequestConfig
): Promise<HttpResponse<T>> => {
  const response = await client.get<T>(url, config);
  return {
    data: response.data,
    status: response.status,
    headers: response.headers as Record<string, string>,
  };
};

export const httpPost = async <T = any>(
  client: HttpClient,
  url: string,
  data?: any,
  config?: AxiosRequestConfig
): Promise<HttpResponse<T>> => {
  const response = await client.post<T>(url, data, config);
  return {
    data: response.data,
    status: response.status,
    headers: response.headers as Record<string, string>,
  };
};

// ==================== Error Handling ====================

export const handleHttpError = (error: unknown, carrier: string): CarrierError => {
  if (!axios.isAxiosError(error)) {
    return createNetworkError('An unexpected error occurred', carrier, error);
  }

  const axiosError = error as AxiosError;

  // Timeout errors
  if (axiosError.code === 'ECONNABORTED' || axiosError.code === 'ETIMEDOUT') {
    return createNetworkError('Request timed out', carrier, error);
  }

  // No response (network error)
  if (!axiosError.response) {
    return createNetworkError('Network error - no response received', carrier, error);
  }

  const status = axiosError.response.status;

  // Rate limiting
  if (status === 429) {
    const retryAfter = axiosError.response.headers['retry-after'];
    return createRateLimitError(
      'Rate limit exceeded',
      carrier,
      retryAfter ? parseInt(retryAfter as string) : undefined
    );
  }

  // API error
  return createAPIError(
    `API returned status ${status}`,
    carrier,
    status,
    error
  );
};

// ==================== Request Interceptor Factory ====================

export type RequestInterceptor = (
  config: InternalAxiosRequestConfig
) =>
  | InternalAxiosRequestConfig
  | Promise<InternalAxiosRequestConfig>;

export type ResponseInterceptor = {
  onFulfilled?: (response: any) => any;
  onRejected?: (error: any) => any;
};

export const addRequestInterceptor = (
  client: HttpClient,
  interceptor: RequestInterceptor
): number => {
  return client.interceptors.request.use(interceptor);
};

export const addResponseInterceptor = (
  client: HttpClient,
  interceptor: ResponseInterceptor
): number => {
  return client.interceptors.response.use(
    interceptor.onFulfilled,
    interceptor.onRejected
  );
};

export const removeRequestInterceptor = (
  client: HttpClient,
  id: number
): void => {
  client.interceptors.request.eject(id);
};

export const removeResponseInterceptor = (
  client: HttpClient,
  id: number
): void => {
  client.interceptors.response.eject(id);
};