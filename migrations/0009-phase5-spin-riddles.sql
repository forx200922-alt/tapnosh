CREATE TABLE `spin_prizes` (
  `id` text PRIMARY KEY NOT NULL,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `name` text NOT NULL CHECK (length(`name`) BETWEEN 1 AND 80),
  `weight` integer NOT NULL CHECK (`weight` BETWEEN 1 AND 100),
  `daily_cap` integer CHECK (`daily_cap` IS NULL OR `daily_cap` BETWEEN 1 AND 200),
  `is_try_again` integer NOT NULL DEFAULT 0 CHECK (`is_try_again` IN (0, 1)),
  `active` integer NOT NULL DEFAULT 1 CHECK (`active` IN (0, 1)),
  `sort` integer NOT NULL DEFAULT 0,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `spin_prizes_restaurant_active_idx` ON `spin_prizes` (`restaurant_id`, `active`, `sort`);
--> statement-breakpoint
CREATE TABLE `spin_plays` (
  `id` text PRIMARY KEY NOT NULL,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `device_id` text NOT NULL REFERENCES `devices` (`id`) ON DELETE CASCADE,
  `day_key` text NOT NULL,
  `prize_id` text NOT NULL REFERENCES `spin_prizes` (`id`) ON DELETE RESTRICT,
  `voucher_id` text,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `spin_plays_restaurant_device_day_idx` ON `spin_plays` (`restaurant_id`, `device_id`, `day_key`);
--> statement-breakpoint
CREATE INDEX `spin_plays_prize_day_idx` ON `spin_plays` (`prize_id`, `day_key`);
--> statement-breakpoint
CREATE TABLE `vouchers` (
  `id` text PRIMARY KEY NOT NULL,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `device_id` text NOT NULL REFERENCES `devices` (`id`) ON DELETE CASCADE,
  `prize_id` text NOT NULL REFERENCES `spin_prizes` (`id`) ON DELETE RESTRICT,
  `code` text NOT NULL CHECK (length(`code`) = 6),
  `won_at` integer NOT NULL,
  `expires_at` integer NOT NULL,
  `redeemed_at` integer,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vouchers_code_unique` ON `vouchers` (`code`);
--> statement-breakpoint
CREATE INDEX `vouchers_device_restaurant_idx` ON `vouchers` (`device_id`, `restaurant_id`, `won_at`);
--> statement-breakpoint
CREATE TABLE `riddles` (
  `id` integer PRIMARY KEY NOT NULL,
  `question_en` text NOT NULL,
  `question_ru` text NOT NULL,
  `options_en` text NOT NULL CHECK (json_valid(`options_en`) AND json_array_length(`options_en`) = 4),
  `options_ru` text NOT NULL CHECK (json_valid(`options_ru`) AND json_array_length(`options_ru`) = 4),
  `correct_index` integer NOT NULL CHECK (`correct_index` BETWEEN 0 AND 3),
  `hint_en` text NOT NULL,
  `hint_ru` text NOT NULL,
  `explanation_en` text NOT NULL,
  `explanation_ru` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `riddle_attempts` (
  `device_id` text NOT NULL REFERENCES `devices` (`id`) ON DELETE CASCADE,
  `day_key` text NOT NULL,
  `riddle_id` integer NOT NULL REFERENCES `riddles` (`id`) ON DELETE RESTRICT,
  `chosen_index` integer NOT NULL CHECK (`chosen_index` BETWEEN 0 AND 3),
  `correct` integer NOT NULL CHECK (`correct` IN (0, 1)),
  `at_restaurant` integer NOT NULL CHECK (`at_restaurant` IN (0, 1)),
  `created_at` integer NOT NULL,
  PRIMARY KEY (`device_id`, `day_key`)
);
--> statement-breakpoint
CREATE INDEX `riddle_attempts_day_idx` ON `riddle_attempts` (`day_key`);
--> statement-breakpoint
CREATE TABLE `streaks` (
  `device_id` text PRIMARY KEY NOT NULL REFERENCES `devices` (`id`) ON DELETE CASCADE,
  `current_streak` integer NOT NULL DEFAULT 0,
  `best_streak` integer NOT NULL DEFAULT 0,
  `last_counted_day` text
);
