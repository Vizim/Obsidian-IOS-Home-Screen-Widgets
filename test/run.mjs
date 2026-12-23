// Runs the script's logic under Node with stubbed Scriptable globals and an in-memory vault.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, '..', 'Vault Widgets.js'), 'utf8');
const T = (globalThis.__VAULT_WIDGETS_TEST__ = {});

// ---- the fake phone: files by absolute path. '/vault' is the bookmarked folder.
const files = new Map();
const offloaded = new Set(); // notes that are in iCloud but not downloaded
const writes = [];
const dirOf = (p) => p.slice(0, p.lastIndexOf('/'));
const isDir = (p) => [...files.keys()].some((k) => k.startsWith(p + '/'));
const fm = {
  documentsDirectory: () => '/docs',
  joinPath: (a, b) => `${a}/${b}`,
  bookmarkExists: (n) => n === 'Obsidian' && state.bookmark,
  bookmarkedPath: () => '/vault',
  fileExists: (p) => (files.has(p) && !offloaded.has(p)) || isDir(p) || (/\/\.[^/]+\.icloud$/.test(p) && offloaded.has(p.replace(/\/\.([^/]+)\.icloud$/, '/$1'))),
  isDirectory: (p) => isDir(p),
  listContents: (p) => [...new Set([...files.keys()].filter((k) => k.startsWith(p + '/')).map((k) => k.slice(p.length + 1).split('/')[0]))],
  readString: (p) => { if (offloaded.has(p)) throw new Error('not downloaded'); return files.get(p); },
  writeString: (p, s) => { assert.ok(!offloaded.has(p), `wrote over an offloaded note: ${p}`); writes.push(p); files.set(p, s); },
  createDirectory() {},
  remove: (p) => files.delete(p),
  writeImage: (p, i) => files.set(p, i), readImage: (p) => files.get(p),
  isFileStoredIniCloud: (p) => offloaded.has(p), isFileDownloaded: (p) => !offloaded.has(p),
  downloadFileFromiCloud: async (p) => { offloaded.delete(p); },
};
const state = { bookmark: true };
const put = (rel, text) => files.set('/vault/' + rel, text);
const get = (rel) => files.get('/vault/' + rel);

function node(type) {
  const n = { type, children: [] };
  const add = (t, extra) => { const c = Object.assign(node(t), extra); n.children.push(c); return c; };
  Object.assign(n, {
    addStack: () => add('stack'), addText: (s) => add('text', { text: s }), addImage: (i) => add('image', { image: i }),
    addSpacer: (len) => add('spacer', { len }),
    setPadding() {}, layoutVertically() {}, layoutHorizontally() {}, centerAlignContent() {}, topAlignContent() {}, bottomAlignContent() {}, centerAlignText() {},
    setAction: (title, opts) => { assert.ok(opts && typeof opts.id === 'string' && opts.id.length > 0); n.action = opts.id; },
    presentSmall: async () => {}, presentMedium: async () => {}, presentLarge: async () => {},
  });
  return n;
}
const finite = (...v) => assert.ok(v.every(Number.isFinite), `bad geometry ${v}`);
Object.assign(globalThis, {
  ListWidget: function () { return node('widget'); },
  Color: function (hex, a) { assert.match(hex, /^#[0-9a-f]{6}$/i); this.hex = hex; this.a = a; },
  Size: function (w, h) { finite(w, h); this.width = w; this.height = h; },
  Point: function (x, y) { this.x = x; this.y = y; },
  Rect: function (x, y, w, h) { finite(x, y, w, h); Object.assign(this, { x, y, w, h }); },
  Path: function () { return { addEllipse() {}, addRoundedRect(r) { assert.ok(r.w > 0 && r.h > 0); }, addLines(p) { assert.ok(p.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y))); }, move() {}, addLine() {}, closeSubpath() {} }; },
  DrawContext: function () { return { addPath() {}, setStrokeColor() {}, setLineWidth() {}, strokePath() {}, fillPath() {}, fillEllipse() {}, setTextAlignedLeft() {}, drawImageInRect() {}, setFillColor() {}, fillRect() {}, setTextAlignedCenter() {}, setFont() {}, setTextColor() {}, drawTextInRect() {}, getImage: () => ({ img: true }) }; },
  Font: new Proxy({}, { get: (_, k) => (s) => ({ font: k, size: s }) }),
  SFSymbol: { named: (n) => ({ name: n, applyFont() {}, image: { sym: n } }) },
  Device: { screenSize: () => ({ width: 402, height: 874 }) },
  FileManager: { local: () => fm, iCloud: () => fm },
  Calendar: { forEvents: async () => [{ title: 'Home' }] },
  CalendarEvent: { between: async (a) => [{ title: 'Dentist', startDate: new Date(a.getTime() + 3600000), endDate: new Date(a.getTime() + 7200000), isAllDay: false, location: '' }] },
  config: { runsInWidget: true, widgetFamily: 'large' },
  args: { widgetParameter: null, widgetAction: null, queryParameters: {} },
  Script: { setWidget() {}, complete() {}, name: () => 'Vault Widgets' },
  Alert: function () { return { addAction() {}, addCancelAction() {}, presentAlert: async () => 0, presentSheet: async () => -1 }; },
});

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
await new AsyncFunction(src)();

let pass = 0;
const test = async (name, fn) => { await fn(); pass++; console.log('ok  ', name); };
const texts = (n, out = []) => { if (n.type === 'text') out.push(String(n.text)); n.children.forEach((c) => texts(c, out)); return out; };
const actions = (n, out = []) => { if (n.action) out.push(n.action); n.children.forEach((c) => actions(c, out)); return out; };
const NOW = new Date(2026, 11, 22, 13, 45); // a Tuesday
const render = async (family, param, action) => {
  globalThis.config.widgetFamily = family;
  globalThis.args.widgetParameter = param;
  if (action) {
    globalThis.args.widgetAction = { id: action };
    await T.runInWidget(NOW);
  }
  globalThis.args.widgetAction = null;
  return T.runInWidget(NOW);
};

// ---- 1. pure pieces
await test('tasks: plain, Tasks plugin and Dataview spellings all give a due date and priority', () => {
  const today = '2026-12-22';
  const text = [
    '- [ ] plain due:2026-12-24 !!',
    '- [ ] tasks plugin \u{1F4C5} 2026-12-23 \u23EB \u2795 2026-12-01',
    '- [ ] dataview [due:: 2026-12-25] [priority:: medium]',
    '- [ ] weekday due:fri',
    '- [x] done one \u2705 2026-12-20',
    '```', '- [ ] in a code block', '```',
    '- [ ] bare',
  ].join('\n');
  const got = T.parseTasks(text, { kind: 'day', id: today }, today).map((t) => [t.text, t.due, t.priority, t.done]);
  assert.deepEqual(got, [
    ['plain', '2026-12-24', 2, false],
    ['tasks plugin', '2026-12-23', 2, false],
    ['dataview', '2026-12-25', 1, false],
    ['weekday', '2026-12-25', 0, false],
    ['done one', null, 0, true],
    ['bare', null, 0, false],
  ]);
});

await test('properties: read, change one line only, add the block when missing', () => {
  const note = '---\ntags: [a, b]\nGym: true\nweight: "181.4"\naliases:\n  - x\n---\n# Day\n- [ ] thing\n';
  assert.deepEqual(T.readProps(note), { tags: '[a, b]', gym: 'true', weight: '181.4', aliases: '' });
  assert.equal(T.setProp(note, 'gym', 'false'), note.replace('Gym: true', 'Gym: false'));
  assert.equal(T.setProp(note, 'read', 'true'), note.replace('  - x\n---', '  - x\nread: true\n---'));
  assert.equal(T.setProp('# Day\n', 'gym', 'true'), '---\ngym: true\n---\n# Day\n');
  assert.equal(T.setProp('', 'gym', 'true'), '---\ngym: true\n---\n');
  assert.equal(T.setProp('---\n---\nbody', 'gym', 'true'), '---\ngym: true\n---\nbody');
  assert.equal(T.setProp('text with --- in it\n---\n', 'a', '1').startsWith('---\na: 1\n---\ntext with'), true);
  for (const v of ['true', 'Yes', 'x', '1', '3']) assert.ok(T.isOn(v), v);
  for (const v of ['false', 'no', '', '0', undefined]) assert.ok(!T.isOn(v), String(v));
});

await test('settings note: the shipped template parses, and odd input falls back to defaults', () => {
  const s = T.parseSettings(T.SETTINGS_TEMPLATE);
  assert.deepEqual(s.habits.map((h) => [h.label, h.id, h.icon, h.target]), [['GYM', 'gym', 'dumbbell', 4], ['READ', 'read', 'book', 7], ['OUTSIDE', 'outside', 'sun', 5]]);
  assert.deepEqual(s.numbers.map((n) => [n.name, n.id, n.unit, n.step, n.total]), [['Calories', 'calories', 'kcal', 100, true], ['Weight', 'weight', 'lb', 0.2, false], ['Protein', 'protein', 'g', 10, true]]);
  assert.deepEqual(s.taskNotes, ['Projects/']);
  assert.equal(s.dailyFolder, ''); assert.ok(!s.folderSet && !s.formatSet); assert.equal(s.accent, '#f97316'); assert.equal(s.doneDate, false);
  const odd = T.parseSettings('## Habits\n| Habit | Property | Icon | Weekly goal |\n|---|---|---|---|\n| Deep Work | | | 99 |\n## Options\n- Accent: purple\n- Daily note format: YYYY/MM/YYYY-MM-DD');
  assert.deepEqual(odd.habits.map((h) => [h.id, h.prop, h.target]), [['deep work', 'Deep Work', 7]]);
  assert.equal(odd.accent, '#f97316');
  assert.equal(T.dailyRel('2026-03-05', odd), '2026/03/2026-03-05.md');
  assert.equal(T.formatDay('2026-03-05', 'D-M-YY'), '5-3-26');
  assert.equal(T.formatDay('2026-03-05', 'dddd, MMMM Do YYYY'), 'Thursday, March 5th 2026');
  assert.equal(T.formatDay('2026-12-22', '[Day] ddd DD MMM'), 'Day Tue 22 Dec');
});

// ---- 2. end to end against the fake vault
put('Widget.md', T.SETTINGS_TEMPLATE.replace('- Projects/', '- Projects/\n- Someday'));
put('.obsidian/daily-notes.json', JSON.stringify({ folder: 'Daily', format: 'YYYY-MM-DD', template: '' }));
put('Daily/2026-12-22.md', '---\ngym: true\ncalories: 1200\n---\n## Errands\n- [ ] Post the parcel\n- [ ] Buy oat milk\n- [x] Call the bank\n');
put('Daily/2026-12-21.md', '---\ngym: true\nread: true\nweight: 180.6\n---\n- [ ] Book the dentist\n');
put('Daily/2026-12-20.md', '---\nread: yes\n---\n');
put('Daily/2026-12-10.md', '---\ngym: true\nweight: 182\n---\n- [ ] too old to carry\n');
put('Daily/2026-10-01.md', '---\noutside: true\n---\n');
put('Projects/Trip.md', '# Trip\n## Packing\n- [ ] Passport \u{1F4C5} 2026-12-20 \u{1F53A}\n- [ ] Unflagged thing\n');
put('Projects/Old/Deep/Deeper/Deepest/Far.md', '- [ ] too deep !!\n');
put('Someday.md', '- [ ] Learn to sail !\n');
put('Private.md', '- [ ] never listed !!\n');

await test('To do: daily tasks plus dated or priority tasks from listed notes, ranked, with headings', async () => {
  const w = await render('large', 'todo');
  const tx = texts(w);
  assert.deepEqual(tx.filter((t) => ['OVERDUE', 'DUE TODAY', 'PRIORITY', 'CARRIED OVER', 'OPEN'].includes(t)), ['OVERDUE', 'PRIORITY', 'CARRIED OVER', 'OPEN']);
  for (const want of ['Passport', 'Post the parcel', 'Learn to sail', 'Book the dentist', 'Buy oat milk', '5 OPEN', 'Errands', 'Trip · Packing']) assert.ok(tx.includes(want), want);
  for (const not of ['Unflagged thing', 'never listed', 'too old to carry', 'Call the bank', 'in a code block']) assert.ok(!tx.join('|').includes(not), not);
  assert.equal(actions(w).length, 6);
});

await test('ticking a task edits that one line, even after the note changed, and can stamp the date', async () => {
  let w = await render('large', 'todo');
  const id = actions(w).find((a) => decodeURIComponent(a).includes('2026-12-22|6|'));
  put('Daily/2026-12-22.md', get('Daily/2026-12-22.md').replace('## Errands\n', '## Errands\n- [ ] Added in Obsidian meanwhile\n'));
  w = await render('large', 'todo', id);
  assert.ok(get('Daily/2026-12-22.md').includes('- [x] Buy oat milk') && get('Daily/2026-12-22.md').includes('- [ ] Added in Obsidian meanwhile'));
  assert.ok(!texts(w).includes('Buy oat milk') && texts(w).includes('Added in Obsidian meanwhile'));
  // a task in a listed note, with the done-date option on
  put('Widget.md', get('Widget.md').replace('Stamp done date: no', 'Stamp done date: yes'));
  w = await render('large', 'todo');
  const trip = actions(w).find((a) => decodeURIComponent(a).includes('Projects/Trip.md'));
  await render('large', 'todo', trip);
  assert.match(get('Projects/Trip.md'), /- \[x\] Passport .* \u2705 2026-12-22\n/u);
  await render('large', 'todo', T.taskActionId({ source: { kind: 'page', id: 'Projects/Trip.md' }, line: 2, raw: get('Projects/Trip.md').split('\n')[2] }));
  assert.ok(get('Projects/Trip.md').includes('- [ ] Passport \u{1F4C5} 2026-12-20 \u{1F53A}\n'));
  put('Widget.md', get('Widget.md').replace('Stamp done date: yes', 'Stamp done date: no'));
});

await test('habits: read from properties, a tap flips one property, future days and unknown habits are refused', async () => {
  let w = await render('medium', 'habits');
  assert.ok(texts(w).includes('GYM') && texts(w).includes('READ') && texts(w).includes('OUTSIDE'));
  assert.ok(texts(w).some((t) => /1\/3 today · 3 day streak/.test(t)), texts(w).join('|'));
  const before = get('Daily/2026-12-22.md');
  await render('medium', 'habits', 'h|read');
  assert.equal(get('Daily/2026-12-22.md'), before.replace('calories: 1200\n', 'calories: 1200\nread: true\n'));
  await render('medium', 'habits', 'h|read');
  assert.equal(get('Daily/2026-12-22.md'), before.replace('calories: 1200\n', 'calories: 1200\nread: false\n'));
  // week grid: Monday (day 0) gym off, and a future day is refused
  await render('large', 'week', 'h|gym|0');
  assert.ok(get('Daily/2026-12-21.md').includes('gym: false'));
  const vaultWrites = () => writes.filter((p) => p.startsWith('/vault/')).length;
  const n = vaultWrites();
  await render('large', 'week', 'h|gym|4');
  assert.equal(vaultWrites(), n);
  assert.equal(get('Daily/2026-12-25.md'), undefined);
  // a habit that is not in the settings is ignored
  await render('large', 'week', 'h|nonsense');
  assert.equal(vaultWrites(), n);
  const wk = await render('large', 'week');
  assert.equal(actions(wk).filter((a) => a.startsWith('h%7C') || a.startsWith('h|')).length, 21);
});

await test('numbers: a total adds up from zero, a measure carries on from the last reading', async () => {
  let w = await render('large', 'numbers');
  const tx = texts(w);
  assert.ok(tx.includes('1,200 kcal') && tx.includes('180.6 lb') && tx.includes('Calories today') && tx.includes('Weight Mon'), tx.join('|'));
  assert.ok(tx.includes('-1.4 lb'));
  await render('large', 'numbers', 'f|calories|+');
  assert.ok(get('Daily/2026-12-22.md').includes('calories: 1300'));
  await render('large', 'numbers', 'f|weight|-');
  assert.ok(get('Daily/2026-12-22.md').includes('weight: 180.4'), get('Daily/2026-12-22.md'));
  await render('large', 'numbers', 'f|protein|+');
  assert.ok(get('Daily/2026-12-22.md').includes('protein: 10'));
  w = await render('large', 'numbers', 'f|protein|-');
  w = await render('large', 'numbers', 'f|protein|-');
  assert.ok(get('Daily/2026-12-22.md').includes('protein: 0'));
});

await test('history is read once a day and only values are cached, never note text', async () => {
  files.delete('/docs/vault-widgets-cache.json');
  const view = T.buildView(await T.loadSnapshot(NOW, null, false), NOW);
  assert.equal(view.heatDays.length, 364);
  assert.equal(view.heatDays.find((d) => d.date === '2026-10-01').count, 1);
  await render('large', 'consistency');
  const cache = files.get('/docs/vault-widgets-cache.json');
  assert.ok(cache.includes('2026-10-01') && !cache.includes('oat milk') && !cache.includes('Passport'));
  // an old note changed later in the day is not re-read until tomorrow or a refresh tap
  put('Daily/2026-10-02.md', '---\ngym: true\n---\n');
  let v = T.buildView(await T.loadSnapshot(NOW, T.readCache(), false), NOW);
  assert.equal(v.heatDays.find((d) => d.date === '2026-10-02').count, 0);
  await render('large', 'consistency', 'r');
  v = T.buildView(await T.loadSnapshot(NOW, T.readCache(), false), NOW);
  assert.equal(v.heatDays.find((d) => d.date === '2026-10-02').count, 1);
  const big = texts(await render('large', 'consistency'));
  assert.ok(big.includes('Consistency') && big.includes('BEST') && big.includes('GYM'));
});

await test('a note still in iCloud is downloaded before an edit and never overwritten blind', async () => {
  offloaded.add('/vault/Daily/2026-12-22.md');
  await render('medium', 'habits', 'h|outside');
  assert.ok(!offloaded.has('/vault/Daily/2026-12-22.md'));
  assert.ok(get('Daily/2026-12-22.md').includes('outside: true') && get('Daily/2026-12-22.md').includes('## Errands'));
});

await test('every card renders in every size; empty and missing setups explain themselves', async () => {
  for (const card of ['todo', 'habits', 'week', 'consistency', 'consistency year', 'numbers', 'fitness', 'upcoming', '', 'todo #22c55e']) {
    for (const fam of ['small', 'medium', 'large', 'accessoryRectangular', 'accessoryCircular', 'accessoryInline']) {
      const w = await render(fam, card);
      assert.ok(w && w.children.length > 0, `${card} ${fam}`);
      assert.ok(!texts(w).join('|').includes('Something went wrong'), `${card} ${fam}: ${texts(w).join('|')}`);
    }
  }
  const settings = get('Widget.md');
  files.delete('/vault/Widget.md');
  assert.ok(texts(await render('medium', 'habits')).some((t) => t.includes('Create settings note')));
  assert.ok(texts(await render('large', 'todo')).includes('Post the parcel'));
  assert.ok(texts(await render('large', 'numbers')).some((t) => t.includes('Add rows under "Numbers"')));
  put('Widget.md', settings);
  state.bookmark = false; T.VAULT.root = null;
  assert.ok(texts(await render('large', 'todo')).some((t) => t.includes('File Bookmarks')));
  state.bookmark = true;
  assert.match(await T.checkAccess(NOW), /Vault folder: found\nWidget\.md: 3 habits, 3 numbers\nToday's note: Daily\/2026-12-22\.md \(found\)\nWriting to the vault: works/);
});

await test('nothing is ever written outside daily notes, listed notes and the cache', async () => {
  const outside = writes.filter((p) => !/^\/vault\/(Daily\/\d{4}-\d{2}-\d{2}\.md|Projects\/Trip\.md|\.vault-widgets-check)$/.test(p) && p !== '/docs/vault-widgets-cache.json');
  assert.deepEqual(outside, []);
  assert.equal(get('Private.md'), '- [ ] never listed !!\n');
});

await test('daily notes follow Obsidian\'s own settings unless the settings note overrides them', async () => {
  // stock vault: no daily-notes.json means the top level and YYYY-MM-DD
  const own = get('.obsidian/daily-notes.json');
  files.delete('/vault/.obsidian/daily-notes.json');
  put('2026-12-22.md', '- [ ] top level task\n');
  assert.ok(texts(await render('large', 'todo')).includes('top level task'));
  // Obsidian set to a folder and a wordy format
  put('.obsidian/daily-notes.json', JSON.stringify({ folder: '/Journal/', format: 'YYYY/MMMM Do' }));
  put('Journal/2026/December 22nd.md', '- [ ] journal task\n');
  let tx = texts(await render('large', 'todo'));
  assert.ok(tx.includes('journal task') && !tx.includes('top level task'));
  // the settings note wins when it says something
  put('Widget.md', get('Widget.md').replace('- Daily notes folder:', '- Daily notes folder: Daily').replace('- Daily note format:', '- Daily note format: YYYY-MM-DD'));
  tx = texts(await render('large', 'todo'));
  assert.ok(tx.includes('Post the parcel') && !tx.includes('journal task'));
  put('Widget.md', get('Widget.md').replace('- Daily notes folder: Daily', '- Daily notes folder:').replace('- Daily note format: YYYY-MM-DD', '- Daily note format:'));
  // a broken settings file falls back to the defaults and does not crash
  put('.obsidian/daily-notes.json', '{not json');
  assert.ok(texts(await render('large', 'todo')).includes('top level task'));
  put('.obsidian/daily-notes.json', own);
  files.delete('/vault/2026-12-22.md'); files.delete('/vault/Journal/2026/December 22nd.md');
});

console.log(`\n${pass} passed`);
