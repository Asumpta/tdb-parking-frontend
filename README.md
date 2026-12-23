# TDB Parking — Travancore Devaswom Board

A React and TypeScript mock application for finding parking near pilgrimage grounds, booking a time window, and managing reservations for Travancore Devaswom Board pilgrim visits.

## Requirements

- Node.js 20 or newer
- npm

## Start the app

```sh
npm install
npm run dev
```

Vite prints the local URL in the terminal (usually `http://localhost:5173`). Open it in a browser. Press `Ctrl+C` in the terminal to stop the development server.

The app uses an in-memory mock API with realistic latency and occasional failures; no backend or external service is required.

## Run tests and build

```sh
npm test
npm run build
```

`npm test` runs the Vitest test suite once. `npm run build` runs the TypeScript check and creates the production build in `dist/`.

The hero artwork is an original local SVG at `public/tdb-pilgrimage.svg`; no official logo or third-party photo is copied.

## Assessment branches

- `p1-window-list` — seeded parking windows and booking form
- `p2-shareable-filters` — shareable ground/date filters and stale-response protection
- `p3-safe-submit` — safe booking submission with idempotent retries
- `p4-my-bookings` — phone-based booking lookup and cancellation
- `p5-accessibility-malayalam` — keyboard accessibility, focus management, and Malayalam

## Keyboard-only walkthrough

1. Use `Tab` to reach the language selector, parking ground, visit date, and time-window buttons. Use the arrow keys to change the ground/date and `Space` or `Enter` to choose a window.
2. Tab through the labelled booking fields, enter a name, mobile number, vehicle registration, and number of spaces, then press `Enter` on **Reserve my space**. The confirmation receives focus and is announced.
3. Use the **My bookings** navigation link, enter the booking phone number, and submit the lookup. Tab to **Cancel booking** and press `Enter`; the confirmation dialog traps `Tab`, returns focus when dismissed, and can be dismissed with `Escape`.
4. Change the language selector to Malayalam. Labels, buttons, dates, numbers, booking details, and the document language update; the choice is remembered in local storage.

Parking schedules and booking times are displayed in India Standard Time (IST), independent of the device timezone.
