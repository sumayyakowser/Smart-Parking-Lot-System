import { VehicleType } from '../enums/VehicleType';
import { TicketStatus } from '../enums/TicketStatus';
import { ParkingTicket } from '../models/ParkingTicket';
import { InMemoryStore } from '../db/InMemoryStore';
import { SpotAllocationService } from './SpotAllocationService';
import { DurationSummary, FeeCalculationService } from './FeeCalculationService';
import { AsyncLock } from '../utils/AsyncLock';
import { generateTicketId } from '../utils/idGenerator';
import { HttpError } from '../utils/HttpError';

export interface CheckOutResult {
  ticket: ParkingTicket;
  fee: number;
  duration: DurationSummary;
}

/**
 * Orchestrates all parking lot operations.
 *
 * Concurrency strategy:
 *   All state-mutating operations (checkIn, checkOut) run inside an
 *   AsyncLock critical section. This serialises concurrent requests in a
 *   single Node.js process, preventing TOCTOU races such as two vehicles
 *   being assigned the same spot simultaneously.
 *
 *   In a multi-process / distributed deployment, the lock would be replaced
 *   with a distributed lock (e.g., Redis SETNX) or a database transaction
 *   with optimistic/pessimistic locking.
 */
export class ParkingLotService {
  private readonly lock = new AsyncLock();

  constructor(
    private readonly store: InMemoryStore,
    private readonly allocationService: SpotAllocationService,
    private readonly feeService: FeeCalculationService,
  ) {}

  // ─── Check-in ─────────────────────────────────────────────────────────────

  async checkIn(plateNumber: string, vehicleType: VehicleType): Promise<ParkingTicket> {
    return this.lock.withLock(async () => {
      // Prevent duplicate sessions for the same vehicle
      if (this.store.getActiveTicketByPlate(plateNumber)) {
        throw new HttpError(
          409,
          `Vehicle ${plateNumber} already has an active parking session`,
        );
      }

      // Find the best available spot
      const spot = this.allocationService.findAvailableSpot(vehicleType);
      if (!spot) {
        throw new HttpError(
          503,
          `No available parking spots for vehicle type ${vehicleType}`,
        );
      }

      const ticket: ParkingTicket = {
        ticketId: generateTicketId(),
        vehicle: { plateNumber, vehicleType },
        spot: { ...spot }, // snapshot — store the spot details at entry time
        entryTime: new Date(),
        status: TicketStatus.ACTIVE,
      };

      this.store.occupySpot(spot.spotId, plateNumber);
      this.store.addTicket(ticket);

      return ticket;
    });
  }

  // ─── Check-out ────────────────────────────────────────────────────────────

  async checkOut(plateNumber: string): Promise<CheckOutResult> {
    return this.lock.withLock(async () => {
      const ticket = this.store.getActiveTicketByPlate(plateNumber);
      if (!ticket) {
        throw new HttpError(
          404,
          `No active parking session found for vehicle ${plateNumber}`,
        );
      }

      const exitTime = new Date();
      const fee = this.feeService.calculateFee(
        ticket.vehicle.vehicleType,
        ticket.entryTime,
        exitTime,
      );
      const duration = this.feeService.getDurationSummary(ticket.entryTime, exitTime);

      ticket.exitTime = exitTime;
      ticket.fee = fee;
      ticket.status = TicketStatus.COMPLETED;

      this.store.releaseSpot(ticket.spot.spotId);
      this.store.updateTicket(ticket);

      return { ticket, fee, duration };
    });
  }

  // ─── Queries (no lock needed — read-only) ─────────────────────────────────

  getTicket(ticketId: string): ParkingTicket {
    const ticket = this.store.getTicketById(ticketId);
    if (!ticket) {
      throw new HttpError(404, `Ticket ${ticketId} not found`);
    }
    return ticket;
  }

  getActiveTicketByPlate(plateNumber: string): ParkingTicket {
    const ticket = this.store.getActiveTicketByPlate(plateNumber);
    if (!ticket) {
      throw new HttpError(404, `No active session for vehicle ${plateNumber}`);
    }
    return ticket;
  }

  getAvailability() {
    return this.store.getAvailabilitySummary();
  }

  getActiveVehicles(): ParkingTicket[] {
    return this.store.getAllActiveTickets();
  }
}
