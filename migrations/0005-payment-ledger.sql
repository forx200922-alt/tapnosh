CREATE TABLE `payments_next` (
  `id` text PRIMARY KEY NOT NULL,
  `account_id` text NOT NULL REFERENCES `accounts` (`id`) ON DELETE CASCADE,
  `kind` text NOT NULL CHECK (`kind` IN ('first', 'renewal', 'pack', 'onetime', 'change_fee', 'complimentary')),
  `pack_key` text CHECK (`pack_key` IS NULL OR `pack_key` IN ('basic', 'premium', 'advanced')),
  `plan_at_payment` text NOT NULL CHECK (`plan_at_payment` IN ('monthly', 'yearly', 'onetime')),
  `amount_rs` integer NOT NULL CHECK (`amount_rs` >= 0),
  `paid_on` text NOT NULL,
  `covers_from` text,
  `covers_to` text,
  `note` text,
  `voided_at` integer,
  `void_reason` text,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL DEFAULT 0,
  CHECK ((`kind` = 'pack' AND `pack_key` IS NOT NULL AND (`amount_rs` > 0 OR `note` IS NOT NULL)) OR (`kind` <> 'pack' AND `pack_key` IS NULL)),
  CHECK ((`kind` = 'complimentary' AND `amount_rs` = 0 AND `covers_to` IS NOT NULL AND `note` IS NOT NULL) OR (`kind` <> 'complimentary' AND (`amount_rs` > 0 OR (`kind` = 'pack' AND `note` IS NOT NULL)))),
  CHECK ((`voided_at` IS NULL AND `void_reason` IS NULL) OR (`voided_at` IS NOT NULL AND `void_reason` IS NOT NULL))
);
--> statement-breakpoint
INSERT INTO `payments_next` (`id`, `account_id`, `kind`, `pack_key`, `plan_at_payment`, `amount_rs`, `paid_on`, `covers_from`, `covers_to`, `note`, `voided_at`, `void_reason`, `created_at`, `updated_at`)
SELECT p.`id`, p.`account_id`, p.`kind`, p.`pack`, a.`plan`, p.`amount_rs`, p.`paid_on`, p.`covers_from`, p.`covers_to`, p.`note`, p.`voided_at`, CASE WHEN p.`voided_at` IS NULL THEN NULL ELSE 'Legacy void' END, p.`created_at`, p.`updated_at`
FROM `payments` p JOIN `accounts` a ON a.`id` = p.`account_id`;
--> statement-breakpoint
DROP TABLE `payments`;
--> statement-breakpoint
ALTER TABLE `payments_next` RENAME TO `payments`;
--> statement-breakpoint
CREATE INDEX `payments_account_paid_on_idx` ON `payments` (`account_id`, `paid_on`);
--> statement-breakpoint
UPDATE `accounts` SET
  `pack_basic` = EXISTS (SELECT 1 FROM `payments` p WHERE p.`account_id` = accounts.`id` AND p.`kind` = 'pack' AND p.`pack_key` = 'basic' AND p.`voided_at` IS NULL),
  `pack_premium` = EXISTS (SELECT 1 FROM `payments` p WHERE p.`account_id` = accounts.`id` AND p.`kind` = 'pack' AND p.`pack_key` = 'premium' AND p.`voided_at` IS NULL),
  `pack_advanced` = EXISTS (SELECT 1 FROM `payments` p WHERE p.`account_id` = accounts.`id` AND p.`kind` = 'pack' AND p.`pack_key` = 'advanced' AND p.`voided_at` IS NULL);
