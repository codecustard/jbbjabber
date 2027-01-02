// The commands. This is what runs in the download, and `node js/cli.js` runs it too.
const fs = require('fs'), path = require('path');
const { start, showTrail, warned } = require('../js/jbbj.js');
const compiler = require('../js/compile.js');
const { read } = require('./files.js');

const VERSION = JSON.parse(read('package.json')).version, MAIN = 'main.jbbj';
// For things you did that can't work. Everything else that's thrown is our own bug.
class Stop extends Error { constructor(msg, code = 2) { super(msg); this.code = code; } }

const help = (name) => `${name} ${VERSION}. Runs JBBJabber.

  ${name} new todo                 start a web page in a new folder
  ${name} dev                      show it in your browser, and follow along as you save
  ${name} dev game.jbbj            the same for a game, which goes on while you change it
  ${name} dev game.jbbj --page mine.html   a game that your own page draws
  ${name} page                     turn it into one HTML file, main.html
  ${name} page --still             the same with only HTML and CSS, for pages with nothing to press
  ${name} test                     run the tests in this folder, from files like bank_test.jbbj
  ${name} run hello.jbbj [input]   run a program and show what it shills

page works for games too. dev and page use ${MAIN} in this folder, or the file you name: ${name} page todo.jbbj out.html`;

// A program and the files next to it, which is where fork "name" looks for name.jbbj.
function load(file) {
  let code;
  try { code = fs.readFileSync(file, 'utf8'); } catch { throw new Stop(`rugged: can't read ${file}`); }
  const modules = {}, folder = path.dirname(file);
  for (const f of fs.readdirSync(folder)) {
    if (!f.endsWith('.jbbj') || f === path.basename(file)) continue;
    try { modules[f.slice(0, -5)] = fs.readFileSync(path.join(folder, f), 'utf8'); } catch { /* a folder, or gone again: forking it says so */ }
  }
  return { code, modules };
}
const words = (error, trail) => [error, ...(trail && trail.length ? [showTrail(trail)] : [])].join('\n');
// What a page or a game is called: after its file, or its folder when the file is main.jbbj.
const titleOf = (file) => { const name = path.basename(file, '.jbbj'); return name === 'main' ? path.basename(path.dirname(path.resolve(file))) || name : name; };
const theMain = (file, name) => {
  if (!file && !fs.existsSync(MAIN)) throw new Stop(`There's no ${MAIN} in this folder. Name a file, or start a page with: ${name} new todo`);
  return file || MAIN;
};

function run([file, input = ''], name, say, complain) {
  if (!file) throw new Stop(`Which program? Like this: ${name} run hello.jbbj`);
  const { code, modules } = load(file), r = start(code, { input, compiler, modules, liquidity: 1e9 });
  if (r.output) say(r.output);
  if (!r.error) { for (const w of warned(r.warnings)) complain(w); return; }
  if (/^rugged: (there's no 'web' to trust|nothing called "(rejabber|pieces|dates)" to fork)/.test(r.error)) throw new Stop(`${file} makes a web page. To see it: ${name} dev ${file}`, 1);
  if (/^rugged: '(check|near|breaks|test|play)' was never real/.test(r.error) && /_test\.jbbj$/.test(file)) throw new Stop(`${file} is a test. To run it: ${name} test ${file}`, 1);
  if (/^rugged: '(every_frame|draw_frame)' was never real|^rugged: nothing called "jbbjodot" to fork/.test(r.error)) throw new Stop(`${file} is a game. To play it: ${name} dev ${file}`, 1);
  throw new Stop(words(r.error, r.trail), 1);
}

function test(files, name, say, complain) {
  const { runTests } = require('./test.js'), all = files.length ? files : fs.readdirSync('.').filter((f) => f.endsWith('_test.jbbj')).sort();
  if (!all.length) throw new Stop(`There are no tests in this folder. To test bank.jbbj, make bank_test.jbbj:\n\n  fork "bank"\n  check("adds", 1 + 1, 2)`);
  const indent = (s) => String(s).split('\n').join('\n          ');
  let passed = 0, failed = 0;
  for (const file of all) {
    const { code, modules } = load(file), r = runTests(code, modules), none = !r.error && !r.passed && !r.failed.length;
    passed += r.passed; failed += r.failed.length + (r.error || none ? 1 : 0);
    if (r.output || r.error || none || r.failed.length || r.warnings.length) say(file);
    for (const w of r.warnings) complain(`  ${w}`);
    if (r.output) say(r.output);
    for (const f of r.failed) say(`  FAIL  ${f.name} (line ${f.line})\n    got   ${indent(f.got)}\n    want  ${indent(f.want)}`);
    if (r.error) say(`  STOPPED  ${indent(words(r.error, r.trail))}\n    Checks after this didn't run.`);
    if (none) say('  FAIL  nothing is checked in this file');
  }
  const total = `${passed} passed, ${failed} failed`;
  if (failed) throw new Stop(total, 1);
  say(total);
}

// Takes --page mine.html out of args. Gives the file, or null.
function ownPage(args) {
  const i = args.indexOf('--page');
  if (i < 0) return null;
  const [, file] = args.splice(i, 2);
  if (!file || file.startsWith('--')) throw new Stop('Which page? Like this: --page mine.html');
  readPage(file);
  return file;
}
const readPage = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { throw new Stop(`rugged: can't read ${file}`); } };
const notGame = (file) => new Stop(`${file} isn't a game, so a page can't draw it. A game has every_frame in it.`);

function page(args, name, say, complain) {
  const mine = ownPage(args);
  const isStill = args.includes('--still'), [given, out] = args.filter((a) => a !== '--still');
  const file = theMain(given, name), to = out || `${file.replace(/\.jbbj$/, '')}.html`, { html, still } = require('../rejabber/html.js');
  if (mine && path.resolve(to) === path.resolve(mine)) throw new Stop(`That would write over ${mine}. Give the finished one a name of its own.`);
  if (path.resolve(to) === path.resolve(file)) throw new Stop("That would write the page over your program. Give the page a name of its own.");
  const { code, modules } = load(file), games = require('../jodot/page.js'), game = games.isGame(code, modules);
  if (game && isStill) throw new Stop(`${file} is a game, so it can't be a page that stays still.`);
  if (mine && !game) throw notGame(file);
  let made;
  const warn = (all) => { for (const w of all) complain(w); };
  try { made = mine ? games.own(readPage(mine), mine, code, modules, titleOf(file), warn) : game ? games.html(code, modules, { title: titleOf(file), warn }) : (isStill ? still : html)(code, modules, { title: path.basename(file, '.jbbj'), warn }); } catch (e) {
    if (e instanceof games.Missing) throw new Stop(e.message, 1);
    if (!e.trail) throw e;
    throw new Stop(words(e.message, e.trail), 1);
  }
  try { fs.writeFileSync(to, made); } catch (e) { throw new Stop(`Can't write ${to}: ${e.message}`); }
  say(`${to} is ready. Open it in a browser.`);
}

function make([folder], name, say) {
  if (!folder) throw new Stop(`Give it a name, like this: ${name} new todo`);
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(folder)) throw new Stop('Use only letters, digits, - and _ in the name.');
  // Fails if there's something there already, so nothing of yours is written over.
  try { fs.mkdirSync(folder); } catch (e) { throw new Stop(e.code === 'EEXIST' ? `There's already something called ${folder} here.` : `Can't make ${folder}: ${e.message}`); }
  fs.writeFileSync(path.join(folder, MAIN), read('yap/starter.jbbj').replaceAll('NAME', folder));
  say(`${folder}/${MAIN} is ready. Next:\n\n  cd ${folder}\n  ${name} dev`);
}

async function dev(args, name, say) {
  const mine = ownPage(args), open = !args.includes('--no-open'), file = theMain(args.find((a) => a !== '--no-open'), name);
  const { code, modules } = load(file); // so a wrong name is an error right away
  if (mine && !require('../jodot/page.js').isGame(code, modules)) throw notGame(file);
  return require('./dev.js').dev({ file, open, say, load, words, title: titleOf(file), mine });
}

// Gives the exit code, or for dev, something to stop it with.
async function main(args, name, say = console.log, complain = console.error) {
  const [command, ...rest] = args, does = { run, page, test, new: make, dev };
  try {
    if (['version', '--version', '-v'].includes(command)) { say(VERSION); return 0; }
    if (['help', '--help', '-h'].includes(command)) { say(help(name)); return 0; }
    if (!Object.hasOwn(does, command || '')) throw new Stop(command ? `There's no '${command}'.\n\n${help(name)}` : help(name));
    return (await does[command](rest, name, say, complain)) || 0;
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    complain(e.message);
    return e.code;
  }
}
module.exports = { main, Stop };
