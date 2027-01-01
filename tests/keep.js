// What a game saves (jodot/keep.js), how loud it is, and carrying on after an error (jodot/run.js).
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js'), hot = require('../js/hot.js'), { play, swap, revive, inputs, pack, unpack } = require('../jodot/play.js');
const fs = require('fs'), path = require('path'), games = require('../jodot/page.js'), { window } = require('./own.js');

function check() {
  const failed = [];
  let passed = 0;
  const test = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) passed++; else failed.push(`keep: ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); };
  const modules = { render: fs.readFileSync(path.join(__dirname, '../jodot/render.jbbj'), 'utf8') };
  const given = { jbbj, compiler, hot, modules, seed: 1 }, tick = (g, held = 0) => { const r = g.tick({ held, fresh: held, x: 0, y: 0, down: false }); return r.error || r.output; };
  const page = (kept = {}) => ({ kept, sound: { volume: 1, muted: false }, load: (k) => (k in kept ? JSON.parse(kept[k]) : null), save(k, v) { if (v === null) delete kept[k]; else kept[k] = JSON.stringify(v); return true; }, level(x) { if (x) this.sound = x; return this.sound; } });
  const shills = (code, host = page(), n = 1) => { const g = play({ ...given, host, code: `${code}\nevery_frame(jb (dt) turn() bj)` }); let r = g.first.error; for (let i = 0; i < n && !r; i++) r = tick(g); return r; };

  // Comes back the same, through text.
  const ALL = '[1, 2.0, 2.5, -0.0, 1e, "é", "", bullish, rekt, [], {}, {"b": [1], "a": {"x": 2.0}}, wholes([1, -2]), decimals([1, 0.5]), bytes([0, 255]), 123456789012345678901234567890, -9007199254740992]'.replace('1e, ', '');
  const both = `allin xs = ${ALL}\njb turn() save("x", xs); allin ys = load("x"); shill $"{xs == ys} {str(xs) == str(ys)} {same(xs, ys)} {keys(ys[10])} {type(ys[11])}{type(ys[12])}{type(ys[13])}" bj`;
  test('every kind of thing', shills(both), 'bullish bullish bearish ["a", "b"] wholesdecimalsbytes');
  test('a decimal stays one', shills('jb turn() save("x", 2.0); save("y", [3.0, 3]); shill $"{load("x")} {load("y")}" bj'), '2.0 [3.0, 3]');
  test('simple things are saved as before', (() => { const p = page(); shills('jb turn() save("a", 5); save("b", 2.5); save("c", "x"); save("d", bullish) bj', p); return p.kept; })(), { a: '5', b: '2.5', c: '"x"', d: 'true' });
  test('old saves', shills('jb turn() shill [load("a"), load("b"), load("c"), load("d"), load("e")] bj', page({ a: '5', b: '2.5', c: '"x"', d: 'false' })), '[5, 2.5, "x", bearish, rekt]');
  test("changing it after doesn't change the save", shills('jb turn() allin xs = [1]; save("x", xs); push(xs, 2); allin ys = load("x"); push(ys, 3); shill load("x") bj'), '[1]');
  test('rekt forgets', (() => { const p = page({ x: '1' }); return [shills('jb turn() shill $"{save("x", rekt)} {load("x")}" bj', p), p.kept]; })(), ['bullish rekt', {}]);
  for (const [what, x, says] of [['minted', 'P(1)', 'a P. Save its parts in a bag'], ['minted inside', '[{"a": P(1)}]', 'a P. Save its parts in a bag'], ['a jb', 'floor', 'a jb'], ['in a circle', 'loop', 'something that holds itself, or lists more than 100 deep'], ['too much', 'wholes(200001)', 'more than 200000 things at once']])
    test(`can't save: ${what}`, shills(`mint P(x)\nallin loop = []\npush(loop, loop)\njb turn() save("x", ${x}) bj`), `rugged: save can't keep ${says} (line 4)`);
  test('strange saves are nothing', ['{}', '{"list":1}', '{"list":[{"zap":1}]}', '{"bag":[["a"]]}', '{"bag":[[1,2]]}', '{"wholes":[1.5]}', '{"bytes":[300]}', '{"big":"1e9"}', '{"dec":"2"}', '{"list":[],"bag":[]}', '[1]', '1e400', '9007199254740993', '{"constructor":[1]}', `${'{"list":['.repeat(200)}1${']}'.repeat(200)}`].map((s) => unpack(JSON.parse(s), jbbj.decimal)).filter((v) => v !== null), []);
  test('a page that says nothing about keeping', shills('jb turn() shill save("x", 1) bj', { save() {} }), 'bullish');
  test("a page that can't", shills('jb turn() shill save("x", 1) bj', { save: () => false }), 'bearish');

  // Sound, and recordings of it.
  const LOUD = 'every_frame(jb (dt)\n  ape pressed("left") jb set_volume(0.25) bj\n  ape pressed("right") jb mute(not muted()) bj\n  ape pressed("up") jb shill save("x", [1]) bj\n  shill $"{volume()} {muted()}"\nbj)';
  const p = page(), g = play({ ...given, host: p, code: LOUD }), out = [];
  for (let i = 0; i < 12; i++) { if (i === 2) p.level({ volume: 0.5, muted: false }); if (i === 9) p.save = () => false; out.push(tick(g, { 4: 1, 6: 2, 8: 4, 10: 4 }[i])); }
  test('the player and the rules', [out[1], out[2], out[4], out[6], out[8], out[10], p.sound], ['1.0 bearish', '0.5 bearish', '0.25 bearish', '0.25 bullish', 'bullish\n0.25 bullish', 'bearish\n0.25 bullish', { volume: 0.25, muted: true }]);
  const t = JSON.parse(JSON.stringify(g.tape)), again = play({ ...given, code: t.code, loads: t.loads, lost: t.lost, levels: t.levels }), next = inputs(t);
  test('a replay', out.map(() => again.tick(next()).output), out);
  test('out of range', [shills('jb turn() set_volume(7); shill volume(); set_volume(-1); shill volume() bj'), shills('jb turn() mute(1) bj'), shills('draw_frame(jb () 1 bj)\njb turn() shill volume() bj')], ['1.0\n0.0', 'rugged: mute needs bullish or bearish, got 1 (line 1)', '1.0']);
  const drawing = play({ ...given, code: 'draw_frame(jb () mute(bullish) bj)' }).draw();
  test('not while drawing', /mute belongs in every_frame/.test(drawing.error), true);
  const moved = revive(g.hot.text(), { ...given, code: LOUD, host: p });
  test('moves with the game', tick(moved), '0.25 bullish');
  test('and through new code', tick(swap(moved, { ...given, code: `${LOUD}\nnfa new`, host: p }).game), '0.25 bullish');

  const alone = play({ ...given, host: {}, code: LOUD });
  tick(alone, 1);
  test('without a page that keeps it', [tick(revive(alone.hot.text(), { ...given, code: LOUD })), tick(swap(alone, { ...given, code: `${LOUD}\nnfa new` }).game)], ['0.25 bearish', '0.25 bearish']);

  // ---- on a page ----
  const CRASH = 'allin n = load("n")\nallin top = load("top")\nape n == rekt jb rotate n = 0 bj\nevery_frame(jb (dt)\n  rotate n += 1\n  ape pressed("action") jb save("n", n) bj\n  ape pressed("left") jb 1 // 0 bj\nbj)';
  const own = (w, more = {}, code = CRASH) => w.ownPage({ name: 'a game', program: games.ready(code, {}), ...more }).game;
  const w = window(), game = own(w), card = () => w.buttons.splice(0).filter((b) => b.textContent !== 'Close'), crash = (x) => { w.buttons.length = 0; x.tap('left'); x.tick(); return card(); };
  game.tick(); game.tick();
  let b = crash(game);
  test('nothing saved: as before', b.map((x) => x.textContent), ['Start over']);
  b[0].onclick();
  test('starts over', [game.going, game.state.n], [true, 0]);
  for (let i = 0; i < 5; i++) game.tick();
  game.tap('action'); game.tick(); game.tick();
  b = crash(game);
  test('something saved', b.map((x) => x.textContent), ['Carry on from the last save', 'Start over without saves']);
  b[0].onclick();
  test('carries on', [game.going, game.state.n], [true, 6]);
  b = crash(game); b[1].onclick();
  test('without saves', [game.going, game.state.n, w.saved.get('jbbjodot:a game:n')], [true, 0, '6']);
  test('another visit still has them', own(w).state.n, 6);
  game.tick(); game.tap('action'); game.tick();
  test('until it saves again', own(w).state.n, 2);
  w.saved.set('jbbjodot:a game:top', '9');
  const again2 = own(w, {}, 'allin n = load("n")\nevery_frame(jb (dt) ape pressed("up") jb save("n", 50); rotate n = load("n") bj; ape pressed("left") jb 1 // 0 bj bj)');
  crash(again2)[1].onclick();
  again2.tap('up'); again2.tick();
  test('what it saves after starting without', again2.state.n, 50);
  // A finished page refuses a <style> it didn't come with, so the card can't be one.
  const strict = window(), roots = [], made = strict.document.createElement;
  strict.CSSStyleSheet = class { replaceSync(t) { this.text = t; } };
  strict.document.createElement = (tag) => { const e = made(tag); if (tag === 'style') throw new Error('refused'); e.attachShadow = () => { const r = { append() {} }; roots.push(r); return r; }; return e; };
  const broken = own(strict);
  broken.tap('left'); broken.tick();
  test('the card has its looks', roots.length === 1 && roots[0].adoptedStyleSheets[0].text.includes('position:fixed'), true);
  const visit = own(w, {}, 'allin top = load("top")\nevery_frame(jb (dt) ape pressed("left") jb 1 // 0 bj bj)');
  test('a save from another day counts', crash(visit).length, 2);

  game.volume = 0.5; game.muted = true;
  test('sound on a page', [game.volume, game.muted, own(w).volume, own(w).muted], [0.5, true, 0.5, true]);
  game.volume = 9; game.muted = false;
  test('and in range', [game.volume, own(w).muted], [1, false]);
  game.volume = 'x';
  test('not a number', game.volume, 0);
  w.saved.set('jbbjodot-sound:a game', '"odd"');
  test('strange settings', [own(w).volume, own(w).muted], [1, false]);

  const shut = window(), no = () => { throw new Error('blocked'); };
  shut.localStorage = { getItem: no, setItem: no, removeItem: no };
  const SAVES = 'allin ok = rekt\nallin n = load("n")\nevery_frame(jb (dt) ape n == rekt jb rotate ok = save("n", 5) bj bj)';
  const blocked = own(shut, {}, SAVES);
  blocked.tick();
  test('a browser that keeps nothing', [blocked.state.ok, (blocked.again(), blocked.state.n)], [false, 5]);
  const open = own(window(), {}, SAVES);
  open.tick();
  test('one that does', open.state.ok, true);
  const told = [], dev = own(shut, { keeps: false, kept: { n: null }, level: { volume: 0.5, muted: false }, save: (k, v) => told.push([k, v]), leveled: (x) => told.push(x) }, SAVES);
  dev.tick(); dev.muted = true;
  test('with yap dev', [dev.state.ok, told], [false, [['n', 5], { volume: 0.5, muted: true }]]);
  return { passed, failed };
}
module.exports = { check };
if (require.main === module) { const r = check(); console.log(r.failed.join('\n')); console.log(`${r.passed} passed, ${r.failed.length} failed`); }
