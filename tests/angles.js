// sin and cos of numbers over a million. The right answers in angles.json are from mpmath, at
// 1,300 bits. Ours may differ by one in the last digit a decimal can hold.
const { start } = require('../js/jbbj.js'), compiler = require('../js/compile.js'), TRUE = require('./angles.json');

function check() {
  let passed = 0;
  const failed = [], view = new DataView(new ArrayBuffer(8)), step = (v) => { view.setFloat64(0, Math.abs(v)); view.setBigUint64(0, view.getBigUint64(0) + 1n); return view.getFloat64(0) - Math.abs(v); };
  // As whole numbers and powers of two, so the program gets exactly this number.
  const exact = (x) => { let e = 0; while (Math.abs(x) >= 2 ** 53) { x /= 2; e++; } while (!Number.isInteger(x)) { x *= 2; e--; } return `(${x} * ${e < 0 ? `1.0 / two(${-e})` : `two(${e})`})`; };
  const code = `jb two(n)\n  allin r = 1.0\n  airdrop i in n jb rotate r *= 2.0 bj\n  cashout r\nbj\njb f(x: decimal): decimal airdrop i in 1 jb bj; cashout sin(x) bj\njb g(x: decimal): decimal airdrop i in 1 jb bj; cashout cos(x) bj\n`;
  for (const [x, s, c] of TRUE) {
    const near = (a, b) => Math.abs(a - b) <= step(b) * 1.001;
    for (const [how, comp] of [['interpreter', undefined], ['compiler', compiler]]) {
      const got = [];
      const r = start(`${code}allin x = ${exact(x)}\ntell(sin(x)); tell(cos(x)); tell(f(x)); tell(g(x)); tell(x)`, { compiler: comp, liquidity: 1e6, natives: { tell: [1, ([v]) => { got.push(Number(v)); return null; }] } });
      if (!r.error && got[4] === x && near(got[0], s) && near(got[1], c) && got[2] === got[0] && got[3] === got[1]) passed++;
      else failed.push(`angles: ${how}, ${x}\n  got  ${r.error || got}\n  want ${s},${c}`);
    }
  }
  return { passed, failed };
}
module.exports = { check };
if (require.main === module) { const r = check(); console.log(`${r.passed} passed, ${r.failed.length} failed\n${r.failed.join('\n')}`); }
