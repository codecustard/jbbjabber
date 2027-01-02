// The commands, as someone would type them. node tests/yap.js path/to/yap tests a download.
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), { spawnSync, spawn } = require('child_process');
const here = (...p) => path.join(__dirname, '..', ...p), read = (...p) => fs.readFileSync(here(...p), 'utf8').replace(/\r\n/g, '\n');

async function check(program) {
  let passed = 0;
  const failed = [], test = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) passed++; else failed.push(`yap, ${name}\n  want ${JSON.stringify(want)}\n  got  ${JSON.stringify(got)}`); };
  const [command, first] = program ? [path.resolve(program), []] : [process.execPath, [here('js/cli.js')]], name = program ? 'yap' : 'jbbj';
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'yap-test-')), at = (...p) => path.join(home, ...p);
  const yap = (args, cwd = home) => { const r = spawnSync(command, [...first, ...args], { cwd, encoding: 'utf8' }); return [r.status, r.stdout.replace(/\r\n/g, '\n').trim(), r.stderr.replace(/\r\n/g, '\n').trim()]; };
  const version = JSON.parse(read('package.json')).version;

  test('version', yap(['--version']), [0, version, '']);
  test('help', [yap(['help'])[0], yap(['help'])[1].startsWith(`${name} ${version}.`)], [0, true]);
  test('nothing', [yap([])[0], yap([])[2].startsWith(`${name} ${version}.`)], [2, true]);
  for (const odd of ['zap', 'constructor', '__proto__']) test(`no ${odd}`, [yap([odd])[0], yap([odd])[2].split('\n')[0]], [2, `There's no '${odd}'.`]);

  fs.writeFileSync(at('hello.jbbj'), 'fork "other"\nshill hi(input())\n');
  fs.writeFileSync(at('other.jbbj'), 'launch jb hi(x) cashout "gm " + x bj\n');
  fs.writeFileSync(at('bad.jbbj'), 'shill 1 // 0\n');
  test('run', yap(['run', 'hello.jbbj', 'é "Bo"']), [0, 'gm é "Bo"', '']);
  test('run, an error', yap(['run', 'bad.jbbj']), [1, '', 'rugged: divided by zero (line 1)']);
  test('run, no such file', yap(['run', 'nope.jbbj']), [2, '', "rugged: can't read nope.jbbj"]);
  test('run, no name', yap(['run'])[0], 2);
  fs.writeFileSync(at('maybe.jbbj'), 'shill "gm"\ndegen jb shill soon bj cooked e jb 1 bj\njb f() cashout key("left") bj\n');
  test('run, a name that could be wrong', yap(['run', 'maybe.jbbj']), [0, 'gm', "careful: 'soon' was never real (line 2)\ncareful: only games have 'key' (line 3)"]);
  fs.writeFileSync(at('game.jbbj'), 'every_frame(jb (dt) 1 bj)\n');
  test('run, a game', yap(['run', 'game.jbbj']), [1, '', `game.jbbj is a game. To play it: ${name} dev game.jbbj`]);

  test('new', yap(['new', 'todo']), [0, `todo/main.jbbj is ready. Next:\n\n  cd todo\n  ${name} dev`, '']);
  fs.writeFileSync(at('todo/main.jbbj'), fs.readFileSync(at('todo/main.jbbj'), 'utf8') + 'nfa mine\n');
  test('new never writes over anything', [yap(['new', 'todo'])[0], fs.readFileSync(at('todo/main.jbbj'), 'utf8').endsWith('nfa mine\n')], [2, true]);
  for (const odd of ['../x', 'a b', '/x', '.', '-x', 'a"b']) test(`new, not ${odd}`, yap(['new', odd])[0], 2);
  test('run, a page', yap(['run', 'main.jbbj'], at('todo')), [1, '', `main.jbbj makes a web page. To see it: ${name} dev main.jbbj`]);

  test('page', yap(['page'], at('todo')), [0, 'main.html is ready. Open it in a browser.', '']);
  const { html, still } = require('../rejabber/html.js'), mine = () => fs.readFileSync(at('todo/main.jbbj'), 'utf8');
  test('the page is the same one', fs.readFileSync(at('todo/main.html'), 'utf8') === html(mine(), {}, { title: 'main' }), true);
  test('page, not over the program', [yap(['page', 'main.jbbj', './main.jbbj'], at('todo'))[0], mine().startsWith('fork')], [2, true]);
  test('page, none here', [yap(['page'])[0], yap(['page'])[2].startsWith("There's no main.jbbj in this folder")], [2, true]);
  test('page --still, with a button', [yap(['page', '--still'], at('todo'))[0], /can't have a button.*\(line 9\)/.test(yap(['page', '--still'], at('todo'))[2])], [1, true]);
  fs.writeFileSync(at('guide.jbbj'), read('rejabber/guide.jbbj'));
  test('page --still', [yap(['page', '--still', 'guide.jbbj', 'g.html']), fs.readFileSync(at('g.html'), 'utf8') === still(read('rejabber/guide.jbbj'), {}, { title: 'guide' })], [[0, 'g.html is ready. Open it in a browser.', ''], true]);

  // ---- tests ----
  test('test, none here', [yap(['test'])[0], yap(['test'])[2].startsWith('There are no tests in this folder.')], [2, true]);
  fs.mkdirSync(at('bank'));
  fs.writeFileSync(at('bank/bank.jbbj'), 'launch jb add(a, b) cashout a + b bj\n');
  fs.writeFileSync(at('bank/bank_test.jbbj'), 'fork "bank"\ncheck("adds", add(1, 1), 2)\n');
  test('test, good', yap(['test'], at('bank')), [0, '1 passed, 0 failed', '']);
  fs.writeFileSync(at('bank/more_test.jbbj'), 'check("a\\nb", "1\\n2", 2)\nshill "gm"\ncheck("c", 1, 1)\n1 // 0\n');
  fs.writeFileSync(at('bank/none_test.jbbj'), 'nfa nothing\n');
  test('test, bad', yap(['test'], at('bank')), [1, 'more_test.jbbj\ngm\n  FAIL  a\nb (line 1)\n    got   1\n          2\n    want  2\n  STOPPED  rugged: divided by zero (line 4)\n    Checks after this didn\'t run.\nnone_test.jbbj\n  FAIL  nothing is checked in this file', '2 passed, 3 failed']);
  test('test, one file', yap(['test', 'bank/bank_test.jbbj']), [0, '1 passed, 0 failed', '']);
  test('test, no such file', yap(['test', 'nope_test.jbbj'])[0], 2);
  test('run, a test', yap(['run', 'bank_test.jbbj'], at('bank')), [1, '', `bank_test.jbbj is a test. To run it: ${name} test bank_test.jbbj`]);

  // ---- games ----
  const games = require('../jodot/page.js');
  fs.mkdirSync(at('race'));
  const GAME = 'fork "jbbjodot"\nfork "art"\nallin x = 0\nevery_frame(jb (dt) rotate x += 1; clear(SKY); rect(x, 9, 9, 9, "gold") bj)\n';
  fs.writeFileSync(at('race/main.jbbj'), GAME);
  fs.writeFileSync(at('race/art.jbbj'), 'launch allin SKY = "sky"\n');
  const art = { art: 'launch allin SKY = "sky"\n' };
  test('page, a game', [yap(['page', 'main.jbbj', 'index.html'], at('race')), fs.readFileSync(at('race/index.html'), 'utf8') === games.html(GAME, art, { title: 'race' })], [[0, 'index.html is ready. Open it in a browser.', ''], true]);
  test('page, a game needs nothing else', /(src|href)="(?!data:)/.test(fs.readFileSync(at('race/index.html'), 'utf8')), false);
  test('page --still, a game', yap(['page', '--still'], at('race')), [2, '', "main.jbbj is a game, so it can't be a page that stays still."]);
  test('run, a game', yap(['run', 'main.jbbj'], at('race')), [1, '', `main.jbbj is a game. To play it: ${name} dev main.jbbj`]);
  fs.writeFileSync(at('race/mine.html'), '<head></head><img src="a.svg"><script>game.play(() => {})</script>');
  test('page --page, a file missing', yap(['page', '--page', 'mine.html'], at('race')), [1, '', "The page needs a.svg, and it isn't there."]);
  fs.writeFileSync(at('race/a.svg'), '<svg/>');
  test('page --page', [yap(['page', '--page', 'mine.html'], at('race')), fs.readFileSync(at('race/main.html'), 'utf8') === games.own(fs.readFileSync(at('race/mine.html'), 'utf8'), at('race/mine.html'), GAME, art, 'race')], [[0, 'main.html is ready. Open it in a browser.', ''], true]);
  test('page --page, not over itself', [yap(['page', 'main.jbbj', './mine.html', '--page', 'mine.html'], at('race'))[0], fs.readFileSync(at('race/mine.html'), 'utf8').startsWith('<head></head>')], [2, true]);
  test('page --page, no such page', yap(['page', '--page', 'gone.html'], at('race')), [2, '', "rugged: can't read gone.html"]);
  test('page --page, no name', yap(['dev', '--page'], at('race'))[0], 2);
  test('page --page, not a game', yap(['page', 'hello.jbbj', '--page', 'race/mine.html']), [2, '', "hello.jbbj isn't a game, so a page can't draw it. A game has every_frame in it."]);
  fs.writeFileSync(at('race/bad.jbbj'), 'allin y = [1][4]\nevery_frame(jb (dt) clear("red") bj)\n');
  test('page, a game with a mistake', [yap(['page', 'bad.jbbj'], at('race')), fs.existsSync(at('race/bad.html'))], [[1, '', "rugged: index 4 but there's only 1 (line 1)"], false]);
  for (const [what, want, code, files = {}] of [['a page', false, 'fork "rejabber" trust web\npage("a", jb () cashout 1 bj)'], ['only words', false, 'nfa every_frame(x)\nshill "every_frame(" bj'], ['no fork', true, 'draw_frame(jb () clear("red") bj)'], ['through another file', true, 'fork "a"', { a: 'fork "b"', b: 'fork "a"\nfork "jbbjodot"' }], ['neither', false, 'fork "a"', { a: 'fork "a"' }]])
    test(`a game or not: ${what}`, games.isGame(code, files), want);

  // ---- hodl, which comes in the same download ----
  if (program || require('zlib').zstdCompressSync) {
    const windows = process.platform === 'win32', door = path.join(path.dirname(command), windows ? 'hodl.cmd' : 'hodl');
    const hodl = (...args) => { const r = !program ? spawnSync(command, [here('hodl/cli.js'), ...args], { cwd: at('todo'), encoding: 'utf8' }) : spawnSync(windows ? `"${door}"` : door, windows ? args.map((a) => `"${a}"`) : args, { cwd: at('todo'), encoding: 'utf8', shell: windows }); return [r.status, r.stdout.replace(/\r\n/g, '\n').trim(), r.stderr.trim()]; };
    const was = mine();
    test('hodl start', hodl('start')[0], 0);
    test('hodl save', hodl('save', 'The first one'), [0, 'Save 1: 3 files changed.', '']);
    fs.appendFileSync(at('todo/main.jbbj'), 'nfa more\n');
    test('hodl changes', hodl('changes')[1], `main.jbbj  changed  +1\n  line ${was.split('\n').length}\n${was.trimEnd().split('\n').slice(-2).map((l) => `    ${l}`.trimEnd()).join('\n')}\n  + nfa more`);
    test('hodl back, with work not saved', [hodl('back', '1')[0], mine() !== was], [1, true]);
    test('hodl save, again', hodl('save', 'More')[1], 'Save 2: 1 file changed.');
    test('hodl back', [hodl('back', '1')[0], mine() === was], [0, true]);
    test('hodl check', hodl('check')[0], 0);
    if (program) test('yap hodl', yap(['hodl', 'history', '1'], at('todo'))[1].split(' ')[0], '2');
  }

  // ---- dev ----
  const p = spawn(command, [...first, 'dev', '--no-open'], { cwd: at('todo') });
  let out = '', live = null;
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  const until = async (what, f) => { for (let i = 0; i < 500; i++) { const r = f(); if (r) return r; await new Promise((ok) => setTimeout(ok, 20)); } failed.push(`yap, dev never got to: ${what}\n  ${out}`); return null; };
  try {
    const url = await until('its address', () => (/http:\/\/localhost:\d+\//.exec(out) || [])[0]);
    if (url) {
      const get = (to, headers = {}, method = 'GET') => new Promise((ok, no) => { http.request(url + to, { headers, method, family: 4 }, (r) => { let s = ''; r.setEncoding('utf8'); r.on('data', (d) => { s += d; }); r.on('end', () => ok([r.statusCode, s])); }).on('error', no).end(); });
      const said = [];
      live = http.request(`${url}changes`, { family: 4 }, (r) => { r.setEncoding('utf8'); r.on('data', (d) => { for (const m of d.matchAll(/data: (.*)\n\n/g)) said.push(JSON.parse(m[1])); }); });
      live.on('error', () => {}); live.end();
      await until('a page', () => said.find((x) => x.page && !x.error));
      const page = await get('page');
      test('dev, the page', [page[0], page[1] === html(mine(), {}, { title: 'main' }, 1e8)], [200, true]);
      test('dev, around it', (await get(''))[1].replace(/\r\n/g, '\n') === read('yap/dev.html'), true);
      test('dev, under another name', [await get('page', { Host: 'evil.example' }), await get('', { Host: `evil.example:${new URL(url).port}` })], [[403, ''], [403, '']]);
      test('dev, nothing else', [(await get('main.jbbj'))[0], (await get('../hello.jbbj'))[0], (await get('page', {}, 'POST'))[0]], [404, 404, 404]);
      const good = mine();
      fs.writeFileSync(at('todo/main.jbbj'), good.replace('title(', 'title(('));
      const wrong = await until('an error', () => said.find((x) => x.error));
      if (wrong) test('dev, an error', /\(line \d+\)/.test(wrong.error), true);
      test('dev, the last page stays', (await get('page'))[1] === page[1], true);
      // Another file, swapped in the way some editors save.
      fs.writeFileSync(at('todo/extra.jbbj'), 'launch allin NEW = "from another file"\n');
      fs.writeFileSync(at('todo/tmp~'), good.replace('fork "pieces"', 'fork "pieces"\nfork "extra"').replace('"Change', 'NEW + "'));
      fs.renameSync(at('todo/tmp~'), at('todo/main.jbbj'));
      await until('a page again', () => !said.at(-1).error && said.at(-1).page > 1);
      test('dev, follows other files', (await get('page'))[1].includes('from another file'), true);
      const second = spawn(command, [...first, 'dev', '--no-open'], { cwd: at('todo') });
      let other = '';
      second.stdout.on('data', (d) => { other += d; });
      const also = await until('a second one', () => (/http:\/\/localhost:\d+\//.exec(other) || [])[0]);
      test('dev, two at once', also !== null && also !== url, true);
      second.kill();
    }
  } finally { if (live) live.destroy(); p.kill(); }
  {
    const p = spawn(command, [...first, 'dev', '--no-open'], { cwd: at('race') }), said = [];
    let out = '', live = null;
    p.stdout.on('data', (d) => { out += d; });
    try {
      const url = await until('a game\'s address', () => (/http:\/\/localhost:\d+\//.exec(out) || [])[0]);
      const get = (to) => new Promise((ok, no) => { http.request(url + to, { family: 4 }, (r) => { let s = ''; r.setEncoding('utf8'); r.on('data', (d) => { s += d; }); r.on('end', () => ok([r.statusCode, s])); }).on('error', no).end(); });
      live = http.request(`${url}changes`, { family: 4 }, (r) => { r.setEncoding('utf8'); r.on('data', (d) => { for (const m of d.matchAll(/data: (.*)\n\n/g)) said.push(JSON.parse(m[1])); }); });
      live.on('error', () => {}); live.end();
      await until('a game', () => said.find((x) => x.game));
      const was = JSON.parse((await get('game'))[1]);
      test('dev, a game', [was.name, was.code, Object.keys(was.modules).sort()], ['race', GAME, ['art', 'jbbjodot', 'render']]);
      test('dev, where it plays', (await get('play'))[1] === games.waiting(), true);
      fs.writeFileSync(at('race/main.jbbj'), GAME.replace('x += 1', 'x += = 1'));
      const wrong = await until('an error in a game', () => said.find((x) => x.error));
      test('dev, a game keeps its last code', [/\(line 4\)/.test(wrong && wrong.error), JSON.parse((await get('game'))[1]).code], [true, GAME]);
      fs.writeFileSync(at('race/main.jbbj'), GAME.replace('x += 1', 'x += 2'));
      await until('the next code', () => said.at(-1).game === 2);
      test('dev, new code for a game', JSON.parse((await get('game'))[1]).code.includes('x += 2'), true);
    } finally { if (live) live.destroy(); p.kill(); }
  }
  {
    const p = spawn(command, [...first, 'dev', '--page', 'mine.html', '--no-open'], { cwd: at('race') }), said = [];
    let out = '', live = null;
    p.stdout.on('data', (d) => { out += d; });
    try {
      const url = await until("your own page's address", () => (/http:\/\/localhost:\d+\//.exec(out) || [])[0]);
      const get = (to) => new Promise((ok, no) => { http.request(url + to, { family: 4 }, (r) => { let s = ''; r.setEncoding('utf8'); r.on('data', (d) => { s += d; }); r.on('end', () => ok(s)); }).on('error', no).end(); });
      live = http.request(`${url}changes`, { family: 4 }, (r) => { r.setEncoding('utf8'); r.on('data', (d) => { for (const m of d.matchAll(/data: (.*)\n\n/g)) said.push(JSON.parse(m[1])); }); });
      live.on('error', () => {}); live.end();
      await until('your own page', () => said.find((x) => x.game && x.own));
      test('dev --page', (await get('play')) === games.ownWaiting(fs.readFileSync(at('race/mine.html'), 'utf8'), at('race/mine.html'), () => {}) && (await get('play')).includes(games.WAIT), true);
      fs.writeFileSync(at('race/a.svg'), '<svg>new</svg>');
      await until('a page with a new picture', () => said.at(-1).own === 2);
      test('dev --page, a picture changed', [said.at(-1).game, (await get('play')).includes('%3Esvg'.replace('%3Esvg', 'new'))], [1, true]);
      fs.rmSync(at('race/a.svg'));
      await until('what is missing', () => said.at(-1).missing);
      test('dev --page, a picture missing', said.at(-1), { game: 1, own: 2, missing: "The page needs a.svg, and it isn't there." });
      fs.writeFileSync(at('race/a.svg'), '<svg>new</svg>');
      await until('it back', () => !said.at(-1).missing);
      test('dev --page, and back', said.at(-1), { game: 1, own: 2 });
    } finally { if (live) live.destroy(); p.kill(); }
  }
  await new Promise((ok) => setTimeout(ok, 200)); // Windows holds on to a folder until they're gone
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  return { passed, failed };
}
module.exports = { check };
if (require.main === module) check(process.argv[2]).then((r) => { console.log(`${r.passed} passed, ${r.failed.length} failed`); if (r.failed.length) { console.log(r.failed.join('\n')); process.exit(1); } });
