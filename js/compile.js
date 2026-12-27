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
    if (x.e === 'jb' || x.s === 'def' || x.s === 'fork') return 1;
    if (x.s === 'hodl') return 1 + weigh(x.cond);
    if (x.s === 'airdrop') return 1 + weigh(x.xs);
    let n = x.e || x.s ? 1 : 0;
    for (const k in x) if (k !== 'line') n += weigh(x[k]);
    return n;
  }

  // load(name) returns the parsed module, or undefined if there is no such module.
  function toJS(prog, natives, load) {
    let id = 0;
    const globals = new Set(), consts = [], modules = new Map();
    const q = JSON.stringify;

    // The names each file creates at its top level. Files keep their own, so a
    // game with its own `line` can't break a module that has one too.
    const names = (stmts) => {
      const own = new Set();
      for (const st of stmts) {
        if (st.s === 'allin') own.add(st.name);
        if (st.s === 'def') own.add(st.def.name);
        if (st.s === 'fork' && st.x.e === 'lit' && !modules.has(st.x.v)) {
          const ast = load(st.x.v);
          modules.set(st.x.v, null);
          if (ast) modules.set(st.x.v, { id: `$${modules.size}$`, ast, own: names(ast) });
        }
      }
      return own;
    };
    const main = { id: '$', own: names(prog) };
    let file = main;
    // Where a top level name can come from: this file first, then the forked ones.
    const homes = (name) => [file, ...[...modules.values()].reverse().filter((m) => m && m !== file)].filter((m) => m.own.has(name));

    const local = (scope, name) => { while (scope && scope.name !== name) scope = scope.next; return scope && scope.js; };
    const bind = (name) => `${name}_${++id}`;
    const glob = (name, home = file) => { globals.add(home.id + name); return home.id + name; };
    const isNative = (scope, x) => x.e === 'name' && !local(scope, x.name) && !homes(x.name).length && natives.has(x.name);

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
          const last = natives.has(x.name) ? `N.${x.name}` : `miss(${q(x.name)}, ${l})`;
          return homes(x.name).reduceRight((rest, m) => { const g = glob(x.name, m); return `(${g} !== undefined ? ${g} : ${rest})`; }, last);
        }
        case 'bin': return `${OPS[x.op]}(${sub(x.a)}, ${sub(x.b)}, ${l})`;
        case 'and': return `(yes(${sub(x.a)}, "and", ${l}) && yes(${sub(x.b)}, "and", ${l}))`;
        case 'or': return `(yes(${sub(x.a)}, "or", ${l}) || yes(${sub(x.b)}, "or", ${l}))`;
        case 'not': return `!yes(${sub(x.a)}, "not", ${l})`;
        case 'neg': return `neg(${sub(x.a)}, ${l})`;
        case 'index': return `get(${sub(x.a)}, ${sub(x.i)}, ${l})`;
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
      const names = def.params.map((p) => {
        const js = bind(p);
        sc = { name: p, js, next: sc };
        return js;
      });
      return `func(${q(def.name)}, ${q(def.params)}, (${names.join(', ')}) => { tick(${1 + weigh(def.body)}, ${q(line)});\n${block(def.body, sc, {})}return null; })`;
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
              `let ${x} = typeof ${xs} === 'number' ? ${i} : ${xs}[${i}]; tick(${1 + weigh(st.body)}, ${l});\n${block(st.body, inner, { ...at, top: false, loop: true })}} }\n`;
            break;
          }
          case 'degen': {
            const e = bind(st.name), d = bind('depth'), inner = { ...at, top: false };
            out += `const ${d} = R.depth();\ntry {\n${block(st.body, sc, inner)}} catch (caught) {\nlet ${e} = R.caught(caught, ${d}, ${l});\n` +
              `${block(st.rescue, { name: st.name, js: e, next: sc }, inner)}}\n`;
            break;
          }
          case 'def': {
            // Bind first, then fill in, so the function can see itself.
            out += declare(st.def.name, 'null');
            const js = at.top ? glob(st.def.name) : sc.js;
            out += `${js} = ${func(st.def, sc, st.line)};\n`;
            break;
          }
          case 'rotate': out += rotate(st, sc, l); break;
          case 'fork': {
            const m = st.x.e === 'lit' ? modules.get(st.x.v) : undefined;
            if (!m) out += `nofork(${expr(st.x, sc)}, ${l});\n`;
            else {
              const was = file;
              file = m;
              out += `if (!forked.has(${q(st.x.v)})) { forked.add(${q(st.x.v)}); (() => {\n${block(m.ast, null, { top: true })}})(); }\n`;
              file = was;
            }
          }
        }
      }
      return out;
    }

    function rotate({ target, op, x }, sc, l) {
      const v = expr(x, sc);
      if (target.e === 'index') {
        const a = expr(target.a, sc), i = expr(target.i, sc);
        return op ? `setop(${a}, ${i}, ${v}, ${OPS[op]}, ${l});\n` : `set(${a}, ${i}, ${v}, ${l});\n`;
      }
      const name = target.name, js = local(sc, name);
      const put = (at) => `${at} = ${op ? `${OPS[op]}(${at}, ${v}, ${l})` : v};\n`;
      if (js) return put(js);
      const g = glob(name, homes(name)[0]);
      return `if (${g} === undefined) notin(${q(name)}, ${l});\n${put(g)}`;
    }

    const body = block(prog, null, { top: true, main: true });
    const vars = [...globals];
    return `"use strict";\nconst { ${Object.values(OPS).join(', ')}, yes, neg, get, set, setop, key, func, call, call0, call1, call2, call3, call4, call5, items, tick, say, cash, dyor, stray, miss, notin, nofork, forked, N, Dec } = R;\n` +
      `${consts.join('\n')}\n${vars.length ? `let ${vars.join(', ')};\n` : ''}return () => { tick(${1 + weigh(prog)}, null);\n${body}};\n`;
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
