CREATE TABLE account_addons (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL,
  price_paid INTEGER NOT NULL CHECK (price_paid >= 0),
  added_at INTEGER NOT NULL,
  PRIMARY KEY (account_id, feature_key)
);
--> statement-breakpoint
CREATE INDEX account_addons_account_added_idx ON account_addons(account_id, added_at);
