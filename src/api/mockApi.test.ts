import { afterEach, describe, expect, it } from "vitest";
import { configureMockApi, createBooking, getWindows, resetMockApi } from "./mockApi";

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
    });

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
      }),
    ).rejects.toThrow("There are not enough spaces");
  });
});
