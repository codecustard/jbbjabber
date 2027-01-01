// How a saved value is written down. A number with a fraction, a whole one up to
// 9007199254740991, text and a bool are saved as they are, as they always were. Anything else
// goes in a small object that says what it is, so it comes back the same.
(function (root) {
  const MOST = 200000, DEEP = 100;
  const PACKED = { wholes: Int32Array, decimals: Float64Array, bytes: Uint8Array };

  // no(what): called with what can't be saved, and has to throw.
  function pack(v, no) {
    let many = 0;
    const go = (x, deep) => {
      if (++many > MOST) no(`more than ${MOST} things at once`);
      if (deep > DEEP) no('something that holds itself, or lists more than 100 deep');
      if (x === null) return { no: 1 };
      if (typeof x === 'number') return Object.is(x, -0) ? 0 : x;
      if (typeof x === 'string' || typeof x === 'boolean') return x;
      if (typeof x === 'bigint') return { big: String(x) };
      if (Array.isArray(x)) return { list: x.map((y) => go(y, deep + 1)) };
      if (x instanceof Map) return { bag: [...x].map(([k, y]) => [k, go(y, deep + 1)]) };
      for (const k in PACKED) if (x instanceof PACKED[k]) { many += x.length; if (many > MOST) no(`more than ${MOST} things at once`); return { [k]: [...x] }; }
      if (x.type && x.v) no(`a ${x.type.name}. Save its parts in a bag`);
      if (typeof x.v === 'number') return { dec: x.v };
      return no('a jb');
    };
    return go(v, 0);
  }

  // Gives rekt for anything pack wouldn't have written: saves can come from anywhere.
  function unpack(saved, decimal) {
    const bad = {};
    const go = (x, deep) => {
      if (deep > DEEP) throw bad;
      if (typeof x === 'string' || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x) && (!Number.isInteger(x) || Number.isSafeInteger(x)))) return x;
      const [k, ...more] = x && typeof x === 'object' ? Object.keys(x) : [], v = k === undefined ? null : x[k];
      if (more.length) throw bad;
      if (k === 'no') return null;
      if (k === 'dec' && Number.isFinite(v)) return decimal(v);
      if (k === 'big' && /^-?\d{1,78}$/.test(v)) return BigInt(v);
      if (k === 'list' && Array.isArray(v)) return v.map((y) => go(y, deep + 1));
      if (k === 'bag' && Array.isArray(v)) return new Map(v.map((kv) => { if (!Array.isArray(kv) || typeof kv[0] !== 'string') throw bad; return [kv[0], go(kv[1], deep + 1)]; }));
      if (Object.hasOwn(PACKED, k ?? '') && Array.isArray(v) && v.every((n) => typeof n === 'number')) { const to = new PACKED[k](v); if (to.every((n, i) => n === v[i])) return to; }
      throw bad;
    };
    try { return saved === undefined || saved === null ? null : go(saved, 0); } catch (e) { if (e !== bad) throw e; return null; }
  }

  const api = { pack, unpack };
  if (typeof module !== 'undefined') module.exports = api;
  else root.jodotKeep = api;
})(typeof self !== 'undefined' ? self : this);
