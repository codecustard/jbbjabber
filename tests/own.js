// Games on a page of their own: jodot/inside.js puts everything in one file, and jodot/own.js
// is the page's way in. That one runs here on a stand-in for a browser.
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const { inside, Missing, asText, asScript } = require('../jodot/inside.js'), games = require('../jodot/page.js');
const here = (...p) => path.join(__dirname, '..', ...p), read = (...p) => fs.readFileSync(here(...p), 'utf8');

// A window with only what these scripts use. turn(ms) is one screen refresh.
function window() {
  const ears = {}, frames = [], buttons = []; // buttons: every one that's made
  let now = 0;
  const on = (k, f) => (ears[k] ||= []).push(f), saved = new Map();
  const w = { console, performance: { now: () => now }, btoa, atob, WebAssembly, FinalizationRegistry, addEventListener: on, document: { addEventListener() {}, hidden: false, createElement: (tag) => { const e = { getContext: () => null, attachShadow: () => ({ append() {} }), append() {}, remove() {} }; if (tag === 'button') buttons.push(e); return e; }, body: { append() {} } },
    localStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k) }, requestAnimationFrame: (f) => frames.push(f), cancelAnimationFrame: (n) => { if (n) frames[n - 1] = null; },
    AudioContext: class { constructor() { throw new Error('no sound'); } } };
  w.self = w.window = w;
  vm.createContext(w);
  for (const f of ['js/shader.js', 'js/jbbj.js', 'js/wasm.js', 'js/compile.js', 'js/hot.js', 'jodot/gpu.js', 'jodot/sound.js', 'jodot/glb.js', 'jodot/keep.js', 'jodot/play.js', 'jodot/run.js', 'jodot/own.js']) vm.runInContext(read(f), w, { filename: f });
  return Object.assign(w, { saved, buttons, turn(ms = 1000 / 60) { now += ms; for (const f of frames.splice(0)) if (f) f(now); }, key(kind, code) { for (const f of ears[kind] || []) f({ code, target: {}, preventDefault() {} }); } });
}

function check() {
  const failed = [];
  let passed = 0;
  const test = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) passed++; else failed.push(`own: ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); };

  // ---- everything in one file ----
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'own-')), put = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s); };
  try {
    const HARD = 'let a = "100% #1 é \u2028 😀 </script> & \'x\'";\n// two lines\n\tlet b = `\\n`;';
    test('text as an address', decodeURIComponent(asText(HARD, 'text/javascript').split(',').slice(1).join(',')), HARD);
    test('and nothing in it that ends it early', /["<>\n#&]/.test(asText(HARD, 'x').slice(5)), false);
    put('lib/a.js', 'import { b } from "./b.js";\nexport * from \'../c.js\';\nimport(\'./b.js\');\nexport const a = b;');
    put('lib/b.js', 'import { a } from "./a.js"; export const b = 1;');
    put('c.js', 'export const c = "from ./x.js";');
    put('plain.js', HARD); put('pic.png', Buffer.from([1, 2, 255])); put('look.css', '@import "more.css";p{background:url(pic.png)}\n/* two\nlines */');  put('more.css', 'b{color:red}');
    const PAGE = '<!DOCTYPE html>\n<html>\n<head lang="en">\n<link rel="stylesheet" href="look.css">\n<link rel="preconnect" href="https://x.example">\n<style>i{background:url("pic.png")}</style>\n<script type="importmap">\n{ "imports": { "a": "./lib/a.js" } }\n</script>\n<script src="plain.js"></script>\n<!-- <script src="nope.js"></script> -->\n</head>\n<body>\n<img alt="a" src=\'pic.png\'>\n<script type="module">\nimport { a } from "a";\nimport "./c.js";\nhere();\n</script>\n<a href="https://fine.example">a link</a>\n</body>\n</html>';
    const away = [], made = inside(PAGE, dir, '<FIRST>', (to) => away.push(to)), line = (s, x) => s.slice(0, s.indexOf(x)).split('\n').length;
    test('nothing from outside', away, []);
    test('lines stay where they are', [line(made, 'here()'), made.split('\n').length], [line(PAGE, 'here()'), PAGE.split('\n').length]);
    test('ours comes first', made.indexOf('<FIRST>'), made.indexOf('<head lang="en">') + '<head lang="en">'.length);
    const map = JSON.parse(/const t=(\{.*?\}),i=\{/.exec(made)[1]), text = (k) => map[k].split('\n//# sourceURL=')[0];
    const names = Object.keys(map).sort(), [b, c] = ['b.js', 'c.js'].map((f) => names.find((n) => n.endsWith(f)));
    test('one importmap, with every module once', [names.length, made.split('importmap').length, text('a') !== map.a && map.a.endsWith('=a.js')], [3, 2, true]);
    test('modules find each other', [text('a'), text(b), text(c)], [`import { b } from "${b}";\nexport * from '${c}';\nimport('${b}');\nexport const a = b;`, 'import { a } from "a"; export const b = 1;', 'export const c = "from ./x.js";']);
    test('in the page too', made.includes(`import "${c}";`), true);
    test('pictures', made.split('data:image/png;base64,AQL/').length >= 3, true);
    test('styles, and the ones they import', made.includes('<style>b{color:red}p{background:url("data:image/png;base64,AQL/")} /* two lines */</style>'), true);
    // claude.ai and others refuse these.
    test('no script, style or module has an address', /<(script|link)[^>]*\s(src|href)=/.test(made.replace(/<!--[^]*?-->/g, '')), false);
    const ran = [], page = { document: { createElement: () => ({}), head: { append: (s) => ran.push(s.textContent) } } };
    vm.runInNewContext(/<script>(.*?)<\/script>/.exec(asScript(HARD, 'a b.js'))[1], page);
    test('a script comes out as it went in', ran, [`${HARD}\n//# sourceURL=a_b.js`]);
    test('in order, where it was', [made.indexOf('sourceURL=plain.js') > made.indexOf('<style>'), made.indexOf('sourceURL=plain.js') < made.indexOf('<body>')], [true, true]);
    test('defer, and modules in files', [inside('<script defer src="plain.js"></script>', dir, '', () => {}).includes('DOMContentLoaded'), /<script type="module">import "inside:0:b.js"<\/script>/.test(inside('<script type="module" src="./lib/b.js"></script>', dir, '', () => {}))], [true, true]);
    put('round.css', '@import url(round.css) print;\na{content:"x"}'); put('wide.css', '@import "more.css" (min-width:9px);');
    test('styles in a circle, and only for some screens', [inside('<link rel=stylesheet href=round.css>', dir, '', () => {}), inside('<link rel="stylesheet" href="wide.css" media="screen">', dir, '', () => {})], ['<!DOCTYPE html><style>@media print{} a{content:"x"}</style>', '<!DOCTYPE html><style media="screen">@media (min-width:9px){b{color:red}}</style>']);
    test('links and comments stay', [made.includes('href="https://fine.example"'), made.includes('<!-- <script src="nope.js"></script> -->'), made.includes('preconnect')], [true, true, false]);
    for (const [what, html, to] of [['a script', '<script src="https://x.example/a.js"></script>', 'https://x.example/a.js'], ['a style', '<link rel=stylesheet href="//x.example/a.css">', '//x.example/a.css'], ['an importmap', '<script type="importmap">{"imports":{"three":"https://x.example/t.js"}}</script>', 'https://x.example/t.js'], ['an import', '<script type="module">import "https://x.example/t.js"</script>', 'https://x.example/t.js'], ['a font', '<style>@import url(https://x.example/f);</style>', 'https://x.example/f'], ['a style from a style', '<style>@import "https://x.example/g";</style>', 'https://x.example/g']]) {
      const out = [];
      inside(html, dir, '', (x) => out.push(x));
      test(`from outside: ${what}`, out, [to]);
    }
    const says = (html) => { try { inside(html, dir, '', () => {}); return null; } catch (e) { if (!(e instanceof Missing)) throw e; return e.message; } };
    test('a file that is missing', says('<script src="./gone.js"></script>'), "The page needs ./gone.js, and it isn't there.");
    test('a folder in the importmap', says('<script type="importmap">{"imports":{"t/":"./t/"}}</script>'), 'The importmap\'s "t/" is a whole folder. Name each file, like "t/file.js".');
    test('a page with no head', inside('<p>hi', dir, '<FIRST>', () => {}), '<!DOCTYPE html><FIRST><p>hi');
    const CODE = 'allin x = 1\nevery_frame(jb (dt) rotate x += 1 bj)';
    let word = null;
    try { games.own('<script src="https://x.example/a.js"></script>', path.join(dir, 'p.html'), CODE, {}, 'x'); } catch (e) { word = e.message; }
    test('a finished page has it all', word, 'The page loads https://x.example/a.js from somewhere else. Save that file next to your page, and use its name instead.');
    const done = games.own('<head><title></script></title></head>', path.join(dir, 'p.html'), 'allin x = "</script><!--"\nevery_frame(jb (dt) x bj)', {}, '</script>');
    test('text in the code can\'t end a script', [done.split('<!--').length, done.split('</script>').length], [1, 4]);
    test('the example', [/(src|href)="(?!data:)/.test(games.own(read('jodot/three/box.html'), here('jodot/three/box.html'), read('jodot/three/box.jbbj'), {}, 'box')), read('jodot/three/box.html').includes(read('jodot/three/LICENSE').replace(/\r\n/g, '\n').trim())], [false, true]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }

  // ---- the way in ----
  const w = window(), said = [];
  const make = (code, more = {}) => w.ownPage({ name: 'test', program: games.ready(code, {}), failed: (x) => said.push(x.error), noted: (x) => said.push(x), ...more });
  const CODE = (by, extra = '') => `mint P(x, name = "a", jump = rekt)\nallin n = 0\nallin big = 2.0\nallin huge = 99999999999999999999\nallin me = P(1.0)\nallin all = [1, "b", bullish, rekt, {"k": P(2)}]\nallin few = wholes([1, 2])\nallin f = jb () cashout 1 bj\nallin keys = ""\nallin loop = []\npush(loop, loop)\nrotate px[5] = 7\nevery_frame(jb (dt)\n  rotate n += ${by}\n  rotate me.x += 0.5\n  rotate keys = ""\n  airdrop k in ["left", "action"] jb ape key(k) jb rotate keys += k bj; ape pressed(k) jb rotate keys += "!" bj bj\n  rotate keys += str(pointer().x)\n  ${extra}\nbj)`;
  const own = make(CODE(1)), { game } = own, seen = [];
  game.on('swap', () => seen.push('swap')); game.on('start', () => seen.push('start'));
  const s = () => JSON.parse(JSON.stringify({ n: game.state.n, big: game.state.big, me: game.state.me, all: game.state.all, few: [...game.state.few] }));
  test('reads the game', s(), { n: 0, big: 2, me: { x: 1, name: 'a', jump: null }, all: [1, 'b', true, null, { k: { x: 2, name: 'a', jump: null } }], few: [1, 2] });
  test('odd things', [game.state.huge, game.state.f === undefined, ((x) => x[0] === x)(game.state.loop), game.state.nope === undefined, game.px[5]], [1e20, true, true, true, 7]);
  test('only its own names', Object.keys(game.state).includes('inks'), false);
  test('a turn', [game.tick(), game.state.n, game.state.me.x], [true, 1, 1.5]);
  game.press('left'); game.point(33.25, 1, true); game.tick();
  test('a button', game.state.keys, 'left!33.25');
  game.tick();
  test('held', game.state.keys, 'left33.25');
  game.press('action'); game.release('action'); game.release('left'); game.tick();
  test('down and up between turns', game.state.keys, '!33.25');
  game.tick({ held: 1, fresh: 1, x: 5 });
  test('a turn with its own input', game.state.keys, 'left!5.0');
  let word = null;
  try { game.press('a'); } catch (e) { word = e.message; }
  test('no such button', word, 'there\'s no button "a". There\'s left, right, up, down, action');
  game.keyboard(); w.key('keydown', 'KeyA'); game.tick();
  test('the keyboard', game.state.keys, 'left!33.25');
  w.key('keyup', 'KeyA'); game.tick();
  test('let go', game.state.keys, '33.25');
  game.tap('action'); game.tick();
  test('a tap', game.state.keys, '!33.25');

  own.put(games.ready(CODE(100), {}));
  game.tick();
  test('new code', [game.state.n, seen, said], [108, ['swap'], [null]]);
  own.put(games.ready(CODE(1, 'nope()'), {}));
  test('new code that breaks', [game.tick(), game.tick(), game.state.n, said.at(-1)], [false, true, 209, "rugged: 'nope' was never real (line 19)"]);
  const text = own.text(), moved = make(CODE(100), { from: text }).game;
  test('moves to another page', [moved.state.n, moved.state.me.x, moved.tick(), moved.state.n], [209, game.state.me.x, true, 309]);
  test('text for other code starts over', make(CODE(100).replace('allin few', 'allin more = []\nallin few'), { from: text }).game.state.n, 0);
  game.again();
  test('again', [game.state.n, seen.at(-1)], [0, 'start']);

  const many = said.length, g3 = make('allin n = 0\nevery_frame(jb (dt) rotate n += 1; ape n == 2 jb nope() bj bj)').game;
  g3.play(() => {});
  for (let i = 0; i < 6; i++) w.turn();
  test('a game that stopped', [g3.going, g3.tick(), g3.state.n, said.length - many], [false, false, 2, 1]);

  let secs = [], bad = false;
  const g2 = make(CODE(1)).game;
  g2.play((t) => { secs.push(Math.round(t * 1000)); if (bad) throw new Error('mine'); });
  for (let i = 0; i < 4; i++) w.turn();
  test('plays by itself', [g2.state.n, secs], [4, [0, 17, 17, 17]]);
  w.turn(1000);
  test('a slow picture', g2.state.n, 8);
  bad = true;
  let threw = 0;
  for (let i = 0; i < 3; i++) try { w.turn(); } catch { threw++; }
  test('the same mistake is said once, and the rules go on', [threw, g2.state.n], [1, 11]);
  return { passed, failed };
}
module.exports = { check, window };
if (require.main === module) { const r = check(); console.log(r.failed.join('\n')); console.log(`${r.passed} passed, ${r.failed.length} failed`); }
