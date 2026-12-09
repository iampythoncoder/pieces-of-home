/* SLINGSHOT — the 3D scene (three.js r128).
 * Every texture is generated in code and every model is built from simple
 * shapes, so there are no image or model files to license.
 * Physics (x, z) maps straight onto the 3D race plane (x, 0, z). */
(function () {
  'use strict';
  const SG = window.SG = window.SG || {};
  const P = SG.Physics;
  const S = {};
  let T, renderer, scene, camera, W = 1, H = 1;
  const canv = {}, tex = {};
  let world = null, wdef = null;
  let trackGroup = null, trialGroup = null, laneMat = null, lineMesh = null;
  let gates = [], cells = [], barrier = [], skim = {}, bodiesObj = {};
  let dust, pred, tether, sunDir;
  const ships = [];
  let rockMeshes = [];
  const trial = { rings: [], beacons: [], hauler: null, rig: null, target: null };
  const cam = { pos: null, look: null, yaw: 0, fov: 62, shake: 0, mapK: 0, snap: true, tmpA: null, tmpB: null };

  /* ---------- procedural canvases ---------- */
  function hash(i, j, seed) { let h = (i * 374761393 + j * 668265263 + seed * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295; }
  function vnoise(x, y, px, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px;
    const a = hash(x0, yi, seed), b = hash(x1, yi, seed), c = hash(x0, yi + 1, seed), d = hash(x1, yi + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, px, oct, seed) { let s = 0, a = 0.5, f = 1, n = 0; for (let o = 0; o < oct; o++) { s += a * vnoise(x * f, y * f, px * f, seed + o * 17); n += a; a *= 0.5; f *= 2; } return s / n; }
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  function giantCanvas() {
    const TW = 1024, TH = 512, c = mk(TW, TH), g = c.getContext('2d'), img = g.createImageData(TW, TH), d = img.data;
    const stops = [[70, 46, 34], [150, 102, 64], [214, 172, 116], [240, 220, 182], [196, 136, 84], [122, 80, 58], [206, 168, 124], [228, 206, 168], [96, 72, 58], [168, 120, 80]];
    const n = stops.length;
    for (let y = 0; y < TH; y++) {
      const lat = y / TH, polar = Math.pow(Math.abs(lat - 0.5) * 2, 3);
      for (let x = 0; x < TW; x++) {
        const nx = (x / TW) * 8;
        const warp = fbm(nx, lat * 7, 8, 4, 3) - 0.5;
        const turb = fbm(nx * 2, lat * 26 + warp * 3, 16, 3, 9) - 0.5;
        let band = lat * 10 + warp * 1.4 + turb * 0.5;
        band = ((band % n) + n) % n;
        const i0 = Math.floor(band), i1 = (i0 + 1) % n, f = band - i0, s = f * f * (3 - 2 * f);
        const c0 = stops[i0], c1 = stops[i1];
        const fine = (vnoise(nx * 6, lat * 80, 48, 21) - 0.5) * 18;
        const k = (y * TW + x) * 4;
        let r = c0[0] + (c1[0] - c0[0]) * s + fine, gg = c0[1] + (c1[1] - c0[1]) * s + fine, b = c0[2] + (c1[2] - c0[2]) * s + fine;
        const belt = Math.exp(-Math.pow((lat - 0.58) * 30, 2));
        const bn = fbm(nx * 3, lat * 40, 24, 3, 31);
        r = r * (1 - belt * 0.55) + 70 * belt * bn; gg = gg * (1 - belt * 0.3) + 150 * belt * bn; b = b * (1 - belt * 0.2) + 160 * belt * bn;
        r = r * (1 - polar * 0.5); gg = gg * (1 - polar * 0.45); b = b * (1 - polar * 0.35);
        d[k] = r; d[k + 1] = gg; d[k + 2] = b; d[k + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    for (const ox of [0, TW]) {
      const sx = TW * 0.3 - ox, sy = TH * 0.58;
      const gr = g.createRadialGradient(sx, sy, 2, sx, sy, 40);
      gr.addColorStop(0, 'rgba(230,250,245,0.9)'); gr.addColorStop(0.4, 'rgba(90,190,190,0.6)'); gr.addColorStop(1, 'rgba(60,140,150,0)');
      g.save(); g.translate(sx, sy); g.scale(2.1, 0.7); g.translate(-sx, -sy); g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, 40, 0, Math.PI * 2); g.fill(); g.restore();
    }
    return c;
  }
  function ringCanvas(r0, r1, gap) {
    const c = mk(1024, 4), g = c.getContext('2d');
    const g0 = (gap[0] - r0) / (r1 - r0), g1 = (gap[1] - r0) / (r1 - r0);
    for (let x = 0; x < 1024; x++) {
      const u = x / 1024;
      let a = 0.3 + 0.5 * vnoise(u * 60, 0, 60, 4) + 0.25 * vnoise(u * 240, 0, 240, 8);
      a *= Math.min(1, u * 10) * Math.min(1, (1 - u) * 8);
      if (u > g0 && u < g1) a *= 0.08;
      const br = 180 + 60 * vnoise(u * 30, 1, 30, 2);
      g.fillStyle = `rgba(${br},${br * 0.93},${br * 0.84},${Math.max(0, Math.min(1, a))})`;
      g.fillRect(x, 0, 1, 4);
    }
    return c;
  }
  function moonCanvas(kind, seed) {
    const TW = 512, TH = 256, c = mk(TW, TH), g = c.getContext('2d'), img = g.createImageData(TW, TH), d = img.data;
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
      const nx = (x / TW) * 8, ny = (y / TH) * 4;
      const n = fbm(nx, ny, 8, 5, seed);
      const k = (y * TW + x) * 4;
      if (kind === 'ice') {
        const crack = Math.abs(fbm(nx * 2, ny * 2, 16, 3, seed + 5) - 0.5) < 0.02 ? 0.62 : 1;
        d[k] = (190 + n * 50) * crack; d[k + 1] = (212 + n * 38) * crack; d[k + 2] = (232 + n * 22) * crack;
      } else {
        const v = 60 + n * 120;
        d[k] = v * 1.25; d[k + 1] = v * 0.72; d[k + 2] = v * 0.55;
      }
      d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const R = P.rng(seed * 13);
    for (let i = 0; i < (kind === 'ice' ? 25 : 70); i++) {
      const x = R() * TW, y = TH * 0.1 + R() * TH * 0.8, r = 2 + Math.pow(R(), 3) * 18;
      const gr = g.createRadialGradient(x - r * 0.2, y - r * 0.2, 0, x, y, r);
      gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.12)'); gr.addColorStop(0.92, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    return c;
  }
  function glowCanvas() {
    const c = mk(128, 128), g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return c;
  }
  function dotCanvas() {
    const c = mk(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return c;
  }
  function checkerCanvas() {
    const c = mk(256, 32), g = c.getContext('2d');
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * 16, y * 16, 16, 16); }
    return c;
  }
  function bannerCanvas(text, color) {
    const c = mk(1024, 192), g = c.getContext('2d');
    g.clearRect(0, 0, 1024, 192);
    g.font = '700 120px "Chakra Petch", "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = color; g.shadowBlur = 30; g.fillStyle = color; g.fillText(text, 512, 100);
    g.shadowBlur = 0; g.fillStyle = '#fff8ee'; g.fillText(text, 512, 100);
    return c;
  }

  S.makeCanvases = function (wd) {
    canv.giant = giantCanvas();
    canv.ring = ringCanvas(wd.rings.r0, wd.rings.r1, wd.rings.gap);
    canv.rock = moonCanvas('rock', 4);
    canv.ice = moonCanvas('ice', 9);
    canv.glow = glowCanvas();
    canv.dot = dotCanvas();
    canv.checker = checkerCanvas();
  };

  /* ---------- setup ---------- */
  S.init = function (canvas, w, wd) {
    T = window.THREE; world = w; wdef = wd;
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(62, 1, 0.5, 12000);
    cam.pos = new T.Vector3(1400, 300, 600); cam.look = new T.Vector3(0, 0, 0);
    cam.tmpA = new T.Vector3(); cam.tmpB = new T.Vector3();

    const t = (c, srgb) => { const x = new T.CanvasTexture(c); if (srgb) x.encoding = T.sRGBEncoding; x.anisotropy = 4; return x; };
    tex.giant = t(canv.giant, true); tex.ring = t(canv.ring, true); tex.rock = t(canv.rock, true); tex.ice = t(canv.ice, true);
    tex.glow = t(canv.glow); tex.dot = t(canv.dot); tex.checker = t(canv.checker, true);
    tex.checker.wrapS = T.RepeatWrapping;

    sunDir = new T.Vector3(0.55, 0.5, -0.67).normalize();
    const sun = new T.DirectionalLight(0xfff0dc, 1.9); sun.position.copy(sunDir.clone().multiplyScalar(1000)); scene.add(sun);
    scene.add(new T.HemisphereLight(0x5070a0, 0x120c16, 0.42));
    const sunSprite = glowSprite(0xfff1d6, 1400); sunSprite.position.copy(sunDir.clone().multiplyScalar(7000)); scene.add(sunSprite);
    const sunCore = glowSprite(0xffffff, 300); sunCore.position.copy(sunSprite.position); scene.add(sunCore);

    scene.add(buildSky());
    scene.add(buildStars());
    buildBodies();
    buildStation();
    buildRocks();
    dust = buildDust(); scene.add(dust.obj);
    pred = makePoints(400, 2.6); scene.add(pred.obj);
    tether = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(1, 0, 0)]), new T.LineBasicMaterial({ color: 0x5ef0ff, transparent: true, opacity: 0.9, toneMapped: false }));
    tether.visible = false; scene.add(tether);
    trackGroup = new T.Group(); scene.add(trackGroup);
    trialGroup = new T.Group(); scene.add(trialGroup);
    S.resize();
  };
  S.ready = () => !!renderer;
  S.resize = function () {
    if (!renderer) return;
    W = window.innerWidth; H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
  };
  S.setQuality = function (q) { if (renderer) { renderer.setPixelRatio(q === 'low' ? Math.min(1, (window.devicePixelRatio || 1) * 0.8) : Math.min(window.devicePixelRatio || 1, 1.75)); S.resize(); } };
  /* Physics view: velocity (cyan) and gravity (orange, scaled up to be visible) arrows on your rocket. */
  let vecs = null, vdir = null;
  S.setVectors = function (d) {
    if (!scene) return;
    if (!d) { if (vecs) vecs.g.visible = false; return; }
    if (!vecs) {
      const g = new T.Group();
      const mk = c => { const a = new T.ArrowHelper(new T.Vector3(1, 0, 0), new T.Vector3(), 10, c, 1.1, 0.55); a.line.material.depthTest = false; a.cone.material.depthTest = false; a.line.material.toneMapped = false; a.cone.material.toneMapped = false; a.renderOrder = 20; a.line.renderOrder = 20; a.cone.renderOrder = 20; g.add(a); return a; };
      vecs = { g, v: mk(0x5ef0ff), gr: mk(0xffa34d) }; vdir = new T.Vector3();
      scene.add(g);
    }
    vecs.g.visible = true;
    const set = (a, x, z, len) => { const L = Math.hypot(x, z); if (L < 1e-4) { a.visible = false; return; } a.visible = true; a.position.set(d.x, 1.4, d.z); vdir.set(x / L, 0, z / L); a.setDirection(vdir); a.setLength(Math.max(2.5, len), 1.1, 0.55); };
    set(vecs.v, d.vx, d.vz, Math.min(18, 2 + Math.hypot(d.vx, d.vz) * 0.25));
    set(vecs.gr, d.gx, d.gz, Math.min(14, Math.hypot(d.gx, d.gz) * 5 + 2.5));
  };

  function glowSprite(color, size) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex.glow, color, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    s.scale.set(size, size, 1);
    return s;
  }
  function buildSky() {
    const mat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
      fragmentShader: [
        'varying vec3 vDir;',
        'float h(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
        'float n(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);',
        ' return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),',
        '            mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }',
        'float fbm(vec3 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=0.5; } return s; }',
        'void main(){ vec3 d = normalize(vDir);',
        ' float m = fbm(d*2.6); float m2 = fbm(d*5.0+vec3(3.1));',
        ' vec3 teal = vec3(0.03,0.12,0.17); vec3 plum = vec3(0.16,0.05,0.2); vec3 ember = vec3(0.18,0.08,0.03);',
        ' vec3 c = mix(teal, plum, smoothstep(0.35,0.75,m2)); c = mix(c, ember, smoothstep(0.6,0.9,fbm(d*3.3+vec3(9.0)))*0.6);',
        ' float neb = smoothstep(0.4,0.85,m);',
        ' gl_FragColor = vec4(c*neb*1.25 + vec3(0.006,0.008,0.018), 1.0); }',
      ].join('\n'),
    });
    const m = new T.Mesh(new T.SphereGeometry(10000, 32, 24), mat);
    m.renderOrder = -10; m.frustumCulled = false;
    return m;
  }
  function buildStars() {
    const N = 7000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    const R = P.rng(21);
    for (let i = 0; i < N; i++) {
      const u = R() * 2 - 1, a = R() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      pos[i * 3] = r * Math.cos(a) * 9000; pos[i * 3 + 1] = u * 9000; pos[i * 3 + 2] = r * Math.sin(a) * 9000;
      const tint = R(), b = 0.35 + Math.pow(R(), 4) * 0.9;
      const c = tint < 0.15 ? [1, 0.85, 0.7] : tint < 0.35 ? [0.7, 0.82, 1] : [0.95, 0.97, 1];
      col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    const p = new T.Points(g, new T.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, map: tex.dot, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    p.frustumCulled = false;
    return p;
  }
  function fresnel(color, power, intensity) {
    return new T.ShaderMaterial({
      uniforms: { color: { value: new T.Color(color) }, power: { value: power }, intensity: { value: intensity } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 color; uniform float power; uniform float intensity; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0-abs(dot(vN,vV)), power); gl_FragColor = vec4(color*f*intensity, f*intensity); }',
      transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    });
  }

  /* Planets, rings and the glowing skim bands. */
  function buildBodies() {
    for (const b of world.bodies) {
      const g = new T.Group();
      g.position.set(b.x, 0, b.z);
      const segs = b.kind === 'giant' ? [128, 96] : [64, 48];
      const map = b.kind === 'giant' ? tex.giant : b.kind === 'ice' ? tex.ice : tex.rock;
      const mesh = new T.Mesh(new T.SphereGeometry(b.R, segs[0], segs[1]), new T.MeshStandardMaterial({ map, roughness: 1, metalness: 0, emissive: b.kind === 'giant' ? 0x0a0604 : 0x05070a }));
      g.add(mesh);
      const atm = new T.Mesh(new T.SphereGeometry(b.R * (b.kind === 'giant' ? 1.035 : 1.05), 64, 48), fresnel(b.kind === 'giant' ? 0xffc890 : b.kind === 'ice' ? 0x9fd8ff : 0xff9a6a, 2.8, b.kind === 'giant' ? 0.85 : 0.6));
      g.add(atm);
      // Skim band: a flat glowing ring in the race plane.
      const bandMat = new T.ShaderMaterial({
        uniforms: { col: { value: new T.Color(0x5ef0ff) }, hot: { value: 0 }, R: { value: b.R }, B: { value: b.band }, time: { value: 0 } },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: [
          'uniform vec3 col; uniform float hot; uniform float R; uniform float B; uniform float time; varying vec2 vP;',
          'void main(){ float r = length(vP); float u = (r - R) / B;',
          ' float edge = smoothstep(0.93, 0.985, u) * (1.0 - smoothstep(0.985, 1.0, u));',
          ' float fill = (1.0 - u) * 0.10 * (0.5 + hot);',
          ' float tick = step(0.5, fract(atan(vP.y, vP.x) * 24.0 / 6.2831 + time * 0.05)) * smoothstep(0.86, 0.9, u) * (1.0 - smoothstep(0.9, 0.93, u));',
          ' float a = edge * (0.55 + hot * 0.45) + fill + tick * 0.35;',
          ' gl_FragColor = vec4(col * (1.0 + hot), a); }',
        ].join('\n'),
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false,
      });
      const band = new T.Mesh(new T.RingGeometry(b.R + 1, b.R + b.band, 160, 1), bandMat);
      band.rotation.x = -Math.PI / 2; band.position.y = -0.6;
      g.add(band);
      // A low glowing fence at the band's outer edge, readable from the chase camera.
      const fenceMat = new T.ShaderMaterial({
        uniforms: { col: bandMat.uniforms.col, hot: bandMat.uniforms.hot, time: bandMat.uniforms.time, H: { value: 7 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: [
          'uniform vec3 col; uniform float hot; uniform float time; varying vec2 vUv;',
          'void main(){ float y = vUv.y; float fade = pow(1.0 - y, 2.2);',
          ' float dash = step(0.35, fract(vUv.x * 90.0 - time * 0.4));',
          ' float a = fade * (0.22 + hot * 0.35) * (0.55 + 0.45 * dash) + smoothstep(0.06, 0.0, y) * 0.5;',
          ' gl_FragColor = vec4(col * (1.0 + hot * 0.8), a); }',
        ].join('\n'),
        transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false,
      });
      const fence = new T.Mesh(new T.CylinderGeometry(b.R + b.band, b.R + b.band, 7, 180, 1, true), fenceMat);
      fence.position.y = 2.6;
      g.add(fence);
      skim[b.id] = bandMat;
      if (b.kind === 'giant') {
        const rg = new T.RingGeometry(wdef.rings.r0, wdef.rings.r1, 256, 1);
        const p = rg.attributes.position, uv = rg.attributes.uv;
        for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)); uv.setXY(i, (r - wdef.rings.r0) / (wdef.rings.r1 - wdef.rings.r0), 0.5); }
        const rings = new T.Mesh(rg, new T.MeshBasicMaterial({ map: tex.ring, transparent: true, side: T.DoubleSide, depthWrite: false, opacity: 0.8, color: 0xfff1de }));
        rings.rotation.x = -Math.PI / 2; rings.position.y = -7;
        g.add(rings);
        const sh = new T.Mesh(rg, new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.0, depthWrite: false }));
        sh.visible = false;
      }
      scene.add(g);
      bodiesObj[b.id] = { g, mesh };
    }
  }

  /* ---------- models ---------- */
  const metal = (color, rough) => new T.MeshStandardMaterial({ color, metalness: 0.55, roughness: rough === undefined ? 0.38 : rough });
  const emiss = (color, i) => new T.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: i || 1.6 });

  function buildStation() {
    const st = wdef.station, g = new T.Group();
    g.position.set(st.x, 26, st.z);
    const hub = new T.Mesh(new T.CylinderGeometry(9, 9, 34, 24), metal(0xc9d3df)); g.add(hub);
    const cap = new T.Mesh(new T.SphereGeometry(9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), metal(0xe8edf3)); cap.position.y = 17; g.add(cap);
    const spin = new T.Group(); g.add(spin);
    const ring = new T.Mesh(new T.TorusGeometry(48, 4.2, 12, 64), metal(0xd7dee8, 0.45)); ring.rotation.x = Math.PI / 2; spin.add(ring);
    for (let i = 0; i < 6; i++) { const sp = new T.Mesh(new T.BoxGeometry(46, 1.6, 2.4), metal(0x8d99a8)); sp.rotation.y = (i * Math.PI) / 3; sp.position.set(Math.cos((i * Math.PI) / 3) * 23, 0, -Math.sin((i * Math.PI) / 3) * 23); spin.add(sp); }
    for (let i = 0; i < 24; i++) { const l = new T.Mesh(new T.BoxGeometry(2.2, 1.2, 2.2), emiss(i % 6 ? 0xffd39a : 0x5ef0ff, 2.2)); const a = (i / 24) * Math.PI * 2; l.position.set(Math.cos(a) * 52.5, 0, Math.sin(a) * 52.5); spin.add(l); }
    const mast = new T.Mesh(new T.CylinderGeometry(1, 1, 60, 8), metal(0x8d99a8)); mast.position.y = -40; g.add(mast);
    const beacon = glowSprite(0xff6b5a, 22); beacon.position.y = 30; g.add(beacon);
    const banner = new T.Mesh(new T.PlaneGeometry(90, 17), new T.MeshBasicMaterial({ map: new T.CanvasTexture(bannerCanvas('KESSA CUP', '#ffb35e')), transparent: true, side: T.DoubleSide, toneMapped: false, depthWrite: false }));
    banner.position.y = 34; g.add(banner);
    S._station = { g, spin, beacon, banner };
    scene.add(g);
  }

  function rockGeometry(seed, ice) {
    const geo = new T.IcosahedronGeometry(1, ice ? 0 : 1);
    const p = geo.attributes.position, R = P.rng(seed);
    const offs = [];
    for (let i = 0; i < 6; i++) offs.push([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1, R() * 0.35]);
    for (let i = 0; i < p.count; i++) {
      const v = new T.Vector3(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      let s = 1;
      for (const o of offs) s += o[3] * Math.max(0, v.x * o[0] + v.y * o[1] + v.z * o[2]) ** 2 * (ice ? 0.6 : 1);
      s *= 1 + (hash(Math.round(v.x * 50), Math.round(v.y * 50 + v.z * 30), seed) - 0.5) * 0.18;
      p.setXYZ(i, v.x * s, v.y * s * (ice ? 0.8 : 0.85), v.z * s);
    }
    geo.computeVertexNormals();
    return geo;
  }
  function buildRocks() {
    for (const m of rockMeshes) scene.remove(m);
    rockMeshes = []; barrier = [];
    const groups = {};
    world.rocks.forEach(r => { const k = r.kind === 'barrier' ? 'barrier' : r.kind + r.shape; (groups[k] = groups[k] || []).push(r); });
    const mats = {
      rock: new T.MeshStandardMaterial({ color: 0x8a7c70, roughness: 0.95, metalness: 0.05, flatShading: true }),
      ice: new T.MeshStandardMaterial({ color: 0x8ea6bd, roughness: 0.6, metalness: 0.0, flatShading: true, emissive: 0x0a1420 }),
      barrier: new T.MeshStandardMaterial({ color: 0x220808, emissive: 0xff4a3a, emissiveIntensity: 1.8 }),
    };
    const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), sc = new T.Vector3(), ps = new T.Vector3();
    for (const k in groups) {
      const list = groups[k];
      const kind = k === 'barrier' ? 'barrier' : list[0].kind;
      const geo = kind === 'barrier' ? new T.SphereGeometry(1, 16, 10) : rockGeometry(11 + (+k.slice(-1)) * 7 + (kind === 'ice' ? 50 : 0), kind === 'ice');
      const im = new T.InstancedMesh(geo, mats[kind], list.length);
      list.forEach((r, i) => {
        e.set(r.rot, r.rot * 1.7, r.rot * 0.6); q.setFromEuler(e);
        const s = kind === 'barrier' ? r.r * 0.8 : r.r;
        sc.set(s, s, s); ps.set(r.x, r.y + (kind === 'barrier' ? 0 : 0), r.z);
        m4.compose(ps, q, sc); im.setMatrixAt(i, m4);
        if (kind === 'barrier') barrier.push({ r, im, i });
      });
      im.instanceMatrix.needsUpdate = true;
      scene.add(im); rockMeshes.push(im);
    }
    // A glowing warning fence between the barrier buoys.
    if (barrier.length > 1) {
      const a = barrier[0].r, b = barrier[barrier.length - 1].r;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const fence = new T.Mesh(new T.PlaneGeometry(len, 7), new T.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0.22, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
      fence.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
      fence.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      scene.add(fence); S._fence = fence;
    }
  }
  S.setBarrier = function (open) {
    const m4 = new T.Matrix4();
    for (const b of barrier) {
      b.r.off = !!open;
      m4.makeScale(open ? 0.001 : b.r.r * 0.8, open ? 0.001 : b.r.r * 0.8, open ? 0.001 : b.r.r * 0.8);
      m4.setPosition(b.r.x, open ? -50 : 0, b.r.z);
      b.im.setMatrixAt(b.i, m4); b.im.instanceMatrix.needsUpdate = true;
    }
    if (S._fence) S._fence.visible = !open;
  };

  /* A rocket: nose along +x. */
  function buildRocket(color) {
    const col = new T.Color(color);
    const hullCol = col.clone().lerp(new T.Color(0xffffff), 0.55);
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const prof = [[0, 3.1], [0.3, 2.6], [0.58, 1.7], [0.72, 0.6], [0.72, -0.6], [0.6, -1.3], [0.45, -1.55], [0, -1.55]].map(p => new T.Vector2(p[0], p[1]));
    const hull = new T.Mesh(new T.LatheGeometry(prof, 20), metal(hullCol.getHex(), 0.32));
    hull.rotation.z = -Math.PI / 2; body.add(hull);
    const stripe = new T.Mesh(new T.CylinderGeometry(0.735, 0.735, 0.5, 20, 1, true), emiss(col.getHex(), 1.8));
    stripe.rotation.z = Math.PI / 2; stripe.position.x = 0.2; body.add(stripe);
    const glass = new T.Mesh(new T.SphereGeometry(0.5, 16, 10), new T.MeshStandardMaterial({ color: 0x0a1830, metalness: 0.9, roughness: 0.12, emissive: 0x0a2840 }));
    glass.scale.set(1.3, 0.62, 0.72); glass.position.set(1.05, 0.42, 0); body.add(glass);
    const wingShape = new T.Shape(); wingShape.moveTo(0.6, 0); wingShape.lineTo(-1.3, 0); wingShape.lineTo(-1.6, 1.9); wingShape.lineTo(-0.9, 1.9); wingShape.lineTo(0.6, 0);
    const wingGeo = new T.ExtrudeGeometry(wingShape, { depth: 0.12, bevelEnabled: false });
    for (const sgn of [1, -1]) {
      const w = new T.Mesh(wingGeo, metal(col.clone().multiplyScalar(0.75).getHex(), 0.45));
      w.rotation.x = sgn * Math.PI / 2; w.position.set(-0.1, sgn > 0 ? -0.06 : 0.06, sgn * 0.5);
      body.add(w);
      const tip = new T.Mesh(new T.BoxGeometry(0.75, 0.16, 0.14), emiss(col.getHex(), 2.2)); tip.position.set(-1.25, 0, sgn * 2.4); body.add(tip);
    }
    const fin = new T.Mesh(wingGeo, metal(col.clone().multiplyScalar(0.75).getHex(), 0.45)); fin.scale.set(0.7, 0.62, 1); fin.position.set(-0.3, 0.45, -0.06); body.add(fin);
    const noz = new T.Mesh(new T.CylinderGeometry(0.42, 0.62, 0.6, 16, 1, true), metal(0x3a3f48, 0.5)); noz.rotation.z = Math.PI / 2; noz.position.x = -1.85; body.add(noz);
    // Flames: outer coloured cone and a white-hot core.
    const flameMat = new T.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    const flame = new T.Mesh(new T.ConeGeometry(0.5, 3, 14, 1, true), flameMat);
    flame.geometry.translate(0, -1.5, 0); flame.rotation.z = Math.PI / 2; flame.position.x = -2.05; body.add(flame);
    const core = new T.Mesh(new T.ConeGeometry(0.26, 1.6, 10, 1, true), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    core.geometry.translate(0, -0.8, 0); core.rotation.z = Math.PI / 2; core.position.x = -2.05; body.add(core);
    const glow = glowSprite(0xffb060, 6); glow.position.x = -2.4; body.add(glow);
    const retroL = glowSprite(0x9fe9ff, 1.6), retroR = glowSprite(0x9fe9ff, 1.6);
    retroL.position.set(2.0, 0, 0.6); retroR.position.set(2.0, 0, -0.6); body.add(retroL); body.add(retroR);
    const rcsL = glowSprite(0xdff8ff, 1.2), rcsR = glowSprite(0xdff8ff, 1.2);
    rcsL.position.set(1.6, 0, 0.8); rcsR.position.set(1.6, 0, -0.8); body.add(rcsL); body.add(rcsR);
    const shield = new T.Mesh(new T.SphereGeometry(3.6, 24, 16), fresnel(0x7fe9ff, 1.8, 0)); shield.scale.set(1.25, 0.8, 0.9); body.add(shield);
    const navL = glowSprite(color, 2.2); navL.position.set(-1.3, 0.1, 2.5); body.add(navL);
    const navR = glowSprite(color, 2.2); navR.position.set(-1.3, 0.1, -2.5); body.add(navR);
    g.rotation.order = 'YXZ';
    return { g, body, flame, core, glow, flameMat, retroL, retroR, rcsL, rcsR, shield, navL, navR, trail: null, col };
  }
  function buildTrail(color) {
    const N = 60, pos = new Float32Array(N * 2 * 3), colr = new Float32Array(N * 2 * 3), idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(colr, 3)); geo.setIndex(idx);
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
    mesh.frustumCulled = false;
    return { mesh, N, pts: [], acc: 0, col: new T.Color(color) };
  }
  S.makeShips = function (defs) {
    for (const s of ships) { scene.remove(s.g); scene.remove(s.trail.mesh); }
    ships.length = 0;
    for (const d of defs) {
      const r = buildRocket(d.color);
      r.trail = buildTrail(d.color);
      scene.add(r.g); scene.add(r.trail.mesh);
      r.state = { x: 0, z: 0, h: 0 };
      ships.push(r);
    }
  };
  const tierCol = [0xffa040, 0x6fb6ff, 0xffa030, 0xd06bff];
  /* boost: 0 none, -1 boost cell, 1..3 slingshot tier. */
  S.shipState = function (i, st, dt) {
    const s = ships[i]; if (!s) return;
    s.g.visible = st.visible !== false; s.trail.mesh.visible = s.g.visible && st.trail !== false;
    if (!s.g.visible) { s.trail.pts.length = 0; return; }
    const bob = Math.sin((st.t || 0) * 2 + i) * 0.15;
    s.g.position.set(st.x, 0.2 + bob, st.z);
    s.g.rotation.set(st.bank || 0, -st.h, 0);
    const th = st.thrust || 0, bt = st.boost || 0;
    const flick = 0.85 + Math.random() * 0.3;
    const L = (0.25 + th * 1.0 + (bt ? 1.1 : 0)) * flick;
    s.flame.scale.set(1 + (bt ? 0.35 : 0), L, 1 + (bt ? 0.35 : 0));
    s.core.scale.set(1, 0.4 + th * 0.8 + (bt ? 0.7 : 0), 1);
    s.flame.visible = s.core.visible = L > 0.3;
    const fc = bt === -1 ? 0x7ff4ff : tierCol[bt > 0 ? bt : 0];
    s.flameMat.color.setHex(fc); s.glow.material.color.setHex(fc);
    s.glow.scale.setScalar(1.2 + th * 3.6 + (bt ? 5 : 0));
    s.glow.material.opacity = 0.35 + th * 0.5 + (bt ? 0.3 : 0);
    const rt = st.retro || 0;
    s.retroL.material.opacity = s.retroR.material.opacity = rt * (0.7 + Math.random() * 0.3);
    const steer = st.steer || 0;
    s.rcsL.material.opacity = Math.max(0, -steer) * 0.8; s.rcsR.material.opacity = Math.max(0, steer) * 0.8;
    s.shield.material.uniforms.intensity.value = (st.bump || 0) * 1.6 + (st.towing ? 0.25 : 0);
    // Trail.
    const tr = s.trail;
    tr.acc += dt || 0.016;
    if (tr.acc > 0.035) {
      tr.acc = 0;
      tr.pts.unshift({ x: st.x - Math.cos(st.h) * 2.4, z: st.z - Math.sin(st.h) * 2.4, b: bt ? 1 : 0.3 + th * 0.35 });
      if (tr.pts.length > tr.N) tr.pts.pop();
    }
    const pos = tr.mesh.geometry.attributes.position.array, colr = tr.mesh.geometry.attributes.color.array;
    const n = tr.pts.length, c = bt ? new T.Color(fc) : tr.col;
    for (let k = 0; k < tr.N; k++) {
      const p = tr.pts[Math.min(k, n - 1)] || { x: st.x, z: st.z, b: 0 };
      const q = tr.pts[Math.min(k + 1, n - 1)] || p;
      let dx = p.x - q.x, dz = p.z - q.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const f = k / tr.N, w = ((1 - f) * 0.3 + 0.06) * (p.b > 0.9 ? 1.8 : 1);
      const a = k < n ? (1 - f) * (1 - f) * p.b * 0.55 * (i === 0 ? 0.3 : 1) : 0;
      pos[k * 6] = p.x - dz * w; pos[k * 6 + 1] = 0.2; pos[k * 6 + 2] = p.z + dx * w;
      pos[k * 6 + 3] = p.x + dz * w; pos[k * 6 + 4] = 0.2; pos[k * 6 + 5] = p.z - dx * w;
      for (let j = 0; j < 2; j++) { colr[k * 6 + j * 3] = c.r * a; colr[k * 6 + j * 3 + 1] = c.g * a; colr[k * 6 + j * 3 + 2] = c.b * a; }
    }
    tr.mesh.geometry.attributes.position.needsUpdate = true; tr.mesh.geometry.attributes.color.needsUpdate = true;
    s.state = st;
  };
  S.clearTrails = function () { for (const s of ships) s.trail.pts.length = 0; };

  /* ---------- the race lane ---------- */
  function laneMaterial(color, alpha) {
    return new T.ShaderMaterial({
      uniforms: { col: { value: new T.Color(color) }, time: { value: 0 }, alpha: { value: alpha } },
      vertexShader: 'varying vec2 vUv; varying float vFade; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); float d = length(mv.xyz); vFade = (1.0 - smoothstep(380.0, 1100.0, d)) * smoothstep(2.0, 14.0, d); gl_Position = projectionMatrix*mv; }',
      fragmentShader: [
        'uniform vec3 col; uniform float time; uniform float alpha; varying vec2 vUv; varying float vFade;',
        'void main(){ float u = abs(vUv.x);',
        ' float edge = smoothstep(0.88, 0.96, u) * (1.0 - smoothstep(0.985, 1.0, u));',
        ' float v = vUv.y / 16.0 - time * 0.9;',
        ' float ch = fract(v - u * 0.45);',
        ' float c = smoothstep(0.0, 0.06, ch) * (1.0 - smoothstep(0.12, 0.2, ch)) * (1.0 - smoothstep(0.55, 0.8, u));',
        ' float a = edge * 0.9 + c * 0.22 + 0.035;',
        ' gl_FragColor = vec4(col * (0.7 + edge * 0.9), a * alpha * vFade); }',
      ].join('\n'),
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false,
    });
  }
  function ribbon(pts, half, closed, yOff, uScale) {
    const n = pts.length, pos = [], uv = [], idx = [];
    let s = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      let tx = (closed || (i > 0 && i < n - 1)) ? b.x - a.x : (i === 0 ? pts[1].x - pts[0].x : pts[n - 1].x - pts[n - 2].x);
      let tz = (closed || (i > 0 && i < n - 1)) ? b.z - a.z : (i === 0 ? pts[1].z - pts[0].z : pts[n - 1].z - pts[n - 2].z);
      const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      if (i > 0) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      const p = pts[i];
      pos.push(p.x - tz * half, yOff, p.z + tx * half, p.x + tz * half, yOff, p.z - tx * half);
      uv.push(-1, s * (uScale || 1), 1, s * (uScale || 1));
      if (i < n - 1 || closed) { const j = (i + 1) % n; idx.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return g;
  }
  function gateMesh(g, color, finish) {
    const grp = new T.Group();
    grp.position.set(g.x, 0, g.z);
    grp.lookAt(g.x + g.tx, 0, g.z + g.tz);
    const mat = new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending });
    const ring = new T.Mesh(new T.TorusGeometry(g.r, 0.5, 8, 72), mat); grp.add(ring);
    const ring2 = new T.Mesh(new T.TorusGeometry(g.r + 1.6, 0.18, 6, 72), mat); grp.add(ring2);
    const lights = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, sp = glowSprite(color, 4.5);
      sp.position.set(Math.cos(a) * g.r, Math.sin(a) * g.r, 0); grp.add(sp); lights.push(sp);
    }
    if (finish) {
      const band = new T.Mesh(new T.PlaneGeometry(g.r * 2, 3.2), new T.MeshBasicMaterial({ map: tex.checker, side: T.DoubleSide, toneMapped: false }));
      tex.checker.repeat.set(3, 1);
      band.position.y = g.r + 2.5; grp.add(band);
      for (const sx of [-1, 1]) { const post = new T.Mesh(new T.BoxGeometry(1.2, g.r + 4, 1.2), metal(0xd0d6de)); post.position.set(sx * (g.r + 0.6), 2, 0); grp.add(post); }
    }
    return { grp, mat, ring, lights, g, color: new T.Color(color) };
  }
  S.setTrack = function (tr, opt) {
    opt = opt || {};
    while (trackGroup.children.length) trackGroup.remove(trackGroup.children[0]);
    gates = []; cells = []; lineMesh = null;
    if (!tr) return;
    const color = tr.def.color;
    const pts = [];
    for (let i = 0; i < tr.n; i += 2) pts.push({ x: tr.x[i], z: tr.z[i] });
    laneMat = laneMaterial(color, 1);
    const lane = new T.Mesh(ribbon(pts, tr.half, true, 0.05), laneMat);
    lane.frustumCulled = false; trackGroup.add(lane);
    for (const sc of tr.shortcuts) {
      const m = laneMaterial(sc.gated ? '#ff7ad9' : '#ff7ad9', sc.gated && !opt.corridorOpen ? 0.25 : 0.55);
      const r = new T.Mesh(ribbon(sc.pts, sc.w + 1, false, 0.06), m);
      r.frustumCulled = false; r.visible = !!opt.showShortcuts || !sc.gated || !!opt.corridorOpen; trackGroup.add(r);
      sc._mesh = r; sc._mat = m;
    }
    if (opt.racingLine) {
      const lp = [];
      for (let i = 0; i < tr.n; i += 2) { const k = tr.k[i], off = Math.sign(k) * Math.min(tr.half - 4, Math.abs(k) * 1400); lp.push({ x: tr.x[i] - tr.tz[i] * off, z: tr.z[i] + tr.tx[i] * off }); }
      lineMesh = new T.Mesh(ribbon(lp, 0.7, true, 0.08), new T.MeshBasicMaterial({ color: 0x7dffb2, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
      lineMesh.frustumCulled = false; trackGroup.add(lineMesh);
    }
    tr.gates.forEach((g, i) => { const m = gateMesh(g, i === 0 ? 0xffffff : color, i === 0); trackGroup.add(m.grp); gates.push(m); });
    for (const c of tr.cells) {
      const grp = new T.Group(); grp.position.set(c.x, 1.2, c.z);
      const gem = new T.Mesh(new T.OctahedronGeometry(1.5, 0), new T.MeshStandardMaterial({ color: 0x664400, emissive: 0xffc23d, emissiveIntensity: 1.6, metalness: 0.3, roughness: 0.3 }));
      grp.add(gem); const gl = glowSprite(0xffc23d, 9); grp.add(gl);
      trackGroup.add(grp); cells.push({ grp, gem });
    }
  };
  S.shortcutVisible = function (tr, id, v, open) { for (const sc of tr.shortcuts) if (sc.id === id && sc._mesh) { sc._mesh.visible = v; sc._mat.uniforms.alpha.value = open ? 0.55 : 0.25; } };
  S.setGate = function (next, finalLap) {
    gates.forEach((m, i) => {
      const d = (i - next + gates.length) % gates.length;
      const on = d === 0, soon = d === 1;
      m.state = on ? 2 : soon ? 1 : 0;
      const c = (i === 0 && finalLap && on) ? new T.Color(0xffd166) : m.color;
      m.mat.color.copy(c);
      m.mat.opacity = on ? 1 : soon ? 0.55 : 0.18;
      m.lights.forEach(l => { l.visible = on || soon; l.material.color.copy(c); });
    });
  };
  S.cellShow = (i, v) => { if (cells[i]) cells[i].grp.visible = v; };

  /* ---------- trial props ---------- */
  function flatRing(r, color) {
    const grp = new T.Group();
    const ring = new T.Mesh(new T.RingGeometry(r - 0.9, r, 64), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    const fill = new T.Mesh(new T.CircleGeometry(r - 0.9, 48), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    ring.rotation.x = fill.rotation.x = -Math.PI / 2;
    grp.add(ring); grp.add(fill);
    const pillar = glowSprite(color, 10); pillar.position.y = 6; grp.add(pillar);
    return { grp, ring, fill, pillar };
  }
  function rigModel() {
    const g = new T.Group();
    const deck = new T.Mesh(new T.CylinderGeometry(12, 12, 3, 8), metal(0x9aa6b5, 0.6)); g.add(deck);
    const tower = new T.Mesh(new T.BoxGeometry(5, 18, 5), metal(0xc9d3df)); tower.position.y = 9; g.add(tower);
    const arm = new T.Mesh(new T.BoxGeometry(26, 1.6, 1.6), metal(0xffb35e, 0.5)); arm.position.set(6, 17, 0); g.add(arm);
    for (let i = 0; i < 8; i++) { const l = new T.Mesh(new T.BoxGeometry(1.2, 1.2, 1.2), emiss(i % 2 ? 0x9fd3ff : 0xffd166, 2)); const a = (i / 8) * Math.PI * 2; l.position.set(Math.cos(a) * 12.4, 1.6, Math.sin(a) * 12.4); g.add(l); }
    const b = glowSprite(0x9fd3ff, 16); b.position.y = 20; g.add(b);
    return g;
  }
  function haulerModel() {
    const g = new T.Group();
    const box = new T.Mesh(new T.BoxGeometry(9, 4.5, 5), metal(0xffa34d, 0.55)); g.add(box);
    const ice = new T.Mesh(new T.IcosahedronGeometry(3.4, 0), new T.MeshStandardMaterial({ color: 0xdcecff, roughness: 0.3, flatShading: true, emissive: 0x16283a })); ice.position.set(-1, 3.2, 0); g.add(ice);
    const cab = new T.Mesh(new T.BoxGeometry(3, 3, 4), metal(0xd0d6de)); cab.position.x = 5.6; g.add(cab);
    const l = glowSprite(0xffa34d, 7); l.position.set(-5, 0, 0); g.add(l);
    return g;
  }
  S.setTrial = function (def) {
    while (trialGroup.children.length) trialGroup.remove(trialGroup.children[0]);
    trial.rings = []; trial.beacons = []; trial.hauler = null; trial.rig = null; trial.target = null;
    if (!def) return;
    if (def.rings) def.rings.forEach(r => { const m = flatRing(def.ringR, 0x5ef0ff); m.grp.position.set(r.x, 0.1, r.z); trialGroup.add(m.grp); trial.rings.push(m); });
    if (def.beacon) {
      const g = gateMesh({ x: def.beacon.x, z: def.beacon.z, tx: 0, tz: 1, r: def.beacon.r }, 0xffd166, false);
      trialGroup.add(g.grp); trial.target = g;
      const pillar = glowSprite(0xffd166, 60); pillar.position.set(def.beacon.x, 20, def.beacon.z); trialGroup.add(pillar);
    }
    if (def.rig) { trial.rig = rigModel(); trial.rig.position.set(def.rig.x, 0, def.rig.z); trialGroup.add(trial.rig); }
    if (def.hauler) { trial.hauler = haulerModel(); trial.hauler.position.set(def.hauler.x, 0, def.hauler.z); trialGroup.add(trial.hauler); }
    if (def.beacons) def.beacons.forEach(b => { const m = flatRing(10, 0xc59bff); m.grp.position.set(b.x, 0.1, b.z); trialGroup.add(m.grp); trial.beacons.push(m); });
  };
  /* states: {rings: [0 idle | 1 active | 2 done], beacons: [0|1], hauler: {x,z,h}|null, showBeacons, showHauler} */
  S.trialState = function (st) {
    trial.rings.forEach((m, i) => {
      const s = st.rings ? st.rings[i] : 0;
      const c = s === 2 ? 0x7dffb2 : s === 1 ? 0x5ef0ff : 0x3a5a70;
      m.ring.material.color.setHex(c); m.fill.material.color.setHex(c); m.pillar.material.color.setHex(c);
      m.fill.material.opacity = s === 1 ? 0.12 + (st.hold || 0) * 0.4 : 0.06;
      m.pillar.visible = s !== 0;
    });
    trial.beacons.forEach((m, i) => {
      m.grp.visible = !!st.showBeacons;
      const lit = st.beacons && st.beacons[i];
      const c = lit ? 0x7dffb2 : 0xc59bff;
      m.ring.material.color.setHex(c); m.fill.material.color.setHex(c); m.pillar.material.color.setHex(c);
    });
    if (trial.hauler) {
      trial.hauler.visible = st.showHauler !== false;
      if (st.hauler) { trial.hauler.position.set(st.hauler.x, 0, st.hauler.z); trial.hauler.rotation.y = -st.hauler.h; }
    }
  };

  /* ---------- effects ---------- */
  function makePoints(max, size) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(max * 3), 3));
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(max * 3), 3));
    g.setDrawRange(0, 0);
    const obj = new T.Points(g, new T.PointsMaterial({ size, vertexColors: true, map: tex.dot, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    obj.frustumCulled = false;
    return { g, obj, max };
  }
  S.setPrediction = function (arr, hit) {
    if (!arr || !arr.length) { pred.g.setDrawRange(0, 0); return; }
    const p = pred.g.attributes.position.array, c = pred.g.attributes.color.array;
    const n = Math.min(pred.max, Math.floor(arr.length / 2 / 3));
    for (let i = 0; i < n; i++) {
      const k = i * 3 * 2;
      p[i * 3] = arr[k]; p[i * 3 + 1] = 0.6; p[i * 3 + 2] = arr[k + 1];
      const f = 1 - i / n;
      if (hit) { c[i * 3] = 1 * f; c[i * 3 + 1] = 0.35 * f; c[i * 3 + 2] = 0.3 * f; }
      else { c[i * 3] = 0.4 * f; c[i * 3 + 1] = 0.95 * f; c[i * 3 + 2] = 1 * f; }
    }
    pred.g.attributes.position.needsUpdate = true; pred.g.attributes.color.needsUpdate = true;
    pred.g.setDrawRange(0, n);
  };
  S.setTether = function (ax, az, bx, bz) {
    if (ax === null || ax === undefined) { tether.visible = false; return; }
    const p = tether.geometry.attributes.position;
    p.setXYZ(0, ax, 0.3, az); p.setXYZ(1, bx, 0.3, bz); p.needsUpdate = true;
    tether.geometry.computeBoundingSphere();
    tether.visible = true;
  };
  function buildDust() {
    const N = 520, pos = new Float32Array(N * 6), col = new Float32Array(N * 6), seeds = [];
    const R = P.rng(77);
    for (let i = 0; i < N; i++) seeds.push({ x: (R() - 0.5) * 220, y: (R() - 0.5) * 70, z: (R() - 0.5) * 220, b: 0.3 + R() * 0.7 });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    const obj = new T.LineSegments(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    obj.frustumCulled = false;
    return { obj, g, seeds, N, vx: 0, vz: 0 };
  }
  function updateDust() {
    const p = dust.g.attributes.position.array, c = dust.g.attributes.color.array;
    const cx = cam.pos.x, cy = cam.pos.y, cz = cam.pos.z, B = 110, BY = 35;
    const sp = Math.hypot(dust.vx, dust.vz), k = Math.min(0.09, 0.012 + sp * 0.0006);
    const bright = Math.min(1, sp / 70) * 0.55 * (1 - cam.mapK);
    for (let i = 0; i < dust.N; i++) {
      const s = dust.seeds[i];
      let x = s.x - cx, y = s.y - cy, z = s.z - cz;
      x = ((x + B) % (2 * B) + 2 * B) % (2 * B) - B; y = ((y + BY) % (2 * BY) + 2 * BY) % (2 * BY) - BY; z = ((z + B) % (2 * B) + 2 * B) % (2 * B) - B;
      const wx = cx + x, wy = cy + y, wz = cz + z;
      p[i * 6] = wx; p[i * 6 + 1] = wy; p[i * 6 + 2] = wz;
      p[i * 6 + 3] = wx - dust.vx * k; p[i * 6 + 4] = wy; p[i * 6 + 5] = wz - dust.vz * k;
      const b = s.b * bright;
      c[i * 6] = c[i * 6 + 3] = 0.8 * b; c[i * 6 + 1] = c[i * 6 + 4] = 0.9 * b; c[i * 6 + 2] = c[i * 6 + 5] = 1 * b;
      c[i * 6 + 3] *= 0.1; c[i * 6 + 4] *= 0.1; c[i * 6 + 5] *= 0.1;
    }
    dust.g.attributes.position.needsUpdate = true; dust.g.attributes.color.needsUpdate = true;
  }

  /* ---------- cameras ---------- */
  S.snapCamera = () => { cam.snap = true; };
  S.shake = a => { cam.shake = Math.max(cam.shake, a); };
  /* Chase cam behind ship i. o: {speed, vx, vz, boost, map, reduce, dist} */
  S.camChase = function (i, dt, o) {
    const s = ships[i]; if (!s) return;
    const st = s.state;
    const velYaw = o.speed > 8 ? Math.atan2(o.vz, o.vx) : st.h;
    const want = st.h + P.wrapA(velYaw - st.h) * 0.25;
    if (cam.snap) cam.yaw = want; else cam.yaw += P.wrapA(want - cam.yaw) * Math.min(1, dt * 4.5);
    cam.mapK += ((o.map ? 1 : 0) - cam.mapK) * Math.min(1, dt * 5);
    const fx = Math.cos(cam.yaw), fz = Math.sin(cam.yaw);
    const dist = (o.dist || 13) + o.speed * 0.045, hgt = 4.6 + o.speed * 0.012;
    const mk = cam.mapK;
    const chase = cam.tmpA.set(st.x - fx * dist, hgt, st.z - fz * dist);
    const top = cam.tmpB.set(st.x + fx * 60 - fz * 0.01, 640, st.z + fz * 60 + 0.01);
    const desired = chase.lerp(top, mk * mk * (3 - 2 * mk));
    if (cam.snap) cam.pos.copy(desired); else cam.pos.lerp(desired, Math.min(1, dt * (8 + mk * 4)));
    const lx = st.x + fx * (12 * (1 - mk) + 60 * mk), lz = st.z + fz * (12 * (1 - mk) + 60 * mk);
    cam.look.set(lx, 1.5 * (1 - mk), lz);
    const fov = 62 + Math.min(o.speed, 120) * 0.1 + (o.boost ? 7 : 0);
    cam.fov += (fov * (1 - mk) + 55 * mk - cam.fov) * Math.min(1, dt * 3);
    cam.snap = false;
    dust.vx = o.vx; dust.vz = o.vz;
    applyCam(dt, o.reduce);
  };
  /* Cinematic orbit around a point. */
  S.camOrbit = function (o, dt) {
    const x = o.x + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist, y = (o.y || 0) + Math.sin(o.pitch) * o.dist, z = o.z + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist;
    const desired = cam.tmpA.set(x, y, z);
    if (cam.snap || o.snap) cam.pos.copy(desired); else cam.pos.lerp(desired, Math.min(1, dt * (o.ease || 2.5)));
    const look = cam.tmpB.set(o.x, o.lookY || 0, o.z);
    if (cam.snap || o.snap) cam.look.copy(look); else cam.look.lerp(look, Math.min(1, dt * (o.ease || 2.5)));
    cam.fov += ((o.fov || 50) - cam.fov) * Math.min(1, dt * 2);
    cam.snap = false; cam.mapK = 0;
    dust.vx = o.vx || 0; dust.vz = o.vz || 0;
    applyCam(dt, true);
  };
  function applyCam(dt, reduce) {
    camera.position.copy(cam.pos);
    if (cam.shake > 0.001 && !reduce) {
      camera.position.x += (Math.random() - 0.5) * cam.shake; camera.position.y += (Math.random() - 0.5) * cam.shake; camera.position.z += (Math.random() - 0.5) * cam.shake;
    }
    cam.shake *= Math.exp(-dt * 7);
    camera.lookAt(cam.look);
    if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
  }

  /* ---------- per frame ---------- */
  let clock = 0;
  S.frame = function (dt, o) {
    o = o || {};
    clock += dt;
    if (laneMat) laneMat.uniforms.time.value = clock;
    for (const id in skim) { const u = skim[id].uniforms; u.time.value = clock; u.hot.value += ((o.skim === id ? 1 : 0) - u.hot.value) * Math.min(1, dt * 6); }
    for (const id in bodiesObj) bodiesObj[id].mesh.rotation.y += dt * (id === 'kessa' ? 0.004 : 0.01);
    if (S._station) { S._station.spin.rotation.y += dt * 0.25; S._station.beacon.material.opacity = 0.5 + 0.5 * Math.sin(clock * 3); S._station.banner.lookAt(camera.position.x, S._station.g.position.y + 34, camera.position.z); }
    gates.forEach(m => { if (m.state === 2) { const k = 1 + Math.sin(clock * 6) * 0.04; m.ring.scale.set(k, k, 1); } else m.ring.scale.set(1, 1, 1); });
    cells.forEach((c, i) => { c.gem.rotation.y += dt * 2.2; c.gem.rotation.x = Math.sin(clock + i) * 0.4; c.grp.position.y = 1.2 + Math.sin(clock * 2 + i) * 0.4; });
    trial.rings.forEach((m, i) => { m.pillar.scale.set(10, 10 + Math.sin(clock * 3 + i) * 2, 1); });
    if (trial.rig) trial.rig.rotation.y += dt * 0.1;
    if (trial.target) { const k = 1 + Math.sin(clock * 4) * 0.05; trial.target.ring.scale.set(k, k, 1); }
    updateDust();
    renderer.render(scene, camera);
  };
  const _v = { x: 0, y: 0, on: false };
  S.project = function (x, y, z) {
    const v = cam.tmpA.set(x, y, z).project(camera);
    _v.x = (v.x * 0.5 + 0.5) * W; _v.y = (-v.y * 0.5 + 0.5) * H; _v.on = v.z < 1 && v.z > -1;
    // behind the camera?
    const dx = x - camera.position.x, dy = y - camera.position.y, dz = z - camera.position.z;
    const f = camera.getWorldDirection(cam.tmpB);
    _v.front = dx * f.x + dy * f.y + dz * f.z > 0;
    return _v;
  };
  S.camYaw = () => cam.yaw;
  S.warmup = function () { renderer.compile(scene, camera); };
  S.bodyMesh = id => bodiesObj[id];
  return (SG.Scene = S);
})();
