// The folder a history is about: what's in it now, and putting it back the way it was.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { sha, no, swap, trip } = require('./disk.js'), think = require('./think.js');

const LONGEST = 900000, BIGGEST = 20e6; // a line, and a text, that JBBJabber takes. Past that it's data
const STEP = 128, ROOM = 32e6; // saves between whole copies, and bytes they may take together
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const WINDOWS = process.platform === 'win32', FOLDS = WINDOWS || process.platform === 'darwin'; // names there can differ only in capitals and still be one file

// A file's bytes as its lines, or null if it isn't text. Joining them with "\n" gives the same bytes.
function linesOf(bytes) {
  if (bytes.length > BIGGEST || bytes.includes(0)) return null;
  let s;
  try { s = utf8.decode(bytes); } catch { return null; }
  const lines = s.split('\n');
  return lines.some((l) => l.length > LONGEST) ? null : lines;
}
const coded = (p) => p.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
// One hash for everything in a folder. files: Map of path to { kind, run, hash }.
function folderHash(files) {
  const lines = [...files].map(([p, f]) => [Buffer.from(p), `${f.kind}${f.run ? ' run' : ''} ${f.hash} ${coded(p)}\n`]).sort(([a], [b]) => Buffer.compare(a, b));
  return sha(...lines.map(([, l]) => l)).toString('hex');
}
// A file as JBBJabber has it.
const forThinking = (f, bytes) => think.File(f.kind, f.run, f.kind === 'data' ? f.hash : f.kind === 'link' ? bytes.toString('utf8') : linesOf(bytes));
const field = (f, k) => f.v[`$${k}`];
// And back: its bytes, or null for data, which is in the history by its hash.
const bytesFrom = (f) => (field(f, 'kind') === 'data' ? null : Buffer.from(field(f, 'kind') === 'text' ? field(f, 'has').join('\n') : field(f, 'has')));
function known(f) { const kind = field(f, 'kind'), b = bytesFrom(f); return { kind, run: field(f, 'run'), hash: kind === 'data' ? field(f, 'has') : sha(b).toString('hex'), bytes: b }; }

const isSame = (a, b) => Boolean(a && b) && a.kind === b.kind && a.run === b.run && a.hash === b.hash;

// Is this a name that can be written here? A history can come from anyone.
function checkPath(p) {
  const bad = (why) => no(`This history has a file called ${JSON.stringify(p)}, which ${why}. Nothing was changed.`);
  if (!p || p.startsWith('/') || p.includes('\0')) bad("can't be in a folder");
  for (const part of p.split('/')) {
    if (part === '' || part === '.' || part === '..') bad('would be outside this folder');
    // Windows and Mac see some odd spellings as the same name.
    const n = part.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '').replace(/[ .]+$/, '').toLowerCase();
    if (['.git', '.hodl', 'git~1', 'hodl~1'].includes(n) || /^\.(git|hodl):/.test(n)) bad('would go inside .git or .hodl');
    if (WINDOWS && (/[<>:"|?*\\\u0001-\u001f]|[ .]$/.test(part) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part))) bad("can't be made on Windows");
  }
}
function checkPaths(paths) {
  const seen = new Map();
  for (const p of paths) {
    checkPath(p);
    if (!FOLDS) continue;
    const n = p.normalize('NFC').toLowerCase();
    if (seen.has(n)) no(`This history has ${JSON.stringify(seen.get(n))} and ${JSON.stringify(p)}, which are the same file on this computer. Nothing was changed.`);
    seen.set(n, p);
  }
}

class Folder {
  constructor(root) { this.root = root; this.own = path.join(root, '.hodl'); this.room = ROOM; }
  at(p) { return path.join(this.root, p); }

  // Everything in the folder, except what's skipped. was: what's known from the last save, so
  // files that haven't been touched since don't have to be read.
  scan(was) {
    const files = new Map(), odd = [];
    const look = (p, stat) => {
      const old = was && was.files.get(p), link = stat.isSymbolicLink();
      const run = !link && (WINDOWS ? Boolean(old && old.run) : (stat.mode & 0o100) !== 0), when = [stat.size, stat.mtimeMs, stat.ctimeMs, stat.ino];
      // Written just before it was looked at last time? Then it could have changed since with the same time on it.
      if (old && old.when && old.when.every((x, i) => x === when[i]) && stat.mtimeMs < was.written - 2000 && (old.kind === 'link') === link) { files.set(p, { kind: old.kind, run, hash: old.hash, when }); return; }
      let bytes;
      try { bytes = link ? Buffer.from(fs.readlinkSync(this.at(p))) : fs.readFileSync(this.at(p)); } catch (e) { if (e.code === 'ENOENT') return; no(`Can't read ${p}: ${e.message}`); }
      files.set(p, { kind: link ? 'link' : linesOf(bytes) ? 'text' : 'data', run, hash: sha(bytes).toString('hex'), when, bytes });
    };
    const walk = (names, above) => {
      const here = names.join('/'), join = (n) => (here ? `${here}/${n}` : n);
      let all;
      try { all = fs.readdirSync(this.at(here), { withFileTypes: true, encoding: 'buffer' }); } catch (e) { return no(`Can't look in ${here || 'this folder'}: ${e.message}`); }
      const entries = [];
      for (const e of all) {
        const n = e.name.toString('utf8');
        if (!Buffer.from(n).equals(e.name)) no(`There's a file in ${here || 'this folder'} with a name that isn't proper text (${JSON.stringify(n)}), which hodl can't keep. Rename it, or skip it by moving it away.`);
        if (/^\.(git|hodl)$/i.test(n)) continue;
        if (e.isDirectory() || e.isFile() || e.isSymbolicLink()) entries.push([n, e.isDirectory()]); else odd.push(join(n));
      }
      entries.sort((a, b) => (a[0] < b[0] ? -1 : 1));
      let rules = above;
      for (const f of ['.gitignore', '.hodlskip']) if (entries.some(([n, d]) => n === f && !d)) { const lines = linesOf(fs.readFileSync(this.at(join(f)))); if (lines) rules = [...rules, ...think.rules(lines.join('\n'), names)]; }
      const skip = rules.length ? think.skipped(rules, names, entries) : [];
      entries.forEach(([n, folder], i) => {
        if (skip[i]) return;
        if (folder) walk([...names, n], rules); else { const s = fs.lstatSync(this.at(join(n)), { throwIfNoEntry: false }); if (s) look(join(n), s); }
      });
    };
    walk([], []);
    // Something that's been saved stays in, even if a rule skips it now.
    if (was) for (const p of was.files.keys()) if (!files.has(p) && !this.through(p)) { const s = fs.lstatSync(this.at(p), { throwIfNoEntry: false }); if (s && (s.isFile() || s.isSymbolicLink())) look(p, s); }
    return { files, odd };
  }
  // Does the way to this file go through a link or a file, so it isn't really here?
  through(p) {
    const parts = p.split('/').slice(0, -1);
    for (let i = 1; i <= parts.length; i++) { const s = fs.lstatSync(this.at(parts.slice(0, i).join('/')), { throwIfNoEntry: false }); if (!s || !s.isDirectory()) return true; }
    return false;
  }

  // ---- what the last save looks like, kept ready ----
  //
  // index and one other file in .hodl. They can be thrown away: the history can make them again.

  load(save) {
    try {
      const i = JSON.parse(fs.readFileSync(path.join(this.own, 'index'), 'utf8'));
      if (i.version !== 1 || i.save !== save) return null;
      const file = path.join(this.own, i.kept);
      if (fs.statSync(file).size !== i.size) return null;
      return { save, written: i.written, files: new Map(i.files.map(([p, kind, run, hash, when, from, size]) => [p, { kind, run, hash, when, from, size, file }])) };
    } catch { return null; }
  }
  kept(f) {
    if (f.bytes) return f.bytes;
    const h = fs.openSync(f.file, 'r');
    let bytes = null;
    try { const b = Buffer.alloc(f.size); fs.readSync(h, b, 0, f.size, f.from); bytes = zlib.zstdDecompressSync(b); } catch { /* the same as the wrong bytes */ } finally { fs.closeSync(h); }
    if (bytes && sha(bytes).toString('hex') === f.hash) return bytes;
    fs.rmSync(path.join(this.own, 'index'), { force: true });
    return no("One of hodl's helper files was damaged, so it's been thrown away. The history is fine. Try that again.");
  }
  // files: Map of path to { kind, run, hash, when, and bytes or where they're kept }.
  keep(save, files, written = Date.now()) {
    const name = `last-${save}-${process.pid}-${written}`, h = fs.openSync(path.join(this.own, name), 'w');
    let from = 0;
    const out = [...files].map(([p, f]) => {
      if (f.kind === 'data') return [p, f.kind, f.run, f.hash, f.when || null, 0, 0];
      let b;
      if (f.bytes) b = zlib.zstdCompressSync(f.bytes); else { const old = fs.openSync(f.file, 'r'); try { b = Buffer.alloc(f.size); fs.readSync(old, b, 0, f.size, f.from); } finally { fs.closeSync(old); } }
      fs.writeSync(h, b, 0, b.length, from);
      from += b.length;
      return [p, f.kind, f.run, f.hash, f.when || null, from - b.length, b.length];
    });
    fs.closeSync(h);
    this.swap('index', JSON.stringify({ version: 1, save, written, kept: name, size: from, files: out }));
    for (const f of fs.readdirSync(this.own)) if (/^(last-|new-)/.test(f) && f !== name) fs.rmSync(path.join(this.own, f), { force: true });
  }
  // Writes a file of our own so that it's the old one or the new one, never half of each.
  swap(name, text) { swap(path.join(this.own, name), text); }

  // What save the folder was last put back to, and which files that has: a guess, so whoever
  // uses it checks it against that save's own hash.
  wasPut() { try { const a = JSON.parse(fs.readFileSync(path.join(this.own, 'at'), 'utf8')); return { save: a.save, files: new Map(a.files.map(([p, kind, run, hash]) => [p, { kind, run, hash }])) }; } catch { return null; } }
  nowPut(save, files) { try { fs.writeFileSync(path.join(this.own, 'at'), JSON.stringify({ save, files: [...files].map(([p, f]) => [p, f.kind, f.run, f.hash]) })); } catch { /* only there to be quick */ } }

  // ---- whole copies, so going back is quick ----
  //
  // One every so often, as a save in which every file is new. They can be thrown away too.

  // How far apart they are. It doubles when they take too much room.
  step() { try { const n = Number(fs.readFileSync(path.join(this.own, 'copies', 'step'), 'utf8')); return n >= 1 ? n : STEP; } catch { return STEP; } }
  // The lines of the last one at or before save n, as [which save, lines].
  copyBefore(n) {
    const at = path.join(this.own, 'copies');
    let all;
    try { all = fs.readdirSync(at).filter((f) => /^\d{1,9}$/.test(f)).map(Number).filter((k) => k <= n).sort((a, b) => b - a); } catch { return null; }
    for (const k of all) {
      try {
        const b = fs.readFileSync(path.join(at, String(k))), raw = zlib.zstdDecompressSync(b.subarray(32));
        if (sha(raw).equals(b.subarray(0, 32))) return [k, raw.toString('utf8').split('\n')];
      } catch { /* the same as the wrong bytes */ }
      fs.rmSync(path.join(at, String(k)), { force: true });
    }
    return null;
  }
  keepCopy(n, text) {
    try {
      const at = path.join(this.own, 'copies'), raw = Buffer.from(text), b = Buffer.concat([sha(raw), zlib.zstdCompressSync(raw)]);
      if (n % this.step() || b.length > this.room / 4 || fs.existsSync(path.join(at, String(n)))) return;
      fs.mkdirSync(at, { recursive: true });
      const temp = path.join(at, `new-${process.pid}`);
      fs.writeFileSync(temp, b); fs.renameSync(temp, path.join(at, String(n)));
      let all = fs.readdirSync(at).filter((f) => /^\d{1,9}$/.test(f)).map((f) => [f, fs.statSync(path.join(at, f)).size]);
      while (all.length > 1 && all.reduce((sum, [, size]) => sum + size, 0) > this.room) {
        const step = this.step() * 2;
        fs.writeFileSync(path.join(at, 'step'), String(step));
        for (const [f] of all) if (Number(f) % step) fs.rmSync(path.join(at, f), { force: true });
        all = all.filter(([f]) => !(Number(f) % step));
      }
    } catch { /* only there to be quick */ }
  }

  // ---- putting files back ----

  // Takes away a folder that has only empty folders in it.
  clear(p) {
    if (!fs.lstatSync(this.at(p), { throwIfNoEntry: false })?.isDirectory()) return;
    for (const n of fs.readdirSync(this.at(p))) this.clear(`${p}/${n}`);
    try { fs.rmdirSync(this.at(p)); } catch { /* there's something in it */ }
  }

  // change: Map of path to { kind, run, hash, bytes }, or null for one that goes. was: what's
  // there now, the same way. Someone could be working in the folder, so each file is looked at
  // again right before. Gives the ones that had changed, which are left alone.
  put(change, was) {
    const left = [];
    const now = (p) => { // what's really there
      if (this.through(p)) return null;
      const s = fs.lstatSync(this.at(p), { throwIfNoEntry: false });
      if (!s) return null;
      if (s.isDirectory()) return { folder: true };
      const bytes = s.isSymbolicLink() ? Buffer.from(fs.readlinkSync(this.at(p))) : fs.readFileSync(this.at(p));
      return { hash: sha(bytes).toString('hex'), link: s.isSymbolicLink(), run: (s.mode & 0o100) !== 0 };
    };
    const ok = (p, to) => {
      const n = now(p), w = was.get(p);
      if (!n || n.folder) return true;
      return Boolean(w && n.hash === w.hash && n.link === (w.kind === 'link') || to && n.hash === to.hash && n.link === (to.kind === 'link'));
    };
    const empty = new Set();
    for (const [p, to] of change) if (!to || (was.get(p) && was.get(p).kind === 'link') !== (to.kind === 'link')) {
      if (this.through(p)) continue;
      if (!ok(p, to)) { left.push(p); continue; }
      const s = fs.lstatSync(this.at(p), { throwIfNoEntry: false });
      if (s && !s.isDirectory()) fs.unlinkSync(this.at(p));
      if (!to) for (let d = path.posix.dirname(p); d !== '.'; d = path.posix.dirname(d)) empty.add(d);
      trip('back');
    }
    // Folders that have nothing in them now. Deepest first.
    for (const d of [...empty].sort((a, b) => b.length - a.length)) try { fs.rmdirSync(this.at(d)); } catch { /* it isn't empty */ }
    for (const [p, to] of change) {
      if (!to || left.includes(p)) continue;
      if (!ok(p, to)) { left.push(p); continue; }
      const parts = p.split('/').slice(0, -1);
      let blocked = false;
      for (let i = 1; i <= parts.length && !blocked; i++) {
        const d = this.at(parts.slice(0, i).join('/')), s = fs.lstatSync(d, { throwIfNoEntry: false });
        if (!s) fs.mkdirSync(d); else if (!s.isDirectory()) blocked = true;
      }
      if (!blocked) this.clear(p);
      const there = fs.lstatSync(this.at(p), { throwIfNoEntry: false });
      if (blocked || (there && there.isDirectory())) { left.push(p); continue; }
      const temp = path.join(this.own, `new-${process.pid}-file`);
      fs.rmSync(temp, { force: true });
      if (to.kind === 'link') fs.symlinkSync(to.bytes.toString('utf8'), temp); else fs.writeFileSync(temp, to.bytes, { mode: to.run ? 0o777 : 0o666, flag: 'wx' });
      fs.renameSync(temp, this.at(p));
      trip('back');
    }
    return left;
  }

  // One hodl at a time in a folder. Waits a little for the other one.
  lock() {
    const file = path.join(this.own, 'lock');
    for (let i = 0; ; i++) {
      let ours = null;
      try { ours = fs.openSync(file, 'wx'); fs.writeSync(ours, String(process.pid)); fs.closeSync(ours); break; } catch (e) {
        if (ours !== null) { fs.closeSync(ours); fs.rmSync(file, { force: true }); if (e.code === 'ENOSPC') no('The disk is full, so nothing was done.'); }
        if (e.code !== 'EEXIST') no(`Can't write in .hodl: ${e.message}`);
        let pid = 0;
        try { pid = parseInt(fs.readFileSync(file, 'utf8'), 10); } catch { continue; }
        let alive = Boolean(pid) || i < 20; // nothing in it for two seconds: stopped before it could write
        if (pid) try { process.kill(pid, 0); } catch (x) { alive = x.code !== 'ESRCH'; }
        // It was stopped before it could take its lock away.
        if (!alive) { const old = `${file}-${process.pid}`; try { fs.renameSync(file, old); if ((parseInt(fs.readFileSync(old, 'utf8'), 10) || 0) !== (pid || 0)) fs.linkSync(old, file); fs.unlinkSync(old); } catch { /* another one got there first */ } continue; }
        if (i > 50) no(`Another hodl is working in this folder. If that's not so, delete ${path.join('.hodl', 'lock')} and try again.`);
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
      }
    }
    return () => fs.rmSync(file, { force: true });
  }
}

module.exports = { Folder, folderHash, forThinking, known, isSame, checkPaths, linesOf };
