# Native test

An experiment. Nothing in jbbj uses it yet.

Takes hinted functions, turns them into a small typed form with every check spelled out (`lower.js`), and writes that as C (`c.js`) or straight to WebAssembly (`wasm.js`).

- `node native/test.js` runs awkward cases through JavaScript, WebAssembly and C. Needs clang with a wasm32 target.
- `node native/fuzz.js` does the same with random functions.

Works on: functions with hints on every argument and on what they cash out, using whole numbers, decimals, bools and packed lists. Not yet: names from outside the function, default arguments, minted types, `%` on decimals, sin, cos and the rest of the maths, printing.
