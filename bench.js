// How fast is it? node bench.js
const { start } = require('./js/jbbj.js');
const compiler = require('./js/compile.js');
const JOBS = {
  'whole number loop, 10M': 'allin n = 0; airdrop i in 10000000 jb rotate n = (n + i * 3) % 1000003 bj; shill n',
  'decimal loop, 5M': 'allin x = 0.1; airdrop i in 5000000 jb rotate x = x * 0.999 + 0.25 bj; shill x',
  'matrices, lists, 120 x 120': `jb make(n) allin m = []; airdrop i in n jb allin r = []; airdrop j in n jb push(r, (i * j % 7) / 7.0) bj; push(m, r) bj; cashout m bj
    allin a = make(120); allin b = make(120); allin s = 0.0
    airdrop i in 120 jb airdrop j in 120 jb allin t = 0.0; airdrop k in 120 jb rotate t += a[i][k] * b[k][j] bj; rotate s += t bj bj; shill s`,
  'matrices, packed, 120 x 120': `jb make(n) allin m = decimals(n * n); airdrop i in n * n jb rotate m[i] = (i / n * (i % n) % 7) / 7.0 bj; cashout m bj
    jb multiply(a, b, n)
      allin out = decimals(n * n)
      airdrop i in n jb airdrop j in n jb
        allin t = 0.0
        airdrop k in n jb rotate t += a[i * n + k] * b[k * n + j] bj
        rotate out[i * n + j] = t
      bj bj
      cashout out
    bj
    allin c = multiply(make(120), make(120), 120); allin s = 0.0; airdrop v in c jb rotate s += v bj; shill s`,
  'matrices, hints, 120 x 120': `jb make(n: whole): decimals allin m = decimals(n * n); airdrop i in n * n jb rotate m[i] = (i / n * (i % n) % 7) / 7.0 bj; cashout m bj
    jb multiply(a: decimals, b: decimals, n: whole): decimals
      allin out = decimals(n * n)
      airdrop i in n jb airdrop j in n jb
        allin t = 0.0
        airdrop k in n jb rotate t += a[i * n + k] * b[k * n + j] bj
        rotate out[i * n + j] = t
      bj bj
      cashout out
    bj
    allin c = multiply(make(120), make(120), 120); allin s = 0.0; airdrop v in c jb rotate s += v bj; shill s`,
  'fields and calls, hints, 2M': `mint V(x: decimal, y: decimal, vx: decimal = 1.5, vy: decimal = 0.5)
    jb move(v: V, dt: decimal) rotate v.x += v.vx * dt; rotate v.y += v.vy * dt bj
    allin v = V(0, 0); airdrop i in 2000000 jb move(v, 0.016) bj; shill v`,
  'fields and calls, 2M': `mint V(x, y, vx = 1.5, vy = 0.5)
    jb move(v, dt) rotate v.x += v.vx * dt; rotate v.y += v.vy * dt bj
    allin v = V(0.0, 0.0); airdrop i in 2000000 jb move(v, 0.016) bj; shill v`,
  'fib(30)': 'jb fib(n) ape n < 2 jb cashout n bj; cashout fib(n - 1) + fib(n - 2) bj; shill fib(30)',
};
for (const [name, code] of Object.entries(JOBS)) {
  let best = Infinity, r;
  for (let i = 0; i < 3; i++) {
    const t = process.hrtime.bigint();
    r = start(code, { compiler, liquidity: 1e12 });
    best = Math.min(best, Number(process.hrtime.bigint() - t) / 1e6);
  }
  console.log(`${name.padEnd(30)} ${best.toFixed(0).padStart(5)} ms   ${r.error || r.output}`);
}
