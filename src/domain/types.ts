import { z } from 'zod';

/**
 * Domain Models - Pure Data Types
 * These represent our carrier-agnostic domain objects.
 */

// ==================== Address ====================

export const AddressSchema = z.object({
  streetAddress: z.string().min(1),
  city: z.string().min(1),
  stateProvince: z.string().min(2).max(2),
  postalCode: z.string().min(1),
  countryCode: z.string().length(2),
  residential: z.boolean().optional().default(false),
});

export type Address = z.infer<typeof AddressSchema>;

// ==================== Package ====================

export const WeightUnitSchema = z.enum(['LBS', 'KGS']);
export const DimensionUnitSchema = z.enum(['IN', 'CM']);

export const WeightSchema = z.object({
  value: z.number().positive(),
  unit: WeightUnitSchema,
});

export const DimensionsSchema = z.object({
  length: z.number().positive(),
  width: z.number().positive(),
  height: z.number().positive(),
  unit: DimensionUnitSchema,
});

export const PackageSchema = z.object({
  weight: WeightSchema,
  dimensions: DimensionsSchema.optional(),
  packagingType: z.string().optional(),
  referenceNumber: z.string().optional(),
});

export type Weight = z.infer<typeof WeightSchema>;
export type Dimensions = z.infer<typeof DimensionsSchema>;
export type Package = z.infer<typeof PackageSchema>;

// ==================== Service Level ====================

export const ServiceLevelSchema = z.enum([
  'GROUND',
  'EXPRESS',
  'EXPRESS_SAVER',
  'NEXT_DAY_AIR',
  'NEXT_DAY_AIR_EARLY',
  '2ND_DAY_AIR',
  '3_DAY_SELECT',
  'STANDARD',
  'PRIORITY',
  'OVERNIGHT',
]);

export type ServiceLevel = z.infer<typeof ServiceLevelSchema>;

// ==================== Rate Request ====================

export const RateRequestSchema = z.object({
  origin: AddressSchema,
  destination: AddressSchema,
  packages: z.array(PackageSchema).min(1),
  serviceLevel: ServiceLevelSchema.optional(),
  shipDate: z.date().optional(),
  currency: z.string().length(3).optional().default('USD'),
});

export type RateRequest = z.infer<typeof RateRequestSchema>;

// ==================== Rate Response ====================

export const RateSchema = z.object({
  carrier: z.string(),
  service: z.string(),
  serviceLevel: ServiceLevelSchema,
  totalCharge: z.number().nonnegative(),
  currency: z.string().length(3),
  estimatedDeliveryDate: z.date().optional(),
  transitDays: z.number().int().nonnegative().optional(),
  breakdown: z.object({
    baseCharge: z.number().nonnegative().optional(),
    fuelSurcharge: z.number().nonnegative().optional(),
    otherCharges: z.array(z.object({
      type: z.string(),
      amount: z.number(),
    })).optional(),
  }).optional(),
});

export type Rate = z.infer<typeof RateSchema>;

export const RateResponseSchema = z.object({
  rates: z.array(RateSchema),
  requestId: z.string().optional(),
});

export type RateResponse = z.infer<typeof RateResponseSchema>;

// ==================== Carrier Configuration ====================

export type CarrierConfig = {
  name: string;
  enabled: boolean;
  credentials: {
    clientId: string;
    clientSecret: string;
  };
  endpoints: {
    baseUrl: string;
    authUrl: string;
  };
  timeout?: number;
  maxRetries?: number;
  /** Optional: for testing - inject custom HTTP client (HttpClient from http/client) */
  httpClient?: unknown;
};

// ==================== Validation Functions ====================

export const validateRateRequest = (request: unknown): RateRequest => {
  return RateRequestSchema.parse(request);
};

export const validateAddress = (address: unknown): Address => {
  return AddressSchema.parse(address);
};

export const validatePackage = (pkg: unknown): Package => {
  return PackageSchema.parse(pkg);
};