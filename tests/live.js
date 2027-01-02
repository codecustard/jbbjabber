// Putting new code in a game that's still going: js/hot.js, and swap in jodot/play.js.
const fs = require('fs'), path = require('path');
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js'), hot = require('../js/hot.js'), { play, swap, revive, robot } = require('../jodot/play.js');
const at = (...p) => path.join(__dirname, '..', ...p), read = (f) => fs.readFileSync(at(f), 'utf8');
const LIBRARY = { render: read('jodot/render.jbbj'), jbbjodot: read('jodot/jbbjodot.jbbj'), jbbjtorch: read('torch/jbbjtorch.jbbj'), jbbj3d: read('clay/jbbj3d.jbbj'), jbbjclay: read('clay/jbbjclay.jbbj') };

// shows: what `look` shills in the next tick.
const SAY = '\nevery_frame(jb (dt) turn(); shill look() bj)\n';
// [name, old code, ticks, new code, what the next tick shills, or { why } or { error }]
const CASES = [
  ['a changed number shows, and a score stays', 'allin speed = 2\nallin score = 0\njb turn() rotate score += speed bj\njb look() cashout $"{score} {speed}" bj', 3,
    'allin speed = 100\nallin score = 0\njb turn() rotate score += speed bj\njb look() cashout $"{score} {speed}" bj', '106 100'],
  ['a new start doesn\'t undo what happened', 'allin lives = 3\njb turn() rotate lives -= 1 bj\njb look() cashout lives bj', 1, 'allin lives = 9\njb turn() bj\njb look() cashout lives bj\njb unused() rotate lives = 1 bj', '2'],
  ['new rules for old things', 'mint Foe(x, hp = 3)\nallin foes = []\njb turn() push(foes, Foe(len(foes))) bj\njb look() cashout len(foes) bj', 2,
    'mint Foe(x, hp = 3)\nallin foes = []\njb turn() airdrop f in foes jb rotate f.x += 10 bj bj\njb look() cashout map(foes, jb (f) cashout f.x bj) bj\njb more() rotate foes = [] bj', '[10, 11]'],
  ['a new field gets what it starts as', 'mint Foe(x)\nallin foes = []\njb turn() push(foes, Foe(len(foes))) bj\njb look() cashout 1 bj', 2,
    'mint Foe(x, hp = 3, twice = x * 2)\nallin foes = []\njb turn() bj\njb look() cashout foes bj', '[Foe{x: 0, hp: 3, twice: 0}, Foe{x: 1, hp: 3, twice: 2}]'],
  ['fields in another order, and one gone', 'mint Foe(x, y, z)\nallin foes = []\njb turn() push(foes, Foe(1, 2, 3)) bj\njb look() cashout 1 bj', 1,
    'mint Foe(z, x)\nallin foes = []\njb turn() bj\njb look() cashout foes bj', '[Foe{z: 3, x: 1}]'],
  ['a field with nothing to start as', 'mint Foe(x)\nallin foes = []\njb turn() push(foes, Foe(1)) bj\njb look() cashout 1 bj', 1,
    'mint Foe(x, hp)\nallin foes = []\njb turn() bj\njb look() cashout foes bj', { why: "every Foe needs 'hp' now", shows: '[]' }],
  ['a type that is gone', 'mint Foe(x)\nallin foes = []\njb turn() push(foes, Foe(1)) bj\njb look() cashout 1 bj', 1, 'allin foes = []\njb turn() bj\njb look() cashout foes bj', { why: "there's no Foe any more", shows: '[]' }],
  ['a new look for the one you are, where you are', 'mint Me(x, color)\nallin me = Me(5, "red")\njb turn() rotate me.x += 1 bj\njb look() cashout me bj', 4,
    'mint Me(x, color)\nallin me = Me(5, "blue")\njb turn() rotate me.x += 1 bj\njb look() cashout me bj', 'Me{x: 10, color: "blue"}'],
  ['bags: added, taken out and changed', 'allin b = {"a": 1, "b": 2, "c": 3, "d": 4}\njb turn() rotate b.a = 10; rotate b.new = 5; drop(b, "c") bj\njb look() cashout 1 bj'.replace('drop(b, "c")', 'dump(b, "c")'), 1,
    'allin b = {"a": 7, "b": 20, "c": 30, "e": 50}\njb turn() bj\njb look() cashout b bj', '{a: 10, b: 20, e: 50, new: 5}'],
  ['lists: one place changed', 'allin xs = [1, 2, 3]\njb turn() rotate xs[1] = 9 bj\njb look() cashout xs bj', 1, 'allin xs = [7, 8, 7, 7]\njb turn() bj\njb look() cashout xs bj', '[7, 9, 7, 7]'],
  ['packed lists: a new level, with your hole in it', 'allin t = wholes([1, 1, 1, 1])\njb turn() rotate t[0] = 0 bj\njb look() cashout t bj', 1, 'allin t = wholes([1, 2, 2, 1])\njb turn() bj\njb look() cashout t bj', '[0, 2, 2, 1]'],
  ['the same thing in two places is still one thing', 'mint P(x)\nallin a = []\nallin b = rekt\njb turn() push(a, P(1)); rotate b = a[0] bj\njb look() cashout 1 bj', 1,
    'mint P(x)\nallin a = []\nallin b = rekt\njb turn() rotate b.x = 42 bj\njb look() cashout $"{a} {same(a[0], b)}" bj\njb z() rotate b = 1 bj', '[P{x: 42}] bullish'],
  ['something that holds itself', 'allin a = []\njb turn() ape len(a) == 0 jb push(a, a) bj bj\njb look() cashout 1 bj', 1, 'allin a = []\njb turn() bj\njb look() cashout same(a[0][0], a) bj', 'bullish'],
  ['a whole number where decimals go now', 'allin x = 1\njb turn() rotate x += 1 bj\njb look() cashout x bj', 2, 'allin x = 1.0\njb turn() rotate x += 0.5 bj\njb look() cashout x bj', '3.5'],
  ['a decimal where only whole numbers go', 'allin x = 1.5\njb turn() rotate x += 1 bj\njb look() cashout x bj', 2, 'allin x = 1\njb turn() rotate x += 1 bj\njb look() cashout x bj', { why: /'x' can't be that number any more|^$/, shows: /^(2|4\.5)$/ }],
  ['a hint it does not fit', 'allin x = "a"\njb turn() rotate x = x + "b" bj\njb look() cashout x bj', 2, 'allin x: whole = 1\njb turn() rotate x += 1 bj\njb look() cashout x bj', { why: "'x' needs to be a whole number, got str", shows: '2' }],
  ['what never changes now is what the code says', 'allin x = 1\njb turn() rotate x += 1 bj\njb look() cashout x bj', 5, 'allin x = 3\njb turn() bj\njb look() cashout x bj', '3'],
  ['a name that is a jb now', 'allin x = 1\njb turn() rotate x += 1 bj\njb look() cashout x bj', 5, 'jb x() cashout 8 bj\njb turn() bj\njb look() cashout x() bj', '8'],
  ['another kind of thing, with things in it', 'allin x = []\njb turn() push(x, 1) bj\njb look() cashout x bj', 2, 'allin x = {}\njb turn() bj\njb look() cashout x bj', { why: "'x' is a different kind of thing now", shows: '{}' }],
  ['another kind of thing, with nothing in it yet', 'allin x = []\njb turn() bj\njb look() cashout x bj', 2, 'allin x = {}\njb turn() bj\njb look() cashout x bj', '{}'],
  ['something made while playing that holds itself', 'allin a = []\njb turn() ape len(a) == 0 jb allin b = []; push(b, b); push(a, b) bj bj\njb look() cashout 1 bj', 1, 'allin a = []\njb turn() bj\njb look() cashout same(a[0][0], a[0]) bj', 'bullish'],
  ['functions: the same one twice', 'allin fs = []\njb turn() jb me() cashout me bj; push(fs, me); push(fs, me) bj\njb look() cashout 1 bj', 1, 'allin fs = []\njb turn() bj\njb look() cashout len(fs) bj\njb z() rotate fs = [] bj', { why: "'fs' holds a function that's gone", shows: '0' }],
  ['functions: the same one twice, kept', 'allin fs = []\njb turn() ape len(fs) == 0 jb jb me() cashout me bj; push(fs, me); push(fs, me) bj bj\njb look() cashout 1 bj', 1, 'allin fs = []\njb turn() ape len(fs) == 0 jb jb me() cashout me bj; push(fs, me); push(fs, me) bj bj\njb look() cashout same(fs[0], fs[1]) and same(fs[0](), fs[0]) bj', 'bullish'],
  ['functions: a decimal it remembers stays one', 'allin fs = []\njb turn() ape len(fs) == 0 jb allin n: decimal = 2; push(fs, jb () cashout n bj) bj bj\njb look() cashout 1 bj', 1, 'allin fs = []\njb turn() ape len(fs) == 0 jb allin n: num = 2; push(fs, jb () cashout n bj) bj bj\njb look() cashout fs[0]() bj', '2.0'],
  ['functions: a named one in a variable', 'jb a() cashout "a1" bj\njb b() cashout "b1" bj\nallin now = a\njb turn() rotate now = b bj\njb look() cashout now() bj', 1,
    'jb b() cashout "b2" bj\njb a() cashout "a2" bj\nallin now = a\njb turn() bj\njb look() cashout now() bj\njb z() rotate now = a bj', 'b2'],
  ['functions: one without a name, in a list', 'allin fs = []\nallin n = 5\njb turn() push(fs, jb () cashout n bj) bj\njb look() cashout fs[0]() bj', 1,
    'allin fs = []\nallin n = 7\njb turn() push(fs, jb () cashout n * 100 bj) bj\njb look() cashout fs[0]() bj', '700'],
  ['functions: one added beside it', 'allin fs = []\njb turn() push(fs, jb () cashout 1 bj) bj\njb look() cashout fs[0]() bj', 1,
    'allin fs = []\njb turn() allin other = jb () cashout 2 bj; push(fs, jb () cashout 1 bj) bj\njb look() cashout fs[0]() bj', '1'],
  ['functions: one that remembers', 'allin fs = []\njb turn() allin n = 1.0; push(fs, jb () rotate n += 1; cashout n bj) bj\njb look() cashout fs[0]() bj', 2,
    'allin fs = []\njb turn() allin n = 1.0; push(fs, jb () rotate n += 10; cashout n bj) bj\njb look() cashout fs[0]() bj', '13.0'],
  ['functions: two that share', 'allin fs = []\njb turn() ape len(fs) == 0 jb allin n = 1; push(fs, jb () rotate n += 1; cashout n bj); push(fs, jb () cashout n bj) bj bj\njb look() cashout fs[0]() bj', 2,
    'allin fs = []\njb turn() ape len(fs) == 0 jb allin n = 1; push(fs, jb () rotate n += 100; cashout n bj); push(fs, jb () cashout n bj) bj bj\njb look() cashout $"{fs[0]()} {fs[1]()}" bj', '103 103'],
  ['functions: a shared one, half made at the start', 'jb pair() allin n = 1; cashout {"up": jb () rotate n += 1 bj, "more": jb () cashout jb () cashout n bj bj} bj\nallin p = pair()\nallin seen = []\njb turn() p.up(); ape len(seen) == 0 jb push(seen, p.more()) bj bj\njb look() cashout seen[0]() bj', 3,
    'jb pair() allin n = 1; cashout {"up": jb () rotate n += 10 bj, "more": jb () cashout jb () cashout n bj bj} bj\nallin p = pair()\nallin seen = []\njb turn() p.up(); ape len(seen) == 0 jb push(seen, p.more()) bj bj\njb look() cashout seen[0]() bj', '14'],
  ['functions: one that calls itself', 'allin fs = []\njb turn() jb down(n) ape n == 0 jb cashout "a" bj; cashout down(n - 1) bj; push(fs, down) bj\njb look() cashout fs[0](3) bj', 1,
    'allin fs = []\njb turn() jb down(n) ape n == 0 jb cashout "b" bj; cashout down(n - 1) bj; push(fs, down) bj\njb look() cashout fs[0](3) bj', 'b'],
  ['functions: a timer from the start', 'fork "jbbjodot"\nallin t = timer(0.04)\njb turn() bj\njb look() cashout t.done(1 / 60) bj', 2, 'fork "jbbjodot"\nallin t = timer(0.04)\njb turn() bj\njb look() cashout t.done(1 / 60) bj', 'bullish'],
  ['functions: one that needs more now', 'allin fs = []\njb turn() allin n = 1; push(fs, jb () cashout n bj) bj\njb look() cashout len(fs) bj', 1,
    'allin fs = []\njb turn() allin n = 1; allin k = 2; push(fs, jb () cashout n + k bj) bj\njb look() cashout len(fs) bj', { why: "'fs' holds a function that needs 'k' now", shows: '1' }],
  ['functions: a builtin', 'allin f = floor\njb turn() rotate f = round bj\njb look() cashout f(1.6) bj', 1, 'allin f = floor\njb turn() bj\njb look() cashout f(2.6) bj\njb z() rotate f = floor bj', '3'],
  ['random numbers carry on', 'allin a = coinflip(1, 1000000)\nallin b = 0\njb turn() rotate b = coinflip(1, 1000000) bj\njb look() cashout b bj', 1, 'allin a = coinflip(1, 1000000)\nallin b = 0\njb turn() rotate b = coinflip(1, 1000000) bj\njb look() cashout b bj', '=2'],
  ['code that does not parse leaves the old one going', 'allin x = 1\njb turn() rotate x += 1 bj\njb look() cashout x bj', 2, 'allin x = = 1', { error: 1, shows: '4' }],
  ['code that breaks at the start, too', 'allin x = 1\njb turn() rotate x += 1 bj\njb look() cashout x bj', 2, 'allin x = 1\nallin y = [1][3]\njb turn() bj\njb look() cashout x bj', { error: 2, shows: '4' }],
];

function check() {
  const failed = [];
  let passed = 0;
  const test = (name, ok, got) => { if (ok) passed++; else failed.push(`live: ${name}\n  got  ${JSON.stringify(got)}`); };
  const fits = (want, got) => (want instanceof RegExp ? want.test(got) : want === got);
  for (const [how, c] of [['compiled', compiler], ['not compiled', null]]) {
    const given = { jbbj, compiler: c, hot, modules: LIBRARY };
    for (const [name, old, ticks, next, want] of CASES) {
      const was = play({ ...given, code: old + SAY, seed: 5 });
      if (was.first.error) { test(`${name}, ${how}`, false, was.first.error); continue; }
      for (let i = 0; i < ticks; i++) { const r = was.tick(); if (r.error) test(`${name}, ${how}: before`, false, r.error); }
      const r = swap(was, { ...given, code: next + SAY, seed: 5 }), t = r.game.tick(), shows = t.error || t.output;
      if (want === '=2') { // the second roll, not the first one again
        const plain = play({ ...given, code: old + SAY, seed: 5 });
        plain.tick();
        test(`${name}, ${how}`, plain.tick().output === shows, shows);
      } else if (typeof want === 'string') test(`${name}, ${how}`, !r.error && !r.why && shows === want, { why: r.why, error: r.error && r.error.error, shows });
      else test(`${name}, ${how}`, (want.error ? r.error && r.error.line === want.error && r.game === was : !r.error) && (!want.why || fits(want.why, r.why || '')) && fits(want.shows, shows), { why: r.why, error: r.error && r.error.error, shows });
    }
    // What waits for later, and the every_frame the game has switched to.
    const WAIT = (n) => `allin x = 0\njb ring() rotate x += ${n} bj\njb two(dt) shill $"two ${n} {x}" bj\nafter(1, ring)\nevery_frame(jb (dt) ape x > 0 jb every_frame(two) bj; ape x == 0 and key("up") jb after(0.05, ring) bj; shill $"one ${n} {x}" bj)`;
    let g = play({ ...given, code: WAIT(1), seed: 1 });
    for (let i = 0; i < 30; i++) g.tick();
    g = swap(g, { ...given, code: WAIT(5) }).game;
    for (let i = 0; i < 29; i++) g.tick();
    test(`after: not yet, ${how}`, g.tick().output === 'one 5 5' , g.ticks);
    test(`another every_frame, ${how}`, g.tick().output === 'two 5 5', g.ticks);
    g = swap(g, { ...given, code: WAIT(7) }).game;
    test(`and still that one, ${how}`, g.tick().output === 'two 7 5', g.ticks);
    // Nothing is saved or heard from the start behind the scenes.
    const heard = [], host = { save: (k, v) => heard.push([k, v]), beep: () => heard.push('beep'), load: () => 4 };
    const LOUD = 'allin n = load("n")\nsave("n", n)\nbeep(440, 1)\nevery_frame(jb (dt) ape key("up") jb save("up", 1) bj; shill n bj)';
    g = play({ ...given, code: LOUD, host });
    g.tick();
    const many = heard.length;
    g = swap(g, { ...given, code: LOUD, host }).game;
    test(`quiet, ${how}`, heard.length === many && g.tick({ held: 4, fresh: 4, x: 0, y: 0, down: false }).output === '4' && heard.length === many + 1, heard);
  }

  // The guide's own example, and what it says will happen.
  {
    const code = /```\n(fork[^]*?)```/.exec(read('jodot/README.md').replace(/\r\n/g, '\n'))[1], given = { jbbj, compiler, hot, modules: LIBRARY, seed: 1 }, at = (g, x, y) => g.px[y * 320 + x];
    const RIGHT = { held: 2, fresh: 0, x: 0, y: 0, down: false }, PRESS = { held: 16, fresh: 16, x: 0, y: 0, down: false };
    let g = play({ ...given, code });
    for (let i = 0; i < 30; i++) g.tick(RIGHT);
    for (let i = 0; i < 3; i++) g.tick(PRESS);
    const gold = at(g, 235, 120), r = swap(g, { ...given, code: code.replace('"gold"', '"pink"').replace('= 150', '= 400').replace('text(', 'shill $"{coins} {box.x}"\n  text(') });
    g = r.game;
    test("the guide's example", r.why === null && gold === 0xc98a00 && g.tick(RIGHT).output === `3 ${Math.round((225 + 400 / 60) * 1e9) / 1e9}` && at(g, 235, 120) === 0xff8fc7, [gold, g.tick().output, at(g, 235, 120)]);
  }

  // Every sample game: put the same code in halfway, and it goes on exactly as it would have.
  const given = { jbbj, compiler, hot, modules: LIBRARY };
  for (const [name, file, ticks] of [['bags', 'jodot/bags.jbbj', 300], ['moon', 'jodot/moon.jbbj', 300], ['pong', 'jodot/pong.jbbj', 300], ['night', 'jodot/night.jbbj', 40], ['tiny', 'jodot/tiny.jbbj', 300], ['blank', 'jodot/blank.jbbj', 100], ['spin', 'jodot/spin.jbbj', 30], ['pixels', 'jodot/pixels.jbbj', 120], ['sounds', 'jodot/sounds.jbbj', 120], ['stall', 'clay/stall.jbbj', 10], ['digits', 'jodot/digits.jbbj', 40]]) {
    const code = read(file), one = play({ ...given, code, seed: 9 }), a = robot(3), b = robot(3);
    let two = play({ ...given, code, seed: 9 }), why = null;
    for (let i = 0; i < ticks; i++) {
      if (i && i % Math.ceil(ticks / 4) === 0) { const r = swap(two, { ...given, code, seed: 9 }); two = r.game; why = why || r.why || (r.error && r.error.error); }
      one.tick(a(i)); two.tick(b(i));
    }
    test(`${name}, swapped three times`, why === null && one.hash() === two.hash(), { why, one: one.hash(), two: two.hash() });
  }

  // Written down as text and put back in a new one, in the middle of every sample game.
  for (const [how, c] of [['compiled', compiler], ['not compiled', null]]) {
    const given = { jbbj, compiler: c, hot, modules: LIBRARY }, moved = (name, code, ticks) => {
      const one = play({ ...given, code, seed: 9 }), a = robot(3), b = robot(3);
      let two = play({ ...given, code, seed: 9 }), out = ['', ''];
      if (one.first.error) { test(`${name}, as text, ${how}`, false, one.first.error); return; }
      for (let i = 0; i < ticks; i++) {
        if (i && i % Math.ceil(ticks / 4) === 0) { two.hot.text(); const t = two.hot.text(); two = revive(t, { ...given, code }); if (!two || two.hot.text() !== t) { test(`${name}, as text, ${how}`, false, two && [t.slice(0, 200), two.hot.text().slice(0, 200)]); return; } }
        out[0] += JSON.stringify(one.tick(a(i))); out[1] += JSON.stringify(two.tick(b(i)));
      }
      test(`${name}, as text, ${how}`, out[0] === out[1] && one.hash() === two.hash(), [one.hash(), two.hash()]);
    };
    for (const [name, file, ticks] of [['bags', 'jodot/bags.jbbj', 300], ['moon', 'jodot/moon.jbbj', 300], ['pong', 'jodot/pong.jbbj', 300], ['night', 'jodot/night.jbbj', 40], ['tiny', 'jodot/tiny.jbbj', 300], ['spin', 'jodot/spin.jbbj', 20], ['pixels', 'jodot/pixels.jbbj', 120], ['digits', 'jodot/digits.jbbj', 40]]) moved(name, read(file), c ? ticks : 12);
    moved('all sorts', `mint P(x, y = rekt)
allin big = 123456789012345678901234567890
allin none = -0.0
allin all = [1, 2.0, 2.5, "a\\"b", bullish, rekt, big, none, floor, {"k": [1]}, P(1), bytes([1, 2]), decimals([1, none])]
allin me = P(1)
rotate me.y = me
allin fs = []
allin luck = load("luck")
jb pair() allin n = 1.0; push(fs, jb () rotate n += 0.5; cashout n bj); push(fs, jb () cashout n bj) bj
pair()
jb ring() push(all, "rang") bj
every_frame(jb (dt)
  ape len(fs) < 9 jb pair() bj
  airdrop f in fs jb f() bj
  rotate big += 1; rotate me = P(big, me); rotate me.y = rekt
  push(all, P(me, all))
  ape len(all) > 30 jb rotate all = slice(all, 10, len(all)) bj
  ape coinflip(1, 4) == 1 jb after(0.05, ring) bj
  ape coinflip(1, 9) == 1 jb after(0.1, jb () rotate none = none * 1 bj) bj
  shill $"{len(all)} {same(all[1], all[2])} {big} {none} {map(fs, jb (f) cashout f() bj)} {me} {luck} {1 / 3.0} {coinflip(1, 1000)}"
bj)`, 40);
    const LOOK = (c2) => `mint Me(x, color)\nallin me = Me(5, "${c2}")\nevery_frame(jb (dt) rotate me.x += 1; shill me bj)`;
    let g = play({ ...given, code: LOOK('red'), seed: 1 });
    g.tick();
    g = revive(g.hot.text(), { ...given, code: LOOK('red') });
    test(`new looks after moving, ${how}`, swap(g, { ...given, code: LOOK('blue') }).game.tick().output === 'Me{x: 7, color: "blue"}', null);
    const LOADS = 'allin a = load("a")\nallin xs = []\nape a == 7 jb push(xs, [1]) bj\nevery_frame(jb (dt) shill $"{a} {len(xs)} {load("b")}" bj)';
    g = play({ ...given, code: LOADS, seed: 1, host: { load: (k) => ({ a: 7, b: 8 })[k] } });
    g.tick();
    g = revive(g.hot.text(), { ...given, code: LOADS, host: { load: (k) => ({ a: 1, b: 9 })[k] } });
    test(`saves it began with, and new ones, ${how}`, g && g.tick().output === '7 1 9', g && g.tick().output);
    test(`text for other code, ${how}`, revive(g.hot.text(), { ...given, code: 'allin x = [[], []]\nevery_frame(jb (dt) x bj)' }) === null, null);
  }
  return { passed, failed };
}
module.exports = { check, LIBRARY };
if (require.main === module) { const r = check(); console.log(r.failed.join('\n')); console.log(`${r.passed} passed, ${r.failed.length} failed`); }
