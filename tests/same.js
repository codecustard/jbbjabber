// Plays the sample games with a made-up player and compares:
//   the interpreter against the compiler
//   a recording against its replay
//   Node against QuickJS, a separate JavaScript engine with its own maths
const fs = require('fs');
const path = require('path');
const at = (...p) => path.join(__dirname, '..', ...p);
const FILES = ['js/shader.js', 'js/jbbj.js', 'js/wasm.js', 'js/compile.js', 'jodot/keep.js', 'jodot/play.js', 'jodot/check.js'];
const modules = Object.fromEntries(['render', 'jbbjodot', 'bags', 'moon', 'pong', 'night', 'spin', 'digits', 'pixels', 'sounds', 'tiny'].map((n) => [n, fs.readFileSync(at('jodot', `${n}.jbbj`), 'utf8')]));
for (const n of ['jbbj3d', 'jbbjclay', 'stall']) modules[n] = fs.readFileSync(at('clay', `${n}.jbbj`), 'utf8');
modules.jbbjtorch = fs.readFileSync(at('torch/jbbjtorch.jbbj'), 'utf8');
// The same way a page loads them, so this works in any engine.
const LOAD = `var self = globalThis; ${FILES.map((f) => fs.readFileSync(at(f), 'utf8')).join('\n')}\n`;

function here(compiler, short = 1) {
  const box = require('vm').createContext({ console });
  return JSON.parse(require('vm').runInContext(
    `${LOAD}JSON.stringify([...jodotCheck.run({ jbbj, compiler: ${compiler ? 'jbbjCompiler' : 'null'}, modules: ${JSON.stringify(modules)}, short: ${short} })])`, box));
}
module.exports = { here };
if (require.main !== module) return;

(async () => {
  let bad = 0;
  const same = (what, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) bad++; console.log(`${ok ? 'same     ' : 'DIFFERENT'} ${what}${ok ? '' : `\n  ${JSON.stringify(a)}\n  ${JSON.stringify(b)}`}`); };
  const compiled = here(true);
  console.log(compiled.map((x) => x.join(': ')).join('\n'));
  const short = here(true, 30);
  same('interpreter and compiler', here(false, 30), short);

  const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js'), { play, inputs, robot } = require('../jodot/play.js');
  for (const name of ['bags', 'moon', 'pong', 'night', 'spin', 'stall', 'digits', 'pixels', 'sounds', 'tiny']) {
    const saved = { best: 3 }, host = { gpu: () => true, save: (k, v) => { saved[k] = v; }, load: (k) => saved[k] };
    const a = play({ jbbj, compiler, code: modules[name], modules, host }), hand = robot(99);
    for (let i = 0; i < 2000 && a.alive(); i++) { if (a.tick(hand(i)).error) break; if (i % 3) a.draw(); }
    const tape = JSON.parse(JSON.stringify(a.tape));
    const b = play({ jbbj, compiler, code: tape.code, modules, seed: tape.seed, loads: tape.loads, host: { gpu: () => true } }), next = inputs(tape);
    for (let i = 0; i < tape.ticks; i++) b.tick(next());
    same(`${name}: ${tape.ticks} ticks and their replay (${JSON.stringify(tape).length - tape.code.length} bytes)`, a.hash(), b.hash());
  }

  const vm = (await require('quickjs-emscripten').getQuickJS()).newContext();
  const ask = (code) => {
    const r = vm.evalCode(code);
    if (r.error) throw new Error('QuickJS: ' + JSON.stringify(vm.dump(r.error)));
    return vm.dump(r.value);
  };
  ask(LOAD + '1');
  ask(`var it = jodotCheck.run({ jbbj, compiler: jbbjCompiler, modules: ${JSON.stringify(modules)}, short: 30 }); 1`);
  const there = [];
  for (let x; (x = JSON.parse(ask('JSON.stringify(it.next())'))), !x.done;) there.push(x.value);
  same('Node and QuickJS', short, there);
  process.exitCode = bad ? 1 : 0;
})();
