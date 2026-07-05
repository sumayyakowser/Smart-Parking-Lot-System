import { SpotAllocationService } from '../../src/services/SpotAllocationService';
import { InMemoryStore } from '../../src/db/InMemoryStore';
import { VehicleType } from '../../src/enums/VehicleType';
import { SpotType } from '../../src/enums/SpotType';
import { FloorConfig } from '../../src/config/parkingConfig';

/** Small deterministic parking lot used across all tests. */
const TEST_CONFIG: FloorConfig[] = [
  {
    floorNumber: 1,
    spots: [
      { type: SpotType.SMALL, count: 2 },
      { type: SpotType.MEDIUM, count: 2 },
      { type: SpotType.LARGE, count: 1 },
    ],
  },
  {
    floorNumber: 2,
    spots: [
      { type: SpotType.SMALL, count: 2 },
      { type: SpotType.MEDIUM, count: 2 },
      { type: SpotType.LARGE, count: 1 },
    ],
  },
];

describe('SpotAllocationService', () => {
  let store: InMemoryStore;
  let service: SpotAllocationService;

  beforeEach(() => {
    store   = new InMemoryStore(TEST_CONFIG);
    service = new SpotAllocationService(store);
  });

  describe('findAvailableSpot', () => {
    it('should allocate a SMALL spot for MOTORCYCLE', () => {
      const spot = service.findAvailableSpot(VehicleType.MOTORCYCLE);
      expect(spot).not.toBeNull();
      expect(spot!.spotType).toBe(SpotType.SMALL);
    });

    it('should allocate a MEDIUM spot for CAR', () => {
      const spot = service.findAvailableSpot(VehicleType.CAR);
      expect(spot).not.toBeNull();
      expect(spot!.spotType).toBe(SpotType.MEDIUM);
    });

    it('should allocate a LARGE spot for BUS', () => {
      const spot = service.findAvailableSpot(VehicleType.BUS);
      expect(spot).not.toBeNull();
      expect(spot!.spotType).toBe(SpotType.LARGE);
    });

    it('should prefer the lowest floor when allocating', () => {
      const spot = service.findAvailableSpot(VehicleType.CAR);
      expect(spot!.floorNumber).toBe(1);
    });

    it('should prefer the lowest spot number on the same floor', () => {
      const spot = service.findAvailableSpot(VehicleType.CAR);
      expect(spot!.spotNumber).toBe(1);
    });

    it('should fall back to MEDIUM when all SMALL spots are full (MOTORCYCLE)', () => {
      const smallSpots = store.getAvailableSpotsByType(SpotType.SMALL);
      for (const s of smallSpots) store.occupySpot(s.spotId, 'DUMMY');

      const spot = service.findAvailableSpot(VehicleType.MOTORCYCLE);
      expect(spot).not.toBeNull();
      expect(spot!.spotType).toBe(SpotType.MEDIUM);
    });

    it('should fall back to LARGE when MEDIUM spots are also full (MOTORCYCLE)', () => {
      for (const s of store.getAvailableSpotsByType(SpotType.SMALL))  store.occupySpot(s.spotId, 'D1');
      for (const s of store.getAvailableSpotsByType(SpotType.MEDIUM)) store.occupySpot(s.spotId, 'D2');

      const spot = service.findAvailableSpot(VehicleType.MOTORCYCLE);
      expect(spot).not.toBeNull();
      expect(spot!.spotType).toBe(SpotType.LARGE);
    });

    it('should fall back to LARGE when MEDIUM spots are full (CAR)', () => {
      for (const s of store.getAvailableSpotsByType(SpotType.MEDIUM)) store.occupySpot(s.spotId, 'D1');

      const spot = service.findAvailableSpot(VehicleType.CAR);
      expect(spot).not.toBeNull();
      expect(spot!.spotType).toBe(SpotType.LARGE);
    });

    it('should return null when no compatible spots are available (BUS)', () => {
      for (const s of store.getAvailableSpotsByType(SpotType.LARGE)) store.occupySpot(s.spotId, 'D1');

      const spot = service.findAvailableSpot(VehicleType.BUS);
      expect(spot).toBeNull();
    });

    it('should return null when the entire lot is full', () => {
      for (const s of store.getAllSpots()) store.occupySpot(s.spotId, 'FULL');

      expect(service.findAvailableSpot(VehicleType.MOTORCYCLE)).toBeNull();
      expect(service.findAvailableSpot(VehicleType.CAR)).toBeNull();
      expect(service.findAvailableSpot(VehicleType.BUS)).toBeNull();
    });
  });

  describe('canAccommodate', () => {
    it('should return true when spots are available', () => {
      expect(service.canAccommodate(VehicleType.CAR)).toBe(true);
    });

    it('should return false when no compatible spots remain', () => {
      for (const s of store.getAvailableSpotsByType(SpotType.LARGE)) store.occupySpot(s.spotId, 'D1');
      expect(service.canAccommodate(VehicleType.BUS)).toBe(false);
    });
  });

  describe('getAvailableCountByType', () => {
    it('should return total count before any occupation', () => {
      // 2 SMALL per floor × 2 floors = 4
      expect(service.getAvailableCountByType(SpotType.SMALL)).toBe(4);
    });

    it('should decrease after spots are occupied', () => {
      const [spot] = store.getAvailableSpotsByType(SpotType.SMALL);
      store.occupySpot(spot.spotId, 'ABC');
      expect(service.getAvailableCountByType(SpotType.SMALL)).toBe(3);
    });
  });
});
