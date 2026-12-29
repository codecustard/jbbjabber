// JBBJTorch against answers from PyTorch (torch-answers.py), then learning, saving, and mistakes.
const fs = require('fs'), path = require('path');
const { start } = require('../js/jbbj.js'), compiler = require('../js/compile.js');
const modules = { jbbjtorch: fs.readFileSync(path.join(__dirname, '../torch/jbbjtorch.jbbj'), 'utf8') };
const right = JSON.parse(fs.readFileSync(path.join(__dirname, 'torch.json'), 'utf8'));

const GRADS = `fork "jbbjtorch" as t
jb fill(r, c, k)
  allin p = t.param(r, c, 0)
  airdrop i in r jb airdrop j in c jb rotate p.v[i * c + j] = sin(i * 1.7 + j * 0.9 + k) bj bj
  cashout p
bj
allin answers = wholes([2, 0, 1])
jb case(name, f, shapes)
  allin ps = []
  airdrop k in len(shapes) jb push(ps, fill(shapes[k][0], shapes[k][1], k)) bj
  allin off = f(ps)
  t.backward(off)
  out(name, [off.v[0], map(ps, jb (p) cashout p.g bj)])
bj
jb net(p) cashout t.loss(t.linear(t.tanh(t.linear(t.relu(t.linear(p[0], p[1], p[2])), p[3], p[4])), p[5], p[6]), answers) bj
allin deep = [[3, 5], [5, 6], [1, 6], [6, 4], [1, 4], [4, 3], [1, 3]]
case("linear", jb (p) cashout t.sum(t.linear(p[0], p[1], p[2])) bj, [[3, 4], [4, 2], [1, 2]])
case("matmul", jb (p) allin m = t.matmul(p[0], p[1]); cashout t.mean(t.times(m, m)) bj, [[3, 4], [4, 2]])
case("add row", jb (p) cashout t.sum(t.times(t.add(p[0], p[1]), p[0])) bj, [[3, 4], [1, 4]])
case("minus one", jb (p) cashout t.mean(t.times(t.minus(p[0], p[1]), t.minus(p[0], p[1]))) bj, [[3, 4], [1, 1]])
case("times itself", jb (p) cashout t.sum(t.times(t.times(p[0], p[0]), p[0])) bj, [[3, 4]])
case("relu", jb (p) cashout t.sum(t.times(t.relu(p[0]), p[0])) bj, [[3, 4]])
case("tanh", jb (p) cashout t.sum(t.tanh(p[0])) bj, [[3, 4]])
case("sigmoid", jb (p) cashout t.mean(t.times(t.sigmoid(p[0]), p[0])) bj, [[3, 4]])
case("which", jb (p) cashout t.loss(p[0], answers) bj, [[3, 4]])
case("numbers", jb (p) cashout t.loss(p[0], p[1]) bj, [[3, 4], [3, 4]])
case("deep", net, deep)
airdrop way in ["adam", "sgd"] jb
  allin ps = []
  airdrop k in len(deep) jb push(ps, fill(deep[k][0], deep[k][1], k)) bj
  allin improve = t.sgd(slice(ps, 1, 7))
  ape way == "adam" jb rotate improve = t.adam(slice(ps, 1, 7)) bj
  allin losses = []
  airdrop i in 20 jb
    allin off = net(ps)
    push(losses, off.v[0])
    t.backward(off)
    improve(0.05)
  bj
  out(way, [losses, ps[1].v])
bj`;

const LEARN = `fork "jbbjtorch" as t
seed(3)
allin x = [[0, 0], [0, 1], [1, 0], [1, 1]]
allin y = wholes([0, 1, 1, 0])
airdrop bend in ["relu", "tanh", "sigmoid"] jb
  allin ai = t.network([2, 12, 2], bend)
  t.train(ai, x, y, 400, 0.03)
  shill $"{bend} {t.score(ai, x, y)} {map(x, jb (q) cashout t.guess(ai, q) bj)}"
  allin again = t.unpack(t.pack(ai))
  shill $"kept {t.score(again, x, y)} {t.pack(again) == t.pack(ai)}"
bj
nfa Answers that are numbers: learn y = 3x - 1.
allin xs = decimals(40)
allin ys = decimals(40)
airdrop i in 40 jb rotate xs[i] = i / 20.0 - 1; rotate ys[i] = xs[i] * 3 - 1 bj
allin line = t.network([1, 1])
t.train(line, xs, ys, 200, 0.05, 8)
shill map([0.5, -2], jb (q) cashout fixed(t.ask(line, [q])[0], 2) bj)
nfa Using a net halfway through your own steps doesn't upset them, and nor does a mistake.
allin a = t.tensor([[1, 2]])
allin w = t.param(2, 1)
degen jb t.train(line, xs, [1]) bj cooked e jb shill "caught" bj
degen jb t.train(t.network([1, 1]), decimals([1]), [10.0], 9, 1000000000000000000000000000000.0 * 1000000000000000000000000000000.0 * 1000000000000000000000000000000.0 * 1000000000000000000000000000000.0 * 1000000000000000000000000000000.0 * 1000000000000000000000000000000.0) bj cooked e jb ape find(e, "lower speed") != rekt jb shill "blew up" bj bj
allin off = t.sum(t.matmul(a, w))
t.guess(line, [1])
t.backward(off)
shill w.g`;
const LEARNED = `relu 1.0 [0, 1, 1, 0]
kept 1.0 bullish
tanh 1.0 [0, 1, 1, 0]
kept 1.0 bullish
sigmoid 1.0 [0, 1, 1, 0]
kept 1.0 bullish
["0.50", "-7.00"]
caught
blew up
[1.0, 2.0]`;

const MISTAKES = [
  ['t.linear(t.param(2, 3), t.param(4, 5), t.param(1, 5))', "these don't fit: 2 by 3, then 4 by 5. The 3 and the 4 have to match"],
  ['t.linear(t.param(2, 3), t.param(3, 5), t.param(1, 4))', 'the b has to be 1 by 5, got 1 by 4'],
  ['t.add(t.param(2, 3), t.param(3, 2))', 'add needs two of the same shape, got 2 by 3 and 3 by 2'],
  ['t.backward(t.param(2, 2))', 'backward starts from one number, like a loss. This is 2 by 2'],
  ['t.backward(t.sum(t.tensor([1, 2])))', 'nothing that made this can learn'],
  ['t.tensor([[1, 2], [3]])', 'every row needs the same length'],
  ['t.tensor([1, 2, 3], 2)', "3 numbers don't cut into rows of 2"],
  ['t.loss(t.param(2, 3), wholes([0, 3]))', "answer 3 doesn't exist, they go from 0 to 2"],
  ['t.loss(t.param(2, 3), wholes([0]))', '2 rows but 1 answers'],
  ['t.train(t.network([2, 3]), [[1, 2], [3, 4]], wholes([1]))', '2 examples but 1 answers'],
  ['t.guess(t.network([2, 3]), [1, 2, 3])', "3 numbers don't cut into rows of 2"],
  ['t.network([5])', 'a net needs at least a size in and a size out'],
  ['t.network([5, 2], "gelu")', 'bend is relu, tanh or sigmoid'],
  ['t.unpack("2 2|relu|1 2")', "this isn't a packed net"],
];

function check() {
  let passed = 0;
  const failed = [], learned = [];
  const test = (name, ok, more = '') => { if (ok) passed++; else failed.push(`torch: ${name}\n  ${more}`); };
  const plain = (v) => (v === null || typeof v !== 'object' ? v : 'v' in v ? v.v : [...v].map(plain));
  for (const [way, how] of [['interpreter', {}], ['js', { compiler, fast: false }], ['fast', { compiler }]]) {
    const got = {};
    const r = start(GRADS, { ...how, modules, liquidity: 1e8, natives: { out: [2, ([k, v]) => { got[k] = plain(v); return null; }] } });
    test(`${way} runs`, !r.error, r.error);
    for (const [name, want] of Object.entries(right)) {
      const a = (got[name] || []).flat(9), b = Object.values(want).flat(9);
      const worst = Math.max(...b.map((v, i) => Math.abs(v - a[i])));
      test(`${way} ${name} matches PyTorch`, a.length === b.length && worst < 1e-12, `off by ${worst}`);
    }
    if (way === 'interpreter') continue; // slow
    const l = start(LEARN, { ...how, modules, liquidity: 1e9 });
    learned.push(l.output);
    test(`${way} learns`, !l.error && l.output === LEARNED, `${l.error}\n${l.output}`);
  }
  test('js and fast learn the same', learned[0] === learned[1]);
  for (const [code, want] of MISTAKES) {
    const r = start(`fork "jbbjtorch" as t\n${code}`, { compiler, modules, liquidity: 1e7 });
    test(code, r.error && r.error.startsWith(`dyor failed: ${want} (line`), r.error);
  }
  return { passed, failed };
}
module.exports = { check, modules };
if (require.main === module) {
  const { passed, failed } = check();
  console.log(`${passed} passed, ${failed.length} failed`);
  if (failed.length) { console.log(failed.join('\n')); process.exitCode = 1; }
}
