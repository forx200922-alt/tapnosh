ALTER TABLE `trivia_rooms` ADD COLUMN `question_count` integer NOT NULL DEFAULT 10 CHECK (`question_count` IN (10, 20, 30, 40, 100));
--> statement-breakpoint
ALTER TABLE `trivia_rooms` ADD COLUMN `category_filter` text CHECK (`category_filter` IN ('food', 'world', 'science', 'cricket', 'Pakistan', 'movies and music', 'everyday life'));
--> statement-breakpoint
ALTER TABLE `trivia_rooms` ADD COLUMN `difficulty_filter` text CHECK (`difficulty_filter` IN ('easy', 'medium', 'hard'));
--> statement-breakpoint
CREATE TABLE `trivia_answers_new` (
  `room_id` text NOT NULL REFERENCES `trivia_rooms` (`id`) ON DELETE CASCADE,
  `player_id` text NOT NULL REFERENCES `trivia_players` (`id`) ON DELETE CASCADE,
  `q_index` integer NOT NULL CHECK (`q_index` BETWEEN 0 AND 99),
  `choice` integer NOT NULL CHECK (`choice` BETWEEN 0 AND 3),
  `answered_ms` integer NOT NULL CHECK (`answered_ms` BETWEEN 0 AND 19999),
  `correct` integer NOT NULL CHECK (`correct` IN (0, 1)),
  `created_at` integer NOT NULL,
  PRIMARY KEY (`player_id`, `q_index`)
);
--> statement-breakpoint
INSERT INTO `trivia_answers_new` SELECT * FROM `trivia_answers`;
--> statement-breakpoint
DROP TABLE `trivia_answers`;
--> statement-breakpoint
ALTER TABLE `trivia_answers_new` RENAME TO `trivia_answers`;
--> statement-breakpoint
CREATE INDEX `trivia_answers_room_question_idx` ON `trivia_answers` (`room_id`, `q_index`);
--> statement-breakpoint
CREATE TABLE `trivia_solo_runs_new` (
  `id` text PRIMARY KEY NOT NULL,
  `device_id` text NOT NULL REFERENCES `devices` (`id`) ON DELETE CASCADE,
  `question_ids` text NOT NULL CHECK (json_valid(`question_ids`) AND json_array_length(`question_ids`) BETWEEN 10 AND 100),
  `question_count` integer NOT NULL CHECK (`question_count` IN (10, 20, 30, 40, 100)),
  `score` integer NOT NULL DEFAULT 0,
  `submitted_at` integer,
  `expires_at` integer NOT NULL,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `trivia_solo_runs_new` (`id`, `device_id`, `question_ids`, `question_count`, `score`, `submitted_at`, `expires_at`, `created_at`)
SELECT `id`, `device_id`, `question_ids`, 10, `score`, `submitted_at`, `expires_at`, `created_at` FROM `trivia_solo_runs`;
--> statement-breakpoint
CREATE TABLE `trivia_solo_answers_new` (
  `run_id` text NOT NULL REFERENCES `trivia_solo_runs_new` (`id`) ON DELETE CASCADE,
  `q_index` integer NOT NULL CHECK (`q_index` BETWEEN 0 AND 99),
  `choice` integer NOT NULL CHECK (`choice` BETWEEN 0 AND 3),
  `correct` integer NOT NULL CHECK (`correct` IN (0, 1)),
  `created_at` integer NOT NULL,
  PRIMARY KEY (`run_id`, `q_index`)
);
--> statement-breakpoint
INSERT INTO `trivia_solo_answers_new` SELECT * FROM `trivia_solo_answers`;
--> statement-breakpoint
DROP TABLE `trivia_solo_answers`;
--> statement-breakpoint
DROP TABLE `trivia_solo_runs`;
--> statement-breakpoint
ALTER TABLE `trivia_solo_runs_new` RENAME TO `trivia_solo_runs`;
--> statement-breakpoint
ALTER TABLE `trivia_solo_answers_new` RENAME TO `trivia_solo_answers`;
--> statement-breakpoint
CREATE INDEX `trivia_solo_runs_expiry_idx` ON `trivia_solo_runs` (`expires_at`);
