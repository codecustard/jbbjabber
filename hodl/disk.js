// Writing so that nothing's lost, and where blocks are kept.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
if (!zlib.zstdCompressSync) { console.error(`hodl needs Node 22.15 or later. This is ${process.version}.`); process.exit(1); }
const sha = (...parts) => { const h = crypto.createHash('sha256'); for (const p of parts) h.update(p); return h.digest(); };
const no = (msg, more) => { throw Object.assign(new Error(msg), { plain: true }, more); };

// Makes a file the old one or the new one, never half of each, even if the power goes.
function swap(file, bytes) {
  const from = path.join(path.dirname(file), `new-${process.pid}-${path.basename(file)}`), h = fs.openSync(from, 'w');
  try { fs.writeFileSync(h, bytes); fs.fsyncSync(h); } catch (e) { fs.closeSync(h); fs.rmSync(from, { force: true }); throw e; }
  fs.closeSync(h);
  fs.renameSync(from, file);
  // Its new name has to be on the disk too.
  const d = fs.openSync(process.platform === 'win32' ? file : path.dirname(file), process.platform === 'win32' ? 'r+' : 'r');
  try { fs.fsyncSync(d); } catch { /* some disks can't */ } finally { fs.closeSync(d); }
}

// Where blocks are kept. Anything with these two calls will do: keep(bytes) gives its name, which
// is its hash, and get(name) gives the bytes, or null if they aren't there.
class Disk {
  constructor(folder) { this.folder = folder; this.where = '.hodl/blocks'; }
  keep(bytes) {
    const name = sha(bytes).toString('hex'), file = path.join(this.folder, name);
    fs.mkdirSync(this.folder, { recursive: true });
    const there = this.get(name);
    if (!there || !sha(there).equals(Buffer.from(name, 'hex'))) swap(file, bytes);
    return name;
  }
  get(name) { try { return fs.readFileSync(path.join(this.folder, name)); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
}

// Tests stop it dead at these points, to see that nothing's lost.
const trip = (at, n) => { if (process.env.HODL_TRIP === at) { if (at !== 'during') process.kill(process.pid, 'SIGKILL'); if (trip.once) process.kill(process.pid, 'SIGKILL'); trip.once = true; return Math.ceil(n / 2); } return n; };

module.exports = { sha, no, swap, Disk, trip };
