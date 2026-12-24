-- Additive (flisk-sh/connectors ADR 0152). source: NULL for a row that an app sent, 'cloudflare' for one that Traces read from Cloudflare's logs.
ALTER TABLE traces ADD COLUMN source TEXT;
-- One row per place that Traces reads itself: up to when it has read, so that no error is counted twice and none is missed.
CREATE TABLE IF NOT EXISTS trace_sources (
  name TEXT PRIMARY KEY,
  read_to TEXT NOT NULL,
  failed TEXT               -- when the last look failed, or NULL
);
