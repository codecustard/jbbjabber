// Loads the WebAssembly, either kind, and calls it with jbbj style errors.
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync } = require('child_process');
const { lower, ERRORS } = require('./lower.js');
const { toC } = require('./c.js');
const { toWasm, SITES } = require('./wasm.js');
const FLAGS = ['-O2', '-fwrapv', '-ffp-contract=off'];

function viaC(ir, extra = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jbbj-'));
  fs.writeFileSync(path.join(dir, 'a.c'), toC(ir));
  execFileSync('clang', ['--target=wasm32', '-nostdlib', '-ffreestanding', '-mbulk-memory', ...FLAGS, ...extra, '-Wno-everything', '-Wl,--no-entry,--export=__heap_base,--export-memory', '-o', path.join(dir, 'a.wasm'), path.join(dir, 'a.c')]);
  return fs.readFileSync(path.join(dir, 'a.wasm'));
}

function load(bytes, ir) {
  const x = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports, direct = !!x.$steps;
  const start = direct ? x.$heap.value : x.mark();
  // Lists go in as copies and come out as copies.
  const put = (xs) => {
    const size = xs.BYTES_PER_ELEMENT, at = direct ? x.$make(BigInt(xs.length), BigInt(size)) : x.alloc(xs.length * size, xs.length);
    new xs.constructor(x.memory.buffer, at + 8, xs.length).set(xs);
    return at;
  };
  return (name, args, limit = 1e6) => {
    const f = ir.funcs.find((g) => g.name === name);
    if (direct) { x.$steps.value = 0n; x.$limit.value = BigInt(limit); x.$depth.value = 0; x.$code.value = 0; x.$heap.value = start; } else { x.release(start); x.begin(limit); }
    const given = args.map((a) => (typeof a === 'object' ? put(a) : a));
    try {
      const r = x[name](...given);
      if (f.ret !== 'w' && f.ret !== 'd') return { value: f.ret === 'b' ? !!r : r };
      const Kind = f.ret === 'd' ? Float64Array : Int32Array, n = Number(new BigInt64Array(x.memory.buffer, r, 1)[0]);
      return { value: new Kind(x.memory.buffer, r + 8, n).slice() };
    } catch (e) {
      const what = direct ? (k) => Number([x.$code, x.$line, x.$ea, x.$eb, x.$depth][k].value) : x.what;
      if (!(e instanceof WebAssembly.RuntimeError) || !what(0)) throw e;
      const depth = what(4), sites = direct && new Int32Array(x.memory.buffer, SITES, 2 * depth);
      const trail = Array.from({ length: depth }, (_, i) => { const at = 2 * (depth - 1 - i), g = (k) => (direct ? sites[k] : what(6 + k)); return [ir.funcs[g(at)].name, g(at + 1)]; });
      return { error: `${ERRORS[what(0)](what(2), what(3))} (line ${what(1)})`, trail };
    }
  };
}
module.exports = { lower, toC, toWasm, viaC, load, FLAGS };
