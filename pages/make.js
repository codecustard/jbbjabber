// Makes one HTML file out of a JBBJabber program that uses rejabber.jbbj. It needs nothing
// else, and the browser is told to refuse anything it didn't come with: no other scripts, no
// connections, and nowhere to send a form. Runs in Node (html.js) and in the page editor.
(function (root) {
  const node = typeof module !== 'undefined';
  const jbbj = node ? require('../js/jbbj.js') : root.jbbj, compile = node ? require('../js/compile.js') : root.jbbjCompiler;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect width='16' height='16' rx='3.4' fill='%23ffd60a'/%3E%3Cpath d='M4 2H12Q14 2 14 4V10Q14 12 12 12H7L4 15V12Q2 12 2 10V4Q2 2 4 2Z' fill='%230b0b0f'/%3E%3Cpath d='M4 4H6V7H4ZM10 4H12V7H10ZM5 9H11V10H5Z' fill='%23fffdf5'/%3E%3C/svg%3E";

  const START = `  const program = JSON.parse(document.getElementById('program').textContent);
  // Written ahead of time by make.js, so the page doesn't have to compile anything.
  const compiler = {
    ready: true, build: () => compiled,
    toJS(linked) { const made = linked.files.flatMap((f) => f.ast.filter((st) => st.s === 'mint').map((st) => st.def.type)); linked.types = program.types.map((i) => made[i]); },
  };
  jbbjWeb.run({ jbbj, compiler, ...program, at: document.getElementById('page'), sheet: document.getElementById('looks').sheet, failed: show });`;
  // Only for before the program runs, and for its errors.
  const CSS = 'body{background:#fff}body>p[role=alert]{margin:0;padding:16px;background:#c40d06;color:#fff;font:16px/1.5 monospace;white-space:pre-wrap}noscript p{font:18px/1.5 system-ui,sans-serif;margin:24px}';
  // How a finished page shows an error, and how one in the editor hands it over instead.
  const SHOW = `const show = (r) => {
  const p = document.createElement('p');
  p.setAttribute('role', 'alert');
  p.textContent = r.error + (r.trail.length ? '\\n' + jbbj.showTrail(r.trail) : '');
  document.body.append(p);
};`;
  const TELL = `const tell = (x) => parent.postMessage(x, '*'), show = (r) => {
  broken = true;
  // Only the path through the program itself, not through the library.
  tell({ error: r.error, line: r.line, trail: jbbj.showTrail(r.trail.filter((t) => typeof t.line === 'number' && t.name !== 'page')) });
};
let broken = false;
addEventListener('error', (e) => tell({ error: 'the page stopped: ' + e.message, line: null, trail: '' }));
// Links open beside the editor, not in place of the page. In a frame like this one, #name
// would load the editor again, so those are done by hand.
addEventListener('click', (e) => {
  const a = e.target.closest('a'), to = a && a.getAttribute('href');
  if (!to) return;
  if (to[0] !== '#') { a.target = '_blank'; return; }
  e.preventDefault();
  const there = document.getElementById(to.slice(1));
  if (there) there.scrollIntoView();
}, true);`;
  const TOLD = "if (!broken) tell({ ready: true, blank: !document.getElementById('page').firstChild });";

  // Turns the program into JavaScript here, which also finds its mistakes. types: which minted
  // types that code needs, by where they come in the files. used: the modules it forks.
  function ahead(code, modules, warn) {
    let js = null, types = null, used = null;
    const compiler = {
      build: () => () => () => null,
      toJS(linked, arity, hostNames) {
        js = compile.toJS(linked, arity, hostNames, false);
        const made = linked.files.flatMap((f) => f.ast.filter((st) => st.s === 'mint').map((st) => st.def.type));
        types = linked.types.map((t) => made.indexOf(t));
        used = linked.files.map((f) => f.name);
      },
    };
    const r = jbbj.start(code, { compiler, modules, natives: { web: [2, () => null], clock: [0, () => null] } });
    if (r.error) throw Object.assign(new Error(r.error), { line: r.line, trail: r.trail });
    if (warn) warn(jbbj.warned(r.warnings));
    // Only text can have these in it, and there \\x3c is the same letter.
    return { js: js.replace(/<(?=\/script|!--|script)/gi, '\\x3c'), types, used };
  }
  // Notes don't need to be sent. Lines stay where they are, for errors.
  const slim = (code) => code.replace(/^[ \t]*nfa\b.*$/gm, '');

  // Everything but the two hashes, which Node and a browser work out differently.
  // sources: the text of shader.js, jbbj.js, allow.js and bridge.js, and library, the modules.
  // about: { title, description, url }, for search results and shared links.
  // inside: it's for the editor's frame, with a lower step limit.
  function prepare(code, modules, about, sources, inside) {
    modules = Object.fromEntries(Object.entries({ ...sources.library, ...modules }).map(([k, v]) => [k, slim(v)]));
    code = slim(code);
    const { js, types, used } = ahead(code, modules, about.warn);
    modules = Object.fromEntries(Object.entries(modules).filter(([k]) => used.includes(k)));
    const script = [sources.shader, sources.jbbj, sources.allow, sources.bridge, `const compiled = function (R) { ${js} };`, '{', inside ? TELL : SHOW, START, ...(inside ? [TOLD] : []), '}'].join('\n');
    if (/<\/script|<!--|<script/i.test(script)) throw new Error('that would end the script early');
    const program = JSON.stringify({ code, types, modules, ...(inside ? { liquidity: inside } : {}) }).replace(/</g, '\\u003c');
    return { script, css: CSS, page: (scriptHash, cssHash) => page(script, program, about, `default-src 'none'; script-src 'sha256-${scriptHash}'; style-src 'sha256-${cssHash}'; img-src data:; base-uri 'none'; form-action 'none'`) };
  }
  // Everything before the body, for these pages and for still ones.
  function head(about, policy, css) {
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
<style id="looks">${css}</style>
</head>`;
  }
  function page(script, program, about, policy) {
    return `${head(about, policy, CSS)}
<body>
<main id="page"></main>
<noscript><p>${esc(about.title)}. This page is a program, and your browser has scripts turned off.</p></noscript>
<script type="application/json" id="program">${program}</script>
<script>${script}</script>
</body>
</html>
`;
  }

  const api = { prepare, ahead, slim, head, esc };
  if (node) module.exports = api;
  else root.jbbjPage = api;
})(typeof self !== 'undefined' ? self : this);
