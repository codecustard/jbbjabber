#!/usr/bin/env node
// npm run bench                 the whole scoreboard
// npm run bench -- text rules   just those rows
// npm run bench -- --save       also writes it to bench/RESULTS.md
//
// Each number comes from a process of its own, so no program warms up another one's code.
// The whole list is gone through three times and the best time counts, because anything
// else the machine is doing can only make a program slower.
const { execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { NAMES, measure, hinted, alike } = require('./time.js');
const kit = require('./kit.js');

const args = process.argv.slice(2);
if (args[0] === '--one') { // node bench/run.js --one jbbj loops
  const [, lang, name] = args;
  console.log(JSON.stringify(measure(lang, name, kit.program(name, lang === 'js' ? 'js' : 'jbbj'), kit)));
  process.exit();
}

const unknown = args.filter((a) => a !== '--save' && !NAMES.includes(a));
if (unknown.length) { console.error(`No such row: ${unknown.join(', ')}. There's ${NAMES.join(', ')}.`); process.exit(2); }
const names = NAMES.filter((n) => args.includes(n)), rows = names.length ? names : NAMES;
if (args.includes('--save') && names.length) { console.error('--save is for the whole scoreboard.'); process.exit(2); }
const here = (...p) => path.join(__dirname, ...p), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jbbj-bench-'));
const sh = (cmd, a) => execFileSync(cmd, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const find = (cmds, a) => { for (const c of cmds) try { return [c, sh(c, a).split('\n')[0].trim()]; } catch { /* not installed */ } return null; };
const cc = find(['clang', 'gcc', 'cc'], ['--version']), py = find(['python3', 'python'], ['--version']);

const LANGS = { // JavaScript first: the others have to match its answer
  js: (n) => sh(process.execPath, [__filename, '--one', 'js', n]),
  jbbj: (n) => sh(process.execPath, [__filename, '--one', 'jbbj', n]),
  plain: (n) => (hinted(kit.program(n, 'jbbj')) && n !== 'training' ? sh(process.execPath, [__filename, '--one', 'plain', n]) : null),
  python: (n) => (py ? sh(py[0], [here('time.py'), here('programs', `${n}.py`)]) : null),
  c: (n) => {
    if (!cc) return null;
    const exe = path.join(tmp, n);
    sh(cc[0], ['-O2', '-ffp-contract=off', '-std=gnu11', '-o', exe, here('time.c'), here('programs', `${n}.c`), '-lm']);
    return sh(exe, []);
  },
};

const ms = (v) => (v == null ? '-' : v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : v.toFixed(0));
const times = (v) => (v == null ? '-' : `${v < 10 ? v.toFixed(1) : v.toFixed(0)}x`);
const HEAD = ['', 'jbbj', 'no hints', 'JavaScript', 'Python', 'C', 'against JavaScript', 'against C'];
const ROUNDS = 3, best = {}, table = [];
let wrong = 0;
const wide = [10, 8, 9, 11, 8, 8, 19, 10], line = (cells) => cells.map((c, i) => (i ? c.padStart(wide[i]) : c.padEnd(wide[i]))).join(' ');
const say = (t) => { if (process.stderr.isTTY) process.stderr.write(`\r${t.padEnd(40)}`); };
for (let round = 0; round < ROUNDS; round++) {
  for (const name of rows) {
    for (const [lang, go] of Object.entries(LANGS)) {
      say(`round ${round + 1} of ${ROUNDS}: ${name}, ${lang}`);
      const out = go(name), now = out && JSON.parse(out), had = (best[name] ||= {})[lang];
      if (now && best[name].js && !alike(best[name].js.answer, now.answer)) { wrong++; console.log(`WRONG ANSWER, ${name} in ${lang}: ${now.answer}\n  JavaScript says ${best[name].js.answer}`); }
      best[name][lang] = had && had.ms < now.ms ? had : now;
    }
  }
}
say('');
console.log(`Milliseconds. Lower is better.\n\n${line(HEAD)}`);
for (const name of rows) {
  const r = best[name], t = (l) => r[l] && r[l].ms;
  const row = { name, slower: t('jbbj') / t('js'), cells: [name, ms(t('jbbj')), ms(t('plain')), ms(t('js')), ms(t('python')), ms(t('c')), times(t('jbbj') / t('js')), times(r.c && t('jbbj') / t('c'))] };
  table.push(row);
  console.log(line(row.cells));
}
fs.rmSync(tmp, { recursive: true, force: true });
const about = [`${os.cpus()[0].model.trim()}, ${os.platform()} ${os.arch()}`, `Node ${process.versions.node}`, py && py[1], cc && `${cc[1]}, -O2`].filter(Boolean);
const worst = [...table].sort((a, b) => b.slower - a.slower).slice(0, 3).map((r) => `${r.name} ${times(r.slower)}`);
console.log(`\nFurthest behind JavaScript: ${worst.join(', ')}\n${about.join(' · ')}`);
if (args.includes('--save') && !wrong) {
  const md = (cells) => `| ${cells.join(' | ')} |`;
  fs.writeFileSync(here('RESULTS.md'), `# Scoreboard\n\nVersion ${require('../package.json').version}, ${new Date().toISOString().slice(0, 10)}. Milliseconds, lower is better. Written by \`npm run bench -- --save\`.\n\n${md(HEAD)}\n${md(HEAD.map((h, i) => (i ? '--:' : '---')))}\n${table.map((r) => md(r.cells)).join('\n')}\n\nFurthest behind JavaScript: ${worst.join(', ')}.\n\n${about.map((a) => `- ${a}`).join('\n')}\n`);
  console.log('Saved to bench/RESULTS.md');
}
process.exitCode = wrong ? 1 : 0;
