import { validateRateRequest, validateAddress, validatePackage } from './types';

describe('Domain Validation', () => {
  const validAddress = {
    streetAddress: '123 Main St',
    city: 'San Francisco',
    stateProvince: 'CA',
    postalCode: '94105',
    countryCode: 'US',
    residential: false,
  };

  const validPackage = {
    weight: { value: 5, unit: 'LBS' as const },
    dimensions: { length: 12, width: 8, height: 6, unit: 'IN' as const },
  };

  const validRateRequest = {
    origin: validAddress,
    destination: { ...validAddress, streetAddress: '456 Oak Ave', postalCode: '10001' },
    packages: [validPackage],
    currency: 'USD',
  };

  describe('validateRateRequest', () => {
    it('accepts valid rate request', () => {
      const result = validateRateRequest(validRateRequest);
      expect(result).toMatchObject(validRateRequest);
      expect(result.packages).toHaveLength(1);
    });

    it('accepts request with optional serviceLevel', () => {
      const result = validateRateRequest({
        ...validRateRequest,
        serviceLevel: 'GROUND',
      });
      expect(result.serviceLevel).toBe('GROUND');
    });

    it('rejects missing origin', () => {
      expect(() =>
        validateRateRequest({ ...validRateRequest, origin: undefined as any })
      ).toThrow();
    });

    it('rejects invalid address (missing city)', () => {
      expect(() =>
        validateRateRequest({
          ...validRateRequest,
          origin: { ...validAddress, city: '' },
        })
      ).toThrow();
    });

    it('rejects invalid state (not 2 chars)', () => {
      expect(() =>
        validateRateRequest({
          ...validRateRequest,
          origin: { ...validAddress, stateProvince: 'California' },
        })
      ).toThrow();
    });

    it('rejects empty packages array', () => {
      expect(() =>
        validateRateRequest({ ...validRateRequest, packages: [] })
      ).toThrow();
    });

    it('rejects invalid package weight', () => {
      expect(() =>
        validateRateRequest({
          ...validRateRequest,
          packages: [{ ...validPackage, weight: { value: -1, unit: 'LBS' } }],
        })
      ).toThrow();
    });
  });

  describe('validateAddress', () => {
    it('accepts valid address', () => {
      expect(validateAddress(validAddress)).toEqual(validAddress);
    });

    it('rejects invalid countryCode length', () => {
      expect(() =>
        validateAddress({ ...validAddress, countryCode: 'USA' })
      ).toThrow();
    });
  });

  describe('validatePackage', () => {
    it('accepts valid package', () => {
      expect(validatePackage(validPackage)).toMatchObject(validPackage);
    });
  });
});
