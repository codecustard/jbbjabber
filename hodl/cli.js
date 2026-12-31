#!/usr/bin/env node
process.exitCode = require("./hodl.js").main(process.argv.slice(2));
