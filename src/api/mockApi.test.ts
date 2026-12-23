import { afterEach, describe, expect, it } from "vitest";
import { cancelBooking, configureMockApi, createBooking, getBookings, getWindows, resetMockApi } from "./mockApi";

describe("mock parking API", () => {
  afterEach(() => resetMockApi());

  it("returns seeded windows and decrements remaining spaces after a booking", async () => {
    configureMockApi({ latencyMs: [0, 0], failureRate: 0 });
    const date = "2030-05-12";
    const windows = await getWindows("sabarimala", date);
    const available = windows.find((item) => item.remainingSpaces >= 3);

    expect(windows).toHaveLength(4);
    expect(available).toBeDefined();
    await createBooking({
      groundId: "sabarimala",
      windowId: available!.id,
      date,
      name: "Anu",
      phone: "9876543210",
      vehicle: "KL 01 AB 1234",
      spaces: 3,
    }, "attempt-success");

    const refreshed = await getWindows("sabarimala", date);
    expect(refreshed.find((item) => item.id === available!.id)?.remainingSpaces).toBe(
      available!.remainingSpaces - 3,
    );
  });

  it("rejects requests that exceed the remaining capacity", async () => {
    configureMockApi({ latencyMs: [0, 0], failureRate: 0 });
    const date = "2030-05-12";
    const available = (await getWindows("guruvayur", date)).find((item) => item.remainingSpaces > 0)!;

    await expect(
      createBooking({
        groundId: "guruvayur",
        windowId: available.id,
        date,
        name: "Anu",
        phone: "9876543210",
        vehicle: "KL 01 AB 1234",
        spaces: available.remainingSpaces + 1,
      }, "attempt-too-many"),
    ).rejects.toThrow("There are not enough spaces");
  });

  it("returns the existing booking when a retry follows a lost response", async () => {
    configureMockApi({ latencyMs: [0, 0], failureRate: 0 });
    const date = "2030-05-12";
    const window = (await getWindows("sabarimala", date)).find((item) => item.remainingSpaces >= 2)!;
    const request = {
      groundId: "sabarimala",
      windowId: window.id,
      date,
      name: "Anu",
      phone: "9876543210",
      vehicle: "KL 01 AB 1234",
      spaces: 2,
    };
    configureMockApi({ failureRate: 1 });

    await expect(createBooking(request, "same-attempt")).rejects.toThrow("connection was interrupted");
    configureMockApi({ failureRate: 0 });
    const retriedBooking = await createBooking(request, "same-attempt");
    const refreshed = await getWindows("sabarimala", date);

    expect(refreshed.find((item) => item.id === window.id)?.remainingSpaces).toBe(window.remainingSpaces - 2);
    expect(retriedBooking.id).toMatch(/^TDB-/);
  });

  it("restores spaces on confirmed cancellation and leaves bookings active on failure", async () => {
    configureMockApi({ latencyMs: [0, 0], failureRate: 0 });
    const date = "2030-05-12";
    const window = (await getWindows("sabarimala", date)).find((item) => item.remainingSpaces >= 2)!;
    const booking = await createBooking({
      groundId: "sabarimala",
      windowId: window.id,
      date,
      name: "Anu",
      phone: "9876543210",
      vehicle: "KL 01 AB 1234",
      spaces: 2,
    }, "cancel-test");

    configureMockApi({ failureRate: 1 });
    await expect(cancelBooking(booking.id)).rejects.toThrow("connection was interrupted");
    configureMockApi({ failureRate: 0 });
    expect((await getBookings("+91 9876543210"))[0].status).toBe("confirmed");

    const cancelled = await cancelBooking(booking.id);
    expect(cancelled.status).toBe("cancelled");
    expect((await getBookings("9876543210"))[0].status).toBe("cancelled");
    expect((await getWindows("sabarimala", date)).find((item) => item.id === window.id)?.remainingSpaces).toBe(
      window.remainingSpaces,
    );
  });
});
