# Phase 5 performance and upload report

## Bundle size

Measured with `pnpm build:page` on 17 December 2026:

| Diner asset | Raw | Gzip |
| --- | ---: | ---: |
| Initial JavaScript (`main`) | 152.26 kB | 53.51 kB |
| Initial CSS (`main`) | 50.91 kB | 11.23 kB |
| Daily Spin and Challenge (lazy) | 9.35 kB | 3.67 kB |
| Kids' Colouring studio (lazy) | 86.20 kB | 8.53 kB |
| PhotoSwipe JavaScript (loaded on image interaction) | 58.76 kB | 17.05 kB |
| PhotoSwipe CSS | 4.34 kB | 1.40 kB |

The initial JavaScript remains below the 120 kB gzip budget. PhotoSwipe stays outside the initial bundle and is imported when a diner opens an image. Game runtimes, each colouring picture, and Daily Spin/Challenge are split into lazy chunks. Main and menu images declare display dimensions; secondary menu images use lazy loading and async decoding. The admin bundle is 525.41 kB raw (154.16 kB gzip) and triggers Vite's 500 kB warning; the diner bundle budget is unaffected.

## Mobile loading and layout-shift follow-up

A delayed-config Playwright regression test exposed a large shift while Preact changed from its loading view to the diner home. Both views had a `div` at the same child position, so Preact reused the 56 × 56 px ripple loader as the full-width, full-height `.diner-home`. The loading wrapper is now a `section`, which makes Preact replace it rather than resize it. `tests/e2e/diner-features.spec.ts` delays the restaurant response and asserts cumulative layout shift stays below 0.1.

One before/after Playwright Chromium lab run used a 360 × 640 viewport, DPR 2, mobile/touch emulation, 4× CPU throttling, 150 ms network latency, 200 KiB/s download and 75 KiB/s upload against the local `/r/werv` page:

| Metric | Before | After |
| --- | ---: | ---: |
| First Contentful Paint | 2,288 ms | 1,848 ms |
| Largest Contentful Paint | 2,384 ms | 1,848 ms |
| Cumulative Layout Shift | 0.45625 | 0 |

This is a single Playwright lab comparison, not Lighthouse or field data. It shows a directional improvement and does not establish a Lighthouse score.

## HAR review and upload diagnosis

The supplied `Downloads/download` HAR is malformed and mixes `/panel`, diner, Trivia, and game interactions. A raw scan recovered 45 request records, including 32 with total times of at least 500 ms. The slowest were two unrelated creator-hosted colouring frames (3.2–3.6 s), their assets (2.1–2.9 s), external Google Tag Manager scripts (0.8–1.9 s), and a 404 analytics request. The HAR also captured slow local Trivia and API calls, but its recurring 570–650 ms wait/receive component appears on tiny responses and 404s as well; it is not a reliable attribution baseline. A fresh local HTTP check measured one cold health call at 173 ms and warm health, menu, payment-details and diner requests at 21–100 ms. The complete per-request list and analysis are in [`network-har-analysis-2026-12-16.md`](network-har-analysis-2026-12-16.md).

The colouring frames have been replaced by local picture assets and no longer load itch.io, Google Tag Manager or the broken analytics URL when the diner opens Colouring. A browser regression test checks that. The current Snake, Sky Shooter, and Doodle Pad slots use original local Tapnosh games. The HAR predates that change and is historical evidence only; it does not describe the current game requests.

The live browser console exposed a Turnstile integration error: `size: "invisible"` is invalid and the widget's default auto-execution was followed by a second `execute()`. The client now uses deferred `execution: "execute"` and calls `execute()` once; a focused browser test checks those options. The page also now declares its SVG favicon, replacing the captured `/favicon.ico` 404. The HAR contains no logo or cover upload request, so it cannot identify the original upload failure. Code review found the admin branding handler rejected uploads when the `MEDIA` binding was absent, even though the shared storage layer supports D1 fallback. The handler now uses that shared storage path. `tests/unit/branding-upload.test.ts` covers uploading and serving a logo without a `MEDIA` binding.

The HAR contains no logo or cover upload request, so it cannot identify an upload failure from network evidence. Code review found the admin branding handler rejected uploads when the `MEDIA` binding was absent, even though the shared storage layer supports D1 fallback. The handler now uses that shared storage path. `tests/unit/branding-upload.test.ts` covers uploading and serving a logo without a `MEDIA` binding. The HAR includes third-party game-frame requests from the earlier build. Those three slots now use local Tapnosh games, with no copied creator files or third-party requests. The supplied source titles and permission review are documented in [`GAME-LICENSES.md`](../GAME-LICENSES.md).

## Verification limits

Strict typecheck and lint passed against the patched dependency tree. All 240 unit tests across 60 files passed serially, including the exhaustive unauthenticated admin/owner route check. All five production Vite builds passed after the dependency update, with outputs directed to the secondary drive while C: was full. After wiring the local games, `pnpm build:page` passes at 152.26 kB raw / 53.51 kB gzip initial JavaScript. The game Playwright suite passes 5/5, including phone controls and offline loading. The full Playwright suite now passes 25/25, including the local game flows, offline loading, and feature pages. Local smoke checks returned HTTP 200 from `/api/health`, `/r/werv`, `/admin/`, and `/panel/`; a Chromium page capture rendered the diner page at `/r/werv`.

Lighthouse 13.8.0 and 13.6.0 did not produce a navigation trace against the local diner route: both exited with `NO_NAVSTART`. Lighthouse 13.6.0 succeeded against `example.com` and a minimal local HTTP page. A minimal local page with only `Cross-Origin-Opener-Policy: same-origin` reproduced `NO_NAVSTART` in the same Chrome/Lighthouse setup. This isolates a plausible interaction with the required COOP response header, but does not prove that COOP is the only cause on the full Worker page. The header remains required by `docs/SECURITY.md` and was not weakened to obtain a score. No Lighthouse score or Lighthouse Web Vitals measurement is claimed. Staging `/api/health` returned HTTP 200, while the local fixture slug `werv` is not present on staging (HTTP 404). HAR timings vary by network and do not establish a repeatable performance baseline; run Lighthouse against a seeded staging restaurant with a tracing setup that supports the required security headers.
