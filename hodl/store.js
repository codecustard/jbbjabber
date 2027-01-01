// A history: a list of blocks, and the blocks. FORMAT.md describes both.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { constants: Z } = zlib;
const { sha, no, swap, Disk, trip } = require('./disk.js'), think = require('./think.js');
const TITLE = 'hodl history 2\n';
const FAR = 1 << 20; // a block's text, past which the next save starts a new one
const PART = 250000; // bytes in one file of a block. Under what Sui allows in one object
const FOLD = 128; // saves added one by one before the open block is squeezed again as a whole
const MOST = 1 << 30; // bytes one block can unpack to

const number = (n) => { const out = []; do { out.push(n % 128 + (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return Buffer.from(out); };
// Every frame starts with the same four bytes, so they aren't kept.
const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
const squeeze = (raw, before, level) => zlib.zstdCompressSync(raw, { params: { [Z.ZSTD_c_compressionLevel]: raw.length > 4e6 ? Math.min(level, 9) : level, [Z.ZSTD_c_contentSizeFlag]: 0, [Z.ZSTD_c_windowLog]: 23 }, ...(before && before.length ? { dictionary: before } : {}) }).subarray(4);
function unsqueeze(body, size, before) {
  let raw;
  try { raw = zlib.zstdDecompressSync(Buffer.concat([MAGIC, body]), { maxOutputLength: Math.max(1, size), ...(before && before.length ? { dictionary: before } : {}) }); } catch { no("This history is damaged: a part of it can't be unpacked."); }
  return raw.length === size ? raw : no("This history is damaged: a part of it isn't the size it says.");
}
const piece = (raw, before, level) => { const body = squeeze(raw, before, level); return Buffer.concat([number(body.length), number(raw.length), body]); };

// A block's text, and how many pieces it's in. Each piece is squeezed against the ones before it.
function unpacked(bytes) {
  let at = 0, raw = Buffer.alloc(0), used = 0, pieces = 0;
  const next = () => { let n = 0, by = 1; for (let i = 0; i < 6; i++) { if (at >= bytes.length) break; const x = bytes[at++]; n += (x & 127) * by; by *= 128; if (x < 128) return n; } return no('This history is damaged: a block stops in the middle.'); };
  while (at < bytes.length) {
    const size = next(), long = next();
    if (at + size > bytes.length || used + long > MOST) no('This history is damaged: a block is bigger than it can be.');
    const part = unsqueeze(bytes.subarray(at, at + size), long, raw.subarray(0, used));
    if (!used) raw = part; else { if (used + long > raw.length) { const more = Buffer.allocUnsafe(Math.max((used + long) * 2, 1 << 16)); raw.copy(more, 0, 0, used); raw = more; } part.copy(raw, used); }
    used += long; at += size; pieces++;
  }
  return { raw: raw.subarray(0, used), pieces };
}
// What's in that text: "save 120", 120 bytes and a new line, and so on.
const record = (kind, text) => { const b = Buffer.from(text); return Buffer.concat([Buffer.from(`${kind} ${b.length}\n`), b, Buffer.from('\n')]); };
function records(raw) {
  const saves = [], media = new Map(), wrong = () => no("This history is damaged: a block has something in it that doesn't belong.");
  for (let at = 0; at < raw.length;) {
    const line = raw.indexOf(10, at), m = line < 0 || line - at > 30 ? null : /^(save|media) (\d{1,10})$/.exec(raw.toString('latin1', at, line));
    if (!m) wrong();
    const from = line + 1, to = from + Number(m[2]);
    if (raw[to] !== 10) wrong();
    if (m[1] === 'save') saves.push([from, to]);
    else {
      const [hash, size, kept, how, ...parts] = raw.toString('latin1', from, to).split('\n');
      if (!/^\d{1,10}$/.test(kept) || ![hash, ...parts].every((h) => /^[0-9a-f]{64}$/.test(h)) || !/^\d{1,10}$/.test(size) || Number(size) > MOST || !['plain', 'zstd'].includes(how)) wrong();
      media.set(hash, { size: Number(size), kept: Number(kept), how, parts });
    }
    at = to + 1;
  }
  return { saves, media };
}

class Store {
  constructor(own, disk = new Disk(path.join(own, 'blocks'))) { this.own = own; this.disk = disk; this.held = new Map(); this.media = new Map(); this.seen = new Set(); this.look(); }

  // A new history in own, with its blocks where home keeps them.
  static begin(own, home = own) { swap(path.join(own, 'history'), `${TITLE}hash ${sha(TITLE).toString('hex')}\n`); return new Store(own, new Disk(path.join(home, 'blocks'))); }

  look() {
    const text = fs.readFileSync(path.join(this.own, 'history'), 'utf8');
    if (!text.startsWith(TITLE)) no(text.startsWith('hodl history ') ? 'This history was made by a newer hodl. Get the new one to use it.' : "This folder's .hodl/history isn't a hodl history.");
    const end = text.lastIndexOf('\nhash ') + 1;
    if (!end || text.slice(end) !== `hash ${sha(text.slice(0, end)).toString('hex')}\n`) no('This history is damaged: its list of blocks has changed since it was written.');
    this.name = text.slice(end + 5, -1);
    this.list = think.read_list(text.slice(TITLE.length, end - 1)).map((b) => Object.fromEntries(['kind', 'first', 'last', 'size', 'parts'].map((k) => [k, b.v[`$${k}`]])));
    this.count = this.list.length ? this.list.at(-1).last : 0;
    // The first save whose files are here. The ones before it were left out.
    this.from = (this.list.find((b) => b.kind !== 'dropped') || { first: this.count + 1 }).first;
  }
  write(list) {
    const text = TITLE + think.write_list(list.map((b) => think.Block(b.kind, b.first, b.last, b.size, b.parts))).concat('').join('\n');
    swap(path.join(this.own, 'history'), `${text}hash ${sha(text).toString('hex')}\n`);
    trip('list');
    this.look();
  }

  // ---- reading ----

  // The pieces of something, put together and checked. what: for the message if they aren't here.
  join(parts, size, what) {
    const out = [];
    for (const name of parts) {
      const b = this.disk.get(name);
      if (!b) no(`${what} on this computer. Looked for ${name} in ${this.disk.where}.`, { missing: true });
      if (sha(b).toString('hex') !== name) no(`This history is damaged: ${this.disk.where}/${name} has changed since it was written.`);
      out.push(b);
    }
    const all = out.length === 1 ? out[0] : Buffer.concat(out);
    return all.length === size ? all : no("This history is damaged: a block isn't the size it says.");
  }
  bytes(b) {
    // The open block is added to in place, in a file of its own. What's after its size never finished.
    if (b.kind === 'open') try { const all = fs.readFileSync(path.join(this.own, 'open')).subarray(0, b.size); if (sha(all).toString('hex') === b.parts[0]) return { bytes: all, own: true }; } catch (e) { if (e.code !== 'ENOENT') throw e; }
    return { bytes: this.join(b.parts, b.size, `Saves ${b.first} to ${b.last} aren't`), own: false };
  }
  block(b) {
    let got = this.held.get(b.parts.join());
    if (!got) {
      const { bytes, own } = this.bytes(b), { raw, pieces } = unpacked(bytes), { saves, media } = records(raw);
      if (saves.length !== b.last - b.first + 1) no("This history is damaged: a block doesn't have the saves it should.");
      got = { raw, pieces, saves, own };
      for (const [h, m] of media) this.media.set(h, m);
      if (this.held.size > 3) this.held.delete(this.held.keys().next().value);
      this.held.set(b.parts.join(), got);
      this.seen.add(b.parts.join());
    }
    return got;
  }
  // The text of save i, counting from 0.
  text(i) {
    const b = this.list.find((x) => x.last > i), { raw, saves } = this.block(b), [from, to] = saves[i + 1 - b.first];
    return raw.toString('utf8', from, to);
  }
  // Where a picture or a sound is. The newest blocks are looked in first.
  find(hash) {
    for (let k = this.list.length - 1; k >= 0 && !this.media.has(hash); k--) if (!this.seen.has(this.list[k].parts.join())) try { this.block(this.list[k]); } catch (e) { if (!e.missing) throw e; this.gaps = true; }
    return this.media.get(hash) || null;
  }
  bytesOf(hash) {
    const m = this.find(hash);
    if (!m) no(this.gaps ? `The data ${hash.slice(0, 12)} isn't on this computer, and neither is the part of the history that says where it is.` : `This history is damaged: the data ${hash.slice(0, 12)} isn't in it.`, { missing: this.gaps });
    const body = this.join(m.parts, m.kept, `The data ${hash.slice(0, 12)} isn't`), raw = m.how === 'zstd' ? unsqueeze(body, m.size) : body;
    return raw.length === m.size && sha(raw).toString('hex') === hash ? raw : no(`This history is damaged: the data ${hash.slice(0, 12)} isn't what it should be.`);
  }

  // ---- adding ----

  cut(bytes) { const out = []; for (let at = 0; at < bytes.length; at += PART) out.push(this.disk.keep(bytes.subarray(at, at + PART))); return out; }
  // Adds a save and the data it needs. text: the save. data: [hash, bytes].
  add(text, data = []) {
    try { this.put([...data.filter(([h], i) => !this.find(h) && data.findIndex(([x]) => x === h) === i).map(([h, b]) => this.medium(h, b)), record('save', text)], 1); } catch (e) {
      if (e.plain || !e.syscall) throw e;
      no(e.code === 'ENOSPC' ? 'The disk is full, so nothing was saved. Your files and the history are as they were.' : `Nothing was saved: ${e.message}`);
    }
  }
  medium(hash, bytes) {
    const small = squeeze(bytes, null, 19), how = small.length < bytes.length * 0.98 ? 'zstd' : 'plain', body = how === 'zstd' ? small : bytes, parts = this.cut(body);
    trip('media');
    return record('media', [hash, bytes.length, body.length, how, ...parts].join('\n'));
  }
  // new: records, with so many saves in them.
  put(now, saves) {
    const last = this.list.at(-1), open = last && last.kind === 'open' ? this.block(last) : null, before = open ? open.raw : Buffer.alloc(0);
    const raw = Buffer.concat(now), all = Buffer.concat([before, raw]), list = open ? this.list.slice(0, -1) : this.list;
    const b = { kind: 'open', first: open ? last.first : this.count + 1, last: this.count + saves };
    let bytes = null, from = 0, gone = null;
    if (all.length <= FAR && (!open || open.pieces < FOLD)) {
      const more = piece(raw, before, saves > 1 ? 19 : 9), had = open ? this.bytes(last).bytes : Buffer.alloc(0);
      if (had.length + more.length <= PART) { bytes = Buffer.concat([had, more]); from = open && open.own ? had.length : -1; }
    }
    if (bytes) {
      const file = path.join(this.own, 'open');
      trip('before');
      if (from < 0) { swap(file, bytes); if (open) gone = last.parts[0]; } else {
        const f = fs.openSync(file, 'r+');
        try {
          fs.ftruncateSync(f, from);
          for (let at = from; at < bytes.length;) at += fs.writeSync(f, bytes, at, trip('during', bytes.length - at), at);
          fs.fsyncSync(f);
        } catch (e) { try { fs.ftruncateSync(f, from); } catch { /* it's past what the list says, so it's ignored */ } throw e; } finally { fs.closeSync(f); }
      }
      b.parts = [sha(bytes).toString('hex')];
    } else {
      // Full, or in many pieces: squeezed again as a whole, which is smaller and quick to read.
      bytes = piece(all, null, 19);
      if (!unpacked(bytes).raw.equals(all)) no("Nothing was saved: it couldn't be read back. Please report this.");
      if (all.length > FAR || bytes.length > PART) b.kind = 'saves';
      b.parts = this.cut(bytes);
      if (open && !open.own) gone = last.parts[0];
      trip('fold');
    }
    b.size = bytes.length;
    this.write([...list, b]);
    // What only the old list needed.
    if (gone && !b.parts.includes(gone)) fs.rmSync(path.join(this.disk.folder, gone), { force: true });
  }
}

module.exports = { Store, TITLE, FAR, PART, FOLD, record, piece, unpacked };
