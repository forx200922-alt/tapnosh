CREATE TABLE public_rate_limits (
  bucket_key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL,
  PRIMARY KEY (bucket_key, window_start)
);
--> statement-breakpoint
CREATE INDEX public_rate_limits_window_idx ON public_rate_limits(window_start);
