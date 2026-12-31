// Makes one HTML file out of a jbbj program that uses rejabber.jbbj. It needs nothing else,
// and the browser is told to refuse anything it didn't come with: no other scripts, no
// connections, and nowhere to send a form.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const jbbj = require('../js/jbbj.js'), compile = require('../js/compile.js');
const read = (...p) => fs.readFileSync(path.join(__dirname, ...p), 'utf8');
const LIBRARY = Object.fromEntries(['rejabber', 'pieces', 'dates'].map((n) => [n, read(`${n}.jbbj`)]));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16' fill='%23e10600'/%3E%3Cpath d='M12 9v14l12-7z' fill='%23fffdf5'/%3E%3C/svg%3E";

const START = `{
  const show = (r) => {
    const p = document.createElement('p');
    p.setAttribute('role', 'alert');
    p.textContent = r.error + (r.trail.length ? '\\n' + jbbj.showTrail(r.trail) : '');
    document.body.append(p);
  };
  const program = JSON.parse(document.getElementById('program').textContent);
  // Written ahead of time by html.js, so the page doesn't have to compile anything.
  const compiler = {
    ready: true, build: () => compiled,
    toJS(linked) { const made = linked.files.flatMap((f) => f.ast.filter((st) => st.s === 'mint').map((st) => st.def.type)); linked.types = program.types.map((i) => made[i]); },
  };
  jbbjWeb.run({ jbbj, compiler, ...program, at: document.getElementById('page'), sheet: document.getElementById('looks').sheet, failed: show });
}`;
// Only for before the program runs, and for its errors.
const CSS = 'body{background:#fff}body>p[role=alert]{margin:0;padding:16px;background:#c40d06;color:#fff;font:16px/1.5 monospace;white-space:pre-wrap}noscript p{font:18px/1.5 system-ui,sans-serif;margin:24px}';

// Turns the program into JavaScript here, which also finds its mistakes. types: which minted
// types that code needs, by where they come in the files.
function ahead(code, modules) {
  let js = null, types = null;
  const compiler = {
    build: () => () => () => null,
    toJS(linked, arity, hostNames) {
      js = compile.toJS(linked, arity, hostNames, false);
      const made = linked.files.flatMap((f) => f.ast.filter((st) => st.s === 'mint').map((st) => st.def.type));
      types = linked.types.map((t) => made.indexOf(t));
    },
  };
  const r = jbbj.start(code, { compiler, modules, natives: { web: [2, () => null], clock: [0, () => null] } });
  if (r.error) throw Object.assign(new Error(r.error), { trail: r.trail });
  // Only text can have these in it, and there \\x3c is the same letter.
  return { js: js.replace(/<(?=\/script|!--|script)/gi, '\\x3c'), types };
}
// Notes don't need to be sent. Lines stay where they are, for errors.
const slim = (code) => code.replace(/^[ \t]*nfa\b.*$/gm, '');

// about: { title, description, url }, for search results and shared links.
function html(code, modules, about) {
  modules = Object.fromEntries(Object.entries({ ...LIBRARY, ...modules }).map(([k, v]) => [k, slim(v)]));
  code = slim(code);
  const { js, types } = ahead(code, modules);
  const script = [read('../js/shader.js'), read('../js/jbbj.js'), read('bridge.js'), `const compiled = function (R) { ${js} };`, START].join('\n');
  if (/<\/script|<!--|<script/i.test(script)) throw new Error('that would end the script early');
  const hash = (s) => `'sha256-${crypto.createHash('sha256').update(s).digest('base64')}'`;
  const policy = `default-src 'none'; script-src ${hash(script)}; style-src ${hash(CSS)}; img-src data:; base-uri 'none'; form-action 'none'`;
  const program = JSON.stringify({ code, types, modules }).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(about.title)}</title>
${about.description ? `<meta name="description" content="${esc(about.description)}">
<meta property="og:title" content="${esc(about.title)}">
<meta property="og:description" content="${esc(about.description)}">
` : ''}${about.url ? `<meta property="og:url" content="${esc(about.url)}">\n<meta name="twitter:card" content="summary">\n` : ''}<link rel="icon" href="${ICON}">
<style id="looks">${CSS}</style>
</head>
<body>
<main id="page"></main>
<noscript><p>${esc(about.title)}. This page is a program, and your browser has scripts turned off.</p></noscript>
<script type="application/json" id="program">${program}</script>
<script>${script}</script>
</body>
</html>
`;
}
module.exports = { html, ahead, slim, LIBRARY };
