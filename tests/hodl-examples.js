// Makes the example histories in hodl/examples. They're part of the format, so they never
// change: this only makes the ones that aren't there.
const fs = require('fs'), path = require('path'), at = path.join(__dirname, '../hodl/examples');
const { Store, FIRST, sha } = require('../hodl/store.js'), F = require('../hodl/folder.js'), think = require('../hodl/think.js');

const text = (s, run = false) => ({ kind: 'text', run, bytes: Buffer.from(s) }), data = (...b) => ({ kind: 'data', run: false, bytes: Buffer.from(b) }), link = (s) => ({ kind: 'link', run: false, bytes: Buffer.from(s) });
const long = Array.from({ length: 60000 }, (_, i) => `line ${i} of a long file`).join('\n');
const EXAMPLES = {
  // Each step is a whole folder.
  small: [['first', { 'notes.txt': text('one\ntwo\nthree\n') }], ['Change a line, add one\n\nAnd say more about it.', { 'notes.txt': text('one\n2\nthree\nfour\n') }], ['move it', { 'docs/notes.txt': text('one\n2\nthree\nfour\n') }], ['nothing left', {}]],
  exact: [['odd bytes', { empty: text(''), 'just a line': text('\n'), 'no end': text('a\nb'), windows: text('a\r\nb\r\n'), mark: text('\ufeffhi\n'), 'looks like a save': text('end\nsave\nedit 1 a\n1 1 1\n'), zero: data(0, 1, 2), 'not utf-8': data(255, 254, 10) }], ['change them', { empty: text('not now'), 'just a line': text(''), 'no end': text('a\nb\n'), windows: text('a\nb\r\n'), mark: text('hi\n'), 'looks like a save': text('end\nedit 1 a\n1 1 1\nend'), zero: text('now it is text\n'), 'not utf-8': data(255, 10) }]],
  names: [['odd names', { 'with space': text('1\n'), 'é': text('2\n'), '\ud83d\ude80/x': text('3\n'), 'back\\slash': text('4\n'), 'new\nline': text('5\n'), 'back\\nslash': text('6\n'), ' first': text('7\n'), B: text('8\n'), a: text('9\n'), '\uffee': text('10\n') }], ['programs and links', { a: text('9\n', true), go: link('../some\nwhere'), 'é': data(0), B: { ...data(0), run: true } }], ['and not', { a: text('9\n'), go: text('../some\nwhere'), B: data(0) }]],
  fresh: [['a long file', { long: text(long) }], ['this one starts fresh', { long: text(long.replace('line 7 ', 'line seven ')) }], ['and this is against that', { long: text(long.replace('line 7 ', 'line seven ').replace('line 900 ', 'line 900! ')) }]],
};

fs.mkdirSync(at, { recursive: true });
for (const [name, steps] of Object.entries(EXAMPLES)) {
  const file = path.join(at, `${name}.hodl`);
  if (fs.existsSync(file)) continue;
  fs.writeFileSync(file, FIRST);
  const s = new Store(file), want = [];
  let was = new Map();
  steps.forEach(([why, files], i) => {
    const now = new Map(Object.entries(files).map(([p, f]) => [p, { ...f, hash: sha(f.bytes).toString('hex') }])), folder = F.folderHash(now);
    const paths = [...new Set([...was.keys(), ...now.keys()])].filter((p) => !F.isSame(was.get(p), now.get(p))), side = (m) => new Map(paths.filter((p) => m.has(p)).map((p) => [p, F.forThinking(m.get(p), m.get(p).bytes)]));
    const info = { parents: i ? [1] : [], who: 'Ann <ann@example.com>', when: 1798765432 + i * 3600, zone: -480, why };
    s.add(think.written(new Map(Object.entries({ ...info, folder })), side(was), side(now), folder).join('\n'), [...now.values()].filter((f) => f.kind === 'data').map((f) => [f.hash, f.bytes]));
    want.push({ parents: info.parents, who: info.who, when: info.when, zone: info.zone, why, folder, right: true, files: Object.fromEntries([...now].map(([p, f]) => [p, [f.kind, f.run, f.hash]]).sort(([a], [b]) => (a < b ? -1 : 1))) });
    was = now;
  });
  s.close();
  // A save that never finished is on the end of this one. It should be ignored.
  if (name === 'small') fs.appendFileSync(file, Buffer.from([1, 200, 1, 80, 9, 9, 9]));
  fs.writeFileSync(file.replace('.hodl', '.json'), `${JSON.stringify(want, null, 1)}\n`);
  console.log(name, fs.statSync(file).size);
}
