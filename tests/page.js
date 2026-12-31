// The page library, on a stand-in for a browser's page that keeps track of what was asked of it.
const fs = require('fs'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '../page', f), 'utf8');
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js'), { run } = require('../page/web.js'), { html } = require('../page/html.js');

class El {
  constructor(tag, doc) { Object.assign(this, { tag, doc, kids: [], parent: null, attrs: {}, on: {}, own: '', className: '' }); this.val = ''; }
  get firstChild() { return this.kids[0] || null; }
  get nextSibling() { return this.parent.kids[this.parent.kids.indexOf(this) + 1] || null; }
  get textContent() { return this.own + this.kids.map((k) => k.textContent).join(''); }
  set textContent(s) { this.doc.changes++; this.kids.forEach((k) => { k.parent = null; }); this.kids = []; this.own = s; }
  get value() { return this.val; }
  set value(s) { this.doc.changes++; this.val = s; }
  setAttribute(k, v) { this.doc.changes++; this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k, f) { this.on[k] = f; }
  remove() { if (this.parent) this.parent.kids.splice(this.parent.kids.indexOf(this), 1); this.parent = null; if (this.has(this.doc.activeElement)) this.doc.activeElement = this.doc.body; }
  insertBefore(k, at) { this.doc.changes++; this.doc.moved.push(k); k.remove(); this.kids.splice(at ? this.kids.indexOf(at) : this.kids.length, 0, k); k.parent = this; }
  has(k) { return k === this || this.kids.some((x) => x.has(k)); }
  contains(k) { return this.has(k); }
  focus() { this.doc.activeElement = this; }
  setSelectionRange() {}
  all(tag) { return [...(this.tag === tag ? [this] : []), ...this.kids.flatMap((k) => k.all(tag))]; }
  querySelector(s) { return s.split(', ').flatMap((t) => this.all(t))[0] || null; }
}
function open(code, more = {}) {
  const doc = { changes: 0, moved: [], title: '', body: null, made: [] };
  doc.createElement = (t) => { doc.made.push(t); return new El(t, doc); };
  doc.activeElement = doc.body = new El('body', doc);
  const rules = [], sheet = { cssRules: rules, insertRule(text, i) { const style = { setProperty: (k, v) => rule.set.push([k, v]) }, rule = { text, set: [], style }; rule.cssRules = [rule]; rules.splice(i, 0, rule); return i; } };
  const at = new El('main', doc), said = [];
  doc.body.kids.push(at); at.parent = doc.body;
  const r = run({ jbbj, code, modules: { page: read('page.jbbj'), ...more.modules }, at, sheet, doc, failed: (x) => said.push(x.error), now: () => more.date || new Date(2026, 11, 30), compiler: more.compiler });
  const type = (el, s) => { el.val = s; el.on.input(); }, send = () => at.all('form')[0].on.submit({ preventDefault() {} });
  return { doc, at, rules, said, r, type, send, press: (el) => (el.attrs.type === 'submit' ? send() : el.on.click()) };
}
const P = 'fork "page" trust web, clock\n';
// The page as text, for comparing.
const tree = (el) => `${el.tag}${Object.entries(el.attrs).sort().map(([k, v]) => ` ${k}=${v}`).join('')}${el.val ? ` value=${el.val}` : ''}[${el.own}${el.kids.map(tree).join('')}]`;

const HOSTILE = ['<script>alert(1)</script>', '"><img src=x onerror=alert(1)>', "' onmouseover='alert(1)", 'javascript:alert(1)', '</style><script>alert(1)</script>', '${alert(1)}', '&lt;b&gt;', '}{;color:red'];
const LINKS = ['javascript:alert(1)', ' javascript:alert(1)', 'java\nscript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', '//evil.example', '/local', 'http://plain.example', 'https://a b', 'https://\\evil', 'https://a\u0000b', '#', '#a b', '#"><script>', '', 'file:///etc/passwd', 'blob:https://a/b'];

function check() {
  let passed = 0;
  const failed = [];
  const test = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) passed++; else failed.push(`page, ${name}\n  want ${JSON.stringify(want)}\n  got  ${JSON.stringify(got)}`); };

  // ---- text stays text, in every piece ----
  const pieces = { title: 'title(X)', heading: 'heading(X)', text: 'text(X)', words: 'text(["a", X, link(X, "#a")])', button: 'button(X, jb () bj)', link: 'link(X, "https://a.example/")', list: 'list([X, X])', card: 'card(X)', row: 'row([X])', column: 'column(X)', field: 'field(X, X, jb (v) bj)', form: 'form([X], jb () bj)', bare: 'X' };
  for (const [name, p] of Object.entries(pieces)) for (const bad of HOSTILE) {
    const { doc, at, rules, said } = open(`${P}page(${JSON.stringify(bad)}, jb () cashout ${p.replaceAll('X', JSON.stringify(bad))} bj)`);
    const strange = (el) => el.kids.some(strange) || Object.entries(el.attrs).some(([k, v]) => /^on/i.test(k) || String(v).includes(bad)) || !['main', 'body', 'div', 'section', 'h1', 'h2', 'p', 'span', 'ul', 'li', 'form', 'label', 'input', 'button', 'a'].includes(el.tag);
    test(`${name} shows ${bad}`, [said, at.textContent.includes(bad), strange(at), rules.some((x) => JSON.stringify([x.text, x.set]).includes('alert')), doc.title === bad], [[], true, false, false, true]);
  }
  for (const to of LINKS) test(`no link to ${JSON.stringify(to)}`, open(`${P}page("a", jb () cashout link("x", ${JSON.stringify(to).replaceAll('\\u0000', '\u0000')}) bj)`).said.length, 1);
  for (const to of ['https://a.example/b?c=d#e', 'mailto:a@b.example', 'HTTPS://A.example']) test(`a link to ${to}`, open(`${P}page("a", jb () cashout link("x", "${to}") bj)`).at.all('a')[0].attrs.href, to);
  test('a link on the page', open(`${P}page("a", jb () cashout [link("x", "#here"), card("y", {"name": "here"})] bj)`).at.all('a')[0].attrs.href, '#at-here');

  // ---- looks and settings come from a list ----
  const refused = (more) => open(`${P}page("a", jb () cashout text("x", ${more}) bj)`).said[0] || 'fine';
  test('a color', refused('{"color": "red;background:url(x)"}'), 'rugged: color needs a color, like "#ffd60a" (line 174 of page, from your line 2)'.replace('174', /line (\d+)/.exec(refused('{"color": "red;background:url(x)"}'))[1]));
  for (const bad of ['{"back": "url(https://a.example)"}', '{"size": "18px"}', '{"size": 100000}', '{"font": "Comic Sans"}', '{"position": "fixed"}', '{"constructor": 1}', '{"__proto__": 1}', '{"pad": [1, 2, 3]}', '{"wrap": 1}', '{"hover": {"hover": {}}}', '{"hover": 3}', '{"name": "a b"}', '{"name": "<b>"}', '{"keys": "evil"}', '{"limit": -1}', '{"alert": "yes"}', '{"onclick": "alert(1)"}', '{"style": "x"}', '{"tall": "calc(1px)"}']) test(`refuses ${bad}`, refused(bad) !== 'fine', true);
  test('a look', refused('{"color": "red", "size": 20, "pad": [1, 2], "phone": {"size": 12.5}, "hover": {"back": "#fff"}}'), 'fine');

  // ---- web itself, for a program that skips the library ----
  const raw = (x) => open(`web(${x}, jb (a, b, c) bj)`);
  for (const x of ['[["make", 1, "script"]]', '[["make", 1, "iframe"]]', '[["make", 1, "img"]]', '[["make", 0, "div"]]', '[["make", "1", "div"]]', '[["make", 1, "a"], ["set", 1, "onclick", "x"]]', '[["make", 1, "a"], ["set", 1, "innerHTML", "x"]]', '[["make", 1, "a"], ["set", 1, "href", "x"]]', '[["set", 9, "text", "x"]]', '[["kids", 0, [4]]]', '[["drop", 0]]', '[["eval", "x"]]', '[[]]', '3', '[["make", 1, "a"], ["set", 1, "constructor", "x"]]', '[["make", 1, "div"], ["look", 1, 4]]']) {
    const p = raw(x);
    test(`web refuses ${x}`, [p.said.length, p.doc.made], [1, []]);
  }
  const lent = (trust) => open(`fork "sly"${trust}\nact()`, { modules: { sly: 'launch jb act() web([["make", 1, "div"]], jb (a, b, c) bj) bj' } }).said;
  test('a module that is not trusted', lent(''), ["rugged: sly isn't trusted with web (line 1 of sly, from your line 2)"]);
  test('a module that is', lent(' trust web'), []);

  // ---- only what's different changes ----
  const form = open(`${P}allin a = ""\nallin n = 0\npage("a", jb ()\n  cashout [when(a != "", text("typing: " + a)), when(len(a) > 2, card("long")), field("Name", a, jb (v) rotate a = v bj), text("same"), button("more", jb () rotate n += 1 bj), text(n)]\nbj)`);
  const box = form.at.all('input')[0];
  box.focus();
  form.doc.moved.length = form.doc.changes = 0; form.doc.made.length = 0;
  form.type(box, 'a');
  test('the box is the same one, and never moved', [form.at.all('input')[0] === box, form.doc.moved.includes(box), form.doc.moved.length, form.doc.activeElement === box, form.at.textContent], [true, false, 1, true, 'typing: aNamesamemore0']);
  test('one new piece', form.doc.made, ['p']);
  form.doc.changes = 0;
  form.type(box, 'ab');
  test('one letter, one change', [form.doc.changes, form.at.textContent], [1, 'typing: abNamesamemore0']);
  form.type(box, 'abc'); form.type(box, '');
  test('and back', [form.at.textContent, form.doc.activeElement === box], ['Namesamemore0', true]);
  form.doc.changes = 0;
  form.press(form.at.all('button')[0]);
  test('one press, one change', [form.doc.changes, form.at.textContent], [1, 'Namesamemore1']);
  const strict = open(`${P}allin a = ""\npage("a", jb () cashout field("A", a, jb (v) rotate a = slice(v, 0, 2) bj) bj)`), tight = strict.at.all('input')[0];
  strict.type(tight, 'abc');
  test('the program has the last word on what a box says', tight.val, 'ab');
  strict.type(tight, 'abd');
  test('every time', tight.val, 'ab');

  // ---- lists with keys keep each piece ----
  const keyed = open(`${P}allin xs = ["a", "b", "c"]\npage("a", jb () cashout [column(map(xs, jb (x) cashout field(x, x, jb (v) bj, {}) bj)), column(map(xs, jb (x) cashout card(x, {"key": x}) bj)), button("turn", jb () rotate xs = ["c", "a", "b"] bj), button("cut", jb () rotate xs = ["b"] bj)] bj)`);
  const cards = () => keyed.at.all('section'), [a, b, c] = cards();
  keyed.press(keyed.at.all('button')[0]);
  test('moved, not made again', [cards()[0] === c, cards()[1] === a, cards()[2] === b], [true, true, true]);
  keyed.press(keyed.at.all('button')[1]);
  test('the right one stays', [cards().length, cards()[0] === b], [1, true]);
  test('two of one key', open(`${P}page("a", jb () cashout [card("a", {"key": 1}), card("b", {"key": 1})] bj)`).said.length, 1);

  // ---- settings go away again ----
  const off = open(`${P}allin on = bullish\npage("a", jb () ape on jb cashout [text("x", {"alert": bullish, "name": "n"}), button("b", jb () rotate on = bearish bj, {"off": bearish})] bj; cashout [text([link("x", "#n")]), button("b", rekt, {"off": bullish})] bj)`);
  off.press(off.at.all('button')[0]);
  test('settings go away', [off.at.all('p')[0].attrs, off.at.textContent, off.at.all('button')[0].disabled], [{}, 'xb', true]);

  // ---- a program that breaks later ----
  const broken = open(`${P}page("a", jb () cashout button("b", jb () shill 1 // 0 bj) bj)`);
  broken.press(broken.at.all('button')[0]); broken.press(broken.at.all('button')[0]);
  test('says so once, then stops', broken.said, ['rugged: divided by zero (line 2)']);

  // ---- dates ----
  const since = (y, m, d) => { const p = open(`${P}shill days_since(2026, 12, 27)\nshill today()`, { date: new Date(y, m - 1, d) }); return p.r.output; };
  test('days', [since(2026, 12, 27), since(2026, 12, 30), since(2027, 1, 1), since(2028, 3, 1), since(2036, 12, 27)], ['0\nDecember 27, 2026', '3\nDecember 30, 2026', '5\nJanuary 1, 2027', '430\nMarch 1, 2028', '3653\nDecember 27, 2036']);

  // ---- the careers page ----
  const letter = (years, date, comp) => {
    const p = open(read('careers.jbbj'), { date, compiler: comp });
    p.type(p.at.all('input')[0], years); p.send();
    const h = p.at.all('h1')[0].textContent;
    return p.said[0] || `${h} ${p.at.all('section').length === 2 ? p.at.all('p')[3].textContent : p.at.all('p').find((x) => x.attrs.role)?.textContent || ''}`;
  };
  const L = {
    0: 'You have 0 years. JBBJabber is 3 days old, and this', '0.005': 'You have 0.005 years. JBBJabber is 3 days old, and this', 1: 'You said 1 year. JBBJabber is 3 days old. We checked', 9.9: 'You said 9.9 years. JBBJabber is 3 days old. We checked', 10: 'You said 10 years. That’s the experience we asked for', 999999999999: 'You said 999999999999 years. That’s',
    ten: 'You wrote “ten”. The question', '-4': 'You wrote “-4”. The question', '<script>': 'You wrote “<script>”. The question', '': 'Ten years of JBBJabber required. Write a number', '  ': 'Ten years of JBBJabber required. Write a number', ' 3 ': 'You said 3 years.',
  };
  for (const [years, want] of Object.entries(L)) for (const comp of [undefined, compiler]) { const got = letter(years, undefined, comp); test(`careers, ${years}`, got.slice(0, want.length), want); }
  test('a day old', letter('0', new Date(2026, 11, 28)).slice(0, 38), 'You have 0 years. JBBJabber is 1 day o');
  test('in 2030, 3 years is possible', letter('3', new Date(2030, 0, 1)).slice(0, 17), 'You have 3 years.');
  const again = open(read('careers.jbbj')), before = tree(again.at);
  again.type(again.at.all('input')[0], '2'); again.send(); again.press(again.at.all('button')[0]);
  test('apply again gives the same page back', tree(again.at), before);
  test('both ways of running agree', tree(open(read('careers.jbbj'), { compiler }).at), before);

  // ---- the file ----
  const file = html('shill "</script><script>alert(1)</script>"', {}, { title: '<b>"x"</b>' });
  test('one script ends where it should', [file.match(/<\/script>/g).length, file.includes('<b>"x"'), /https?:\/\/(?!www\.w3\.org)/.test(file.split('<script type')[0])], [2, false, false]);
  // ---- the guide's example ----
  const guide = path.join(__dirname, '../page/README.md');
  if (fs.existsSync(guide)) {
    const g = open(/```\n(fork "page"[\s\S]*?)```/.exec(fs.readFileSync(guide, 'utf8'))[1]);
    g.type(g.at.all('input')[0], 'Milk'); g.send();
    test('the guide', [g.said, g.at.all('li').map((x) => x.textContent), g.at.all('input')[0].val], [[], ['MilkDone'], '']);
    g.press(g.at.all('li')[0].all('button')[0]);
    test('the guide, done', g.at.all('li').length, 0);
  }
  return { passed, failed };
}
module.exports = { check };
if (require.main === module) { const r = check(); console.log(`${r.passed} passed, ${r.failed.length} failed`); if (r.failed.length) { console.log(r.failed.join('\n')); process.exit(1); } }
