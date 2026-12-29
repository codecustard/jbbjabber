// Awkward cases, each run as JavaScript, as WebAssembly and through C. The answers
// were worked out by the interpreter. node native/test.js
const { start, decimal } = require('../js/jbbj.js');
const { lower, viaC, toWasm, load } = require('./run.js');
const S = 9007199254740991, w = [5, 6, 7];
const W = (body, more = '') => `jb f(w: wholes, n: whole${more}): whole ${body} cashout 0 bj`;
const CASES = [
  // Positions too big to be exact, that a minus or a zero could bring back.
  [W('allin s: whole = 0; airdrop i in n jb ape i > 1 jb cashout s bj; rotate s += w[(i + n) - 9007199254740991] bj;'), w, S],
  [W('airdrop k in 2 jb airdrop i in n jb rotate i = i - 9007199254740991; ape k > 0 jb cashout w[i + (n + k)] + 0 * n bj bj bj;'), w, S],
  [W('airdrop k in 2 jb airdrop i in n jb rotate i = i - 9007199254740991; ape k > 0 jb cashout w[(n + k) + i] + 0 * n bj; paperhands bj bj;'), w, S],
  [W('airdrop k in 1 jb airdrop i in n jb ape i > 1 jb cashout w[(i * n) * k] + n bj bj bj;'), w, S],
  [W('airdrop k in 1 jb airdrop i in n jb ape i > 0 jb cashout w[(i + n) * k] + 0 * n bj bj bj;'), w, S],
  // Positions that would wrap round 64 bits and land inside the list.
  [W('airdrop i in n jb ape i == 4096 jb cashout w[i * n] + 0 * n bj bj;'), w, 2 ** 52],
  [W('airdrop i in n jb airdrop j in n jb ape j < 4 jb btfd bj; ape i > 0 jb rotate w[i * n * 4 + j * n] = 1 bj; paperhands bj bj;'), w, 2 ** 40],
  [`jb g(w: wholes, n: whole, m: whole): whole airdrop a in n jb airdrop b in m jb cashout w[n * m] + 0 * n bj bj; cashout 0 bj`, w, 2 ** 32, 2 ** 32],
  [W('airdrop i in 3 jb rotate w[i * n] = i bj;'), w, -1],
  // Which error comes first.
  ['jb m(n: whole): wholes cashout wholes(n) bj\njb f(n: whole): whole cashout m(n)[1 / (n - n)] + n bj', -1],
  ['jb f(d: decimals, x: decimal): decimal cashout x * x + d[9] bj', [1.5], 1e300],
  ['jb f(d: decimals, x: decimal): decimal cashout d[9] + x * x bj', [1.5], 1e300],
  ['jb f(x: decimal, y: decimal): decimal cashout x * x * y + 1 bj', 1e300, 0],
  ['jb f(x: decimal, y: decimal): decimal cashout x * x - x * x bj', 1e300, 0],
  ['jb f(x: decimal): decimal cashout 1 / (x * x) bj', 1e300],
  ['jb f(x: decimal): decimal cashout (x * x\n * x) bj', 1e300],
  ['jb f(x: decimal): decimal cashout (1.0 +\n x * x) bj', 1e300], ['jb f(x: decimal): decimal cashout (1.0\n + x * x) bj', 1e300],
  ['jb f(x: decimal, y: decimal): decimal cashout (x * x) / y bj', 1e300, 0],
  ['jb f(x: decimal, y: decimal): bool cashout x * x > y bj', 1e300, 0],
  // Limits, loops that leave early, and paths to an error.
  ['jb f(n: whole): whole airdrop i in n jb paperhands bj; airdrop i in n jb cashout 7 bj; cashout 0 bj', S],
  ['jb f(n: whole): whole allin t: whole = 0; airdrop i in n jb rotate t += 1 bj; cashout t bj', S],
  ['jb f(n: whole): whole allin t: whole = 0; airdrop i in n jb rotate t += 1 bj; cashout t bj', -S],
  ['jb f(n: whole): whole hodl n > 0 jb bj; cashout 0 bj', 1],
  ['jb f(n: whole): whole allin t: whole = 0; airdrop i in n jb airdrop j in n jb ape j > i jb paperhands bj; ape j == 1 jb btfd bj; rotate t += 1 bj bj; cashout t bj', 6],
  ['jb a(x: whole): whole cashout 1 / x bj\njb b(x: whole): whole\n cashout a(x) + 1 bj\njb c(x: whole): whole\n cashout b(x - 1) bj', 1],
  ['jb f(n: whole): whole cashout f(n + 1) bj', 0],
  ['jb f(n: whole): whole ape n > 5 jb cashout 1 bj bj', 9], ['jb f(n: whole): whole cashout n * n bj', 94906267], ['jb f(n: whole): whole cashout n * n bj', 94906265],
  ['jb f(w: wholes, n: whole): wholes rotate w[0] = n; cashout w bj', w, 2 ** 31], ['jb f(n: whole): decimals cashout decimals(n) bj', 16777217], ['jb f(n: whole): whole cashout -n / 2 + -n % 3 bj', 7],
];
let bad = 0, passed = 0;
for (const [code, ...args] of CASES) {
  const ir = lower(code), name = ir.funcs.length && ir.funcs.at(-1).name;
  if (ir.skipped.length) { bad++; console.log('NOT TRANSLATED', code, ir.skipped); continue; }
  const list = (a) => (ir.funcs.at(-1).locals[args.indexOf(a)] === 'w' ? Int32Array : Float64Array).from(a);
  const given = args.map((a) => (Array.isArray(a) ? list(a) : a)), decimals = args.map((a, i) => (ir.funcs.at(-1).locals[i] === 'f' ? decimal(a) : given[i]));
  let value;
  const r = start(`${code}\nout(${name}(${args.map((_, i) => `arg(${i})`).join(', ')}))`, { liquidity: 1e6, natives: { arg: [1, ([i]) => (args[i].length ? list(args[i]) : decimals[i])], out: [1, ([v]) => { value = v && v.v !== undefined ? v.v : v; return null; }] } });
  const show = (v, error, trail) => JSON.stringify(error ? [error.replace(/ needs to cashout.*got rekt/, ''), /overlev/.test(error) ? 0 : trail.map((t) => t[0])] : [typeof v === 'object' ? [...v] : v]);
  const want = show(value, r.error && r.error.replace(/rugged: \w+ needs to cashout.*got rekt/, 'rugged: rekt cashed out'), r.trail.map((t) => [t.name]));
  for (const [kind, bytes] of [['wasm', toWasm(ir)], ['C', viaC(ir)]]) {
    const g = load(bytes, ir)(name, args.map((a) => (Array.isArray(a) ? list(a) : a)));
    const got = show(g.value, g.error, g.trail);
    if (got === want) passed++; else { bad++; console.log(`DIFFERENT ${kind}\n${code}\n  ${args}\n  want ${want}\n  got  ${got}`); }
  }
}
console.log(`${passed} passed, ${bad} failed`);
process.exitCode = bad ? 1 : 0;
