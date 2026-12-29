// Writes lowered functions as C. Build with -fwrapv -ffp-contract=off and no
// fast maths, so whole numbers wrap and decimals match the other versions.
const { BROKE, DEEP, MAX_CALLS } = require('./lower.js');
const TYPE = { i: 'int64_t', f: 'double', b: 'int32_t', w: 'list', d: 'list' };
const INFIX = { add: '+', sub: '-', mul: '*', div: '/', rem: '%', or64: '|', eq: '==', ne: '!=', lt: '<', le: '<=', gt: '>', ge: '>=' };
const UNSIGNED = { shr: '>>', leu: '<=', ltu: '<' };

const HEAD = `#include <stdint.h>
typedef int64_t *list;
#ifdef __wasm__
#define API(name) __attribute__((export_name(#name)))
#define STOP() __builtin_trap()
extern unsigned char __heap_base;
int64_t heap;
static list make(int64_t bytes, int64_t n) {
  if (!heap) heap = ((intptr_t)&__heap_base + 7) & ~7;
  int64_t at = heap; heap += (bytes + 15) & ~7;
  int64_t have = (int64_t)__builtin_wasm_memory_size(0) << 16;
  if (heap > have && __builtin_wasm_memory_grow(0, (heap - have + 65535) >> 16) == (__SIZE_TYPE__)-1) __builtin_trap();
  list l = (list)(intptr_t)at; __builtin_memset(l, 0, bytes + 8); l[0] = n; return l;
}
// clang turns some loops into formulas that need this, and nothing else here has it.
__int128 __multi3(__int128 a, __int128 b) {
  uint64_t x = a, y = b, m = 0xffffffff, lo = (x & m) * (y & m), c = (x >> 32) * (y & m) + (lo >> 32), d = (x & m) * (y >> 32) + (c & m);
  uint64_t high = (x >> 32) * (y >> 32) + (c >> 32) + (d >> 32) + (uint64_t)(a >> 64) * y + x * (uint64_t)(b >> 64);
  return (__int128)((unsigned __int128)high << 64 | (d << 32 | (lo & m)));
}
API(alloc) list alloc(double bytes, double n) { return make((int64_t)bytes, (int64_t)n); }
API(mark) double mark(void) { return heap; }
API(release) void release(double to) { heap = (int64_t)to; }
#else
#include <stdlib.h>
#include <setjmp.h>
#define API(name)
jmp_buf out;
#define STOP() longjmp(out, 1)
static list make(int64_t bytes, int64_t n) { list l = calloc(1, bytes + 8); l[0] = n; return l; }
#endif
int64_t steps, limit = 1000000; int32_t depth, code, line; double ea, eb;
int32_t sites[${2 * MAX_CALLS}];
API(begin) void begin(double most) { steps = 0; depth = 0; code = 0; limit = (int64_t)most; }
API(what) double what(int32_t k) { return k == 0 ? code : k == 1 ? line : k == 2 ? ea : k == 3 ? eb : k == 4 ? depth : k == 5 ? steps : sites[k - 6]; }
static __attribute__((noreturn, cold, noinline)) void fail(int32_t c, int32_t l, int64_t a, int64_t b) { code = c; line = l; ea = a; eb = b; __asm__ volatile("" ::: "memory"); STOP(); __builtin_unreachable(); }
#define TICK(n, l) if (__builtin_expect((steps += (n)) > limit, 0)) fail(${BROKE}, l, 0, 0)
#define IN(id, l) if (__builtin_expect(depth >= ${MAX_CALLS}, 0)) fail(${DEEP}, l, 0, 0); sites[2 * depth] = id; sites[2 * depth++ + 1] = l
`;

function toC({ funcs }) {
  const ids = new Map(funcs.map((f, i) => [f.name, i]));
  let temp = 0;
  const v = (n) => `v${n}`;
  const simple = (x) => x.op === 'get' || x.op === 'const';
  // C doesn't say which side of a + b runs first, so anything that could fail gets its own line.
  const pair = (a, b, f) => {
    if (simple(a) || simple(b)) return f(expr(a), expr(b));
    const x = `t${temp++}`, y = `t${temp++}`;
    return `({ ${TYPE[a.t]} ${x} = ${expr(a)}, ${y} = ${expr(b)}; ${f(x, y)}; })`;
  };
  const num = (x) => (x.t === 'f' ? (Number.isInteger(x.v) ? `${x.v}.0` : String(x.v)) : x.t === 'i' ? `INT64_C(${x.v})` : String(x.v));
  function expr(x) {
    switch (x.op) {
      case 'const': return num(x);
      case 'get': return v(x.n);
      case 'seq': return `({ ${x.stmts.map(stmt).join(' ')} ${expr(x.x)}; })`;
      case 'toF': return `(double)${expr(x.a)}`;
      case 'not': return `!${expr(x.a)}`;
      case 'neg': return `(-${expr(x.a)})`;
      case 'abs': return `__builtin_fabs(${expr(x.a)})`;
      case 'and': return `(${expr(x.a)} && ${expr(x.b)})`;
      case 'or': return `(${expr(x.a)} || ${expr(x.b)})`;
      case 'pick': return `(${expr(x.c)} ? ${expr(x.a)} : ${expr(x.b)})`;
      case 'len': return `${expr(x.a)}[0]`;
      case 'load': return x.t === 'f' ? `((double *)(${expr(x.a)} + 1))[${expr(x.i)}]` : `(int64_t)((int32_t *)(${expr(x.a)} + 1))[${expr(x.i)}]`;
      case 'make': return `make(${expr(x.n)} * ${x.t === 'd' ? 8 : 4}, ${expr(x.n)})`;
      case 'call': {
        const ts = x.args.map(() => `t${temp++}`), r = `t${temp++}`;
        return `({ ${x.args.map((a, i) => `${TYPE[a.t]} ${ts[i]} = ${expr(a)};`).join(' ')} IN(${ids.get(x.name)}, ${x.line}); ${TYPE[x.t]} ${r} = f_${x.name}(${ts.join(', ')}); depth--; ${r}; })`;
      }
    }
    if (UNSIGNED[x.op]) return pair(x.a, x.b, (a, b) => `((uint64_t)${a} ${UNSIGNED[x.op]} (uint64_t)${b})`);
    return pair(x.a, x.b, (a, b) => `(${a} ${INFIX[x.op]} ${b})`);
  }
  const body = (xs) => `{ ${xs.map(stmt).join('\n')} }`;
  function stmt(s) {
    switch (s.op) {
      case 'set': return `${v(s.n)} = ${expr(s.x)};`;
      case 'do': return `(void)${expr(s.x)};`;
      case 'block': return body(s.body);
      case 'fail': return `{ int64_t a = ${expr(s.a)}, b = ${expr(s.b)}; fail(${s.code}, ${s.line}, a, b); }`;
      case 'tick': return s.by ? `if (${expr(s.n)} > limit) fail(${BROKE}, ${s.line}, 0, 0); TICK(${expr(s.n)} * ${s.by}, ${s.line});` : `TICK(${expr(s.n)}, ${s.line});`;
      case 'if': return `if (${expr(s.c)}) ${body(s.yes)}${s.no.length ? ` else ${body(s.no)}` : ''}`;
      case 'loop': return `for (; ${expr(s.c)}; ${s.step.map((y) => stmt(y).slice(0, -1)).join(', ')}) ${body(s.body)}`;
      case 'store': return `((${s.t === 'd' ? 'double' : 'int32_t'} *)(${expr(s.a)} + 1))[${expr(s.i)}] = ${expr(s.x)};`;
      case 'return': return `return ${expr(s.x)};`;
      case 'break': return 'break;';
      case 'continue': return 'continue;';
    }
  }
  const sig = (f) => `static ${TYPE[f.ret]} f_${f.name}(${f.params.map((n) => `${TYPE[f.locals[n]]} ${v(n)}`).join(', ') || 'void'})`;
  // From outside, whole numbers go in and out as decimals, which hold them exactly.
  const out = (f) => {
    const t = (k) => (k === 'i' ? 'double' : TYPE[k]);
    return `API(${f.name}) ${t(f.ret)} x_${f.name}(${f.params.map((n) => `${t(f.locals[n])} ${v(n)}`).join(', ') || 'void'}) { IN(${ids.get(f.name)}, 0); ${t(f.ret)} r = f_${f.name}(${f.params.map(v).join(', ')}); depth--; return r; }`;
  };
  return `${HEAD}${funcs.map((f) => `${sig(f)};`).join('\n')}\n${funcs.map((f) => {
    const rest = f.locals.map((t, n) => [t, n]).filter(([, n]) => !f.params.includes(n));
    return `${sig(f)} {\n${rest.map(([t, n]) => `${TYPE[t]} ${v(n)};`).join(' ')}\n${f.body.map(stmt).join('\n')}\n}\n${out(f)}`;
  }).join('\n')}\n`;
}
module.exports = { toC };
