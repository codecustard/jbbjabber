// Writes motoko/test/Jbbj.test.mo from cases.json. Cases with "needs" are for
// features the Motoko version doesn't have yet, so they are skipped.
const fs = require('fs');
const path = require('path');
const all = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8'));
const q = (s) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t') + '"';
let group = '', body = '';
for (const c of all.filter((x) => !x.needs)) {
  if (c.group !== group) { group = c.group; body += `\n// ${group}\n`; }
  body += `check(${q(c.code)}, ${q(c.output || '')}, ${c.error ? '?' + q(c.error) : 'null'});\n`;
}
fs.mkdirSync(path.join(__dirname, '../motoko/test'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '../motoko/test/Jbbj.test.mo'), `// Generated from tests/cases.json by tests/to-motoko.js. Edit the cases, not this.
import Debug "mo:core/Debug";
import Runtime "mo:core/Runtime";
import Jbbj "../src/Jbbj";

var count = 0;

func check(code : Text, output : Text, error : ?Text) {
  let r = Jbbj.run(code, "gm", 20_000, func() = false);
  if (r.output != output or r.error != error) {
    Runtime.trap("FAIL\\n" # code # "\\nwant " # debug_show (output, error) # "\\ngot  " # debug_show (r.output, r.error));
  };
  count += 1;
};
${body}
Debug.print(debug_show count # " tests passed. wagmi");
`);
