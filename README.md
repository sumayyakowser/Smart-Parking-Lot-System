# Smart Parking Lot System

A fully-featured backend for a multi-floor smart parking lot, implemented in **Node.js + TypeScript + Express**.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Data Model](#data-model)
3. [Spot Allocation Algorithm](#spot-allocation-algorithm)
4. [Fee Calculation Logic](#fee-calculation-logic)
5. [Concurrency Handling](#concurrency-handling)
6. [Project Structure](#project-structure)
7. [Getting Started](#getting-started)
8. [API Reference](#api-reference)
9. [Running Tests](#running-tests)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                     Express HTTP Layer                  │
│   ParkingRoutes  ──►  ParkingController                 │
└──────────────────────────┬──────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────┐
│                   Service Layer                         │
│  ParkingLotService  (orchestration + AsyncLock)         │
│    ├── SpotAllocationService  (nearest-first algorithm) │
│    └── FeeCalculationService  (billing rules)           │
└──────────────────────────┬──────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────┐
│                   Data Store                            │
│  InMemoryStore  (Map-based; swappable for SQL/Redis)    │
└─────────────────────────────────────────────────────────┘
```

All components are wired via constructor injection (`createApp()`), making each layer independently testable.

---

## Data Model

### Enums

| Enum          | Values                          |
|---------------|---------------------------------|
| `VehicleType` | `MOTORCYCLE`, `CAR`, `BUS`      |
| `SpotType`    | `SMALL`, `MEDIUM`, `LARGE`      |
| `TicketStatus`| `ACTIVE`, `COMPLETED`           |

### Interfaces

#### `ParkingSpot`
```
spotId       string   – unique ID, e.g. "F1-M001"
floorNumber  number
spotNumber   number   – position within type on that floor
spotType     SpotType
isOccupied   boolean
vehiclePlate string?  – set while occupied
```

#### `ParkingTicket`
```
ticketId    string        – human-readable, e.g. "TKT-LR4B2X1A-K3M9"
vehicle     Vehicle       – { plateNumber, vehicleType }
spot        ParkingSpot   – snapshot of the spot at entry
entryTime   Date
exitTime    Date?
fee         number?       – USD, set on checkout
status      TicketStatus
```

### SQL Schema (reference)

See [`src/db/schema.sql`](src/db/schema.sql) for a full PostgreSQL schema including tables, indexes, triggers, and views.

---

## Spot Allocation Algorithm

**Preference mapping (falls back to larger spots only):**

| Vehicle type | Preferred → Fallback          |
|--------------|-------------------------------|
| MOTORCYCLE   | SMALL → MEDIUM → LARGE        |
| CAR          | MEDIUM → LARGE                |
| BUS          | LARGE only                    |

**Selection within a type:**

1. Filter all unoccupied spots of the target type.
2. Sort by `floorNumber ASC`, then `spotNumber ASC`.
3. Return the first result — the spot closest to the entrance.

This greedy nearest-first strategy minimises walking distance and maximises small-spot utilisation before falling back.

---

## Fee Calculation Logic

| Vehicle     | Rate (USD/hr) |
|-------------|---------------|
| MOTORCYCLE  | $2.00         |
| CAR         | $5.00         |
| BUS         | $10.00        |

**Rules:**
- First **30 minutes** are free (grace period).
- After the grace period, billing is per **chargeable hour** (partial hours rounded **up**).

**Formula:**
```
chargeableMinutes = max(0, totalMinutes - 30)
chargeableHours   = ceil(chargeableMinutes / 60)
fee               = chargeableHours × rate[vehicleType]
```

**Examples:**

| Stay duration | Vehicle | Fee    |
|---------------|---------|--------|
| 25 min        | CAR     | $0.00  |
| 45 min        | CAR     | $5.00  |
| 90 min        | CAR     | $5.00  |
| 91 min        | CAR     | $10.00 |
| 3 h 45 min    | BUS     | $30.00 |

---

## Concurrency Handling

All state-mutating operations (`checkIn`, `checkOut`) run inside an **`AsyncLock`** critical section — a FIFO promise queue that serialises access to the shared in-memory store.

```
Request A ──► acquires lock ──► allocates spot ──► releases lock
Request B ──► queued            ──► acquires lock ──► allocates spot ──► releases lock
```

This prevents TOCTOU races (e.g., two vehicles being assigned the same spot when both arrive simultaneously).

> **Production note:** In a horizontally scaled deployment, replace the in-process lock with a distributed lock (e.g., Redis `SET NX PX`) or a database transaction with `SELECT … FOR UPDATE`.

---

## Project Structure

```
src/
├── enums/
│   ├── VehicleType.ts
│   ├── SpotType.ts
│   └── TicketStatus.ts
├── models/
│   ├── Vehicle.ts
│   ├── ParkingSpot.ts
│   ├── ParkingFloor.ts
│   └── ParkingTicket.ts
├── config/
│   └── parkingConfig.ts       # lot layout, rates, preference map
├── db/
│   ├── InMemoryStore.ts       # in-memory data store
│   └── schema.sql             # reference SQL schema (PostgreSQL)
├── services/
│   ├── FeeCalculationService.ts
│   ├── SpotAllocationService.ts
│   └── ParkingLotService.ts   # orchestration + AsyncLock
├── controllers/
│   └── ParkingController.ts
├── routes/
│   └── parkingRoutes.ts
├── middleware/
│   └── errorHandler.ts
├── utils/
│   ├── AsyncLock.ts
│   ├── idGenerator.ts
│   └── HttpError.ts
├── app.ts                     # Express factory (importable in tests)
└── server.ts                  # process entry point
tests/
└── unit/
    ├── FeeCalculationService.test.ts
    ├── SpotAllocationService.test.ts
    └── ParkingLotService.test.ts
```

---

## Getting Started

### Prerequisites

- Node.js ≥ 18
- npm ≥ 9

### Install

```bash
npm install
```

### Run in development mode

```bash
cp .env.example .env
npm run dev
```

### Build and run in production

```bash
npm run build
npm start
```

---

## API Reference

Base URL: `http://localhost:3000/api/parking`

### `POST /checkin`

Check a vehicle into the parking lot.

**Request body:**
```json
{
  "plateNumber": "KA01AB1234",
  "vehicleType": "CAR"
}
```
`vehicleType` must be `MOTORCYCLE`, `CAR`, or `BUS`.

**Response `201`:**
```json
{
  "success": true,
  "message": "Vehicle checked in successfully",
  "data": {
    "ticketId": "TKT-LR4B2X1A-K3M9",
    "plateNumber": "KA01AB1234",
    "vehicleType": "CAR",
    "spotId": "F1-M001",
    "floor": 1,
    "spotType": "MEDIUM",
    "entryTime": "2024-01-01T10:00:00.000Z"
  }
}
```

---

### `POST /checkout`

Check a vehicle out and calculate the fee.

**Request body:**
```json
{ "plateNumber": "KA01AB1234" }
```

**Response `200`:**
```json
{
  "success": true,
  "message": "Vehicle checked out successfully",
  "data": {
    "ticketId": "TKT-LR4B2X1A-K3M9",
    "plateNumber": "KA01AB1234",
    "vehicleType": "CAR",
    "spotId": "F1-M001",
    "entryTime": "2024-01-01T10:00:00.000Z",
    "exitTime": "2024-01-01T12:45:00.000Z",
    "duration": { "hours": 2, "minutes": 45, "totalMinutes": 165 },
    "fee": 15.00,
    "currency": "USD"
  }
}
```

---

### `GET /availability`

Real-time spot availability per floor and type.

**Response `200`:**
```json
{
  "success": true,
  "data": {
    "Floor 1": {
      "SMALL":  { "total": 5,  "available": 4 },
      "MEDIUM": { "total": 10, "available": 9 },
      "LARGE":  { "total": 2,  "available": 2 }
    }
  }
}
```

---

### `GET /active`

List all vehicles currently parked.

---

### `GET /ticket/:ticketId`

Retrieve a specific ticket (active or completed) by its ID.

---

### `GET /vehicle/:plateNumber`

Retrieve the active session for a plate number.

---

### `GET /health`

Liveness probe — returns `{ "status": "healthy" }`.

---

## Running Tests

```bash
npm test                  # run all unit tests
npm run test:coverage     # with coverage report
```

The test suite covers:
- Fee calculation edge cases (grace period, partial hours, all vehicle types)
- Spot allocation (preference order, nearest-first, fallback, full-lot)
- Parking lot service (check-in, check-out, duplicate prevention, concurrency)