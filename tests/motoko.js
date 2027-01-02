// The Motoko version against the JavaScript one, on random programs and broken ones: the
// same output, error and path. Needs the Motoko compiler and Node 24 or later:
//   MOC=path/to/moc CORE=path/to/core/src node tests/motoko.js [count] [seed]
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync, spawnSync } = require('child_process');
const jbbj = require('../js/jbbj.js'), fuzz = require('./fuzz.js'), guess = require('./guess.js');
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8'));
const count = +process.argv[2] || 2000, first = +process.argv[3] || 1, LIMIT = 100000;
let seed = first;
const roll = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; }, pick = (xs) => xs[roll(xs.length)];

// Numbers of every size, to print, read back and put through every maths function.
function sums() {
  const d = (n) => Array.from({ length: n }, () => roll(10)).join('');
  const n = () => pick([() => d(1 + roll(4)), () => `${d(1 + roll(3))}.${d(1 + roll(5))}`, () => `0.${'0'.repeat(roll(40))}${d(1 + roll(20))}`, () => d(1 + roll(70)), () => `${d(1 + roll(30))}.${d(1 + roll(30))}`, () => `${1 + roll(9)}${'0'.repeat(roll(40))}.0`, () => `${roll(4000)}.${pick(['5', '25', '125', '375', '0625', '03125'])}`, () => `(${roll(1000)} / ${1 + roll(1000)})`, () => String(2 ** roll(60)), () => `(1.0 / ${2 ** roll(50)})`, () => `num("0.${'0'.repeat(290 + roll(36))}${d(1 + roll(17))}")`, () => `num("${pick(['', '-', '+', '--'])}${d(roll(25))}${pick(['', '.', `.${d(1 + roll(30))}`, 'x', `.${'0'.repeat(320 + roll(20))}${d(3)}`])}")`, () => `(9007199254740992${pick(['', '.0'])} ${pick(['+', '-'])} ${roll(5)})`])();
  const s = () => (roll(4) ? n() : `-${n()}`);
  return Array.from({ length: 12 }, () => `degen jb shill ${pick([() => s(), () => `${pick(['sin', 'cos', 'exp', 'log', 'sqrt', 'floor', 'round', 'abs', 'red', 'green', 'blue'])}(${s()})`, () => `atan2(${s()}, ${s()})`, () => `fixed(${s()}, ${roll(22)})`, () => `${s()} ${pick(['&', '|', '^', '<<', '>>', '+', '-', '*', '/', '//', '%', '<', '<=', '>', '>=', '==', '!='])} ${s()}`, () => `${pick(['min', 'max'])}(${s()}, ${s()})`, () => `[coinflip(${roll(9)}, ${9 + roll(99999)}), random(${s()}, ${s()})]`, () => `coinflip(-4503599627370496, ${roll(2) ? 4503599627370495 : 9})`, () => `rgb(${s()}, ${s()}, 0.5)`, () => `sort([${s()}, ${s()}, ${s()}, ${s()}])`, () => `decimals([${s()}, ${s()}])`, () => `exp(${s()}) * 1000`, () => `log(${n()})`, () => `[sin(${roll(9) + 1}${d(6 + roll(11))}.0), cos(${roll(9) + 1}${d(5 + roll(12))}.5)]`])()} bj cooked e jb shill e bj`).join('\n') + `\nseed(${s()})\nshill coinflip(0, 1000000)`;
}
const BITS = ['jb', 'bj', '(', ')', '[', ']', '{', '}', '"', '$"', '\\', '\n', ';', ',', ':', '.', '=', '-', '//', '&', '|', '^=', '~', '<<', '>>=', 'not ', 'and', 'ape a ', 'fade ', 'cooked', 'launch ', 'fork "shapes"', 'as s', 'trust save', 'mint ', 'shader ', ': whole', ': decimal', '1', 'x', '0.5', '@', 'é', ' in ', 'jb (x) ', 'rotate ', 'count', 's.', 'area', '3', 'bullish', 'rekt', '"a"', 'shill '];
function broken() {
  const c = pick(cases);
  let { code } = c;
  for (let n = 1 + roll(3); n > 0; n--) { const p = roll(code.length + 1), q = Math.min(code.length, p + roll(6)); code = [code.slice(0, p) + code.slice(q), code.slice(0, p) + pick(BITS) + code.slice(p), code.slice(0, q) + code.slice(p), code.slice(0, p) + pick(BITS) + code.slice(q)][roll(4)]; }
  return [code, c.modules || {}];
}
fuzz.start(first);
const programs = guess.TRAPS.map((t) => [t, { mod: guess.MODULE }]);
for (let i = 0; i < count; i++) programs.push([() => [fuzz.program(), { mod: fuzz.MODULE }], () => [guess.program(roll), { mod: guess.MODULE }], () => [guess.numbers(roll), { mod: guess.MODULE }], () => [sums(), {}], broken, broken][i % 6]());

const q = (s) => `"${s.replace(/[\\"]|[\u0000-\u001f]/g, (c) => ({ '\\': '\\\\', '"': '\\"', '\n': '\\n', '\t': '\\t' }[c] || `\\u{${c.charCodeAt(0).toString(16)}}`))}"`;
const lines = [], expected = [];
let skipped = 0, clean = 0;
for (const [code, modules] of programs) {
  const kept = {};
  const r = jbbj.start(code, { input: 'gm', modules, liquidity: LIMIT, seed: 1, natives: { save: [2, ([k, v]) => { kept[k] = v; return null; }], load: [1, ([k]) => kept[k] ?? null] } });
  // The two count steps and depth a little differently, so a run that hits a limit can stop elsewhere.
  if (/liquidity|overleveraged/.test(r.output + r.error)) { skipped++; continue; }
  if (!r.error) clean++;
  expected.push([code, r.output, r.error]);
  lines.push(`check(${q(code)}, ${q(r.output)}, ${r.error ? `?${q(r.error)}` : 'null'}, [${Object.entries(modules).map(([n, c]) => `(${q(n)}, ${q(c)})`).join(', ')}], ?[${r.trail.map((t) => `(${q(t.name)}, ${q(String(t.line))})`).join(', ')}]);`);
}
const { MOC = 'moc', CORE } = process.env, test = fs.readFileSync(path.join(__dirname, '../motoko/test/Jbbj.test.mo'), 'utf8');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'motoko-'));
fs.cpSync(path.join(__dirname, '../motoko/src'), path.join(work, 'src'), { recursive: true });
fs.mkdirSync(path.join(work, 'test'));
fs.writeFileSync(path.join(work, 'test/t.mo'), test.slice(0, test.indexOf('\n// ', test.indexOf('func check'))).replace('20_000', String(LIMIT)) + `\n${lines.join('\n')}\nDebug.print(debug_show failed # " different");\n`);
execFileSync(MOC, ['-wasi-system-api', '--package', 'core', CORE, '-o', path.join(work, 't.wasm'), path.join(work, 'test/t.mo')], { stdio: ['ignore', 'ignore', 'pipe'] });
fs.writeFileSync(path.join(work, 'run.mjs'), "import { WASI } from 'node:wasi';\nimport fs from 'fs';\nconst w = new WASI({ version: 'preview1' });\nw.start((await WebAssembly.instantiate(fs.readFileSync(process.argv[2]), w.getImportObject())).instance);\n");
const r = spawnSync(process.execPath, ['--no-warnings', '--stack-size=30000', path.join(work, 'run.mjs'), path.join(work, 't.wasm')], { encoding: 'utf8', maxBuffer: 1e9 });
fs.rmSync(work, { recursive: true });
const bad = (r.stdout.match(/^FAIL [\d_]+$/gm) || []).length;
for (const f of r.stdout.split(/^FAIL /m).slice(1, 13)) {
  const [code, want, error] = expected[parseInt(f.replaceAll('_', ''), 10) - 1], got = [...f.matchAll(/^\| (.*)$/gm)].map((m) => m[1]), i = want.split('\n').findIndex((x, k) => x !== got[k]);
  console.log(`DIFFERENT\n${code}\n  JavaScript ${i < 0 ? error : want.split('\n')[i]}\n  Motoko     ${i < 0 ? /^! (.*)/m.exec(f)[1] : got[i]}\n`);
}
if (r.status && !bad) console.log(r.stderr.slice(0, 1500));
console.log(`${lines.length} programs, ${clean} ran to the end, ${bad} different, ${skipped} skipped for hitting a limit`);
process.exit(bad || r.status ? 1 : 0);
