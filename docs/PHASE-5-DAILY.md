# Phase 5: Spin, vouchers, and Daily Challenge

## Included behavior

- Server validates Turnstile, device, account/page status, Advanced entitlement, business hours, daily spin limit, and location before choosing a prize.
- Prize selection uses server weights and daily caps. Prize wins and spin records use conditional D1 inserts so two concurrent spins cannot claim the last capped prize.
- Wheel segments and winning index come from the server. The diner animates to the returned result.
- Vouchers use six characters from the no-look-alike alphabet, expire 48 hours after issue, are listed with status computed on read, and can be redeemed once. Redemption is confirmed before the 10-minute staff display opens.
- Daily Challenge serves a stable daily riddle, excludes riddles already seen by the device and tapped table, accepts one answer per business day, and only increments a streak for a verified restaurant visit. Exhausted decks can be restarted after Turnstile verification.
- Added a restaurant-panel warning when real prize weights exceed the 60% odds limit, with English and Roman Urdu copy.

## Local verification

- `pnpm typecheck`: passed.
- `pnpm lint`: passed.
- Unit tests: 240/240 passed across 60 files (`pnpm exec vitest run tests/unit --maxWorkers=1`).
- `pnpm build`: passed. The diner initial JavaScript is 150.96 kB raw / 52.88 kB gzip, below the 120 kB gzip budget. Full asset sizes are in [`reports/phase4-performance.md`](reports/phase4-performance.md) and [`reports/phase5-performance.md`](reports/phase5-performance.md).
- Playwright: 23/23 suite tests passed, plus focused feedback inbox coverage after fixing table-number interpolation. The suite includes support inbox, Admin account-delete, landing-route and diner layout-shift browser flows.
- Local smoke check: `/api/health` and `/api/public/restaurants/werv` returned HTTP 200; a Chromium capture rendered the diner page at `/r/werv`.

## Manual and release checks

- On a phone, test location permission denied, imprecise location, outside-radius location, closed restaurant, and successful spins.
- Exercise the daily limit at midnight Asia/Karachi and verify capped prizes under simultaneous spins.
- Check voucher expiry, one-time redemption, and the 10-minute staff display.
- Verify riddle stability on refresh, table-level no-repeat, once-per-day answering, and streak reset at the configured gap.
- Review the prize odds warning at 60% and above 60% in the Restaurant Panel.
- Lighthouse 13.8.0 was attempted against the local diner page with Chrome, Edge, and Playwright Chromium; each failed before metrics with `NO_NAVSTART`. The staging health endpoint responds, but it has no `werv` restaurant fixture. Lighthouse and the remaining mobile/manual checklist are release checks still outstanding.

The local E2E setup applied migrations through `0034` to the local D1 database; no remote migration or deployment was performed. Before release, apply all pending migrations (including `0032-game-phase4.sql`, `0033-trivia-configuration.sql`, and `0034-trivia-leaderboards.sql`) to the intended D1 environment, then confirm the scheduled Worker and backups.
