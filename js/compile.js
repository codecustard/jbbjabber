// The JBBJabber compiler: turns a parsed jbbj program into JavaScript source.
// Locals become JavaScript variables, so the browser can optimise them. The
// language rules (types, errors, step limit) live in the runtime it calls, R.
(function (root) {
  const OPS = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '%': 'mod', '==': 'eq', '!=': 'ne', '<': 'lt', '<=': 'le', '>': 'gt', '>=': 'ge' };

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
    for (const k in x) if (k !== 'line') n += weigh(x[k]);
    return n;
  }

  // linked: the files, from the linker in jbbj.js. natives: builtin name -> argument count.
  function toJS(linked, natives, hostNames) {
    let id = 0;
    const globals = new Set(), consts = [];
    const q = JSON.stringify;
    let file = linked.main;
    const others = () => (linked.prelude && file !== linked.prelude ? [...file.direct, linked.prelude] : file.direct);
    // Where a top level name can come from: this file first, then what others launched.
    const homes = (name) => [...(file.own.has(name) || file.aliases.has(name) ? [file] : []), ...others().filter((m) => m.launched.has(name))];
    const allowed = (name) => !file.rights || !hostNames.has(name) || file.rights.has(name);

    const local = (scope, name) => { while (scope && scope.name !== name) scope = scope.next; return scope && scope.js; };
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

    function expr(x, sc) {
      const l = q(x.line), sub = (y) => expr(y, sc);
      switch (x.e) {
        case 'lit': return lit(x.v);
        case 'name': {
          const v = local(sc, x.name);
          if (v) return v;
          if (isNative(sc, x)) return `N.${x.name}`;
          const last = !natives.has(x.name) ? `miss(${q(x.name)}, ${l})` : allowed(x.name) ? `N.${x.name}` : `untrusted(${q(file.name)}, ${q(x.name)}, ${l})`;
          return homes(x.name).reduceRight((rest, m) => { const g = glob(x.name, m); return `(${g} !== undefined ? ${g} : ${rest})`; }, last);
        }
        case 'bin': return `${OPS[x.op]}(${sub(x.a)}, ${sub(x.b)}, ${l})`;
        case 'and': return `(yes(${sub(x.a)}, "and", ${l}) && yes(${sub(x.b)}, "and", ${l}))`;
        case 'or': return `(yes(${sub(x.a)}, "or", ${l}) || yes(${sub(x.b)}, "or", ${l}))`;
        case 'not': return `!yes(${sub(x.a)}, "not", ${l})`;
        case 'neg': return `neg(${sub(x.a)}, ${l})`;
        case 'index': {
          if (x.i.e !== 'lit' || typeof x.i.v !== 'string' || !/^\w+$/.test(x.i.v)) return `get(${sub(x.a)}, ${sub(x.i)}, ${l})`;
          const m = x.a.e === 'name' && !local(sc, x.a.name) && file.aliases.get(x.a.name);
          if (m && m.launched.has(x.i.v)) {
            const g = glob(x.i.v, m), as = glob(x.a.name);
            return `(${as} !== undefined && ${g} !== undefined ? ${g} : get(${sub(x.a)}, ${q(x.i.v)}, ${l}))`;
          }
          // Reading a field right here lets the browser remember where it is.
          return `((t = ${sub(x.a)}) instanceof Coin && (r = t.v.$${x.i.v}) !== undefined ? r : get(t, ${q(x.i.v)}, ${l}))`;
        }
        case 'list': return `[${x.xs.map(sub).join(', ')}]`;
        case 'bag': return `new Map([${x.kvs.map(([k, v]) => `[key(${sub(k)}, ${l}), ${sub(v)}]`).join(', ')}])`;
        case 'jb': return func(x.def, sc, x.line);
        case 'call': {
          const args = x.args.map(sub);
          if (isNative(sc, x.f) && natives.get(x.f.name) === args.length) return `N.${x.f.name}.run([${args.join(', ')}], ${l})`;
          if (args.length > 5) return `call(${sub(x.f)}, [${args.join(', ')}], ${l})`;
          return `call${args.length}(${[sub(x.f), ...args, l].join(', ')})`;
        }
      }
    }

    function func(def, sc, line) {
      let fill = '';
      const names = def.params.map((p, i) => {
        const js = bind(p);
        if (def.defaults[i]) fill += `if (${js} === undefined) ${js} = ${expr(def.defaults[i], sc)};\n`;
        sc = { name: p, js, next: sc };
        return js;
      });
      const least = def.defaults.filter((d) => !d).length;
      let body = `${block(def.body, sc, {})}return null;`;
      if (def.mint) {
        consts.push(`const T${consts.length} = ${q({ name: def.name, fields: def.params })};`);
        body = `return new Coin(T${consts.length - 1}, { ${def.params.map((p, i) => `$${p}: ${names[i]}`).join(', ')} });`;
      }
      return `func(${q(def.name)}, ${q(def.params)}, ${least}, (${names.join(', ')}) => { tick(${1 + weigh(def.body)}, ${q(line)});\n${fill}${body} })`;
    }

    // at: { top, loop }. top: names go in the globals. loop: paperhands is allowed.
    function block(stmts, sc, at) {
      let out = '';
      const declare = (name, value) => {
        if (at.top) return `${glob(name)} = ${value};\n`;
        const js = bind(name);
        sc = { name, js, next: sc };
        return `let ${js} = ${value};\n`;
      };
      for (const st of stmts) {
        const l = q(st.line);
        switch (st.s) {
          case 'expr': out += `${expr(st.x, sc)};\n`; break;
          case 'allin': out += declare(st.name, expr(st.x, sc)); break;
          case 'shill': out += `say(${expr(st.x, sc)}, ${l});\n`; break;
          case 'cashout': out += at.main ? `return cash(${st.x ? expr(st.x, sc) : 'null'});\n` : `return ${st.x ? expr(st.x, sc) : 'null'};\n`; break;
          case 'dyor': out += `if (!yes(${expr(st.cond, sc)}, "dyor", ${l})) dyor(${st.msg ? expr(st.msg, sc) : 'undefined'}, ${l});\n`; break;
          case 'paperhands': out += at.loop ? 'break;\n' : `stray(${at.main ? 'null' : l});\n`; break;
          case 'btfd': out += at.loop ? 'continue;\n' : `stray(${at.main ? 'null' : l});\n`; break;
          case 'ape': {
            const inner = { ...at, top: false };
            out += `if (yes(${expr(st.cond, sc)}, "ape", ${l})) {\n${block(st.yes, sc, inner)}}`;
            out += st.no.length ? ` else {\n${block(st.no, sc, inner)}}\n` : '\n';
            break;
          }
          case 'hodl':
            out += `while (yes(${expr(st.cond, sc)}, "hodl", ${l})) { tick(${1 + weigh(st.cond) + weigh(st.body)}, ${l});\n${block(st.body, sc, { ...at, top: false, loop: true })}}\n`;
            break;
          case 'airdrop': {
            const xs = bind('xs'), i = bind('i'), x = bind(st.name);
            const inner = { name: st.name, js: x, next: sc };
            out += `{ const ${xs} = items(${expr(st.xs, sc)}, ${l});\nfor (let ${i} = 0; ${i} < (typeof ${xs} === 'number' ? ${xs} : ${xs}.length); ${i}++) {\n` +
              `let ${x} = typeof ${xs} === 'number' ? ${i} : at(${xs}, ${i}); tick(${1 + weigh(st.body)}, ${l});\n${block(st.body, inner, { ...at, top: false, loop: true })}} }\n`;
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
            out += `${js} = ${func(st.def, sc, st.line)};\n`;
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
      const out = `fork(${m.id}, ${l}, () => {\n${block(m.ast, null, { top: true })}});\n`;
      file = was;
      return out;
    }

    function rotate({ target, op, x }, sc, l) {
      const v = expr(x, sc);
      if (target.e === 'index' && target.i.e === 'lit' && typeof target.i.v === 'string' && /^\w+$/.test(target.i.v)) {
        const k = target.i.v, o = bind('o'), w = bind('w');
        const to = op ? `${OPS[op]}(${o}.v.$${k}, ${w}, ${l})` : w;
        const slow = op ? `setop(${o}, ${q(k)}, ${w}, ${OPS[op]}, ${l})` : `set(${o}, ${q(k)}, ${w}, ${l})`;
        return `{ const ${o} = ${expr(target.a, sc)}, ${w} = ${v};\nif (${o} instanceof Coin && ${o}.v.$${k} !== undefined) ${o}.v.$${k} = ${to}; else ${slow}; }\n`;
      }
      if (target.e === 'index') {
        const a = expr(target.a, sc), i = expr(target.i, sc);
        return op ? `setop(${a}, ${i}, ${v}, ${OPS[op]}, ${l});\n` : `set(${a}, ${i}, ${v}, ${l});\n`;
      }
      const name = target.name, js = local(sc, name);
      const put = (at) => `${at} = ${op ? `${OPS[op]}(${at}, ${v}, ${l})` : v};\n`;
      if (js) return put(js);
      if (file.aliases.has(name)) return `isfork(${q(name)}, ${l});\n`;
      const from = others().find((m) => m.launched.has(name));
      const no = from ? `theirs(${q(name)}, ${q(from.name)}, ${l})` : `notin(${q(name)}, ${l})`;
      if (!file.own.has(name)) return `${no};\n`;
      const g = glob(name);
      return `if (${g} === undefined) ${no};\n${put(g)}`;
    }

    const before = linked.prelude ? run(linked.prelude, 'null') : '';
    const body = before + block(file.ast, null, { top: true, main: true });
    const vars = [...globals];
    return `"use strict";\nconst { ${Object.values(OPS).join(', ')}, yes, neg, get, set, setop, key, func, call, call0, call1, call2, call3, call4, call5, items, at, tick, say, cash, dyor, stray, miss, notin, theirs, untrusted, isfork, fork, module, N, Dec, Coin } = R;\nlet t, r;\n` +
      `${consts.join('\n')}\n${vars.length ? `let ${vars.join(', ')};\n` : ''}return () => { tick(${1 + weigh(file.ast)}, null);\n${body}};\n`;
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
