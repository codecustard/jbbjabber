// Makes the example histories in hodl/examples/2. The ones in 1 were made by version 1. They're part of the format, so they never
// change: this only makes the ones that aren't there.
const fs = require('fs'), path = require('path'), at = path.join(__dirname, '../hodl/examples');
const { sha } = require('../hodl/disk.js'), { Store, record, piece } = require('../hodl/store.js'), F = require('../hodl/folder.js'), think = require('../hodl/think.js');

const text = (s, run = false) => ({ kind: 'text', run, bytes: Buffer.from(s) }), data = (...b) => ({ kind: 'data', run: false, bytes: Buffer.from(b) }), link = (s) => ({ kind: 'link', run: false, bytes: Buffer.from(s) });
const long = Array.from({ length: 60000 }, (_, i) => `line ${i} of a long file`).join('\n');
const EXAMPLES = {
  // Each step is a whole folder.
  small: [['first', { 'notes.txt': text('one\ntwo\nthree\n') }], ['Change a line, add one\n\nAnd say more about it.', { 'notes.txt': text('one\n2\nthree\nfour\n') }], ['move it', { 'docs/notes.txt': text('one\n2\nthree\nfour\n') }], ['nothing left', {}]],
  exact: [['odd bytes', { empty: text(''), 'just a line': text('\n'), 'no end': text('a\nb'), windows: text('a\r\nb\r\n'), mark: text('\ufeffhi\n'), 'looks like a save': text('end\nsave\nedit 1 a\n1 1 1\n'), zero: data(0, 1, 2), 'not utf-8': data(255, 254, 10) }], ['change them', { empty: text('not now'), 'just a line': text(''), 'no end': text('a\nb\n'), windows: text('a\nb\r\n'), mark: text('hi\n'), 'looks like a save': text('end\nedit 1 a\n1 1 1\nend'), zero: text('now it is text\n'), 'not utf-8': data(255, 10) }]],
  names: [['odd names', { 'with space': text('1\n'), 'é': text('2\n'), '\ud83d\ude80/x': text('3\n'), 'back\\slash': text('4\n'), 'new\nline': text('5\n'), 'back\\nslash': text('6\n'), ' first': text('7\n'), B: text('8\n'), a: text('9\n'), '\uffee': text('10\n') }], ['programs and links', { a: text('9\n', true), go: link('../some\nwhere'), 'é': data(0), B: { ...data(0), run: true } }], ['and not', { a: text('9\n'), go: text('../some\nwhere'), B: data(0) }]],
  fresh: [['a long file', { long: text(long) }], ['this one starts fresh', { long: text(long.replace('line 7 ', 'line seven ')) }], ['and this is against that', { long: text(long.replace('line 7 ', 'line seven ').replace('line 900 ', 'line 900! ')) }]],
};

if (require.main === module) for (const [name, steps] of Object.entries({ ...EXAMPLES, 'left out': EXAMPLES.exact.concat(EXAMPLES.small) })) {
  const own = path.join(at, '2', name);
  if (fs.existsSync(own)) continue;
  fs.mkdirSync(own, { recursive: true });
  const s = Store.begin(own), want = [];
  let was = new Map();
  steps.forEach(([why, files], i) => {
    const now = new Map(Object.entries(files).map(([p, f]) => [p, { ...f, hash: sha(f.bytes).toString('hex') }])), folder = F.folderHash(now);
    const paths = [...new Set([...was.keys(), ...now.keys()])].filter((p) => !F.isSame(was.get(p), now.get(p))), side = (m) => new Map(paths.filter((p) => m.has(p)).map((p) => [p, F.forThinking(m.get(p), m.get(p).bytes)]));
    const info = { parents: i ? [1] : [], who: 'Ann <ann@example.com>', when: 1798765432 + i * 3600, zone: -480, why };
    s.add(think.written(new Map(Object.entries({ ...info, folder })), side(was), side(now), folder).join('\n'), [...now.values()].filter((f) => f.kind === 'data').map((f) => [f.hash, f.bytes]));
    want.push({ parents: info.parents, who: info.who, when: info.when, zone: info.zone, why, folder, files: Object.fromEntries([...now].map(([p, f]) => [p, [f.kind, f.run, f.hash]]).sort(([a], [b]) => (a < b ? -1 : 1))) });
    was = now;
  });
  if (name === 'small') fs.appendFileSync(path.join(own, 'open'), Buffer.from([80, 200, 1, 9, 9, 9])); // a save that never finished
  if (name === 'left out') { leaveOut(s, 2, 100); for (const w of want.slice(0, 1)) delete w.files; }
  fs.writeFileSync(`${own}.json`, `${JSON.stringify(want, null, 1)}\n`);
  console.log(name, want.length);
}

// Leaves the files of the saves before save n out of a history: a copy of save n takes their
// place. hodl has no command for this yet, but it reads them. part: bytes in a file, at most.
function leaveOut(s, n, part = 250000) {
  const files = new Map(), heads = [], rest = [], data = new Set();
  for (let i = 0; i < n; i++) { const l = s.text(i).split('\n'); think.replay(files, l); if (i < n - 1) { const a = think.about(l); heads.push(record('save', think.written(a, new Map(), new Map(), a.get('folder')).join('\n'))); } }
  const a = think.about(s.text(n - 1).split('\n')), copy = think.written(a, new Map(), files, a.get('folder')).join('\n');
  const media = (text) => [...new Set(text.split('\n').filter((l, i, all) => i && /^new data /.test(all[i - 1])))].filter((h) => !data.has(h) && data.add(h)).map((h) => s.medium(h, s.bytesOf(h)));
  const first = [...media(copy), record('save', copy)];
  for (let i = n; i < s.count; i++) rest.push(...media(s.text(i)), record('save', s.text(i)));
  const block = (kind, from, to, what) => { const b = piece(Buffer.concat(what), null, 19), parts = []; for (let k = 0; k < b.length; k += part) parts.push(s.disk.keep(b.subarray(k, k + part))); return { kind, first: from, last: to, size: b.length, parts }; };
  const last = s.count, old = s.list.flatMap((b) => b.parts);
  s.write([block('dropped', 1, n - 1, heads), block('copy', n, n, first), ...(last > n ? [block('saves', n + 1, last, rest)] : [])]);
  for (const o of old) fs.rmSync(path.join(s.disk.folder, o), { force: true });
  fs.rmSync(path.join(s.own, 'open'), { force: true });
}
module.exports = { leaveOut };
