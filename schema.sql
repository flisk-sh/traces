-- Only requests that went wrong or took an unexpected path. A normal request writes nothing.
CREATE TABLE IF NOT EXISTS traces (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created TEXT NOT NULL,
  app TEXT NOT NULL,            -- chat | inference | gardener | fleet | board
  route TEXT NOT NULL,          -- /api/ask, /v1/chat/completions, ...
  kind TEXT NOT NULL,           -- error | rerouted | slow | unexpected | capped
  why TEXT NOT NULL,            -- one short sentence, no prompt text
  expected TEXT,                -- the route we planned: "wolf"
  actual TEXT,                  -- what really happened: "wolf:429>openrouter:ok"
  model TEXT,
  effort TEXT,
  ms INTEGER,
  status INTEGER,
  detail TEXT,                  -- first 200 characters of the error, no prompt text
  lang TEXT,                    -- two-letter language code of the request (en, uk), never text
  n INTEGER NOT NULL DEFAULT 1, -- how many times the same event repeated inside a minute
  last TEXT NOT NULL            -- time of the latest repeat
);
CREATE INDEX IF NOT EXISTS traces_created ON traces (created);
CREATE INDEX IF NOT EXISTS traces_kind ON traces (app, kind, created);
-- Existing database, run once: ALTER TABLE traces ADD COLUMN lang TEXT;
-- req, sha, tokens and cost_micro are added by migrations/: this file cannot add a column to a table that exists.
-- Decisions about error groups (docs/adr/0001). A new table, so it is safe to run again; migrations/0002_trace_groups.sql holds the same.
CREATE TABLE IF NOT EXISTS trace_groups (
  id TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK (state IN ('fixing', 'fixed', 'ignored')),
  app TEXT NOT NULL,
  first_seen TEXT NOT NULL,
  changed TEXT NOT NULL
);
