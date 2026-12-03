ALTER TABLE `restaurants` ADD COLUMN `cover_position` text CHECK (`cover_position` IS NULL OR json_valid(`cover_position`));
