CREATE TABLE `support_messages` (
  `id` text PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `restaurant_name` text NOT NULL,
  `restaurant_id` text REFERENCES `restaurants`(`id`) ON DELETE SET NULL,
  `phone` text,
  `email` text,
  `subject` text NOT NULL,
  `message` text NOT NULL,
  `screenshot_key` text,
  `screenshot_content_type` text,
  `status` text DEFAULT 'new' NOT NULL CHECK (`status` IN ('new', 'read', 'resolved')),
  `internal_note` text,
  `created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `support_messages_status_created_idx` ON `support_messages` (`status`, `created_at`);
--> statement-breakpoint
CREATE INDEX `support_messages_restaurant_idx` ON `support_messages` (`restaurant_id`);
