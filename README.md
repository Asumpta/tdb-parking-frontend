# TDB Parking — Travancore Devaswom Board

A React and TypeScript mock application for finding parking near pilgrimage grounds, booking a time window, and managing reservations for Travancore Devaswom Board pilgrim visits.

## Run locally

```sh
npm install
npm run dev
```

## Validate

```sh
npm test
npm run build
```

The app uses an in-memory mock API with realistic latency and occasional failures; it does not require a backend.
The hero artwork is an original local SVG at `public/tdb-pilgrimage.svg`; no official logo or third-party photo is copied.

## Assessment branches

- `TDB-1` — seeded parking windows and booking form
- `TDB-2` — shareable ground/date filters and stale-response protection
- `TDB-3` — safe booking submission with idempotent retries
- `TDB-4` — phone-based booking lookup and cancellation
- `TDB-5` — keyboard accessibility, focus management, and Malayalam

## Keyboard-only walkthrough

1. Use `Tab` to reach the language selector, parking ground, visit date, and time-window buttons. Use the arrow keys to change the ground/date and `Space` or `Enter` to choose a window.
2. Tab through the labelled booking fields, enter a name, mobile number, vehicle registration, and number of spaces, then press `Enter` on **Reserve my space**. The confirmation receives focus and is announced.
3. Use the **My bookings** navigation link, enter the booking phone number, and submit the lookup. Tab to **Cancel booking** and press `Enter`; the confirmation dialog traps `Tab`, returns focus when dismissed, and can be dismissed with `Escape`.
4. Change the language selector to Malayalam. Labels, buttons, dates, numbers, booking details, and the document language update; the choice is remembered in local storage.

Parking schedules and booking times are displayed in India Standard Time (IST), independent of the device timezone.
