// The browser's side of rejabber.jbbj: the only code that touches a real page. It carries out
// what allow.js lets through, so nothing a program or a visitor supplies can turn into
// markup, script or a stylesheet.
(function (root) {
  const { check, ruleFor, BASE } = typeof module !== 'undefined' ? require('./allow.js') : root.jbbjAllow;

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
    function classOf(rules) {
      const key = JSON.stringify(rules);
      if (!classes.has(key)) {
        const name = `s${classes.size}`;
        for (const [when, pairs] of rules) {
          const list = sheet.cssRules, i = sheet.insertRule(ruleFor(when, name, ''), list.length);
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

    // Leaving what's already right alone keeps the cursor where it is.
    function set(el, { text, value, off, ticked, attributes = [] }) {
      if (text !== undefined && el.textContent !== text) el.textContent = text;
      if (value !== undefined && el.value !== value) el.value = value;
      if (off !== undefined) el.disabled = off;
      if (ticked !== undefined) el.checked = ticked;
      for (const [k, v] of attributes) if (v === null) el.removeAttribute(k); else el.setAttribute(k, v);
    }
    const DO = {
      make,
      set: (id, to) => set(nodes.get(id), to),
      look: (id, rules) => { nodes.get(id).className = classOf(rules); },
      put: (id, ids, before) => { const to = nodes.get(id), next = before === 0 ? null : nodes.get(before); for (const n of ids) to.insertBefore(nodes.get(n), next); },
      drop: (ids) => ids.forEach((n) => { nodes.get(n).remove(); nodes.delete(n); }),
      title: (words) => { doc.title = words; },
    };

    const natives = {
      // web(changes, hear): changes the page, and says who to tell when something happens on it.
      // hear gets the element's number, then what's in it now if it was typed in or ticked.
      web: [2, ([changes, f], l, k) => {
        k.jb(f, 'web', l);
        const steps = check(changes, l, k, nodes), had = doc.activeElement, spot = had && had.selectionStart, around = [];
        for (let el = had; el && el !== at; el = el.parentNode) around.push(el);
        for (const [what, ...rest] of steps) DO[what](...rest);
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
