// The way in for a page that draws a game itself, with three.js or anything else. It's there
// as `game` before the page's own scripts run. jodot/README.md says how to use it.
(function (root) {
  // A value from the game as plain JavaScript: numbers, text, lists and objects. Packed lists
  // are the game's own, so read those and don't write in them.
  function plain(v, seen = new Map()) {
    if (typeof v === 'bigint') return Number(v);
    if (v === null || typeof v !== 'object' || ArrayBuffer.isView(v)) return v;
    if (seen.has(v)) return seen.get(v);
    if (Array.isArray(v)) { const to = []; seen.set(v, to); for (const x of v) to.push(plain(x, seen)); return to; }
    if (v instanceof Map) { const to = {}; seen.set(v, to); for (const [k, x] of v) to[k] = plain(x, seen); return to; }
    if (v.type && v.v) { const to = {}; seen.set(v, to); for (const k of v.type.fields) to[k] = plain(v.v[`$${k}`], seen); return to; }
    return typeof v.v === 'number' ? v.v : undefined; // a decimal, or a jb, which a page can't use
  }

  function ownPage({ program, from = null, ...rest }) {
    const hands = root.gameHands(), clock = root.gameClock(), ears = { swap: [], start: [] };
    let state = {}, draw = null, last = 0, raf = 0, broken = false, spent = 0;
    const run = root.gameRun({ ...rest, hot: root.jbbjHot, began(g, how) {
      // A name reads what's in the game at that moment.
      state = {};
      if (g.hot) for (const s of g.hot.inner.slots()) if (s.file.name === null) Object.defineProperty(state, s.name, { enumerable: true, get: () => plain(s.get()) });
      if (how === 'start') hands.clear();
      clock.reset();
      if (ready) for (const f of ears[how]) f();
    } });
    let ready = false;
    const game = {
      get state() { return state; },
      get px() { return run.game.px; },
      get going() { return run.going; },
      get spent() { return spent; }, // ms the rules take for a picture, lately
      press: hands.press, release: hands.release, tap: hands.tap, point: hands.point, keyboard: hands.keyboard,
      // One turn, a 60th of a second. For a page with a loop of its own. Gives whether it ran.
      tick(input) { return run.going && run.tick(input ? { held: 0, fresh: 0, x: 0, y: 0, down: false, ...input } : hands.take()); },
      // Runs the game, and calls f(seconds since the last one) for every picture. slowest: down to
      // how many pictures a second the game keeps real time. Under that it goes in slow motion.
      play(f, { slowest = 15 } = {}) {
        draw = f;
        clock.allow(slowest === 15 ? 4 : root.jodot.RATE / Math.max(1, slowest) + 1);
        cancelAnimationFrame(raf);
        const step = (t) => {
          raf = requestAnimationFrame(step); // first, so one bad picture isn't the end
          const before = performance.now();
          for (let n = clock.due(t); n > 0 && run.going && run.tick(hands.take()); n--);
          spent = spent * 0.9 + (performance.now() - before) * 0.1;
          const secs = last ? Math.min(0.1, (t - last) / 1000) : 0;
          last = t;
          // The same mistake in every picture only needs saying once.
          if (!broken) { broken = true; draw(secs); broken = false; } else try { draw(secs); broken = false; } catch { /* said already */ }
        };
        raf = requestAnimationFrame(step);
      },
      // The whole game's sound, from 0 to 1, and off or on. Remembered for next time.
      get volume() { return run.level().volume; }, set volume(v) { run.level({ volume: v }); },
      get muted() { return run.level().muted; }, set muted(on) { run.level({ muted: on }); },
      // 'swap': new code is in, and everything stayed. 'start': it began again.
      on(what, f) { if (!ears[what]) throw new Error(`there's no "${what}". There's swap and start`); ears[what].push(f); },
      again: run.again,
    };
    run.start(program, from);
    ready = true;
    return { game, put: run.put, text: run.text };
  }
  root.ownPage = ownPage;
})(self);
