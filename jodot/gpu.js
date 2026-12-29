// Runs a jbbj shader over the whole screen, on the graphics card.
// The answer goes back into the game's own list of pixels, so shaders mix with
// ordinary drawing in whatever order the game likes.
(function (root) {
  function makeGpu(W, H) {
    let gl = null, texture = null, broken = false;
    const programs = new Map(), bytes = new Uint8Array(W * H * 4), dots = new Uint32Array(bytes.buffer);

    function wake() {
      if (gl && !gl.isContextLost()) return gl;
      if (broken) return null;
      programs.clear();
      gl = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('webgl2', { antialias: false, depth: false, preserveDrawingBuffer: true });
      if (!gl || gl.isContextLost()) { gl = null; broken = true; return null; }
      texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.viewport(0, 0, W, H);
      return gl;
    }

    // One triangle, big enough to cover the screen.
    const VERTEX = '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }';
    function program(shader) {
      const text = shader.glsl();
      if (programs.has(text)) return programs.get(text);
      const p = gl.createProgram();
      for (const [kind, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, text]]) {
        const s = gl.createShader(kind);
        gl.shaderSource(s, code);
        gl.compileShader(s);
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      const ok = gl.getProgramParameter(p, gl.LINK_STATUS);
      if (!ok && !gl.isContextLost()) console.error(gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join('\n'));
      const made = ok ? { p, inputs: shader.params.slice(2).map((_, i) => gl.getUniformLocation(p, `u${i}`)), size: gl.getUniformLocation(p, 'size') } : null;
      programs.set(text, made);
      return made;
    }

    // px: W * H colors, changed in place. Gives false if there's no graphics card.
    function paint(shader, inputs, px) {
      const made = wake() && program(shader);
      if (made) {
        if (shader.under) {
          for (let i = 0; i < dots.length; i++) { const c = px[i]; dots[i] = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255); }
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        }
        gl.useProgram(made.p);
        gl.uniform2i(made.size, W, H);
        inputs.forEach((v, i) => (shader.params[i + 2] === 'decimal' ? gl.uniform1f(made.inputs[i], v) : gl.uniform1i(made.inputs[i], v)));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        if (!gl.isContextLost()) {
          for (let i = 0; i < dots.length; i++) { const c = dots[i]; px[i] = ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255); }
          return true;
        }
      }
      return false;
    }
    // What the browser calls it. Some won't say.
    const name = () => {
      const more = gl && gl.getExtension('WEBGL_debug_renderer_info');
      return gl ? gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : '';
    };
    return Object.assign(paint, { called: name });
  }
  root.makeGpu = makeGpu;
})(self);
