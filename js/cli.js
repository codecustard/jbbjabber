#!/usr/bin/env node
// jbbj run program.jbbj [input]
// jbbj page [--still] program.jbbj out.html
const fs = require('fs');
const path = require('path');
const { start, showTrail } = require('./jbbj.js');
const compiler = require('./compile.js');

const args = process.argv.slice(2), isStill = args[0] === 'page' && args.includes('--still');
const [cmd, file, input = ''] = isStill ? args.filter((a) => a !== '--still') : args;
if (!['run', 'page'].includes(cmd) || !file || (cmd === 'page' && !input)) {
  console.error('Usage: jbbj run program.jbbj [input]\n       jbbj page program.jbbj out.html\n       jbbj page --still program.jbbj out.html    only HTML and CSS');
  process.exit(2);
}
let code;
try { code = fs.readFileSync(file, 'utf8'); } catch {
  console.error(`rugged: can't read ${file}`);
  process.exit(2);
}
// fork "name" finds name.jbbj in the same folder.
const modules = {}, folder = path.dirname(file);
for (const f of fs.readdirSync(folder)) {
  if (f.endsWith('.jbbj')) modules[f.slice(0, -5)] = fs.readFileSync(path.join(folder, f), 'utf8');
}
if (cmd === 'page') {
  const { html, still } = require('../rejabber/html.js');
  delete modules[path.basename(file, '.jbbj')];
  let page;
  try { page = (isStill ? still : html)(code, modules, { title: path.basename(file, '.jbbj') }); } catch (e) {
    if (!e.trail) throw e;
    console.error(e.message);
    if (e.trail.length) console.error(showTrail(e.trail));
    process.exit(1);
  }
  fs.writeFileSync(input, page);
  console.log(`${input} is ready. Open it in a browser.`);
  process.exit(0);
}
const r = start(code, { input, compiler, modules, liquidity: 1e9 });
if (r.output) console.log(r.output);
if (r.error) {
  console.error(r.error);
  if (r.trail.length) console.error(showTrail(r.trail));
  process.exit(1);
}
