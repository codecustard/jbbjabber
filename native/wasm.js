// Writes lowered functions straight to WebAssembly, with no C compiler, so it can
// run in a browser on whatever someone just typed.
const { BROKE, DEEP, MAX_CALLS } = require('./lower.js');
const TYPE = { i: 0x7e, f: 0x7c, b: 0x7f, w: 0x7f, d: 0x7f };
const OPS = {
  i: { add: 0x7c, sub: 0x7d, mul: 0x7e, div: 0x7f, rem: 0x81, or64: 0x84, shr: 0x88, eq: 0x51, ne: 0x52, lt: 0x53, ltu: 0x54, gt: 0x55, le: 0x57, leu: 0x58, ge: 0x59 },
  f: { add: 0xa0, sub: 0xa1, mul: 0xa2, div: 0xa3, eq: 0x61, ne: 0x62, lt: 0x63, gt: 0x64, le: 0x65, ge: 0x66 },
};
const u = (n) => { const out = []; do { let b = n & 127; n >>>= 7; out.push(n ? b | 128 : b); } while (n); return out; };
const s = (v) => { v = BigInt(v); const out = []; for (;;) { const b = Number(v & 127n); v >>= 7n; if ((v === 0n && !(b & 64)) || (v === -1n && b & 64)) { out.push(b); return out; } out.push(b | 128); } };
const f64 = (v) => [...new Uint8Array(new Float64Array([v]).buffer)];
const text = (t) => [...u(t.length), ...Buffer.from(t)];
const vec = (xs) => [...u(xs.length), ...xs.flat()];
const section = (id, body) => [id, ...u(body.length), ...body];

// Globals, in order. The page reads the last ones to find out what went wrong.
const G = { steps: 0, limit: 1, depth: 2, heap: 3, code: 4, line: 5, ea: 6, eb: 7 };
const SITES = 16, HEAP = SITES + 8 * MAX_CALLS;

function toWasm({ funcs }) {
  // Two helpers first, then the functions, then a way in from outside for each.
  const FAIL = 0, MAKE = 1, ids = new Map(funcs.map((f, i) => [f.name, i]));
  const types = [], type = (ps, r) => { const k = JSON.stringify([ps, r]); if (!types.includes(k)) types.push(k); return types.indexOf(k); };
  const i64 = (v) => [0x42, ...s(v)], i32 = (v) => [0x41, ...s(v)];
  const gget = (g) => [0x23, G[g]], gset = (g) => [0x24, G[g]];
  const loop = []; // how many blocks deep each open loop's exits are
  let deep = 0;

  function expr(x) {
    switch (x.op) {
      case 'const': return x.t === 'f' ? [0x44, ...f64(x.v)] : x.t === 'i' ? i64(x.v) : i32(x.v);
      case 'get': return [0x20, ...u(x.n)];
      case 'seq': return [...x.stmts.flatMap(stmt), ...expr(x.x)];
      case 'toF': return [...expr(x.a), 0xb9];
      case 'not': return [...expr(x.a), 0x45];
      case 'neg': return [...expr(x.a), 0x9a];
      case 'abs': return [...expr(x.a), 0x99];
      case 'and': case 'or': {
        const a = expr(x.a); deep++; const b = expr(x.b); deep--;
        return x.op === 'and' ? [...a, 0x04, 0x7f, ...b, 0x05, ...i32(0), 0x0b] : [...a, 0x04, 0x7f, ...i32(1), 0x05, ...b, 0x0b];
      }
      case 'pick': return [...expr(x.a), ...expr(x.b), ...expr(x.c), 0x1b];
      case 'len': return [...expr(x.a), 0x29, 3, 0];
      case 'load': return [...place(x), ...(x.t === 'f' ? [0x2b, 3, 8] : [0x34, 2, 8])];
      case 'make': return [...expr(x.n), ...i64(x.t === 'd' ? 8 : 4), 0x10, MAKE];
      case 'call': return [...x.args.flatMap(expr), ...enter(ids.get(x.name), x.line), 0x10, ...u(2 + ids.get(x.name)), ...leave];
      default: return [...expr(x.a), ...expr(x.b), OPS[x.a.t][x.op]];
    }
  }
  const place = (x) => [...expr(x.a), ...expr(x.i), 0xa7, ...i32((x.t === 'f' || x.t === 'd') ? 3 : 2), 0x74, 0x6a];
  const enter = (id, line) => [...gget('depth'), ...i32(MAX_CALLS), 0x4e, 0x04, 0x40, ...i32(DEEP), ...i32(line), ...i64(0), ...i64(0), 0x10, FAIL, 0x0b,
    ...gget('depth'), ...i32(3), 0x74, ...i64(BigInt(line) << 32n | BigInt(id)), 0x37, 3, ...u(SITES), ...gget('depth'), ...i32(1), 0x6a, ...gset('depth')];
  const leave = [...gget('depth'), ...i32(1), 0x6b, ...gset('depth')];
  const broke = (line) => [0x04, 0x40, ...i32(BROKE), ...i32(line), ...i64(0), ...i64(0), 0x10, FAIL, 0x0b];
  const inside = (xs) => { deep++; const out = xs.flatMap(stmt); deep--; return out; };
  function stmt(x) {
    switch (x.op) {
      case 'set': return [...expr(x.x), 0x21, ...u(x.n)];
      case 'do': return [...expr(x.x), 0x1a];
      case 'block': return x.body.flatMap(stmt);
      case 'fail': return [...i32(x.code), ...i32(x.line), ...expr(x.a), ...expr(x.b), 0x10, FAIL, 0x00];
      case 'tick': return [...(x.by ? [...expr(x.n), ...gget('limit'), 0x55, ...broke(x.line)] : []),
        ...gget('steps'), ...expr(x.n), ...(x.by ? [...i64(x.by), 0x7e] : []), 0x7c, ...gset('steps'), ...gget('steps'), ...gget('limit'), 0x55, ...broke(x.line)];
      case 'if': return [...expr(x.c), 0x04, 0x40, ...inside(x.yes), ...(x.no.length ? [0x05, ...inside(x.no)] : []), 0x0b];
      case 'loop': {
        // block { loop { if not c, leave. block { body } step. again } }
        deep += 2;
        const c = expr(x.c);
        loop.push(deep);
        const body = inside(x.body);
        loop.pop();
        const step = x.step.flatMap(stmt);
        deep -= 2;
        return [0x02, 0x40, 0x03, 0x40, ...c, 0x45, 0x0d, 1, 0x02, 0x40, ...body, 0x0b, ...step, 0x0c, 0, 0x0b, 0x0b];
      }
      case 'store': return [...place(x), ...expr(x.x), ...(x.t === 'd' ? [0x39, 3, 8] : [0x3e, 2, 8])];
      case 'return': return [...expr(x.x), 0x0f];
      case 'break': return [0x0c, ...u(deep - loop.at(-1) + 1)];
      case 'continue': return [0x0c, ...u(deep - loop.at(-1) - 1)];
    }
  }
  const code = (locals, body) => { const b = [...vec(locals.map((t) => [1, TYPE[t]])), ...body, 0x0b]; return [...u(b.length), ...b]; };
  const kinds = (f) => f.params.map((n) => f.locals[n]), outer = (t) => (t === 'i' ? 'f' : t);

  const sigs = [type(['b', 'b', 'i', 'i'], ''), type(['i', 'i'], 'b')], codes = [
    code([], [0x20, 0, ...gset('code'), 0x20, 1, ...gset('line'), 0x20, 2, ...gset('ea'), 0x20, 3, ...gset('eb'), 0x00]),
    // make(n, size): takes the next free piece of memory, grows it if needed, clears it, and writes n first.
    code(['i', 'b'], [...gget('heap'), 0x22, 3,
      0xad, 0x20, 0, 0x20, 1, 0x7e, ...i64(15), 0x7c, ...i64(-8), 0x83, 0x7c, 0x22, 2, 0xa7, ...gset('heap'),
      0x20, 2, 0x3f, 0, 0xad, ...i64(16), 0x86, 0x7d, 0x21, 2,
      0x20, 2, ...i64(0), 0x55, 0x04, 0x40, 0x20, 2, ...i64(65535), 0x7c, ...i64(16), 0x88, 0xa7, 0x40, 0, ...i32(-1), 0x46, 0x04, 0x40, 0x00, 0x0b, 0x0b,
      0x20, 3, ...i32(0), 0x20, 0, 0x20, 1, 0x7e, 0xa7, ...i32(8), 0x6a, 0xfc, 11, 0,
      0x20, 3, 0x20, 0, 0x37, 3, 0, 0x20, 3]),
  ];
  for (const f of funcs) {
    sigs.push(type(kinds(f), f.ret));
    codes.push(code(f.locals.slice(f.params.length), [...f.body.flatMap(stmt), 0x00]));
  }
  for (const f of funcs) {
    sigs.push(type(kinds(f).map(outer), outer(f.ret)));
    codes.push(code([], [...enter(ids.get(f.name), 0), ...kinds(f).flatMap((t, i) => [0x20, ...u(i), ...(t === 'i' ? [0xb0] : [])]), 0x10, ...u(2 + ids.get(f.name)), ...leave, ...(f.ret === 'i' ? [0xb9] : [])]));
  }
  const globals = [['i', i64(0)], ['i', i64(1000000)], ['b', i32(0)], ['b', i32(HEAP)], ['b', i32(0)], ['b', i32(0)], ['i', i64(0)], ['i', i64(0)]];
  const names = [...Object.entries(G).map(([k, i]) => [...text('$' + k), 3, i]), [...text('memory'), 2, 0], [...text('$make'), 0, MAKE],
    ...funcs.map((f, i) => [...text(f.name), 0, ...u(2 + funcs.length + i)])];
  return new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
    ...section(1, vec(types.map((k) => { const [ps, r] = JSON.parse(k); return [0x60, ...vec([...ps].map((t) => [TYPE[t]])), ...(r ? [1, TYPE[r]] : [0])]; }))),
    ...section(3, vec(sigs.map((t) => u(t)))), ...section(5, [1, 0, 1]),
    ...section(6, vec(globals.map(([t, init]) => [TYPE[t], 1, ...init, 0x0b]))),
    ...section(7, vec(names)), ...section(10, vec(codes))]);
}
module.exports = { toWasm, SITES };
