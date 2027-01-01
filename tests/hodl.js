// hodl: comparing, saving, going back, and above all not losing anything.
// node tests/hodl.js [rounds] [seed] does more of the random ones.
const fs = require('fs'), path = require('path'), os = require('os'), { spawnSync, spawn } = require('child_process');
const OLD = !require('zlib').zstdCompressSync;
if (OLD) { module.exports = { check: () => { console.log('hodl needs Node 22.15 or later, so its tests are skipped'); return { passed: 0, failed: [] }; } }; return; }
const { sha, no } = require('../hodl/disk.js'), { Store, TITLE, FAR, PART, FOLD, record, piece } = require('../hodl/store.js'), { Old } = require('../hodl/old.js'), F = require('../hodl/folder.js'), think = require('../hodl/think.js'), { main } = require('../hodl/hodl.js');
const CLI = path.join(__dirname, '../hodl/cli.js'), LINUX = process.platform === 'linux', WINDOWS = process.platform === 'win32';

// A folder as { path: "kind run bytes" }, to compare with.
function shot(root) {
  const out = {};
  const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = d ? `${d}/${e.name}` : e.name, full = path.join(root, p); if (p === '.hodl' || p === '.git') continue; if (e.isSymbolicLink()) out[p] = `link ${fs.readlinkSync(full)}`; else if (e.isDirectory()) walk(p); else out[p] = `${!WINDOWS && fs.statSync(full).mode & 0o100 ? 'run' : 'file'} ${fs.readFileSync(full).toString('latin1')}`; } };
  walk('');
  return JSON.stringify(Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1))));
}

function check(rounds = 60, seed = 3) {
  let passed = 0;
  const failed = [], test = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) passed++; else if (failed.push(`hodl, ${name}\n  want ${String(JSON.stringify(want)).slice(0, 600)}\n  got  ${String(JSON.stringify(got)).slice(0, 600)}`) > 20) throw new Error(failed.join('\n')); };
  const roll = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; }, pick = (xs) => xs[roll(xs.length)];
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hodl-test-'));
  process.env.HODL_WHO = 'Ann <ann@example.com>';
  let count = 0;
  const place = () => { const d = path.join(home, `f${count++}`); fs.mkdirSync(d); return d; };
  const hodl = (cwd, ...args) => { const out = [], bad = []; const code = main(args, (s) => out.push(s), (s) => bad.push(s), cwd, false); return [code, out.join('\n'), bad.join('\n')]; };
  const put = (d, p, s, mode) => { fs.mkdirSync(path.dirname(path.join(d, p)), { recursive: true }); fs.writeFileSync(path.join(d, p), s); if (mode) fs.chmodSync(path.join(d, p), mode); };
  const thrown = (f) => { try { f(); return null; } catch (e) { if (!e.plain) throw e; return e.message; } };
  try {
    // ---- comparing ----
    const words = ['a', 'b', 'c', 'd', '', '}', 'x'.repeat(950), `${'x'.repeat(950)}y`, `${'x'.repeat(1200)}z`];
    for (let i = 0; i < rounds * 5; i++) {
      const many = 1 + roll(i % 9 ? 6 : 200), line = () => (roll(4) ? pick(words.slice(0, 2 + roll(7))) : `l${roll(many * 2)}`), a = Array.from({ length: 1 + roll(many) }, line);
      const b = roll(5) ? a.flatMap((l) => (roll(6) ? [l] : pick([[], [line()], [l, line()], [line(), l], [l, l]]))) : Array.from({ length: roll(many) }, line);
      if (!b.length) b.push('');
      const c = think.compare(a, b);
      test('comparing gives the changes', think.patched(a, c), b);
      // The fewest there can be, worked out the slow way.
      const row = Array(b.length + 1).fill(0);
      for (const x of a) { let left = 0; for (let j = 1; j <= b.length; j++) { const up = row[j]; row[j] = x === b[j - 1] ? left + 1 : Math.max(up, row[j - 1]); left = up; } }
      test('and no more than it takes', c.reduce((n, [, g, l]) => n + g + l.length, 0), a.length + b.length - 2 * row[b.length]);
      test('with something in each, and lines between', c.every(([s, g, l], k) => g + l.length > 0 && (!k || s > 0)), true);
    }
    const big = Array.from({ length: 6000 }, (_, i) => `line ${i}`), other = big.flatMap((l, i) => (i % 3 ? [l] : [`new ${i}`]));
    for (const [a, b] of [[big, other], [big, big.slice().reverse()], [big, ['']], [big, big.map(() => 'same')], [[''], big]]) test('a big change', think.patched(a, think.compare(a, b)).join() === b.join(), true);

    // ---- what to skip, by Git's own rules ----
    const T = [['*.log', 'a.log', 1], ['*.log', 'd/a.log', 1], ['/a', 'a', 1], ['/a', 'd/a', 0], ['d/a', 'd/a', 1], ['d/a', 'e/d/a', 0], ['a/', 'a', 0], ['a/', 'a/', 1], ['**/a', 'x/y/a', 1], ['a/**', 'a/b/c', 1], ['a/**', 'a/', 0], ['a/**/b', 'a/b', 1], ['a/**/b', 'a/x/y/b', 1], ['a?c', 'abc', 1], ['a?c', 'a/c', 0], ['[a-c]x', 'bx', 1], ['[!a-c]x', 'bx', 0], ['[^a-c]x', 'dx', 1], ['\\#a', '#a', 1], ['#a', '#a', 0], ['\\!a', '!a', 1], ['a\\*', 'a*', 1], ['a\\*', 'ab', 0], ['a ', 'a', 1], ['a\\ ', 'a ', 1], ['*.log\n!b.log', 'b.log', 0], ['!b.log\n*.log', 'b.log', 1], ['a*b*c', 'aXbYbZc', 1], ['a*b*c', 'aXbYbZ', 0], ['*a*a*a*a*a*a*a*a*b', 'a'.repeat(60), 0], ['[a', '[a', 0], ['[]]x', ']x', 1], ['a\r', 'a', 1]];
    for (const [rules, p, want] of T) { const parts = p.replace(/\/$/, '').split('/'); test(`skip ${JSON.stringify(rules)} ${p}`, think.skipped(think.rules(rules, []), parts.slice(0, -1), [[parts.at(-1), p.endsWith('/')]]), [Boolean(want)]); }

    // ---- a save, written and read back ----
    const names = ['a', 'b.txt', 'd/a', 'd/e/f', 'with space', 'new\nline', 'back\\slash', 'back\\nslash', 'é', '🙂', 'run -', ' x', 'end', '"q"', '-'];
    const some = () => pick([() => ({ kind: 'text', text: pick(['', '\n', 'a', 'a\n', 'a\r\nb\r\n', '\ufeffx\n', 'end\nsave\nedit 1 a\n', '\u2028\n', 'x\n'.repeat(roll(40))]) }), () => ({ kind: 'data', text: Buffer.from([0, 255, roll(256)]) }), () => ({ kind: 'link', text: pick(['a', '../x', 'l\nn']) })])();
    const made = () => { const s = some(), b = Buffer.from(s.text); return { ...s, bytes: b, run: s.kind !== 'link' && !roll(3), hash: sha(b).toString('hex') }; };
    const folder = (files) => Object.fromEntries([...files].map(([p, f]) => [p, [f.kind, f.run, f.hash]]).sort(([a], [b]) => (a < b ? -1 : 1)));
    const written = (was, now, i, why) => {
      const paths = [...new Set([...was.keys(), ...now.keys()])].filter((p) => !F.isSame(was.get(p), now.get(p))), side = (m) => new Map(paths.filter((p) => m.has(p)).map((p) => [p, F.forThinking(m.get(p), m.get(p).bytes)]));
      const info = { parents: i ? [1] : [], who: 'A\\n\nb', when: 1798765432 + i, zone: -480, why, folder: F.folderHash(now) };
      return [info, think.written(new Map(Object.entries(info)), side(was), side(now), info.folder).join('\n'), [...now.values()].filter((f) => f.kind === 'data').map((f) => [f.hash, f.bytes])];
    };
    const all = (d) => Object.fromEntries(['history', 'open', ...(fs.existsSync(path.join(d, 'blocks')) ? fs.readdirSync(path.join(d, 'blocks')).map((f) => `blocks/${f}`) : [])].filter((f) => fs.existsSync(path.join(d, f))).map((f) => [f, fs.readFileSync(path.join(d, f))]));
    for (let r = 0; r < rounds; r++) {
      const own = place(), store = Store.begin(own), replayed = new Map(), names2 = new Set([store.name]);
      let was = new Map();
      for (let i = 0; i < 5; i++) {
        const now = new Map(was);
        for (let k = roll(5); k >= 0; k--) { const p = pick(names); if (roll(3)) now.set(p, roll(4) || !was.size ? made() : [...was.values()][roll(was.size)]); else now.delete(p); }
        const [info, text, data] = written(was, now, i, pick(['why', 'two\nlines\n', '', 'end\nfolder x']));
        store.add(text, data);
        names2.add(store.name);
        const again = new Store(own), lines = again.text(i).split('\n');
        test('the text', again.text(i) === text, true);
        test('who, when and why', Object.fromEntries(think.about(lines)), info);
        test('its pictures', data.every(([h, b]) => again.bytesOf(h).equals(b)), true);
        think.replay(replayed, lines);
        test('the same folder comes back', folder(new Map([...replayed].map(([p, f]) => [p, F.known(f)]))), folder(now));
        was = now;
      }
      test('the list has a new hash every time', names2.size, 6);
      if (r > 5) continue;
      // Changed anywhere, it's never wrong without saying so. What's after the open block is ignored.
      // Half of them are sealed first.
      if (r % 2) { const b = store.list[0]; store.write([{ ...b, kind: 'saves', parts: store.cut(store.bytes(b).bytes) }]); fs.rmSync(path.join(own, 'open')); }
      const right = all(own), texts = store.list.length ? Array.from({ length: store.count }, (_, i) => store.text(i)) : [], pictures = [...store.media.keys()];
      const reads = () => { const s = new Store(own); if (s.count !== texts.length) return 'fewer saves'; for (let i = 0; i < texts.length; i++) if (s.text(i) !== texts[i]) return 'wrong'; for (const h of pictures) s.bytesOf(h); return null; };
      if (!(r % 2)) fs.appendFileSync(path.join(own, 'open'), Buffer.from([5, 9, 1, 2, 3]));
      test('a save that never finished', reads(), null);
      for (const [f, bytes] of Object.entries(right)) {
        let ok = 0;
        for (let at = 0; at < bytes.length; at++) { const b = Buffer.from(bytes); b[at] ^= 1 << roll(8); fs.writeFileSync(path.join(own, f), b); const e = thrown(reads); if (typeof e === 'string' && !/A file|wrong/.test(e)) ok++; }
        test(`${f.slice(0, 7)} changed anywhere is noticed, ${r}`, ok, bytes.length);
        for (let at = 0; at < bytes.length; at += 1 + roll(5)) { fs.writeFileSync(path.join(own, f), bytes.subarray(0, at)); const e = thrown(reads); if (typeof e !== 'string') test(`${f} cut short at ${at}`, e, 'an error'); }
        fs.writeFileSync(path.join(own, f), bytes);
      }
    }

    // ---- blocks ----
    {
      const own = place(), store = Store.begin(own), texts = [], noise = (n) => Array.from({ length: n }, () => roll(1e9).toString(36)).join('\n');
      let was = new Map(), most = 0;
      const save = (files) => { const now = new Map(Object.entries(files).map(([p, b]) => { const bytes = Buffer.from(b), kind = bytes.includes(0) ? 'data' : 'text'; return [p, { kind, run: false, bytes, hash: sha(bytes).toString('hex') }]; })), [, text, data] = written(was, now, texts.length, 'x'); store.add(text, data); texts.push(text); was = now; most = Math.max(most, store.list.filter((b) => b.kind === 'open').length); };
      for (let i = 0; i < FOLD * 2 + 5; i++) save({ a: `${i}\n` });
      test('squeezed again as a whole', [store.list.length, store.block(store.list[0]).pieces < FOLD, store.count], [1, true, FOLD * 2 + 5]);
      const media = require('crypto').createHash('sha256').update('x').digest(), big = Buffer.concat(Array.from({ length: 20000 }, (_, i) => sha(media, String(i))));
      save({ big, twice: big }); save({ big: Buffer.from([0]) }); save({ big });
      test('a big picture is in parts, once', [store.find(sha(big).toString('hex')).parts.length, fs.readdirSync(path.join(own, 'blocks')).length < 6, store.bytesOf(sha(big).toString('hex')).equals(big)], [Math.ceil(big.length / PART), true, true]);
      test('and it says where once', all(own).open && store.list.reduce((n, b) => n + store.block(b).raw.toString('latin1').split(`\n${sha(big).toString('hex')}\n${big.length}\n`).length - 1, 0), 1);
      save({ a: noise(60000) }); for (let i = 0; i < 8; i++) save({ a: noise(25000) });
      test('full blocks are sealed', [store.list.length > 3, store.list.slice(0, -1).every((b) => b.kind === 'saves'), most], [true, true, 1]);
      test('no file is too big', Object.values(all(own)).every((b) => b.length <= PART), true);
      const again = new Store(own);
      test('all of them read back', texts.every((t, i) => again.text(i) === t), true);
      test('nothing is left over', fs.readdirSync(path.join(own, 'blocks')).filter((f) => ![...again.list.flatMap((b) => b.parts), ...[...again.media.values()].flatMap((m) => m.parts)].includes(f)), []);
    }

    // Broken saves are "damaged", never a crash, and never something half done.
    const good = 'save\nwho A\nwhen 5 0\nwhy 1\nw\nfolder 0000000000000000000000000000000000000000000000000000000000000000\nnew text - a\n3\nx\ny\n\nedit 1 a\n1 1 1\nz\nnew data run b\n0000000000000000000000000000000000000000000000000000000000000000\nmove b\nto c\nnorun c\ngone c\nend'.split('\n');
    test('a good one', thrown(() => think.replay(new Map(), good)), null);
    test('more after the end', /damaged/.test(thrown(() => think.replay(new Map(), [...good, '']))), true);
    for (let i = 0; i < rounds * 20; i++) { const b = good.slice(); for (let k = roll(2); k >= 0; k--) { const at = roll(b.length); pick([() => b.splice(at, 1), () => b.splice(at, 0, pick(good)), () => { b[at] = pick(['', '-1', '1e9', '99999999999999999999', '9007199254740991 0 0', '0 9007199254740991 1', '1.5', 'edit 99999999 a', 'new text - ', 'x', `${b[at]} `]); }, () => b.splice(at)])(); } const e = thrown(() => think.replay(new Map(), b)); test('a broken one', e === null || /^This history is damaged/.test(e), true); }

    // ---- names a stranger's history may not use ----
    for (const p of ['../x', '/x', 'a/../../x', 'a//b', './a', '.git/config', 'a/.GIT/hooks/x', '.git', '.hodl/history', '.gi\u200dt/x', '.git /x', '.git./x', 'git~1/x', '.git::$INDEX_ALLOCATION/x', 'a\0b', '']) test(`not ${JSON.stringify(p)}`, /Nothing was changed/.test(thrown(() => F.checkPaths([p]))), true);
    test('but these are fine', thrown(() => F.checkPaths(['.gitignore', '.github/x', 'a.git/x', ...(WINDOWS ? [] : ['...']), 'a b', '.hodlskip'] /* Windows can't make a file called "..." */)), null);
    const evil = place(), out = path.join(home, 'outside');
    fs.mkdirSync(out);
    hodl(evil, 'start'); fs.rmSync(path.join(evil, '.hodlskip'));
    const evilSave = (s) => new Store(path.join(evil, '.hodl')).add(s), head = (h) => `save\nwho A\nwhen 5 0\nwhy 1\nw\nfolder ${h}\n`, h1 = (m) => F.folderHash(new Map(Object.entries(m).map(([p, [kind, t]]) => [p, { kind, run: false, hash: sha(Buffer.from(t)).toString('hex') }])));
    evilSave(`${head(h1({ 'd/x': ['text', 'hi'], d: ['link', out] }))}new link - d\n${out}\nnew text - d/x\n1\nhi\nend`);
    if (!WINDOWS) test('nothing goes through a link', [/left alone.*\n {2}d\/x$/.test(hodl(evil, 'back', '1')[2]), fs.readdirSync(out)], [true, []]);
    for (const p of ['../outside/x', '.git/hooks/x']) { const e = place(); hodl(e, 'start'); fs.rmSync(path.join(e, '.hodlskip')); new Store(path.join(e, '.hodl')).add(`${head(h1({ [p]: ['text', 'hi'] }))}new text - ${p}\n1\nhi\nend`); test(`back won't write ${p}`, [/Nothing was changed/.test(hodl(e, 'back', '1')[2]), fs.readdirSync(e), fs.readdirSync(out)], [true, ['.hodl'], []]); }
    // Blocks with the right hash, that lie about what's in them.
    const zlib = require('zlib'), lie = (bytes, count = 1, kind = 'saves') => { const own = place(), s = Store.begin(own); s.list = []; const parts = s.cut(bytes); try { s.write([{ kind, first: 1, last: count, size: bytes.length, parts }]); return thrown(() => new Store(own).text(0)); } catch (e) { return e.message; } };
    const sized = (raw, size) => { const body = zlib.zstdCompressSync(Buffer.from(raw)).subarray(4), num = (n) => { const o = []; do { o.push(n % 128 + (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return o; }; return Buffer.concat([Buffer.from([...num(body.length), ...num(size)]), body]); }, one = record('save', 'hello').toString(), damaged = (x) => /^This history is damaged/.test(x);
    test('blocks that lie', [lie(sized(one, one.length)), ...[lie(sized(one, one.length + 1)), lie(sized(one, one.length - 1)), lie(sized('a'.repeat(1e7), 100)), lie(sized(one, 2 ** 31)), lie(sized(one, one.length), 2), lie(sized(`${one}x`, one.length + 1)), lie(sized('save 9\nhello\n', 13)), lie(sized('what 5\nhello\n', 13)), lie(sized(one, one.length).subarray(0, 9)), lie(Buffer.alloc(3, 255))].map(damaged)], [null, ...Array(10).fill(true)]);
    test('the wrong size in the list', [1, -1].map((by) => { const s = Store.begin(place()), b = sized(one, one.length); s.write([{ kind: 'saves', first: 1, last: 1, size: b.length + by, parts: s.cut(b) }]); return damaged(thrown(() => s.text(0))); }), [true, true]);
    { const w = place(); hodl(w, 'start'); fs.rmSync(path.join(w, '.hodlskip')); new Store(path.join(w, '.hodl')).add(`${head('0'.repeat(64))}new text - a\n1\nhi\nend`); test('the wrong folder', [hodl(w, 'check'), hodl(w, 'back', '1')].map((x) => [x[0], damaged(x[2]) || /^Save 1 is damaged/.test(x[2])]), [[1, true], [1, true]]); }
    test('a picture that lies', damaged(thrown(() => { const s = Store.begin(place()), h = sha('hellp').toString('hex'); s.put([s.medium(h, Buffer.from('hello')), record('save', 'x')], 1); s.bytesOf(h); })), true);
    const lists = (text) => thrown(() => think.read_list(text)), H = 'a'.repeat(64), L = (k, a, b, n = 1) => `${k} ${a} ${b} 5${` ${H}`.repeat(n)}`;
    test('good lists', ['', L('saves', 1, 4, 3), `${L('saves', 1, 4)}\n${L('open', 5, 5)}`, `${L('dropped', 1, 9)}\n${L('copy', 10, 10)}\n${L('saves', 11, 12)}`].map(lists), [null, null, null, null]);
    test('bad lists', [L('saves', 2, 4), L('saves', 1, 0), L('what', 1, 1), L('saves', 1, 1, 0), `${L('saves', 1, 4)}\n${L('saves', 6, 7)}`, `${L('saves', 1, 4)}\n${L('saves', 4, 7)}`, `${L('open', 1, 4)}\n${L('saves', 5, 7)}`, L('open', 1, 4, 2), L('copy', 1, 1), L('dropped', 1, 4), `${L('dropped', 1, 4)}\n${L('saves', 5, 7)}`, `${L('dropped', 1, 4)}\n${L('copy', 5, 7)}`, `${L('saves', 1, 4)}\n${L('dropped', 5, 7)}`, `${L('saves', 1, 4)}\n`, 'saves 1 1 5 ../../../../etc/passwd', `saves 1 1 -5 ${H}`, `saves 1 99999999999999999999 5 ${H}`].map(lists).map(damaged), Array(17).fill(true));
    test('a newer one', /newer hodl/.test(thrown(() => { const o = place(); fs.writeFileSync(path.join(o, 'history'), 'hodl history 3\nwhat\n'); new Store(o); })), true);

    // ---- the commands, on a folder that keeps changing ----
    const d = place();
    test('no history', hodl(d, 'save', 'x')[0], 1);
    put(d, '.hodlskip', 'skip/\n*.tmp\n');
    test('start', [hodl(d, 'start')[0], hodl(d, 'start')[0]], [0, 1]);
    test('nothing yet', [hodl(d, 'history')[1], hodl(d, 'back', '1')[2]], ['Nothing is saved yet. Start with: hodl save "why"', 'Nothing is saved yet.']);
    put(d, 'a.txt', 'one\ntwo\nthree\n'); put(d, 'sub/b', 'b'); put(d, 'skip/me', 'x'); put(d, 'x.tmp', 'x');
    test('no reason', hodl(d, 'save')[0], 1);
    test('save', hodl(d, 'save', 'first'), [0, 'Save 1: 3 files changed.', '']);
    test('again', hodl(d, 'save', 'x'), [0, 'Nothing has changed since the last save.', '']);
    put(d, 'a.txt', 'one\n2\nthree\n');
    test('changes', hodl(d, 'changes'), [0, 'a.txt  changed  +1  -1\n  line 2\n    one\n  - two\n  + 2\n    three', '']);
    test('changes in one file', [hodl(d, 'changes', 'sub')[1], hodl(path.join(d, 'sub'), 'changes', '../a.txt')[1].split('\n')[0]], ['Nothing has changed since the last save.', 'a.txt  changed  +1  -1']);
    test('back would lose that', [hodl(d, 'back', '1')[0], fs.readFileSync(path.join(d, 'a.txt'), 'utf8')], [1, 'one\n2\nthree\n']);
    hodl(d, 'save', 'second\nmore');
    test('history', hodl(d, 'history')[1].replace(/ {2}\w+ \d+, \d+, \d+:\d+ [ap]m,/g, ''), '2 Ann <ann@example.com>\n    second\n    more\n\n1 Ann <ann@example.com>\n    first');
    test('one file back', [hodl(path.join(d, 'sub'), 'back', '1', '../a.txt')[0], fs.readFileSync(path.join(d, 'a.txt'), 'utf8')], [0, 'one\ntwo\nthree\n']);
    test('skipped files are left alone', [fs.existsSync(path.join(d, 'skip/me')), hodl(d, 'back', '2')[0], fs.existsSync(path.join(d, 'x.tmp'))], [true, 0, true]);
    for (const a of ['0', '3', 'x', '-1', '1.5']) test(`back ${a}`, hodl(d, 'back', a)[0], 1);
    test('back, no such file', hodl(d, 'back', '1', 'nope')[0], 1);
    test('a wrong command', hodl(d, 'constructor')[0], 1);
    put(d, 'x.tmp', 'mine'); put(d, '.hodlskip', '');
    hodl(d, 'save', 'with x.tmp'); put(d, '.hodlskip', 'skip/\n*.tmp\n'); hodl(d, 'save', 'skipped again');
    put(d, 'x.tmp', 'changed');
    test('a saved file stays in, even if it is skipped later', hodl(d, 'changes')[1].split('\n')[0], 'x.tmp  changed  +1  -1');
    { const n = hodl(d, 'history')[1].split(' ')[0]; hodl(d, 'save', 'y'); fs.rmSync(path.join(d, 'x.tmp')); hodl(d, 'save', 'gone'); put(d, 'x.tmp', 'not saved'); test('a skipped file is never written over', [/x\.tmp, which hodl skips/.test(hodl(d, 'back', n)[2]), fs.readFileSync(path.join(d, 'x.tmp'), 'utf8')], [true, 'not saved']); fs.rmSync(path.join(d, 'x.tmp')); hodl(d, 'back', hodl(d, 'history')[1].split(' ')[0]); }
    // Nothing in a history can write to the screen but plain text.
    if (!WINDOWS) { put(d, 'n\u001b[2J\u202e', 'a\u001b]0;x\u0007b'); test('no tricks on the screen', /[\u001b\u0007\u202e]/.test(hodl(d, 'changes')[1] + hodl(d, 'save', '\u001b[31mred')[1] + hodl(d, 'history')[1]), false); }

    const w = place(), kept = [];
    hodl(w, 'start');
    const NAMES = ['a', 'b', 'c d', 'x/a', 'x/b', 'x/y/z', ...(WINDOWS ? [] : ['back\\slash', 'nl\nx', 'x/ß'])];
    for (let i = 0; i < rounds * 2; i++) {
      for (let k = roll(5); k >= 0; k--) {
        const p = path.join(w, pick(NAMES)), s = some(), inFile = path.relative(w, p).split(path.sep).some((_, n, q) => { const u = path.join(w, ...q.slice(0, n)); try { return n > 0 && !fs.lstatSync(u).isDirectory(); } catch { return false; } });
        if (inFile) continue;
        if (fs.lstatSync(p, { throwIfNoEntry: false })) fs.rmSync(p, { recursive: true });
        if (!roll(3)) continue;
        if (!fs.existsSync(path.dirname(p)) || !fs.lstatSync(path.dirname(p)).isDirectory()) { try { fs.mkdirSync(path.dirname(p), { recursive: true }); } catch { continue; } }
        if (s.kind === 'link' && !WINDOWS) fs.symlinkSync(s.text, p); else { fs.writeFileSync(p, s.text); if (!roll(3)) fs.chmodSync(p, 0o755); }
      }
      if (!roll(6)) { const p = path.join(w, 'x'); if (fs.lstatSync(p, { throwIfNoEntry: false })) fs.rmSync(p, { recursive: true }); if (roll(2)) fs.writeFileSync(p, 'now a file'); }
      if (!roll(5)) for (const f of fs.readdirSync(path.join(w, '.hodl'))) if (/^(index|last-|copies|at$)/.test(f) && roll(2)) fs.rmSync(path.join(w, '.hodl', f), { recursive: true });
      const now = shot(w), r = hodl(w, 'save', `n${i}`);
      if (/^Save/.test(r[1])) kept.push(now); else test('nothing to save', [r[0], r[2], now], [0, '', kept.at(-1)]);
      if (kept.length && !roll(3)) { const n = 1 + roll(kept.length), b = hodl(w, 'back', String(n)); test(`back to ${n} of ${kept.length}`, [b[0], b[2], shot(w)], [0, '', kept[n - 1]]); }
      if (!roll(8)) { const before = shot(w); fs.writeFileSync(path.join(w, 'precious'), `never saved ${i}`); hodl(w, 'back', String(1 + roll(kept.length))); test('never loses what is not saved', fs.existsSync(path.join(w, 'precious')) && fs.readFileSync(path.join(w, 'precious'), 'utf8'), `never saved ${i}`); fs.rmSync(path.join(w, 'precious')); if (shot(w) !== before) hodl(w, 'save', 'after'), kept.push(shot(w)); }
    }
    test('check', hodl(w, 'check')[0], 0);
    for (let n = 1; n <= kept.length; n += 1 + roll(4)) { hodl(w, 'back', String(n)); test(`save ${n} at the end`, shot(w), kept[n - 1]); }

    { const l = fs.readdirSync(path.join(d, '.hodl')).find((f) => /^last-/.test(f)), p = path.join(d, '.hodl', l), b = fs.readFileSync(p); b.fill(7, 20); fs.writeFileSync(p, b); put(d, 'a.txt', 'new\n'); test('a damaged helper file', [hodl(d, 'save', 'x')[0], hodl(d, 'save', 'x')[0], hodl(d, 'check')[0]], [1, 0, 0]); }

    // ---- stopped dead in the middle ----
    if (LINUX) {
      const k = place(), run = (args, trip) => spawnSync(process.execPath, [CLI, ...args], { cwd: k, encoding: 'utf8', env: { ...process.env, HODL_TRIP: trip || '' } });
      put(k, 'a', 'one\n'); put(k, 'b', Buffer.from([0, 1, 2])); hodl(k, 'start'); hodl(k, 'save', 'one');
      const one = shot(k);
      put(k, 'a', 'two\n'); put(k, 'b', Buffer.from([0, 9])); put(k, 'c/d', 'new'); put(k, 'e', 'e');
      const two = shot(k);
      for (const at of ['before', 'during', 'after']) {
        test(`stopped ${at} the write`, run(['save', 'two'], at).signal, 'SIGKILL');
        test('and the folder is as it was', shot(k), two);
        test('and the history is good', [hodl(k, 'check')[0], hodl(k, 'history')[1].split('\n\n').length], [0, at === 'after' ? 2 : 1]);
      }
      test('and the next one carries on', hodl(k, 'save', 'two')[1], 'Nothing has changed since the last save.');
      for (let i = 0; i < 6; i++) {
        test('stopped while going back', run(['back', String(1 + i % 2)], 'back').signal, 'SIGKILL');
        if (i > 3) put(k, 'a', 'someone was typing');
        const r = hodl(k, 'back', String(1 + i % 2));
        if (i > 3) { test('what was typed since is left alone', fs.readFileSync(path.join(k, 'a'), 'utf8'), 'someone was typing'); put(k, 'a', i % 2 ? 'two\n' : 'one\n'); hodl(k, 'back', String(1 + i % 2)); } else test('finishes it', r[0], 0);
        test('and gets there', shot(k), i % 2 ? two : one);
      }
      // The same, but the next thing is a save, or someone's been in the folder since.
      test('stopped while going back', run(['back', '1'], 'back').signal, 'SIGKILL');
      test('a save finishes it first', [/Finishing that first/.test(hodl(k, 'save', 'x')[1]), shot(k)], [true, one]);
      hodl(k, 'back', '2'); run(['back', '1'], 'back'); put(k, 'e', 'typed since'); put(k, 'c/d', 'typed since');
      hodl(k, 'back', '1');
      test('what was typed since is not deleted', ['e', 'c/d'].map((p) => fs.existsSync(path.join(k, p)) && fs.readFileSync(path.join(k, p), 'utf8')), ['typed since', 'typed since']);
      fs.rmSync(path.join(k, 'e')); fs.rmSync(path.join(k, 'c'), { recursive: true }); hodl(k, 'back', '2'); run(['back', '1'], 'back');
      put(out, 'd', 'new'); fs.rmSync(path.join(k, 'c'), { recursive: true, force: true }); fs.symlinkSync(out, path.join(k, 'c'));
      hodl(k, 'back', '1');
      test('nothing is deleted through a link', fs.readFileSync(path.join(out, 'd'), 'utf8'), 'new');
      // A big save that was cut off, then a small one.
      const t = place(); hodl(t, 'start'); put(t, 'small', 'x'); hodl(t, 'save', 'x'); put(t, 'big', Array.from({ length: 20000 }, () => roll(1e9).toString(36)).join('\n'));
      spawnSync(process.execPath, [CLI, 'save', 'big'], { cwd: t, env: { ...process.env, HODL_TRIP: 'during' } });
      fs.rmSync(path.join(t, 'big')); put(t, 'small', 'y'); hodl(t, 'save', 'small');
      test('nothing is left of it', fs.statSync(path.join(t, '.hodl/open')).size < 1000, true);
      // Two at once.
      const both = place();
      hodl(both, 'start');
      const all = Array.from({ length: 6 }, (_, i) => { put(both, `f${i}`, String(i)); return spawn(process.execPath, [CLI, 'save', `s${i}`], { cwd: both, stdio: 'ignore' }); });
      const wait = new Int32Array(new SharedArrayBuffer(4));
      for (let i = 0; i < 100 && all.some((p) => { try { return fs.readFileSync(`/proc/${p.pid}/stat`, 'utf8').split(') ')[1][0] !== 'Z'; } catch { return false; } }); i++) Atomics.wait(wait, 0, 0, 100);
      hodl(both, 'save', 'the rest');
      test('six at once', [hodl(both, 'check')[0], hodl(both, 'changes')[1], fs.existsSync(path.join(both, '.hodl/lock'))], [0, 'Nothing has changed since the last save.', false]);
      fs.writeFileSync(path.join(both, '.hodl/lock'), '999999999');
      put(both, 'z', 'z');
      test('a lock nobody holds', hodl(both, 'save', 'z')[0], 0);
      fs.writeFileSync(path.join(both, '.hodl/lock'), '');
      test('a lock with nothing in it', hodl(both, 'back', '1')[0], 0);
      fs.writeFileSync(path.join(both, '.hodl/lock'), String(process.ppid));
      test('a lock someone holds', [hodl(both, 'back', '2')[0], hodl(both, 'history')[0]], [1, 0]);
    }

    // ---- the example histories, for whoever writes another reader ----
    const E = path.join(__dirname, '../hodl/examples'), json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
    const everything = (s) => { const files = new Map(); return Array.from({ length: s.count }, (_, i) => { const t = s.text(i).split('\n'), a = Object.fromEntries(think.about(t)); if (i + 1 < s.from) return a; think.replay(files, t); const m = new Map([...files].map(([p, x]) => [p, F.known(x)])); for (const x of m.values()) if (x.kind === 'data') s.bytesOf(x.hash); return F.folderHash(m) === a.folder ? { ...a, files: folder(m) } : 'the wrong folder'; }); };
    for (const f of fs.readdirSync(path.join(E, '2')).filter((x) => !x.endsWith('.json'))) test(`example 2, ${f}`, everything(new Store(path.join(E, '2', f))), json(path.join(E, '2', `${f}.json`)));
    // Version 1 histories, made by the first hodl that people could download.
    for (const f of fs.readdirSync(path.join(E, '1')).filter((x) => x.endsWith('.hodl'))) {
      const d = place(), want = json(path.join(E, '1', f.replace('.hodl', '.json'))).map(({ right, ...x }) => x);
      fs.mkdirSync(path.join(d, '.hodl')); fs.copyFileSync(path.join(E, '1', f), path.join(d, '.hodl/history'));
      test(`example 1, ${f}`, [/^This history is from an older hodl/.test(hodl(d, 'history')[1]), everything(new Store(path.join(d, '.hodl'))), hodl(d, 'check')[0], fs.readdirSync(path.join(d, '.hodl')).sort()], [true, want, 0, ['blocks', 'history', ...(f === 'small.hodl' ? ['history-1'] : []), 'open'].filter((x) => !['blocks', 'open'].includes(x) || fs.existsSync(path.join(d, '.hodl', x)))]);
      if (!LINUX || f === 'fresh.hodl') continue; // that one's big, so it's slow
      for (const at of ['media', 'fold', 'list', 'upgrade']) {
        const k = place(); fs.mkdirSync(path.join(k, '.hodl')); fs.copyFileSync(path.join(E, '1', f), path.join(k, '.hodl/history'));
        spawnSync(process.execPath, [CLI, 'history'], { cwd: k, env: { ...process.env, HODL_TRIP: at } });
        hodl(k, 'history'); test(`example 1, ${f}, stopped at ${at}`, everything(new Store(path.join(k, '.hodl'))), want);
      }
      // A damaged one stays as it is.
      const bytes = fs.readFileSync(path.join(E, '1', f));
      for (let i = 0; i < 15; i++) { const k = place(), b = Buffer.from(bytes), at = 15 + roll(b.length - 15); b[at] ^= 1 << roll(8); fs.mkdirSync(path.join(k, '.hodl')); fs.writeFileSync(path.join(k, '.hodl/history'), b); const out = hodl(k, 'history'), now = fs.readFileSync(path.join(k, '.hodl/history')); if (out[0]) test('a damaged old one is left alone', [now.equals(b), fs.readdirSync(path.join(k, '.hodl'))], [true, ['history']]); else { const got = everything(new Store(path.join(k, '.hodl'))); test('or has the saves before it', [got, got.length === want.length || fs.readFileSync(path.join(k, '.hodl/history-1')).equals(b)], [want.slice(0, got.length), true]); } }
    }

    // ---- parts that aren't here ----
    {
      const m = place(); hodl(m, 'start');
      const shots = [];
      for (let i = 1; i <= 9; i++) { put(m, 'a', `${i}\n${'x'.repeat(i)}`); put(m, 'pic', Buffer.from([0, i])); if (i === 4) { put(m, 'big', Array.from({ length: 120000 }, () => roll(1e9).toString(36)).join('\n')); } hodl(m, 'save', `s${i}`); shots.push(shot(m)); }
      const own = path.join(m, '.hodl'), s = new Store(own), pic = s.find(sha(Buffer.from([0, 6])).toString('hex')).parts[0], move = (f, back) => { const a = path.join(own, 'blocks', f), b = path.join(home, f); if (back) fs.renameSync(b, a); else fs.renameSync(a, b); };
      move(pic);
      test('a picture kept somewhere else', [hodl(m, 'check')[0], /Not here:\n {2}pic from save 6: The data \w+ isn't on this computer/.test(hodl(m, 'check')[1])], [0, true]);
      const r = hodl(m, 'back', '6');
      test('the rest still goes back', [r[0], /left as they are.*\n {2}pic: /.test(r[2]), fs.readFileSync(path.join(m, 'a'), 'utf8'), [...fs.readFileSync(path.join(m, 'pic'))]], [1, true, '6\nxxxxxx', [0, 9]]);
      move(pic, true); hodl(m, 'back', '6'); test('and all of it once it is back', shot(m), shots[5]); hodl(m, 'back', '9');
      const first = s.list[0].parts[1];
      move(first); fs.rmSync(path.join(own, 'copies'), { recursive: true, force: true });
      const c = hodl(m, 'check');
      test('old saves kept somewhere else', [s.list.length, c[0], /^0 saves.*\n.*couldn't be rebuilt[^]*Saves 1 to 4 aren't on this computer/.test(c[1]), hodl(m, 'history', '5')[0]], [2, 0, true, 0]);
      put(m, 'a', 'ten'); test('saving goes on without them', [hodl(m, 'save', 's10')[1], hodl(m, 'changes')[0], hodl(m, 'back', '2')[0], fs.readFileSync(path.join(m, 'a'), 'utf8')], ['Save 10: 1 file changed.', 0, 1, 'ten']);
      move(first, true); test('until they are back', [hodl(m, 'back', '2')[0], shot(m), hodl(m, 'check')[0]], [0, shots[1], 0]);
      hodl(m, 'back', '10');
      // Changed is not the same as not here.
      const file = path.join(own, 'blocks', pic), was = fs.readFileSync(file); fs.writeFileSync(file, 'no'); test('changed is damage', [hodl(m, 'check')[0], /damaged/.test(hodl(m, 'check')[2])], [1, true]); fs.writeFileSync(file, was);
      // A history that starts with a copy.
      require('./hodl-examples.js').leaveOut(new Store(own), 5); fs.rmSync(path.join(own, 'copies'), { recursive: true, force: true }); fs.rmSync(path.join(own, 'index'));
      const left = hodl(m, 'check')[1];
      test('saves left out', [/^6 saves/.test(left), /Saves 1 to 4 were left out/.test(left), hodl(m, 'history', 'all')[1].split('\n\n').length, /were left out of this history. It starts at save 5/.test(hodl(m, 'back', '3')[2])], [true, true, 10, true]);
      test('the rest works', [5, 7, 9].map((n) => [hodl(m, 'back', String(n))[0], shot(m) === shots[n - 1]]), [[0, true], [0, true], [0, true]]);
      hodl(m, 'back', '10'); put(m, 'a', 'eleven'); test('and goes on', [hodl(m, 'save', 's11')[1], hodl(m, 'check')[0]], ['Save 11: 1 file changed.', 0]);
    }

    // ---- whole copies, to be quick ----
    {
      const q = place(); hodl(q, 'start'); fs.mkdirSync(path.join(q, '.hodl/copies')); fs.writeFileSync(path.join(q, '.hodl/copies/step'), '4');
      for (let i = 1; i <= 18; i++) { put(q, 'a', `${i}`); if (i === 9) put(q, 'pic', Buffer.from([0, 1])); if (i === 6) put(q, 'b', 'six'); hodl(q, 'save', 'x'); }
      const copies = () => fs.readdirSync(path.join(q, '.hodl/copies')).sort().join();
      test('one every so often', copies(), '12,16,4,8,step');
      fs.rmSync(path.join(q, '.hodl/copies/12')); hodl(q, 'back', '15'); test('made again on the way', [copies(), fs.readFileSync(path.join(q, 'a'), 'utf8')], ['12,16,4,8,step', '15']);
      fs.writeFileSync(path.join(q, '.hodl/copies/12'), 'broken'); fs.copyFileSync(path.join(q, '.hodl/copies/4'), path.join(q, '.hodl/copies/8'));
      for (const n of [14, 10, 18, 1]) { hodl(q, 'back', String(n)); test(`never wrong because of one (${n})`, [fs.readFileSync(path.join(q, 'a'), 'utf8'), fs.existsSync(path.join(q, 'pic')), fs.existsSync(path.join(q, 'b'))], [String(n), n > 8, n > 5]); }
      // Nor because of a wrong note of what the folder was put back to.
      { const note = path.join(q, '.hodl/at'), n = JSON.parse(fs.readFileSync(note, 'utf8')); put(q, 'a', 'never saved'); n.files.find(([p]) => p === 'a')[3] = sha('never saved').toString('hex'); fs.writeFileSync(note, JSON.stringify(n)); test('or a wrong note', [hodl(q, 'back', '5')[0], fs.readFileSync(path.join(q, 'a'), 'utf8')], [1, 'never saved']); put(q, 'a', '1'); hodl(q, 'back', '1'); }
      test('and check', hodl(q, 'check')[0], 0);
      // When they take too much room, every second one goes.
      const f = new F.Folder(place()); fs.mkdirSync(f.own); f.room = 3000;
      for (let i = 1; i <= 9; i++) f.keepCopy(i * 128, require('crypto').randomBytes(450).toString('hex'));
      test('not too many', [f.step(), fs.readdirSync(path.join(f.own, 'copies')).filter((x) => x !== 'step').every((x) => x % f.step() === 0), f.copyBefore(1e6)[0] > 1000], [256, true, true]);
    }
  } finally { fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
  return { passed, failed };
}
module.exports = { check };
if (require.main === module) { const r = check(+process.argv[2] || undefined, +process.argv[3] || undefined); console.log(`${r.passed} passed, ${r.failed.length} failed`); if (r.failed.length) { console.log(r.failed.slice(0, 8).join('\n')); process.exit(1); } }
