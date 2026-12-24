ALTER TABLE `riddles` ADD COLUMN `category` text NOT NULL DEFAULT 'general';
--> statement-breakpoint
ALTER TABLE `riddles` ADD COLUMN `difficulty` text NOT NULL DEFAULT 'medium' CHECK (`difficulty` IN ('easy', 'medium', 'hard'));
--> statement-breakpoint
ALTER TABLE `riddles` ADD COLUMN `active` integer NOT NULL DEFAULT 1 CHECK (`active` IN (0, 1));
--> statement-breakpoint
CREATE INDEX `riddles_active_category_idx` ON `riddles` (`active`, `category`, `difficulty`, `id`);
--> statement-breakpoint
CREATE TABLE `riddle_seen` (
  `device_id` text NOT NULL REFERENCES `devices` (`id`) ON DELETE CASCADE,
  `riddle_id` integer NOT NULL REFERENCES `riddles` (`id`) ON DELETE RESTRICT,
  `restaurant_id` text REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `table_number` integer CHECK (`table_number` BETWEEN 1 AND 9999),
  `shown_at` integer NOT NULL,
  PRIMARY KEY (`device_id`, `riddle_id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `riddle_seen_table_unique` ON `riddle_seen` (`restaurant_id`, `table_number`, `riddle_id`) WHERE `restaurant_id` IS NOT NULL AND `table_number` IS NOT NULL;
--> statement-breakpoint
ALTER TABLE `restaurants` ADD COLUMN `truth_dare_spicy_enabled` integer NOT NULL DEFAULT 0 CHECK (`truth_dare_spicy_enabled` IN (0, 1));
--> statement-breakpoint
ALTER TABLE `trivia_questions` ADD COLUMN `source` text NOT NULL DEFAULT 'tapnosh';
--> statement-breakpoint
ALTER TABLE `trivia_questions` ADD COLUMN `source_question_id` text;
--> statement-breakpoint
CREATE UNIQUE INDEX `trivia_questions_source_question_unique` ON `trivia_questions` (`source`, `source_question_id`) WHERE `source_question_id` IS NOT NULL;
