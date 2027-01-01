// A page with only a game on it: JBBJodot's own screen, 320 by 240, and touch buttons. Used by
// the page that page.js makes, and by yap dev.
(function (root) {
  const W = 320, H = 240;
  const ARROW = { left: 'M15 2v16L3 10z', right: 'M5 2v16l12-8z', up: 'M2 15h16L10 3z', down: 'M2 5h16l-8 12z', action: 'M10 3a7 7 0 1 0 .01 0z' };

  // at: where it goes. The rest is for gameRun, in run.js.
  function gamePage({ at, ...rest }) {
    const make = (tag, more = {}) => Object.assign(document.createElement(tag), more);
    const cv = make('canvas', { width: W, height: H, tabIndex: 0 }), pads = make('div', { className: 'pads' });
    cv.setAttribute('aria-label', 'Game screen. Use the arrow keys and space, or tap.');
    at.append(cv, pads);
    const pen = cv.getContext('2d'), shot = pen.createImageData(W, H), dots = new Uint32Array(shot.data.buffer);
    const hands = root.gameHands(), clock = root.gameClock();
    let now = null, raf = 0;
    const run = root.gameRun({ ...rest, closed: () => cv.focus(), began(game, how) {
      if (how === 'start') hands.clear();
      cancelAnimationFrame(raf);
      if (how === 'start' && game.first.error) return;
      clock.reset();
      raf = requestAnimationFrame(step);
    } });
    hands.keyboard();
    addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) run.level({ muted: !run.level().muted }); });

    function paint() {
      const { px } = run.game;
      if (!px) return;
      for (let i = 0; i < W * H; i++) { const c = px[i]; dots[i] = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255); }
      pen.putImageData(shot, 0, 0);
    }
    function step(t) {
      const n = clock.due(t);
      let ok = true;
      for (let i = 0; i < n && ok; i++) ok = run.tick(hands.take());
      if (ok && n) ok = run.draw();
      if (n) paint();
      // If that was the end of it, whoever takes over has asked for the next one.
      if (!ok) return;
      if (!run.going) { run.speaker.quiet(); return; }
      raf = requestAnimationFrame(step);
    }

    const place = (e, down) => {
      const b = cv.getBoundingClientRect(), to = (v, lo, size, most) => Math.max(0, Math.min(most, ((v - lo) / size) * most));
      hands.point(to(e.clientX, b.left, b.width, W), to(e.clientY, b.top, b.height, H), down);
    };
    cv.addEventListener('pointerdown', (e) => { place(e, true); hands.tap('action'); cv.focus({ preventScroll: true }); try { cv.setPointerCapture(e.pointerId); } catch { /* it's gone already */ } });
    cv.addEventListener('pointermove', (e) => place(e));
    for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, (e) => place(e, false));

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
          b.addEventListener('pointerdown', (e) => { e.preventDefault(); hands.press(k); });
          for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => hands.release(k));
          b.addEventListener('contextmenu', (e) => e.preventDefault());
          side.append(b);
        }
        return side;
      }));
      at.classList.toggle('touch', want !== ';');
    }

    return {
      // Starts this code: { code, modules }.
      start(next) { now = next; buttons(); run.start(next); cv.focus({ preventScroll: true }); },
      put(next) { now = next; run.put(next); buttons(); },
      again: run.again,
    };
  }
  root.gamePage = gamePage;
})(self);
