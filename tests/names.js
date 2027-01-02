// Names that don't exist: every place that runs a program has to say so before it starts.
// What the language itself does with them is in cases.json.
const fs = require('fs'), path = require('path');
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js'), { play } = require('../jodot/play.js'), { runTests } = require('../yap/test.js');
const { html, still } = require('../rejabber/html.js'), games = require('../jodot/page.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function check() {
  let passed = 0;
  const failed = [], test = (what, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) passed++; else failed.push(`names: ${what}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); };
  const made = (f) => jbbj.parse(read(f)).filter((st) => st.launch).map((st) => st.name || st.def.name);

  // Everything a game, a page or a test has that other programs don't is on the list.
  const hosts = [];
  play({ jbbj: { ...jbbj, start: (code, given) => { hosts.push(...Object.keys(given.natives)); return jbbj.start(code, given); } }, compiler, code: 'every_frame(jb (dt) 1 bj)', modules: games.LIBRARY, seed: 1 });
  const want = [...hosts, ...made('jodot/render.jbbj'), 'web', 'clock', ...made('yap/tests.jbbj')].sort();
  test('the list', [...jbbj.ELSEWHERE.keys()].sort(), want);
  const motoko = read('motoko/src/Check.mo').split('func elsewhere')[1].split('case _ false')[0];
  test('the list in Motoko', [...motoko.matchAll(/"(\w+)"/g)].map((m) => m[1]).sort(), want);

  // The food truck game: damage was added up with a name that didn't exist, in a jb that
  // only ran once somebody got hit.
  const GAME = 'allin hits = [1]\nallin hp = 10\njb hurt()\n  rotate hp -= summ(hits)\nbj\nevery_frame(jb (dt) ape pressed("action") jb hurt() bj bj)';
  const SAID = "rugged: 'summ' was never real, did you mean 'sum'? (line 4)", caught = (f) => { try { f(); return 'nothing'; } catch (e) { return [e.message, e.line]; } };
  const first = (code) => play({ jbbj, compiler, code, modules: games.LIBRARY, seed: 1 }).first;
  test('a game', [first(GAME).error, first(GAME.replace('summ', 'sum')).error], [SAID, null]);
  test('a finished game', caught(() => games.html(GAME, {}, { title: 'a' })), [SAID, 4]);
  test('a finished game with a page', caught(() => games.own('<!DOCTYPE html><p>', 'a.html', GAME, {}, 'a')), [SAID, 4]);
  const tests = runTests('allin g = play("game")', { game: GAME });
  test('a test', [tests.error, tests.warnings], [`rugged: game.jbbj doesn't start. ${SAID} (line 1)`, []]);
  const PAGE = 'fork "rejabber" trust web\nfork "pieces"\njb main() cashout [button("go", jb () shill goo bj)] bj\npage("a", main)';
  test('a web page', caught(() => html(PAGE, {}, { title: 'a' })), ["rugged: 'goo' was never real, did you mean 'go'? (line 3)".replace(", did you mean 'go'?", ''), 3]);

  // Programs that could work get a warning instead.
  const warns = [], warn = (all) => warns.push(...all), MAYBE = 'degen jb shill summ([1]) bj cooked e jb 1 bj\n';
  const careful = "careful: 'summ' was never real, did you mean 'sum'? (line 1)";
  games.html(`${MAYBE}every_frame(jb (dt) 1 bj)`, {}, { title: 'a', warn });
  games.own('<!DOCTYPE html><p>', 'a.html', `${MAYBE}every_frame(jb (dt) 1 bj)`, {}, 'a', warn);
  html(`${MAYBE}${PAGE.replace('shill goo', '1')}`, {}, { title: 'a', warn });
  still(`${MAYBE}fork "rejabber" trust web\nfork "pieces"\njb main() cashout [text("gm")] bj\npage("a", main)`, {}, { title: 'a', warn });
  test('warnings', warns, [careful, careful, careful, careful]);
  const shared = runTests(`${MAYBE}fork "rules"\ncheck("a", three(), 3)\nplay("game")`, { rules: 'launch jb three() cashout 3 bj\nlaunch jb draw() circle(1, 2, 3, "red") bj', game: `${MAYBE}every_frame(jb (dt) 1 bj)` });
  test('warnings in a test', [shared.passed, shared.error, shared.warnings.sort()], [1, null, [careful, `in game.jbbj, ${careful}`]]);
  return { passed, failed };
}
module.exports = { check };
if (require.main === module) { const r = check(); console.log(`${r.passed} passed, ${r.failed.length} failed\n${r.failed.join('\n')}`); }
