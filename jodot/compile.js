// The JBBJabber compiler: turns a parsed jbbj program into JavaScript source.
// Locals become JavaScript variables, so the browser can optimise them. The
// language rules (types, errors, step limit) live in the runtime it calls, R.
(function (root) {
  const wasm = typeof module !== 'undefined' ? require('./wasm.js') : root.jbbjWasm;
  const OPS = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '//': 'idiv', '%': 'mod', '&': 'band', '|': 'bor', '^': 'bxor', '<<': 'shl', '>>': 'shr', '==': 'eq', '!=': 'ne', '<': 'lt', '<=': 'le', '>': 'gt', '>=': 'ge' };

  const BITS = new Set(['&', '|', '^', '<<', '>>']);
  const DIVIDES = new Set(['/', '//', '%', ...BITS]); // the ones that can't be written as they are

  const MAX_CALLS = 2000; // as in jbbj.js

  // What the type pass in jbbj.js leaves on the tree, which isn't code.
  const NOTES = new Set(['line', 't', 'v', 'hint', 'native', 'direct', 'home', 'global', 'strict', 'sure', 'ret', 'gives']);
  const isWhole = (t) => t === 'whole' || t === 'small';
  // int: a whole number that could be a big one, so a BigInt.
  const isInt = (t) => isWhole(t) || t === 'int';
  const isNumber = (t) => isInt(t) || t === 'decimal';
  // The type a hinted variable is sure to have. Lists and text gain nothing from it.
  const known = (hint) => (typeof hint === 'string' && ['num', 'str', 'list', 'bag'].includes(hint) ? null : hint);

  // Rough cost of running a piece of code once. Loops and functions inside it
  // are left out, because they charge for themselves.
  function weigh(x) {
    if (x === null || typeof x !== 'object') return 0;
    if (Array.isArray(x)) return x.reduce((n, y) => n + weigh(y), 0);
    if (x.e === 'lit' || x.e === 'name') return 1;
    if (x.e === 'jb' || x.s === 'def' || x.s === 'mint' || x.s === 'fork') return 1;
    if (x.s === 'hodl') return 1 + weigh(x.cond);
    if (x.s === 'airdrop') return 1 + weigh(x.xs);
    let n = x.e || x.s ? 1 : 0;
    for (const k in x) if (!NOTES.has(k)) n += weigh(x[k]);
    return n;
  }

  // Is a loop with this body sure to go all the way round, short of an error, with
  // nothing to see on the way? Then its steps can be charged once, before it starts.
  const LOUD = new Set(['cycles', 'input', 'map', 'filter', 'sort_by']);
  function steady(x) {
    if (x === null || typeof x !== 'object') return true;
    if (Array.isArray(x)) return x.every(steady);
    if (x.e === 'jb') return true;
    if (['paperhands', 'cashout', 'shill'].includes(x.s) || (x.e === 'call' && (!x.native || LOUD.has(x.f.name)))) return false;
    return Object.keys(x).every((k) => NOTES.has(k) || steady(x[k]));
  }

  // linked: the files, from the linker in jbbj.js. natives: builtin name -> argument count.
  // fast: also write the functions that qualify as WebAssembly. That goes in linked.fast.
  function toJS(linked, natives, hostNames, fast = true) {
    let id = 0;
    const lane = new Map();
    linked.fast = null;
    if (fast && wasm) {
      const { funcs, sites, skipped } = wasm.lower(linked.files, { weigh, steady });
      // Without a loop there's nothing to win back the cost of going there.
      if (funcs.some((f) => f.loops) && wasm.room()) funcs.forEach((f, i) => {
        // One with guessed types has to be able to start again, so it can't have changed anything.
        if (f.loops && !(f.guess && f.all.some((g) => g.writes))) { lane.set(f.def, { ...f, i }); f.def.direct = true; }
      });
      if (lane.size) linked.fast = { bytes: wasm.toWasm(funcs, MAX_CALLS), sites, skipped, why: wasm.why, SLOT: wasm.SLOT, room: wasm.room };
    }
    const globals = new Set(), consts = [], fixed = new Map(), asks = new Map();
    const q = JSON.stringify;
    let file = linked.main;
    const others = () => (linked.prelude && file !== linked.prelude ? [...file.direct, linked.prelude] : file.direct);
    // Where a top level name can come from: this file first, then what others launched.
    const homes = (name) => [...(file.own.has(name) || file.aliases.has(name) ? [file] : []), ...others().filter((m) => m.launched.has(name))];
    const allowed = (name) => !file.rights || !hostNames.has(name) || file.rights.has(name);

    const find = (scope, name) => { while (scope && scope.name !== name) scope = scope.next; return scope; };
    const local = (scope, name) => { const found = find(scope, name); return found && found.js; };
    const types = [], typeRef = (type) => { if (!types.includes(type)) types.push(type); return `types[${types.indexOf(type)}]`; };
    const bind = (name) => `${name}_${++id}`;
    const glob = (name, home = file) => { const js = `$${home.id}$${name}`; globals.add(js); return js; };
    const isNative = (scope, x) => x.e === 'name' && !local(scope, x.name) && !homes(x.name).length && natives.has(x.name) && allowed(x.name);

    function lit(v) {
      if (v === null || typeof v === 'boolean' || typeof v === 'number') return String(v);
      if (typeof v === 'bigint') return `${v}n`;
      if (typeof v === 'string') return q(v);
      consts.push(`const K${consts.length} = new Dec(${v.v});`);
      return 'K' + (consts.length - 1);
    }

    // A decimal of known type is kept as a plain JavaScript number, even 2.0. Anywhere
    // its type isn't known it has to be boxed again, so 2.0 doesn't turn into 2.
    //   code(x)  JavaScript for x, kept that way if x.t is 'decimal'
    //   expr(x)  the same, boxed, for any other code to use
    const box = (js, t) => (t === 'decimal' ? `made(${js})` : js);
    const expr = (x, sc) => (x.e === 'lit' && x.t === 'decimal' && Number.isInteger(Number(x.v)) ? lit(x.v) : box(code(x, sc), x.t));
    // The same as a plain JavaScript number, for x that's sure to be a number.
    const num = (x, sc) => (x.t === 'int' ? `Number(${code(x, sc)})` : code(x, sc));
    const cond = (x, sc, what, l) => (x.t === 'bool' ? code(x, sc) : `yes(${expr(x, sc)}, ${q(what)}, ${l})`);

    // Maths on numbers of known type. d is a scratch variable each function has.
    function maths(op, a, b, t, l, by) {
      const nonzero = by && by.e === 'lit' && Number(by.v) !== 0;
      if (t === 'decimal') {
        if (op === '/' && !nonzero) return `divide(${a}, ${b}, ${l})`;
        if (op === '%') return nonzero ? `(${a} % ${b})` : `remainder(${a}, ${b}, ${l})`;
        return `((d = ${a} ${op} ${b}) - d === 0 ? d : toobig(${l}))`;
      }
      if (op === '//') return nonzero ? `(Math.trunc(${a} / ${b}) + 0)` : `divideWhole(${a}, ${b}, ${l})`;
      if (op === '%') return nonzero ? `(${a} % ${b} + 0)` : `modulo(${a}, ${b}, ${l})`;
      return `((d = ${a} ${op} ${b}) <= SAFE && d >= -SAFE ? d${op === '*' ? ' + 0' : ''} : toowhole(${l}))`;
    }
    // Extra variables for the function being written. Each statement starts over with the
    // same ones, because a big function would run out of stack sooner.
    let spare = { used: 0, most: 0 };
    const temp = () => { spare.most = Math.max(spare.most, ++spare.used); return `p${spare.used}`; };
    const scratch = () => `let t, r, d, u${Array.from({ length: spare.most }, (_, i) => `, p${i + 1}`).join('')};\n`;
    const withSpare = (f) => { const was = spare; spare = { used: 0, most: 0 }; try { const js = f(); return [js, scratch()]; } finally { spare = was; } };
    // a op b, where the types may say only part of it. a and b are code for things of type
    // ta and tb, by is the tree b came from, and t is what's known about the answer.
    function calc(op, a, ta, b, tb, t, strict, l, by) {
      const slow = (p, q) => `${OPS[op]}(${box(p, ta)}, ${box(q, tb)}, ${l})`;
      if (BITS.has(op)) return strict ? op === '<<' ? `shlWhole(${box(a, ta)}, ${box(b, tb)}, ${l})` : `within(${slow(a, b)}, ${l})` : slow(a, b);
      if (t === 'decimal' && (op === '*' || op === '-' || op === '/') && (ta === 'decimal' && !tb || tb === 'decimal' && !ta)) {
        // One side is a decimal. The other is nearly always some kind of small number.
        const p = temp(), q = temp(), x = ta ? q : p;
        return `(${p} = ${a}, ${q} = ${b}, (typeof ${x} === 'number' || ${x} instanceof Dec) && (d = ${ta ? p : `raw(${p})`} ${op} ${tb ? q : `raw(${q})`}) - d === 0 ? d : raw(${slow(p, q)}))`;
      }
      if (!t || !isNumber(ta) || !isNumber(tb)) return t === 'decimal' ? `raw(${slow(a, b)})` : slow(a, b);
      if (t === 'decimal') return maths(op, ta === 'int' ? `Number(${a})` : a, tb === 'int' ? `Number(${b})` : b, t, l, by);
      if (isWhole(ta) && isWhole(tb) && (strict || op === '//' || op === '%')) return maths(op, a, b, 'whole', l, by);
      if (op === '//' || op === '%') return slow(a, b);
      // Whole numbers with no hint can grow as big as they like. Nearly all stay small.
      let first = '';
      if (!plain(b)) {
        const p = temp(), q = temp();
        first = `${p} = ${a}, ${q} = ${b}, `;
        [a, b] = [p, q];
      } else if (!plain(a)) { const p = temp(); first = `${p} = ${a}, `; a = p; }
      const tests = [ta === 'int' && `typeof ${a} === 'number'`, tb === 'int' && `typeof ${b} === 'number'`, `(d = ${a} ${op} ${b}) <= SAFE && d >= -SAFE`].filter(Boolean);
      return `(${first}${tests.join(' && ')} ? d${op === '*' ? ' + 0' : ''} : ${slow(a, b)})`;
    }
    // Checks js, of type t, against a hint. Gives code of type known(hint).
    function fit(js, t, hint, who, l) {
      if (!hint) return js;
      if (hint === 'decimal') return t === 'int' ? `Number(${js})` : isNumber(t) ? js : `asDecimal(${js}, ${q(who)}, ${l})`;
      if (hint === 'whole' && (!isNumber(t) || t === 'int')) return `asWhole(${js}, ${q(who)}, ${l})`;
      if (hint === 'whole' ? isWhole(t) : t === hint) return js;
      return `fit(${box(js, t)}, ${typeof hint === 'string' ? q(hint) : typeRef(hint)}, ${q(who)}, ${l})`;
    }
    // A position in a list, without the checks for going past SAFE, or null if they're
    // needed. Only for + and * of things that can't be negative: then a number that's
    // too big stays too big, and falls outside the list. A minus, or multiplying by
    // zero, could bring a wrongly rounded one back inside.
    function atom(x, sc) {
      if (x.e === 'lit') return x.t === 'small' && x.v >= 0;
      if (x.e !== 'name') return false;
      const found = find(sc, x.name);
      if (!found || !found.v || found.v.rotated || !isWhole(found.v.t)) return false;
      if (found.counter) return true;
      // How many times a loop we're in goes round.
      for (let s = sc; s; s = s.next) if (s.counter === found.v) return true;
      return false;
    }
    function quick(x, sc) {
      if (atom(x, sc)) return code(x, sc);
      if (x.e !== 'bin' || (x.op !== '+' && x.op !== '*')) return null;
      if (x.op === '*' && !(atom(x.a, sc) && atom(x.b, sc))) return null;
      const a = quick(x.a, sc), b = a && quick(x.b, sc);
      return b && `(${a} ${x.op} ${b})`;
    }

    // Do these arguments need no checking against the hints?
    const fits = (def, args) => args.every(({ t }, i) => {
      const want = def.vars[i].t;
      return want === null || (want === 'decimal' ? isNumber(t) : isWhole(want) ? isWhole(t) : want === 'int' ? isInt(t) : t === want);
    });
    const COMPARE = { '==': '===', '!=': '!==', '<': '<', '<=': '<=', '>': '>', '>=': '>=' };
    // Builtins with nothing left to check once the types are known.
    const EASY = new Set(['sin', 'cos', 'abs', 'min', 'max']);
    const isPacked = (t) => t === 'decimals' || t === 'wholes' || t === 'bytes';
    const KINDS = { w: 'Int32Array', d: 'Float64Array', y: 'Uint8Array' };
    const plain = (js) => /^\w+$/.test(js);

    function code(x, sc) {
      const l = q(x.line), sub = (y) => expr(y, sc);
      switch (x.e) {
        case 'lit': return x.t === 'decimal' ? `${Number(x.v)}` : lit(x.v);
        case 'name': {
          const v = local(sc, x.name);
          if (v) return v;
          if (isNative(sc, x)) return `N.${x.name}`;
          const last = !natives.has(x.name) || linked.late.has(x.name) ? `miss(${q(x.name)}, ${l})` : allowed(x.name) ? `N.${x.name}` : `untrusted(${q(file.name)}, ${q(x.name)}, ${l})`;
          const js = homes(x.name).reduceRight((rest, m) => { const g = glob(x.name, m); return `(${g} !== undefined ? ${g} : ${rest})`; }, last);
          return x.t === 'decimal' ? `raw(${js})` : js;
        }
        case 'bin': {
          const { a, b, op } = x;
          if (COMPARE[op] && isNumber(a.t) && isNumber(b.t)) {
            // == rounds a big whole number before comparing it with a decimal. The others don't.
            const same = (y, z) => (z.t === 'decimal' && '=!'.includes(op[0]) ? num(y, sc) : code(y, sc));
            return `(${same(a, b)} ${COMPARE[op]} ${same(b, a)})`;
          }
          if (!COMPARE[op]) return calc(op, code(a, sc), a.t, code(b, sc), b.t, x.t, x.strict, l, b);
          // One side of known type is enough to do without boxes.
          if (COMPARE[op] && isNumber(b.t) && b.t !== 'int') return `${OPS[op]}n(${sub(a)}, ${code(b, sc)}, ${b.t === 'decimal'}, ${l})`;
          return `${OPS[op]}(${sub(a)}, ${sub(b)}, ${l})`;
        }
        case 'and': return `(${cond(x.a, sc, 'and', l)} && ${cond(x.b, sc, 'and', l)})`;
        case 'or': return `(${cond(x.a, sc, 'or', l)} || ${cond(x.b, sc, 'or', l)})`;
        case 'not': return `!${cond(x.a, sc, 'not', l)}`;
        case 'neg': return x.t === 'decimal' ? `(-${code(x.a, sc)})` : isWhole(x.t) ? `(0 - ${code(x.a, sc)})` : `neg(${sub(x.a)}, ${l})`;
        case 'index': {
          if (isPacked(x.a.t) && isInt(x.i.t)) {
            const a = code(x.a, sc), i = code(x.i, sc);
            // A position outside the list finds undefined, and get has the error for that.
            const fast = plain(a) && quick(x.i, sc);
            if (fast) return `((d = ${a}[${fast}]) !== undefined ? d : get(${a}, ${i}, ${l}))`;
            if (plain(a)) return `((d = ${a}[u = ${i}]) !== undefined ? d : get(${a}, u, ${l}))`;
          }
          const js = field(x, sc, l);
          return x.t === 'decimal' ? `raw(${js})` : js;
        }
        case 'list': return `[${x.xs.map(sub).join(', ')}]`;
        case 'bag': return `new Map([${x.kvs.map(([k, v]) => `[key(${sub(k)}, ${l}), ${sub(v)}]`).join(', ')}])`;
        case 'jb': return func(x.def, sc, x.line);
        case 'call': {
          if (x.native && (x.f.name === 'floor' || x.f.name === 'round') && isNumber(x.args[0].t)) {
            const js = code(x.args[0], sc);
            if (x.args[0].t !== 'decimal') return js;
            if (!plain(js)) { const p = temp(); return `(${p} = ${js}, (d = Math.${x.f.name}(${p})) <= SAFE && d >= -SAFE ? d + 0 : N.${x.f.name}.run([made(${p})], ${l}))`; }
            return `((d = Math.${x.f.name}(${js})) <= SAFE && d >= -SAFE ? d + 0 : N.${x.f.name}.run([made(${js})], ${l}))`;
          }
          if (x.native && x.t && x.args.every((y) => isNumber(y.t) && y.t !== 'int') && EASY.has(x.f.name)) return `${x.f.name === 'sin' || x.f.name === 'cos' ? '' : 'Math.'}${x.f.name}(${x.args.map((y) => code(y, sc)).join(', ')})`;
          if (x.direct && fits(x.direct.def, x.args)) {
            const { def, home } = x.direct, g = glob(def.name, home);
            const args = x.args.map((y, i) => (def.vars[i].t === 'decimal' ? num(y, sc) : sub(y)));
            while (args.length < def.params.length) args.push('undefined');
            // If it isn't made yet, reading its name gives the error.
            return `(${g} !== undefined ? ${g}$go(${[...args, l].join(', ')}) : ${sub(x.f)})`;
          }
          if (x.direct && x.args.length === x.direct.def.params.length) {
            // What it's given might be right, but only running it will tell.
            const { def, home } = x.direct, g = glob(def.name, home);
            const args = x.args.map((y, i) => (def.vars[i].t === 'decimal' && isNumber(y.t) ? num(y, sc) : sub(y)));
            return `(${g} !== undefined ? ${ask(def, g)}(${[...args, l].join(', ')}) : ${sub(x.f)})`;
          }
          const args = x.args.map(sub);
          const js = isNative(sc, x.f) && natives.get(x.f.name) === args.length ? `N.${x.f.name}.run([${args.join(', ')}], ${l})`
            : args.length > 5 ? `call(${sub(x.f)}, [${args.join(', ')}], ${l})`
              : `call${args.length}(${[sub(x.f), ...args, l].join(', ')})`;
          return x.t === 'decimal' ? `raw(${js})` : js;
        }
      }
    }
    // name$ask looks at what it's given. If it all fits the hints it goes straight to
    // name$go, and if not it goes the usual way, which converts it or has the error.
    function ask(def, g) {
      if (!asks.has(g)) {
        const ps = def.params.map((_, i) => `p${i}`), want = def.vars.map((v) => v.t);
        const test = { decimal: (p) => `(typeof ${p} === 'number' || ${p} instanceof Dec)`, small: (p) => `Number.isInteger(${p})`, bool: (p) => `typeof ${p} === 'boolean'`,
          wholes: (p) => `${p} instanceof Int32Array`, decimals: (p) => `${p} instanceof Float64Array`, bytes: (p) => `${p} instanceof Uint8Array` };
        const tests = ps.flatMap((p, i) => (want[i] === null || !def.vars[i].hint ? [] : [want[i].fields ? `${p} instanceof Coin && ${p}.type === ${typeRef(want[i])}` : test[want[i]](p)]));
        const slow = ps.length > 5 ? `call(${g}, [${ps.join(', ')}], line)` : `call${ps.length}(${[g, ...ps, 'line'].join(', ')})`;
        asks.set(g, `const ${g}$ask = (${[...ps, 'line'].join(', ')}) => (${tests.join(' && ')} ? ${g}$go(${[...ps.map((p, i) => (want[i] === 'decimal' ? `raw(${p})` : p)), 'line'].join(', ')}) : ${def.ret === 'decimal' ? `raw(${slow})` : slow});\n`);
      }
      return `${g}$ask`;
    }
    const isField = (i) => i.e === 'lit' && typeof i.v === 'string' && /^\w+$/.test(i.v);
    // a.b and a[i], boxed.
    function field(x, sc, l) {
      if (!isField(x.i)) return `get(${expr(x.a, sc)}, ${expr(x.i, sc)}, ${l})`;
      const k = x.i.v, m = x.a.e === 'name' && !local(sc, x.a.name) && file.aliases.get(x.a.name);
      if (m && m.launched.has(k)) {
        const g = glob(k, m), as = glob(x.a.name);
        return `(${as} !== undefined && ${g} !== undefined ? ${g} : get(${expr(x.a, sc)}, ${q(k)}, ${l}))`;
      }
      if (x.a.t && x.a.t.fields && x.a.t.fields.includes(k)) return `${code(x.a, sc)}.v.$${k}`;
      // Reading a field right here lets the browser remember where it is.
      return `((t = ${expr(x.a, sc)}) instanceof Coin && (r = t.v.$${k}) !== undefined ? r : get(t, ${q(k)}, ${l}))`;
    }

    // name$do for a function that's also WebAssembly. That's used if everything it needs is
    // made and every list is in the memory it can reach. Otherwise it's name$js.
    function picks({ def, i, ret, params, outer, needs, undo, guess }, name, args) {
      const near = (js) => `${js}.buffer === home`, isList = (t) => KINDS[t] !== undefined;
      const globs = [...needs].filter((x) => x.def !== def).map((x) => glob(x.name || x.def.name, x.home));
      const extra = outer.map((g) => glob(g.name, g.home)), all = [...args, ...extra], lists = all.filter((_, k) => isList(params[k]));
      const tests = ['lane !== null', ...def.defaults.flatMap((d, k) => (d ? [`${args[k]} !== undefined`] : [])), ...globs.map((g) => `${g} !== undefined`), ...lists.map(near),
        ...(guess ? [`${name}$no < 3`, ...all.filter((_, k) => (k < args.length ? def.vars[k] : outer[k - args.length].v).t === 'int').map((js) => `typeof ${js} === 'number'`)] : [])];
      const give = all.map((js, k) => (isList(params[k]) ? `${js}.byteOffset - 8` : k >= args.length && params[k] === 'f' ? `raw(${js})` : js));
      const again = `return ${name}$js(${args.join(', ')});`;
      const saved = undo ? lists.map((js, k) => [`s${k}`, js]) : [];
      const done = ret === 'v' ? 'null' : ret === 'b' ? 'got !== 0' : isList(ret) ? `back(${KINDS[ret]}, got, [${lists.join(', ')}])` : 'got';
      // With guessed types it never stops with an error of its own: that's left to the usual code.
      const failed = guess ? `redo(e); ${name}$no++; ` : `stopped(e); ${saved.map(([s, js]) => `${js}.set(${s}); `).join('')}`;
      return `${guess ? `let ${name}$no = 0;\n` : ''}const ${name}$do = (${args.join(', ')}) => {\nif (!(${tests.join(' && ')})) ${again}\n${saved.map(([s, js]) => `const ${s} = ${js}.slice();\n`).join('')}let got;\nbefore();\n` +
        `try { got = lane.f${i}(${give.join(', ')}); } catch (e) { ${failed}${again} }\nafter();\nreturn ${done};\n};\n`;
    }

    // split: the name of a top level function that's called directly. Its body goes in
    // name$do, which trusts its arguments and gives a decimal unboxed. name$go adds the
    // call to the path. What's left, the usual kind of function, checks and boxes.
    function func(def, sc, line, split) {
      return withSpare(() => write(def, sc, line, split))[0];
    }
    const marked = (def, js, sc) => {
      const l = def.at;
      if (!l) return js;
      const ways = [...l.captures].map((k) => { const at = find(sc, k); l.info[k] = at.v; return `${q(k)}: [() => ${at.js}, (v) => { ${at.js} = v; }]`; });
      return `R.from(${js}, ${l.n}, ${ways.length ? `() => ({ ${ways.join(', ')} })` : 'null'})`;
    };
    function write(def, sc, line, split) {
      const outer = sc;
      let checks = '';
      const head = `${q(def.name)}, ${q(def.params)}, ${def.defaults.filter((d) => !d).length}`;
      let fill = '';
      const names = def.params.map((p, i) => {
        const js = bind(p), v = def.vars[i];
        const check = v.hint ? `${js} = ${fit(js, null, v.hint, `${def.name} needs ${p} to be`, 'undefined')};` : '';
        const preset = def.defaults[i] ? `${js} = ${!v.hint && split && v.t === 'decimal' ? code(def.defaults[i], sc) : expr(def.defaults[i], sc)};` : '';
        // When split, whoever calls has checked what they passed.
        if (split && (check || v.t === 'decimal')) checks += `if (${js} !== undefined) ${check || `${js} = raw(${js});`}\n`;
        if (split && v.t !== null) fill += preset && `if (${js} === undefined) { ${preset} ${check} }\n`;
        else fill += (preset && `if (${js} === undefined) ${preset}\n`) + (check && `${check}\n`);
        sc = { name: p, js, v, next: sc };
        return js;
      });
      const none = def.returns ? fit('null', null, def.returns, `${def.name} needs to cashout`, q(def.line)) : 'null';
      let body = def.mint ? `return new Coin(${typeRef(def.type)}, { ${def.params.map((p, i) => `$${p}: ${box(names[i], def.vars[i].t)}`).join(', ')} });`
        : `${block(def.body, sc, { def, unboxed: split })}return ${none};`;
      const whole = `(${names.join(', ')}) => { ${scratch()}tick(${1 + weigh(def.body)}, ${q(line)});\n${fill}${body} }`;
      if (split) {
        const list = names.join(', '), again = `${split}$do(${list})`;
        // It can only see top level names, so these can sit outside, where they never
        // change and the browser can count on them.
        // A module is written out at each fork, but these only once.
        const f = lane.get(def);
        if (!fixed.has(split)) fixed.set(split, (f ? `const ${split}$js = ${whole};\n${picks(f, split, names)}` : `const ${split}$do = ${whole};\n`) +
          `const ${split}$go = (${[...names, 'line'].join(', ')}) => { enterCall(${q(def.name)}, line); const got = ${f && f.guess ? `${split}$no < 3 ? ${again} : ${split}$js(${list})` : again}; leaveCall(); return got; };\n`);
        return marked(def, `func(${head}, (${list}) => { ${checks}return ${def.ret === 'decimal' ? `made(${again})` : again}; })`, outer);
      }
      const js = marked(def, `func(${head}, ${whole})`, outer);
      return def.shader ? `asShader(${js}, ${def.shader})` : js;
    }

    // at: { top, loop }. top: names go in the globals. loop: paperhands is allowed.
    function block(stmts, sc, at) {
      let out = '';
      // value: what code() gives for a variable of type v.t.
      const declare = (name, value, v = { hint: null, t: null }) => {
        if (at.top) return `${glob(name)} = ${box(value, v.t)};\n`;
        const js = bind(name);
        sc = { name, js, v, next: sc };
        return `let ${js} = ${value};\n`;
      };
      for (const st of stmts) {
        const l = q(st.line);
        spare.used = 0;
        switch (st.s) {
          case 'expr': out += `${expr(st.x, sc)};\n`; break;
          case 'allin': out += declare(st.name, become(st.v, code(st.x, sc), st.x.t, st.name, l), st.v); break;
          case 'shill': out += `say(${expr(st.x, sc)}, ${l});\n`; break;
          case 'cashout': {
            const want = at.def && at.def.returns;
            if (at.main) out += `return cash(${st.x ? expr(st.x, sc) : 'null'});\n`;
            else if (!want) out += `return ${st.x ? (at.unboxed && at.def.ret === 'decimal' ? code(st.x, sc) : expr(st.x, sc)) : 'null'};\n`;
            else out += `return ${box(fit(st.x ? code(st.x, sc) : 'null', st.x ? st.x.t : null, want, `${at.def.name} needs to cashout`, l), at.unboxed ? null : known(want))};\n`;
            break;
          }
          case 'dyor': out += `if (!${cond(st.cond, sc, 'dyor', l)}) dyor(${st.msg ? expr(st.msg, sc) : 'undefined'}, ${l});\n`; break;
          case 'paperhands': out += at.loop ? 'break;\n' : `stray(${at.main ? 'null' : l});\n`; break;
          case 'btfd': out += at.loop ? 'continue;\n' : `stray(${at.main ? 'null' : l});\n`; break;
          case 'ape': {
            const inner = { ...at, top: false };
            out += `if (${cond(st.cond, sc, 'ape', l)}) {\n${block(st.yes, sc, inner)}}`;
            out += st.no.length ? ` else {\n${block(st.no, sc, inner)}}\n` : '\n';
            break;
          }
          case 'hodl':
            out += `while (${cond(st.cond, sc, 'hodl', l)}) { tick(${1 + weigh(st.cond) + weigh(st.body)}, ${l});\n${block(st.body, sc, { ...at, top: false, loop: true })}}\n`;
            break;
          case 'airdrop': {
            const xs = bind('xs'), i = bind('i'), x = bind(st.name);
            const inner = { name: st.name, js: x, v: st.v, next: sc }, body = { ...at, top: false, loop: true };
            const cost = 1 + weigh(st.body), sure = st.sure && steady(st.body);
            const head = sure ? '' : `tick(${cost}, ${l});\n`;
            if (isInt(st.xs.t)) {
              const count = st.xs.e === 'name' && find(sc, st.xs.name);
              inner.counter = (count && count.v) || true;
            }
            if (isInt(st.xs.t) || isPacked(st.xs.t)) {
              const end = isInt(st.xs.t) ? xs : `${xs}.length`, item = isInt(st.xs.t) ? i : st.v.t === 'decimal' || st.xs.t !== 'decimals' ? `${xs}[${i}]` : `at(${xs}, ${i})`;
              out += `{ const ${xs} = ${num(st.xs, sc)};\n${sure ? `if (${end} > 0) tick(${cost} * ${end}, ${l});\n` : ''}for (let ${i} = 0; ${i} < ${end}; ${i}++) {\nlet ${x} = ${item}; ${head}${block(st.body, inner, body)}} }\n`;
              break;
            }
            out += `{ const ${xs} = items(${expr(st.xs, sc)}, ${l});\nfor (let ${i} = 0; ${i} < (typeof ${xs} === 'number' ? ${xs} : ${xs}.length); ${i}++) {\n` +
              `let ${x} = ${st.v.t === 'decimal' ? 'raw' : ''}(typeof ${xs} === 'number' ? ${i} : at(${xs}, ${i})); ${head}${block(st.body, inner, body)}} }\n`;
            break;
          }
          case 'degen': {
            const e = bind(st.name), d = bind('depth'), inner = { ...at, top: false };
            out += `const ${d} = R.depth();\ntry {\n${block(st.body, sc, inner)}} catch (caught) {\nlet ${e} = R.caught(caught, ${d}, ${l});\n` +
              `${block(st.rescue, { name: st.name, js: e, next: sc }, inner)}}\n`;
            break;
          }
          case 'def':
          case 'mint': {
            // Bind first, then fill in, so the function can see itself.
            out += declare(st.def.name, 'null');
            const js = at.top ? glob(st.def.name) : sc.js;
            out += `${js} = ${func(st.def, sc, st.line, at.top && st.def.direct ? js : '')};\n`;
            break;
          }
          case 'rotate': out += rotate(st, sc, l); break;
          case 'fork': {
            const m = file.forks.find((f) => f[0] === st)[1];
            out += run(m, l);
            if (st.as) {
              const get = [...m.launched].map((n) => `${n}: () => ${glob(n, m)}`).join(', ');
              out += `${glob(st.as)} = module(${m.id}, (k) => ({ ${get} })[k]());\n`;
            }
          }
        }
      }
      return out;
    }

    function run(m, l) {
      const was = file;
      file = m;
      const [js, vars] = withSpare(() => block(m.ast, null, { top: true })), out = `fork(${m.id}, ${l}, () => {\n${vars}${js}});\n`;
      file = was;
      return out;
    }

    // js, of type t, as the next value of variable v.
    const become = (v, js, t, name, l) => (v.hint ? fit(js, t, v.hint, `${name} needs to be`, l) : v.t === 'decimal' ? js : box(js, t));

    function rotate(st, sc, l) {
      const { target, op, x } = st;
      if (target.e === 'index') return rotateInside(st, sc, l);
      const { name } = target, found = find(sc, name);
      const put = (at, was) => {
        const next = !op ? code(x, sc) : calc(op, was, st.v.t, code(x, sc), x.t, st.t, st.strict, l, x);
        const js = become(st.v, next, st.t, name, l);
        return `${at} = ${found ? js : box(js, st.v.t)};\n`;
      };
      if (found) return put(found.js, found.js);
      if (file.aliases.has(name)) return `isfork(${q(name)}, ${l});\n`;
      const from = others().find((m) => m.launched.has(name));
      const no = from ? `theirs(${q(name)}, ${q(from.name)}, ${l})` : `notin(${q(name)}, ${l})`;
      if (!file.own.has(name)) return `${no};\n`;
      const g = glob(name);
      return `if (${g} === undefined) ${no};\n${put(g, st.v.t === 'decimal' ? `raw(${g})` : g)}`;
    }

    // rotate a.b and rotate a[i]. The quick way when the types allow it, and set or
    // setop for the rest, errors included.
    function rotateInside({ target: { a, i }, op, x }, sc, l) {
      const o = bind('o'), at = bind('at'), w = bind('w');
      const slow = (k) => (op ? `setop(${o}, ${k}, ${box(w, x.t)}, ${OPS[op]}, ${l})` : `set(${o}, ${k}, ${box(w, x.t)}, ${l})`);
      if (isPacked(a.t) && isInt(i.t) && (a.t === 'decimals' ? isNumber(x.t) && op !== '//' && !BITS.has(op) : isInt(x.t) && !DIVIDES.has(op))) {
        const now = op ? `${o}[${at}] ${op} ${w}` : w;
        const ok = a.t === 'decimals' ? (op ? `(d = ${now}) - d === 0` : '') : `${x.t === 'int' ? `typeof ${w} === 'number' && ` : ''}(d = ${now}, (d ${a.t === 'bytes' ? '& 255' : '| 0'}) === d)`;
        const fast = quick(i, sc), where = fast && i.e === 'bin' ? `(u = ${fast}) <= SAFE ? u : ${code(i, sc)}` : code(i, sc);
        return `{ const ${o} = ${code(a, sc)}, ${at} = ${where}, ${w} = ${a.t === 'decimals' ? num(x, sc) : code(x, sc)};\n` +
          `if (${at} >= 0 && ${at} < ${o}.length${ok && ` && ${ok}`}) ${o}[${at}] = ${ok ? 'd' : w}; else ${slow(at)}; }\n`;
      }
      if (isField(i)) {
        const k = i.v, f = `${o}.v.$${k}`, sure = a.t && a.t.fields && a.t.fields.includes(k);
        const hint = sure && a.t.hints ? a.t.hints[a.t.fields.indexOf(k)] : null, ft = known(hint);
        const start = `{ const ${o} = ${expr(a, sc)}, ${w} = ${code(x, sc)};\n`;
        const free = op ? `${OPS[op]}(${f}, ${box(w, x.t)}, ${l})` : box(w, x.t);
        if (sure && !hint) return `${start}${f} = ${free}; }\n`;
        if (sure && !op && (ft === 'decimal' ? isNumber(x.t) && x.t !== 'int' : ft === 'whole' ? isWhole(x.t) : x.t && ft === x.t)) return `${start}${f} = ${box(w, ft)}; }\n`;
        if (sure && op && op !== '//' && !BITS.has(op) && ft === 'decimal' && isNumber(x.t) && x.t !== 'int') return `${start}if ((d = raw(${f}) ${op} ${w}) - d === 0) ${f} = made(d); else ${slow(q(k))}; }\n`;
        if (sure && op && ft === 'whole' && isWhole(x.t) && !DIVIDES.has(op)) return `${start}if ((d = ${f} ${op} ${w}) <= SAFE && d >= -SAFE) ${f} = d + 0; else ${slow(q(k))}; }\n`;
        if (sure) return `${start}${slow(q(k))}; }\n`;
        return `${start}let n; if (${o} instanceof Coin && ${f} !== undefined && holds(${o}.type.hint.$${k}, n = ${free})) ${f} = n; else ${slow(q(k))}; }\n`;
      }
      const js = `${expr(a, sc)}, ${expr(i, sc)}, ${expr(x, sc)}`;
      return op ? `setop(${js}, ${OPS[op]}, ${l});\n` : `set(${js}, ${l});\n`;
    }

    const [body, vars0] = withSpare(() => (linked.prelude ? run(linked.prelude, 'null') : '') + block(file.ast, null, { top: true, main: true }));
    const vars = [...globals];
    // What hot.js needs to get at everything from outside.
    const ways = () => {
      const makers = linked.labels.filter((l) => !l.top).map((l) => {
        file = l.home;
        const sc = [...l.captures].reduce((next, name) => ({ name, js: `c.${name}.v`, v: l.info[name], next }), null);
        return `R.makers[${l.n}] = (c) => ${func(l.def, sc, l.line, '')};\n`;
      });
      return `R.slots = [${vars.map((g) => { const [, id, name] = /^\$(\d+)\$(.*)$/.exec(g); return `[${id}, ${q(name)}, () => ${g}, (v) => { ${g} = v; }]`; }).join(', ')}];\nR.makers = [];\n${makers.join('')}`;
    };
    const hot = linked.labels ? ways() : '';
    linked.types = types;
    return `"use strict";\nconst { ${Object.values(OPS).join(', ')}, eqn, nen, ltn, len, gtn, gen, holds, yes, neg, get, set, setop, key, func, call, call0, call1, call2, call3, call4, call5, items, at, tick, say, cash, dyor, stray, miss, notin, theirs, untrusted, isfork, fork, module, N, Dec, Coin, asShader, sin, cos, made, fit, SAFE, enterCall, leaveCall, lane, home, before, after, stopped, redo, back, raw, asDecimal, asWhole, divide, divideWhole, modulo, remainder, toobig, toowhole, within, shlWhole } = R, types = R.types;\n` +
      `${consts.join('\n')}\n${vars.length ? `let ${vars.join(', ')};\n` : ''}${[...fixed.values(), ...asks.values()].join('')}${hot}return () => { ${vars0}tick(${1 + weigh(file.ast)}, null);\n${body}};\n`;
  }

  // Turns source into a function. Pages that forbid eval usually still allow a script tag.
  function build(js) {
    try { return new Function('R', js); } catch (e) {
      if (typeof document === 'undefined' || e instanceof SyntaxError) throw e;
      const s = document.createElement('script');
      s.textContent = `window.__jbbj = function (R) { ${js} };`;
      document.head.append(s);
      s.remove();
      const f = window.__jbbj;
      delete window.__jbbj;
      if (!f) throw e;
      return f;
    }
  }

  const api = { toJS, build };
  if (typeof module !== 'undefined') module.exports = api;
  else root.jbbjCompiler = api;
})(typeof self !== 'undefined' ? self : this);
