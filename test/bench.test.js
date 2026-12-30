// The stand-in table of the north star bench reads what the Worker binds. When the Worker got more columns, the bench found no
// repeats any more and measured 100 rows instead of 10.
import { test, expect } from 'bun:test';
import { fileURLToPath } from 'node:url';

test('the north star bench still sees that repeats are merged', async () => {
  const run = Bun.spawn(['node', 'docs/bench/north-star.mjs'], { cwd: fileURLToPath(new URL('..', import.meta.url)) });
  const out = JSON.parse(await new Response(run.stdout).text());
  expect([out.value, out.inserts, out.updates]).toEqual([10, 10, 90]);
});
