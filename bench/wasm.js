// The fast lane: functions that only use numbers, and say so with hints, also get
// written as WebAssembly. compile.js still writes every function as JavaScript, and
// each call picks: the fast lane if it can, JavaScript if not. Both give the same
// answers, errors, steps and paths, so nothing but speed depends on it.
//
// 1. lower() turns the functions into a small typed form with every check spelled out.
// 2. toWasm() writes that as WebAssembly.
// 3. arena is the memory that lists of numbers live in, where both sides can reach them.
(function (root) {
  // Types: 'i' whole (64 bit), 'f' decimal, 'b' bool, 'w', 'd' and 'y' packed lists, 'v' nothing.
  const KIND = { whole: 'i', small: 'i', int: 'i', decimal: 'f', bool: 'b', wholes: 'w', decimals: 'd', bytes: 'y' };
  const TYPE = { i: 0x7e, f: 0x7c, b: 0x7f, w: 0x7f, d: 0x7f, y: 0x7f, p: 0x7f, V: 0x7b }; // p: an address, V: two decimals side by side
  const SAFE = Number.MAX_SAFE_INTEGER;
  // Why it stopped. NOROOM isn't an error: the call is done again in JavaScript.
  const [NOROOM, BROKE, DEEP, WHOLE, BIG, ZERO, INDEX, FIT, LENGTH, REKT, NOFOR, SHIFT] = Array(12).keys();
  const SLOT = { steps: 0, limit: 1, depth: 2, heap: 3, end: 4, site: 5, a: 6, b: 7 };
  const WIDE = { d: 3, w: 2, y: 0 }; // how far a position moves: 8, 4 or 1 bytes
  const CALLS = 64; // where the calls we're in are kept, 4 bytes each

  // What's the smallest and biggest x can be? For things like a plain number, something out of
  // a packed list, min and max, and maths on those.
  function range(x) {
    if (x.e === 'lit' && !Number.isNaN(Number(x.v)) && typeof x.v !== 'boolean' && typeof x.v !== 'string') return [Number(x.v), Number(x.v)];
    if (x.e === 'neg') { const [a, b] = range(x.a); return [-b, -a]; }
    if (x.e === 'call' && x.native && (x.f.name === 'min' || x.f.name === 'max')) {
      const [a, b] = x.args.map(range), f = Math[x.f.name];
      return [f(a[0], b[0]), f(a[1], b[1])];
    }
    if (x.e === 'call' && x.native && x.f.name === 'len') return [0, 16777216];
    if (x.e === 'index' && !x.global && (x.a.t === 'bytes' || x.a.t === 'wholes')) return x.a.t === 'bytes' ? [0, 255] : [-2147483648, 2147483647];
    if (x.e === 'bin') return spread(x.op, x.a, x.b);
    return [-Infinity, Infinity];
  }
  function spread(op, x, y) {
    const any = [-Infinity, Infinity];
    if (!['+', '-', '*', '<<', '>>', '&', '|', '^'].includes(op)) return any;
    const [a, b] = range(x), [c, d] = range(y);
    if (op === '&' && (c >= 0 || a >= 0)) return [0, Math.min(a >= 0 ? b : Infinity, c >= 0 ? d : Infinity)];
    if (![a, b, c, d].every((v) => Number.isSafeInteger(v))) return any;
    if (op === '+') return [a + c, b + d];
    if (op === '-') return [a - d, b - c];
    if (op === '<<' || op === '>>') return c === d && c >= 0 && c < 64 ? (op === '<<' ? [a * 2 ** c, b * 2 ** c] : [Math.floor(a / 2 ** c), Math.floor(b / 2 ** c)]) : any;
    if (op === '*') { const all = [a * c, a * d, b * c, b * d]; return [Math.min(...all), Math.max(...all)]; }
    // & | and ^ need no more bits than their sides do.
    const most = 2 ** Math.ceil(Math.log2(Math.max(-a, b + 1, -c, d + 1, 1)));
    return [a < 0 || c < 0 ? -most : 0, most - 1];
  }
  const settled = (x) => { const [a, b] = x.s === 'rotate' ? [-Infinity, 0] : spread(x.op, x.a, x.b); return a >= -SAFE && b <= SAFE; };
  const clamped = (x) => range(x).every((v) => Math.abs(v) < 2 ** 52);

  class No extends Error {}
  const no = (why, line) => { throw new No(`${why} (line ${line})`); };

  // Everything in a function's code, for looking through it.
  function walk(x, f) {
    if (x === null || typeof x !== 'object') return;
    if (!Array.isArray(x)) f(x);
    for (const k in x) if (!['t', 'v', 'hint', 'direct', 'home', 'global', 'vars', 'type'].includes(k) || (k === 'v' && Array.isArray(x[k]))) walk(x[k], f);
  }

  // weigh and steady are compile.js's, so steps are counted the same way.
  function lower(files, { weigh, steady, pairs = pairsWork() }) {
    const sites = [[NOROOM]], skipped = [], defs = new Map();
    for (const file of files) for (const st of file.ast) {
      if (st.s !== 'def' || st.def.shader) continue;
      const info = { st, home: file, outer: new Set(), needs: new Set(), calls: new Set(), loops: false,
        guess: st.def.hints.some((h) => !h) || !st.def.returns && st.def.ret !== 'rekt' }; // are some types only worked out, not said?
      walk(st.def.body, (x) => {
        if (x.global) { info.needs.add(x.global); if (x.global.fixed === undefined) { info.outer.add(x.global); if (!x.global.hint) info.guess = true; } }
        if ((x.e === 'bin' || x.s === 'rotate' && x.target.e === 'name') && ['+', '-', '*', '&', '|', '^', '<<'].includes(x.op) && (x.t === 'int' || x.t === 'small') && !x.strict && !settled(x)) info.guess = true;
        // A decimal that's rounded can be too big a whole number for here, unless it's clamped first.
        if (x.e === 'call' && x.native && (x.f.name === 'floor' || x.f.name === 'round') && x.args[0].t === 'decimal' && !clamped(x.args[0])) info.guess = true;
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
        const was = a.outer.size + a.needs.size + a.calls.size + a.loops + a.guess;
        for (const k of ['outer', 'needs', 'calls']) for (const y of b[k]) a[k].add(y);
        a.loops = a.loops || b.loops || a.calls.has(def);
        a.guess = a.guess || b.guess;
        if (a.outer.size + a.needs.size + a.calls.size + a.loops + a.guess !== was) more = true;
      }
    }
    for (const a of defs.values()) a.outer = [...a.outer];
    // One that calls a function we can't do can't be done either, so go round until it settles.
    for (;;) {
      const out = [], before = defs.size;
      for (const [def, info] of defs) {
        try { out.push({ ...one(def, info, defs, sites, weigh, steady, pairs), ...info }); } catch (e) {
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
        if (x.op === 'storep') stores.push(x.list);
        if (x.op === 'set') { let y = x.x; while (y.op === 'seq') y = y.x; fresh.set(x.n, fresh.get(x.n) !== false && y.op === 'make'); }
      });
      f.writes = stores.some((n) => !fresh.get(n));
    }
    for (const f of funcs) f.all = [f, ...[...f.calls].map((d) => by.get(d))];
    for (const f of funcs) f.undo = f.all.some((g) => g.makes) && f.all.some((g) => g.writes);
    return funcs;
  }

  function one(def, { st, outer }, defs, sites, weigh, steady, pairs) {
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

    const gives = (d, l) => (d.returns ? kind(d.returns, l) : d.ret === 'rekt' ? 'v' : kind(d.ret, l));
    const ret = gives(def, line);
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
      if (!'if'.includes(a.t) || !'if'.includes(b.t)) no('maths needs numbers', l);
      const t = op === '/' || a.t === 'f' || b.t === 'f' ? 'f' : 'i';
      if (op === '//' && t === 'f') no('// only divides whole numbers', l);
      if (BITS[op]) return t === 'f' ? no('bits are for whole numbers', l) : bits(op, a, b, l);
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
      if (op === '//' || op === '%') {
        if (!nonzero) before.push({ op: 'if', c: bin('eq', y, int(0), 'b'), yes: [fail(ZERO, l)], no: [] });
        return seq(before, bin(op === '//' ? 'div' : 'rem', x, y));
      }
      if (op === '*') return seq(before, mul(x, y, l));
      const [pr, r] = once(bin(op === '+' ? 'add' : 'sub', x, y));
      return seq([...before, ...pr, unless(inRange(r), fail(WHOLE, l))], r);
    }

    const BITS = { '&': 'and64', '|': 'or64', '^': 'xor64', '<<': 'shl', '>>': 'sar' };
    function bits(op, a, b, l) {
      const [pa, x] = once(a), [pb, y] = once(b), before = [...pa, ...pb];
      if (op !== '<<' && op !== '>>') {
        const r = bin(BITS[op], x, y);
        // Only two negative numbers can come out past SAFE, and only by one.
        if (op === '&' && [x, y].some((v) => v.op === 'const' && v.v >= 0)) return seq(before, r);
        const [pr, n] = once(r);
        return seq([...before, ...pr, unless(inRange(n), fail(WHOLE, l))], n);
      }
      if (y.op !== 'const' || y.v > 256 || y.v < 0) before.push(unless(bin('leu', y, int(256), 'b'), fail(SHIFT, l, y)));
      // The machine only looks at 6 bits of how far to shift. Past 63 is the same as 63.
      const [pf, far] = y.op === 'const' ? [[], int(Math.min(63, y.v))] : once({ op: 'pick', c: bin('lt', y, int(63), 'b'), a: y, b: int(63), t: 'i' });
      before.push(...pf);
      if (op === '>>') return seq(before, bin('sar', x, far));
      const most = y.op === 'const' ? int(Math.floor(SAFE / 2 ** y.v)) : bin('shr', int(SAFE), far), twice = y.op === 'const' ? int(2 * most.v) : bin('mul', most, int(2));
      return seq([...before, unless(bin('leu', bin('add', x, most), twice, 'b'), fail(WHOLE, l))], bin('shl', x, far));
    }

    // A list and a position. Gives what to run first, the check, and how to read or write there.
    let known = new Map(); // places in the loop we're in that were checked before it started
    function spot(a, i, sc, l) {
      const kept = known.get(i);
      if (kept) return { before: [], check: [], read: (t) => ({ op: 'loadp', n: kept.p, off: 0, t, small: kept.list.t === 'y' }), write: (x, t) => ({ op: 'storep', n: kept.p, off: 0, x, t, list: kept.list.n }) };
      const [pa, xs] = once(expr(a, sc)), fast = quick(i, sc), [pi, at] = once(fast || expr(i, sc));
      if (at.t !== 'i') no('a position has to be whole', l);
      return {
        before: [...pa, ...pi], read: (t) => ({ op: 'load', a: xs, i: at, t }), write: (x, t) => ({ op: 'store', a: xs, i: at, x, t }),
        check: [unless(bin('ltu', at, { op: 'len', a: xs, t: 'i' }, 'b'),
          // Redo it with every check, in case being too big is the real problem.
          fast && i.e === 'bin' ? { op: 'block', body: [fail(INDEX, l, expr(i, sc), { op: 'len', a: xs, t: 'i' })] } : fail(INDEX, l, at, { op: 'len', a: xs, t: 'i' }))],
      };
    }

    // For an inner loop, airdrop j in n: finds the places like a[row * n + j] that move
    // by the same amount each time round. Whether they all stay inside their lists can
    // be asked once, before the loop. Gives null if there are none.
    function survey(s, sc) {
      const inside = new Set(), spots = [];
      let plain = true;
      walk(s.body, (x) => {
        if (x.s === 'airdrop' || x.s === 'hodl' || x.s === 'degen' || x.direct || (x.e === 'call' && !['sin', 'cos', 'sqrt', 'exp', 'log', 'atan2', 'min', 'max', 'abs', 'len'].includes(x.f.name))) plain = false;
        if (x.s === 'allin') inside.add(x.name);
        if (x.e === 'index' && !x.global) spots.push(x);
      });
      if (!plain || s.v.rotated || inside.has(s.name)) return null;
      // Something from before the loop that nothing changes.
      const settled = (x) => {
        if (x.e === 'lit') return x.t === 'small' && x.v >= 0 || x.t === 'decimal' ? expr(x, sc) : null;
        if (x.e !== 'name' || x.name === s.name || inside.has(x.name)) return null;
        const f = find(sc, x.name);
        return f ? (f.v.rotated ? null : expr(x, sc)) : x.global ? reach(x.global, x.line) : null;
      };
      const count = (x) => { const y = settled(x); return y && y.t === 'i' ? y : null; }, isJ = (x) => x.e === 'name' && x.name === s.name;
      const atoms = [], places = new Map(), found = new Map();
      const place = (x) => { // the parts of a position that stay, and what j is multiplied by
        const stay = [], by = [], used = [];
        const part = (y) => {
          if (y.e === 'bin' && y.op === '+') return part(y.a) && part(y.b);
          if (isJ(y)) return by.push(int(1));
          if (y.e === 'bin' && y.op === '*') {
            const a = count(y.a), b = count(y.b);
            if (a && b) { used.push(a, b); return stay.push(bin('mul', a, b)); }
            if (a && isJ(y.b) || b && isJ(y.a)) { used.push(a || b); return by.push(a || b); }
            return false;
          }
          const a = count(y);
          if (a) { used.push(a); stay.push(a); }
          return a;
        };
        return part(x) && stay.length + by.length < 7 ? { stay, by, used } : null;
      };
      for (const x of spots) {
        const list = x.a.e === 'name' && settled(x.a), at = list && 'wdy'.includes(list.t) && place(x.i);
        if (!at) continue;
        const key = JSON.stringify([list.n, at.stay, at.by]);
        if (!places.has(key)) {
          atoms.push(...at.used);
          const add = (xs) => (xs.length ? xs.reduce((a, b) => bin('add', a, b)) : int(0));
          places.set(key, { list, base: add(at.stay), by: add(at.by), one: at.by.length === 1 && at.by[0].op === 'const' && at.by[0].v === 1, p: local('p') });
        }
        found.set(x.i, places.get(key));
      }
      return found.size ? { atoms, places: [...places.values()], found, settled } : null;
    }

    // Two at a time, for a loop that only fills in one place from others: a[i] = b[i] * x + c[i].
    // Answers with an error in them are left for the normal loop, which then finds the same error.
    function twoByTwo(s, { found, settled }, i, end) {
      const [r] = s.body, home = r.s === 'rotate' && r.target.e === 'index' && found.get(r.target.i);
      if (!pairs || s.body.length !== 1 || !home || !home.one || home.list.t !== 'd') return null;
      const before = [], from = new Set();
      let sums = 0;
      const leaf = (x) => {
        if (x.e === 'index' && found.has(x.i)) {
          const at = found.get(x.i);
          if (!at.one || at.list.t !== 'd') return null;
          if (at !== home) from.add(at);
          return (off) => ({ op: 'loadp', n: at.p, off, t: 'V' });
        }
        const y = settled(x);
        if (!y || !'if'.includes(y.t)) return null;
        const n = local('V');
        before.push(set(n, { op: 'both', a: toF(y), t: 'V' }));
        return () => get(n);
      };
      const tree = (x) => {
        if (x.e !== 'bin') return x.e === 'neg' && x.t === 'decimal' ? ((a) => a && ((off) => ({ op: 'neg', a: a(off), t: 'V' })))(tree(x.a)) : leaf(x);
        // Too big can't hide in a sum or a product. It can under a division, so only divide by something plain.
        if (x.t !== 'decimal' || !'+-*/'.includes(x.op)) return null;
        const a = tree(x.a), b = x.op === '/' ? leaf(x.b) : tree(x.b);
        sums++;
        return a && b && ((off) => bin({ '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' }[x.op], a(off), b(off), 'V'));
      };
      if (r.op && !'+-*/'.includes(r.op)) return null;
      const want = tree(r.op ? { e: 'bin', op: r.op, a: r.target, b: r.x, t: 'decimal', line: r.line } : r.x);
      if (!want) return null;
      const four = [0, 16].map((off) => { const n = local('V'); return { n, off, make: set(n, want(off)) }; });
      // Reading just behind where it writes would see numbers it shouldn't yet.
      const size = bin('shl', end, int(3)), apart = [...from].map((at) => bin('geu', bin('sub', bin('sub', { op: 'wide', n: home.p, t: 'i' }, { op: 'wide', n: at.p, t: 'i' }), int(1)), bin('sub', size, int(1)), 'b'));
      const step = [...new Set([home, ...from])].map((at) => ({ op: 'bump', n: at.p, by: int(32) }));
      const loop = { op: 'loop', c: bin('le', bin('add', get(i), int(4)), end, 'b'), step: [...step, set(i, bin('add', get(i), int(4)))], body: [...four.map((f) => f.make),
        ...(sums ? [unless({ op: 'fine', a: get(four[0].n), b: get(four[1].n), t: 'b' }, { op: 'break' })] : []), ...four.map((f) => ({ op: 'storep', n: home.p, off: f.off, x: get(f.n), t: 'V', list: home.list.n }))] };
      const go = [...before, loop];
      return apart.length ? [{ op: 'if', c: apart.reduce((a, b) => ({ op: 'and', a, b, t: 'b' })), yes: go, no: [] }] : go;
    }
    const COMPARE = { '==': 'eq', '!=': 'ne', '<': 'lt', '<=': 'le', '>': 'gt', '>=': 'ge' };

    function expr(x, sc) {
      const l = x.line;
      switch (x.e) {
        case 'lit': {
          if (typeof x.v === 'boolean') return { op: 'const', t: 'b', v: x.v ? 1 : 0 };
          const t = typeof x.v === 'bigint' ? no('too big a number', l) : kind(x.t, l);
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
          if (!'wdy'.includes(t)) no('only packed lists so far', l);
          const { before, check, read } = spot(x.a, x.i, sc, l);
          return seq([...before, ...check], read(t === 'd' ? 'f' : 'i'));
        }
        case 'call': {
          const args = x.args.map((y) => expr(y, sc)), name = x.f.name;
          if (x.direct) {
            const d = x.direct.def, info = defs.get(d);
            if (!info) no(`calls ${d.name}, which can't be done`, l);
            if (args.length < d.params.length) no('leaves out an argument', l);
            return { op: 'call', def: d, args: [...args.map((y, i) => as(y, kind(d.vars[i].t, l), l)), ...info.outer.map((g) => reach(g, l))], site: note([DEEP, l, d.name]), t: gives(d, l) };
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
          if ((name === 'floor' || name === 'round') && 'if'.includes(args[0].t)) {
            if (args[0].t === 'i') return args[0];
            const [p, y] = once(args[0]), [q, low] = once({ op: 'floor', a: y, t: 'f' }), half = { op: 'const', t: 'f', v: 0.5 };
            const n = name === 'floor' ? low : { op: 'pick', c: bin('ge', bin('sub', y, low), half, 'b'), a: bin('add', low, { op: 'const', t: 'f', v: 1 }), b: low, t: 'f' };
            if (clamped(x.args[0])) return seq([...p, ...q], { op: 'toI', a: n, t: 'i' });
            const [r, m] = once(n);
            return seq([...p, ...q, ...r, unless(bin('le', { op: 'abs', a: m, t: 'f' }, { op: 'const', t: 'f', v: 9007199254740991 }, 'b'), fail(WHOLE, l))], { op: 'toI', a: m, t: 'i' });
          }
          if (name === 'len') return { op: 'len', a: 'wdy'.includes(args[0].t) ? args[0] : no('only packed lists so far', l), t: 'i' };
          if (name === 'abs' && 'if'.includes(args[0].t)) {
            if (args[0].t === 'f') return { op: 'abs', a: args[0], t: 'f' };
            const [p, y] = once(args[0]);
            return seq(p, { op: 'pick', c: bin('lt', y, int(0), 'b'), a: bin('sub', int(0), y), b: y, t: 'i' });
          }
          if ((name === 'decimals' || name === 'wholes' || name === 'bytes') && args[0].t === 'i') {
            const [p, n] = once(args[0]), t = KIND[name];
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
              const { a, i } = s.target, t = kind(a.t, l), { before, check, read, write } = spot(a, i, sc, l);
              if (!'wdy'.includes(t)) no('only packed lists so far', l);
              const [pw, w] = once(expr(s.x, sc));
              let v = w;
              if (t === 'd') {
                v = s.op ? maths(s.op, read('f'), w, l) : toF(w);
                if (v.t !== 'f') no('a decimals list needs a number', l);
                out.push(...before, ...pw, ...check, write(v, t));
              } else {
                const top = t === 'y' ? 255 : 4294967295, low = t === 'y' ? 0 : 2147483648;
                if (w.t !== 'i') no('a wholes list needs a whole number', l);
                const [pv, y] = once(s.op ? maths(s.op, read('i'), w, l) : w);
                if (y.t !== 'i') no('a wholes list needs a whole number', l);
                out.push(...before, ...pw, ...check, ...pv, unless(bin('leu', bin('add', y, int(low)), int(top), 'b'), fail(FIT, l, y, undefined, a.t)), write(y, t));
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
            const end = over.t === 'i' ? over : 'wdy'.includes(over.t) ? { op: 'len', a: over, t: 'i' } : no(`can't airdrop to that yet`, l);
            const cost = 1 + weigh(s.body), once1 = steady(s.body), count = s.xs.e === 'name' && find(sc, s.xs.name);
            const inner = { name: s.name, v: s.v, n: x, next: sc, ...(over.t === 'i' && { counter: (count && count.v) || true }) };
            out.push(...p);
            if (once1) out.push({ op: 'if', c: bin('gt', end, int(0), 'b'), yes: [tick(end, l, cost)], no: [] });
            const loop = (step) => ({
              op: 'loop', c: bin('lt', get(i), end, 'b'), step: [...step, set(i, bin('add', get(i), int(1)))],
              body: [...(once1 ? [] : [tick(int(cost), l)]), set(x, as(over.t === 'i' ? get(i) : { op: 'load', a: over, i: get(i), t: over.t === 'd' ? 'f' : 'i' }, locals[x], l)), ...block(s.body, inner, true)],
            });
            out.push(set(i, int(0)));
            const plan = once1 && over.t === 'i' ? survey(s, sc) : null;
            if (!plan) { out.push(loop([])); break; }
            // Two versions of the loop. The quick one is for when every place it goes was
            // checked first. The other checks as it goes, and gives any error at the right time.
            const each = (at) => WIDE[at.list.t], and = (a, b) => ({ op: 'and', a, b, t: 'b' });
            const small = bin('eq', bin('shr', [...plan.atoms, end].reduce((a, b) => bin('or64', a, b)), int(30)), int(0), 'b');
            const ok = plan.places.map((at) => bin('lt', bin('add', at.base, bin('mul', at.by, bin('sub', end, int(1)))), { op: 'len', a: at.list, t: 'i' }, 'b'));
            const slow = loop([]), was = known;
            known = plan.found;
            const two = twoByTwo(s, plan, i, end), quicker = loop(plan.places.map((at) => ({ op: 'bump', n: at.p, by: bin('shl', at.by, int(each(at))) })));
            known = was;
            out.push({ op: 'if', c: bin('gt', end, int(0), 'b'), no: [], yes: [{ op: 'if', c: ok.reduce(and, small),
              yes: [...plan.places.map((at) => set(at.p, { op: 'addr', a: at.list, i: at.base, t: 'p', size: each(at) })), ...(two || []), quicker], no: [slow] }] });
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
    i: { add: 0x7c, sub: 0x7d, mul: 0x7e, div: 0x7f, rem: 0x81, and64: 0x83, or64: 0x84, xor64: 0x85, shr: 0x88, sar: 0x87, eq: 0x51, ne: 0x52, lt: 0x53, ltu: 0x54, geu: 0x5a, shl: 0x86, gt: 0x55, le: 0x57, leu: 0x58, ge: 0x59 },
    f: { add: 0xa0, sub: 0xa1, mul: 0xa2, div: 0xa3, eq: 0x61, ne: 0x62, lt: 0x63, gt: 0x64, le: 0x65, ge: 0x66, min: 0xa4, max: 0xa5 },
    V: { add: [0xfd, 0xf0, 1], sub: [0xfd, 0xf1, 1], mul: [0xfd, 0xf2, 1], div: [0xfd, 0xf3, 1] },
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
        case 'toI': return [...expr(x.a), 0xb0];
        case 'floor': return [...expr(x.a), 0x9c];
        case 'not': return [...expr(x.a), 0x45];
        case 'neg': return [...expr(x.a), ...(x.t === 'V' ? [0xfd, 0xed, 1] : [0x9a])];
        case 'both': return [...expr(x.a), 0xfd, 0x14];
        case 'fine': return [...[x.a, x.b].flatMap((y) => [...expr(y), ...expr(y), ...OPS.V.sub, 0xfd, 0x0c, ...Array(16).fill(0), 0xfd, 0x47]), 0xfd, 0x4e, 0xfd, 0xc3, 1];
        case 'wide': return [0x20, ...u(x.n), 0xad];
        case 'addr': return [...expr(x.a), ...expr(x.i), 0xa7, ...i32(x.size), 0x74, 0x6a, ...i32(8), 0x6a];
        case 'loadp': return [0x20, ...u(x.n), ...(x.t === 'V' ? [0xfd, 0, 3] : x.t === 'f' ? [0x2b, 3] : x.small ? [0x31, 0] : [0x34, 2]), x.off];
        case 'abs': return [...expr(x.a), 0x99];
        case 'and': case 'or': {
          const a = expr(x.a); deep++; const b = expr(x.b); deep--;
          return x.op === 'and' ? [...a, 0x04, 0x7f, ...b, 0x05, ...i32(0), 0x0b] : [...a, 0x04, 0x7f, ...i32(1), 0x05, ...b, 0x0b];
        }
        case 'pick': return [...expr(x.a), ...expr(x.b), ...expr(x.c), 0x1b];
        case 'len': return [...expr(x.a), 0x29, 3, 0];
        case 'load': return [...place(x, x.a.t), ...(x.t === 'f' ? [0x2b, 3, 8] : x.a.t === 'y' ? [0x31, 0, 8] : [0x34, 2, 8])];
        case 'make': return [...expr(x.n), ...i64(1 << WIDE[x.t]), 0x10, MAKE];
        case 'math': return [...x.args.flatMap(expr), ...(x.f === 'sqrt' ? [0x9f] : [0x10, MATHS.indexOf(x.f)])];
        case 'call': return [...x.args.flatMap(expr), ...enter(x.site), 0x10, ...u(ids.get(x.def)), ...leave];
        default: return [...expr(x.a), ...expr(x.b), ...[OPS[x.a.t][x.op]].flat()];
      }
    }
    const STORE = { d: [0x39, 3], w: [0x3e, 2], y: [0x3c, 0] };
    const place = (x, t) => [...expr(x.a), ...expr(x.i), 0xa7, ...i32(WIDE[t]), 0x74, 0x6a];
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
        case 'store': return [...place(x, x.t), ...expr(x.x), ...STORE[x.t], 8];
        case 'storep': return [0x20, ...u(x.n), ...expr(x.x), ...(x.t === 'V' ? [0xfd, 0x0b, 3] : STORE[x.t]), x.off];
        case 'bump': return [0x20, ...u(x.n), ...expr(x.by), 0xa7, 0x6a, 0x21, ...u(x.n)];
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

  // Can this browser do two decimals at once? Tried once, on the smallest program that does.
  let pairsKnown;
  function pairsWork() {
    pairsKnown ??= typeof WebAssembly !== 'undefined' && WebAssembly.validate(new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 5, 1, 0x60, 0, 1, 0x7b, 3, 2, 1, 0, 10, 15, 1, 13, 0, 0x44, 0, 0, 0, 0, 0, 0, 0, 0, 0xfd, 0x14, 0x0b]));
    return pairsKnown;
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

  const api = { lower, toWasm, room, SLOT, why: { NOROOM, BROKE, DEEP, WHOLE, BIG, ZERO, INDEX, FIT, LENGTH, REKT, NOFOR, SHIFT } };
  if (typeof module !== 'undefined') module.exports = api;
  else root.jbbjWasm = api;
})(typeof self !== 'undefined' ? self : this);
