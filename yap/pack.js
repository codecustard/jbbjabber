// Makes the download: Node with our files inside, as one program that needs nothing else.
// node yap/pack.js out   (Node 26 or later, and it packs the Node you run it with)
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const FILES = ['package.json', 'yap/yap.js', 'yap/dev.js', 'yap/dev.html', 'yap/starter.jbbj', 'yap/test.js', 'yap/tests.jbbj', 'js/jbbj.js', 'js/shader.js', 'js/compile.js', 'js/wasm.js', 'rejabber/html.js', 'rejabber/make.js', 'rejabber/still.js', 'rejabber/allow.js', 'rejabber/bridge.js', 'rejabber/rejabber.jbbj', 'rejabber/pieces.jbbj', 'rejabber/dates.jbbj', 'js/hot.js', 'jodot/page.js', 'jodot/screen.js', 'jodot/run.js', 'jodot/own.js', 'jodot/inside.js', 'jodot/play.js', 'jodot/keep.js', 'jodot/gpu.js', 'jodot/sound.js', 'jodot/glb.js', 'jodot/render.jbbj', 'jodot/jbbjodot.jbbj', 'torch/jbbjtorch.jbbj', 'clay/jbbj3d.jbbj', 'clay/jbbjclay.jbbj', 'hodl/hodl.js', 'hodl/disk.js', 'hodl/old.js', 'hodl/upgrade.js', 'hodl/store.js', 'hodl/folder.js', 'hodl/think.js', 'hodl/compare.jbbj', 'hodl/history.jbbj', 'hodl/skip.jbbj'];

// Loads our files from inside the program. Only our own names work, so a folder you run it in
// can't slip in code of its own.
const START = `const { getAsset } = require('node:sea'), path = require('node:path').posix, vm = require('node:vm');
const read = (name) => getAsset(name, 'utf8'), loaded = new Map([['yap/files.js', { exports: { read } }]]);
function load(name) {
  if (loaded.has(name)) return loaded.get(name).exports;
  const module = { exports: {} }, folder = path.dirname(name);
  loaded.set(name, module);
  const wanted = (id) => (id[0] === '.' ? load(path.join(folder, id)) : require(id));
  vm.compileFunction(read(name), ['module', 'exports', 'require'], { filename: 'yap:' + name })(module, module.exports, wanted);
  return module.exports;
}
// hodl is this same program under another name. On Windows a small file next to it says so.
const args = process.argv.slice(2), name = require('node:path').basename(process.argv0).replace(/\\.exe$/i, '').toLowerCase();
if (name === 'hodl' || args[0] === 'hodl') process.exitCode = load('hodl/hodl.js').main(name === 'hodl' ? args : args.slice(1));
else load('yap/yap.js').main(args, 'yap').then((r) => { if (typeof r === 'number') process.exitCode = r; });
`;

function pack(out) {
  if (+process.versions.node.split('.')[0] < 26) throw new Error(`packing needs Node 26 or later, this is ${process.version}`);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'yap-')), at = (...p) => path.join(__dirname, '..', ...p);
  const file = path.resolve(out, process.platform === 'win32' ? 'yap.exe' : 'yap');
  fs.mkdirSync(path.resolve(out), { recursive: true });
  fs.writeFileSync(path.join(work, 'main.js'), START);
  fs.writeFileSync(path.join(work, 'sea.json'), JSON.stringify({ main: path.join(work, 'main.js'), output: file, disableExperimentalSEAWarning: true, execArgvExtension: 'none', assets: Object.fromEntries(FILES.map((f) => [f, at(f)])) }));
  execFileSync(process.execPath, ['--build-sea', path.join(work, 'sea.json')], { stdio: ['ignore', 'ignore', 'inherit'] });
  // A Mac won't start a program that's been changed since it was signed. This signs it as
  // nobody in particular, which costs nothing. The warning about unknown makers stays.
  if (process.platform === 'darwin') execFileSync('codesign', ['--sign', '-', '--force', file], { stdio: 'inherit' });
  const door = path.resolve(out, process.platform === 'win32' ? 'hodl.cmd' : 'hodl');
  fs.rmSync(door, { force: true });
  if (process.platform === 'win32') fs.writeFileSync(door, '@"%~dp0yap.exe" hodl %*\r\n'); else fs.symlinkSync('yap', door);
  // Node's license has to go wherever Node goes.
  const theirs = ['..', '.'].map((up) => path.join(path.dirname(process.execPath), up, 'LICENSE')).find((f) => fs.existsSync(f));
  if (!theirs) throw new Error("can't find Node's LICENSE");
  fs.writeFileSync(path.resolve(out, 'LICENSE.txt'), `JBBJabber and yap:\n\n${fs.readFileSync(at('LICENSE'), 'utf8')}\n\nNode ${process.version}, which is inside yap, and what's in it:\n\n${fs.readFileSync(theirs, 'utf8')}`);
  fs.rmSync(work, { recursive: true });
  return file;
}
module.exports = { pack, FILES };
if (require.main === module) console.log(pack(process.argv[2] || 'out'));
