// ReJabber, on a stand-in for a browser's page that keeps track of what was asked of it.
const fs = require('fs'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '../rejabber', f), 'utf8');
const jbbj = require('../js/jbbj.js'), compiler = require('../js/compile.js'), { run } = require('../rejabber/bridge.js'), { html, still } = require('../rejabber/html.js');

const LIBRARY = Object.fromEntries(['rejabber', 'pieces', 'dates'].map((n) => [n, read(`${n}.jbbj`)]));

class El {
  constructor(tag, doc) { Object.assign(this, { tag, doc, kids: [], parent: null, attrs: {}, on: {}, own: '', cls: '', val: '' }); }
  get firstChild() { return this.kids[0] || null; }
  get nextSibling() { return this.parent.kids[this.parent.kids.indexOf(this) + 1] || null; }
  get textContent() { return this.own + this.kids.map((k) => k.textContent).join(''); }
  set textContent(s) { this.doc.changes++; this.kids.forEach((k) => { k.parent = null; }); this.kids = []; this.own = s; }
  get className() { return this.cls; }
  set className(s) { this.doc.changes++; this.cls = s; }
  get value() { return this.val; }
  set value(s) { this.doc.changes++; this.val = s; }
  setAttribute(k, v) { this.doc.changes++; this.attrs[k] = v; }
  hasAttribute(k) { return k in this.attrs; }
  get parentNode() { return this.parent; }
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
  doc.look = (name) => JSON.stringify(rules.filter((x) => name && x.text.split(/[^\w-]+/).includes(name)).map((x) => [x.text.replace(name, ''), x.set]));
  const at = new El('main', doc), said = [];
  doc.body.kids.push(at); at.parent = doc.body;
  const r = run({ jbbj, code, modules: { ...LIBRARY, ...more.modules }, at, sheet, doc, failed: (x) => said.push(x.error), now: () => more.date || new Date(2026, 11, 30), compiler: more.compiler });
  const type = (el, s) => { el.val = s; el.on.input(); }, send = () => at.all('form')[0].on.submit({ preventDefault() {} });
  return { doc, at, rules, said, r, type, send, press: (el) => (el.attrs.type === 'submit' ? send() : el.on.click()) };
}
const P = 'fork "rejabber" trust web\nfork "pieces"\nfork "dates" trust clock\n';
const buttonsOf = (p) => p.at.all('ul')[0].all('button');
// The page as text, looks included, for comparing.
const tree = (el) => `${el.tag}${Object.entries(el.attrs).sort().map(([k, v]) => ` ${k}=${v}`).join('')}${el.val ? ` value=${el.val}` : ''}${el.disabled ? ' off' : ''}${el.checked ? ' ticked' : ''} ${el.doc.look(el.className)}[${el.own}${el.kids.map(tree).join('')}]`;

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
  test('a color', refused('{"color": "red;background:url(x)"}'), 'rugged: color needs a color, like "#ffd60a" (line 174 of rejabber, from your line 4)'.replace('174', /line (\d+)/.exec(refused('{"color": "red;background:url(x)"}'))[1]));
  for (const bad of ['{"back": "url(https://a.example)"}', '{"size": "18px"}', '{"size": 100000}', '{"font": "Comic Sans"}', '{"position": "fixed"}', '{"constructor": 1}', '{"__proto__": 1}', '{"pad": [1, 2, 3]}', '{"wrap": 1}', '{"hover": {"hover": {}}}', '{"hover": 3}', '{"name": "a b"}', '{"name": "<b>"}', '{"keys": "evil"}', '{"limit": -1}', '{"alert": "yes"}', '{"onclick": "alert(1)"}', '{"style": "x"}', '{"tall": "calc(1px)"}']) test(`refuses ${bad}`, refused(bad) !== 'fine', true);
  test('a look', refused('{"color": "red", "size": 20, "pad": [1, 2], "phone": {"size": 12.5}, "hover": {"back": "#fff"}}'), 'fine');

  // ---- web itself, for a program that skips the library ----
  const raw = (x) => open(`web(${x}, jb (a, b, c) bj)`);
  for (const x of ['[["make", 1, "script"]]', '[["make", 1, "iframe"]]', '[["make", 1, "img"]]', '[["make", 0, "div"]]', '[["make", "1", "div"]]', '[["make", 1, "a"], ["set", 1, "onclick", "x"]]', '[["make", 1, "a"], ["set", 1, "innerHTML", "x"]]', '[["make", 1, "a"], ["set", 1, "href", "x"]]', '[["set", 9, "text", "x"]]', '[["put", 0, [4], 0]]', '[["put", 0, [], 4]]', '[["drop", [0]]]', '[["drop", [7]]]', '[["eval", "x"]]', '[[]]', '3', '[["make", 1, "a"], ["set", 1, "constructor", "x"]]', '[["make", 1, "div"], ["look", 1, 4]]']) {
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
  test('says so once, then stops', broken.said, ['rugged: divided by zero (line 4)']);

  // ---- dates ----
  const since = (y, m, d) => { const p = open(`${P}shill days_since(2026, 12, 27)\nshill today()`, { date: new Date(y, m - 1, d) }); return p.r.output; };
  test('days', [since(2026, 12, 27), since(2026, 12, 30), since(2027, 1, 1), since(2028, 3, 1), since(2036, 12, 27)], ['0\nDecember 27, 2026', '3\nDecember 30, 2026', '5\nJanuary 1, 2027', '430\nMarch 1, 2028', '3653\nDecember 27, 2036']);

  // ---- the board ----
  for (const comp of [undefined, compiler]) {
    const how = comp ? ', compiled' : '', board = (...date) => open(read('board.jbbj'), { date: new Date(...date), compiler: comp });
    // One line a column: how many, then each ticket's words, due date and note.
    const columns = (p) => p.at.all('ul').map((u) => [u.parent.all('p')[1].textContent, ...u.all('section').map((s) => s.all('p').map((x) => x.textContent).filter((x) => x !== 'Assigned to: me').join(' / '))]);
    const press = (p, words, n = 0) => p.press(p.at.all('button').filter((b) => b.textContent === words)[n]);
    const TEN = 'Get ten years of experience / Due December 27, 2036';
    let p = board(2027, 0, 2);
    test(`board, one ticket${how}`, [p.said, columns(p)], [[], [['0'], ['1', TEN], ['0']]]);
    press(p, 'Done');
    test(`board, done too early${how}`, columns(p), [['0'], ['1', `${TEN} / Sent back. 3,647 days early.`], ['0']]);
    for (const [date, note] of [[[2036, 11, 26], ' / Sent back. 1 day early.'], [[2034, 2, 31], ' / Sent back. 1,002 days early.'], [[2034, 3, 2], ' / Sent back. 1,000 days early.'], [[2034, 3, 3], ' / Sent back. 999 days early.']]) { p = board(...date); press(p, 'Done'); test(`board, done on ${date}${how}`, columns(p)[1][1], TEN + note); }
    p = board(2036, 11, 27); press(p, 'Done');
    test(`board, done on the day${how}`, columns(p), [['0'], ['0'], ['1', TEN]]);
    press(p, 'Open again');
    test(`board, opened again${how}`, columns(p), [['0'], ['1', TEN], ['0']]);
    p = board(2028, 0, 1); press(p, 'Split');
    const year = (n) => `Get year ${n} of experience / Due December 27, ${2026 + n}`;
    test(`board, split${how}`, columns(p), [['9', ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map(year)], ['1', year(1)], ['0']]);
    press(p, 'Done'); press(p, 'Start'); press(p, 'Done');
    test(`board, year 1 is over and year 2 isn't${how}`, columns(p).slice(1), [['1', `${year(2)} / Sent back. 361 days early.`], ['1', year(1)]]);
    p = board(2027, 0, 2); p.send(); p.type(p.at.all('input')[0], 'Buy milk'); p.send();
    test(`board, a new ticket${how}`, [columns(p)[0], p.at.all('input')[0].value], [['1', 'Buy milk / No due date'], '']);
    press(p, 'Start'); press(p, 'Done', 1);
    test(`board, done any day${how}`, [p.said, columns(p)[2]], [[], ['1', 'Buy milk / No due date']]);
  }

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
  // ---- the page editor builds the same file in a browser as the command line does here ----
  const vm = require('vm'), tab = vm.createContext({ console }), at = (...x) => fs.readFileSync(path.join(__dirname, '..', ...x), 'utf8');
  tab.self = tab;
  for (const f of ['js/shader.js', 'js/jbbj.js', 'js/compile.js', 'rejabber/make.js']) vm.runInContext(at(f), tab);
  const sources = { shader: at('js/shader.js'), jbbj: at('js/jbbj.js'), allow: at('rejabber/allow.js'), bridge: at('rejabber/bridge.js'), library: LIBRARY }, sum = (x) => require('crypto').createHash('sha256').update(x).digest('base64');
  for (const [name, code] of [['counter', read('counter.jbbj')], ['todo', at('pages/todo.jbbj')], ['careers', read('careers.jbbj')]]) {
    const made = tab.jbbjPage.prepare(code, {}, { title: name }, sources), whole = made.page(sum(made.script), sum(made.css));
    test(`the editor's ${name}`, whole === html(code, {}, { title: name }), true);
    test(`only what ${name} forks is in it`, ['rejabber', 'pieces', 'dates'].map((m) => JSON.parse(/id="program">(.*?)<\/script>/.exec(whole)[1]).modules[m] !== undefined), [true, true, name === 'careers']);
  }
  const mistake = (() => { try { tab.jbbjPage.prepare(`${P}shill (`, {}, { title: 'x' }, sources); return null; } catch (e) { return [e.message, e.line]; } })();
  test('mistakes come with a line', mistake, ['bad tokenomics: expected a value, got end of line (line 4)', 4]);
  const video = open(at('pages/todo.jbbj'));
  for (const w of ['Milk', 'Milk', 'Eggs', '']) { video.type(video.at.all('input')[0], w); video.send(); }
  video.press(buttonsOf(video)[1]);
  test('the to-do list starter deletes one of two alike', [video.said, video.at.all('li').map((x) => x.textContent), video.at.all('p')[0].textContent], [[], ['MilkDelete', 'EggsDelete'], '2 left']);

  // ---- the guide's examples ----
  const examples = [...read('README.md').matchAll(/```\n(fork "rejabber"[\s\S]*?)```/g)].map((m) => m[1]);
  const buttons = (p, name) => p.at.all('button').filter((b) => b.textContent === name);
  test('the counter in the guide is counter.jbbj', examples[0], read('counter.jbbj'));
  const count = open(examples[0]);
  for (let i = 0; i < 3; i++) count.press(count.at.all('button')[0]);
  test('the counter', [count.said, count.at.textContent], [[], '3Press me']);
  const game = open(examples[1]);
  game.press(buttons(game, 'Score')[1]); game.press(buttons(game, 'Score')[1]); game.press(buttons(game, 'Swap')[0]);
  test('the game', [game.said, game.at.textContent], [[], 'Bo2 pointsScoreAnn0 pointsScoreSwap']);

  // ---- the to-do list ----
  for (const comp of [undefined, compiler]) {
    const p = open(read('todo.jbbj'), { compiler: comp }), rows = () => p.at.all('section').map((s) => `${s.all('input')[0].checked === undefined ? '' : s.all('input')[0].checked ? 'x ' : 'o '}${s.all('label')[0].textContent}${s.all('form').length ? '*' : ''}`);
    const act = (i, name) => p.press(p.at.all('section')[i].all('button').find((b) => b.textContent === name)), tick = (i, on) => { const b = p.at.all('section')[i].all('input')[0]; b.checked = on; b.on.input(); };
    for (const w of ['Milk', 'Eggs', '<b>Tea</b>']) { p.type(p.at.all('input')[0], w); p.send(); }
    test('add', [p.said, rows(), p.at.all('p')[0].textContent], [[], ['o Milk', 'o Eggs', 'o <b>Tea</b>'], '3 left']);
    tick(1, true); act(1, 'Edit');
    test('tick and edit', [rows().length, p.at.all('p')[0].textContent, p.at.all('section')[1].all('form').length], [3, '2 left', 1]);
    act(1, 'Down');
    test('its state moves with it', p.at.all('section').map((s) => s.all('form').length), [0, 0, 1]);
    p.type(p.at.all('section')[2].all('input')[0], 'Eggs, 12'); act(2, 'Save'); act(2, 'Up'); act(1, 'Up');
    test('edit, then up twice', [rows(), p.at.all('section').map((s) => s.all('button').map((b) => b.disabled || false))], [['x Eggs, 12', 'o Milk', 'o <b>Tea</b>'], [[false, true, false, false], [false, false, false, false], [false, false, true, false]]]);
    const list = p.at.all('ul')[0], gone = p.at.all('section')[1].all('button')[3];
    gone.focus(); act(1, 'Delete');
    test('after a delete you are still in the list', p.doc.activeElement === list, true);
    list.removeAttribute('tabindex');
    test('delete', [rows(), p.said], [['x Eggs, 12', 'o <b>Tea</b>'], []]);
  }

  // ---- state ----
  const said = (code) => open(P + code).said[0];
  test('state outside', said('state(1)'), "dyor failed: state only works in a component, while it's being drawn (line 41 of rejabber, from your line 4)".replace('41', /line (\d+) of rejabber/.exec(said('state(1)'))[1]));
  test('state that comes and goes', /same state every time/.test((() => { const p = open(`${P}allin on = bullish\njb c() ape on jb allin a = state(1) bj; cashout button("b", jb () rotate on = not on bj) bj\npage("a", c)`); p.press(p.at.all('button')[0]); return p.said[0]; })()), true);
  test('and that comes later', /same state every time/.test((() => { const p = open(`${P}allin on = bearish\njb c() ape on jb allin a = state(1) bj; cashout button("b", jb () rotate on = not on bj) bj\npage("a", c)`); p.press(p.at.all('button')[0]); return p.said[0]; })()), true);
  const kinds = open(`${P}jb a() allin s = state(0); cashout button($"a{s.now}", jb () rotate s.now += 1 bj) bj\njb b() allin s = state(5); cashout button($"b{s.now}", jb () rotate s.now += 1 bj) bj\nallin on = bullish\njb c() ape on jb cashout [use(a), button("x", jb () rotate on = bearish bj)] bj; cashout [use(b), button("x", jb () bj)] bj\npage("a", c)`);
  kinds.press(kinds.at.all('button')[0]); kinds.press(kinds.at.all('button')[1]);
  test('a different component starts over', kinds.at.textContent, 'b5x');
  const shapes = open(`${P}allin n = 0\njb c() ape n == 0 jb cashout rekt bj; ape n == 1 jb cashout "one" bj; ape n == 2 jb cashout [text("a"), rekt, text("b")] bj; cashout use(c2) bj\njb c2() cashout heading("deep") bj\npage("a", jb () cashout [text("start"), use(c), text("end"), button("b", jb () rotate n = (n + 1) % 4 bj)] bj)`), seen = [];
  for (let i = 0; i < 9; i++) { seen.push(shapes.at.textContent); shapes.press(shapes.at.all('button')[0]); }
  test('nothing, words, a list and another component', [shapes.said, seen.slice(0, 5), seen[8]], [[], ['startendb', 'startoneendb', 'startabendb', 'startdeependb', 'startendb'], 'startendb']);

  // ---- still ----
  const rows = (n) => `${P}allin drawn = 0
allin xs = []
airdrop i in ${n} jb push(xs, {"id": i, "words": $"thing {i}"}) bj
jb row_of(id, words) allin hits = state(0); rotate drawn += 1; cashout row([text(words), button($"{hits.now}", jb () rotate hits.now += 1 bj)]) bj
jb all() cashout [list(map(xs, jb (x) cashout HOW(row_of, [x.id, x.words], x.id) bj)), button("change", jb () rotate xs[${n >> 1}].words = "changed" bj), button("first to last", jb () push(xs, xs[0]); rotate xs = slice(xs, 1, len(xs)) bj), button("cut", jb () rotate xs = filter(xs, jb (x) cashout x.id != 3 bj) bj), button("count", jb () shill drawn bj)] bj
page("a", all)`;
  for (const how of ['use', 'still']) {
    const n = 1000, p = open(rows(n).replace('HOW', how), { compiler }), after = (what) => { p.doc.changes = p.doc.made.length = p.doc.moved.length = 0; p.press(typeof what === 'number' ? p.at.all('li')[what].all('button')[0] : buttons(p, what)[0]); return [p.doc.changes, p.doc.made.length, p.doc.moved.length]; };
    test(`${how}: one of 1,000 changes`, [after('change'), p.at.all('li')[500].textContent], [[1, 0, 0], 'changed0']);
    test(`${how}: one counts`, [after(7), p.at.all('li')[7].textContent], [[1, 0, 0], 'thing 71']);
    test(`${how}: the first goes last`, [after('first to last'), p.at.all('li')[6].textContent, p.at.all('li')[999].textContent], [[1, 0, 1], 'thing 71', 'thing 00']);
    test(`${how}: one goes`, [after('cut'), p.at.all('li').length, p.said], [[0, 0, 0], 999, []]);
  }

  // ---- a component inside one that's left alone ----
  const deep = open(`${P}allin shared = {"value": "x"}
jb inner() allin n = state(0); ape n.now % 2 == 1 jb cashout heading(n.now, {"size": 30}) bj; cashout button($"in {n.now}", jb () rotate n.now += 1 bj) bj
jb outer(x) allin n = state(0); cashout card([text(x), use(jb_inner), text("after"), button($"out {n.now}", jb () rotate n.now += 1 bj)]) bj
allin jb_inner = inner
page("a", jb () cashout [still(outer, ["same"]), still(outer, ["same"]), element("input", [], {}, shared, jb (v) bj), element("input", [], {}, shared, jb (v) bj)] bj)`);
  deep.press(buttons(deep, 'in 0')[1]);
  test('it changes, in its place', [deep.said, deep.at.textContent, deep.at.all('section')[1].kids.map((k) => k.tag)], [[], 'samein 0afterout 0same1afterout 0', ['p', 'h2', 'p', 'button']]);
  deep.press(buttons(deep, 'out 0')[1]);
  test('and stays when what holds it is redrawn', deep.at.textContent, 'samein 0afterout 0same1afterout 1');
  const [one, two] = deep.at.all('input');
  deep.type(one, 'y');
  test('two boxes made from the same bag', [one.val, two.val], ['x', 'x']);
  const looks = open(`${P}allin on = bearish\npage("a", jb () allin l = {"size": 20}; ape on jb rotate l = {"size": 30} bj; cashout [text("x", l), button("b", jb () rotate on = not on bj)] bj)`), sizes = [];
  for (let i = 0; i < 4; i++) { sizes.push(/font-size","([\d.]+)/.exec(looks.doc.look(looks.at.all('p')[0].className))[1]); looks.press(looks.at.all('button')[0]); }
  test('a look goes there and back', sizes, ['1.25', '1.875', '1.25', '1.875']);

  // ---- random changes: the page is always what drawing it from nothing would give ----
  let seed = 11;
  const roll = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; };
  const things = (deep) => Array.from({ length: roll(deep ? 6 : 4) }, () => {
    const key = roll(3) ? '' : `, "key": ${roll(6)}`, w = `w${roll(5)}`, k = roll(deep ? 9 : 5);
    return ['rekt', `"${w}"`, `text("${w}", {"size": ${10 + roll(3)}${key}})`, `button("${w}", ${roll(2) ? 'rekt' : 'jb () bj'}, {"off": ${roll(2) ? 'bullish' : 'bearish'}${key}})`, `field("${w}", "${w}", jb (v) bj${roll(2) ? ', {"limit": 9}' : ''})`,
      `card([${deep && things(deep - 1)}], {"gap": 1${key}})`, `use(echo, [[${deep && things(deep - 1)}]]${key ? `, ${roll(6)}` : ''})`, `list([${deep && things(deep - 1)}])`, `[${deep && things(deep - 1)}]`][k];
  }).join(', ');
  let runs = 0, wrong = null;
  for (let round = 0; round < 60 && !wrong; round++) {
    const looks = Array.from({ length: 6 }, () => `[${things(3)}]`), code = (at) => `${P}jb echo(x) cashout x bj\nallin at = ${at}\nallin looks = [${looks.map((l) => `jb () cashout ${l} bj`)}]\npage("a", jb () cashout [form("", jb () rotate at = (at + 1) % 6 bj), looks[at]()] bj)`;
    const fresh = looks.map((_, i) => open(code(i))), p = open(code(0), { compiler: round % 2 ? compiler : undefined });
    // Two of one key side by side is an error, whichever way you get there.
    for (let i = 0; i < 12; i++) {
      const want = fresh[i % 6];
      if (want.said.length || p.said.length) break;
      if (tree(p.at) !== tree(want.at)) { wrong = [code(i % 6), tree(want.at), tree(p.at)]; break; }
      runs++;
      p.send();
      if (p.said.length && !fresh[(i + 1) % 6].said.length) { wrong = [code(i % 6), p.said]; break; }
    }
  }
  test('random pages match', [wrong, runs > 150], [null, true]);
  // Items with state of their own, against a plain model of what should be there.
  const p = open(`${P}allin xs = []\nallin made = 0\nallin pick = 0\njb item(id) allin n = state(0); cashout button($"{id}:{n.now}", jb () rotate n.now += 1 bj) bj
jb all() cashout [field("pick", pick, jb (v) rotate pick = num(v) bj), ADD, column(map(xs, jb (x) cashout still(item, [x], x) bj))] bj\npage("a", all)`.replace('ADD', 'button("add", jb () allin out = slice(xs, 0, pick); push(out, made); airdrop x in slice(xs, pick, len(xs)) jb push(out, x) bj; rotate xs = out; rotate made += 1 bj), button("cut", jb () allin gone = xs[pick]; rotate xs = filter(xs, jb (x) cashout x != gone bj) bj), button("turn", jb () rotate xs = reverse(xs) bj), button("cycle", jb () push(xs, xs[0]); rotate xs = slice(xs, 1, len(xs)) bj)'));
  let model = [], id = 0, lost = null;
  for (let i = 0; i < 600 && !lost; i++) {
    const at = roll(model.length + 1), what = roll(6);
    if (what < 2 || !model.length) { p.type(p.at.all('input')[0], String(at)); p.press(buttons(p, 'add')[0]); model.splice(at, 0, [id++, 0]); } else if (what === 2) { p.type(p.at.all('input')[0], String(at % model.length)); p.press(buttons(p, 'cut')[0]); model.splice(at % model.length, 1); } else if (what === 3) { p.press(buttons(p, 'turn')[0]); model.reverse(); } else if (what === 4) { p.press(buttons(p, 'cycle')[0]); model.push(model.shift()); } else { const k = at % model.length; p.press(p.at.all('button')[4 + k]); model[k][1]++; }
    const want = model.map((m) => m.join(':')).join(), got = p.at.all('button').slice(4).map((b) => b.textContent).join();
    if (want !== got || p.said.length) lost = [i, what, want, got, p.said];
  }
  test('items keep their own state through 600 random changes', lost, null);

  // ---- still pages: the same program as HTML text ----
  const isError = (f) => { try { f(); return null; } catch (e) { if (!e.trail) throw e; return [e.message, e.line]; } };
  // Reads the file back the way a browser would, as far as these pages go.
  const back = (s) => s.replace(/&(lt|gt|quot|amp|#13);/g, (_, n) => ({ lt: '<', gt: '>', quot: '"', amp: '&', '#13': '\r' })[n]);
  const parse = (file) => {
    const body = file.slice(file.indexOf('<body>\n') + 7, file.lastIndexOf('\n</body>')), stack = [{ kids: [] }];
    let at = 0;
    for (const m of body.matchAll(/<(\/?)([a-z][a-z0-9]*)((?: [a-z]+="[^"<>]*")*)>|([^<>]+)|([^])/g)) {
      const up = stack[stack.length - 1];
      if (m[5] || m.index !== at) return `stray ${m[5]} at ${m.index}`;
      at += m[0].length;
      if (m[4]) up.own += back(m[4].replace(/\r\n?/g, '\n'));
      else if (m[2] && !m[1] && stack.some((x) => x.tag === 'p') && !['span', 'a', 'label'].includes(m[2])) return `${m[2]} would end a p`;
      else if (m[1]) { if (stack.pop().tag !== m[2]) return `</${m[2]}> closes something else`; } else {
        const el = { tag: m[2], own: '', kids: [], attrs: Object.fromEntries([...m[3].matchAll(/ ([a-z]+)="([^"]*)"/g)].map((x) => [x[1], back(x[2])])) };
        up.kids.push(el); stack.push(el);
      }
    }
    return stack.length === 1 ? stack[0].kids[0] : 'something is left open';
  };
  const css = (file) => /<style id="looks">([^]*?)<\/style>/.exec(file)[1];
  // A <p> with more than words in it becomes a <div>, so those count as one here.
  const shape = (el) => (typeof el === 'string' ? el : [el.tag === 'p' ? 'div' : el.tag, el.own, Object.entries({ ...el.attrs, ...(el.cls ? { class: el.cls } : {}) }).filter(([k]) => el.tag !== 'main').sort(), el.kids.map(shape)]);
  const rulesOf = (p) => p.rules.filter((x) => / \.s\d|\.s\d/.test(x.text) && x.set.length).map((x) => x.text.replace('{}', () => `{${x.set.map((s) => s.join(':')).join(';')}}`));
  const both = (name, code) => {
    const live = open(code), file = still(code, {}, { title: 'x' }), seen = parse(file);
    test(`still, ${name}`, [live.said, shape(seen), css(file).split('\n').filter((r) => /\.s\d/.test(r)), /script|\son\w+=/i.test(file.replace(/<title>[^]*?<\/title>/, '').replace(/script-src 'none'/, '').replace(/>[^<>]*</g, '><'))], [[], shape(live.at), rulesOf(live), false]);
    return file;
  };
  for (const [name, p] of Object.entries(pieces)) for (const bad of [...HOSTILE, '--><!--', '<!--', '</main></body>', '&#60;b>', '&amp;lt;', 'a\rb', '\n a  b\n', ']]>', '\u2028"\'`']) {
    const code = `${P}page(${JSON.stringify(bad).replaceAll('\\r', '\r')}, jb () cashout ${p.replaceAll('X', JSON.stringify(bad).replaceAll('\\r', '\r'))} bj)`;
    if (['button', 'field', 'form'].includes(name)) test(`still, no ${name}`, /can't have a (button|box|form)/.test(isError(() => still(code, {}, { title: 'x' }))[0]), true);
    else {
      const file = both(`${name} shows ${JSON.stringify(bad)}`, code);
      test('and the title', back(/<title>([^]*?)<\/title>/.exec(file)[1]), bad);
    }
  }
  for (const to of LINKS) test(`still, no link to ${JSON.stringify(to)}`, isError(() => still(`${P}page("a", jb () cashout link("x", ${JSON.stringify(to).replaceAll('\\u0000', '\u0000')}) bj)`, {}, { title: 'x' })) !== null, true);
  both('links', `${P}page("a", jb () cashout [link("x", "https://a.example/?a=1&b=2&lt=3'(z)"), link("y", "mailto:a@b.example"), link("z", "#here"), card("w", {"name": "here"})] bj)`);
  both('looks', `${P}page("a", jb () cashout text("x", {"font": "serif", "size": 21.7, "pad": [1.5, 0], "spaces": bullish, "lift": 2, "tall": "screen", "spacing": -0.0000001, "wide": 1 / 3, "back": "#FFF", "hover": {"color": "red"}, "phone": {"size": 12, "way": "row"}}) bj)`);
  both('the order rules come in', `${P}page("a", jb () cashout [text("x"), text("y", {"size": 9}), text("z"), heading("h"), text("y", {"size": 9})] bj)`);
  both('a quote in an address', `${P}page("a", jb () cashout link("x", ${JSON.stringify('https://a.example/?"onclick="x')}) bj)`);
  both('only a hover', `${P}page("a", jb () cashout element("p", ["x"], {"hover": {"color": "#fff"}}) bj)`);
  both('a card in text', `${P}page("a", jb () cashout text(["a", link(["b"], "#c"), element("span", [card("d")]), "e"]) bj)`);
  both('changes made twice', `jb f(a, b, c) bj\nweb([["make", 1, "p"], ["make", 2, "p"], ["make", 3, "p"], ["make", 4, "p"], ["set", 1, "text", "1"], ["set", 2, "text", "2"], ["set", 2, "name", "two"], ["set", 3, "text", "3"], ["put", 0, [1, 2, 3], 0]], f)\nweb([["put", 0, [3, 4], 2], ["drop", [1]], ["set", 2, "name", rekt], ["title", "t"]], f)`);
  test('a zero byte', still(`${P}page("a", jb () cashout text("a\0b") bj)`, {}, { title: 'x' }).includes('a\ufffdb'), true);
  const lines = (what) => isError(() => still(`${P}jb me()\n  cashout [\n    text("a"),\n    ${what},\n  ]\nbj\npage("a", me)`, {}, { title: 'x' }));
  for (const [what, why] of [['button("b", jb () bj)', 'a button'], ['field("a", "", jb (v) bj)', 'a box to type in or tick'], ['check("a", bullish, jb (v) bj)', 'a box to type in or tick'], ['form("a", jb () bj)', 'a form'], ['text("a", {"off": bullish})', "'off'"], ['text("a", {"limit": 3})', "'limit'"]]) test(`still, ${what}`, lines(what), [`rugged: a still page can't have ${why}, because that needs a program and there's none in it (line 7)`, 7]);
  test('still, a bad look has its line', lines('card([text("b", {"color": "nope"})])'), ['rugged: color needs a color, like "#ffd60a" (line 7)', 7]);
  test('still, a link in a link', lines('element("a", [text(["b", link("c", "#d")])])'), ["rugged: a still page can't have a link inside a link (line 7)", 7]);
  test('still, a heading in a heading', lines('title([heading("b")])'), ["rugged: a still page can't have a heading inside a heading (line 7)", 7]);
  test('still, a loose li', lines('element("li", ["b"])'), ["rugged: a still page can't have an 'li' outside a 'ul' (line 7)", 7]);
  test('still, the date', lines('text(today())'), ["rugged: a still page can't know the date. It would always say the day you made it (line 17 of dates, from your line 7)".replace('17', /line (\d+) of/.exec(lines('text(today())')[0])[1]), 7]);
  test("still, in a module of yours", isError(() => still('fork "rejabber" trust web\nfork "mine"\npage("a", part)', { mine: 'fork "pieces"\nlaunch jb part()\n  cashout button("a")\nbj' }, { title: 'x' })), ["rugged: a still page can't have a button, because that needs a program and there's none in it (line 3 of mine, from your line 3)", 3]);
  test('still, no page', isError(() => still('shill 1', {}, { title: 'x' })), ["rugged: this program doesn't make a page", null]);
  const chance = `${P}page("a", jb () cashout text(random(0, 1)) bj)`;
  test('still, the same file every time', still(chance, {}, { title: 'x' }) === still(chance, {}, { title: 'x' }), true);
  const guide = both('the guide', read('guide.jbbj'));
  test('the guide refuses scripts', [/content="default-src 'none'; script-src 'none'; style-src 'sha256-[\w+/=]{44}'/.test(guide), guide.includes('<script'), guide.includes(`sha256-${sum(css(guide))}'`)], [true, false, true]);
  const shown = (el) => [...(el.own.startsWith('fork ') ? [el.own] : []), ...el.kids.flatMap(shown)];
  test("the guide's examples are the README's", shown(parse(guide)).map((x) => `${x}\n`), examples);
  let stills = 0;
  for (let round = 0; round < 150; round++) {
    const code = `${P}jb echo(x) cashout x bj\npage("a", jb () cashout [${things(3)}] bj)`;
    if (open(code).said.length || isError(() => still(code, {}, { title: 'x' }))) continue;
    both(`random page ${round}`, code); stills++;
  }
  test('enough of them were fine', stills > 20, true);
  return { passed, failed };
}
module.exports = { check };
if (require.main === module) { const r = check(); console.log(`${r.passed} passed, ${r.failed.length} failed`); if (r.failed.length) { console.log(r.failed.join('\n')); process.exit(1); } }
