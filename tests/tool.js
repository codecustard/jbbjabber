// yap test: what it says about good and bad programs, and the tests in this repo that use it.
const fs = require('fs'), path = require('path');
const { runTests } = require('../yap/test.js');
const here = (...p) => path.join(__dirname, '..', ...p), read = (f) => fs.readFileSync(here(f), 'utf8').replace(/\r\n/g, '\n');

function check() {
  const failed = [];
  let passed = 0;
  const test = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) passed++; else failed.push(`tests: ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); };
  const run = (code, modules = {}) => { const r = runTests(code, modules); return [r.passed, r.failed.map((f) => `${f.line} ${f.name}: ${f.got}, not ${f.want}`), r.error]; };
  const all = (name, code, want, modules) => test(name, run(code, modules), want);

  all('checks', 'mint P(x)\ncheck("a", 1 + 1, 2)\ncheck("b", [P(1), {"k": [2.5]}], [P(1), {"k": [2.5]}])\ncheck("c", bullish)\ncheck("d", 2, 2.0)\ncheck("e", rekt, rekt)', [5, [], null]);
  all('checks that are wrong', 'check("a", 1, 2)\n\ncheck("b", bearish)\ncheck("c", "1", 1)\ncheck("d", [1], [1, 2])', [0, ['1 a: 1, not 2', '3 b: bearish, not bullish', '4 c: 1, not 1', '5 d: [1], not [1, 2]'], null]);
  all('near', 'near("a", 0.1 + 0.2, 0.3)\nnear("b", 1, 1.01)\nnear("c", 1, 1.5, 0.5)\nnear("d", -1, 1, 1)', [2, ['2 b: 1, not 1.01, give or take 0.001', '4 d: -1, not 1, give or take 1'], null]);
  all('breaks', 'breaks("a", jb () 1 // 0 bj)\nbreaks("b", jb () 1 // 0 bj, "by zero")\nbreaks("c", jb () 1 bj, "x")\nbreaks("d", jb () 1 // 0 bj, "nope")', [2, ['3 c: no error, not an error', '4 d: rugged: divided by zero (line 4), not an error with: nope'], null]);
  all('tests in tests, and after an error', 'test("a", jb ()\n  test("b", jb ()\n    check("c", 1, 2)\n    1 // 0\n    check("never", 1, 2)\n  bj)\n  check("d", 1, 2)\nbj)\ncheck("e", 1, 2)', [0, ['3 a: b: c: 1, not 2', '2 a: b: rugged: divided by zero (line 4), not no error', '7 a: d: 1, not 2', '9 e: 1, not 2'], null]);
  all('the line is the one that asked', 'fork "help"\njb mine(x)\n  check("m", x, 1)\nbj\nmine(2)\ntheirs(2)', [0, ['3 m: 2, not 1', '2 of help t: 2, not 1'], null], { help: 'launch jb theirs(x)\n  check("t", x, 1)\nbj' });
  all('an error outside a test', 'check("a", 1, 1)\n1 // 0\ncheck("b", 1, 2)', [1, [], 'rugged: divided by zero (line 2)']);
  all("a file that isn't a program", 'check("a"', [0, [], "bad tokenomics: expected ')', got end of line (line 1)"]);
  all('your own names come first', 'jb near(a) cashout a bj\nallin inside = 5\ncheck("a", near(inside), 5)', [1, [], null]);
  all('a file called tests', 'fork "tests"\ncheck("a", mine, 4)', [1, [], null], { tests: 'launch allin mine = 4' });
  test('what it shills', runTests('shill 1\ncheck("a", 1, 1)\nshill 2', {}).output, '1\n2');
  test('the path to an error, without ours', runTests('jb f() 1 // 0 bj\njb g() f() bj\ng()', {}).trail, [{ name: 'f', line: 2 }, { name: 'g', line: 3 }]);

  const GAME = `mint P(x, say = rekt)\nallin n = 0\nallin downs = 0\nallin me = P(1.0, jb () cashout 1 bj)\nallin best = load("best")\nallin luck = coinflip(1, 1000000)\nallin at = rekt\nallin few = wholes([1, 2])\nallin drew = 0\ndraw_frame(jb () clear("red"); ape n == 50 jb 1 // 0 bj bj)
every_frame(jb (dt)
  rotate n += 1
  ape key("right") jb rotate me.x += 1 bj
  ape pressed("right") or pressed("action") jb rotate downs += 1 bj
  rotate at = pointer()
  ape n == 10 jb save("best", n) bj
  ape n == 40 jb 1 // 0 bj
bj)`, modules = { game: GAME };
  all('plays a game', 'allin g = play("game")\ng.run(3)\ncheck("n", g.see("n"), 3)\ng.run(5, "right up")\ncheck("held", [g.see("me").x, g.see("downs")], [6, 1])\ng.run(2, ["right"])\ncheck("still held", [g.see("me").x, g.see("downs")], [8, 1])\ncheck("saved", [g.saved("best"), g.saved("no")], [10, rekt])\ng.tap("right")\ng.tap("right")\ng.tap()\ncheck("taps", g.see("downs"), 4)\ng.point(5, 6.5)\ng.run()\ncheck("pointer", g.see("at"), {"x": 5, "y": 6.5, "down": bullish})\ng.point(1, 2, bearish)\ng.run(1)\ncheck("let go", g.see("at").down, bearish)', [7, [], null], modules);
  all('held right after a tap is pressed again', 'allin g = play("game")\ng.tap("right")\ng.run(2, "right")\ncheck("a", g.see("downs"), 2)', [1, [], null], modules);
  all('a save that is forgotten', 'allin g = play("f", 1, {"a": [1]})\ncheck("a", g.saved("a"), [1])\ng.run()\ncheck("b", g.saved("a"), rekt)\nplay("f", 1, {"a": play})', [2, [], "rugged: a game can't have saved a jb (line 5)"], { f: 'every_frame(jb (dt) save("a", rekt) bj)' });
  all('what it sees is a copy', 'allin g = play("game")\nallin few = g.see("few")\nrotate few[0] = 9\nallin me = g.see("me")\nrotate me.x = 9\ncheck("a", [g.see("few"), g.see("me").x, g.see("me").say], [wholes([1, 2]), 1, rekt])', [1, [], null], modules);
  all('two at once, seeds and saves', 'allin a = play("game")\nallin b = play("game.jbbj", 1, {"best": 7})\nallin c = play("game", 2)\na.run(3)\ncheck("a", [a.see("n"), b.see("n")], [3, 0])\ncheck("b", [a.see("best"), b.see("best")], [rekt, 7])\ncheck("c", a.see("luck") == b.see("luck") and a.see("luck") != c.see("luck"))', [3, [], null], modules);
  all('a game that breaks', 'allin g = play("game")\nbreaks("a", jb () g.run(100) bj, "game.jbbj stopped after 40 ticks. rugged: divided by zero (line 17)")\nbreaks("b", jb () g.run(100) bj, "zero (line 10)")', [2, [], null], modules);
  const says = (call, want) => all(`says: ${want}`, `allin g = play("game")\n${call}`, [0, [], `rugged: ${want} (line 2)`], { ...modules, bad: '1 // 0\nevery_frame(jb (dt) 1 bj)' });
  says('g.see("ns")', "game.jbbj has no 'ns', did you mean 'n'?");
  says('g.run(1, "jump")', `there's no button "jump". There's left, right, up, down, action`);
  says('g.run(-1)', 'ticks go from 0 to 1000000');
  says('g.run(1000001)', 'ticks go from 0 to 1000000');
  says('g.run(0.5)', 'ticks go from 0 to 1000000');
  says('play("gone")', "there's no gone.jbbj next to this test");
  test('a game that does not start', run('play("bad")', { bad: '1 // 0\nevery_frame(jb (dt) 1 bj)' })[2].includes("bad.jbbj doesn't start. rugged: divided by zero (line 1)"), true);

  // The guide: its example, and what it says comes out.
  const [bank, bankTest, , box] = [...read('yap/TESTS.md').matchAll(/```\n([^]*?)```/g)].map((m) => m[1]);
  all("the guide's example", bankTest, [1, ['5 takes money out: 60, not 50'], null], { bank });
  all("the guide's game", box, [2, [], null], { box: read('jodot/three/box.jbbj') });

  // The ones in this repo.
  for (const [folder, name, many] of [['jodot/three', 'box', 5], ['jodot/three', 'street', 5], ['bytes', 'numbers', 10], ['jodot/keep', 'trucks', 9]]) {
    const modules = Object.fromEntries(fs.readdirSync(here(folder)).filter((f) => f.endsWith('.jbbj')).map((f) => [f.slice(0, -5), read(`${folder}/${f}`)]));
    all(`${folder}/${name}_test.jbbj`, modules[`${name}_test`], [many, [], null], modules);
  }
  return { passed, failed };
}
module.exports = { check };
if (require.main === module) { const r = check(); console.log(r.failed.join('\n')); console.log(`${r.passed} passed, ${r.failed.length} failed`); }
