// Makes one HTML file out of a jbbj program that uses page.jbbj. It needs nothing else,
// and the browser is told to refuse anything it didn't come with: no other scripts, no
// connections, and nowhere to send a form.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const read = (...p) => fs.readFileSync(path.join(__dirname, ...p), 'utf8');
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
  jbbjWeb.run({ jbbj, ...program, at: document.getElementById('page'), sheet: document.getElementById('looks').sheet, failed: show });
}`;
// Only for before the program runs, and for its errors.
const CSS = 'body{background:#fff}body>p[role=alert]{margin:0;padding:16px;background:#c40d06;color:#fff;font:16px/1.5 monospace;white-space:pre-wrap}noscript p{font:18px/1.5 system-ui,sans-serif;margin:24px}';

// about: { title, description, url }, for search results and shared links.
function html(code, modules, about) {
  const script = [read('../js/shader.js'), read('../js/jbbj.js'), read('web.js'), START].join('\n');
  if (/<\/script|<!--/i.test(script)) throw new Error('that would end the script early');
  const hash = (s) => `'sha256-${crypto.createHash('sha256').update(s).digest('base64')}'`;
  const policy = `default-src 'none'; script-src ${hash(script)}; style-src ${hash(CSS)}; img-src data:; base-uri 'none'; form-action 'none'`;
  const program = JSON.stringify({ code, modules: { page: read('page.jbbj'), ...modules } }).replace(/</g, '\\u003c');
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
module.exports = { html };
