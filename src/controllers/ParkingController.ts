import { Request, Response, NextFunction } from 'express';
import { ParkingLotService } from '../services/ParkingLotService';
import { VehicleType } from '../enums/VehicleType';
import { HttpError } from '../utils/HttpError';

export class ParkingController {
  constructor(private readonly parkingLotService: ParkingLotService) {}

  // POST /api/parking/checkin
  checkIn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { plateNumber, vehicleType } = req.body as Record<string, unknown>;

      if (!plateNumber || typeof plateNumber !== 'string' || !plateNumber.trim()) {
        throw new HttpError(400, 'plateNumber is required and must be a non-empty string');
      }
      if (!vehicleType || !Object.values(VehicleType).includes(vehicleType as VehicleType)) {
        throw new HttpError(
          400,
          `vehicleType must be one of: ${Object.values(VehicleType).join(', ')}`,
        );
      }

      const ticket = await this.parkingLotService.checkIn(
        (plateNumber as string).trim().toUpperCase(),
        vehicleType as VehicleType,
      );

      res.status(201).json({
        success: true,
        message: 'Vehicle checked in successfully',
        data: {
          ticketId: ticket.ticketId,
          plateNumber: ticket.vehicle.plateNumber,
          vehicleType: ticket.vehicle.vehicleType,
          spotId: ticket.spot.spotId,
          floor: ticket.spot.floorNumber,
          spotType: ticket.spot.spotType,
          entryTime: ticket.entryTime,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  // POST /api/parking/checkout
  checkOut = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { plateNumber } = req.body as Record<string, unknown>;

      if (!plateNumber || typeof plateNumber !== 'string' || !plateNumber.trim()) {
        throw new HttpError(400, 'plateNumber is required and must be a non-empty string');
      }

      const result = await this.parkingLotService.checkOut(
        (plateNumber as string).trim().toUpperCase(),
      );

      res.status(200).json({
        success: true,
        message: 'Vehicle checked out successfully',
        data: {
          ticketId: result.ticket.ticketId,
          plateNumber: result.ticket.vehicle.plateNumber,
          vehicleType: result.ticket.vehicle.vehicleType,
          spotId: result.ticket.spot.spotId,
          entryTime: result.ticket.entryTime,
          exitTime: result.ticket.exitTime,
          duration: result.duration,
          fee: result.fee,
          currency: 'USD',
        },
      });
    } catch (error) {
      next(error);
    }
  };

  // GET /api/parking/availability
  getAvailability = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const availability = this.parkingLotService.getAvailability();
      res.status(200).json({ success: true, data: availability });
    } catch (error) {
      next(error);
    }
  };

  // GET /api/parking/active
  getActiveVehicles = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const activeTickets = this.parkingLotService.getActiveVehicles();
      res.status(200).json({
        success: true,
        count: activeTickets.length,
        data: activeTickets.map((t) => ({
          ticketId: t.ticketId,
          plateNumber: t.vehicle.plateNumber,
          vehicleType: t.vehicle.vehicleType,
          spotId: t.spot.spotId,
          floor: t.spot.floorNumber,
          spotType: t.spot.spotType,
          entryTime: t.entryTime,
        })),
      });
    } catch (error) {
      next(error);
    }
  };

  // GET /api/parking/ticket/:ticketId
  getTicket = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { ticketId } = req.params;
      const ticket = this.parkingLotService.getTicket(ticketId);
      res.status(200).json({ success: true, data: ticket });
    } catch (error) {
      next(error);
    }
  };

  // GET /api/parking/vehicle/:plateNumber
  getVehicleStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { plateNumber } = req.params;
      const ticket = this.parkingLotService.getActiveTicketByPlate(
        plateNumber.trim().toUpperCase(),
      );
      res.status(200).json({ success: true, data: ticket });
    } catch (error) {
      next(error);
    }
  };
}
