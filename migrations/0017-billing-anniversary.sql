ALTER TABLE accounts ADD COLUMN handover_on TEXT;
--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN trial_enabled INTEGER NOT NULL DEFAULT 1 CHECK (trial_enabled IN (0, 1));
--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN billing_mode TEXT CHECK (billing_mode IS NULL OR billing_mode IN ('anniversary', 'calendar_month', 'fixed_days'));
--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN price_per_card_snapshot INTEGER CHECK (price_per_card_snapshot IS NULL OR price_per_card_snapshot >= 0);
--> statement-breakpoint
ALTER TABLE accounts ADD COLUMN manual_paused INTEGER NOT NULL DEFAULT 0 CHECK (manual_paused IN (0, 1));
--> statement-breakpoint
UPDATE accounts SET handover_on = date(started_at / 1000, 'unixepoch', '+5 hours') WHERE handover_on IS NULL;
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN period_start TEXT;
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN period_end TEXT;
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN method TEXT CHECK (method IS NULL OR method IN ('cash', 'bank', 'easypaisa', 'jazzcash', 'other', 'adjustment'));
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN paid_at INTEGER;
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN created_by TEXT REFERENCES user(id) ON DELETE SET NULL;
--> statement-breakpoint
UPDATE payments SET period_start = covers_from, period_end = covers_to, method = COALESCE(payment_method, 'other'), paid_at = created_at
WHERE kind IN ('first', 'renewal', 'complimentary') AND covers_from IS NOT NULL AND covers_to IS NOT NULL;
--> statement-breakpoint
INSERT INTO payments(id, account_id, kind, pack_key, plan_at_payment, amount_rs, paid_on, covers_from, covers_to, note, voided_at, void_reason, created_at, updated_at, period_start, period_end, method, paid_at)
SELECT 'legacy-coverage-' || a.id, a.id, 'complimentary', NULL, a.plan, 0, a.handover_on, a.handover_on, a.paid_until,
       'Legacy coverage preserved', NULL, NULL, a.started_at, a.started_at, a.handover_on, a.paid_until, 'adjustment', a.started_at
FROM accounts a
WHERE a.plan <> 'onetime' AND a.paid_until IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM payments p WHERE p.account_id = a.id AND p.voided_at IS NULL AND p.period_end IS NOT NULL
);
--> statement-breakpoint
CREATE INDEX payments_account_period_idx ON payments(account_id, period_start, period_end) WHERE period_start IS NOT NULL;
--> statement-breakpoint
CREATE TRIGGER payments_reject_period_overlap_insert BEFORE INSERT ON payments
WHEN NEW.period_start IS NOT NULL AND NEW.period_end IS NOT NULL AND NEW.voided_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'payment_period_overlap')
  WHERE EXISTS (
    SELECT 1 FROM payments old
    WHERE old.account_id = NEW.account_id AND old.voided_at IS NULL
      AND old.period_start IS NOT NULL AND old.period_end IS NOT NULL
      AND old.period_start <= NEW.period_end AND old.period_end >= NEW.period_start
  );
END;
--> statement-breakpoint
CREATE TRIGGER payments_reject_period_overlap_update BEFORE UPDATE OF period_start, period_end, voided_at ON payments
WHEN NEW.period_start IS NOT NULL AND NEW.period_end IS NOT NULL AND NEW.voided_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'payment_period_overlap')
  WHERE EXISTS (
    SELECT 1 FROM payments old
    WHERE old.account_id = NEW.account_id AND old.id <> NEW.id AND old.voided_at IS NULL
      AND old.period_start IS NOT NULL AND old.period_end IS NOT NULL
      AND old.period_start <= NEW.period_end AND old.period_end >= NEW.period_start
  );
END;
--> statement-breakpoint
INSERT OR IGNORE INTO settings(key, value, created_at) VALUES
  ('billing_period_mode', '"anniversary"', unixepoch() * 1000),
  ('billing_period_days', '30', unixepoch() * 1000),
  ('billing_grace_days', '7', unixepoch() * 1000),
  ('billing_auto_block', 'true', unixepoch() * 1000),
  ('trial_days', '7', unixepoch() * 1000);
