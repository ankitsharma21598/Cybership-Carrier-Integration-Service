# Cybership Carrier Integration Service

A TypeScript carrier integration service that wraps the UPS Rating API to fetch shipping rates. Built for extensibility to support additional carriers (FedEx, USPS, DHL) and operations (label purchase, tracking, address validation).

## Getting Started

### Prerequisites

- Node.js 18+
- pnpm (or npm/yarn)

### Installation

```bash
pnpm install
```

### Configuration

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

**Demo mode (no API key required):** Set `USE_DEMO_MODE=true` to run with stubbed responses. This is the default for trying the project without UPS credentials.

**Live UPS API:** Set `USE_DEMO_MODE=false` and provide your credentials:

- `UPS_CLIENT_ID` – UPS developer client ID  
- `UPS_CLIENT_SECRET` – UPS developer client secret  
- `UPS_API_BASE_URL` – e.g. `https://onlinetools.ups.com/api`  
- `UPS_AUTH_BASE_URL` – e.g. `https://onlinetools.ups.com/security/v1`

### Run the Demo

```bash
pnpm run demo
```

### Run Tests

```bash
pnpm test
pnpm run test:coverage
```

### Build

```bash
pnpm run build
```

---

## Design Decisions

### Functional Architecture

The service uses a **pure function** style with no classes:

- State is passed explicitly and returned; no shared mutable state
- Functions are easier to test and compose
- Clear data flow: `(state, input) => { result, newState }`

### Layer Structure

```
domain/       → Types and validation (carrier-agnostic)
carriers/     → Carrier-specific logic (UPS, future: FedEx, etc.)
http/         → HTTP client abstraction
config/       → Environment-based configuration
```

- **Domain** types (`RateRequest`, `RateResponse`, `Address`, `Package`) are normalized across carriers.
- **Carrier** modules map domain ↔ carrier API formats; callers only see domain types.
- **HTTP** is abstracted so tests can inject mock clients.

### Extensibility

- New carriers: implement a client under `carriers/<name>/` and register it in `carriers/service.ts`.
- New operations: add functions (e.g. `purchaseLabel`) to the carrier client and expose them through the service.
- UPS-specific code is isolated; adding FedEx does not change UPS logic.

### Authentication

- OAuth 2.0 client credentials flow
- Tokens cached and reused while valid
- Transparent refresh with 60s expiry buffer
- Optional 401 retry interceptor on the rating API

### Error Handling

- Structured `CarrierError` with code, message, carrier, and optional `httpStatus` and `context`
- Handles timeouts, rate limits (429), auth failures, and API errors
- UPS error payloads are parsed and exposed in a normalized way

---

## Project Structure

```
src/
├── config.ts              # Load config from env
├── index.ts               # Public API
├── demo.ts                # CLI demo
├── domain/
│   ├── types.ts           # Schemas & domain types
│   └── errors.ts          # Error types and factories
├── http/
│   └── client.ts          # HTTP client factory
└── carriers/
    ├── service.ts         # Carrier orchestration
    └── ups/
        ├── client.ts      # UPS rating API
        ├── auth.ts        # OAuth token management
        ├── mapper.ts      # Domain ↔ UPS mapping
        └── types.ts       # UPS API types
```

---

## Usage Example

```typescript
import { initializeService, getRates } from './index';

let service = initializeService();

const request = {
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
  serviceLevel: 'GROUND', // optional
};

const { response, newService } = await getRates(service, 'UPS', request);
service = newService;

console.log(response.rates);
// → [{ carrier: 'UPS', service: 'Ground', totalCharge: 15.42, ... }, ...]
```

---

## Improvements (Given More Time)

1. **401 retry in interceptor** – Refactor to a pure function that returns updated state instead of mutating the request.
2. **Retries for transient errors** – Add configurable retries with backoff for 5xx and timeouts.
3. **Logging** – Use structured logging (e.g. Pino) with request IDs and correlation.
4. **Metrics** – Track latency and error rates per carrier/operation.
5. **Rate limiting** – Honor `Retry-After` and implement backoff when hitting 429.
6. **Documentation** – OpenAPI/JSDoc for the public API and carrier extension guide.
7. **FedEx/USPS** – Implement additional carrier clients using the same pattern.
