// Experiment: turns fully hinted jbbj functions into a small typed form that can
// be written out as C (c.js) or WebAssembly (wasm.js). Every check the JavaScript
// version makes is spelled out here, so both outputs behave the same.
//
// Types: 'i' whole (64 bit), 'f' decimal, 'b' bool, 'w' and 'd' packed lists.
const { start } = require('../js/jbbj.js');
const compiler = require('../js/compile.js');
const { weigh, steady } = compiler;

const SAFE = Number.MAX_SAFE_INTEGER;
const KIND = { whole: 'i', small: 'i', decimal: 'f', bool: 'b', wholes: 'w', decimals: 'd' };
// What stopped it. a and b are numbers the message needs.
const ERRORS = [
  null,
  () => 'out of liquidity',
  () => 'overleveraged: too much recursion',
  () => 'rugged: number too bullish for a whole',
  () => 'rugged: number too bullish',
  () => 'rugged: divided by zero',
  (a, b) => `rugged: index ${a} but there's only ${b}`,
  (a) => `rugged: ${a} doesn't fit in a wholes list`,
  () => 'rugged: decimals needs a length from 0 to 16777216',
  () => 'rugged: wholes needs a length from 0 to 16777216',
  () => 'rugged: rekt cashed out', // the real message names the function
];
const [, BROKE, DEEP, WHOLE, BIG, ZERO, INDEX, FIT, DLEN, WLEN, REKT] = ERRORS.keys();

class No extends Error {}
const no = (why, line) => { throw new No(`${why} (line ${line})`); };

// The program's syntax tree, with types, as the JavaScript compiler sees it.
function tree(src, host = {}) {
  let linked;
  const r = start(src, { ...host, liquidity: 1e12, compiler: { ...compiler, toJS(l, ...rest) { linked = l; return 'return () => {}'; } } });
  if (!linked) throw new Error(r.error);
  return linked;
}

function lower(src, host) {
  const linked = tree(src, host), defs = new Map(), skipped = [];
  for (const st of linked.main.ast) if (st.s === 'def' && !st.def.shader) defs.set(st.def, st);
  // A function that calls one we can't do can't be done either, so go round until it settles.
  for (;;) {
    const out = [], before = defs.size;
    for (const [def, st] of defs) {
      try { out.push(one(def, st, defs)); } catch (e) {
        if (!(e instanceof No)) throw e;
        skipped.push([def.name, e.message]);
        defs.delete(def);
      }
    }
    if (defs.size === before) return { funcs: out, skipped };
  }
}

function one(def, st, defs) {
  const line = st.line, locals = [];
  const local = (t) => { locals.push(t); return locals.length - 1; };
  const get = (n) => ({ op: 'get', n, t: locals[n] });
  const set = (n, x) => ({ op: 'set', n, x });
  const int = (v) => ({ op: 'const', t: 'i', v });
  const bin = (op, a, b, t = a.t) => ({ op, a, b, t });
  const fail = (code, l, a = int(0), b = int(0)) => ({ op: 'fail', code, line: l, a, b });
  const unless = (ok, f) => ({ op: 'if', c: { op: 'not', a: ok, t: 'b' }, yes: [f], no: [] });
  const seq = (stmts, x) => (stmts.length ? { op: 'seq', stmts, x, t: x.t } : x);
  // Works x out once. Gives [what to run first, something cheap to read].
  const once = (x) => { if (x.op === 'const' || x.op === 'get' && !x.moves) return [[], x]; const n = local(x.t); return [[set(n, x)], get(n)]; };
  const kind = (t, l) => KIND[t] || no(t ? `no ${t.name || t} yet` : 'something here has no known type', l);

  if (def.params.some((_, i) => def.defaults[i])) no('no default arguments yet', line);
  if (!def.returns) no('needs a type after the brackets', line);
  const ret = kind(def.returns, line);
  const params = def.params.map((p, i) => { const v = def.vars[i]; return { name: p, v, n: local(kind(v.t, line)) }; });
  let scope = null;
  for (const p of params) scope = { ...p, next: scope };
  const find = (sc, name) => { while (sc && sc.name !== name) sc = sc.next; return sc; };

  const toF = (x) => (x.t === 'f' ? x : x.op === 'const' ? { op: 'const', t: 'f', v: Number(x.v) } : { op: 'toF', a: x, t: 'f' });
  // x where type t is wanted. Only what can't go wrong; hints that need checking are out.
  const as = (x, t, l) => (x.t === t ? x : t === 'f' && x.t === 'i' ? toF(x) : no('a hint here needs checking while running', l));

  // Can't be negative, so a sum or product of these can only be too big, never wrongly small.
  const atom = (x, sc) => {
    if (x.e === 'lit') return x.t === 'small' && x.v >= 0;
    const f = x.e === 'name' && find(sc, x.name);
    if (!f || f.v.rotated) return false;
    if (f.counter) return true;
    for (let s = sc; s; s = s.next) if (s.counter === f.v) return true;
    return false;
  };
  // Adds up and multiplies without range checks: the check against the list's length
  // covers it. Unlike JavaScript numbers these wrap round, so a product still has to
  // know that both sides are under 2^31.
  function quick(x, sc) {
    if (atom(x, sc)) return expr(x, sc);
    if (x.e !== 'bin' || (x.op !== '+' && x.op !== '*')) return null;
    if (x.op === '*' && !(atom(x.a, sc) && atom(x.b, sc))) return null;
    const a = quick(x.a, sc), b = a && quick(x.b, sc);
    if (!b) return null;
    if (x.op === '+') return bin('add', a, b);
    const small = bin('eq', bin('shr', bin('or64', a, b), int(31)), int(0), 'b');
    return seq([unless(small, { op: 'do', x: mul(a, b, x.line) })], bin('mul', a, b));
  }
  const mul = (a, b, l) => { // checks the size as a decimal first, because 64 bits could overflow
    const f = bin('mul', toF(a), toF(b));
    return seq([unless(bin('le', { op: 'abs', a: f, t: 'f' }, { op: 'const', t: 'f', v: SAFE }, 'b'), fail(WHOLE, l))], bin('mul', a, b));
  };
  const inRange = (x) => bin('leu', bin('add', x, int(SAFE)), int(2 * SAFE), 'b');

  // Could working x out stop the program?
  const safe = (x) => (Array.isArray(x) ? x.every(safe) : typeof x !== 'object' || x === null || (!['fail', 'call', 'make', 'tick'].includes(x.op) && Object.keys(x).every((k) => k === 'raw' || safe(x[k]))));
  function maths(op, a, b, l) {
    const t = a.t === 'f' || b.t === 'f' ? 'f' : 'i';
    // If a decimal got too big, adding to it or multiplying it can't hide that (times
    // zero gives a non-number), so one check at the end will do. Only when the line is the same
    // and nothing in between could stop the program for another reason.
    if (t === 'f' && '+-*'.includes(op)) {
      if (a.raw && a.line === l && safe(b)) a = a.raw;
      if (b.raw && b.line === l) b = b.raw;
    }
    const [pa, x] = once(t === 'f' ? toF(a) : a), [pb, y] = once(t === 'f' ? toF(b) : b), before = [...pa, ...pb];
    const nonzero = y.op === 'const' && Number(y.v) !== 0;
    if (t === 'f') {
      if (op === '%') no('no % on decimals yet', l);
      if (op === '/' && !nonzero) before.push({ op: 'if', c: bin('eq', y, toF(int(0)), 'b'), yes: [fail(ZERO, l)], no: [] });
      const [pr, r] = once(bin({ '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' }[op], x, y));
      const sum = seq([...before, ...pr, unless(bin('eq', bin('sub', r, r), toF(int(0)), 'b'), fail(BIG, l))], r);
      return { ...sum, line: l, raw: seq(before, pr[0].x) };
    }
    if (op === '/' || op === '%') {
      if (!nonzero) before.push({ op: 'if', c: bin('eq', y, int(0), 'b'), yes: [fail(ZERO, l)], no: [] });
      return seq(before, bin(op === '/' ? 'div' : 'rem', x, y));
    }
    if (op === '*') return seq(before, mul(x, y, l));
    const [pr, r] = once(bin(op === '+' ? 'add' : 'sub', x, y));
    return seq([...before, ...pr, unless(inRange(r), fail(WHOLE, l))], r);
  }

  // Evaluates a list and a position. Gives [what to run first, list, checked position].
  function spot(a, i, sc, l) {
    const [pa, xs] = once(expr(a, sc)), fast = quick(i, sc), [pi, at] = once(fast || expr(i, sc));
    if (at.t !== 'i') no('a position has to be whole', l);
    return [[...pa, ...pi], xs, at, unless(bin('ltu', at, { op: 'len', a: xs, t: 'i' }, 'b'),
      // Redo it with every check, in case being too big is the real problem.
      fast && i.e === 'bin' ? { op: 'block', body: [fail(INDEX, l, expr(i, sc), { op: 'len', a: xs, t: 'i' })] } : fail(INDEX, l, at, { op: 'len', a: xs, t: 'i' }))];
  }
  const COMPARE = { '==': 'eq', '!=': 'ne', '<': 'lt', '<=': 'le', '>': 'gt', '>=': 'ge' };

  function expr(x, sc) {
    const l = x.line;
    switch (x.e) {
      case 'lit': {
        if (typeof x.v === 'boolean') return { op: 'const', t: 'b', v: x.v ? 1 : 0 };
        const t = kind(x.t, l);
        return { op: 'const', t, v: Number(x.v) };
      }
      case 'name': {
        const f = find(sc, x.name) || no(`'${x.name}' is outside the function`, l);
        return { ...get(f.n), moves: f.v.rotated };
      }
      case 'bin': {
        const a = expr(x.a, sc), b = expr(x.b, sc);
        if (COMPARE[x.op]) {
          if (!'if'.includes(a.t) || !'if'.includes(b.t)) no('can only compare numbers', l);
          const t = a.t === 'f' || b.t === 'f' ? toF : (y) => y;
          return bin(COMPARE[x.op], t(a), t(b), 'b');
        }
        if (!x.t) no('something here has no known type', l);
        return maths(x.op, a, b, l);
      }
      case 'and': case 'or': return { op: x.e, a: as(expr(x.a, sc), 'b', l), b: as(expr(x.b, sc), 'b', l), t: 'b' };
      case 'not': return { op: 'not', a: as(expr(x.a, sc), 'b', l), t: 'b' };
      case 'neg': { const a = expr(x.a, sc); return a.t === 'f' ? { op: 'neg', a, t: 'f' } : a.t === 'i' ? bin('sub', int(0), a) : no('minus needs a number', l); }
      case 'index': {
        const t = kind(x.a.t, l);
        if (t !== 'w' && t !== 'd') no('only packed lists so far', l);
        const [before, xs, at, check] = spot(x.a, x.i, sc, l);
        return seq([...before, check], { op: 'load', a: xs, i: at, t: t === 'd' ? 'f' : 'i' });
      }
      case 'call': {
        const args = x.args.map((y) => expr(y, sc)), name = x.f.name;
        if (x.direct) {
          const d = x.direct.def;
          if (!defs.has(d)) no(`calls ${d.name}, which can't be done`, l);
          return { op: 'call', name: d.name, args: args.map((y, i) => as(y, kind(d.vars[i].t, l), l)), line: l, t: kind(d.returns, l) };
        }
        if (x.native && name === 'len') return { op: 'len', a: 'wd'.includes(args[0].t) ? args[0] : no('only packed lists so far', l), t: 'i' };
        if (x.native && name === 'abs' && 'if'.includes(args[0].t)) {
          if (args[0].t === 'f') return { op: 'abs', a: args[0], t: 'f' };
          const [p, y] = once(args[0]);
          return seq(p, { op: 'pick', c: bin('lt', y, int(0), 'b'), a: bin('sub', int(0), y), b: y, t: 'i' });
        }
        if (x.native && (name === 'decimals' || name === 'wholes') && args[0].t === 'i') {
          const [p, n] = once(args[0]), t = name === 'decimals' ? 'd' : 'w';
          return seq([...p, unless(bin('leu', n, int(16777216), 'b'), fail(t === 'd' ? DLEN : WLEN, l)), { op: 'tick', n: bin('shr', n, int(3)), line: l }], { op: 'make', n, t });
        }
        return no(`can't call ${name || 'that'} yet`, l);
      }
    }
    return no(`no ${x.e} yet`, l);
  }

  function block(stmts, sc, loop) {
    const out = [];
    for (const s of stmts) {
      const l = s.line;
      switch (s.s) {
        case 'expr': { const x = expr(s.x, sc); out.push({ op: 'do', x }); break; }
        case 'allin': {
          const n = local(kind(s.v.t, l));
          out.push(set(n, as(expr(s.x, sc), locals[n], l)));
          sc = { name: s.name, v: s.v, n, next: sc };
          break;
        }
        case 'rotate': {
          if (s.target.e === 'index') {
            const { a, i } = s.target, t = kind(a.t, l), [before, xs, at, check] = spot(a, i, sc, l);
            if (t !== 'w' && t !== 'd') no('only packed lists so far', l);
            const [pw, w] = once(expr(s.x, sc));
            let v = w;
            if (t === 'd') {
              v = s.op ? maths(s.op, { op: 'load', a: xs, i: at, t: 'f' }, w, l) : toF(w);
              if (v.t !== 'f') no('a decimals list needs a number', l);
              out.push(...before, ...pw, check, { op: 'store', a: xs, i: at, x: v, t });
            } else {
              if (w.t !== 'i') no('a wholes list needs a whole number', l);
              const [pv, y] = once(s.op ? maths(s.op, { op: 'load', a: xs, i: at, t: 'i' }, w, l) : w);
              out.push(...before, ...pw, check, ...pv, unless(bin('leu', bin('add', y, int(2147483648)), int(4294967295), 'b'), fail(FIT, l, y)), { op: 'store', a: xs, i: at, x: y, t });
            }
            break;
          }
          const f = find(sc, s.target.name) || no(`'${s.target.name}' is outside the function`, l), x = expr(s.x, sc);
          if (s.op && !s.t) no('something here has no known type', l);
          out.push(set(f.n, as(s.op ? maths(s.op, get(f.n), x, l) : x, locals[f.n], l)));
          break;
        }
        case 'cashout': out.push({ op: 'return', x: as(s.x ? expr(s.x, sc) : no('cashout needs a value', l), ret, l) }); break;
        case 'ape': out.push({ op: 'if', c: as(expr(s.cond, sc), 'b', l), yes: block(s.yes, sc, loop), no: block(s.no, sc, loop) }); break;
        case 'paperhands': case 'btfd': if (!loop) no('outside a loop', l); out.push({ op: s.s === 'btfd' ? 'continue' : 'break' }); break;
        case 'hodl': out.push({ op: 'loop', c: as(expr(s.cond, sc), 'b', l), body: [{ op: 'tick', n: int(1 + weigh(s.cond) + weigh(s.body)), line: l }, ...block(s.body, sc, true)], step: [] }); break;
        case 'airdrop': {
          const xs = expr(s.xs, sc), [p, over] = once(xs.t === 'i' && s.xs.e === 'name' ? { ...xs, moves: true } : xs), i = local('i'), x = local(kind(s.v.t, l));
          const end = over.t === 'i' ? over : 'wd'.includes(over.t) ? { op: 'len', a: over, t: 'i' } : no(`can't airdrop to that yet`, l);
          const cost = 1 + weigh(s.body), once1 = steady(s.body), count = s.xs.e === 'name' && find(sc, s.xs.name);
          const inner = { name: s.name, v: s.v, n: x, next: sc, ...(over.t === 'i' && { counter: (count && count.v) || true }) };
          out.push(...p);
          if (once1) out.push({ op: 'if', c: bin('gt', end, int(0), 'b'), yes: [{ op: 'tick', n: end, by: cost, line: l }], no: [] });
          out.push(set(i, int(0)), {
            op: 'loop', c: bin('lt', get(i), end, 'b'),
            body: [...(once1 ? [] : [{ op: 'tick', n: int(cost), line: l }]), set(x, as(over.t === 'i' ? get(i) : { op: 'load', a: over, i: get(i), t: over.t === 'd' ? 'f' : 'i' }, locals[x], l)), ...block(s.body, inner, true)],
            step: [set(i, bin('add', get(i), int(1)))],
          });
          break;
        }
        default: no(`no ${s.s} yet`, l);
      }
    }
    return out;
  }
  const body = [{ op: 'tick', n: int(1 + weigh(def.body)), line }, ...block(def.body, scope, false), fail(REKT, line)];
  return { name: def.name, params: params.map((p) => p.n), locals, ret, body, line };
}

module.exports = { lower, ERRORS, BROKE, DEEP, MAX_CALLS: 2000 };
