# TDB Parking — Pilgrim Vehicle Parking

A React and TypeScript mock application for finding parking near pilgrimage grounds, booking a time window, and managing reservations for pilgrim visits.

## Requirements

- Node.js 20 or newer
- npm

## Run and test the app

1. From the repository root, install dependencies:
```sh
npm install
```

2. Start the development server:
```sh
npm run dev
```

3. Open the local URL printed by Vite (usually `http://localhost:5173`). Press `Ctrl+C` in the terminal to stop the development server.

4. Run the automated tests:
```sh
npm test
```

5. Type-check and create the production build:
```sh
npm run build
```

On Windows PowerShell, if `npm` is blocked by the execution policy, use `npm.cmd` in place of `npm` (for example, `npm.cmd run dev`).

The app uses an in-memory mock API with realistic latency and occasional failures; no backend or external service is required. Mock bookings are lost when the page reloads.

The banner image is bundled locally from `src/assets/tdb-pilgrimage.webp`; no external image service is required.

## Assessment steps and pull requests

To test a specific assessment branch, check it out first, replacing the branch name as needed:
```sh
git switch p1-window-list
```

Then run the app and tests using the steps above.

1. **P1 — Window list and booking form** · branch `p1-window-list` · [PR #1 (merged)](https://github.com/Asumpta/tdb-parking-frontend/pull/1)<br />
   Choose a ground and an upcoming date, select an available time, enter booking details, and reserve a space.

2. **P2 — Shareable filters** · branch `p2-shareable-filters` · [PR #2 (merged)](https://github.com/Asumpta/tdb-parking-frontend/pull/2)<br />
   Change the ground and date, choose a time slot, then choose **Share on WhatsApp**. Select a WhatsApp contact and send the prefilled message containing the ground, date, selected time range, and visit link. You can also choose **Copy visit link** and paste it into any chat. Open the link to verify that the ground and date are restored; use browser back and forward to check navigation.

   A link created on `localhost` is only accessible on your computer. To share with other people, run the app at a public deployed URL first.

3. **P3 — Safe submit** · branch `p3-safe-submit` · [PR #3 (merged)](https://github.com/Asumpta/tdb-parking-frontend/pull/3)<br />
   Submit a booking and, if a connection error occurs, use the retry action. Verify that a retry does not create a duplicate reservation.

4. **P4 — My bookings and cancellation** · branch `p4-my-bookings` · [PR #4 (merged)](https://github.com/Asumpta/tdb-parking-frontend/pull/4)<br />
   Look up a reservation using its phone number, cancel it, and verify the cancelled status. Keep the page open between booking and lookup because mock bookings are in memory.

5. **P5 — Accessibility and Malayalam** · branch `p5-accessibility-malayalam` · [PR #5 (open)](https://github.com/Asumpta/tdb-parking-frontend/pull/5)<br />
   Use `Tab` from the top of the page to reach the skip link and form controls. Navigate with arrow keys and activate controls with `Enter` or `Space`. Switch to Malayalam and verify the labels, buttons, dates, numbers, and page language update; refresh to verify the language preference is retained.

The automated suite covers the booking, filters, retry, lookup, cancellation, accessibility, and localization behavior. Run `npm test` and `npm run build` for the full checks above.

Parking schedules and booking times are displayed in India Standard Time (IST), independent of the device timezone.
