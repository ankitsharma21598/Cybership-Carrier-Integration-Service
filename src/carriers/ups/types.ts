import { z } from 'zod';

/**
 * UPS API Types
 * Direct mapping to UPS Rating API structure
 */

// ==================== OAuth Types ====================

export const UPSTokenResponseSchema = z.object({
  access_token: z.string(),
  token_type: z.string(),
  expires_in: z.number(),
  scope: z.string().optional(),
  issued_at: z.string().optional(),
});

export type UPSTokenResponse = z.infer<typeof UPSTokenResponseSchema>;

// ==================== Token Cache ====================

export type TokenCache = {
  accessToken: string;
  expiresAt: Date;
};

// ==================== Rating API Request ====================

export type UPSRateRequest = {
  RateRequest: {
    Request: {
      TransactionReference?: {
        CustomerContext?: string;
      };
    };
    Shipment: {
      Shipper: {
        Name?: string;
        ShipperNumber?: string;
        Address: {
          AddressLine?: string[];
          City: string;
          StateProvinceCode: string;
          PostalCode: string;
          CountryCode: string;
        };
      };
      ShipTo: {
        Name?: string;
        Address: {
          AddressLine?: string[];
          City: string;
          StateProvinceCode: string;
          PostalCode: string;
          CountryCode: string;
          ResidentialAddressIndicator?: string;
        };
      };
      ShipFrom: {
        Name?: string;
        Address: {
          AddressLine?: string[];
          City: string;
          StateProvinceCode: string;
          PostalCode: string;
          CountryCode: string;
        };
      };
      Service?: {
        Code: string;
        Description?: string;
      };
      Package: Array<{
        PackagingType: {
          Code: string;
          Description?: string;
        };
        Dimensions?: {
          UnitOfMeasurement: {
            Code: string;
          };
          Length: string;
          Width: string;
          Height: string;
        };
        PackageWeight: {
          UnitOfMeasurement: {
            Code: string;
          };
          Weight: string;
        };
      }>;
      ShipmentRatingOptions?: {
        NegotiatedRatesIndicator?: string;
      };
    };
  };
};

// ==================== Rating API Response ====================

export const UPSRatedShipmentSchema = z.object({
  Service: z.object({
    Code: z.string(),
    Description: z.string().optional(),
  }),
  RatedShipmentAlert: z.array(z.object({
    Code: z.string(),
    Description: z.string(),
  })).optional(),
  BillingWeight: z.object({
    UnitOfMeasurement: z.object({
      Code: z.string(),
    }),
    Weight: z.string(),
  }).optional(),
  TransportationCharges: z.object({
    CurrencyCode: z.string(),
    MonetaryValue: z.string(),
  }).optional(),
  ServiceOptionsCharges: z.object({
    CurrencyCode: z.string(),
    MonetaryValue: z.string(),
  }).optional(),
  TotalCharges: z.object({
    CurrencyCode: z.string(),
    MonetaryValue: z.string(),
  }),
  NegotiatedRateCharges: z.object({
    TotalCharge: z.object({
      CurrencyCode: z.string(),
      MonetaryValue: z.string(),
    }),
  }).optional(),
  GuaranteedDelivery: z.object({
    BusinessDaysInTransit: z.string(),
  }).optional(),
  TimeInTransit: z.object({
    ServiceSummary: z.object({
      EstimatedArrival: z.object({
        Arrival: z.object({
          Date: z.string(),
          Time: z.string().optional(),
        }),
      }),
      Service: z.object({
        Description: z.string(),
      }),
    }),
  }).optional(),
});

export const UPSRateResponseSchema = z.object({
  RateResponse: z.object({
    Response: z.object({
      ResponseStatus: z.object({
        Code: z.string(),
        Description: z.string(),
      }),
      Alert: z.array(z.object({
        Code: z.string(),
        Description: z.string(),
      })).optional(),
      TransactionReference: z.object({
        CustomerContext: z.string().optional(),
      }).optional(),
    }),
    RatedShipment: z.union([
      UPSRatedShipmentSchema,
      z.array(UPSRatedShipmentSchema),
    ]),
  }),
});

export type UPSRateResponse = z.infer<typeof UPSRateResponseSchema>;
export type UPSRatedShipment = z.infer<typeof UPSRatedShipmentSchema>;

// ==================== Error Response ====================

export const UPSErrorResponseSchema = z.object({
  response: z.object({
    errors: z.array(z.object({
      code: z.string(),
      message: z.string(),
    })),
  }),
});

export type UPSErrorResponse = z.infer<typeof UPSErrorResponseSchema>;

// ==================== Service Codes ====================

export const UPS_SERVICE_CODES = {
  '01': 'Next Day Air',
  '02': 'Second Day Air',
  '03': 'Ground',
  '12': 'Third Day Select',
  '13': 'Next Day Air Saver',
  '14': 'Next Day Air Early',
  '59': 'Second Day Air A.M.',
  '07': 'Express',
  '08': 'Expedited',
  '11': 'Standard',
  '54': 'Express Plus',
  '65': 'Saver',
} as const;

export type UPSServiceCode = keyof typeof UPS_SERVICE_CODES;

// ==================== Packaging Codes ====================

export const UPS_PACKAGING_CODES = {
  '01': 'UPS Letter',
  '02': 'Customer Supplied Package',
  '03': 'Tube',
  '04': 'PAK',
  '21': 'UPS Express Box',
  '24': 'UPS 25KG Box',
  '25': 'UPS 10KG Box',
  '30': 'Pallet',
  '2a': 'Small Express Box',
  '2b': 'Medium Express Box',
  '2c': 'Large Express Box',
} as const;

export type UPSPackagingCode = keyof typeof UPS_PACKAGING_CODES;