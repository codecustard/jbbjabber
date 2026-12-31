// yap dev: shows a page in your browser and makes it again each time you save. Only this
// computer can reach it.
const fs = require('fs'), path = require('path'), http = require('http');
const { read } = require('./files.js'), { html } = require('../rejabber/html.js');

const FIRST = 8787, STEPS = 1e8; // the steps a finished page gets

function openBrowser(url) {
  const [command, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  const p = require('child_process').spawn(command, args, { stdio: 'ignore', detached: true });
  p.on('error', () => {}); // the address is on screen anyway
  p.unref();
}

async function dev({ file, open, say, load, words }) {
  const folder = path.dirname(path.resolve(file)), shell = read('yap/dev.html'), listeners = new Set();
  let made = '', now = {}, seen = null, n = 0;

  function build() {
    let from;
    try { from = load(file); } catch { return; } // being saved right now, or gone
    const key = JSON.stringify(from);
    if (key === seen) return;
    seen = key;
    const t = performance.now();
    try {
      made = html(from.code, from.modules, { title: path.basename(file, '.jbbj') }, STEPS);
      now = { page: ++n };
      say(`page made in ${Math.round(performance.now() - t)} ms`);
    } catch (e) {
      if (!e.trail) throw e;
      now = { ...(n ? { page: n } : {}), error: words(e.message, e.trail) };
      say(now.error);
    }
    for (const r of listeners) r.write(`data: ${JSON.stringify(now)}\n\n`);
  }

  const server = http.createServer((q, r) => {
    // A website you visit can point a name of its own at this computer. Then the name is wrong.
    const { port } = server.address();
    if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(q.headers.host)) { r.writeHead(403); r.end(); return; }
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': "frame-ancestors 'self'" };
    const at = q.url.split('?')[0];
    if (q.method !== 'GET' || !['/', '/page', '/changes'].includes(at)) { r.writeHead(404, headers); r.end(); return; }
    if (at === '/changes') {
      r.writeHead(200, { ...headers, 'Content-Type': 'text/event-stream' });
      r.write(`data: ${JSON.stringify(now)}\n\n`);
      listeners.add(r);
      q.on('close', () => listeners.delete(r));
      return;
    }
    r.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
    r.end(at === '/' ? shell : made);
  });
  // The next one up if another yap dev has this one.
  for (let port = FIRST; ; port++) {
    const error = await new Promise((done) => {
      const no = (e) => done(e);
      server.once('error', no);
      server.listen(port, '127.0.0.1', () => { server.off('error', no); done(null); });
    });
    if (!error) break;
    if (error.code !== 'EADDRINUSE' || port > FIRST + 50) throw error;
  }
  const url = `http://localhost:${server.address().port}/`;
  say(`${url} shows ${file}, and follows along as you save. Ctrl+C stops it.`);
  build();
  // Watching the folder also catches editors that save by swapping the file for a new one.
  let timer = null;
  const watcher = fs.watch(folder, () => { clearTimeout(timer); timer = setTimeout(build, 30); });
  if (open) openBrowser(url);
  return { url, stop() { clearTimeout(timer); watcher.close(); for (const r of listeners) r.end(); server.close(); server.closeAllConnections(); } };
}
module.exports = { dev };
