import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';

// A D1-shaped wrapper over a real SQLite database that runs the real schema.sql.
export function d1() {
  const db = new Database(':memory:');
  // The same order as a deploy: schema.sql, then migrations/.
  for (const file of ['../schema.sql', '../migrations/0001_traces_request_columns.sql']) db.exec(readFileSync(new URL(file, import.meta.url), 'utf8'));
  return {
    raw: db,
    prepare: (sql) => ({
      bind: (...a) => ({
        run: async () => db.prepare(sql).run(...a),
        first: async () => db.prepare(sql).get(...a) ?? null,
        all: async () => ({ results: db.prepare(sql).all(...a) }),
      }),
    }),
  };
}
