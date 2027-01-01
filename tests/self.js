// self/read.jbbj against lex and parse in js/jbbj.js: the same program, or the same error on
// the same line. On every program in this repo, and on lots of broken ones.
const fs = require('fs'), path = require('path');
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js');
const at = (...p) => path.join(__dirname, '..', ...p), modules = { read: fs.readFileSync(at('self/read.jbbj'), 'utf8') };

// Both as plain text. What isn't there and what's null count as the same.
const plain = (v) => {
  if (v instanceof Map) return `{${[...v].filter(([, x]) => x !== null).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${k}:${plain(x)}`).join()}}`;
  if (Array.isArray(v)) return `[${v.map(plain).join()}]`;
  if (typeof v === 'string') return JSON.stringify(v);
  if (v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return plain(new Map(Object.entries(v).map(([k, x]) => [k, x ?? null])));
  return v !== null && typeof v === 'object' ? `decimal ${Number(v)}` : String(v ?? null);
};
function reader(comp) {
  let given = '', got = null, go = null;
  const s = jbbj.start('fork "read"\njb go() give(read(next())) bj\nhear(go)', { compiler: comp, modules, liquidity: 1e9, natives: { next: [0, () => given], give: [1, ([v]) => { got = v; return null; }], hear: [1, ([f]) => { go = f; return null; }] } });
  if (s.error) throw new Error(s.error);
  return (code) => { given = code; got = null; const r = s.callAgain(go, []); return r.error ? `broke: ${r.error}` : plain(got); };
}
const theirs = (code) => { try { return plain({ ast: jbbj.parse(code) }); } catch (e) { if (e.line === undefined) throw e; return plain({ error: e.message, line: e.line }); } };

function programs() {
  const out = [], look = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (['node_modules', 'dist', '.git', 'motoko'].includes(f.name)) continue; const p = path.join(d, f.name); if (f.isDirectory()) look(p); else if (f.name.endsWith('.jbbj')) out.push([path.relative(at(), p), fs.readFileSync(p, 'utf8')]); } };
  look(at());
  return out;
}
function check(rounds = 1500, seed = 5) {
  let passed = 0;
  const failed = [], ours = [['compiler', reader(compiler)], ['interpreter', reader()]];
  const same = (name, code, which = ours) => { const want = theirs(code); for (const [how, f] of which) { const got = f(code); if (got === want) passed++; else if (failed.length < 5) { let i = 0; while (got[i] === want[i]) i++; failed.push(`self, ${name}, ${how}: ${JSON.stringify(code.slice(0, 300))}\n  want ${want.slice(Math.max(0, i - 60), i + 120)}\n  got  ${got.slice(Math.max(0, i - 60), i + 120)}`); } else failed.push(name); } };
  const all = programs(), cases = JSON.parse(fs.readFileSync(at('tests/cases.json'), 'utf8')).map((c) => c.code);
  for (const [name, code] of all) same(name, code, ours.slice(0, 1));
  for (const code of cases) same('case', code);
  for (const code of ['', '(jb bj\n1)', '(a bj\n)', 'jb f() (bj\n1) bj', '\n', 'nfa', '"', '$"', '$"{', '$"{}"', '$"{ }"', '$"{a', '$"{a}', '$"{a\n}"', '$"\\{{1}\\}"', '"\\{"', '"\\', '"\\q"', '$"{$"{1}"}"', '$"{ {"a": 1}["a"] }"', '$"{(1}"', '$"{jb () bj}"', '$"{jb () shill "}" bj}"', '$"{1 nfa }"', '1.', '1.5.2', '.5', '1.5x', '1x', '9'.repeat(77), '9'.repeat(78), `0.${'1'.repeat(75)}`, `0.${'1'.repeat(76)}`, '007 + 1.50', 'é', '"é🙂"', '🙂', '\r\n\tshill 1\r\n', 'bj', 'jb', 'jb bj', 'jb f() bj bj', '[1, 2,]', '[,]', '[1,,2]', '{"a": 1,}', '{1}', 'f(,)', '(1,)', 'a.jb.and', 'a.1', 'a."b"', '1 < 2 < 3', '1 == not 2', 'not not a and b or - - c', '-a.b[1](2)', 'a //= 2', 'rotate a //= 2', 'rotate 1 = 2', 'rotate f() = 2', 'rotate a.b[0] %= 2', 'jb f(a, a) bj', 'jb f(a = 1, b) bj', 'jb f(a: x.y = 1, b: z = 2): w.v bj', 'jb f(a:) bj', 'jb f(a = rekt, b) bj', 'jb f(a = bearish, b = 1) bj', 'mint num(a)', 'mint P(x: whole = 1, y = 2)', 'launch 1', 'launch launch allin a = 1', 'launch shader s(x) jb cashout x bj', 'ape a jb fork "x" bj', 'jb f() launch allin a = 1 bj', 'jb f() shader g(x) jb bj bj', 'jb f() mint P(x) bj', 'fork x', 'fork "x" trust a, b as c', 'fork "x" as c trust a, b', 'fork "x" as c trust', 'ape a jb bj\n\nfade ape b jb bj\nfade jb bj', 'ape a jb bj\n\n1', 'ape a jb bj fade', 'degen jb bj', 'degen jb bj\ncooked e jb bj', 'degen jb bj cooked jb bj', 'dyor a, "b"', 'dyor a, ', 'cashout', 'jb f() cashout bj', 'cashout;1', 'paperhands 1', 'airdrop x xs jb bj', 'airdrop x in xs jb btfd bj', '(\n1\n+\n2\n)', '[jb (x)\n cashout x\nbj,\n1]', '[jb () bj bj]', 'a b', '1 2', '^', '$x', '&', 'f(1)(2)[3].d', `${'('.repeat(59)}1${')'.repeat(59)}`, `${'('.repeat(60)}1${')'.repeat(60)}`, `${'-'.repeat(58)}1`, `${'-'.repeat(59)}1`, `${'not '.repeat(70)}1`, 'ape a jb '.repeat(61) + 'bj '.repeat(61), `ape a jb bj ${'fade ape a jb bj '.repeat(70)}`, `ape a jb bj ${'fade ape a jb bj '.repeat(50)}`]) same('by hand', code);
  // Cuts, doubles and swaps bits of real programs, which breaks most of them in some way.
  const roll = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; };
  const small = all.map(([, c]) => c).filter((c) => c.length < 9000), bits = ['jb', 'bj', '(', ')', '[', ']', '{', '}', '"', '$"', '\\', '\n', ';', ',', ':', '.', '=', '-', '//', '&', '|', '^=', '~', '<<', '>>=', 'not ', 'and', 'ape a ', 'fade ', 'cooked', 'launch ', 'fork "a"', 'as', 'mint ', 'shader ', 'nfa ', '1', 'x', '0.5', '@', 'é', ' in ', 'jb (x) ', 'rotate '];
  for (let i = 0; i < rounds; i++) {
    let code = roll(3) ? cases[roll(cases.length)] : small[roll(small.length)];
    if (code.length > 700) { const s = roll(code.length - 600); code = code.slice(s, s + 600); }
    for (let n = 1 + roll(3); n > 0; n--) { const p = roll(code.length + 1), q = Math.min(code.length, p + roll(6)); code = [code.slice(0, p) + code.slice(q), code.slice(0, p) + bits[roll(bits.length)] + code.slice(p), code.slice(0, q) + code.slice(p), code.slice(0, p) + bits[roll(bits.length)] + code.slice(q)][roll(4)]; }
    same('broken', code, ours.slice(0, i % 10 ? 1 : 2));
  }
  return { passed, failed };
}
module.exports = { check, programs, reader, theirs };
if (require.main === module) { const r = check(+process.argv[2] || undefined, +process.argv[3] || undefined); console.log(`${r.passed} passed, ${r.failed.length} failed`); if (r.failed.length) { console.log(r.failed.slice(0, 5).join('\n')); process.exit(1); } }
