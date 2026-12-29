// JBBJlender: shapes are closed and face outwards, the stall fits together at any width,
// and the same program gives the same file every time.
const fs = require('fs'), path = require('path');
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js'), { play } = require('../jodot/play.js'), makeGlb = require('../jodot/glb.js');
const read = (...n) => fs.readFileSync(path.join(__dirname, '..', ...n), 'utf8');
const modules = { render: read('jodot', 'render.jbbj'), jbbj3d: read('lender', 'jbbj3d.jbbj'), jbbjlender: read('lender', 'jbbjlender.jbbj') };

function check() {
  let passed = 0;
  const failed = [];
  const test = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) passed++; else failed.push(`lender: ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); };
  const build = (code, how = compiler, seed = 1) => { let model = null; const g = play({ jbbj, compiler: how, modules, code, seed, host: { giveModel: (_, m) => { model = m; } } }); return { error: g.first.error, model, output: g.first.output }; };
  const make = (x) => build(`fork "jbbjlender" as lend\ngive_model("it", lend.parts(lend.finish(${x})))`);

  // By place, not by point: each edge is used once each way, so there are no holes. And its volume.
  const facts = ({ points: p, faces: f }) => {
    const spot = (i) => [0, 1, 2].map((k) => (Math.round(p[i * 3 + k] * 1e6) || 0) / 1e6), edges = new Map(), low = [9e9, 9e9, 9e9], high = [-9e9, -9e9, -9e9];
    let volume = 0;
    for (let i = 0; i < f.length; i += 4) {
      const [a, b, c] = [0, 1, 2].map((k) => spot(f[i + k]));
      for (const [x, y] of [[a, b], [b, c], [c, a]]) { const k = [x, y].join('|'); edges.set(k, (edges.get(k) || 0) + 1); }
      volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
    for (let i = 0; i < p.length / 3; i++) spot(i).forEach((v, k) => { low[k] = Math.min(low[k], v); high[k] = Math.max(high[k], v); });
    const holes = [...edges].filter(([k, n]) => edges.get(k.split('|').reverse().join('|')) !== n).length;
    return { triangles: f.length / 4, holes, volume: Number(volume.toFixed(4)), size: high.map((v, k) => Number((v - low[k]).toFixed(4))) };
  };
  const about = (x) => { const r = make(x); return r.error || facts(r.model); };
  test('box', about('lend.box(1, 2, 3)'), { triangles: 12, holes: 0, volume: 6, size: [1, 2, 3] });
  test('soft box', about('lend.box(1, 2, 3, 0.1)'), { triangles: 44, holes: 0, volume: 5.8853, size: [1, 2, 3] });
  test('very soft box', about('lend.box(1, 1, 1, 5)').holes, 0);
  test('turned', about('lend.turned([[1, 2], [1, 0]], 4)'), { triangles: 16, holes: 0, volume: 4, size: [2, 2, 2] });
  test('turned to a point', about('lend.turned([[0, 3], [1, 0]], 4)'), { triangles: 8, holes: 0, volume: 2, size: [2, 3, 2] });
  test('ribs', about('lend.turned([[0, 1], [1, 0], [0, -1]], 16, 8, 0.2)').holes, 0);
  test('bar', about('lend.tube([[0, 0, 0], [4, 0, 0]], 0.7071067811865476, 4)'), { triangles: 16, holes: 0, volume: 4, size: [4, 1, 1] });
  test('bar straight up', about('lend.tube([[0, 0, 0], [0, 4, 0]], 0.7071067811865476, 4)'), { triangles: 16, holes: 0, volume: 4, size: [1, 4, 1] });
  for (const p of ['[[0, 0, 0], [1, 1, 0], [1, 2, 1], [0, 3, 1]]', '[[0, 3, 0], [0, 0, 0], [1, 0, 0]]', '[[1, 0, 0], [0, 0, 1]]']) { const r = about(`lend.tube(${p}, 0.1, 6)`); test(`tube ${p}`, [r.holes, r.volume > 0], [0, true]); }
  test('sheet', about('lend.sheet(2, 3, jb (u, v) cashout [u, v * 2, 0] bj)'), { triangles: 24, holes: 0, volume: 0, size: [1, 2, 0] });
  test('move and turn', about('lend.move(lend.turn(lend.box(1, 2, 3), 90), 5, 5, 5)'), { triangles: 12, holes: 0, volume: 6, size: [1, 3, 2] });
  test('mirror', about('lend.mirror(lend.move(lend.box(1, 1, 1), 2, 0, 0))'), { triangles: 24, holes: 0, volume: 2, size: [5, 1, 1] });
  test('repeat', about('lend.repeat(3, jb (i) cashout lend.move(lend.box(1, 1, 1), i * 2, 0, 0) bj)'), { triangles: 36, holes: 0, volume: 3, size: [5, 1, 1] });
  test('bend', about('lend.bend(lend.tube([[-3.1416, 0, 0], [-1.5708, 0, 0], [0, 0, 0], [1.5708, 0, 0], [3.1416, 0, 0]], 0.0001, 3), 180)').size.slice(0, 2).map((v) => Number(v.toFixed(2))), [4, 2]);
  const turned = (x) => build(`fork "jbbjlender" as lend\nallin b = lend.bounds(lend.turn(lend.move(lend.box(0.1, 0.1, 0.1), 1, 0, 0), ${x}))\nshill map([0, 1, 2], jb (i) cashout round((b[0][i] + b[1][i]) * 50) bj)`).output;
  test('turns go the way Godot\'s do', [turned('0, 90'), turned('0, 0, 90'), turned('0, 90, 90')], ['[0, 0, -100]', '[0, 100, 0]', '[0, 0, -100]']);

  // Corners: a plain box keeps its edges sharp, and a ball is smooth.
  const count = (x) => { const { model: m } = make(x); return [m.points.length / 3, Math.max(...Array.from({ length: m.normals.length / 3 }, (_, i) => Math.abs(Math.hypot(...m.normals.slice(i * 3, i * 3 + 3)) - 1))) < 1e-9]; };
  test('sharp', count('lend.box(1, 1, 1)'), [24, true]);
  test('smooth', count('lend.turned(map([0, 1, 2, 3, 4, 5, 6, 7, 8], jb (j) ape j % 8 == 0 jb cashout [0, 1 - j / 4] bj; cashout [sin(j * 0.3927), cos(j * 0.3927)] bj), 16)'), [114, true]);
  test('two colors split a point', count('lend.color(lend.turned([[0, 1, "red"], [1, 0, "gold"], [0, -1, "gold"]], 4), "red")')[0] > 0, true);

  // What it says when something's wrong.
  test('flat box', make('lend.box(1, 0, 1)').error.split(' (')[0], 'dyor failed: a box needs sizes above 0');
  test('short tube', make('lend.tube([[0, 0, 0]], 1)').error.split(' (')[0], 'dyor failed: a tube needs 2 places and 3 sides or more');
  test('not a model', build('give_model("a", [1, 2, 3, 4])').error, 'rugged: give_model needs what lend.parts(model) gives (line 1)');

  // The stall, at a few widths.
  const code = read('lender', 'stall.jbbj'), stall = (w, how) => build(code.replace('WIDE: decimal = 2.5', `WIDE: decimal = ${w}`), how);
  for (const w of [1.6, 2.5, 4]) { const r = stall(w); test(`stall ${w} m wide`, r.error || [facts(r.model).holes, facts(r.model).size], [0, [w, 2.6, 1.6]]); }
  const file = (r) => Buffer.from(makeGlb('stall', r.model)).toString('base64'), one = file(stall(2.5));
  test('same file every time', file(build(code, compiler, 99)) === one, true);
  const guide = read('lender', 'README.md').split('```')[1], table = build(guide);
  test('the guide\'s table', table.error || [facts(table.model).holes, facts(table.model).size], [0, [0.9, 0.75, 0.6]]);
  test('same file from the interpreter', file(stall(2.5, null)) === one, true);
  const glb = makeGlb('a "name"', make('lend.color(lend.box(1, 1, 1), "#ff8000")').model), view = new DataView(glb.buffer), json = JSON.parse(Buffer.from(glb.slice(20, 20 + view.getUint32(12, true))).toString());
  test('file', [Buffer.from(glb.slice(0, 4)).toString(), view.getUint32(8, true) === glb.length, json.nodes[0].name, json.accessors.map((a) => a.count), json.accessors[0].min], ['glTF', true, 'a "name"', [24, 24, 24, 36], [-0.5, -0.5, -0.5]]);
  return { passed, failed };
}
module.exports = { check };
if (require.main === module) { const { passed, failed } = check(); console.log(`${passed} passed, ${failed.length} failed`); if (failed.length) { console.log(failed.join('\n')); process.exitCode = 1; } }
