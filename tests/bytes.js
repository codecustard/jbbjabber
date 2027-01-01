// bytes/: SHA-256 against the published answers and Node's own, and packed numbers.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { start } = require('../js/jbbj.js'), compiler = require('../js/compile.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '../bytes', f), 'utf8').replace(/\r\n/g, '\n');
const modules = Object.fromEntries(['bytes', 'sha256', 'numbers'].map((n) => [n, read(`${n}.jbbj`)]));
const HEAD = 'fork "sha256"\nfork "numbers"\nfork "bytes" as b\n';

function check(rounds = 40, seed = 5) {
  let passed = 0;
  const failed = [], test = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) passed++; else failed.push(`bytes, ${name}\n  want ${JSON.stringify(want).slice(0, 300)}\n  got  ${JSON.stringify(got).slice(0, 300)}`); };
  const roll = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (const [way, how] of [['interpreter', {}], ['compiled', { compiler, fast: false }], ['fast', { compiler }]]) {
    // f takes what Node gives it and hands back an answer.
    let given = null, got = null, f = null;
    const r = start(`${HEAD}keep(jb (what) give(DO[what](arg())) bj)\nallin DO = {"sha": jb (x) cashout b.hex(sha256(x)) bj, "pack": pack_numbers, "unpack": unpack_numbers, "text": b.text, "hex": b.hex, "back": jb (x) cashout b.from_hex(b.hex(x)) bj, "unhex": b.from_hex}`,
      { ...how, modules, liquidity: 1e13, natives: { arg: [0, () => given], give: [1, ([v]) => { got = v; return null; }], keep: [1, ([v]) => { f = v; return null; }] } });
    test(`${way} starts`, r.error, null);
    const ask = (what, x) => { given = x; got = null; const e = r.callAgain(f, [what]).error; return e ? e.replace(/ \(line.*/s, '') : ArrayBuffer.isView(got) ? [...got] : got; };
    const sha = (b) => ask('sha', new Uint8Array(b));
    // From NIST's examples for FIPS 180-4.
    for (const [text, want] of [['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'], ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
      ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
      ['abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu', 'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1'],
      ...(way === 'fast' ? [['a'.repeat(1e6), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0']] : [])]) test(`${way}, sha256 of ${text.slice(0, 9)}`, sha(Buffer.from(text)), want);
    for (const n of [1, 54, 55, 56, 57, 63, 64, 65, 119, 120, 128, ...Array.from({ length: rounds }, () => roll(400))]) { const b = Uint8Array.from({ length: n }, () => roll(256)); test(`${way}, sha256 of ${n} bytes`, sha(b), crypto.createHash('sha256').update(b).digest('hex')); }

    for (let i = 0; i < rounds; i++) {
      const b = Uint8Array.from({ length: roll(12) }, () => (roll(3) ? pickText(roll) : roll(256)));
      test(`${way}, hex`, [ask('hex', b), ask('back', b)], [Buffer.from(b).toString('hex'), [...b]]);
      let want = "dyor failed: these bytes aren't text";
      try { want = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b); } catch { /* it isn't */ }
      test(`${way}, text of ${[...b]}`, ask('text', b), want);
      const xs = Array.from({ length: roll(20) }, () => (roll(2) ? 1 : -1) * (roll(4) ? roll(300) : roll(2 ** 30) * roll(2 ** 20))), packed = Uint8Array.from(ask('pack', xs));
      test(`${way}, packed and back`, ask('unpack', packed), xs);
      // Damaged or made up: a list of numbers, or a plain error, and never anything else.
      const bad = packed.slice(0, roll(3) ? undefined : roll(packed.length + 1));
      for (let k = roll(3); k >= 0 && bad.length; k--) bad[roll(bad.length)] = roll(256);
      const out = ask('unpack', bad);
      test(`${way}, damaged ${[...bad]}`, Array.isArray(out) ? out.every(Number.isSafeInteger) : /^dyor failed: (this isn't a file|this was made by|the bytes stop|there's more|a number is too big)/.test(out), true);
    }
    for (const bad of [[237, 160, 128], [237, 191, 191], [244, 144, 128, 128], [192, 128], [224, 128, 128], [128], [195]]) test(`${way}, not text ${bad}`, ask('text', Uint8Array.from(bad)), "dyor failed: these bytes aren't text");
    const good = ask('pack', [1, 2, 3]);
    for (const [bad, want] of [[[...good, 0], "there's more after the end"], [good.slice(0, -1), 'the bytes stop too early'], [[1, ...good.slice(1)], "this isn't a file of numbers"], [[...good.slice(0, 4), 2, ...good.slice(5)], 'this was made by a newer version'], [[...good.slice(0, 5), 255, 255, 255, 255, 255, 255, 255, 127], 'a number is too big']]) test(`${way}, a file with ${want}`, ask('unpack', Uint8Array.from(bad)), `dyor failed: ${want}`);
    test(`${way}, a few sizes`, ask('pack', [100, 101, 103, 99]).length, 11);
    for (const [x, want] of [['abc', 'hex needs two letters for each byte'], ['zz', "'z' isn't hex"]]) test(`${way}, hex ${x}`, ask('unhex', x), `dyor failed: ${want}`);
  }
  // Loops with no hints, where what comes out of a packed list is small and the answer isn't.
  for (const [name, code, want] of [
    ['a big product of bytes', 'jb f(b: bytes) allin n = 1; airdrop z in 1 jb rotate n = (b[0] * b[0] * b[0] * b[0] + 1) * (b[0] * b[0] * b[0] * b[0] + 1) bj; cashout n bj\nshill f(bytes([255]))', '17878103356269391876'],
    ['a big product of wholes', 'jb f(w: wholes) allin n = 1; airdrop z in 1 jb rotate n = (w[0] * w[0] + 5) * (w[0] - 1) bj; cashout n bj\nshill f(wholes([2000000000]))', '7999999996000000009999999995'],
    ['shifted far', 'jb f(b: bytes) allin n = 0; airdrop z in 1 jb rotate n = (b[0] << 40) + (b[0] << 50) bj; cashout n bj\nshill f(bytes([255]))', String((255n << 40n) + (255n << 50n))],
    ['a big product on the way', 'jb f(b: bytes): whole allin s: whole = 0; airdrop z in 1 jb rotate s = b[0] * b[0] * b[0] * b[0] * b[0] * b[0] * b[0] * b[0] % 1000 bj; cashout s bj\nshill f(bytes([255]))', String(255n ** 8n % 1000n)],
    ['big sums on the way', 'jb f(w: wholes): whole allin s: whole = 0; airdrop z in 1 jb rotate s = (w[0] + w[0]) * (w[0] + w[0]) * (w[0] + w[0]) % 1000 bj; cashout s bj\nshill f(wholes([2000000001]))', String(4000000002n ** 3n % 1000n)],
    ['only shifted, below zero', 'jb f(w: wholes, n: whole): whole allin s: whole = 0; airdrop z in 1 jb rotate s = w[0] >> n bj; cashout s bj\nshill [f(wholes([-5]), 0), f(wholes([-5]), 1), f(wholes([-5]), 63), f(wholes([-5]), 200)]', '[-5, -3, -1, -1]'],
    ['below zero', 'jb f(w: wholes, n: whole): whole allin s: whole = 0; airdrop z in 1 jb rotate s = (w[0] >> 1) * 1000 + (w[1] >> n) bj; cashout s bj\nshill f(wholes([-5, -2000000000]), 40)\nshill f(wholes([-5, -2000000000]), 0)', '-3001\n-2000003000'],
  ]) for (const how of [{}, { compiler, fast: false }, { compiler }]) test(name, start(code, how).output, want);
  const [, code, output] = read('README.md').split(/```\n/).map((s) => s.trim()).filter((s, i) => i % 2 || !i);
  const r = start(code, { modules, compiler });
  test('the example in the guide', [r.output, r.error], [output, null]);
  return { passed, failed };
}
// Often text, so whole letters turn up, and nearly whole ones.
const SOME = [...Buffer.from('gé🚀\ud7ff\ue000'), 192, 224, 237, 160, 240, 144, 244, 143, 191, 128];
const pickText = (roll) => SOME[roll(SOME.length)];
module.exports = { check };
if (require.main === module) { const r = check(+process.argv[2] || undefined, +process.argv[3] || undefined); console.log(`${r.passed} passed, ${r.failed.length} failed`); if (r.failed.length) { console.log(r.failed.slice(0, 6).join('\n')); process.exit(1); } }
