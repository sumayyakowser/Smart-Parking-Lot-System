import { ParkingSpot } from '../models/ParkingSpot';
import { ParkingTicket } from '../models/ParkingTicket';
import { SpotType } from '../enums/SpotType';
import { TicketStatus } from '../enums/TicketStatus';
import { FloorConfig, PARKING_LOT_CONFIG } from '../config/parkingConfig';

type AvailabilityRecord = Record<
  string,
  Record<SpotType, { total: number; available: number }>
>;

/**
 * Thread-safe (single-process) in-memory data store.
 *
 * Holds all parking spot states and tickets. The store itself performs no
 * locking — callers (ParkingLotService) must coordinate concurrent access
 * via AsyncLock before mutating spot/ticket state.
 */
export class InMemoryStore {
  private readonly spots: Map<string, ParkingSpot> = new Map();
  private readonly tickets: Map<string, ParkingTicket> = new Map();
  /** plateNumber → ticketId for fast active-session lookup */
  private readonly activeTicketsByPlate: Map<string, string> = new Map();

  constructor(config: FloorConfig[] = PARKING_LOT_CONFIG) {
    this.initializeParkingLot(config);
  }

  // ─── Initialization ───────────────────────────────────────────────────────

  private initializeParkingLot(config: FloorConfig[]): void {
    for (const floorConfig of config) {
      const { floorNumber, spots } = floorConfig;

      for (const spotConfig of spots) {
        const typePrefix = spotConfig.type[0]; // S | M | L
        for (let i = 1; i <= spotConfig.count; i++) {
          const spotId = `F${floorNumber}-${typePrefix}${i.toString().padStart(3, '0')}`;
          const spot: ParkingSpot = {
            spotId,
            floorNumber,
            spotNumber: i,
            spotType: spotConfig.type,
            isOccupied: false,
          };
          this.spots.set(spotId, spot);
        }
      }
    }
  }

  // ─── Spot queries ─────────────────────────────────────────────────────────

  getAllSpots(): ParkingSpot[] {
    return Array.from(this.spots.values());
  }

  getSpotById(spotId: string): ParkingSpot | undefined {
    return this.spots.get(spotId);
  }

  /**
   * Return all unoccupied spots of the given type, sorted by:
   *  1. floor number ascending (nearest to entrance)
   *  2. spot number ascending (nearest to stairwell)
   */
  getAvailableSpotsByType(spotType: SpotType): ParkingSpot[] {
    return Array.from(this.spots.values())
      .filter((s) => s.spotType === spotType && !s.isOccupied)
      .sort((a, b) =>
        a.floorNumber !== b.floorNumber
          ? a.floorNumber - b.floorNumber
          : a.spotNumber - b.spotNumber,
      );
  }

  // ─── Spot mutations ───────────────────────────────────────────────────────

  occupySpot(spotId: string, plateNumber: string): void {
    const spot = this.spots.get(spotId);
    if (!spot) throw new Error(`Spot ${spotId} does not exist`);
    spot.isOccupied = true;
    spot.vehiclePlate = plateNumber;
  }

  releaseSpot(spotId: string): void {
    const spot = this.spots.get(spotId);
    if (!spot) throw new Error(`Spot ${spotId} does not exist`);
    spot.isOccupied = false;
    spot.vehiclePlate = undefined;
  }

  // ─── Ticket operations ────────────────────────────────────────────────────

  addTicket(ticket: ParkingTicket): void {
    this.tickets.set(ticket.ticketId, ticket);
    if (ticket.status === TicketStatus.ACTIVE) {
      this.activeTicketsByPlate.set(ticket.vehicle.plateNumber, ticket.ticketId);
    }
  }

  getTicketById(ticketId: string): ParkingTicket | undefined {
    return this.tickets.get(ticketId);
  }

  getActiveTicketByPlate(plateNumber: string): ParkingTicket | undefined {
    const ticketId = this.activeTicketsByPlate.get(plateNumber);
    return ticketId ? this.tickets.get(ticketId) : undefined;
  }

  /**
   * Persist changes to a ticket. When the ticket is COMPLETED, remove it
   * from the active-session index so the spot is ready for re-allocation.
   */
  updateTicket(ticket: ParkingTicket): void {
    this.tickets.set(ticket.ticketId, ticket);
    if (ticket.status === TicketStatus.COMPLETED) {
      this.activeTicketsByPlate.delete(ticket.vehicle.plateNumber);
    }
  }

  getAllActiveTickets(): ParkingTicket[] {
    return Array.from(this.tickets.values()).filter(
      (t) => t.status === TicketStatus.ACTIVE,
    );
  }

  // ─── Availability summary ─────────────────────────────────────────────────

  getAvailabilitySummary(): AvailabilityRecord {
    const summary: AvailabilityRecord = {};

    for (const spot of this.spots.values()) {
      const key = `Floor ${spot.floorNumber}`;
      if (!summary[key]) {
        summary[key] = {
          [SpotType.SMALL]: { total: 0, available: 0 },
          [SpotType.MEDIUM]: { total: 0, available: 0 },
          [SpotType.LARGE]: { total: 0, available: 0 },
        };
      }
      summary[key][spot.spotType].total += 1;
      if (!spot.isOccupied) {
        summary[key][spot.spotType].available += 1;
      }
    }

    return summary;
  }
}
