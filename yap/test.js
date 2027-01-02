// yap test: runs programs that check other ones. What they can use is in tests.jbbj.
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js'), hot = require('../js/hot.js');
const { play, pack, unpack, BUTTONS } = require('../jodot/play.js'), { LIBRARY } = require('../jodot/page.js'), { read } = require('./files.js');

const OURS = 'yap tests'; // a name nobody's file has
const MOST = 1000000; // ticks in one go, nearly five hours of play

// A value from one program for another: what's minted becomes a bag, and a jb nothing.
function plain(v, seen = new Map()) {
  if (v === null || typeof v !== 'object') return v;
  if (ArrayBuffer.isView(v)) return v.slice();
  if (seen.has(v)) return seen.get(v);
  if (Array.isArray(v)) { const to = []; seen.set(v, to); for (const x of v) to.push(plain(x, seen)); return to; }
  if (v instanceof Map) { const to = new Map(); seen.set(v, to); for (const [k, x] of v) to.set(k, plain(x, seen)); return to; }
  if (v.type && v.v) { const to = new Map(); seen.set(v, to); for (const k of v.type.fields) to.set(k, plain(v.v[`$${k}`], seen)); return to; }
  return typeof v.v === 'number' ? v : null; // a decimal, or something only its own program can use
}

// Runs one file of tests. modules: the files next to it. Gives { passed, failed, output, error,
// trail, warnings }. failed: [{ name, line, got, want }]. error: it stopped before the end.
function runTests(code, modules) {
  const all = { ...LIBRARY, ...modules, [OURS]: read('yap/tests.jbbj') }, games = [], failed = [], warnings = new Set();
  let passed = 0;
  const broke = (g, r, l, c) => c.rug(`${g.name} stopped after ${g.game.ticks} ticks. ${r.error}`, l);
  const keysOf = (keys, l, c) => {
    const names = Array.isArray(keys) ? keys : c.text(keys, 'keys', l).split(/[\s,]+/).filter(Boolean);
    return names.reduce((n, k) => { const i = BUTTONS.indexOf(c.text(k, 'keys', l)); return i < 0 ? c.rug(`there's no button "${k}". There's ${BUTTONS.join(', ')}`, l) : n | (1 << i); }, 0);
  };
  const natives = {
    tell: [4, ([ok, name, got, want], line, c) => {
      if (ok) passed++;
      else failed.push({ name: c.show(name), line, got: c.show(got), want: c.show(want) });
      return null;
    }],
    start_game: [3, ([name, seed, saves], l, c) => {
      const file = c.text(name, 'play', l).replace(/\.jbbj$/, '');
      if (!Object.hasOwn(modules, file)) c.rug(`there's no ${file}.jbbj next to this test`, l);
      const kept = new Map(), decimal = jbbj.decimal;
      for (const [k, v] of c.bag(saves, 'saves', l)) kept.set(k, pack(v, (what) => c.rug(`a game can't have saved ${what}`, l)));
      const g = { name: `${file}.jbbj`, kept, sound: { volume: 1, muted: false }, works: true, at: { x: 160, y: 120, down: false }, held: 0 };
      g.game = play({ jbbj, compiler, hot, code: modules[file], modules: all, seed: c.num(seed, 'seed', l), host: {
        load: (k) => kept.get(k) ?? null,
        save: (k, v) => { if (!g.works) return false; if (v === null) kept.delete(k); else kept.set(k, v); return true; },
        level: (next) => { if (next) g.sound = next; return g.sound; },
      } });
      for (const w of g.game.first.warnings) warnings.add(`in ${g.name}, ${jbbj.warned([w])[0]}`);
      g.saved = (k) => unpack(kept.get(k), decimal);
      if (g.game.first.error) c.rug(`${g.name} doesn't start. ${g.game.first.error}`, l);
      return games.push(g) - 1;
    }],
    run_game: [4, ([id, ticks, keys, tap], l, c) => {
      const g = games[id], n = c.num(ticks, 'ticks', l), held = keysOf(keys, l, c);
      if (!Number.isInteger(n) || n < 0 || n > MOST) c.rug(`ticks go from 0 to ${MOST}`, l);
      for (let i = 0; i < n; i++) {
        // Pressed is only for the tick it goes down. One that's still held isn't pressed again.
        const r = g.game.tick({ held, fresh: tap ? held : held & ~g.held, ...g.at });
        g.held = tap ? 0 : held;
        const bad = r.error ? r : g.game.draw();
        if (bad && bad.error) broke(g, bad, l, c);
      }
      return null;
    }],
    point_game: [4, ([id, x, y, down], l, c) => { games[id].at = { x: c.num(x, 'x', l), y: c.num(y, 'y', l), down: down === true }; return null; }],
    see_game: [2, ([id, name], l, c) => {
      const g = games[id], slots = g.game.hot.inner.slots().filter((s) => s.file.name === null), slot = slots.find((s) => s.name === c.text(name, 'see', l));
      return slot ? plain(slot.get()) : c.rug(`${g.name} has no '${name}'${c.suggest(name, slots.map((s) => s.name))}`, l);
    }],
    saved_game: [2, ([id, name], l, c) => games[id].saved(c.text(name, 'saved', l))],
    storage_game: [2, ([id, works]) => { games[id].works = works === true; return null; }],
    sound_game: [3, ([id, volume, muted], l, c) => {
      const g = games[id];
      if (volume !== null) g.sound = { ...g.sound, volume: c.num(volume, 'volume', l) };
      if (muted !== null) g.sound = { ...g.sound, muted: muted === true };
      return new Map([['volume', c.dec(g.sound.volume)], ['muted', g.sound.muted]]);
    }],
  };
  // The line is the one in the test that asked, not the one in tests.jbbj.
  for (const k in natives) { const [n, f] = natives[k]; natives[k] = [n, (args, l, c) => f(args, c.lines()[0] ?? l, c)]; }
  const r = jbbj.start(code, { natives, modules: all, prelude: OURS, compiler, liquidity: 1e9, seed: 1 });
  // A test that forks part of a game can have names in it that only the game has.
  for (const w of jbbj.warned(r.warnings.filter((x) => !x.elsewhere))) warnings.add(w);
  return { passed, failed, warnings: [...warnings], output: r.output, error: r.error, trail: r.trail.filter((t) => !/ of yap tests$/.test(t.line)) };
}
module.exports = { runTests };
