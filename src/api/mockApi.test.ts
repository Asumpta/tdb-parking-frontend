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
      phone: "5123456789",
      vehicle: "KL 01 AB 1234",
      spaces: 3,
    }, "attempt-success");

    const refreshed = await getWindows("sabarimala", date);
    expect(refreshed.find((item) => item.id === available!.id)?.remainingSpaces).toBe(
      available!.remainingSpaces - 3,
    );
  });

  it("accepts mobile numbers starting with 5 through 9 and rejects prefixes 1 through 4", async () => {
    configureMockApi({ latencyMs: [0, 0], failureRate: 0 });
    const date = "2030-05-12";
    const window = (await getWindows("sabarimala", date))[0];
    const invalidRequest = {
      groundId: "sabarimala",
      windowId: window.id,
      date,
      name: "Anu",
      phone: "4123456789",
      vehicle: "KL 01 AB 1234",
      spaces: 1,
    };

    await expect(createBooking(invalidRequest, "invalid-mobile")).rejects.toThrow("starting with 5 to 9");
    await expect(getBookings("+91 5123456789")).resolves.toEqual([]);
    for (const firstDigit of ["1", "2", "3", "4"]) {
      await expect(getBookings(`${firstDigit}123456789`)).rejects.toThrow("starting with 5 to 9");
    }
  });

  it("rejects visitor names containing digits or punctuation", async () => {
    configureMockApi({ latencyMs: [0, 0], failureRate: 0 });
    const date = "2030-05-12";
    const window = (await getWindows("sabarimala", date))[0];

    await expect(createBooking({
      groundId: "sabarimala",
      windowId: window.id,
      date,
      name: "John123",
      phone: "9567542055",
      vehicle: "KL 01 AB 1234",
      spaces: 1,
    }, "invalid-name")).rejects.toThrow("letters, spaces, and apostrophes");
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
