function make(n, by) {
  const m = new Float64Array(n * n);
  for (let i = 0; i < n * n; i++) m[i] = (i * by % 97) / 97;
  return m;
}
function multiply(a, b, n) {
  const out = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let sum = 0;
      for (let k = 0; k < n; k++) sum += a[i * n + k] * b[k * n + j];
      out[i * n + j] = sum;
    }
  }
  return out;
}

const a = make(160, 31), b = make(160, 57);
let c;
bench(() => { c = multiply(a, b, 160); }, () => c.reduce((total, x, i) => total + x * (i % 7), 0));
