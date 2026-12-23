import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ground, ParkingWindow } from "./api/types";

const api = vi.hoisted(() => ({
  getGrounds: vi.fn(),
  getWindows: vi.fn(),
  createBooking: vi.fn(),
}));

vi.mock("./api/mockApi", () => api);

import App from "./App";

const grounds: Ground[] = [
  { id: "sabarimala", name: "Sabarimala", region: "Pathanamthitta", description: "Hill shrine.", capacity: 80 },
  { id: "guruvayur", name: "Guruvayur", region: "Thrissur", description: "Temple town.", capacity: 60 },
];

function localDate(offset = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parkingWindow(groundId: string, date: string, startTime: string): ParkingWindow {
  return {
    id: `${groundId}-${date}-${startTime}`,
    groundId,
    date,
    startTime,
    endTime: "10:00",
    capacity: 10,
    remainingSpaces: 7,
  };
}

beforeEach(() => {
  api.getGrounds.mockResolvedValue(grounds);
  api.getWindows.mockImplementation((groundId: string, date: string) =>
    Promise.resolve([parkingWindow(groundId, date, "09:00")]),
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.history.replaceState({}, "", "/");
});

describe("shareable parking filters", () => {
  it("restores ground and date from a shared link and follows browser back navigation", async () => {
    const sharedDate = localDate(2);
    const previousDate = localDate(1);
    window.history.replaceState({}, "", `/?ground=guruvayur&date=${sharedDate}`);

    render(<App />);
    const groundSelect = await screen.findByRole("combobox", { name: "PARKING GROUND" });
    const dateInput = screen.getByLabelText("DATE OF VISIT");
    expect(groundSelect).toHaveValue("guruvayur");
    expect(dateInput).toHaveValue(sharedDate);
    await waitFor(() => expect(api.getWindows).toHaveBeenCalledWith("guruvayur", sharedDate));

    fireEvent.change(dateInput, { target: { value: previousDate } });
    expect(window.location.search).toContain(`date=${previousDate}`);

    act(() => {
      window.history.replaceState({}, "", `/?ground=guruvayur&date=${sharedDate}`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(dateInput).toHaveValue(sharedDate);
  });

  it("does not let an older, slower windows response replace the current selection", async () => {
    const olderDate = localDate();
    const currentDate = localDate(1);
    let resolveOlder!: (value: ParkingWindow[]) => void;
    api.getWindows.mockImplementation((groundId: string, date: string) =>
      date === olderDate
        ? new Promise<ParkingWindow[]>((resolve) => { resolveOlder = resolve; })
        : Promise.resolve([parkingWindow(groundId, date, "12:00")]),
    );
    render(<App />);

    const dateInput = await screen.findByLabelText("DATE OF VISIT");
    await waitFor(() => expect(resolveOlder).toBeTypeOf("function"));
    fireEvent.change(dateInput, { target: { value: currentDate } });
    await waitFor(() => expect(document.querySelector(".window-time")?.textContent).toContain("12:00"));

    await act(async () => {
      resolveOlder([parkingWindow("sabarimala", olderDate, "08:00")]);
    });
    expect(document.querySelector(".window-time")?.textContent).not.toContain("08:00");
    expect(document.querySelector(".window-time")?.textContent).toContain("12:00");
  });
});
