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
- [x] Dependency audit: `ws` high finding resolved via `pnpm-workspace.yaml` override (`ws >= 8.23.0`); `pnpm audit --audit-level=high` passes cleanly (remaining moderate `esbuild` is dev-only inside `drizzle-kit`).
- [x] Run the full Playwright phone-size suite (`pnpm test:e2e`: 6/6 tests passing, including diner home layout, 44px touch targets, 2px focus-visible ring, EN/RU i18n, Privacy/Terms, XSS safety, paused state, and offline games).
- [x] Diner page accessibility & performance pass: global `:focus-visible` outline, >=44px touch targets on interactive controls, `role="dialog"`/`aria-modal` on sheets, `role="status"` on loading/offline banners, `<html lang>` sync, `/r/:slug/assets/:file` service-worker module support, and initial diner JS bundle at 55.88 KB gzipped (budget 120 KB).

## Cloudflare staging setup

Current Wrangler OAuth is authenticated to account `46320ee368e9eb656eddea57f01c193e`, while `wrangler.jsonc` names `56876b726445ea16d422aef0adb5b9de`. The staging database check failed with Cloudflare Authentication error 10000. Do not migrate or deploy until the account owner supplies the correct account credentials and the matching staging D1 id. Keep `CLOUDFLARE_ACCOUNT_ID`, `STAGING_D1_ID`, `STAGING_BASE_URL`, `STAGING_TURNSTILE_SITE_KEY`, and separate environment secrets configured in GitHub Actions.

After account access is corrected:

1. Confirm `wrangler d1 info tapnosh-staging --env staging` identifies the intended database and `version: production`.
2. Confirm `tapnosh-backups-staging` exists, is private, and is attached as `BACKUPS` to the staging Worker. Confirm the production bucket is private too.
3. Apply migrations and deploy staging through the existing CI workflow. Check `/api/health`, response security headers, device bootstrap, and Turnstile-backed public writes.
4. In Cloudflare Zero Trust > Access > Applications, create a self-hosted application for `tapnosh-staging.marwolfindustries.workers.dev/admin` and `/admin/*`. Add an allow policy for the named operator email/group and a deny-by-default policy. Confirm `/panel` and `/r/<slug>` remain public.
5. In Workers > tapnosh-staging > Observability, enable Workers Issues notifications for the site-down/failure condition and error spikes. Configure email or the chosen webhook destination and verify delivery with a staging failure.
6. Run and record one staging Time Travel restore and one R2 export restore into an isolated temporary D1 database before launch.
7. Complete Section 10.1 and 10.2 in `docs/SPEC.md`, including the three physical phones, NFC and QR, menu, pack, privacy, voucher, security, accessibility and throttled performance checks.

## Production readiness

- [ ] Configure Cloudflare Access for the production `/admin` route with the correct controlled hostname and operator allowlist.
- [ ] Set Cloudflare Workers Issues, 5xx/error-rate monitors, login-failure/rate-limit alerts, and verify notification delivery.
- [ ] Confirm D1 Time Travel and perform both restore drills, with records in the operations log.
- [ ] Set the final controlled `BASE_URL`, production D1 id, separate production secrets, Turnstile keys and private R2 backup bucket in the production environment.
- [ ] Complete the real-device and content review items in Section 10.1 and the pilot restaurant/chip items in Section 10.2.
- [ ] Review Privacy and Terms with the business owner and legal reviewer before the public launch.

The `[x]` items are repository changes. Cloudflare dashboard setup, remote restore drills, external alert delivery, production configuration and physical-device checks remain unchecked until they are verified in the intended account and staging environment.
