// Reads one of our own files, by its path in this repo. The download has its own version of
// this, because there the files are inside the program. See pack.js.
const fs = require('fs'), path = require('path');
module.exports = { read: (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8') };
