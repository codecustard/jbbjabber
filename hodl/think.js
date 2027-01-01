// Runs the JBBJabber part: hands it text and lists, and gives back what it cashes out.
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js'), { read } = require('../yap/files.js'), { no } = require('./disk.js');
const MODULES = Object.fromEntries(['compare', 'skip', 'history'].map((n) => [n, read(`hodl/${n}.jbbj`)]));
const NAMES = { written: 4, replay: 2, about: 1, change_lines: 3, history_lines: 2, time_text: 2, rules: 2, skipped: 3, compare: 2, patched: 2, File: 3, Block: 5, read_list: 1, write_list: 1 };
const MAIN = `fork "history"\nfork "skip"\nfork "compare"\n${Object.entries(NAMES).map(([n, k]) => { const a = ['a', 'b', 'c', 'd', 'e'].slice(0, k).join(', '); return `take("${n}", jb (${a}) give(${n}(${a})) bj)`; }).join('\n')}`;

const calls = {}, think = {};
let got = null;
const program = jbbj.start(MAIN, { compiler, modules: MODULES, liquidity: 1e13, natives: { give: [1, ([v]) => { got = v; return null; }], take: [2, ([n, f]) => { calls[n] = f; return null; }] } });
if (program.error) throw new Error(program.error);
for (const n of Object.keys(NAMES)) {
  think[n] = (...args) => {
    const r = program.callAgain(calls[n], args);
    // "damaged" is about the history it was given. Anything else is a bug in hodl.
    if (r.error) { const m = /dyor failed: this (history is damaged: .*?) \(line/.exec(r.error); if (m) no(`This ${m[1]}.`); throw new Error(`${r.error}\n${jbbj.showTrail(r.trail)}`); }
    return got;
  };
}
module.exports = think;
