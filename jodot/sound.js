// Every sound a game makes, from the browser's own oscillators. No sound files.
// play.js has already checked the numbers. This part keeps ears safe: everything goes
// through a limiter, and only so many sounds play at once.
(function (root) {
  const AT_ONCE = 32;
  // How loud volume 1 is. Square and saw sound much louder than the rest.
  const LEVEL = { square: 0.12, saw: 0.12, triangle: 0.3, sine: 0.3, noise: 0.5 };
  const KIND = { square: 'square', saw: 'sawtooth', triangle: 'triangle', sine: 'sine' };

  // make(): gives the AudioContext to play into. Called at the first tap or key,
  // because browsers don't allow sound before that.
  function makeSound(make) {
    let loud = 1, last = null; // the whole game, from 0 to 1, and what sets it
    let ctx = null, out = null, hiss = null, playing = 0, held = false;
    const hums = new Map(); // name: { want: [wave, pitch, volume], node, tone, gain }

    function wake() {
      try {
        if (!ctx) {
          ctx = make();
          out = ctx.createDynamicsCompressor();
          Object.entries({ threshold: -9, knee: 6, ratio: 20, attack: 0.002, release: 0.15 }).forEach(([k, v]) => { out[k].value = v; });
          last = ctx.createGain();
          last.gain.value = loud;
          out.connect(last).connect(ctx.destination);
          hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
          const d = hiss.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        if (ctx.state === 'suspended' && !held) ctx.resume();
        for (const [name, h] of hums) if (!h.node) hum(name, ...h.want);
      } catch { /* no sound here */ }
    }
    const ready = () => ctx && ctx.state !== 'suspended' && ctx.state !== 'closed';

    // Something that makes this wave. tone is what moves its pitch, end the last node.
    function source(wave, pitch) {
      if (wave !== 'noise') {
        const node = ctx.createOscillator();
        node.type = KIND[wave];
        node.frequency.value = pitch;
        return { node, tone: node.frequency, end: node };
      }
      const node = ctx.createBufferSource(), band = ctx.createBiquadFilter();
      node.buffer = hiss;
      node.loop = true;
      band.type = 'bandpass'; // noise around this pitch: low rumbles, high hisses
      band.Q.value = 0.6;
      band.frequency.value = pitch;
      node.connect(band);
      return { node, tone: band.frequency, end: band };
    }

    function sound({ wave, from, to, secs, fade, volume, delay }) {
      if (!ready() || playing >= AT_ONCE) return;
      const t = ctx.currentTime + delay, stop = t + secs, { node, tone, end } = source(wave, from), gain = ctx.createGain();
      const loud = Math.max(0.0001, volume * LEVEL[wave]), rise = Math.min(0.004, secs / 4);
      tone.setValueAtTime(from, t);
      if (to !== from) tone.exponentialRampToValueAtTime(to, stop);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(loud, t + rise);
      gain.gain.setValueAtTime(loud, Math.max(t + rise, stop - fade));
      gain.gain.exponentialRampToValueAtTime(0.0001, stop);
      end.connect(gain).connect(out);
      playing++;
      node.onended = () => { playing--; gain.disconnect(); };
      node.start(t, ...(wave === 'noise' ? [Math.random()] : []));
      node.stop(stop);
    }

    function silence(h) {
      if (!h.node) return;
      h.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      h.node.stop(ctx.currentTime + 0.2);
      h.node = null;
    }
    // A sound that goes on until its volume is 0. Calling it again moves it there smoothly.
    function hum(name, wave, pitch, volume) {
      let h = hums.get(name);
      if (volume <= 0) { if (h) silence(h); hums.delete(name); return; }
      if (h && h.want[0] !== wave) silence(h);
      if (!h) hums.set(name, h = { node: null });
      h.want = [wave, pitch, volume];
      if (!ready()) return;
      if (!h.node) {
        const s = source(wave, pitch);
        h.node = s.node; h.tone = s.tone; h.gain = ctx.createGain();
        h.gain.gain.value = 0;
        s.end.connect(h.gain).connect(out);
        h.node.start();
      }
      h.tone.setTargetAtTime(pitch, ctx.currentTime, 0.04);
      h.gain.gain.setTargetAtTime(volume * LEVEL[wave], ctx.currentTime, 0.04);
    }

    return {
      wake, sound, hum,
      beep: (pitch, secs) => sound({ wave: 'square', from: pitch, to: pitch, secs, fade: secs, volume: 0.5, delay: 0 }),
      // How loud everything is.
      level({ volume, muted }) { loud = muted ? 0 : volume; if (last) last.gain.setTargetAtTime(loud, ctx.currentTime, 0.02); },
      // The game is over, or another one is starting.
      quiet() { for (const h of hums.values()) silence(h); hums.clear(); },
      // Paused, or the page is hidden.
      hold(on) { held = on; try { if (ctx) { if (on) ctx.suspend(); else ctx.resume(); } } catch { /* nothing to hold */ } },
    };
  }
  root.makeSound = makeSound;
})(typeof self !== 'undefined' ? self : globalThis);
