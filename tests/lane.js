// The fast lane (js/wasm.js): number functions that run as WebAssembly. Each program runs
// three ways, in the interpreter, as plain JavaScript, and with the fast lane on, and
// all three have to give the same answers, errors and paths. The two compiled ways
// also have to count the same steps, so they hit a limit at the same place.
//
// node tests/lane.js                 the cases below
// node tests/lane.js [count] [seed]  and that many random programs
const { start, decimal } = require('../js/jbbj.js'), compiler = require('../js/compile.js'), wasm = require('../js/wasm.js');
const S = 9007199254740991, w = [5, 6, 7];
const W = (body, more = '') => `jb f(w: wholes, n: whole${more}): whole ${body} cashout 0 bj`;
const LOOP = 'airdrop z in 1 jb bj; '; // functions without a loop stay in JavaScript

// Each is code, then the arguments for f. A list is wholes if the code says so.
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
  [`jb f(w: wholes, n: whole, m: whole): whole airdrop a in n jb airdrop b in m jb cashout w[n * m] + 0 * n bj bj; cashout 0 bj`, w, 2 ** 32, 2 ** 32],
  [W('airdrop i in 3 jb rotate w[i * n] = i bj;'), w, -1],
  // Which error comes first.
  ['jb m(n: whole): wholes cashout wholes(n) bj\njb f(n: whole): whole cashout m(n)[1 // (n - n)] + n bj', -1],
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
  ['jb a(x: whole): whole cashout 1 // x bj\njb b(x: whole): whole\n cashout a(x) + 1 bj\njb f(x: whole): whole\n cashout b(x - 1) bj', 1],
  ['jb f(n: whole): whole cashout f(n + 1) bj', 0],
  ['jb f(n: whole): whole ape n > 5 jb cashout 1 bj bj', 9], ['jb f(n: whole): whole cashout n * n bj', 94906267], ['jb f(n: whole): whole cashout n * n bj', 94906265],
  ['jb f(w: wholes, n: whole): wholes rotate w[0] = n; cashout w bj', w, 2 ** 31], ['jb f(n: whole): decimals cashout decimals(n) bj', 16777217], ['jb f(n: whole): whole cashout -n // 2 + -n % 3 bj', 7],
  // Names from outside, before and after they're made or changed.
  ['allin G: decimals = decimals([1, 2.5])\nallin K = 3\nallin H = -0.5\njb f(n: whole): decimal allin s = 0.0; airdrop i in n jb rotate G[i] += H * K; rotate s += G[i] bj; cashout s bj', 2],
  ['allin T: whole = 1\njb f(n: whole): whole airdrop i in 1 jb bj; cashout T + n bj\nshill f(1); rotate T = 5; shill f(1)', 1],
  ['jb f(n: whole): whole airdrop i in 1 jb bj; cashout K + n bj\ndegen jb f(1) bj cooked e jb shill e bj\nallin K = 2', 1],
  ['jb g(n: whole): whole airdrop i in 1 jb bj; cashout h(n) bj\njb f(n: whole): whole cashout g(n) bj\ndegen jb f(1) bj cooked e jb shill e bj\njb h(n: whole): whole cashout n * 2 bj', 1],
  ['allin K = 2\njb f(n: whole): whole airdrop i in 1 jb bj; cashout K + n bj\njb up() rotate K += 1 bj\nup()', 1], ['allin K = 2\njb f(n: whole): whole airdrop i in 1 jb bj; cashout K + n bj\njb up() rotate K = 5 bj\nup()', 1],
  ['jb f(x: decimal, y: decimal): decimal airdrop i in 1 jb bj; cashout x % y bj', -4, 2],
  ['fork "m"\njb f(n: whole): whole airdrop i in 1 jb bj; cashout half(n) + BIG bj', 7], ['fork "m" as m\njb f(n: whole): whole airdrop i in 1 jb bj; cashout m.half(n) + m.BIG bj', 0],
  // Handing back nothing, or the very same list, and lists made on the way.
  ['jb f(d: decimals) airdrop i in len(d) jb rotate d[i] *= 2 bj bj\nallin q = decimals([1, 2]); shill f(q); shill q', [1.5]],
  ['jb f(d: decimals, n: whole): decimals airdrop i in 1 jb bj; ape n > 0 jb cashout d bj; cashout decimals(2) bj\nallin q = decimals([1, 2]); shill same(q, f(q, 1)); shill same(q, f(q, 0)); allin r = f(q, 0); rotate r[0] = 4; shill q; shill r; shill f(q, 0)', [1.5], 0],
  ['jb f(d: decimals): decimals allin junk = decimals(50); allin o = decimals(len(d)); airdrop i in len(d) jb rotate o[i] = d[i] + 1; rotate junk[i] = 9 bj; cashout o bj\nallin a = f(decimals([1, 2])); allin b = f(a); allin c = copy(b); rotate c[0] = 0; shill [a, b, c, f(c)]', [0.5]],
  // Maths and its errors.
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(x) bj', 2.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(x) bj', -2.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(x) bj', 0.49999999999999994],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(x) bj', -0.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(x) bj', 1.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(x) bj', -0.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(x) bj', 7.25],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(x) bj', 9007199254740993.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(x) bj', -100000000000000000000.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(x) bj', 2.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(x) bj', -2.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(x) bj', 0.49999999999999994],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(x) bj', -0.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(x) bj', 1.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(x) bj', -0.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(x) bj', 7.25],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(x) bj', 9007199254740993.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(x) bj', -100000000000000000000.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(max(-5.0, min(5.0, x))) bj', 2.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(max(-5.0, min(5.0, x))) bj', -2.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(max(-5.0, min(5.0, x))) bj', 0.49999999999999994],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(max(-5.0, min(5.0, x))) bj', -0.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(max(-5.0, min(5.0, x))) bj', 1.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(max(-5.0, min(5.0, x))) bj', -0.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(max(-5.0, min(5.0, x))) bj', 7.25],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(max(-5.0, min(5.0, x))) bj', 9007199254740993.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout floor(max(-5.0, min(5.0, x))) bj', -100000000000000000000.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(max(-5.0, min(5.0, x))) bj', 2.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(max(-5.0, min(5.0, x))) bj', -2.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(max(-5.0, min(5.0, x))) bj', 0.49999999999999994],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(max(-5.0, min(5.0, x))) bj', -0.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(max(-5.0, min(5.0, x))) bj', 1.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(max(-5.0, min(5.0, x))) bj', -0.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(max(-5.0, min(5.0, x))) bj', 7.25],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(max(-5.0, min(5.0, x))) bj', 9007199254740993.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(max(-5.0, min(5.0, x))) bj', -100000000000000000000.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(min(x, 9.0)) bj', 2.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(min(x, 9.0)) bj', -2.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(min(x, 9.0)) bj', 0.49999999999999994],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(min(x, 9.0)) bj', -0.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(min(x, 9.0)) bj', 1.5],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(min(x, 9.0)) bj', -0.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(min(x, 9.0)) bj', 7.25],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(min(x, 9.0)) bj', 9007199254740993.0],
  ['jb f(x: decimal): whole airdrop i in 1 jb bj; cashout round(min(x, 9.0)) bj', -100000000000000000000.0],
  ['jb f(x: decimal): decimal airdrop i in 1 jb bj; cashout sqrt(x) bj', -2], ['jb f(n: whole): decimal airdrop i in 1 jb bj; cashout sqrt(n) bj', -2], ['jb f(x: decimal): decimal airdrop i in 1 jb bj; cashout log(x) bj', 0],
  ['jb f(x: decimal): decimal airdrop i in 1 jb bj; cashout log(x) bj', -1.5], ['jb f(x: decimal): decimal airdrop i in 1 jb bj; cashout exp(x) bj', 800], ['jb f(x: decimal, y: decimal): decimal airdrop i in 1 jb bj; cashout x % y bj', -7.5, 2], ['jb f(x: decimal, y: decimal): decimal airdrop i in 1 jb bj; cashout x % y bj', 1, 0],
  ['jb f(x: decimal): decimal airdrop i in 1 jb bj; cashout sin(x) * cos(x) + exp(x) - atan2(x, 2.0) + min(x, 0.5) * max(x, 0.25) bj', 0.75], ['jb f(x: decimal): decimal airdrop i in 1 jb bj; cashout -x bj', 0],
  // Arguments left out, or of the wrong kind.
  ['jb f(n: whole, m: whole = n * 2): whole airdrop i in 1 jb bj; cashout n + m bj\nshill f(3); shill f(3, 1)', 1],
  ['jb f(n: whole): whole airdrop i in 1 jb bj; cashout n bj\ndegen jb f("x") bj cooked e jb shill e bj; degen jb f(1.5) bj cooked e jb shill e bj', 1],
  ['jb f(n: whole): whole airdrop i in 1 jb bj; ape n == 1 jb cashout f(0) bj; cashout 5 bj\nshill map([0, 1], f)', 1],
  // Loops whose places are checked once, then done in pairs: off the end, too big halfway,
  // lists that are secretly the same one, and reading just behind where it writes.
  ...[[0, 8], [1, 8], [0, 9], [-1, 4], [3, 5], [0, 0], [0, -3], [0, S], [S, 2], [2 ** 31, 4]].map(([p, n]) => ['jb f(p: whole, n: whole): decimal airdrop j in n jb rotate A[p + j] = B[j] * 2.0 + A[p + j] bj; cashout A[7] bj\nallin A: decimals = decimals([1, 2, 3, 4, 5, 6, 7, 8])\nallin B: decimals = decimals([9, 8, 7, 6, 5, 4, 3, 2, 1])\ndegen jb f(0, 9) bj cooked e jb shill e bj\nshill A', p, n]),
  ...[[0, 1], [1, 0], [0, 2], [2, 0], [3, 0], [4, 0], [5, 0], [0, 5], [0, 0]].map(([p, q]) => ['jb g(a: decimals, b: decimals, p: whole, q: whole, n: whole) airdrop j in n jb rotate a[p + j] = b[q + j] + 1.0 bj bj\njb f(p: whole, q: whole): whole airdrop z in 1 jb bj; cashout p + q bj\nallin A = decimals([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])\ng(A, A, ' + `${p}, ${q}` + ', 9); shill A', p, q]),
  ['allin A: decimals = decimals([1, 2, 3, 4, 5, num("1" + join(map(wholes(60), str), "")) * 1.0, 7, 8])\njb f(x: decimal): decimal airdrop j in 8 jb rotate A[j] = A[j] * x * x bj; cashout 0 bj\ndegen jb f(num("1" + join(map(wholes(70), str), "")) * num("1" + join(map(wholes(60), str), "")) * 1.0) bj cooked e jb shill e bj\nshill A', 0.5],
  ['jb f(n: whole, m: whole): decimal airdrop j in n jb rotate A[j * m + 1] += 1 bj; cashout A[1] bj\nallin A: decimals = decimals(20)\ndegen jb f(5, 4) bj cooked e jb shill e bj\ndegen jb f(3, 0) bj cooked e jb shill e bj\nshill A', 4, 5],
  ['jb f(n: whole): decimal airdrop j in n jb ape j < 3 jb rotate A[j + 6] = 5 bj fade jb rotate A[j] = 1 bj bj; cashout A[8] bj\nallin A: decimals = decimals(9)\nshill f(9); shill A', 9],
  ['jb f(p: whole, n: whole): decimal airdrop j in n jb rotate A[p + j] = A[j] + 1.0 bj; cashout A[3] bj\nallin A: decimals = decimals([1, 2, 3, 4, 5, 6, 7, 8])\nshill f(3, 4); shill A', 2, 4],
  ['jb f(n: whole): decimal allin t: whole = 0; airdrop j in n jb allin t: whole = j; rotate A[t + j] = 1 bj; cashout A[2] bj\nallin A: decimals = decimals(9)\nshill f(4); shill A', 5],
  ['jb f(x: decimal): decimal airdrop j in 8 jb rotate A[j] = A[j] / (x * x) bj; cashout A[2] bj\nallin A: decimals = decimals([1, 2, 3, 4, 5, 6, 7, 8])\ndegen jb f(x) bj cooked e jb shill e bj\nallin x = 1.0', 1e200],
  ['jb f(x: decimal, y: decimal): decimal airdrop z in 1 jb bj; cashout max(x, y) + min(y, x) bj\nshill [abs(-0.0), max(-0.0, 0.0), max(0.0, -0.0), min(0.0, -0.0), min(-0.0, 0.0), abs(-2), max(1, 1.0)]', -0, 0],
  ['jb f(x: decimal, y: decimal): decimal airdrop z in 1 jb bj; cashout max(abs(x), y) bj', -0, -0],
  ['jb f(n: whole): decimal airdrop j in n jb rotate A[j] = B[j] / A[0] bj; cashout A[4] bj\nallin A: decimals = decimals([2, 4, 6, 8, 10])\nallin B: decimals = decimals([2, 4, 6, 8, 10])\nshill f(5); shill A', 5],
];
const MODULES = { m: 'launch allin BIG = 100\nlaunch jb half(n: whole): whole\n  airdrop i in 1 jb bj\n  cashout 10 // n\nbj' };

const value = (v) => (v !== null && typeof v === 'object' ? ('v' in v ? ['d', v.v] : [v.constructor.name, ...v]) : [v]).map((x) => (Object.is(x, -0) ? '-0' : x));
// Runs code, then f(...args), one of the three ways.
function run(code, args, way, liquidity = 1e6) {
  const kinds = [...code.matchAll(/jb f\(([^)]*:[^)]*)\)/g)].at(-1)[1].split(',').map((p) => p.split(':')[1].split('=')[0].trim());
  const given = args.map((a, i) => (Array.isArray(a) ? a : kinds[i] === 'decimal' ? decimal(a) : a));
  let got = 'nothing';
  const natives = { arg: [1, ([i]) => given[i]], out: [1, ([v]) => { got = value(v); return null; }] };
  const call = args.map((a, i) => (Array.isArray(a) ? `${kinds[i]}(arg(${i}))` : `arg(${i})`)).join(', ');
  const r = start(`${code}\nout(f(${call}))`, { natives, modules: MODULES, liquidity, seed: 1, compiler: way === 'interpreter' ? undefined : compiler, fast: way === 'fast' });
  return { got, output: r.output, error: r.error, trail: r.trail, steps: r.steps };
}
const limit = (r) => /liquidity|overleveraged/.test(r.error);

// What went wrong, or null. used: did the fast lane actually run?
function compare(code, args, liquidity) {
  const arena = wasm.room(), before = arena.used;
  const fast = run(code, args, 'fast', liquidity), used = arena.used > before, slow = run(code, args, 'js', liquidity), slowest = run(code, args, 'interpreter', liquidity);
  const show = (r, steps) => JSON.stringify([r.got, r.output, r.error, /overlev/.test(r.error) ? r.trail.length > 100 : r.trail, steps && !/overlev/.test(r.error) ? r.steps : 0]);
  let why = null;
  if (show(fast, true) !== show(slow, true)) why = `js   ${show(slow, true)}\nfast ${show(fast, true)}`;
  // The interpreter counts steps its own way, so limits land elsewhere.
  else if (!limit(slow) && !limit(slowest) && show(slow) !== show(slowest)) why = `interpreter ${show(slowest)}\njs          ${show(slow)}`;
  return { why, used, fast };
}

function program() {
  let id = 0;
  const calls = [];
  const func = (name) => {
    const ret = pick(['whole', 'decimal', 'decimals', 'wholes', 'bool', 'nothing']);
    let W = ['a', 'b', 'W', 'K'], F = ['x', 'y', 'G', 'H'], fixed = [], counts = ['a', 'b', '3', '2', 'len(w)', 'len(d)'];
    const at = () => pick([() => pick(['0', '1', '2']), () => pick([...W, ...fixed]), () => (fixed.length ? `${pick(fixed)} * ${pick(['a', 'b', '2', pick(fixed)])} + ${pick([...fixed, '1'])}` : 'a'), () => whole(1), () => (fixed.length ? `${pick(fixed)} + ${pick(fixed)}` : 'b'),
      () => (fixed.length ? `(${pick(fixed)} * ${pick(['a', 'b'])}) * ${pick(fixed)}` : '0')])();
    const whole = (d) => (d <= 0 ? pick([...W, ...W, ...fixed, `len(${pick(['w', 'd', 'D'])})`]) : pick([
      () => `(${whole(d - 1)} ${pick(['&', '|', '^', '<<', '>>'])} ${pick([whole(d - 1), '1', '7', '255', '52', '63', '64', '256'])})`, () => `~${whole(d - 1)}`,
      () => `(${whole(d - 1)} ${pick(['+', '-', '*', '//', '%'])} ${pick([whole(d - 1), String(rnd(9)), '1'])})`, () => `(${whole(d - 1)} ${pick(['+', '-', '*'])} ${whole(d - 1)})`,
      () => `-${whole(d - 1)}`, () => `abs(${whole(d - 1)})`, () => `${pick(['min', 'max'])}(${whole(d - 1)}, ${pick(W)})`, () => `(w[${at()}] + a)`, () => call('whole', d) || whole(0), () => whole(0), () => `${pick(['floor', 'round'])}(${dec(d - 1)})`, () => `${pick(['floor', 'round'])}(max(-9.0, min(${dec(d - 1)}, 1000.0)))`])());
    const dec = (d) => (d <= 0 ? pick([...F, ...F, '0.5', '2.0', '1.25', '0.0']) : pick([
      () => `(${dec(d - 1)} ${pick(['+', '-', '*', '/'])} ${pick([dec(d - 1), whole(d - 1)])})`, () => `(${whole(d - 1)} ${pick(['+', '-', '*', '/'])} ${dec(d - 1)})`,
      () => `(${whole(d - 1)} / ${whole(d - 1)})`, () => `-${dec(d - 1)}`, () => `${pick(['abs', 'sin', 'cos', 'sqrt', 'exp', 'log'])}(${dec(d - 1)})`, () => `${pick(['min', 'max', 'atan2'])}(${dec(d - 1)}, ${dec(0)})`, () => `(${dec(d - 1)} % ${dec(0)})`, () => `D[${at()}]`, () => `sqrt(${whole(0)})`, () => `d[${at()}]`, () => call('decimal', d) || dec(0)])());
    const bool = (d) => (d <= 0 ? pick(['bullish', 'bearish', `${whole(0)} < ${pick(['3', whole(0)])}`]) : pick([
      () => `(${whole(1)} ${pick(['==', '!=', '<', '<=', '>', '>='])} ${pick([whole(1), dec(1)])})`, () => `(${dec(1)} ${pick(['<', '<=', '>', '>=', '=='])} ${dec(1)})`,
      () => `(${bool(d - 1)} ${pick(['and', 'or'])} ${bool(d - 1)})`, () => `(not ${bool(d - 1)})`])());
    const call = (t, d) => { const c = pick([...calls, { name, ret }]); return c.ret === t && rnd(3) === 0 ? `${c.name}(${whole(d - 1)}, ${whole(0)}, ${pick([dec(d - 1), whole(0)])}, ${dec(0)}, w, d)` : null; };
    const value = () => ({ whole: () => whole(2), decimal: () => pick([dec(2), whole(1)]), bool: () => bool(2), nothing: () => '', decimals: () => pick(['d', 'D', `decimals(${pick(['3', 'a', 'len(w)'])})`, call('decimals', 1) || 'd']), wholes: () => pick(['w', 'w', `wholes(${pick(['3', 'b'])})`]) })[ret]();
    const body = (d, loop) => {
      const was = [W, F, fixed];
      const out = Array.from({ length: 1 + rnd(3) }, () => stmt(d, loop)).join('\n');
      [W, F, fixed] = was;
      return `jb\n${out}\nbj`;
    };
    const stmt = (d, loop) => pick([
      () => { const n = `v${++id}`, s = `allin ${n}: whole = ${whole(2)}`; W = [...W, n]; return s; },
      () => { const n = `v${++id}`, s = `allin ${n}${pick(['', ': decimal'])} = ${dec(2)}`; F = [...F, n]; return s; },
      () => `rotate ${pick(W.filter((v) => v !== 'W' && v !== 'K'))} ${pick(['=', '+=', '-=', '*=', '//=', '%=', '&=', '|=', '^=', '<<=', '>>='])} ${whole(1)}`, () => `rotate ${pick(F.filter((v) => v !== 'G' && v !== 'H'))} ${pick(['=', '+=', '-=', '*=', '/='])} ${pick([dec(1), whole(1)])}`,
      () => `rotate d[${at()}] ${pick(['=', '+=', '*=', '/='])} ${pick([dec(1), whole(1)])}`, () => `rotate w[${at()}] = ${whole(1)}`, () => `rotate w[${at()}] ${pick(['^=', '|=', '&=', '='])} (${whole(1)}) & 255`, () => `rotate d[${at()}] = ${dec(2)}`,
      () => (d ? `ape ${bool(1)} ${body(d - 1, loop)}${rnd(2) ? ` fade ${body(d - 1, loop)}` : ''}` : `rotate x = ${dec(1)}`),
      () => { if (!d) return `rotate a = ${whole(1)}`; const n = `v${++id}`, over = pick(counts), was = [W, fixed]; fixed = [...fixed, n]; if (!rnd(4)) W = [...W, n]; const s = `airdrop ${n} in ${over} ${body(d - 1, true)}`; [W, fixed] = was; return s; },
      () => { if (!d) return `rotate y = ${dec(1)}`; const n = `v${++id}`, was = F; F = [...F, n]; const s = `airdrop ${n} in d ${body(d - 1, true)}`; F = was; return s; },
      () => (d ? `hodl ${bool(1)} ${body(d - 1, true)}` : `rotate b = ${whole(1)}`),
      () => (loop ? pick(['paperhands', 'btfd']) : `rotate x += ${dec(1)}`), () => (rnd(3) ? `rotate a -= 1` : `cashout ${value()}`), () => `rotate D[${at()}] ${pick(['=', '+='])} ${dec(1)}`, () => (calls.some((c) => c.ret === 'nothing') ? `${calls.find((c) => c.ret === 'nothing').name}(${whole(0)}, ${whole(0)}, ${dec(0)}, ${dec(0)}, w, D)` : `rotate b = ${whole(0)}`),
    ])();
    const lines = Array.from({ length: 2 + rnd(5) }, () => stmt(3, false)).join('\n');
    const code = `jb ${name}(a: whole, b: whole, x: decimal, y: decimal, w: wholes, d: decimals)${ret === 'nothing' ? '' : ': ' + ret}\n${lines}\ncashout ${value()}\nbj\n`;
    calls.push({ name, ret });
    return code;
  };
  return { code: func('one') + func('two'), calls };
}
// Inner loops over lists that may be the same, may overlap, and may hold huge numbers.
function loops() {
  const num = () => pick(['x', 'y', '0.5', '2.0', '3', 'r']);
  const at = () => pick(['j', 'p + j', 'q + j', 'j + p', 'r * n + j', 'p * q + j', 'j * k', 'p + j * k', 'j + 1', 'p', 'q + r', 'n + j - 1', 'j * j']);
  const list = () => pick(['a', 'b', 'c', 'D']);
  const e = (d) => (d <= 0 ? pick([() => `${list()}[${at()}]`, () => `${list()}[${at()}]`, num])() : pick([() => `(${e(d - 1)} ${pick(['+', '-', '*', '+', '*'])} ${e(d - 1)})`, () => `(${e(d - 1)} / ${e(rnd(2))})`, () => `-${e(d - 1)}`, () => e(0)])());
  const line = () => pick([
    () => `rotate ${list()}[${at()}] ${pick(['=', '=', '+=', '-=', '*='])} ${e(rnd(3))}`, () => `rotate ${list()}[${at()}] ${pick(['=', '+='])} ${e(1)}`,
    () => `rotate w[${at()}] = j`, () => `ape j > p jb rotate ${list()}[${at()}] = ${e(1)} bj`, () => `rotate s += ${e(1)}`, () => `allin z = ${e(1)}\nrotate ${list()}[${at()}] = z * z`, () => `rotate p += ${rnd(2)}`,
  ])();
  const body = pick([line, line, line, () => `${line()}\n${line()}`])();
  return `jb f(a: decimals, b: decimals, c: decimals, w: wholes, n: whole, p: whole, q: whole, k: whole, x: decimal, y: decimal): decimal\nallin s = 0.0\nairdrop r in ${pick(['1', '2', 'k'])} jb\nairdrop j in ${pick(['n', 'n', 'n', '4', '9', 'len(b)'])} jb\n${body}\nbj\nbj\ncashout s\nbj\n`;
}

function check() {
  let passed = 0;
  const failed = [];
  const test = (name, ok, more = '') => { if (ok) passed++; else failed.push(`${name}\n${more}`); };
  if (!wasm.room()) return { passed, failed: ['no WebAssembly here'] };
  for (const [code, ...args] of CASES) {
    // The same thing with a loop added, so it goes the fast way.
    const looped = /airdrop|hodl/.test(code) ? code : code.replace(/(jb f\([^)]*\)(?:: \w+)?)\s/, `$1 ${LOOP}`);
    const { why, used } = compare(looped, args);
    test(`lane: ${looped} | ${args.join(' | ')}`, !why, why);
    // These two change a name or use one that isn't there, so they rightly stay in JavaScript.
    test(`lane used: ${looped}`, used || /rotate K /.test(code));
  }
  // Running out of room halfway: the list it had started changing has to be put back.
  const arena = wasm.room(), end = arena.end;
  const code = 'jb f(d: decimals, n: whole): decimals airdrop i in len(d) jb rotate d[i] += 1 bj; allin o = decimals(n); airdrop i in len(d) jb rotate o[i] = d[i] bj; cashout o bj\nallin q = decimals([1, 2]); shill len(f(q, 5000)); shill q';
  for (const [name, spare] of [['no room halfway', 20000], ['no room at all', 0]]) {
    arena.end = arena.top + spare;
    const { why, used } = compare(code, [[0.5], 3]);
    test(name, !why && used === spare > 0, why);
  }
  arena.end = end;
  test('off', run(CASES[0][0], CASES[0].slice(1), 'js').steps === run(CASES[0][0], CASES[0].slice(1), 'fast').steps);
  return { passed, failed };
}
module.exports = { check };
if (require.main !== module) return;

const { passed, failed } = check();
console.log(`${passed} passed, ${failed.length} failed`);
if (failed.length) console.log(failed.slice(0, 6).join('\n'));
let seed = Number(process.argv[3]) || 1, bad = failed.length, ran = 0, lanes = 0, errors = 0;
function rnd(n) { seed = (seed * 48271) % 2147483647; return seed % n; }
function pick(xs) { return xs[rnd(xs.length)]; }
const whole = () => pick([0, 1, 2, 3, 3, 4, 2, 7, -1, -5, 1000, S, -S, 3037000500, 4294967296, 2 ** 31]), dec = () => pick([0.5, 1, 2, -3.25, 0, 1e300, 1e-300, 0.1, 1e155]);
for (let i = 0; i < (Number(process.argv[2]) || 0) && bad < 3; i++) {
  const bytes = rnd(2), made = bytes ? program().code.replaceAll('wholes', 'bytes') : program().code, tops = 'allin W = 3\nallin K: whole = 2\nallin G = -1.5\nallin H: decimal = 2\nallin D: decimals = decimals([2, 0.5, 4])\n';
  for (const name of ['one', 'two']) for (let k = 0; k < 3; k++) {
    const code = tops + made.replace(new RegExp(`\\b${name}\\(`, 'g'), 'f(').replace(/jb f/, 'jb f');
    // f has to be the last one made for run() to read its arguments, and both take the same.
    const args = [whole(), whole(), dec(), dec(), (bytes ? [4, 255, 7] : [4, -1, 7]).slice(rnd(3)), [1, 0.5, 9, 2, -3].slice(rnd(4))];
    const { why, used, fast } = compare(code, args, 30000);
    ran++; if (used) lanes++; if (fast.error) errors++;
    if (why && bad++ < 3) console.log(`DIFFERENT\n${code}\nf(${args.join(' | ')})\n${why}\n`);
  }
}
const numbers = (n) => Array.from({ length: n }, () => pick([1, 2, 0.5, -3, 0, 7.25, -0.125, 4, 1, 2, 3, rnd(12) ? 5 : 1e200, rnd(12) ? 6 : -1e200]));
for (let i = 0; i < 3 * (Number(process.argv[2]) || 0) && bad < 3; i++) {
  const made = loops(), lists = ['a', 'b', 'c'].map(() => numbers(4 + rnd(18))), text = (xs) => `decimals([${xs.map((v) => (Math.abs(v) === 1e200 ? `${v < 0 ? '-' : ''}H * H * H * H` : v)).join(', ')}])`;
  let code = `allin H = 1${'0'.repeat(50)}.0\nallin D: decimals = ${text(numbers(12))}\nallin a = ${text(lists[0])}\nallin b = ${pick(['a', text(lists[1]), text(lists[1])])}\nallin c = ${pick(['b', 'D', text(lists[2])])}\nallin w = wholes(12)\n${made.replace('jb f(', 'jb go(')}`;
  for (let k = 0; k < 3; k++) code += `degen jb shill go(a, b, c, w, ${pick([0, 1, 3, 4, 5, 8, 9, 12, 13, 16, -2])}, ${pick([0, 0, 1, 2, 3, 5, -1, S])}, ${pick([0, 1, 2, 4, 7])}, ${pick([1, 1, 2, 3, 0])}, ${pick(['0.5', '1.0', '-2.25', '3'])}, ${pick(['0.1', '0.0', '-1'])}) bj cooked e jb shill e bj\nshill [a, b, c, D, w]\n`;
  const { why, used, fast } = compare(`${code}jb f(n: whole): whole cashout n bj`, [1], 1e6);
  ran++; if (used) lanes++; if (/rugged/.test(fast.output)) errors++;
  if (why && bad++ < 3) console.log(`DIFFERENT\n${code}\n${why}\n`);
}
if (ran) console.log(`${ran} random runs, ${lanes} used the fast lane, ${errors} had an error in them, ${bad} different`);
process.exitCode = bad ? 1 : 0;
