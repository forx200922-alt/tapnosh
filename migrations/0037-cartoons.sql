CREATE TABLE cartoons (
  id TEXT PRIMARY KEY NOT NULL,
  youtube_id TEXT NOT NULL UNIQUE CHECK (length(youtube_id) = 11 AND youtube_id NOT GLOB '*[^A-Za-z0-9_-]*'),
  title TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  status TEXT NOT NULL CHECK (status IN ('ok', 'unavailable')),
  last_checked_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX cartoons_order_idx ON cartoons (sort_order, id);
--> statement-breakpoint
CREATE TRIGGER cartoons_insert_limit BEFORE INSERT ON cartoons
WHEN NEW.is_active = 1 AND (SELECT COUNT(*) FROM cartoons WHERE is_active = 1) >= 15
BEGIN
  SELECT RAISE(ABORT, 'cartoon_active_limit');
END;
--> statement-breakpoint
CREATE TRIGGER cartoons_update_limit BEFORE UPDATE OF is_active ON cartoons
WHEN NEW.is_active = 1 AND OLD.is_active = 0 AND (SELECT COUNT(*) FROM cartoons WHERE is_active = 1) >= 15
BEGIN
  SELECT RAISE(ABORT, 'cartoon_active_limit');
END;
