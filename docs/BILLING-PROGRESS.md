# Billing implementation progress

Date: 13 December 2026 (Asia/Karachi)

The admin can choose the card handover and first payment date. The optional seven-day trial moves handover seven days from the trial start by default. Without a trial, the selected handover date is the first due date. Monthly renewals stay anchored to that day; a 31 January handover renews on 28 February in a non-leap year, then on 31 March. The seven-day grace example blocks on 9 January after coverage through 31 December.

`migrations/0017-billing-anniversary.sql`, `0018-account-card-count.sql`, and `0019-trial-coverage-cache.sql` preserve legacy rows, add period and account fields, and synchronize trial coverage. They were applied successfully to the local D1 database; no remote migration or deployment was performed.

The sole subscription payment form is Mark as Paid. It writes one row per paid month, rejects overlaps, and supports voiding with a reason. Account, panel, public page, menu, daily game, and trivia reads compute access from non-voided payment periods and settings at request time. The scheduled refresh uses the same computation. Account details show derived coverage, a summary, a 12-month view, and CSV export. The older Record Payment form and payment edit route were removed.

Verification: `pnpm typecheck`, `pnpm lint`, `pnpm test` (178 tests in 46 files), `pnpm build`, and `pnpm db:migrate:local` passed. The diner main JavaScript is 36.06 KB gzip, the shared schema chunk is 25.36 KB gzip, and the lazy colouring module is 11.36 KB gzip. The initial page remains below the 120 KB gzip budget; each generated colouring SVG is below 8 KB.

Part 1 still needs editable package and feature selection, account toggle and dashboard browser verification, a setting-backed price snapshot and trial duration, configurable paused-page content, and targeted cache invalidation. Parts 2–6 of Prompt 1 and the remaining Prompt 2 items in `docs/COLOURING-REPORT.md` are unfinished. The current working tree contains extensive changes from the broader prompt work, so no commit was made for this incomplete part.
