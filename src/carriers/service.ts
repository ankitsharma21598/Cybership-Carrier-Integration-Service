import {
    RateRequest,
    RateResponse,
    validateRateRequest,
    CarrierConfig,
  } from '../domain/types';
  import {
    createValidationError,
    createCarrierNotSupportedError,
    createError,
    ErrorCode,
  } from '../domain/errors';
  import { HttpClient } from '../http/client';
import { createUPSClient, getRates as getUPSRates, UPSClientState } from './ups/client';
  
  /**
   * Carrier Service - Pure Functions
   * No classes, just functions for carrier operations
   */
  
  // ==================== Carrier State ====================
  
  export type CarrierState = {
    name: string;
    enabled: boolean;
    client: UPSClientState; // In future: union type for multiple carriers
  };
  
  export type ServiceState = {
    carriers: Map<string, CarrierState>;
  };
  
  // ==================== Service Initialization ====================
  
  export const createCarrierService = (configs: CarrierConfig[]): ServiceState => {
    const carriers = new Map<string, CarrierState>();
  
    for (const config of configs) {
      if (!config.enabled) {
        continue;
      }
  
      const carrierName = config.name.toUpperCase();
  
      if (carrierName === 'UPS') {
        const upsConfig: Parameters<typeof createUPSClient>[0] = {
          clientId: config.credentials.clientId,
          clientSecret: config.credentials.clientSecret,
          apiBaseUrl: config.endpoints.baseUrl,
          authBaseUrl: config.endpoints.authUrl,
          timeout: config.timeout,
        };
        if (config.httpClient) {
          upsConfig.httpClient = config.httpClient as HttpClient;
        }
        const client = createUPSClient(upsConfig);
  
        carriers.set(carrierName, {
          name: carrierName,
          enabled: true,
          client,
        });
      }
  
      // Future carriers would be added here:
      // if (carrierName === 'FEDEX') { ... }
    }
  
    return { carriers };
  };
  
  // ==================== Rate Requests ====================
  
  export const getRates = async (
    service: ServiceState,
    carrierName: string,
    request: unknown
  ): Promise<{ response: RateResponse; newService: ServiceState }> => {
    // Validate the request
    let validatedRequest: RateRequest;
    try {
      validatedRequest = validateRateRequest(request);
    } catch (error) {
      throw createValidationError('Invalid rate request', { validationError: error });
    }
  
    // Get the carrier
    const carrier = getCarrier(service, carrierName);
  
    // Execute the request based on carrier type
    if (carrier.name === 'UPS') {
      const { response, newState: newClient } = await getUPSRates(
        carrier.client,
        validatedRequest
      );
  
      // Update service state with new carrier state
      const newCarriers = new Map(service.carriers);
      newCarriers.set(carrier.name, {
        ...carrier,
        client: newClient,
      });
  
      return {
        response,
        newService: {
          ...service,
          carriers: newCarriers,
        },
      };
    }
  
    // Future carriers would be handled here
    throw createError(
      ErrorCode.CARRIER_NOT_SUPPORTED,
      `Carrier '${carrierName}' is not implemented`
    );
  };
  
  export const getRatesFromAllCarriers = async (
    service: ServiceState,
    request: unknown
  ): Promise<{ results: Map<string, RateResponse>; newService: ServiceState }> => {
    // Validate the request
    let validatedRequest: RateRequest;
    try {
      validatedRequest = validateRateRequest(request);
    } catch (error) {
      throw createValidationError('Invalid rate request', { validationError: error });
    }
  
    const results = new Map<string, RateResponse>();
    const errors = new Map<string, Error>();
    let currentService = service;
  
    // Execute requests sequentially to maintain state
    for (const [name, carrier] of service.carriers.entries()) {
      try {
        if (carrier.name === 'UPS') {
          const { response, newState: newClient } = await getUPSRates(
            carrier.client,
            validatedRequest
          );
          results.set(name, response);
  
          // Update service state
          const newCarriers = new Map(currentService.carriers);
          newCarriers.set(name, {
            ...carrier,
            client: newClient,
          });
          currentService = {
            ...currentService,
            carriers: newCarriers,
          };
        }
      } catch (error) {
        errors.set(name, error as Error);
      }
    }
  
    // If all carriers failed, throw the first error
    if (results.size === 0 && errors.size > 0) {
      const firstError = errors.values().next().value;
      throw firstError;
    }
  
    return {
      results,
      newService: currentService,
    };
  };
  
  // ==================== Carrier Lookup ====================
  
  const getCarrier = (service: ServiceState, carrierName: string): CarrierState => {
    const carrier = service.carriers.get(carrierName.toUpperCase());
  
    if (!carrier) {
      throw createCarrierNotSupportedError(
        carrierName,
        Array.from(service.carriers.keys())
      );
    }
  
    if (!carrier.enabled) {
      throw createError(
        ErrorCode.CONFIGURATION_ERROR,
        `Carrier '${carrierName}' is not properly configured`,
        { carrier: carrierName }
      );
    }
  
    return carrier;
  };
  
  // ==================== Utility Functions ====================
  
  export const getAvailableCarriers = (service: ServiceState): string[] => {
    return Array.from(service.carriers.keys());
  };
  
  export const hasCarrier = (service: ServiceState, carrierName: string): boolean => {
    return service.carriers.has(carrierName.toUpperCase());
  };
  
  export const isCarrierEnabled = (service: ServiceState, carrierName: string): boolean => {
    const carrier = service.carriers.get(carrierName.toUpperCase());
    return carrier?.enabled || false;
  };