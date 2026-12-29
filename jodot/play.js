// Runs a JBBJodot game one tick at a time, and records it. No screen or browser
// needed, so the same run can be replayed and checked anywhere.
//
// A tick is always 1/60 of a second of game time. What a game does depends only on
// its code, its seed, the buttons and pointer at each tick, and what load() gave it.
// That's all a recording holds.
(function (root) {
  const RATE = 60, W = 320, H = 240;
  const BUTTONS = ['left', 'right', 'up', 'down', 'action'];
  const REST = { held: 0, fresh: 0, x: 160, y: 120, down: false }; // held and fresh: one bit a button

  // One number for everything on screen.
  function hash(px) {
    let h = 0x811c9dc5;
    if (px) for (let i = 0; i < px.length; i++) h = Math.imul(h ^ px[i], 0x01000193);
    return h >>> 0;
  }

  // jbbj, compiler; code; modules: { render, ... }; seed;
  // host: what the page does with it, all optional: beep(pitch, secs), save(k, v),
  // give(name, text): text for the player to copy,
  // load(k), gpu(shader, inputs, px): draws and gives true, or false if it can't;
  // loads: from a recording, instead of calling host.load.
  function play({ jbbj, compiler, code, modules, seed = Math.floor(Math.random() * 2 ** 53), host = {}, loads = null }) {
    const game = { px: null, ticks: 0, hash: () => hash(game.px) };
    const tape = { seed, code, loads: [], inputs: [], ticks: 0 };
    let frame = null, later = [], input = REST, loaded = 0;

    const button = (k, what, l, c) => {
      const i = BUTTONS.indexOf(c.text(k, what, l));
      return i < 0 ? c.rug(`${what} knows left, right, up, down and action, not "${k}"`, l) : 1 << i;
    };
    const natives = {
      every_frame: [1, ([f], l, c) => { frame = c.jb(f, 'every_frame', l); return null; }],
      after: [2, ([secs, f], l, c) => {
        if (later.length >= 1000) c.rug('too many things waiting', l);
        later.push({ at: game.ticks + Math.max(1, Math.ceil(c.num(secs, 'after', l) * RATE - 1e-6)), f: c.jb(f, 'after', l) });
        return null;
      }],
      screen: [1, ([list], l, c) => {
        if (c.list(list, 'screen', l).length !== W * H) c.rug(`the screen needs ${W * H} pixels`, l);
        game.px = list;
        return null;
      }],
      shade: [2, ([look, inputs], l, c) => {
        const s = c.shader(look, 'paint', l), given = c.list(inputs, 'paint', l), { px } = game;
        if (s.returns !== 'color') c.rug(`paint needs a shader that cashes out rgb, and ${s.name} doesn't`, l);
        if (s.params.length < 2 || s.params[0] !== 'decimal' || s.params[1] !== 'decimal') c.rug(`paint needs ${s.name} to start with x and y`, l);
        if (given.length !== s.params.length - 2) c.rug(`${s.name} needs ${s.params.length - 2} inputs after x and y, got ${given.length}`, l);
        const numbers = given.map((v, i) => {
          if (s.params[i + 2] === 'bool') return typeof v === 'boolean' ? Number(v) : c.rug(`${s.name} needs bullish or bearish for input ${i + 1}`, l);
          return c.num(v, s.name, l);
        });
        if (!px || (host.gpu && host.gpu(s, numbers, px))) return null;
        // No graphics card. Four by four blocks, or it would be far too slow.
        const N = 4, out = [];
        for (let y = 0; y < H; y += N) for (let x = 0; x < W; x += N) out.push(c.call(look, [c.dec(x), c.dec(y), ...given], l));
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px[y * W + x] = out[Math.floor(y / N) * (W / N) + Math.floor(x / N)];
        return null;
      }],
      key: [1, ([k], l, c) => (input.held & button(k, 'key', l, c)) !== 0],
      pressed: [1, ([k], l, c) => (input.fresh & button(k, 'pressed', l, c)) !== 0],
      pointer: [0, (_, l, c) => new Map([['x', c.dec(input.x)], ['y', c.dec(input.y)], ['down', input.down]])],
      beep: [2, ([hz, secs], l, c) => {
        const pitch = c.num(hz, 'beep', l), length = c.num(secs, 'beep', l);
        if (host.beep) host.beep(Math.min(8000, Math.max(20, pitch)), Math.min(2, Math.max(0.01, length)));
        return null;
      }],
      give: [2, ([name, text], l, c) => {
        c.text(name, 'give', l); c.text(text, 'give', l);
        if (text.length > 200000) c.rug('give takes up to 200000 characters', l);
        if (host.give) host.give(name, text);
        return null;
      }],
      save: [2, ([k, v], l, c) => {
        c.text(k, 'save', l);
        if (typeof v !== 'number' && typeof v !== 'string' && typeof v !== 'boolean') c.rug('save keeps a whole num, a str or a bool', l);
        if (host.save) host.save(k, v);
        return null;
      }],
      load: [1, ([k], l, c) => {
        c.text(k, 'load', l);
        const v = loads ? loads[loaded++] ?? null : (host.load ? host.load(k) : null) ?? null;
        tape.loads.push(v);
        return v;
      }],
    };

    const session = jbbj.start(code, { natives, modules, prelude: 'render', compiler, liquidity: 3e7, seed });
    Object.assign(game, {
      tape, first: session,
      // Is there anything left to do?
      alive: () => !session.error && Boolean(frame || later.length),
      // One tick with these buttons and pointer. Gives { output, error, line, trail }.
      tick(now = REST) {
        // Whole quarters of a pixel, so a recording holds exactly what the game saw.
        input = { ...now, x: Math.round(now.x * 4) / 4, y: Math.round(now.y * 4) / 4 };
        const row = [input.held, input.fresh, input.x, input.y, Number(input.down)], was = tape.inputs[tape.inputs.length - 1];
        if (!was || row.some((v, i) => v !== was[i + 1])) tape.inputs.push([game.ticks, ...row]);
        tape.ticks = ++game.ticks;
        const due = later.filter((x) => x.at <= game.ticks).sort((a, b) => a.at - b.at);
        later = later.filter((x) => x.at > game.ticks);
        const calls = due.map((x) => [x.f, []]);
        if (frame) calls.push([frame, [jbbj.decimal(1 / RATE)]]);
        let r = { output: '', error: null, line: null, trail: [] };
        for (const [f, args] of calls) {
          const before = r.output;
          r = session.callAgain(f, args);
          r.output = [before, r.output].filter(Boolean).join('\n');
          if (r.error) break;
        }
        return r;
      },
    });
    return game;
  }

  // Goes through a recording's inputs in order, one a tick.
  function inputs(tape) {
    let at = 0, tick = 0;
    return () => {
      while (at + 1 < tape.inputs.length && tape.inputs[at + 1][0] <= tick) at++;
      tick++;
      const row = tape.inputs[at];
      return row ? { held: row[1], fresh: row[2], x: row[3], y: row[4], down: Boolean(row[5]) } : REST;
    };
  }

  // A made-up player, for tests: the same seed always plays the same way.
  function robot(seed) {
    let s = seed | 0, now = REST;
    const roll = (n) => { s = (Math.imul(s, 1103515245) + 12345) | 0; return ((s >>> 16) & 0x7fff) % n; };
    return (tick) => {
      const held = tick % 20 ? now.held : 1 << roll(5);
      const down = tick % 45 ? now.down : roll(3) === 0;
      now = { held, fresh: held & ~now.held, x: tick % 9 ? now.x : roll(1280) / 4, y: tick % 9 ? now.y : roll(960) / 4, down };
      return now;
    };
  }

  const api = { play, inputs, robot, hash, BUTTONS, RATE };
  if (typeof module !== 'undefined') module.exports = api;
  else root.jodot = api;
})(typeof self !== 'undefined' ? self : this);
