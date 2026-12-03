CREATE TABLE `trivia_questions` (
  `id` integer PRIMARY KEY NOT NULL,
  `category` text NOT NULL CHECK (`category` IN ('food', 'world', 'science', 'cricket', 'Pakistan', 'movies and music', 'everyday life')),
  `difficulty` text NOT NULL CHECK (`difficulty` IN ('easy', 'medium', 'hard')),
  `question_en` text NOT NULL,
  `question_ru` text NOT NULL,
  `options_en` text NOT NULL CHECK (json_valid(`options_en`) AND json_array_length(`options_en`) = 4),
  `options_ru` text NOT NULL CHECK (json_valid(`options_ru`) AND json_array_length(`options_ru`) = 4),
  `correct_index` integer NOT NULL CHECK (`correct_index` BETWEEN 0 AND 3),
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `trivia_questions_difficulty_idx` ON `trivia_questions` (`difficulty`, `id`);
--> statement-breakpoint
CREATE TABLE `trivia_rooms` (
  `id` text PRIMARY KEY NOT NULL,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `table_number` integer NOT NULL CHECK (`table_number` BETWEEN 1 AND 9999),
  `status` text NOT NULL CHECK (`status` IN ('lobby', 'playing', 'finished')),
  `question_ids` text NOT NULL DEFAULT '[]' CHECK (json_valid(`question_ids`)),
  `started_at` integer,
  `expires_at` integer NOT NULL,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `trivia_room_active_table_unique` ON `trivia_rooms` (`restaurant_id`, `table_number`) WHERE `status` IN ('lobby', 'playing');
--> statement-breakpoint
CREATE INDEX `trivia_rooms_expiry_idx` ON `trivia_rooms` (`expires_at`);
--> statement-breakpoint
CREATE TABLE `trivia_players` (
  `id` text PRIMARY KEY NOT NULL,
  `room_id` text NOT NULL REFERENCES `trivia_rooms` (`id`) ON DELETE CASCADE,
  `device_id` text NOT NULL REFERENCES `devices` (`id`) ON DELETE CASCADE,
  `nickname` text NOT NULL,
  `score` integer NOT NULL DEFAULT 0,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `trivia_players_room_device_unique` ON `trivia_players` (`room_id`, `device_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `trivia_players_room_nickname_unique` ON `trivia_players` (`room_id`, `nickname`);
--> statement-breakpoint
CREATE TABLE `trivia_answers` (
  `room_id` text NOT NULL REFERENCES `trivia_rooms` (`id`) ON DELETE CASCADE,
  `player_id` text NOT NULL REFERENCES `trivia_players` (`id`) ON DELETE CASCADE,
  `q_index` integer NOT NULL CHECK (`q_index` BETWEEN 0 AND 9),
  `choice` integer NOT NULL CHECK (`choice` BETWEEN 0 AND 3),
  `answered_ms` integer NOT NULL CHECK (`answered_ms` BETWEEN 0 AND 19999),
  `correct` integer NOT NULL CHECK (`correct` IN (0, 1)),
  `created_at` integer NOT NULL,
  PRIMARY KEY (`player_id`, `q_index`)
);
--> statement-breakpoint
CREATE INDEX `trivia_answers_room_question_idx` ON `trivia_answers` (`room_id`, `q_index`);
--> statement-breakpoint
CREATE TABLE `trivia_solo_runs` (
  `id` text PRIMARY KEY NOT NULL,
  `device_id` text NOT NULL REFERENCES `devices` (`id`) ON DELETE CASCADE,
  `question_ids` text NOT NULL CHECK (json_valid(`question_ids`) AND json_array_length(`question_ids`) = 10),
  `score` integer NOT NULL DEFAULT 0,
  `submitted_at` integer,
  `expires_at` integer NOT NULL,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `trivia_solo_runs_expiry_idx` ON `trivia_solo_runs` (`expires_at`);
--> statement-breakpoint
CREATE TABLE `trivia_solo_answers` (
  `run_id` text NOT NULL REFERENCES `trivia_solo_runs` (`id`) ON DELETE CASCADE,
  `q_index` integer NOT NULL CHECK (`q_index` BETWEEN 0 AND 9),
  `choice` integer NOT NULL CHECK (`choice` BETWEEN 0 AND 3),
  `correct` integer NOT NULL CHECK (`correct` IN (0, 1)),
  `created_at` integer NOT NULL,
  PRIMARY KEY (`run_id`, `q_index`)
);
