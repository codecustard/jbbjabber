// JBBJabber shaders: checks them, and turns them into GLSL for the graphics card.
// A shader is also a normal function, so the same code runs on the processor.
//
// Every value has one type here: 'decimal', 'whole', 'bool' or 'color'. That's
// stricter than the rest of jbbj, because a graphics card can't change its mind.
(function (root) {
  const GL = { decimal: 'float', whole: 'int', bool: 'bool', color: 'vec3' };
  const CALLED = { decimal: 'a decimal', whole: 'a whole number', bool: 'bullish or bearish', color: 'a color' };
  const isNumber = (t) => t === 'whole' || t === 'decimal';
  const NOT_HERE = { shill: 'shill', hodl: 'hodl, only airdrop with a fixed count', degen: 'degen', dyor: 'dyor', mint: 'mint', def: 'another jb inside it', expr: 'a line that does nothing' };
  const LOOPS = 1000;

  const HELPERS = `float rem(float a, float b) { return a - b * trunc(a / b); }
int rem(int a, int b) { return a - b * (a / b); }`;

  // linked: the files, from the linker in jbbj.js. Returns one entry a shader:
  // { name, params: [types], returns: type, under: does it read the screen, glsl() }.
  // Also writes the types it finds back into the tree as hints, so that the
  // processor's version follows the same rules.
  function check(linked, { rug, suggest }) {
    const done = new Map(), busy = [], list = [];
    let ids = 0;
    const homes = (file, name) => [
      ...(file.own.has(name) ? [file] : []),
      ...[...file.direct, ...(linked.prelude && file !== linked.prelude ? [linked.prelude] : [])].filter((f) => f.launched.has(name)),
    ];
    const statement = (f, name) => f.ast.find((st) => (st.s === 'allin' ? st.name : st.def && st.def.name) === name);
    const hint = (t) => ({ of: null, name: t });

    function shader(def, file, line) {
      if (done.has(def)) return done.get(def);
      if (busy.includes(def)) rug(`a shader can't call itself, and ${def.name} does`, line);
      busy.push(def);
      const uses = new Set();
      let returns = null, under = false;
      const loops = [];

      const float = (v) => (v.t === 'decimal' ? v.js : `float(${v.js})`);
      const as = (v, t) => (t === 'decimal' ? float(v) : v.js);
      const want = (v, t, what, l) => (v.t === t || (t === 'decimal' && v.t === 'whole') ? as(v, t) : rug(`${what} needs ${CALLED[t]}, got ${CALLED[v.t]}`, l));

      function expr(x, sc) {
        const l = x.line;
        switch (x.e) {
          case 'lit':
            if (typeof x.v === 'boolean') return { t: 'bool', js: String(x.v) };
            if (typeof x.v === 'string') rug("a shader can't use text", l);
            if (x.v === null) rug("a shader can't use rekt", l);
            if (typeof x.v === 'bigint' || (Number.isInteger(x.v) && Math.abs(x.v) > 2147483647)) rug(`${x.v} is too big for a shader`, l);
            if (Number.isInteger(x.v)) return { t: 'whole', js: String(x.v) };
            { const n = Number(x.v), s = String(n); return { t: 'decimal', js: /[.e]/.test(s) ? s : `${s}.0` }; }
          case 'name': {
            for (let s = sc; s; s = s.next) if (s.name === x.name) return { t: s.t, js: s.js };
            if (!homes(file, x.name).length) rug(`'${x.name}' was never real`, l);
            const st = statement(homes(file, x.name)[0], x.name);
            return rug(st.s === 'allin' ? `a shader can't see '${x.name}', so pass it in` : `a shader can only call '${x.name}', not use it as a value`, l);
          }
          case 'bin': {
            const a = expr(x.a, sc), b = expr(x.b, sc), numbers = isNumber(a.t) && isNumber(b.t);
            if ((x.op === '==' || x.op === '!=') && a.t === 'bool' && b.t === 'bool') return { t: 'bool', js: `(${a.js} ${x.op} ${b.js})` };
            if (!numbers) rug(`a shader can't do that with ${CALLED[a.t]} and ${CALLED[b.t]}`, l);
            if (['&', '|', '^', '<<', '>>'].includes(x.op)) rug("a shader can't work on bits", l);
            const wholes = a.t === 'whole' && b.t === 'whole', t = wholes && x.op !== '/' ? 'whole' : 'decimal', p = as(a, t), q = as(b, t);
            if (x.op === '//') return wholes ? { t, js: `(${p} / ${q})` } : rug('// only divides whole numbers. Use / for decimals', l);
            if ('+-*/'.includes(x.op)) return { t, js: `(${p} ${x.op} ${q})` };
            return x.op === '%' ? { t, js: `rem(${p}, ${q})` } : { t: 'bool', js: `(${p} ${x.op} ${q})` };
          }
          case 'and': case 'or': {
            const a = want(expr(x.a, sc), 'bool', x.e, l), b = want(expr(x.b, sc), 'bool', x.e, l);
            return { t: 'bool', js: `(${a} ${x.e === 'and' ? '&&' : '||'} ${b})` };
          }
          case 'not': return { t: 'bool', js: `(!${want(expr(x.a, sc), 'bool', 'not', l)})` };
          case 'neg': {
            const a = expr(x.a, sc);
            return isNumber(a.t) ? { t: a.t, js: `(-${a.js})` } : rug(`minus needs a num, got ${CALLED[a.t]}`, l);
          }
          case 'call': return call(x, sc, l);
          case 'index': return rug("a shader can't use lists, bags, fields or forks with a name", l);
          case 'list': return rug("a shader can't use lists", l);
          case 'bag': return rug("a shader can't use bags", l);
          default: return rug("a shader can't make a jb", l);
        }
      }

      const takes = (name, args, n, l) => (args.length === n ? args : rug(`${name} takes ${n} args, got ${args.length}`, l));
      function call(x, sc, l) {
        if (x.f.e !== 'name') rug('a shader can only call shaders and builtins by name', l);
        const { name } = x.f, args = x.args.map((y) => expr(y, sc));
        for (let s = sc; s; s = s.next) if (s.name === name) rug(`can't call ${CALLED[s.t]}`, l);
        const [home] = homes(file, name);
        if (home) {
          if (home === linked.prelude && name === 'under') {
            under = true;
            const [a, b] = takes(name, args, 2, l).map((v) => want(v, 'decimal', name, l));
            return { t: 'color', js: `texelFetch(screen, clamp(ivec2(floor(vec2(${a}, ${b}))), ivec2(0), size - 1), 0).rgb` };
          }
          const st = statement(home, name);
          if (!st.def || !st.def.shader) rug(`a shader can only call other shaders, and '${name}' isn't one`, l);
          const s = shader(st.def, home, l);
          uses.add(s);
          under = under || s.under;
          takes(name, args, s.params.length, l);
          return { t: s.returns, js: `${s.id}(${args.map((v, i) => want(v, s.params[i], `${name}`, l)).join(', ')})` };
        }
        const one = () => { const [a] = takes(name, args, 1, l); return isNumber(a.t) ? a : rug(`${name} needs a num, got ${CALLED[a.t]}`, l); };
        switch (name) {
          case 'sin': case 'cos': case 'sqrt': case 'exp': case 'log': return { t: 'decimal', js: `${name}(${float(one())})` };
          case 'atan2': {
            const [y, x] = takes(name, args, 2, l).map((v) => want(v, 'decimal', name, l));
            return { t: 'decimal', js: `atan(${y}, ${x})` };
          }
          case 'abs': { const a = one(); return { t: a.t, js: `abs(${a.js})` }; }
          case 'floor': { const a = one(); return a.t === 'whole' ? a : { t: 'whole', js: `int(floor(${a.js}))` }; }
          case 'round': { const a = one(); return a.t === 'whole' ? a : { t: 'whole', js: `int(floor(${a.js} + 0.5))` }; }
          case 'min': case 'max': {
            const [a, b] = takes(name, args, 2, l);
            if (!isNumber(a.t) || !isNumber(b.t)) rug(`${name} needs a num`, l);
            // The processor gives back whichever it picked, so the two have to match.
            if (a.t !== b.t) rug(`in a shader, ${name} needs two decimals or two whole numbers`, l);
            return { t: a.t, js: `${name}(${a.js}, ${b.js})` };
          }
          case 'rgb': return { t: 'color', js: `clamp(vec3(${takes(name, args, 3, l).map((v) => want(v, 'decimal', name, l)).join(', ')}), 0.0, 1.0)` };
          case 'red': case 'green': case 'blue': {
            const [c] = takes(name, args, 1, l);
            return { t: 'decimal', js: `${want(c, 'color', name, l)}.${name[0]}` };
          }
          default: return rug(`a shader can't use '${name}'${suggest(name, ['sin', 'cos', 'sqrt', 'exp', 'log', 'atan2', 'abs', 'floor', 'round', 'min', 'max', 'rgb', 'red', 'green', 'blue'])}`, l);
        }
      }

      const make = (name, t, sc) => ({ name, t, js: `v${++ids}`, next: sc });
      function block(stmts, sc) {
        let out = '';
        for (const st of stmts) {
          const l = st.line;
          switch (st.s) {
            case 'allin': {
              const v = expr(st.x, sc), t = st.hint ? hinted(st.hint) : v.t, js = want(v, t, st.name, l);
              if (t !== 'color') st.hint = hint(t);
              sc = make(st.name, t, sc);
              out += `${GL[t]} ${sc.js} = ${js};\n`;
              break;
            }
            case 'rotate': {
              if (st.target.e !== 'name') rug("a shader can't use lists, bags or fields", l);
              let s = sc;
              while (s && s.name !== st.target.name) s = s.next;
              if (!s) rug(`a shader can only rotate its own variables, and '${st.target.name}' isn't one`, l);
              const v = expr(st.op ? { e: 'bin', op: st.op, a: st.target, b: st.x, line: l } : st.x, sc);
              if (s.t === 'whole' && v.t === 'decimal') rug(`'${s.name}' started as a whole number, so it can't become a decimal. Start it as one, like 0.0`, l);
              out += `${s.js} = ${want(v, s.t, s.name, l)};\n`;
              break;
            }
            case 'ape':
              out += `if (${want(expr(st.cond, sc), 'bool', 'ape', l)}) {\n${block(st.yes, sc)}}`;
              out += st.no.length ? ` else {\n${block(st.no, sc)}}\n` : '\n';
              break;
            case 'airdrop': {
              const n = st.xs.e === 'lit' ? st.xs.v : null;
              if (!Number.isInteger(n) || n > LOOPS) rug(`in a shader, airdrop needs a plain count up to ${LOOPS}, like: airdrop i in 8`, l);
              const i = `i${++ids}`, inner = make(st.name, 'whole', sc);
              loops.push(i);
              out += `for (int ${i} = 0; ${i} < ${n}; ${i}++) {\nint ${inner.js} = ${i};\n${block(st.body, inner)}}\n`;
              loops.pop();
              break;
            }
            case 'paperhands': case 'btfd':
              if (!loops.length) rug('paperhands/btfd outside a loop', l);
              out += st.s === 'btfd' ? 'continue;\n' : 'break;\n';
              break;
            case 'cashout': {
              const v = st.x ? expr(st.x, sc) : rug(`${def.name} needs to cashout something`, l);
              if (returns && returns !== v.t && !(isNumber(returns) && isNumber(v.t))) rug(`${def.name} cashes out ${CALLED[returns]} in one place and ${CALLED[v.t]} here`, l);
              // Whole in one place and decimal in another makes it a decimal.
              returns = !returns || returns === v.t ? v.t : 'decimal';
              answers.push(v);
              out += `return ${'\u0000'}${answers.length - 1}${'\u0000'};\n`;
              break;
            }
            default: rug(`a shader can't use ${NOT_HERE[st.s]}`, l);
          }
        }
        return out;
      }
      const answers = [];
      const hinted = (h) => (!h.of && ['decimal', 'whole', 'bool'].includes(h.name) ? h.name : rug(`a shader only knows decimal, whole and bool, not '${h.name}'`, h.line));
      const ends = (stmts) => {
        const last = stmts[stmts.length - 1];
        return Boolean(last) && (last.s === 'cashout' || (last.s === 'ape' && ends(last.yes) && ends(last.no)));
      };

      if (def.defaults.some(Boolean)) rug(`${def.name} is a shader, so it can't have defaults`, def.line);
      let sc = null;
      const params = def.params.map((p, i) => {
        const t = def.hints[i] ? hinted(def.hints[i]) : 'decimal';
        def.hints[i] = hint(t);
        sc = make(p, t, sc);
        return { t, js: sc.js };
      });
      const body = block(def.body, sc);
      if (!ends(def.body)) rug(`${def.name} can end without a cashout`, def.line);
      if (def.returns) {
        const t = hinted(def.returns);
        if (returns !== t && !(t === 'decimal' && returns === 'whole')) rug(`${def.name} needs to cashout ${CALLED[t]}, got ${CALLED[returns]}`, def.line);
        returns = t;
      }
      if (returns !== 'color') def.returns = hint(returns);
      const id = `f${++ids}`;
      const code = `${GL[returns]} ${id}(${params.map((p) => `${GL[p.t]} ${p.js}`).join(', ')}) {\n${body.replace(/\u0000(\d+)\u0000/g, (_, n) => as(answers[n], returns))}}\n`;
      const info = { id, name: def.name, params: params.map((p) => p.t), returns, under, uses, code };
      // The whole program for one that paints: x, y, then its other inputs as uniforms.
      info.glsl = () => {
        const seen = new Set(), parts = [];
        const add = (s) => { if (seen.has(s)) return; seen.add(s); s.uses.forEach(add); parts.push(s.code); };
        add(info);
        const inputs = info.params.slice(2);
        return `#version 300 es\nprecision highp float;\nprecision highp int;\nuniform highp sampler2D screen;\nuniform ivec2 size;\n` +
          `${inputs.map((t, i) => `uniform ${GL[t]} u${i};\n`).join('')}out vec4 color;\n${HELPERS}\n${parts.join('')}` +
          `void main() {\ncolor = vec4(${id}(${['gl_FragCoord.x - 0.5', 'gl_FragCoord.y - 0.5', ...inputs.map((_, i) => `u${i}`)].join(', ')}), 1.0);\n}\n`;
      };
      busy.pop();
      done.set(def, info);
      list.push(info);
      def.shader = list.length;
      return info;
    }

    for (const file of linked.files) for (const st of file.ast) if (st.s === 'def' && st.def.shader) shader(st.def, file, st.line);
    return list;
  }

  const api = { check };
  if (typeof module !== 'undefined') module.exports = api;
  else root.jbbjShader = api;
})(typeof self !== 'undefined' ? self : this);
