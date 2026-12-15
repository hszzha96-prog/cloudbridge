CREATE TABLE online_rooms (
  code TEXT PRIMARY KEY NOT NULL,
  version INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  data TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX room_timeouts ON online_rooms(expires);
--> statement-breakpoint
CREATE TABLE entry_buckets (
  scope TEXT PRIMARY KEY NOT NULL,
  until_ms INTEGER NOT NULL,
  count INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX bucket_timeouts ON entry_buckets(until_ms);
