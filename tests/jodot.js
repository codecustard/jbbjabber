// The engine's page-free half (jodot/play.js): drawing apart from the rules, and sound.
const fs = require('fs'), path = require('path');
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js'), { play, inputs, robot } = require('../jodot/play.js');
const read = (n) => fs.readFileSync(path.join(__dirname, '../jodot', `${n}.jbbj`), 'utf8');
const modules = { render: read('render'), jbbjodot: read('jbbjodot') };

function check() {
  let passed = 0;
  const failed = [];
  const test = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) passed++; else failed.push(`jodot: ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); };
  const game = (code, host = {}, seed = 7, how = compiler) => play({ jbbj, compiler: how, modules, code, seed, host: { gpu: () => true, ...host } });

  // How often it's drawn never changes the game, even if drawing uses random numbers.
  const code = `allin x = 0
every_frame(jb (dt) rotate x += coinflip(0, 9) bj)
draw_frame(jb () clear("black"); rect(x % 300, coinflip(0, 200), 5, 5, "red"); seed(5); rect(random(0, 300), 5, 9, 9, "blue") bj)`;
  const ends = [() => 0, () => 1, (i) => i % 3, (i) => (i % 7 ? 0 : 5)].map((draws) => {
    const g = game(code);
    for (let i = 0; i < 100; i++) { g.tick(); for (let k = draws(i); k > 0; k--) g.draw(); }
    return g.hash();
  });
  test('drawing more or less often', new Set(ends).size, 1);
  const a = game(code), before = (a.tick(), a.draw(), [...a.px]);
  a.hash();
  test('hash leaves the screen alone', [...a.px].join() === before.join(), true);
  test('draws at once, before any tick', (() => { const g = game('draw_frame(jb () clear("white") bj)'); g.draw(); return [g.px[0], g.alive()]; })(), [16777215, true]);
  test('nothing to draw', game('every_frame(jb (dt) clear("white") bj)').draw(), null);
  for (const name of ['night', 'sounds', 'tiny']) {
    const g = game(read(name)), hand = robot(5);
    let error = g.first.error;
    for (let i = 0; i < 600 && !error; i++) { error = g.tick(hand(i)).error; if (!error && i % 2) error = (g.draw() || { error: null }).error; }
    test(`${name} runs`, error, null);
    const b = play({ jbbj, compiler, modules, code: g.tape.code, seed: g.tape.seed, loads: g.tape.loads, host: { gpu: () => true } }), next = inputs(g.tape);
    for (let i = 0; i < g.tape.ticks; i++) b.tick(next());
    test(`${name} replays, never drawn`, b.hash(), g.hash());
  }

  // Things that would change the game have no place in draw_frame.
  for (const [k, use] of Object.entries({ every_frame: 'every_frame(jb (dt) bj)', draw_frame: 'draw_frame(jb () bj)', after: 'after(1, jb () bj)', pressed: 'pressed("up")', beep: 'beep(440, 1)', sound: 'sound({})', hum: 'hum("a", "sine", 99, 1)', give: 'give("a", "b")', save: 'save("a", 1)', load: 'load("a")' })) {
    for (const how of [compiler, null]) {
      const g = game(`draw_frame(jb () ${use} bj)`, {}, 7, how), r = g.draw();
      test(`${k} in draw_frame${how ? '' : ', interpreted'}`, r.error, `rugged: ${k} belongs in every_frame. draw_frame is only for drawing (line 1)`);
    }
  }
  const g = game('draw_frame(jb () button("go", 1, 1, 50) bj)');
  test('button in draw_frame', g.draw().error, 'rugged: pressed belongs in every_frame. draw_frame is only for drawing (line 248 of render, from your line 1)'.replace('248', String(modules.render.split('\n').findIndex((l) => l.includes('cashout pressed("action")')) + 1)));
  test('and fine again after', g.tick().error, null);

  // Sounds reach the page filled in and in range.
  const heard = (src) => { const out = []; const s = game(src, { sound: (p) => out.push(Object.values(p)), hum: (...h) => out.push(h), beep: (...b) => out.push(b) }); return s.first.error || out; };
  test('plain sound', heard('sound({})'), [['square', 440, 440, 0.2, 0.2, 0.5, 0]]);
  test('whole sound', heard('sound({"wave": "sine", "from": 300, "to": 900.5, "secs": 0.5, "fade": 0.1, "volume": 1, "delay": 0.25})'), [['sine', 300, 900.5, 0.5, 0.1, 1, 0.25]]);
  test('two parts', heard('sound([{"wave": "noise"}, {"from": 50, "secs": 1}])'), [['noise', 1000, 1000, 0.2, 0.2, 0.5, 0], ['square', 50, 50, 1, 1, 0.5, 0]]);
  test('kept in range', heard('sound({"from": 5, "to": 99999, "secs": 600, "fade": 900, "volume": 50, "delay": -3})'), [['square', 20, 12000, 4, 4, 1, 0]]);
  test('hum', heard('hum("river", "noise", 400, 0.2); hum("river", "noise", 9, 7); hum("river", "noise", 400, 0)'), [['river', 'noise', 400, 0.2], ['river', 'noise', 20, 1], ['river', 'noise', 400, 0]]);
  test('beep is as it was', heard('beep(440, 0.1)'), [[440, 0.1]]);
  test('no such wave', heard('sound({"wave": "wobble"})'), 'rugged: no such wave: "wobble". There\'s square, saw, triangle, sine and noise (line 1)');
  test('misspelled', heard('sound({"form": 5})'), 'rugged: a sound has no "form". It has wave, from, to, secs, fade, volume, delay (line 1)');
  test('too many parts', heard('sound(map(wholes(9), jb (i) cashout {} bj))'), 'rugged: a sound has up to 8 parts (line 1)');
  test('too many hums', heard('airdrop i in 5 jb hum(str(i), "sine", 99, 1) bj'), 'rugged: only 4 hums at a time (line 1)');
  // Games from before these existed may already use the names.
  test('old names still work', game('allin sound = 5; jb hum(a) cashout a bj; shill sound + hum(1)').first.output, '6');
  return { passed, failed };
}
module.exports = { check };
if (require.main === module) { const { passed, failed } = check(); console.log(`${passed} passed, ${failed.length} failed`); if (failed.length) { console.log(failed.join('\n')); process.exitCode = 1; } }
