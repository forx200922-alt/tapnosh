CREATE TABLE `trivia_leaderboard` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `source_room_id` text NOT NULL,
  `source_player_id` text NOT NULL,
  `nickname` text NOT NULL,
  `score` integer NOT NULL CHECK (`score` >= 0),
  `total_answer_ms` integer NOT NULL CHECK (`total_answer_ms` >= 0),
  `played_on` text NOT NULL,
  `created_at` integer NOT NULL,
  UNIQUE (`source_room_id`, `source_player_id`)
);
--> statement-breakpoint
CREATE INDEX `trivia_leaderboard_today_idx` ON `trivia_leaderboard` (`restaurant_id`, `played_on`, `score` DESC, `total_answer_ms` ASC);
--> statement-breakpoint
CREATE INDEX `trivia_leaderboard_all_time_idx` ON `trivia_leaderboard` (`restaurant_id`, `score` DESC, `total_answer_ms` ASC);
