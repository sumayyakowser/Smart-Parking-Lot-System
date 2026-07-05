import { ParkingLotService } from '../../src/services/ParkingLotService';
import { InMemoryStore } from '../../src/db/InMemoryStore';
import { SpotAllocationService } from '../../src/services/SpotAllocationService';
import { FeeCalculationService } from '../../src/services/FeeCalculationService';
import { VehicleType } from '../../src/enums/VehicleType';
import { SpotType } from '../../src/enums/SpotType';
import { TicketStatus } from '../../src/enums/TicketStatus';
import { HttpError } from '../../src/utils/HttpError';
import { FloorConfig } from '../../src/config/parkingConfig';

const TEST_CONFIG: FloorConfig[] = [
  {
    floorNumber: 1,
    spots: [
      { type: SpotType.SMALL, count: 2 },
      { type: SpotType.MEDIUM, count: 2 },
      { type: SpotType.LARGE, count: 1 },
    ],
  },
];

function buildService(config = TEST_CONFIG) {
  const store = new InMemoryStore(config);
  const allocationService = new SpotAllocationService(store);
  const feeService = new FeeCalculationService();
  const service = new ParkingLotService(store, allocationService, feeService);
  return { service, store };
}

describe('ParkingLotService', () => {
  describe('checkIn', () => {
    it('should successfully check in a vehicle and return an ACTIVE ticket', async () => {
      const { service } = buildService();
      const ticket = await service.checkIn('ABC-123', VehicleType.CAR);

      expect(ticket.vehicle.plateNumber).toBe('ABC-123');
      expect(ticket.vehicle.vehicleType).toBe(VehicleType.CAR);
      expect(ticket.status).toBe(TicketStatus.ACTIVE);
      expect(ticket.spot).toBeDefined();
      expect(ticket.spot.spotType).toBe(SpotType.MEDIUM);
      expect(ticket.entryTime).toBeInstanceOf(Date);
      expect(ticket.ticketId).toMatch(/^TKT-/);
    });

    it('should assign distinct spots to multiple concurrent check-ins', async () => {
      const { service } = buildService();
      const [t1, t2] = await Promise.all([
        service.checkIn('CAR-001', VehicleType.CAR),
        service.checkIn('CAR-002', VehicleType.CAR),
      ]);
      expect(t1.spot.spotId).not.toBe(t2.spot.spotId);
    });

    it('should throw HTTP 409 when the same vehicle checks in twice', async () => {
      const { service } = buildService();
      await service.checkIn('DUP-001', VehicleType.CAR);

      await expect(service.checkIn('DUP-001', VehicleType.CAR)).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it('should throw HTTP 503 when no compatible spots are available', async () => {
      const { service, store } = buildService();
      // Fill all LARGE spots so BUS cannot park
      for (const s of store.getAvailableSpotsByType(SpotType.LARGE)) {
        store.occupySpot(s.spotId, 'DUMMY');
      }

      await expect(service.checkIn('BUS-001', VehicleType.BUS)).rejects.toMatchObject({
        statusCode: 503,
      });
    });

    it('should mark the allocated spot as occupied', async () => {
      const { service, store } = buildService();
      const ticket = await service.checkIn('ABC-123', VehicleType.CAR);
      const spot = store.getSpotById(ticket.spot.spotId);
      expect(spot!.isOccupied).toBe(true);
      expect(spot!.vehiclePlate).toBe('ABC-123');
    });
  });

  describe('checkOut', () => {
    it('should complete a session with a non-negative fee', async () => {
      const { service } = buildService();
      await service.checkIn('CAR-001', VehicleType.CAR);
      const result = await service.checkOut('CAR-001');

      expect(result.ticket.status).toBe(TicketStatus.COMPLETED);
      expect(result.ticket.exitTime).toBeInstanceOf(Date);
      expect(result.fee).toBeGreaterThanOrEqual(0);
      expect(result.duration.totalMinutes).toBeGreaterThanOrEqual(0);
    });

    it('should free the spot after check-out', async () => {
      const { service, store } = buildService();
      const ticket = await service.checkIn('CAR-001', VehicleType.CAR);
      await service.checkOut('CAR-001');

      const spot = store.getSpotById(ticket.spot.spotId);
      expect(spot!.isOccupied).toBe(false);
      expect(spot!.vehiclePlate).toBeUndefined();
    });

    it('should allow the freed spot to be reused by another vehicle', async () => {
      const { service, store } = buildService();
      const first = await service.checkIn('CAR-001', VehicleType.CAR);
      await service.checkOut('CAR-001');

      const second = await service.checkIn('CAR-002', VehicleType.CAR);
      const spot = store.getSpotById(second.spot.spotId);
      expect(spot!.isOccupied).toBe(true);
      // The freed spot should be reused (nearest-first allocation)
      expect(second.spot.spotId).toBe(first.spot.spotId);
    });

    it('should throw HTTP 404 when the vehicle is not in the lot', async () => {
      const { service } = buildService();
      await expect(service.checkOut('NOT-HERE')).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    it('should throw HTTP 404 for a second check-out attempt', async () => {
      const { service } = buildService();
      await service.checkIn('CAR-001', VehicleType.CAR);
      await service.checkOut('CAR-001');
      await expect(service.checkOut('CAR-001')).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });

  describe('getTicket', () => {
    it('should return the ticket by ID after check-in', async () => {
      const { service } = buildService();
      const ticket = await service.checkIn('CAR-001', VehicleType.CAR);
      const found = service.getTicket(ticket.ticketId);
      expect(found.ticketId).toBe(ticket.ticketId);
    });

    it('should throw HTTP 404 for an unknown ticket ID', () => {
      const { service } = buildService();
      expect(() => service.getTicket('TKT-UNKNOWN')).toThrow(HttpError);
      expect(() => service.getTicket('TKT-UNKNOWN')).toThrow(
        expect.objectContaining({ statusCode: 404 }),
      );
    });
  });

  describe('getActiveVehicles', () => {
    it('should list all currently parked vehicles', async () => {
      const { service } = buildService();
      await service.checkIn('MOTO-001', VehicleType.MOTORCYCLE);
      await service.checkIn('CAR-001', VehicleType.CAR);

      expect(service.getActiveVehicles()).toHaveLength(2);
    });

    it('should not include checked-out vehicles', async () => {
      const { service } = buildService();
      await service.checkIn('CAR-001', VehicleType.CAR);
      await service.checkOut('CAR-001');

      expect(service.getActiveVehicles()).toHaveLength(0);
    });
  });

  describe('getAvailability', () => {
    it('should show reduced availability after a check-in', async () => {
      const { service } = buildService();
      const before = service.getAvailability();
      const mediumBefore = before['Floor 1'][SpotType.MEDIUM].available;

      await service.checkIn('CAR-001', VehicleType.CAR);

      const after = service.getAvailability();
      expect(after['Floor 1'][SpotType.MEDIUM].available).toBe(mediumBefore - 1);
    });

    it('should restore availability after a check-out', async () => {
      const { service } = buildService();
      const initial = service.getAvailability()['Floor 1'][SpotType.MEDIUM].available;

      await service.checkIn('CAR-001', VehicleType.CAR);
      await service.checkOut('CAR-001');

      const restored = service.getAvailability()['Floor 1'][SpotType.MEDIUM].available;
      expect(restored).toBe(initial);
    });
  });

  describe('Concurrency — parallel check-ins', () => {
    it('should assign unique spots to 5 vehicles checking in simultaneously', async () => {
      const { service } = buildService([
        {
          floorNumber: 1,
          spots: [{ type: SpotType.MEDIUM, count: 5 }],
        },
      ]);

      const plates = ['C1', 'C2', 'C3', 'C4', 'C5'];
      const tickets = await Promise.all(
        plates.map((p) => service.checkIn(p, VehicleType.CAR)),
      );

      const spotIds = tickets.map((t) => t.spot.spotId);
      const unique = new Set(spotIds);
      expect(unique.size).toBe(5);
    });
  });
});
