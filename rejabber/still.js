// Makes a page that's only HTML and CSS out of a JBBJabber program that uses rejabber.jbbj.
// The program runs once, here, and what it put on the page is written down. Nothing of it is
// in the file, so anything that would need it, like a button, is an error.
const jbbj = require('../js/jbbj.js'), { check, ruleFor, BASE } = require('./allow.js'), { head, esc } = require('./make.js');

const NEEDS = { button: 'a button', input: 'a box to type in or tick', form: 'a form', value: "'value'", ticked: "'ticked'", off: "'off'", keys: "'keys'", limit: "'limit'", kind: "'kind'", sends: "'sends'" };
const refuse = (what) => (Object.hasOwn(NEEDS, what) ? `a still page can't have ${NEEDS[what]}, because that needs a program and there's none in it` : null);
// Rules for things that can't be on it.
const CSS = BASE.filter((rule) => !/button|input|tabindex/.test(rule));
// What a <p> may hold. Anything else would end it early when a browser reads the file, so
// then it's written as a <div>, which looks the same here.
const IN_P = new Set(['span', 'a', 'label']);
// A browser changes these when it reads a file, but not when a program sets them.
const words = (s) => esc(s).replace(/\r/g, '&#13;').replace(/\0/g, '\ufffd');

// library: the modules that come with it, so an error names your line and not one in there.
// Gives { body, css, title }, or throws an error with line and trail, like make.js does.
function draw(code, modules, library, warn) {
  const nodes = new Map(), classes = new Map(), css = [...CSS], made = new WeakMap();
  const fail = (error, line = null, trail = []) => { throw Object.assign(new Error(error), { line, trail }); };
  let title = '', started = false;
  nodes.set(0, { tag: 'main', kids: [], text: '', attributes: new Map([['id', 'page']]) });
  function classOf(rules) {
    const key = JSON.stringify(rules);
    if (!classes.has(key)) {
      const name = `s${classes.size}`;
      for (const [when, pairs] of rules) if (pairs.length) css.push(ruleFor(when, name, pairs.map((p) => p.join(':')).join(';')));
      classes.set(key, name);
    }
    return classes.get(key);
  }
  const leave = (n) => { if (n.parent) n.parent.kids.splice(n.parent.kids.indexOf(n), 1); n.parent = null; };
  const DO = {
    make: (id, tag, piece) => nodes.set(id, { tag, kids: [], text: '', attributes: new Map(), piece }),
    set(id, { text, attributes = [] }) {
      const n = nodes.get(id);
      if (text !== undefined) { [...n.kids].forEach(leave); n.text = text; }
      for (const [k, v] of attributes) if (v === null) n.attributes.delete(k); else n.attributes.set(k, v);
    },
    look: (id, rules) => nodes.get(id).attributes.set('class', classOf(rules)),
    put(id, ids, before) {
      const to = nodes.get(id);
      for (const n of ids.map((x) => nodes.get(x))) { leave(n); to.kids.splice(before === 0 ? to.kids.length : to.kids.indexOf(nodes.get(before)), 0, n); n.parent = to; }
    },
    drop: (ids) => ids.forEach((id) => { leave(nodes.get(id)); nodes.delete(id); }),
    title: (s) => { title = s; },
  };
  const r = jbbj.start(code, {
    modules, liquidity: 1e8, seed: 0, // so chance comes out the same every time
    minted: (coin, lines) => made.set(coin, lines.find((at) => at !== null && !Object.keys(library).some((n) => String(at).endsWith(` of ${n}`)))),
    natives: {
      web: [2, ([changes, f], l, k) => {
        k.jb(f, 'web', l);
        started = true;
        const lineOf = (piece) => made.get(piece);
        const steps = check(changes, l, k, { has: (id) => nodes.has(id), size: nodes.size, refuse, lineOf });
        steps.forEach(([what, ...rest], i) => DO[what](...rest, ...(what === 'make' ? [changes[i][3]] : [])));
        return null;
      }],
      clock: [0, (_, l, k) => k.rug("a still page can't know the date. It would always say the day you made it", l)],
    },
  });
  if (r.error) fail(r.error, r.line, r.trail);
  if (warn) warn(jbbj.warned(r.warnings));
  if (!started) fail("rugged: this program doesn't make a page");

  // Some things can't be written down inside each other: a browser would read them as side by side.
  const inside = (n, outer, why) => { const line = made.get(n.piece); fail(`rugged: a still page can't have ${why}${line ? ` (line ${line})` : ''}`, typeof line === 'number' ? line : null); };
  function write(n, around) {
    const up = around[around.length - 1];
    if (n.tag === 'a' && around.includes('a')) inside(n, up, 'a link inside a link');
    if (/^h\d/.test(n.tag) && /^h\d/.test(up)) inside(n, up, 'a heading inside a heading');
    if (n.tag === 'li' && up !== 'ul') inside(n, up, "an 'li' outside a 'ul'");
    const kids = n.kids.map((k) => write(k, [...around, n.tag]));
    const plain = kids.every((k) => k.plain), tag = n.tag === 'p' && !plain ? 'div' : n.tag;
    const attributes = [...n.attributes].map(([k, v]) => ` ${k}="${words(v)}"`).join('');
    return { html: `<${tag}${attributes}>${words(n.text)}${kids.map((k) => k.html).join('')}</${tag}>`, plain: plain && IN_P.has(n.tag) };
  }
  return { body: write(nodes.get(0), ['body']).html, css: ['body{background:#fff}', ...css].join('\n'), title };
}

// hash: gives the SHA-256 of some text, in base64.
function still(code, modules, about, library, hash) {
  const { body, css, title } = draw(code, { ...library, ...modules }, library, about.warn);
  const policy = `default-src 'none'; script-src 'none'; style-src 'sha256-${hash(css)}'; img-src data:; base-uri 'none'; form-action 'none'`;
  return `${head({ ...about, title: title || about.title }, policy, css)}
<body>
${body}
</body>
</html>
`;
}
module.exports = { still };
