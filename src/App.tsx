import { useEffect, useRef, useState, type FormEvent } from "react";
import { cancelBooking, createBooking, getBookings, getGrounds, getWindows } from "./api/mockApi";
import type { Booking, BookingRequest, Ground, ParkingWindow } from "./api/types";
import { useShareableFilters } from "./hooks/useShareableFilters";

function localDate(offset = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function windowHasStarted(parkingWindow: ParkingWindow): boolean {
  return new Date(`${parkingWindow.date}T${parkingWindow.startTime}:00+05:30`).getTime() <= Date.now();
}

function formatDay(date: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${date}T12:00:00+05:30`));
}

function formatTime(date: string, time: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${date}T${time}:00+05:30`));
}

function App() {
  const [grounds, setGrounds] = useState<Ground[]>([]);
  const { groundId, date, updateGround, updateDate, ensureGround } = useShareableFilters(grounds[0]?.id);
  const [windowsRetry, setWindowsRetry] = useState(0);
  const [windows, setWindows] = useState<ParkingWindow[]>([]);
  const [selectedWindowId, setSelectedWindowId] = useState("");
  const [groundLoading, setGroundLoading] = useState(true);
  const [windowsLoading, setWindowsLoading] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [attemptPending, setAttemptPending] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [shareMessage, setShareMessage] = useState("");
  const [booking, setBooking] = useState<Booking | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", vehicle: "", spaces: "1" });
  const [phoneSearch, setPhoneSearch] = useState("");
  const [myBookings, setMyBookings] = useState<Booking[] | null>(null);
  const [myBookingsLoading, setMyBookingsLoading] = useState(false);
  const [myBookingsError, setMyBookingsError] = useState("");
  const [pendingCancellation, setPendingCancellation] = useState<Booking | null>(null);
  const [cancellingId, setCancellingId] = useState("");
  const [cancellationError, setCancellationError] = useState("");
  const bookingLoadingRef = useRef(false);
  const bookingAttemptRef = useRef<BookingRequest | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const cancellationDialogRef = useRef<HTMLElement>(null);

  async function loadGrounds() {
    setGroundLoading(true);
    setLoadError("");
    try {
      const result = await getGrounds();
      setGrounds(result);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load parking grounds.");
    } finally {
      setGroundLoading(false);
    }
  }

  useEffect(() => {
    void loadGrounds();
  }, []);

  useEffect(() => {
    if (grounds.length) ensureGround(grounds.map((item) => item.id), grounds[0].id);
  }, [grounds, ensureGround]);

  useEffect(() => {
    if (!groundId || !grounds.some((item) => item.id === groundId)) return;
    let current = true;
    setWindowsLoading(true);
    setLoadError("");
    setWindows([]);
    setSelectedWindowId("");

    getWindows(groundId, date)
      .then((result) => {
        if (current) setWindows(result);
      })
      .catch((error: unknown) => {
        if (current) setLoadError(error instanceof Error ? error.message : "Could not load parking windows.");
      })
      .finally(() => {
        if (current) setWindowsLoading(false);
      });

    return () => {
      current = false;
    };
  }, [groundId, date, grounds, windowsRetry]);

  const ground = grounds.find((item) => item.id === groundId);
  const selectedWindow = windows.find((item) => item.id === selectedWindowId);

  function updateForm(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setBookingError("");
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (bookingLoadingRef.current) return;
    if (!selectedWindow || windowHasStarted(selectedWindow)) return;

    if (!bookingAttemptRef.current) {
      const phoneDigits = form.phone.replace(/\D/g, "");
      if (!form.name.trim()) {
        setBookingError("Enter your name to continue.");
        return;
      }
      if (!/^(?:91)?[6-9]\d{9}$/.test(phoneDigits)) {
        setBookingError("Enter a valid 10-digit mobile number.");
        return;
      }
      if (!form.vehicle.trim()) {
        setBookingError("Enter your vehicle registration to continue.");
        return;
      }
      const spaces = Number(form.spaces);
      if (!Number.isInteger(spaces) || spaces < 1 || spaces > selectedWindow.remainingSpaces) {
        setBookingError(`Choose between 1 and ${selectedWindow.remainingSpaces} spaces.`);
        return;
      }

      bookingAttemptRef.current = {
        groundId,
        windowId: selectedWindow.id,
        date,
        name: form.name.trim(),
        phone: form.phone.trim(),
        vehicle: form.vehicle.trim(),
        spaces,
      };
      idempotencyKeyRef.current = `attempt-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    bookingLoadingRef.current = true;
    setBookingLoading(true);
    setAttemptPending(true);
    setBookingError("");
    const attempt = bookingAttemptRef.current;
    const idempotencyKey = idempotencyKeyRef.current;
    if (!attempt || !idempotencyKey) {
      setBookingError("The booking attempt could not be restored. Please review your details.");
      bookingLoadingRef.current = false;
      setBookingLoading(false);
      setAttemptPending(false);
      return;
    }

    try {
      const result = await createBooking(attempt, idempotencyKey);
      setBooking(result);
      bookingAttemptRef.current = null;
      idempotencyKeyRef.current = null;
      setAttemptPending(false);
      setSelectedWindowId("");
      try {
        const refreshed = await getWindows(groundId, date);
        setWindows(refreshed);
      } catch (error) {
        setLoadError(error instanceof Error ? `Reserved successfully, but availability could not refresh: ${error.message}` : "Reserved successfully, but availability could not refresh.");
      }
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Your booking could not be completed. Try again.");
    } finally {
      bookingLoadingRef.current = false;
      setBookingLoading(false);
    }
  }

  async function copyVisitLink() {
    if (!groundId) return;
    const url = new URL(window.location.href);
    url.searchParams.set("ground", groundId);
    url.searchParams.set("date", date);
    try {
      await navigator.clipboard.writeText(url.toString());
      setShareMessage("Visit link copied.");
    } catch {
      setShareMessage("Your browser could not copy the link. You can copy it from the address bar.");
    }
  }

  async function searchMyBookings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const digits = phoneSearch.replace(/\D/g, "");
    const normalized = digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;
    if (!/^[6-9]\d{9}$/.test(normalized)) {
      setMyBookingsError("Enter a valid 10-digit mobile number.");
      setMyBookings(null);
      return;
    }

    setMyBookingsLoading(true);
    setMyBookingsError("");
    setCancellationError("");
    try {
      setMyBookings(await getBookings(phoneSearch));
    } catch (error) {
      setMyBookingsError(error instanceof Error ? error.message : "Your bookings could not be loaded. Try again.");
      setMyBookings(null);
    } finally {
      setMyBookingsLoading(false);
    }
  }

  async function confirmCancellation() {
    if (!pendingCancellation) return;
    const original = pendingCancellation;
    setMyBookings((current) => current?.map((item) =>
      item.id === original.id ? { ...item, status: "cancelled" } : item,
    ) ?? null);
    setCancellingId(original.id);
    setPendingCancellation(null);
    setCancellationError("");

    try {
      const result = await cancelBooking(original.id);
      setMyBookings((current) => current?.map((item) => item.id === result.id ? result : item) ?? null);
    } catch (error) {
      setMyBookings((current) => current?.map((item) => item.id === original.id ? original : item) ?? null);
      setCancellationError(error instanceof Error ? error.message : "Cancellation failed. Your booking is still active.");
    } finally {
      setCancellingId("");
    }
  }

  return (
    <div className="page">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="TDB Parking home">
          <span className="brand-mark" aria-hidden="true">TDB</span>
          <span className="brand-name">TDB Parking<span>.</span><small>TRAVANCORE DEVASWOM BOARD</small></span>
        </a>
        <nav className="topnav" aria-label="Main navigation">
          <a className="nav-link active" href="#find-parking">Find parking</a>
          <a className="nav-link" href="#my-bookings">My bookings</a>
        </nav>
        <span className="help-link"><span aria-hidden="true">●</span> Here to help</span>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-rule" /> A LITTLE MORE PEACE IN EVERY JOURNEY</p>
            <h1>Arrive with<br />a <em>lighter</em> heart.</h1>
            <p className="hero-description">
              Your pilgrimage deserves a peaceful beginning. Find a space, book in a few moments, and focus on what matters.
            </p>
            <a className="hero-cta" href="#find-parking">Find your parking <span aria-hidden="true">↘</span></a>
            <div className="hero-note"><span className="note-icon" aria-hidden="true">✳</span> Thoughtfully planned for your visit</div>
          </div>
          <div className="hero-art" aria-label="Illustration of a temple among Kerala hills">
            <div className="sun" />
            <div className="hill hill-back" />
            <div className="hill hill-front" />
            <div className="temple">
              <div className="temple-spire"><i /><i /><i /><i /><b /></div>
              <div className="temple-roof" />
              <div className="temple-body"><i /><i /><i /></div>
              <div className="temple-steps" />
            </div>
            <div className="hero-art-caption"><span>KERALA</span><span>GOD'S OWN COUNTRY</span></div>
            <div className="art-stamp"><span>○</span><small>A JOURNEY<br />WELL BEGUN</small></div>
          </div>
        </section>

        <section className="booking-section" id="find-parking">
          <div className="section-heading">
            <div>
              <p className="eyebrow">YOUR VISIT, YOUR WAY</p>
              <h2>Find your parking</h2>
              <p className="section-subtitle">A little planning goes a long way. Choose a ground and a day to begin.</p>
            </div>
            <div className="section-actions">
              <button className="share-button" type="button" onClick={() => void copyVisitLink()} disabled={!groundId}><span aria-hidden="true">↗</span> Copy visit link</button>
              <div className="step-indicator"><span>01</span><i /> <span>02</span><i /> <span>03</span></div>
            </div>
          </div>
          <p className="share-message" role="status" aria-live="polite">{shareMessage}</p>

          <div className="search-layout">
            <section className="search-panel" aria-labelledby="choose-ground-heading">
              <div className="panel-heading">
                <span className="step-number">01</span>
                <div><h3 id="choose-ground-heading">Choose your ground</h3><p>Where are you headed?</p></div>
              </div>

              <label className="field-label" htmlFor="ground">PARKING GROUND</label>
              {groundLoading ? (
                <div className="loading-line" role="status">Finding nearby parking grounds…</div>
              ) : (
                <select id="ground" className="select-control" value={groundId} onChange={(event) => {
                  updateGround(event.target.value);
                  setBooking(null);
                }} disabled={attemptPending}>
                  {grounds.map((item) => <option value={item.id} key={item.id}>{item.name} · {item.region}</option>)}
                </select>
              )}
              {ground && <div className="ground-summary"><span className="ground-pin" aria-hidden="true">⌖</span><span>{ground.description}</span></div>}

              <label className="field-label date-label" htmlFor="visit-date">DATE OF VISIT</label>
              <input
                id="visit-date"
                className="select-control date-control"
                type="date"
                value={date}
                min={localDate()}
                max={localDate(6)}
                disabled={attemptPending}
                onChange={(event) => {
                  updateDate(event.target.value);
                  setBooking(null);
                }}
                required
              />
              <p className="field-hint">Available for the next 7 days</p>
              <div className="selected-day"><span className="calendar-icon" aria-hidden="true">▦</span><span>{formatDay(date)}</span><span className="selected-day-label">YOUR VISIT</span></div>

              <div className="panel-divider" />
              <div className="reassurance"><span aria-hidden="true">♧</span><p><strong>A space held just for you</strong><br />Reserve in advance, arrive without worry.</p></div>
            </section>

            <section className="windows-panel" aria-labelledby="windows-heading">
              <div className="windows-heading">
                <div className="panel-heading">
                  <span className="step-number">02</span>
                  <div><h3 id="windows-heading">Choose a time</h3><p>{ground ? `${ground.name} · ${formatDay(date)}` : formatDay(date)}</p></div>
                </div>
                <span className="availability-key"><i /> IST · Spaces available</span>
              </div>

              {loadError ? (
                <div className="error-panel" role="alert">
                  <span className="error-mark" aria-hidden="true">!</span><p>{loadError}</p>
                  <button className="text-button" onClick={() => grounds.length ? setWindowsRetry((current) => current + 1) : void loadGrounds()}>Try again</button>
                </div>
              ) : windowsLoading ? (
                <div className="windows-loading" role="status"><span className="spinner" />Finding available times…</div>
              ) : windows.length === 0 ? (
                <div className="empty-state"><span aria-hidden="true">◷</span><h4>No windows available</h4><p>Try another date or parking ground.</p></div>
              ) : (
                <div className="window-list" aria-label={`Parking windows for ${formatDay(date)}`}>
                  {windows.map((item) => {
                    const started = windowHasStarted(item);
                    const full = item.remainingSpaces === 0;
                    const selected = item.id === selectedWindowId;
                    return (
                      <div className={`window-card${selected ? " selected" : ""}${started || full ? " unavailable" : ""}`} key={item.id}>
                        <span className="window-icon" aria-hidden="true">◷</span>
                        <span className="window-time">{formatTime(item.date, item.startTime)}<small>TO</small>{formatTime(item.date, item.endTime)}</span>
                        <span className="window-spaces">{started ? "Already started" : full ? "Fully booked" : <><strong>{item.remainingSpaces}</strong> spaces left</>}</span>
                        <button
                          className={`choose-button${selected ? " chosen" : ""}`}
                          type="button"
                          disabled={started || full || attemptPending}
                          aria-pressed={selected}
                          onClick={() => {
                            setSelectedWindowId(selected ? "" : item.id);
                            setBooking(null);
                            setBookingError("");
                          }}
                        >{started ? "Started" : full ? "Full" : selected ? "Selected ✓" : "Choose"}</button>
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedWindow && !windowHasStarted(selectedWindow) && (
                <form className="booking-form" onSubmit={(event) => void submitBooking(event)} noValidate>
                  <div className="form-heading"><span className="step-number">03</span><div><h3>Your booking details</h3><p>A few details to keep your space ready.</p></div></div>
                  <div className="form-grid">
                    <div className="form-field">
                      <label htmlFor="visitor-name">YOUR NAME</label>
                      <input id="visitor-name" autoComplete="name" value={form.name} onChange={(event) => updateForm("name", event.target.value)} placeholder="As it appears on your ID" required disabled={bookingLoading || attemptPending} />
                    </div>
                    <div className="form-field">
                      <label htmlFor="visitor-phone">PHONE NUMBER</label>
                      <input id="visitor-phone" autoComplete="tel" inputMode="tel" value={form.phone} onChange={(event) => updateForm("phone", event.target.value)} placeholder="10-digit mobile number" required disabled={bookingLoading || attemptPending} />
                    </div>
                    <div className="form-field">
                      <label htmlFor="visitor-vehicle">VEHICLE REGISTRATION</label>
                      <input id="visitor-vehicle" autoComplete="off" value={form.vehicle} onChange={(event) => updateForm("vehicle", event.target.value.toUpperCase())} placeholder="e.g. KL 01 AB 1234" required disabled={bookingLoading || attemptPending} />
                    </div>
                    <div className="form-field">
                      <label htmlFor="visitor-spaces">NUMBER OF SPACES</label>
                      <input id="visitor-spaces" type="number" inputMode="numeric" min="1" max={selectedWindow.remainingSpaces} value={form.spaces} onChange={(event) => updateForm("spaces", event.target.value)} required disabled={bookingLoading || attemptPending} />
                    </div>
                  </div>
                  {bookingError && <p className="form-error" role="alert">{bookingError}</p>}
                  <div className="form-submit">
                    <p><span aria-hidden="true">♧</span> No payment needed to reserve</p>
                    <button className="book-button" type="submit" disabled={bookingLoading}>
                      {bookingLoading ? <><span className="spinner light" /> Reserving…</> : <>{attemptPending ? "Try reservation again" : "Reserve my space"} <span aria-hidden="true">→</span></>}
                    </button>
                  </div>
                </form>
              )}

              {booking && (
                <div className="success-message" role="status" tabIndex={-1}>
                  <span className="success-icon" aria-hidden="true">✓</span>
                  <div><strong>Your space is reserved, {booking.name}.</strong><p>Booking reference <b>{booking.id}</b> · {booking.spaces} {booking.spaces === 1 ? "space" : "spaces"}</p></div>
                  <button type="button" className="dismiss-button" aria-label="Dismiss confirmation" onClick={() => setBooking(null)}>×</button>
                </div>
              )}
            </section>
          </div>
        </section>

        <section className="my-bookings-section" id="my-bookings" aria-labelledby="my-bookings-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">YOUR VISIT, KEPT CLOSE</p>
              <h2 id="my-bookings-heading">My bookings</h2>
              <p className="section-subtitle">Enter the phone number used to reserve your space.</p>
            </div>
            <span className="booking-search-mark" aria-hidden="true">✳</span>
          </div>
          <form className="booking-search-form" onSubmit={(event) => void searchMyBookings(event)}>
            <div className="form-field">
              <label htmlFor="booking-phone">PHONE NUMBER</label>
              <input id="booking-phone" autoComplete="tel" inputMode="tel" value={phoneSearch} onChange={(event) => setPhoneSearch(event.target.value)} placeholder="10-digit mobile number" required />
            </div>
            <button className="book-button" type="submit" disabled={myBookingsLoading}>
              {myBookingsLoading ? <><span className="spinner light" /> Looking…</> : <>Find my bookings <span aria-hidden="true">→</span></>}
            </button>
          </form>
          {myBookingsError && <p className="form-error" role="alert">{myBookingsError}</p>}
          {cancellationError && <p className="form-error cancellation-error" role="alert">{cancellationError}</p>}
          {myBookings && myBookings.length === 0 && <div className="empty-bookings"><span aria-hidden="true">◷</span><p>No bookings found for this phone number.</p></div>}
          {myBookings && myBookings.length > 0 && (
            <div className="booking-results" aria-live="polite">
              {myBookings.map((item) => {
                const itemGround = grounds.find((candidate) => candidate.id === item.groundId);
                const started = windowHasStarted({ ...item, capacity: 0, remainingSpaces: 0 });
                return (
                  <article className="booking-result" key={item.id}>
                    <div className="booking-result-main">
                      <div className="booking-result-icon" aria-hidden="true">⌖</div>
                      <div>
                        <h3>{itemGround?.name ?? item.groundId}</h3>
                        <p>{formatDay(item.date)} <span>·</span> {formatTime(item.date, item.startTime)}–{formatTime(item.date, item.endTime)} IST</p>
                        <p>{item.spaces} {item.spaces === 1 ? "space" : "spaces"} <span>·</span> {item.vehicle} <span>·</span> Ref. {item.id}</p>
                      </div>
                    </div>
                    <div className="booking-result-action">
                      <span className={`booking-status ${item.status}`}>{item.status === "confirmed" ? "Confirmed" : "Cancelled"}</span>
                      {item.status === "confirmed" && started ? (
                        <span className="cancel-reason">Window started · cannot cancel</span>
                      ) : item.status === "confirmed" ? (
                        <button className="cancel-button" type="button" disabled={cancellingId === item.id} onClick={() => {
                          setPendingCancellation(item);
                          setCancellationError("");
                        }}>{cancellingId === item.id ? "Updating…" : "Cancel booking"}</button>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <div className="quiet-promise"><span className="promise-mark" aria-hidden="true">✳</span><p><strong>Made for meaningful moments.</strong> The details, taken care of — so you can be fully present.</p><span className="promise-flourish" aria-hidden="true">✺</span></div>
        </section>
      </main>

      <footer className="footer"><a className="footer-brand" href="#top">TDB<span>.</span></a><p>A thoughtful beginning to every pilgrimage.</p><span>TRAVANCORE DEVASWOM BOARD <i>·</i> KERALA</span></footer>
      {pendingCancellation && (
        <div className="dialog-backdrop">
          <section className="cancel-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cancel-dialog-title" aria-describedby="cancel-dialog-description" tabIndex={-1} ref={cancellationDialogRef}>
            <span className="dialog-mark" aria-hidden="true">!</span>
            <h2 id="cancel-dialog-title">Cancel this booking?</h2>
            <p id="cancel-dialog-description">Your {pendingCancellation.spaces} {pendingCancellation.spaces === 1 ? "space" : "spaces"} at {grounds.find((item) => item.id === pendingCancellation.groundId)?.name} will be released.</p>
            <div className="dialog-actions">
              <button className="keep-booking-button" type="button" onClick={() => setPendingCancellation(null)}>Keep booking</button>
              <button className="confirm-cancel-button" type="button" onClick={() => void confirmCancellation()}>Yes, cancel booking</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default App;
