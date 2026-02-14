/**
 * Integration tests for UPS client
 * Uses stubbed HTTP responses based on UPS API documentation
 */
import { createUPSClient, getRates } from './client';
import { createMockHttpClient } from '../../http/client';
import type { RateRequest } from '../../domain/types';
import type { UPSRateResponse } from './types';
import { ErrorCode, isCarrierError } from '../../domain/errors';

const BASE_CONFIG = {
  apiBaseUrl: 'https://onlinetools.ups.com/api',
  authBaseUrl: 'https://onlinetools.ups.com/security/v1',
  timeout: 5000,
};

const SAMPLE_RATE_REQUEST: RateRequest = {
  currency: 'USD',
  origin: {
    streetAddress: '123 Main St',
    city: 'San Francisco',
    stateProvince: 'CA',
    postalCode: '94105',
    countryCode: 'US',
    residential: false,
  },
  destination: {
    streetAddress: '456 Oak Ave',
    city: 'New York',
    stateProvince: 'NY',
    postalCode: '10013',
    countryCode: 'US',
    residential: true,
  },
  packages: [
    {
      weight: { value: 5, unit: 'LBS' },
      dimensions: { length: 12, width: 8, height: 6, unit: 'IN' },
    },
  ],
};

const STUB_RATE_RESPONSE: UPSRateResponse = {
  RateResponse: {
    Response: { ResponseStatus: { Code: '1', Description: 'Success' } },
    RatedShipment: [
      {
        Service: { Code: '03', Description: 'Ground' },
        TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '18.50' },
        GuaranteedDelivery: { BusinessDaysInTransit: '5' },
        TransportationCharges: { CurrencyCode: 'USD', MonetaryValue: '15.00' },
      },
    ],
  },
};

describe('UPS Client Integration', () => {
  describe('Request payload building', () => {
    it('sends correctly formatted request to rating API', async () => {
      let capturedRequest: any;
      const mockClient = createMockHttpClient(
        { baseURL: BASE_CONFIG.apiBaseUrl, timeout: 5000 },
        STUB_RATE_RESPONSE
      );
      mockClient.interceptors.request.use((config) => {
        capturedRequest = config;
        return config;
      });

      const client = createUPSClient({
        ...BASE_CONFIG,
        clientId: 'demo',
        clientSecret: 'demo',
        httpClient: mockClient,
      });

      await getRates(client, SAMPLE_RATE_REQUEST);

      expect(capturedRequest).toBeDefined();
      expect(capturedRequest.url).toContain('/rating/v1/rate');
      expect(capturedRequest.method).toBe('post');
      expect(capturedRequest.data).toBeDefined();
      const body = typeof capturedRequest.data === 'string' ? JSON.parse(capturedRequest.data) : capturedRequest.data;
      expect(body.RateRequest.Shipment.Shipper.Address.City).toBe('San Francisco');
      expect(body.RateRequest.Shipment.ShipTo.Address.City).toBe('New York');
      expect(body.RateRequest.Shipment.Package[0].PackageWeight.Weight).toBe('5');
    });
  });

  describe('Response parsing and normalization', () => {
    it('parses successful response into domain format', async () => {
      const client = createUPSClient({
        ...BASE_CONFIG,
        clientId: 'demo',
        clientSecret: 'demo',
        httpClient: createMockHttpClient(
          { baseURL: BASE_CONFIG.apiBaseUrl, timeout: 5000 },
          STUB_RATE_RESPONSE
        ),
      });

      const { response } = await getRates(client, SAMPLE_RATE_REQUEST);

      expect(response.rates).toHaveLength(1);
      expect(response.rates[0]).toMatchObject({
        carrier: 'UPS',
        service: 'Ground',
        serviceLevel: 'GROUND',
        totalCharge: 18.5,
        currency: 'USD',
        transitDays: 5,
      });
      expect(response.rates[0].breakdown?.baseCharge).toBe(15);
    });
  });

  describe('Auth token lifecycle', () => {
    it('acquires token and includes in request (demo mode short-circuits auth)', async () => {
      const client = createUPSClient({
        ...BASE_CONFIG,
        clientId: 'demo',
        clientSecret: 'demo',
        httpClient: createMockHttpClient(
          { baseURL: BASE_CONFIG.apiBaseUrl, timeout: 5000 },
          STUB_RATE_RESPONSE
        ),
      });

      const { response, newState } = await getRates(client, SAMPLE_RATE_REQUEST);

      expect(response.rates.length).toBeGreaterThan(0);
      expect(newState.authState.cache).toBeDefined();
      expect(newState.authState.cache?.accessToken).toBe('demo-access-token');
    });

    it('reuses token across multiple requests', async () => {
      const mockClient = createMockHttpClient(
        { baseURL: BASE_CONFIG.apiBaseUrl, timeout: 5000 },
        STUB_RATE_RESPONSE
      );

      const client = createUPSClient({
        ...BASE_CONFIG,
        clientId: 'demo',
        clientSecret: 'demo',
        httpClient: mockClient,
      });

      const { newState: state1 } = await getRates(client, SAMPLE_RATE_REQUEST);
      const { newState: state2 } = await getRates({ ...client, authState: state1.authState }, SAMPLE_RATE_REQUEST);

      expect(state1.authState.cache).toEqual(state2.authState.cache);
    });
  });

  describe('Error handling', () => {
    it('handles 401 auth error', async () => {
      const mockClient = {
        post: jest.fn().mockRejectedValue(
          Object.assign(new Error('Unauthorized'), {
            isAxiosError: true,
            response: { status: 401, data: null },
            config: {},
          })
        ),
        interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
      } as any;

      const client = createUPSClient({
        ...BASE_CONFIG,
        clientId: 'demo',
        clientSecret: 'demo',
        httpClient: mockClient,
      });

      await expect(getRates(client, SAMPLE_RATE_REQUEST)).rejects.toMatchObject({
        code: ErrorCode.API_ERROR,
        carrier: 'UPS',
        httpStatus: 401,
      });
    });

    it('handles 400 API error with UPS error format', async () => {
      const upsErrorResponse = {
        response: {
          errors: [{ code: '120105', message: 'Invalid postal code' }],
        },
      };

      const mockClient = {
        post: jest.fn().mockRejectedValue(
          Object.assign(new Error('Bad Request'), {
            isAxiosError: true,
            response: { status: 400, data: upsErrorResponse },
            config: {},
          })
        ),
        interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
      } as any;

      const client = createUPSClient({
        ...BASE_CONFIG,
        clientId: 'demo',
        clientSecret: 'demo',
        httpClient: mockClient,
      });

      const error = await getRates(client, SAMPLE_RATE_REQUEST).catch((e) => e);

      expect(isCarrierError(error)).toBe(true);
      expect(error.code).toBe(ErrorCode.API_ERROR);
      expect(error.message).toContain('120105');
      expect(error.message).toContain('Invalid postal code');
    });

    it('handles 429 rate limit', async () => {
      const mockClient = {
        post: jest.fn().mockRejectedValue(
          Object.assign(new Error('Too Many Requests'), {
            isAxiosError: true,
            response: {
              status: 429,
              headers: { 'retry-after': '60' },
              data: null,
            },
            config: {},
          })
        ),
        interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
      } as any;

      const client = createUPSClient({
        ...BASE_CONFIG,
        clientId: 'demo',
        clientSecret: 'demo',
        httpClient: mockClient,
      });

      const error = await getRates(client, SAMPLE_RATE_REQUEST).catch((e) => e);

      expect(isCarrierError(error)).toBe(true);
      expect(error.code).toBe(ErrorCode.RATE_LIMIT_EXCEEDED);
    });

    it('handles 500 server error', async () => {
      const mockClient = {
        post: jest.fn().mockRejectedValue(
          Object.assign(new Error('Internal Server Error'), {
            isAxiosError: true,
            response: { status: 500, data: null },
            config: {},
          })
        ),
        interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
      } as any;

      const client = createUPSClient({
        ...BASE_CONFIG,
        clientId: 'demo',
        clientSecret: 'demo',
        httpClient: mockClient,
      });

      const error = await getRates(client, SAMPLE_RATE_REQUEST).catch((e) => e);

      expect(isCarrierError(error)).toBe(true);
      expect(error.code).toBe(ErrorCode.API_ERROR);
      expect(error.httpStatus).toBe(500);
    });

    it('handles malformed response structure', async () => {
      const mockClient = {
        post: jest.fn().mockResolvedValue({
          data: { invalid: 'structure', no: 'RateResponse' },
          status: 200,
        }),
        interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
      } as any;

      const client = createUPSClient({
        ...BASE_CONFIG,
        clientId: 'demo',
        clientSecret: 'demo',
        httpClient: mockClient,
      });

      const result = await getRates(client, SAMPLE_RATE_REQUEST).catch((e) => e);
      expect(result).not.toHaveProperty('response');
      expect(isCarrierError(result) || result instanceof Error).toBe(true);
    });

    it('handles network timeout', async () => {
      const mockClient = {
        post: jest.fn().mockRejectedValue(
          Object.assign(new Error('timeout of 5000ms exceeded'), {
            isAxiosError: true,
            code: 'ECONNABORTED',
            response: undefined,
            config: {},
          })
        ),
        interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
      } as any;

      const client = createUPSClient({
        ...BASE_CONFIG,
        clientId: 'demo',
        clientSecret: 'demo',
        httpClient: mockClient,
      });

      const error = await getRates(client, SAMPLE_RATE_REQUEST).catch((e) => e);

      expect(isCarrierError(error)).toBe(true);
      expect(error.code).toBe(ErrorCode.NETWORK_ERROR);
    });
  });
});
