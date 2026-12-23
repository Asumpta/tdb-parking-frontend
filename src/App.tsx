import { useEffect, useRef, useState, type FormEvent } from "react";
import pilgrimageImage from "./assets/tdb-pilgrimage.webp";
import { cancelBooking, createBooking, getBookings, getGrounds, getWindows } from "./api/mockApi";
import { isValidMobileNumber } from "./api/phoneNumber";
import { isValidVisitorName } from "./api/visitorName";
import type { Booking, BookingRequest, Ground, ParkingWindow } from "./api/types";
import { useShareableFilters } from "./hooks/useShareableFilters";
import { useLanguage } from "./hooks/useLanguage";
import { localizeError, translations, type Language } from "./i18n";

type Copy = Record<keyof typeof translations.en, string>;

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

function formatDay(date: string, language: Language): string {
  return new Intl.DateTimeFormat(language === "ml" ? "ml-IN" : "en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${date}T12:00:00+05:30`));
}

function formatTime(date: string, time: string, language: Language): string {
  return new Intl.DateTimeFormat(language === "ml" ? "ml-IN" : "en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Kolkata",
  }).format(new Date(`${date}T${time}:00+05:30`));
}

function localizedGroundName(
  ground: Ground | undefined,
  language: Language,
  t: Copy,
  fallbackId = "",
): string {
  if (!ground) return fallbackId;
  if (language === "en") return ground.name;
  const names: Record<string, string> = {
    sabarimala: t.groundSabarimala,
    guruvayur: t.groundGuruvayur,
    padmanabhaswamy: t.groundPadmanabhaswamy,
    ettumanoor: t.groundEttumanoor,
  };
  return names[ground.id] || ground.name;
}

function localizedGroundDescription(ground: Ground, language: Language, t: Copy): string {
  if (language === "en") return ground.description;
  const descriptions: Record<string, string> = {
    sabarimala: t.descriptionSabarimala,
    guruvayur: t.descriptionGuruvayur,
    padmanabhaswamy: t.descriptionPadmanabhaswamy,
    ettumanoor: t.descriptionEttumanoor,
  };
  return descriptions[ground.id] || ground.description;
}

function localizedGroundRegion(ground: Ground, language: Language, t: Copy): string {
  if (language === "en") return ground.region;
  const regions: Record<string, string> = {
    Pathanamthitta: t.regionPathanamthitta,
    Thrissur: t.regionThrissur,
    "Thiruvananthapuram": t.regionThiruvananthapuram,
    Kottayam: t.regionKottayam,
  };
  return regions[ground.region] || ground.region;
}

function buildVisitUrl(groundId: string, date: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set("ground", groundId);
  url.searchParams.set("date", date);
  return url.toString();
}

function App() {
  const { language, setLanguage, t } = useLanguage();
  const [grounds, setGrounds] = useState<Ground[]>([]);
  const { groundId, date, updateGround, updateDate, ensureGround } = useShareableFilters(grounds[0]?.id);
  const languageRef = useRef(language);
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
  const cancellationTriggerRef = useRef<HTMLButtonElement | null>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const bookingStatusRef = useRef<HTMLSpanElement>(null);
  const [focusedBookingId, setFocusedBookingId] = useState("");

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    if (booking) successRef.current?.focus();
  }, [booking]);

  useEffect(() => {
    if (!focusedBookingId) return;
    bookingStatusRef.current?.focus();
    setFocusedBookingId("");
  }, [focusedBookingId]);

  useEffect(() => {
    if (pendingCancellation) cancellationDialogRef.current?.focus();
    else cancellationTriggerRef.current?.focus();
  }, [pendingCancellation]);

  async function loadGrounds() {
    setGroundLoading(true);
    setLoadError("");
    try {
      const result = await getGrounds();
      setGrounds(result);
    } catch (error) {
      const currentLanguage = languageRef.current;
      setLoadError(localizeError(error, currentLanguage, translations[currentLanguage].groundsLoadFailed));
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
        const currentLanguage = languageRef.current;
        if (current) setLoadError(localizeError(error, currentLanguage, translations[currentLanguage].windowsLoadFailed));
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
  const whatsappShareUrl = ground
    ? `https://wa.me/?text=${encodeURIComponent(
      t.whatsappMessage
        .replace("{ground}", localizedGroundName(ground, language, t))
        .replace("{date}", formatDay(date, language))
        .replace(
          "{time}",
          selectedWindow
            ? `${formatTime(selectedWindow.date, selectedWindow.startTime, language)}–${formatTime(selectedWindow.date, selectedWindow.endTime, language)}`
            : t.timeNotSelected,
        )
        .replace("{url}", buildVisitUrl(ground.id, date)),
    )}`
    : "";

  function updateForm(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setBookingError("");
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (bookingLoadingRef.current) return;
    if (!selectedWindow || windowHasStarted(selectedWindow)) return;

    if (!bookingAttemptRef.current) {
      if (!form.name.trim()) {
        setBookingError(t.nameRequired);
        return;
      }
      if (!isValidVisitorName(form.name)) {
        setBookingError(t.nameInvalid);
        return;
      }
      if (!isValidMobileNumber(form.phone)) {
        setBookingError(t.phoneInvalid);
        return;
      }
      if (!form.vehicle.trim()) {
        setBookingError(t.vehicleRequired);
        return;
      }
      const spaces = Number(form.spaces);
      if (!Number.isInteger(spaces) || spaces < 1 || spaces > selectedWindow.remainingSpaces) {
        setBookingError(t.spacesInvalid.replace("{count}", String(selectedWindow.remainingSpaces)));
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
      setBookingError(t.attemptRestoreError);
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
        const message = localizeError(error, language, t.windowsLoadFailed);
        setLoadError(t.bookingRefreshFailed.replace("{error}", message));
      }
    } catch (error) {
      const currentLanguage = languageRef.current;
      setBookingError(localizeError(error, currentLanguage, translations[currentLanguage].bookingFailed));
    } finally {
      bookingLoadingRef.current = false;
      setBookingLoading(false);
    }
  }

  async function copyVisitLink() {
    if (!groundId) return;
    try {
      await navigator.clipboard.writeText(buildVisitUrl(groundId, date));
      setShareMessage(t.linkCopied);
    } catch {
      setShareMessage(t.linkFailed);
    }
  }

  async function searchMyBookings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidMobileNumber(phoneSearch)) {
      setMyBookingsError(t.phoneInvalid);
      setMyBookings(null);
      return;
    }

    setMyBookingsLoading(true);
    setMyBookingsError("");
    setCancellationError("");
    try {
      setMyBookings(await getBookings(phoneSearch));
    } catch (error) {
      setMyBookingsError(localizeError(error, language, t.lookupFailed));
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
      setFocusedBookingId(result.id);
    } catch (error) {
      setMyBookings((current) => current?.map((item) => item.id === original.id ? original : item) ?? null);
      setCancellationError(localizeError(error, language, t.cancellationFailed));
    } finally {
      setCancellingId("");
    }
  }

  return (
    <div className="page" id="top">
      <a className="skip-link" href="#main-content">{t.skipToContent}</a>
      <header className="topbar">
        <a className="brand" href="#top" aria-label={t.home}>
          <span className="brand-mark" aria-hidden="true">TDB</span>
          <span className="brand-name">TDB Parking<span>.</span><small>{t.brandTag}</small></span>
        </a>
        <div className="topbar-right">
          <nav className="topnav" aria-label={language === "ml" ? "പ്രധാന നാവിഗേഷൻ" : "Main navigation"}>
            <a className="nav-link active" href="#find-parking">{t.navFind}</a>
            <a className="nav-link" href="#my-bookings">{t.navBookings}</a>
          </nav>
          <label className="language-control">
            <span className="visually-hidden">{t.languageLabel}</span>
            <select aria-label={t.languageLabel} value={language} onChange={(event) => {
              if (event.target.value === "en" || event.target.value === "ml") setLanguage(event.target.value);
            }}>
              <option value="en">English</option>
              <option value="ml">മലയാളം</option>
            </select>
          </label>
          <span className="help-link"><span aria-hidden="true">●</span> {t.help}</span>
        </div>
      </header>

      <main id="main-content">
        <section className="hero">
          <div className="hero-copy">
            <div className="hero-brand-lockup">
              <span className="hero-brand-seal" aria-hidden="true">
                <svg viewBox="0 0 48 48" focusable="false">
                  <circle cx="24" cy="24" r="21" />
                  <path d="M14 34h20M17 34V23h14v11M15 23l9-8 9 8M21 34v-7h6v7M20 19h8" />
                  <path d="M23 14v-3h2v3" />
                </svg>
              </span>
              <span className="hero-brand-text">
                <strong>TDB Parking</strong>
                <small>{t.brandTag}</small>
              </span>
            </div>
            <h1>{t.heroLineOne}<br /><em>{t.heroEmphasis}</em>{t.heroLineTwo ? ` ${t.heroLineTwo}` : ""}</h1>
            <p className="hero-description">
              <strong>{t.heroLead}</strong>
              <span>{t.heroDescription}</span>
            </p>
            <a className="hero-cta" href="#find-parking">{t.heroCta} <span aria-hidden="true">↗</span></a>
            <div className="hero-note">
              <span className="note-icon" aria-hidden="true">✦</span>
              <span className="hero-note-copy"><strong>{t.heroEyebrow}</strong><small>{t.heroNote}</small></span>
            </div>
          </div>
          <div className="hero-art">
            <img className="hero-illustration" src={pilgrimageImage} alt={t.artLabel} />
          </div>
        </section>

        <section className="booking-section" id="find-parking">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{t.findEyebrow}</p>
              <h2>{t.findTitle}</h2>
              <p className="section-subtitle">{t.findSubtitle}</p>
            </div>
            <div className="section-actions">
              <button className="share-button" type="button" onClick={() => void copyVisitLink()} disabled={!groundId}><span aria-hidden="true">↗</span> {t.copyLink}</button>
              {whatsappShareUrl && <a className="share-button whatsapp-share-button" href={whatsappShareUrl} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">↗</span> {t.shareOnWhatsApp}</a>}
              <div className="step-indicator"><span>01</span><i /> <span>02</span><i /> <span>03</span></div>
            </div>
          </div>
          <p className="share-message" role="status" aria-live="polite">{shareMessage}</p>

          <div className="search-layout">
            <section className="search-panel" aria-labelledby="choose-ground-heading">
              <div className="panel-heading">
                <span className="step-number">01</span>
                <div><h3 id="choose-ground-heading">{t.chooseGround}</h3><p>{t.whereGoing}</p></div>
              </div>

              <label className="field-label" htmlFor="ground">{t.groundLabel}</label>
              {groundLoading ? (
                <div className="ground-loading-skeleton" role="status" aria-label={t.loadingGrounds}><span aria-hidden="true" /></div>
              ) : (
                <select id="ground" className="select-control" value={groundId} onChange={(event) => {
                  updateGround(event.target.value);
                  setBooking(null);
                }} disabled={attemptPending}>
                  {grounds.map((item) => <option value={item.id} key={item.id}>{localizedGroundName(item, language, t)} · {localizedGroundRegion(item, language, t)}</option>)}
                </select>
              )}
                      {ground && <div className="ground-summary"><span className="ground-pin" aria-hidden="true">⌖</span><span>{localizedGroundDescription(ground, language, t)}</span></div>}

              <label className="field-label date-label" htmlFor="visit-date">{t.visitDate}</label>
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
              <p className="field-hint">{t.nextSevenDays}</p>
              <div className="selected-day"><span className="calendar-icon" aria-hidden="true">▦</span><span>{formatDay(date, language)}</span><span className="selected-day-label">{t.yourVisit}</span></div>

              <div className="panel-divider" />
              <div className="reassurance"><span aria-hidden="true">♧</span><p><strong>{t.reassuranceTitle}</strong><br />{t.reassuranceText}</p></div>
            </section>

            <section className="windows-panel" aria-labelledby="windows-heading">
              <div className="windows-heading">
                <div className="panel-heading">
                  <span className="step-number">02</span>
                  <div><h3 id="windows-heading">{t.chooseTime}</h3><p>{ground ? `${localizedGroundName(ground, language, t)} · ${formatDay(date, language)}` : formatDay(date, language)}</p></div>
                </div>
                <span className="availability-key"><i /> {t.istAvailable}</span>
              </div>

              {loadError ? (
                <div className="error-panel" role="alert">
                  <span className="error-mark" aria-hidden="true">!</span><p>{loadError}</p>
                  <button className="text-button" onClick={() => grounds.length ? setWindowsRetry((current) => current + 1) : void loadGrounds()}>{t.tryAgain}</button>
                </div>
              ) : groundLoading || windowsLoading ? (
                <div className="windows-loading" role="status" aria-label={t.loadingWindows}>
                  {Array.from({ length: 4 }, (_, index) => (
                    <div className="window-skeleton" aria-hidden="true" key={index}>
                      <span className="skeleton-icon" />
                      <span className="skeleton-time" />
                      <span className="skeleton-spaces" />
                      <span className="skeleton-button" />
                    </div>
                  ))}
                </div>
              ) : windows.length === 0 ? (
                <div className="empty-state"><span aria-hidden="true">◷</span><h4>{t.noWindowsTitle}</h4><p>{t.noWindowsText}</p></div>
              ) : (
                <div className="window-list" role="list" aria-label={`${t.chooseTime} · ${formatDay(date, language)}`}>
                  {windows.map((item) => {
                    const started = windowHasStarted(item);
                    const full = item.remainingSpaces === 0;
                    const selected = item.id === selectedWindowId;
                    return (
                      <div className={`window-card${selected ? " selected" : ""}${started || full ? " unavailable" : ""}`} key={item.id} role="listitem">
                        <span className="window-icon" aria-hidden="true">◷</span>
                        <span className="window-time">{formatTime(item.date, item.startTime, language)}<small>{language === "ml" ? "മുതൽ" : "TO"}</small>{formatTime(item.date, item.endTime, language)}</span>
                        <span className="window-spaces">{started ? t.started : full ? t.full : <><strong>{new Intl.NumberFormat(language === "ml" ? "ml-IN" : "en-IN").format(item.remainingSpaces)}</strong> {t.spacesLeft}</>}</span>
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
                        >{started ? t.startedShort : full ? t.fullShort : selected ? t.selected : t.choose}</button>
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedWindow && !windowHasStarted(selectedWindow) && (
                <form className="booking-form" onSubmit={(event) => void submitBooking(event)} noValidate>
                  <div className="form-heading"><span className="step-number">03</span><div><h3>{t.bookingDetails}</h3><p>{t.bookingDetailsText}</p></div></div>
                  <div className="form-grid">
                    <div className="form-field">
                      <label htmlFor="visitor-name">{t.yourName}</label>
                      <input id="visitor-name" autoComplete="name" value={form.name} onChange={(event) => updateForm("name", event.target.value)} placeholder={t.namePlaceholder} required disabled={bookingLoading || attemptPending} />
                    </div>
                    <div className="form-field">
                      <label htmlFor="visitor-phone">{t.phoneNumber}</label>
                      <input id="visitor-phone" type="tel" autoComplete="tel" inputMode="numeric" maxLength={10} value={form.phone} onChange={(event) => updateForm("phone", event.target.value.replace(/\D/g, "").slice(0, 10))} placeholder={t.phonePlaceholder} required disabled={bookingLoading || attemptPending} />
                    </div>
                    <div className="form-field">
                      <label htmlFor="visitor-vehicle">{t.vehicleRegistration}</label>
                      <input id="visitor-vehicle" autoComplete="off" value={form.vehicle} onChange={(event) => updateForm("vehicle", event.target.value.toUpperCase())} placeholder={t.vehiclePlaceholder} required disabled={bookingLoading || attemptPending} />
                    </div>
                    <div className="form-field">
                      <label htmlFor="visitor-spaces">{t.numberSpaces}</label>
                      <input id="visitor-spaces" type="number" inputMode="numeric" min="1" max={selectedWindow.remainingSpaces} value={form.spaces} onChange={(event) => updateForm("spaces", event.target.value)} required disabled={bookingLoading || attemptPending} />
                    </div>
                  </div>
                  {bookingError && <p className="form-error" role="alert">{bookingError}</p>}
                  <div className="form-submit">
                    <p><span aria-hidden="true">♧</span> {t.noPayment}</p>
                    <button className="book-button" type="submit" disabled={bookingLoading}>
                      {bookingLoading ? <><span className="spinner light" /> {t.reserving}</> : <>{attemptPending ? t.retryBooking : t.reserveSpace} <span aria-hidden="true">→</span></>}
                    </button>
                  </div>
                </form>
              )}

              {booking && (
                <div className="success-message" role="status" tabIndex={-1} ref={successRef}>
                  <span className="success-icon" aria-hidden="true">✓</span>
                  <div><strong>{t.bookingSuccess.replace("{name}", booking.name)}</strong><p>{t.bookingReference} <b>{booking.id}</b> · {new Intl.NumberFormat(language === "ml" ? "ml-IN" : "en-IN").format(booking.spaces)} {booking.spaces === 1 ? t.bookingSpace : t.bookingSpaces}</p></div>
                  <button type="button" className="dismiss-button" aria-label={t.dismissConfirmation} onClick={() => setBooking(null)}>×</button>
                </div>
              )}
            </section>
          </div>
        </section>

        <section className="my-bookings-section" id="my-bookings" aria-labelledby="my-bookings-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{t.bookingsEyebrow}</p>
              <h2 id="my-bookings-heading">{t.bookingsTitle}</h2>
              <p className="section-subtitle">{t.bookingsSubtitle}</p>
            </div>
            <span className="booking-search-mark" aria-hidden="true">✳</span>
          </div>
          <form className="booking-search-form" onSubmit={(event) => void searchMyBookings(event)}>
            <div className="form-field">
              <label htmlFor="booking-phone">{t.phoneNumber}</label>
              <input id="booking-phone" type="tel" autoComplete="tel" inputMode="numeric" maxLength={10} value={phoneSearch} onChange={(event) => setPhoneSearch(event.target.value.replace(/\D/g, "").slice(0, 10))} placeholder={t.phonePlaceholder} required />
            </div>
            <button className="book-button" type="submit" disabled={myBookingsLoading}>
              {myBookingsLoading ? <><span className="spinner light" /> {t.searching}</> : <>{t.findBookings} <span aria-hidden="true">→</span></>}
            </button>
          </form>
          {myBookingsError && <p className="form-error" role="alert">{myBookingsError}</p>}
          {cancellationError && <p className="form-error cancellation-error" role="alert">{cancellationError}</p>}
          {myBookings && myBookings.length === 0 && <div className="empty-bookings"><span aria-hidden="true">◷</span><p>{t.noBookings}</p></div>}
          {myBookings && myBookings.length > 0 && (
            <div className="booking-results" role="list" aria-live="polite">
              {myBookings.map((item) => {
                const itemGround = grounds.find((candidate) => candidate.id === item.groundId);
                const started = windowHasStarted({ ...item, capacity: 0, remainingSpaces: 0 });
                return (
                  <article className="booking-result" key={item.id} role="listitem">
                    <div className="booking-result-main">
                      <div className="booking-result-icon" aria-hidden="true">⌖</div>
                      <div>
                        <h3>{itemGround ? localizedGroundName(itemGround, language, t) : item.groundId}</h3>
                        <p>{formatDay(item.date, language)} <span>·</span> {formatTime(item.date, item.startTime, language)}–{formatTime(item.date, item.endTime, language)} IST</p>
                        <p>{new Intl.NumberFormat(language === "ml" ? "ml-IN" : "en-IN").format(item.spaces)} {item.spaces === 1 ? t.bookingSpace : t.bookingSpaces} <span>·</span> {item.vehicle} <span>·</span> {t.bookingReference} {item.id}</p>
                      </div>
                    </div>
                    <div className="booking-result-action">
                      <span className={`booking-status ${item.status}`} tabIndex={focusedBookingId === item.id ? -1 : undefined} ref={focusedBookingId === item.id ? bookingStatusRef : undefined}>{item.status === "confirmed" ? t.confirmed : t.cancelled}</span>
                      {item.status === "confirmed" && started ? (
                        <span className="cancel-reason">{t.cancelStarted}</span>
                      ) : item.status === "confirmed" ? (
                        <button className="cancel-button" type="button" disabled={cancellingId === item.id} onClick={(event) => {
                          cancellationTriggerRef.current = event.currentTarget;
                          setPendingCancellation(item);
                          setCancellationError("");
                        }}>{cancellingId === item.id ? t.updating : t.cancelBooking}</button>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <div className="quiet-promise"><span className="promise-mark" aria-hidden="true">✳</span><p><strong>{t.madeForMoments}</strong> {t.promise}</p><span className="promise-flourish" aria-hidden="true">✺</span></div>
        </section>
      </main>

      <footer className="footer"><a className="footer-brand" href="#top" aria-label={t.home}>TDB<span>.</span></a><p>{t.footerTagline}</p><span>{t.footerBoard} <i>·</i> {t.footerRegion}</span></footer>
      {pendingCancellation && (
        <div className="dialog-backdrop">
          <section className="cancel-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cancel-dialog-title" aria-describedby="cancel-dialog-description" tabIndex={-1} ref={cancellationDialogRef} onKeyDown={(event) => {
            if (event.key === "Escape") {
              setPendingCancellation(null);
              return;
            }
            if (event.key !== "Tab") return;
            const dialog = event.currentTarget;
            const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'));
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }}>
            <span className="dialog-mark" aria-hidden="true">!</span>
            <h2 id="cancel-dialog-title">{t.cancelDialogTitle}</h2>
            <p id="cancel-dialog-description">{(pendingCancellation.spaces === 1 ? t.cancelDialogOne : t.cancelDialogMany)
              .replace("{count}", new Intl.NumberFormat(language === "ml" ? "ml-IN" : "en-IN").format(pendingCancellation.spaces))
              .replace("{ground}", localizedGroundName(grounds.find((item) => item.id === pendingCancellation.groundId), language, t, pendingCancellation.groundId))}</p>
            <div className="dialog-actions">
              <button className="keep-booking-button" type="button" onClick={() => setPendingCancellation(null)}>{t.keepBooking}</button>
              <button className="confirm-cancel-button" type="button" onClick={() => void confirmCancellation()}>{t.confirmCancel}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default App;
