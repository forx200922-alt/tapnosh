ALTER TABLE restaurants ADD COLUMN cover_zoom REAL NOT NULL DEFAULT 1 CHECK (cover_zoom >= 1 AND cover_zoom <= 3);
