import { SpotType } from '../enums/SpotType';
import { VehicleType } from '../enums/VehicleType';

export interface SpotTypeCount {
  type: SpotType;
  count: number;
}

export interface FloorConfig {
  floorNumber: number;
  spots: SpotTypeCount[];
}

/**
 * Parking lot layout:
 * - 3 floors
 * - Floor 1: 5 SMALL, 10 MEDIUM, 2 LARGE
 * - Floor 2: 5 SMALL, 10 MEDIUM, 2 LARGE
 * - Floor 3: 3 SMALL,  5 MEDIUM, 5 LARGE
 */
export const PARKING_LOT_CONFIG: FloorConfig[] = [
  {
    floorNumber: 1,
    spots: [
      { type: SpotType.SMALL, count: 5 },
      { type: SpotType.MEDIUM, count: 10 },
      { type: SpotType.LARGE, count: 2 },
    ],
  },
  {
    floorNumber: 2,
    spots: [
      { type: SpotType.SMALL, count: 5 },
      { type: SpotType.MEDIUM, count: 10 },
      { type: SpotType.LARGE, count: 2 },
    ],
  },
  {
    floorNumber: 3,
    spots: [
      { type: SpotType.SMALL, count: 3 },
      { type: SpotType.MEDIUM, count: 5 },
      { type: SpotType.LARGE, count: 5 },
    ],
  },
];

/**
 * Spot preference order per vehicle type.
 * A vehicle will first try its preferred spot type; if unavailable, it
 * falls back to the next type in the list (larger spots only).
 *
 * MOTORCYCLE → SMALL → MEDIUM → LARGE
 * CAR        → MEDIUM → LARGE
 * BUS        → LARGE  (buses cannot fit in smaller spots)
 */
export const VEHICLE_SPOT_PREFERENCE: Record<VehicleType, SpotType[]> = {
  [VehicleType.MOTORCYCLE]: [SpotType.SMALL, SpotType.MEDIUM, SpotType.LARGE],
  [VehicleType.CAR]: [SpotType.MEDIUM, SpotType.LARGE],
  [VehicleType.BUS]: [SpotType.LARGE],
};

/** Hourly rates in USD */
export const HOURLY_RATES: Record<VehicleType, number> = {
  [VehicleType.MOTORCYCLE]: 2.0,
  [VehicleType.CAR]: 5.0,
  [VehicleType.BUS]: 10.0,
};

/** Grace period in minutes before billing starts */
export const FREE_MINUTES = 30;
