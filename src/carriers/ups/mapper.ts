import {
    RateRequest,
    RateResponse,
    Rate,
    ServiceLevel,
    Address,
    Package,
  } from '../../domain/types';
  import {
    UPSRateRequest,
    UPSRateResponse,
    UPSRatedShipment,
    UPS_SERVICE_CODES,
    UPSServiceCode,
  } from './types';
  
  /**
   * UPS Mapper - Pure Transformation Functions
   * Convert between domain models and UPS API format
   */
  
  // ==================== Service Level Mappings ====================
  
  const SERVICE_LEVEL_TO_UPS_CODE: Record<ServiceLevel, UPSServiceCode> = {
    GROUND: '03',
    EXPRESS: '07',
    EXPRESS_SAVER: '65',
    NEXT_DAY_AIR: '01',
    NEXT_DAY_AIR_EARLY: '14',
    '2ND_DAY_AIR': '02',
    '3_DAY_SELECT': '12',
    STANDARD: '11',
    PRIORITY: '01',
    OVERNIGHT: '01',
  };
  
  const UPS_CODE_TO_SERVICE_LEVEL: Record<string, ServiceLevel> = {
    '01': 'NEXT_DAY_AIR',
    '02': '2ND_DAY_AIR',
    '03': 'GROUND',
    '07': 'EXPRESS',
    '11': 'STANDARD',
    '12': '3_DAY_SELECT',
    '13': 'EXPRESS_SAVER',
    '14': 'NEXT_DAY_AIR_EARLY',
    '65': 'EXPRESS_SAVER',
  };
  
  // ==================== Domain to UPS Mapping ====================
  
  export const mapAddressToUPS = (
    address: Address,
    isDestination: boolean = false
  ): UPSRateRequest['RateRequest']['Shipment']['ShipTo']['Address'] => {
    const upsAddress: any = {
      AddressLine: [address.streetAddress],
      City: address.city,
      StateProvinceCode: address.stateProvince,
      PostalCode: address.postalCode,
      CountryCode: address.countryCode,
    };
  
    if (isDestination && address.residential) {
      upsAddress.ResidentialAddressIndicator = '';
    }
  
    return upsAddress;
  };
  
  export const mapPackageToUPS = (
    pkg: Package
  ): UPSRateRequest['RateRequest']['Shipment']['Package'][0] => {
    const upsPackage: UPSRateRequest['RateRequest']['Shipment']['Package'][0] = {
      PackagingType: {
        Code: '02', // Customer Supplied Package
        Description: pkg.packagingType || 'Package',
      },
      PackageWeight: {
        UnitOfMeasurement: {
          Code: pkg.weight.unit,
        },
        Weight: pkg.weight.value.toString(),
      },
    };
  
    if (pkg.dimensions) {
      upsPackage.Dimensions = {
        UnitOfMeasurement: {
          Code: pkg.dimensions.unit,
        },
        Length: pkg.dimensions.length.toString(),
        Width: pkg.dimensions.width.toString(),
        Height: pkg.dimensions.height.toString(),
      };
    }
  
    return upsPackage;
  };
  
  export const mapRateRequestToUPS = (request: RateRequest): UPSRateRequest => {
    return {
      RateRequest: {
        Request: {
          TransactionReference: {
            CustomerContext: 'Rating Request',
          },
        },
        Shipment: {
          Shipper: {
            Address: mapAddressToUPS(request.origin),
          },
          ShipTo: {
            Address: mapAddressToUPS(request.destination, true),
          },
          ShipFrom: {
            Address: mapAddressToUPS(request.origin),
          },
          ...(request.serviceLevel && {
            Service: {
              Code: SERVICE_LEVEL_TO_UPS_CODE[request.serviceLevel],
              Description: request.serviceLevel,
            },
          }),
          Package: request.packages.map(pkg => mapPackageToUPS(pkg)),
          ShipmentRatingOptions: {
            NegotiatedRatesIndicator: '',
          },
        },
      },
    };
  };
  
  // ==================== UPS to Domain Mapping ====================
  
  export const mapUPSRatedShipmentToRate = (shipment: UPSRatedShipment): Rate => {
    const serviceCode = shipment.Service.Code;
    const serviceName = UPS_SERVICE_CODES[serviceCode as UPSServiceCode] || serviceCode;
    const serviceLevel = UPS_CODE_TO_SERVICE_LEVEL[serviceCode] || 'STANDARD';
  
    // Use negotiated rates if available
    const charges = shipment.NegotiatedRateCharges?.TotalCharge || shipment.TotalCharges;
    const totalCharge = parseFloat(charges.MonetaryValue);
    const currency = charges.CurrencyCode;
  
    // Parse delivery date if available
    let estimatedDeliveryDate: Date | undefined;
    let transitDays: number | undefined;
  
    if (shipment.TimeInTransit?.ServiceSummary?.EstimatedArrival?.Arrival?.Date) {
      const dateStr = shipment.TimeInTransit.ServiceSummary.EstimatedArrival.Arrival.Date;
      estimatedDeliveryDate = new Date(dateStr);
    }
  
    if (shipment.GuaranteedDelivery?.BusinessDaysInTransit) {
      transitDays = parseInt(shipment.GuaranteedDelivery.BusinessDaysInTransit, 10);
    }
  
    // Build charge breakdown
    const breakdown = {
      baseCharge: shipment.TransportationCharges
        ? parseFloat(shipment.TransportationCharges.MonetaryValue)
        : undefined,
      fuelSurcharge: undefined,
      otherCharges: shipment.ServiceOptionsCharges
        ? [{
            type: 'Service Options',
            amount: parseFloat(shipment.ServiceOptionsCharges.MonetaryValue),
          }]
        : undefined,
    };
  
    return {
      carrier: 'UPS',
      service: serviceName,
      serviceLevel,
      totalCharge,
      currency,
      estimatedDeliveryDate,
      transitDays,
      breakdown: breakdown.baseCharge ? breakdown : undefined,
    };
  };
  
  export const mapUPSResponseToRateResponse = (
    upsResponse: UPSRateResponse,
    requestId?: string
  ): RateResponse => {
    const ratedShipments = Array.isArray(upsResponse.RateResponse.RatedShipment)
      ? upsResponse.RateResponse.RatedShipment
      : [upsResponse.RateResponse.RatedShipment];
  
    const rates: Rate[] = ratedShipments.map(shipment =>
      mapUPSRatedShipmentToRate(shipment)
    );
  
    return {
      rates,
      requestId,
    };
  };