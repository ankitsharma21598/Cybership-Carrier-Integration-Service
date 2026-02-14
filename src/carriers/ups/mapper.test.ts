import {
  mapRateRequestToUPS,
  mapUPSResponseToRateResponse,
  mapAddressToUPS,
  mapPackageToUPS,
} from './mapper';
import type { RateRequest, Address, Package } from '../../domain/types';
import type { UPSRateResponse } from './types';

describe('UPS Mapper', () => {
  const sampleAddress: Address = {
    streetAddress: '1234 Tech Way',
    city: 'San Francisco',
    stateProvince: 'CA',
    postalCode: '94105',
    countryCode: 'US',
    residential: false,
  };

  const samplePackage: Package = {
    weight: { value: 5, unit: 'LBS' },
    dimensions: { length: 12, width: 8, height: 6, unit: 'IN' },
  };

  const sampleRateRequest: RateRequest = {
    currency: 'USD',
    origin: sampleAddress,
    destination: { ...sampleAddress, streetAddress: '456 Broadway', city: 'New York', stateProvince: 'NY', postalCode: '10013', residential: true },
    packages: [samplePackage],
  };

  describe('mapAddressToUPS', () => {
    it('maps address with required fields', () => {
      const result = mapAddressToUPS(sampleAddress);
      expect(result).toEqual({
        AddressLine: ['1234 Tech Way'],
        City: 'San Francisco',
        StateProvinceCode: 'CA',
        PostalCode: '94105',
        CountryCode: 'US',
      });
    });

    it('adds ResidentialAddressIndicator for destination residential address', () => {
      const result = mapAddressToUPS(
        { ...sampleAddress, residential: true },
        true
      );
      expect(result.ResidentialAddressIndicator).toBe('');
    });
  });

  describe('mapPackageToUPS', () => {
    it('maps package with weight and dimensions', () => {
      const result = mapPackageToUPS(samplePackage);
      expect(result.PackageWeight).toEqual({
        UnitOfMeasurement: { Code: 'LBS' },
        Weight: '5',
      });
      expect(result.Dimensions).toEqual({
        UnitOfMeasurement: { Code: 'IN' },
        Length: '12',
        Width: '8',
        Height: '6',
      });
    });
  });

  describe('mapRateRequestToUPS', () => {
    it('builds correct UPS request structure', () => {
      const result = mapRateRequestToUPS(sampleRateRequest);

      expect(result.RateRequest.Shipment.Shipper.Address.City).toBe('San Francisco');
      expect(result.RateRequest.Shipment.ShipTo.Address.City).toBe('New York');
      expect(result.RateRequest.Shipment.ShipFrom.Address.City).toBe('San Francisco');
      expect(result.RateRequest.Shipment.Package).toHaveLength(1);
      expect(result.RateRequest.Shipment.Package[0].PackageWeight.Weight).toBe('5');
    });

    it('includes Service when serviceLevel is specified', () => {
      const result = mapRateRequestToUPS({
        ...sampleRateRequest,
        serviceLevel: 'GROUND',
      });
      expect(result.RateRequest.Shipment.Service).toEqual({
        Code: '03',
        Description: 'GROUND',
      });
    });

    it('omits Service when serviceLevel is not specified', () => {
      const result = mapRateRequestToUPS(sampleRateRequest);
      expect(result.RateRequest.Shipment.Service).toBeUndefined();
    });
  });

  describe('mapUPSResponseToRateResponse', () => {
    const sampleUPSResponse: UPSRateResponse = {
      RateResponse: {
        Response: { ResponseStatus: { Code: '1', Description: 'Success' } },
        RatedShipment: [
          {
            Service: { Code: '03', Description: 'Ground' },
            TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '15.42' },
            GuaranteedDelivery: { BusinessDaysInTransit: '5' },
            TransportationCharges: { CurrencyCode: 'USD', MonetaryValue: '12.85' },
          },
          {
            Service: { Code: '07', Description: 'Express' },
            TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '42.18' },
            GuaranteedDelivery: { BusinessDaysInTransit: '1' },
          },
        ],
      },
    };

    it('parses and normalizes UPS response to domain format', () => {
      const result = mapUPSResponseToRateResponse(sampleUPSResponse);

      expect(result.rates).toHaveLength(2);
      expect(result.rates[0]).toMatchObject({
        carrier: 'UPS',
        service: 'Ground',
        serviceLevel: 'GROUND',
        totalCharge: 15.42,
        currency: 'USD',
        transitDays: 5,
      });
      expect(result.rates[0].breakdown?.baseCharge).toBe(12.85);

      expect(result.rates[1]).toMatchObject({
        carrier: 'UPS',
        service: 'Express',
        serviceLevel: 'EXPRESS',
        totalCharge: 42.18,
        currency: 'USD',
        transitDays: 1,
      });
    });

    it('handles single RatedShipment (non-array)', () => {
      const singleResponse: UPSRateResponse = {
        RateResponse: {
          Response: { ResponseStatus: { Code: '1', Description: 'Success' } },
          RatedShipment: (sampleUPSResponse.RateResponse.RatedShipment as any)[0],
        },
      };
      const result = mapUPSResponseToRateResponse(singleResponse);
      expect(result.rates).toHaveLength(1);
      expect(result.rates[0].totalCharge).toBe(15.42);
    });
  });
});
