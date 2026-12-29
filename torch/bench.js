// One training step (guess, work out the way back, nudge), in microseconds.
// node torch/bench.js    and    python3 torch/bench.py    for PyTorch on the same nets
const { start } = require('../js/jbbj.js'), compiler = require('../js/compile.js'), { modules } = require('../tests/torch.js');
for (const [sizes, batch, steps] of [[[196, 40, 10], 1, 3000], [[196, 40, 10], 32, 600], [[784, 128, 10], 32, 60], [[784, 1024, 10], 128, 3]]) {
  const code = `fork "jbbjtorch" as torch
seed(1)
allin ai = torch.network([${sizes}], "relu", "sgd")
allin x = decimals(${batch * sizes[0]})
allin y = wholes(${batch})
airdrop i in len(x) jb rotate x[i] = random(0.01, 1.0) bj
airdrop i in ${batch} jb rotate y[i] = i % 10 bj
go(jb () airdrop i in ${steps} jb torch.train(ai, x, y, 1, 0.01, ${batch}) bj bj)`;
  const row = [];
  for (const fast of [false, true]) {
    let f, best = Infinity;
    const s = start(code, { compiler, modules, fast, liquidity: 1e12, natives: { go: [1, ([g]) => { f = g; return null; }] } });
    if (s.error) throw new Error(s.error);
    for (let i = 0; i < 7; i++) { const t = performance.now(), r = s.callAgain(f, []); if (r.error) throw new Error(r.error); best = Math.min(best, performance.now() - t); }
    row.push((best * 1000) / steps);
  }
  console.log(`${sizes.join('-').padEnd(12)} ${String(batch).padStart(4)} at a time   JavaScript ${row[0].toFixed(0).padStart(7)}   fast lane ${row[1].toFixed(0).padStart(7)}`);
}
