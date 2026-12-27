#!/usr/bin/env node
// jbbj run program.jbbj [input]
const fs = require('fs');
const path = require('path');
const { start, showTrail } = require('./jbbj.js');
const compiler = require('./compile.js');

const [cmd, file, input = ''] = process.argv.slice(2);
if (cmd !== 'run' || !file) {
  console.error('Usage: jbbj run program.jbbj [input]');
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
const r = start(code, { input, compiler, modules, liquidity: 1e9 });
if (r.output) console.log(r.output);
if (r.error) {
  console.error(r.error);
  if (r.trail.length) console.error(showTrail(r.trail));
  process.exit(1);
}
