// Keeps a game going on a page: its saves and sound, new code put in while it runs, and what
// happens when it breaks. screen.js draws for it, and own.js lets another page do that.
(function (root) {
  const { play, swap, revive } = root.jodot, { jbbj } = root;
  const make = (tag, more = {}) => Object.assign(document.createElement(tag), more);

  const CARD = `:host{all:initial}div{position:fixed;inset:auto 0 0;z-index:2147483647;max-height:70%;overflow:auto;box-sizing:border-box;display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:16px 20px;background:#16150f;color:#fffdf5;font:16px/1.5 system-ui,sans-serif;touch-action:auto}
strong{flex:1 1 100%}pre,textarea{flex:1 1 100%;box-sizing:border-box;margin:0;padding:10px;max-height:200px;overflow:auto;border:0;background:#000;color:inherit;font:14px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
button,a{min-height:44px;padding:0 18px;border:0;border-radius:6px;background:#ffd60a;color:#0b0b0f;font:700 16px/44px system-ui,sans-serif;text-decoration:none;cursor:pointer}:focus-visible{outline:3px solid #2f6bff;outline-offset:2px}`;

  // name: what saves are kept under. kept, level: saves and sound to begin with, when the page
  // can't keep its own, and keeps: whether that lasts. closed(): the card at the bottom is gone. All optional: save(k, v), leveled(level), failed({ error,
  // trail }), noted(why), began(run, how), and hot, to make put and text work.
  function gameRun({ name, kept = null, level = null, keeps = true, save = null, leveled = null, failed = null, noted = null, hot = null, closed = () => {}, began = () => {} }) {
    const speaker = root.makeSound(() => new (window.AudioContext || window.webkitAudioContext)()), gpu = root.makeGpu(320, 240);
    let compiler = root.jbbjCompiler;
    try { compiler.build('return 1')(); } catch { compiler = null; } // then it runs, but slower

    // A card at the bottom, away from the page's own styles.
    let card = null;
    function hide() { if (card) { card.remove(); card = null; closed(); } }
    function show(title, ...things) {
      if (card) card.remove();
      card = make('div');
      const inside = card.attachShadow({ mode: 'open' }), box = make('div'), close = make('button', { textContent: 'Close' });
      close.onclick = hide;
      box.append(make('strong', { textContent: title }), ...things, close);
      inside.append(box);
      // Set this way, a page that only allows its own styles still takes it.
      try { const sheet = new CSSStyleSheet(); sheet.replaceSync(CARD); inside.adoptedStyleSheets = [sheet]; } catch { inside.append(make('style', { textContent: CARD })); }
      document.body.append(card);
    }

    // Saves stay in this browser. If it doesn't allow that, they last as long as the page.
    const mem = new Map(Object.entries(kept || {})), slot = (k) => `jbbjodot:${name}:${k}`, loudness = `jbbjodot-sound:${name}`;
    const stored = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }; // not allowed, or not ours
    // Gives false if it can't be kept.
    const store = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
    if (!save) keeps = store(`${loudness}?`, 1) && store(`${loudness}?`, null);
    // How loud the whole game is. The player's choice, so it's remembered apart from the saves.
    let sound = { volume: 1, muted: false };
    function turn(next) {
      const { volume, muted } = { ...sound, ...next };
      sound = { volume: Math.max(0, Math.min(1, Number(volume) || 0)), muted: Boolean(muted) };
      speaker.level(sound);
      if (leveled) leveled(sound); else if (!save) store(loudness, sound);
    }
    { const was = level || (save ? null : stored(loudness)); if (was && typeof was === 'object') { sound = { volume: Math.max(0, Math.min(1, Number(was.volume) || 0)), muted: was.muted === true }; speaker.level(sound); } }
    // Starting over without saves leaves them where they are until the game saves again.
    // fresh: what it has saved since then, or null for an ordinary start.
    let fresh = null, used = false; // used: this game has something saved
    const host = {
      gpu,
      load(k) {
        if (fresh && !fresh.has(k)) return null;
        if (!mem.has(k) && !save) mem.set(k, stored(slot(k)));
        const v = mem.get(k) ?? null;
        if (v !== null) used = true;
        return v;
      },
      save(k, v) {
        mem.set(k, v);
        if (fresh) fresh.add(k);
        if (v !== null) used = true;
        if (!save) return store(slot(k), v);
        save(k, v);
        return keeps;
      },
      keeps,
      level(next) { if (next) turn(next); return sound; },
      beep: (...a) => speaker.beep(...a), sound: (p) => speaker.sound(p), hum: (...a) => speaker.hum(...a),
      give(title, text) {
        const copy = make('button', { textContent: 'Copy' }), box = make('textarea', { value: text, readOnly: true });
        box.setAttribute('aria-label', title);
        copy.onclick = async () => {
          let ok = false;
          try { await navigator.clipboard.writeText(text); ok = true; } catch { box.select(); try { ok = document.execCommand('copy'); } catch { /* select it is */ } }
          copy.textContent = ok ? 'Copied' : 'Selected. Now copy it';
        };
        show(title, box, copy);
      },
      giveModel(title, parts) {
        const file = `${title.replace(/[^\w -]+/g, '').trim() || 'model'}.glb`;
        show(file, make('a', { href: URL.createObjectURL(new Blob([root.makeGlb(title, parts)], { type: 'model/gltf-binary' })), download: file, textContent: 'Download' }));
      },
    };
    for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => speaker.wake(), true); // browsers want a tap first
    document.addEventListener('visibilitychange', () => speaker.hold(document.hidden));

    // now: the code that's running. good: the code from before it, in case it breaks.
    let run = null, now = null, good = null, stopped = false;
    const given = () => ({ jbbj, compiler, hot, host, ...now });
    // how: 'start' from the beginning, or 'swap' with things kept.
    function enter(next, how) { run = next; stopped = false; began(run, how); return run.first.error && how === 'start' ? stop(run.first) : true; }
    function begin(clean = false) { fresh = clean ? new Set() : null; speaker.quiet(); hide(); return enter(play(given()), 'start'); }
    // Goes on with what swap gave.
    function take(r) { if (r.why) speaker.quiet(); return enter(r.game, r.why ? 'start' : 'swap'); }
    // Gives false, so the one who ran into it knows that turn is over.
    function stop(r) {
      const trail = r.trail && r.trail.length ? jbbj.showTrail(r.trail) : '';
      if (good) {
        // New code that breaks later on: the code from before it takes over again.
        now = good; good = null;
        failed({ error: r.error, trail });
        take(swap(run, given()));
        return false;
      }
      stopped = true;
      speaker.quiet();
      if (failed) { failed({ error: r.error, trail }); return false; }
      const start = (words, clean) => { const b = make('button', { textContent: words }); b.onclick = () => begin(clean); return b; };
      // What it saved could be what breaks it, so there's a way to start without.
      show('The game stopped', make('pre', { textContent: [r.error, trail].filter(Boolean).join('\n') }), ...(used ? [start('Carry on from the last save', false), start('Start over without saves', true)] : [start('Start over', false)]));
      return false;
    }

    return {
      speaker, level: host.level,
      get game() { return run; },
      get going() { return Boolean(run) && !stopped && run.alive(); },
      // Starts this code, { code, modules }, or carries on from what text gave.
      start(next, from = null) {
        now = next;
        const old = from && revive(from, given());
        if (old) enter(old, 'swap'); else begin();
      },
      text: () => (run && run.hot && !run.first.error ? run.hot.text() : null),
      // Puts this code in the game that's going. One that won't start changes nothing.
      put(next) {
        const was = now, r = swap(run, { ...given(), ...next });
        if (r.error) return failed({ error: r.error.error, trail: jbbj.showTrail(r.error.trail) });
        now = next; good = was;
        take(r);
        if (noted && now === next && !stopped) noted(r.why);
      },
      again() { good = null; begin(); },
      // One turn, and the picture. Each gives true, or false if that was the end of it.
      tick(input) { const r = run.tick(input); return r.error ? stop(r) : true; },
      draw() { const r = run.draw(); return r && r.error ? stop(r) : true; },
    };
  }
  root.gameRun = gameRun;

  // Buttons and a pointer, whoever presses them. take() is for one turn: what went down since
  // the last one counts as pressed, even if it's up again already.
  const { BUTTONS } = root.jodot, KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', Space: 'action' };
  root.gameHands = function gameHands() {
    const held = {}, fresh = {}, at = { x: 160, y: 120, down: false }, bits = (from) => BUTTONS.reduce((n, k, i) => n | (from[k] ? 1 << i : 0), 0);
    const known = (k) => { if (!BUTTONS.includes(k)) throw new Error(`there's no button "${k}". There's ${BUTTONS.join(', ')}`); return k; };
    const hands = {
      press(k) { if (!held[known(k)]) fresh[k] = true; held[k] = true; },
      release(k) { held[known(k)] = false; },
      tap(k) { fresh[known(k)] = true; },
      point(x, y, down = at.down) { Object.assign(at, { x: Number(x) || 0, y: Number(y) || 0, down: Boolean(down) }); },
      drop() { for (const k of BUTTONS) held[k] = false; at.down = false; },
      clear() { hands.drop(); for (const k of BUTTONS) fresh[k] = false; },
      take() { const now = { held: bits(held), fresh: bits(fresh), ...at }; for (const k of BUTTONS) fresh[k] = false; return now; },
      // The arrows, WASD and space.
      keyboard() {
        addEventListener('keydown', (e) => {
          const k = KEYS[e.code];
          if (!k || e.ctrlKey || e.metaKey || e.altKey || (e.target.closest && e.target.closest('input,textarea,select'))) return;
          if (!(e.code === 'Space' && e.target.closest && e.target.closest('button,a'))) e.preventDefault(); else return;
          hands.press(k);
        });
        addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) hands.release(k); });
      },
    };
    addEventListener('blur', hands.drop);
    return hands;
  };
  // How many turns are due. Screens don't all refresh 60 times a second, and a device that
  // can't keep up slows down instead of skipping. most: turns for one picture, before it does.
  root.gameClock = function gameClock() {
    let last = null, owed = 1, most = 4;
    return { allow(n) { most = n; }, reset() { last = null; owed = 1; }, due(t) { owed = Math.min(most, owed + (last === null ? 0 : Math.max(0, t - last) * root.jodot.RATE / 1000)); last = t; const n = Math.floor(owed + 0.1); owed -= n; return n; } };
  };
})(self);
