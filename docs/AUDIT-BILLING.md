# Billing audit

Audit date: 13 December 2026. This describes the checked-in implementation in this workspace; it does not assume that the deployed D1 database has the same migrations applied.

## 1. Is a restaurant page blocked after the due date and grace period?

The account status is refreshed by the daily cron in `src/server/admin/accounts/status-cron.ts:16-27`, but the public restaurant config route also calculates the status while handling the request in `src/server/public/routes.ts:31-45`. The restaurant panel status endpoint does the same in `src/server/panel/routes.ts:22-34`. The shared rules are in `src/server/admin/accounts/status.ts:35-58`: paid access continues through `paid_until`, grace continues through `paid_until + grace_days`, and a later request is paused. Therefore a missed cron does not by itself leave a page active; request-time computation uses the stored paid-until date. The page still depends on `paid_until` having been kept in sync with the payment ledger.

## 2. What does “Paid Until” represent, and can it disagree with payments?

`accounts.paid_until` is a stored date, not a computed query result. It is initially written when an account is created in `src/server/admin/accounts/routes.ts:80-82`; ledger recomputation updates it from non-voided subscription and complimentary payment coverage in `src/server/admin/accounts/ledger-sql.ts:30-34`. The account details endpoint returns the account row in `src/server/admin/accounts/routes.ts:108-117`, and the Admin renders `account.paidUntil` in `src/admin/main.ts:342-345`.

The intended value is the furthest `covers_to` among non-voided `first`, `renewal`, or `complimentary` payments. Since it is independently stored, it can disagree if any write path changes a payment without running `accountLedgerRecompute`, if a migration/manual database edit bypasses the ledger logic, or if the deployment is missing a required migration. Existing payment, void and edit routes call the recomputation helper, but the schema does not prevent drift.

## 3. How “Mark as Paid” works, and why it can return HTTP 500

The Admin opens `MarkPaidDialog` from the account list (`src/admin/main.ts:215,219-255`). It posts a `renewal` payment (or an `onetime` payment) to `POST /api/admin/accounts/:id/payments` (`src/admin/main.ts:228-232`). The route validates and computes the payment, then batches the payment insert, audit insert and account ledger recomputation (`src/server/admin/accounts/routes.ts:156-207`).

There is no `try/catch` around that final `DB.batch` at `src/server/admin/accounts/routes.ts:186-193`. A D1 error therefore bubbles into Hono's generic 500 response. One concrete schema-sensitive failure is the `payment_method` column used by the insert (`src/server/admin/accounts/routes.ts:186-187`), which only exists after migration `migrations/0015-payment-method.sql:1`; a database where that migration has not been applied will reject every Mark as Paid insert. The account/payment validation errors are otherwise converted to 400/409 before the batch. The repository does not contain production D1 error logs, so the particular historical 500 cannot be attributed to one database exception from local source alone.

Root cause established from source: the write path assumes the live D1 schema is current and allows SQL/schema errors to escape without a route-level error mapping. Confirming and correcting a production migration mismatch requires checking the target D1 migration state; the account owner credentials and intended production database are not present in this workspace.

## 4. “Record Payment” versus “Mark as Paid”

They are separate UI entry points into the same payment route and ledger. “Mark as Paid” is a shortcut that creates a renewal for one or twelve months (or an onetime payment), with method and paid date (`src/admin/main.ts:219-255`). The account detail page’s “Record Payment” form supports broader ledger kinds—first payment, renewal, complimentary coverage, pack, and change fee—then posts to the same `POST /api/admin/accounts/:id/payments` route (`src/admin/main.ts:389-395`). The server schema and ledger logic for those kinds are in `src/server/admin/accounts/payments.ts:5-110`.

The two actions therefore do not have separate persistence or status logic today. The detail-page form is more general and can add non-subscription ledger entries; it does not currently satisfy the prompt's requested removal.

## Findings and current-phase boundary

This audit confirms two design gaps for a billing rewrite: `paid_until` is cached as an independent account column, and Mark as Paid's final D1 batch has an unhandled schema/database error path. The schema mismatch must be checked against the actual target database before claiming a production-specific root cause. No database or payment data was changed for this audit.

The repository's `docs/SPEC.md` defines Phase 7 as the current completed code phase (`docs/PHASE-7-CHECKLIST.md`). The remaining requested prompt parts are new billing, settings, landing CMS, menu, games, and layout scope beyond that phase, so they are not implemented in this phase-limited audit.
