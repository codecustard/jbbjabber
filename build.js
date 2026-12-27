// Puts each page and the files it loads into dist/. Any static host will do.
const fs = require('fs');
const path = require('path');
const at = (...p) => path.join(__dirname, ...p);
const pages = {
  learn: ['learn/index.html', 'learn/lessons.js', 'js/jbbj.js'],
  jodot: ['jodot/index.html', 'js/jbbj.js', 'js/compile.js', ...['jbbjodot', 'render', 'bags', 'pong', 'blank'].map((f) => `jodot/${f}.jbbj`)],
};
fs.rmSync(at('dist'), { recursive: true, force: true });
for (const [name, files] of Object.entries(pages)) {
  fs.mkdirSync(at('dist', name), { recursive: true });
  // Some hosts only serve file types they know, so programs ship as .txt.
  for (const f of files) fs.copyFileSync(at(f), at('dist', name, path.basename(f).replace(/\.jbbj$/, '.txt')));
}
console.log('dist/learn and dist/jodot are ready');
