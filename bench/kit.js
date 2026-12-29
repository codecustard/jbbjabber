// What the jbbj programs need: the language, and the two libraries they use.
const fs = require('fs'), path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
module.exports = {
  jbbj: require('../js/jbbj.js'),
  compiler: require('../js/compile.js'),
  modules: { render: read('jodot', 'render.jbbj'), jbbjtorch: read('torch', 'jbbjtorch.jbbj') },
  program: (name, ext) => read('bench', 'programs', `${name}.${ext}`),
};
