import type { Booking, BookingRequest, Ground, MockApiConfig, ParkingWindow } from "./types";
import { invalidMobileNumberMessage, isValidMobileNumber, normalizeMobileNumber } from "./phoneNumber";
import { invalidVisitorNameMessage, isValidVisitorName } from "./visitorName";

const grounds: Ground[] = [
  {
    id: "sabarimala",
    name: "Sabarimala",
    region: "Pathanamthitta",
    description: "A sacred journey through the Western Ghats.",
    capacity: 180,
  },
  {
    id: "guruvayur",
    name: "Guruvayur",
    region: "Thrissur",
    description: "A peaceful visit to the temple of Guruvayurappan.",
    capacity: 120,
  },
  {
    id: "padmanabhaswamy",
    name: "Sree Padmanabhaswamy",
    region: "Thiruvananthapuram",
    description: "Arrive with ease in the heart of the capital.",
    capacity: 96,
  },
  {
    id: "ettumanoor",
    name: "Ettumanoor Mahadeva",
    region: "Kottayam",
    description: "A comfortable start to your temple visit.",
    capacity: 84,
  },
];

const defaultConfig: MockApiConfig = { latencyMs: [200, 1500], failureRate: 0.2 };
let config = { ...defaultConfig };
const inventory = new Map<string, ParkingWindow[]>();
const bookings = new Map<string, Booking>();
const idempotentBookings = new Map<string, { fingerprint: string; booking: Booking }>();

export function configureMockApi(overrides: Partial<MockApiConfig>): void {
  config = { ...config, ...overrides };
}

export function resetMockApi(): void {
  config = { ...defaultConfig };
  inventory.clear();
  bookings.clear();
  idempotentBookings.clear();
}

function network<T>(operation: () => T, mayLoseResponseAfterCommit = false): Promise<T> {
  const [minimum, maximum] = config.latencyMs;
  const delay = minimum + Math.random() * (maximum - minimum);

  return new Promise((resolve, reject) => {
    window.setTimeout(() => {
      const shouldFail = Math.random() < config.failureRate;
      if (shouldFail && !mayLoseResponseAfterCommit) {
        reject(new Error("The connection was interrupted. Please try again."));
        return;
      }

      try {
        const result = operation();
        if (shouldFail) reject(new Error("The connection was interrupted. Please try again."));
        else resolve(result);
      } catch (error) {
        reject(error);
      }
    }, delay);
  });
}

function seedWindows(groundId: string, date: string): ParkingWindow[] {
  const key = `${groundId}:${date}`;
  const existing = inventory.get(key);
  if (existing) return existing;

  const slots = ["06:00", "09:00", "12:00", "15:00"].map((startTime, index) => {
    const capacity = 10;
    const isFull = (index + date.charCodeAt(date.length - 1)) % 5 === 0;
    const remainingSpaces = isFull ? 0 : 7 + ((index * 3 + date.charCodeAt(date.length - 2)) % 4);
    const hour = Number(startTime.slice(0, 2));

    return {
      id: `${groundId}-${date}-${startTime.replace(":", "")}`,
      groundId,
      date,
      startTime,
      endTime: `${String(hour + 2).padStart(2, "0")}:00`,
      capacity,
      remainingSpaces,
    };
  });

  inventory.set(key, slots);
  return slots;
}

function windowHasStarted(date: string, startTime: string): boolean {
  return new Date(`${date}T${startTime}:00+05:30`).getTime() <= Date.now();
}

export function getGrounds(): Promise<Ground[]> {
  return network(() => grounds.map((ground) => ({ ...ground })));
}

export function getWindows(groundId: string, date: string): Promise<ParkingWindow[]> {
  return network(() => {
    if (!grounds.some((ground) => ground.id === groundId)) {
      throw new Error("This parking ground could not be found.");
    }

    return seedWindows(groundId, date).map((parkingWindow) => ({ ...parkingWindow }));
  });
}

export function createBooking(request: BookingRequest, idempotencyKey: string): Promise<Booking> {
  return network(() => {
    if (!isValidVisitorName(request.name)) throw new Error(invalidVisitorNameMessage);
    if (!isValidMobileNumber(request.phone)) throw new Error(invalidMobileNumberMessage);
    if (!idempotencyKey.trim()) throw new Error("A booking attempt identifier is required.");
    const fingerprint = JSON.stringify(request);
    const previous = idempotentBookings.get(idempotencyKey);
    if (previous) {
      if (previous.fingerprint !== fingerprint) {
        throw new Error("This booking attempt was already submitted with different details.");
      }
      return { ...previous.booking };
    }

    const parkingWindow = seedWindows(request.groundId, request.date).find(
      (item) => item.id === request.windowId,
    );

    if (!parkingWindow) throw new Error("This parking window is no longer available.");
    if (request.spaces < 1 || request.spaces > parkingWindow.remainingSpaces) {
      throw new Error("There are not enough spaces left in this window.");
    }
    if (windowHasStarted(request.date, parkingWindow.startTime)) {
      throw new Error("This parking window has already started.");
    }

    parkingWindow.remainingSpaces -= request.spaces;
    const booking: Booking = {
      ...request,
      id: `TDB-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      status: "confirmed",
      createdAt: new Date().toISOString(),
      startTime: parkingWindow.startTime,
      endTime: parkingWindow.endTime,
    };
    bookings.set(booking.id, booking);
    idempotentBookings.set(idempotencyKey, { fingerprint, booking });
    return { ...booking };
  }, true);
}

export function getBookings(phone: string): Promise<Booking[]> {
  return network(() => {
    const normalized = normalizeMobileNumber(phone);
    if (!isValidMobileNumber(normalized)) throw new Error(invalidMobileNumberMessage);
    return [...bookings.values()]
      .filter((booking) => normalizeMobileNumber(booking.phone) === normalized)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map((booking) => ({ ...booking }));
  });
}

export function cancelBooking(bookingId: string): Promise<Booking> {
  return network(() => {
    const booking = bookings.get(bookingId);
    if (!booking) throw new Error("This booking could not be found.");
    if (booking.status === "cancelled") return { ...booking };
    if (windowHasStarted(booking.date, booking.startTime)) {
      throw new Error("This parking window has already started and can no longer be cancelled.");
    }

    const parkingWindow = seedWindows(booking.groundId, booking.date).find(
      (item) => item.id === booking.windowId,
    );
    if (!parkingWindow) throw new Error("The parking window could not be restored.");
    parkingWindow.remainingSpaces = Math.min(
      parkingWindow.capacity,
      parkingWindow.remainingSpaces + booking.spaces,
    );
    const cancelled = { ...booking, status: "cancelled" as const };
    bookings.set(bookingId, cancelled);
    return { ...cancelled };
  });
}
