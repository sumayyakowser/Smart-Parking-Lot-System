import { SpotType } from '../enums/SpotType';

export interface ParkingSpot {
  spotId: string;
  floorNumber: number;
  spotNumber: number;
  spotType: SpotType;
  isOccupied: boolean;
  vehiclePlate?: string;
}
