import { VehicleType } from '../enums/VehicleType';
import { FREE_MINUTES, HOURLY_RATES } from '../config/parkingConfig';

export interface DurationSummary {
  hours: number;
  minutes: number;
  totalMinutes: number;
}

/**
 * Calculates parking fees based on duration and vehicle type.
 *
 * Billing rules:
 *  - First 30 minutes are free (grace period).
 *  - After the grace period, billing is per chargeable hour.
 *  - Partial hours are rounded up (ceiling).
 *
 * Rates (USD/hr):
 *  MOTORCYCLE: $2.00
 *  CAR:        $5.00
 *  BUS:        $10.00
 */
export class FeeCalculationService {
  calculateFee(
    vehicleType: VehicleType,
    entryTime: Date,
    exitTime: Date,
  ): number {
    const durationMs = exitTime.getTime() - entryTime.getTime();
    const durationMinutes = durationMs / (1000 * 60);

    if (durationMinutes <= FREE_MINUTES) {
      return 0;
    }

    const chargeableMinutes = durationMinutes - FREE_MINUTES;
    const chargeableHours = Math.ceil(chargeableMinutes / 60);
    const rate = HOURLY_RATES[vehicleType];

    return parseFloat((chargeableHours * rate).toFixed(2));
  }

  getDurationSummary(entryTime: Date, exitTime: Date): DurationSummary {
    const durationMs = exitTime.getTime() - entryTime.getTime();
    const totalMinutes = Math.floor(durationMs / (1000 * 60));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return { hours, minutes, totalMinutes };
  }
}
