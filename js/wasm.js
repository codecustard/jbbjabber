// The fast lane: functions that only use numbers, and say so with hints, also get
// written as WebAssembly. compile.js still writes every function as JavaScript, and
// each call picks: the fast lane if it can, JavaScript if not. Both give the same
// answers, errors, steps and paths, so nothing but speed depends on it.
//
// 1. lower() turns the functions into a small typed form with every check spelled out.
// 2. toWasm() writes that as WebAssembly.
// 3. arena is the memory that lists of numbers live in, where both sides can reach them.
(function (root) {
  // Types: 'i' whole (64 bit), 'f' decimal, 'b' bool, 'w' and 'd' packed lists, 'v' nothing.
  const KIND = { whole: 'i', small: 'i', decimal: 'f', bool: 'b', wholes: 'w', decimals: 'd' };
  const TYPE = { i: 0x7e, f: 0x7c, b: 0x7f, w: 0x7f, d: 0x7f };
  const SAFE = Number.MAX_SAFE_INTEGER;
  // Why it stopped. NOROOM isn't an error: the call is done again in JavaScript.
  const [NOROOM, BROKE, DEEP, WHOLE, BIG, ZERO, INDEX, FIT, LENGTH, REKT, NOFOR] = Array(11).keys();
  const SLOT = { steps: 0, limit: 1, depth: 2, heap: 3, end: 4, site: 5, a: 6, b: 7 };
  const CALLS = 64; // where the calls we're in are kept, 4 bytes each

  class No extends Error {}
  const no = (why, line) => { throw new No(`${why} (line ${line})`); };

  // Everything in a function's code, for looking through it.
  function walk(x, f) {
    if (x === null || typeof x !== 'object') return;
    if (!Array.isArray(x)) f(x);
    for (const k in x) if (!['t', 'v', 'hint', 'direct', 'home', 'global', 'vars', 'type'].includes(k) || (k === 'v' && Array.isArray(x[k]))) walk(x[k], f);
  }

  // weigh and steady are compile.js's, so steps are counted the same way.
  function lower(files, { weigh, steady }) {
    const sites = [[NOROOM]], skipped = [], defs = new Map();
    for (const file of files) for (const st of file.ast) {
      if (st.s !== 'def' || st.def.shader) continue;
      const info = { st, home: file, outer: new Set(), needs: new Set(), calls: new Set(), loops: false };
      walk(st.def.body, (x) => {
        if (x.global) { info.needs.add(x.global); if (x.global.fixed === undefined) info.outer.add(x.global); }
        if (x.direct) { info.calls.add(x.direct.def); info.needs.add(x.direct); }
        if (x.s === 'airdrop' || x.s === 'hodl') info.loops = true;
      });
      defs.set(st.def, info);
    }
    // What a function needs includes what the ones it calls need.
    for (let more = true; more;) {
      more = false;
      for (const [def, a] of defs) for (const d of a.calls) {
        const b = defs.get(d);
        if (!b) continue;
        const was = a.outer.size + a.needs.size + a.calls.size + a.loops;
        for (const k of ['outer', 'needs', 'calls']) for (const y of b[k]) a[k].add(y);
        a.loops = a.loops || b.loops || a.calls.has(def);
        if (a.outer.size + a.needs.size + a.calls.size + a.loops !== was) more = true;
      }
    }
    for (const a of defs.values()) a.outer = [...a.outer];
    // One that calls a function we can't do can't be done either, so go round until it settles.
    for (;;) {
      const out = [], before = defs.size;
      for (const [def, info] of defs) {
        try { out.push({ ...one(def, info, defs, sites, weigh, steady), ...info }); } catch (e) {
          if (!(e instanceof No)) throw e;
          skipped.push([def.name, e.message]);
          defs.delete(def);
        }
      }
      if (defs.size === before) return { funcs: tidy(out), sites, skipped };
    }
  }

  // makes: it can run out of room and have to start again in JavaScript.
  // writes: it may have changed a list by then, so the call keeps a copy to put back.
  function tidy(funcs) {
    const by = new Map(funcs.map((f) => [f.def, f]));
    for (const f of funcs) {
      const fresh = new Map(), stores = [];
      f.makes = false;
      walk(f.body, (x) => {
        if (x.op === 'make') f.makes = true;
        if (x.op === 'store') stores.push(x.a.n);
        if (x.op === 'set') { let y = x.x; while (y.op === 'seq') y = y.x; fresh.set(x.n, fresh.get(x.n) !== false && y.op === 'make'); }
      });
      f.writes = stores.some((n) => !fresh.get(n));
    }
    for (const f of funcs) f.all = [f, ...[...f.calls].map((d) => by.get(d))];
    for (const f of funcs) f.undo = f.all.some((g) => g.makes) && f.all.some((g) => g.writes);
    return funcs;
  }

  function one(def, { st, outer }, defs, sites, weigh, steady) {
    const note = (site) => { sites.push(site); return sites.length - 1; };
    const line = st.line, locals = [];
    const local = (t) => { locals.push(t); return locals.length - 1; };
    const get = (n) => ({ op: 'get', n, t: locals[n] });
    const set = (n, x) => ({ op: 'set', n, x });
    const int = (v) => ({ op: 'const', t: 'i', v });
    const bin = (op, a, b, t = a.t) => ({ op, a, b, t });
    const fail = (code, l, a = int(0), b = int(0), more) => ({ op: 'fail', site: note([code, l, more]), a, b });
    const tick = (n, l, by) => ({ op: 'tick', n, by, site: note([BROKE, l]) });
    const unless = (ok, f) => ({ op: 'if', c: { op: 'not', a: ok, t: 'b' }, yes: [f], no: [] });
    const seq = (stmts, x) => (stmts.length ? { op: 'seq', stmts, x, t: x.t } : x);
    // Works x out once. Gives [what to run first, something cheap to read].
    const once = (x) => { if (x.op === 'const' || x.op === 'get' && !x.moves) return [[], x]; const n = local(x.t); return [[set(n, x)], get(n)]; };
    const kind = (t, l) => KIND[t] || no(t ? `no ${t.name || t} yet` : 'something here has no known type', l);

    const ret = def.returns ? kind(def.returns, line) : 'v';
    const params = def.params.map((p, i) => { const v = def.vars[i]; return { name: p, v, n: local(kind(v.t, line)) }; });
    // Names from outside the function come in as extra arguments, or as plain numbers if they never change.
    const outside = new Map(outer.map((g) => [g, local(kind(g.v.t, line))]));
    const reach = (g, l) => (g.fixed !== undefined ? { op: 'const', t: KIND[g.v.t], v: Number(g.fixed) } : outside.has(g) ? get(outside.get(g)) : no('uses a name from outside', l));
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
        if ((op === '/' || op === '%') && !nonzero) before.push({ op: 'if', c: bin('eq', y, toF(int(0)), 'b'), yes: [fail(ZERO, l)], no: [] });
        if (op === '%') return seq(before, { op: 'math', f: 'rem', args: [x, y], t: 'f' });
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
          const f = find(sc, x.name);
          if (!f) return x.global ? reach(x.global, l) : no(`'${x.name}' has no known type`, l);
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
        case 'neg': { const a = expr(x.a, sc); return a.op === 'const' && a.t !== 'b' ? { ...a, v: a.t === 'i' ? 0 - a.v : -a.v } : a.t === 'f' ? { op: 'neg', a, t: 'f' } : a.t === 'i' ? bin('sub', int(0), a) : no('minus needs a number', l); }
        case 'index': {
          if (x.global) return reach(x.global, l);
          const t = kind(x.a.t, l);
          if (t !== 'w' && t !== 'd') no('only packed lists so far', l);
          const [before, xs, at, check] = spot(x.a, x.i, sc, l);
          return seq([...before, check], { op: 'load', a: xs, i: at, t: t === 'd' ? 'f' : 'i' });
        }
        case 'call': {
          const args = x.args.map((y) => expr(y, sc)), name = x.f.name;
          if (x.direct) {
            const d = x.direct.def, info = defs.get(d);
            if (!info) no(`calls ${d.name}, which can't be done`, l);
            if (args.length < d.params.length) no('leaves out an argument', l);
            return { op: 'call', def: d, args: [...args.map((y, i) => as(y, kind(d.vars[i].t, l), l)), ...info.outer.map((g) => reach(g, l))], site: note([DEEP, l, d.name]), t: d.returns ? kind(d.returns, l) : 'v' };
          }
          if (!x.native) no(`can't call ${name || 'that'} yet`, l);
          if (['sin', 'cos', 'sqrt', 'exp', 'log', 'atan2'].includes(name) && args.every((y) => 'if'.includes(y.t))) {
            const [p, y] = once(args[0]), [q, z] = args[1] ? once(args[1]) : [[]], [pr, r] = once({ op: 'math', f: name, args: [toF(y), ...(z ? [toF(z)] : [])], t: 'f' });
            if (name === 'sin' || name === 'cos') return seq(p, { op: 'math', f: name, args: [toF(y)], t: 'f' });
            const out = [...p, ...q, ...pr];
            if (name !== 'atan2') out.push(unless(bin('eq', r, r), fail(NOFOR, l, toF(y), undefined, [name, y.t])));
            return seq([...out, unless(bin('eq', bin('sub', r, r), toF(int(0)), 'b'), fail(BIG, l))], r);
          }
          if ((name === 'min' || name === 'max') && args[0].t === args[1].t && 'if'.includes(args[0].t)) {
            if (args[0].t === 'f') return bin(name, args[0], args[1]);
            const [p, y] = once(args[0]), [q, z] = once(args[1]);
            return seq([...p, ...q], { op: 'pick', c: bin(name === 'min' ? 'le' : 'ge', y, z, 'b'), a: y, b: z, t: 'i' });
          }
          if (name === 'len') return { op: 'len', a: 'wd'.includes(args[0].t) ? args[0] : no('only packed lists so far', l), t: 'i' };
          if (name === 'abs' && 'if'.includes(args[0].t)) {
            if (args[0].t === 'f') return { op: 'abs', a: args[0], t: 'f' };
            const [p, y] = once(args[0]);
            return seq(p, { op: 'pick', c: bin('lt', y, int(0), 'b'), a: bin('sub', int(0), y), b: y, t: 'i' });
          }
          if ((name === 'decimals' || name === 'wholes') && args[0].t === 'i') {
            const [p, n] = once(args[0]), t = name === 'decimals' ? 'd' : 'w';
            return seq([...p, unless(bin('leu', n, int(16777216), 'b'), fail(LENGTH, l, undefined, undefined, name)), tick(bin('shr', n, int(3)), l)], { op: 'make', n, t, site: 0 });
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
            const f = find(sc, s.target.name) || no(`changes '${s.target.name}', which is outside`, l), x = expr(s.x, sc);
            if (s.op && !s.t) no('something here has no known type', l);
            out.push(set(f.n, as(s.op ? maths(s.op, get(f.n), x, l) : x, locals[f.n], l)));
            break;
          }
          case 'cashout':
            if (!s.x !== (ret === 'v')) no(ret === 'v' ? 'needs a type after the brackets' : 'cashout needs a value', l);
            out.push(s.x ? { op: 'return', x: as(expr(s.x, sc), ret, l) } : { op: 'return' });
            break;
          case 'ape': out.push({ op: 'if', c: as(expr(s.cond, sc), 'b', l), yes: block(s.yes, sc, loop), no: block(s.no, sc, loop) }); break;
          case 'paperhands': case 'btfd': if (!loop) no('outside a loop', l); out.push({ op: s.s === 'btfd' ? 'continue' : 'break' }); break;
          case 'hodl': out.push({ op: 'loop', c: as(expr(s.cond, sc), 'b', l), body: [tick(int(1 + weigh(s.cond) + weigh(s.body)), l), ...block(s.body, sc, true)], step: [] }); break;
          case 'airdrop': {
            const xs = expr(s.xs, sc), [p, over] = once(xs.t === 'i' && s.xs.e === 'name' ? { ...xs, moves: true } : xs), i = local('i'), x = local(kind(s.v.t, l));
            const end = over.t === 'i' ? over : 'wd'.includes(over.t) ? { op: 'len', a: over, t: 'i' } : no(`can't airdrop to that yet`, l);
            const cost = 1 + weigh(s.body), once1 = steady(s.body), count = s.xs.e === 'name' && find(sc, s.xs.name);
            const inner = { name: s.name, v: s.v, n: x, next: sc, ...(over.t === 'i' && { counter: (count && count.v) || true }) };
            out.push(...p);
            if (once1) out.push({ op: 'if', c: bin('gt', end, int(0), 'b'), yes: [tick(end, l, cost)], no: [] });
            out.push(set(i, int(0)), {
              op: 'loop', c: bin('lt', get(i), end, 'b'),
              body: [...(once1 ? [] : [tick(int(cost), l)]), set(x, as(over.t === 'i' ? get(i) : { op: 'load', a: over, i: get(i), t: over.t === 'd' ? 'f' : 'i' }, locals[x], l)), ...block(s.body, inner, true)],
              step: [set(i, bin('add', get(i), int(1)))],
            });
            break;
          }
          default: no(`no ${s.s} yet`, l);
        }
      }
      return out;
    }
    const last = ret === 'v' ? { op: 'return' } : fail(REKT, line, undefined, undefined, [def.name, def.returns]);
    const body = [tick(int(1 + weigh(def.body)), line), ...block(def.body, scope, false), last];
    return { def, params: locals.slice(0, def.params.length + outer.length), locals, ret, body };
  }

  // ---- WebAssembly ----

  const OPS = {
    i: { add: 0x7c, sub: 0x7d, mul: 0x7e, div: 0x7f, rem: 0x81, or64: 0x84, shr: 0x88, eq: 0x51, ne: 0x52, lt: 0x53, ltu: 0x54, gt: 0x55, le: 0x57, leu: 0x58, ge: 0x59 },
    f: { add: 0xa0, sub: 0xa1, mul: 0xa2, div: 0xa3, eq: 0x61, ne: 0x62, lt: 0x63, gt: 0x64, le: 0x65, ge: 0x66, min: 0xa4, max: 0xa5 },
  };
  const u = (n) => { const out = []; do { let b = n & 127; n >>>= 7; out.push(n ? b | 128 : b); } while (n); return out; };
  const s = (v) => { v = BigInt(v); const out = []; for (;;) { const b = Number(v & 127n); v >>= 7n; if ((v === 0n && !(b & 64)) || (v === -1n && b & 64)) { out.push(b); return out; } out.push(b | 128); } };
  const f64 = (v) => [...new Uint8Array(new Float64Array([v]).buffer)];
  const text = (t) => [...u(t.length), ...[...t].map((c) => c.charCodeAt(0))];
  const vec = (xs) => [...u(xs.length), ...xs.flat()];
  const section = (id, body) => [id, ...u(body.length), ...body];

  const G = { steps: 0, limit: 1, depth: 2, heap: 3, end: 4 };
  const MATHS = ['sin', 'cos', 'exp', 'log', 'atan2', 'rem'];

  function toWasm(funcs, maxCalls) {
    // The maths comes in from jbbj.js, so it's the same everywhere. Then two helpers, the
    // functions, and a way in from outside for each.
    const FAIL = MATHS.length, MAKE = FAIL + 1, FIRST = FAIL + 2, ids = new Map(funcs.map((f, i) => [f.def, FIRST + i]));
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
        case 'math': return [...x.args.flatMap(expr), ...(x.f === 'sqrt' ? [0x9f] : [0x10, MATHS.indexOf(x.f)])];
        case 'call': return [...x.args.flatMap(expr), ...enter(x.site), 0x10, ...u(ids.get(x.def)), ...leave];
        default: return [...expr(x.a), ...expr(x.b), OPS[x.a.t][x.op]];
      }
    }
    const place = (x) => [...expr(x.a), ...expr(x.i), 0xa7, ...i32((x.t === 'f' || x.t === 'd') ? 3 : 2), 0x74, 0x6a];
    const stop = (site) => [...i32(site), 0x44, ...f64(0), 0x44, ...f64(0), 0x10, FAIL];
    // Counts the call and notes which one it is, for the path in an error.
    const enter = (site) => [...gget('depth'), ...i32(maxCalls), 0x4e, 0x04, 0x40, ...stop(site), 0x0b,
      ...gget('depth'), ...i32(2), 0x74, ...i32(site), 0x36, 2, ...u(CALLS), ...gget('depth'), ...i32(1), 0x6a, ...gset('depth')];
    const leave = [...gget('depth'), ...i32(1), 0x6b, ...gset('depth')];
    const broke = (site) => [0x04, 0x40, ...stop(site), 0x0b];
    const inside = (xs) => { deep++; const out = xs.flatMap(stmt); deep--; return out; };
    function stmt(x) {
      switch (x.op) {
        case 'set': return [...expr(x.x), 0x21, ...u(x.n)];
        case 'do': return [...expr(x.x), ...(x.x.t === 'v' ? [] : [0x1a])];
        case 'block': return x.body.flatMap(stmt);
        case 'fail': return [...i32(x.site), ...[x.a, x.b].flatMap((y) => [...expr(y), ...(y.t === 'i' ? [0xb9] : [])]), 0x10, FAIL, 0x00];
        case 'tick': return [...(x.by ? [...expr(x.n), ...gget('limit'), 0x55, ...broke(x.site)] : []),
          ...gget('steps'), ...expr(x.n), ...(x.by ? [...i64(x.by), 0x7e] : []), 0x7c, ...gset('steps'), ...gget('steps'), ...gget('limit'), 0x55, ...broke(x.site)];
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
        case 'return': return [...(x.x ? expr(x.x) : []), 0x0f];
        case 'break': return [0x0c, ...u(deep - loop.at(-1) + 1)];
        case 'continue': return [0x0c, ...u(deep - loop.at(-1) - 1)];
      }
    }
    const code = (locals, body) => { const b = [...vec(locals.map((t) => [1, TYPE[t]])), ...body, 0x0b]; return [...u(b.length), ...b]; };
    const outer = (t) => (t === 'i' ? 'f' : t), none = (t) => (t === 'v' ? '' : t);
    // The first numbers in memory are how the two sides talk. Slots are listed in SLOT.
    const put = (slot, x) => [...i32(8 * SLOT[slot]), ...x, 0x39, 3, 0], take = (slot) => [...i32(8 * SLOT[slot]), 0x2b, 3, 0];
    const toI64 = [0xfc, 6], toI32 = [0xfc, 2];

    const sigs = [...MATHS.map((m) => type(m === 'atan2' || m === 'rem' ? ['f', 'f'] : ['f'], 'f')), type(['b', 'f', 'f'], ''), type(['i', 'i'], 'b')], codes = [
      // fail(site, a, b): leaves word of what happened, then stops everything.
      code([], [...put('site', [0x20, 0, 0xb7]), ...put('a', [0x20, 1]), ...put('b', [0x20, 2]), ...put('steps', [...gget('steps'), 0xb9]), ...put('depth', [...gget('depth'), 0xb7]), 0x00]),
      // make(n, size): takes the next free piece of memory, clears it, and writes n first.
      code(['i'], [...gget('heap'), 0xac, 0x20, 0, 0x20, 1, 0x7e, ...i64(23), 0x7c, ...i64(-16), 0x83, 0x7c, 0x22, 2, ...gget('end'), 0xac, 0x55, 0x04, 0x40, ...stop(0), 0x0b,
        ...gget('heap'), ...i32(0), 0x20, 2, 0xa7, ...gget('heap'), 0x6b, 0xfc, 11, 0, ...gget('heap'), 0x20, 0, 0x37, 3, 0,
        ...gget('heap'), 0x20, 2, 0xa7, ...gset('heap')]),
    ];
    for (const f of funcs) {
      sigs.push(type(f.params, none(f.ret)));
      codes.push(code(f.locals.slice(f.params.length), [...f.body.flatMap(stmt), 0x00]));
    }
    for (const f of funcs) {
      sigs.push(type(f.params.map(outer), none(outer(f.ret))));
      codes.push(code([], [...take('steps'), ...toI64, ...gset('steps'), ...take('limit'), ...toI64, ...gset('limit'), ...take('depth'), ...toI32, ...gset('depth'), ...take('heap'), ...toI32, ...gset('heap'), ...take('end'), ...toI32, ...gset('end'),
        ...f.params.flatMap((t, i) => [0x20, ...u(i), ...(t === 'i' ? [0xb0] : [])]), 0x10, ...u(ids.get(f.def)), ...(f.ret === 'i' ? [0xb9] : []),
        ...put('steps', [...gget('steps'), 0xb9]), ...put('heap', [...gget('heap'), 0xb7])]));
    }
    const globals = [['i', i64(0)], ['i', i64(0)], ['b', i32(0)], ['b', i32(0)], ['b', i32(0)]];
    const names = funcs.map((f, i) => [...text('f' + i), 0, ...u(FIRST + funcs.length + i)]);
    return new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
      ...section(1, vec(types.map((k) => { const [ps, r] = JSON.parse(k); return [0x60, ...vec(ps.map((t) => [TYPE[t]])), ...(r ? [1, TYPE[r]] : [0])]; }))),
      ...section(2, vec([[...text('e'), ...text('memory'), 2, 0, 1], ...MATHS.map((m, i) => [...text('e'), ...text(m), 0, ...u(sigs[i])])])),
      ...section(3, vec(sigs.slice(MATHS.length).map((t) => u(t)))),
      ...section(6, vec(globals.map(([t, init]) => [TYPE[t], 1, ...init, 0x0b]))),
      ...section(7, vec(names)), ...section(10, vec(codes))]);
  }

  // ---- memory ----

  // One block for the whole page, never grown, because growing would cut off every list
  // already in it. Phones and browsers only use the parts that get touched.
  const HEAP = 16384;
  let arena;
  function room() {
    if (arena !== undefined) return arena;
    arena = null;
    if (typeof WebAssembly === 'undefined' || typeof FinalizationRegistry === 'undefined') return arena;
    for (const mb of [128, 32, 8]) {
      try {
        const memory = new WebAssembly.Memory({ initial: mb * 16 }), { buffer } = memory;
        arena = { memory, buffer, talk: new Float64Array(buffer, 0, 8), calls: new Int32Array(buffer, CALLS, 2048), sizes: new Int32Array(buffer), top: HEAP, end: mb * 1048576, live: 0, free: new Map(), used: 0 };
        break;
      } catch { /* try a smaller one */ }
    }
    if (!arena) return arena;
    // Once JavaScript is done with a list, its place can be used again.
    const gone = new FinalizationRegistry(([at, size]) => {
      if (--arena.live === 0) { arena.top = HEAP; arena.free.clear(); return; }
      if (!arena.free.has(size)) arena.free.set(size, []);
      arena.free.get(size).push(at);
    });
    const view = (Kind, at, n, size) => {
      const list = new Kind(arena.buffer, at + 8, n);
      arena.live++;
      gone.register(list, [at, size]);
      return list;
    };
    const sizeOf = (Kind, n) => (n * Kind.BYTES_PER_ELEMENT + 23) & -16;
    // A new list of n zeros, in here if there's room.
    arena.list = (Kind, n) => {
      const size = sizeOf(Kind, n), old = arena.free.get(size);
      let at = old && old.pop();
      if (at === undefined) {
        if (arena.top + size > arena.end) return new Kind(n);
        at = arena.top;
        arena.top += size;
      }
      arena.sizes[at >> 2] = n;
      arena.sizes[(at >> 2) + 1] = 0;
      return view(Kind, at, n, size).fill(0);
    };
    // The list a fast function handed back: one it was given, or a new one. New ones
    // move down over whatever else it made and doesn't need any more.
    arena.back = (Kind, at, given) => {
      for (const x of given) if (x.byteOffset === at + 8) return x;
      const n = arena.sizes[at >> 2], size = sizeOf(Kind, n);
      if (at !== arena.top) new Uint8Array(arena.buffer).copyWithin(arena.top, at, at + size);
      at = arena.top;
      arena.top += size;
      return view(Kind, at, n, size);
    };
    return arena;
  }

  const api = { lower, toWasm, room, SLOT, why: { NOROOM, BROKE, DEEP, WHOLE, BIG, ZERO, INDEX, FIT, LENGTH, REKT, NOFOR } };
  if (typeof module !== 'undefined') module.exports = api;
  else root.jbbjWasm = api;
})(typeof self !== 'undefined' ? self : this);
