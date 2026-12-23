# TDB Parking — Travancore Devaswom Board

A React and TypeScript mock application for finding pilgrimage parking, choosing a time window, and booking spaces.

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

## Run automated tests and build

```sh
npm test
npm run build
```

`npm test` runs the Vitest suite once. `npm run build` checks TypeScript and creates the production build in `dist/`.

## Manual test: shareable parking filters

1. Start the app, choose a parking ground and a date in the next seven days, and confirm the time windows update.
2. Select **Copy visit link**, then open the copied URL in another tab. Verify the same ground and date are selected.
3. Change the ground or date, then use the browser **Back** button. Verify the earlier selection is restored.
4. Change the ground or date several times quickly. Verify that windows shown match the latest selection, not a slower response for an earlier one.

Automated coverage for shared links, browser navigation, and stale responses is in `src/App.test.tsx`.
