/**
 * Cybership Carrier Integration Service - Functional Architecture
 * 
 * Pure function-based implementation with no classes
 */

import { loadConfig, getEnabledCarriers } from './config';
import {
  createCarrierService,
  ServiceState,
  getRates,
  getRatesFromAllCarriers,
  getAvailableCarriers,
  hasCarrier,
} from './carriers/service';

// Export public types
export * from './domain/types';
export * from './domain/errors';
export type { ServiceState } from './carriers/service';

/**
 * Create and initialize the carrier service with all configured carriers
 */
export const initializeService = (): ServiceState => {
  const config = loadConfig();
  const enabledCarriers = getEnabledCarriers(config);
  return createCarrierService(enabledCarriers);
};

/**
 * Re-export service functions for convenience
 */
export {
  createCarrierService,
  getRates,
  getRatesFromAllCarriers,
  getAvailableCarriers,
  hasCarrier,
  loadConfig,
  getEnabledCarriers,
};

/**
 * Example usage:
 * 
 * import { initializeService, getRates } from './index';
 * 
 * let service = initializeService();
 * 
 * const request = {
 *   origin: { ... },
 *   destination: { ... },
 *   packages: [{ ... }],
 * };
 * 
 * const { response, newService } = await getRates(service, 'UPS', request);
 * service = newService; // Update state
 * 
 * console.log(response.rates);
 */