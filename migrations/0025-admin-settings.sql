ALTER TABLE settings ADD COLUMN updated_at INTEGER;
--> statement-breakpoint
ALTER TABLE settings ADD COLUMN updated_by TEXT REFERENCES user(id) ON DELETE SET NULL;
--> statement-breakpoint
INSERT OR IGNORE INTO settings(key, value, created_at) VALUES
  ('billing_reminder_days', '[3,0]', unixepoch() * 1000),
  ('billing_reminder_template', '"Your Tapnosh renewal is due on {date}."', unixepoch() * 1000),
  ('billing_allow_advance', 'true', unixepoch() * 1000),
  ('paused_page', '{"title_en":"Service paused","title_ru":"Service ruki hui hai","message_en":"Please pay your fee to Tapnosh.","message_ru":"Tapnosh ki fee ada karein."}', unixepoch() * 1000),
  ('powered_by_footer', '"Powered by Tapnosh"', unixepoch() * 1000),
  ('system_timezone', '"Asia/Karachi"', unixepoch() * 1000),
  ('system_date_format', '"dd MMM yyyy"', unixepoch() * 1000),
  ('system_currency', '"Rs"', unixepoch() * 1000);
