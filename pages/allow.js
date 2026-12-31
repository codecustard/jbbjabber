// What a page made with rejabber.jbbj may have on it, and the check that every change goes
// through. It touches no page itself. bridge.js carries out what it lets through on a real
// page, and still.js as a file of HTML. README.md says what another one would need.
(function (root) {
  const TAGS = new Set(['div', 'main', 'section', 'h1', 'h2', 'p', 'span', 'ul', 'li', 'form', 'label', 'input', 'button', 'a']);
  const FONTS = {
    sans: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    serif: '"Iowan Old Style", "Palatino Linotype", Palatino, "Noto Serif", Georgia, serif',
    mono: 'ui-monospace, Menlo, Consolas, "Roboto Mono", monospace',
  };
  const KEYS = new Set(['text', 'decimal', 'numeric', 'email', 'tel', 'url', 'search']);
  const LIMITS = { nodes: 5000, text: 20000 };

  // ---- what each style may be ----
  // Every one gives [property, value] pairs, built here from numbers and fixed words.
  const px = (n) => `${n}px`, rem = (n) => `${n / 16}rem`; // rem, so a visitor's own text size counts
  const number = (low, high, f) => (v, bad) => (typeof v === 'number' && v >= low && v <= high ? f(v) : bad(`a number from ${low} to ${high}`));
  const word = (words, f) => (v, bad) => (Object.hasOwn(words, v) ? f(words[v]) : bad(Object.keys(words).join(', ')));
  const yes = (f) => (v, bad) => (typeof v === 'boolean' ? f(v) : bad('bullish or bearish'));
  const color = (...names) => (v, bad) => (typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? names.map((n) => [n, v]) : bad('a color, like "#ffd60a"'));
  const sides = (v, bad) => {
    const all = Array.isArray(v) ? v : [v];
    if (![1, 2, 4].includes(all.length) || !all.every((n) => typeof n === 'number' && n >= 0 && n <= 400)) return bad('a number from 0 to 400, or a list of 2 or 4');
    return [['padding', all.map(px).join(' ')]];
  };
  const PLACES = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch', between: 'space-between', baseline: 'baseline' };
  const STYLES = {
    color: color('color'), back: color('background-color'), edge_color: color('border-color'),
    size: number(8, 300, (n) => [['font-size', rem(n)]]), weight: number(100, 900, (n) => [['font-weight', String(n)]]),
    line: number(0.7, 3, (n) => [['line-height', String(n)]]), spacing: number(-0.1, 0.5, (n) => [['letter-spacing', `${n}em`]]),
    font: word(FONTS, (f) => [['font-family', f]]), side: word({ left: 'left', center: 'center', right: 'right' }, (s) => [['text-align', s]]),
    pad: sides, gap: number(0, 400, (n) => [['gap', px(n)]]), above: number(0, 400, (n) => [['margin-top', px(n)]]),
    way: word({ row: 'row', column: 'column' }, (w) => [['display', 'flex'], ['flex-direction', w]]),
    across: word(PLACES, (p) => [['align-items', p]]), along: word(PLACES, (p) => [['justify-content', p]]),
    wrap: yes((v) => [['flex-wrap', v ? 'wrap' : 'nowrap']]), grow: number(0, 100, (n) => [['flex', n ? `${n} 1 0` : '0 0 auto']]),
    wide: number(0, 4000, (n) => [['width', '100%'], ['max-width', px(n)]]), center: yes((v) => [['margin-inline', v ? 'auto' : '0']]),
    tall: (v, bad) => (v === 'screen' ? [['min-height', '100vh'], ['min-height', '100svh']] : number(0, 4000, (n) => [['min-height', px(n)]])(v, bad)),
    round: number(0, 999, (n) => [['border-radius', px(n)]]), edge: number(0, 40, (n) => [['border-width', px(n)]]),
    edge_below: number(0, 40, (n) => [['border-bottom-width', px(n)]]), line_below: yes((v) => [['text-decoration-line', v ? 'underline' : 'none']]),
    spaces: yes((v) => [['white-space', v ? 'pre-wrap' : 'normal']]),
    lift: number(0, 3, (n) => [['box-shadow', ['none', '0 1px 2px #0003', '0 6px 18px #0003', '0 18px 50px #0004'][Math.round(n)]]]),
  };
  // Only under a mouse, or only on a narrow screen.
  const WHEN = { hover: (x, set) => `@media (hover:hover){${x}:hover{${set}}}`, phone: (x, set) => `@media (max-width:640px){${x}{${set}}}` };
  // The text of one rule for a class. when: '', 'hover' or 'phone'.
  const ruleFor = (when, name, set) => (when ? WHEN[when](`#page .${name}`, set) : `#page .${name}{${set}}`);

  // ---- what an element may be told ----
  // Each gives what to do: { text }, { value }, { off }, { ticked } or { attributes }, where
  // an attribute that's null goes away.
  const NAME = /^[a-z][a-z0-9_-]{0,40}$/;
  const attribute = (name, v) => ({ attributes: [[name, v]] });
  const SETS = {
    text: (v, c) => ({ text: c.text(v) }),
    value: (v, c) => ({ value: c.text(v) }),
    name: (v, c) => { const s = c.text(v); return NAME.test(s) ? attribute('id', `at-${s}`) : c.bad(`a name needs small letters, digits and dashes, got ${s}`); },
    to: (v, c) => {
      const s = c.text(v);
      if (s[0] === '#' && NAME.test(s.slice(1))) return { attributes: [['href', `#at-${s.slice(1)}`], ['rel', null]] };
      // A browser drops some characters before it reads an address, so none are allowed at all.
      if (!/^(https:\/\/|mailto:)[^\s\u0000-\u0020\u007f-\u00a0\\]+$/i.test(s)) return c.bad(`a link goes to https://, mailto: or #name, not ${s}`);
      return { attributes: [['href', s], ['rel', 'noopener noreferrer']] };
    },
    keys: (v, c) => (KEYS.has(v) ? attribute('inputmode', v) : c.bad(`keys can be ${[...KEYS].join(', ')}`)),
    limit: (v, c) => (Number.isInteger(v) && v > 0 && v <= LIMITS.text ? attribute('maxlength', String(v)) : c.bad('limit needs a whole number above 0')),
    alert: (v, c) => attribute('role', c.flag(v) ? 'alert' : null),
    off: (v, c) => ({ off: c.flag(v) }),
    ticked: (v, c) => ({ ticked: c.flag(v) }),
    kind: (v, c) => (v === 'check' ? attribute('type', 'checkbox') : c.bad('the only other kind of box is "check"')),
    sends: (v, c) => attribute('type', c.flag(v) ? 'submit' : 'button'),
  };
  // And when it's no longer set.
  const UNSET = {
    text: { text: '' }, value: { value: '' }, off: { off: false }, ticked: { ticked: false }, to: { attributes: [['href', null], ['rel', null]] },
    name: attribute('id', null), keys: attribute('inputmode', null), limit: attribute('maxlength', null), alert: attribute('role', null), kind: attribute('type', null), sends: attribute('type', null),
  };

  const BASE = `*{box-sizing:border-box;min-width:0}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;overflow-wrap:break-word}
#page{font:18px/1.5 ${FONTS.sans};color:#16150f}
#page *{margin:0;padding:0;border:0 solid #000;font:inherit;color:inherit;text-align:inherit}
#page ul{list-style:none}
#page button,#page input{background:none;border-radius:0;appearance:none;letter-spacing:inherit}
#page input[type=checkbox]{appearance:auto;width:24px;height:24px;flex:none;accent-color:#16150f}
#page button{cursor:pointer;touch-action:manipulation}
#page button:disabled{opacity:.5;cursor:default}
#page h1,#page h2{text-wrap:balance}
#page [id]{scroll-margin-top:16px}
#page :focus-visible{outline:3px solid #2f6bff;outline-offset:3px}
#page [tabindex="-1"]:focus{outline:none}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}`.split('\n');

  // A look, as [when, [[property, value], ...]] for each of '', 'hover' and 'phone' it has.
  function lookOf(bag, c) {
    const rules = [];
    const read = (from, when) => {
      const out = [];
      for (const [k, v] of c.bag(from)) {
        if (!when && Object.hasOwn(WHEN, k)) { rules.push([k, read(v, k)]); continue; }
        if (!Object.hasOwn(STYLES, k)) c.bad(`there's no style called ${k}`);
        out.push(...STYLES[k](c.plain(v), (what) => c.bad(`${k} needs ${what}`)));
      }
      return out;
    };
    rules.unshift(['', read(bag, false)]);
    return rules;
  }

  // Checks a whole list of changes from rejabber.jbbj, before any of it is done. l and k are
  // the line and the checks that a native gets. page: what's there already,
  //   has(id), size
  //   refuse(what): why this kind of page can't have that tag or setting, or null
  //   lineOf(piece): the line that made something, if that's known
  // Gives plain steps, with nothing left in them that needs checking:
  //   ['make', id, tag], ['set', id, one of the above], ['look', id, rules],
  //   ['put', id, ids, before], ['drop', ids], ['title', words]
  function check(changes, l, k, page) {
    const made = new Map(), known = (id) => (page.has(id) || made.has(id) ? id : k.rug('no such piece', l));
    let line = l;
    const c = {
      bad: (msg) => k.rug(msg, line),
      text: (v) => { const s = typeof v === 'string' ? v : k.text(v, 'web', line); return s.length <= LIMITS.text ? s : c.bad('too much text in one place'); },
      bag: (v) => k.bag(v, 'a look', line),
      plain: (v) => (Array.isArray(v) ? v.map(c.plain) : v !== null && typeof v === 'object' && !(v instanceof Map) ? k.num(v, 'a look', line) : v),
      flag: (v) => (typeof v === 'boolean' ? v : c.bad('that needs bullish or bearish')),
    };
    const refuse = (what) => { const why = page.refuse && page.refuse(what); if (why) c.bad(why); };
    const lineOf = (id) => (page.lineOf && page.lineOf(made.get(id))) || l;
    return k.list(changes, 'web', l).map((ch) => {
      const [what, id, a, b] = k.list(ch, 'web', l);
      line = l;
      switch (what) {
        case 'make': // b is the piece it's for, if the program said
          if (!TAGS.has(a) || !Number.isInteger(id) || page.has(id) || made.has(id)) k.rug(`can't make a ${typeof a === 'string' ? a : 'thing'} on a page`, l);
          if (page.size + made.size >= LIMITS.nodes) k.rug(`a page has up to ${LIMITS.nodes} pieces`, l);
          made.set(id, b);
          line = lineOf(id);
          refuse(a);
          return ['make', id, a];
        case 'set':
          known(id);
          line = lineOf(id);
          if (!Object.hasOwn(SETS, a)) c.bad(`there's nothing called ${typeof a === 'string' ? a : 'that'} to set`);
          refuse(a);
          return ['set', id, b === null ? UNSET[a] : SETS[a](b, c)];
        case 'look': known(id); line = lineOf(id); return ['look', id, lookOf(a, c)];
        case 'put': { // these, in this order, in front of that one, or last
          known(id);
          const ids = k.list(a, 'web', l).map(known);
          if (b !== 0) known(b);
          return ['put', id, ids, b];
        }
        case 'drop': return ['drop', k.list(id, 'web', l).map((n) => (n === 0 ? k.rug("can't drop the page", l) : known(n)))];
        case 'title': return ['title', c.text(id)];
        default: return k.rug('web got a change it doesn\'t know', l);
      }
    });
  }

  const api = { check, ruleFor, BASE };
  if (typeof module !== 'undefined') module.exports = api;
  else root.jbbjAllow = api;
})(typeof self !== 'undefined' ? self : this);
