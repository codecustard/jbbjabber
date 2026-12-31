// The browser's side of rejabber.jbbj: the only code that touches a real page.
// It takes a list of small changes and allows only what's named here, so nothing a
// program or a visitor supplies can turn into markup, script or a stylesheet.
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
    lift: number(0, 3, (n) => [['box-shadow', ['none', '0 1px 2px #0003', '0 6px 18px #0003', '0 18px 50px #0004'][Math.round(n)]]]),
  };
  const WHEN = { hover: (x) => `@media (hover:hover){${x}:hover{}}`, phone: (x) => `@media (max-width:640px){${x}{}}` };

  // ---- what an element may be told ----
  const NAME = /^[a-z][a-z0-9_-]{0,40}$/;
  const SETS = {
    text: (v, c) => { const s = c.text(v); return (el) => { if (el.textContent !== s) el.textContent = s; }; },
    // Leaving a value that's already right alone keeps the cursor where it is.
    value: (v, c) => { const s = c.text(v); return (el) => { if (el.value !== s) el.value = s; }; },
    name: (v, c) => { const s = c.text(v); return NAME.test(s) ? (el) => el.setAttribute('id', `at-${s}`) : c.bad(`a name needs small letters, digits and dashes, got ${s}`); },
    to: (v, c) => {
      const s = c.text(v);
      if (s[0] === '#' && NAME.test(s.slice(1))) return (el) => el.setAttribute('href', `#at-${s.slice(1)}`);
      // A browser drops some characters before it reads an address, so none are allowed at all.
      if (!/^(https:\/\/|mailto:)[^\s\u0000-\u0020\u007f-\u00a0\\]+$/i.test(s)) return c.bad(`a link goes to https://, mailto: or #name, not ${s}`);
      return (el) => { el.setAttribute('href', s); el.setAttribute('rel', 'noopener noreferrer'); };
    },
    keys: (v, c) => (KEYS.has(v) ? (el) => el.setAttribute('inputmode', v) : c.bad(`keys can be ${[...KEYS].join(', ')}`)),
    limit: (v, c) => (Number.isInteger(v) && v > 0 && v <= LIMITS.text ? (el) => el.setAttribute('maxlength', String(v)) : c.bad('limit needs a whole number above 0')),
    alert: (v, c) => c.flag(v, (el, on) => (on ? el.setAttribute('role', 'alert') : el.removeAttribute('role'))),
    off: (v, c) => c.flag(v, (el, on) => { el.disabled = on; }),
    ticked: (v, c) => c.flag(v, (el, on) => { el.checked = on; }),
    kind: (v, c) => (v === 'check' ? (el) => el.setAttribute('type', 'checkbox') : c.bad('the only other kind of box is "check"')),
    sends: (v, c) => c.flag(v, (el, on) => el.setAttribute('type', on ? 'submit' : 'button')),
  };

  const ATTRIBUTE = { name: 'id', to: 'href', keys: 'inputmode', limit: 'maxlength', alert: 'role', sends: 'type', kind: 'type', off: 'disabled' };
  const unset = (what) => (el) => { if (what === 'text') el.textContent = ''; else if (what === 'value') el.value = ''; else if (what === 'ticked') el.checked = false; else el.removeAttribute(ATTRIBUTE[what]); };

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

  // Runs a program that makes a page. at: the element it goes in. sheet: a stylesheet
  // that's already on the page, to add to.
  // Gives { error, trail }, and calls failed with the same if it breaks later on.
  function run({ jbbj, code, modules, at, sheet, doc = root.document, liquidity = 1e8, failed = () => {}, now = () => new Date(), timed, compiler }) {
    const nodes = new Map(), classes = new Map();
    let hear = null, stopped = false, program = null;
    nodes.set(0, at);
    for (const rule of BASE) sheet.insertRule(rule, sheet.cssRules.length);

    // Each different look becomes one class. Values go in through the browser's own
    // setProperty, never as text in a stylesheet.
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
    function classOf(rules) {
      const key = JSON.stringify(rules);
      if (!classes.has(key)) {
        const name = `s${classes.size}`;
        for (const [when, pairs] of rules) {
          const list = sheet.cssRules, i = sheet.insertRule((WHEN[when] || ((x) => `${x}{}`))(`#page .${name}`), list.length);
          const rule = when ? list[i].cssRules[0] : list[i];
          for (const [p, v] of pairs) rule.style.setProperty(p, v);
        }
        classes.set(key, name);
      }
      return classes.get(key);
    }

    function tell(id, name = null, value = null) {
      if (!hear || stopped) return;
      const t = timed && performance.now();
      const r = program.callAgain(hear, [id, name, value]);
      if (timed) timed(name, performance.now() - t);
      if (r.error) { stopped = true; failed(r); }
    }
    function make(id, tag) {
      const el = doc.createElement(tag);
      if (tag === 'input') {
        el.setAttribute('type', 'text');
        el.setAttribute('autocomplete', 'off');
        el.addEventListener('input', () => (el.getAttribute('type') === 'checkbox' ? tell(id, 'ticked', el.checked) : tell(id, 'value', el.value)));
      }
      if (tag === 'button') { el.setAttribute('type', 'button'); el.addEventListener('click', () => { if (el.getAttribute('type') === 'button') tell(id); }); }
      if (tag === 'form') { el.setAttribute('novalidate', ''); el.addEventListener('submit', (e) => { e.preventDefault(); tell(id); }); }
      nodes.set(id, el);
      return el;
    }

    // Everything is checked before anything changes.
    function check(changes, l, k) {
      const c = {
        bad: (msg) => k.rug(msg, l),
        text: (v) => { const s = typeof v === 'string' ? v : k.text(v, 'web', l); return s.length <= LIMITS.text ? s : k.rug('too much text in one place', l); },
        bag: (v) => k.bag(v, 'a look', l),
        plain: (v) => (Array.isArray(v) ? v.map(c.plain) : v !== null && typeof v === 'object' && !(v instanceof Map) ? k.num(v, 'a look', l) : v),
        flag: (v, f) => (typeof v === 'boolean' ? (el) => f(el, v) : k.rug('that needs bullish or bearish', l)),
      };
      const tags = new Map(), known = (id) => (nodes.has(id) || tags.has(id) ? id : k.rug('no such piece', l));
      return k.list(changes, 'web', l).map((ch) => {
        const [what, id, a, b] = k.list(ch, 'web', l);
        switch (what) {
          case 'make':
            if (!TAGS.has(a) || !Number.isInteger(id) || nodes.has(id)) k.rug(`can't make a ${typeof a === 'string' ? a : 'thing'} on a page`, l);
            if (nodes.size + tags.size >= LIMITS.nodes) k.rug(`a page has up to ${LIMITS.nodes} pieces`, l);
            tags.set(id, a);
            return () => make(id, a);
          case 'set': {
            known(id);
            const f = Object.hasOwn(SETS, a) ? (b === null ? unset(a) : SETS[a](b, c)) : k.rug(`there's nothing called ${typeof a === 'string' ? a : 'that'} to set`, l);
            return () => f(nodes.get(id));
          }
          case 'look': { known(id); const rules = lookOf(a, c); return () => { nodes.get(id).className = classOf(rules); }; }
          case 'put': { // these, in this order, in front of that one, or last
            known(id);
            const ids = k.list(a, 'web', l).map(known);
            if (b !== 0) known(b);
            return () => { const to = nodes.get(id), next = b === 0 ? null : nodes.get(b); for (const n of ids) to.insertBefore(nodes.get(n), next); };
          }
          case 'drop': { const ids = k.list(id, 'web', l).map((n) => (n === 0 ? k.rug("can't drop the page", l) : known(n))); return () => ids.forEach((n) => { nodes.get(n).remove(); nodes.delete(n); }); }
          case 'title': { const s = c.text(id); return () => { doc.title = s; }; }
          default: return k.rug('web got a change it doesn\'t know', l);
        }
      });
    }

    const natives = {
      // web(changes, hear): changes the page, and says who to tell when something happens on it.
      // hear gets the element's number, then what's in it now if it was typed in or ticked.
      web: [2, ([changes, f], l, k) => {
        k.jb(f, 'web', l);
        const steps = check(changes, l, k), had = doc.activeElement, spot = had && had.selectionStart, around = [];
        for (let el = had; el && el !== at; el = el.parentNode) around.push(el);
        steps.forEach((step) => step());
        hear = f;
        if (had && had !== doc.activeElement && had !== doc.body) {
          if (at.contains(had)) { had.focus(); if (typeof spot === 'number') had.setSelectionRange(spot, spot); } else {
            // What you were on is gone, so go to what it was in. If all of it is gone, this is
            // a different page, so start at the top.
            const left = around.find((el) => at.contains(el)), to = left || at.querySelector('h1, h2');
            if (to) { if (!to.hasAttribute('tabindex')) to.setAttribute('tabindex', '-1'); to.focus({ preventScroll: true }); }
            if (!left && root.scrollTo) root.scrollTo({ top: 0, behavior: 'instant' });
          }
        }
        return null;
      }],
      // The visitor's own date: [year, month, day].
      clock: [0, () => { const d = now(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()]; }],
    };
    program = jbbj.start(code, { modules, natives, liquidity, compiler });
    if (program.error) { stopped = true; failed(program); }
    return program;
  }

  const api = { run };
  if (typeof module !== 'undefined') module.exports = api;
  else root.jbbjWeb = api;
})(typeof self !== 'undefined' ? self : this);
