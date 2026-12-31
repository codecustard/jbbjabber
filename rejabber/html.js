// make.js for Node: reads the files it needs, and does the hashing.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { prepare, ahead, slim } = require('./make.js');
const read = (...p) => fs.readFileSync(path.join(__dirname, ...p), 'utf8');
const LIBRARY = Object.fromEntries(['rejabber', 'pieces', 'dates'].map((n) => [n, read(`${n}.jbbj`)]));
const sources = { shader: read('../js/shader.js'), jbbj: read('../js/jbbj.js'), allow: read('allow.js'), bridge: read('bridge.js'), library: LIBRARY };
const hash = (s) => crypto.createHash('sha256').update(s).digest('base64');

function html(code, modules, about, inside) {
  const p = prepare(code, modules, about, sources, inside);
  return p.page(hash(p.script), hash(p.css));
}
const still = (code, modules, about) => require('./still.js').still(code, modules, about, LIBRARY, hash);
module.exports = { html, still, ahead, slim, LIBRARY };
