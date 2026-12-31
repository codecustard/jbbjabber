// Times the same 1,000-line list in ReJabber and in React, on one page.
// node rejabber/compare/build.js folder out.html
// folder: anywhere you've run `npm install react react-dom esbuild`.
const fs = require('fs'), path = require('path');
const [, , folder, out] = process.argv, at = (...p) => path.join(__dirname, ...p), read = (...p) => fs.readFileSync(at(...p), 'utf8');
const from = path.resolve(folder, 'node_modules'), { ahead, slim, LIBRARY } = require('../html.js');
const react = require(path.join(from, 'esbuild')).buildSync({ entryPoints: [at('list.js')], bundle: true, minify: true, write: false, nodePaths: [from], define: { 'process.env.NODE_ENV': '"production"' } }).outputFiles[0].text;
const version = require(path.join(from, 'react/package.json')).version;
const programs = ['use', 'still'].map((how) => { const code = slim(read('list.jbbj').replace('HOW', how)), { js, types } = ahead(code, LIBRARY); return { code, types, js }; });
const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
fs.writeFileSync(out, `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>1,000 lines, ReJabber and React</title>
<style id="looks">body{margin:0}
.row{display:flex;flex-direction:row;gap:16px;flex-wrap:wrap;align-items:center}.column{display:flex;flex-direction:column;gap:16px}.text{font-size:1.125rem;line-height:1.5}.list{display:flex;flex-direction:column;gap:12px;font-size:1.125rem;line-height:1.5}
.button{font-size:1.125rem;font-weight:700;line-height:1.2;padding:15px 24px;border-radius:4px;background-color:#16150f;color:#fff;text-align:center}
header{padding:20px;font:17px/1.5 system-ui,sans-serif}header h1{font-size:24px;line-height:1.2;margin:0 0 8px}table{border-collapse:collapse;font-size:14px;line-height:1.3;margin:16px 0;width:100%;max-width:520px}td,th{padding:8px 4px;border-bottom:1px solid #ccc;text-align:right;font-variant-numeric:tabular-nums}td:first-child,th:first-child{text-align:left}#go{font:700 17px system-ui;padding:14px 22px;border:0;border-radius:4px;background:#ffd60a}pre{white-space:pre-wrap;font-size:14px}</style></head>
<body><header><h1>1,000 lines, ReJabber and React ${version}</h1><p>Milliseconds, the middle of 15 tries, layout included. Lower is better. Stay on this page while it runs.</p><button id="go">Start</button><div id="out"></div></header><main id="page"></main>
<script>${safe(read('../../js/shader.js'))}\n${safe(read('../../js/jbbj.js'))}\n${safe(read('../allow.js'))}\n${safe(read('../bridge.js'))}</script>
<script>const compiled = [${programs.map((p) => `function (R) { ${safe(p.js)} }`).join(',\n')}], programs = ${JSON.stringify({ modules: LIBRARY, list: programs.map(({ code, types }) => ({ code, types })) }).replace(/</g, '\\u003c')};</script>
<script>${safe(react)}</script>
<script>
const $ = (s) => document.querySelector(s), page = () => $('#page');
function clear() { const p = document.createElement('main'); p.id = 'page'; page().replaceWith(p); }
function startOurs(which) {
  const { code, types } = programs.list[which];
  const compiler = { ready: true, build: () => compiled[which], toJS(linked) { const made = linked.files.flatMap((f) => f.ast.filter((st) => st.s === 'mint').map((st) => st.def.type)); linked.types = types.map((i) => made[i]); } };
  jbbjWeb.run({ jbbj, compiler, code, modules: programs.modules, at: page(), sheet: $('#looks').sheet, failed: (r) => { throw new Error(r.error); } });
  return () => {};
}
const SIDES = [['ReJabber', () => startOurs(0), (el) => el.click()], ['React', () => reactList.start(page(), false), reactList.press], ['ReJabber, still', () => startOurs(1), (el) => el.click()], ['React, memo', () => reactList.start(page(), true), reactList.press]];
const middle = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1], rest = () => new Promise((r) => setTimeout(r, 30));
async function time(start, press) {
  const firsts = [], out = {};
  let stop;
  for (let i = 0; i < 5; i++) { clear(); await rest(); const t = performance.now(); stop = start(); page().offsetHeight; firsts.push(performance.now() - t); if (i < 4) stop(); await rest(); }
  out['First draw'] = middle(firsts);
  const b = page().querySelectorAll('button');
  for (const [name, el] of [['Change one from outside', b[0]], ['One line changes itself', b[9]], ['First goes last', b[1]]]) {
    const ts = [];
    for (let i = 0; i < 15; i++) { const t = performance.now(); press(el); page().offsetHeight; ts.push(performance.now() - t); await rest(); }
    out[name] = middle(ts);
  }
  const want = 'Thing 500' + '!'.repeat(15);
  if (![...page().querySelectorAll('p')].some((p) => p.textContent === want) || b[9].textContent !== '15' || page().querySelector('li p').textContent !== 'Thing 15') throw new Error('it did not do what it should');
  stop();
  return out;
}
$('#go').onclick = async () => {
  $('#go').disabled = true;
  try {
    const rs = [];
    for (const [name, start, press] of SIDES) { $('#out').textContent = name + '...'; await rest(); rs.push(await time(start, press)); }
    clear();
    const t = document.createElement('table');
    const line = (cells, tag) => { const tr = t.insertRow(); for (const c of cells) { const e = document.createElement(tag); e.textContent = c; tr.append(e); } };
    line(['', ...SIDES.map((s) => s[0])], 'th');
    for (const k of Object.keys(rs[0])) line([k, ...rs.map((r) => r[k].toFixed(1))], 'td');
    $('#out').replaceChildren(t);
    self.done = rs;
  } catch (e) { $('#out').textContent = 'It stopped: ' + e.message; self.done = e.message; }
  $('#go').disabled = false;
};
</script></body></html>
`);
console.log(`${out} is ready. React's part is ${react.length} letters.`);
const gz = (s) => require('zlib').gzipSync(s).length;
console.log(`zipped: React and the list ${gz(react)}, ours ${gz([read('../../js/shader.js'), read('../../js/jbbj.js'), read('../allow.js'), read('../bridge.js'), programs[0].js, JSON.stringify(Object.values(LIBRARY).map(slim)), programs[0].code].join('\n'))}`);
