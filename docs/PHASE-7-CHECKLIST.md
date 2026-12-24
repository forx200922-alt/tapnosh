# Phase 7 staging and launch checklist

## Code and automated checks

- [x] Public `POST`, `PUT`, `PATCH` and `DELETE` requests require a same-origin `Origin` header.
- [x] Public writes are rate limited per hashed IP and, when available, hashed device token. Raw IPs and device tokens are not written to the limiter table.
- [x] Every public write route verifies a Turnstile token on the server. This includes device bootstrap, events, hearts, spins, voucher redemption, riddle answers, trivia join/start/answer, solo trivia start and score submission.
- [x] The solo trivia run is created with `POST`; no state changes through a `GET` request.
- [x] Worker exception logging records only a Cloudflare request id, a static route label, the exception name and a sanitized error. It does not log request bodies, tokens, coordinates or accuracy.
- [x] Workers Logs and traces are enabled in `wrangler.jsonc`; application errors are sent to Workers Issues.
- [x] The staging health check workflow runs every five minutes.
- [x] The weekly production export workflow and restore procedure are in place.
- [x] Privacy and Terms copy is available in English and Roman Urdu, in the diner footer.
- [x] Dependency audit: `pnpm audit` reports no known vulnerabilities after lockfile overrides to patched `esbuild`, `css-what`, and `minimatch` versions; the `ws >= 8.23.0` override remains.
- [x] Reinstalled the patched lockfile and verified typecheck, lint, all 246 unit tests, and all five production builds. The local dependency tree is on the secondary drive because C: ran out of space.
- [x] Run the full Playwright suite (43/43 passed on the 2026-12-18 rerun). Coverage includes diner layout/accessibility and CLS, EN/RU i18n, Privacy/Terms, XSS safety, paused state, offline games, account/restaurant/card deletion, support inbox flow, landing page, panel navigation, and a four-device shared Trivia round.
- [x] Add and pass an exhaustive unit check that unauthenticated requests are rejected for every registered `/api/admin/*` and `/api/panel/*` route.
- [x] Diner page accessibility & performance pass: global `:focus-visible` outline, >=44px touch targets on interactive controls, `role="dialog"`/`aria-modal` on sheets, `role="status"` on loading/offline banners, `<html lang>` sync, `/r/:slug/assets/:file` service-worker module support, and initial diner JS bundle at 55.88 kB gzip (budget 120 kB).

## Latest local verification (2026-12-18)

- `pnpm typecheck`: passed.
- `pnpm lint`: passed. ESLint excludes the adapted game source and the temporary upstream Webpuzzle extraction; the active Tapnosh code remains linted.
- `pnpm test`: 246/246 tests passed across 61 files.
- `pnpm build`: all five production builds passed. Vite reports large initial chunks for Admin (158.68 kB gzip), Panel (139.18 kB gzip), and Help (126.95 kB gzip); the public diner bundle is 160.29 kB raw / 55.88 kB gzip, below its 120 kB gzip budget.
- `pnpm test:e2e -- --workers=1 --reporter=line`: 43/43 passed against local D1 on the 2026-12-18 rerun, including offline game preload/reopen, picture menu, owner/admin flows, support, full 20- and 100-question solo Trivia rounds, and single- and four-device shared table lobby/reveal/leaderboard flows. A prior attempt reported a transient Wrangler `ENOSPC` log-write error; it did not recur on the clean full rerun.
- `tests/e2e/diner-features.spec.ts`: 15/15 feature cases passed in the full run, including 20- and 100-question solo Trivia, shared rounds across four diners, the 100-dish menu, Daily Challenge answer/location flow, Daily Spin denial and server rejection messaging, voucher redemption, and touch-based picture-menu gestures.
- Focused diner phone checks (1/1 each): 100-dish menu at 360px with category/search, lazy photos, no horizontal overflow, heart/local-favourite updates, favourites-only/tag filters, price/most-loved sorts and reset; configured branding/theme with lazy logo/cover viewers and close buttons; active footer attribution and Privacy/Terms links; two-page printed-menu viewer navigation, counter, touch swipe, pinch zoom, close button and back close; configured contact/social/review links, Wi-Fi copy plus fallback/QR guidance, payment copy/QR enlargement, Daily Challenge answer/location flow, Daily Spin success, denied-location message and voucher redemption, and deals/testimonials/taste-quiz/split-bill interactions.
- E2E requests require the browser origin and Worker `BASE_URL` to match. This run used `http://127.0.0.1:8788`; the Playwright server must be started with the same `BASE_URL`. The seed script writes only to local D1.
- The ChatGPT Cloudflare app connector is currently disconnected. A separate legacy Cloudflare read-only connection authenticates as `forx200922@gmail.com`, lists only `Forx200922@gmail.com's Account`, and finds no Tapnosh D1 database. Staging D1 `tapnosh-staging` was previously verified as the configured UUID on D1's production backend, and migrations 0013–0035 were applied successfully. The pre-migration business tables were empty; the starter Trivia bank now contains 200 questions. Time Travel is available, and the staging health endpoint returned 200 after migration. No Worker deployment was attempted.
- On 2026-12-18, Wrangler reported that its auth token had expired and could not be refreshed because the Cloudflare auth server was unreachable. It also could not open its log under the restricted filesystem permissions (`EPERM`), so current remote state could not be revalidated through Wrangler in this session.
- Staging deployment is still gated: Cloudflare reports that R2 is not enabled for this account, so the configured staging media bucket cannot be listed, and `wrangler secret list --env staging` returns no secrets. Do not upload the local `.dev.vars` values as staging secrets. Physical-device checks, restore drills, alert delivery, legal review, and production setup remain open below.

## Cloudflare staging setup

The ChatGPT Cloudflare app connector is disconnected, and the separate legacy read-only Cloudflare connection is authenticated to an account without the Tapnosh D1 databases. Local Wrangler previously authenticated to the configured account `9129e086b432f5064ec482d0688b16a6`; `wrangler d1 list --json` confirmed staging D1 `f07b91d2-35a5-4ab0-8843-60c681dd70a0` and production D1 `725d4107-77ba-4b90-9fdf-b176696a2625` both use the production backend. Wrangler verified the staging D1 UUID and applied migrations 0013–0035; `wrangler d1 migrations list --remote --env staging` reported no migrations to apply. A post-migration read confirmed the 200-question starter bank and the support and Trivia leaderboard tables. The staging health endpoint returned 200. Wrangler's local auth token is now expired and could not refresh during the 2026-12-18 verification.

R2 is not enabled on this Cloudflare account: `wrangler r2 bucket list` returned Cloudflare error 10042. The staging Worker currently has no secrets, and its last deployment is from 2026-12-06. The production build and `wrangler deploy --env staging --dry-run` pass (the dry-run packages assets but does not contact a missing bucket or deploy). Do not deploy until R2 is enabled, required staging secrets are configured, and the staging media and backup buckets are verified. Keep `CLOUDFLARE_ACCOUNT_ID`, `STAGING_D1_ID`, `STAGING_BASE_URL`, `STAGING_TURNSTILE_SITE_KEY`, and separate environment secrets configured in GitHub Actions.

After staging resources and secrets are ready:

1. Confirm `wrangler d1 info tapnosh-staging --env staging` continues to identify the intended database and `wrangler d1 list --json` reports `version: production`. (Verified 2026-12-17.)
2. Enable R2, then confirm `tapnosh-staging-media` and the private `tapnosh-backups-staging` bucket exist. Confirm the production media and backup buckets are private too. Backups are transferred by Wrangler; the Worker does not need an R2 backup binding.
3. Configure the staging site key and Worker secrets through the existing CI environment; keep local development secrets separate.
4. The staging migrations are applied. Deploy staging through the existing CI workflow once its R2 and secret requirements are met. Check `/api/health`, response security headers, device bootstrap, and Turnstile-backed public writes.
5. In Cloudflare Zero Trust > Access > Applications, create a self-hosted application for `tapnosh-staging.marwolfindustries.workers.dev/admin` and `/admin/*`. Add an allow policy for the named operator email/group and a deny-by-default policy. Confirm `/panel` and `/r/<slug>` remain public.
6. In Workers > tapnosh-staging > Observability, enable Workers Issues notifications for the site-down/failure condition and error spikes. Configure email or the chosen webhook destination and verify delivery with a staging failure.
7. Run and record one staging Time Travel restore and one R2 export restore into an isolated temporary D1 database before launch.
8. Complete Section 10.1 and 10.2 in `docs/SPEC.md`, including the three physical phones, NFC and QR, menu, pack, privacy, voucher, security, accessibility and throttled performance checks.

## Production readiness

- [ ] Confirm two-factor authentication is enabled on the Cloudflare, GitHub, and business email accounts.
- [ ] Configure Cloudflare Access for the production `/admin` route with the correct controlled hostname and operator allowlist.
- [ ] Set Cloudflare Workers Issues, 5xx/error-rate monitors, login-failure/rate-limit alerts, and verify notification delivery.
- [ ] Confirm D1 Time Travel and perform both restore drills, with records in the operations log.
- [ ] Set the final controlled `BASE_URL`, production D1 id, separate production secrets, Turnstile keys and private R2 backup bucket in the production environment.
- [ ] Complete the real-device and content review items in Section 10.1 and the pilot restaurant/chip items in Section 10.2.
- [ ] Review Privacy and Terms with the business owner and legal reviewer before the public launch.

The `[x]` items are repository changes. Cloudflare dashboard setup, remote restore drills, external alert delivery, production configuration and physical-device checks remain unchecked until they are verified in the intended account and staging environment.
