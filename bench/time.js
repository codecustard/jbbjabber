// Times one program. The same rules in every language (time.py and time.c match this):
// warm up for a while, then run it in batches of at least 20 ms, and take the middle one.
// Runs in Node and in a web page.
(function (root) {
  const WARM = 600, BATCH = 20, TOTAL = 700, LEAST = 5;
  function time(run) {
    const now = () => performance.now();
    let start = now(), runs = 0;
    do { run(); runs++; } while (now() - start < WARM || runs < 2);
    // How many runs fill a batch, judged by the last part of the warm-up.
    start = now(); runs = 0;
    do { run(); runs++; } while (now() - start < BATCH);
    const each = runs, times = [], begin = now();
    while (times.length < LEAST || now() - begin < TOTAL) {
      const t = now();
      for (let i = 0; i < each; i++) run();
      times.push((now() - t) / each);
    }
    times.sort((a, b) => a - b);
    return times[times.length >> 1];
  }

  // lang: "jbbj", "plain" (jbbj without its hints) or "js".
  // Gives { ms, answer }. kit: { jbbj, compiler, modules: { render, jbbjtorch } }.
  function measure(lang, name, code, kit, timer = time) {
    let run, check;
    if (lang === 'js') {
      new Function('bench', code)((r, c) => { run = r; check = () => String(c()); });
      return { ms: timer(run), answer: check() };
    }
    const none = () => null, natives = { bench: [2, ([r, c]) => { run = r; check = c; return null; }] };
    if (name === 'drawing') Object.assign(natives, { screen: [1, none], shade: [2, none], pressed: [1, none], pointer: [0, none] });
    const s = kit.jbbj.start(lang === 'plain' ? unhinted(code) : code, { natives, modules: kit.modules, compiler: kit.compiler, prelude: name === 'drawing' ? 'render' : undefined, liquidity: 1e15, seed: 1 });
    const go = (f) => { const r = s.callAgain(f, []); if (r.error) throw new Error(`${name}: ${r.error}`); return r.output; };
    if (s.error) throw new Error(`${name}: ${s.error}`);
    return { ms: timer(() => go(run)), answer: go(check) };
  }

  // The same program with the hints taken out.
  const HINT = /(?<=[\w)]): ?(whole|decimals?|wholes|num|str|bool|list|bag|Thing)\b/g;
  const unhinted = (code) => code.replace(HINT, '');
  // Rows where that says something. In training the maths is all in JBBJTorch, which keeps its hints.
  const hinted = (name, code) => name !== 'training' && unhinted(code) !== code;

  // Text has to match. A decimal may differ in its last digits, because exp and log do.
  const alike = (a, b) => {
    const x = a.split(' '), y = b.split(' ');
    return x.length === y.length && x.every((v, i) => v === y[i] || Math.abs(v - y[i]) <= Math.abs(v) * 1e-9);
  };

  root.jbbjBench = { measure, hinted, alike, NAMES: ['loops', 'calls', 'lists', 'text', 'matrices', 'training', 'rules', 'drawing'] };
  if (typeof module !== 'undefined') module.exports = root.jbbjBench;
})(typeof self !== 'undefined' ? self : globalThis);
