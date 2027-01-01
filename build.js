// Puts each page and the files it loads into dist/. Any static host will do.
const fs = require('fs');
const path = require('path');
const at = (...p) => path.join(__dirname, ...p);
const pages = {
  learn: ['learn/index.html', 'learn/lessons.js', 'js/shader.js', 'js/jbbj.js'],
  bench: ['bench/index.html', 'bench/worker.js', 'bench/time.js', 'js/shader.js', 'js/jbbj.js', 'js/wasm.js', 'js/compile.js'],
  pages: ['pages/index.html', 'js/shader.js', 'js/jbbj.js', 'js/compile.js', 'rejabber/allow.js', 'rejabber/bridge.js', 'rejabber/make.js', 'rejabber/rejabber.jbbj', 'rejabber/pieces.jbbj', 'rejabber/dates.jbbj', 'rejabber/counter.jbbj', 'rejabber/careers.jbbj', 'pages/todo.jbbj'],
  jodot: ['jodot/index.html', 'js/shader.js', 'js/jbbj.js', 'js/wasm.js', 'js/compile.js', 'jodot/gpu.js', 'jodot/sound.js', 'jodot/glb.js', 'jodot/keep.js', 'jodot/play.js', 'jodot/check.js', ...['jbbjodot', 'render', 'bags', 'moon', 'pong', 'night', 'spin', 'digits', 'pixels', 'sounds', 'tiny', 'blank'].map((f) => `jodot/${f}.jbbj`), 'torch/jbbjtorch.jbbj', 'clay/jbbj3d.jbbj', 'clay/jbbjclay.jbbj', 'clay/stall.jbbj'],
};
fs.rmSync(at('dist'), { recursive: true, force: true });
for (const [name, files] of Object.entries(pages)) {
  fs.mkdirSync(at('dist', name), { recursive: true });
  // Some hosts only serve file types they know, so programs ship as .txt.
  for (const f of files) fs.copyFileSync(at(f), at('dist', name, path.basename(f).replace(/\.jbbj$/, '.txt')));
}
// The front page, which plays a recording with the files in jodot/.
for (const f of ['index.html', 'run.js', 'card.png']) if (fs.existsSync(at('site', f))) fs.copyFileSync(at('site', f), at('dist', f));
fs.writeFileSync(at('dist/.nojekyll'), '');
// What the games should give, for the page's "Check this device".
fs.writeFileSync(at('dist/jodot/expected.js'), `var jodotExpected = ${JSON.stringify(Object.fromEntries(require('./tests/same.js').here(true)))};\n`);
// The scoreboard's programs, for the page that times them on your device.
const kit = require('./bench/kit.js'), { NAMES } = require('./bench/time.js');
fs.writeFileSync(at('dist/bench/programs.js'), `self.benchKit = ${JSON.stringify({ version: require('./package.json').version, modules: kit.modules, jbbj: Object.fromEntries(NAMES.map((n) => [n, kit.program(n, 'jbbj')])), js: Object.fromEntries(NAMES.map((n) => [n, kit.program(n, 'js')])) })};\n`);
// The careers page, one file.
fs.mkdirSync(at('dist/careers'));
fs.writeFileSync(at('dist/careers/index.html'), require('./rejabber/html.js').html(fs.readFileSync(at('rejabber/careers.jbbj'), 'utf8'), {}, {
  title: 'Careers at JBBJabber', url: 'https://codecustard.github.io/jbbjabber/careers/',
  description: 'Junior JBBJabber Developer. Entry level. Ten years of JBBJabber required.',
}));
// ReJabber's guide, with no program in it.
fs.mkdirSync(at('dist/rejabber'));
fs.writeFileSync(at('dist/rejabber/index.html'), require('./rejabber/html.js').still(fs.readFileSync(at('rejabber/guide.jbbj'), 'utf8'), {}, {
  title: 'ReJabber', url: 'https://codecustard.github.io/jbbjabber/rejabber/',
  description: 'Make web pages out of your own components, in JBBJabber.',
}));
console.log('dist is ready: the front page, dist/bench, dist/jodot, dist/learn, dist/pages, dist/careers and dist/rejabber');
