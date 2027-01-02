// Runs tests/cases.json through the interpreter and the compiler, then checks
// the lessons and that every game survives 300 frames.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const { start, decimal } = require('../js/jbbj.js');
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
    const kept = {};
    const natives = { save: [2, ([k, v]) => { kept[k] = v; return null; }], load: [1, ([k]) => kept[k] ?? null] };
    const r = start(c.code, { input: 'gm', liquidity: 20000, compiler: comp, modules: c.modules, natives });
    check(`${name}: ${c.code}`, [r.output, r.error], [c.output || '', c.error || null]);
    if (c.trail) check(`${name}, path: ${c.code}`, r.trail.map((t) => [t.name, t.line]), c.trail);
  }
}

for (const lesson of LESSONS) {
  for (const ex of [...lesson.fixes, lesson.build]) {
    const run = (code, input, liquidity) => start(code, { input, liquidity });
    check(`${ex.id} starts broken`, grade(ex, ex.code, run) !== null, true);
    check(`${ex.id} solution`, grade(ex, ex.solution, run), null);
    if (ex.expect) check(`${ex.id} shows the right output`, start(ex.solution, { input: ex.input || '' }).output, ex.expect);
  }
  check(`${lesson.id} example runs`, start(lesson.demo.code, { input: '73' }).error, null);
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
  for (; tick < 300 && !error; tick++) error = s.callAgain(frame, [decimal(1 / 60)]).error;
  check(`game: ${game}`, error, null);
}

for (const more of ['./lane.js', './torch.js', './jodot.js', './bench.js', './calls.js', './guess.js', './clay.js', './rejabber.js', './self.js', './hodl.js', './bytes.js', './live.js', './own.js', './tool.js', './keep.js', './names.js', './stage.js', './angles.js']) {
  const r = require(more).check();
  passed += r.passed;
  failures.push(...r.failed);
}

require('./yap.js').check().then((r) => {
  passed += r.passed;
  failures.push(...r.failed);
  console.log(`${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
});
