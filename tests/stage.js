// jodot/three/stage.js: when it gives up looks for speed, and the clock that keeps real time.
// The picture itself needs a graphics card, so that part is looked at by hand in a browser.
const fs = require('fs'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const games = require('../jodot/page.js');

function check() {
  let passed = 0;
  const failed = [], test = (what, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) passed++; else failed.push(`stage: ${what}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); };
  const code = read('jodot/three/stage.js'), THREE = { MathUtils: {} };
  const { pace, card } = new Function('THREE', `${code.replace(/^import .*$/m, '').replace(/^export /gm, '')}\nreturn { pace, card };`)(THREE);

  // fps: how fast each second goes, by level. Gives the level after each second.
  const drive = (fps, seconds, start = 0, at = 0) => {
    const level = { now: start }, p = pace(level, 3), seen = [];
    let now = 5000 + at;
    for (let s = 0; s < seconds; s++) { const many = fps(level.now, s); for (let i = 0; i < many; i++) { now += 1000 / many; p.time(now); } seen.push(level.now); }
    return seen;
  };
  test('fast enough', drive(() => 60, 6), [0, 0, 0, 0, 0, 0]);
  test('a little slow', drive((l) => [40, 55, 60, 60][l], 6), [0, 0, 1, 1, 1, 1]);
  test('very slow', drive((l) => [12, 20, 30, 60][l], 9), [0, 0, 2, 2, 3, 3, 3, 3, 3]);
  test('one slow second is nothing', drive((l, s) => (s % 2 ? 60 : 30), 8), [0, 0, 0, 0, 0, 0, 0, 0]);
  test('a screen that only does 30 gets its looks back', drive(() => 30, 12).at(-1), 0);
  test('and keeps them', [...new Set(drive(() => 30, 40).slice(12))], [0]);
  test('starts at the bottom', drive(() => 10, 8, 3), [3, 3, 3, 3, 3, 3, 3, 3]);
  { const level = { now: 0 }, p = pace(level, 3); let now = 1000; for (let i = 0; i < 20; i++) p.time(now += 2500); test('being away is not being slow', level.now, 0); }

  const names = ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00003EA0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 'Adreno (TM) 660', 'Mali-G78', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 'ANGLE (Intel, Intel(R) Arc(TM) A750 Graphics Direct3D11)', ''];
  test('card names', names.map((n) => { const c = card(n); return [c.name, c.soft, c.weak]; }), [['NVIDIA GeForce RTX 3060', false, false], ['Intel UHD Graphics 620', false, true], ['Apple M2', false, false], ['Adreno 660', false, false], ['Mali-G78', false, false], ['no graphics card in use', true, true], ['Intel Arc A750 Graphics', false, false], ['unknown', false, false]]);

  // ---- real time ----
  const root = { jodot: { RATE: 60, BUTTONS: [] }, jbbj: {} };
  new Function('self', 'root', read('jodot/run.js').replace('})(self);', '})(root);'))(root, root);
  const turns = (fps, most) => { const c = root.gameClock(); if (most) c.allow(most); let n = 0, t = 0; c.due(t); for (let i = 0; i < fps * 10; i++) n += c.due(t += 1000 / fps); return Math.round(n / 10); };
  test('real time', [turns(144), turns(60), turns(30), turns(15), turns(10)], [60, 60, 60, 60, 40]);
  test('real time for longer', [turns(144, 7), turns(60, 7), turns(15, 7), turns(10, 7), turns(5, 7)], [60, 60, 60, 60, 35]);

  const at = (f) => path.join(__dirname, '..', f);
  const made = games.own(read('jodot/three/street.html'), at('jodot/three/street.html'), read('jodot/three/street.jbbj'), {}, 'street');
  test('the street in one file', [made.includes('export function stage'), /(src|href)="(?!data:)/.test(made), made.includes('./stage.js')], [true, false, false]);
  return { passed, failed };
}
module.exports = { check };
if (require.main === module) { const r = check(); console.log(`${r.passed} passed, ${r.failed.length} failed\n${r.failed.join('\n')}`); }
