// hodl: comparing, saving, going back, and above all not losing anything.
// node tests/hodl.js [rounds] [seed] does more of the random ones.
const fs = require('fs'), path = require('path'), os = require('os'), { spawnSync, spawn } = require('child_process');
const OLD = !require('zlib').zstdCompressSync;
if (OLD) { module.exports = { check: () => { console.log('hodl needs Node 22.15 or later, so its tests are skipped'); return { passed: 0, failed: [] }; } }; return; }
const { Store, FIRST, sha } = require('../hodl/store.js'), F = require('../hodl/folder.js'), think = require('../hodl/think.js'), { main } = require('../hodl/hodl.js');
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
    for (let r = 0; r < rounds; r++) {
      const file = path.join(home, `s${r}`), all = [new Map()], replayed = new Map();
      fs.writeFileSync(file, FIRST);
      const store = new Store(file);
      for (let i = 0; i < 5; i++) {
        const was = all.at(-1), now = new Map(was);
        for (let k = roll(5); k >= 0; k--) { const p = pick(names); if (roll(3)) now.set(p, roll(4) || !was.size ? made() : [...was.values()][roll(was.size)]); else now.delete(p); }
        const paths = [...new Set([...was.keys(), ...now.keys()])].filter((p) => !F.isSame(was.get(p), now.get(p))), side = (m) => new Map(paths.filter((p) => m.has(p)).map((p) => [p, F.forThinking(m.get(p), m.get(p).bytes)]));
        const info = { parents: i ? [1] : [], who: 'A\\n\nb', when: 1798765432 + i, zone: -480, why: pick(['why', 'two\nlines\n', '', 'end\nfolder x']), folder: F.folderHash(now) };
        store.add(think.written(new Map(Object.entries(info)), side(was), side(now), info.folder).join('\n'), [...now.values()].filter((f) => f.kind === 'data').map((f) => [f.hash, f.bytes]));
        const again = new Store(file), text = again.text(i).split('\n'); again.close();
        const about = Object.fromEntries(think.about(text));
        test('who, when and why', about, { parents: info.parents, who: info.who, when: info.when, zone: info.zone, why: info.why, folder: info.folder });
        think.replay(replayed, text);
        test('the same folder comes back', folder(new Map([...replayed].map(([p, f]) => [p, F.known(f)]))), folder(now));
        all.push(now);
      }
      if (r > 5) { store.close(); continue; }
      // Cut short anywhere, it's the saves before that. Changed anywhere, it's never wrong without saying so.
      const bytes = fs.readFileSync(file), right = store.saves.map((_, i) => store.text(i)), bad = path.join(home, 'bad');
      let cuts = 0, flips = 0;
      for (let at = FIRST.length; at < bytes.length; at++) { fs.writeFileSync(bad, bytes.subarray(0, at)); const s = new Store(bad); if (s.saves.length === store.saves.filter((c) => c.next <= at).length && s.saves.every((_, i) => s.text(i) === right[i])) cuts++; s.close(); }
      test('cut short anywhere', cuts, bytes.length - FIRST.length);
      for (let at = 0; at < bytes.length; at++) { const b = Buffer.from(bytes); b[at] ^= 1 << roll(8); fs.writeFileSync(bad, b); const e = thrown(() => { const s = new Store(bad); try { s.saves.forEach((_, i) => { if (s.text(i) !== right[i]) throw new Error('wrong'); }); for (const h of s.data.keys()) s.bytesOf(h); } finally { s.close(); } }); if (e === null || typeof e === 'string') flips++; }
      test('changed anywhere', flips, bytes.length);
      store.close();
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
    const evilSave = (s) => { const st = new Store(path.join(evil, '.hodl/history')); st.add(s); st.close(); }, head = (h) => `save\nwho A\nwhen 5 0\nwhy 1\nw\nfolder ${h}\n`, h1 = (m) => F.folderHash(new Map(Object.entries(m).map(([p, [kind, t]]) => [p, { kind, run: false, hash: sha(Buffer.from(t)).toString('hex') }])));
    evilSave(`${head(h1({ 'd/x': ['text', 'hi'], d: ['link', out] }))}new link - d\n${out}\nnew text - d/x\n1\nhi\nend`);
    if (!WINDOWS) test('nothing goes through a link', [/left alone.*\n {2}d\/x$/.test(hodl(evil, 'back', '1')[2]), fs.readdirSync(out)], [true, []]);
    for (const p of ['../outside/x', '.git/hooks/x']) { const e = place(); hodl(e, 'start'); fs.rmSync(path.join(e, '.hodlskip')); const s = new Store(path.join(e, '.hodl/history')); s.add(`${head(h1({ [p]: ['text', 'hi'] }))}new text - ${p}\n1\nhi\nend`); s.close(); test(`back won't write ${p}`, [/Nothing was changed/.test(hodl(e, 'back', '1')[2]), fs.readdirSync(e), fs.readdirSync(out)], [true, ['.hodl'], []]); }
    // Chunks that check out, but lie about what's in them.
    const zlib = require('zlib'), lie = (raw, size, hash) => { const f = path.join(home, 'lie'), body = zlib.zstdCompressSync(Buffer.from(raw)).subarray(4), num = (n) => (n < 128 ? [n] : [n % 128 + 128, n >> 7]), c = Buffer.concat([Buffer.from([hash ? 3 : 2, ...num(body.length), ...num(size)]), hash || Buffer.alloc(0), body]), parts = [FIRST, c, sha(c).subarray(0, 4)]; if (hash) { const t = Buffer.from('x'), z = zlib.zstdCompressSync(t).subarray(4), s = Buffer.concat([Buffer.from([2, z.length, 1]), z]); parts.push(s, sha(s).subarray(0, 4)); } fs.writeFileSync(f, Buffer.concat(parts)); const s = new Store(f); try { return thrown(() => (hash ? s.bytesOf(hash.toString('hex')) : s.text(0))); } finally { s.close(); } };
    test('the wrong size', [lie('hello', 5), /damaged/.test(lie('hello', 6)), /damaged/.test(lie('hello', 4)), /damaged/.test(lie('a'.repeat(1e7), 100))], [null, true, true, true]);
    test('the wrong data', [lie('hello', 5, sha('hello')), /damaged/.test(lie('hello', 5, sha('hellp')))], [null, true]);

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
      if (!roll(5)) for (const f of fs.readdirSync(path.join(w, '.hodl'))) if (/^(index|last-)/.test(f) && roll(2)) fs.rmSync(path.join(w, '.hodl', f));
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
      const t = place(); hodl(t, 'start'); put(t, 'big', require('crypto').randomBytes(200000));
      spawnSync(process.execPath, [CLI, 'save', 'big'], { cwd: t, env: { ...process.env, HODL_TRIP: 'during' } });
      fs.rmSync(path.join(t, 'big')); hodl(t, 'save', 'small');
      test('nothing is left of it', fs.statSync(path.join(t, '.hodl/history')).size < 1000, true);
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
    const E = path.join(__dirname, '../hodl/examples');
    for (const f of fs.readdirSync(E).filter((x) => x.endsWith('.hodl'))) {
      const s = new Store(path.join(E, f)), files = new Map(), want = JSON.parse(fs.readFileSync(path.join(E, f.replace('.hodl', '.json')), 'utf8'));
      test(`example ${f}`, s.saves.map((_, i) => { const t = s.text(i).split('\n'), a = Object.fromEntries(think.about(t)); think.replay(files, t); const m = new Map([...files].map(([p, x]) => [p, F.known(x)])); return { ...a, right: F.folderHash(m) === a.folder, files: folder(m) }; }), want);
      s.close();
    }
  } finally { fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
  return { passed, failed };
}
module.exports = { check };
if (require.main === module) { const r = check(+process.argv[2] || undefined, +process.argv[3] || undefined); console.log(`${r.passed} passed, ${r.failed.length} failed`); if (r.failed.length) { console.log(r.failed.slice(0, 8).join('\n')); process.exit(1); } }
