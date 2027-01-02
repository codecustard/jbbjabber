// JBBJabber (jbbj) in JavaScript. motoko/ has the same interpreter for the Internet Computer.
// Usage: jbbj.run(source, input, steps), or start(), which keeps a program alive so a host
// can call it every frame.
//
// Given a compiler (compile.js), start() runs compiled code and not the tree walker.
(function (root) {
  const shaders = typeof module !== 'undefined' ? require('./shader.js') : root.jbbjShader;
  const KEYWORDS = new Set(
    ('jb bj allin rotate shill cashout airdrop in degen cooked ape fade hodl paperhands btfd dyor ' +
      'and or not bullish bearish rekt fork as trust launch mint shader').split(' ')
  );
  const MAX = { source: 1000000, text: 1000000, key: 1000, output: 200000, depth: 1500, trail: 8, calls: 2000, nesting: 60, packed: 16777216, inside: 200 };
  const MAX_NUM = 2n ** 256n;

  class Fault extends Error {
    constructor(msg, line, final) {
      super(line ? `${msg} (line ${line})` : msg);
      this.line = line;
      this.final = final; // out of liquidity: degen can't catch it
    }
  }
  const rug = (msg, line) => { throw new Fault('rugged: ' + msg, line); };

  // ---- lexer: tokens are { k: kind, v: value, line } ----

  function lex(src) {
    const cs = [...src], out = [], nest = [];
    let i = 0, line = 1;
    const bad = (msg) => { throw new Fault('bad tokenomics: ' + msg, line); };
    const add = (k, v) => out.push({ k, v, line });
    const inParen = () => nest[nest.length - 1] === 'paren';
    const digit = (c) => c >= '0' && c <= '9';
    const word = (c) => c !== undefined && /^[A-Za-z0-9_]$/.test(c);
    // The rest of a string. A template also stops after a {.
    const text = (template) => {
      let s = '';
      for (;;) {
        if (i >= cs.length || cs[i] === '\n') bad('string never closed');
        const d = cs[i++];
        if (d === '"' || (template && d === '{')) return s;
        if (d !== '\\') { s += d; continue; }
        if (i >= cs.length) bad('string never closed');
        const e = { n: '\n', t: '\t', '"': '"', '\\': '\\', ...(template && { '{': '{', '}': '}' }) }[cs[i]];
        if (e === undefined) bad('unknown escape \\' + cs[i]);
        s += e; i++;
      }
    };
    // Everything up to the end, or in a template up to the } that closes it.
    const run = (base) => {
      while (i < cs.length) {
        const c = cs[i];
        if (base && c === '}' && nest.length <= base) return;
        if (base && c === '\n') bad('string never closed');
        if (c === '\n') {
          if (!inParen()) add('nl');
          line++; i++;
        } else if (c === ';') { add('nl'); i++; }
        else if (c === ' ' || c === '\t' || c === '\r') i++;
        else if (digit(c)) {
          const s = i;
          while (i < cs.length && digit(cs[i])) if (++i - s > 77) bad('number too bullish');
          if (cs[i] === '.' && cs[i + 1] !== undefined && digit(cs[i + 1])) {
            i++;
            while (i < cs.length && digit(cs[i])) if (++i - s > 77) bad('number too bullish');
            if (word(cs[i])) bad("names can't start with a digit");
            add('num', decimal(Number(cs.slice(s, i).join(''))));
            continue;
          }
          if (word(cs[i])) bad("names can't start with a digit");
          add('num', norm(BigInt(cs.slice(s, i).join(''))));
        } else if (word(c)) {
          const s = i;
          while (word(cs[i])) i++;
          const w = cs.slice(s, i).join('');
          if (w === 'nfa') while (i < cs.length && cs[i] !== '\n') i++;
          else if (KEYWORDS.has(w)) {
            if (w === 'jb') nest.push('block');
            else if (w === 'bj' && nest.length && !inParen()) nest.pop();
            add('kw', w);
          } else add('id', w);
        } else if (c === '"') {
          i++;
          add('str', text(false));
        } else if (c === '$' && cs[i + 1] === '"') {
          // $"hp {x}" is short for ("hp " + (x) + "").
          i += 2;
          add('sym', '(');
          add('str', text(true));
          while (cs[i - 1] === '{') {
            while (cs[i] === ' ') i++;
            if (cs[i] === '}') bad('nothing between { and }');
            add('sym', '+'); add('sym', '(');
            nest.push('paren');
            const depth = nest.length;
            run(depth);
            if (cs[i] !== '}') bad('string never closed');
            nest.length = depth - 1;
            i++;
            add('sym', ')'); add('sym', '+');
            add('str', text(true));
          }
          add('sym', ')');
        } else {
          const two = c + (cs[i + 1] || '');
          if (two === '//') { const op = cs[i + 2] === '=' ? '//=' : '//'; add('sym', op); i += op.length; continue; }
          if ((two === '<<' || two === '>>') && cs[i + 2] === '=') { add('sym', two + '='); i += 3; continue; }
          if (['==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '<<', '>>', '&=', '|=', '^='].includes(two)) { add('sym', two); i += 2; continue; }
          if ('([{'.includes(c)) nest.push('paren');
          else if (')]}'.includes(c)) { if (inParen()) nest.pop(); }
          else if (!'+-*/%<>=,:.&|^~'.includes(c)) bad(`no idea what '${c}' is`);
          add('sym', c); i++;
        }
      }
    };
    run(0);
    add('nl'); add('eof');
    return out;
  }

  const TYPES = new Set(['num', 'str', 'bool', 'list', 'bag', 'jb', 'fork', 'wholes', 'decimals', 'bytes', 'whole', 'decimal']);
  // What a hint can say, besides the name of something minted, and how errors put it.
  const HINTS = {
    whole: 'a whole number', decimal: 'a decimal', num: 'a num', str: 'a str', bool: 'bullish or bearish',
    list: 'a list', bag: 'a bag', wholes: 'a wholes list', decimals: 'a decimals list',
    bytes: 'a bytes list',
  };

  // ---- parser: expressions are { e: kind, line, ... }, statements { s: kind, line, ... } ----

  function parse(toks) {
    let p = 0, depth = 0, inside = 0; // inside: how many jb ... bj we're in
    const cur = () => toks[p], line = () => toks[p].line;
    const next = () => { if (p + 1 < toks.length) p++; };
    const is = (k, v) => cur().k === k && cur().v === v;
    const accept = (k, v) => is(k, v) && (next(), true);
    const label = (k, v) =>
      ({ num: () => show(v), str: () => 'a string', nl: () => 'end of line', eof: () => 'end of file' }[k] || (() => `'${v}'`))();
    const failAt = (msg, l) => { throw new Fault('bad tokenomics: ' + msg, l); };
    const expected = (what) => failAt(`expected ${what}, got ${label(cur().k, cur().v)}`, line());
    const expect = (k, v) => accept(k, v) || expected(label(k, v));
    const skipNl = () => { while (accept('nl')); };
    const ident = () => {
      if (cur().k !== 'id') expected('a name');
      const v = cur().v; next(); return v;
    };
    const nested = (f) => {
      if (depth >= MAX.nesting) failAt('nested too deep', line());
      depth++;
      const r = f();
      depth--;
      return r;
    };
    const binary = (sub, ops, make) => () => {
      let a = sub();
      while (cur().k === ops.k && ops.v.includes(cur().v)) {
        const l = line(), op = cur().v;
        next();
        a = make(op, a, sub(), l);
        if (ops.once) break;
      }
      return a;
    };
    const bin = (op, a, b, l) => ({ e: 'bin', op, a, b, line: l });
    const logic = (op, a, b, l) => ({ e: op, a, b, line: l });

    const expr = () => nested(or);
    const unary = () => {
      const l = line();
      // ~x turns every bit around, the same as x ^ -1.
      if (accept('sym', '~')) return bin('^', nested(unary), { e: 'lit', v: -1, line: l }, l);
      return accept('sym', '-') ? { e: 'neg', a: nested(unary), line: l } : postfix();
    };
    const product = binary(unary, { k: 'sym', v: ['*', '/', '//', '%'] }, bin);
    const sum = binary(product, { k: 'sym', v: ['+', '-'] }, bin);
    const shift = binary(sum, { k: 'sym', v: ['<<', '>>'] }, bin);
    const both = binary(shift, { k: 'sym', v: ['&'] }, bin);
    const differ = binary(both, { k: 'sym', v: ['^'] }, bin);
    const either = binary(differ, { k: 'sym', v: ['|'] }, bin);
    const compare = binary(either, { k: 'sym', v: ['==', '!=', '<', '<=', '>', '>='], once: true }, bin);
    const not = () => {
      const l = line();
      return accept('kw', 'not') ? { e: 'not', a: nested(not), line: l } : compare();
    };
    const and = binary(not, { k: 'kw', v: ['and'] }, logic);
    const or = binary(and, { k: 'kw', v: ['or'] }, logic);
    const postfix = () => {
      let a = primary();
      for (;;) {
        const l = line();
        if (accept('sym', '(')) a = { e: 'call', f: a, args: exprs(')'), line: l };
        else if (accept('sym', '[')) {
          const i = expr();
          expect('sym', ']');
          a = { e: 'index', a, i, line: l };
        } else if (accept('sym', '.')) {
          // a.b is a["b"]
          if (cur().k !== 'id' && cur().k !== 'kw') expected('a name');
          a = { e: 'index', a, i: { e: 'lit', v: cur().v, line: l }, line: l };
          next();
        } else return a;
      }
    };
    const list = (close, item) => { // a comma after the last one is fine
      const xs = [];
      while (!accept('sym', close)) {
        xs.push(item());
        if (!accept('sym', ',')) { expect('sym', close); break; }
      }
      return xs;
    };
    const exprs = (close) => list(close, expr);
    const primary = () => {
      const l = line(), { k, v } = cur();
      const lit = (x) => (next(), { e: 'lit', v: x, line: l });
      if (k === 'num' || k === 'str') return lit(v);
      if (k === 'id') { next(); return { e: 'name', name: v, line: l }; }
      if (k === 'kw') {
        if (v === 'bullish') return lit(true);
        if (v === 'bearish') return lit(false);
        if (v === 'rekt') return lit(null);
        if (v === 'jb') { next(); return { e: 'jb', def: def('anon'), line: l }; }
      }
      if (accept('sym', '(')) { const e = expr(); expect('sym', ')'); return e; }
      if (accept('sym', '[')) return { e: 'list', xs: exprs(']'), line: l };
      if (accept('sym', '{'))
        return { e: 'bag', kvs: list('}', () => { const key = expr(); expect('sym', ':'); return [key, expr()]; }), line: l };
      return expected('a value');
    };

    // `: whole`, `: Player` or `: phys.Ball`, or nothing.
    const hint = () => {
      if (!accept('sym', ':')) return null;
      if (cur().k !== 'id') expected('a type');
      const l = line(), name = ident();
      return accept('sym', '.') ? { of: name, name: ident(), line: l } : { of: null, name, line: l };
    };
    // `(a, b: whole = 1)`: names, and a hint and a default, or null, for each.
    const signature = () => {
      const params = [], defaults = [], hints = [];
      expect('sym', '(');
      list(')', () => {
        const l = line(), name = ident();
        if (params.includes(name)) failAt(`'${name}' is listed twice`, l);
        hints.push(hint());
        const value = accept('sym', '=') ? expr() : null;
        if (!value && defaults.some(Boolean)) failAt(`'${name}' needs a default too, because it comes after one`, l);
        params.push(name); defaults.push(value);
      });
      return { params, defaults, hints };
    };
    const def = (name, shader) => {
      const l = line(), sig = signature(), returns = hint();
      if (shader) expect('kw', 'jb');
      inside++;
      const body = block();
      inside--;
      expect('kw', 'bj');
      return { name, ...sig, returns, body, line: l, shader };
    };
    const atEnd = () => cur().k === 'nl' || cur().k === 'eof' || is('kw', 'bj');
    const block = () => nested(() => {
      const out = [];
      skipNl();
      while (cur().k !== 'eof' && !is('kw', 'bj')) {
        out.push(stmt());
        if (!atEnd()) expected('end of line');
        skipNl();
      }
      return out;
    });
    const jbbj = () => {
      expect('kw', 'jb');
      inside++;
      const b = block();
      inside--;
      expect('kw', 'bj');
      return b;
    };
    const acceptLater = (v) => {
      const start = p;
      skipNl();
      if (accept('kw', v)) return true;
      p = start;
      return false;
    };
    const ape = () => {
      const cond = expr(), yes = jbbj();
      if (!acceptLater('fade')) return { s: 'ape', cond, yes, no: [] };
      const l = line();
      return { s: 'ape', cond, yes, no: accept('kw', 'ape') ? [{ ...nested(ape), line: l }] : jbbj() };
    };
    const stmt = () => { const l = line(); return { ...stmtAt(l), line: l }; };
    const stmtAt = (l) => {
      const kw = cur().k === 'kw' ? cur().v : '';
      if (kw === 'allin') {
        next();
        const name = ident(), h = hint();
        expect('sym', '=');
        return { s: 'allin', name, hint: h, x: expr() };
      }
      if (kw === 'rotate') {
        next();
        const target = postfix();
        let op = null;
        if (cur().k === 'sym' && ['+=', '-=', '*=', '/=', '//=', '%=', '&=', '|=', '^=', '<<=', '>>='].includes(cur().v)) { op = cur().v.slice(0, -1); next(); }
        else expect('sym', '=');
        const x = expr();
        if (target.e !== 'name' && target.e !== 'index') failAt('can only rotate a name or an index', l);
        return { s: 'rotate', target, op, x };
      }
      if (kw === 'shill') { next(); return { s: 'shill', x: expr() }; }
      if (kw === 'cashout') { next(); return { s: 'cashout', x: atEnd() ? null : expr() }; }
      if (kw === 'ape') { next(); return ape(); }
      if (kw === 'hodl') { next(); const cond = expr(); return { s: 'hodl', cond, body: jbbj() }; }
      if (kw === 'airdrop') {
        next();
        const name = ident();
        expect('kw', 'in');
        const xs = expr();
        return { s: 'airdrop', name, xs, body: jbbj() };
      }
      if (kw === 'degen') {
        next();
        const body = jbbj();
        if (!acceptLater('cooked')) expected("'cooked'");
        const name = ident();
        return { s: 'degen', body, name, rescue: jbbj() };
      }
      if (kw === 'dyor') {
        next();
        const cond = expr();
        return { s: 'dyor', cond, msg: accept('sym', ',') ? expr() : null };
      }
      if ((kw === 'fork' || kw === 'launch') && inside) failAt(`${kw} only works at the top level`, l);
      if (kw === 'fork') {
        next();
        if (cur().k !== 'str') expected('a module name in quotes');
        const name = cur().v, trust = [];
        next();
        const as = accept('kw', 'as') ? ident() : null;
        if (accept('kw', 'trust')) do trust.push(ident()); while (accept('sym', ','));
        return { s: 'fork', name, as, trust };
      }
      if (kw === 'launch') {
        next();
        const st = stmtAt(l);
        if (!['allin', 'def', 'mint'].includes(st.s)) failAt('launch needs an allin, a named jb, a mint or a shader', l);
        return { ...st, launch: true };
      }
      if (kw === 'mint') {
        next();
        const name = ident();
        if (TYPES.has(name)) failAt(`'${name}' is already a type`, l);
        return { s: 'mint', def: { name, ...signature(), returns: null, body: [], mint: true } };
      }
      if (kw === 'shader') {
        if (inside) failAt('shader only works at the top level', l);
        next();
        return { s: 'def', def: def(ident(), true) };
      }
      if (kw === 'paperhands' || kw === 'btfd') { next(); return { s: kw }; }
      if (kw === 'jb' && toks[p + 1] && toks[p + 1].k === 'id') {
        next();
        return { s: 'def', def: def(ident()) };
      }
      return { s: 'expr', x: expr() };
    };

    const prog = block();
    if (cur().k !== 'eof') expected('a statement');
    return prog;
  }

  // ---- linker: finds every module a program needs before anything runs ----

  // Returns the files, the program first. A file is { name, ast, own, launched,
  // direct: files whose names it can use, aliases: name -> file, rights }.
  // rights is the set of host builtins it may use, or null for all of them.
  function link(prog, modules, hostNames, prelude) {
    const files = new Map(), path = [];
    const rug = (msg, line) => { throw new Fault('rugged: ' + msg, line); };
    const open = (name, ast, line) => {
      const own = new Set(), launched = new Set();
      for (const st of ast) {
        const n = st.s === 'allin' ? st.name : st.s === 'def' || st.s === 'mint' ? st.def.name : null;
        if (n) { own.add(n); if (st.launch) launched.add(n); }
      }
      const file = { name, ast, own, launched, direct: [], aliases: new Map(), forks: [], rights: name === null || name === prelude ? null : new Set(), id: files.size };
      files.set(name, file);
      path.push(name);
      for (const st of ast) if (st.s === 'fork') {
        if (path.includes(st.name)) rug(`${[...path.slice(path.indexOf(st.name)), st.name].join(' forks ')}, in a circle`, st.line);
        const m = files.get(st.name) || load(st.name, st.line);
        file.forks.push([st, m]);
        if (st.as) {
          if (own.has(st.as) || file.aliases.has(st.as)) rug(`'${st.as}' is already a name here`, st.line);
          file.aliases.set(st.as, m);
        } else if (!file.direct.includes(m)) {
          for (const d of file.direct) for (const n of m.launched) if (d.launched.has(n)) {
            rug(`${d.name} and ${m.name} both launch '${n}', so fork one of them with 'as'`, st.line);
          }
          file.direct.push(m);
        }
      }
      path.pop();
      return file;
    };
    const load = (name, line) => {
      const code = Object.hasOwn(modules, name) ? modules[name] : undefined;
      if (code === undefined) rug(`nothing called "${name}" to fork`, line);
      let toks;
      try { toks = lex(code); } catch (e) {
        if (e instanceof Fault) throw new Fault(e.message.replace(/ \(line \d+\)$/, ''), `${e.line} of ${name}`);
        throw e;
      }
      for (const t of toks) t.line = `${t.line} of ${name}`;
      return open(name, parse(toks));
    };
    const main = open(null, prog);
    const pre = prelude ? files.get(prelude) || load(prelude) : null;
    // Hand rights down until nothing changes, then check nobody gave what they lack.
    for (let changed = true; changed;) {
      changed = false;
      for (const f of files.values()) for (const [st, m] of f.forks) for (const n of st.trust) {
        if (m.rights && !m.rights.has(n) && hostNames.has(n) && (!f.rights || f.rights.has(n))) { m.rights.add(n); changed = true; }
      }
    }
    for (const f of files.values()) for (const [st] of f.forks) for (const n of st.trust) {
      if (!hostNames.has(n)) rug(`there's no '${n}' to trust anyone with${suggest(n, hostNames)}`, st.line);
      if (f.rights && !f.rights.has(n)) rug(`${f.name} isn't trusted with ${n}, so it can't pass it on`, st.line);
    }
    return { main, prelude: pre, files: [...files.values()], late: LATE };
  }

  // ---- names: finds ones that don't exist, before anything runs ----

  // Builtins that only some places have. Used anywhere else they get a warning, because a
  // file can be shared between a game and something that isn't one.
  const only = (who, names) => names.split(' ').map((n) => [n, who]);
  const ELSEWHERE = new Map([
    ...only('games', 'every_frame draw_frame after screen shade key pressed pointer beep sound hum give give_model save load volume set_volume muted mute'),
    ...only('games', 'px ink opacity mix paint under camera where fill clear rect circle line pixels text tapped show_button button'), // from jodot/render.jbbj
    ...only('web pages', 'web clock'), ...only('tests', 'check near breaks test play'),
  ]);
  // Newer than programs that made their own. In a file with one of those, they don't exist.
  const LATE = new Set(['sum', 'all', 'any']);
  const hides = (name, own) => LATE.has(name) && own;

  // A name nobody makes, launches or builds in can't turn up later, so using it is an error
  // wherever it is. Inside degen that error can be caught, so there it's only a warning.
  // Gives the warnings, as { message, line, elsewhere }.
  function spell(linked, natives) {
    const { files, main, prelude } = linked, warnings = [];
    let file, caught = 0;
    const wrong = (msg, line, soft) => {
      if (!caught && !soft) throw new Fault('rugged: ' + msg, line);
      warnings.push({ message: msg, line, elsewhere: Boolean(soft) });
    };
    const launchers = () => (prelude && file !== prelude ? [...file.direct, prelude] : file.direct);
    const has = (sc, name) => { while (sc && sc.name !== name) sc = sc.next; return Boolean(sc); };
    const names = (sc) => { const all = []; for (; sc; sc = sc.next) all.push(sc.name); return all; };
    const close = (name) => Math.min(3, (name.length + 1) >> 1); // fewer typos in short names
    const mine = (name) => file.own.has(name) || file.aliases.has(name);

    function look(x, sc) {
      switch (x.e) {
        case 'name': {
          const { name } = x;
          if (has(sc, name) || mine(name) || launchers().some((m) => m.launched.has(name)) || natives.has(name)) return;
          const known = [...names(sc), ...file.own, ...launchers().flatMap((m) => [...m.launched]), ...file.aliases.keys(), ...natives.keys()];
          if (ELSEWHERE.has(name)) wrong(`only ${ELSEWHERE.get(name)} have '${name}'`, x.line, true);
          else wrong(`'${name}' was never real${suggest(name, known, close(name))}`, x.line);
          return;
        }
        case 'index': {
          const m = x.a.e === 'name' && x.i.e === 'lit' && typeof x.i.v === 'string' && !has(sc, x.a.name) && !file.own.has(x.a.name) && file.aliases.get(x.a.name);
          if (m && !m.launched.has(x.i.v)) wrong(`${m.name} didn't launch '${x.i.v}'${suggest(x.i.v, m.launched)}`, x.line);
          look(x.a, sc); look(x.i, sc);
          return;
        }
        case 'bin': case 'and': case 'or': look(x.a, sc); look(x.b, sc); return;
        case 'not': case 'neg': look(x.a, sc); return;
        case 'list': for (const y of x.xs) look(y, sc); return;
        case 'bag': for (const [k, v] of x.kvs) { look(k, sc); look(v, sc); } return;
        case 'jb': func(x.def, sc); return;
        case 'call': look(x.f, sc); for (const y of x.args) look(y, sc);
      }
    }
    function func(def, sc) {
      def.params.forEach((name, i) => {
        if (def.defaults[i]) look(def.defaults[i], sc);
        sc = { name, next: sc };
      });
      block(def.body, sc, false);
    }
    function block(stmts, sc, top) {
      for (const st of stmts) {
        switch (st.s) {
          case 'expr': case 'shill': look(st.x, sc); break;
          case 'cashout': if (st.x) look(st.x, sc); break;
          case 'dyor': look(st.cond, sc); if (st.msg) look(st.msg, sc); break;
          case 'allin': look(st.x, sc); if (!top) sc = { name: st.name, next: sc }; break;
          case 'ape': look(st.cond, sc); block(st.yes, sc, false); block(st.no, sc, false); break;
          case 'hodl': look(st.cond, sc); block(st.body, sc, false); break;
          case 'airdrop': look(st.xs, sc); block(st.body, { name: st.name, next: sc }, false); break;
          case 'degen':
            caught++;
            block(st.body, sc, false);
            caught--;
            block(st.rescue, { name: st.name, next: sc }, false);
            break;
          case 'def': case 'mint': if (!top) sc = { name: st.def.name, next: sc }; func(st.def, sc); break;
          case 'rotate': {
            look(st.x, sc);
            const { target } = st, { name } = target;
            if (target.e === 'index') { look(target.a, sc); look(target.i, sc); break; }
            if (!has(sc, name) && !mine(name) && !launchers().some((m) => m.launched.has(name))) {
              wrong(`can't rotate '${name}', you never went allin${suggest(name, [...names(sc), ...file.own], close(name))}`, st.line);
            }
          }
        }
      }
    }
    for (file of [main, ...files.filter((f) => f !== main)]) block(file.ast, null, true);
    return warnings;
  }

  // ---- types: works out what it can before running, for both engines ----
  //
  // Resolves the hints and marks the tree. x.t is an expression's type and var.t a
  // variable's, or null when only running it will tell:
  //   'decimal', 'bool', 'wholes', 'decimals', 'bytes', or the type a mint makes
  //   'whole'   a whole number that is, or came from, a hinted whole. Never past
  //             9007199254740991: maths that would go past it is an error
  //   'small'   a whole number that fits, but with no hint behind it, so maths
  //             on it can still grow into a big number
  // Without hints this changes nothing about what a program does.
  const isWhole = (t) => t === 'whole' || t === 'small';
  const isNumber = (t) => isWhole(t) || t === 'decimal';
  const known = (hint) => (typeof hint === 'string' && ['num', 'str', 'list', 'bag'].includes(hint) ? null : hint);
  const BITS = new Set(['&', '|', '^', '<<', '>>']); // whole numbers only
  const MATHS = new Set(['+', '-', '*', '/', '//', '%', ...BITS]);
  const mathType = (op, a, b) => (op === '/' ? 'decimal' : !isNumber(a) || !isNumber(b) ? null
    : BITS.has(op) && (a === 'decimal' || b === 'decimal') ? null : op !== '//' && (a === 'decimal' || b === 'decimal') ? 'decimal' : a === 'whole' || b === 'whole' ? 'whole' : null);

  // natives: builtin name -> argument count.
  // deep: look further, for the compiler. See guess.
  function infer(linked, natives, hostNames, deep) {
    const { files, prelude } = linked;
    let file, changed;
    const others = (f) => (prelude && f !== prelude ? [...f.direct, prelude] : f.direct);
    const madeIn = new Map(); // file -> name -> the statements that make it
    const declared = (f, name) => {
      if (!madeIn.has(f)) {
        const names = new Map();
        for (const st of f.ast) {
          const n = st.s === 'allin' ? st.name : st.def && st.def.name;
          if (n !== undefined) names.set(n, [...(names.get(n) || []), st]);
        }
        madeIn.set(f, names);
      }
      return madeIn.get(f).get(name) || [];
    };
    const join = (v, t) => {
      const was = v.t;
      if (v.hint || was === null) return;
      v.t = was === undefined || was === t ? t : isWhole(was) && isWhole(t) ? 'whole' : null;
      if (v.t !== was) changed = true;
    };

    const resolve = (h) => {
      if (!h || h.name === undefined || h.fields) return h;
      if (!h.of && Object.hasOwn(HINTS, h.name)) return h.name;
      const m = h.of && file.aliases.get(h.of);
      if (h.of && !m) rug(`there's no fork called '${h.of}'${suggest(h.of, file.aliases.keys())}`, h.line);
      const mints = (f, all) => f.ast.filter((st) => st.s === 'mint' && (all || st.launch));
      const near = h.of ? mints(m, false) : [...mints(file, true), ...others(file).flatMap((f) => mints(f, false))];
      const own = h.of ? near : mints(file, true);
      let found = own.filter((st) => st.def.name === h.name);
      if (!found.length) found = near.filter((st) => st.def.name === h.name);
      if (!found.length) rug(`there's no type called '${h.name}'${suggest(h.name, [...(h.of ? [] : Object.keys(HINTS)), ...near.map((st) => st.def.name)])}`, h.line);
      if (found.length > 1) rug(`there's more than one type called '${h.name}'`, h.line);
      return typeOfMint(found[0].def);
    };
    const typeOfMint = (def) => def.type || (def.type = { name: def.name, fields: def.params, hints: null, hint: null });

    // The top level statement a name or fork.name is sure to mean, or null.
    const meaning = (x, sc) => {
      let m, name;
      if (x.e === 'name' && !find(sc, x.name)) {
        name = x.name;
        const homes = [...(file.own.has(name) || file.aliases.has(name) ? [file] : []), ...others(file).filter((f) => f.launched.has(name))];
        if (homes.length !== 1 || (natives.has(name) && !LATE.has(name))) return null;
        [m] = homes;
      } else if (x.e === 'index' && x.a.e === 'name' && !find(sc, x.a.name) && x.i.e === 'lit' && file.aliases.has(x.a.name)) {
        m = file.aliases.get(x.a.name);
        name = x.i.v;
        if (!m.launched.has(name)) return null;
      } else return null;
      const all = declared(m, name);
      if (all.length) all[0].home = m;
      return all.length === 1 && (all[0].s === 'allin' ? all[0].v && (all[0].v.hint || all[0].fixed !== undefined) : !m.rotated.has(name)) ? all[0] : null;
    };
    const find = (sc, name) => { while (sc && sc.name !== name) sc = sc.next; return sc && sc.v; };
    const isNative = (x, sc) => x.e === 'name' && !find(sc, x.name) && natives.has(x.name) && !hostNames.has(x.name) &&
      !file.own.has(x.name) && !file.aliases.has(x.name) && !others(file).some((f) => f.launched.has(x.name));

    function type(x, sc) { return (x.t = typeAt(x, sc)); }
    function typeAt(x, sc) {
      switch (x.e) {
        case 'lit':
          return typeof x.v === 'boolean' ? 'bool' : isDec(x.v) ? 'decimal' : typeof x.v === 'number' ? 'small' : null;
        case 'name': {
          const v = find(sc, x.name), st = v ? null : meaning(x, sc);
          if (st && st.s === 'allin') x.global = st;
          return v ? v.t : st && st.s === 'allin' ? st.v.t : null;
        }
        case 'bin': {
          const a = type(x.a, sc), b = type(x.b, sc);
          return MATHS.has(x.op) ? mathType(x.op, a, b) : 'bool';
        }
        case 'and': case 'or': type(x.a, sc); type(x.b, sc); return 'bool';
        case 'not': type(x.a, sc); return 'bool';
        case 'neg': { const t = type(x.a, sc); return isNumber(t) ? t : null; }
        case 'index': {
          const a = type(x.a, sc), st = meaning(x, sc);
          type(x.i, sc);
          if (st && st.s === 'allin') x.global = st;
          if (st) return st.s === 'allin' ? st.v.t : null;
          if (a === 'decimals') return 'decimal';
          if (a === 'wholes' || a === 'bytes') return 'small';
          if (a && a.fields && x.i.e === 'lit' && a.hints) return known(a.hints[a.fields.indexOf(x.i.v)] || null);
          return null;
        }
        case 'list': x.xs.forEach((y) => type(y, sc)); return null;
        case 'bag': x.kvs.forEach((kv) => kv.forEach((y) => type(y, sc))); return null;
        case 'jb': func(x.def, sc); return null;
        case 'call': {
          const ts = x.args.map((y) => type(y, sc)), n = x.f.name;
          type(x.f, sc);
          x.native = isNative(x.f, sc) && natives.get(n) === ts.length;
          if (x.native) {
            if (n === 'len') return 'small';
            if (n === 'wholes' || n === 'decimals' || n === 'bytes') return n;
            if (['sqrt', 'sin', 'cos', 'exp', 'log', 'atan2', 'random'].includes(n)) return 'decimal';
            if (n === 'abs') return isNumber(ts[0]) ? ts[0] : null;
            if ((n === 'min' || n === 'max') && isNumber(ts[0]) && ts[0] === ts[1]) return ts[0];
            return null;
          }
          const st = meaning(x.f, sc);
          // Sure to be this function, so the compiler can skip working out what it is.
          if (st && st.s === 'def' && !st.def.shader && ts.length <= st.def.params.length && ts.length >= st.def.defaults.filter((d) => !d).length) {
            x.direct = st;
            st.def.direct = true;
          }
          return st && st.s === 'mint' ? typeOfMint(st.def) : st && st.s === 'def' ? known(st.def.returns) : null;
        }
      }
    }

    function func(def, sc) {
      hints(def);
      def.params.forEach((name, i) => {
        if (def.defaults[i]) type(def.defaults[i], sc);
        sc = { name, v: def.vars[i], next: sc };
      });
      block(def.body, sc, false);
    }
    function hints(def) {
      if (def.vars) return;
      def.hints = def.hints.map(resolve);
      def.returns = resolve(def.returns);
      def.vars = def.hints.map((h) => ({ hint: h, t: known(h) }));
      if (def.mint) {
        const t = typeOfMint(def);
        t.hints = def.hints.some(Boolean) ? def.hints : null;
        t.hint = Object.fromEntries(def.params.map((k, i) => ['$' + k, def.hints[i] || null])); // the same, for compiled code
      }
    }

    function block(stmts, sc, top) {
      const declare = (name, v) => { if (!top) sc = { name, v, next: sc }; };
      for (const st of stmts) {
        switch (st.s) {
          case 'expr': case 'shill': type(st.x, sc); break;
          case 'cashout': if (st.x) type(st.x, sc); break;
          case 'dyor': type(st.cond, sc); if (st.msg) type(st.msg, sc); break;
          case 'allin': {
            const t = type(st.x, sc);
            variable(st);
            if (!top) join(st.v, t);
            declare(st.name, st.v);
            break;
          }
          case 'ape': type(st.cond, sc); block(st.yes, sc, false); block(st.no, sc, false); break;
          case 'hodl': type(st.cond, sc); block(st.body, sc, false); break;
          case 'airdrop': {
            const t = type(st.xs, sc);
            st.v = st.v || { hint: null };
            join(st.v, isWhole(t) ? t : t === 'decimals' ? 'decimal' : t === 'wholes' || t === 'bytes' ? 'small' : null);
            block(st.body, { name: st.name, v: st.v, next: sc }, false);
            break;
          }
          case 'degen':
            block(st.body, sc, false);
            block(st.rescue, { name: st.name, v: { hint: null, t: null }, next: sc }, false);
            break;
          case 'def': case 'mint': declare(st.def.name, { hint: null, t: null }); func(st.def, sc); break;
          case 'rotate': {
            const { target, op, x } = st, t = type(x, sc);
            if (target.e === 'index') { type(target.a, sc); type(target.i, sc); break; }
            // Changing a variable: v is what's known about it, t the type of its new value.
            const own = declared(file, target.name);
            st.v = find(sc, target.name) || (own.length === 1 && own[0].s === 'allin' && own[0].v) || { hint: null, t: null };
            st.t = op ? mathType(op, st.v.t, t) : t;
            join(st.v, st.t);
            st.v.rotated = true;
          }
        }
      }
    }
    const variable = (st) => {
      if (st.v) return;
      const h = resolve(st.hint);
      st.v = { hint: h, t: h ? known(h) : undefined };
    };

    const rotated = (x, out) => {
      if (x === null || typeof x !== 'object') return out;
      if (x.s === 'rotate' && x.target.e === 'name') out.add(x.target.name);
      for (const k in x) if (k !== 'line') rotated(x[k], out);
      return out;
    };
    // Top level names first, so files can use each other's in any order.
    for (file of files) file.rotated = rotated(file.ast, new Set());
    for (file of files) for (const st of file.ast) {
      if (st.s === 'def' || st.s === 'mint') hints(st.def);
      if (st.s !== 'allin') continue;
      variable(st);
      // A top level number that never changes has a known type without a hint.
      const n = st.x.e === 'neg' ? st.x.a : st.x;
      if (!st.hint && n.e === 'lit' && (typeof n.v === 'number' || isDec(n.v)) && !file.rotated.has(st.name) && declared(file, st.name).length === 1) {
        st.fixed = st.x === n ? Number(n.v) : isDec(n.v) ? -n.v : 0 - n.v;
        st.v.t = isDec(n.v) ? 'decimal' : 'small';
      } else if (!st.hint) st.v.t = null;
      else if (declared(file, st.name).length > 1) rug(`'${st.name}' has a type, so it can only be made once`, st.line);
    }
    // A variable's type depends on what's put in it, which depends on other
    // variables. Types only ever get vaguer, so this settles.
    do {
      changed = false;
      for (file of files) block(file.ast, null, true);
    } while (changed);
    if (deep) guess();

    // ---- a second look, for the compiler only ----
    //
    // Works out types nobody wrote down, from how things are used in the whole program:
    // a function's arguments from every call to it, its answer from every cashout, and a
    // top level name from everything put in it. It can't change what a program does. What
    // the hints said about where maths is an error is noted first (strict), and the rest
    // only tells the compiler which checks can't fail.
    //
    //   'small'   a whole number up to 9007199254740991
    //   'int'     any whole number, so it could be a big one
    //   'rekt'    only for answers: the function never gives one
    // and the others as before. undefined is "nothing yet", null is "could be anything".
    function guess() {
      const whole = (t) => t === 'small' || t === 'int', number = (t) => whole(t) || t === 'decimal';
      const plain = (t) => (t === 'whole' ? 'small' : t);
      const both = (a, b) => (a === undefined ? b : b === undefined || a === b ? a : whole(a) && whole(b) ? 'int' : null);
      const seen = new Set(), answers = new Set(), open = new Set(), tops = new Map(), values = new Map();
      let here = null; // the function we're in

      const note = (x) => {
        if (x === null || typeof x !== 'object') return;
        if (Array.isArray(x)) { x.forEach(note); return; }
        if (x.e === 'bin' && x.t === 'whole' || x.s === 'rotate' && x.op && x.t === 'whole') x.strict = true;
        if (x.s === 'airdrop') x.sure = isWhole(x.xs.t) || x.xs.t === 'wholes' || x.xs.t === 'decimals' || x.xs.t === 'bytes';
        for (const k in x) if (!['t', 'v', 'hint', 'direct', 'home', 'global', 'vars', 'type', 'hints', 'returns'].includes(k) || (k === 'v' && Array.isArray(x[k]))) note(x[k]);
      };
      for (const f of files) {
        note(f.ast);
        for (const st of f.ast) if (st.s === 'def') tops.set(st.def.name, [...(tops.get(st.def.name) || []), st.def]);
      }
      const start = (v, t) => { if (!seen.has(v)) { seen.add(v); v.t = v.hint ? plain(known(v.hint)) : t; } return v; };
      const put = (v, t) => {
        start(v);
        if (v.hint) return;
        const now = both(v.t, t);
        if (now !== v.t) { v.t = now; changed = true; }
      };
      const answer = (def, t) => {
        if (!answers.has(def)) { answers.add(def); def.ret = def.returns ? plain(known(def.returns)) : undefined; }
        if (def.returns) return;
        const now = both(def.ret, t);
        if (now !== def.ret) { def.ret = now; changed = true; }
      };
      // Used as a value, so it could be called from anywhere, with anything.
      const loose = (name) => { for (const d of tops.get(name) || []) if (!open.has(d)) { open.add(d); changed = true; } };
      // What a top level name holds. Only its own file can change it.
      const value = (f, name) => {
        const key = `${f.id} ${name}`;
        if (!values.has(key)) {
          const all = declared(f, name), one = all.length > 0 && all.every((st) => st.s === 'allin');
          const v = one && all.length === 1 ? all[0].v : { hint: null };
          start(v, one ? undefined : null);
          if (one && all.length === 1 && all[0].fixed !== undefined) v.t = all[0].v.fixed || (Number.isInteger(all[0].fixed) && !isDec(all[0].x.e === 'neg' ? all[0].x.a.v : all[0].x.v) ? 'small' : 'decimal');
          values.set(key, v);
        }
        return values.get(key);
      };
      const sources = new Map(); // file -> name -> where it's from
      const from = (name) => {
        if (!sources.has(file)) sources.set(file, new Map());
        const names = sources.get(file);
        if (!names.has(name)) names.set(name, source(name));
        return names.get(name);
      };
      const source = (name) => { // the one file a name is sure to come from
        if (natives.has(name) && !LATE.has(name)) return null;
        const homes = [...(file.own.has(name) || file.aliases.has(name) ? [file] : []), ...others(file).filter((f) => f.launched.has(name))];
        return homes.length === 1 && !homes[0].aliases.has(name) ? homes[0] : null;
      };
      const outside = (x, f, name) => { // reading a top level name
        const v = value(f, name), all = declared(f, name);
        if (all.length === 1 && all[0].s === 'allin' && !v.hint && all[0].fixed === undefined) {
          all[0].home = f;
          if (v.t) x.global = all[0]; else delete x.global;
        }
        return v.t;
      };

      const math = (op, a, b, strict) => {
        if (a === undefined || b === undefined) return undefined;
        if (op === '/') return 'decimal'; // or an error, whatever a and b are
        if (strict) return 'small';
        if (op === '//') return a === 'small' && b === 'small' ? 'small' : 'int'; // the same
        if (BITS.has(op)) return a === 'decimal' || b === 'decimal' || !whole(a) || !whole(b) ? null : op === '>>' && a === 'small' ? 'small' : 'int';
        // Minus and the rest only work on numbers, so one decimal is enough to know.
        if (a === 'decimal' || b === 'decimal') return op !== '+' || number(a) && number(b) ? 'decimal' : null;
        if (!whole(a) || !whole(b)) return null;
        return op === '%' && a === 'small' && b === 'small' ? 'small' : 'int';
      };
      function look(x, sc, called) {
        const t = lookAt(x, sc, called);
        x.t = t;
        return t;
      }
      function lookAt(x, sc, called) {
        switch (x.e) {
          case 'lit': return typeof x.v === 'boolean' ? 'bool' : isDec(x.v) ? 'decimal' : typeof x.v === 'number' ? 'small' : typeof x.v === 'bigint' ? 'int' : null;
          case 'name': {
            const v = find(sc, x.name);
            if (v) return start(v, null).t;
            if (!called) {
              loose(x.name);
              const m = file.aliases.get(x.name);
              if (m) m.launched.forEach(loose);
            }
            const f = from(x.name);
            return f ? outside(x, f, x.name) : null;
          }
          case 'bin': {
            const a = look(x.a, sc), b = look(x.b, sc);
            return MATHS.has(x.op) ? math(x.op, a, b, x.strict) : 'bool';
          }
          case 'and': case 'or': look(x.a, sc); look(x.b, sc); return 'bool';
          case 'not': look(x.a, sc); return 'bool';
          case 'neg': { const t = look(x.a, sc); return t === undefined || number(t) ? t : null; }
          case 'index': {
            const m = x.a.e === 'name' && !find(sc, x.a.name) && x.i.e === 'lit' && file.aliases.get(x.a.name);
            if (m && m.launched.has(x.i.v)) {
              x.a.t = null;
              look(x.i, sc);
              if (!called) loose(x.i.v);
              return outside(x, m, x.i.v);
            }
            const a = look(x.a, sc);
            look(x.i, sc);
            if (a === undefined) return undefined;
            if (a === 'decimals') return 'decimal';
            if (a === 'wholes' || a === 'bytes') return 'small';
            return a && a.fields && x.i.e === 'lit' && a.hints ? plain(known(a.hints[a.fields.indexOf(x.i.v)] || null)) : null;
          }
          case 'list': x.xs.forEach((y) => look(y, sc)); return null;
          case 'bag': x.kvs.forEach((kv) => kv.forEach((y) => look(y, sc))); return null;
          case 'jb': body(x.def, sc, true); return null;
          case 'call': {
            const ts = x.args.map((y) => look(y, sc)), n = x.f.name, [a, b] = ts;
            look(x.f, sc, Boolean(x.direct));
            if (x.native) {
              if (['len', 'coinflip', 'ord', 'rgb'].includes(n)) return 'small';
              if (n === 'wholes' || n === 'decimals' || n === 'bytes') return n;
              if (['sqrt', 'sin', 'cos', 'exp', 'log', 'atan2', 'random', 'red', 'green', 'blue'].includes(n)) return 'decimal';
              if (n === 'floor' || n === 'round') return a === undefined || a === 'small' ? a : 'int';
              if (n === 'abs') return a === undefined || number(a) ? a : null;
              if (n === 'min' || n === 'max') return a === undefined || b === undefined ? undefined : number(a) && number(b) ? both(a, b) : null;
              return null;
            }
            if (x.direct) {
              const { def } = x.direct;
              ts.forEach((t, i) => put(def.vars[i], t));
              answer(def, undefined);
              return def.ret === 'rekt' ? null : def.ret;
            }
            const st = meaning(x.f, sc);
            return st && st.s === 'mint' ? typeOfMint(st.def) : null;
          }
        }
        return null;
      }

      // Does this sort of code always end in a cashout?
      const ends = (stmts) => {
        const st = stmts[stmts.length - 1];
        return Boolean(st) && (st.s === 'cashout' || st.s === 'ape' && ends(st.yes) && ends(st.no) || st.s === 'degen' && ends(st.body) && ends(st.rescue));
      };
      function body(def, sc, loosely) {
        const was = here;
        here = def;
        def.gives = false;
        def.params.forEach((name, i) => {
          const v = def.vars[i];
          if (loosely || def.mint || def.shader || open.has(def)) put(v, null);
          if (def.defaults[i]) put(v, look(def.defaults[i], sc));
          sc = { name, v: start(v), next: sc };
        });
        answer(def, undefined);
        code(def.body, sc, false);
        if (!def.mint && !ends(def.body)) answer(def, def.gives ? null : 'rekt');
        here = was;
      }
      function code(stmts, sc, top) {
        const declare = (name, v) => { sc = { name, v, next: sc }; };
        for (const st of stmts) {
          switch (st.s) {
            case 'expr': case 'shill': look(st.x, sc); break;
            case 'cashout': {
              const t = st.x ? look(st.x, sc) : 'rekt';
              if (st.x && here) here.gives = true;
              if (here) answer(here, t);
              break;
            }
            case 'dyor': look(st.cond, sc); if (st.msg) look(st.msg, sc); break;
            case 'allin': {
              const t = look(st.x, sc);
              if (top) st.v = value(file, st.name);
              if (st.fixed === undefined || !top) put(st.v, t);
              if (!top) declare(st.name, st.v);
              break;
            }
            case 'ape': look(st.cond, sc); code(st.yes, sc, false); code(st.no, sc, false); break;
            case 'hodl': look(st.cond, sc); code(st.body, sc, false); break;
            case 'airdrop': {
              const t = look(st.xs, sc);
              put(st.v, t === undefined ? undefined : whole(t) || t === 'wholes' || t === 'bytes' ? 'small' : t === 'decimals' ? 'decimal' : null);
              code(st.body, { name: st.name, v: st.v, next: sc }, false);
              break;
            }
            case 'degen':
              code(st.body, sc, false);
              code(st.rescue, { name: st.name, v: start({ hint: null }, null), next: sc }, false);
              break;
            case 'def': case 'mint':
              if (!top) declare(st.def.name, start({ hint: null }, null));
              body(st.def, sc, !top);
              break;
            case 'rotate': {
              const { target, op, x } = st, t = look(x, sc);
              if (target.e === 'index') { look(target.a, sc); look(target.i, sc); break; }
              st.v = find(sc, target.name) || (file.own.has(target.name) ? value(file, target.name) : start({ hint: null }, null));
              start(st.v);
              st.t = op ? math(op, st.v.t, t, st.strict) : t;
              put(st.v, st.t);
            }
          }
        }
      }
      // Types only get vaguer, so this settles. Whatever still has nothing then is code
      // that's never reached, which could be anything.
      for (let more = true; more;) {
        do {
          changed = false;
          for (file of files) code(file.ast, null, true);
        } while (changed);
        more = false;
        for (const v of seen) if (v.t === undefined) { v.t = null; more = true; }
        for (const d of answers) if (d.ret === undefined) { d.ret = null; more = true; }
      }
    }
  }

  // ", did you mean 'x'?" if a known name is a small typo away.
  // With close, it has to be that near, and equally near ones are all named, up to three.
  function suggest(name, known, close = null) {
    let best = [], least = close === null ? Math.min(3, name.length) : close;
    for (const k of known) {
      if (Math.abs(k.length - name.length) >= least + (best.length && close !== null ? 1 : 0)) continue;
      let row = [...k, ''].map((_, i) => i);
      for (let i = 0; i < name.length; i++) {
        const next = [i + 1];
        for (let j = 0; j < k.length; j++) next.push(Math.min(row[j] + (name[i] === k[j] ? 0 : 1), row[j + 1] + 1, next[j] + 1));
        row = next;
      }
      if (row[k.length] < least) { least = row[k.length]; best = [k]; }
      else if (close !== null && best.length && best.length < 3 && row[k.length] === least && !best.includes(k)) best.push(k);
    }
    return best.length ? `, did you mean ${best.map((k) => `'${k}'`).join(', ').replace(/, (?=[^,]*$)/, ' or ')}?` : '';
  }

  // ---- values: number|bigint, string, boolean, null, Array, Map, Coin, Module, { def, env } or { native } ----

  // How numbers are stored. Whole numbers and decimals never mix by accident, so
  // 7 / 2 is 3 and 7.0 / 2 is 3.5:
  //   whole      a plain number, or a BigInt once it's too big to be exact
  //   decimal    a plain number if it has a fraction, like 2.5. Otherwise it would
  //              look whole, so 2.0 is a Dec
  // Most decimals have a fraction, which keeps maths on plain numbers.
  class Dec {
    constructor(v) { this.v = v; }
    valueOf() { return this.v; }
  }
  const decimal = (v) => (Number.isInteger(v) ? new Dec(v) : v);
  const isDec = (v) => v instanceof Dec || (typeof v === 'number' && !Number.isInteger(v));
  // Packed lists: Int32Array for wholes, Float64Array for decimals, Uint8Array for bytes.
  const isPacked = (v) => v instanceof Int32Array || v instanceof Float64Array || v instanceof Uint8Array;
  const unpack = (v, i) => (v instanceof Float64Array ? decimal(v[i]) : v[i]);
  // Number helpers for compiled code.
  const SAFE = Number.MAX_SAFE_INTEGER;
  const whole1 = (n) => Math.floor(n) === n;
  // Picks the right form for the answer n of a and b, all plain numbers.
  // Wholes only make wholes, so a fraction anywhere means n is a decimal.
  const settle = (n, a, b) => (!whole1(n) || (whole1(a) && whole1(b)) ? n : new Dec(n));
  // For when a or b is a Dec: the number inside, or NaN if it isn't a small number.
  const inside = (v) => (typeof v === 'number' ? v : v instanceof Dec ? v.v : NaN);
  const eitherDec = (a, b) => a instanceof Dec || b instanceof Dec;
  const cmp = (a, b) => eitherDec(a, b) && inside(a) === inside(a) && inside(b) === inside(b);
  const made = (n) => (whole1(n) ? new Dec(n) : n);
  // ---- bits ----
  //
  // A whole number is as many bits as it needs, with a negative one's going on forever as
  // ones. JavaScript's own & and | only take 32 of them, so a bigger number is done in two
  // halves, and one past SAFE as a BigInt.
  const HALF = 4294967296;
  const TWOS = Array.from({ length: 257 }, (_, i) => 2 ** i);
  // Each gives the answer, or undefined if it isn't that simple. Written out one by one, because
  // browsers make a shared one slow.
  const BIT = {
    '&': (a, b) => {
      if (typeof a !== 'number' || typeof b !== 'number') return undefined;
      if ((a | 0) === a && (b | 0) === b) return a & b;
      if (!whole1(a) || !whole1(b)) return undefined;
      const n = (Math.floor(a / HALF) & Math.floor(b / HALF)) * HALF + ((a & b) >>> 0);
      return n >= -SAFE ? n : undefined;
    },
    '|': (a, b) => {
      if (typeof a !== 'number' || typeof b !== 'number') return undefined;
      if ((a | 0) === a && (b | 0) === b) return a | b;
      if (!whole1(a) || !whole1(b)) return undefined;
      const n = (Math.floor(a / HALF) | Math.floor(b / HALF)) * HALF + ((a | b) >>> 0);
      return n >= -SAFE ? n : undefined;
    },
    '^': (a, b) => {
      if (typeof a !== 'number' || typeof b !== 'number') return undefined;
      if ((a | 0) === a && (b | 0) === b) return a ^ b;
      if (!whole1(a) || !whole1(b)) return undefined;
      const n = (Math.floor(a / HALF) ^ Math.floor(b / HALF)) * HALF + ((a ^ b) >>> 0);
      return n >= -SAFE ? n : undefined;
    },
    '<<': (a, b) => { if (typeof a !== 'number' || typeof b !== 'number' || !whole1(a) || !(b >= 0 && b <= 53) || !whole1(b)) return undefined; const n = a * TWOS[b]; return n <= SAFE && n >= -SAFE ? n : undefined; },
    '>>': (a, b) => (typeof a !== 'number' || typeof b !== 'number' ? undefined : (a | 0) === a && (b & 31) === b ? a >> b : whole1(a) && b >= 0 && b <= 256 && whole1(b) ? Math.floor(a / TWOS[b]) : undefined),
  };
  const { '&': band, '|': bor, '^': bxor, '<<': shl, '>>': shr } = BIT;
  const bitsOf = (op, x, y) => { const a = BigInt(x), b = BigInt(y); return op === '&' ? a & b : op === '|' ? a | b : op === '^' ? a ^ b : op === '<<' ? a << b : a >> b; };

  // ---- the same answers everywhere ----
  //
  // + - * / and sqrt give exactly the same answer on every device, but browsers
  // each have their own sin and cos. These only use the first kind. The method and
  // its numbers are from fdlibm, which comes with this notice:
  //
  //   Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
  //   Developed at SunPro, a Sun Microsystems, Inc. business.
  //   Permission to use, copy, modify, and distribute this
  //   software is freely granted, provided that this notice
  //   is preserved.
  // 2 / pi, 24 bits at a time. There's enough of it for the biggest number there is.
  const PARTS = [10680707, 7228996, 1387004, 2578385, 16069853, 12639074, 9804092, 4427841, 16666979,
    11263675, 12935607, 2387514, 4345298, 14681673, 3074569, 13734428, 16653803, 1880361,
    10960616, 8533493, 3062596, 8710556, 7349940, 6258241, 3772886, 3769171, 3798172,
    8675211, 12450088, 3874808, 9961438, 366607, 15675153, 9132554, 7151469, 3571407,
    2607881, 12013382, 4155038, 6285869, 7677882, 13102053, 15825725, 473591, 9065106,
    15363067, 6271263, 9264392, 5636912, 4652155, 7056368, 13614112, 10155062, 1944035];
  const LOT = 16777216, BIT24 = 1 / LOT;
  // The same as turn below, for numbers over a million. x times 2 / pi is worked out like by
  // hand, in columns of 24 bits, so nothing gets rounded. Whole turns don't matter, so the
  // columns that only hold those are left out.
  const spins = (x) => {
    let z = Math.abs(x), at = 0;
    while (z >= LOT) { z *= BIT24; at++; }
    const a = Math.floor(z), b = Math.floor(z = (z - a) * LOT), c = Math.floor(z = (z - b) * LOT), d = (z - c) * LOT;
    const column = (s) => (s >= 0 ? a * PARTS[s] : 0) + (s >= 1 ? b * PARTS[s - 1] : 0) + (s >= 2 ? c * PARTS[s - 2] : 0) + (s >= 3 ? d * PARTS[s - 3] : 0);
    let over = 0, left = 0, scale = BIT24 ** 7;
    const parts = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 6; i >= 0; i--) {
      const n = column(at + i) + over;
      over = Math.floor(n * BIT24);
      parts[i] = (n - over * LOT) * scale;
      scale *= LOT;
    }
    let n = (column(at - 1) + over) % 4;
    if (parts[0] >= 0.5) { n++; parts[0] -= 1; }
    // What's left of a quarter turn, as hi + lo, and that times pi / 2.
    for (let i = 6; i >= 0; i--) left += parts[i];
    const hi = left;
    let lo = parts[0] - hi;
    for (let i = 1; i < 7; i++) lo += parts[i];
    const p = hi * 1.5707963267948966, s = hi * 134217729, h = s - (s - hi), l = hi - h;
    const q = ((h * 1.5707963407039642 - p) + h * -1.3909067675399456e-08 + l * 1.5707963407039642) + l * -1.3909067675399456e-08;
    const r = q + hi * 6.123233995736766e-17 + lo * 1.5707963267948966, y = p + r, y1 = r - (y - p);
    return x < 0 ? [-n & 3, -y, -y1] : [n & 3, y, y1];
  };
  const turn = (x) => { // x as a number of quarter turns, plus what's left as y0 + y1
    if (x > 1e6 || x < -1e6) return spins(x);
    const n = Math.floor(x * 0.6366197723675814 + 0.5);
    const a = x - n * 1.5707963267341256, b = n * 6.077100506303966e-11, r = a - b;
    const w = n * 2.0222662487959506e-21 - ((a - r) - b), y0 = r - w;
    return [n & 3, y0, (r - y0) - w];
  };
  const sine = (x, y) => {
    const z = x * x, v = z * x;
    const r = 8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)));
    return x - ((z * (0.5 * y - v * r) - y) + v * 1.66666666666666324348e-1);
  };
  const cosine = (x, y) => {
    const z = x * x, h = 0.5 * z, w = 1 - h;
    const r = z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11)))));
    return w + (((1 - w) - h) + (z * r - x * y));
  };
  const wave = (shift) => (x) => {
    const [n, a, b] = turn(x), k = (n + shift) & 3, s = k & 1 ? cosine(a, b) : sine(a, b);
    return k & 2 ? -s : s;
  };
  const sin = wave(0), cos = wave(1);

  // 2 to the power of n, exactly, by doubling.
  const twos = (n) => { let r = 1, by = n < 0 ? 0.5 : 2; for (n = Math.abs(n); n > 0; n--) r *= by; return r; };
  const exp = (x) => {
    if (x > 709.782712893384) return Infinity;
    if (x < -745.1332191019411) return 0;
    const n = Math.floor(x * 1.44269504088896338700 + 0.5);
    const hi = x - n * 6.93147180369123816490e-1, lo = n * 1.90821492927058770002e-10, r = hi - lo, t = r * r;
    const c = r - t * (1.66666666666666019037e-1 + t * (-2.77777777770155933842e-3 + t * (6.61375632143793436117e-5 + t * (-1.65339022054652515390e-6 + t * 4.13813679705723846039e-8))));
    const y = 1 - ((lo - (r * c) / (2 - c)) - hi);
    return n > 1000 ? y * twos(1000) * twos(n - 1000) : n < -1000 ? y * twos(-1000) * twos(n + 1000) : y * twos(n);
  };
  const log = (x) => {
    if (x <= 0) return NaN;
    let n = 0;
    for (; x >= 18446744073709551616; n += 64) x /= 18446744073709551616;
    for (; x < 1 / 18446744073709551616; n -= 64) x *= 18446744073709551616;
    for (; x >= 1.4142135623730951; n++) x /= 2;
    for (; x < 0.7071067811865476; n--) x *= 2;
    const f = x - 1, s = f / (2 + f), z = s * s, w = z * z, h = 0.5 * f * f;
    const r = w * (3.999999999940941908e-1 + w * (2.222219843214978396e-1 + w * 1.531383769920937332e-1)) +
      z * (6.666666666666735130e-1 + w * (2.857142874366239149e-1 + w * (1.818357216161805012e-1 + w * 1.479819860511658591e-1)));
    return n * 6.93147180369123816490e-1 - ((h - (s * (h + r) + n * 1.90821492927058770002e-10)) - f);
  };
  const ARC = [3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1, 9.09088713343650656196e-2,
    -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2, 4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2];
  const arc = (x) => { // for x from 0 up
    let hi = 0, lo = 0;
    if (x >= 2.4375) [x, hi, lo] = [-1 / x, 1.5707963267948966, 6.123233995736766e-17];
    else if (x >= 1.1875) [x, hi, lo] = [(x - 1.5) / (1 + 1.5 * x), 0.982793723247329, 1.3903311031230998e-17];
    else if (x >= 0.6875) [x, hi, lo] = [(x - 1) / (x + 1), 0.7853981633974483, 3.061616997868383e-17];
    else if (x >= 0.4375) [x, hi, lo] = [(2 * x - 1) / (2 + x), 0.4636476090008061, 2.2698777452961687e-17];
    const z = x * x;
    let s = 0;
    for (let i = 10; i >= 0; i--) s = ARC[i] + z * s;
    return hi - ((x * z * s - lo) - x);
  };
  // The direction of (x, y), from -pi to pi. 0 is right.
  const atan2 = (y, x) => {
    if (x === 0 && y === 0) return 0;
    const a = x === 0 ? 1.5707963267948966 : arc(Math.abs(y / x));
    const b = x < 0 ? 3.141592653589793 - (a - 1.2246467991473532e-16) : a;
    return y < 0 ? -b : b;
  };

  // Random numbers from a seed: the same seed gives the same numbers. This is sfc32,
  // by Chris Doty-Humphrey, in the public domain.
  function dice(seed) {
    let n = BigInt.asUintN(64, BigInt(seed)), a = Number(n & 0xffffffffn) | 0, b = Number(n >> 32n) | 0, c = 0x6a62626a, d = 1;
    const next = () => { // 0 to 4294967295
      const t = (((a + b) | 0) + d) | 0;
      d = (d + 1) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      c = (c + t) | 0;
      return t >>> 0;
    };
    for (let i = 0; i < 15; i++) next();
    // 0 to size - 1, all equally likely: throws away the few that would favor some.
    const roll = (size) => {
      const big = size > 4294967296, all = big ? 9007199254740992 : 4294967296, fair = all - (all % size);
      for (;;) {
        const r = big ? (next() >>> 11) * 4294967296 + next() : next();
        if (r < fair) return r % size;
      }
    };
    // Where it's at, to carry on from there somewhere else.
    roll.at = (to) => { if (to) [a, b, c, d] = to; return [a, b, c, d]; };
    return roll;
  }

  // Something minted: its type and its fields. Each field is stored under "$" + name.
  class Coin {
    constructor(type, v) { this.type = type; this.v = v; }
  }
  // What `fork "x" as y` makes. get(name) gives a launched value, or undefined.
  class Module {
    constructor(name, launched, get) { this.name = name; this.launched = launched; this.get = get; }
  }
  function norm(b) {
    return b >= -9007199254740991n && b <= 9007199254740991n ? Number(b) : b;
  }
  const isNum = (v) => typeof v === 'number' || typeof v === 'bigint' || v instanceof Dec;
  const isStr = (v) => typeof v === 'string';
  const isJb = (v) => v !== null && typeof v === 'object' && !(v instanceof Array) && !(v instanceof Map) &&
    !(v instanceof Dec) && !isPacked(v) && !(v instanceof Coin) && !(v instanceof Module);
  const typeOf = (v) =>
    isNum(v) ? 'num' : isStr(v) ? 'str' : typeof v === 'boolean' ? 'bool' : v === null ? 'rekt'
      : v instanceof Array ? 'list' : v instanceof Map ? 'bag' : v instanceof Coin ? v.type.name : v instanceof Module ? 'fork'
        : v instanceof Int32Array ? 'wholes' : v instanceof Float64Array ? 'decimals' : v instanceof Uint8Array ? 'bytes' : 'jb';
  const isPlain = (v) => v === null || isNum(v) || isStr(v) || typeof v === 'boolean';
  const sortedKeys = (m) => [...m.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const size = (s) => { // characters, not UTF-16 units
    let n = s.length;
    for (let i = 0; i < s.length; i++) if ((s.charCodeAt(i) & 0xfc00) === 0xd800) n--;
    return n;
  };

  const unpackValue = (list, x) => (list instanceof Float64Array ? decimal(x) : x);
  function show(v) {
    let budget = 2000;
    const go = (v, nested, d) => {
      if (budget === 0) return '...';
      budget--;
      if (isStr(v)) {
        if (!nested) return v;
        if (v.length > budget) { budget = 0; return '"..."'; }
        budget -= v.length;
        return `"${v}"`;
      }
      if (isDec(v)) {
        const n = Number(v);
        return Number.isInteger(n) && Math.abs(n) < 1e15 ? (n || 0).toFixed(1) : String(Number(n.toPrecision(12)));
      }
      if (isNum(v)) return String(v === 0 ? 0 : v);
      if (v === true) return 'bullish';
      if (v === false) return 'bearish';
      if (v === null) return 'rekt';
      if (v instanceof Module) return `<fork ${v.name}>`;
      if (isJb(v)) return `<jb ${v.def ? v.def.name : v.name}>`;
      const packed = isPacked(v), list = packed || v instanceof Array;
      const coin = v instanceof Coin, name = coin ? v.type.name : '';
      if (d >= 8) return list ? '[...]' : name + '{...}';
      const parts = [];
      for (const x of list ? v : coin ? v.type.fields : sortedKeys(v)) {
        parts.push(list ? go(packed ? unpackValue(v, x) : x, true, d + 1) : `${x}: ${go(coin ? v.v['$' + x] : v.get(x), true, d + 1)}`);
        if (budget === 0) break;
      }
      return list ? `[${parts.join(', ')}]` : `${name}{${parts.join(', ')}}`;
    };
    return go(v, false, 0);
  }

  // ---- interpreter ----

  const NEXT = { f: 'next' }, PAPERHANDS = { f: 'paperhands' }, BTFD = { f: 'btfd' };

  // host: { natives: { name: [arity, fn(args, line, check)] }, modules: { name: source },
  //   prelude: a module to load first, seed, compiler,
  //   minted: called with each new coin and the lines of the calls it was made in, innermost
  //   first. Not with a compiler. }
  function exec(prog, input, liquidity, host = {}) {
    const seed = host.seed ?? Math.floor(Math.random() * 9007199254740992);
    let roll = dice(seed);
    const forked = new Set();
    const out = [], natives = new Map();
    let outSize = 0, steps = 0, depth = 0;
    let lane = null; // for functions that also run as WebAssembly, see wasm.js
    const packedList = (Kind, n) => (lane ? lane.list(Kind, n) : new Kind(n));
    // The calls we're in, outermost first, so errors can show the path.
    const callNames = [], callLines = [];
    let calls = 0;
    const enterCall = (name, line) => {
      if (calls >= MAX.calls) throw new Fault('overleveraged: too much recursion', line);
      callNames[calls] = name;
      callLines[calls++] = line;
    };

    const broke = (line) => { steps = liquidity; throw new Fault('out of liquidity', line, true); };
    const charge = (n, line) => { steps += Math.floor(n); if (steps > liquidity) broke(line); };
    const need = (test, kind) => (v, what, line) => (test(v) ? v : rug(`${what} needs ${kind}, got ${typeOf(v)}`, line));
    const asNum = need(isNum, 'a num'), asText = need(isStr, 'a str');
    const asWhole = (v, what, line) =>
      isDec(asNum(v, what, line)) ? rug(`${what} needs a whole number, got ${show(v)}`, line) : v;
    const mkDec = (v, line) => (Number.isFinite(v) ? decimal(v) : rug('number too bullish', line));
    const asBool = need((v) => typeof v === 'boolean', 'bullish or bearish');
    const asList = need((v) => v instanceof Array, 'a list'), asBag = need((v) => v instanceof Map, 'a bag');
    const asKey = (v, line) => (asText(v, 'bag key', line).length > MAX.key ? rug('bag key too long', line) : v);
    const mkText = (s, line) => (s.length > MAX.text ? rug('string too long', line) : s);
    const mkNum = (b, line) => (b > MAX_NUM || b < -MAX_NUM ? rug('number too bullish', line) : norm(b));
    const position = (v, n, line) => {
      const i = asWhole(v, 'index', line);
      return i < 0 || i >= n ? rug(`index ${i} but there's only ${n}`, line) : Number(i);
    };

    const equal = (a, b, line, deep = 0) => {
      const t = typeOf(a);
      if (t !== typeOf(b)) return false;
      if (t === 'fork') return a === b;
      if (t === 'jb') rug("can't compare a jb with ==, use same(a, b)", line);
      // Lists, bags and minted things are equal if everything in them is.
      if (a !== null && typeof a === 'object' && !(a instanceof Dec)) {
        if (a === b) return true;
        if (deep >= MAX.inside) rug('too many lists inside lists to compare', line);
        const n = a instanceof Coin ? a.type.fields.length : a instanceof Map ? a.size : a.length;
        if (a instanceof Coin ? a.type !== b.type : n !== (a instanceof Map ? b.size : b.length)) return false;
        charge(n, line);
        const both = (x, y) => equal(x, y, line, deep + 1);
        if (a instanceof Coin) return a.type.fields.every((k) => both(a.v['$' + k], b.v['$' + k]));
        if (a instanceof Map) return sortedKeys(a).every((k) => b.has(k) && both(a.get(k), b.get(k)));
        return a.every((x, i) => (isPacked(a) ? x === b[i] : both(x, b[i])));
      }
      if (t === 'num') return a === b || Number(a) === Number(b) && (isDec(a) || isDec(b));
      if (t === 'str' && a.length === b.length) charge(a.length / 8, line);
      return a === b;
    };
    const arith = (op, x, y, line) => {
      if (op === '//') for (const v of [x, y]) if (isDec(v)) rug(`// only divides whole numbers, got ${show(v)}. Use / for decimals`, line);
      if (BITS.has(op)) {
        for (const v of [x, y]) if (isDec(v)) rug(`& | ^ ~ << and >> only work on whole numbers, got ${show(v)}`, line);
        if ((op === '<<' || op === '>>') && !(y >= 0 && y <= 256)) rug(`can only shift by 0 to 256, got ${show(y)}`, line);
        const n = BIT[op](x, y);
        return n === undefined ? mkNum(bitsOf(op, x, y), line) : n;
      }
      if ((op === '/' || op === '//' || op === '%') && y == 0) rug('divided by zero', line);
      if (op === '/' || isDec(x) || isDec(y)) {
        const a = Number(x), b = Number(y);
        return mkDec(op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '%' ? a % b : a / b, line);
      }
      if (typeof x === 'number' && typeof y === 'number') {
        const r = op === '+' ? x + y : op === '-' ? x - y : op === '*' ? x * y : op === '%' ? x % y : (x - (x % y)) / y;
        if (Number.isSafeInteger(r)) return r === 0 ? 0 : r;
      }
      const a = BigInt(x), b = BigInt(y);
      return mkNum(op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '%' ? a % b : a / b, line);
    };
    const binary = (op, a, b, line) => {
      const num = isNum(a) && isNum(b), str = isStr(a) && isStr(b);
      if (op === '==') return equal(a, b, line);
      if (op === '!=') return !equal(a, b, line);
      if (num || str) {
        if (str && '<=>='.includes(op)) charge(a.length / 8, line);
        if (op === '<') return a < b;
        if (op === '<=') return a <= b;
        if (op === '>') return a > b;
        if (op === '>=') return a >= b;
      }
      if (num) return arith(op, a, b, line);
      if (op === '+' && str) return mkText(a + b, line);
      if (op === '+' && isStr(a)) { const y = show(b); charge(y.length / 8, line); return mkText(a + y, line); }
      if (op === '+' && isStr(b)) { const x = show(a); charge(x.length / 8, line); return mkText(x + b, line); }
      return rug(`can't do that with ${typeOf(a)} and ${typeOf(b)}`, line);
    };

    // The same when a hint says the answer stays a whole number that fits.
    const hinted = (op, a, b, line) => within(op === '<<' && b > 53 && b <= 256 && isNum(a) && a != 0 && !isDec(a) && !isDec(b) ? MAX_NUM : binary(op, a, b, line), line);

    const noField = (coin, k, line) => rug(`${coin.type.name} has no '${k}'${suggest(k, coin.type.fields)}`, line);
    const index = (a, i, line) => {
      if (a instanceof Array) return a[position(i, a.length, line)];
      if (isPacked(a)) return unpack(a, position(i, a.length, line));
      if (a instanceof Map) { const k = asKey(i, line); return a.has(k) ? a.get(k) : null; }
      if (a instanceof Coin) { const k = asKey(i, line), v = a.v['$' + k]; return v === undefined ? noField(a, k, line) : v; }
      if (a instanceof Module) {
        const k = asKey(i, line), v = a.launched.has(k) ? a.get(k) : undefined;
        if (v !== undefined) return v;
        return rug(a.launched.has(k) ? `${a.name} hasn't launched '${k}' yet` : `${a.name} didn't launch '${k}'${suggest(k, a.launched)}`, line);
      }
      if (!isStr(a)) rug(isStr(i) ? `can't get '${i.slice(0, 40)}' from a ${typeOf(a)}` : `can't index a ${typeOf(a)}`, line);
      const at = position(i, size(a), line);
      charge(at / 8, line);
      let k = 0;
      for (const c of a) if (k++ === at) return c;
      return null;
    };
    const theirs = (name, owner, line) => rug(`'${name}' belongs to ${owner}, so you can't rotate it`, line);
    // Checks a value against a hint. A whole number becomes a decimal if that's
    // what's wanted. who says what needs it, like "f needs a to be".
    const fit = (v, hint, who, line = callLines[calls - 1]) => {
      if (hint === null) return v;
      if (hint === 'decimal' && isNum(v)) return decimal(Number(v));
      if (hint === 'whole' ? Number.isInteger(v) : hint.fields ? v instanceof Coin && v.type === hint : typeOf(v) === hint) return v;
      const got = hint === 'whole' && isNum(v) ? show(v) : typeOf(v);
      return rug(`${who} ${hint.fields ? `a ${hint.name}` : HINTS[hint]}, got ${got}`, line);
    };
    const within = (v, line) => (typeof v === 'bigint' ? rug('number too bullish for a whole', line) : v);
    const fieldHint = (type, k) => (type.hints ? type.hints[type.fields.indexOf(k)] : null);
    // Checks a value before it goes in a packed list.
    const fits = (list, v, line) => {
      if (list instanceof Float64Array) return Number(asNum(v, 'a decimals list', line));
      if (list instanceof Uint8Array) { const n = asWhole(v, 'a bytes list', line); return n >= 0 && n <= 255 ? Number(n) : rug(`${n} doesn't fit in a bytes list`, line); }
      const n = asWhole(v, 'a wholes list', line);
      return n >= -2147483648 && n <= 2147483647 ? Number(n) : rug(`${n} doesn't fit in a wholes list`, line);
    };
    const put = (a, i, updated, line) => {
      if (a instanceof Array) { const at = position(i, a.length, line); a[at] = updated(a[at]); }
      else if (isPacked(a)) { const at = position(i, a.length, line); a[at] = fits(a, updated(unpack(a, at)), line); }
      else if (a instanceof Map) { const k = asKey(i, line); a.set(k, updated(a.has(k) ? a.get(k) : null)); }
      else if (a instanceof Coin) {
        const k = asKey(i, line), old = a.v['$' + k];
        if (old === undefined) noField(a, k, line);
        a.v['$' + k] = fit(updated(old), fieldHint(a.type, k), `${a.type.name}.${k} needs to be`, line);
      } else if (a instanceof Module) theirs(asKey(i, line), a.name, line);
      else rug(`can't rotate inside a ${typeOf(a)}`, line);
    };
    const neg = (v, line) => {
      asNum(v, 'minus', line);
      return v instanceof Dec ? new Dec(-v.v) : v === 0 ? 0 : -v;
    };
    const say = (v, line) => {
      const t = show(v);
      outSize += t.length + 1;
      if (outSize > MAX.output) rug('shilled too much', line);
      out.push(t);
    };
    const failed = (msg, line) => { throw new Fault('dyor failed' + (msg === undefined ? '' : ': ' + show(msg)), line); };

    // A scope is a chain of { name, v, next } that ends in the file it's in.
    const findLocal = (env, name) => {
      while (env.next !== undefined) {
        if (env.name === name) return env;
        env = env.next;
      }
      return null;
    };
    const fileOf = (env) => {
      while (env.next !== undefined) env = env.next;
      return env;
    };
    // The files a name could come from besides this one, nearest first.
    const others = (file) => (prelude && file !== prelude ? [...file.direct, prelude] : file.direct);
    const lookup = (env, name, line) => {
      const local = findLocal(env, name);
      if (local) return local.v;
      const file = fileOf(env);
      let slot = file.globals.get(name);
      if (slot) return slot.v;
      for (const m of others(file)) if (m.launched.has(name) && (slot = m.globals.get(name))) return slot.v;
      slot = natives.get(name);
      if (!slot || hides(name, file.own.has(name) || others(file).some((m) => m.launched.has(name)))) return rug(`'${name}' was never real`, line);
      return file.rights && hostNames.has(name) && !file.rights.has(name) ? untrusted(file.name, name, line) : slot.v;
    };
    const untrusted = (who, name, line) => rug(`${who} isn't trusted with ${name}`, line);
    // The variable that `rotate name` changes.
    const ownSlot = (env, name, line) => {
      const local = findLocal(env, name);
      if (local) return local;
      const file = fileOf(env), slot = file.globals.get(name);
      if (file.aliases.has(name)) rug(`'${name}' is a fork, so you can't rotate it`, line);
      if (slot) return slot;
      for (const m of others(file)) if (m.launched.has(name) && m.globals.has(name)) theirs(name, m.name, line);
      return rug(`can't rotate '${name}', you never went allin`, line);
    };

    function evaluate(x, env) {
      const line = x.line;
      if (++steps > liquidity) broke(line);
      if (x.e === 'lit') return x.v;
      if (x.e === 'name') return lookup(env, x.name, line);
      if (depth >= MAX.depth) throw new Fault('overleveraged: too much recursion', line);
      depth++;
      const r = compound(x, env, line);
      depth--;
      return r;
    }

    function compound(x, env, line) {
      switch (x.e) {
        case 'bin': { const a = evaluate(x.a, env); const b = evaluate(x.b, env); return x.t === 'whole' ? hinted(x.op, a, b, line) : binary(x.op, a, b, line); }
        case 'call': { const f = evaluate(x.f, env); return call(f, x.args.map((a) => evaluate(a, env)), line); }
        case 'index': {
          const a = evaluate(x.a, env);
          return index(a, evaluate(x.i, env), line);
        }
        case 'and': return asBool(evaluate(x.a, env), 'and', line) && asBool(evaluate(x.b, env), 'and', line);
        case 'or': return asBool(evaluate(x.a, env), 'or', line) || asBool(evaluate(x.b, env), 'or', line);
        case 'not': return !asBool(evaluate(x.a, env), 'not', line);
        case 'neg': return neg(evaluate(x.a, env), line);
        case 'list': return x.xs.map((a) => evaluate(a, env));
        case 'bag': {
          const m = new Map();
          for (const [k, v] of x.kvs) { const key = asKey(evaluate(k, env), line); m.set(key, evaluate(v, env)); }
          return m;
        }
        case 'jb': return makeFunction(x.def, env);
      }
    }

    function call(f, args, line) {
      if (!isJb(f)) rug(`can't call a ${typeOf(f)}`, line);
      const { def } = f, name = def ? def.name : f.name;
      const most = def ? def.params.length : f.arity, least = def ? def.least : f.least;
      if (args.length < least || args.length > most) {
        rug(`${name} takes ${least === most ? most : `${least} to ${most}`} args, got ${args.length}`, line);
      }
      if (!def) return f.run(args, line);
      enterCall(name, line);
      let result;
      if (f.fn) result = args.length === 1 ? f.fn(args[0]) : f.fn(...args);
      else {
        let env = f.env;
        def.params.forEach((p, i) => {
          const v = args[i] !== undefined ? args[i] : evaluate(def.defaults[i], env), hint = def.hints[i];
          env = { name: p, v: fit(v, hint, `${name} needs ${p} to be`), hint, next: env };
        });
        if (def.mint) result = mint(def, env);
        else {
          const r = block(def.body, env, false);
          if (r !== NEXT && r.f !== 'cashout') rug('paperhands/btfd outside a loop', line);
          result = r === NEXT ? fit(null, def.returns, `${name} needs to cashout`, def.line) : fit(r.v, def.returns, `${name} needs to cashout`, r.line);
        }
      }
      calls--;
      return result;
    }
    const mint = (def, env) => {
      const v = {};
      for (const p of def.params) v['$' + p] = findLocal(env, p).v;
      const coin = new Coin(def.type, v);
      if (host.minted) host.minted(coin, callLines.slice(0, calls).reverse());
      return coin;
    };
    const makeFunction = (def, env) => {
      def.least = def.defaults.filter((d) => !d).length;
      return { def, env };
    };

    function block(stmts, env, top) {
      if (depth >= MAX.depth) throw new Fault('overleveraged: too much recursion', stmts.length ? stmts[0].line : 0);
      depth++;
      const declare = (name, v, hint = null) => {
        if (top) env.globals.set(name, { v, hint });
        else env = { name, v, hint, next: env };
      };
      for (const st of stmts) {
        const line = st.line;
        charge(1, line);
        let flow = NEXT;
        switch (st.s) {
          case 'expr': evaluate(st.x, env); break;
          case 'allin': declare(st.name, fit(evaluate(st.x, env), st.v.hint, `${st.name} needs to be`, line), st.v.hint); break;
          case 'rotate': rotate(st, env, line); break;
          case 'shill': say(evaluate(st.x, env), line); break;
          case 'ape': flow = block(asBool(evaluate(st.cond, env), 'ape', line) ? st.yes : st.no, env, false); break;
          case 'hodl':
            while (asBool(evaluate(st.cond, env), 'hodl', line)) {
              const r = block(st.body, env, false);
              if (r === NEXT || r === BTFD) continue;
              if (r !== PAPERHANDS) flow = r;
              break;
            }
            break;
          case 'airdrop': flow = airdrop(st, env, line); break;
          case 'degen': {
            const level = depth, callLevel = calls;
            try { flow = block(st.body, env, false); } catch (e) {
              const err = e instanceof RangeError ? new Fault('overleveraged: too much recursion', line) : e;
              if (!(err instanceof Fault) || err.final) throw err;
              depth = level;
              calls = callLevel;
              flow = block(st.rescue, { name: st.name, v: err.message, next: env }, false);
            }
            break;
          }
          case 'cashout': flow = { f: 'cashout', v: st.x ? evaluate(st.x, env) : null, line }; break;
          case 'dyor':
            if (!asBool(evaluate(st.cond, env), 'dyor', line))
              failed(st.msg ? evaluate(st.msg, env) : undefined, line);
            break;
          case 'def':
          case 'mint': {
            // Bind first, then fill in, so the function can see itself.
            declare(st.def.name, null);
            (top ? env.globals.get(st.def.name) : env).v = makeFunction(st.def, env);
            break;
          }
          case 'fork': {
            const m = env.forks.find((f) => f[0] === st)[1];
            if (!forked.has(m)) {
              forked.add(m);
              enterCall(`fork ${m.name}`, line);
              block(m.ast, m, true);
              calls--;
            }
            if (st.as) declare(st.as, asModule(m, (k) => (m.globals.has(k) ? m.globals.get(k).v : undefined)));
            break;
          }
          case 'paperhands': flow = PAPERHANDS; break;
          case 'btfd': flow = BTFD; break;
        }
        if (flow !== NEXT) { depth--; return flow; }
      }
      depth--;
      return NEXT;
    }

    function rotate({ target, op, x, t }, env, line) {
      if (target.e === 'name') {
        const slot = ownSlot(env, target.name, line);
        const old = slot.v, v = evaluate(x, env);
        const now = !op ? v : t === 'whole' ? hinted(op, old, v, line) : binary(op, old, v, line);
        slot.v = fit(now, slot.hint || null, `${target.name} needs to be`, line);
        return;
      }
      const a = evaluate(target.a, env), i = evaluate(target.i, env), v = evaluate(x, env);
      put(a, i, (old) => (op ? binary(op, old, v, line) : v), line);
    }

    function airdrop({ name, xs, body }, env, line) {
      const v = evaluate(xs, env);
      let last = NEXT;
      const give = (x) => {
        charge(1, line);
        const r = block(body, { name, v: x, next: env }, false);
        if (r === NEXT || r === BTFD) return true;
        if (r !== PAPERHANDS) last = r;
        return false;
      };
      if (isNum(v)) { asWhole(v, 'airdrop', line); for (let i = 0; i < v && give(i); i++); }
      else if (v instanceof Array) { for (let i = 0; i < v.length && give(v[i]); i++); }
      else if (isPacked(v)) { for (let i = 0; i < v.length && give(unpack(v, i)); i++); }
      else if (v instanceof Map) { charge(v.size, line); for (const k of sortedKeys(v)) if (!give(k)) break; }
      else if (v instanceof Coin) { for (const k of v.type.fields) if (!give(k)) break; }
      else if (isStr(v)) { for (const c of v) if (!give(c)) break; }
      else rug(`can't airdrop to a ${typeOf(v)}`, line);
      return last;
    }

    // ---- builtins ----

    const native = (name, arity, run, least = arity) => natives.set(name, { v: { name, arity, run, least } });
    native('input', 0, () => input);
    native('cycles', 0, () => steps);
    native('type', 1, ([v]) => typeOf(v));
    native('str', 1, ([v], l) => { const s = show(v); charge(s.length / 8, l); return s; });
    native('num', 1, ([v], l) => {
      if (isNum(v)) return v;
      const s = asText(v, 'num', l);
      if (/^[+-]?[0-9]+\.[0-9]+$/.test(s)) return mkDec(Number(s), l);
      return s.length <= 78 && /^[+-]?[0-9]+$/.test(s) ? mkNum(BigInt(s.replace('+', '')), l) : null;
    });
    native('len', 1, ([v], l) =>
      isStr(v) ? size(v) : v instanceof Array || isPacked(v) ? v.length : v instanceof Map ? v.size
        : rug(`len needs a str, list or bag, got ${typeOf(v)}`, l));
    native('push', 2, ([xs, v], l) => { asList(xs, 'push', l).push(v); return xs; });
    native('pop', 1, ([xs], l) => (asList(xs, 'pop', l).length ? xs.pop() : null));
    native('chars', 1, ([s], l) => { charge(asText(s, 'chars', l).length, l); return [...s]; });
    native('join', 2, ([xs, sep], l) => {
      asList(xs, 'join', l); asText(sep, 'join', l);
      charge(xs.length, l);
      let s = '';
      xs.forEach((x, i) => {
        const t = show(x);
        charge(t.length / 8, l);
        s = mkText(s + (i ? sep : '') + t, l);
      });
      return s;
    });
    native('slice', 3, ([v, from, to], l) => {
      asWhole(from, 'slice', l); asWhole(to, 'slice', l);
      const cut = (xs, cost) => {
        const clamp = (n) => (n < 0 ? 0 : n > xs.length ? xs.length : Number(n));
        const lo = clamp(from), hi = clamp(to);
        charge(cost(lo, hi), l);
        return lo < hi ? xs.slice(lo, hi) : xs.slice(0, 0);
      };
      if (v instanceof Array || isPacked(v)) return cut(v, (lo, hi) => Math.max(0, hi - lo));
      if (isStr(v)) return cut([...v], (_, hi) => hi).join('');
      return rug(`slice needs a str or list, got ${typeOf(v)}`, l);
    });
    native('upper', 1, ([s], l) => { charge(asText(s, 'upper', l).length / 8, l); return s.toUpperCase(); });
    native('lower', 1, ([s], l) => { charge(asText(s, 'lower', l).length / 8, l); return s.toLowerCase(); });
    native('split', 2, ([s, sep], l) => {
      asText(s, 'split', l);
      if (asText(sep, 'split', l) === '') rug('split needs a separator', l);
      charge((s.length * (sep.length + 1)) / 2, l);
      return s.split(sep);
    });
    native('find', 2, ([s, sub], l) => {
      if (s instanceof Array) {
        charge(s.length, l);
        const at = s.findIndex((x) => typeOf(x) === typeOf(sub) && equal(x, sub, l));
        return at < 0 ? null : at;
      }
      asText(s, 'find', l);
      if (asText(sub, 'find', l) === '') return 0;
      charge((s.length * (sub.length + 1)) / 2, l);
      const i = s.indexOf(sub);
      return i < 0 ? null : size(s.slice(0, i));
    });
    native('ord', 1, ([s], l) => (asText(s, 'ord', l) === '' ? null : s.codePointAt(0)));
    native('chr', 1, ([n], l) => {
      asWhole(n, 'chr', l);
      return n < 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff) ? rug('no such character', l) : String.fromCodePoint(Number(n));
    });
    native('bag', 0, () => new Map());
    native('has', 2, ([m, k], l) => (m instanceof Coin ? m.type.fields.includes(asKey(k, l)) : asBag(m, 'has', l).has(asKey(k, l))));
    // The very same list, bag, coin or function. For anything else it's ==.
    native('same', 2, ([a, b], l) => a === b || (typeOf(a) === typeOf(b) && isPlain(a) && equal(a, b, l)));
    native('dump', 2, ([m, k], l) => { asBag(m, 'dump', l).delete(asKey(k, l)); return m; });
    native('keys', 1, ([m], l) => { if (m instanceof Coin) return [...m.type.fields]; charge(asBag(m, 'keys', l).size, l); return sortedKeys(m); });

    // New lists in order, smallest first. Equal ones stay as they were.
    const ordered = (xs, keys, name, l) => {
      const t = keys.length ? typeOf(keys[0]) : 'num';
      if (t !== 'num' && t !== 'str') rug(`${name} needs nums or strs, got ${t}`, l);
      const odd = keys.find((k) => typeOf(k) !== t);
      if (odd !== undefined) rug(`${name} can't mix ${t} and ${typeOf(odd)}`, l);
      charge(xs.length * Math.ceil(Math.log2(xs.length + 1)), l);
      if (t === 'str') charge(keys.reduce((n, k) => n + k.length, 0) / 8, l);
      const order = keys.map((_, i) => i).sort((i, j) => (keys[i] < keys[j] ? -1 : keys[i] > keys[j] ? 1 : i - j));
      return order.map((i) => xs[i]);
    };
    native('sort', 1, ([xs], l) => {
      if (isPacked(xs)) { charge(xs.length * Math.ceil(Math.log2(xs.length + 1)), l); return xs.slice().sort(); }
      return ordered(asList(xs, 'sort', l), xs, 'sort', l);
    });
    native('sort_by', 2, ([xs, f], l) => {
      const now = [...asList(xs, 'sort_by', l)];
      if (!isJb(f)) rug(`sort_by needs a jb, got ${typeOf(f)}`, l);
      return ordered(now, now.map((x) => call(f, [x], l)), 'sort_by', l);
    });
    // New lists: every item put through f, or only the ones f says bullish to.
    const each = (name, use) => native(name, 2, ([xs, f], l) => {
      const now = isPacked(xs) ? Array.from(xs, (_, i) => unpack(xs, i)) : [...asList(xs, name, l)], out = [];
      if (!isJb(f)) rug(`${name} needs a jb, got ${typeOf(f)}`, l);
      charge(now.length, l);
      for (const x of now) use(out, x, call(f, [x], l), l);
      return out;
    });
    each('map', (out, x, r) => out.push(r));
    each('filter', (out, x, r, l) => { if (typeof r !== 'boolean') rug(`filter needs bullish or bearish, got ${typeOf(r)}`, l); if (r) out.push(x); });
    native('reverse', 1, ([xs], l) => {
      if (!isPacked(xs)) asList(xs, 'reverse', l);
      charge(xs.length, l);
      return xs.slice().reverse();
    });
    // Copies everything inside too. What was shared, or went in a circle, still does.
    native('copy', 1, ([v], l) => {
      const made = new Map();
      const go = (x, deep) => {
        if (x === null || typeof x !== 'object' || !(x instanceof Array || x instanceof Map || x instanceof Coin || isPacked(x))) return x;
        if (made.has(x)) return made.get(x);
        if (deep >= MAX.inside) rug('too many lists inside lists to copy', l);
        charge(x instanceof Coin ? x.type.fields.length : x instanceof Map ? x.size : x.length, l);
        if (isPacked(x)) { const to = packedList(x.constructor, x.length); to.set(x); made.set(x, to); return to; }
        const to = x instanceof Array ? [] : x instanceof Map ? new Map() : new Coin(x.type, {});
        made.set(x, to);
        if (x instanceof Array) for (const y of x) to.push(go(y, deep + 1));
        else if (x instanceof Map) for (const [k, y] of x) to.set(k, go(y, deep + 1));
        else for (const k of x.type.fields) to.v['$' + k] = go(x.v['$' + k], deep + 1);
        return to;
      };
      return go(v, 0);
    });
    // Text with a set number of digits after the point: fixed(3.14159, 2) is "3.14".
    native('fixed', 2, ([v, places], l) => {
      asNum(v, 'fixed', l);
      if (asWhole(places, 'fixed', l) < 0 || places > 20) rug('fixed needs 0 to 20 places', l);
      const s = isDec(v) ? Number(v).toFixed(Number(places)) : String(v) + (places > 0 ? '.' + '0'.repeat(Number(places)) : '');
      return /^-[0.]+$/.test(s) ? s.slice(1) : s;
    });

    const math = (name, f) => native(name, 1, ([v], l) => {
      const r = f(Number(asNum(v, name, l)));
      return Number.isNaN(r) ? rug(`no ${name} for ${show(v)}`, l) : mkDec(r, l);
    });
    math('sin', sin);
    math('cos', cos);
    math('sqrt', Math.sqrt);
    math('exp', exp);
    math('log', log);
    native('atan2', 2, ([y, x], l) => mkDec(atan2(Number(asNum(y, 'atan2', l)), Number(asNum(x, 'atan2', l))), l));
    const whole = (name, f) => native(name, 1, ([v], l) =>
{
      if (!isDec(asNum(v, name, l))) return v;
      const n = f(Number(v));
      return Number.isSafeInteger(n) ? n || 0 : norm(BigInt(n));
    });
    whole('floor', Math.floor);
    whole('round', Math.round);
    native('abs', 1, ([v], l) => (asNum(v, 'abs', l) instanceof Dec ? new Dec(Math.abs(v.v)) : v < 0 ? -v : v));
    // -0.0 is below 0.0 here, though they count as equal.
    native('min', 2, ([a, b], l) => (asNum(a, 'min', l) <= asNum(b, 'min', l) ? (a instanceof Dec && b instanceof Dec ? new Dec(Math.min(a.v, b.v)) : a) : b));
    native('max', 2, ([a, b], l) => (asNum(a, 'max', l) >= asNum(b, 'max', l) ? (a instanceof Dec && b instanceof Dec ? new Dec(Math.max(a.v, b.v)) : a) : b));
    // Or of everything in one list.
    const numbers = (name, v, l) => {
      if (!(v instanceof Array) && !isPacked(v)) rug(`${name} needs a list, got ${typeOf(v)}`, l);
      charge(v.length, l);
      return v;
    };
    for (const name of ['min', 'max']) {
      const two = natives.get(name).v.run;
      native(name, 2, (args, l) => {
        if (args.length === 2) return two(args, l);
        const xs = numbers(name, args[0], l);
        if (!xs.length) rug(`${name} needs something in the list`, l);
        let best = asNum(unpackValue(xs, xs[0]), name, l);
        for (let i = 1; i < xs.length; i++) best = two([best, unpackValue(xs, xs[i])], l);
        return best;
      }, 1);
    }
    native('sum', 1, ([v], l) => {
      const xs = numbers('sum', v, l);
      let total = v instanceof Float64Array ? new Dec(0) : 0;
      for (let i = 0; i < xs.length; i++) total = binary('+', total, asNum(unpackValue(xs, xs[i]), 'sum', l), l);
      return total;
    });
    native('all', 1, ([v], l) => { for (const x of numbers('all', v, l)) if (!asBool(x, 'all', l)) return false; return true; });
    native('any', 1, ([v], l) => { for (const x of numbers('any', v, l)) if (asBool(x, 'any', l)) return true; return false; });
    // Packed lists: a fixed length, numbers only. From a length, or from a list.
    const packed = (name, Kind) => native(name, 1, ([v], l) => {
      if (isNum(v)) {
        const n = asWhole(v, name, l);
        if (n < 0 || n > MAX.packed) rug(`${name} needs a length from 0 to ${MAX.packed}`, l);
        charge(Number(n) / 8, l);
        return packedList(Kind, Number(n));
      }
      if (Kind === Uint8Array && isStr(v)) { // text, as UTF-8
        const all = new TextEncoder().encode(v), list = packedList(Kind, all.length);
        charge(all.length, l);
        list.set(all);
        return list;
      }
      if (!(v instanceof Array) && !isPacked(v)) rug(`${name} needs a length${Kind === Uint8Array ? ', a list or a str' : ' or a list'}, got ${typeOf(v)}`, l);
      charge(v.length, l);
      const list = packedList(Kind, v.length);
      for (let i = 0; i < v.length; i++) list[i] = fits(list, isPacked(v) ? unpack(v, i) : v[i], l);
      return list;
    });
    packed('wholes', Int32Array);
    packed('decimals', Float64Array);
    packed('bytes', Uint8Array);
    // A whole number from lo to hi, both included.
    native('coinflip', 2, ([lo, hi], l) => {
      const a = asWhole(lo, 'coinflip', l), b = asWhole(hi, 'coinflip', l);
      if (a > b) rug('coinflip needs the small number first', l);
      if (typeof a === 'bigint' || typeof b === 'bigint' || b - a >= SAFE) rug("coinflip can't go that far", l);
      return a + roll(b - a + 1);
    });
    // A decimal from lo up to, but not including, hi.
    native('random', 2, ([lo, hi], l) => {
      const a = Number(asNum(lo, 'random', l)), b = Number(asNum(hi, 'random', l));
      if (a > b) rug('random needs the small number first', l);
      return mkDec(a + (b - a) * (roll(9007199254740992) / 9007199254740992), l);
    });
    // From here on, coinflip and random give the same numbers for the same seed.
    native('seed', 1, ([n], l) => { roll = dice(asWhole(n, 'seed', l)); return null; });
    // A color is a whole number, 0xRRGGBB. These use 0.0 to 1.0 for each part.
    native('rgb', 3, (parts, l) => parts.reduce((n, p) => n * 256 + Math.round(Math.max(0, Math.min(Number(asNum(p, 'rgb', l)), 1)) * 255), 0));
    ['red', 'green', 'blue'].forEach((name, i) => native(name, 1, ([c], l) =>
      decimal((Math.floor(Number(asWhole(c, name, l)) / 256 ** (2 - i)) % 256) / 255)));
    const shaderOf = (v, what, l) => (isJb(v) && v.def && v.def.shader ? linked.shaders[v.def.shader - 1] : rug(`${what} needs a shader, got ${typeOf(v)}`, l));
    const check = { rug, call: (f, args, l) => call(f, args, l), shader: shaderOf, num: (v, what, l) => Number(asNum(v, what, l)), text: asText, list: asList, bag: asBag, show, suggest, dec: decimal,
      lines: () => callLines.slice(0, calls).reverse(), // of the calls we're in, innermost first
     
      jb: (v, what, l) => (isJb(v) ? v : rug(`${what} needs a jb, got ${typeOf(v)}`, l)) };
    const hostNames = new Set(Object.keys(host.natives || {}));
    for (const [name, [arity, f]] of Object.entries(host.natives || {})) native(name, arity, (args, l) => f(args, l, check));

    // ---- what compiled code calls ----

    function func(name, params, least, fn) { return { def: { name, params, least }, n: params.length, least, fn }; }
    function enter(f, n, line) { // true if f is a compiled function that takes n arguments
      if (f === null || typeof f !== 'object' || f.fn === undefined || n > f.n || n < f.least) return false;
      enterCall(f.def.name, line);
      return true;
    }
    const modules = new Map();
    const asModule = (m, get) => {
      if (!modules.has(m)) modules.set(m, new Module(m.name, m.launched, get));
      return modules.get(m);
    };
    const R = {
      Dec, Coin, func, call, key: asKey,
      N: Object.fromEntries([...natives].map(([k, slot]) => [k, slot.v])),
      add(a, b, l) {
        if (typeof a === 'number' && typeof b === 'number') {
          const n = a + b;
          if ((a | 0) === a && (b | 0) === b) return n;
          if (n <= SAFE && n >= -SAFE) return settle(n, a, b);
        }
        if (eitherDec(a, b)) { const n = inside(a) + inside(b); if (n - n === 0) return made(n); }
        return binary('+', a, b, l);
      },
      sub(a, b, l) {
        if (typeof a === 'number' && typeof b === 'number') {
          const n = a - b;
          if ((a | 0) === a && (b | 0) === b) return n;
          if (n <= SAFE && n >= -SAFE) return settle(n, a, b);
        }
        if (eitherDec(a, b)) { const n = inside(a) - inside(b); if (n - n === 0) return made(n); }
        return binary('-', a, b, l);
      },
      mul(a, b, l) {
        if (typeof a === 'number' && typeof b === 'number') {
          const n = a * b;
          if ((a | 0) === a && (b | 0) === b && n <= SAFE && n >= -SAFE) return n || 0;
          if (n <= SAFE && n >= -SAFE) return n === 0 && whole1(a) && whole1(b) ? 0 : settle(n, a, b);
        }
        if (eitherDec(a, b)) { const n = inside(a) * inside(b); if (n - n === 0) return made(n); }
        return binary('*', a, b, l);
      },
      div(a, b, l) {
        if (typeof a === 'number' && typeof b === 'number') { const n = a / b; if (n - n === 0) return made(n); }
        if (eitherDec(a, b)) { const y = inside(b), n = inside(a) / y; if (y !== 0 && n - n === 0) return made(n); }
        return binary('/', a, b, l);
      },
      idiv(a, b, l) {
        if (typeof a === 'number' && typeof b === 'number' && b !== 0 && whole1(a) && whole1(b)) return Math.trunc(a / b) || 0;
        return binary('//', a, b, l);
      },
      mod(a, b, l) {
        if (typeof a === 'number' && typeof b === 'number' && b !== 0 && whole1(a) && whole1(b)) return a % b || 0;
        return binary('%', a, b, l);
      },
      band(a, b, l) { const n = band(a, b); return n === undefined ? binary('&', a, b, l) : n; },
      bor(a, b, l) { const n = bor(a, b); return n === undefined ? binary('|', a, b, l) : n; },
      bxor(a, b, l) { const n = bxor(a, b); return n === undefined ? binary('^', a, b, l) : n; },
      shl(a, b, l) { const n = shl(a, b); return n === undefined ? binary('<<', a, b, l) : n; },
      shr(a, b, l) { const n = shr(a, b); return n === undefined ? binary('>>', a, b, l) : n; },
      within,
      shlWhole(a, b, l) { const n = shl(a, b); return n === undefined ? hinted('<<', a, b, l) : n; },
      eq: (a, b, l) => (typeof a === 'number' && typeof b === 'number' ? a === b : typeof a === 'string' && typeof b === 'string' && a.length < 8 ? a === b : equal(a, b, l)),
      ne: (a, b, l) => (typeof a === 'number' && typeof b === 'number' ? a !== b : typeof a === 'string' && typeof b === 'string' && a.length < 8 ? a !== b : !equal(a, b, l)),
      lt: (a, b, l) => (typeof a === 'number' && typeof b === 'number' ? a < b : cmp(a, b) ? inside(a) < inside(b) : binary('<', a, b, l)),
      le: (a, b, l) => (typeof a === 'number' && typeof b === 'number' ? a <= b : cmp(a, b) ? inside(a) <= inside(b) : binary('<=', a, b, l)),
      gt: (a, b, l) => (typeof a === 'number' && typeof b === 'number' ? a > b : cmp(a, b) ? inside(a) > inside(b) : binary('>', a, b, l)),
      ge: (a, b, l) => (typeof a === 'number' && typeof b === 'number' ? a >= b : cmp(a, b) ? inside(a) >= inside(b) : binary('>=', a, b, l)),
      // Comparing with n, a number of known type out of its box. dec: it's a decimal.
      eqn: (a, n, dec, l) => (typeof a === 'number' ? a === n : a instanceof Dec ? a.v === n : equal(a, dec ? made(n) : n, l)),
      nen: (a, n, dec, l) => (typeof a === 'number' ? a !== n : a instanceof Dec ? a.v !== n : !equal(a, dec ? made(n) : n, l)),
      ltn: (a, n, dec, l) => (typeof a === 'number' ? a < n : a instanceof Dec ? a.v < n : binary('<', a, dec ? made(n) : n, l)),
      len: (a, n, dec, l) => (typeof a === 'number' ? a <= n : a instanceof Dec ? a.v <= n : binary('<=', a, dec ? made(n) : n, l)),
      gtn: (a, n, dec, l) => (typeof a === 'number' ? a > n : a instanceof Dec ? a.v > n : binary('>', a, dec ? made(n) : n, l)),
      gen: (a, n, dec, l) => (typeof a === 'number' ? a >= n : a instanceof Dec ? a.v >= n : binary('>=', a, dec ? made(n) : n, l)),
      // Can v go in a field with this hint just as it is? If not, set and setop sort it out.
      holds: (h, v) => h === null || (typeof v === 'number' ? h === (whole1(v) ? 'whole' : 'decimal') || h === 'num'
        : v instanceof Dec ? h === 'decimal' || h === 'num'
          : v instanceof Coin ? v.type === h : typeof v === 'string' ? h === 'str' : typeof v === 'boolean' && h === 'bool'),
      yes: (v, what, l) => v === true || (v !== false && asBool(v, what, l)),
      neg,
      get(a, i, l) {
        if (typeof i === 'number') {
          // A fraction finds nothing here and gets its error from index.
          if (a instanceof Array) { const v = a[i]; if (v !== undefined) return v; }
          else if (a instanceof Int32Array || a instanceof Uint8Array) { const v = a[i]; if (v !== undefined) return v; }
          else if (a instanceof Float64Array) { const v = a[i]; if (v !== undefined) return made(v); }
        }
        if (a instanceof Map && typeof i === 'string') { const v = a.get(i); if (v !== undefined) return v; }
        return index(a, i, l);
      },
      set(a, i, v, l) {
        if (typeof i === 'number' && a !== null && a[i] !== undefined) {
          if (a instanceof Array) { a[i] = v; return; }
          if (a instanceof Int32Array && typeof v === 'number' && (v | 0) === v) { a[i] = v; return; }
          if (a instanceof Uint8Array && typeof v === 'number' && (v & 255) === v) { a[i] = v; return; }
          if (a instanceof Float64Array) { const n = inside(v); if (n === n) { a[i] = n; return; } }
        }
        put(a, i, () => v, l);
      },
      // For code whose types are known. raw takes a decimal out of its box.
      lane: null, home: null, made, fit, SAFE, sin, cos, enterCall,
      leaveCall() { calls--; },
      asShader: (f, n) => { f.def.shader = n; return f; },
      from: (f, n, cells) => { f.from = linked.labels[n]; f.cells = cells; return f; }, // only when it's hot
      raw: (v) => (typeof v === 'number' ? v : v.v),
      asDecimal: (v, who, l) => (typeof v === 'number' ? v : Number(fit(v, 'decimal', who, l))),
      asWhole: (v, who, l) => (typeof v === 'number' && whole1(v) ? v : fit(v, 'whole', who, l)),
      divide(a, b, l) { const n = a / b; return n - n === 0 ? n : Number(arith('/', made(a), made(b), l)); },
      divideWhole: (a, b, l) => (b === 0 ? rug('divided by zero', l) : Math.trunc(a / b) + 0),
      modulo: (a, b, l) => (b === 0 ? rug('divided by zero', l) : a % b + 0),
      remainder: (a, b, l) => (b === 0 ? rug('divided by zero', l) : a % b), // for decimals, where -0.0 isn't 0.0
      toobig: (l) => rug('number too bullish', l),
      toowhole: (l) => rug('number too bullish for a whole', l),
      setop: (a, i, v, op, l) => put(a, i, (old) => op(old, v, l), l),
      items(v, line) {
        if (v instanceof Array || isPacked(v)) return v;
        if (isNum(v)) return Number(asWhole(v, 'airdrop', line));
        if (v instanceof Map) { charge(v.size, line); return sortedKeys(v); }
        if (v instanceof Coin) return v.type.fields;
        return isStr(v) ? [...v] : rug(`can't airdrop to a ${typeOf(v)}`, line);
      },
      at: (xs, i) => (xs instanceof Float64Array ? decimal(xs[i]) : xs[i]),
      tick(n, line) { steps += n; if (steps > liquidity) broke(line); },
      say,
      cash(v) { if (v !== null) out.push(`sold at ${show(v)}. then it pumped.`); },
      dyor: failed,
      stray(line) { throw new Fault('rugged: paperhands/btfd outside a loop', line); },
      miss: (name, line) => rug(`'${name}' was never real`, line),
      notin: (name, line) => rug(`can't rotate '${name}', you never went allin`, line),
      theirs, untrusted,
      isfork: (name, line) => rug(`'${name}' is a fork, so you can't rotate it`, line),
      fork(id, line, body) { // runs a module the first time it's forked
        const m = linked.files[id];
        if (forked.has(m)) return;
        forked.add(m);
        enterCall(`fork ${m.name}`, line);
        body();
        calls--;
      },
      module: (id, get) => asModule(linked.files[id], get),
      depth: () => calls,
      caught(e, level, line) {
        const err = e instanceof RangeError ? new Fault('overleveraged: too much recursion', line) : e;
        if (!(err instanceof Fault) || err.final) throw err;
        calls = level;
        return err.message;
      },
      call0(f, l) { if (!enter(f, 0, l)) return call(f, [], l); const r = f.fn(); calls--; return r; },
      call1(f, a, l) { if (!enter(f, 1, l)) return call(f, [a], l); const r = f.fn(a); calls--; return r; },
      call2(f, a, b, l) { if (!enter(f, 2, l)) return call(f, [a, b], l); const r = f.fn(a, b); calls--; return r; },
      call3(f, a, b, c, l) { if (!enter(f, 3, l)) return call(f, [a, b, c], l); const r = f.fn(a, b, c); calls--; return r; },
      call4(f, a, b, c, d, l) { if (!enter(f, 4, l)) return call(f, [a, b, c, d], l); const r = f.fn(a, b, c, d); calls--; return r; },
      call5(f, a, b, c, d, e, l) { if (!enter(f, 5, l)) return call(f, [a, b, c, d, e], l); const r = f.fn(a, b, c, d, e); calls--; return r; },
    };
    // Starts up the WebAssembly half of a program and adds what compiled code needs to use it.
    function openLane({ bytes, sites, why, SLOT, room }) {
      const arena = room();
      if (!arena) return;
      const { talk, calls: inside } = arena;
      try {
        const maths = { sin, cos, exp, log, atan2, rem: (a, b) => a % b };
        R.lane = new WebAssembly.Instance(new WebAssembly.Module(bytes), { e: { memory: arena.memory, ...maths } }).exports;
      } catch { return; } // some pages don't allow it
      lane = arena;
      const says = {
        [why.WHOLE]: () => 'number too bullish for a whole', [why.BIG]: () => 'number too bullish', [why.ZERO]: () => 'divided by zero',
        [why.INDEX]: (a, b) => `index ${a} but there's only ${b}`, [why.FIT]: (a, b, name) => `${a} doesn't fit in a ${name} list`, [why.SHIFT]: (a) => `can only shift by 0 to 256, got ${a}`,
        [why.LENGTH]: (a, b, name) => `${name} needs a length from 0 to ${MAX.packed}`,
        [why.REKT]: (a, b, [name, hint]) => `${name} needs to cashout ${HINTS[hint]}, got rekt`,
        [why.NOFOR]: (a, b, [name, t]) => `no ${name} for ${show(t === 'i' ? a : decimal(a))}`,
      };
      Object.assign(R, {
        home: arena.buffer, back: arena.back,
        before() { talk[SLOT.steps] = steps; talk[SLOT.limit] = liquidity; talk[SLOT.depth] = calls; talk[SLOT.heap] = arena.top; talk[SLOT.end] = arena.end; talk[SLOT.site] = -1; arena.used++; },
        after() { steps = talk[SLOT.steps]; },
        // It stopped, but only a guess at the types says why. Comes back to try the usual way.
        redo(e) { if (!(e instanceof WebAssembly.RuntimeError) || talk[SLOT.site] < 0) throw e; },
        // It stopped. Gives the error it stopped with, or comes back if it only ran out of room.
        stopped(e) {
          const site = talk[SLOT.site];
          if (!(e instanceof WebAssembly.RuntimeError) || site < 0) throw e;
          const [code, line, more] = sites[site];
          if (code === why.NOROOM) return;
          steps = talk[SLOT.steps];
          for (const to = talk[SLOT.depth]; calls < to; calls++) [, callLines[calls], callNames[calls]] = sites[inside[calls]];
          if (code === why.BROKE) broke(line);
          if (code === why.DEEP) throw new Fault('overleveraged: too much recursion', line);
          rug(says[code](talk[SLOT.a], talk[SLOT.b], more), line);
        },
      });
    }
    // Runs f, turning a fault into { error, line }.
    const guard = (f) => {
      try { f(); return { error: null, line: null, trail: [] }; } catch (e) {
        if (!(e instanceof RangeError) && !(e instanceof Fault)) throw e;
        const trail = [];
        for (let i = calls - 1; i >= 0; i--) if (callLines[i] !== null) trail.push({ name: callNames[i], line: callLines[i] });
        if (e instanceof RangeError) return { error: 'overleveraged: too much recursion', line: null, trail };
        // A fault inside a module also names the line of yours that led to it.
        const site = typeof e.line === 'string' && trail.find((t) => typeof t.line === 'number');
        return site ? { error: e.message.replace(/\)$/, `, from your line ${site.line})`), line: site.line, trail } : { error: e.message, line: e.line, trail };
      }
    };
    let error = null, line = null, trail = [], linked = null, prelude = null, warnings = [];
    ({ error, line, trail } = guard(() => {
      linked = link(prog, host.modules || {}, hostNames, host.prelude);
      ({ prelude } = linked);
      const arity = new Map([...natives].map(([k, slot]) => [k, slot.v.arity]));
      if (host.hot) linked.labels = host.hot.label(linked.files);
      linked.shaders = shaders.check(linked, { rug, suggest });
      warnings = spell(linked, arity);
      infer(linked, arity, hostNames, Boolean(host.compiler && !host.compiler.ready));
      if (host.compiler) {
        const js = host.compiler.toJS(linked, arity, hostNames, host.fast !== false);
        R.types = linked.types;
        if (linked.fast) openLane(linked.fast);
        host.compiler.build(js)(R)();
        return;
      }
      for (const f of linked.files) f.globals = new Map();
      if (prelude) { forked.add(prelude); block(prelude.ast, prelude, true); }
      const r = block(prog, linked.main, true);
      if (r === PAPERHANDS || r === BTFD) throw new Fault('rugged: paperhands/btfd outside a loop');
      if (r.f === 'cashout' && r.v !== null) out.push(`sold at ${show(r.v)}. then it pumped.`);
    }));
    // Calls a jbbj function again later, with a fresh step budget each time.
    const callAgain = (f, args) => {
      steps = depth = calls = outSize = out.length = 0;
      const r = guard(() => call(f, args, null));
      return { output: out.join('\n'), steps, ...r };
    };
    // For hot.js, which moves everything in one program over to another.
    const cellOf = (info, at) => {
      const plain = Boolean(R.makers && info && info.t === 'decimal');
      return { info, get v() { return at.v; }, set v(x) { at.v = x; }, out: (x) => (plain ? decimal(x) : x), in: (x) => (plain ? Number(x) : x) };
    };
    const insides = () => {
      const { labels } = linked;
      const live = () => linked.files.flatMap((f) => (f.globals ? [...f.globals].map(([name, slot]) => ({ file: f, name, get: () => slot.v, set: (v) => { slot.v = v; } })) : []));
      const me = {
        labels, Coin, Dec, Module, fit, decimal, typeOf, packed: packedList,
        slots: () => (R.slots ? R.slots.map(([id, name, get, set]) => ({ file: linked.files[id], name, get, set })) : live()).filter((s) => s.get() !== undefined),
        // Variables a function remembers from where it was made. v: what the variable holds,
        // which for a known decimal is a plain number. out and in turn that into a value and back.
        cell: (l, name) => cellOf(l.info[name] || null, { v: undefined }),
        cells(f) {
          const l = f.from || f.def.at, had = {};
          const at = f.cells ? f.cells() : null;
          for (const k of l.captures) had[k] = cellOf(l.info[k] || null, at ? { get v() { return at[k][0](); }, set v(x) { at[k][1](x); } } : findLocal(f.env, k));
          return had;
        },
        recall(f) { const c = me.cells(f); return Object.fromEntries(Object.keys(c).map((k) => [k, c[k].out(c[k].v)])); },
        // A function that isn't at the top level, with the variables it needs.
        make(l, cells) {
          if (R.makers) return R.makers[l.n](cells);
          let env = l.home;
          for (const name in cells) { const c = cells[name]; env = { name, hint: c.info ? c.info.hint : null, next: env, get v() { return c.v; }, set v(x) { c.v = x; } }; }
          return makeFunction(l.def, env);
        },
        native: (name) => (natives.has(name) ? natives.get(name).v : null),
        least: (type) => labels.find((l) => l.def.type === type).def.defaults.filter((d) => !d).length,
        // Something minted with these fields. undefined: whatever it is when nobody says.
        mint(type, values) {
          const l = labels.find((x) => x.def.type === type), slot = me.slots().find((s) => s.file === l.home && s.name === l.name);
          return call(l.top && slot ? slot.get() : me.make(l, {}), values, null);
        },
        attempt(f, mine) {
          steps = depth = calls = 0;
          let own = null;
          const r = guard(() => { try { f(); } catch (e) { if (!(e instanceof mine)) throw e; own = e; } });
          if (own) throw own;
          return r;
        },
        dice: (next) => { if (next) roll = next; return roll; },
      };
      return me;
    };
    // The same, with random numbers of its own, so the program's carry on as if nothing happened.
    const callAside = (f, args, n) => {
      const was = roll;
      roll = dice(n);
      try { return callAgain(f, args); } finally { roll = was; }
    };
    return { output: out.join('\n'), error, line, trail, steps, seed, warnings, callAgain, callAside, ...(host.hot && linked && linked.labels ? { inner: insides() } : {}) };
  }

  function start(src, { input = '', liquidity = 1000000, ...host } = {}) {
    if (src.length > MAX.source) return { output: '', error: 'bad tokenomics: whitepaper too long', line: null, trail: [], steps: 0, warnings: [] };
    let prog;
    try { prog = parse(lex(src)); } catch (e) {
      if (!(e instanceof Fault)) throw e;
      return { output: '', error: e.message, line: e.line, trail: [], steps: 0, warnings: [] };
    }
    return exec(prog, input, liquidity, host);
  }
  const run = (src, input = '', liquidity = 1000000) => {
    const { callAgain, callAside, trail, warnings, ...r } = start(src, { input, liquidity });
    return r;
  };

  // The path to an error, one line a call, innermost first.
  const showTrail = (trail) => {
    const lines = trail.slice(0, MAX.trail).map((t) => `  in ${t.name}, called on line ${t.line}`);
    if (trail.length > MAX.trail) lines.push(`  and ${trail.length - MAX.trail} more`);
    return lines.join('\n');
  };

  // Warnings as text, one line each.
  const warned = (all) => all.map((w) => `careful: ${w.message} (line ${w.line})`);

  const api = { run, start, showTrail, warned, decimal, KEYWORDS, ELSEWHERE, LATE, parse: (src) => parse(lex(src)) };
  if (typeof module !== 'undefined') module.exports = api;
  else root.jbbj = api;
})(typeof self !== 'undefined' ? self : this);
