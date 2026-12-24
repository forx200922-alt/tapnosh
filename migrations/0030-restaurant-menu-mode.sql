ALTER TABLE restaurants ADD COLUMN menu_mode TEXT NOT NULL DEFAULT 'picture' CHECK (menu_mode IN ('picture', 'digital'));
--> statement-breakpoint
UPDATE restaurants SET menu_mode = 'digital'
WHERE account_id IN (SELECT id FROM accounts WHERE pack_premium = 1 OR all_features = 1)
   OR account_id IN (SELECT account_id FROM account_addons WHERE feature_key = 'menu' AND active = 1)
   OR account_id IN (SELECT account_id FROM account_feature_overrides WHERE feature_key = 'menu' AND enabled = 1);
