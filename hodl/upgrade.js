// Turns a version 1 history into version 2. Every save keeps exactly the same text, and the old
// file stays until the new one has been read back and compared.
const fs = require('fs'), path = require('path');
const { no, trip } = require('./disk.js'), { Store, record, FAR } = require('./store.js'), { Old, OLD } = require('./old.js'), { Folder } = require('./folder.js');

function isOld(own) { const h = fs.openSync(path.join(own, 'history'), 'r'), b = Buffer.alloc(OLD.length); try { fs.readSync(h, b, 0, b.length, 0); } finally { fs.closeSync(h); } return b.equals(OLD); }

function upgrade(root, say, locked) {
  const own = path.join(root, '.hodl');
  if (!isOld(own)) return;
  const unlock = locked ? () => {} : new Folder(root).lock();
  try {
    if (!isOld(own)) return; // another hodl just did it
    const old = new Old(path.join(own, 'history')), work = path.join(own, 'upgrade');
    try {
      say(`This history is from an older hodl. Moving ${old.saves.length} ${old.saves.length === 1 ? 'save' : 'saves'} to the new format.`);
      fs.rmSync(work, { recursive: true, force: true });
      fs.mkdirSync(work);
      const to = Store.begin(work, own);
      let now = [], size = 0, saves = 0;
      const given = new Set(), all = [...old.data.values()];
      old.saves.forEach((c, i) => {
        // The data that came with this save.
        for (const d of all) if (d.at < c.at && !given.has(d.hash)) { given.add(d.hash); now.push(to.medium(d.hash, old.bytesOf(d.hash))); }
        now.push(record('save', old.text(i))); size += old.saves[i].raw; saves++;
        if (size > FAR || i === old.saves.length - 1) { to.put(now, saves); now = []; size = 0; saves = 0; }
      });
      trip('upgrade');
      const back = new Store(work, to.disk);
      if (back.count !== old.saves.length) no("The new history doesn't have every save, so nothing was changed. Please report this.");
      for (let i = 0; i < back.count; i++) if (back.text(i) !== old.text(i)) no(`Save ${i + 1} didn't come out the same, so nothing was changed. Please report this.`);
      for (const h of given) if (!back.bytesOf(h).equals(old.bytesOf(h))) no("A file didn't come out the same, so nothing was changed. Please report this.");
      if (fs.existsSync(path.join(work, 'open'))) fs.renameSync(path.join(work, 'open'), path.join(own, 'open'));
      // Something's after the last good save. Most likely a save that never finished, but it isn't ours to throw away.
      if (old.left) { fs.writeFileSync(path.join(work, 'history-1'), fs.readFileSync(path.join(own, 'history'))); fs.renameSync(path.join(work, 'history-1'), path.join(own, 'history-1')); say(`After the last good save there were ${old.left} more bytes that can't be read, so the old file is kept as .hodl/history-1.`); }
    } catch (e) {
      // Version 1 had no blocks, so these are all from just now.
      for (const f of ['upgrade', 'blocks']) try { fs.rmSync(path.join(own, f), { recursive: true, force: true }); } catch { /* next time */ }
      if (e.code === 'ENOSPC') no("The disk is too full to move this history to the new format. Nothing was changed.");
      throw e;
    } finally { old.close(); }
    // From here on it's the new one.
    fs.renameSync(path.join(work, 'history'), path.join(own, 'history'));
    fs.rmSync(work, { recursive: true, force: true });
  } finally { unlock(); }
}
module.exports = { upgrade };
