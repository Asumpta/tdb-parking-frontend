# TDB Parking — Travancore Devaswom Board

A React and TypeScript mock application for finding pilgrimage parking, choosing a time window, and safely booking spaces.

## Requirements

- Node.js 20 or newer
- npm

## Start the app

```sh
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`). Stop the server with `Ctrl+C`.

The app uses an in-memory mock API; no backend is required. Requests take 200–1500 ms and may fail 20% of the time. Booking data is temporary and resets when the page is refreshed.

## Run automated tests and build

```sh
npm test
npm run build
```

`npm test` runs the Vitest suite once. `npm run build` checks TypeScript and creates the production build in `dist/`.

## Manual test: safe booking submission

1. Start the app and choose a future date with an available parking window.
2. Choose a window, enter the required name, phone number, vehicle registration, and space count, then select **Reserve my space**.
3. Try submitting again while the request is in progress. Verify only one reservation is created.
4. If a request fails, verify the entered details remain and the button offers **Try reservation again**. Retry and verify the same attempt does not create a duplicate reservation, including when the first request reached the mock API but its response was lost.

Automated coverage for duplicate submissions and retries is in `src/App.test.tsx` and `src/api/mockApi.test.ts`.
