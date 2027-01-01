// A page with only a game on it: the screen, touch buttons, sound and saves. Used by the
// page that page.js makes, and by yap dev.
(function (root) {
  const { BUTTONS, RATE, play, swap } = root.jodot;
  const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', Space: 'action' };
  const W = 320, H = 240;

  // at: where it goes. name: what saves are kept under. kept: saves to begin with, when the
  // page can't keep its own. All optional: save(k, v), failed({ error, line, trail }),
  // noted(why), and hot, to make put work.
  function gamePage({ at, name, kept = null, save = null, failed = null, noted = null, hot = null }) {
    const { jbbj, jbbjCompiler } = root, make = (tag, more = {}) => Object.assign(document.createElement(tag), more);
    const cv = make('canvas', { width: W, height: H, tabIndex: 0 });
    cv.setAttribute('aria-label', 'Game screen. Use the arrow keys and space, or tap.');
    const pads = make('div', { className: 'pads' }), card = make('div', { className: 'card', hidden: true });
    at.append(cv, pads, card);

    const pen = cv.getContext('2d'), shot = pen.createImageData(W, H), dots = new Uint32Array(shot.data.buffer);
    const keys = {}, fresh = {}, ptr = { x: 160, y: 120, down: false };
    const speaker = root.makeSound(() => new (window.AudioContext || window.webkitAudioContext)()), gpu = root.makeGpu(W, H);
    let compiler = jbbjCompiler;
    try { compiler.build('return 1')(); } catch { compiler = null; } // then it runs, but slower

    // Saves stay in this browser. If it doesn't allow that, they last as long as the page.
    const mem = new Map(Object.entries(kept || {})), slot = (k) => `jbbjodot:${name}:${k}`;
    const host = {
      gpu,
      load(k) {
        if (!mem.has(k) && !save) try { const v = JSON.parse(localStorage.getItem(slot(k))); if (v !== null) mem.set(k, v); } catch { /* not allowed, or not ours */ }
        return mem.get(k) ?? null;
      },
      save(k, v) {
        mem.set(k, v);
        if (save) save(k, v);
        else try { localStorage.setItem(slot(k), JSON.stringify(v)); } catch { /* not allowed, or full */ }
      },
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
    function show(title, ...things) {
      const close = make('button', { textContent: 'Close' });
      close.onclick = () => { card.hidden = true; cv.focus(); };
      card.replaceChildren(make('strong', { textContent: title }), ...things, close);
      card.hidden = false;
    }

    // ---- running ----
    let run = null, now = null, good = null, raf = 0, last = 0, owed = 0, stopped = false;
    const given = () => ({ jbbj, compiler, hot, host, ...now });
    function begin() {
      speaker.quiet();
      for (const k of BUTTONS) keys[k] = fresh[k] = false;
      run = play(given());
      card.hidden = true;
      go(run.first);
    }
    function go(r) {
      cancelAnimationFrame(raf);
      stopped = false;
      if (r.error) return stop(r);
      if (!picture()) return;
      last = performance.now(); owed = 1;
      raf = requestAnimationFrame(step);
    }
    // Goes on with what swap gave.
    function enter(r) { run = r.game; if (r.why) speaker.quiet(); return r.why ? run.first : {}; }
    function stop(r) {
      const trail = r.trail && r.trail.length ? jbbj.showTrail(r.trail) : '';
      if (good) {
        // New code that breaks later on: the code from before it takes over again.
        now = good; good = null;
        failed({ error: r.error, trail });
        return go(enter(swap(run, given())));
      }
      stopped = true;
      speaker.quiet();
      if (failed) return failed({ error: r.error, trail });
      const again = make('button', { textContent: 'Start over' });
      again.onclick = () => { begin(); cv.focus(); };
      show('The game stopped', make('pre', { textContent: [r.error, trail].filter(Boolean).join('\n') }), again);
    }
    // Puts the game's picture on the screen, drawing it first if the game does that separately.
    function picture() {
      const r = run.draw(), { px } = run;
      if (px) {
        for (let i = 0; i < W * H; i++) { const c = px[i]; dots[i] = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255); }
        pen.putImageData(shot, 0, 0);
      }
      if (r && r.error) { stop(r); return false; }
      return true;
    }
    const held = (from) => BUTTONS.reduce((n, k, i) => n | (from[k] ? 1 << i : 0), 0);
    function step(t) {
      // Screens don't all refresh 60 times a second, so work out how many ticks are due.
      // A device that can't keep up slows down instead of skipping.
      owed = Math.min(4, owed + Math.max(0, t - last) * RATE / 1000);
      last = t;
      let ran = 0;
      for (; owed > 0.9; owed--) {
        const r = run.tick({ held: held(keys), fresh: held(fresh), x: ptr.x, y: ptr.y, down: ptr.down });
        for (const k of BUTTONS) fresh[k] = false;
        ran++;
        if (r.error) { picture(); return void (stopped || stop(r)); }
      }
      if (ran && !picture()) return;
      if (!run.alive()) { speaker.quiet(); return; }
      raf = requestAnimationFrame(step);
    }

    // ---- keys, fingers and buttons ----
    const press = (k, on) => { if (on && !keys[k]) fresh[k] = true; keys[k] = on; };
    addEventListener('keydown', (e) => {
      const k = KEYS[e.code];
      if (!k || e.ctrlKey || e.metaKey || e.altKey || card.contains(e.target)) return;
      e.preventDefault(); speaker.wake(); press(k, true);
    });
    addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) press(k, false); });
    addEventListener('blur', () => { BUTTONS.forEach((k) => press(k, false)); ptr.down = false; });
    document.addEventListener('visibilitychange', () => speaker.hold(document.hidden));
    const place = (e) => {
      const b = cv.getBoundingClientRect();
      ptr.x = Math.max(0, Math.min(W, ((e.clientX - b.left) / b.width) * W));
      ptr.y = Math.max(0, Math.min(H, ((e.clientY - b.top) / b.height) * H));
    };
    cv.addEventListener('pointerdown', (e) => { speaker.wake(); place(e); ptr.down = true; fresh.action = true; cv.focus({ preventScroll: true }); try { cv.setPointerCapture(e.pointerId); } catch { /* it's gone already */ } });
    cv.addEventListener('pointermove', place);
    for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { ptr.down = false; });
    const ARROW = { left: 'M15 2v16L3 10z', right: 'M5 2v16l12-8z', up: 'M2 15h16L10 3z', down: 'M2 5h16l-8 12z', action: 'M10 3a7 7 0 1 0 .01 0z' };
    // Touch buttons, but only the ones this game asks about.
    function buttons() {
      const all = Object.entries(now.modules).filter(([k]) => k !== 'render' && k !== 'jbbjodot').map((m) => m[1]).concat(now.code).join('\n').replace(/\bnfa\b.*/g, '');
      const used = (k) => new RegExp(`\\b(key|pressed)\\(\\s*"${k}"`).test(all), loose = /\b(key|pressed)\(\s*[^"\s]/.test(all);
      const groups = [['left', 'right'], ['up', 'down', 'action']].map((g) => g.filter((k) => loose || used(k)));
      // A tap is an action too, so that one alone isn't worth a button.
      if (groups.flat().join() === 'action') groups[1] = [];
      const want = groups.map((g) => g.join()).join(';');
      if (pads.dataset.has === want) return;
      pads.dataset.has = want;
      pads.replaceChildren(...groups.map((g) => {
        const side = make('div');
        for (const k of g) {
          const b = make('button', { className: k, innerHTML: `<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="${ARROW[k]}"/></svg>` });
          b.setAttribute('aria-label', k);
          b.addEventListener('pointerdown', (e) => { e.preventDefault(); speaker.wake(); press(k, true); });
          for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => press(k, false));
          b.addEventListener('contextmenu', (e) => e.preventDefault());
          side.append(b);
        }
        return side;
      }));
      at.classList.toggle('touch', want !== ';');
    }

    return {
      // Starts this code: { code, modules }.
      start(next) { now = next; buttons(); begin(); cv.focus({ preventScroll: true }); },
      // Puts this code in the game that's going. One that won't start changes nothing.
      put(next) {
        const was = now, r = swap(run, { ...given(), ...next });
        if (r.error) return failed({ error: r.error.error, trail: jbbj.showTrail(r.error.trail) });
        now = next; good = was;
        buttons();
        go(enter(r));
        if (noted && now === next && !stopped) noted(r.why);
      },
      again: () => { good = null; begin(); },
    };
  }
  root.gamePage = gamePage;
})(self);
