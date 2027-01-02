// Writes random programs and checks that the interpreter and the compiler agree
// on every one, and that neither ever crashes. node tests/fuzz.js [count] [seed]
const { start } = require('../js/jbbj.js');
const compiler = require('../js/compile.js');

let seed = Number(process.argv[3]) || 1;
const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const pick = (xs) => xs[rnd(xs.length)];

const VARS = ['a', 'b', 'c', 'w', 'd'], FIELDS = ['x', 'y', 'z'];
const MODULE = 'mint Q(x, y = 3)\nlaunch allin n = 1\nlaunch jb up(d = 1) rotate n += d; cashout n bj\nlaunch jb q(x) cashout Q(x) bj\n' +
  'launch jb bad(x) cashout x / 0 bj\nlaunch mint K(x: decimal, y: whole = 3)\nlaunch allin r: decimal = 4';

function expr(d) {
  if (d <= 0) return pick(['0', '1', '2', '7', '2.5', '0.5', '2.0', '"s"', '"x"', 'bullish', 'bearish', 'rekt', ...VARS, ...VARS, 'm.n']);
  const e = () => expr(d - 1 - rnd(2));
  switch (rnd(18)) {
    case 16: return `$"a{${e()}}b{${e()}}"`;
    case 17: return `${pick(['sort_by', 'map', 'filter'])}(${rnd(2) ? `[${e()}, ${e()}, ${e()}]` : pick(VARS)}, ${pick(['f', 'g', 'str', `jb (x) cashout ${e()} bj`])})`;
    case 0: case 1: case 2: return `${pick(['', '', '', '~'])}(${e()} ${pick(['+', '-', '*', '/', '//', '%', '&', '|', '^', '<<', '>>'])} ${e()})`;
    case 3: return `(${e()} ${pick(['==', '!=', '<', '<=', '>', '>='])} ${e()})`;
    case 4: return `(${e()} ${pick(['and', 'or'])} ${e()})`;
    case 5: return `(not ${e()})`;
    case 6: return `-${e()}`;
    case 7: return `[${e()}, ${e()}]`;
    case 8: return `{"x": ${e()}, "y": ${e()}}`;
    case 9: return `P(${e()}${rnd(2) ? ', ' + e() : ''})`;
    case 10: return `${pick(VARS)}.${pick(FIELDS)}`;
    case 11: return `${pick(VARS)}[${e()}]`;
    case 12: return `${pick(['f', 'g'])}(${rnd(3) ? e() : ''})`;
    case 13: return `${pick(['len', 'str', 'type', 'num', 'floor', 'abs', 'keys', 'upper', 'pop', 'wholes', 'decimals', 'bytes', 'round', 'sqrt', 'sort', 'copy', 'reverse', 'copy', 'exp', 'log'])}(${e()})`;
    case 14: return `${pick(['same', 'min', 'max', 'push', 'has', 'find', 'split', 'fixed'])}(${e()}, ${e()})`;
    default: return pick([`m.up(${rnd(2) ? e() : ''})`, `m.q(${e()})`, `m.bad(${e()})`, `(jb (a, b = ${e()}) cashout ${e()} bj)(${e()})`]);
  }
}
function stmts(d, n, loop, fn) {
  let out = '';
  for (let i = 0; i < n; i++) out += stmt(d, loop, fn) + '\n';
  return out;
}
// A hint, more often than not one that makes the compiler change what it writes.
const hint = () => (rnd(3) ? '' : ': ' + pick(['whole', 'whole', 'decimal', 'decimal', 'wholes', 'decimals', 'bytes', 'bool', 'num', 'str', 'list', 'P', 'Q', 'm.K']));
function stmt(d, loop, fn) {
  const body = (l = loop) => 'jb\n' + stmts(d - 1, 1 + rnd(3), l, fn) + 'bj';
  switch (rnd(d > 0 ? 15 : 8)) {
    case 0: case 1: return `allin ${pick(VARS)}${hint()} = ${expr(2)}`;
    case 2: case 3: return `rotate ${pick(VARS)} ${pick(['=', '+=', '-=', '*='])} ${expr(2)}`;
    case 4: return `rotate ${pick(VARS)}.${pick(FIELDS)} ${pick(['=', '+='])} ${expr(1)}`;
    case 5: return `rotate ${pick(VARS)}[${expr(1)}] ${pick(['=', '*='])} ${expr(1)}`;
    case 6: case 7: return `shill ${expr(3)}`;
    case 8: return `ape ${expr(1)} ${body()}${rnd(2) ? ' fade ' + body() : ''}`;
    case 9: return `airdrop ${pick(VARS)} in ${pick(['3', '[1, 2]', '{"k": 1}', '"hi"', 'P(1)', expr(1)])} ${body(true)}`;
    case 10: case 11: return `degen ${body()} cooked ${pick(VARS)} ${body()}`;
    case 12: return `allin i = 0\nhodl i < ${rnd(4)} jb\nrotate i += 1\n${stmts(d - 1, 1 + rnd(2), true, fn)}bj`;
    case 13: return loop ? pick(['paperhands', 'btfd']) : fn ? `cashout ${expr(2)}` : `dyor ${expr(1)}, ${expr(1)}`;
    default: return `jb ${pick(['f', 'g'])}(a${hint()}, b${hint()} = ${expr(1)})${hint()}\n${stmts(d - 1, 1 + rnd(2), false, true)}cashout ${expr(2)}\nbj`;
  }
}

// A function with every kind of hint, doing mostly valid maths. Random code
// usually stops at an error, which would leave the fast paths untested.
function typed() {
  const numbers = ['i', 'x', 'a', 'b', 'c', 'j', 'q.x', 'q.y', 'q.k', 'T', 'm.r'];
  const at = () => pick(['0', '1', 'j', 'i', 'j % 3', 'i + j', '2', 'len(w) - 1']);
  const n = (d) => {
    const e = () => n(d - 1 - rnd(2));
    if (d <= 0) return pick([...numbers, ...numbers, '0', '1', '3', '0.5', '2.0', '1.25', '-1', `w[${at()}]`, `d[${at()}]`, `d[${at()}]`]);
    return pick([() => `(floor(${e()}) ${pick(['&', '|', '^', '<<', '>>'])} ${pick([`floor(${e()})`, '1', '3', '8', '31', '40'])})`, () => `(${e()} ${pick(['+', '-', '*', '+', '-', '*', '/', '//', '%'])} ${e()})`, () => `(${e()} ${pick(['+', '-', '*'])} ${e()})`,
      () => `-${e()}`, () => `${pick(['abs', 'cos', 'sin', 'sqrt', 'floor'])}(${e()})`, () => `${pick(['min', 'max'])}(${e()}, ${e()})`,
      () => `half(${e()})`, () => `Q(${e()}, j).x`, () => e()])();
  };
  const test = () => `(${n(1)} ${pick(['==', '!=', '<', '<=', '>', '>='])} ${n(1)})`;
  const op = () => pick(['=', '=', '+=', '-=', '*=', '/=', '//=', '%=', '&=', '|=', '^=', '<<=', '>>=']);
  const line = (d) => pick([
    () => `rotate ${pick(['a', 'b', 'c', 'a', 'b', 'i', 'x', 'T'])} ${op()} ${n(2)}`,
    () => `rotate ${pick(['w', 'd', 'd'])}[${at()}] ${op()} ${n(2)}`,
    () => `rotate q.${pick(['x', 'y', 'k'])} ${op()} ${n(2)}`,
    () => `shill [${n(2)}, ${n(1)}, a, b, c]`,
    () => `shill ${test()} ${pick(['and', 'or'])} not ${test()}`,
    () => `allin ${pick(['a', 'b', 'c'])}${hint()} = ${n(2)}`,
    () => (d ? `ape ${test()} jb\n${line(d - 1)}\nbj fade jb\n${line(d - 1)}\nbj` : line(0)),
    () => (d ? `airdrop ${pick(['j', 'a', 'c'])} in ${pick(['3', 'i', 'w', 'd', 'j'])} jb\n${line(d - 1)}\n${line(d - 1)}\nbj` : line(0)),
    () => `degen jb\n${line(0)}\nbj cooked e jb\nshill e\nbj`,
    () => `allin z = jb (y${hint()} = ${n(1)}) rotate ${pick(['a', 'b', 'i'])} ${op()} y; cashout a bj\nshill z()`,
  ])();
  const args = () => `${pick(['0', '1', '2', '5', '-7', '9007199254740991', '9007199254740993', '2.0', 'i'])}, ${pick(['1', '0.5', '2.0', '-3.25', '0', '1' + '0'.repeat(76), '"s"'])}, wholes([1, 2, 3]), decimals([1, 0.5, 9]), Q(1.5, 2)`;
  // Loops that count, positions worked out from the counters, and calls between hinted functions.
  const spot = () => pick(['u', 'v', 'u + v', 'u * k', 'u * k + v', 'u * v', 'u + 1', '(u * k) * v', '(u + v) * k', 'u * 2 + v', 'u - v', 'k', 'v * o + u', 'u * o']);
  const deep = () => pick([
    () => `rotate s += d[${spot()}] * ${pick(['1.5', 'd[' + spot() + ']', 'half(s)'])}`, () => `rotate w[${spot()}] ${pick(['=', '+=', '*='])} ${pick(['v', 'w[' + spot() + ']', 'twice(u, v)', 'k'])}`,
    () => `rotate d[${spot()}] ${pick(['=', '+='])} ${pick(['s', 'u', 'half(u)', 'twice(v)'])}`, () => `ape ${pick(['u == v', 'v > 1', 's > 9.0'])} jb ${pick(['paperhands', 'btfd', 'cashout s', 'rotate s += 1', 'shill s'])} bj`,
    () => `rotate ${pick(['k', 'u', 'v', 'o', 's'])} ${pick(['+=', '-='])} ${pick(['1', 'v', 'twice(u)'])}`, () => `shill [${spot()}, s, twice(${pick(['u', 'v', 'k', 's'])})]`,
  ])();
  const lines = () => Array.from({ length: 1 + rnd(2) }, deep).join('\n');
  const grid = `jb twice(x: whole, y${hint()} = ${pick(['1', 'x * 2', '0.5'])}): ${pick(['whole', 'decimal', 'num'])} ape x > ${rnd(9)} jb cashout twice(x - 3${rnd(2) ? ', y' : ''}) bj; cashout x ${pick(['*', '+', '/', '//'])} ${pick(['2', 'y'])} bj\n` +
    `jb grid(w: wholes, d: decimals, k: whole, o: whole): decimal\nallin s = 0.0\nairdrop u in ${pick(['k', 'k', 'o', '3', 'len(w)'])} jb\n${lines()}\nairdrop v in ${pick(['k', 'k', '2', 'u'])} jb\n${lines()}\nbj\n${lines()}\nbj\ncashout s\nbj\n` +
    Array.from({ length: 3 }, () => `degen jb shill grid(wholes(${pick(['9', '[1, 2, 3, 4]'])}), decimals([1, 0.5, 9, 2, 0, 3]), ${pick(['0', '1', '2', '3', '2', '-2', '9007199254740991'])}, ${pick(['1', '2', '3', '-1', '9007199254740991', '4503599627370497'])}) bj cooked e jb shill e bj\n`).join('');
  return `allin T: ${pick(['whole = 3', 'decimal = 2', 'decimal = 0.5'])}\njb half(v: decimal): decimal cashout v / 2 bj\n` +
    `jb t(i: whole, x: decimal, w: wholes, d: decimals, q: Q)${hint()}\nallin j = 1\nallin a = ${n(1)}\nallin b = ${n(1)}\nallin c = ${n(0)}\n` +
    `${Array.from({ length: 2 + rnd(6) }, () => line(2)).join('\n')}\ncashout ${n(2)}\nbj\n` +
    Array.from({ length: 3 }, () => `degen jb shill t(${args()}) bj cooked e jb shill e bj\n`).join('') + grid;
}

let program = function () {
  // Half of them use bytes where the others use wholes.
  const swap = rnd(2) ? (s) => s.replaceAll('wholes', 'bytes') : (s) => s;
  return swap('fork "mod" as m\nmint P(x, y = 2)\nallin a = 1\nallin b = [1, 2.5, "s"]\nallin c = P(4)\nallin w = wholes([3, 1, 2])\nallin d = decimals([2, 0.5])\n' +
    'mint Q(x: decimal, y: whole = 2, k = 1)\nallin q = Q(1)\n' +
    'jb f(n = 1) cashout n bj\njb g(n) cashout [n] bj\n' +
    typed() +
    // Most statements are caught, so one error doesn't end the program.
    Array.from({ length: 4 + rnd(8) }, () => (rnd(5) ? `degen jb\n${stmt(3, false, false)}\nbj cooked e jb\nshill e\nbj` : stmt(1, false, false))).join('\n'));
}
// The same, with a name made up at the end for every one that's missing. Then it runs, and
// stops at the ones it uses too early. Without this most programs wouldn't start.
const raw = program;
program = () => {
  let code = raw();
  for (const made = new Set(); made.size < 40;) {
    const { error } = start(code, { modules: { mod: MODULE }, liquidity: 1 }), name = error && /'(\w+)'(?: was never real|, you never went)/.exec(error);
    if (!name || made.has(name[1])) break;
    made.add(name[1]);
    code += `\nallin ${name[1]} = ${made.size}`;
  }
  return code;
};
module.exports = { program: () => program(), MODULE, start: (n) => { seed = n; } };

if (require.main === module) {
  const count = Number(process.argv[2]) || 20000;
  let clean = 0, compared = 0, bad = 0;
  for (let i = 0; i < count; i++) {
    const code = program();
    const results = [];
    for (const comp of [undefined, compiler]) {
      try {
        const r = start(code, { modules: { mod: MODULE }, compiler: comp, liquidity: 20000 });
        results.push(r);
      } catch (e) { results.push({ output: '', error: 'CRASH ' + e.message, trail: [] }); }
    }
    const [x, y] = results.map((r) => JSON.stringify([r.output, r.error, r.trail]));
    // They count steps and depth differently, so runs that hit a limit can stop in different places.
    if (!/CRASH/.test(x + y) && /out of liquidity|overleveraged/.test(x + y)) continue;
    compared++;
    if (!results[0].error) clean++;
    if (x !== y || /CRASH/.test(x)) {
      if (bad++ < 3) console.log(`DIFFERENT\n${code}\ninterpreter ${x}\ncompiler    ${y}\n`);
    }
  }
  console.log(`${compared} programs compared, ${clean} ran to the end, ${bad} different`);
  process.exit(bad ? 1 : 0);
}
