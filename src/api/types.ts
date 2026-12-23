export interface Ground {
  id: string;
  name: string;
  region: string;
  description: string;
  capacity: number;
}

export interface ParkingWindow {
  id: string;
  groundId: string;
  date: string;
  startTime: string;
  endTime: string;
  capacity: number;
  remainingSpaces: number;
}

export interface BookingRequest {
  groundId: string;
  windowId: string;
  date: string;
  name: string;
  phone: string;
  vehicle: string;
  spaces: number;
}

export interface Booking extends BookingRequest {
  id: string;
  status: "confirmed" | "cancelled";
  createdAt: string;
  startTime: string;
  endTime: string;
}

export interface MockApiConfig {
  latencyMs: [number, number];
  failureRate: number;
}
