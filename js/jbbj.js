// JBBJabber (jbbj) in JavaScript. A line-by-line port of the Motoko interpreter: same
// syntax, same errors, same step counts. Usage: jbbj.run(source, input, steps)
//
// Ahead of the Motoko version: decimals, a.b, fork, the maths builtins, and
// start(), which keeps a program alive so a host can call it every frame.
// Given a compiler (compile.js), start() runs compiled code and not the tree walker.
(function (root) {
  const KEYWORDS = new Set(
    ('jb bj allin rotate shill cashout airdrop in degen cooked ape fade hodl paperhands btfd dyor ' +
      'and or not bullish bearish rekt fork').split(' ')
  );
  const MAX = { source: 100000, text: 1000000, key: 1000, output: 200000, depth: 1500, calls: 500, nesting: 60 };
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
    while (i < cs.length) {
      const c = cs[i];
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
          add('num', new Dec(Number(cs.slice(s, i).join(''))));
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
        let s = '';
        i++;
        for (;;) {
          if (i >= cs.length || cs[i] === '\n') bad('string never closed');
          const d = cs[i++];
          if (d === '"') break;
          if (d !== '\\') { s += d; continue; }
          if (i >= cs.length) bad('string never closed');
          const e = { n: '\n', t: '\t', '"': '"', '\\': '\\' }[cs[i]];
          if (e === undefined) bad('unknown escape \\' + cs[i]);
          s += e; i++;
        }
        add('str', s);
      } else {
        const two = c + (cs[i + 1] || '');
        if (['==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%='].includes(two)) { add('sym', two); i += 2; continue; }
        if ('([{'.includes(c)) nest.push('paren');
        else if (')]}'.includes(c)) { if (inParen()) nest.pop(); }
        else if (!'+-*/%<>=,:.'.includes(c)) bad(`no idea what '${c}' is`);
        add('sym', c); i++;
      }
    }
    add('nl'); add('eof');
    return out;
  }

  // ---- parser: expressions are { e: kind, line, ... }, statements { s: kind, line, ... } ----

  function parse(toks) {
    let p = 0, depth = 0;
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
      return accept('sym', '-') ? { e: 'neg', a: nested(unary), line: l } : postfix();
    };
    const product = binary(unary, { k: 'sym', v: ['*', '/', '%'] }, bin);
    const sum = binary(product, { k: 'sym', v: ['+', '-'] }, bin);
    const compare = binary(sum, { k: 'sym', v: ['==', '!=', '<', '<=', '>', '>='], once: true }, bin);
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
    const list = (close, item) => {
      const xs = [];
      if (accept('sym', close)) return xs;
      do xs.push(item()); while (accept('sym', ','));
      expect('sym', close);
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

    const def = (name) => {
      expect('sym', '(');
      const params = list(')', ident), body = block();
      expect('kw', 'bj');
      return { name, params, body };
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
      const b = block();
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
        const name = ident();
        expect('sym', '=');
        return { s: 'allin', name, x: expr() };
      }
      if (kw === 'rotate') {
        next();
        const target = postfix();
        let op = null;
        if (cur().k === 'sym' && ['+=', '-=', '*=', '/=', '%='].includes(cur().v)) { op = cur().v[0]; next(); }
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
      if (kw === 'fork') { next(); return { s: 'fork', x: expr() }; }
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

  // ---- values: number|bigint, string, boolean, null, Array, Map, { def, env } or { native } ----

  // Whole numbers only. Plain numbers while they're exact, BigInt past that.
  // Decimals are their own thing, so 7 / 2 is 3 and 7.0 / 2 is 3.5.
  class Dec {
    constructor(v) { this.v = v; }
    valueOf() { return this.v; }
  }
  function norm(b) {
    return b >= -9007199254740991n && b <= 9007199254740991n ? Number(b) : b;
  }
  const isNum = (v) => typeof v === 'number' || typeof v === 'bigint' || v instanceof Dec;
  const isStr = (v) => typeof v === 'string';
  const isJb = (v) => v !== null && typeof v === 'object' && !(v instanceof Array) && !(v instanceof Map) && !(v instanceof Dec);
  const typeOf = (v) =>
    isNum(v) ? 'num' : isStr(v) ? 'str' : typeof v === 'boolean' ? 'bool' : v === null ? 'rekt'
      : v instanceof Array ? 'list' : v instanceof Map ? 'bag' : 'jb';
  const sortedKeys = (m) => [...m.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const size = (s) => { // characters, not UTF-16 units
    let n = s.length;
    for (let i = 0; i < s.length; i++) if ((s.charCodeAt(i) & 0xfc00) === 0xd800) n--;
    return n;
  };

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
      if (v instanceof Dec) return Number.isInteger(v.v) && Math.abs(v.v) < 1e15 ? (v.v || 0).toFixed(1) : String(Number(v.v.toPrecision(12)));
      if (isNum(v)) return String(v === 0 ? 0 : v);
      if (v === true) return 'bullish';
      if (v === false) return 'bearish';
      if (v === null) return 'rekt';
      if (isJb(v)) return `<jb ${v.def ? v.def.name : v.name}>`;
      const list = v instanceof Array;
      if (d >= 8) return list ? '[...]' : '{...}';
      const parts = [];
      for (const x of list ? v : sortedKeys(v)) {
        parts.push(list ? go(x, true, d + 1) : `${x}: ${go(v.get(x), true, d + 1)}`);
        if (budget === 0) break;
      }
      return list ? `[${parts.join(', ')}]` : `{${parts.join(', ')}}`;
    };
    return go(v, false, 0);
  }

  // ---- interpreter ----

  const NEXT = { f: 'next' }, PAPERHANDS = { f: 'paperhands' }, BTFD = { f: 'btfd' };

  // host: { natives: { name: [arity, fn(args, line, check)] }, modules: { name: source },
  //   prelude: a module to load first, random, compiler }
  function exec(prog, input, liquidity, host = {}) {
    const random = host.random || Math.random, forked = new Set();
    let site = null; // the last line of the main program that called something
    const out = [], globals = new Map(), natives = new Map();
    let outSize = 0, steps = 0, depth = 0;

    const broke = (line) => { steps = liquidity; throw new Fault('out of liquidity', line, true); };
    const charge = (n, line) => { steps += Math.floor(n); if (steps > liquidity) broke(line); };
    const need = (test, kind) => (v, what, line) => (test(v) ? v : rug(`${what} needs ${kind}, got ${typeOf(v)}`, line));
    const asNum = need(isNum, 'a num'), asText = need(isStr, 'a str');
    const asWhole = (v, what, line) =>
      asNum(v, what, line) instanceof Dec ? rug(`${what} needs a whole number, got ${show(v)}`, line) : v;
    const mkDec = (v, line) => (Number.isFinite(v) ? new Dec(v) : rug('number too bullish', line));
    const asBool = need((v) => typeof v === 'boolean', 'bullish or bearish');
    const asList = need((v) => v instanceof Array, 'a list'), asBag = need((v) => v instanceof Map, 'a bag');
    const asKey = (v, line) => (asText(v, 'bag key', line).length > MAX.key ? rug('bag key too long', line) : v);
    const mkText = (s, line) => (s.length > MAX.text ? rug('string too long', line) : s);
    const mkNum = (b, line) => (b > MAX_NUM || b < -MAX_NUM ? rug('number too bullish', line) : norm(b));
    const position = (v, n, line) => {
      const i = asWhole(v, 'index', line);
      return i < 0 || i >= n ? rug(`index ${i} but there's only ${n}`, line) : Number(i);
    };

    const equal = (a, b, line) => {
      const t = typeOf(a);
      if (t !== typeOf(b)) return false;
      if (t === 'list' || t === 'bag' || t === 'jb') rug(`can't compare a ${t} with ==`, line);
      if (t === 'num') return a === b || Number(a) === Number(b) && (a instanceof Dec || b instanceof Dec);
      if (t === 'str' && a.length === b.length) charge(a.length / 8, line);
      return a === b;
    };
    const arith = (op, x, y, line) => {
      if ((op === '/' || op === '%') && y == 0) rug('divided by zero', line);
      if (x instanceof Dec || y instanceof Dec) {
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

    const index = (a, i, line) => {
      if (a instanceof Array) return a[position(i, a.length, line)];
      if (a instanceof Map) { const k = asKey(i, line); return a.has(k) ? a.get(k) : null; }
      if (!isStr(a)) rug(`can't index a ${typeOf(a)}`, line);
      const at = position(i, size(a), line);
      charge(at / 8, line);
      let k = 0;
      for (const c of a) if (k++ === at) return c;
      return null;
    };
    const put = (a, i, updated, line) => {
      if (a instanceof Array) { const at = position(i, a.length, line); a[at] = updated(a[at]); }
      else if (a instanceof Map) { const k = asKey(i, line); a.set(k, updated(a.has(k) ? a.get(k) : null)); }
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

    const findLocal = (env, name) => {
      while (env && env.name !== name) env = env.next;
      return env;
    };

    function evaluate(x, env) {
      const line = x.line;
      if (++steps > liquidity) broke(line);
      if (x.e === 'lit') return x.v;
      if (x.e === 'name') {
        const slot = findLocal(env, x.name) || globals.get(x.name) || natives.get(x.name);
        return slot ? slot.v : rug(`'${x.name}' was never real`, line);
      }
      if (depth >= MAX.depth) throw new Fault('overleveraged: too much recursion', line);
      depth++;
      const r = compound(x, env, line);
      depth--;
      return r;
    }

    function compound(x, env, line) {
      switch (x.e) {
        case 'bin': { const a = evaluate(x.a, env); return binary(x.op, a, evaluate(x.b, env), line); }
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
        case 'jb': return { def: x.def, env };
      }
    }

    function call(f, args, line) {
      if (typeof line === 'number') site = line;
      if (!isJb(f)) rug(`can't call a ${typeOf(f)}`, line);
      const name = f.def ? f.def.name : f.name, want = f.def ? f.def.params.length : f.arity;
      if (args.length !== want) rug(`${name} takes ${want} args, got ${args.length}`, line);
      if (!f.def) return f.run(args, line);
      if (f.fn) {
        if (depth >= MAX.calls) throw new Fault('overleveraged: too much recursion', line);
        depth++;
        const r = f.fn(...args);
        depth--;
        return r;
      }
      let env = f.env;
      args.forEach((v, i) => { env = { name: f.def.params[i], v, next: env }; });
      const r = block(f.def.body, env, false);
      if (r.f === 'cashout') return r.v;
      return r === NEXT ? null : rug('paperhands/btfd outside a loop', line);
    }

    function block(stmts, env, top) {
      if (depth >= MAX.depth) throw new Fault('overleveraged: too much recursion', stmts.length ? stmts[0].line : 0);
      depth++;
      const declare = (name, v) => {
        if (top) globals.set(name, { v });
        else env = { name, v, next: env };
      };
      for (const st of stmts) {
        const line = st.line;
        charge(1, line);
        let flow = NEXT;
        switch (st.s) {
          case 'expr': evaluate(st.x, env); break;
          case 'allin': declare(st.name, evaluate(st.x, env)); break;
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
            const level = depth;
            try { flow = block(st.body, env, false); } catch (e) {
              const err = e instanceof RangeError ? new Fault('overleveraged: too much recursion', line) : e;
              if (!(err instanceof Fault) || err.final) throw err;
              depth = level;
              flow = block(st.rescue, { name: st.name, v: err.message, next: env }, false);
            }
            break;
          }
          case 'cashout': flow = { f: 'cashout', v: st.x ? evaluate(st.x, env) : null }; break;
          case 'dyor':
            if (!asBool(evaluate(st.cond, env), 'dyor', line))
              failed(st.msg ? evaluate(st.msg, env) : undefined, line);
            break;
          case 'def': {
            // Bind first, then fill in, so the function can see itself.
            declare(st.def.name, null);
            const slot = top ? globals.get(st.def.name) : env;
            slot.v = { def: st.def, env };
            break;
          }
          case 'fork': {
            const name = asText(evaluate(st.x, env), 'fork', line), code = (host.modules || {})[name];
            if (code === undefined) rug(`nothing called "${name}" to fork`, line);
            if (forked.has(name)) break;
            forked.add(name);
            const toks = lex(code);
            for (const t of toks) t.line = `${t.line} of ${name}`;
            block(parse(toks), null, true);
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

    function rotate({ target, op, x }, env, line) {
      if (target.e === 'name') {
        const slot = findLocal(env, target.name) || globals.get(target.name);
        if (!slot) rug(`can't rotate '${target.name}', you never went allin`, line);
        const old = slot.v, v = evaluate(x, env);
        slot.v = op ? binary(op, old, v, line) : v;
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
      else if (v instanceof Map) { charge(v.size, line); for (const k of sortedKeys(v)) if (!give(k)) break; }
      else if (isStr(v)) { for (const c of v) if (!give(c)) break; }
      else rug(`can't airdrop to a ${typeOf(v)}`, line);
      return last;
    }

    // ---- builtins ----

    const native = (name, arity, run) => natives.set(name, { v: { name, arity, run } });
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
      isStr(v) ? size(v) : v instanceof Array ? v.length : v instanceof Map ? v.size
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
      if (v instanceof Array) return cut(v, (lo, hi) => Math.max(0, hi - lo));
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
    native('has', 2, ([m, k], l) => asBag(m, 'has', l).has(asKey(k, l)));
    native('dump', 2, ([m, k], l) => { asBag(m, 'dump', l).delete(asKey(k, l)); return m; });
    native('keys', 1, ([m], l) => { charge(asBag(m, 'keys', l).size, l); return sortedKeys(m); });

    const math = (name, f) => native(name, 1, ([v], l) => {
      const r = f(Number(asNum(v, name, l)));
      return Number.isNaN(r) ? rug(`no ${name} for ${show(v)}`, l) : mkDec(r, l);
    });
    math('sin', Math.sin);
    math('cos', Math.cos);
    math('sqrt', Math.sqrt);
    const whole = (name, f) => native(name, 1, ([v], l) =>
      asNum(v, name, l) instanceof Dec ? norm(BigInt(f(v.v))) : v);
    whole('floor', Math.floor);
    whole('round', Math.round);
    native('abs', 1, ([v], l) => (asNum(v, 'abs', l) < 0 ? (v instanceof Dec ? new Dec(-v.v) : -v) : v));
    native('min', 2, ([a, b], l) => (asNum(a, 'min', l) <= asNum(b, 'min', l) ? a : b));
    native('max', 2, ([a, b], l) => (asNum(a, 'max', l) >= asNum(b, 'max', l) ? a : b));
    // A whole number from lo to hi, both included.
    native('coinflip', 2, ([lo, hi], l) => {
      const a = Number(asWhole(lo, 'coinflip', l)), b = Number(asWhole(hi, 'coinflip', l));
      return a > b ? rug('coinflip needs the small number first', l) : a + Math.floor(random() * (b - a + 1));
    });
    const check = { rug, num: (v, what, l) => Number(asNum(v, what, l)), text: asText, list: asList, bag: asBag, show, dec: (n) => new Dec(n),
      jb: (v, what, l) => (isJb(v) ? v : rug(`${what} needs a jb, got ${typeOf(v)}`, l)) };
    for (const [name, [arity, f]] of Object.entries(host.natives || {})) native(name, arity, (args, l) => f(args, l, check));

    // ---- what compiled code calls ----

    const SAFE = Number.MAX_SAFE_INTEGER, plain = (n) => n <= SAFE && n >= -SAFE;
    function func(name, params, fn) { return { def: { name, params }, n: params.length, fn }; }
    function enter(f, n, line) { // true if f is a compiled function taking n arguments
      if (f === null || typeof f !== 'object' || f.fn === undefined || f.n !== n) return false;
      if (typeof line === 'number') site = line;
      if (depth >= MAX.calls) throw new Fault('overleveraged: too much recursion', line);
      depth++;
      return true;
    }
    const R = {
      Dec, forked, func, call, key: asKey,
      N: Object.fromEntries([...natives].map(([k, slot]) => [k, slot.v])),
      add(a, b, l) { if (typeof a === 'number' && typeof b === 'number') { const n = a + b; if (plain(n)) return n; } return binary('+', a, b, l); },
      sub(a, b, l) { if (typeof a === 'number' && typeof b === 'number') { const n = a - b; if (plain(n)) return n; } return binary('-', a, b, l); },
      mul(a, b, l) { if (typeof a === 'number' && typeof b === 'number') { const n = a * b; if (plain(n)) return n === 0 ? 0 : n; } return binary('*', a, b, l); },
      div: (a, b, l) => binary('/', a, b, l),
      mod(a, b, l) { if (typeof a === 'number' && typeof b === 'number' && b !== 0) { const n = a % b; return n === 0 ? 0 : n; } return binary('%', a, b, l); },
      eq: (a, b, l) => (typeof a === 'number' && typeof b === 'number' ? a === b : equal(a, b, l)),
      ne: (a, b, l) => (typeof a === 'number' && typeof b === 'number' ? a !== b : !equal(a, b, l)),
      lt: (a, b, l) => (typeof a === 'number' && typeof b === 'number' ? a < b : binary('<', a, b, l)),
      le: (a, b, l) => (typeof a === 'number' && typeof b === 'number' ? a <= b : binary('<=', a, b, l)),
      gt: (a, b, l) => (typeof a === 'number' && typeof b === 'number' ? a > b : binary('>', a, b, l)),
      ge: (a, b, l) => (typeof a === 'number' && typeof b === 'number' ? a >= b : binary('>=', a, b, l)),
      yes: (v, what, l) => v === true || (v !== false && asBool(v, what, l)),
      neg,
      get(a, i, l) {
        if (a instanceof Array && typeof i === 'number' && i >= 0 && i < a.length) return a[i];
        if (a instanceof Map && typeof i === 'string') { const v = a.get(i); if (v !== undefined) return v; }
        return index(a, i, l);
      },
      set(a, i, v, l) {
        if (a instanceof Array && typeof i === 'number' && i >= 0 && i < a.length) a[i] = v;
        else put(a, i, () => v, l);
      },
      setop: (a, i, v, op, l) => put(a, i, (old) => op(old, v, l), l),
      items(v, line) {
        if (v instanceof Array) return v;
        if (isNum(v)) return Number(asWhole(v, 'airdrop', line));
        if (v instanceof Map) { charge(v.size, line); return sortedKeys(v); }
        return isStr(v) ? [...v] : rug(`can't airdrop to a ${typeOf(v)}`, line);
      },
      tick(n, line) { steps += n; if (steps > liquidity) broke(line); },
      say,
      cash(v) { if (v !== null) out.push(`sold at ${show(v)}. then it pumped.`); },
      dyor: failed,
      stray(line) { throw new Fault('rugged: paperhands/btfd outside a loop', line); },
      miss: (name, line) => rug(`'${name}' was never real`, line),
      notin: (name, line) => rug(`can't rotate '${name}', you never went allin`, line),
      nofork: (name, line) => rug(`nothing called "${asText(name, 'fork', line)}" to fork`, line),
      depth: () => depth,
      caught(e, level, line) {
        const err = e instanceof RangeError ? new Fault('overleveraged: too much recursion', line) : e;
        if (!(err instanceof Fault) || err.final) throw err;
        depth = level;
        return err.message;
      },
      call0(f, l) { if (!enter(f, 0, l)) return call(f, [], l); const r = f.fn(); depth--; return r; },
      call1(f, a, l) { if (!enter(f, 1, l)) return call(f, [a], l); const r = f.fn(a); depth--; return r; },
      call2(f, a, b, l) { if (!enter(f, 2, l)) return call(f, [a, b], l); const r = f.fn(a, b); depth--; return r; },
      call3(f, a, b, c, l) { if (!enter(f, 3, l)) return call(f, [a, b, c], l); const r = f.fn(a, b, c); depth--; return r; },
      call4(f, a, b, c, d, l) { if (!enter(f, 4, l)) return call(f, [a, b, c, d], l); const r = f.fn(a, b, c, d); depth--; return r; },
      call5(f, a, b, c, d, e, l) { if (!enter(f, 5, l)) return call(f, [a, b, c, d, e], l); const r = f.fn(a, b, c, d, e); depth--; return r; },
    };
    const load = (name) => {
      const code = (host.modules || {})[name];
      if (code === undefined) return undefined;
      const toks = lex(code);
      for (const t of toks) t.line = `${t.line} of ${name}`;
      return parse(toks);
    };

    // Runs f, turning a fault into { error, line }.
    const guard = (f) => {
      try { f(); return { error: null, line: null }; } catch (e) {
        if (e instanceof RangeError) return { error: 'overleveraged: too much recursion', line: null };
        if (!(e instanceof Fault)) throw e;
        // A fault inside a module also names the line that called into it.
        if (typeof e.line === 'string' && site) return { error: e.message.replace(/\)$/, `, from your line ${site})`), line: site };
        return { error: e.message, line: e.line };
      }
    };
    let error = null, line = null;
    ({ error, line } = guard(() => {
      // The host's own module, loaded before the program.
      if (host.prelude) prog = [{ s: 'fork', x: { e: 'lit', v: host.prelude, line: 1 }, line: 1 }, ...prog];
      if (host.compiler) {
        const arity = new Map([...natives].map(([k, slot]) => [k, slot.v.arity]));
        host.compiler.build(host.compiler.toJS(prog, arity, load))(R)();
        return;
      }
      const r = block(prog, null, true);
      if (r === PAPERHANDS || r === BTFD) throw new Fault('rugged: paperhands/btfd outside a loop');
      if (r.f === 'cashout' && r.v !== null) out.push(`sold at ${show(r.v)}. then it pumped.`);
    }));
    // Calls a jbbj function again later, with a fresh step budget each time.
    const callAgain = (f, args) => {
      steps = depth = outSize = out.length = 0;
      const r = guard(() => call(f, args, null));
      return { output: out.join('\n'), steps, ...r };
    };
    return { output: out.join('\n'), error, line, steps, callAgain };
  }

  function start(src, { input = '', liquidity = 1000000, ...host } = {}) {
    if (src.length > MAX.source) return { output: '', error: 'bad tokenomics: whitepaper too long', line: null, steps: 0 };
    let prog;
    try { prog = parse(lex(src)); } catch (e) {
      if (!(e instanceof Fault)) throw e;
      return { output: '', error: e.message, line: e.line, steps: 0 };
    }
    return exec(prog, input, liquidity, host);
  }
  const run = (src, input = '', liquidity = 1000000) => {
    const { callAgain, ...r } = start(src, { input, liquidity });
    return r;
  };

  const api = { run, start, Dec, KEYWORDS };
  if (typeof module !== 'undefined') module.exports = api;
  else root.jbbj = api;
})(typeof self !== 'undefined' ? self : this);
