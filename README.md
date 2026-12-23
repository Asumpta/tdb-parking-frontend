# TDB Parking — Travancore Devaswom Board

A React and TypeScript mock application for finding parking near pilgrimage grounds, booking a time window, and managing reservations.

## Run locally

```sh
npm install
npm run dev
```

## Automated tests and build

```sh
npm test
npm run build
```

`npm test` runs the Vitest suite once. Booking lookup, cancellation, failed-cancellation recovery, and started-window handling are covered in `src/App.test.tsx` and `src/api/mockApi.test.ts`. `npm run build` checks TypeScript and creates the production build in `dist/`.

## Manual test: booking lookup and cancellation

Start the app with `npm run dev` and open the URL printed by Vite. The mock API is in memory, so complete the lookup before refreshing the page.

1. Choose a future date and a time window that is available. Enter a name, phone number, vehicle registration, and space count, then reserve the space.
2. Note the phone number used for the booking. Go to **My bookings**, enter that same number, and submit the lookup.
3. Confirm the booking card shows the expected ground, date, time, vehicle, and confirmed status.
4. Select **Cancel booking**, review the confirmation dialog, and confirm. Verify the booking changes to **Cancelled**.
5. If the mock request reports a connection interruption, verify the booking remains confirmed and retry the cancellation. The mock API has a 20% failure rate by default.

The automated tests also cover the case where a booking's time window has already started and cancellation is unavailable.
