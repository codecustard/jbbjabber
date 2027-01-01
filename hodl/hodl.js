// The commands.
const fs = require('fs'), path = require('path'), os = require('os');
const { no, trip } = require('./disk.js'), { Store } = require('./store.js'), { upgrade } = require('./upgrade.js'), { Folder, folderHash, forThinking, known, isSame, checkPaths } = require('./folder.js');
const think = require('./think.js'), { read } = require('../yap/files.js');

const HELP = `hodl ${JSON.parse(read('package.json')).version}. Keeps every version of a folder.

  hodl start                  begin a history in this folder
  hodl save "why"             save everything that changed
  hodl changes [file]         what's different since the last save
  hodl history [how many]     who, when and why, newest first
  hodl back 12                make the folder the way it was at save 12
  hodl back 12 notes.txt      the same for one file, or one folder
  hodl check                  rebuild every save and check that nothing is damaged

Names in .hodlskip are left out, one a line, like node_modules/. A .gitignore works too.`;

const SKIP = `# What hodl leaves out, one a line. The rules are the same as .gitignore's.
node_modules/
.DS_Store
.env
`;

const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
// Nothing from a history may move the cursor or hide text.
// eslint-disable-next-line no-control-regex
const tame = (s) => s.replace(/[\u0000-\u0008\u000a-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '?');
const COLORS = { name: 1, quiet: 2, new: 32, gone: 31 };
function painted(pieces, color) {
  let out = '';
  for (const [style, text] of pieces) out += style === 'end' ? '\n' : color && COLORS[style] ? `\u001b[${COLORS[style]}m${tame(text)}\u001b[0m` : tame(text);
  return out.replace(/\n$/, '');
}

function findRoot(from) {
  for (let d = path.resolve(from); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, '.hodl', 'history'))) return d;
    if (d === path.dirname(d)) return no("There's no history here yet. Begin one with: hodl start");
  }
}

function whoami(given) {
  if (given || process.env.HODL_WHO) return given || process.env.HODL_WHO;
  const git = (k) => { try { return require('child_process').execFileSync('git', ['config', k], { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' }).trim(); } catch { return ''; } };
  const name = git('user.name'), mail = git('user.email');
  return name ? name + (mail ? ` <${mail}>` : '') : os.userInfo().username;
}

// A folder with its history open.
class Work {
  constructor(from) { this.folder = new Folder(findRoot(from)); this.store = new Store(this.folder.own); this.count = this.store.count; }
  lines(i) { return this.store.text(i).split('\n'); }
  about(i) { return think.about(this.lines(i)); }

  // Every file as it was at save n, as JBBJabber has them. each(i, files, touched) after every save.
  files(n, each, at = null) {
    const files = new Map(), first = this.store.from, put = (i, lines) => { const touched = think.replay(files, lines); if (each) each(i, files, touched); };
    if (n && n < first) no(`The files of save ${n} were left out of this history. It starts at save ${first}.`);
    if (at) put(at[0] - 1, at[1]);
    for (let i = at ? at[0] : first - 1; i < n; i++) put(i, this.lines(i));
    return files;
  }
  // The same, as { kind, run, hash, bytes }, and checked against the save's own hash.
  version(n) {
    const step = this.folder.step(), from = this.folder.copyBefore(n), all = (files) => new Map([...files].map(([p, f]) => [p, known(f)]));
    // Goes past places where there should be a copy? Then there is one from now on.
    const passing = (i, files) => { if ((i + 1) % step === 0 && !(from && from[0] === i + 1)) { const about = this.about(i); if (folderHash(all(files)) === about.get('folder')) this.folder.keepCopy(i + 1, think.written(about, new Map(), files, about.get('folder')).join('\n')); } };
    const right = (files) => { const out = all(files); return !n || folderHash(out) === this.about(n - 1).get('folder') ? out : null; };
    let out = null;
    if (from) try { out = right(this.files(n, passing, from)); } catch (e) { if (!e.plain || e.missing) throw e; }
    // It could be the copy that's wrong, so once more without any.
    if (from && !out) fs.rmSync(path.join(this.folder.own, 'copies'), { recursive: true, force: true });
    return out || right(this.files(n, passing)) || no(`This history is damaged: save ${n} doesn't come out the way it was.`);
  }
  last() {
    if (this.known) return this.known;
    this.known = this.folder.load(this.count);
    if (!this.known) { this.folder.keep(this.count, this.version(this.count), 0); this.known = this.folder.load(this.count); }
    return this.known;
  }
  // What's different between the last save and the folder.
  different() {
    const last = this.last(), now = this.folder.scan(last), paths = [];
    for (const p of new Set([...last.files.keys(), ...now.files.keys()])) if (!isSame(last.files.get(p), now.files.get(p))) paths.push(p);
    return { last, now, paths: paths.sort() };
  }
  // Those files, before and after, for JBBJabber.
  sides({ last, now, paths }) {
    const old = new Map(), next = new Map();
    for (const p of paths) {
      const a = last.files.get(p), b = now.files.get(p);
      if (a) old.set(p, forThinking(a, a.kind === 'data' ? null : this.folder.kept(a)));
      if (b) { if (!b.bytes) b.bytes = b.kind === 'link' ? Buffer.from(fs.readlinkSync(this.folder.at(p))) : fs.readFileSync(this.folder.at(p)); next.set(p, forThinking(b, b.bytes)); }
    }
    return [old, next];
  }

  save(why, who) {
    const d = this.different();
    if (!d.paths.length) return null;
    const [old, next] = this.sides(d), folder = folderHash(d.now.files), when = new Date();
    const info = new Map([['parents', this.count ? [1] : []], ['who', who], ['when', Math.floor(when / 1000)], ['zone', -when.getTimezoneOffset() || 0], ['why', why]]);
    const data = d.paths.map((p) => d.now.files.get(p)).filter((f) => f && f.kind === 'data').map((f) => [f.hash, f.bytes]);
    const before = this.count;
    this.store.add(think.written(info, old, next, folder).join('\n'), data);
    trip('after');
    // Read it back from the disk and rebuild it, before saying it worked.
    this.store = new Store(this.folder.own);
    this.count = this.store.count;
    const n = this.count, wrong = (what) => no(`Save ${n} didn't come out right (${what}). Your files are fine. Please report this.`);
    if (n !== before + 1) wrong("it isn't there");
    think.replay(old, this.lines(n - 1));
    const all = new Map(d.last.files);
    for (const p of d.paths) { all.delete(p); if (old.has(p)) all.set(p, known(old.get(p))); }
    if (folderHash(all) !== folder || this.about(n - 1).get('folder') !== folder) wrong('it rebuilds into something else');
    for (const [hash] of data) this.store.bytesOf(hash);
    for (const [p, f] of all) { const now = d.now.files.get(p); f.when = now.when; }
    // Only there to be quick next time, so it's fine without.
    try { this.folder.keep(n, all); } catch { /* the next hodl makes it again */ }
    if (n % this.folder.step() === 0) this.version(n);
    return { n, paths: d.paths };
  }

  // Makes the files that are picked the way they were at save n.
  back(n, pick) {
    const target = this.version(n), last = this.last(), now = this.folder.scan(last).files, change = new Map();
    checkPaths(target.keys());
    for (const p of new Set([...now.keys(), ...target.keys()])) if (pick(p) && !isSame(now.get(p), target.get(p))) change.set(p, target.get(p) || null);
    if (!change.size) return [];
    // Could anything be lost? Not if every file that's about to change is in the history.
    let risky = [...change.keys()].filter((p) => now.has(p) && !isSame(now.get(p), last.files.get(p)));
    // Most often they're the way they were put the last time. Only a guess, so it's compared.
    const at = risky.length ? this.folder.wasPut() : null;
    if (at && at.save >= this.store.from && at.save <= this.count) try { if (folderHash(at.files) === this.about(at.save - 1).get('folder')) risky = risky.filter((p) => !isSame(at.files.get(p), now.get(p))); } catch { /* then the long way */ }
    if (risky.length) {
      const found = new Set();
      try { this.files(this.count, (i, files, touched) => { for (const p of touched) if (risky.includes(p) && files.has(p) && isSame(known(files.get(p)), now.get(p))) found.add(p); }); } catch (e) { if (!e.missing) throw e; } // not here means not known to be saved
      const lost = risky.filter((p) => !found.has(p));
      if (lost.length) no(`These have changes that aren't saved, and going back would lose them:\n${lost.slice(0, 10).map((p) => `  ${tame(p)}`).join('\n')}${lost.length > 10 ? `\n  and ${lost.length - 10} more` : ''}\nSave first: hodl save "why"`);
    }
    // A file that's skipped, but was saved back then.
    const hidden = [...change].filter(([p, to]) => to && !now.has(p) && !this.folder.through(p) && fs.lstatSync(this.folder.at(p), { throwIfNoEntry: false })?.isDirectory() === false).map(([p]) => p);
    if (hidden.length) no(`This would write over ${tame(hidden[0])}, which hodl skips, so it isn't saved. Move it away first.`);
    this.folder.swap('doing', JSON.stringify({ to: n, change: [...change.keys()], was: [...change.keys()].map((p) => (now.has(p) ? [p, now.get(p).kind, now.get(p).hash] : null)).filter(Boolean) }));
    const done = this.finish(change, now);
    this.folder.nowPut(n, target);
    return done;
  }
  finish(change, was) {
    // A picture that's kept somewhere else doesn't stop the rest.
    const absent = [];
    for (const [p, f] of change) if (f && !f.bytes) try { f.bytes = this.store.bytesOf(f.hash); } catch (e) { if (!e.missing) throw e; absent.push(`  ${tame(p)}: ${e.message}`); change.delete(p); }
    const left = this.folder.put(change, was);
    fs.rmSync(path.join(this.folder.own, 'doing'), { force: true });
    if (left.length) no(`These were left alone, because they changed while hodl was working, or a file it skips is in the way:\n${left.map((p) => `  ${tame(p)}`).join('\n')}`);
    if (absent.length) no(`Everything else is done, but these were left as they are, because they aren't here:\n${absent.join('\n')}`);
    return [...change.keys()];
  }
  // hodl was stopped in the middle of going back. Every file is either the old one or the new
  // one, so carry on.
  recover(say) {
    let doing;
    try { doing = JSON.parse(fs.readFileSync(path.join(this.folder.own, 'doing'), 'utf8')); } catch { return; }
    const target = this.version(doing.to);
    say(`hodl was stopped while going back to save ${doing.to}. Finishing that first.`);
    this.finish(new Map(doing.change.map((p) => [p, target.get(p) || null])), new Map(doing.was.map(([p, kind, hash]) => [p, { kind, hash }])));
  }

  // Rebuilds everything there is to rebuild. What isn't here is said, and isn't damage.
  check(say) {
    let files = 0, saves = 0;
    const missing = [], now = new Map(), data = new Set();
    const see = (i, all, touched) => {
      for (const p of touched) if (all.has(p)) {
        const f = known(all.get(p));
        if (f.kind === 'data' && !data.has(f.hash)) { data.add(f.hash); try { this.store.bytesOf(f.hash); } catch (e) { if (!e.missing) throw e; missing.push(`${tame(p)} from save ${i + 1}: ${e.message}`); } }
        f.bytes = null; now.set(p, f); files++;
      } else now.delete(p);
      if (folderHash(now) !== this.about(i).get('folder')) no(`Save ${i + 1} is damaged: it doesn't come out the way it was. The ones before it are fine.`);
      saves++;
    };
    let whole = true;
    const all = new Map();
    for (const b of this.store.list) {
      try { this.store.block(b); } catch (e) { if (!e.missing) throw e; missing.push(e.message); whole = false; }
      if (b.kind === 'dropped') { missing.push(`Saves ${b.first} to ${b.last} were left out of this history. Who, when and why are still here.`); continue; }
      if (whole) for (let i = b.first - 1; i < b.last; i++) see(i, all, think.replay(all, this.lines(i)));
    }
    say(`${many(saves, 'save')} and ${many(files, 'version')} of files. All of them are fine.`);
    if (!whole) say(`${many(this.count - this.store.from + 1 - saves, 'save')} couldn't be rebuilt, because something they need isn't here.`);
    if (missing.length) say(`\nNot here:\n${missing.map((m) => `  ${m}`).join('\n')}`);
  }
}

function start(root) {
  const own = path.join(root, '.hodl'), said = [];
  if (fs.existsSync(path.join(own, 'history'))) no("There's already a history here.");
  fs.mkdirSync(own, { recursive: true });
  // Git, if it's here too, should leave it alone.
  fs.writeFileSync(path.join(own, '.gitignore'), '*\n');
  if (!['.gitignore', '.hodlskip'].some((f) => fs.existsSync(path.join(root, f)))) { fs.writeFileSync(path.join(root, '.hodlskip'), SKIP); said.push('.hodlskip says what to leave out. Add to it if you need to.'); }
  Store.begin(own);
  return ['A history begins here. Now save what you have: hodl save "why"', ...said].join('\n');
}

function main(args, say = console.log, complain = console.error, cwd = process.cwd(), color = process.stdout.isTTY && !process.env.NO_COLOR) {
  const [command, ...rest] = args;
  let unlock = null, work = null;
  const enter = (locked) => { const root = findRoot(cwd); if (locked) unlock = new Folder(root).lock(); upgrade(root, say, locked); work = new Work(root); if (locked) work.recover(say); return work; };
  try {
    switch (command) {
      case 'start': say(start(cwd)); return 0;
      case 'save': {
        const i = rest.indexOf('--who'), who = i >= 0 ? rest.splice(i, 2)[1] : '', why = rest.join(' ').trim();
        if (!why) no('Say why, for whoever reads it later: hodl save "why"');
        const s = enter(true).save(why, whoami(who));
        say(s ? `Save ${s.n}: ${many(s.paths.length, 'file')} changed.` : 'Nothing has changed since the last save.');
        return 0;
      }
      case 'changes': {
        const w = enter(false), d = w.different();
        if (rest[0]) { const pick = picker(w, cwd, rest[0]); d.paths = d.paths.filter(pick); }
        say(d.paths.length ? painted(think.change_lines(...w.sides(d), 2), color) : w.count ? 'Nothing has changed since the last save.' : "There's nothing here to save yet.");
        for (const p of d.now.odd) say(`${tame(p)} isn't a file or a folder, so it's left out.`);
        return 0;
      }
      case 'history': {
        const w = enter(false), most = rest[0] === 'all' ? w.count : rest[0] ? whole(rest[0]) : 20, from = Math.max(0, w.count - most), out = [];
        for (let i = w.count - 1; i >= from; i--) out.push(painted(think.history_lines(i + 1, w.about(i)), color));
        say(w.count ? out.join('\n\n') : 'Nothing is saved yet. Start with: hodl save "why"');
        if (from) say(`\n${many(from, 'older save')}. To see them too: hodl history all`);
        return 0;
      }
      case 'back': {
        if (!rest[0]) no('Which save? Find its number with: hodl history');
        const n = whole(rest[0]), w = enter(true);
        if (n < 1 || n > w.count) no(w.count ? `There's no save ${n}. They go from 1 to ${w.count}.` : 'Nothing is saved yet.');
        const pick = rest[1] ? picker(w, cwd, rest[1]) : () => true;
        if (rest[1] && ![...w.files(n).keys(), ...w.last().files.keys()].some(pick)) no(`There's no ${rest[1]} at save ${n}.`);
        const done = w.back(n, pick);
        say(done.length ? `${rest[1] ? tame(rest[1]) : 'The folder'} is the way it was at save ${n}: ${many(done.length, 'file')} changed.${n < w.count && !rest[1] ? ` Nothing is lost: hodl back ${w.count} returns to the newest.` : ''}` : `It's already the way it was at save ${n}.`);
        return 0;
      }
      case 'check': enter(false).check(say); return 0;
      case undefined: case 'help': case '--help': case '-h': say(HELP); return 0;
      case 'version': case '--version': case '-v': say(JSON.parse(read('package.json')).version); return 0;
      default: no(`There's no '${tame(command)}'.\n\n${HELP}`);
    }
    return 0;
  } catch (e) {
    if (!e.plain && !(e.syscall && e.code)) throw e;
    complain(e.plain ? e.message : `hodl couldn't finish: ${e.message}`);
    return 1;
  } finally { if (unlock) unlock(); }
}
const whole = (s) => (/^\d{1,9}$/.test(s) ? Number(s) : no(`${tame(s)} isn't the number of a save. Find it with: hodl history`));
// Which files a name someone typed is about: that file, or everything in that folder.
function picker(w, cwd, given) {
  const p = path.relative(w.folder.root, path.resolve(cwd, given)).split(path.sep).join('/');
  if (p.startsWith('..')) no(`${tame(given)} isn't in this history's folder.`);
  return (q) => p === '' || q === p || q.startsWith(`${p}/`);
}
module.exports = { main, Work, start };
