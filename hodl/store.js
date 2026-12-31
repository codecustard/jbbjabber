// The history file: chunks, one after another, only ever added to. FORMAT.md describes it.
const fs = require('fs'), zlib = require('zlib'), crypto = require('crypto');
const { constants: Z } = zlib;
if (!zlib.zstdCompressSync) { console.error(`hodl needs Node 22.15 or later. This is ${process.version}.`); process.exit(1); }
const FIRST = Buffer.from('hodl history 1\n'), SAVE = 1, FRESH = 2, DATA = 3, PLAIN = 4;
const LEVEL = 19, FAR = 1 << 20; // how much earlier text a save is squeezed against, at most
const MOST = 1 << 30; // bytes in one chunk
const sha = (...parts) => { const h = crypto.createHash('sha256'); for (const p of parts) h.update(p); return h.digest(); };
const no = (msg) => { throw Object.assign(new Error(msg), { plain: true }); };

const number = (n) => { const out = []; do { out.push(n % 128 + (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return Buffer.from(out); };
// Every frame starts with the same four bytes, so they aren't kept.
const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
const squeeze = (raw, before) => zlib.zstdCompressSync(raw, { params: { [Z.ZSTD_c_compressionLevel]: LEVEL, [Z.ZSTD_c_contentSizeFlag]: 0, [Z.ZSTD_c_windowLog]: 23 }, ...(before && before.length ? { dictionary: before } : {}) }).subarray(4);
function unsqueeze(body, size, before) {
  let raw;
  try { raw = zlib.zstdDecompressSync(Buffer.concat([MAGIC, body]), { maxOutputLength: Math.max(1, size), ...(before && before.length ? { dictionary: before } : {}) }); } catch { no("This history is damaged: a part of it can't be unpacked."); }
  return raw.length === size ? raw : no("This history is damaged: a part of it isn't the size it says.");
}

class Store {
  constructor(file) {
    this.file = file;
    this.f = fs.openSync(file, 'r');
    try { this.open(file); } catch (e) { fs.closeSync(this.f); throw e; }
  }
  open(file) {
    this.size = fs.fstatSync(this.f).size;
    const first = this.read(0, FIRST.length);
    if (!first || !first.equals(FIRST)) no(first && first.subarray(0, 13).equals(FIRST.subarray(0, 13)) ? 'This history was made by a newer hodl. Get the new one to use it.' : `${file} isn't a hodl history.`);
    this.saves = []; this.data = new Map(); this.end = FIRST.length;
    this.look();
  }

  // Finds the chunks from where it had got to.
  look() {
    this.size = fs.fstatSync(this.f).size;
    // A chunk that's cut off or wrong ends it: that's a save that never finished.
    let waiting = [];
    for (let at = this.end, c; (c = this.chunk(at)); at = c.next) {
      if (c.kind < SAVE || c.kind > PLAIN) no('This history was made by a newer hodl. Get the new one to use it.');
      if (c.hash) { waiting.push(c); continue; }
      if (!this.whole(c)) break;
      // Data is checked when it's used, but for the newest save it's checked now.
      if (c.next === this.size || !this.chunk(c.next)) if (!waiting.every((d) => this.whole(d))) break;
      for (const d of waiting) this.data.set(d.hash, d);
      waiting = [];
      this.saves.push(c);
      this.end = c.next;
    }
    this.left = this.size - this.end;
  }

  close() { fs.closeSync(this.f); }
  read(at, n) {
    if (at + n > this.size) return null;
    const b = Buffer.allocUnsafe(n);
    for (let got = 0; got < n;) { const r = fs.readSync(this.f, b, got, n - got, at + got); if (!r) return null; got += r; }
    return b;
  }
  whole(c) { const b = this.read(c.at, c.next - c.at); return sha(b.subarray(0, -4)).subarray(0, 4).equals(b.subarray(-4)); }

  chunk(from) {
    const b = this.read(from, Math.min(45, this.size - from));
    if (!b || !b.length) return null;
    let at = 1;
    const next = () => { let n = 0, by = 1; for (let i = 0; i < 6; i++) { if (at >= b.length) return -1; const x = b[at++]; n += (x & 127) * by; by *= 128; if (x < 128) return n; } return -1; };
    const kind = b[0], size = next(), raw = next(), head = kind === DATA || kind === PLAIN ? 32 : 0, body = from + at + head, end = body + size + 4;
    if (size < 0 || raw < 0 || raw > MOST || end > this.size) return null;
    return { kind, raw, body, size, at: from, next: end, ...(head ? { hash: b.subarray(at, at + 32).toString('hex') } : {}) };
  }

  // The text of every save from one that starts fresh, up to the one asked for. They're
  // squeezed against the ones before them, so there's no way to read just one.
  text(i) {
    const c = this.saves[i];
    if (c.text === undefined) {
      let first = i;
      while (this.saves[first].kind !== FRESH) if (--first < 0) no('This history is damaged: its first save is missing.');
      for (let k = first; k <= i; k++) {
        const s = this.saves[k];
        if (!s.bytes) s.bytes = unsqueeze(this.read(s.body, s.size), s.raw, s.kind === FRESH ? null : this.before(k));
      }
      c.text = c.bytes.toString('utf8');
    }
    return c.text;
  }

  // What save k is squeezed against: the text since the last fresh start.
  before(k) {
    if (this.known && this.known.k === k) return this.known.bytes;
    const parts = this.known && this.known.k === k - 1 && this.saves[k - 1].kind !== FRESH ? [this.known.bytes, this.saves[k - 1].bytes] : [];
    if (!parts.length) for (let i = k - 1; i >= 0; i--) { parts.unshift(this.saves[i].bytes); if (this.saves[i].kind === FRESH) break; }
    this.known = { k, bytes: Buffer.concat(parts) };
    return this.known.bytes;
  }

  bytesOf(hash) {
    const c = this.data.get(hash) || no(`This history is damaged: the data ${hash.slice(0, 12)} isn't in it.`), body = this.read(c.body, c.size), raw = c.kind === DATA ? unsqueeze(body, c.raw) : body;
    return sha(raw).toString('hex') === hash ? raw : no(`This history is damaged: the data ${hash.slice(0, 12)} isn't what it should be.`);
  }

  // Adds a save and the data it needs, in one write. text: the save. data: [hash, bytes].
  add(text, data = []) {
    const parts = [], raw = Buffer.from(text), k = this.saves.length;
    const put = (kind, size, body, hash = Buffer.alloc(0)) => { const c = Buffer.concat([Buffer.from([kind]), number(body.length), number(size), hash, body]); parts.push(c, sha(c).subarray(0, 4)); };
    for (const [hash, bytes] of data) if (!this.data.has(hash)) { const small = squeeze(bytes); put(small.length < bytes.length ? DATA : PLAIN, bytes.length, small.length < bytes.length ? small : bytes, Buffer.from(hash, 'hex')); }
    if (k) this.text(k - 1);
    const before = k ? this.before(k) : null, fresh = !k || before.length > FAR;
    put(fresh ? FRESH : SAVE, raw.length, squeeze(raw, fresh ? null : before));
    const bytes = Buffer.concat(parts), f = fs.openSync(this.file, 'r+');
    trip('before');
    try {
      if (this.left) fs.ftruncateSync(f, this.end);
      for (let at = 0; at < bytes.length;) at += fs.writeSync(f, bytes, at, trip('during', bytes.length - at), this.end + at);
      fs.fsyncSync(f);
    } catch (e) {
      try { fs.ftruncateSync(f, this.end); } catch { /* it's ignored when it's opened again */ }
      no(e.code === 'ENOSPC' ? 'The disk is full, so nothing was saved. Your files and the history are as they were.' : `Nothing was saved: ${e.message}`);
    } finally { fs.closeSync(f); }
    this.look();
    return bytes.length;
  }
}

// Tests stop it dead at these points, to see that nothing's lost.
const trip = (at, n) => { if (process.env.HODL_TRIP === at) { if (at !== 'during') process.kill(process.pid, 'SIGKILL'); if (trip.once) process.kill(process.pid, 'SIGKILL'); trip.once = true; return Math.ceil(n / 2); } return n; };

module.exports = { trip, Store, FIRST, sha, no };
