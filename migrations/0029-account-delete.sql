CREATE TABLE `payments_next` (
  `id` text PRIMARY KEY NOT NULL,
  `account_id` text REFERENCES `accounts` (`id`) ON DELETE SET NULL,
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
  `payment_method` text CHECK (`payment_method` IS NULL OR `payment_method` IN ('cash', 'easypaisa', 'jazzcash', 'bank')),
  `period_start` text,
  `period_end` text,
  `method` text CHECK (`method` IS NULL OR `method` IN ('cash', 'bank', 'easypaisa', 'jazzcash', 'other', 'adjustment')),
  `paid_at` integer,
  `created_by` text REFERENCES `user` (`id`) ON DELETE SET NULL,
  `business_name_snapshot` text,
  CHECK ((`kind` = 'pack' AND `pack_key` IS NOT NULL AND (`amount_rs` > 0 OR `note` IS NOT NULL)) OR (`kind` <> 'pack' AND `pack_key` IS NULL)),
  CHECK ((`kind` = 'complimentary' AND `amount_rs` = 0 AND `covers_to` IS NOT NULL AND `note` IS NOT NULL) OR (`kind` <> 'complimentary' AND (`amount_rs` > 0 OR (`kind` = 'pack' AND `note` IS NOT NULL)))),
  CHECK ((`voided_at` IS NULL AND `void_reason` IS NULL) OR (`voided_at` IS NOT NULL AND `void_reason` IS NOT NULL))
);
--> statement-breakpoint
INSERT INTO `payments_next` (`id`, `account_id`, `kind`, `pack_key`, `plan_at_payment`, `amount_rs`, `paid_on`, `covers_from`, `covers_to`, `note`, `voided_at`, `void_reason`, `created_at`, `updated_at`, `payment_method`, `period_start`, `period_end`, `method`, `paid_at`, `created_by`, `business_name_snapshot`)
SELECT p.`id`, p.`account_id`, p.`kind`, p.`pack_key`, p.`plan_at_payment`, p.`amount_rs`, p.`paid_on`, p.`covers_from`, p.`covers_to`, p.`note`, p.`voided_at`, p.`void_reason`, p.`created_at`, p.`updated_at`, p.`payment_method`, p.`period_start`, p.`period_end`, p.`method`, p.`paid_at`, p.`created_by`, a.`business_name`
FROM `payments` p JOIN `accounts` a ON a.`id` = p.`account_id`;
--> statement-breakpoint
DROP TABLE `payments`;
--> statement-breakpoint
ALTER TABLE `payments_next` RENAME TO `payments`;
--> statement-breakpoint
CREATE INDEX `payments_account_paid_on_idx` ON `payments` (`account_id`, `paid_on`);
--> statement-breakpoint
CREATE INDEX `payments_account_period_idx` ON `payments` (`account_id`, `period_start`, `period_end`) WHERE `period_start` IS NOT NULL;
--> statement-breakpoint
CREATE TRIGGER `payments_reject_period_overlap_insert` BEFORE INSERT ON `payments`
WHEN NEW.`period_start` IS NOT NULL AND NEW.`period_end` IS NOT NULL AND NEW.`voided_at` IS NULL
BEGIN
  SELECT RAISE(ABORT, 'payment_period_overlap')
  WHERE EXISTS (SELECT 1 FROM `payments` old WHERE old.`account_id` = NEW.`account_id` AND old.`voided_at` IS NULL AND old.`period_start` IS NOT NULL AND old.`period_end` IS NOT NULL AND old.`period_start` <= NEW.`period_end` AND old.`period_end` >= NEW.`period_start`);
END;
--> statement-breakpoint
CREATE TRIGGER `payments_reject_period_overlap_update` BEFORE UPDATE OF `period_start`, `period_end`, `voided_at` ON `payments`
WHEN NEW.`period_start` IS NOT NULL AND NEW.`period_end` IS NOT NULL AND NEW.`voided_at` IS NULL
BEGIN
  SELECT RAISE(ABORT, 'payment_period_overlap')
  WHERE EXISTS (SELECT 1 FROM `payments` old WHERE old.`account_id` = NEW.`account_id` AND old.`id` <> NEW.`id` AND old.`voided_at` IS NULL AND old.`period_start` IS NOT NULL AND old.`period_end` IS NOT NULL AND old.`period_start` <= NEW.`period_end` AND old.`period_end` >= NEW.`period_start`);
END;
--> statement-breakpoint
CREATE TABLE `account_delete_card_events_migration_backup` (`event_id` text PRIMARY KEY, `card_id` text NOT NULL);
--> statement-breakpoint
INSERT INTO `account_delete_card_events_migration_backup` (`event_id`, `card_id`)
SELECT `id`, `card_id` FROM `events` WHERE `card_id` IS NOT NULL;
--> statement-breakpoint
CREATE TABLE `cards_next` (
  `id` text PRIMARY KEY NOT NULL,
  `code` text NOT NULL,
  `restaurant_id` text REFERENCES `restaurants` (`id`) ON DELETE SET NULL,
  `table_number` integer NOT NULL CHECK (`table_number` > 0),
  `chip_type` text NOT NULL DEFAULT 'NTAG213',
  `write_protected` integer NOT NULL DEFAULT 1 CHECK (`write_protected` IN (0, 1)),
  `chip_password_enc` text,
  `status` text NOT NULL DEFAULT 'active' CHECK (`status` IN ('active', 'retired')),
  `notes` text,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `cards_next` (`id`, `code`, `restaurant_id`, `table_number`, `chip_type`, `write_protected`, `chip_password_enc`, `status`, `notes`, `created_at`)
SELECT `id`, `code`, `restaurant_id`, `table_number`, `chip_type`, `write_protected`, `chip_password_enc`, `status`, `notes`, `created_at` FROM `cards`;
--> statement-breakpoint
DROP TABLE `cards`;
--> statement-breakpoint
ALTER TABLE `cards_next` RENAME TO `cards`;
--> statement-breakpoint
CREATE UNIQUE INDEX `cards_code_unique` ON `cards` (`code`);
--> statement-breakpoint
CREATE INDEX `cards_restaurant_status_table_idx` ON `cards` (`restaurant_id`, `status`, `table_number`);
--> statement-breakpoint
UPDATE `events` SET `card_id` = (SELECT `card_id` FROM `account_delete_card_events_migration_backup` WHERE `event_id` = `events`.`id`)
WHERE `id` IN (SELECT `event_id` FROM `account_delete_card_events_migration_backup`);
--> statement-breakpoint
DROP TABLE `account_delete_card_events_migration_backup`;
