# Phase 4: Games

## Included changes

- Added collapsible Features and How to Play sections to the game guide.
- Expanded Kids' Memory Match to 4, 6, and 8 pairs with local best-move records, a timer, and a win state.
- Expanded Sliding Puzzle to 3×3 and 4×4 solvable boards, built-in and restaurant pictures, local-only photo processing, drag/tap/keyboard moves, timer, and best-move records.
- Replaced unrelated third-party colouring frames with the local studio: 48 validated SVG pictures, three difficulty levels, 24 colours, tap/drag/keyboard fills, undo/redo/reset, and device-local progress.
- Wired the local Tapnosh Snake, Sky Shooter, and Doodle Pad implementations into their diner slots as lazy-loaded games. They work offline after caching and make no third-party game requests. The supplied itch.io titles remain documented as references only because commercial-use permission is unverified.
- Added categorized Truth or Dare prompts and a restaurant-panel setting for the Spicy category.
- Replaced the repeated category starter prompts with 160 unique bilingual cards and added a unit check for distinct English and Roman Urdu text.
- Kids' Memory Match and Truth or Dare run locally without H5P or itch.io frames. Their game logic and content are available after local game assets are cached.
- Added a daily Worker sync from Open Trivia DB, with base64/UTF-8 and HTML entity decoding, content hashing for deduplication, server storage, and CC BY-SA attribution.
- Added server-validated, profanity-filtered custom Trivia display names.
- Added Trivia rounds with 10, 20, 30, 40, or 100 questions and optional category and difficulty filters.
- Added restaurant top-ten Trivia boards for today and all time, with current-player highlighting. All-time rows retain the nickname, score, play date, and anonymous game identifiers after 24-hour room cleanup.
- Added an admin Riddles page with add/edit/disable, CSV and JSON templates, server validation, import preview, duplicate detection, invalid-row reporting, and import.
- Wired Daily Challenge to active riddles with per-device and tapped-table no-repeat tracking, a persistent daily selection, and a restart action after exhaustion. The streak gap and restaurant-only streak rule remain server enforced.
- Added migrations for game settings, Trivia configuration, and persistent leaderboards.
- Corrected Premium menu filtering so the digital menu hides the pic menu when both packs are active.

## Local checks

- `pnpm typecheck`
- `pnpm lint`
- `pnpm test`
- `pnpm build:page`
- `pnpm test:e2e`

## Manual checklist

- On a phone width, open each Kids' Corner game and verify touch targets, pause/resume, and the guide details.
- On a desktop landscape viewport, open Games and Kids' Corner and confirm the game tiles are visible; the rotate prompt should be limited to short, narrow landscape phone screens.
- Open Kids' Colouring, select a picture, fill regions with touch/mouse and keyboard, then undo/redo/reset. Confirm progress stays on this device, the loaded picture still works offline, and no itch.io request is made by Colouring.
- Check Memory Match at 4, 6, and 8 pairs and confirm the timer stops after a win.
- Check the 3×3 and 4×4 puzzle, tap and keyboard controls, and a photo selected from the device. Confirm the photo is not sent in a network request.
- Start Snake, Sky Shooter, and Doodle Pad on a phone and confirm their local canvas controls work. Then reload offline after caching and confirm they still start.
- In the restaurant panel, toggle Spicy and confirm the public Truth or Dare categories follow the setting.
- Run Lighthouse against the deployed diner page and record the result before release.
- The supplied itch.io game remains a reference only. Tapnosh does not load its remote build, which requires internet and may include prompts unsuitable for a family restaurant.

The supplied creators' itch.io pages do not state a license or grant commercial-use rights; commercial permission remains unverified for the three supplied titles. The diner therefore runs local Tapnosh implementations. Keep creator confirmation as a release gate if these exact third-party games are to replace them.

## Migration and release notes

Apply `migrations/0032-game-phase4.sql`, `migrations/0033-trivia-configuration.sql`, and `migrations/0034-trivia-leaderboards.sql` to the target D1 database before deploying this code. Do not deploy or apply migrations as part of the local implementation step. Confirm the scheduled Worker and existing D1 backups before any production rollout.

## Verification record

- `pnpm typecheck`: passed.
- `pnpm lint`: passed.
- Unit tests: 240/240 passed across 60 files (`pnpm exec vitest run tests/unit --maxWorkers=1`).
- Focused riddle, daily API, Trivia API and migration tests: passed, 35 tests.
- `pnpm build:page`: passed; latest initial diner JavaScript is 152.26 kB raw / 53.51 kB gzip. Full figures are in [`reports/phase4-performance.md`](reports/phase4-performance.md).
- `pnpm exec playwright test tests/e2e/games.spec.ts --reporter=line --workers=1`: 5/5 passed, including deferred Turnstile execution, offline game chunks and colouring, phone game flow, and the three local Tapnosh replacements for the supplied games.
- Latest offline-game follow-up: `pnpm typecheck` passed; ESLint on the changed TypeScript files passed; `pnpm build:page` passed at 160.29 kB initial JavaScript / 55.88 kB gzip; all 9 game Playwright tests passed, including offline reopen, Coloring, local Memory and Truth or Dare without H5P/itch requests; 12 targeted offline/vendor unit tests passed. Whole-repo `pnpm lint` currently reports errors in the leftover `tmp-webpuzzle-source/` extraction folder, which contains raw upstream JS.
- Playwright: the full browser suite passed 25/25 after wiring the three local games; the focused game suite passed 5/5. The suite covers uploads, partial website saves, mobile panel navigation, landing page, diner feature views and loading-shift regression, games, account/restaurant/card deletion flows, English-only Admin, and panel Help-to-admin support resolution.
- Targeted `tests/e2e/admin-destructive-actions.spec.ts`: passed, 1 test.
- Lighthouse 13.8.0 mobile attempts against the local diner page ended with `NO_NAVSTART` before metrics in Chrome, Edge, and Playwright Chromium. A desktop-mode attempt ended with `ENOSPC` when the system drive had no free space. No Lighthouse score or Web Vitals measurement is claimed. Real-phone and staging checks remain outstanding; see [`PHASE-7-CHECKLIST.md`](PHASE-7-CHECKLIST.md).

- On 2026-12-16, the existing Playwright suite passed 23/23 tests; the new feedback inbox browser test passed 1/1 after fixing table-number interpolation. Serial Vitest passed 240/240 tests across 60 files, including an exhaustive unauthenticated route guard test. After the dependency audit fixes, typecheck, lint, and all five production builds passed. These are local checks and do not replace the phone, staging, or permission review above.
