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
  blocks(test, roll);
  const [, code, output] = read('README.md').split(/```\n/).map((s) => s.trim()).filter((s, i) => i % 2 || !i);
  const r = start(code, { modules, compiler });
  const guide = read('README.md').split('```\n');
  test('the block in the guide', start(read('check-block.jbbj'), { modules: { ...modules, block: read('block.jbbj') }, compiler }).output, guide[guide.findIndex((x) => x.startsWith('Version'))].trim());
  test('the example in the guide', [r.output, r.error], [output, null]);
  return { passed, failed };
}
// Real blocks: height, hash and header, the same from blockstream.info and mempool.space.
const BLOCKS = [
  [0, '000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f', '0100000000000000000000000000000000000000000000000000000000000000000000003ba3edfd7a7b12b27ac72c3e67768f617fc81bc3888a51323a9fb8aa4b1e5e4a29ab5f49ffff001d1dac2b7c'],
  [125552, '00000000000000001e8d6829a8a21adc5d38d0a473b144b6765798e61f98bd1d', '0100000081cd02ab7e569e8bcd9317e2fe99f2de44d49ab2b8851ba4a308000000000000e320b6c2fffc8d750423db8b1eb942ae710e951ed797f7affc8892b0f1fc122bc7f5d74df2b9441a42a14695'],
  [500000, '00000000000000000024fb37364cbf81fd49cc2d51c09c75c35433c3a1945d04', '000000201929eb850a74427d0440cf6b518308837566cd6d0662790000000000000000001f6231ed3de07345b607ec2a39b2d01bec2fe10dfb7f516ba4958a42691c95316d0a385a459600185599fc5c'],
  [700000, '0000000000000000000590fc0f3eba193a278534220b2b37e9849e1a770ca959', '04e0ff3feb36c62f0471cee034811019e43b14f459b50e00cea30a000000000000000000659cecf4a06ed500031b741384e87d40ce5c16c3ec8c09b09ffe4b863c218d1f282d3c61e4480f17d767c2ab'],
  [840000, '0000000000000000000320283a032748cef8227873ff4872689bf23f1cda83a5', '00e05f2aab948491071265ad552351d0ad625745668da54b0172010000000000000000004f89a5d73bd4d4887f25981fe81892ccafda10c27f52d6f3dd28183a7c411b03b7072366194203177d9863ea'],
];
// What a header says, worked out by Node.
function parts(hex) {
  const b = Buffer.from(hex, 'hex'), back = (x) => Buffer.from(x).reverse().toString('hex');
  return [b.readUInt32LE(0), back(b.subarray(4, 36)), back(b.subarray(36, 68)), b.readUInt32LE(68), b.readUInt32LE(72), b.readUInt32LE(76)];
}
function blocks(test, roll) {
  const program = read('check-block.jbbj'), all = { ...modules, block: read('block.jbbj') }, show = (input) => { const r = start(program, { modules: all, compiler, input }); return r.error || r.output; };
  let given = '', got = null, f = null;
  const r = start('fork "block"\nkeep(jb () allin h = header(arg()); give([h.version, h.before, h.contents, h.time, h.bits, h.nonce, time_text(h.time)]) bj)', { modules: all, compiler, liquidity: 1e12, natives: { arg: [0, () => given], give: [1, ([v]) => { got = v; return null; }], keep: [1, ([v]) => { f = v; return null; }] } });
  const ask = (hex) => { given = hex; const e = r.callAgain(f, []).error; return e || got; };
  const time = (t) => { const d = new Date(t * 1000), at = (o) => d.toLocaleString('en-US', { timeZone: 'UTC', ...o }); return `${at({ dateStyle: 'long' })}, ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`; };
  for (const [height, , hex] of BLOCKS) test(`block ${height}`, ask(hex), [...parts(hex), time(parts(hex)[3])]);
  for (let i = 0; i < 200; i++) { const hex = Buffer.from(Uint8Array.from({ length: 80 }, () => roll(256))).toString('hex'); test('a made-up header', ask(hex), [...parts(hex), time(parts(hex)[3])]); }
  // The check itself, against one written here. compact: the rules of Bitcoin Core's SetCompact.
  const twice = (hex) => { const h = (b) => crypto.createHash('sha256').update(b).digest(); return h(h(Buffer.from(hex, 'hex'))).reverse().toString('hex'); };
  const compact = (bits) => { const size = bits >>> 24, word = BigInt(bits & 0x7fffff); const n = size <= 3 ? word >> BigInt(8 * (3 - size)) : word << BigInt(8 * (size - 3)); return bits & 0x800000 || n === 0n || n > 0xffffn << 208n ? null : n; };
  let see = null;
  const s = start('fork "block"\nkeep(jb () allin h = header(arg()); allin t = target(h); allin n = bearish; ape t != rekt jb rotate n = tries(h) bj; give([block_hash(h), t, is_worked(h), n]) bj)', { modules: all, compiler, liquidity: 1e13, natives: { arg: [0, () => given], give: [1, ([v]) => { got = v; return null; }], keep: [1, ([v]) => { see = v; return null; }] } });
  const look = (hex) => { given = hex; const e = s.callAgain(see, []).error; return e || got.map(String); };
  const want = (hex) => { const hash = twice(hex), most = compact(parts(hex)[4]), ok = most !== null && BigInt(`0x${hash}`) <= most; return [hash, String(most), String(ok), most === null ? 'false' : String(2n ** 256n / (most + 1n))]; };
  let caught = 0;
  for (const [height, hash, hex] of BLOCKS) {
    test(`block ${height} is real`, [look(hex), look(hex)[0], look(hex)[2], show(hex).includes('so the work is real')], [want(hex), hash, 'true', true]);
    for (let at = 0; at < 80; at++) { const b = Buffer.from(hex, 'hex'); b[at] ^= 1 << roll(8); const bad = b.toString('hex'); test(`block ${height} with byte ${at} changed`, look(bad), want(bad)); if (look(bad)[2] === 'false') caught++; }
  }
  test('every changed byte is caught', caught, 400);
  // Targets of every size, and ones that aren't allowed.
  const first = Buffer.from(BLOCKS[0][2], 'hex');
  for (const bits of [0x1d00ffff, 0x1d010000, 0x1e0000ff, 0x1c7fffff, 0x1c800000, 0x1d800001, 0, 0x01000000, 0x017f0000, 0x01007fff, 0x0200ff00, 0x03123456, 0x04123456, 0x20000001, 0xff123456, 0x1d000000, ...Array.from({ length: 100 }, () => (roll(34) * 2 ** 24) + roll(2 ** 24))]) { first.writeUInt32LE(bits, 72); test(`target ${bits.toString(16)}`, look(first.toString('hex')), want(first.toString('hex'))); }
  test('a changed one, in words', show(`02${BLOCKS[0][2].slice(2)}`).split('\n').at(-1), "It isn't, so this is not a real block. Something in it was changed.");
  test('a made-up target, in words', show(BLOCKS[0][2].replace('ffff001d', 'ffff0020')).split('\n').at(-1), "Not a real block. Its target is one Bitcoin doesn't allow.");
  test('the first block, when none is given', show('').split('\n')[1], 'Block before  none, this is the first one');
  test('spaces and capitals are fine', show(` ${BLOCKS[1][2].toUpperCase().replace(/.{20}/g, '$& ')}\n`), show(BLOCKS[1][2]));
  for (const [bad, why] of [[BLOCKS[0][2].slice(1), 'a header is 160 letters and numbers, and this is 159'], [`${BLOCKS[0][2]}00`, 'a header is 160 letters and numbers, and this is 162'], ['gm', "'g' can't be in a header. It's only 0 to 9 and a to f"], [`${BLOCKS[0][2].slice(0, -1)}é`, "'é' can't be in a header. It's only 0 to 9 and a to f"]]) test(`not a header: ${bad.slice(0, 9)}`, show(bad), `That isn't a block header: ${why}.`);
}

// Often text, so whole letters turn up, and nearly whole ones.
const SOME = [...Buffer.from('gé🚀\ud7ff\ue000'), 192, 224, 237, 160, 240, 144, 244, 143, 191, 128];
const pickText = (roll) => SOME[roll(SOME.length)];
module.exports = { check };
if (require.main === module) { const r = check(+process.argv[2] || undefined, +process.argv[3] || undefined); console.log(`${r.passed} passed, ${r.failed.length} failed`); if (r.failed.length) { console.log(r.failed.slice(0, 6).join('\n')); process.exit(1); } }
