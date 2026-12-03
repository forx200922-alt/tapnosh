CREATE TABLE `menu_categories` (
  `id` text PRIMARY KEY NOT NULL,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `name_en` text NOT NULL CHECK (length(`name_en`) <= 60),
  `name_ru` text NOT NULL DEFAULT '' CHECK (length(`name_ru`) <= 60),
  `sort` integer NOT NULL DEFAULT 0,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `menu_categories_restaurant_sort_idx` ON `menu_categories` (`restaurant_id`, `sort`);
--> statement-breakpoint
CREATE TABLE `dishes` (
  `id` text PRIMARY KEY NOT NULL,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `category_id` text NOT NULL REFERENCES `menu_categories` (`id`) ON DELETE RESTRICT,
  `name_en` text NOT NULL CHECK (length(`name_en`) BETWEEN 1 AND 60),
  `name_ru` text NOT NULL DEFAULT '' CHECK (length(`name_ru`) <= 60),
  `description_en` text NOT NULL DEFAULT '' CHECK (length(`description_en`) <= 200),
  `description_ru` text NOT NULL DEFAULT '' CHECK (length(`description_ru`) <= 200),
  `price_rs` integer NOT NULL CHECK (`price_rs` BETWEEN 1 AND 100000),
  `photo_key_480` text,
  `photo_key_960` text,
  `tags` text NOT NULL DEFAULT '[]' CHECK (json_valid(`tags`)),
  `best_seller` integer NOT NULL DEFAULT 0 CHECK (`best_seller` IN (0, 1)),
  `available` integer NOT NULL DEFAULT 1 CHECK (`available` IN (0, 1)),
  `sort` integer NOT NULL DEFAULT 0,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `dishes_restaurant_category_sort_idx` ON `dishes` (`restaurant_id`, `category_id`, `sort`);
--> statement-breakpoint
CREATE INDEX `dishes_restaurant_available_idx` ON `dishes` (`restaurant_id`, `available`);
--> statement-breakpoint
CREATE TABLE `dish_hearts` (
  `dish_id` text NOT NULL REFERENCES `dishes` (`id`) ON DELETE CASCADE,
  `device_id` text NOT NULL REFERENCES `devices` (`id`) ON DELETE CASCADE,
  `created_at` integer NOT NULL,
  PRIMARY KEY (`dish_id`, `device_id`)
);
--> statement-breakpoint
CREATE INDEX `dish_hearts_device_idx` ON `dish_hearts` (`device_id`, `dish_id`);
--> statement-breakpoint
CREATE TABLE `testimonials` (
  `id` text PRIMARY KEY NOT NULL,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `author_name` text NOT NULL CHECK (length(`author_name`) BETWEEN 1 AND 80),
  `text` text NOT NULL CHECK (length(`text`) BETWEEN 1 AND 280),
  `rating` integer CHECK (`rating` IS NULL OR `rating` BETWEEN 1 AND 5),
  `visible` integer NOT NULL DEFAULT 1 CHECK (`visible` IN (0, 1)),
  `sort` integer NOT NULL DEFAULT 0,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `testimonials_restaurant_visible_sort_idx` ON `testimonials` (`restaurant_id`, `visible`, `sort`);
--> statement-breakpoint
CREATE TABLE `deals` (
  `id` text PRIMARY KEY NOT NULL,
  `restaurant_id` text NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `title` text NOT NULL CHECK (length(`title`) BETWEEN 1 AND 80),
  `text` text NOT NULL CHECK (length(`text`) BETWEEN 1 AND 280),
  `photo_key` text,
  `starts_on` text NOT NULL,
  `ends_on` text NOT NULL,
  `active` integer NOT NULL DEFAULT 1 CHECK (`active` IN (0, 1)),
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL,
  CHECK (`starts_on` <= `ends_on`)
);
--> statement-breakpoint
CREATE INDEX `deals_restaurant_active_window_idx` ON `deals` (`restaurant_id`, `active`, `starts_on`, `ends_on`);
--> statement-breakpoint
CREATE TABLE `payment_details` (
  `restaurant_id` text PRIMARY KEY NOT NULL REFERENCES `restaurants` (`id`) ON DELETE CASCADE,
  `bank_name` text,
  `account_title` text,
  `account_number` text,
  `iban` text,
  `easypaisa_number` text,
  `jazzcash_number` text,
  `qr_key` text,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL
);
