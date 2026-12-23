import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Booking, Ground, ParkingWindow } from "./api/types";

const api = vi.hoisted(() => ({
  getGrounds: vi.fn(),
  getWindows: vi.fn(),
  createBooking: vi.fn(),
  getBookings: vi.fn(),
  cancelBooking: vi.fn(),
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
  window.localStorage.removeItem("tdb-parking-language");
  document.documentElement.lang = "en";
  api.getGrounds.mockResolvedValue(grounds);
  api.getBookings.mockResolvedValue([]);
  api.cancelBooking.mockResolvedValue({});
  api.getWindows.mockImplementation((groundId: string, date: string) =>
    Promise.resolve([parkingWindow(groundId, date, "09:00")]),
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.localStorage.removeItem("tdb-parking-language");
  document.documentElement.lang = "en";
  window.history.replaceState({}, "", "/");
});

describe("shareable parking filters", () => {
  it("labels the service as TDB Parking", () => {
    render(<App />);

    expect(screen.getAllByRole("link", { name: "TDB Parking home" })).toHaveLength(2);
    expect(screen.getByText("PILGRIM VEHICLE PARKING", { selector: ".brand-name small" })).toBeInTheDocument();
  });

  it("keeps time-slot skeletons visible until ground and window data load", async () => {
    let resolveGrounds!: (result: Ground[]) => void;
    let resolveWindows!: (result: ParkingWindow[]) => void;
    api.getGrounds.mockImplementation(() => new Promise<Ground[]>((resolve) => { resolveGrounds = resolve; }));
    api.getWindows.mockImplementation(() => new Promise<ParkingWindow[]>((resolve) => { resolveWindows = resolve; }));
    render(<App />);

    expect(document.querySelector(".ground-loading-skeleton")).toBeInTheDocument();
    expect(document.querySelectorAll(".window-skeleton")).toHaveLength(4);
    expect(document.querySelector(".empty-state")).not.toBeInTheDocument();

    await act(async () => resolveGrounds(grounds));
    await waitFor(() => expect(resolveWindows).toBeTypeOf("function"));
    expect(document.querySelectorAll(".window-skeleton")).toHaveLength(4);

    const date = (screen.getByLabelText("DATE OF VISIT") as HTMLInputElement).value;
    await act(async () => resolveWindows([parkingWindow("sabarimala", date, "16:00")]));
    expect(await screen.findByRole("listitem")).toBeInTheDocument();
    expect(document.querySelector(".window-skeleton")).not.toBeInTheDocument();
  });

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

  it("creates a WhatsApp share link with the selected ground and date", async () => {
    const sharedDate = localDate(2);
    window.history.replaceState({}, "", `/?ground=guruvayur&date=${sharedDate}`);

    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Choose" }));
    const shareLink = await screen.findByRole("link", { name: "Share on WhatsApp" });
    const whatsappUrl = new URL(shareLink.getAttribute("href")!);
    const message = whatsappUrl.searchParams.get("text") || "";
    const visitUrlMatch = message.match(/https?:\/\/\S+/);

    expect(whatsappUrl.origin).toBe("https://wa.me");
    expect(message).toContain("Guruvayur");
    expect(message).toContain("09:00");
    expect(message).toContain("10:00");
    expect(visitUrlMatch).not.toBeNull();
    const visitUrl = new URL(visitUrlMatch![0]);
    expect(visitUrl.searchParams.get("ground")).toBe("guruvayur");
    expect(visitUrl.searchParams.get("date")).toBe(sharedDate);
    expect(visitUrl.searchParams.has("window")).toBe(false);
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

describe("mobile number validation", () => {
  it("limits booking phone input to ten digits and rejects prefixes 1 through 4", async () => {
    const date = localDate(1);
    api.getWindows.mockImplementation((groundId: string, requestedDate: string) =>
      Promise.resolve([parkingWindow(groundId, requestedDate, "16:00")]),
    );
    render(<App />);

    fireEvent.change(await screen.findByLabelText("DATE OF VISIT"), { target: { value: date } });
    await waitFor(() => expect(document.querySelector(".window-time")?.textContent).toContain("16:00"));
    fireEvent.click(await screen.findByRole("button", { name: "Choose" }));

    fireEvent.change(screen.getByLabelText("YOUR NAME"), { target: { value: "Anu" } });
    const phoneInput = screen.getByLabelText("PHONE NUMBER", { selector: "#visitor-phone" });
    fireEvent.change(phoneInput, { target: { value: "4123456789012" } });
    expect(phoneInput).toHaveValue("4123456789");
    fireEvent.change(screen.getByLabelText("VEHICLE REGISTRATION"), { target: { value: "KL 01 AB 1234" } });

    const bookingForm = screen.getByLabelText("YOUR NAME").closest("form");
    if (!bookingForm) throw new Error("The booking form was not rendered.");
    fireEvent.submit(bookingForm);

    expect(await screen.findByRole("alert")).toHaveTextContent("starting with 5 to 9");
    expect(api.createBooking).not.toHaveBeenCalled();
  });

  it("limits booking lookup phone input to ten digits and rejects prefixes 1 through 4", async () => {
    render(<App />);

    const phoneInput = await screen.findByLabelText("PHONE NUMBER");
    fireEvent.change(phoneInput, { target: { value: "4123456789012" } });
    expect(phoneInput).toHaveValue("4123456789");
    fireEvent.click(screen.getByRole("button", { name: /find my bookings/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("starting with 5 to 9");
    expect(api.getBookings).not.toHaveBeenCalled();
  });
});

describe("visitor name validation", () => {
  it("rejects digits and punctuation in the booking name", async () => {
    const date = localDate(1);
    api.getWindows.mockImplementation((groundId: string, requestedDate: string) =>
      Promise.resolve([parkingWindow(groundId, requestedDate, "16:00")]),
    );
    render(<App />);

    fireEvent.change(await screen.findByLabelText("DATE OF VISIT"), { target: { value: date } });
    await waitFor(() => expect(document.querySelector(".window-time")?.textContent).toContain("16:00"));
    fireEvent.click(await screen.findByRole("button", { name: "Choose" }));
    fireEvent.change(screen.getByLabelText("YOUR NAME"), { target: { value: "John123" } });
    fireEvent.change(screen.getByLabelText("PHONE NUMBER", { selector: "#visitor-phone" }), { target: { value: "9567542055" } });
    fireEvent.change(screen.getByLabelText("VEHICLE REGISTRATION"), { target: { value: "KL 01 AB 1234" } });

    const bookingForm = screen.getByLabelText("YOUR NAME").closest("form");
    if (!bookingForm) throw new Error("The booking form was not rendered.");
    fireEvent.submit(bookingForm);

    expect(await screen.findByRole("alert")).toHaveTextContent("letters, spaces, and apostrophes");
    expect(api.createBooking).not.toHaveBeenCalled();
  });
});

describe("safe booking submission", () => {
  it("locks repeated submits and reuses the same attempt key after a lost response", async () => {
    const date = localDate(1);
    const createdBooking: Booking = {
      ...parkingWindow("sabarimala", date, "16:00"),
      windowId: `sabarimala-${date}-16:00`,
      name: "O'Connor",
      phone: "5123456789",
      vehicle: "KL 01 AB 1234",
      spaces: 1,
      id: "TDB-TEST1",
      status: "confirmed",
      createdAt: new Date().toISOString(),
      startTime: "16:00",
      endTime: "18:00",
    };
    api.getWindows.mockImplementation((groundId: string, requestedDate: string) =>
      Promise.resolve([parkingWindow(groundId, requestedDate, "16:00")]),
    );
    api.createBooking.mockRejectedValueOnce(new Error("The connection was interrupted. Please try again."))
      .mockResolvedValueOnce(createdBooking);

    render(<App />);
    const dateInput = await screen.findByLabelText("DATE OF VISIT");
    fireEvent.change(dateInput, { target: { value: date } });
    await waitFor(() => expect(document.querySelector(".window-time")?.textContent).toContain("16:00"));
    const chooseButton = await screen.findByRole("button", { name: "Choose" });
    fireEvent.click(chooseButton);
    fireEvent.change(screen.getByLabelText("YOUR NAME"), { target: { value: "O'Connor" } });
    fireEvent.change(screen.getByLabelText("PHONE NUMBER", { selector: "#visitor-phone" }), { target: { value: "5123456789" } });
    fireEvent.change(screen.getByLabelText("VEHICLE REGISTRATION"), { target: { value: "KL 01 AB 1234" } });

    const nameInput = screen.getByLabelText("YOUR NAME");
    const bookingForm = nameInput.closest("form");
    if (!bookingForm) throw new Error("The booking form was not rendered.");
    fireEvent.submit(bookingForm);
    fireEvent.submit(bookingForm);
    expect(api.createBooking).toHaveBeenCalledTimes(1);

    expect(await screen.findByText("The connection was interrupted. Please try again.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /try reservation again/i }));
    await waitFor(() => expect(api.createBooking).toHaveBeenCalledTimes(2));
    expect(api.createBooking.mock.calls[1][1]).toBe(api.createBooking.mock.calls[0][1]);
    expect(await screen.findByText("Your space is reserved, O'Connor.")).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector(".success-message")));
  });
});

describe("my bookings and cancellation", () => {
  it("confirms cancellation, restores active state on failure, and then shows success", async () => {
    const booking: Booking = {
      id: "TDB-CANCEL",
      groundId: "sabarimala",
      windowId: "sabarimala-window",
      date: localDate(2),
      name: "Anu",
      phone: "5123456789",
      vehicle: "KL 01 AB 1234",
      spaces: 2,
      status: "confirmed",
      createdAt: new Date().toISOString(),
      startTime: "09:00",
      endTime: "11:00",
    };
    api.getBookings.mockResolvedValue([booking]);
    api.cancelBooking.mockRejectedValueOnce(new Error("The connection was interrupted."))
      .mockResolvedValueOnce({ ...booking, status: "cancelled" });

    render(<App />);
    fireEvent.change(await screen.findByLabelText("PHONE NUMBER"), { target: { value: booking.phone } });
    fireEvent.click(screen.getByRole("button", { name: /find my bookings/i }));
    await waitFor(() => expect(document.querySelector(".booking-result")?.textContent).toContain("TDB-CANCEL"));

    fireEvent.click(screen.getByRole("button", { name: "Cancel booking" }));
    const dialog = screen.getByRole("alertdialog");
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Yes, cancel booking" }));
    fireEvent.keyDown(screen.getByRole("button", { name: "Yes, cancel booking" }), { key: "Tab" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep booking" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep booking" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel booking" })));
    expect(api.cancelBooking).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancel booking" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, cancel booking" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("connection was interrupted");
    expect(screen.getByText("Confirmed")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel booking" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, cancel booking" }));
    await waitFor(() => expect(screen.getByText("Cancelled")).toBeInTheDocument());
    expect(api.cancelBooking).toHaveBeenCalledTimes(2);
  });

  describe("Malayalam accessibility", () => {
    it("identifies the service as TDB Parking and uses the supplied local banner image", async () => {
      render(<App />);

      expect(await screen.findAllByRole("link", { name: "TDB Parking home" })).toHaveLength(2);
      expect(screen.getByRole("img", { name: /illustration of a Kerala temple/i }).getAttribute("src")).toContain(
        "tdb-pilgrimage.webp",
      );
    });

    it("translates the interface and remembers the selected language", async () => {
      const { unmount } = render(<App />);
      const englishDay = document.querySelector(".selected-day")?.textContent;
      const languageControl = await screen.findByRole("combobox", { name: "Language" });
      fireEvent.change(languageControl, { target: { value: "ml" } });

      expect(await screen.findByRole("heading", { name: "എന്റെ ബുക്കിംഗുകൾ" })).toBeInTheDocument();
      expect(document.documentElement.lang).toBe("ml");
      expect(window.localStorage.getItem("tdb-parking-language")).toBe("ml");
      expect(document.querySelector(".selected-day")?.textContent).not.toBe(englishDay);

      unmount();
      render(<App />);
      expect(await screen.findByRole("combobox", { name: "ഭാഷ" })).toHaveValue("ml");
      expect(screen.getByRole("button", { name: /ബുക്കിംഗുകൾ കണ്ടെത്തുക/i })).toBeInTheDocument();
    });
  });

  it("explains why a started booking cannot be cancelled", async () => {
    const booking: Booking = {
      id: "TDB-STARTED",
      groundId: "sabarimala",
      windowId: "sabarimala-window",
      date: localDate(),
      name: "Anu",
      phone: "9876543210",
      vehicle: "KL 01 AB 1234",
      spaces: 1,
      status: "confirmed",
      createdAt: new Date().toISOString(),
      startTime: "00:00",
      endTime: "02:00",
    };
    api.getBookings.mockResolvedValue([booking]);
    render(<App />);
    fireEvent.change(await screen.findByLabelText("PHONE NUMBER"), { target: { value: booking.phone } });
    fireEvent.click(screen.getByRole("button", { name: /find my bookings/i }));

    expect(await screen.findByText("Window started · cannot cancel")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel booking" })).not.toBeInTheDocument();
  });
});
