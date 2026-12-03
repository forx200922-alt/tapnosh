ALTER TABLE `payments` ADD COLUMN `voided_at` integer;
--> statement-breakpoint
ALTER TABLE `payments` ADD COLUMN `updated_at` integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE `login_attempts` ADD COLUMN `created_at` integer NOT NULL DEFAULT 0;
--> statement-breakpoint
INSERT OR IGNORE INTO `settings` (`key`, `value`, `created_at`) VALUES
  ('prices', '{"base_card_rs":600,"monthly_card_rs":600,"yearly_card_rs":7200,"onetime_card_rs":6000,"basic_pack_rs":300,"premium_pack_rs":800,"advanced_pack_rs":1000,"change_fee_rs":200}', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('fair_use_limit', '3', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('grace_days', '7', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('most_loved', '{"count":3,"minimum_hearts":5}', CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  ('streak_max_gap_days', '7', CAST(strftime('%s', 'now') AS INTEGER) * 1000);
