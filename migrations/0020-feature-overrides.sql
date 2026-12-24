CREATE TABLE account_feature_overrides (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL,
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  updated_at INTEGER NOT NULL,
  updated_by TEXT REFERENCES user(id) ON DELETE SET NULL,
  PRIMARY KEY (account_id, feature_key)
);
--> statement-breakpoint
CREATE INDEX account_feature_overrides_account_idx ON account_feature_overrides(account_id);
