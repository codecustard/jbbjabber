// Puts new code into a program that's still going, and keeps what has happened in it.
//
// The new program is started on its own first, so there are three versions of everything in
// it: how the old code began, how things are now, and how the new code begins. Whatever has
// changed since the old code began stays as it is now. All the rest comes from the new code.
// So a new speed or a new drawing shows up at once, and the score and everyone's place stay.
//
// A function that remembers variables from where it was made, like the one in a timer, counts
// as a thing with those variables in it. Functions that share one go on sharing it.
//
// It only works between turns, when nothing in the old program is running, and the old one is
// no use afterwards. When a value doesn't fit the new code, carry throws a Misfit, and the new
// program has to begin from the start.
(function (root) {
  class Misfit extends Error {}
  const misfit = (msg) => { throw new Misfit(msg); };
  const LEFT = new Set(['line', 'type']);

  // Gives every function in a program a label, to find the same one in the next version:
  // { n, file, name, top, def, captures, text, parent, kids,
  // info }. captures: the variables it uses from the function or loop around it. info: what the
  // compiler knows about those. Goes before the types are worked out.
  function label(files) {
    const all = [];
    for (const f of files) {
      const home = { file: f.name, kids: [] }, stack = [];
      const use = (sc, name) => {
        while (sc && sc.name !== name) sc = sc.next;
        if (sc) for (let i = sc.depth; i < stack.length; i++) stack[i].captures.add(name);
      };
      const bind = (sc, name) => ({ name, depth: stack.length, next: sc });
      const func = (def, sc, top) => {
        const parent = stack[stack.length - 1] || home;
        const at = { n: all.length, file: f.name, home: f, line: def.line, name: def.name, top, def, captures: new Set(), info: {}, parent, kids: [], text: JSON.stringify(def, (k, v) => (LEFT.has(k) ? undefined : typeof v === 'bigint' ? `${v}n` : v)) };
        // Hidden from everything that walks through the program, because it goes round in a circle.
        Object.defineProperty(def, 'at', { value: at, enumerable: false });
        parent.kids.push(at);
        all.push(at);
        stack.push(at);
        def.params.forEach((p, i) => { if (def.defaults[i]) look(def.defaults[i], sc); sc = bind(sc, p); });
        block(def.body, sc, false);
        stack.pop();
      };
      const look = (x, sc) => {
        if (x === null || typeof x !== 'object') return;
        if (Array.isArray(x)) { x.forEach((y) => look(y, sc)); return; }
        if (x.e === 'name') use(sc, x.name);
        else if (x.e === 'jb') func(x.def, sc, false);
        else if (x.e) for (const k in x) if (!LEFT.has(k)) look(x[k], sc);
      };
      const block = (stmts, sc, top) => {
        for (const st of stmts) switch (st.s) {
          case 'allin': look(st.x, sc); if (!top) sc = bind(sc, st.name); break;
          case 'def': case 'mint': if (!top) sc = bind(sc, st.def.name); func(st.def, sc, top); break;
          case 'rotate': look(st.target, sc); look(st.x, sc); break;
          case 'ape': look(st.cond, sc); block(st.yes, sc, false); block(st.no, sc, false); break;
          case 'hodl': look(st.cond, sc); block(st.body, sc, false); break;
          case 'airdrop': look(st.xs, sc); block(st.body, bind(sc, st.name), false); break;
          case 'degen': block(st.body, sc, false); block(st.rescue, bind(sc, st.name), false); break;
          default: look(st.x, sc); look(st.cond, sc); look(st.msg, sc);
        }
      };
      block(f.ast, null, true);
    }
    return all;
  }

  // The sort of thing that has other things in it. null for anything else.
  const isPacked = (v) => v instanceof Int32Array || v instanceof Float64Array || v instanceof Uint8Array;
  const labelOf = (f) => f.from || (f.def && f.def.at) || null;
  const remembers = (f) => { const l = labelOf(f); return l !== null && l.captures.size > 0; };
  const kindOf = (v, { Coin }) => (v === null || typeof v !== 'object' ? null : Array.isArray(v) ? 'list' : isPacked(v) ? v.constructor.name : v instanceof Map ? 'bag' : v instanceof Coin ? 'coin' : remembers(v) ? 'jb' : null);

  // How everything is at this moment. roots: key -> { get, set, ... }.
  function snapshot(inner, roots) {
    const at = new Map([...roots].map(([k, r]) => [k, r.get()])), seen = new Map(), todo = [...at.values()];
    while (todo.length) {
      const v = todo.pop(), kind = kindOf(v, inner);
      if (!kind || seen.has(v)) continue;
      const copy = kind === 'bag' ? new Map(v) : kind === 'coin' ? { ...v.v } : kind === 'jb' ? inner.recall(v) : v.slice();
      seen.set(v, copy);
      if (kind === 'list') for (const x of copy) todo.push(x);
      else if (kind === 'bag') for (const x of copy.values()) todo.push(x);
      else if (kind === 'coin' || kind === 'jb') for (const k in copy) todo.push(copy[k]);
    }
    return { at, seen };
  }

  // Everything a program can change: its top level names, and what its host keeps for it.
  function rootsOf(inner, more = []) {
    const roots = new Map();
    for (const slot of inner.slots()) {
      const made = slot.file.ast.filter((st) => st.s === 'allin' && st.name === slot.name);
      // Only what this code can change can be different later. The rest is known to be what it says.
      roots.set(`${slot.file.name ?? ''} ${slot.name}`, { ...slot, v: made.length === 1 ? made[0].v : null, changes: made.length > 0 && slot.file.rotated.has(slot.name), who: `'${slot.name}'` });
    }
    for (const [name, slot] of Object.entries(more)) roots.set(`host ${name}`, { ...slot, v: null, changes: true, who: 'the game' });
    return roots;
  }
  // A program that can be swapped: its start() result, made with hot, just after it began.
  function watch(session, more) {
    const { inner } = session, roots = rootsOf(inner, more);
    return { inner, roots, began: snapshot(inner, roots) };
  }

  // Moves what has happened in was over to now. Both are from watch. also(move) can carry
  // things that aren't in a slot: move gives the new version of a value from the old program.
  function carry(was, now, also) {
    const { Coin, Dec, Module, fit, decimal, typeOf } = now.inner;
    const kind = (v) => kindOf(v, now.inner), isJb = (v) => typeOf(v) === 'jb';
    const same = (a, b) => a === b || (a instanceof Dec && b instanceof Dec && Object.is(a.v, b.v));

    // ---- which function or type in the new code is this one? ----
    const homes = new Map(), newHome = (file) => {
      if (!homes.size) for (const l of now.inner.labels) { let p = l; while (p.parent) p = p.parent; homes.set(p.file, p); }
      return homes.get(file);
    };
    const twins = new Map();
    const twin = (l) => {
      if (!twins.has(l)) {
        const over = l.parent && (l.parent.parent ? twin(l.parent) : newHome(l.file)), alike = (p) => p.kids.filter((k) => k.name === l.name);
        const old = l.parent ? alike(l.parent) : [], next = over ? alike(over) : [];
        // With one added or taken away, only one that reads exactly the same is sure to be it.
        const exact = next.filter((k) => k.text === l.text);
        twins.set(l, next.length === old.length ? next[old.indexOf(l)] : exact.length === 1 ? exact[0] : null);
      }
      return twins.get(l);
    };
    const types = new Map();
    for (const l of was.inner.labels) if (l.def.mint) { const t = twin(l); types.set(l.def.type, t && t.def.mint ? t.def.type : null); }

    // ---- what goes with what, from how both programs began ----
    const pairs = new Map(), taken = new Set();
    {
      const todo = [];
      for (const [key, v] of was.began.at) if (now.began.at.has(key)) todo.push([v, now.began.at.get(key)]);
      for (let i = 0; i < todo.length; i++) {
        const [a, b] = todo[i], k = kind(a);
        if (!k || k !== kind(b) || pairs.has(a) || taken.has(b) || (k === 'coin' && types.get(a.type) !== b.type) || (k === 'jb' && twin(labelOf(a)) !== labelOf(b))) continue;
        pairs.set(a, b); taken.add(b);
        const from = was.began.seen.get(a), to = now.began.seen.get(b);
        if (k === 'list') from.forEach((x, j) => { if (j < to.length) todo.push([x, to[j]]); });
        else if (k === 'bag') from.forEach((x, j) => { if (to.has(j)) todo.push([x, to.get(j)]); });
        else if (k === 'coin' || k === 'jb') for (const j in from) if (to[j] !== undefined) todo.push([from[j], to[j]]);
      }
    }

    // ---- variables that functions remember ----
    // Two functions can share one. To see that, the old variable gets a Shared put in it the
    // first time: what was there, and the variable that took its place. Whoever comes by next
    // finds it. Starts with the ones that already have a place in the new program.
    class Shared { constructor(value) { this.value = value; this.cell = null; } }
    const shared = (cell) => { let v = cell.v; if (!(v instanceof Shared)) cell.v = v = new Shared(cell.out(v)); return v; };
    for (const [a, b] of pairs) if (kind(a) === 'jb') {
      const to = now.inner.cells(b), from = was.inner.cells(a);
      for (const k in from) if (to[k]) shared(from[k]).cell ||= to[k];
    }

    // Has something been put in it, taken out or replaced since it began?
    const touched = (v) => {
      const s = was.began.seen.get(v), k = kind(v);
      if (k === 'jb') return false; // another function there is just the new code's
      if (k === 'bag') return s.size !== v.size || [...v].some(([key, y]) => !s.has(key) || !same(s.get(key), y));
      if (k === 'coin') return Object.keys(s).some((key) => !same(s[key], v.v[key]));
      return s.length !== v.length || v.some((y, i) => !same(s[i], y));
    };

    // ---- carrying ----
    const moved = new Map(), merged = new Set(), filled = new Set();
    // One place: what it began as, what's there now, and what the new code begins with.
    function choose(began, live, fresh, who) {
      if (!same(began, live)) return move(live, who);
      const k = kind(live);
      if (!k) return fresh;
      if (pairs.has(live)) merge(live, who);
      else if (k !== kind(fresh) && touched(live)) misfit(`${who} is a different kind of thing now`);
      return fresh;
    }
    function move(v, who) {
      if (v === null || typeof v !== 'object' || v instanceof Dec) return v;
      if (v instanceof Module) return [...now.roots.values()].map((r) => r.get()).find((m) => m instanceof Module && m.name === v.name) || misfit(`${who} holds ${v.name}, which isn't forked any more`);
      if (pairs.has(v)) { merge(v, who); return pairs.get(v); }
      if (moved.has(v)) return moved.get(v);
      if (isPacked(v)) return v;
      if (isJb(v)) return moveJb(v, who);
      if (Array.isArray(v)) { const to = []; moved.set(v, to); for (const y of v) to.push(move(y, who)); return to; }
      if (v instanceof Map) { const to = new Map(); moved.set(v, to); for (const [k, y] of v) to.set(k, move(y, who)); return to; }
      const type = types.get(v.type);
      if (!type) misfit(`there's no ${v.type.name} any more`);
      const to = new Coin(type, {}), had = new Set(v.type.fields);
      moved.set(v, to);
      const all = type.fields.map((k) => (had.has(k) ? move(v.v[`$${k}`], `a ${type.name}'s ${k}`) : undefined)), gap = type.fields.find((k, i) => all[i] === undefined && i < now.inner.least(type));
      if (gap !== undefined) misfit(`every ${type.name} needs '${gap}' now`);
      Object.assign(to.v, now.inner.mint(type, all).v);
      return to;
    }
    function moveJb(f, who) {
      const l = labelOf(f);
      if (!l) return now.inner.native(f.name) || misfit(`${who} holds ${f.name}, which is gone`);
      const t = twin(l);
      if (!t) misfit(`${who} holds a function that's gone`);
      if (t.top) { const r = now.roots.get(`${t.file ?? ''} ${t.name}`), g = r && r.get(); return isJb(g) ? g : misfit(`${t.name} isn't a jb any more`); }
      const from = was.inner.cells(f), cells = {}, todo = [];
      for (const k of t.captures) {
        if (!from[k]) misfit(`${who} holds a function that needs '${k}' now`);
        const s = shared(from[k]);
        if (!s.cell) { s.cell = now.inner.cell(t, k); todo.push([k, s]); }
        cells[k] = s.cell;
      }
      const made = now.inner.make(t, cells);
      moved.set(f, made); // first, as it can remember itself
      for (const [k, s] of todo) s.cell.v = s.cell.in(settle(move(s.value, `'${k}'`), { v: s.cell.info, who: `'${k}'` }));
      return made;
    }
    // Puts what happened to an old list, bag or coin into the one that took its place.
    function merge(v, who) {
      if (merged.has(v)) return;
      merged.add(v);
      const to = pairs.get(v), s = was.began.seen.get(v), k = kind(v);
      if (k === 'list') {
        if (v.length !== s.length) { const all = v.map((y) => move(y, who)); to.length = 0; for (const y of all) to.push(y); }
        else for (let i = 0; i < to.length && i < v.length; i++) to[i] = choose(s[i], v[i], to[i], who);
      } else if (k === 'bag') {
        for (const key of s.keys()) if (!v.has(key)) to.delete(key);
        for (const [key, y] of v) {
          if (!s.has(key)) to.set(key, move(y, who));
          else if (to.has(key)) to.set(key, choose(s.get(key), y, to.get(key), who));
        }
      } else if (k === 'coin') {
        to.type.fields.forEach((f, i) => {
          const key = `$${f}`;
          if (s[key] !== undefined) to.v[key] = fit(choose(s[key], v.v[key], to.v[key], `a ${to.type.name}'s ${f}`), to.type.hints ? to.type.hints[i] : null, `${to.type.name}.${f} needs to be`, null);
        });
      } else if (k === 'jb') {
        const from = was.inner.cells(v), next = now.inner.cells(to);
        for (const key in from) {
          if (!next[key] || filled.has(from[key].v)) continue;
          filled.add(from[key].v);
          const who = `'${key}'`;
          next[key].v = next[key].in(settle(choose(s[key], from[key].v.value, next[key].out(next[key].v), who), { v: next[key].info, who }));
        }
      } else if (v.length === to.length) { // packed. Another size means the new code has another use for it
        for (let i = 0; i < v.length; i++) if (v[i] !== s[i]) to[i] = v[i];
      }
    }
    // The new code may count on what kind of thing a name holds, hinted or worked out.
    function settle(v, { v: info, who }) {
      if (!info) return v;
      if (info.hint) return fit(v, info.hint, `${who} needs to be`, null);
      const t = info.t, type = typeOf(v);
      if (!t) return v;
      if (t === 'decimal' && type === 'num') return decimal(Number(v));
      if (t.fields ? v instanceof Coin && v.type === t : t === 'small' ? Number.isInteger(v) : t === 'int' ? typeof v === 'bigint' || Number.isInteger(v) : t === type) return v;
      return misfit(`${who} can't be ${v instanceof Coin ? `a ${type}` : type === 'num' ? 'that number' : `a ${type}`} any more`);
    }

    const r = now.inner.attempt(() => {
      const sets = [];
      for (const [key, slot] of now.roots) {
        const old = was.roots.get(key);
        if (!old || (!slot.v && !slot.changes)) continue;
        const began = was.began.at.get(key), live = old.get(), fresh = slot.get();
        if (slot.changes) sets.push([slot, settle(choose(began, live, fresh, slot.who), slot)]);
        else if (same(began, live)) choose(began, live, fresh, slot.who);
      }
      for (const [slot, v] of sets) slot.set(v);
      if (also) also((v, who = 'the game') => move(v, who));
      now.inner.dice(was.inner.dice());
    }, Misfit);
    if (r.error) throw new Misfit(r.error.replace(/^rugged: /, '').replace(/ \(line [^)]*\)$/, ''));
  }

  const api = { label, watch, carry, Misfit };
  if (typeof module !== 'undefined') module.exports = api;
  else root.jbbjHot = api;
})(typeof self !== 'undefined' ? self : this);
