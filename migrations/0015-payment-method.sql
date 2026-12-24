ALTER TABLE payments ADD COLUMN payment_method TEXT CHECK (payment_method IS NULL OR payment_method IN ('cash', 'easypaisa', 'jazzcash', 'bank'));
