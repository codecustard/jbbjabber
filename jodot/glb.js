// Turns a model into a .glb file, the kind Godot, Blender and most 3D tools open.
// points and normals hold x, y, z in turn, in meters with y up and the front facing +z,
// colors has one number a point, and faces holds three points and one number to skip.
(function (root) {
  function makeGlb(name, { points, normals, colors, faces }) {
    const many = points.length / 3, corners = faces.length / 4 * 3, wide = many > 65535 ? 4 : 2;
    const pad = (n) => Math.ceil(n / 4) * 4;
    // Everything in a row: places, directions, colors, triangles.
    const at = [0, many * 12, many * 24, many * 32], size = pad(at[3] + corners * wide);
    const body = new DataView(new ArrayBuffer(size)), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    // The file wants colors as amounts of light, which isn't how "#808080" counts.
    const light = (c) => { const v = c / 255; return Math.round((v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * 65535); };
    for (let i = 0; i < many; i++) {
      // Rounding to 32 bits can leave a direction a hair off length 1.
      const n = [0, 1, 2].map((k) => normals[i * 3 + k]), long = Math.hypot(...n) || 1;
      for (let k = 0; k < 3; k++) {
        const v = Math.fround(points[i * 3 + k]);
        low[k] = Math.min(low[k], v);
        high[k] = Math.max(high[k], v);
        body.setFloat32(at[0] + i * 12 + k * 4, v, true);
        body.setFloat32(at[1] + i * 12 + k * 4, n[k] / long, true);
        body.setUint16(at[2] + i * 8 + k * 2, light((colors[i] >> (16 - k * 8)) & 255), true);
      }
      body.setUint16(at[2] + i * 8 + 6, 65535, true);
    }
    for (let i = 0; i < corners; i++) {
      const v = faces[Math.floor(i / 3) * 4 + i % 3];
      if (wide === 4) body.setUint32(at[3] + i * 4, v, true); else body.setUint16(at[3] + i * 2, v, true);
    }
    const view = (byteOffset, byteLength, target) => ({ buffer: 0, byteOffset, byteLength, target });
    const json = {
      asset: { version: '2.0', generator: 'JBBJlender' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, name }],
      meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 }, indices: 3, material: 0 }] }],
      materials: [{ name: 'paint', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.85 } }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: many, type: 'VEC3', min: low, max: high },
        { bufferView: 1, componentType: 5126, count: many, type: 'VEC3' },
        { bufferView: 2, componentType: 5123, normalized: true, count: many, type: 'VEC4' },
        { bufferView: 3, componentType: wide === 4 ? 5125 : 5123, count: corners, type: 'SCALAR' },
      ],
      bufferViews: [view(at[0], many * 12, 34962), view(at[1], many * 12, 34962), view(at[2], many * 8, 34962), view(at[3], corners * wide, 34963)],
      buffers: [{ byteLength: size }],
    };
    const text = new TextEncoder().encode(JSON.stringify(json)), long = pad(text.length);
    const out = new Uint8Array(28 + long + size), head = new DataView(out.buffer);
    [0x46546c67, 2, out.length, long, 0x4e4f534a].forEach((v, i) => head.setUint32(i * 4, v, true));
    out.fill(32, 20, 20 + long);
    out.set(text, 20);
    head.setUint32(20 + long, size, true);
    head.setUint32(24 + long, 0x004e4942, true);
    out.set(new Uint8Array(body.buffer), 28 + long);
    return out;
  }
  if (typeof module !== 'undefined') module.exports = makeGlb;
  else root.makeGlb = makeGlb;
})(typeof self !== 'undefined' ? self : globalThis);
