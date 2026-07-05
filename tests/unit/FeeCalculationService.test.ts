import { FeeCalculationService } from '../../src/services/FeeCalculationService';
import { VehicleType } from '../../src/enums/VehicleType';

describe('FeeCalculationService', () => {
  let service: FeeCalculationService;

  beforeEach(() => {
    service = new FeeCalculationService();
  });

  describe('calculateFee', () => {
    it('should return 0 for stays within the free grace period (< 30 min)', () => {
      const entry = new Date('2024-01-01T10:00:00Z');
      const exit  = new Date('2024-01-01T10:29:00Z');
      expect(service.calculateFee(VehicleType.CAR, entry, exit)).toBe(0);
    });

    it('should return 0 for exactly 30 minutes', () => {
      const entry = new Date('2024-01-01T10:00:00Z');
      const exit  = new Date('2024-01-01T10:30:00Z');
      expect(service.calculateFee(VehicleType.CAR, entry, exit)).toBe(0);
    });

    it('should charge 1 hour for 31 minutes total (1 min past grace period)', () => {
      const entry = new Date('2024-01-01T10:00:00Z');
      const exit  = new Date('2024-01-01T10:31:00Z');
      // 1 chargeable min → ceil(1/60) = 1 hr → $5.00
      expect(service.calculateFee(VehicleType.CAR, entry, exit)).toBe(5.0);
    });

    it('should charge 1 hour for 90 minutes total (exactly 1 chargeable hour)', () => {
      const entry = new Date('2024-01-01T10:00:00Z');
      const exit  = new Date('2024-01-01T11:30:00Z');
      // 60 chargeable mins → ceil(60/60) = 1 hr → $5.00
      expect(service.calculateFee(VehicleType.CAR, entry, exit)).toBe(5.0);
    });

    it('should charge 2 hours for 121 minutes total (1 min into second chargeable hour)', () => {
      const entry = new Date('2024-01-01T10:00:00Z');
      const exit  = new Date('2024-01-01T12:01:00Z');
      // 91 chargeable mins → ceil(91/60) = 2 hrs → $10.00
      expect(service.calculateFee(VehicleType.CAR, entry, exit)).toBe(10.0);
    });

    it('should apply MOTORCYCLE rate ($2/hr)', () => {
      const entry = new Date('2024-01-01T10:00:00Z');
      const exit  = new Date('2024-01-01T11:31:00Z');
      // 91 total → 61 chargeable → ceil(61/60) = 2 hrs → $4.00
      expect(service.calculateFee(VehicleType.MOTORCYCLE, entry, exit)).toBe(4.0);
    });

    it('should apply BUS rate ($10/hr)', () => {
      const entry = new Date('2024-01-01T10:00:00Z');
      const exit  = new Date('2024-01-01T11:00:00Z');
      // 60 total → 30 chargeable → ceil(30/60) = 1 hr → $10.00
      expect(service.calculateFee(VehicleType.BUS, entry, exit)).toBe(10.0);
    });

    it('should charge a full day (8 chargeable hours) correctly for CAR', () => {
      const entry = new Date('2024-01-01T08:00:00Z');
      const exit  = new Date('2024-01-01T16:30:00Z');
      // 510 total → 480 chargeable → ceil(480/60) = 8 hrs → $40.00
      expect(service.calculateFee(VehicleType.CAR, entry, exit)).toBe(40.0);
    });
  });

  describe('getDurationSummary', () => {
    it('should return correct hours and minutes', () => {
      const entry = new Date('2024-01-01T10:00:00Z');
      const exit  = new Date('2024-01-01T12:45:00Z');
      const summary = service.getDurationSummary(entry, exit);
      expect(summary.hours).toBe(2);
      expect(summary.minutes).toBe(45);
      expect(summary.totalMinutes).toBe(165);
    });

    it('should return 0 hours 0 minutes for same time', () => {
      const time = new Date('2024-01-01T10:00:00Z');
      const summary = service.getDurationSummary(time, time);
      expect(summary.hours).toBe(0);
      expect(summary.minutes).toBe(0);
      expect(summary.totalMinutes).toBe(0);
    });
  });
});
