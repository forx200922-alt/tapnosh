# D1 backup and restore guide

## Backups

- D1 Time Travel is built in and always on for databases on D1's production storage backend. Check the database `version` with `wrangler d1 info`; Time Travel requires `production`. The available recovery window is 7 days on Workers Free and 30 days on Workers Paid.
- `.github/workflows/weekly-backup.yml` exports the production database every Sunday at 20:15 UTC (Monday 01:15 in Pakistan) and uploads it to `tapnosh-backups-prod/d1/production/<UTC-date>-<run-id>-<attempt>.sql` in R2. It also keeps a 90-day GitHub Actions artifact and supports a manual run.
- Before the first export, enable R2 and create the `tapnosh-backups-prod` bucket. The GitHub production token needs D1 read and R2 write access. The R2 bucket must remain private. Do not enable public access or attach a public custom domain. Keep the GitHub production environment credentials restricted to the backup workflow and authorized maintainers.
- The staging database uses the same Time Travel behavior. Weekly export is production-only; staging can be exported manually before a restore drill.

## Restore from Time Travel

1. Stop production writes by pausing affected restaurants or the site, and record the UTC time to restore to.
2. Confirm the target database name and account. Never run a production restore against staging or vice versa.
3. For staging verification, run `pnpm exec wrangler d1 time-travel info tapnosh-staging --env staging --timestamp <UTC-RFC3339>` and confirm the returned bookmark is the intended point.
4. Restore staging with `pnpm exec wrangler d1 time-travel restore tapnosh-staging --env staging --timestamp <UTC-RFC3339>`. This overwrites the database. Verify `/api/health`, sign-in, sample restaurant data, cards, menus, vouchers and trivia state.
5. For a production incident, first retrieve the bookmark and have a second operator verify the target and timestamp. Then run the corresponding command against `tapnosh-production --env production`. Save the previous bookmark printed by Wrangler so the restore can be undone if necessary.
6. Resume writes only after the diner page and both operator surfaces pass smoke checks.

## Restore from the weekly R2 export

1. Download the chosen `d1/production/<UTC-date>-<run-id>-<attempt>.sql` object from the private R2 bucket to an access-controlled workstation with `pnpm exec wrangler r2 object get tapnosh-backups-prod/d1/production/<object-name>.sql --remote --file <local-export.sql>`. Treat the dump as confidential restaurant data; do not attach it to a ticket or commit it.
2. Create a new temporary D1 database for the restore drill. Do not import into the live production database.
3. Apply the dump to the temporary database with `pnpm exec wrangler d1 execute <temporary-database-name> --remote --file <local-export.sql>` using the production account and the temporary database binding.
4. Compare row counts for accounts, restaurants, cards, dishes, vouchers, events and trivia data with the expected backup date. Check representative records and ensure the SQL completed without errors.
5. Run the application against the temporary database in an isolated staging configuration. Verify sign-in, restaurant and menu loading, voucher lookups and Table Trivia state.
6. Delete the temporary database only after the drill results are recorded. The production restore procedure still requires a deliberate outage window and a second-person target check.

## Alert setup

- The staging health workflow calls `/api/health` every five minutes. Configure GitHub Actions failure notifications for the maintainers who own staging.
- In Cloudflare Workers > the production Worker > Observability, enable Workers Issues notifications for failed invocations, uncaught exceptions and 5xx responses. Add a Workers Logs Monitor for a sustained increase in 5xx logs and another for unusual `rate_limited` responses. Preview each query before enabling notifications.
- Configure Cloudflare Access before launch using the Access runbook in `docs/PHASE-7-CHECKLIST.md`.

## Restore drill record

Record date, operator, environment, source (Time Travel or R2), selected point/object, completion status, row-count checks, application smoke checks and follow-up actions. Perform and record both restore drills before launch and at least every six months.
