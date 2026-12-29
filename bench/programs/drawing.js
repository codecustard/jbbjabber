const px = new Array(320 * 240).fill(0), inks = new Map();
let solid = 1;
function ink(c) {
  let n = inks.get(c);
  if (n === undefined) inks.set(c, n = parseInt(c.slice(1), 16));
  return n;
}
function mix(under, over, a) {
  const b = 256 - a;
  const red = Math.floor(((under >> 16) * b + (over >> 16) * a) / 256);
  const green = Math.floor(((under >> 8) % 256 * b + (over >> 8) % 256 * a) / 256);
  const blue = Math.floor((under % 256 * b + over % 256 * a) / 256);
  return red * 65536 + green * 256 + blue;
}
function fill(x0, y0, x1, y1, c) {
  if (x0 < 0) x0 = 0;
  if (y0 < 0) y0 = 0;
  if (x1 > 320) x1 = 320;
  if (y1 > 240) y1 = 240;
  const wide = x1 - x0;
  if (wide <= 0) return;
  const a = solid < 1 ? Math.floor(solid * 256) : 256;
  for (; y0 < y1; y0++) {
    let i = y0 * 320 + x0;
    const stop = i + wide;
    if (a === 256) for (; i < stop; i++) px[i] = c;
    else for (; i < stop; i++) px[i] = mix(px[i], c, a);
  }
}
const rect = (x, y, w, h, color) => fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), ink(color));
function circle(x, y, r, color) {
  const c = ink(color), stop = Math.min(240, Math.round(y + r));
  for (let row = Math.max(0, Math.round(y - r)); row < stop; row++) {
    const dy = row + 0.5 - y, half = Math.sqrt(Math.max(0, r * r - dy * dy));
    fill(Math.round(x - half), row, Math.round(x + half), row + 1, c);
  }
}
function line(x1, y1, x2, y2, color) {
  const c = ink(color), n = Math.max(1, Math.round(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))));
  const dx = (x2 - x1) / n, dy = (y2 - y1) / n;
  for (let i = 0; i < Math.min(n, 2000) + 1; i++) {
    const x = Math.floor(x1 + dx * i), y = Math.floor(y1 + dy * i);
    fill(x, y, x + 1, y + 1, c);
  }
}

function picture() {
  fill(0, 0, 320, 240, ink('#101018'));
  for (let i = 0; i < 40; i++) rect(i * 37 % 300, i * 53 % 220, 24, 16, '#3f9b4f');
  for (let i = 0; i < 30; i++) circle(10.3 + i * 10, 120.2 + i % 5 * 20, 6 + i % 7, '#ffd60a');
  solid = 0.5;
  for (let i = 0; i < 10; i++) rect(i * 30, 40 + i * 12, 60, 40, '#e10600');
  solid = 1;
  for (let i = 0; i < 20; i++) line(0, i * 12, 319, 239 - i * 12, '#fffdf5');
}
bench(picture, () => px.reduce((check, c) => (check * 31 + c) % 1000003, 0));
