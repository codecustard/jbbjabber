// The scoreboard's programs get the same answers as their JavaScript twins, also the second time.
const { NAMES, measure, hinted, alike } = require('../bench/time.js'), kit = require('../bench/kit.js');
const twice = (run) => { run(); run(); return 0; };

function check() {
  let passed = 0;
  const failed = [];
  for (const name of NAMES) {
    const want = measure('js', name, kit.program(name, 'js'), kit, twice).answer, code = kit.program(name, 'jbbj');
    for (const lang of hinted(name, code) ? ['jbbj', 'plain'] : ['jbbj']) {
      let got;
      try { got = measure(lang, name, code, kit, twice).answer; } catch (e) { got = e.message; }
      if (alike(want, got)) passed++; else failed.push(`bench: ${name}, ${lang}\n  got  ${got}\n  want ${want}`);
    }
  }
  return { passed, failed };
}
module.exports = { check };
