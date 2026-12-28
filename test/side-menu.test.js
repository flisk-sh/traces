import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/page.js', import.meta.url), 'utf8');
test('the Flisk side menu is asked for once signed in, and nowhere else', () => {
  expect(source.split("typeof window==='object'&&!window.fliskMenu)sideMenu()").length).toBe(2);
  expect(source.split(/window\.fliskMenu ?=(?!=)/).length).toBe(2);
});
test('the menu names a new problem, and says so when all is fixed', () => {
  const rule = source.slice(source.indexOf('function sideMenu(){'), source.indexOf('const TABS={'));
  const menu = (unfixed) => { const window = {}; new Function('window', 'tab', 'unfixed', 'titleOf', 'dispatchEvent', `${rule}\nsideMenu();`)(window, 'problems', unfixed, (p) => p.title, () => {}); return window.fliskMenu; };
  expect(menu([{ is_new: true, title: 'Chat: no answer' }, {}])).toMatchObject({ rows: [{ signal: '2 not fixed', tone: 'bad', current: true }, {}, {}], alert: { title: '1 new problem', about: 'Chat: no answer' } });
  expect(menu([]).rows[0].signal).toBe('All fixed');
  expect(menu(null).rows[0].signal).toBeUndefined();
});
