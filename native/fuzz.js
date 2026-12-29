// Random hinted functions, run as JavaScript, as WebAssembly, and as C built into
// WebAssembly. All three have to agree on answers, errors and error paths.
// node native/fuzz.js [count] [seed] [every how many to also try C]
const { start } = require('../js/jbbj.js'), compiler = require('../js/compile.js');
const { lower, viaC, toWasm, load } = require('./run.js');
let seed = Number(process.argv[3]) || 1;
const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const pick = (xs) => xs[rnd(xs.length)];
const SAFE = Number.MAX_SAFE_INTEGER;

function program() {
  let id = 0;
  const calls = [];
  const func = (name) => {
    const ret = pick(['whole', 'decimal', 'decimals', 'wholes', 'bool']);
    let W = ['a', 'b'], F = ['x', 'y'], fixed = [], counts = ['a', 'b', '3', '2', 'len(w)', 'len(d)'];
    const at = () => pick([() => pick(['0', '1', '2']), () => pick([...W, ...fixed]), () => (fixed.length ? `${pick(fixed)} * ${pick(['a', 'b', '2', pick(fixed)])} + ${pick([...fixed, '1'])}` : 'a'), () => whole(1), () => (fixed.length ? `${pick(fixed)} + ${pick(fixed)}` : 'b'),
      () => (fixed.length ? `(${pick(fixed)} * ${pick(['a', 'b'])}) * ${pick(fixed)}` : '0')])();
    const whole = (d) => (d <= 0 ? pick([...W, ...W, ...fixed, `len(${pick(['w', 'd'])})`]) : pick([
      () => `(${whole(d - 1)} ${pick(['+', '-', '*', '/', '%'])} ${pick([whole(d - 1), String(rnd(9)), '1'])})`, () => `(${whole(d - 1)} ${pick(['+', '-', '*'])} ${whole(d - 1)})`,
      () => `-${whole(d - 1)}`, () => `abs(${whole(d - 1)})`, () => `(w[${at()}] + a)`, () => call('whole', d) || whole(0), () => whole(0)])());
    const dec = (d) => (d <= 0 ? pick([...F, ...F, '0.5', '2.0', '1.25', '0.0']) : pick([
      () => `(${dec(d - 1)} ${pick(['+', '-', '*', '/'])} ${pick([dec(d - 1), whole(d - 1)])})`, () => `(${whole(d - 1)} ${pick(['+', '-', '*', '/'])} ${dec(d - 1)})`,
      () => `-${dec(d - 1)}`, () => `abs(${dec(d - 1)})`, () => `d[${at()}]`, () => `d[${at()}]`, () => call('decimal', d) || dec(0)])());
    const bool = (d) => (d <= 0 ? pick(['bullish', 'bearish', `${whole(0)} < ${pick(['3', whole(0)])}`]) : pick([
      () => `(${whole(1)} ${pick(['==', '!=', '<', '<=', '>', '>='])} ${pick([whole(1), dec(1)])})`, () => `(${dec(1)} ${pick(['<', '<=', '>', '>=', '=='])} ${dec(1)})`,
      () => `(${bool(d - 1)} ${pick(['and', 'or'])} ${bool(d - 1)})`, () => `(not ${bool(d - 1)})`])());
    const call = (t, d) => { const c = pick([...calls, { name, ret }]); return c.ret === t && rnd(3) === 0 ? `${c.name}(${whole(d - 1)}, ${whole(0)}, ${pick([dec(d - 1), whole(0)])}, ${dec(0)}, w, d)` : null; };
    const value = () => ({ whole: () => whole(2), decimal: () => pick([dec(2), whole(1)]), bool: () => bool(2), decimals: () => pick(['d', 'd', `decimals(${pick(['3', 'a', 'len(w)'])})`, call('decimals', 1) || 'd']), wholes: () => pick(['w', 'w', `wholes(${pick(['3', 'b'])})`]) })[ret]();
    const body = (d, loop) => {
      const was = [W, F, fixed];
      const out = Array.from({ length: 1 + rnd(3) }, () => stmt(d, loop)).join('\n');
      [W, F, fixed] = was;
      return `jb\n${out}\nbj`;
    };
    const stmt = (d, loop) => pick([
      () => { const n = `v${++id}`, s = `allin ${n}: whole = ${whole(2)}`; W = [...W, n]; return s; },
      () => { const n = `v${++id}`, s = `allin ${n}${pick(['', ': decimal'])} = ${dec(2)}`; F = [...F, n]; return s; },
      () => `rotate ${pick(W)} ${pick(['=', '+=', '-=', '*=', '/=', '%='])} ${whole(1)}`, () => `rotate ${pick(F)} ${pick(['=', '+=', '-=', '*=', '/='])} ${pick([dec(1), whole(1)])}`,
      () => `rotate d[${at()}] ${pick(['=', '+=', '*=', '/='])} ${pick([dec(1), whole(1)])}`, () => `rotate w[${at()}] = ${whole(1)}`, () => `rotate d[${at()}] = ${dec(2)}`,
      () => (d ? `ape ${bool(1)} ${body(d - 1, loop)}${rnd(2) ? ` fade ${body(d - 1, loop)}` : ''}` : `rotate x = ${dec(1)}`),
      () => { if (!d) return `rotate a = ${whole(1)}`; const n = `v${++id}`, over = pick(counts), was = [W, fixed]; fixed = [...fixed, n]; if (!rnd(4)) W = [...W, n]; const s = `airdrop ${n} in ${over} ${body(d - 1, true)}`; [W, fixed] = was; return s; },
      () => { if (!d) return `rotate y = ${dec(1)}`; const n = `v${++id}`, was = F; F = [...F, n]; const s = `airdrop ${n} in d ${body(d - 1, true)}`; F = was; return s; },
      () => (d ? `hodl ${bool(1)} ${body(d - 1, true)}` : `rotate b = ${whole(1)}`),
      () => (loop ? pick(['paperhands', 'btfd']) : `rotate x += ${dec(1)}`), () => (rnd(3) ? `rotate a -= 1` : `cashout ${value()}`),
    ])();
    const lines = Array.from({ length: 2 + rnd(5) }, () => stmt(3, false)).join('\n');
    const code = `jb ${name}(a: whole, b: whole, x: decimal, y: decimal, w: wholes, d: decimals): ${ret}\n${lines}\ncashout ${value()}\nbj\n`;
    calls.push({ name, ret });
    return code;
  };
  return { code: func('one') + func('two'), calls };
}
const whole = () => pick([0, 1, 2, 3, 3, 4, 2, 7, -1, -5, 1000, SAFE, -SAFE, 3037000500, 4294967296, 2 ** 31]);
const dec = () => pick([0.5, 1, 2, -3.25, 0, 1e300, 1e-300, 0.1, 1e155]);

const count = Number(process.argv[2]) || 3000, every = Number(process.argv[4]) || 20;
let ran = 0, errors = 0, bad = 0, limits = 0, viaCs = 0;
const why = {};
for (let i = 0; i < count && bad < 3; i++) {
  const { code, calls } = program();
  let ir;
  try { ir = lower(code); } catch (e) { why[e.message.slice(0, 60)] = (why[e.message.slice(0, 60)] || 0) + 1; continue; }
  for (const [, m] of ir.skipped) { const k = m.replace(/ \(line.*/, ''); why[k] = (why[k] || 0) + 1; }
  if (!ir.funcs.length) continue;
  const kinds = [['wasm', load(toWasm(ir), ir)]];
  if (i % every === 0) { kinds.push(['C', load(viaC(ir), ir)]); viaCs++; }
  for (const { name } of calls) {
    if (!ir.funcs.some((f) => f.name === name)) continue;
    for (let k = 0; k < 6; k++) {
      const args = [whole(), whole(), dec(), dec(), new Int32Array([4, -1, 7].slice(rnd(3))), new Float64Array([1, 0.5, 9, 2, -3].slice(rnd(4)))];
      let got = {};
      const boxed = ([a, b, x, y, w, d]) => [a, b, x, y, w.slice(), d.slice()];
      const fresh = boxed(args), natives = { arg: [1, ([n]) => fresh[n]], out: [1, ([v]) => { got.value = v; return null; }] };
      const r = start(`${code}\nout(${name}(arg(0), arg(1), num(arg(2)), num(arg(3)), arg(4), arg(5)))`, { compiler, natives, liquidity: 30000, seed: 1 });
      if (r.error) got = { error: r.error, trail: r.trail.map((t) => [t.name, t.line]) };
      else if (got.value !== null && typeof got.value === 'object' && 'v' in got.value) got.value = got.value.v;
      const tidy = (g) => JSON.stringify(g.error ? [g.error, g.trail.map(([n, l], j) => [n, j === g.trail.length - 1 ? 0 : l])] : [typeof g.value === 'object' ? [g.value.constructor.name, ...g.value].map((v) => (Object.is(v, -0) ? '-0' : v)) : Object.is(g.value, -0) ? '-0' : g.value]);
      for (const [kind, f] of kinds) {
        const h = f(name, args, 30000 - 12);
        if (/liquidity|overleveraged/.test((h.error || '') + (got.error || ''))) { limits++; continue; }
        ran++;
        if (h.error) errors++;
        if (tidy(h) !== tidy(got)) { if (bad++ < 3) console.log(`DIFFERENT (${kind})\n${code}\n${name}(${args.map(String).join(' | ')})\njs   ${tidy(got)}\n${kind} ${tidy(h)}\n`); }
      }
    }
  }
}
console.log(`${ran} calls compared (${viaCs} programs also through C), ${errors} of them errors, ${limits} skipped for hitting a limit, ${bad} different`);
console.log('not translated:', why);
process.exitCode = bad ? 1 : 0;
