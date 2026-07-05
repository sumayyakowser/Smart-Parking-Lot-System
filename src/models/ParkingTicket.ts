import { TicketStatus } from '../enums/TicketStatus';
import { Vehicle } from './Vehicle';
import { ParkingSpot } from './ParkingSpot';

export interface ParkingTicket {
  ticketId: string;
  vehicle: Vehicle;
  spot: ParkingSpot;
  entryTime: Date;
  exitTime?: Date;
  fee?: number;
  status: TicketStatus;
}
