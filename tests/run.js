// Runs tests/cases.json through the interpreter and the compiler, then checks
// the lessons, the module rules and that every game survives 300 frames.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const { start, Dec } = require('../js/jbbj.js');
const compiler = require('../js/compile.js');
const { LESSONS, grade } = require('../learn/lessons.js');

let passed = 0;
const failures = [];
const check = (name, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) passed++;
  else failures.push(`${name}\n  want ${JSON.stringify(want)}\n  got  ${JSON.stringify(got)}`);
};
const both = [['interpreter', undefined], ['compiler', compiler]];

for (const c of JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8'))) {
  for (const [name, comp] of both) {
    const r = start(c.code, { input: 'gm', liquidity: 20000, compiler: comp });
    check(`${name}: ${c.code}`, [r.output, r.error], [c.output || '', c.error || null]);
  }
}

// Modules keep their own names. Only the compiler does this so far.
const modules = {
  a: 'allin n = 1\njb line(x) rotate n += x; cashout n bj\njb twice(x) cashout line(x) + line(x) bj',
  b: 'fork "a"\njb hi() cashout twice(1) bj',
};
for (const [code, output, error = null] of [
  ['fork "a"; jb line(x) cashout "mine" bj; shill twice(1); shill line(1)', '5\nmine'],
  ['fork "b"; allin n = 50; shill hi(); shill n', '5\n50'],
  ['fork "a"; rotate n = 10; shill line(1)', '11'],
  ['fork "a"\nshill 1\ntwice(bullish)', '1', "rugged: can't do that with num and bool (line 2 of a, from your line 3)"],
]) {
  const r = start(code, { modules, compiler });
  check(`modules: ${code}`, [r.output, r.error], [output, error]);
}

for (const lesson of LESSONS) {
  for (const ex of [...lesson.fixes, lesson.build]) {
    const run = (code, input, liquidity) => start(code, { input, liquidity });
    check(`${ex.id} starts broken`, grade(ex, ex.code, run) !== null, true);
    check(`${ex.id} solution`, grade(ex, ex.solution, run), null);
  }
}

const read = (f) => fs.readFileSync(path.join(root, 'jodot', f + '.jbbj'), 'utf8');
for (const game of ['blank', 'pong', 'bags']) {
  let frame, tick = 0;
  const saved = {}, none = () => null;
  const natives = {
    screen: [1, none], every_frame: [1, ([f]) => { frame = f; return null; }],
    key: [1, ([k]) => k === (tick % 60 < 30 ? 'left' : 'right')], pressed: [1, () => tick % 100 === 0],
    pointer: [0, () => new Map([['x', 0], ['y', 0], ['down', false]])], beep: [2, none],
    save: [2, ([k, v]) => { saved[k] = v; return null; }], load: [1, ([k]) => saved[k] ?? null],
  };
  const s = start(read(game), { natives, modules: { jbbjodot: read('jbbjodot'), render: read('render') }, prelude: 'render', compiler, liquidity: 3e7 });
  let error = s.error;
  for (; tick < 300 && !error; tick++) error = s.callAgain(frame, [new Dec(1 / 60)]).error;
  check(`game: ${game}`, error, null);
}

console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
