CREATE TABLE `restaurant_feedback` (
  `id` text PRIMARY KEY NOT NULL,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `device_id` text NOT NULL REFERENCES `devices` (`id`) ON DELETE CASCADE,
  `rating` integer NOT NULL CHECK (`rating` BETWEEN 1 AND 5),
  `message` text NOT NULL,
  `name` text,
  `table_number` integer,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `restaurant_feedback_newest_idx` ON `restaurant_feedback` (`restaurant_id`, `created_at` DESC);
--> statement-breakpoint
CREATE INDEX `restaurant_feedback_device_idx` ON `restaurant_feedback` (`device_id`, `created_at` DESC);
