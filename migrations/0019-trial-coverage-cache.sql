UPDATE accounts SET paid_until = trial_ends_at
WHERE trial_enabled = 1 AND paid_until IS NULL
  AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.account_id = accounts.id AND p.voided_at IS NULL AND p.period_end IS NOT NULL);
