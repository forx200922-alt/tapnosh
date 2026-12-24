# Changelog

## 2026-12-17

- Added offline number practice to Table Trivia using locally generated questions; its scores stay on the device and remain separate from server-scored games and leaderboards.
- Removed the remote-only H5P Memory and You&Me Truth or Dare frames; Kids' Memory and Truth or Dare now use local game code and content for offline play.
- Updated the offline-preparation message to describe the local game files saved on this device.

## 2026-12-16

- Replaced the two unrelated third-party colouring frames with the local offline-capable studio; fixed Turnstile's invalid invisible-size/duplicate-execute flow and declared the diner favicon.
- Fixed the landscape game view so the Rotate your phone prompt only appears on short, narrow phone screens; desktop and tablet game hubs remain visible.
- Wired the local Tapnosh Snake, Sky Shooter, and Doodle Pad games into the diner as lazy-loaded, offline-capable games.

- Fixed translated table-number labels in the restaurant feedback inbox and added browser coverage for newest-first display and rating filters.

- Added an authorization regression check that exercises every registered admin and owner API route without a session.

- Patched vulnerable transitive dependency resolutions for esbuild, css-what, and minimatch; `pnpm audit` now reports no known vulnerabilities.

- Prevented a large layout shift when the diner loading state transitions to the restaurant home; added a delayed-load Playwright CLS regression check.
- Replaced repeated Truth-or-Dare prompts with unique bilingual cards across Friends, Family, and Spicy categories.

## Unreleased — Phase 4 games

- Expanded Kids' Corner games, added game guides, local progress, and offline loading.
- Added Trivia question count/category/difficulty choices, scheduled Open Trivia DB sync, filtered custom nicknames, and restaurant top-ten leaderboards for today and all time.
- Added the admin riddle editor and CSV/JSON import templates, with server validation, preview and duplicate reporting.
- Added per-device and tapped-table riddle no-repeat tracking and an exhaustion restart flow while preserving the daily streak rules.
- Updated Privacy and Terms text for retained Trivia leaderboard entries.
- Added D1 migrations `0032-game-phase4.sql`, `0033-trivia-configuration.sql`, and `0034-trivia-leaderboards.sql`.

### Deployment notes

Apply the three migrations in order before deploying. The Open Trivia DB sync uses the existing scheduled Worker; confirm the Worker Cron Trigger and `TURNSTILE_SECRET_KEY` / `TURNSTILE_SITE_KEY` are configured for each environment. No production migration or deployment was performed during local implementation.
