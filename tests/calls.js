// Values of no known type meeting hints: calls, fields and comparisons. The compiler has
// shortcuts for the ones that fit. It has to give what the interpreter gives, errors included.
// node tests/calls.js 20000    for more of them
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js');
const VALUES = ['0', '3', '-2', '0.0', '2.0', '-0.0', '0.5', '-7.25', '9007199254740991', '9007199254740993', '123456789012345678901234567890', '1.5 * 100000000000000000000000000', 'bullish', 'bearish', 'rekt',
  '"gm"', '""', '"a longer piece of text"', '[1, 2]', '{"x": 1}', 'wholes(2)', 'decimals(2)', 'bytes(2)', 'bytes("gm")', 'Dot(1, 2)', 'Dot(1.5, 2, 9)', 'Loose(1, 2)', 'jb (q) cashout q bj'];
const TYPES = ['decimal', 'whole', 'bool', 'str', 'num', 'list', 'bag', 'wholes', 'decimals', 'bytes', 'Dot', ''];

function program(pick) {
  const hint = () => { const t = pick(TYPES); return t && `: ${t}`; }, v = () => (pick([0, 1]) ? pick(VALUES) : `vals[${pick([0, 1, 2, 3])}]`);
  const op = () => pick(['<', '<=', '>', '>=', '==', '!=']), back = pick(['', ': decimal', ': whole', ': bool', ': Dot', ': str', ': num']);
  const use = () => pick([
    () => `shill f(${v()}, ${v()})`, () => `airdrop it in vals jb shill f(it, ${v()}) bj`, () => `shill f(${v()})`, () => `shill g(${v()}) + 1`,
    () => `airdrop it in vals jb shill it ${op()} ${pick(['0', '2.0', '0.5', '3', '-1', '"gm"', 'len(vals)'])} bj`, () => `shill ${v()} ${op()} ${v()}`, () => `shill ${v()} % ${v()}`,
    () => `airdrop d in dots jb rotate d.${pick(['x', 'hp', 'tag', 'on', 'pal', 'nope'])} ${pick(['=', '+=', '-=', '*='])} ${v()}; shill d bj`,
    () => `rotate ${pick(['one', 'dots[0]'])}.${pick(['x', 'hp', 'any'])} ${pick(['=', '+=', '-='])} ${v()}; shill dots[0]`,
  ])();
  return `mint Dot(x: decimal, hp: whole, tag: str = "t", on: bool = bullish, pal = rekt, any: num = 1)
mint Loose(x, hp)
allin vals = [${VALUES.map(() => 0).slice(0, 4).map(() => pick(VALUES)).join(', ')}]
allin dots = [Dot(1, 2), Dot(0.5, 3), Loose(1, 2), Loose("a", 0.5)]
allin one = Dot(4, 4)
jb f(a${hint()}, b${hint()}${pick(['', ' = 1'])})${back} cashout ${pick(['a', 'b', 'a == b', '5', '2.5', '[a, b]'])} bj
jb g(a${hint()}): ${pick(['decimal', 'num', 'whole'])} cashout ${pick(['a', '1', '2.5'])} bj
${Array.from({ length: 4 }, () => `degen jb ${use()} bj cooked e jb shill e bj`).join('\n')}
${use()}`;
}
const look = (code, how) => { const r = jbbj.start(code, { compiler: how, liquidity: 1e6 }); return JSON.stringify([r.output, r.error, r.trail]); };

function check(n = 600, seed = 1) {
  let passed = 0, s = seed;
  const failed = [], pick = (xs) => { s = (s * 16807) % 2147483647; return xs[s % xs.length]; };
  for (let i = 0; i < n; i++) {
    const code = program(pick), want = look(code, null), got = look(code, compiler);
    if (got === want) passed++; else failed.push(`calls: program ${i} from seed ${seed}\n${code}\n  interpreter ${want}\n  compiler    ${got}`);
  }
  return { passed: failed.length ? 0 : 1, failed: failed.slice(0, 3), all: passed };
}
module.exports = { check };
if (require.main === module) { const r = check(Number(process.argv[2]) || 600, Number(process.argv[3]) || 1); console.log(`${r.all} the same`); if (r.failed.length) { console.log(r.failed.join('\n\n')); process.exitCode = 1; } }
