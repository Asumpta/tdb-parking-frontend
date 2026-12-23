# TDB Parking — Travancore Devaswom Board

A React and TypeScript mock application for choosing a pilgrimage parking ground and booking an available time window.

## Requirements

- Node.js 20 or newer
- npm

## Start the app

```sh
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`). Stop the server with `Ctrl+C`.

The app uses an in-memory mock API with realistic latency and occasional failures; no backend is required.

## Automated tests and build

```sh
npm test
npm run build
```

`npm test` runs the Vitest suite once. `npm run build` checks TypeScript and creates the production build in `dist/`.

## Manual test: parking windows and booking form

1. Start the app, choose a parking ground, and select a date in the next seven days. Verify that the available time windows and remaining spaces appear.
2. Choose an available window. Enter a name, phone number, vehicle registration, and space count, then submit **Reserve my space**.
3. Verify the booking confirmation appears. Try a full or already-started window and confirm it cannot be selected.
4. Enter invalid or missing form details and verify the form reports the problem without creating a booking.

Automated coverage is in `src/App.test.tsx` and `src/api/mockApi.test.ts`.
