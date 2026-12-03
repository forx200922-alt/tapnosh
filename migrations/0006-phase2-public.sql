CREATE TABLE `devices` (
  `id` text PRIMARY KEY NOT NULL,
  `token_hash` text NOT NULL UNIQUE,
  `first_seen` integer NOT NULL,
  `last_seen` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `devices_last_seen_idx` ON `devices` (`last_seen`);
--> statement-breakpoint
CREATE TABLE `pic_menu_images` (
  `id` text PRIMARY KEY NOT NULL,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `key_480` text NOT NULL,
  `key_960` text NOT NULL,
  `sort` integer NOT NULL DEFAULT 0,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `pic_menu_restaurant_sort_idx` ON `pic_menu_images` (`restaurant_id`, `sort`);
--> statement-breakpoint
CREATE INDEX `events_device_type_created_idx` ON `events` (`device_id`, `type`, `created_at`);
