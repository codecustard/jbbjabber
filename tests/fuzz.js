// Writes random programs and checks that the interpreter and the compiler agree
// on every one, and that neither ever crashes. node tests/fuzz.js [count] [seed]
const { start } = require('../js/jbbj.js');
const compiler = require('../js/compile.js');

let seed = Number(process.argv[3]) || 1;
const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const pick = (xs) => xs[rnd(xs.length)];

const VARS = ['a', 'b', 'c', 'w', 'd'], FIELDS = ['x', 'y', 'z'];
const MODULE = 'mint Q(x, y = 3)\nlaunch allin n = 1\nlaunch jb up(d = 1) rotate n += d; cashout n bj\nlaunch jb q(x) cashout Q(x) bj\n' +
  'launch jb bad(x) cashout x / 0 bj';

function expr(d) {
  if (d <= 0) return pick(['0', '1', '2', '7', '2.5', '0.5', '2.0', '"s"', '"x"', 'bullish', 'bearish', 'rekt', ...VARS, ...VARS, 'm.n']);
  const e = () => expr(d - 1 - rnd(2));
  switch (rnd(16)) {
    case 0: case 1: case 2: return `(${e()} ${pick(['+', '-', '*', '/', '%'])} ${e()})`;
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
    case 13: return `${pick(['len', 'str', 'type', 'num', 'floor', 'abs', 'keys', 'upper', 'pop', 'wholes', 'decimals', 'round', 'sqrt'])}(${e()})`;
    case 14: return `${pick(['same', 'min', 'max', 'push', 'has', 'find', 'split'])}(${e()}, ${e()})`;
    default: return pick([`m.up(${rnd(2) ? e() : ''})`, `m.q(${e()})`, `m.bad(${e()})`, `(jb (a, b = ${e()}) cashout ${e()} bj)(${e()})`]);
  }
}
function stmts(d, n, loop, fn) {
  let out = '';
  for (let i = 0; i < n; i++) out += stmt(d, loop, fn) + '\n';
  return out;
}
function stmt(d, loop, fn) {
  const body = (l = loop) => 'jb\n' + stmts(d - 1, 1 + rnd(3), l, fn) + 'bj';
  switch (rnd(d > 0 ? 15 : 8)) {
    case 0: case 1: return `allin ${pick(VARS)} = ${expr(2)}`;
    case 2: case 3: return `rotate ${pick(VARS)} ${pick(['=', '+=', '-=', '*='])} ${expr(2)}`;
    case 4: return `rotate ${pick(VARS)}.${pick(FIELDS)} ${pick(['=', '+='])} ${expr(1)}`;
    case 5: return `rotate ${pick(VARS)}[${expr(1)}] ${pick(['=', '*='])} ${expr(1)}`;
    case 6: case 7: return `shill ${expr(3)}`;
    case 8: return `ape ${expr(1)} ${body()}${rnd(2) ? ' fade ' + body() : ''}`;
    case 9: return `airdrop ${pick(VARS)} in ${pick(['3', '[1, 2]', '{"k": 1}', '"hi"', 'P(1)', expr(1)])} ${body(true)}`;
    case 10: case 11: return `degen ${body()} cooked ${pick(VARS)} ${body()}`;
    case 12: return `allin i = 0\nhodl i < ${rnd(4)} jb\nrotate i += 1\n${stmts(d - 1, 1 + rnd(2), true, fn)}bj`;
    case 13: return loop ? pick(['paperhands', 'btfd']) : fn ? `cashout ${expr(2)}` : `dyor ${expr(1)}, ${expr(1)}`;
    default: return `jb ${pick(['f', 'g'])}(a, b = ${expr(1)})\n${stmts(d - 1, 1 + rnd(2), false, true)}cashout ${expr(2)}\nbj`;
  }
}

const count = Number(process.argv[2]) || 20000;
let clean = 0, compared = 0, bad = 0;
for (let i = 0; i < count; i++) {
  const code = 'fork "mod" as m\nmint P(x, y = 2)\nallin a = 1\nallin b = [1, 2.5, "s"]\nallin c = P(4)\nallin w = wholes([3, 1, 2])\nallin d = decimals([2, 0.5])\n' +
    'jb f(n = 1) cashout n bj\njb g(n) cashout [n] bj\n' +
    // Most statements are caught, so one error doesn't end the program.
    Array.from({ length: 4 + rnd(8) }, () => (rnd(5) ? `degen jb\n${stmt(3, false, false)}\nbj cooked e jb\nshill e\nbj` : stmt(1, false, false))).join('\n');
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
