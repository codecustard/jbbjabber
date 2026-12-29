const IN = 196, MID = 40, OUT = 10, ROWS = 32;
let s = 11;
const next = () => { s = s * 16807 % 2147483647; return s / 2147483647; };
const fill = (n, low, high) => Float64Array.from({ length: n }, () => low + next() * (high - low));

const x = fill(ROWS * IN, 0, 1), y = Int32Array.from({ length: ROWS }, (_, i) => i * 7 % 10);
const start1 = fill(IN * MID, -0.1, 0.1), start2 = fill(MID * OUT, -0.1, 0.1);
const w1 = new Float64Array(IN * MID), b1 = new Float64Array(MID), w2 = new Float64Array(MID * OUT), b2 = new Float64Array(OUT);
const g1 = new Float64Array(IN * MID), gb1 = new Float64Array(MID), g2 = new Float64Array(MID * OUT), gb2 = new Float64Array(OUT);
const h = new Float64Array(MID), p = new Float64Array(OUT), back = new Float64Array(MID);

function step(speed) {
  let off = 0;
  for (const g of [g1, gb1, g2, gb2]) g.fill(0);
  for (let r = 0; r < ROWS; r++) {
    for (let j = 0; j < MID; j++) h[j] = b1[j];
    for (let i = 0; i < IN; i++) { const v = x[r * IN + i]; for (let j = 0; j < MID; j++) h[j] += v * w1[i * MID + j]; }
    for (let j = 0; j < MID; j++) h[j] = Math.max(h[j], 0);
    for (let k = 0; k < OUT; k++) p[k] = b2[k];
    for (let j = 0; j < MID; j++) for (let k = 0; k < OUT; k++) p[k] += h[j] * w2[j * OUT + k];

    let top = p[0], sum = 0;
    for (let k = 0; k < OUT; k++) top = Math.max(top, p[k]);
    for (let k = 0; k < OUT; k++) { p[k] = Math.exp(p[k] - top); sum += p[k]; }
    for (let k = 0; k < OUT; k++) p[k] /= sum;
    off -= Math.log(p[y[r]]);

    for (let k = 0; k < OUT; k++) p[k] = (p[k] - (k === y[r] ? 1 : 0)) / ROWS;
    for (let k = 0; k < OUT; k++) gb2[k] += p[k];
    for (let j = 0; j < MID; j++) {
      let sum2 = 0;
      for (let k = 0; k < OUT; k++) { g2[j * OUT + k] += h[j] * p[k]; sum2 += w2[j * OUT + k] * p[k]; }
      back[j] = h[j] > 0 ? sum2 : 0;
      gb1[j] += back[j];
    }
    for (let i = 0; i < IN; i++) { const v = x[r * IN + i]; for (let j = 0; j < MID; j++) g1[i * MID + j] += v * back[j]; }
  }
  for (const [w, g] of [[w1, g1], [b1, gb1], [w2, g2], [b2, gb2]]) for (let i = 0; i < w.length; i++) w[i] -= speed * g[i];
  return off / ROWS;
}

let off = 0;
bench(() => {
  w1.set(start1); b1.fill(0); w2.set(start2); b2.fill(0);
  for (let i = 0; i < 10; i++) off = step(0.05);
}, () => off);
