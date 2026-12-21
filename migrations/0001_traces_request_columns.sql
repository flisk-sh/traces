-- Columns for one request across apps and for what it cost.
ALTER TABLE traces ADD COLUMN req TEXT;          -- request id the app made up (first one kept when a repeat merges)
ALTER TABLE traces ADD COLUMN sha TEXT;          -- git commit of the deployed app that sent the row
ALTER TABLE traces ADD COLUMN tokens INTEGER;    -- model tokens the request used, a count
ALTER TABLE traces ADD COLUMN cost_micro INTEGER; -- what the model calls cost, in millionths of a US dollar
