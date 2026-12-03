INSERT OR IGNORE INTO accounts (
  id, business_name, owner_name, owner_phone, plan, status, trial_ends_at,
  started_at, paid_until, grace_days, pack_basic, pack_premium, pack_advanced,
  notes, leave_reason, created_at
) VALUES
  ('01MCC5RM000000000000000000', 'Demo Cafe Noor', 'Amina Noor', '+923001234567', 'monthly', 'trial', date('now', '+5 hours', '+7 days'), CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, 7, 0, 0, 0, 'Seed demo account', NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('01MCC5RM000000000000000001', 'Demo Lahore Kitchen', 'Bilal Ahmed', '+923009876543', 'yearly', 'trial', date('now', '+5 hours', '+7 days'), CAST(strftime('%s', 'now') AS INTEGER) * 1000, NULL, 7, 0, 0, 0, 'Seed demo account', NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
