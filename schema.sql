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
  req TEXT,                     -- request id the app made up: follows one request across apps (first one kept when a repeat merges)
  sha TEXT,                     -- git commit of the deployed app that sent the row
  tokens INTEGER,               -- model tokens the request used, a count
  cost_micro INTEGER,           -- what the model calls cost, in millionths of a US dollar
  n INTEGER NOT NULL DEFAULT 1, -- how many times the same event repeated inside a minute
  last TEXT NOT NULL            -- time of the latest repeat
);
CREATE INDEX IF NOT EXISTS traces_created ON traces (created);
CREATE INDEX IF NOT EXISTS traces_kind ON traces (app, kind, created);
-- Existing database, run once: ALTER TABLE traces ADD COLUMN lang TEXT;
-- Existing database, run once each (ingest keeps working without them, it just drops these four fields):
--   ALTER TABLE traces ADD COLUMN req TEXT; ALTER TABLE traces ADD COLUMN sha TEXT;
--   ALTER TABLE traces ADD COLUMN tokens INTEGER; ALTER TABLE traces ADD COLUMN cost_micro INTEGER;
--   (then, optional) CREATE INDEX IF NOT EXISTS traces_req ON traces (req);
