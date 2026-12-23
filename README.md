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

## Manual accessibility and Malayalam test

Start the app with `npm run dev` and open the URL printed by Vite. Use the keyboard for the following checks:

1. Press `Tab` from the top of the page and verify the skip link is available. Continue to the language selector, parking ground, visit date, and time-window buttons. Use arrow keys to change selections and `Space` or `Enter` to choose a window.
2. Tab through the labelled booking fields, enter a name, mobile number, vehicle registration, and number of spaces, then submit **Reserve my space** with `Enter`. Verify the success message receives focus and is announced.
3. Open **My bookings**, look up the booking by phone number, and activate **Cancel booking**. Verify the confirmation dialog keeps keyboard focus inside, returns focus when dismissed, and closes with `Escape`.
4. Change the language to Malayalam. Verify labels, buttons, dates, numbers, booking details, and the document language change. Refresh the page and verify Malayalam remains selected.

Automated coverage for these flows is in `src/App.test.tsx`; run `npm test` and `npm run build` as described above.

Parking schedules and booking times are displayed in India Standard Time (IST), independent of the device timezone.
