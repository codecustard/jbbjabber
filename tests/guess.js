// Programs without hints. The compiler works out types from how things are used, and must
// give what the interpreter gives, errors included. It's compared with and without the fast lane.
// node tests/guess.js 20000    for more of them
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js');

const MODULE = 'launch allin SIZE = 4\nlaunch allin total = 0\nlaunch jb bump(n) rotate total += n; cashout total bj\nlaunch jb area(w, h = SIZE) cashout w * h bj\nlaunch jb sum(xs) allin t = 0; airdrop i in len(xs) jb rotate t += xs[i] bj; cashout t bj';

function program(rnd) {
  const pick = (xs) => xs[rnd(xs.length)];
  let id = 0;
  const NUMBER = () => pick(['0', '1', '2', '3', '7', '-1', '-4', '0.5', '2.0', '-0.0', '1.25', '100', '4294967296', '3037000500', '9007199254740991', '9007199254740993', '-9007199254740991']);
  const ODD = () => pick(['"a"', 'rekt', 'bullish', '[1, 2]', '1e', 'half']).replace('1e', '"12"');
  // Each function gets one of a few habits, so types often work out and sometimes don't.
  const funcs = [], tops = ['A', 'B', 'C', 'F', 'W', 'D'];
  const expr = (d, vars) => (d <= 0 ? (rnd(25) ? pick([() => pick(vars), () => pick(vars), NUMBER])() : ODD()) : pick([
    () => `(${expr(d - 1, vars)} ${pick(['&', '|', '^', '<<', '>>'])} ${pick([expr(d - 1, vars), '1', '7', '33'])})`, () => `~${expr(d - 1, vars)}`, () => `(${expr(d - 1, vars)} ${pick(['+', '-', '*', '*', '/', '//', '%'])} ${expr(d - 1, vars)})`, () => `(${expr(d - 1, vars)} ${pick(['+', '-', '*'])} ${expr(0, vars)})`,
    () => `-${expr(0, vars)}`, () => `${pick(['floor', 'round', 'abs', 'sqrt', 'str'])}(${expr(d - 1, vars)})`, () => `${pick(['min', 'max'])}(${expr(d - 1, vars)}, ${expr(0, vars)})`,
    () => `${pick(['W', 'D'])}[${place(vars)}]`, () => `len(${pick(['W', 'D', '"abc"'])})`, () => call(d, vars), () => call(d, vars), () => expr(0, vars),
    () => pick(['m.area(' + expr(0, vars) + ')', 'm.bump(' + expr(0, vars) + ')', 'm.SIZE', 'm.total', 'm.sum(W)', 'm.sum(D)'])])());
  const place = (vars) => pick([() => pick(['0', '1', '2', '3']), () => `${pick(vars)} % 4`, () => pick(vars), () => `${pick(vars)} * 2 + ${pick(vars)}`, () => `abs(${pick(vars)}) % 4`, () => `floor(${pick(vars)})`])();
  const call = (d, vars) => { const f = pick(funcs); return f ? `${f.name}(${Array.from({ length: f.n - (f.def ? rnd(2) : 0) }, () => expr(rnd(2), vars)).join(', ')})` : NUMBER(); };
  const cond = (vars) => pick([() => `${expr(1, vars)} ${pick(['<', '<=', '>', '>=', '==', '!='])} ${expr(rnd(2), vars)}`, () => `${expr(0, vars)} < 5 and ${expr(0, vars)} != 2`, () => `not (${expr(0, vars)} == ${expr(0, vars)})`])();
  const block = (d, vars, loop, inside) => {
    let own = [...vars];
    const mine = new Set(); // loop counters stay as they are, or loops might never end
    const change = () => pick(own.filter((v) => !/^i/.test(v)));
    return Array.from({ length: 1 + rnd(3) }, () => pick([
      () => { const n = pick(['x', 'y', 'v']) + ++id, s = `allin ${n} = ${expr(1 + rnd(2), own)}`; own = [...own, n, n]; mine.add(n); return s; },
      () => `rotate ${change()} ${pick(['=', '+=', '-=', '*=', '/=', '//=', '%=', '&=', '|=', '^=', '<<=', '>>='])} ${expr(rnd(2), own)}`, () => `rotate ${change()} ${pick(['+=', '*='])} ${expr(0, own)}`,
      () => `rotate ${pick(['W', 'D'])}[${place(own)}] ${pick(['=', '+=', '*='])} ${expr(1, own)}`,
      () => (d ? `ape ${cond(own)} jb\n${block(d - 1, own, loop, inside)}\nbj${rnd(2) ? ` fade jb\n${block(d - 1, own, loop, inside)}\nbj` : ''}` : `shill ${expr(1, own)}`),
      () => { if (!d) return `shill ${expr(0, own)}`; const n = `i${++id}`; return `airdrop ${n} in ${pick(['3', '4', '2', 'W', 'D', 'len(W)', expr(0, own)])} jb\n${block(d - 1, [...own, n, n], true, inside)}\nbj`; },
      () => { if (!d) return `shill ${expr(0, own)}`; const n = `i${++id}`; return `allin ${n} = 0\nhodl ${n} < ${pick(['3', '5'])} jb\nrotate ${n} += 1\n${block(d - 1, [...own, n], true, inside)}\nbj`; },
      () => `shill ${expr(2, own)}`,
      () => (loop && !rnd(3) ? pick(['paperhands', 'btfd']) : inside && !rnd(3) ? pick([`cashout ${expr(1, own)}`, 'cashout']) : `shill ${cond(own)}`),
      () => { const n = `g${++id}`; return `jb ${n}(q) ${pick([`rotate ${change()} = q; `, ''])}cashout ${expr(1, [...own, 'q'])} bj; shill ${pick([`${n}(${expr(0, own)})`, `map([1, 2.5], ${n})`])}`; },
    ])()).join('\n');
  };
  let code = `fork "mod" as m\nallin A = ${NUMBER()}\nallin B = ${NUMBER()}\nallin C = ${pick([NUMBER(), NUMBER(), ODD()])}\nallin F = 0.5\nallin W = wholes([3, 1, 4, 1])\nallin D = decimals([0.5, 2, -1.5, 8])\njb half(n) cashout n / 2 bj\n`;
  const count = 1 + rnd(3);
  for (let i = 0; i < count; i++) {
    const name = `f${i}`, n = 1 + rnd(3), ps = ['a', 'b', 'c'].slice(0, n), def = n > 1 && !rnd(3), self = { name, n, def };
    if (!rnd(6)) funcs.push(self); // it can call itself
    code += `jb ${name}(${ps.map((p, k) => (def && k === n - 1 ? `${p} = ${pick([NUMBER(), 'A', ps[0]])}` : p)).join(', ')})\n${block(2, [...ps, ...ps, ...tops.slice(0, 4)], false, true)}\n${rnd(5) ? `cashout ${expr(1, [...ps, ...tops.slice(0, 4)])}` : ''}\nbj\n`;
    if (!funcs.includes(self)) funcs.push(self);
  }
  const nice = !rnd(3); // now and then every call is given the same sort of thing
  for (let i = 0; i < 4; i++) {
    const f = pick(funcs), arg = () => (nice ? String(rnd(20)) : rnd(8) ? NUMBER() : ODD());
    code += `degen jb shill ${f.name}(${Array.from({ length: f.n }, arg).join(', ')}) bj cooked e jb shill e bj\n`;
  }
  if (!rnd(4)) code += `degen jb shill map([1, 2.5, "x"], ${pick(funcs).name}) bj cooked e jb shill e bj\n`;
  if (!rnd(6)) code += `allin other = ${pick(funcs).name}\ndegen jb shill other(1${', 2'.repeat(funcs[0].n - 1)}) bj cooked e jb shill e bj\n`;
  return `${code}rotate A = ${expr(1, tops.slice(0, 4))}\nshill [A, B, C, F, W, D, m.total]\n${block(1, tops.slice(0, 4), false, false)}`;
}
// Loops over numbers and packed lists, which is what the fast lane takes. Numbers often
// outgrow what it can hold halfway, so it has to give up and leave no trace.
function numbers(rnd) {
  const pick = (xs) => xs[rnd(xs.length)];
  let id = 0;
  const big = () => pick(['1', '2', '3', '5', '7', '1000', '65537', '94906267', '3037000500', '4503599627370496', '9007199254740991']);
  const kinds = ['a', 'b', 'x', 'xs', 'ds'], first = [];
  const whole = (vars, d) => (d <= 0 ? pick([...vars, ...vars, big(), 'K']) : pick([() => `(${whole(vars, d - 1)} ${pick(['&', '|', '^', '<<', '>>'])} ${pick([whole(vars, d - 1), '1', '5', '255', '40'])})`, () => `~${whole(vars, d - 1)}`, () => `(${whole(vars, d - 1)} ${pick(['+', '-', '*', '*', '//', '%'])} ${whole(vars, d - 1)})`, () => `xs[${pick(['0', '1', '2', 'i', '3'])}]`, () => whole(vars, 0), () => `abs(${whole(vars, d - 1)})`,
    () => `${pick(['min', 'max'])}(${whole(vars, 0)}, ${whole(vars, 0)})`, () => 'len(ds)', () => (first.length ? `${pick(first)}(${whole(vars, 0)}, ${whole(vars, 0)}, x, xs, ds)` : whole(vars, 0))])());
  const dec = (vars, d) => (d <= 0 ? pick(['x', 'x', 'G', '0.5', '1.5', '100000000000000000000.0']) : pick([() => `(${dec(vars, d - 1)} ${pick(['+', '-', '*', '/', '%'])} ${pick([dec, whole])(vars, d - 1)})`, () => `ds[${pick(['0', '1', '2', 'i', '4'])}]`, () => `(${whole(vars, d - 1)} / ${whole(vars, 0)})`, () => `sqrt(${dec(vars, d - 1)})`, () => dec(vars, 0)])());
  const func = (name, ret) => {
    const vars = ['a', 'b', 'i', 'n'], out = [];
    for (let k = 1 + rnd(3); k > 0; k--) out.push(pick([
      () => `rotate n ${pick(['=', '+=', '*=', '-='])} ${whole(vars, 2)}`, () => `rotate a ${pick(['+=', '*=', '-='])} ${whole(vars, 1)}`, () => `rotate y ${pick(['+=', '*=', '-=', '='])} ${dec(vars, 2)}`,
      () => { const v = `v${++id}`, line = `allin ${v} = ${whole(vars, 2)}`; vars.push(v); return line; }, () => `ape ${whole(vars, 1)} ${pick(['<', '>', '==', '!='])} ${pick([whole, dec])(vars, 1)} jb rotate n ${pick(['+=', '*='])} ${whole(vars, 1)} bj`,
      () => `rotate out[${pick(['i', '0', 'i * 2', 'a % 5'])}] ${pick(['=', '+='])} ${pick([whole, dec])(vars, 1)}`, () => (rnd(4) ? `rotate n += 1` : `rotate ${pick(['xs', 'ds'])}[${pick(['0', 'i'])}] = ${whole(vars, 1)}`),
      () => `airdrop j in ${pick(['2', '3', 'b'])} jb rotate n ${pick(['+=', '*='])} ${whole([...vars, 'j'], 1)} bj`,
    ])());
    return `jb ${name}(a, b, x, xs, ds)\nallin n = ${pick(['0', '1', 'a'])}\nallin y = ${pick(['0.0', 'x', '0.5'])}\nallin out = decimals(5)\nairdrop i in ${pick(['3', 'b', '5', 'len(xs)'])} jb\n${out.join('\n')}\nbj\ncashout ${ret}\nbj`;
  };
  let code = `allin K = ${big()}\nallin G = ${pick(['0.5', '-2.0', '1.5'])}\n${rnd(3) ? '' : `rotate K = ${pick(['K + 1', '"no"', '2.5', '9007199254740993'])}\n`}`;
  for (let k = 0; k <= rnd(3); k++) { code += `${func(`f${k}`, pick(['n', 'n', 'a', 'n + out[0]', 'y', 'out[2]', 'out']))}\n`; if (rnd(2)) first.push(`f${k}`); }
  const call = (k) => `f${k}(${big()}, ${pick(['0', '1', '2', '3', '4'])}, ${pick(['0.5', '2.0', '1.5', '-1.0'])}, ${pick(['XS', 'XS', 'wholes([9, 8, 7, 6])'])}, ${pick(['DS', 'DS', 'decimals([1, 2])'])})`;
  code += 'allin XS = wholes([3, 1, 4, 1])\nallin DS = decimals([0.5, 2, -1.5, 8])\n';
  for (let i = 0; i < 6; i++) code += `degen jb shill ${call(0)} bj cooked e jb shill e bj\n`;
  return `${code}shill [XS, DS, K]\n${call(0)}`;
}

// Each of these goes wrong if one particular rule is left out.
const TRAPS = [
  'jb f() jb g(q = 2.0) cashout q + 1 bj; cashout [g(), g(1), g(0.5)] bj\nshill f()', 'allin c = 0\njb f() rotate c += 1; cashout c bj\njb g(k) allin r = k + f(); cashout r * (f() + k) bj\nshill [g(1), c, g(2), c]',
  'jb g(n) airdrop i in 1 jb bj; cashout n * n bj\njb f(n: whole): whole allin s: whole = 0; airdrop i in 2 jb rotate s = g(n) bj; cashout s bj\nshill f(5)\nshill f(94906267)',
  'jb f(x: decimal): decimal allin s = 3; airdrop i in 40 jb rotate s = s * 3 bj; cashout s * x bj\nshill f(1.0)', 'jb f(x: decimal): decimal allin s = 3; airdrop i in 40 jb rotate s *= 3 bj; cashout s * x bj\nshill f(1.0)',
  'jb f(a, b = 0.5) cashout a + b bj\nshill [f(1), f(1, 2), f(2, 3)]', 'jb f(a = 2.0) cashout a * 3 bj\nshill [f(), f(1.5), map([1, 2.5], f)]', 'jb f(a = 2.0) cashout a bj\nallin g = f\nshill [g(), g(1), f(4.0)]',
  'jb f(a) ape a > 1 jb cashout 2.0 bj bj\nshill f(2)\nshill f(1)', 'jb f(a) ape a > 1 jb cashout 2 bj bj\nshill f(1)\nshill f(1) + 1', 'jb f(a) ape a > 1 jb cashout 2.0 bj; cashout bj\nshill [f(1), f(2)]',
  'allin a = 94906267\nallin b = a * a\nshill b * b\nshill [b * b % 1000, b * b // 7, b * b / 7, (b * b) * 0.5]', 'jb f(n) cashout n * n * n * n bj\nshill [f(10), f(94906267), f(-3037000500)]',
  'shill floor(1e0 + 1) ', 'allin x = 100000000000000000000.5 * 10.0\nshill floor(x) + 1\nshill [floor(x) % 7, round(x) == x, floor(x) == floor(x), floor(-0.5), round(-0.4)]',
  'allin n = 1\njb f() rotate n = n + 1; cashout n bj\nshill n + f()\nshill n * (f() + n)\nshill (n + 1) * f()\nallin m = 5\nshill m - f() * m', 'jb go(n) allin k = n; allin up = jb () rotate k = k * 10; cashout k bj; cashout k + up() bj\nshill go(3)',
  'allin big = 4611686018427387904 * 2\nallin d = 9223372036854775808.0\nshill [big == d, d == big, big < d, big != d, big >= d, big / 2.0, big - 0.5]', 'jb f(a, b) cashout [a == b, a < b, a - b] bj\nshill f(9007199254740991, 1.5)\nshill f(9007199254740993, 9007199254740992.0)',
  'allin a = decimals([1, 2, 3])\nallin n = 1\nairdrop i in 5 jb rotate n = n * 3037000500 bj\ndegen jb shill a[n] bj cooked e jb shill e bj\ndegen jb rotate a[n] = 1 bj cooked e jb shill e bj\nrotate a[0] = n\nrotate a[1] += n\nshill a',
  'allin w = wholes(3)\nallin n = 65536\nrotate n = n * n * n * n\ndegen jb rotate w[1] = n bj cooked e jb shill e bj\ndegen jb rotate w[1] += n bj cooked e jb shill e bj\nrotate n = n % 7\nrotate w[1] += n\nshill w',
  'jb f(a, n)\n  allin s = 0.0\n  airdrop i in n jb airdrop k in n jb rotate s += a[i * n + k] bj bj\n  cashout s\nbj\nallin a = decimals([1, 2, 3, 4])\nshill f(a, 2)\ndegen jb shill f(a, 3) bj cooked e jb shill e bj\ndegen jb shill f(a, 9007199254740993) bj cooked e jb shill e bj',
  'jb f(n) allin s = 0; airdrop i in n jb rotate s = s * 31 + i * 7919 bj; cashout s bj\nshill [f(3), f(10), f(20), f(11), f(12), f(30), f(3)]', 'jb g(n) airdrop i in 1 jb bj; cashout n * n bj\njb f(n) allin s = 0; airdrop i in 3 jb rotate s = g(n + i) bj; cashout s bj\nshill [f(3), f(94906267), f(5), f(3037000500), f(4503599627370496)]',
  'jb f(w, n) airdrop i in n jb rotate w[i] = i * i * 3037000500 bj; cashout 0 bj\nallin w = decimals(4)\nshill f(w, 4); shill w\njb h(w, n) allin s = 1; airdrop i in n jb rotate w[i] += 1; rotate s *= 3037000500 bj; cashout s bj\nshill h(w, 4); shill w; shill h(w, 2); shill w',
  'allin K = 9007199254740993\njb f(n) allin s = 0; airdrop i in n jb rotate s += K bj; cashout s bj\nshill f(3)\nrotate K = 2\nshill f(3)', 'jb f(k, n) allin s = 0; airdrop i in n jb rotate s += k - 9007199254740990 bj; cashout s bj\nshill [f(1, 2), f(9007199254740993, 2), f(9007199254740993 * 3, 2)]',
  'jb f(n) allin s = 0; airdrop i in n jb rotate s += 10 // (3 - i) bj; cashout s bj\nshill f(3)\ndegen jb shill f(5) bj cooked e jb shill e bj\nf(4)', 'jb f(n) allin s = 0; airdrop i in n jb rotate s += i bj; cashout s bj\nshill f(5)\nshill f(100000)\nshill 1', 'jb f(n) airdrop i in n jb allin z = 1 / (2 - i) bj; cashout 1 bj\nshill f(2)\ndegen jb shill f(100000) bj cooked e jb shill e bj',
  'jb f(n) ape n < 2 jb cashout n bj; cashout f(n - 1) + f(n - 2) bj\nshill [f(10), f(12)]', 'jb f(n) cashout f(n + 1) bj\ndegen jb f(0) bj cooked e jb shill e bj', 'jb even(n) ape n == 0 jb cashout bullish bj; cashout odd(n - 1) bj\njb odd(n) ape n == 0 jb cashout bearish bj; cashout even(n - 1) bj\nshill [even(10), odd(7), even(3)]',
  'fork "mod" as m\nshill [m.area(3), m.area(1.5, 2), m.bump(2), m.bump(0.5), m.total]\nallin f = m.area\nshill f("a" == "a", 1)', 'fork "mod" as m\nallin all = m\nshill all.area(2.5)\nshill m.area(2)', 'fork "mod"\nshill [area(3), sum([1, 2.5]), sum(wholes([1, 2])), bump(9007199254740991), bump(9007199254740991)]',
  'mint P(x: decimal, n: whole)\nallin p = P(1, 2)\nallin k = 3037000500\nrotate k = k * k\nrotate p.x = k\nshill p\nrotate p.x += k\nshill p\ndegen jb rotate p.n = k bj cooked e jb shill e bj\ndegen jb rotate p.n += k bj cooked e jb shill e bj\nshill P(k, 1)', 'jb f(x: decimal, y) cashout x * y bj\nallin k = 3037000500 * 3037000500 * 4\nshill [f(k, 2), f(1, k), f(0.5, 0.5)]\ndegen jb f("a", 1) bj cooked e jb shill e bj',
  'jb f(x: decimal, y) cashout [x, y] bj\nairdrop v in [1, 9007199254740993, 2.5, "a"] jb degen jb shill f(v, 2.0); shill f(v, 0.5) bj cooked e jb shill e bj bj', 'allin x = 1\ndegen jb rotate x = x + 0.5 bj cooked e jb bj\nshill x\nallin y = 2.0\nshill [y, y * 1, y == 2, -y, "" + y]', 'airdrop v in decimals([1, 2.5]) jb shill v; shill v * 2 bj\nairdrop v in wholes([1, 2]) jb shill v / 2; shill v * 9007199254740991 bj',
];
const LIMIT = /liquidity|overleveraged/;

function check(n = 400, seed = 1) {
  let s = seed, all = 0, clean = 0;
  const failed = [], rnd = (k) => { s = (s * 16807) % 2147483647; return s % k; };
  let liquidity;
  const run = (code, how, fast) => { const r = jbbj.start(code, { modules: { mod: MODULE }, compiler: how, fast, liquidity, seed: 1 }); return { ...r, text: JSON.stringify([r.output, r.error, r.trail]) }; };
  // The traps, each with plenty of steps and with few, then the random ones.
  const codes = [...TRAPS.map((t) => [t, 200000]), ...TRAPS.map((t) => [t, 700]), ...TRAPS.map((t) => [t, 90]), ...Array.from({ length: n }, (_, i) => [(rnd(2) ? (c) => c : (c) => c.replaceAll('wholes', 'bytes'))((i % 2 ? program : numbers)(rnd)), 20000])];
  for (const [i, [code, steps]] of codes.entries()) {
    liquidity = steps;
    let want, js, fast;
    try { [want, js, fast] = [run(code, null), run(code, compiler, false), run(code, compiler, true)]; } catch (e) { failed.push(`guess: program ${i} from seed ${seed} CRASHED ${e.stack}\n${code}`); continue; }
    // The two ways of compiling agree on everything, steps included. The interpreter counts steps its own way.
    const limited = LIMIT.test(want.text + js.text);
    if (js.text !== fast.text || js.steps !== fast.steps && !LIMIT.test(js.error)) failed.push(`guess: program ${i} from seed ${seed}\n${code}\n  js   ${js.text} ${js.steps}\n  fast ${fast.text} ${fast.steps}`);
    else if (!limited && want.text !== js.text) failed.push(`guess: program ${i} from seed ${seed}\n${code}\n  interpreter ${want.text}\n  compiler    ${js.text}`);
    else { all++; if (!limited && !want.error) clean++; }
  }
  return { passed: failed.length ? 0 : 1, failed: failed.slice(0, 3), bad: failed.length, all, clean };
}
module.exports = { check, program, numbers, TRAPS, MODULE };
if (require.main === module) { const r = check(Number(process.argv[2]) || 400, Number(process.argv[3]) || 1); console.log(`${r.all} the same, ${r.clean} of them ran to the end, ${r.bad} different`); if (r.bad) { console.log(r.failed.join('\n\n')); process.exitCode = 1; } }
