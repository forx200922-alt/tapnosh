CREATE TABLE `payments_next` (
  `id` text PRIMARY KEY NOT NULL,
  `account_id` text NOT NULL REFERENCES `accounts` (`id`) ON DELETE CASCADE,
  `kind` text NOT NULL CHECK (`kind` IN ('first', 'renewal', 'pack', 'onetime', 'change_fee', 'complimentary')),
  `pack` text CHECK (`pack` IS NULL OR `pack` IN ('basic', 'premium', 'advanced')),
  `amount_rs` integer NOT NULL CHECK (`amount_rs` >= 0),
  `paid_on` text NOT NULL,
  `covers_from` text,
  `covers_to` text,
  `note` text,
  `voided_at` integer,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL DEFAULT 0,
  CHECK ((`kind` = 'pack' AND `pack` IS NOT NULL) OR (`kind` <> 'pack' AND `pack` IS NULL)),
  CHECK ((`kind` = 'complimentary' AND `amount_rs` = 0 AND `covers_to` IS NOT NULL AND `note` IS NOT NULL) OR (`kind` <> 'complimentary' AND `amount_rs` > 0))
);
--> statement-breakpoint
INSERT INTO `payments_next` (`id`, `account_id`, `kind`, `pack`, `amount_rs`, `paid_on`, `covers_from`, `covers_to`, `note`, `voided_at`, `created_at`, `updated_at`)
SELECT `id`, `account_id`, `kind`, `pack`, `amount_rs`, `paid_on`, `covers_from`, `covers_to`, `note`, `voided_at`, `created_at`, `updated_at` FROM `payments`;
--> statement-breakpoint
DROP TABLE `payments`;
--> statement-breakpoint
ALTER TABLE `payments_next` RENAME TO `payments`;
--> statement-breakpoint
CREATE INDEX `payments_account_paid_on_idx` ON `payments` (`account_id`, `paid_on`);
