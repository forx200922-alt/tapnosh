ALTER TABLE `user` ADD COLUMN `mustChangePassword` integer NOT NULL DEFAULT 0 CHECK (`mustChangePassword` IN (0, 1));
--> statement-breakpoint
CREATE INDEX `user_role_account_idx` ON `user` (`role`, `accountId`);
--> statement-breakpoint
CREATE TABLE `accounts` (
  `id` text PRIMARY KEY NOT NULL,
  `business_name` text NOT NULL,
  `owner_name` text NOT NULL,
  `owner_phone` text NOT NULL,
  `plan` text NOT NULL CHECK (`plan` IN ('monthly', 'yearly', 'onetime')),
  `status` text NOT NULL DEFAULT 'trial' CHECK (`status` IN ('trial', 'active', 'unpaid', 'paused', 'cancelled')),
  `trial_ends_at` text NOT NULL,
  `started_at` integer NOT NULL,
  `paid_until` text,
  `grace_days` integer NOT NULL DEFAULT 7 CHECK (`grace_days` >= 0),
  `pack_basic` integer NOT NULL DEFAULT 0 CHECK (`pack_basic` IN (0, 1)),
  `pack_premium` integer NOT NULL DEFAULT 0 CHECK (`pack_premium` IN (0, 1)),
  `pack_advanced` integer NOT NULL DEFAULT 0 CHECK (`pack_advanced` IN (0, 1)),
  `notes` text,
  `leave_reason` text,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `accounts_status_idx` ON `accounts` (`status`);
--> statement-breakpoint
CREATE INDEX `accounts_business_name_idx` ON `accounts` (`business_name`);
--> statement-breakpoint
CREATE TABLE `payments` (
  `id` text PRIMARY KEY NOT NULL,
  `account_id` text NOT NULL REFERENCES `accounts` (`id`) ON DELETE CASCADE,
  `kind` text NOT NULL CHECK (`kind` IN ('first', 'renewal', 'pack', 'onetime', 'change_fee')),
  `pack` text CHECK (`pack` IS NULL OR `pack` IN ('basic', 'premium', 'advanced')),
  `amount_rs` integer NOT NULL CHECK (`amount_rs` >= 0),
  `paid_on` text NOT NULL,
  `covers_from` text,
  `covers_to` text,
  `note` text,
  `created_at` integer NOT NULL,
  CHECK ((`kind` = 'pack' AND `pack` IS NOT NULL) OR (`kind` <> 'pack' AND `pack` IS NULL))
);
--> statement-breakpoint
CREATE INDEX `payments_account_paid_on_idx` ON `payments` (`account_id`, `paid_on`);
--> statement-breakpoint
CREATE TABLE `restaurants` (
  `id` text PRIMARY KEY NOT NULL,
  `account_id` text NOT NULL REFERENCES `accounts` (`id`) ON DELETE CASCADE,
  `name` text NOT NULL,
  `slug` text NOT NULL UNIQUE,
  `tagline` text,
  `welcome_message` text,
  `address` text,
  `lat` real,
  `lng` real,
  `radius_m` integer NOT NULL DEFAULT 100 CHECK (`radius_m` BETWEEN 30 AND 500),
  `logo_key` text,
  `cover_key` text,
  `theme` text CHECK (`theme` IS NULL OR json_valid(`theme`)),
  `default_language` text NOT NULL DEFAULT 'en' CHECK (`default_language` IN ('en', 'ru')),
  `google_review_url` text,
  `social` text CHECK (`social` IS NULL OR json_valid(`social`)),
  `contact` text CHECK (`contact` IS NULL OR json_valid(`contact`)),
  `wifi_name` text,
  `wifi_password` text,
  `hours` text CHECK (`hours` IS NULL OR json_valid(`hours`)),
  `feedback_channel` text CHECK (`feedback_channel` IS NULL OR `feedback_channel` IN ('whatsapp', 'instagram')),
  `feedback_target` text,
  `games_enabled` text CHECK (`games_enabled` IS NULL OR json_valid(`games_enabled`)),
  `blocks` text CHECK (`blocks` IS NULL OR json_valid(`blocks`)),
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `restaurants_account_name_idx` ON `restaurants` (`account_id`, `name`);
--> statement-breakpoint
CREATE TABLE `cards` (
  `id` text PRIMARY KEY NOT NULL,
  `code` text NOT NULL UNIQUE,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `table_number` integer NOT NULL CHECK (`table_number` > 0),
  `chip_type` text NOT NULL DEFAULT 'NTAG213',
  `write_protected` integer NOT NULL DEFAULT 1 CHECK (`write_protected` IN (0, 1)),
  `chip_password_enc` text,
  `status` text NOT NULL DEFAULT 'active' CHECK (`status` IN ('active', 'retired')),
  `notes` text,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `cards_restaurant_status_table_idx` ON `cards` (`restaurant_id`, `status`, `table_number`);
--> statement-breakpoint
CREATE TABLE `events` (
  `id` text PRIMARY KEY NOT NULL,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `card_id` text REFERENCES `cards` (`id`) ON DELETE SET NULL,
  `device_id` text,
  `type` text NOT NULL CHECK (`type` IN ('tap', 'page_open', 'menu_open', 'heart', 'quiz_done', 'deal_view', 'spin', 'riddle', 'trivia_start', 'game_play')),
  `meta` text,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `events_restaurant_created_idx` ON `events` (`restaurant_id`, `created_at`);
--> statement-breakpoint
CREATE TABLE `audit_log` (
  `id` text PRIMARY KEY NOT NULL,
  `actor_id` text REFERENCES `user` (`id`) ON DELETE SET NULL,
  `action` text NOT NULL,
  `entity` text NOT NULL,
  `details` text CHECK (`details` IS NULL OR json_valid(`details`)),
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_log_actor_created_idx` ON `audit_log` (`actor_id`, `created_at`);
--> statement-breakpoint
CREATE TABLE `settings` (
  `key` text PRIMARY KEY NOT NULL,
  `value` text NOT NULL CHECK (json_valid(`value`)),
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `login_attempts` (
  `username` text PRIMARY KEY NOT NULL,
  `failure_count` integer NOT NULL DEFAULT 0 CHECK (`failure_count` BETWEEN 0 AND 5),
  `window_started_at` integer NOT NULL,
  `locked_until` integer
);
