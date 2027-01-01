// Runs a JBBJodot game one tick at a time, and records it. No screen or browser
// needed, so the same run can be replayed and checked anywhere.
//
// A tick is always 1/60 of a second of game time. What a game does depends only on
// its code, its seed, the buttons and pointer at each tick, and what load() gave it.
// That's all a recording holds.
(function (root) {
  const { pack, unpack } = typeof module !== 'undefined' ? require('./keep.js') : root.jodotKeep;
  const RATE = 60, W = 320, H = 240;
  const BUTTONS = ['left', 'right', 'up', 'down', 'action'];
  const WAVES = ['square', 'saw', 'triangle', 'sine', 'noise'];
  const between = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const waveOf = (v, what, l, c) => (WAVES.includes(c.text(v, what, l)) ? v : c.rug(`no such wave: "${v}". There's square, saw, triangle, sine and noise`, l));
  // One part of a sound, from the bag a game gives, with everything filled in and kept in range.
  const PARTS = ['wave', 'from', 'to', 'secs', 'fade', 'volume', 'delay'];
  function part(bag, l, c) {
    for (const k of bag.keys()) if (!PARTS.includes(k)) c.rug(`a sound has no "${k}". It has ${PARTS.join(', ')}`, l);
    const get = (k, or, lo, hi) => between(bag.has(k) ? c.num(bag.get(k), `a sound's ${k}`, l) : or, lo, hi);
    const wave = bag.has('wave') ? waveOf(bag.get('wave'), "a sound's wave", l, c) : 'square';
    const from = get('from', wave === 'noise' ? 1000 : 440, 20, 12000), secs = get('secs', 0.2, 0.01, 4);
    return { wave, from, to: get('to', from, 20, 12000), secs, fade: get('fade', secs, 0, secs), volume: get('volume', 0.5, 0, 1), delay: get('delay', 0, 0, 4) };
  }
  const REST = { held: 0, fresh: 0, x: 160, y: 120, down: false }; // held and fresh: one bit a button

  // One number for everything on screen.
  function hash(px) {
    let h = 0x811c9dc5;
    if (px) for (let i = 0; i < px.length; i++) h = Math.imul(h ^ px[i], 0x01000193);
    return h >>> 0;
  }

  // jbbj, compiler; code; modules: { render, ... }; seed;
  // host: what the page does with it, all optional: beep(pitch, secs), save(k, v),
  // sound(part), hum(name, wave, pitch, volume),
  // give(name, text): text for the player to copy,
  // giveModel(name, { points, normals, colors, faces }): a 3D model to download,
  // level(next): how loud, as { volume, muted }, to change with next; save gives false if it
  // can't be kept for next time, and its v is ready for JSON, or null to forget k;
  // load(k), gpu(shader, inputs, px): draws and gives true, or false if it can't;
  // loads, lost, levels: from a recording, instead of asking the host;
  // hot: js/hot.js, for a game that swap can put new code in.
  function play({ jbbj, compiler, code, modules, seed = Math.floor(Math.random() * 2 ** 53), host = {}, loads = null, lost = [], levels = null, hot = null }) {
    const game = { px: null, ticks: 0,
      // With a draw_frame, how the screen got here depends on the device. So it's drawn
      // fresh from the game as it stands, and then put back.
      hash() {
        if (!drawer || !game.px) return hash(game.px);
        const was = [...game.px];
        game.px.fill(0);
        game.draw();
        const h = hash(game.px);
        was.forEach((c, i) => { game.px[i] = c; });
        return h;
      } };
    const tape = { seed, code, loads: [], lost: [], levels: [], inputs: [], ticks: 0 };
    let level = { volume: 1, muted: false }, saves = 0, turned = 0;
    // How loud it is can change from outside, by the player. So it's looked up once a tick, and recorded.
    const hear = () => {
      const now = levels ? levels.filter(([t]) => t <= game.ticks).slice(turned) : host.level ? [host.level()].map((x) => [0, x.volume, x.muted]) : [];
      if (levels) turned += now.length;
      for (const [, volume, muted] of now) if (volume !== level.volume || muted !== level.muted) { level = { volume, muted }; tape.levels.push([game.ticks, volume, muted]); if (levels && host.level) host.level(level); }
    };
    hear();
    const turn = (next) => { level = { ...level, ...next }; if (host.level) host.level(level); return null; };
    let frame = null, drawer = null, drawing = false, later = [], input = REST, loaded = 0;
    let hums = new Set();

    const button = (k, what, l, c) => {
      const i = BUTTONS.indexOf(c.text(k, what, l));
      return i < 0 ? c.rug(`${what} knows left, right, up, down and action, not "${k}"`, l) : 1 << i;
    };
    const natives = {
      every_frame: [1, ([f], l, c) => { frame = c.jb(f, 'every_frame', l); return null; }],
      draw_frame: [1, ([f], l, c) => { drawer = c.jb(f, 'draw_frame', l); return null; }],
      after: [2, ([secs, f], l, c) => {
        if (later.length >= 1000) c.rug('too many things waiting', l);
        later.push({ at: game.ticks + Math.max(1, Math.ceil(c.num(secs, 'after', l) * RATE - 1e-6)), f: c.jb(f, 'after', l) });
        return null;
      }],
      screen: [1, ([list], l, c) => {
        if ((list instanceof Int32Array ? list : c.list(list, 'screen', l)).length !== W * H) c.rug(`the screen needs ${W * H} pixels`, l);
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
      sound: [1, ([x], l, c) => {
        const parts = Array.isArray(x) ? x : [x];
        if (parts.length > 8) c.rug('a sound has up to 8 parts', l);
        const ready = parts.map((p) => part(c.bag(p, 'sound', l), l, c));
        if (host.sound) ready.forEach((p) => host.sound(p));
        return null;
      }],
      hum: [4, ([name, wave, pitch, volume], l, c) => {
        c.text(name, 'hum', l);
        const w = waveOf(wave, 'hum', l, c), p = between(c.num(pitch, 'hum', l), 20, 12000), v = between(c.num(volume, 'hum', l), 0, 1);
        if (v > 0) hums.add(name); else hums.delete(name);
        if (hums.size > 4) c.rug('only 4 hums at a time', l);
        if (host.hum) host.hum(name, w, p, v);
        return null;
      }],
      give: [2, ([name, text], l, c) => {
        c.text(name, 'give', l); c.text(text, 'give', l);
        if (text.length > 200000) c.rug('give takes up to 200000 characters', l);
        if (host.give) host.give(name, text);
        return null;
      }],
      give_model: [2, ([name, parts], l, c) => {
        c.text(name, 'give_model', l);
        const p = c.list(parts, 'give_model', l), [points, normals, colors, faces] = p, many = points && points.length;
        const fits = p.length === 4 && points instanceof Float64Array && normals instanceof Float64Array && faces instanceof Int32Array && Array.isArray(colors)
          && many > 0 && many % 3 === 0 && normals.length === many && colors.length === many / 3 && faces.length > 0 && faces.length % 4 === 0
          && colors.every((x) => Number.isInteger(x) && x >= 0 && x <= 0xffffff) && faces.every((x, i) => i % 4 === 3 || (x >= 0 && x < many / 3));
        if (!fits) c.rug('give_model needs what clay.parts(model) gives', l);
        if (host.giveModel) host.giveModel(name, { points, normals, colors, faces });
        return null;
      }],
      save: [2, ([k, v], l, c) => {
        c.text(k, 'save', l);
        const packed = v === null ? null : pack(v, (what) => c.rug(`save can't keep ${what}`, l)), n = saves++;
        const kept = loads ? !lost.includes(n) : !host.save || host.save(k, packed) !== false;
        if (!kept) tape.lost.push(n);
        return kept;
      }],
      load: [1, ([k], l, c) => {
        c.text(k, 'load', l);
        const v = loads ? loads[loaded++] ?? null : (host.load ? host.load(k) : null) ?? null;
        tape.loads.push(v);
        return unpack(v, jbbj.decimal);
      }],
      volume: [0, () => jbbj.decimal(level.volume)],
      set_volume: [1, ([v], l, c) => turn({ volume: between(c.num(v, 'set_volume', l), 0, 1) })],
      muted: [0, () => level.muted],
      mute: [1, ([on], l, c) => (typeof on === 'boolean' ? turn({ muted: on }) : c.rug(`mute needs bullish or bearish, got ${c.show(on)}`, l))],
    };

    // draw_frame runs as often as the screen can show it, which differs between devices.
    // So nothing in it may change how the game goes, or a recording would come out different.
    for (const k of ['every_frame', 'draw_frame', 'after', 'pressed', 'beep', 'sound', 'hum', 'give', 'give_model', 'save', 'load', 'set_volume', 'mute']) {
      const [n, f] = natives[k];
      natives[k] = [n, (args, l, c) => (drawing ? c.rug(`${k} belongs in every_frame. draw_frame is only for drawing`, l) : f(args, l, c))];
    }

    const session = jbbj.start(code, { natives, modules, prelude: 'render', compiler, liquidity: compiler ? 1e8 : 3e7, seed, ...(hot ? { hot } : {}) });
    Object.assign(game, {
      tape, first: session, draws: Boolean(drawer),
      // Is there anything left to do?
      alive: () => !session.error && Boolean(frame || drawer || later.length),
      // Draws the picture, for games with a draw_frame. Once per screen refresh is enough,
      // however many ticks went by. Gives the same as tick, or null if there's nothing to do.
      draw() {
        if (!drawer || session.error) return null;
        drawing = true;
        try { return session.callAside(drawer, [], game.ticks); } finally { drawing = false; }
      },
      // One tick with these buttons and pointer. Gives { output, error, line, trail }.
      tick(now = REST) {
        // Whole quarters of a pixel, so a recording holds exactly what the game saw.
        hear();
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
    const begun = tape.loads.length, lostThen = [...tape.lost], levelsThen = [...tape.levels]; // how many of them it asked for while starting
    if (session.inner) {
      game.hot = {
        ...hot.watch(session, {
          frame: { get: () => frame, set: (f) => { frame = f; } },
          drawer: { get: () => drawer, set: (f) => { drawer = f; game.draws = Boolean(f); } },
          screen: { get: () => game.px, set: (px) => { game.px = px; } },
        }),
        rest: () => ({ later, hums, ticks: game.ticks, level }),
        // What was waiting when the code began is long done. What's waiting now carries on.
        take(was, move) {
          later = was.later.map((x) => ({ at: x.at, f: move(x.f, 'after') }));
          hums = was.hums; game.ticks = was.ticks; level = was.level;
        },
        hear(h) { host = h; loads = levels = null; },
        // Everything about this game as text, and back, for the same code started the same way.
        text: () => JSON.stringify({ seed: tape.seed, loads: tape.loads.slice(0, begun), lost: lostThen, levels: levelsThen, level, ...hot.freeze(game.hot, later.map((x) => x.f)), times: later.map((x) => x.at), hums: [...hums], ticks: game.ticks }),
        read(t) { const fs = hot.thaw(game.hot, t); later = t.times.map((at, i) => ({ at, f: fs[i] })); hums = new Set(t.hums); game.ticks = t.ticks; level = t.level; },
      };
    }
    return game;
  }

  // Puts new code in a game that's still going. Gives { game, error, why }. game is the one to
  // go on with. error: the new code doesn't start, so that's still the old one. why: what
  // didn't fit, if it had to start over. Both games need hot, and a swapped one can't be replayed.
  function swap(was, { host = {}, seed, ...given }) {
    const { hot } = given, same = was && was.hot;
    // Nothing should be heard or saved from a start that only happens behind the scenes.
    if (same) {
      const game = play({ ...given, seed: was.tape.seed, host: { gpu: host.gpu, load: host.load, level: host.level && (() => host.level()), save: () => host.keeps !== false } });
      if (game.first.error) return { game: was, error: game.first, why: null };
      try {
        hot.carry(was.hot, game.hot, (move) => game.hot.take(was.hot.rest(), move));
        game.hot.hear(host);
        return { game, error: null, why: null };
      } catch (e) {
        if (!(e instanceof hot.Misfit)) throw e;
        return { game: play({ ...given, seed, host }), error: null, why: e.message };
      }
    }
    const game = play({ ...given, seed, host });
    return { game, error: game.first.error ? game.first : null, why: null };
  }

  // A game from what game.hot.text() gave, with the same code. null if it can't be.
  function revive(text, { host = {}, ...given }) {
    const t = JSON.parse(text), game = play({ ...given, seed: t.seed, loads: t.loads, lost: t.lost, levels: t.levels, host: { gpu: host.gpu } });
    if (game.first.error) return null;
    try { game.hot.read(t); } catch (e) { if (!(e instanceof given.hot.Misfit)) throw e; return null; }
    game.hot.hear(host);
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

  const api = { play, swap, revive, inputs, robot, hash, BUTTONS, RATE, pack, unpack };
  if (typeof module !== 'undefined') module.exports = api;
  else root.jodot = api;
})(typeof self !== 'undefined' ? self : this);
