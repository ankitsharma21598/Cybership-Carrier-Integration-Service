import {
  createCarrierService,
  getRates,
  getRatesFromAllCarriers,
  getAvailableCarriers,
  hasCarrier,
  isCarrierEnabled,
} from './service';
import type { CarrierConfig } from '../domain/types';
import { ErrorCode } from '../domain/errors';

const DEMO_CARRIER_CONFIG: CarrierConfig = {
  name: 'UPS',
  enabled: true,
  credentials: { clientId: 'demo', clientSecret: 'demo' },
  endpoints: {
    baseUrl: 'https://onlinetools.ups.com/api',
    authUrl: 'https://onlinetools.ups.com/security/v1',
  },
  timeout: 5000,
};

const VALID_RATE_REQUEST = {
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
      weight: { value: 5, unit: 'LBS' as const },
      dimensions: { length: 12, width: 8, height: 6, unit: 'IN' as const },
    },
  ],
};

describe('Carrier Service', () => {
  describe('createCarrierService', () => {
    it('creates service with enabled carriers', () => {
      const service = createCarrierService([DEMO_CARRIER_CONFIG]);
      expect(getAvailableCarriers(service)).toEqual(['UPS']);
      expect(hasCarrier(service, 'UPS')).toBe(true);
      expect(isCarrierEnabled(service, 'UPS')).toBe(true);
    });

    it('skips disabled carriers', () => {
      const service = createCarrierService([
        { ...DEMO_CARRIER_CONFIG, enabled: false },
      ]);
      expect(getAvailableCarriers(service)).toEqual([]);
    });
  });

  describe('getRates', () => {
    it('returns rates from UPS (demo mode)', async () => {
      const service = createCarrierService([DEMO_CARRIER_CONFIG]);

      const { response, newService } = await getRates(service, 'UPS', VALID_RATE_REQUEST);

      expect(response.rates.length).toBeGreaterThan(0);
      expect(response.rates[0]).toMatchObject({
        carrier: 'UPS',
        totalCharge: expect.any(Number),
        currency: 'USD',
      });
      expect(newService.carriers.size).toBe(1);
    });

    it('validates request and throws on invalid input', async () => {
      const service = createCarrierService([DEMO_CARRIER_CONFIG]);

      await expect(
        getRates(service, 'UPS', { ...VALID_RATE_REQUEST, packages: [] })
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
      });
    });

    it('throws CARRIER_NOT_SUPPORTED for unknown carrier', async () => {
      const service = createCarrierService([DEMO_CARRIER_CONFIG]);

      await expect(
        getRates(service, 'FEDEX', VALID_RATE_REQUEST)
      ).rejects.toMatchObject({
        code: ErrorCode.CARRIER_NOT_SUPPORTED,
        context: expect.objectContaining({ availableCarriers: ['UPS'] }),
      });
    });

    it('returns updated service state for subsequent calls', async () => {
      const service = createCarrierService([DEMO_CARRIER_CONFIG]);

      const { newService: service2 } = await getRates(service, 'UPS', VALID_RATE_REQUEST);
      const { response } = await getRates(service2, 'UPS', VALID_RATE_REQUEST);

      expect(response.rates.length).toBeGreaterThan(0);
    });
  });

  describe('getRatesFromAllCarriers', () => {
    it('returns rates from all enabled carriers', async () => {
      const service = createCarrierService([DEMO_CARRIER_CONFIG]);

      const { results } = await getRatesFromAllCarriers(
        service,
        VALID_RATE_REQUEST
      );

      expect(results.has('UPS')).toBe(true);
      expect(results.get('UPS')!.rates.length).toBeGreaterThan(0);
    });
  });
});
