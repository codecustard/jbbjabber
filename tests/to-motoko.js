// Writes motoko/test/Jbbj.test.mo from cases.json, the tests every version shares.
const fs = require('fs');
const path = require('path');
const all = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8'));
const q = (s) => '"' + s.replace(/[\\"\n\t\r]|[\u0000-\u001f]/g, (c) => ({ '\\': '\\\\', '"': '\\"', '\n': '\\n', '\t': '\\t', '\r': '\\r' }[c] || `\\u{${c.charCodeAt(0).toString(16)}}`)) + '"';
let group = '', body = '';
for (const c of all) {
  if (c.group !== group) { group = c.group; body += `\n// ${group}\n`; }
  const modules = Object.entries(c.modules || {}).map(([n, code]) => `(${q(n)}, ${q(code)})`).join(', ');
  const trail = c.trail ? `?[${c.trail.map(([n, l]) => `(${q(n)}, ${q(String(l))})`).join(', ')}]` : 'null';
  body += `check(${q(c.code)}, ${q(c.output || '')}, ${c.error ? '?' + q(c.error) : 'null'}, [${modules}], ${trail});\n`;
}
fs.mkdirSync(path.join(__dirname, '../motoko/test'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '../motoko/test/Jbbj.test.mo'), `// Generated from tests/cases.json by tests/to-motoko.js. Edit the cases, not this.
import Debug "mo:core/Debug";
import Map "mo:core/Map";
import Runtime "mo:core/Runtime";
import Text "mo:core/Text";
import Jbbj "../src/Jbbj";

var count = 0;
var failed = 0;

func check(code : Text, output : Text, error : ?Text, modules : [(Text, Text)], trail : ?[(Text, Text)]) {
  let kept = Map.empty<Text, Jbbj.Value>();
  func name(v : Jbbj.Value) : Text { switch v { case (#str(s, _)) s; case _ "" } };
  let r = Jbbj.runWith(code, "gm", 20_000, func() = false, {
    modules;
    natives = [
      { name = "save"; arity = 2; run = func(a, _) { Map.add(kept, Text.compare, name(a[0]), a[1]); ?#rekt } },
      { name = "load"; arity = 1; run = func(a, _) = switch (Map.get(kept, Text.compare, name(a[0]))) { case null ?#rekt; case v v } },
    ];
    seed = 1;
  });
  let path = switch trail { case null true; case (?t) t == r.trail };
  if (r.output != output or r.error != error or not path) {
    failed += 1;
    // One line at a time, because long ones get cut.
    Debug.print("FAIL " # debug_show (count + failed));
    for (line in Text.split(code, #char '\\n')) Debug.print("  " # line);
    for (line in Text.split(r.output, #char '\\n')) Debug.print("| " # line);
    Debug.print("! " # debug_show (r.error, r.trail));
  } else count += 1;
};
${body}
Debug.print(debug_show count # " tests passed, " # debug_show failed # " failed.");
if (failed > 0) Runtime.trap("not wagmi");
`);
