import { ParkingSpot } from './ParkingSpot';

export interface ParkingFloor {
  floorNumber: number;
  spots: ParkingSpot[];
}
