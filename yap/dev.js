// yap dev: shows a page in your browser and makes it again each time you save. A game keeps
// going, with the new code put in. Only this computer can reach it.
const fs = require('fs'), path = require('path'), http = require('http');
const { read } = require('./files.js'), { html } = require('../rejabber/html.js'), games = require('../jodot/page.js');

const FIRST = 8787, STEPS = 1e8; // the steps a finished page gets

function openBrowser(url) {
  const [command, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  const p = require('child_process').spawn(command, args, { stdio: 'ignore', detached: true });
  p.on('error', () => {}); // the address is on screen anyway
  p.unref();
}

async function dev({ file, open, say, load, words, title, mine = null }) {
  const folder = path.dirname(path.resolve(file)), shell = read('yap/dev.html'), listeners = new Set();
  let made = '', frame = null, now = {}, seen = null, n = 0, own = '', owns = 0;

  // A page of your own. Making it again only matters if something in it changed.
  const told = new Set();
  function buildOwn() {
    let text;
    try { text = fs.readFileSync(mine, 'utf8'); } catch { return false; } // being saved right now
    const t = performance.now();
    try {
      const next = games.ownWaiting(text, mine, (to) => { if (!told.has(to)) { told.add(to); say(`The page loads ${to} from somewhere else. That works here, but the finished page has to have its own copy.`); } });
      const was = now.missing;
      delete now.missing;
      if (next === own) return Boolean(was);
      own = next;
      now = { ...now, own: ++owns };
      say(`your page made in ${Math.round(performance.now() - t)} ms`);
    } catch (e) {
      if (!(e instanceof games.Missing)) throw e;
      if (now.missing === e.message) return false;
      now = { ...now, missing: e.message };
      say(e.message);
    }
    return true;
  }
  const tell = () => { for (const r of listeners) r.write(`data: ${JSON.stringify(now)}\n\n`); };

  function build() {
    const fresh = Boolean(mine) && buildOwn();
    if (!buildCode() && fresh) tell();
  }
  function buildCode() {
    let from;
    try { from = load(file); } catch { return false; } // being saved right now, or gone
    const key = JSON.stringify(from);
    if (key === seen) return false;
    seen = key;
    const t = performance.now(), warn = (all) => { for (const w of all) say(w); };
    try {
      if (games.isGame(from.code, from.modules)) {
        made = JSON.stringify({ name: title, ...games.ready(from.code, from.modules, warn) });
        now = { game: ++n, own: now.own, missing: now.missing };
        say(`game updated in ${Math.round(performance.now() - t)} ms`);
      } else {
        made = html(from.code, from.modules, { title: path.basename(file, '.jbbj'), warn }, STEPS);
        now = { page: ++n };
        say(`page made in ${Math.round(performance.now() - t)} ms`);
      }
    } catch (e) {
      if (!e.trail) throw e;
      now = { page: now.page, game: now.game, own: now.own, missing: now.missing, error: words(e.message, e.trail) };
      say(now.error);
    }
    tell();
    return true;
  }

  const server = http.createServer((q, r) => {
    // A website you visit can point a name of its own at this computer. Then the name is wrong.
    const { port } = server.address();
    if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(q.headers.host)) { r.writeHead(403); r.end(); return; }
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': "frame-ancestors 'self'" };
    const at = q.url.split('?')[0];
    if (q.method !== 'GET' || !['/', '/page', '/play', '/game', '/changes'].includes(at)) { r.writeHead(404, headers); r.end(); return; }
    if (at === '/changes') {
      r.writeHead(200, { ...headers, 'Content-Type': 'text/event-stream' });
      r.write(`data: ${JSON.stringify(now)}\n\n`);
      listeners.add(r);
      q.on('close', () => listeners.delete(r));
      return;
    }
    // The code of a game, for the page around it to hand over. Only that page can ask.
    if (at === '/game') { r.writeHead(now.game ? 200 : 404, { ...headers, 'Content-Type': 'application/json' }); r.end(now.game ? made : ''); return; }
    r.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
    r.end(at === '/' ? shell : at === '/play' ? own || (frame ||= games.waiting()) : now.game ? '' : made);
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
  const folders = new Set([folder, ...(mine ? [path.dirname(path.resolve(mine))] : [])]);
  const watchers = [...folders].map((f) => fs.watch(f, () => { clearTimeout(timer); timer = setTimeout(build, 30); }));
  if (open) openBrowser(url);
  return { url, stop() { clearTimeout(timer); for (const w of watchers) w.close(); for (const r of listeners) r.end(); server.close(); server.closeAllConnections(); } };
}
module.exports = { dev };
