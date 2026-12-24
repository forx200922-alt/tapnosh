ALTER TABLE accounts ADD COLUMN all_features INTEGER NOT NULL DEFAULT 0 CHECK (all_features IN (0, 1));
