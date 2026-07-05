import { VehicleType } from '../enums/VehicleType';
import { SpotType } from '../enums/SpotType';
import { ParkingSpot } from '../models/ParkingSpot';
import { VEHICLE_SPOT_PREFERENCE } from '../config/parkingConfig';
import { InMemoryStore } from '../db/InMemoryStore';

/**
 * Determines which parking spot should be assigned to an incoming vehicle.
 *
 * Algorithm:
 *  1. Look up the ordered list of compatible spot types for the vehicle type
 *     (e.g. CAR → [MEDIUM, LARGE]).
 *  2. For each preferred spot type (in order), ask the store for available
 *     spots of that type sorted by floor ↑ then spot-number ↑.
 *  3. Return the first candidate — the closest available spot to the entrance.
 *  4. If no compatible spots exist at all, return null (lot full for that type).
 *
 * This greedy nearest-first approach minimises walking distance while still
 * ensuring optimal use of smaller spots before falling back to larger ones.
 */
export class SpotAllocationService {
  constructor(private readonly store: InMemoryStore) {}

  findAvailableSpot(vehicleType: VehicleType): ParkingSpot | null {
    const preferredTypes = VEHICLE_SPOT_PREFERENCE[vehicleType];

    for (const spotType of preferredTypes) {
      const candidates = this.store.getAvailableSpotsByType(spotType);
      if (candidates.length > 0) {
        return candidates[0]; // already sorted: lowest floor, lowest spot number
      }
    }

    return null;
  }

  getAvailableCountByType(spotType: SpotType): number {
    return this.store.getAvailableSpotsByType(spotType).length;
  }

  canAccommodate(vehicleType: VehicleType): boolean {
    return this.findAvailableSpot(vehicleType) !== null;
  }
}
