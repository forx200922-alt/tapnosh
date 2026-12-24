CREATE TABLE account_pack_selection (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  pack_key TEXT NOT NULL CHECK (pack_key IN ('basic', 'premium', 'advanced')),
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  updated_at INTEGER NOT NULL,
  updated_by TEXT REFERENCES user(id) ON DELETE SET NULL,
  PRIMARY KEY (account_id, pack_key)
);
--> statement-breakpoint
CREATE INDEX account_pack_selection_account_idx ON account_pack_selection(account_id);
