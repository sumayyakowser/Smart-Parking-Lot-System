import express, { Application } from 'express';
import { InMemoryStore } from './db/InMemoryStore';
import { SpotAllocationService } from './services/SpotAllocationService';
import { FeeCalculationService } from './services/FeeCalculationService';
import { ParkingLotService } from './services/ParkingLotService';
import { ParkingController } from './controllers/ParkingController';
import { createParkingRouter } from './routes/parkingRoutes';
import { errorHandler } from './middleware/errorHandler';

/**
 * Factory function that wires up the Express application.
 * Exported separately from server.ts so it can be imported cleanly in tests.
 */
export function createApp(): Application {
  const app = express();

  app.use(express.json());

  // ── Dependency injection ──────────────────────────────────────────────────
  const store = new InMemoryStore();
  const allocationService = new SpotAllocationService(store);
  const feeService = new FeeCalculationService();
  const parkingLotService = new ParkingLotService(store, allocationService, feeService);
  const controller = new ParkingController(parkingLotService);

  // ── Routes ────────────────────────────────────────────────────────────────
  app.use('/api/parking', createParkingRouter(controller));

  app.get('/health', (_req, res) => {
    res.json({ status: 'healthy', timestamp: new Date().toISOString() });
  });

  // 404 fallthrough
  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 404, message: 'Route not found' },
    });
  });

  // Central error handler (must have 4 parameters)
  app.use(errorHandler);

  return app;
}
