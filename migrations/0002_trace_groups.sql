-- Additive: one new table, nothing existing is touched. It holds only a person's decision about an error group (docs/adr/0001).
-- The groups themselves are computed from the traces rows when they are read, so this table has no row for a group nobody decided on.
CREATE TABLE IF NOT EXISTS trace_groups (
  id TEXT PRIMARY KEY,          -- the group id: 16 lowercase hex characters made by src/groups.js
  state TEXT NOT NULL CHECK (state IN ('fixing', 'fixed', 'ignored')), -- "open" is the default and has no row
  app TEXT NOT NULL,
  first_seen TEXT NOT NULL,     -- kept here because the rows are deleted after 14 days
  changed TEXT NOT NULL         -- when the state was set: an error seen after this on a "fixed" group reopens it
);
