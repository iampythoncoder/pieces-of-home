/* PIECES OF HOME — the 3D scene (three.js r128).
 * Every texture is painted in code and every model is built from simple
 * shapes, so there are no image or model files to license.
 * Physics (x, z) maps onto the 3D plane (x, 0, z). */
(function () {
  'use strict';
  const SG = window.SG = window.SG || {};
  const P = SG.Physics;
  const S = {};
  let T, renderer, scene, camera, Wd, W = 1, H = 1;
  const canv = {}, tex = {};
  let dust, pred, pred2, tether, sunDir, sunLight, flareGlow, earth = null, moonMesh, ark, loom, coreMat, atmMat, airMat;
  let ship = null, flightGroup = null, boardGroup = null, beamPool = [], laneMesh = null, cursor = null, boardLight = null, PR = null, deckObj = null;
  const frameHooks = [];
  const ents = new Map();
  const cam = { pos: null, look: null, fov: 55, shake: 0, snap: true, tmpA: null, tmpB: null, zoom: 0, vy: 0 };
  let clock = 0, cinema = null, sunFar = null;
  S.CELL = 12;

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

  /* Earth: oceans, continents, deserts, forests and ice caps. */
  function earthCanvas() {
    // The real continents (js/earthmap.js), shared with the puzzles and the loading screen.
    if (window.SG && SG.EarthMap) return SG.EarthMap.paint(2048, 1024);
    const TW = 1024, TH = 512, c = mk(TW, TH), g = c.getContext('2d'), img = g.createImageData(TW, TH), d = img.data;
    for (let y = 0; y < TH; y++) {
      const lat = Math.abs(y / TH - 0.5) * 2;
      for (let x = 0; x < TW; x++) {
        const nx = (x / TW) * 6, ny = (y / TH) * 3;
        const n = fbm(nx, ny, 6, 6, 3) + (fbm(nx * 2, ny * 2, 12, 3, 8) - 0.5) * 0.18;
        const land = n > 0.52, k = (y * TW + x) * 4;
        let r, gg, b;
        if (lat > 0.86 || (lat > 0.78 && n > 0.47)) { r = 236; gg = 242; b = 248; }
        else if (land) {
          const h = (n - 0.52) * 6, dry = fbm(nx * 1.5 + 9, ny * 1.5, 9, 3, 21);
          const desert = lat > 0.18 && lat < 0.5 && dry > 0.52;
          if (desert) { r = 196 + h * 20; gg = 168 + h * 10; b = 112; }
          else { r = 52 + h * 50 + lat * 40; gg = 112 + h * 30 - lat * 10; b = 52 + lat * 30; }
          if (h > 0.55) { r = 128; gg = 116; b = 100; }
        } else {
          const depth = Math.min(1, (0.52 - n) * 7);
          r = 22 + (1 - depth) * 40; gg = 70 + (1 - depth) * 70; b = 132 + (1 - depth) * 60;
        }
        d[k] = r; d[k + 1] = gg; d[k + 2] = b; d[k + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  function moonCanvas(kind, seed) {
    const TW = 512, TH = 256, c = mk(TW, TH), g = c.getContext('2d'), img = g.createImageData(TW, TH), d = img.data;
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
      const n = fbm((x / TW) * 8, (y / TH) * 4, 8, 5, seed), k = (y * TW + x) * 4;
      if (kind === 'grey') { const v = 70 + n * 120 + (fbm((x / TW) * 3, (y / TH) * 1.5, 3, 3, seed + 4) > 0.55 ? -35 : 0); d[k] = v; d[k + 1] = v * 0.98; d[k + 2] = v * 0.95; }
      else if (kind === 'lava') { const v = Math.pow(n, 1.5); d[k] = 255 * Math.min(1, v * 2.6); d[k + 1] = 255 * Math.min(1, v * 1.15); d[k + 2] = 70 * v; }
      else { const v = 60 + n * 110; d[k] = v * 1.1; d[k + 1] = v * 0.9; d[k + 2] = v * 0.78; }
      d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    if (kind !== 'lava') {
      const R = P.rng(seed * 13);
      for (let i = 0; i < 70; i++) {
        const x = R() * TW, y = TH * 0.1 + R() * TH * 0.8, r = 2 + Math.pow(R(), 3) * 18;
        const gr = g.createRadialGradient(x - r * 0.2, y - r * 0.2, 0, x, y, r);
        gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.12)'); gr.addColorStop(0.92, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
    }
    return c;
  }
  /* The Moon: hundreds of craters stamped into a height map, dark lava seas in the low ground,
   * bright rays round the young craters. Gives a colour map and a matching normal map. */
  function* moonSteps(w, h) {
    const N3 = (SG.EarthMap && SG.EarthMap.noise3) || (() => 0.5), F3 = (SG.EarthMap && SG.EarthMap.fbm3) || (() => 0.5), R = P.rng(1969);
    const H = new Float32Array(w * h), A = new Float32Array(w * h), cx = new Float32Array(w), sx = new Float32Array(w), PI = Math.PI;
    const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let x = 0; x < w; x++) { const a = (x + 0.5) / w * PI * 2; cx[x] = Math.cos(a); sx[x] = Math.sin(a); }
    for (let y = 0; y < h; y++) {
      const la = PI / 2 - (y + 0.5) / h * PI, cl = Math.cos(la), Y = Math.sin(la);
      for (let x = 0; x < w; x++) {
        const X = cl * cx[x], Z = cl * sx[x], n = F3(X * 2.4 + 11, Y * 2.4 + 5, Z * 2.4 + 2, 5, 0.55), sea = sm(0.50, 0.60, F3(X * 1.15 + 3, Y * 1.15 + 9, Z * 1.15 + 6, 4, 0.5)), i = y * w + x;
        H[i] = (n - 0.5) * 0.05 * (1 - sea * 0.8) - sea * 0.012; A[i] = 0.60 + (n - 0.5) * 0.34 - sea * 0.33;
      }
      if ((y & 15) === 15) yield;
    }
    for (let k = 0; k < 1100; k++) {
      const Y = R() * 2 - 1, a0 = R() * PI * 2, cl0 = Math.sqrt(1 - Y * Y), r = k < 14 ? 0.10 + R() * 0.12 : 0.008 + Math.pow(R(), 3.2) * 0.085, young = k > 1060 || (k < 14 && k % 4 === 0), far = young ? r * 7 : r * 1.9, la0 = Math.asin(Y), dep = Math.min(0.018, r * 0.20) * (0.6 + R() * 0.5), ph = R() * 9;
      const y0 = Math.max(0, Math.floor((PI / 2 - la0 - far) / PI * h)), y1 = Math.min(h - 1, Math.ceil((PI / 2 - la0 + far) / PI * h)), X0 = cl0 * Math.cos(a0), Z0 = cl0 * Math.sin(a0);
      for (let y = y0; y <= y1; y++) {
        const la = PI / 2 - (y + 0.5) / h * PI, cl = Math.cos(la), Yy = Math.sin(la), span = Math.min(PI, far / Math.max(0.02, cl) * 1.1), xc = a0 / (PI * 2) * w, hw = Math.min(w >> 1, Math.ceil(span / (PI * 2) * w));
        for (let dx = -hw; dx < hw; dx++) {
          const x = ((Math.floor(xc) + dx) % w + w) % w, X = cl * cx[x], Z = cl * sx[x], q = Math.hypot(X - X0, Yy - Y, Z - Z0) / r; if (q > far / r) continue;
          const i = y * w + x;
          if (q < 1) { H[i] -= dep * (1 - Math.pow(q, 4)) - (r > 0.06 ? dep * 0.55 * Math.exp(-q * q * 40) : 0); A[i] -= 0.05 * (1 - q); }
          if (q < 1.9) H[i] += dep * 0.42 * Math.exp(-Math.pow((q - 1.02) / 0.20, 2));
          if (q > 0.8) { const ang = Math.atan2(Yy - Y, (X - X0) * -Math.sin(a0) + (Z - Z0) * Math.cos(a0)), f = Math.max(0, 1 - (q * r) / far); A[i] += young ? f * f * (0.10 + 0.30 * Math.pow(N3(Math.cos(ang) * 5 + ph, Math.sin(ang) * 5, ph), 3) * 2.2) : 0.035 * Math.exp(-Math.pow((q - 1.05) / 0.2, 2)); }
        }
      }
      if ((k & 7) === 7) yield;
    }
    const c = mk(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, nc = mk(w, h), ng = nc.getContext('2d'), ni = ng.createImageData(w, h), nd = ni.data;
    for (let y = 0; y < h; y++) {
      const cl = Math.max(0.08, Math.cos(PI / 2 - (y + 0.5) / h * PI)), up = y ? -w : 0, dn = y < h - 1 ? w : 0;
      for (let x = 0; x < w; x++) {
        const i = y * w + x, k = i * 4, l = x ? i - 1 : i + w - 1, r = x < w - 1 ? i + 1 : i - w + 1;
        const gx = (H[r] - H[l]) * w / (4 * PI * cl), gy = (H[i + up] - H[i + dn]) * h / (2 * PI), len = Math.hypot(gx, gy, 1);
        nd[k] = 128 - gx / len * 127; nd[k + 1] = 128 - gy / len * 127; nd[k + 2] = 128 + 127 / len; nd[k + 3] = 255;
        const v = Math.max(0.12, Math.min(0.98, A[i] + (hash(x, y, 3) - 0.5) * 0.03)) * 185; d[k] = v; d[k + 1] = v * 0.975; d[k + 2] = v * 0.94; d[k + 3] = 255;
      }
      if ((y & 31) === 31) yield;
    }
    g.putImageData(im, 0, 0); ng.putImageData(ni, 0, 0);
    return { c, n: nc, H, w, h };
  }
  function radial(stops) {
    const c = mk(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach(s => gr.addColorStop(s[0], s[1])); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return c;
  }
  function gridCanvas() {
    const c = mk(128, 128), g = c.getContext('2d');
    g.fillStyle = 'rgba(8,20,34,0.0)'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(94,240,255,0.55)'; g.lineWidth = 2; g.strokeRect(1, 1, 126, 126);
    g.fillStyle = 'rgba(94,240,255,0.9)'; [[0, 0], [128, 0], [0, 128], [128, 128]].forEach(p => { g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.fill(); });
    return c;
  }
  /* Rock layers for the broken edges, as seen from the side: soil at the top, sediment
   * bands, dark basalt, then glowing mantle at the bottom. c = colour, e = glow.
   * The noise wraps around in x, so the texture tiles along a crack with no seam. */
  function strataCanvases() {
    const w = 1024, h = 256, c = mk(w, h), g = c.getContext('2d'), e = mk(w, h), ge = e.getContext('2d');
    const ci = g.createImageData(w, h), ei = ge.createImageData(w, h), d = ci.data, de = ei.data;
    const N3 = (SG.EarthMap && SG.EarthMap.noise3) || (() => 0.5);
    const bands = [[0, 46, 38, 26], [0.05, 84, 66, 44], [0.13, 138, 114, 84], [0.22, 104, 90, 72], [0.3, 158, 138, 104], [0.4, 110, 100, 86], [0.5, 84, 78, 72], [0.6, 64, 58, 56], [0.7, 50, 42, 40], [0.79, 64, 34, 22], [0.87, 120, 42, 12], [1, 70, 18, 4]];
    const cosA = new Float32Array(w), sinA = new Float32Array(w);
    for (let x = 0; x < w; x++) { const a = x / w * Math.PI * 2; cosA[x] = Math.cos(a) * 2.5; sinA[x] = Math.sin(a) * 2.5; }
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const nx = cosA[x], nz = sinA[x];
        const vv = v + (N3(nx + 1.3, v * 5, nz + 2.1) - 0.5) * 0.09;
        let k = 0; while (k < bands.length - 2 && vv >= bands[k + 1][0]) k++;
        const A = bands[k], B = bands[k + 1], f = Math.max(0, Math.min(1, (vv - B[0]) / 0.018 + 1));
        const grain = 0.82 + 0.36 * N3(nx * 14 + 5, v * 70, nz * 14 + 3);
        const i = (y * w + x) * 4;
        d[i] = (A[1] + (B[1] - A[1]) * f) * grain; d[i + 1] = (A[2] + (B[2] - A[2]) * f) * grain; d[i + 2] = (A[3] + (B[3] - A[3]) * f) * grain; d[i + 3] = 255;
        // Glow: the mantle at the bottom, and thin hot veins reaching up into the rock.
        const n = N3(nx * 4 + 7, v * 12, nz * 4 + 1), vein = Math.pow(Math.max(0, 1 - Math.abs(2 * n - 1) * 9), 2) * Math.max(0, Math.min(1, (v - 0.45) / 0.35));
        const hot = Math.max(0, Math.min(1, (v - 0.8) / 0.2)) * (0.65 + 0.35 * N3(nx * 6, v * 20 + 4, nz * 6)), gl = Math.min(1, hot + vein * 0.8);
        de[i] = 255 * gl; de[i + 1] = (70 + 120 * gl * gl) * gl; de[i + 2] = 18 * gl; de[i + 3] = 255;
      }
    }
    g.putImageData(ci, 0, 0); ge.putImageData(ei, 0, 0);
    return { c, e };
  }
  /* Paint every texture. Async: the heavy painters run a few milliseconds at a time,
   * so the loading film keeps its frame rate. */
  S.makeCanvases = async function (onProgress) {
    const slice = async it => {
      let r, t0 = performance.now();
      while (!(r = it.next()).done) if (performance.now() - t0 > 12) { await new Promise(res => setTimeout(res, 0)); t0 = performance.now(); }
      return r.value;
    };
    const E = SG.EarthMap, prog = k => { if (onProgress) onProgress(k); };
    canv.earth = E && E.paintSteps ? await slice(E.paintSteps(2048, 1024, { extras: true })) : earthCanvas();
    prog(0.55);
    canv.cloud = E && E.cloudSteps ? await slice(E.cloudSteps(2048, 1024)) : null;
    prog(0.75);
    { const m = await slice(moonSteps(1536, 768)); canv.moon = m.c; canv.moonN = m.n; canv.moonH = m; }
    canv.rock = moonCanvas('rock', 4); canv.lava = moonCanvas('lava', 12);
    await new Promise(res => setTimeout(res, 0));
    const st = strataCanvases(); canv.strata = st.c; canv.strataGlow = st.e;
    canv.glow = radial([[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,255,255,0.55)'], [0.5, 'rgba(255,255,255,0.12)'], [1, 'rgba(255,255,255,0)']]);
    canv.dot = radial([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.9)'], [0.6, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,255,255,0)']]);
    canv.grid = gridCanvas();
    prog(1);
  };

  /* ---------- setup ---------- */
  S.init = function (canvas, world) {
    T = window.THREE; Wd = world;
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(55, 1, 0.5, 14000);
    cam.pos = new T.Vector3(500, 400, 700); cam.look = new T.Vector3(0, 0, 0);
    cam.tmpA = new T.Vector3(); cam.tmpB = new T.Vector3();
    const t = (c, srgb) => { const x = new T.CanvasTexture(c); if (srgb) x.encoding = T.sRGBEncoding; x.anisotropy = 4; return x; };
    tex.earth = t(canv.earth, true); tex.earth.wrapS = T.RepeatWrapping;
    tex.moon = t(canv.moon, true); tex.rock = t(canv.rock, true); tex.lava = t(canv.lava, true); tex.lava.wrapS = tex.lava.wrapT = T.RepeatWrapping;
    tex.glow = t(canv.glow); tex.dot = t(canv.dot); tex.grid = t(canv.grid);
    if (canv.earth.relief) { tex.relief = t(canv.earth.relief); tex.relief.wrapS = T.RepeatWrapping; tex.rough = t(canv.earth.rough); tex.rough.wrapS = T.RepeatWrapping; }
    if (canv.cloud) { tex.cloud = t(canv.cloud); tex.cloud.wrapS = T.RepeatWrapping; }
    tex.strata = t(canv.strata, true); tex.strata.wrapS = T.RepeatWrapping; tex.strataGlow = t(canv.strataGlow, true); tex.strataGlow.wrapS = T.RepeatWrapping;

    sunDir = new T.Vector3(0.55, 0.45, -0.7).normalize(); sunFar = sunDir.clone().multiplyScalar(7000); cinema = SG.Cinema ? SG.Cinema.make(T, renderer) : null;
    sunLight = new T.DirectionalLight(0xfff0dc, 2.0); sunLight.position.copy(sunDir.clone().multiplyScalar(1000)); scene.add(sunLight);
    scene.add(new T.HemisphereLight(0x5070a0, 0x120c16, 0.5));
    const sunSprite = glowSprite(0xfff1d6, 1600); sunSprite.position.copy(sunDir.clone().multiplyScalar(7000)); scene.add(sunSprite);
    const sunCore = glowSprite(0xffffff, 340); sunCore.position.copy(sunSprite.position); scene.add(sunCore);
    // Long soft rays, like light in a camera lens.
    const ray = mk(512, 512); { const g = ray.getContext('2d'); g.translate(256, 256); for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 6 + 0.12); const L = i % 3 === 0 ? 250 : 150, q = g.createLinearGradient(-L, 0, L, 0); q.addColorStop(0, 'rgba(255,240,215,0)'); q.addColorStop(0.5, 'rgba(255,248,235,0.85)'); q.addColorStop(1, 'rgba(255,240,215,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -5, L, 0); g.quadraticCurveTo(0, 5, -L, 0); g.fill(); g.restore(); } }
    const rays = new T.Sprite(new T.SpriteMaterial({ map: t(ray), blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })); rays.scale.set(2600, 2600, 1); rays.position.copy(sunSprite.position); scene.add(rays);

    // Detailed props (js/props.js): rock and hardware materials, board decks, machines.
    PR = SG.Props ? SG.Props.make(T, { renderer, sunDir, mk, hash, fbm, rng: P.rng, cell: S.CELL, glowSprite, flatRing, rockGeometry, smoothNormals, fresnel, canv }) : null;
    fxg = SG.GpuFx ? SG.GpuFx.make(T, { renderer, scene, camera, sunDir }) : null;
    scene.add(buildSky()); scene.add(buildStars());
    buildEarth(); buildMoon(); buildArk(); buildBelt();
    dust = buildDust(); scene.add(dust.obj);
    pred = makePoints(400, 2.4); scene.add(pred.obj);
    pred2 = makePoints(1600, 3.0); scene.add(pred2.obj);
    tether = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(1, 0, 0)]), new T.LineBasicMaterial({ color: 0x5ef0ff, transparent: true, opacity: 0.9, toneMapped: false }));
    tether.visible = false; scene.add(tether);
    // The tug: the Mender model from ship.js, or the simple rocket if that file is missing.
    if (SG.ShipModel) { ship = SG.ShipModel.build(T, { color: 0x5ef0ff }); ship.g.rotation.order = 'YXZ'; ship.marker = glowSprite(0x5ef0ff, 7); ship.marker.position.y = 1.4; ship.g.add(ship.marker); }
    else ship = buildRocket(0x5ef0ff);
    ship.trail = buildTrail(0x5ef0ff); scene.add(ship.g); scene.add(ship.trail.mesh); ship.g.visible = false;
    flightGroup = new T.Group(); scene.add(flightGroup);
    boardGroup = new T.Group(); scene.add(boardGroup);
    // A soft key light for puzzle boards, from the camera side. Always present (adding lights later would recompile every material).
    boardLight = new T.DirectionalLight(0xdfe9ff, 0); boardLight.position.set(0.2, 1, 0.75); scene.add(boardLight); scene.add(boardLight.target);
    flareGlow = new T.Mesh(new T.PlaneGeometry(4000, 4000), new T.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    flareGlow.rotation.x = -Math.PI / 2; flareGlow.position.y = -3; scene.add(flareGlow);
    S.resize();
  };
  S.ready = () => !!renderer;
  S.resize = function () {
    if (!renderer) return;
    W = window.innerWidth; H = window.innerHeight;
    if (cinema) cinema.size(W, H); else renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
  };
  S.setQuality = function (q) { if (cinema) { cinema.quality(q); return; } if (renderer) { renderer.setPixelRatio(q === 'low' ? Math.min(1, (window.devicePixelRatio || 1) * 0.8) : Math.min(window.devicePixelRatio || 1, 1.75)); S.resize(); } };

  function glowSprite(color, size) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex.glow, color, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    s.scale.set(size, size, 1);
    return s;
  }
  /* The sky is painted once into a cube map (nebulae and a Milky Way with dust lanes), then only
   * looked up each frame. uTint leans it toward each level's colour. */
  let skyMat = null;
  const SKY_TINT = [[0.62, 0.78, 0.9], [0.74, 0.68, 0.92], [0.95, 0.72, 0.62], [0.62, 0.92, 0.8]], skyTo = SKY_TINT[0].slice();
  let mood = 'space', fxg = null; S.fx = () => fxg;
  S.skyMood = level => { mood = ['space', 'moon', 'belt', 'core'][(level || 1) - 1] || 'space'; const t = SKY_TINT[(level || 1) - 1] || SKY_TINT[0]; for (let i = 0; i < 3; i++) skyTo[i] = t[i]; };
  function stepSky(dt) { if (!skyMat) return; const u = skyMat.uniforms.uTint.value, k = Math.min(1, dt * 0.8); u.x += (skyTo[0] - u.x) * k; u.y += (skyTo[1] - u.y) * k; u.z += (skyTo[2] - u.z) * k; }
  function buildSky() {
    const vert = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }';
    const paint = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, depthTest: false, vertexShader: vert,
      fragmentShader: [
        'varying vec3 vDir;',
        'float h(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
        'float n(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);',
        ' return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),',
        '            mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }',
        'float fbm(vec3 p){ float s=0.0, a=0.5; for(int i=0;i<7;i++){ s+=a*n(p); p=p*2.03+vec3(1.7,9.2,4.1); a*=0.5; } return s; }',
        'void main(){ vec3 d = normalize(vDir);',
        ' vec3 w = vec3(fbm(d*2.1+3.0), fbm(d*2.1+11.0), fbm(d*2.1+23.0)) - 0.5;',
        ' float m = fbm(d*2.4+w*1.6), m2 = fbm(d*3.6+w*2.2+vec3(3.1)), m3 = fbm(d*1.5+w+vec3(9.0));',
        ' vec3 navy = vec3(0.03,0.10,0.27), violet = vec3(0.24,0.08,0.36), teal = vec3(0.03,0.27,0.31), rose = vec3(0.42,0.13,0.22);',
        ' vec3 c = mix(navy, violet, smoothstep(0.38,0.64,m2)); c = mix(c, teal, smoothstep(0.5,0.72,m3)*0.8); c = mix(c, rose, smoothstep(0.6,0.8,m2*0.5+m*0.55)*0.6);',
        ' float neb = smoothstep(0.42,0.82,m); neb *= neb*1.6;',
        ' vec3 col = c*neb;',
        // The Milky Way: a tilted band with a bright core and dark dust lanes.
        ' vec3 ax = normalize(vec3(0.42,0.80,0.36)); float b = dot(d,ax) + (fbm(d*3.0+5.0)-0.5)*0.16;',
        ' float band = exp(-b*b*26.0), core = pow(max(0.0,dot(d,normalize(cross(ax,vec3(0.3,0.1,1.0))))),5.0);',
        ' float dust = smoothstep(0.42,0.68,fbm(d*7.0+w*2.0+vec3(17.0))) * exp(-b*b*90.0);',
        ' float grain = 0.55+0.9*fbm(d*16.0);',
        ' col += mix(vec3(0.13,0.16,0.25), vec3(0.34,0.25,0.18), core) * band * grain * (0.5+1.0*core) * (1.0-dust*0.85);',
        ' float st = h(floor(d*420.0)); col += vec3(0.55,0.6,0.7)*step(0.9965-band*0.006,st)*(0.10+0.35*band)*(1.0-dust);',
        ' gl_FragColor = vec4(col + vec3(0.006,0.009,0.02), 1.0); }',
      ].join('\n'),
    });
    const tmp = new T.Scene(), ball = new T.Mesh(new T.SphereGeometry(10, 32, 24), paint); ball.frustumCulled = false; tmp.add(ball);
    const rt = new T.WebGLCubeRenderTarget(1024, { type: T.HalfFloatType, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
    const cc = new T.CubeCamera(0.1, 100, rt), tm = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping; cc.update(renderer, tmp); renderer.toneMapping = tm;
    paint.dispose(); ball.geometry.dispose();
    skyMat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, vertexShader: vert, uniforms: { map: { value: rt.texture }, uTint: { value: new T.Vector3(...SKY_TINT[0]) } },
      fragmentShader: 'uniform samplerCube map; uniform vec3 uTint; varying vec3 vDir; float r(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } void main(){ vec3 c = textureCube(map, normalize(vDir)).rgb * uTint; gl_FragColor = vec4(c + (r(gl_FragCoord.xy)-0.5)/255.0, 1.0); }',
    });
    const m = new T.Mesh(new T.SphereGeometry(12000, 32, 24), skyMat);
    m.renderOrder = -10; m.frustumCulled = false;
    return m;
  }
  function buildStars() {
    const N = 7000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), R = P.rng(21);
    for (let i = 0; i < N; i++) {
      const u = R() * 2 - 1, a = R() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      pos[i * 3] = r * Math.cos(a) * 11000; pos[i * 3 + 1] = u * 11000; pos[i * 3 + 2] = r * Math.sin(a) * 11000;
      const tint = R(), b = 0.35 + Math.pow(R(), 4) * 0.9, c = tint < 0.15 ? [1, 0.85, 0.7] : tint < 0.35 ? [0.7, 0.82, 1] : [0.95, 0.97, 1];
      col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    const p = new T.Points(g, new T.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, map: tex.dot, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    p.frustumCulled = false;
    // A few bright, near stars with a soft glow.
    const M = 90, bp = new Float32Array(M * 3), bc = new Float32Array(M * 3);
    for (let i = 0; i < M; i++) {
      const u = R() * 2 - 1, a = R() * Math.PI * 2, r = Math.sqrt(1 - u * u), c = [[0.65, 0.8, 1], [1, 0.95, 0.85], [1, 0.75, 0.55]][Math.floor(R() * 3)], b = 0.5 + R() * 0.7;
      bp.set([r * Math.cos(a) * 10900, u * 10900, r * Math.sin(a) * 10900], i * 3); bc.set(c.map(x => x * b), i * 3);
    }
    const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.BufferAttribute(bp, 3)); bg.setAttribute('color', new T.BufferAttribute(bc, 3));
    const bright = new T.Points(bg, new T.PointsMaterial({ size: 11, sizeAttenuation: false, vertexColors: true, map: tex.glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); bright.frustumCulled = false; p.add(bright);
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
  const metal = (color, rough) => new T.MeshStandardMaterial({ color, metalness: 0.55, roughness: rough === undefined ? 0.38 : rough });
  const emiss = (color, i) => new T.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: i || 1.6 });

  /* ---------- the broken Earth ----------
   * A fine icosphere is split into 28 pieces. Each puzzle's piece is centred on its
   * real place (the Madagascar you mend is the piece of globe that flies home); the
   * other seeds fill the gaps. A little noise makes the cracks wander. Every piece has
   * rock-layer walls along its cracks and a glowing underside, so a missing piece shows
   * the strata and the hot core. */
  const lonLatDir = (lon, lat) => { const a = lon * Math.PI / 180, b = lat * Math.PI / 180; return new T.Vector3(-Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)); };
  /* What sunlight does to a planet with air, added to the standard materials: a red band at sunset, blue haze
   * toward the edge, shadows under the clouds, and city lights after dark (uCity: 0 nobody home .. 1). */
  const air = { uSunW: { value: null }, uLights: { value: null }, uCloud: { value: null }, uOff: { value: 0 }, uCity: { value: 0 }, uAirK: { value: 1 }, uNow: { value: 0 } };
  function airy(m, cloud) {
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, air);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWN; varying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWN = normalize(mat3(modelMatrix) * normal); vWP = (modelMatrix * vec4(position, 1.0)).xyz;');
      const day = 'vec3 wn = normalize(vWN), wv = normalize(cameraPosition - vWP); float nl = dot(wn, uSunW), day = smoothstep(-0.10, 0.22, nl), band = exp(-pow((nl - 0.04) * 8.0, 2.0)), limb = pow(1.0 - max(dot(wn, wv), 0.0), 3.0);';
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunW; uniform sampler2D uLights, uCloud; uniform float uOff, uCity, uAirK, uNow; varying vec3 vWN; varying vec3 vWP;').replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', cloud
        ? day + 'outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.35, 0.62, 0.36), band * 0.8) + vec3(0.008, 0.013, 0.026) * (1.0 - day) * uAirK; gl_FragColor = vec4( outgoingLight, diffuseColor.a * (1.0 - 0.45 * uCity * (1.0 - day)) );'
        : day + `{ float hot = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), over = max(hot - 0.42, 0.0); outgoingLight *= (min(hot, 0.42) + 0.30 * (1.0 - exp(-over * 1.1))) / max(hot, 1e-4); outgoingLight += vec3(0.05, 0.02, -0.02) * smoothstep(0.0, 1.5, over); } float cs = texture2D(uCloud, vUv + vec2(uOff + 0.0024, 0.0018)).g; outgoingLight *= (1.0 - 0.45 * cs * day) * mix(1.0 - 0.55 * uAirK, 1.0, day);
          outgoingLight += vec3(0.75, 0.24, 0.07) * band * 0.16 * uAirK * (0.4 + diffuseColor.rgb * 2.0);
          if (uCity > 0.002) { float l = texture2D(uLights, vUv).r; l = l * (0.18 + 1.1 * l) * (0.88 + 0.12 * sin(uNow * 3.0 + vUv.x * 900.0 + vUv.y * 700.0)); outgoingLight += mix(vec3(1.0, 0.40, 0.09), vec3(1.0, 0.84, 0.55), clamp(l * 1.2, 0.0, 1.0)) * l * 2.4 * uCity * (1.0 - smoothstep(-0.14, 0.10, nl)); }
          outgoingLight = mix(outgoingLight, mix(vec3(0.010, 0.030, 0.095), vec3(0.20, 0.44, 0.90), day) + vec3(0.6, 0.2, 0.05) * band * 0.4, limb * (0.30 + 0.40 * day) * uAirK);
          gl_FragColor = vec4( outgoingLight, diffuseColor.a );`);
    };
    m.customProgramCacheKey = () => cloud ? 'air-cloud' : 'air-land'; return m;
  }
  /* The air, worked out the way light really behaves: along each line of sight, sunlight is bent aside by the gas
   * (Rayleigh: blue most, so what's left at sunset is red) and by dust (Mie: a white glare around the Sun), and
   * dimmed by all the air it crossed on the way in. R = 1 is the ground; H sets how quickly the air thins. */
  const AIR_FS = `uniform vec3 uSunW, uC; uniform float uK, uR; varying vec3 vW; varying vec3 vN;
    const float RA = 1.10, HR = 0.013, HM = 0.006; const vec3 BR = vec3(4.4, 10.3, 25.0); const float BM = 4.0;
    vec2 hit(vec3 o, vec3 d, float r){ float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c; if (h < 0.0) return vec2(1e5, -1e5); h = sqrt(h); return vec2(-b - h, -b + h); }
    void main(){ vec3 o = (cameraPosition - uC) / uR, d = normalize(vW - cameraPosition); vec2 a = hit(o, d, RA), g = hit(o, d, 0.985); float t0 = max(a.x, 0.0), t1 = g.x > 0.0 ? min(a.y, g.x) : a.y, st = (t1 - t0) / 12.0; vec3 R = vec3(0.0), M = vec3(0.0); vec2 od = vec2(0.0);
      for (int i = 0; i < 12; i++) { vec3 p = o + d * (t0 + (float(i) + 0.5) * st); float h = max(length(p) - 1.0, 0.0); vec2 n = exp(-h / vec2(HR, HM)) * st; od += n;
        float ls = hit(p, uSunW, RA).y / 4.0; vec2 lo = vec2(0.0); for (int j = 0; j < 4; j++) { float q = max(length(p + uSunW * (float(j) + 0.5) * ls) - 1.0, 0.0); lo += exp(-q / vec2(HR, HM)) * ls; }
        float nl = dot(p, uSunW), miss = length(p - uSunW * nl), lit = nl > 0.0 ? 1.0 : smoothstep(0.955, 1.02, miss); vec3 T = exp(-(BR * (od.x + lo.x) + BM * 1.1 * (od.y + lo.y))) * lit; R += T * n.x; M += T * n.y; }
      float c = dot(d, uSunW), pr = 0.0597 * (1.0 + c * c), e = 0.78, pm = 0.1194 * (1.0 - e * e) * (1.0 + c * c) / ((2.0 + e * e) * pow(1.0 + e * e - 2.0 * e * c, 1.5)); vec3 L = (R * BR * pr + M * BM * pm) * 9.0; L = 1.0 - exp(-L); gl_FragColor = vec4(sqrt(L) * uK * 0.92, 1.0); }`;
  /* City lights: k = how much of the world is lit. */
  let cityTo = 0;
  S.earthCity = (k, snap) => { cityTo = k; if (snap) air.uCity.value = k; };
  let glowMap = null;
  /* How bright the cities are around a world direction, 0..1 (the opening looks for a good place to film). */
  S.cityGlow = d => {
    if (!glowMap || !earth) return 0; const v = new T.Vector3(d[0], d[1], d[2]).applyQuaternion(earth.group.quaternion.clone().invert()), u = (Math.atan2(v.z, -v.x) / Math.PI + 1) * 32, w = (0.5 - Math.asin(Math.max(-1, Math.min(1, v.y))) / Math.PI) * 32; let s = 0;
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) s += glowMap[(Math.max(0, Math.min(31, Math.floor(w + y))) * 64 + ((Math.floor(u + x) % 64) + 64) % 64) * 4]; return Math.min(1, s / 25 / 60);
  };
  S.earthNight = c => { if (!earth || !c) return; { const q = document.createElement('canvas'); q.width = 64; q.height = 32; const g = q.getContext('2d'); g.drawImage(c, 0, 0, 64, 32); glowMap = g.getImageData(0, 0, 64, 32).data; } const x = new T.CanvasTexture(c); x.wrapS = T.RepeatWrapping; x.anisotropy = 4; air.uLights.value = x; };
  /* A sharper map, painted in the background while the title is up. */
  S.earthSharp = c => { if (!earth || !c || earth.sharp) return; earth.sharp = true; const x = new T.CanvasTexture(c); x.encoding = T.sRGBEncoding; x.wrapS = T.RepeatWrapping; x.anisotropy = 8; [earth.surfMat, earth.patchMat, earth.hiMat].forEach(m => { m.map = x; }); };
  function buildEarth() {
    air.uSunW.value = sunDir; air.uLights.value = air.uCloud.value = (() => { const x = new T.DataTexture(new Uint8Array(4), 1, 1, T.RGBAFormat); x.needsUpdate = true; return x; })(); if (tex.cloud) air.uCloud.value = tex.cloud;
    const b = Wd.bodies.find(x => x.id === 'earth'), R = b.R, N = Wd.pieceCount;
    const ico = new T.IcosahedronGeometry(1, 20), pos = ico.attributes.position;
    const verts = [], map = new Map(), faces = [];
    for (let i = 0; i < pos.count; i++) {
      const k = Math.round(pos.getX(i) * 1e4) + ',' + Math.round(pos.getY(i) * 1e4) + ',' + Math.round(pos.getZ(i) * 1e4);
      let id = map.get(k);
      if (id === undefined) { id = verts.length; map.set(k, id); verts.push(new T.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize()); }
      if (i % 3 === 0) faces.push([]);
      faces[faces.length - 1].push(id);
    }
    ico.dispose();
    const E = SG.EarthMap, N3 = (E && E.noise3) || (() => 0.5);
    // Seeds: puzzles with a real place are pinned there; the rest are spread into the gaps.
    const seeds = [], fixed = [];
    for (let i = 0; i < N; i++) {
      const id = Wd.order[i], def = id && Wd.puzzles[id], reg = id && E && (E.placeOf ? E.placeOf(id, def) : def && def.map && E.regions[def.map]);
      seeds.push(reg ? lonLatDir(reg.lon, reg.lat) : null); fixed.push(!!reg);
    }
    const cand = [], NC = 1200;
    for (let i = 0; i < NC; i++) { const y = 1 - (i + 0.5) / NC * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996; cand.push(new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
    const placed = seeds.filter(Boolean);
    for (let i = 0; i < N; i++) if (!seeds[i]) {
      let best = cand[0], bd = -1;
      for (const c of cand) { let md = 9; for (const s of placed) { const d = c.distanceToSquared(s); if (d < md) md = d; } if (md > bd) { bd = md; best = c; } }
      seeds[i] = best.clone(); placed.push(seeds[i]);
    }
    const cents = faces.map(f => verts[f[0]].clone().add(verts[f[1]]).add(verts[f[2]]).normalize());
    const nearest = q => { let best = 0, bd = 1e9; for (let k = 0; k < N; k++) { const d = q.distanceToSquared(seeds[k]); if (d < bd) { bd = d; best = k; } } return best; };
    for (let it = 0; it < 4; it++) {   // relax the free seeds so the pieces come out a similar size
      const acc = seeds.map(() => new T.Vector3());
      cents.forEach(c => acc[nearest(c)].add(c));
      for (let k = 0; k < N; k++) if (!fixed[k] && acc[k].lengthSq() > 0) seeds[k].copy(acc[k].normalize());
    }
    const q = new T.Vector3();
    const owner = cents.map(c => {
      for (let k = 0; k < N; k++) if (fixed[k] && c.distanceToSquared(seeds[k]) < 0.004) return k;   // a puzzle's own place stays on its piece
      q.set(
        (N3(c.x * 2.4 + 1.3, c.y * 2.4 + 4.1, c.z * 2.4 + 7.7) - 0.5) * 0.2 + (N3(c.x * 9 + 2, c.y * 9 + 5, c.z * 9 + 1) - 0.5) * 0.05,
        (N3(c.x * 2.4 + 9.2, c.y * 2.4 + 2.6, c.z * 2.4 + 5.1) - 0.5) * 0.2 + (N3(c.x * 9 + 6, c.y * 9 + 3, c.z * 9 + 8) - 0.5) * 0.05,
        (N3(c.x * 2.4 + 3.3, c.y * 2.4 + 8.8, c.z * 2.4 + 0.4) - 0.5) * 0.2 + (N3(c.x * 9 + 4, c.y * 9 + 7, c.z * 9 + 2) - 0.5) * 0.05,
      ).add(c);
      return nearest(q);
    });
    const edgeFaces = new Map();
    faces.forEach((f, fi) => { for (let e = 0; e < 3; e++) { const a = f[e], c = f[(e + 1) % 3], k = a < c ? a + '_' + c : c + '_' + a; if (!edgeFaces.has(k)) edgeFaces.set(k, []); edgeFaces.get(k).push(fi); } });
    // Smooth the cracks: crack vertices relax toward their neighbours along the crack, so the edge
    // wanders instead of stair-stepping along the triangle grid; then the triangles inside even out.
    // Vertices are shared, so the pieces still fit together exactly.
    {
      const nv = verts.length, own = verts.map(() => new Set()), bnb = verts.map(() => []), nb = verts.map(() => new Set());
      faces.forEach((f, fi) => f.forEach((id, k) => { own[id].add(owner[fi]); nb[id].add(f[(k + 1) % 3]); nb[id].add(f[(k + 2) % 3]); }));
      edgeFaces.forEach((fl, key) => { if (fl.length === 2 && owner[fl[0]] !== owner[fl[1]]) { const [a, c] = key.split('_').map(Number); bnb[a].push(c); bnb[c].push(a); } });
      const onCrack = i => own[i].size > 1, plain = i => own[i].size === 2 && bnb[i].length === 2;
      const tmp = verts.map(v => v.clone());
      for (let it = 0; it < 4; it++) {
        for (let i = 0; i < nv; i++) if (plain(i)) tmp[i].copy(verts[i]).multiplyScalar(0.4).addScaledVector(verts[bnb[i][0]], 0.3).addScaledVector(verts[bnb[i][1]], 0.3).normalize();
        for (let i = 0; i < nv; i++) if (plain(i)) verts[i].copy(tmp[i]);
      }
      // A little roughness back along the crack, so it reads as broken rock, not a drawn curve.
      for (let i = 0; i < nv; i++) if (plain(i)) {
        const v = verts[i], t = verts[bnb[i][1]].clone().sub(verts[bnb[i][0]]), side = v.clone().cross(t).normalize();
        v.addScaledVector(side, (N3(v.x * 40 + 3, v.y * 40 + 7, v.z * 40 + 1) - 0.5) * 0.018).normalize();
      }
      for (let it = 0; it < 3; it++) {
        for (let i = 0; i < nv; i++) if (!onCrack(i)) { tmp[i].set(0, 0, 0); nb[i].forEach(j => tmp[i].add(verts[j])); tmp[i].normalize(); }
        for (let i = 0; i < nv; i++) if (!onCrack(i)) verts[i].lerp(tmp[i], 0.6).normalize();
      }
    }
    const surfMat = airy(new T.MeshStandardMaterial({ map: tex.earth, bumpMap: tex.relief || null, bumpScale: 1.2, roughnessMap: tex.rough || null, roughness: 1, metalness: 0, emissive: 0x04070c }));
    const patchMat = new T.MeshStandardMaterial({ map: tex.earth, bumpMap: tex.relief || null, bumpScale: 1.2, roughness: 0.9, color: 0x6a6f78, emissive: 0x05080c });
    const wallMat = new T.MeshStandardMaterial({ map: tex.strata, emissiveMap: tex.strataGlow, emissive: 0xffffff, emissiveIntensity: 1.0, roughness: 0.95, metalness: 0, side: T.DoubleSide });
    const cloudMat = tex.cloud ? airy(new T.MeshStandardMaterial({ color: 0xffffff, alphaMap: tex.cloud, transparent: true, opacity: 0.88, depthWrite: false, roughness: 1, metalness: 0 }), true) : null;
    const group = new T.Group();
    const Ri = 0.86, UVU = 1 / 62;
    const pieces = [];
    for (let p = 0; p < N; p++) {
      const pp = [], uv = [], nn = [], cp = [], wp = [], wuv = [], edges = [];
      const cen = new T.Vector3();
      faces.forEach((f, fi) => {
        if (owner[fi] !== p) return;
        const us = f.map(id => 0.5 + Math.atan2(verts[id].z, -verts[id].x) / (2 * Math.PI));
        if (Math.max(...us) - Math.min(...us) > 0.5) for (let k = 0; k < 3; k++) if (us[k] < 0.5) us[k] += 1;
        f.forEach((id, k) => { const v = verts[id]; pp.push(v.x * R, v.y * R, v.z * R); cp.push(v.x * R * 1.012, v.y * R * 1.012, v.z * R * 1.012); nn.push(v.x, v.y, v.z); uv.push(us[k], 0.5 + Math.asin(Math.max(-1, Math.min(1, v.y))) / Math.PI); cen.add(v); });
        // Underside of the piece (reversed winding): fresh mantle rock.
        [f[0], f[2], f[1]].forEach(id => { const v = verts[id]; wp.push(v.x * R * Ri, v.y * R * Ri, v.z * R * Ri); wuv.push(v.x * 3 + v.z * 2, 0.3 + v.y * 0.04); });
        for (let e = 0; e < 3; e++) {
          const a = f[e], c = f[(e + 1) % 3], k = a < c ? a + '_' + c : c + '_' + a, other = edgeFaces.get(k).find(x => x !== fi);
          if (other !== undefined && owner[other] === p) continue;
          edges.push({ a, c });
        }
      });
      // Walk each crack loop so the rock layers run continuously along it.
      const out = new Map(); edges.forEach((e, k) => { if (!out.has(e.a)) out.set(e.a, []); out.get(e.a).push(k); });
      const used = new Uint8Array(edges.length), uA = new Float32Array(edges.length), uB = new Float32Array(edges.length);
      for (let k0 = 0; k0 < edges.length; k0++) {
        let k = k0, u = 0;
        while (k >= 0 && !used[k]) {
          used[k] = 1; const e = edges[k]; uA[k] = u * UVU; u += verts[e.a].distanceTo(verts[e.c]) * R; uB[k] = u * UVU;
          const nx = out.get(e.c); k = -1; if (nx) for (const j of nx) if (!used[j]) { k = j; break; }
        }
      }
      edges.forEach((e, k) => {
        const A = verts[e.a], B = verts[e.c];
        // (canvas top = surface, and textures are flipped, so v = 1 is the top of the wall)
        [[A, R, uA[k], 1], [B, R, uB[k], 1], [B, R * Ri, uB[k], 0], [A, R, uA[k], 1], [B, R * Ri, uB[k], 0], [A, R * Ri, uA[k], 0]].forEach(([v, r, u, w]) => { wp.push(v.x * r, v.y * r, v.z * r); wuv.push(u, w); });
      });
      const g1 = new T.BufferGeometry();
      g1.setAttribute('position', new T.Float32BufferAttribute(pp, 3)); g1.setAttribute('normal', new T.Float32BufferAttribute(nn, 3)); g1.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      const g2 = new T.BufferGeometry();
      g2.setAttribute('position', new T.Float32BufferAttribute(wp, 3)); g2.setAttribute('uv', new T.Float32BufferAttribute(wuv, 2)); g2.computeVertexNormals();
      const grp = new T.Group();
      const surf = new T.Mesh(g1, surfMat), wall = new T.Mesh(g2, wallMat); grp.add(surf); grp.add(wall);
      let cloud = null;
      if (cloudMat) {
        const g3 = new T.BufferGeometry();
        g3.setAttribute('position', new T.Float32BufferAttribute(cp, 3)); g3.setAttribute('normal', new T.Float32BufferAttribute(nn, 3)); g3.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        cloud = new T.Mesh(g3, cloudMat); cloud.renderOrder = 2; grp.add(cloud);
      }
      const n = cen.lengthSq() ? cen.normalize() : seeds[p].clone();
      const R2 = P.rng(100 + p);
      pieces.push({ grp, surf, wall, n, home: 0, state: 0, anim: 0, drift: 0.9 + R2() * 0.9, spin: new T.Vector3(R2() - 0.5, R2() - 0.5, R2() - 0.5).normalize(), phase: R2() * 6 });
      group.add(grp);
    }
    // The core, glowing through the gaps.
    const Rc = R * Ri * 1.005, core = buildCore(Rc); group.add(core.mesh); group.add(core.haze); group.add(core.embers);
    coreMat = core.mat;
    const coreGlow = glowSprite(0xff6a20, R * 3.2); coreGlow.material.opacity = 0.55; group.add(coreGlow);
    atmMat = fresnel(0x6fb6ff, 2.6, 0.25);
    const atm = new T.Mesh(new T.SphereGeometry(R * 1.05, 64, 48), atmMat); group.add(atm);
    airMat = new T.ShaderMaterial({ uniforms: { uSunW: air.uSunW, uK: { value: 0 }, uR: { value: R }, uC: { value: new T.Vector3(b.x, 0, b.z) } }, vertexShader: 'varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: AIR_FS, side: T.BackSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false });
    group.add(new T.Mesh(new T.SphereGeometry(R * 1.1, 96, 64), airMat));
    // The Loom: a faint gravity lattice around the core.
    const lat = new T.LineSegments(new T.EdgesGeometry(new T.IcosahedronGeometry(R * 1.42, 1)), new T.LineBasicMaterial({ color: 0x5ef0ff, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    scene.add(lat); loom = lat;
    group.position.set(b.x, 0, b.z);
    scene.add(group);
    // The piece that just came home glows warm for a while, so you can see exactly which one it is.
    const hiMat = airy(surfMat.clone()); hiMat.emissive = new T.Color(0xffb44a); hiMat.emissiveIntensity = 0;
    const hiWall = wallMat.clone(); hiWall.emissive = new T.Color(0xffc45e); hiWall.emissiveMap = null;
    earth = { group, pieces, R, patchMat, surfMat, wallMat, cloudMat, hiMat, hiWall, hi: -1, hiK: 0, hiTo: 0, core, coreGlow, dim: 1, dimTo: 1, owner, cents };
  }
  /* ---------- the molten core ----------
   * One shader paints it: cooled crust plates (3D cells) that drift apart along glowing
   * rifts, hairline cracks inside each plate, lava lakes where hot plumes melt the crust,
   * and a turbulent flow under it all, warped so it never repeats. The equator turns
   * faster than the poles, like a real fluid ball. A haze shell and rising embers sell
   * the heat through the gaps between the pieces. uBright follows the globe's dimming. */
  const CORE_NOISE = [
    'float h(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
    'float n(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);',
    ' return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),',
    '            mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }',
    'float fbm(vec3 p){ float s=0.0, a=0.5; for(int i=0;i<4;i++){ s+=a*n(p); p=p*2.03+vec3(1.7,9.2,3.4); a*=0.5; } return s; }',
    'vec3 h3(vec3 p){ p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }',
    // x = distance to the nearest cell centre, y = distance to the nearest cell border, z = cell id
    'vec3 cells(vec3 x, float t){ vec3 i=floor(x), f=fract(x); float d1=9.0, d2=9.0, id=0.0;',
    ' for(int a=-1;a<=1;a++) for(int b=-1;b<=1;b++) for(int c=-1;c<=1;c++){',
    '  vec3 g=vec3(float(a),float(b),float(c)); vec3 o=h3(i+g); vec3 r=g+0.5+0.42*sin(t+6.2831*o)-f; float d=dot(r,r);',
    '  if(d<d1){ d2=d1; d1=d; id=o.x; } else if(d<d2){ d2=d; } }',
    ' d1=sqrt(d1); d2=sqrt(d2); return vec3(d1, 0.5*(d2-d1), id); }',
    'mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }',
    // black crust -> dull red -> orange -> yellow -> white-hot
    'vec3 heatCol(float t){ t=max(t,0.0);',
    ' vec3 c = mix(vec3(0.018,0.010,0.012), vec3(0.42,0.035,0.01), smoothstep(0.08,0.38,t));',
    ' c = mix(c, vec3(0.95,0.24,0.02), smoothstep(0.32,0.62,t));',
    ' c = mix(c, vec3(1.0,0.56,0.10), smoothstep(0.58,0.86,t));',
    ' c = mix(c, vec3(1.0,0.86,0.42), smoothstep(0.84,1.10,t));',
    ' return mix(c, vec3(1.0,0.98,0.90), smoothstep(1.08,1.45,t)); }',
  ].join('\n');
  function buildCore(Rc) {
    const mat = new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uBright: { value: 0.9 } },
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = normalize(position); vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: [
        'uniform float uTime; uniform float uBright; varying vec3 vP; varying vec3 vN; varying vec3 vV;', CORE_NOISE,
        'void main(){',
        ' vec3 p = normalize(vP); float t = uTime;',
        ' p.xz = rot(t*0.026 + 0.7*sin(t*0.035)*(1.0 - p.y*p.y)) * p.xz;',    // the equator swings ahead of the poles and back; a steady difference would wind the lava into stripes over a few minutes
        ' vec3 q = p*2.6;',
        ' vec3 w = vec3(fbm(q + vec3(0.0,0.0,t*0.045)), fbm(q + vec3(5.2,1.3,-t*0.035)), fbm(q + vec3(-3.1,7.7,t*0.03)));',
        ' vec3 pw = p*3.4 + (w-0.5)*1.5;',
        ' float flow = fbm(pw*1.7 + vec3(0.0, t*0.06, 0.0));',                 // the lava underneath
        ' vec3 pl = cells(pw*1.15, t*0.08);',                                    // big crust plates
        ' vec3 ck = cells(pw*4.1 + 11.0, t*0.05);',                              // cracks inside each plate
        ' float plume = n(p*2.1 + vec3(t*0.05, -t*0.03, 7.0));',                // slow hot upwellings
        ' plume = smoothstep(0.55, 0.85, plume) * (0.75 + 0.25*sin(t*1.3 + pl.z*20.0));',
        ' float riftW = 0.05 + 0.07*flow + 0.10*plume;',
        ' float rift = 1.0 - smoothstep(0.0, riftW, pl.y);',
        ' float crack = (1.0 - smoothstep(0.0, 0.035 + 0.03*plume, ck.y)) * (1.0 - rift);',
        ' float melt = smoothstep(0.35, 0.9, plume + 0.35*(flow-0.5) + 0.25*(pl.z-0.5));',   // plates that have melted into lakes
        ' float crust = (1.0 - rift) * (1.0 - melt);',
        ' float lava = 0.62 + 0.55*flow + 0.35*plume + 0.12*sin(t*2.0 + flow*12.0);',
        ' float rock = 0.05 + 0.10*n(pw*22.0) + 0.16*smoothstep(0.24, 0.0, pl.y) + 0.20*(pl.z-0.5)*0.4;',
        ' float heat = mix(lava, rock + crack*(0.55 + 0.25*flow), crust);',
        ' heat += rift * 0.25 * (1.0 - smoothstep(0.0, riftW*0.45, pl.y));',  // white-hot seam at the very centre of a rift
        ' vec3 col = heatCol(heat);',
        ' col += vec3(0.30,0.06,0.0) * crust * smoothstep(0.30, 0.0, pl.y) * 0.5;', // glow from the rifts on the plate edges
        ' float e = h(floor(p*220.0 + floor(t*3.0)));',                            // sparks dancing on the lava
        ' col += vec3(1.0,0.8,0.45) * step(0.992, e) * (1.0 - crust) * 0.9;',
        ' float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);',
        ' col += vec3(1.0,0.38,0.06) * rim * 0.55;',
        ' gl_FragColor = vec4(col * uBright, 1.0);',
        '}',
      ].join('\n'),
    });
    const mesh = new T.Mesh(new T.SphereGeometry(Rc, 96, 64), mat);
    // Heat shimmer just above the surface: shows as a glow around the core's edge and in the cracks.
    const haze = new T.Mesh(new T.SphereGeometry(Rc * 1.045, 64, 48), fresnel(0xff6a1a, 2.4, 0.7));
    // Embers: each one rises out of the core on its own line, drifts with the spin, cools and fades.
    const N = 1600, dir = new Float32Array(N * 3), seed = new Float32Array(N), Rr = P.rng(77);
    for (let i = 0; i < N; i++) {
      const u = Rr() * 2 - 1, a = Rr() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      dir[i * 3] = Math.cos(a) * r; dir[i * 3 + 1] = u; dir[i * 3 + 2] = Math.sin(a) * r; seed[i] = Rr();
    }
    const eg = new T.BufferGeometry();
    eg.setAttribute('position', new T.BufferAttribute(dir, 3)); eg.setAttribute('seed', new T.BufferAttribute(seed, 1));
    const emat = new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uBright: { value: 0.9 }, uR: { value: Rc }, uPx: { value: 400 } },
      vertexShader: [
        'uniform float uTime; uniform float uR; uniform float uPx; attribute float seed; varying float vL; varying float vS;',
        'void main(){',
        ' float life = fract(uTime*(0.05 + 0.07*fract(seed*7.13)) + seed);',
        ' float a = life*(0.35 + 0.5*fract(seed*3.7)); float c = cos(a), s = sin(a);',
        ' vec3 d = normalize(position); d.xz = mat2(c,-s,s,c)*d.xz;',
        ' vec3 pos = d * uR * (1.0 + life*(0.22 + 0.4*fract(seed*5.3)));',
        ' pos += vec3(sin(seed*40.0 + uTime*0.9), cos(seed*31.0 + uTime*0.7), sin(seed*23.0 - uTime*0.8)) * life * 2.5;',
        ' vec4 mv = modelViewMatrix*vec4(pos,1.0);',
        ' float size = (0.7 + 1.6*fract(seed*9.1)) * (1.0 - 0.6*life);',
        ' gl_PointSize = clamp(size * uPx * projectionMatrix[1][1] / -mv.z, 1.0, 24.0);',
        ' vL = life; vS = seed; gl_Position = projectionMatrix*mv;',
        '}',
      ].join('\n'),
      fragmentShader: [
        'uniform float uBright; uniform float uTime; varying float vL; varying float vS;',
        'void main(){',
        ' vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard;',
        ' float core = smoothstep(0.5, 0.0, d); core *= core;',
        ' vec3 hot = vec3(1.0,0.85,0.45), cool = vec3(0.85,0.16,0.02);',
        ' vec3 col = mix(hot, cool, smoothstep(0.0, 0.7, vL));',
        ' float a = smoothstep(0.0, 0.08, vL) * (1.0 - smoothstep(0.55, 1.0, vL)) * (0.7 + 0.3*sin(uTime*9.0 + vS*60.0));',
        ' gl_FragColor = vec4(col * core * a * uBright * 1.6, 1.0);',
        '}',
      ].join('\n'),
      transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    });
    const embers = new T.Points(eg, emat);
    embers.frustumCulled = false;
    return { mesh, mat, haze, embers, emat };
  }
  /* 0 = missing (floating nearby), 1 = restored, 2 = patched (skipped) */
  S.earthPieces = function (states, animate, outTime) {
    if (!earth) return; earth.outTime = outTime || 1.3;
    let done = 0;
    earth.pieces.forEach((p, i) => {
      const s = states[i] || 0;
      if (s && !p.state && animate !== false && p.anim === 0) p.anim = 0.0001;
      if (!s) { p.anim = 0; if (p.state && animate) p.out = 0.0001; }
      if (s) p.out = 0;
      if (s && animate === false) p.anim = 0;
      p.state = s; if (s) done++;
      p.surf.material = i === earth.hi ? earth.hiMat : s === 2 ? earth.patchMat : earth.surfMat;
    });
    earth.done = done;
  };
  S.earthPiecePos = function (i) { const p = earth.pieces[i]; const v = new T.Vector3(); p.grp.getWorldPosition(v); return v.add(p.n.clone().multiplyScalar(earth.R).applyQuaternion(earth.group.quaternion)); };
  /* Where piece i belongs, as a direction from Earth's centre in world space. */
  S.earthPieceDir = function (i) { const p = earth && earth.pieces[i]; return p ? p.n.clone().applyQuaternion(earth.group.quaternion) : null; };
  /* Is piece i still flying home? */
  S.earthPieceBusy = i => { const p = earth && earth.pieces[i]; return !!(p && (p.anim > 0 || p.out > 0)); };
  /* Dim the globe (0..1) so a puzzle board in front of it stays the brightest thing on screen. */
  S.earthDim = function (k) { if (earth) earth.dimTo = k; };
  /* Light up piece i (warm glow on its land and rock); -1 = none. */
  S.earthHighlight = function (i) {
    if (!earth || i === earth.hi) return;
    const old = earth.pieces[earth.hi];
    if (old) { old.surf.material = old.state === 2 ? earth.patchMat : earth.surfMat; old.wall.material = earth.wallMat; }
    earth.hi = earth.pieces[i] ? i : -1; earth.hiK = 0;
    const p = earth.pieces[earth.hi]; if (p) { p.surf.material = earth.hiMat; p.wall.material = earth.hiWall; }
  };

  /* ---------- map pins: each puzzle's real place, riding on its piece ---------- */
  let pins = [];
  const PIN_COL = { done: 0x7dffb2, next: 0xffc85a, open: 0xd8f6ff, locked: 0x56627a, fresh: 0xffe08a };
  S.mapPins = function (list) {
    for (const p of pins) { if (p.obj.parent) p.obj.parent.remove(p.obj); p.ring.geometry.dispose(); p.ring.material.dispose(); p.dot.material.dispose(); }
    pins = [];
    if (!earth || !list) return;
    for (const it of list) {
      const has = typeof it.lon === 'number', k0 = it.piece >= 0 ? it.piece : -1;
      if (!has && !earth.pieces[k0]) continue;
      const d = has ? lonLatDir(it.lon, it.lat) : earth.pieces[k0].n.clone().normalize(), k = k0 >= 0 ? k0 : earth.owner[nearestFace(d)];
      const pc = earth.pieces[k]; if (!pc) continue;
      const obj = new T.Group(); obj.position.copy(d).multiplyScalar(earth.R * 1.018);
      const col = PIN_COL[it.state] || PIN_COL.open;
      const dot = glowSprite(col, it.state === 'locked' ? 7 : 11); obj.add(dot);
      const ring = new T.Mesh(new T.RingGeometry(2.6, 3.3, 40), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: it.state === 'locked' ? 0.3 : 0.75, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
      ring.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), d); obj.add(ring);
      pc.grp.add(obj);
      pins.push({ id: it.id, obj, dot, ring, state: it.state, k, d, t: Math.random() * 6, focus: 0, base: it.state === 'locked' ? 7 : 11 });
    }
  };
  function nearestFace(d) { let best = 0, bd = 9; earth.cents.forEach((c, i) => { const x = c.distanceToSquared(d); if (x < bd) { bd = x; best = i; } }); return best; }
  /* The pin's world position and its direction from Earth's centre (for aiming the camera). */
  S.pinWorld = function (id) { const p = pins.find(x => x.id === id); if (!p) return null; const v = new T.Vector3(); p.obj.getWorldPosition(v); return v; };
  S.pinDir = function (id) { const v = S.pinWorld(id); if (!v) return null; return v.sub(earth.group.position).normalize(); };
  S.pinFocus = function (id) { for (const p of pins) p.focusTo = p.id === id ? 1 : 0; };
  S.pinFresh = function (id) { for (const p of pins) if (p.id === id) { p.fresh = 1; p.ring.material.color.setHex(PIN_COL.fresh); p.dot.material.color.setHex(PIN_COL.fresh); } };

  /* Turn the globe so a pin faces the camera (null: drift again). snap = at once. */
  S.earthFace = function (id, snap) { if (!earth) return; earth.faceId = id || null; earth.faceSnap = !!(snap && id); };
  function updateEarth(dt) {
    const fp = earth.faceId && pins.find(p => p.id === earth.faceId);
    if (fp) {
      const cx = camera.position.x - earth.group.position.x, cz = camera.position.z - earth.group.position.z;
      let diff = Math.atan2(fp.d.z, fp.d.x) - Math.atan2(cz, cx) - earth.group.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      earth.group.rotation.y += earth.faceSnap ? diff : diff * Math.min(1, dt * 2.2); earth.faceSnap = false;
    } else earth.group.rotation.y += dt * 0.012;
    loom.rotation.y -= dt * 0.03; loom.rotation.x = Math.sin(clock * 0.05) * 0.1;
    if (tex.cloud) tex.cloud.offset.x += dt * 0.0016;
    // Dimming: the surface, the glowing cracks and the air all fade together.
    earth.dim += (earth.dimTo - earth.dim) * Math.min(1, dt * 3);
    const k = earth.dim, frac = (earth.done || 0) / earth.pieces.length;
    earth.surfMat.color.setScalar(0.25 + 0.75 * k); earth.patchMat.color.setRGB(0.42 * (0.25 + 0.75 * k), 0.44 * (0.25 + 0.75 * k), 0.47 * (0.25 + 0.75 * k));
    earth.wallMat.color.setScalar(0.3 + 0.7 * k); earth.wallMat.emissiveIntensity = 1.0 * k * k;
    if (earth.cloudMat) earth.cloudMat.opacity = 0.88 * (0.3 + 0.7 * k);
    // The core: brightness eases with the dimming (squared, so it really drops behind a puzzle board).
    const cb = 0.12 + 0.78 * k * k, ec = earth.core;
    coreMat.uniforms.uTime.value = clock; coreMat.uniforms.uBright.value = cb;
    ec.emat.uniforms.uTime.value = clock; ec.emat.uniforms.uBright.value = cb * (0.4 + 0.6 * (1 - frac));
    ec.emat.uniforms.uPx.value = renderer.domElement.height * 0.5;
    ec.haze.material.uniforms.intensity.value = 0.7 * cb;
    atmMat.uniforms.intensity.value = (0.10 + 0.14 * frac) * (0.3 + 0.7 * k); airMat.uniforms.uK.value = (0.10 + 0.9 * frac) * (0.15 + 0.85 * k * k);
    air.uAirK.value = (0.35 + 0.65 * frac) * k; air.uNow.value = clock; if (tex.cloud) air.uOff.value = tex.cloud.offset.x; air.uCity.value += (cityTo - air.uCity.value) * Math.min(1, dt * 1.6);
    earth.coreGlow.material.opacity = (0.42 - 0.3 * frac) * k * k;
    loom.material.opacity = 0.12 * k;
    if (earth.hi >= 0) {
      earth.hiK = Math.min(1, earth.hiK + dt * 1.5);
      const w = earth.hiK * (0.75 + 0.25 * Math.sin(clock * 3.2));
      earth.hiMat.emissiveIntensity = 0.32 * w; earth.hiMat.color.copy(earth.surfMat.color);
      earth.hiWall.emissiveIntensity = (0.25 + 0.5 * w) * k; earth.hiWall.color.copy(earth.wallMat.color);
    }
    earth.pieces.forEach((p, i) => {
      const out = earth.R * (0.26 + 0.22 * p.drift) + 6 * Math.sin(clock * 0.3 + p.phase);
      let kk;
      if (p.state && p.anim > 0) { p.anim = Math.min(1, p.anim + dt / (p.animDur || 1.8)); kk = 1 - p.anim; kk = kk * kk * (3 - 2 * kk); if (p.anim >= 1) p.anim = 0; }
      else if (!p.state && p.out > 0) { p.out = Math.min(1, p.out + dt / (earth.outTime || 1.3)); kk = 1 - Math.pow(1 - p.out, 3); if (p.out >= 1) p.out = 0; }
      else kk = p.state ? 0 : 1;
      p.grp.position.copy(p.n).multiplyScalar(out * kk);
      const a = kk * (0.32 + 0.14 * Math.sin(clock * 0.2 * p.drift + p.phase));
      p.grp.quaternion.setFromAxisAngle(p.spin, a);
    });
    for (const p of pins) {
      p.t += dt; p.focus += ((p.focusTo || 0) - p.focus) * Math.min(1, dt * 6);
      const pulse = p.state === 'next' ? 0.18 * Math.sin(p.t * 4) : 0, fr = p.fresh ? 0.6 + 0.4 * Math.sin(p.t * 5) : 0;
      p.dot.scale.setScalar(p.base * (1 + pulse + p.focus * 0.7 + fr * 0.8));
      p.ring.scale.setScalar(1 + p.focus * 0.6 + fr * 0.9);
      p.obj.visible = k > 0.6;
    }
  }
  /* Earth's magnetic field, once the core is running again: loops of light from pole to pole, and
   * aurora curtains round both poles. on: fade in; false: gone. now = no fade. */
  let magnet = null;
  S.magnet = function (on, now) {
    if (!earth) return; if (!magnet && on) buildMagnet();
    if (magnet) { magnet.to = on ? 1 : 0; if (now) magnet.k = magnet.to; magnet.g.visible = magnet.k > 0.001 || on; }
  };
  function buildMagnet() {
    const R = earth.R, g = new T.Group(); scene.add(g);
    const line = new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
      vertexShader: 'attribute float aS; attribute float aU; varying float vS; varying float vU; void main(){ vS = aS; vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uT, uK; varying float vS; varying float vU; void main(){ float shell = fract(vS), p = fract(vU * 1.5 - uT * 0.10 + vS * 7.3); float pulse = smoothstep(0.0, 0.5, p) * smoothstep(1.0, 0.55, p); float grow = smoothstep(vU - 0.08, vU, uK * 1.1); vec3 c = mix(vec3(0.16, 1.0, 0.55), vec3(0.4, 0.45, 1.0), shell); gl_FragColor = vec4(c * (0.10 + 0.42 * pulse) * grow * uK * sin(vU * 3.14159), 1.0); }' });
    const pos = [], aS = [], aU = [], N = 64;
    [1.75, 2.5, 3.5].forEach((L, sh) => { for (let i = 0; i < 14; i++) { const a = (i + sh * 0.33) / 14 * Math.PI * 2, t0 = Math.asin(Math.sqrt(1 / L)); let pv = null; for (let k = 0; k <= N; k++) { const u = k / N, th = t0 + (Math.PI - 2 * t0) * u, r = R * L * Math.sin(th) * Math.sin(th), v = [Math.cos(a) * r * Math.sin(th), r * Math.cos(th), Math.sin(a) * r * Math.sin(th), u]; if (pv) { pos.push(pv[0], pv[1], pv[2], v[0], v[1], v[2]); aU.push(pv[3], v[3]); aS.push(i + sh * 0.45, i + sh * 0.45); } pv = v; } } });
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); lg.setAttribute('aS', new T.Float32BufferAttribute(aS, 1)); lg.setAttribute('aU', new T.Float32BufferAttribute(aU, 1)); g.add(new T.LineSegments(lg, line));
    // A curtain is an open cone standing on a circle near the pole; the shader folds and tears it.
    const cur = new T.ShaderMaterial({ uniforms: { uT: line.uniforms.uT, uK: line.uniforms.uK }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false,
      vertexShader: 'uniform float uT; varying vec2 vU; void main(){ vU = uv; vec3 p = position; float a = uv.x * 6.28318; float w = 0.055 * sin(a * 5.0 + uT * 0.5) + 0.035 * sin(a * 11.0 - uT * 0.8); p.xz *= 1.0 + w; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
      fragmentShader: 'uniform float uT, uK; varying vec2 vU; float h(float x){ return fract(sin(x * 91.7) * 4375.85); } float n(float x){ float i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(h(i), h(i + 1.0), f); } void main(){ float a = vU.x; float ray = 0.45 + 0.55 * n(a * 150.0 + uT * 0.9) * (0.5 + n(a * 47.0 - uT * 0.4)); float band = smoothstep(0.25, 0.75, n(a * 9.0 + uT * 0.12) * 0.6 + n(a * 21.0 - uT * 0.17) * 0.4); float y = vU.y; float v = smoothstep(0.0, 0.10, y) * pow(1.0 - y, 1.7); vec3 c = mix(vec3(0.12, 1.0, 0.45), vec3(0.65, 0.22, 1.0), smoothstep(0.25, 0.95, y)); gl_FragColor = vec4(c * ray * (0.25 + band) * v * uK * 1.25, 1.0); }' });
    for (const s of [1, -1]) for (const [lat, h] of [[66, 0.17], [71, 0.12]]) {
      const th = (90 - lat) * Math.PI / 180, r0 = R * 1.015 * Math.sin(th), y0 = R * 1.015 * Math.cos(th), k = 1 + h, m = new T.Mesh(new T.CylinderGeometry(r0 * k, r0, y0 * h, 220, 6, true), cur);
      m.position.y = s * (y0 + y0 * h / 2); if (s < 0) m.rotation.x = Math.PI; g.add(m);
    }
    magnet = { g, u: line.uniforms, k: 0, to: 0 };
  }
  function stepMagnet(dt) {
    if (!magnet || !magnet.g.visible) return; magnet.k += Math.sign(magnet.to - magnet.k) * Math.min(Math.abs(magnet.to - magnet.k), dt / 3.2);
    magnet.u.uT.value = clock; magnet.u.uK.value = magnet.k * Math.max(0, earth.dim * 1.6 - 0.6); magnet.g.position.copy(earth.group.position); magnet.g.rotation.y = earth.group.rotation.y;
    if (magnet.k <= 0 && !magnet.to) magnet.g.visible = false;
  }
  /* How long a returning piece takes to fly home (seconds; shorter for reduced motion). */
  S.earthPieceSpeed = function (i, dur) { const p = earth && earth.pieces[i]; if (p) p.animDur = dur; };
  function buildMoon() {
    const b = Wd.bodies.find(x => x.id === 'moon');
    const g = new T.Group(); g.position.set(b.x, 0, b.z);
    // Real relief: the sphere itself is pushed in and out by the height map, so craters bite the edge.
    const geo = new T.SphereGeometry(b.R, 224, 144), mh = canv.moonH, p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = Math.floor(uv.getX(i) * mh.w) % mh.w, y = Math.min(mh.h - 1, Math.floor((1 - uv.getY(i)) * mh.h)), k = 1 + mh.H[y * mh.w + x] * 0.8; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    const wrap = (c, srgb) => { const x = new T.CanvasTexture(c); if (srgb) x.encoding = T.sRGBEncoding; x.wrapS = T.RepeatWrapping; x.anisotropy = 8; return x; };
    const mm = wrap(canv.moon, true);
    moonMesh = new T.Mesh(geo, new T.MeshStandardMaterial({ map: mm, normalMap: wrap(canv.moonN), normalScale: new T.Vector2(1.5, 1.5), roughness: 1, emissive: 0x9fb8e0, emissiveMap: mm, emissiveIntensity: 0.07 }));
    g.add(moonMesh);
    g.add(new T.Mesh(new T.SphereGeometry(b.R * 1.03, 64, 40), fresnel(0xcfe0ff, 4, 0.14)));
    // Skim band: where a slingshot charges.
    const band = new T.Mesh(new T.RingGeometry(b.R + 1, b.R + b.band, 160, 1), new T.ShaderMaterial({ uniforms: { a: { value: b.R + 1 }, b: { value: b.R + b.band } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float a, b; varying vec2 vP; void main(){ float t = clamp((length(vP) - a) / (b - a), 0.0, 1.0), k = 0.22 * pow(t, 3.0) + 0.05 * smoothstep(0.03, 0.0, abs(fract(t * 4.0) - 0.5)); gl_FragColor = vec4(vec3(0.37, 0.94, 1.0) * k, k); }' }));
    band.rotation.x = -Math.PI / 2; g.add(band);
    const edge = new T.Mesh(new T.RingGeometry(b.R + b.band - 0.8, b.R + b.band, 128, 1), new T.MeshBasicMaterial({ color: 0x5ef0ff, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
    edge.rotation.x = -Math.PI / 2; g.add(edge); guides.push(band, edge);
    scene.add(g);
  }
  /* The flying puzzles' guide rings around the Moon and Pallas, and the Ark: films can put them away. */
  const guides = []; S.guides = on => guides.forEach(m => { m.visible = on; }); S.arkShow = on => { if (ark) ark.g.visible = on; }; S.loomShow = on => { if (loom) loom.visible = on; };
  function buildArk() {
    const a = Wd.ark;
    // The detailed model (js/arkmodel.js). The simple one below stays as a fallback.
    if (window.SG && SG.ArkModel) {
      const m = SG.ArkModel.build(T);
      m.g.position.set(a.x, 30, a.z); m.g.rotation.y = 0.35;
      scene.add(m.g);
      ark = m;
      return;
    }
    const g = new T.Group();
    g.position.set(a.x, 30, a.z);
    const hub = new T.Mesh(new T.CylinderGeometry(10, 10, 50, 24), metal(0xc9d3df)); g.add(hub);
    const spin = new T.Group(); g.add(spin);
    [60, 84].forEach((r, i) => {
      const ring = new T.Mesh(new T.TorusGeometry(r, 5 - i, 12, 72), metal(0xd7dee8, 0.45)); ring.rotation.x = Math.PI / 2; ring.position.y = i * 14 - 7; spin.add(ring);
      for (let k = 0; k < 36; k++) { const l = new T.Mesh(new T.BoxGeometry(2.4, 1.4, 2.4), emiss(k % 4 ? 0xffd39a : 0x5ef0ff, 2.2)); const q = (k / 36) * Math.PI * 2; l.position.set(Math.cos(q) * (r + 5), i * 14 - 7, Math.sin(q) * (r + 5)); spin.add(l); }
    });
    for (let i = 0; i < 6; i++) { const sp = new T.Mesh(new T.BoxGeometry(80, 2, 3), metal(0x8d99a8)); sp.rotation.y = (i * Math.PI) / 3; spin.add(sp); }
    const beacon = glowSprite(0x5ef0ff, 30); beacon.position.y = 32; g.add(beacon);
    scene.add(g);
    ark = { g, spin, beacon, update(dt) { spin.rotation.y += dt * 0.12; beacon.material.opacity = 0.5 + 0.5 * Math.sin(clock * 3); } };
  }
  /* The Ark's lights follow the campaign's ship status (power, greenhouse, tracking: 0..3). */
  S.arkStatus = function (st, snap) { if (ark && ark.setStatus) ark.setStatus(st, snap); };
  /* An asteroid: lumpy, cratered and smooth-shaded. detail 0 stays very light (for the
   * hundreds of far-off debris rocks); 1 and up are fine enough for close-ups. */
  const rockCache = new Map();
  function rockGeometry(seed, detail) {
    detail = detail === undefined ? 1 : detail;
    const key = seed + ':' + detail;
    if (rockCache.has(key)) return rockCache.get(key);
    const fine = detail > 0, geo = new T.IcosahedronGeometry(1, fine ? 5 + Math.min(3, detail) : 3);
    const p = geo.attributes.position, R = P.rng(seed), offs = [], craters = [], cuts = [];
    const N3 = (SG.EarthMap && SG.EarthMap.noise3) || (() => 0.5);
    const rv = () => new T.Vector3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize();
    for (let i = 0; i < 6; i++) offs.push([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1, R() * 0.3]);
    // A few craters, and 3-6 fracture planes that chip flat faces off the rock.
    if (fine) { const nc = 3 + Math.floor(R() * 3); for (let i = 0; i < nc; i++) craters.push([rv(), 0.12 + R() * 0.22, 0.05 + R() * 0.05]); }
    { const nk = (fine ? 3 : 2) + Math.floor(R() * 4); for (let i = 0; i < nk; i++) cuts.push([rv(), 0.74 + R() * 0.2]); }
    // Each rock has its own proportions: some long, some flat, none perfectly round.
    const ax = 0.92 + R() * 0.26, ay = 0.72 + R() * 0.18, az = 0.88 + R() * 0.2;
    const so = seed * 1.37;
    const smin = (a, b, k) => { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k)); return b + (a - b) * h - k * h * (1 - h); };
    // Colour: each rock gets its own family (grey-brown, cool grey, rusty, pale), soft dark patches,
    // darker crater floors with light rims, and slightly fresher, lighter fracture faces.
    const TINTS = [[1.0, 0.88, 0.76], [0.88, 0.9, 0.94], [1.0, 0.82, 0.68], [0.97, 0.93, 0.87], [0.93, 0.86, 0.78]];
    const tint = TINTS[Math.floor(hash(seed, 7, 3) * TINTS.length) % TINTS.length], col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const v = new T.Vector3(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      let s = 1; for (const o of offs) s += o[3] * Math.max(0, v.x * o[0] + v.y * o[1] + v.z * o[2]) ** 2;
      let alb, cav = 0, rim = 0, flat = 0;
      const n1 = N3(v.x * 2.2 + so, v.y * 2.2 + 3.1, v.z * 2.2 + 5.7), n2 = N3(v.x * 6 + 1.1, v.y * 6 + so, v.z * 6 + 2.3);
      s += (n1 - 0.5) * (fine ? 0.2 : 0.28) + (n2 - 0.5) * (fine ? 0.07 : 0.1);
      for (const [c, r, dep] of craters) {
        const t = Math.acos(Math.max(-1, Math.min(1, v.dot(c)))) / r;
        if (t < 1) { s -= dep * (1 - t * t); cav += (1 - t * t) * dep; } else if (t < 1.3) { const k = Math.sin((t - 1) / 0.3 * Math.PI); s += dep * 0.4 * k; rim += k * dep; }
      }
      const sPre = s;
      for (const [n, d] of cuts) {
        const dp = v.dot(n); if (dp < 0.05) continue;
        const lim = d / dp;
        flat = Math.max(flat, Math.max(0, Math.min(1, (s - lim) / 0.08 + 0.5)));
        s = smin(s, lim, fine ? 0.06 : 0.04);
      }
      if (fine) s += (N3(v.x * 16 + 4, v.y * 16 + 1, v.z * 16 + so) - 0.5) * 0.025;
      const a1 = N3(v.x * 3.3 + 7.7, v.y * 3.3 + so, v.z * 3.3 + 1.9), a2 = N3(v.x * 11 + so, v.y * 11 + 2.2, v.z * 11 + 8.8);
      alb = (fine ? 0.19 : 0.17) + (a1 - 0.5) * 0.22 + (a2 - 0.5) * 0.08;
      if (a1 > 0.58) alb *= 1 - (a1 - 0.58) * 1.6;                          // dark patches
      alb *= 1 - Math.min(0.45, cav * 5);                                   // crater floors
      alb += rim * 1.6;                                                     // crater rims
      alb *= 1 + flat * 0.14;                                               // fresh fracture faces
      alb *= 0.8 + 0.2 * Math.max(0, Math.min(1, (sPre - 0.82) / 0.3));     // hollows sit in shadow
      p.setXYZ(i, v.x * s * ax, v.y * s * ay, v.z * s * az);
      col[i * 3] = alb * tint[0]; col[i * 3 + 1] = alb * tint[1]; col[i * 3 + 2] = alb * tint[2];
    }
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    smoothNormals(geo);
    rockCache.set(key, geo);
    return geo;
  }
  /* Smooth normals for a non-indexed geometry: average the faces that share each corner. */
  function smoothNormals(geo) {
    const p = geo.attributes.position, n = p.count, acc = new Map(), keys = new Array(n);
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), fnm = new T.Vector3();
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      fnm.copy(c).sub(b).cross(a.clone().sub(b));
      for (let k = 0; k < 3; k++) {
        const j = i + k, key = Math.round(p.getX(j) * 1e4) + ',' + Math.round(p.getY(j) * 1e4) + ',' + Math.round(p.getZ(j) * 1e4);
        keys[j] = key; let v = acc.get(key); if (!v) acc.set(key, v = new T.Vector3()); v.add(fnm);
      }
    }
    const out = new Float32Array(n * 3);
    for (let j = 0; j < n; j++) { const v = acc.get(keys[j]).clone().normalize(); out[j * 3] = v.x; out[j * 3 + 1] = v.y; out[j * 3 + 2] = v.z; }
    geo.setAttribute('normal', new T.BufferAttribute(out, 3));
  }
  let pallasMesh = null;
  function buildBelt() {
    const b = Wd.bodies.find(x => x.id === 'pallas');
    const pal = pallasMesh = new T.Mesh(rockGeometry(31, 3), PR ? PR.rockMat : new T.MeshStandardMaterial({ map: tex.rock, roughness: 1 }));
    pal.scale.setScalar(b.R); pal.position.set(b.x, 0, b.z); scene.add(pal);
    // Decorative debris, above and below the play plane so it never blocks.
    // Six shapes (three detailed ones for the big rocks), each rock with its own shade: some dark
    // carbon-rich, some paler stony, some rusty, so the field never looks cloned.
    const boards = Object.values(Wd.puzzles || {}).filter(q => q.at && ['slide', 'relay', 'mirror', 'mend'].includes(q.type)).map(q => q.at);
    const N = 420, mat = PR ? PR.rockFlat : new T.MeshStandardMaterial({ map: tex.rock, roughness: 1, flatShading: true });
    const kinds = [[9, 0], [13, 0], [17, 0], [21, 1], [25, 1], [29, 1]].map(([sd, dt]) => ({ geo: rockGeometry(sd, dt), list: [] }));
    const m = new T.Matrix4(), q = new T.Quaternion(), R = P.rng(77), col = new T.Color();
    const SHADES = [[0.62, 0.6, 0.58], [0.85, 0.8, 0.74], [1.0, 0.95, 0.88], [0.95, 0.78, 0.64], [0.74, 0.76, 0.8], [1.08, 1.02, 0.96]];
    for (let i = 0; i < N; i++) {
      const a = R() * Math.PI * 2, r = 120 + R() * 900, s = 2 + Math.pow(R(), 3) * 18, px = b.x + 300 + Math.cos(a) * r, pz = b.z - 150 + Math.sin(a) * r * 0.7;
      let y = (R() < 0.5 ? -1 : 1) * (s + 14 + R() * 60);
      if (y > 0 && boards.some(q => Math.hypot(px - q.x, pz - q.z - 60) < 230)) y = -y - 30;   // nothing floats between the camera and a board
      q.setFromEuler(new T.Euler(R() * 6, R() * 6, R() * 6));
      m.compose(new T.Vector3(px, y, pz), q, new T.Vector3(s, s, s));
      const sh = SHADES[Math.floor(R() * SHADES.length)], k = 0.85 + R() * 0.25;
      kinds[(s > 7 ? 3 : 0) + Math.floor(R() * 3)].list.push([m.clone(), col.setRGB(sh[0] * k, sh[1] * k, sh[2] * k).clone()]);
    }
    for (const kd of kinds) {
      if (!kd.list.length) continue;
      const inst = new T.InstancedMesh(kd.geo, mat, kd.list.length);
      kd.list.forEach(([mm, cc], j) => { inst.setMatrixAt(j, mm); if (inst.setColorAt) inst.setColorAt(j, cc); });
      scene.add(inst);
    }
  }

  /* ---------- the asteroid Hammer (intro cutscene) ---------- */
  let hammer = null;
  const hammerT = { value: 0 };
  /* A battered iron mountain. The big shapes are real geometry; the grit is worked out per pixel, so it holds up
   * with the camera right against it. Whatever side leads is white hot, with fire showing through the cracks. */
  function hammerRock() {
    const g = new T.SphereGeometry(1, 200, 140), p = g.attributes.position, c = new Float32Array(p.count * 3), R = P.rng(91), v = new T.Vector3(), pits = [];
    for (let i = 0; i < 26; i++) { const u = R() * 2 - 1, a = R() * 6.283, r = Math.sqrt(1 - u * u); pits.push([r * Math.cos(a), u, r * Math.sin(a), 0.10 + Math.pow(R(), 2) * 0.42]); }
    const hs = (x, y, z) => { const q = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return q - Math.floor(q); }, mixf = (a, b, k) => a + (b - a) * k;
    const vn = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = q => q * q * (3 - 2 * q), a = s(x - i), b = s(y - j), e = s(z - k); return mixf(mixf(mixf(hs(i, j, k), hs(i + 1, j, k), a), mixf(hs(i, j + 1, k), hs(i + 1, j + 1, k), a), b), mixf(mixf(hs(i, j, k + 1), hs(i + 1, j, k + 1), a), mixf(hs(i, j + 1, k + 1), hs(i + 1, j + 1, k + 1), a), b), e); };
    const n3 = (x, y, z) => vn(x, y, z) * 0.55 + vn(x * 2.1 + 5, y * 2.1, z * 2.1) * 0.28 + vn(x * 4.3, y * 4.3 + 7, z * 4.3) * 0.17;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize(); const x = v.x, y = v.y, z = v.z;
      const big = n3(x * 1.2 + 3, y * 1.2 + 8, z * 1.2 + 1) - 0.5, rid = 1 - Math.abs(2 * n3(x * 2.4 + 9, y * 2.4 + 2, z * 2.4 + 5) - 1), fine = n3(x * 7 + 4, y * 7, z * 7 + 6) - 0.5;
      let r = 1 + big * 0.62 + (rid - 0.6) * 0.30 + fine * 0.13, dark = 0;
      for (const q of pits) { const d = Math.acos(Math.max(-1, Math.min(1, x * q[0] + y * q[1] + z * q[2]))) / q[3]; if (d < 1.35) { const k = d < 1 ? (d * d - 1) * 0.42 : 0.10 * (1.35 - d) / 0.35; r += k * q[3]; if (d < 1) dark = Math.max(dark, (1 - d) * 0.5); } }
      v.multiplyScalar(r * 18.5); p.setXYZ(i, v.x * 1.12, v.y * 0.92, v.z); const s = 0.55 + rid * 0.5 - dark * 0.5; c[i * 3] = s; c[i * 3 + 1] = s * (0.86 + 0.1 * fine); c[i * 3 + 2] = s * (0.76 + 0.2 * big);
    }
    // Close the seam where the sphere's two edges meet, so no line shows down one side.
    const W1 = 201; for (let y = 0; y <= 140; y++) { const a = y * W1, b = a + 200; p.setXYZ(b, p.getX(a), p.getY(a), p.getZ(a)); }
    g.setAttribute('color', new T.BufferAttribute(c, 3)); g.computeVertexNormals(); const N = g.attributes.normal; for (let y = 0; y <= 140; y++) { const a = y * W1, b = a + 200; v.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
    const m = new T.MeshStandardMaterial({ color: 0x1d1a18, vertexColors: true, roughness: 0.94, metalness: 0.12 }), u = m.userData.u = { dir: { value: new T.Vector3(1, 0, 0) }, ht: hammerT };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uDir: u.dir, uHt: u.ht });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHp; varying vec3 vHn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHp = position / 18.5; vHn = mat3(modelMatrix) * normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 uDir; uniform float uHt; varying vec3 vHp; varying vec3 vHn; float hh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float hn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(hh(i), hh(i+vec3(1,0,0)), f.x), mix(hh(i+vec3(0,1,0)), hh(i+vec3(1,1,0)), f.x), f.y), mix(mix(hh(i+vec3(0,0,1)), hh(i+vec3(1,0,1)), f.x), mix(hh(i+vec3(0,1,1)), hh(i+vec3(1,1,1)), f.x), f.y), f.z); }
        float grit(vec3 p){ float a = 1.0 - abs(2.0 * hn(p * 7.0) - 1.0); return a * 0.60 + hn(p * 15.0) * 0.28 + hn(p * 31.0) * 0.12; }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float g0 = grit(vHp); { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1), bx = dFdx(g0) * 1.3, by = dFdy(g0) * 1.3; vec3 gr = sign(det) * (bx * r1 + by * r2); normal = normalize(abs(det) * normal - gr); }
        diffuseColor.rgb *= 0.45 + 0.85 * g0;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 q = vHp * 2.6 + 0.35 * vec3(hn(vHp * 5.0), hn(vHp * 5.0 + 4.0), hn(vHp * 5.0 + 8.0)); float lead = dot(normalize(vHn), uDir), a = abs(hn(q) - 0.5), b = abs(hn(q * 2.3 + 11.0) - 0.5), open = smoothstep(0.30, 0.72, hn(vHp * 1.7 + 3.0) + 0.30 * lead), w = 0.020 + 0.022 * max(lead, 0.0);
          float line = max(1.0 - smoothstep(0.0, w, a), 0.7 * (1.0 - smoothstep(0.0, w * 1.2, b))) * open, halo = (1.0 - smoothstep(0.0, 0.13, a)) * open, pulse = 0.75 + 0.25 * sin(uHt * 5.0 + vHp.x * 6.0);
          float hot = smoothstep(0.05, 1.10, lead + 0.45 * (hn(vHp * 3.0 + vec3(0.0, uHt * 0.5, 0.0)) - 0.5)), gap = 1.0 - smoothstep(0.0, 0.05 + 0.05 * hot, min(a, b * 1.6)), heat = hot * gap * gap * gap;   // black crust, with fire only down in the gaps
          totalEmissiveRadiance += (vec3(0.42, 0.045, 0.004) * halo * 0.6 + mix(vec3(1.0, 0.20, 0.02), vec3(1.0, 0.74, 0.34), line * line) * line * 1.7) * pulse + mix(vec3(0.75, 0.06, 0.004), vec3(1.25, 0.52, 0.12), heat) * heat * 1.5 + vec3(0.075, 0.008, 0.001) * hot * hot * (0.3 + 1.2 * g0); }`);
    };
    return new T.Mesh(g, m);
  }
  S.asteroid = function (o) {
    if (!o) { if (hammer) hammer.visible = false; return; }
    if (!hammer) {
      hammer = new T.Group();
      // A battered iron mountain, cracked and glowing, with a hot shell on its leading side and a long torn tail.
      const rock = hammerRock(); hammer.add(rock); hammer.userData.rock = rock;
      hammer.add(glowSprite(0xff7a2a, 84));
      const tail = new T.Group(); hammer.add(tail); hammer.userData.tail = tail;
      const flow = (rad, len, col, k, sp) => {
        const geo = new T.CylinderGeometry(rad, rad * 0.35, len, 48, 24, true); geo.translate(0, -len / 2 + rad * 0.55, 0);
        const m = new T.Mesh(geo, new T.ShaderMaterial({ uniforms: { t: hammerT, len: { value: len }, col: { value: new T.Color(col) }, k: { value: k }, sp: { value: sp } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false,
          vertexShader: 'varying float vL; varying float vA; varying float vF; uniform float len; void main(){ vL = 1.0 - uv.y; vA = uv.x * 6.28318; vec3 n = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
          fragmentShader: `varying float vL; varying float vA; varying float vF; uniform float t, k, sp; uniform vec3 col;
            float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
            void main(){ vec2 q = vec2(cos(vA) * 3.0 + sin(vA) * 5.0, vL * 5.0 - t * sp); float s = n(q * vec2(2.2, 1.0)) * 0.6 + n(q * vec2(6.0, 2.4)) * 0.4;
              float a = smoothstep(0.15 + vL * 0.35, 0.8, s) * pow(1.0 - vL, 1.3) * smoothstep(0.0, 0.03, vL) * pow(vF, 1.2) * k; gl_FragColor = vec4(mix(vec3(1.0, 0.86, 0.55), col, smoothstep(0.0, 0.3, vL)), min(a, 1.0)); }` }));
        tail.add(m);
      };
      flow(19, 300, 0xff6a1e, 0.8, 5); flow(24, 220, 0xff3a10, 0.55, 3.4); flow(12, 360, 0xff9040, 0.7, 7);
      // The air of its own burning: a loose, streaming cap on the leading side.
      const shell = new T.Mesh(new T.SphereGeometry(24.5, 64, 40, 0, Math.PI * 2, 0, Math.PI * 0.62), new T.ShaderMaterial({ uniforms: { t: hammerT }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
        vertexShader: 'varying vec3 vP; varying float vF; void main(){ vP = position / 24.5; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
        fragmentShader: `uniform float t; varying vec3 vP; varying float vF; float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
          float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
          void main(){ vec3 q = vec3(normalize(vP.xz + 1e-4) * 4.0, vP.y * 3.0 + t * 2.6); float s = n(q) * 0.55 + n(q * vec3(2.6, 2.6, 1.4) + 7.0) * 0.45, front = smoothstep(-0.35, 1.0, vP.y), a = smoothstep(0.30, 0.95, s) * (0.25 + 0.75 * front) * smoothstep(0.0, 0.55, vF) * smoothstep(-0.36, 0.05, vP.y); gl_FragColor = vec4(mix(vec3(1.0, 0.28, 0.05), vec3(1.0, 0.75, 0.42), a * front) * a * 0.62, 1.0); }` })); tail.add(shell);
      const R = P.rng(5), bits = new T.InstancedMesh(rockGeometry(9, 0), PR ? PR.rockFlat : new T.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 }), 36), M4 = new T.Matrix4(), q = new T.Quaternion();
      for (let i = 0; i < 36; i++) { const a = R() * 6.28, d = 8 + R() * 20, s = 0.6 + Math.pow(R(), 3) * 3.4; bits.setMatrixAt(i, M4.compose(new T.Vector3(Math.cos(a) * d, -14 - R() * 150, Math.sin(a) * d), q.setFromEuler(new T.Euler(R() * 6, R() * 6, 0)), new T.Vector3(s, s, s))); bits.setColorAt(i, new T.Color(0.75, 0.6, 0.5)); }   // rockFlat is shared with the belt, whose rocks are tinted, so these need a tint too
      tail.add(bits);
      scene.add(hammer);
    }
    hammer.visible = true;
    hammer.position.set(o.x, o.y, o.z); hammer.scale.setScalar(o.s || 1);
    const d = new T.Vector3(o.dx, o.dy, o.dz).normalize();
    hammer.userData.tail.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d);
    const w = clock * 0.42 / Math.sqrt(o.s || 1); hammer.userData.rock.rotation.set(w, w * 0.7, 0.4); hammer.userData.rock.material.userData.u.dir.value.copy(d); hammerT.value = clock;
  };

  /* ---------- the player's tug ---------- */
  function buildRocket(color) {
    const col = new T.Color(color), hullCol = col.clone().lerp(new T.Color(0xffffff), 0.55);
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const prof = [[0, 3.1], [0.3, 2.6], [0.58, 1.7], [0.72, 0.6], [0.72, -0.6], [0.6, -1.3], [0.45, -1.55], [0, -1.55]].map(p => new T.Vector2(p[0], p[1]));
    const hull = new T.Mesh(new T.LatheGeometry(prof, 20), metal(hullCol.getHex(), 0.32)); hull.rotation.z = -Math.PI / 2; body.add(hull);
    const stripe = new T.Mesh(new T.CylinderGeometry(0.735, 0.735, 0.5, 20, 1, true), emiss(col.getHex(), 1.8)); stripe.rotation.z = Math.PI / 2; stripe.position.x = 0.2; body.add(stripe);
    const glass = new T.Mesh(new T.SphereGeometry(0.5, 16, 10), new T.MeshStandardMaterial({ color: 0x0a1830, metalness: 0.9, roughness: 0.12, emissive: 0x0a2840 }));
    glass.scale.set(1.3, 0.62, 0.72); glass.position.set(1.05, 0.42, 0); body.add(glass);
    // Tug clamp arms at the nose.
    for (const sgn of [1, -1]) { const arm = new T.Mesh(new T.BoxGeometry(1.4, 0.25, 0.25), metal(0xffd166, 0.4)); arm.position.set(3.2, 0, sgn * 0.55); arm.rotation.y = sgn * 0.5; body.add(arm); }
    const wingShape = new T.Shape(); wingShape.moveTo(0.6, 0); wingShape.lineTo(-1.3, 0); wingShape.lineTo(-1.6, 1.6); wingShape.lineTo(-0.9, 1.6); wingShape.lineTo(0.6, 0);
    const wingGeo = new T.ExtrudeGeometry(wingShape, { depth: 0.12, bevelEnabled: false });
    for (const sgn of [1, -1]) {
      const w = new T.Mesh(wingGeo, metal(col.clone().multiplyScalar(0.75).getHex(), 0.45)); w.rotation.x = sgn * Math.PI / 2; w.position.set(-0.1, sgn > 0 ? -0.06 : 0.06, sgn * 0.5); body.add(w);
      const tip = new T.Mesh(new T.BoxGeometry(0.75, 0.16, 0.14), emiss(col.getHex(), 2.2)); tip.position.set(-1.25, 0, sgn * 2.1); body.add(tip);
    }
    const noz = new T.Mesh(new T.CylinderGeometry(0.42, 0.62, 0.6, 16, 1, true), metal(0x3a3f48, 0.5)); noz.rotation.z = Math.PI / 2; noz.position.x = -1.85; body.add(noz);
    const flameMat = new T.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    const flame = new T.Mesh(new T.ConeGeometry(0.5, 3, 14, 1, true), flameMat); flame.geometry.translate(0, -1.5, 0); flame.rotation.z = Math.PI / 2; flame.position.x = -2.05; body.add(flame);
    const core = new T.Mesh(new T.ConeGeometry(0.26, 1.6, 10, 1, true), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    core.geometry.translate(0, -0.8, 0); core.rotation.z = Math.PI / 2; core.position.x = -2.05; body.add(core);
    const glow = glowSprite(0xffb060, 6); glow.position.x = -2.4; body.add(glow);
    const retroL = glowSprite(0x9fe9ff, 1.6), retroR = glowSprite(0x9fe9ff, 1.6); retroL.position.set(2.0, 0, 0.6); retroR.position.set(2.0, 0, -0.6); body.add(retroL); body.add(retroR);
    const rcsL = glowSprite(0xdff8ff, 1.2), rcsR = glowSprite(0xdff8ff, 1.2); rcsL.position.set(1.6, 0, 0.8); rcsR.position.set(1.6, 0, -0.8); body.add(rcsL); body.add(rcsR);
    const shield = new T.Mesh(new T.SphereGeometry(3.6, 24, 16), fresnel(0x7fe9ff, 1.8, 0)); shield.scale.set(1.25, 0.8, 0.9); body.add(shield);
    const nav = glowSprite(color, 7); nav.position.y = 1.2; body.add(nav);
    g.rotation.order = 'YXZ';
    return { g, body, flame, core, glow, flameMat, retroL, retroR, rcsL, rcsR, shield, nav };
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
  const tierCol = [0xffa040, 0x6fb6ff, 0xffa030, 0xd06bff];
  /* st: {x, z, h, thrust, retro, steer, boost (tier), bump, towing, visible, scale, y} */
  S.ship = function (st, dt) {
    const s = ship; if (auroraTrail) s.trail.col.setHSL(0.45 + 0.35 * Math.sin(clock * 0.9), 0.9, 0.62);
    s.g.visible = st.visible !== false; s.trail.mesh.visible = s.g.visible && st.trail !== false;
    if (!s.g.visible) { s.trail.pts.length = 0; return; }
    const bob = Math.sin(clock * 2) * 0.15;
    s.g.position.set(st.x, (st.y || 0.4) + bob, st.z);
    s.g.rotation.set(st.bank || 0, -st.h, st.pitch || 0);
    s.g.scale.setScalar(st.scale || 1);
    const th = st.thrust || 0, bt = st.boost || 0, flick = 0.85 + Math.random() * 0.3, L = (0.25 + th * 1.0 + (bt ? 1.1 : 0)) * flick;
    if (s.update) {
      s.update(dt || 0.016, { thrust: th, retro: st.retro || 0, steer: st.steer || 0, boost: bt, bump: st.bump || 0, towing: !!st.towing, clamp: st.clamp || 0, pull: !!st.pull });
      s.marker.material.opacity = st.marker === 0 ? 0 : 0.45;
    } else {
    s.flame.scale.set(1 + (bt ? 0.35 : 0), L, 1 + (bt ? 0.35 : 0)); s.core.scale.set(1, 0.4 + th * 0.8 + (bt ? 0.7 : 0), 1);
    s.flame.visible = s.core.visible = L > 0.3;
    const fc = tierCol[bt > 0 ? bt : 0]; s.flameMat.color.setHex(fc); s.glow.material.color.setHex(fc);
    s.glow.scale.setScalar(1.2 + th * 3.6 + (bt ? 5 : 0)); s.glow.material.opacity = 0.35 + th * 0.5 + (bt ? 0.3 : 0);
    const rt = st.retro || 0; s.retroL.material.opacity = s.retroR.material.opacity = rt * (0.7 + Math.random() * 0.3);
    const steer = st.steer || 0; s.rcsL.material.opacity = Math.max(0, -steer) * 0.8; s.rcsR.material.opacity = Math.max(0, steer) * 0.8;
    s.shield.material.uniforms.intensity.value = (st.bump || 0) * 1.6 + (st.towing ? 0.25 : 0);
    }
    const fc = tierCol[bt > 0 ? bt : 0], nozzle = s.update ? 2.9 : 2.4;
    const tr = s.trail; tr.acc += dt || 0.016;
    if (tr.acc > 0.035) { tr.acc = 0; tr.pts.unshift({ x: st.x - Math.cos(st.h) * nozzle * (st.scale || 1), z: st.z - Math.sin(st.h) * nozzle * (st.scale || 1), b: bt ? 1 : 0.3 + th * 0.35 }); if (tr.pts.length > tr.N) tr.pts.pop(); }
    const pos = tr.mesh.geometry.attributes.position.array, colr = tr.mesh.geometry.attributes.color.array, n = tr.pts.length, c = bt ? new T.Color(fc) : tr.col;
    for (let k = 0; k < tr.N; k++) {
      const p = tr.pts[Math.min(k, n - 1)] || { x: st.x, z: st.z, b: 0 }, q = tr.pts[Math.min(k + 1, n - 1)] || p;
      let dx = p.x - q.x, dz = p.z - q.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const f = k / tr.N, w = ((1 - f) * 0.3 + 0.06) * (p.b > 0.9 ? 1.8 : 1), a = k < n ? (1 - f) * (1 - f) * p.b * 0.45 : 0;
      pos[k * 6] = p.x - dz * w; pos[k * 6 + 1] = 0.3; pos[k * 6 + 2] = p.z + dx * w; pos[k * 6 + 3] = p.x + dz * w; pos[k * 6 + 4] = 0.3; pos[k * 6 + 5] = p.z - dx * w;
      for (let j = 0; j < 2; j++) { colr[k * 6 + j * 3] = c.r * a; colr[k * 6 + j * 3 + 1] = c.g * a; colr[k * 6 + j * 3 + 2] = c.b * a; }
    }
    tr.mesh.geometry.attributes.position.needsUpdate = true; tr.mesh.geometry.attributes.color.needsUpdate = true;
    dust.vx = st.vx || 0; dust.vz = st.vz || 0;
  };
  S.clearTrail = () => { ship.trail.pts.length = 0; };
  /* The tug's paint (hangar). hex: accent colour; aurora: the trail runs through the colours of the northern lights. */
  let auroraTrail = false, paintNow = 0x5ef0ff;
  S.shipPaint = function (hex, aurora) {
    auroraTrail = !!aurora; if (!ship) return;
    if (hex !== paintNow && ship.setColor) { ship.setColor(hex); if (ship.marker) ship.marker.material.color.setHex(hex); }
    paintNow = hex; ship.trail.col.setHex(hex);
  };

  /* ---------- pieces, rocks and Loom hardware ---------- */
  const fragMats = {};
  function fragMat(kind) {
    if (fragMats[kind]) return fragMats[kind];
    const m = {
      crust: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }),
      mantle: () => new T.MeshStandardMaterial({ color: 0xd2652e, emissive: 0x5a1800, roughness: 0.8, flatShading: true }),
      core: () => new T.MeshStandardMaterial({ color: 0x4a4648, emissive: 0x6a2a08, metalness: 0.7, roughness: 0.35, flatShading: true }),
      iron: () => new T.MeshStandardMaterial({ color: 0x2a2624, metalness: 0.85, roughness: 0.25, flatShading: true }),
      earth: () => new T.MeshStandardMaterial({ color: 0xbfb8ad, roughness: 0.85, flatShading: true }),
      chondrite: () => new T.MeshStandardMaterial({ color: 0x77736c, roughness: 1, flatShading: true }),
      rock: () => PR ? PR.rockMat : new T.MeshStandardMaterial({ map: tex.rock, bumpMap: tex.rock, bumpScale: 0.6, roughness: 0.95, metalness: 0.02 }),
    }[kind] || (() => new T.MeshStandardMaterial({ color: 0x888888 }));
    return (fragMats[kind] = m());
  }
  /* A chunk of Earth: green and blue on top, brown rock and glowing mantle below. */
  function fragMesh(kind, r, seed) {
    if (PR) return PR.chunk(kind, r, seed);
    const geo = rockGeometry(seed || 3, 1).clone();
    if (kind === 'crust') {
      const p = geo.attributes.position, col = [];
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), n = hash(Math.round(p.getX(i) * 9), Math.round(p.getZ(i) * 9), seed || 3);
        if (y > 0.3) { if (n > 0.45) col.push(0.25, 0.55, 0.22); else col.push(0.15, 0.35, 0.7); }
        else if (y > -0.2) col.push(0.45, 0.33, 0.24); else col.push(0.9, 0.35, 0.1);
      }
      geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    }
    const m = new T.Mesh(geo, fragMat(kind)); m.scale.setScalar(r);
    const g = new T.Group(); g.add(m);
    if (kind === 'mantle' || kind === 'core') { const gl = glowSprite(0xff7a30, r * 4); gl.material.opacity = 0.5; g.add(gl); }
    g.userData.mesh = m;
    return g;
  }
  function flatRing(r, color, w) {
    const m = new T.Mesh(new T.RingGeometry(r - (w || 1.2), r, 64), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2;
    return m;
  }
  function catcherMesh(r, color) {
    const g = new T.Group();
    const ring = flatRing(r, color || 0x5ef0ff, 1.6); g.add(ring);
    const disc = new T.Mesh(new T.CircleGeometry(r, 48), new T.MeshBasicMaterial({ color: color || 0x5ef0ff, transparent: true, opacity: 0.07, side: T.DoubleSide, depthWrite: false, toneMapped: false }));
    disc.rotation.x = -Math.PI / 2; g.add(disc);
    const spin = new T.Group(); g.add(spin);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, py = new T.Mesh(new T.CylinderGeometry(0.6, 0.9, 6, 8), metal(0xc9d3df)); py.position.set(Math.cos(a) * (r + 2), 1.5, Math.sin(a) * (r + 2)); spin.add(py);
      const tip = glowSprite(color || 0x5ef0ff, 5); tip.position.set(Math.cos(a) * (r + 2), 5, Math.sin(a) * (r + 2)); spin.add(tip);
    }
    g.userData.spin = spin; g.userData.ring = ring;
    return g;
  }
  function addLabelAnchor(obj, label) { obj.userData.label = label; return obj; }

  /* Build everything a flying puzzle needs. */
  const fobj = { frags: [], rocks: [], catcher: null, shelters: [], shadows: [], beacons: [], pads: [], sling: null, arm: null };
  S.flightSet = function (def) {
    S.clear();
    if (!def) return;
    const g = def.goal || {};
    (def.frags || []).forEach((f, i) => { const m = fragMesh(f.kind || 'crust', f.r * (f.heavy ? 1.6 : 1.45), 11 + i * 7); flightGroup.add(m); fobj.frags.push(m); });
    (def.rocks || []).forEach((r, i) => { const m = fragMesh(r.kind, r.r * 1.4, 40 + i * 5); flightGroup.add(m); const ring = flatRing(r.r + 6, 0x7dffb2, 0.6); ring.position.y = 0.2; m.add(ring); m.userData.ring = ring; fobj.rocks.push(m); });
    const c = g.catcher || def.catcher;
    if (c) { fobj.catcher = PR ? PR.catcher(c.r) : catcherMesh(c.r); fobj.catcher.position.set(c.x, 0, c.z); flightGroup.add(fobj.catcher); }
    (def.shelters || []).forEach((s, i) => {
      const m = new T.Mesh(rockGeometry(60 + i, 2), fragMat('rock')); m.scale.setScalar(s.r); m.position.set(s.x, 0, s.z); flightGroup.add(m); fobj.shelters.push(m);
      const d = def.flares.dir, L = 170, w = s.r * 1.84;
      const sh = new T.Mesh(new T.PlaneGeometry(w, L), new T.MeshBasicMaterial({ color: 0x0a1a2a, transparent: true, opacity: 0.55, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2; sh.rotation.z = -Math.atan2(d[0], d[1]); sh.position.set(s.x + d[0] * L / 2, -0.4, s.z + d[1] * L / 2); flightGroup.add(sh);
      const edge = new T.LineSegments(new T.EdgesGeometry(new T.PlaneGeometry(w, L)), new T.LineBasicMaterial({ color: 0x5ef0ff, transparent: true, opacity: 0.35, toneMapped: false }));
      edge.rotation.copy(sh.rotation); edge.position.copy(sh.position); edge.position.y = -0.3; flightGroup.add(edge);
      fobj.shadows.push(sh);
    });
    if (def.lanes) {
      const n = def.lanes.reduce((a, L) => a + Math.ceil((def.laneX[1] - def.laneX[0]) / L.gap), 0);
      laneMesh = new T.InstancedMesh(rockGeometry(5, 1), fragMat('rock'), n); laneMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      flightGroup.add(laneMesh);
      def.lanes.forEach(L => { const strip = new T.Mesh(new T.PlaneGeometry(def.laneX[1] - def.laneX[0], 22), new T.MeshBasicMaterial({ color: 0xff6b5a, transparent: true, opacity: 0.07, depthWrite: false })); strip.rotation.x = -Math.PI / 2; strip.position.set((def.laneX[0] + def.laneX[1]) / 2, -0.5, L.z); flightGroup.add(strip); });
    }
    if (def.sling) {
      const s = def.sling, hub = PR ? PR.slingHub() : new T.Mesh(new T.CylinderGeometry(3, 4, 14, 16), metal(0xc9d3df)); hub.position.set(s.cx, 0, s.cz); flightGroup.add(hub); fobj.hub = hub;
      const top = glowSprite(0xffd166, 12); top.position.set(s.cx, PR ? 11 : 8, s.cz); flightGroup.add(top);
      const ring = flatRing(s.R + 9, 0xffd166, 0.5); ring.position.set(s.cx, 0.1, s.cz); flightGroup.add(ring);
      fobj.arm = new T.Mesh(new T.BoxGeometry(1, 1, 1), PR ? new T.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }) : metal(0xffd166, 0.4)); flightGroup.add(fobj.arm);
      fobj.sling = s;
    }
    if (def.pads) {
      def.pads.forEach((p, i) => {
        let r, b;
        if (PR) { const pd = PR.pad(0xc59bff); pd.g.position.set(p.x, 0, p.z); flightGroup.add(pd.g); r = pd.ring; b = PR.gravBeacon(0xc59bff); b.position.set(p.x, 4, p.z); }
        else { r = flatRing(7, 0xc59bff, 1); r.position.set(p.x, 0.2, p.z); flightGroup.add(r); b = new T.Group(); const core = new T.Mesh(new T.SphereGeometry(3.2, 24, 16), emiss(0xc59bff, 2.4)); b.add(core); b.add(glowSprite(0xc59bff, 26)); const wave = flatRing(14, 0xc59bff, 0.6); b.add(wave); b.userData.wave = wave; b.position.set(p.x, 1, p.z); }
        b.visible = false; flightGroup.add(b); fobj.pads.push(r); fobj.beacons.push(b);
      });
      const L = def.launch, rail = PR ? PR.launcher(26) : new T.Mesh(new T.BoxGeometry(26, 2, 4), metal(0x8d99a8)); rail.position.set(L.x, 0, L.z); rail.rotation.y = -Math.atan2(L.vz, L.vx); rail.position.x -= Math.cos(Math.atan2(L.vz, L.vx)) * 13; rail.position.z -= Math.sin(Math.atan2(L.vz, L.vx)) * 13; flightGroup.add(rail);
      const f = fragMesh('crust', 4.5, 77); f.position.set(L.x, 1, L.z); flightGroup.add(f); fobj.frags.push(f);
    }
  };
  S.clear = function () {
    while (flightGroup.children.length) flightGroup.remove(flightGroup.children[0]);
    fobj.frags = []; fobj.rocks = []; fobj.catcher = null; fobj.shelters = []; fobj.shadows = []; fobj.beacons = []; fobj.pads = []; fobj.sling = null; fobj.arm = null; fobj.hub = null;
    laneMesh = null;
    S.boardClear();
    S.setPrediction(null); S.setPath(null); S.setTether(null);
    flareGlow.material.opacity = 0;
  };
  /* Per-frame state of a flying puzzle. o: {frags:[{x,z,delivered,hidden}], rocks:[{x,z,scanned,wrong}], lanes:[...], flare, beacons:[bool], launched:{x,z}} */
  S.flightUpdate = function (o, dt) {
    (o.frags || []).forEach((f, i) => {
      const m = fobj.frags[i]; if (!m) return;
      m.visible = !f.delivered && !f.hidden;
      m.position.set(f.x, 0.6 + Math.sin(clock * 1.5 + i) * 0.3, f.z);
      m.userData.mesh.rotation.y += dt * 0.3; m.userData.mesh.rotation.x += dt * 0.17;
    });
    (o.rocks || []).forEach((r, i) => {
      const m = fobj.rocks[i]; if (!m) return;
      m.position.set(r.x, 0.6, r.z); m.userData.mesh.rotation.y += dt * 0.2;
      m.userData.ring.material.color.setHex(r.wrong ? 0xff6b5a : r.scanned ? 0x7dffb2 : 0x9fb3c8);
      m.userData.ring.material.opacity = r.wrong ? 0.5 : 0.85;
    });
    if (fobj.catcher) { fobj.catcher.userData.spin.rotation.y += dt * (PR ? 0.25 : 0.6); const k = 1 + Math.sin(clock * 4) * 0.04; fobj.catcher.userData.ring.scale.set(k, k, 1); if (fobj.catcher.userData.tick) fobj.catcher.userData.tick(dt, clock); }
    for (const b of fobj.beacons) if (b.visible && b.userData.tick) b.userData.tick(dt, clock);
    if (fobj.hub && fobj.hub.userData.head && o.ship && fobj.sling) fobj.hub.userData.head.rotation.y = -Math.atan2(o.ship.z - fobj.sling.cz, o.ship.x - fobj.sling.cx);
    if (laneMesh && o.lanes) {
      const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3();
      o.lanes.forEach((k, i) => { e.set(clock * 0.4 + i, clock * 0.3 + i * 2, 0); q.setFromEuler(e); v.set(k.x, 0.5, k.z); sc.setScalar(k.r); m.compose(v, q, sc); laneMesh.setMatrixAt(i, m); });
      laneMesh.instanceMatrix.needsUpdate = true;
    }
    if (o.flare) {
      const want = o.flare.phase === 'burn' ? 0.22 + Math.sin(clock * 12) * 0.03 : o.flare.phase === 'warn' ? 0.05 + 0.05 * Math.sin(clock * 8) : 0;
      flareGlow.material.opacity += (want - flareGlow.material.opacity) * Math.min(1, dt * 6);
      flareGlow.position.x = cam.look.x; flareGlow.position.z = cam.look.z;
      sunLight.color.setHex(o.flare.phase === 'burn' ? 0xffb070 : 0xfff0dc);
    } else if (flareGlow.material.opacity > 0) { flareGlow.material.opacity = 0; sunLight.color.setHex(0xfff0dc); }
    if (o.beacons) o.beacons.forEach((on, i) => { const b = fobj.beacons[i]; if (!b) return; b.visible = on; if (on) { const k = 1 + ((clock * 0.8 + i * 0.3) % 1) * 2.2; b.userData.wave.scale.set(k, k, 1); b.userData.wave.material.opacity = 0.8 * (1 - ((clock * 0.8 + i * 0.3) % 1)); } fobj.pads[i].material.opacity = on ? 0.2 : 0.9; });
    if (o.launched && fobj.frags[0]) { fobj.frags[0].position.set(o.launched.x, 1, o.launched.z); }
    if (fobj.sling && fobj.arm && o.ship) {
      const s = fobj.sling, dx = o.ship.x - s.cx, dz = o.ship.z - s.cz, L = Math.hypot(dx, dz);
      fobj.arm.scale.set(L, 0.8, 0.8); fobj.arm.position.set(s.cx + dx / 2, 0.4, s.cz + dz / 2); fobj.arm.rotation.y = -Math.atan2(dz, dx);
    }
  };

  /* ---------- grid boards ---------- */
  let board = null;
  S.boardClear = function () { while (boardGroup.children.length) boardGroup.remove(boardGroup.children[0]); ents.clear(); beamPool = []; board = null; cursor = null; deckObj = null; };
  /* Lay out a board of w×h cells centred on (cx, cz). Returns cell→world helpers. */
  S.boardSet = function (cx, cz, w, h, opt) {
    S.boardClear();
    const C = S.CELL, ox = cx - (w - 1) * C / 2, oz = cz - (h - 1) * C / 2;
    board = { cx, cz, w, h, ox, oz, C };
    if (opt && opt.bare) return board;   // the caller draws its own board (mendview.js)
    if (PR) {
      deckObj = PR.deck(cx, cz, w, h, opt); boardGroup.add(deckObj);
      cursor = PR.cursor(); cursor.visible = false; boardGroup.add(cursor);
      return board;
    }
    const plate = new T.Mesh(new T.BoxGeometry(w * C + 6, 1, h * C + 6), new T.MeshStandardMaterial({ color: 0x0a1626, metalness: 0.3, roughness: 0.6, transparent: true, opacity: 0.82 }));
    plate.position.set(cx, -1.2, cz); boardGroup.add(plate);
    const gtex = tex.grid.clone(); gtex.needsUpdate = true; gtex.wrapS = gtex.wrapT = T.RepeatWrapping; gtex.repeat.set(w, h);
    const grid = new T.Mesh(new T.PlaneGeometry(w * C, h * C), new T.MeshBasicMaterial({ map: gtex, transparent: true, opacity: (opt && opt.gridAlpha) || 0.5, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending }));
    grid.rotation.x = -Math.PI / 2; grid.position.set(cx, -0.6, cz); boardGroup.add(grid);
    const frame = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(w * C + 6, 1, h * C + 6)), new T.LineBasicMaterial({ color: 0x5ef0ff, transparent: true, opacity: 0.6, toneMapped: false }));
    frame.position.copy(plate.position); boardGroup.add(frame);
    cursor = flatRing(C * 0.55, 0xffffff, 0.8); cursor.visible = false; boardGroup.add(cursor);
    return board;
  };
  S.cellPos = (x, y) => ({ x: board.ox + x * board.C, z: board.oz + y * board.C });
  S.cellAt = function (wx, wz) { if (!board) return null; const x = Math.round((wx - board.ox) / board.C), y = Math.round((wz - board.oz) / board.C); return { x, y, inside: x >= 0 && y >= 0 && x < board.w && y < board.h }; };
  S.boardCursor = function (x, y, color) { if (!cursor) return; if (x === null || x === undefined) { cursor.visible = false; return; } const p = S.cellPos(x, y); cursor.visible = true; cursor.position.set(p.x, 0.4, p.z); cursor.material.color.setHex(color || 0xffffff); };

  function pipeMesh(mask, kind) {
    const C = S.CELL, g = new T.Group();
    const fixed = kind === 'fixed';
    const base = new T.Mesh(new T.BoxGeometry(C * 0.86, 0.8, C * 0.86), new T.MeshStandardMaterial({ color: fixed ? 0x0c1016 : 0x111a26, metalness: 0.1, roughness: 0.85 }));
    base.position.y = -0.3; g.add(base);
    const mat = new T.MeshStandardMaterial({ color: 0x8aa0b8, emissive: 0x000000, metalness: 0.2, roughness: 0.6 });
    const hub = new T.Mesh(new T.CylinderGeometry(1.6, 1.6, 1.6, 12), mat); hub.position.y = 0.6; g.add(hub);
    for (let d = 0; d < 4; d++) {
      if (!(mask & (1 << d))) continue;
      const arm = new T.Mesh(new T.BoxGeometry(1.4, 1.2, C / 2), mat);
      const dx = [0, 1, 0, -1][d], dz = [-1, 0, 1, 0][d];
      arm.position.set(dx * C / 4, 0.6, dz * C / 4); if (dx) arm.rotation.y = Math.PI / 2; g.add(arm);
    }
    if (fixed) for (const s of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const b = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 0.5, 6), metal(0x8d99a8)); b.position.set(s[0] * C * 0.34, 0.2, s[1] * C * 0.34); g.add(b); }
    g.userData.mat = mat;
    return g;
  }
  function makeEnt(e) {
    const C = S.CELL;
    let g = PR && PR.ent(e);
    if (g) { boardGroup.add(g); return g; }
    switch (e.kind) {
      case 'buoy': { g = new T.Group(); const p = new T.Mesh(new T.CylinderGeometry(2.0, 3.2, 8, 12), metal(0x9aa6b6, 0.45)); p.position.y = 3; g.add(p); const cap = new T.Mesh(new T.SphereGeometry(1.6, 16, 12), emiss(0xffb35e, 2.2)); cap.position.y = 7.6; g.add(cap); const t = glowSprite(0xffb35e, 14); t.position.y = 8; g.add(t); break; }
      case 'rock': { g = new T.Group(); const m = new T.Mesh(rockGeometry(e.seed || 7, 1), fragMat('rock')); m.scale.setScalar(C * 0.42); m.position.y = 1.5; g.add(m); break; }
      case 'chunk': { g = fragMesh('crust', C * 0.45, e.seed || 21); g.position.y = 3; break; }
      case 'socket': { g = new T.Group(); const r = flatRing(C * 0.42, 0x5ef0ff, 1.2); r.position.y = 0.1; g.add(r); const r2 = flatRing(C * 0.26, 0x5ef0ff, 0.6); r2.position.y = 0.1; g.add(r2); g.userData.rings = [r, r2]; const gl = glowSprite(0x5ef0ff, C * 1.2); gl.position.y = 0.5; gl.material.opacity = 0.35; g.add(gl); g.userData.glow = gl; break; }
      case 'pipe': g = pipeMesh(e.mask, e.fixed ? 'fixed' : 'turn'); break;
      case 'src': { g = new T.Group(); const t = new T.Mesh(new T.CylinderGeometry(2, 3.4, 9, 12), metal(0xd7dee8)); t.position.y = 3.5; g.add(t); const s = glowSprite(0x5ef0ff, 16); s.position.y = 9; g.add(s); const b = new T.Mesh(new T.BoxGeometry(C * 0.86, 0.8, C * 0.86), new T.MeshStandardMaterial({ color: 0x223a52 })); b.position.y = -0.3; g.add(b); break; }
      case 'dish': { g = new T.Group(); const post = new T.Mesh(new T.CylinderGeometry(0.6, 0.9, 5, 8), metal(0xc9d3df)); post.position.y = 2; g.add(post); const d = new T.Mesh(new T.SphereGeometry(3.6, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.6), new T.MeshStandardMaterial({ color: 0xe8edf3, metalness: 0.6, roughness: 0.3, side: T.DoubleSide, emissive: 0x000000 })); d.rotation.x = Math.PI * 0.85; d.position.y = 5; g.add(d); const s = glowSprite(0x7dffb2, 12); s.position.y = 6; s.material.opacity = 0; g.add(s); g.userData.dish = d; g.userData.glow = s; const b = new T.Mesh(new T.BoxGeometry(C * 0.86, 0.8, C * 0.86), new T.MeshStandardMaterial({ color: 0x223a52 })); b.position.y = -0.3; g.add(b); break; }
      case 'mirror': { g = new T.Group(); const m = new T.Mesh(new T.BoxGeometry(C * 1.0, 5, 0.7), new T.MeshStandardMaterial({ color: e.fixed ? 0x8b939e : 0xe9f2ff, metalness: 0.95, roughness: 0.08, emissive: e.fixed ? 0x000000 : 0x10263a })); m.position.y = 2.5; g.add(m); const base = new T.Mesh(new T.CylinderGeometry(1.4, 1.8, 1, 10), metal(e.fixed ? 0x5a6270 : 0xffd166)); g.add(base); g.userData.m = m; break; }
      case 'emitter': { g = new T.Group(); const p = new T.Mesh(new T.CylinderGeometry(2, 3, 3, 12), metal(0xc9d3df)); g.add(p); const s = new T.Mesh(new T.SphereGeometry(2.4, 20, 14), emiss(0xffd166, 3)); s.position.y = 3.2; g.add(s); const gl = glowSprite(0xffd166, 20); gl.position.y = 3.2; g.add(gl); break; }
      case 'ice': { g = new T.Group(); const f = fragMesh('crust', C * 0.25, 5); f.position.y = 2.6; g.add(f); const box = new T.Mesh(new T.BoxGeometry(C * 0.72, C * 0.6, C * 0.72), new T.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.1, emissive: 0x0a2a3a })); box.position.y = C * 0.3; g.add(box); g.userData.box = box; break; }
      case 'window': { g = new T.Group(); const hab = new T.Mesh(new T.CylinderGeometry(3.8, 3.8, 7, 16), metal(0xd7dee8)); hab.rotation.z = Math.PI / 2; hab.position.y = 3; g.add(hab); for (let i = -1; i <= 1; i++) { const w = new T.Mesh(new T.BoxGeometry(1.2, 1.2, 0.4), emiss(0xffd39a, 2.4)); w.position.set(i * 2, 3.6, 3.8); g.add(w); } const warn = glowSprite(0xff6b5a, 18); warn.position.y = 4; warn.material.opacity = 0; g.add(warn); g.userData.warn = warn; break; }
      case 'cell': { g = new T.Group(); const land = e.t === 'g' || e.t === 'G', pre = e.t === 'G' || e.t === 'W'; const m = new T.Mesh(new T.BoxGeometry(C * 0.96, pre ? 2 : 0.4, C * 0.96), new T.MeshStandardMaterial({ color: land ? 0x3f8f45 : 0x2a62a8, transparent: !pre, opacity: pre ? 1 : 0.32, roughness: 0.8 })); m.position.y = pre ? 0 : -0.4; g.add(m); break; }
      case 'piece': g = new T.Group(); g.userData.sig = ''; break;
      default: g = new T.Group();
    }
    boardGroup.add(g);
    return g;
  }
  function buildPieceCells(g, e) {
    if (PR) { PR.pieceCells(g, e); return; }
    while (g.children.length) g.remove(g.children[0]);
    const C = S.CELL;
    e.cells.forEach(c => {
      const land = c.t === 'g';
      const m = new T.Mesh(new T.BoxGeometry(C * 0.94, 2.4, C * 0.94), new T.MeshStandardMaterial({ color: land ? 0x4caf50 : 0x2f78d0, roughness: 0.7, emissive: e.sel ? (land ? 0x123a14 : 0x0c2a55) : 0x000000 }));
      m.position.set(c.x * C, 0, c.y * C); g.add(m);
      if (land) { const t = new T.Mesh(new T.ConeGeometry(1.6, 2.4, 6), new T.MeshStandardMaterial({ color: 0x2e7d32, flatShading: true })); t.position.set(c.x * C + 2, 2.2, c.y * C - 1.5); g.add(t); }
    });
    if (e.sel) { const out = glowSprite(0xffffff, C * 2.4); out.material.opacity = 0.25; g.add(out); }
  }
  /* Sync the board to a list of entities: {id, kind, x, z, y, rot, ...}. */
  S.boardEntities = function (list, snap) {
    const seen = new Set();
    for (const e of list) {
      seen.add(e.id);
      let rec = ents.get(e.id);
      if (!rec) { rec = { g: makeEnt(e), x: e.x, z: e.z, y: e.y || 0, rot: e.rot || 0 }; ents.set(e.id, rec); rec.g.position.set(e.x, rec.y, e.z); rec.g.rotation.y = rec.rot; }
      rec.e = e; rec.tx = e.x; rec.tz = e.z; rec.ty = e.y || 0; rec.trot = e.rot || 0;
      if (snap) { rec.x = e.x; rec.z = e.z; rec.y = rec.ty; rec.rot = rec.trot; }
      if (e.kind === 'piece') { const sig = JSON.stringify(e.cells) + e.sel; if (rec.g.userData.sig !== sig) { rec.g.userData.sig = sig; buildPieceCells(rec.g, e); } }
      if (rec.g.userData.sync) rec.g.userData.sync(e);
      else if (e.kind === 'pipe') { const m = rec.g.userData.mat; m.emissive.setHex(e.on ? 0x1fb8e0 : 0x000000); m.color.setHex(e.on ? 0x9ff3ff : (e.fixed ? 0x5a6878 : 0x8aa0b8)); }
      else if (e.kind === 'dish') { rec.g.userData.glow.material.opacity = e.on ? 0.9 : 0; rec.g.userData.dish.material.emissive.setHex(e.on ? 0x2a8a5a : 0x000000); }
      else if (e.kind === 'socket') { const c = e.filled ? 0x7dffb2 : 0x5ef0ff; rec.g.userData.rings.forEach(r => r.material.color.setHex(c)); rec.g.userData.glow.material.color.setHex(c); rec.g.userData.glow.material.opacity = e.filled ? 0.8 : 0.35; }
      if (e.kind === 'ice') { const k = e.hit ? 0.0001 : 1; rec.g.userData.box.scale.y += (k - rec.g.userData.box.scale.y) * 0.2; rec.g.userData.box.visible = rec.g.userData.box.scale.y > 0.02; }
      if (e.kind === 'window') rec.g.userData.warn.material.opacity = e.hit ? 0.6 + 0.4 * Math.sin(clock * 14) : 0;
      rec.g.visible = e.visible !== false;
    }
    for (const [id, rec] of ents) if (!seen.has(id)) { boardGroup.remove(rec.g); ents.delete(id); }
  };
  function updateBoard(dt) {
    // Shell Lock's board floats where Pallas is, so the asteroid steps aside while a board is open there.
    if (pallasMesh) pallasMesh.visible = !(board && Math.hypot(board.cx - pallasMesh.position.x, board.cz - pallasMesh.position.z) < 170);
    const k = Math.min(1, dt * 14);
    for (const rec of ents.values()) {
      rec.x += (rec.tx - rec.x) * k; rec.z += (rec.tz - rec.z) * k; rec.y += (rec.ty - rec.y) * k;
      let dr = rec.trot - rec.rot; rec.rot += dr * Math.min(1, dt * 12);
      rec.g.position.set(rec.x, rec.y + (rec.e && rec.e.kind === 'chunk' ? 2 + Math.sin(clock * 2 + rec.x) * 0.3 : 0), rec.z);
      rec.g.rotation.y = rec.rot;
      if (rec.e && rec.e.kind === 'chunk') rec.g.children[0].rotation.y += dt * 0.4;
      if (rec.g.userData.tick) rec.g.userData.tick(dt, clock);
    }
    if (deckObj && deckObj.userData.tick) deckObj.userData.tick(dt, clock);
  }
  S.boardMoving = function () { for (const rec of ents.values()) if (Math.abs(rec.tx - rec.x) > 0.4 || Math.abs(rec.tz - rec.z) > 0.4) return true; return false; };
  /* Light beams: list of polylines [[x,z], ...]. */
  S.setBeams = function (lines, color) {
    for (const b of beamPool) b.visible = false;
    let k = 0;
    for (const L of lines || []) for (let i = 0; i < L.length - 1; i++) {
      let b = beamPool[k];
      if (!b) { b = PR ? PR.beam() : new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); boardGroup.add(b); beamPool.push(b); }
      const a = L[i], c = L[i + 1], dx = c[0] - a[0], dz = c[1] - a[1], len = Math.hypot(dx, dz);
      b.visible = true; b.material.color.setHex(color || 0xffd166); b.scale.set(len, 0.9 + Math.sin(clock * 10 + i) * 0.2, 0.9);
      b.position.set((a[0] + c[0]) / 2, 3, (a[1] + c[1]) / 2); b.rotation.y = -Math.atan2(dz, dx);
      k++;
    }
  };

  /* ---------- lines ---------- */
  function makePoints(max, size) {
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    const obj = new T.Points(g, new T.PointsMaterial({ size, map: tex.dot, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    obj.frustumCulled = false; obj.visible = false;
    return { obj, g, max };
  }
  function fillPoints(pt, arr, color, every, fade) {
    if (!arr || arr.length < 4) { pt.obj.visible = false; return; }
    pt.obj.visible = true;
    const c = new T.Color(color), p = pt.g.attributes.position.array, cc = pt.g.attributes.color.array;
    const n = Math.min(pt.max, Math.floor(arr.length / 2 / every));
    for (let i = 0; i < n; i++) {
      const k = i * every * 2, f = fade ? 1 - i / n * 0.85 : 1;
      p[i * 3] = arr[k]; p[i * 3 + 1] = 0.8; p[i * 3 + 2] = arr[k + 1];
      cc[i * 3] = c.r * f; cc[i * 3 + 1] = c.g * f; cc[i * 3 + 2] = c.b * f;
    }
    pt.g.attributes.position.needsUpdate = true; pt.g.attributes.color.needsUpdate = true;
    pt.g.setDrawRange(0, n);
  }
  S.setPrediction = (arr, color) => fillPoints(pred, arr, color || 0x7fe9ff, 3, true);
  S.setPath = (arr, color, every) => fillPoints(pred2, arr, color || 0x7dffb2, every || 3, false);
  S.setTether = function (ax, az, bx, bz) {
    if (ax === null || ax === undefined) { tether.visible = false; return; }
    const p = tether.geometry.attributes.position; p.setXYZ(0, ax, 0.5, az); p.setXYZ(1, bx, 0.5, bz); p.needsUpdate = true;
    tether.geometry.computeBoundingSphere(); tether.visible = true;
  };
  function buildDust() {
    const N = 420, pos = new Float32Array(N * 6), col = new Float32Array(N * 6), seeds = [], R = P.rng(77);
    for (let i = 0; i < N; i++) seeds.push({ x: (R() - 0.5) * 260, y: (R() - 0.5) * 120, z: (R() - 0.5) * 260, b: 0.3 + R() * 0.7 });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    const obj = new T.LineSegments(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    obj.frustumCulled = false;
    return { obj, g, seeds, N, vx: 0, vz: 0 };
  }
  function updateDust() {
    const p = dust.g.attributes.position.array, c = dust.g.attributes.color.array;
    const cx = cam.look.x, cy = 0, cz = cam.look.z, B = 130, BY = 60;
    const sp = Math.hypot(dust.vx, dust.vz), k = Math.min(0.12, 0.02 + sp * 0.001), bright = Math.min(1, 0.25 + sp / 60) * 0.5;
    for (let i = 0; i < dust.N; i++) {
      const s = dust.seeds[i];
      let x = s.x - cx, y = s.y - cy, z = s.z - cz;
      x = ((x + B) % (2 * B) + 2 * B) % (2 * B) - B; y = ((y + BY) % (2 * BY) + 2 * BY) % (2 * BY) - BY; z = ((z + B) % (2 * B) + 2 * B) % (2 * B) - B;
      const wx = cx + x, wy = cy + y, wz = cz + z;
      p[i * 6] = wx; p[i * 6 + 1] = wy; p[i * 6 + 2] = wz; p[i * 6 + 3] = wx - dust.vx * k; p[i * 6 + 4] = wy; p[i * 6 + 5] = wz - dust.vz * k;
      const b = s.b * bright;
      c[i * 6] = 0.8 * b; c[i * 6 + 1] = 0.9 * b; c[i * 6 + 2] = b; c[i * 6 + 3] = 0.08 * b; c[i * 6 + 4] = 0.09 * b; c[i * 6 + 5] = 0.1 * b;
    }
    dust.g.attributes.position.needsUpdate = true; dust.g.attributes.color.needsUpdate = true;
  }

  /* ---------- cameras ---------- */
  S.snapCamera = () => { cam.snap = true; };
  S.shake = a => { cam.shake = Math.max(cam.shake, a); };
  /* Follow camera for flying. It looks along `yaw` (toward the nearest planet, so
   * it fills the background) from behind and above, a little ahead of where
   * you're going. Tab zooms out to a map view. */
  S.camFollow = function (x, z, vx, vz, dt, o) {
    o = o || {};
    const sp = Math.hypot(vx, vz), far = o.far ? 1 : 0, yaw = o.yaw === undefined ? -Math.PI / 2 : o.yaw, sn = cam.snap;
    cam.zoom += (far - cam.zoom) * Math.min(1, dt * 4);
    const h = (o.height || 42) + Math.min(sp, 80) * 0.38 + cam.zoom * 340, back = h * (1.6 - cam.zoom * 0.95);
    const fx = Math.cos(yaw), fz = Math.sin(yaw), lead = 0.7;
    const lx = x + vx * lead, lz = z + vz * lead;
    const desired = cam.tmpA.set(lx - fx * back, h, lz - fz * back);
    if (cam.snap) cam.pos.copy(desired); else cam.pos.lerp(desired, Math.min(1, dt * 3.5));
    const look = cam.tmpB.set(lx + fx * h * 0.3, 0, lz + fz * h * 0.3);
    if (cam.snap) cam.look.copy(look); else cam.look.lerp(look, Math.min(1, dt * 3.5));
    cam.fov += (56 - cam.fov) * Math.min(1, dt * 2);
    cam.snap = false;
    applyCam(dt, o.reduce, 0, sn);
  };
  /* Frame a board: centred, tilted so it reads like a table top. */
  /* left = pixels covered by the goal panel; the board is framed in what's left. */
  S.camBoard = function (cx, cz, w, h, dt, reduce, left) {
    left = left || 0;
    const C = S.CELL, aspect = Math.max(1, W - left) / Math.max(1, H) * (left ? 0.92 : 1), sn = cam.snap;
    const size = Math.max(h * C * 1.0, (w * C * 0.9) / Math.min(1.7, aspect)) + 10;
    // Slide the view so the board's middle lands in the middle of the free part of the screen.
    cx -= (left / 2) * (2 * Math.hypot(size * 0.98, size * 0.56) * Math.tan(25 * Math.PI / 180)) / Math.max(1, H);
    const desired = cam.tmpA.set(cx, size * 0.98, cz + size * 0.6);
    if (cam.snap) cam.pos.copy(desired); else cam.pos.lerp(desired, Math.min(1, dt * 3));
    const look = cam.tmpB.set(cx, 0, cz + size * 0.04);
    if (cam.snap) cam.look.copy(look); else cam.look.lerp(look, Math.min(1, dt * 3));
    cam.fov += (50 - cam.fov) * Math.min(1, dt * 2);
    cam.snap = false; dust.vx = dust.vz = 0;
    applyCam(dt, reduce, 0, sn);
  };
  /* Free camera: o = {px, py, pz, lx, ly, lz, fov, ease, snap, reduce}. Shakes unless reduce.
   * hard: the lens changes at once; roll: tilt in radians; up: which way is up, for shots over a horizon. */
  S.camLook = function (o, dt) {
    const desired = cam.tmpA.set(o.px, o.py, o.pz), e = Math.min(1, dt * (o.ease || 3)), sn = cam.snap || o.snap;
    if (cam.snap || o.snap) cam.pos.copy(desired); else cam.pos.lerp(desired, e);
    const look = cam.tmpB.set(o.lx, o.ly || 0, o.lz);
    if (cam.snap || o.snap) cam.look.copy(look); else cam.look.lerp(look, e);
    if (o.hard) cam.fov = o.fov; else cam.fov += ((o.fov || 50) - cam.fov) * Math.min(1, dt * 2);
    cam.snap = false; dust.vx = dust.vz = 0; cam.roll = o.roll || 0; cam.up = o.up || null;
    applyCam(dt, o.reduce, 0, sn); cam.roll = 0; cam.up = null;
  };
  /* Orbit a point. o.vy (pixels) moves the look point up the screen without tilting the
   * view, so a subject can sit centred in the part of the screen the UI leaves free. */
  S.camOrbit = function (o, dt) {
    const sn = cam.snap || o.snap;
    const x = o.x + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist, y = (o.y || 0) + Math.sin(o.pitch) * o.dist, z = o.z + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist;
    const desired = cam.tmpA.set(x, y, z);
    if (cam.snap || o.snap) cam.pos.copy(desired); else cam.pos.lerp(desired, Math.min(1, dt * (o.ease || 2.5)));
    const look = cam.tmpB.set(o.lx !== undefined ? o.lx : o.x, o.lookY || 0, o.lz !== undefined ? o.lz : o.z);
    if (cam.snap || o.snap) cam.look.copy(look); else cam.look.lerp(look, Math.min(1, dt * (o.ease || 2.5)));
    cam.fov += ((o.fov || 50) - cam.fov) * Math.min(1, dt * 2);
    cam.snap = false; dust.vx = dust.vz = 0;
    applyCam(dt, true, o.vy || 0, sn);
  };
  function applyCam(dt, reduce, vyTo, snap) {
    vyTo = vyTo || 0;
    cam.vy = snap ? vyTo : cam.vy + (vyTo - cam.vy) * Math.min(1, dt * 3);
    if (!vyTo && Math.abs(cam.vy) < 0.5) cam.vy = 0;
    camera.position.copy(cam.pos);
    if (cam.shake > 0.001 && !reduce) { camera.position.x += (Math.random() - 0.5) * cam.shake; camera.position.y += (Math.random() - 0.5) * cam.shake; camera.position.z += (Math.random() - 0.5) * cam.shake; }
    cam.shake *= Math.exp(-dt * 7);
    if (cam.up) camera.up.set(cam.up[0], cam.up[1], cam.up[2]); else camera.up.set(0, 1, 0);
    camera.lookAt(cam.look); if (cam.roll) camera.rotateZ(cam.roll);
    const fovMoved = Math.abs(camera.fov - cam.fov) > 0.01; if (fovMoved) camera.fov = cam.fov;
    if (cam.vy) camera.setViewOffset(W, H, 0, cam.vy, W, H);
    else if (camera.view && camera.view.enabled) camera.clearViewOffset();
    else if (fovMoved) camera.updateProjectionMatrix();
  }
  /* Screen point → the play plane (y = 0). */
  const ray = { r: null, v: null, plane: null };
  S.pick = function (sx, sy) {
    if (!ray.r) { ray.r = new T.Raycaster(); ray.v = new T.Vector2(); ray.plane = new T.Plane(new T.Vector3(0, 1, 0), 0); }
    ray.v.set((sx / W) * 2 - 1, -(sy / H) * 2 + 1);
    ray.r.setFromCamera(ray.v, camera);
    const out = new T.Vector3();
    return ray.r.ray.intersectPlane(ray.plane, out) ? { x: out.x, z: out.z } : null;
  };

  /* ---------- per frame ---------- */
  S.frame = function (dt) {
    clock += dt; stepSky(dt);
    updateEarth(dt); stepMagnet(dt);
    if (moonMesh) moonMesh.rotation.y += dt * 0.01;
    if (ark) ark.update(dt);
    updateBoard(dt);
    for (const f of frameHooks) f(dt, clock);
    updateDust();
    if (fxg) { fxg.calm = S.calm; fxg.low = cinema ? cinema.level > 2 : true; fxg.step(dt); }
    if (cinema) cinema.render(scene, camera, { dt, cine: S.cine, calm: S.calm, burst: S.burst, sun: sunFar, focus: cam.pos.distanceTo(cam.look), blur: S.blur === undefined ? (S.cine ? 1 : 0) : S.blur, grade: S.look || mood }); else renderer.render(scene, camera);
  };
  S.cinema = () => cinema;
  const _v = { x: 0, y: 0, on: false, front: true };
  S.project = function (x, y, z) {
    const v = cam.tmpA.set(x, y, z).project(camera);
    _v.x = (v.x * 0.5 + 0.5) * W; _v.y = (-v.y * 0.5 + 0.5) * H; _v.on = v.z < 1 && v.z > -1 && v.x > -1 && v.x < 1 && v.y > -1 && v.y < 1;
    const dx = x - camera.position.x, dy = y - camera.position.y, dz = z - camera.position.z, f = camera.getWorldDirection(cam.tmpB);
    _v.front = dx * f.x + dy * f.y + dz * f.z > 0;
    return _v;
  };
  S.warmup = function () { renderer.compile(scene, camera); };
  /* Shared pieces for other graphics modules (mendview.js, ship.js). */
  S.kit = () => ({ T, scene, camera, renderer, boardGroup, boardLight, tex, sunDir, canv, glowSprite, flatRing, rockGeometry, fragMat, metal, emiss, fresnel, hash, fbm, mk, clock: () => clock, board: () => board, env: () => (PR && PR.env) || null, size: () => ({ W, H }) });
  S.onFrame = f => { frameHooks.push(f); };
  /* A flash on the globe where piece i just landed. */
  S.earthFlash = function (i) {
    if (!earth || !earth.pieces[i]) return;
    const s = glowSprite(0xbff6ff, 10); scene.add(s); let t = 0;
    const f = dt => { t += dt; const p = S.earthPiecePos(i); s.position.copy(p); const k = Math.min(1, t / 1.6); s.scale.setScalar(16 + 80 * Math.sqrt(k)); s.material.opacity = 0.75 * (1 - k) * (1 - k); if (k >= 1) { scene.remove(s); frameHooks.splice(frameHooks.indexOf(f), 1); } };
    frameHooks.push(f);
  };
  return (SG.Scene = S);
})();
