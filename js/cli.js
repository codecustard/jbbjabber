#!/usr/bin/env node
// jbbj run program.jbbj [input], and the rest of ../yap/yap.js.
require('../yap/yap.js').main(process.argv.slice(2), 'jbbj').then((r) => { if (typeof r === 'number') process.exitCode = r; });
