ALTER TABLE `restaurants` ADD COLUMN `deleted_at` integer;
--> statement-breakpoint
CREATE INDEX `restaurants_deleted_at_idx` ON `restaurants` (`deleted_at`);
