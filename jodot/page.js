// Turns a JBBJodot game into one HTML file with only the game on it. It needs nothing else,
// so it opens from a folder, and it's what itch.io wants. The browser is told to refuse
// anything it didn't come with.
const crypto = require('crypto'), { read } = require('../yap/files.js');
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js'), hot = require('../js/hot.js'), { play } = require('./play.js'), { slim, head } = require('../rejabber/make.js');

const LIBRARY = Object.fromEntries(['jodot/render', 'jodot/jbbjodot', 'torch/jbbjtorch', 'clay/jbbj3d', 'clay/jbbjclay'].map((f) => [f.split('/')[1], read(`${f}.jbbj`)]));
const SCRIPTS = ['js/shader.js', 'js/jbbj.js', 'js/wasm.js', 'js/compile.js', 'js/hot.js', 'jodot/gpu.js', 'jodot/sound.js', 'jodot/glb.js', 'jodot/play.js', 'jodot/screen.js'].map(read);
const CSS = `html,body{height:100%;margin:0;background:#000;color:#fffdf5;overflow:hidden;font:16px/1.5 system-ui,sans-serif}
main{position:fixed;inset:0;display:grid;place-items:center;touch-action:none}
canvas{display:block;width:min(100vw,100vh*4/3);width:min(100vw,100dvh*4/3);aspect-ratio:4/3;image-rendering:pixelated;touch-action:none;outline:0}
.pads{display:none;position:fixed;inset:auto 0 0;justify-content:space-between;align-items:end;padding:0 max(14px,env(safe-area-inset-right)) max(18px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));pointer-events:none}
.pads div{display:flex;gap:10px}
.pads button{width:64px;height:64px;padding:0;border:2px solid #fffdf566;border-radius:50%;background:#0b0b0f99;color:#fffdf5;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
.pads .action{background:#e10600b3}.pads svg{width:24px;display:block;margin:auto}
@media(pointer:coarse){.pads{display:flex}}
@media(pointer:coarse) and (orientation:portrait){main.touch{place-items:start center;padding-top:max(0px,env(safe-area-inset-top),(100dvh - 75vw - 130px)/2)}}
.card{position:fixed;inset:auto 0 0;max-height:70%;overflow:auto;display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:16px 20px;background:#16150f;touch-action:auto}
.card[hidden]{display:none}.card strong{flex:1 1 100%}
.card pre,.card textarea{flex:1 1 100%;box-sizing:border-box;margin:0;padding:10px;max-height:200px;overflow:auto;border:0;background:#000;color:inherit;font:14px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.card button,.card a{min-height:44px;padding:0 18px;border:0;border-radius:6px;background:#ffd60a;color:#0b0b0f;font:700 16px/44px system-ui,sans-serif;text-decoration:none}
:focus-visible{outline:3px solid #2f6bff;outline-offset:2px}canvas:focus-visible{outline:0}
noscript p{margin:24px}`;
const hash = (s) => crypto.createHash('sha256').update(s).digest('base64');

// Is this a game, and not a web page or a plain program? Only its own files count.
function isGame(code, modules, seen = new Set()) {
  const bare = code.replace(/"(?:[^"\\\n]|\\.)*"|\bnfa\b.*/g, (t) => (t[0] === '"' ? t : ''));
  const forks = [...bare.matchAll(/\bfork\s+"([^"\n]*)"/g)].map((m) => m[1]);
  if (forks.some((f) => ['rejabber', 'pieces'].includes(f) && !Object.hasOwn(modules, f))) return false;
  if (/\b(every_frame|draw_frame)\s*\(/.test(bare.replace(/"(?:[^"\\\n]|\\.)*"/g, '""')) || forks.includes('jbbjodot')) return true;
  return forks.some((f) => Object.hasOwn(modules, f) && !seen.has(f) && isGame(modules[f], modules, seen.add(f)));
}

// The game with the files it forks, without notes. Starts it here first, to find mistakes.
function ready(code, modules) {
  const all = Object.fromEntries(Object.entries({ ...LIBRARY, ...modules }).map(([k, v]) => [k, slim(v)]));
  code = slim(code);
  const { first } = play({ jbbj, compiler, hot, code, modules: all, seed: 1 });
  if (first.error) throw Object.assign(new Error(first.error), { line: first.line, trail: first.trail });
  const used = new Set(first.inner.labels.map((l) => l.file)), walk = (name) => { for (const st of jbbj.parse(name === null ? code : all[name])) if (st.s === 'fork' && !used.has(st.name)) { used.add(st.name); walk(st.name); } };
  walk(null);
  walk('render');
  return { code, modules: Object.fromEntries(Object.entries(all).filter(([k]) => k === 'render' || used.has(k))) };
}

// start: the last bit of script. data: JSON for it to read.
function page(about, start, data) {
  const script = [...SCRIPTS, `{\n${start}\n}`].join('\n');
  if (/<\/script|<!--|<script/i.test(script)) throw new Error('that would end the script early');
  const policy = `default-src 'none'; script-src 'sha256-${hash(script)}' 'unsafe-eval'; style-src 'sha256-${hash(CSS)}'; img-src data: blob:; base-uri 'none'; form-action 'none'`;
  return `${head(about, policy, CSS)}
<body>
<main id="game"></main>
<noscript><p>This is a game, and your browser has scripts turned off.</p></noscript>
<script type="application/json" id="program">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script>${script}</script>
</body>
</html>
`;
}
const html = (code, modules, about) => page(about, `const { name, ...program } = JSON.parse(document.getElementById('program').textContent);
gamePage({ at: document.getElementById('game'), name }).start(program);`, { name: about.title, ...ready(code, modules) });

// For yap dev: no game in it yet. The page around it sends one, and new code after that.
const waiting = () => page({ title: 'Your game' }, `const tell = (x) => parent.postMessage(x, '*');
let game = null;
addEventListener('message', (e) => {
  if (e.source !== parent) return;
  const { start, put, key, name, kept } = e.data;
  if (start) {
    game = gamePage({ at: document.getElementById('game'), name, kept, hot: jbbjHot, save: (k, v) => tell({ save: [k, v] }), failed: tell, noted: (why) => tell({ note: why || '' }) });
    game.start(start);
    tell({ playing: true });
  } else if (put) game.put(put);
  else if (key && game) document.body.dispatchEvent(new KeyboardEvent(key[0], { code: key[1], bubbles: true }));
});
addEventListener('keydown', (e) => { if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.metaKey && game) { game.again(); tell({ note: null }); } });
tell({ hello: true });`, {});
module.exports = { html, waiting, ready, isGame, LIBRARY };
