// A 3D picture that looks finished, around an ordinary three.js scene: sun and shadows, lamps,
// sky, fog, wet ground, glow and color. It makes itself lighter on a computer that can't keep
// up. How to use it is in README.md, here in jodot/three/.
import * as THREE from 'three';

const { clamp, smoothstep } = THREE.MathUtils, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// top and low: the sky overhead and at the horizon. from: where the light comes from.
const SKIES = {
  day: { top: '#6c97cf', low: '#dfe6ea', from: [0.5, 0.8, 0.45], light: '#fff0d8', power: 3.4, stars: 0 },
  dusk: { top: '#1b2757', low: '#b98a86', from: [-0.5, 0.3, 0.8], light: '#ffb98a', power: 2.4, stars: 0.3 },
  night: { top: '#04060f', low: '#1c2748', from: [0.45, 0.7, -0.5], light: '#9db8ff', power: 0.9, stars: 1 },
};

// What each level gives up, heaviest and least visible first. sharp: picture size for one dot
// of the page, up to what the screen has. smooth: samples for smooth edges. mirror: its size.
// A new mirror and new shadows come every few pictures. far: how much of `far` small things show.
const LEVELS = {
  mouse: [
    { sharp: 1.5, smooth: 4, mirror: 0.5, mirrorEvery: 1, shadowEvery: 1, far: 1 },
    { sharp: 1, smooth: 4, mirror: 0.4, mirrorEvery: 2, shadowEvery: 2, far: 0.7 },
    { sharp: 0.85, smooth: 0, mirror: 0.34, mirrorEvery: 2, shadowEvery: 3, far: 0.45 },
    { sharp: 0.65, smooth: 0, mirror: 0.25, mirrorEvery: 3, shadowEvery: 3, far: 0.25 },
  ],
  touch: [
    { sharp: 1.5, smooth: 4, mirror: 0.4, mirrorEvery: 1, shadowEvery: 1, far: 1 },
    { sharp: 1.15, smooth: 0, mirror: 0.34, mirrorEvery: 2, shadowEvery: 2, far: 0.7 },
    { sharp: 0.9, smooth: 0, mirror: 0.3, mirrorEvery: 2, shadowEvery: 3, far: 0.45 },
    { sharp: 0.7, smooth: 0, mirror: 0.25, mirrorEvery: 3, shadowEvery: 3, far: 0.25 },
  ],
};
const ENOUGH = 48, BAD = 26; // pictures a second. Under BAD, it goes down two levels at once.

// Which levels to try, from how fast pictures come. Kept apart so it can be tested without a
// screen: time(ms) is told when each picture was, and gives a level to go to, or null.
export function pace(level, worst) {
  let from = 0, count = 0, low = 0, last = 0, rate = null, given = false;
  return {
    get fps() { return rate; },
    time(now) {
      const gap = now - last;
      last = now;
      if (!from || gap > 1000) { from = now; count = 0; low = 0; return null; } // just started, or it was away
      count++;
      if (now - from < 1000) return null;
      const fps = count * 1000 / (now - from);
      rate = fps; from = now; count = 0;
      if (given) return null;
      if (fps >= ENOUGH) { low = 0; return null; }
      if (++low < 2) return null;
      low = 0;
      if (level.now < worst) { level.was ??= [level.now, fps]; level.now = Math.min(worst, level.now + (fps < BAD ? 2 : 1)); return level.now; }
      // At the bottom, and no faster than at the start: the pictures aren't what's slow. It can be
      // a screen that only does 30, or a battery saver. Then it may as well look good.
      given = true;
      if (level.was && fps < level.was[1] * 1.1) { [level.now] = level.was; return level.now; }
      return null;
    },
  };
}

// What the graphics card calls itself, made short. soft: there isn't one in use.
export function card(name) {
  const plain = name.replace(/^ANGLE \((.*)\)$/, '$1'), soft = /swiftshader|llvmpipe|basic render|software/i.test(plain);
  const found = /(NVIDIA|GeForce|Radeon|AMD|Intel|Apple|Arc|Iris|Adreno|Mali|PowerVR|Xclipse)\b(?!,)[^,]*/i.exec(plain);
  const short = (found ? found[0] : plain).replace(/\((R|TM)\)/gi, '').replace(/\(0x[^)]*\)|\b(Direct3D|OpenGL|Vulkan|vs_|Metal).*/gi, '').replace(/[()\s]+/g, ' ').trim().slice(0, 40);
  return { name: soft ? 'no graphics card in use' : short || 'unknown', soft, weak: soft || (/intel/i.test(plain) && !/\barc\b/i.test(plain)) };
}

const NOISE = `float spot(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*19.19);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(spot(i),spot(i+vec2(1,0)),f.x),mix(spot(i+vec2(0,1)),spot(i+vec2(1,1)),f.x),f.y);}`;

export function stage(settings = {}) {
  const given = typeof settings.sky === 'object' ? settings.sky : SKIES[settings.sky ?? 'day'];
  if (!given) throw new Error(`there's no sky "${settings.sky}". There's ${Object.keys(SKIES).join(', ')}, or { top, low, from, light, power, stars }`);
  // area: how far around the middle there are shadows. far: how far away small things show.
  // fog: how far you can see. 0 for no fog. glow and exposure: 1 is normal. level: stay at this
  // one, 0 to 3, whatever happens.
  const { fov = 50, area = 30, far = 120, fog = 180, glow = 1, exposure = 1, square = 24, level: stay = null, meter = /(^|[#&])meter\b/.test(location.hash), at = document.body } = settings;
  const look = { ...SKIES.day, ...given }, touch = matchMedia('(pointer:coarse)').matches, levels = LEVELS[touch ? 'touch' : 'mouse'];

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }), gl = renderer.getContext(), canvas = renderer.domElement;
  renderer.toneMapping = THREE.NoToneMapping; // the last pass does that
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
  at.prepend(canvas);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 1500);
  // Wet ground isn't in its own mirror, and small things aren't either once it has to save work.
  const WET = 1, SMALL = 2;
  camera.layers.enable(WET);
  camera.layers.enable(SMALL);

  // ---- light ----
  const sunward = V(...look.from).normalize(), sun = new THREE.DirectionalLight(look.light, look.power);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(touch ? 1024 : 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 1, far: area * 5 });
  scene.add(sun, sun.target);

  const air = { top: { value: new THREE.Color(look.top) }, low: { value: new THREE.Color(look.low) }, from: { value: sunward }, light: { value: new THREE.Color(look.light) }, stars: { value: look.stars }, disc: { value: 0 } };
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: air,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}',
    fragmentShader: `${NOISE}uniform vec3 top,low,from,light;uniform float stars,disc;varying vec3 d;
void main(){vec3 v=normalize(d);float s=max(dot(v,from),0.);
vec3 c=v.y>0.?mix(low,top,pow(v.y,.5)):low*mix(1.,.25,smoothstep(0.,-.25,v.y));
c+=light*(pow(s,12.)*.12+pow(s,160.)*.35)*disc*smoothstep(-.02,.05,v.y);
c+=light*smoothstep(.9992,.9996,s)*9.*disc;
if(stars>0.&&v.y>0.){vec2 p=v.xz/(v.y+.35)*90.;float k=spot(floor(p));c+=vec3(.9,.95,1.)*step(.985,k)*smoothstep(.45,.0,length(fract(p)-.5))*stars*smoothstep(.05,.5,v.y)*fract(k*97.);}
gl_FragColor=vec4(c,1.);}`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), skyMaterial);
  dome.frustumCulled = false;
  dome.renderOrder = -1000;
  // What shiny things and shadows get from the sky. The sun is its own light, so it's left out.
  { const only = new THREE.Scene(), maker = new THREE.PMREMGenerator(renderer); only.add(dome); scene.environment = maker.fromScene(only, 0, 0.1, 10).texture; maker.dispose(); }
  air.disc.value = 1;
  scene.add(dome);
  if (fog) scene.fog = new THREE.FogExp2(look.low, 1.5 / fog);

  // Any number of lamps, but only the nearest few are lit at once. The next one fades in.
  const lamps = [], bulbs = Array.from({ length: touch ? 4 : 6 }, () => new THREE.PointLight('#ffffff', 0, 10));
  scene.add(...bulbs);
  function light(middle) {
    const near = lamps.filter((l) => l.on && l.power > 0).map((l) => [l.at.distanceTo(middle), l]).sort((a, b) => a[0] - b[0]), edge = near.length > bulbs.length ? near[bulbs.length][0] : Infinity;
    bulbs.forEach((b, i) => {
      const [away, l] = near[i] || [];
      if (!l) { b.intensity = 0; return; }
      b.position.copy(l.at); b.color.copy(l.color); b.distance = l.reach;
      b.intensity = l.power * l.reach * l.reach * 0.3 * (edge === Infinity ? 1 : clamp((edge - away) / (edge * 0.15), 0, 1));
    });
  }

  // ---- wet ground ----
  const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), twin = new THREE.PerspectiveCamera(), seen = { value: new THREE.Matrix4() }, wets = [], turn = new THREE.Quaternion();
  let floor = 0;
  function wet(mesh, much = 1) {
    mesh.layers.set(WET);
    mesh.receiveShadow = true;
    mesh.updateWorldMatrix(true, false);
    floor = new THREE.Box3().setFromObject(mesh).max.y;
    const m = mesh.material, amount = { value: much };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { mirror: { value: mirror.texture }, seen, wetness: amount });
      s.vertexShader = `varying vec3 vSpot;\n${s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
vec4 spotAt=vec4(transformed,1.);
#ifdef USE_INSTANCING
spotAt=instanceMatrix*spotAt;
#endif
vSpot=(modelMatrix*spotAt).xyz;`)}`;
      s.fragmentShader = `varying vec3 vSpot;uniform sampler2D mirror;uniform mat4 seen;uniform float wetness;\n${NOISE}\n${s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
float pool=smoothstep(.42,.62,noise(vSpot.xz*.28)*.7+noise(vSpot.xz*1.1)*.3);
float wetHere=wetness*mix(.35,1.,pool)*smoothstep(.8,.95,dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz));
#ifdef STANDARD
roughnessFactor=mix(roughnessFactor,.14,wetHere*.75);
#endif`).replace('#include <opaque_fragment>', `{vec4 q=seen*vec4(vSpot,1.);vec2 p=q.xy/q.w*.5+.5;
float rough=mix(.022,.004,pool);p+=(vec2(noise(vSpot.xz*9.),noise(vSpot.xz*9.+40.))-.5)*rough;
vec3 r=vec3(0.);for(int i=-2;i<=2;i++)r+=texture2D(mirror,clamp(p+vec2(0.,float(i))*rough*.7,.002,.998)).rgb;
float facing=clamp(dot(normal,normalize(vViewPosition)),0.,1.),shine=.07+.93*pow(1.-facing,4.);
outgoingLight=mix(outgoingLight*(1.-.3*wetHere),min(r*.2,vec3(20.)),clamp(shine*wetHere,0.,.92));}
#include <opaque_fragment>`)}`;
    };
    m.customProgramCacheKey = () => 'stage wet';
    m.needsUpdate = true;
    wets.push(mesh);
    return { get amount() { return amount.value; }, set amount(v) { amount.value = v; } };
  }
  const ahead = V(), up = V(), plane = new THREE.Plane(), cut = new THREE.Vector4(), corner = new THREE.Vector4();
  // The scene from under the floor, looking up at the same angle. That's what a mirror shows.
  function reflect() {
    camera.getWorldDirection(ahead);
    up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(turn));
    twin.position.setFromMatrixPosition(camera.matrixWorld);
    twin.position.y = 2 * floor - twin.position.y;
    twin.up.set(up.x, -up.y, up.z);
    twin.lookAt(twin.position.x + ahead.x, twin.position.y - ahead.y, twin.position.z + ahead.z);
    twin.updateMatrixWorld();
    twin.projectionMatrix.copy(camera.projectionMatrix);
    seen.value.multiplyMatrices(twin.projectionMatrix, twin.matrixWorldInverse);
    // Nothing under the floor: the near side of the view is tilted to lie along it.
    plane.setFromNormalAndCoplanarPoint(up.set(0, 1, 0), ahead.set(0, floor + 0.01, 0)).applyMatrix4(twin.matrixWorldInverse);
    const e = twin.projectionMatrix.elements;
    cut.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    corner.set((Math.sign(cut.x) + e[8]) / e[0], (Math.sign(cut.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    cut.multiplyScalar(2 / cut.dot(corner));
    e[2] = cut.x; e[6] = cut.y; e[10] = cut.z + 1; e[14] = cut.w;
    if (level.now) twin.layers.disable(SMALL); else twin.layers.enable(SMALL);
    renderer.setRenderTarget(mirror);
    renderer.clear();
    renderer.render(scene, twin);
  }

  // ---- things ----
  const smalls = [];
  const middleOf = (o) => { const ball = new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere()); return { o, ball }; };
  // Something small that stays where it is: gone when it's far away, and first to leave the mirror.
  function small(o) { o.updateWorldMatrix(true, true); o.traverse((x) => x.layers.set(SMALL)); smalls.push(middleOf(o)); return o; }
  // Many of one shape. They're put together in squares, so the ones behind you cost nothing.
  // places: { at: [x, y, z], turn, size, color }, where size is a number or [x, y, z].
  function many(shape, material, places, { small: tiny = false, shadow = true } = {}) {
    const all = new THREE.Group(), squares = new Map(), spot = new THREE.Object3D(), color = new THREE.Color();
    for (const p of places) { const k = `${Math.floor(p.at[0] / square)} ${Math.floor(p.at[2] / square)}`; if (!squares.has(k)) squares.set(k, []); squares.get(k).push(p); }
    for (const some of squares.values()) {
      const m = new THREE.InstancedMesh(shape, material, some.length);
      some.forEach((p, i) => {
        spot.position.set(...p.at);
        spot.rotation.set(0, p.turn || 0, 0);
        if (Array.isArray(p.size)) spot.scale.set(...p.size); else spot.scale.setScalar(p.size ?? 1);
        spot.updateMatrix();
        m.setMatrixAt(i, spot.matrix);
        if (p.color !== undefined) m.setColorAt(i, color.set(p.color));
      });
      m.computeBoundingSphere();
      m.castShadow = shadow;
      m.receiveShadow = true;
      if (tiny) { m.layers.set(SMALL); smalls.push({ o: m, ball: m.boundingSphere }); }
      all.add(m);
    }
    scene.add(all);
    return all;
  }

  // ---- the finish: glow and color ----
  const HALF = { type: THREE.HalfFloatType, depthBuffer: false }, main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
  const smaller = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, HALF)), bigger = Array.from({ length: 4 }, () => new THREE.WebGLRenderTarget(4, 4, HALF));
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(), eye = new THREE.Camera();
  sheet.frustumCulled = false;
  flat.add(sheet);
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 u;${fragmentShader}` });
  const paint = (material, to) => { sheet.material = material; renderer.setRenderTarget(to); renderer.render(flat, eye); };
  const shrink = pass(`uniform sampler2D a;uniform vec2 dot1;uniform float first;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(mod(float(i),2.),floor(float(i)*.5))*2.-1.;vec3 q=clamp(texture2D(a,u+o*dot1).rgb,0.,40.);
if(first>0.){float l=max(q.r,max(q.g,q.b));q*=smoothstep(.8,1.8,l)/(1.+l*.1);}c+=q;}gl_FragColor=vec4(c*.25,1.);}`, { a: { value: null }, dot1: { value: new THREE.Vector2() }, first: { value: 0 } });
  const grow = pass(`uniform sampler2D a,b;uniform vec2 dot1;void main(){vec3 c=vec3(0.);for(int i=0;i<9;i++){vec2 o=vec2(mod(float(i),3.),floor(float(i)/3.))-1.;c+=texture2D(a,u+o*dot1).rgb*(2.-abs(o.x))*(2.-abs(o.y));}gl_FragColor=vec4(c/16.+texture2D(b,u).rgb,1.);}`, { a: { value: null }, b: { value: null }, dot1: { value: new THREE.Vector2() } });
  const last = pass(`${NOISE}
#include <tonemapping_pars_fragment>
uniform sampler2D a,b;uniform float glow,bright;void main(){vec3 c=max(texture2D(a,u).rgb,0.)+texture2D(b,u).rgb*glow*.16;
vec2 d=u-.5;c*=bright*(1.-dot(d,d)*.55);c=ACESFilmicToneMapping(c/toneMappingExposure);
c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,1.12);c+=(spot(gl_FragCoord.xy)-.5)/160.;gl_FragColor=vec4(c,1.);}`, { a: { value: main.texture }, b: { value: null }, glow: { value: glow }, bright: { value: exposure } });
  function finish() {
    let from = main;
    smaller.forEach((t, i) => { shrink.uniforms.a.value = from.texture; shrink.uniforms.dot1.value.set(0.7 / from.width, 0.7 / from.height); shrink.uniforms.first.value = i ? 0 : 1; paint(shrink, t); from = t; });
    for (let i = bigger.length - 1; i >= 0; i--) { grow.uniforms.a.value = from.texture; grow.uniforms.b.value = smaller[i].texture; grow.uniforms.dot1.value.set(1 / from.width, 1 / from.height); paint(grow, bigger[i]); from = bigger[i]; }
    last.uniforms.b.value = from.texture;
    paint(last, null);
  }

  // ---- how much this computer can do ----
  const chip = card((() => { try { const more = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { return ''; } })());
  const KEY = `stage:${location.pathname}:${document.title}`, worst = levels.length - 1, first = touch ? 0 : chip.soft ? worst : chip.weak ? 1 : 0;
  const level = { now: first };
  // Remembered for next time, but not for another graphics card.
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ level: level.now, card: chip.name })); } catch { /* then it finds out again */ } };
  try { const was = JSON.parse(localStorage.getItem(KEY)); if (was && was.card === chip.name && Number.isInteger(was.level)) level.now = clamp(was.level, 0, worst); } catch { /* nothing there, or not allowed */ }
  if (stay !== null) level.now = clamp(stay, 0, worst);
  let speed = pace(level, worst), fits = false;
  addEventListener('resize', () => { fits = false; });
  function size() {
    fits = true;
    const l = levels[level.now], w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), sharp = Math.min(devicePixelRatio || 1, l.sharp);
    renderer.setPixelRatio(sharp);
    renderer.setSize(w, h, false);
    const a = Math.max(4, Math.round(w * sharp)), b = Math.max(4, Math.round(h * sharp));
    if (main.samples !== l.smooth) { main.samples = l.smooth; main.dispose(); }
    main.setSize(a, b);
    mirror.setSize(Math.max(4, Math.round(a * l.mirror)), Math.max(4, Math.round(b * l.mirror)));
    smaller.forEach((t, i) => t.setSize(Math.max(2, a >> (i + 1)), Math.max(2, b >> (i + 1))));
    bigger.forEach((t, i) => t.setSize(smaller[i].width, smaller[i].height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const go = (n) => { level.now = clamp(Math.round(n) || 0, 0, worst); fits = false; frames = 0; };

  // ---- the meter, for whoever makes the game ----
  const counts = {}, count = (name, f) => { const { info } = renderer, t = info.render.triangles, c = info.render.calls; f(); counts[name] = [info.render.triangles - t, info.render.calls - c]; };
  { const own = renderer.shadowMap.render; renderer.shadowMap.render = (...a) => { if (!renderer.shadowMap.needsUpdate) return; ran = true; count('shadows', () => own.apply(renderer.shadowMap, a)); }; }
  let ran = false; // were there new shadows in this picture
  let box = null, rules = null, said = 0, cpu = 0, gpu = null, query = null;
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  function metering(on) {
    if (!on) { if (box) box.remove(); box = null; return; }
    if (box) return;
    box = document.createElement('pre');
    box.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9;margin:0;padding:8px 10px;background:#000c;color:#fff;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;max-width:calc(100vw - 36px);pointer-events:none;white-space:pre-wrap';
    document.body.append(box);
  }
  const big = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : String(n));
  function report(now) {
    if (now - said < 500) return;
    said = now;
    const rows = Object.entries(counts).map(([k, [t, c]]) => `${k.padEnd(8)}${big(t).padStart(7)} triangles ${String(c).padStart(4)} calls`);
    box.textContent = [`${speed.fps === null ? '-' : Math.round(speed.fps)} a second, level ${level.now} of ${worst}, ${main.width} x ${main.height}`, chip.name,
      `rules ${rules ? rules().toFixed(1) : '-'} ms, picture ${cpu.toFixed(1)} ms${gpu === null ? '' : `, graphics card ${gpu.toFixed(1)} ms`}`, ...rows].join('\n');
  }
  function timed(f) {
    if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; gpu = gpu === null ? ms : gpu * 0.9 + ms * 0.1; }
      gl.deleteQuery(query); query = null;
    }
    if (!box || !timer || query) return f();
    const q = gl.createQuery();
    gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
    try { f(); } finally { gl.endQuery(timer.TIME_ELAPSED_EXT); query = q; }
  }

  // ---- a picture ----
  let frames = 0;
  const middle = V(), right = V(), over = V(), place = V();
  // Shadows follow what the camera looks at. Moved in whole dots of the shadow map, so edges
  // don't crawl.
  function follow() {
    if (show.middle) middle.copy(show.middle);
    else {
      camera.getWorldDirection(ahead);
      place.setFromMatrixPosition(camera.matrixWorld);
      const most = area * 0.8, hit = ahead.y < -0.01 ? Math.min((place.y - floor) / -ahead.y, place.y * 2 + most) : most;
      middle.copy(ahead).multiplyScalar(Math.max(0, hit)).add(place);
      middle.y = floor;
    }
    right.crossVectors(Math.abs(sunward.y) > 0.99 ? up.set(1, 0, 0) : up.set(0, 1, 0), sunward).normalize();
    over.crossVectors(sunward, right);
    const dot = area * 2 / sun.shadow.mapSize.x, a = middle.dot(right), b = middle.dot(over);
    sun.target.position.copy(middle).addScaledVector(right, Math.round(a / dot) * dot - a).addScaledVector(over, Math.round(b / dot) * dot - b);
    sun.position.copy(sunward).multiplyScalar(area * 2.5).add(sun.target.position);
  }
  function draw() {
    const now = performance.now();
    if (!fits) size();
    const l = levels[level.now];
    renderer.info.reset();
    ran = false;
    timed(() => {
      camera.updateMatrixWorld();
      scene.updateMatrixWorld();
      follow();
      light(middle);
      place.setFromMatrixPosition(camera.matrixWorld);
      for (const s of smalls) s.o.visible = s.ball.center.distanceTo(place) - s.ball.radius < far * l.far;
      renderer.shadowMap.needsUpdate = false;
      if (wets.length && frames % l.mirrorEvery === 0) count('mirror', reflect);
      renderer.shadowMap.needsUpdate = frames % l.shadowEvery === 0;
      count('picture', () => { renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera); });
      count('finish', finish);
    });
    if (ran) counts.picture = counts.picture.map((n, i) => n - counts.shadows[i]);
    frames++;
    cpu = cpu * 0.9 + (performance.now() - now) * 0.1;
    if (!document.hidden) { const to = speed.time(now); if (to !== null && stay === null) { go(to); keep(); } else if (stay !== null) level.now = clamp(stay, 0, worst); }
    if (box) report(now);
  }

  const show = {
    THREE, scene, camera, renderer, canvas, sun, card: chip.name,
    middle: null, // where shadows and lamps matter most. null: whatever the camera looks at
    // at: where. reach: how far its light goes. Gives the lamp, to move it or turn it off.
    lamp({ at: where = [0, 3, 0], color = '#ffb060', power = 1, reach = 14 } = {}) { const l = { at: V(...where), color: new THREE.Color(color), power, reach, on: true }; lamps.push(l); return l; },
    wet, small, many, draw,
    // Runs the game and draws every picture. The rules keep real time down to 10 pictures a second.
    play(game, f = () => {}) { rules = () => game.spent; game.play((secs) => { f(secs); draw(); }, { slowest: 10 }); },
    get fps() { return speed.fps; },
    // 0 is the best looking, 3 the fastest. Setting it is for a menu: it's remembered too.
    get level() { return level.now; }, set level(n) { go(n); delete level.was; speed = pace(level, worst); keep(); },
    // Forgets the level, and tries again from the best one for this computer.
    reset() { try { localStorage.removeItem(KEY); } catch { /* not allowed */ } delete level.was; go(first); speed = pace(level, worst); },
    get meter() { return Boolean(box); }, set meter(on) { metering(on); },
  };
  metering(Boolean(meter));
  return show;
}
