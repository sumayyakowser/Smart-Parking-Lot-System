import { Router } from 'express';
import { ParkingController } from '../controllers/ParkingController';

export function createParkingRouter(controller: ParkingController): Router {
  const router = Router();

  /**
   * POST /api/parking/checkin
   * Body: { plateNumber: string, vehicleType: 'MOTORCYCLE' | 'CAR' | 'BUS' }
   */
  router.post('/checkin', controller.checkIn);

  /**
   * POST /api/parking/checkout
   * Body: { plateNumber: string }
   */
  router.post('/checkout', controller.checkOut);

  /**
   * GET /api/parking/availability
   * Returns real-time spot availability per floor and spot type.
   */
  router.get('/availability', controller.getAvailability);

  /**
   * GET /api/parking/active
   * Returns all vehicles currently parked.
   */
  router.get('/active', controller.getActiveVehicles);

  /**
   * GET /api/parking/ticket/:ticketId
   * Returns the full ticket record (active or completed).
   */
  router.get('/ticket/:ticketId', controller.getTicket);

  /**
   * GET /api/parking/vehicle/:plateNumber
   * Returns the active parking session for a plate number.
   */
  router.get('/vehicle/:plateNumber', controller.getVehicleStatus);

  return router;
}
