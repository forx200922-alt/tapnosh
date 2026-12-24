CREATE TABLE IF NOT EXISTS landing_content (
  id TEXT PRIMARY KEY NOT NULL,
  content TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  updated_by TEXT REFERENCES user(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS landing_cta_events (
  id TEXT PRIMARY KEY NOT NULL,
  cta_key TEXT NOT NULL CHECK (cta_key IN ('whatsapp', 'trial')),
  day_key TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS landing_cta_events_day_idx ON landing_cta_events (day_key, cta_key);
