#!/usr/bin/env node
// jbbj run program.jbbj [input]
const fs = require('fs');
const { start } = require('./jbbj.js');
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
const r = start(code, { input, compiler, liquidity: 1e9 });
if (r.output) console.log(r.output);
if (r.error) {
  console.error(r.error);
  process.exit(1);
}
