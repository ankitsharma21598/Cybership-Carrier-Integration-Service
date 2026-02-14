/**
 * Demo Script - Functional Architecture
 * 
 * Demonstrates how to use the functional carrier integration service.
 * Note: State must be explicitly managed (returned and passed).
 */

import { initializeService, getRates, getRatesFromAllCarriers } from './index';
import { RateRequest } from './domain/types';

async function main() {
  console.log('Cybership Carrier Integration Service - Functional Demo\n');

  // Initialize service (returns initial state)
  let service = initializeService();

  console.log('Available carriers:', service.carriers.size);
  console.log('Carriers:', Array.from(service.carriers.keys()).join(', '));
  console.log('');

  // Example rate request
  const rateRequest: RateRequest = {
    currency: 'USD',
    origin: {
      streetAddress: '1234 Tech Way',
      city: 'San Francisco',
      stateProvince: 'CA',
      postalCode: '94105',
      countryCode: 'US',
      residential: false,
    },
    destination: {
      streetAddress: '456 Broadway',
      city: 'New York',
      stateProvince: 'NY',
      postalCode: '10013',
      countryCode: 'US',
      residential: true,
    },
    packages: [
      {
        weight: {
          value: 5,
          unit: 'LBS',
        },
        dimensions: {
          length: 12,
          width: 8,
          height: 6,
          unit: 'IN',
        },
      },
    ],
    serviceLevel: 'GROUND', // Optional
  };

  try {
    console.log('Fetching rates from UPS...\n');
    
    // Get rates from a specific carrier
    // IMPORTANT: Functional pattern - returns new state
    const { response, newService } = await getRates(service, 'UPS', rateRequest);
    
    // Update service state for next operation
    service = newService;

    console.log('Rate Response:');
    console.log('Request ID:', response.requestId || 'N/A');
    console.log('\nAvailable Rates:');
    
    response.rates.forEach((rate, index) => {
      console.log(`\n${index + 1}. ${rate.carrier} ${rate.service}`);
      console.log(`   Service Level: ${rate.serviceLevel}`);
      console.log(`   Total Charge: ${rate.currency} ${rate.totalCharge.toFixed(2)}`);
      
      if (rate.transitDays) {
        console.log(`   Transit Days: ${rate.transitDays}`);
      }
      
      if (rate.estimatedDeliveryDate) {
        console.log(`   Estimated Delivery: ${rate.estimatedDeliveryDate.toLocaleDateString()}`);
      }
      
      if (rate.breakdown) {
        console.log('   Breakdown:');
        if (rate.breakdown.baseCharge) {
          console.log(`     Base: ${rate.currency} ${rate.breakdown.baseCharge.toFixed(2)}`);
        }
        if (rate.breakdown.fuelSurcharge) {
          console.log(`     Fuel: ${rate.currency} ${rate.breakdown.fuelSurcharge.toFixed(2)}`);
        }
      }
    });

    console.log('\n---\n');

    // Example: Get rates from all carriers
    console.log('Fetching rates from all carriers...\n');
    
    const multiCarrierRequest = { ...rateRequest };
    delete multiCarrierRequest.serviceLevel; // Get all services

    const { results, newService: updatedService } = await getRatesFromAllCarriers(
      service,
      multiCarrierRequest
    );

    // Update service state
    service = updatedService;

    results.forEach((response, carrier) => {
      console.log(`${carrier}:`);
      console.log(`  Found ${response.rates.length} rate(s)`);
      
      if (response.rates.length > 0) {
        const cheapest = response.rates.reduce((min, rate) => 
          rate.totalCharge < min.totalCharge ? rate : min
        );
        
        console.log(`  Cheapest: ${cheapest.service} - ${cheapest.currency} ${cheapest.totalCharge.toFixed(2)}`);
      }
      console.log('');
    });

  } catch (error: any) {
    console.error('Error fetching rates:');
    console.error('Code:', error.code);
    console.error('Message:', error.message);
    
    if (error.carrier) {
      console.error('Carrier:', error.carrier);
    }
    
    if (error.httpStatus) {
      console.error('HTTP Status:', error.httpStatus);
    }
    
    if (error.context) {
      console.error('Context:', JSON.stringify(error.context, null, 2));
    }
  }
}

// Run the demo
if (require.main === module) {
  main().catch(console.error);
}

export { main };