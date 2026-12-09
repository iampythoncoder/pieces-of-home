/* LONG HAUL — the 3D scene (three.js).
 * Every texture is generated in code (noise-based planet bands, craters,
 * ice, ring dust), and every model is built from simple shapes. Physics
 * coordinates (x, z) map straight onto the 3D ground plane (x, 0, z). */
(function () {
  'use strict';
  const LH = window.LH = window.LH || {};
  const P = LH.Physics;
  const S = {};
  let T, renderer, scene, camera, legGroup, raycaster, groundPlane;
  const canv = {}, tex = {};
  let W = 1, H = 1;
  let ship, aim, predPts, hintPts, trail, closestLine, ghostRing, endSprite, captureRing, captureFill;
  const bodies = {};     // id -> {mesh, label info}
  let leg = null, sysRef = null;
  const pods = {}, spinners = [], blinkers = [];
  let debris = null, corridorMesh = null, hazardDiscs = [], ringsMesh = null, drones = [];
  const cam = { focus: null, tFocus: null, dist: 80, tDist: 80, yaw: 0.3, tYaw: 0.3, pitch: 0.95, tPitch: 0.95, user: { yaw: 0, pitch: 0, zoom: 1 } };

  /* ---------- procedural canvases (plain 2D canvas, no three.js needed) ---------- */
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
    // Kessa: cream, sand, rust and a teal storm belt.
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
        // Teal storm belt just south of the equator.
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

  function ringCanvas() {
    const c = mk(1024, 4), g = c.getContext('2d');
    for (let x = 0; x < 1024; x++) {
      const u = x / 1024;
      let a = 0.25 + 0.55 * vnoise(u * 60, 0, 60, 4) + 0.25 * vnoise(u * 240, 0, 240, 8);
      a *= Math.min(1, u * 8) * Math.min(1, (1 - u) * 6);
      if (u > 0.55 && u < 0.6) a *= 0.12;               // a dark gap
      const br = 180 + 60 * vnoise(u * 30, 1, 30, 2);
      g.fillStyle = `rgba(${br},${br * 0.92},${br * 0.82},${Math.max(0, Math.min(1, a))})`;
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
        const crack = Math.abs(fbm(nx * 2, ny * 2, 16, 3, seed + 5) - 0.5) < 0.02 ? 0.6 : 1;
        d[k] = (190 + n * 50) * crack; d[k + 1] = (210 + n * 40) * crack; d[k + 2] = (230 + n * 25) * crack;
      } else {
        const v = 70 + n * 110;
        d[k] = v * 1.05; d[k + 1] = v * 0.95; d[k + 2] = v * 0.85;
      }
      d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // Craters.
    const R = P.rng(seed * 13);
    for (let i = 0; i < (kind === 'ice' ? 25 : 70); i++) {
      const x = R() * TW, y = TH * 0.1 + R() * TH * 0.8, r = 2 + Math.pow(R(), 3) * 18;
      const gr = g.createRadialGradient(x - r * 0.2, y - r * 0.2, 0, x, y, r);
      gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.12)'); gr.addColorStop(0.92, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    return c;
  }

  function glowCanvas(inner, outer) {
    const c = mk(128, 128), g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner || 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, outer || 'rgba(255,255,255,0)');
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
  function panelCanvas() {
    const c = mk(128, 64), g = c.getContext('2d');
    g.fillStyle = '#0b1a33'; g.fillRect(0, 0, 128, 64);
    g.strokeStyle = '#3d7bd1'; g.lineWidth = 1.5;
    for (let x = 0; x <= 128; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 64); g.stroke(); }
    for (let y = 0; y <= 64; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
    return c;
  }
  function xCanvas() {
    const c = mk(64, 64), g = c.getContext('2d');
    g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(14, 14); g.lineTo(50, 50); g.moveTo(50, 14); g.lineTo(14, 50); g.stroke();
    return c;
  }

  /* Heavy texture work, done during the loading screen. */
  S.makeCanvases = function () {
    canv.giant = giantCanvas();
    canv.ring = ringCanvas();
    canv.rock = moonCanvas('rock', 4);
    canv.ice = moonCanvas('ice', 9);
    canv.glow = glowCanvas();
    canv.dot = dotCanvas();
    canv.panel = panelCanvas();
    canv.x = xCanvas();
  };

  /* ---------- setup ---------- */
  S.init = function (canvas) {
    T = window.THREE;
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(48, 1, 0.1, 5000);
    cam.focus = new T.Vector3(); cam.tFocus = new T.Vector3();
    raycaster = new T.Raycaster();
    groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);

    const t = (c, srgb) => { const x = new T.CanvasTexture(c); if (srgb) x.encoding = T.sRGBEncoding; x.anisotropy = 4; return x; };
    tex.giant = t(canv.giant, true); tex.ring = t(canv.ring, true); tex.rock = t(canv.rock, true); tex.ice = t(canv.ice, true);
    tex.glow = t(canv.glow); tex.dot = t(canv.dot); tex.panel = t(canv.panel, true); tex.x = t(canv.x);

    // Lights: one sun, a little sky fill.
    const sunDir = new T.Vector3(-1, 0.55, -0.75).normalize();
    const sun = new T.DirectionalLight(0xfff0dc, 2.3); sun.position.copy(sunDir.clone().multiplyScalar(100)); scene.add(sun);
    scene.add(new T.HemisphereLight(0x5070a0, 0x100c14, 0.32));
    const sunSprite = glowSprite(0xfff1d6, 380); sunSprite.position.copy(sunDir.clone().multiplyScalar(1800)); scene.add(sunSprite);
    const sunCore = glowSprite(0xffffff, 90); sunCore.position.copy(sunSprite.position); scene.add(sunCore);

    scene.add(buildSky());
    scene.add(buildStars());
    buildGiant();

    legGroup = new T.Group(); scene.add(legGroup);
    ship = buildShip(); scene.add(ship.group);
    aim = buildArrow(); scene.add(aim);
    predPts = makePoints(800, 3.2); scene.add(predPts.obj);
    hintPts = makePoints(800, 2.4); scene.add(hintPts.obj);
    trail = makeTrail(2400); scene.add(trail.obj);
    closestLine = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(1, 0, 0)]), new T.LineDashedMaterial({ color: 0xffd166, dashSize: 0.5, gapSize: 0.35, transparent: true, opacity: 0.8 }));
    closestLine.visible = false; scene.add(closestLine);
    ghostRing = new T.Mesh(new T.TorusGeometry(1, 0.06, 8, 48), new T.MeshBasicMaterial({ toneMapped: false, color: 0xffd166, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false }));
    ghostRing.rotation.x = Math.PI / 2; ghostRing.visible = false; scene.add(ghostRing);
    endSprite = new T.Sprite(new T.SpriteMaterial({ map: tex.x, color: 0xff5a5a, transparent: true, depthWrite: false }));
    endSprite.scale.set(1.6, 1.6, 1); endSprite.visible = false; scene.add(endSprite);
    captureRing = new T.Mesh(new T.TorusGeometry(1, 0.07, 8, 64), new T.MeshBasicMaterial({ toneMapped: false, color: 0x5ef0ff, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false }));
    captureRing.rotation.x = Math.PI / 2; scene.add(captureRing);
    captureFill = new T.Mesh(new T.CircleGeometry(1, 48), new T.MeshBasicMaterial({ color: 0x5ef0ff, transparent: true, opacity: 0.07, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    captureFill.rotation.x = -Math.PI / 2; scene.add(captureFill);
    S.resize();
  };

  S.ready = () => !!renderer;
  let insetTop = 0, insetBottom = 0;
  S.resize = function () {
    if (!renderer) return;
    W = window.innerWidth; H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    applyInsets();
  };
  /* Shift the projection centre so the middle of the free space (between the
   * top HUD and the bottom control panel) is where the camera looks. */
  function applyInsets() {
    const d = insetBottom - insetTop;
    if (Math.abs(d) < 1) camera.clearViewOffset();
    else if (d > 0) camera.setViewOffset(W, H + d, 0, d, W, H);
    else camera.setViewOffset(W, H - d, 0, 0, W, H);
    camera.updateProjectionMatrix();
  }
  S.setInsets = function (top, bottom) {
    if (!renderer || (Math.abs(top - insetTop) < 2 && Math.abs(bottom - insetBottom) < 2)) return;
    insetTop = top; insetBottom = bottom; applyInsets();
  };

  function glowSprite(color, size) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex.glow, color, blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
    s.scale.set(size, size, 1);
    return s;
  }

  function buildSky() {
    const mat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'varying vec3 vDir;',
        'float h(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
        'float n(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);',
        ' return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),',
        '            mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }',
        'float fbm(vec3 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=0.5; } return s; }',
        'void main(){ vec3 d = normalize(vDir);',
        ' float m = fbm(d*2.6); float m2 = fbm(d*5.0+vec3(3.1));',
        ' vec3 teal = vec3(0.03,0.11,0.15); vec3 plum = vec3(0.14,0.05,0.17); vec3 ember = vec3(0.16,0.08,0.03);',
        ' vec3 c = mix(teal, plum, smoothstep(0.35,0.75,m2)); c = mix(c, ember, smoothstep(0.6,0.9,fbm(d*3.3+vec3(9.0)))*0.6);',
        ' float neb = smoothstep(0.42,0.85,m);',
        ' gl_FragColor = vec4(c*neb*1.1 + vec3(0.006,0.008,0.016), 1.0); }',
      ].join('\n'),
    });
    return new T.Mesh(new T.SphereGeometry(2500, 32, 24), mat);
  }

  function buildStars() {
    const N = 6000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    const R = P.rng(21);
    for (let i = 0; i < N; i++) {
      const u = R() * 2 - 1, a = R() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      pos[i * 3] = r * Math.cos(a) * 2200; pos[i * 3 + 1] = u * 2200; pos[i * 3 + 2] = r * Math.sin(a) * 2200;
      const tint = R(), b = 0.35 + Math.pow(R(), 4) * 0.9;
      const c = tint < 0.15 ? [1, 0.85, 0.7] : tint < 0.35 ? [0.7, 0.82, 1] : [0.95, 0.97, 1];
      col[i * 3] = c[0] * b; col[i * 3 + 1] = c[1] * b; col[i * 3 + 2] = c[2] * b;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    return new T.Points(g, new T.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, map: tex.dot, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  }

  function fresnel(color, power, intensity, scale) {
    return new T.ShaderMaterial({
      uniforms: { color: { value: new T.Color(color) }, power: { value: power }, intensity: { value: intensity } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 color; uniform float power; uniform float intensity; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0-abs(dot(vN,vV)), power); gl_FragColor = vec4(color*f*intensity, f*intensity); }',
      transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    });
  }

  let giantMesh;
  function buildGiant() {
    const g = new T.Group();
    giantMesh = new T.Mesh(new T.SphereGeometry(5, 96, 64), new T.MeshStandardMaterial({ map: tex.giant, roughness: 1, metalness: 0 }));
    g.add(giantMesh);
    const atm = new T.Mesh(new T.SphereGeometry(5.35, 64, 48), fresnel(0xffc890, 2.6, 1.1));
    g.add(atm);
    // Rings lie flat in the orbital plane; UVs remapped so the texture runs outward.
    const rg = new T.RingGeometry(6.2, 9.5, 256, 1);
    const p = rg.attributes.position, uv = rg.attributes.uv;
    for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)); uv.setXY(i, (r - 6.2) / 3.3, 0.5); }
    ringsMesh = new T.Mesh(rg, new T.MeshBasicMaterial({ map: tex.ring, transparent: true, side: T.DoubleSide, depthWrite: false, opacity: 0.85, color: 0xfff1de }));
    ringsMesh.rotation.x = -Math.PI / 2;
    g.add(ringsMesh);
    scene.add(g);
    bodies.giant = { obj: g, name: 'Kessa', kind: 'giant' };
  }

  /* ---------- models ---------- */
  function metal(color, rough) { return new T.MeshStandardMaterial({ color: color || 0xc9d3df, metalness: 0.55, roughness: rough === undefined ? 0.38 : rough }); }
  function emiss(color, i) { return new T.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: i || 1.4 }); }

  function buildShip() {
    const g = new T.Group(), body = new T.Group();
    const hull = new T.Mesh(new T.ConeGeometry(0.26, 0.9, 16), metal(0xe8edf3, 0.3)); hull.rotation.z = -Math.PI / 2; hull.position.x = 0.45; body.add(hull);
    const mid = new T.Mesh(new T.CylinderGeometry(0.26, 0.3, 0.6, 16), metal(0xb8c2cf)); mid.rotation.z = Math.PI / 2; mid.position.x = -0.15; body.add(mid);
    const wing = new T.Mesh(new T.BoxGeometry(0.55, 0.05, 1.15), metal(0x56657a, 0.5)); wing.position.x = -0.2; body.add(wing);
    const stripe = new T.Mesh(new T.BoxGeometry(0.12, 0.06, 1.16), emiss(0x5ef0ff, 1.6)); stripe.position.x = -0.05; body.add(stripe);
    const cockpit = new T.Mesh(new T.SphereGeometry(0.16, 16, 12), new T.MeshStandardMaterial({ color: 0x0c2233, emissive: 0x2a7fb8, emissiveIntensity: 0.6, metalness: 0.9, roughness: 0.1 })); cockpit.position.set(0.2, 0.16, 0); body.add(cockpit);
    const engine = new T.Mesh(new T.CylinderGeometry(0.15, 0.2, 0.22, 14), metal(0x2c333d, 0.6)); engine.rotation.z = Math.PI / 2; engine.position.x = -0.55; body.add(engine);
    const flame = new T.Mesh(new T.ConeGeometry(0.15, 1, 16, 1, true), new T.MeshBasicMaterial({ color: 0xffa64d, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
    flame.rotation.z = Math.PI / 2; flame.position.x = -1.1; body.add(flame);
    const glow = glowSprite(0xff9a3c, 2.2); glow.position.x = -0.75; body.add(glow);
    const red = glowSprite(0xff3b3b, 0.7); red.position.set(-0.2, 0, -0.58); body.add(red);
    const green = glowSprite(0x3bff7a, 0.7); green.position.set(-0.2, 0, 0.58); body.add(green);
    const halo = glowSprite(0x7fe3ff, 3.4); halo.material.opacity = 0.35; g.add(halo);
    body.scale.setScalar(1.15);
    g.add(body);
    return { group: g, body, flame, glow, red, green, halo, thrust: 0 };
  }

  function buildArrow() {
    const g = new T.Group();
    const mat = new T.MeshBasicMaterial({ toneMapped: false, color: 0xffd166, transparent: true, opacity: 0.95, depthWrite: false });
    const shaft = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 1, 10), mat); shaft.rotation.z = -Math.PI / 2; shaft.position.x = 0.5; g.add(shaft);
    const head = new T.Mesh(new T.ConeGeometry(0.28, 0.6, 14), mat); head.rotation.z = -Math.PI / 2; g.add(head);
    g.userData = { shaft, head };
    g.visible = false;
    return g;
  }

  function stationModel(kind) {
    const g = new T.Group(), spin = [], blink = [];
    const panelMat = new T.MeshStandardMaterial({ map: tex.panel, emissive: 0x16345e, emissiveIntensity: 0.7, metalness: 0.35, roughness: 0.45 });
    const add = (m, x, y, z) => { m.position.set(x || 0, y || 0, z || 0); g.add(m); return m; };
    const light = (color, x, y, z, size) => { const s = glowSprite(color, size || 1.4); s.position.set(x, y, z); g.add(s); blink.push(s); return s; };
    if (kind === 'depot') {
      add(new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 1.6, 20), metal()));
      const ring = add(new T.Mesh(new T.TorusGeometry(1.3, 0.14, 10, 48), metal(0x9fb0c3))); ring.rotation.x = Math.PI / 2; spin.push([ring, 'z', 0.6]);
      for (const s of [-1, 1]) add(new T.Mesh(new T.BoxGeometry(2.4, 0.05, 0.9), panelMat), s * 2.4, 0, 0);
      add(new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 1.2, 6), metal()), 0, 1.3, 0);
      light(0xffb35c, 0, 1.95, 0, 1.8);
    } else if (kind === 'buoy') {
      add(new T.Mesh(new T.OctahedronGeometry(0.55, 0), metal(0xdfe6ee)));
      const r = add(new T.Mesh(new T.TorusGeometry(0.95, 0.06, 8, 40), emiss(0x5ef0ff, 1.2))); r.rotation.x = Math.PI / 2; spin.push([r, 'z', 1.2]);
      light(0x5ef0ff, 0, 0.9, 0, 1.6);
    } else if (kind === 'farm') {
      add(new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 1.4, 16), metal()));
      for (const s of [-1, 1]) {
        add(new T.Mesh(new T.SphereGeometry(0.62, 20, 14), new T.MeshStandardMaterial({ color: 0x1b3a22, emissive: 0x3cbf5a, emissiveIntensity: 0.55, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.92 })), s * 1.15, 0, 0);
        add(new T.Mesh(new T.BoxGeometry(0.05, 0.05, 2.2), metal(0x8a96a5)), s * 1.15, 0, 0);
      }
      light(0x9be27a, 0, 1.0, 0, 1.4);
    } else if (kind === 'clinic') {
      add(new T.Mesh(new T.CylinderGeometry(0.7, 0.7, 0.9, 24), metal(0xf2f5f8, 0.3)));
      const r = add(new T.Mesh(new T.TorusGeometry(1.4, 0.12, 10, 48), metal(0xdfe6ee))); r.rotation.x = Math.PI / 2; spin.push([r, 'z', 0.4]);
      // A teal plus sign marks the clinic.
      add(new T.Mesh(new T.BoxGeometry(0.7, 0.08, 0.22), emiss(0x4fe0c8, 1.6)), 0, 0.5, 0);
      add(new T.Mesh(new T.BoxGeometry(0.22, 0.08, 0.7), emiss(0x4fe0c8, 1.6)), 0, 0.5, 0);
      light(0x4fe0c8, 0, 1.1, 0, 1.6);
    } else if (kind === 'rig') {
      add(new T.Mesh(new T.BoxGeometry(1.6, 0.5, 1.0), metal(0x8a7a66, 0.6)));
      add(new T.Mesh(new T.BoxGeometry(0.2, 2.2, 0.2), metal(0xffb000, 0.5)), 0.5, 1.1, 0);
      const arm = add(new T.Mesh(new T.BoxGeometry(1.8, 0.14, 0.14), metal(0xffb000, 0.5)), 0.1, 2.15, 0); spin.push([arm, 'y', 0.25]);
      add(new T.Mesh(new T.CylinderGeometry(0.35, 0.35, 0.7, 12), metal(0x6c7c8c)), -0.5, 0.55, 0.2);
      light(0xffd166, 0.5, 2.4, 0, 1.6); light(0xff6b3b, -0.75, 0.35, 0.5, 0.9);
    } else if (kind === 'relay') {
      add(new T.Mesh(new T.CylinderGeometry(0.12, 0.2, 3.0, 10), metal()), 0, 1.0, 0);
      const dish = add(new T.Mesh(new T.SphereGeometry(0.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 3.2), metal(0xe8edf3, 0.25)), 0, 2.4, 0); dish.rotation.x = Math.PI; spin.push([dish, 'y', 0.3]);
      for (let i = 0; i < 2; i++) { const r = add(new T.Mesh(new T.TorusGeometry(0.75 + i * 0.35, 0.05, 8, 40), emiss(0xb9a4ff, 1.3)), 0, 0.4 + i * 0.6, 0); r.rotation.x = Math.PI / 2; spin.push([r, 'z', i ? -0.8 : 0.8]); }
      light(0xb9a4ff, 0, 3.0, 0, 1.8);
    }
    return { group: g, spin, blink };
  }

  /* ---------- point clouds and trails ---------- */
  function makePoints(max, size) {
    const g = new T.BufferGeometry();
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 3);
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setDrawRange(0, 0);
    const obj = new T.Points(g, new T.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, map: tex.dot, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    obj.frustumCulled = false;
    return { obj, g, pos, col, max };
  }
  function makeTrail(max) {
    const g = new T.BufferGeometry();
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 3);
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setDrawRange(0, 0);
    const obj = new T.Line(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
    obj.frustumCulled = false;
    return { obj, g, pos, col, max };
  }

  /* ---------- per-flight objects ---------- */
  function clearLeg() {
    while (legGroup.children.length) { const c = legGroup.children.pop(); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    for (const k of Object.keys(bodies)) if (k !== 'giant') delete bodies[k];
    for (const k of Object.keys(pods)) delete pods[k];
    spinners.length = 0; blinkers.length = 0; hazardDiscs = []; debris = null; corridorMesh = null;
  }

  S.setLeg = function (legDef, opts) {
    opts = opts || {};
    clearLeg();
    leg = legDef; sysRef = legDef.system;
    for (const [id, b] of Object.entries(sysRef.bodies)) {
      if (id === 'giant') continue;
      let obj;
      if (b.station) {
        const m = stationModel(b.kind);
        obj = m.group; m.spin.forEach(s => spinners.push(s)); m.blink.forEach(s => blinkers.push(s));
      } else {
        obj = new T.Mesh(new T.SphereGeometry(b.radius, 64, 40), new T.MeshStandardMaterial({ map: b.kind === 'ice' ? tex.ice : tex.rock, roughness: 0.95, metalness: 0 }));
        const atm = new T.Mesh(new T.SphereGeometry(b.radius * 1.12, 32, 24), fresnel(b.kind === 'ice' ? 0x9fd8ff : 0xd6b48a, 3, 0.6));
        obj.add(atm);
      }
      legGroup.add(obj);
      bodies[id] = { obj, name: b.name, kind: b.kind, station: !!b.station };
      if (b.orbit) {
        const pts = [];
        for (let i = 0; i <= 160; i++) { const a = (i / 160) * Math.PI * 2; pts.push(new T.Vector3(Math.cos(a) * b.orbit.r, 0, Math.sin(a) * b.orbit.r)); }
        const col = b.station ? 0x7fe3ff : b.kind === 'ice' ? 0x9fd8ff : 0xd6b48a;
        const line = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: col, transparent: true, opacity: b.station ? 0.16 : 0.22, depthWrite: false }));
        legGroup.add(line);
      }
    }
    // Hazards.
    for (const h of legDef.hazards || []) {
      if (h.type === 'field') {
        const disc = new T.Mesh(new T.CircleGeometry(h.r, 64), new T.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.06, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
        disc.rotation.x = -Math.PI / 2; disc.position.set(h.x, -0.05, h.z); legGroup.add(disc);
        const edge = new T.Mesh(new T.RingGeometry(h.r - 0.08, h.r, 96), new T.MeshBasicMaterial({ color: 0xff7a5a, transparent: true, opacity: 0.45, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
        edge.rotation.x = -Math.PI / 2; edge.position.set(h.x, -0.04, h.z); legGroup.add(edge);
        // Rocks, with only a sparse scatter in the hidden lane so it isn't obvious.
        const N = 130, geo = new T.IcosahedronGeometry(0.3, 0);
        const im = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ color: 0x8c8378, roughness: 0.95, metalness: 0.05, flatShading: true }), N);
        const R = P.rng(77), data = [];
        for (let i = 0; i < N; i++) {
          let x, z, tries = 0;
          do {
            const a = R() * Math.PI * 2, r = Math.sqrt(R()) * h.r;
            x = h.x + Math.cos(a) * r; z = h.z + Math.sin(a) * r; tries++;
            const c = h.corridor, ux = Math.cos(c.a), uz = Math.sin(c.a);
            const perp = Math.abs((x - c.x) * -uz + (z - c.z) * ux);
            if (perp > c.w / 2 || R() < 0.12) break;
          } while (tries < 20);
          data.push({ x, z, y: (R() - 0.5) * 1.0, s: 0.45 + Math.pow(R(), 2) * 1.2, ax: new T.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), sp: (R() - 0.5) * 1.5, ph: R() * 6 });
        }
        debris = { im, data, m: new T.Matrix4(), q: new T.Quaternion(), v: new T.Vector3(), sc: new T.Vector3() };
        legGroup.add(im);
        if (h.corridor) {
          const c = h.corridor;
          const lane = new T.Mesh(new T.PlaneGeometry(h.r * 2.1, c.w), new T.MeshBasicMaterial({ toneMapped: false, color: 0x7dffb2, transparent: true, opacity: 0.26, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
          lane.rotation.x = -Math.PI / 2; lane.rotation.z = -c.a; lane.position.set(c.x, 0.02, c.z);
          const edges = new T.Group();
          for (const s of [-1, 1]) {
            const ox = -Math.sin(c.a) * s * c.w / 2, oz = Math.cos(c.a) * s * c.w / 2;
            const p0 = new T.Vector3(c.x + ox - Math.cos(c.a) * h.r * 1.05, 0.03, c.z + oz - Math.sin(c.a) * h.r * 1.05);
            const p1 = new T.Vector3(c.x + ox + Math.cos(c.a) * h.r * 1.05, 0.03, c.z + oz + Math.sin(c.a) * h.r * 1.05);
            const l = new T.Line(new T.BufferGeometry().setFromPoints([p0, p1]), new T.LineDashedMaterial({ toneMapped: false, color: 0xb6ffd3, dashSize: 0.8, gapSize: 0.4, transparent: true, opacity: 1, blending: T.AdditiveBlending }));
            l.computeLineDistances(); edges.add(l);
          }
          corridorMesh = new T.Group(); corridorMesh.add(lane); corridorMesh.add(edges);
          corridorMesh.visible = !!opts.corridor; legGroup.add(corridorMesh);
        }
      }
    }
    // Cargo pods.
    for (const p of legDef.pods || []) {
      const g = new T.Group();
      const core = new T.Mesh(new T.OctahedronGeometry(0.42, 0), new T.MeshStandardMaterial({ color: 0x332200, emissive: 0xffc23d, emissiveIntensity: 1.4, metalness: 0.4, roughness: 0.3 }));
      g.add(core); g.add(glowSprite(0xffc23d, 2.6));
      const r = new T.Mesh(new T.TorusGeometry(p.r || 1.2, 0.03, 6, 40), new T.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.4, blending: T.AdditiveBlending, depthWrite: false }));
      r.rotation.x = Math.PI / 2; g.add(r);
      g.position.set(p.x, 0, p.z);
      legGroup.add(g); pods[p.id] = { g, core };
    }
    const tgt = sysRef.bodies[legDef.target];
    captureRing.scale.setScalar(tgt.capture || 1.6); captureFill.scale.setScalar(tgt.capture || 1.6);
    S.clearPrediction(); S.clearHint(); S.clearTrail();
  };

  S.setCorridor = v => { if (corridorMesh) corridorMesh.visible = !!v; };
  S.collectPod = id => { if (pods[id]) pods[id].g.visible = false; };
  S.resetPods = () => { for (const k in pods) pods[k].g.visible = true; };

  /* ---------- per-frame updates ---------- */
  function placeBodies(t, time) {
    for (const [id, b] of Object.entries(bodies)) {
      if (id === 'giant') continue;
      const p = P.posAt(sysRef, id, t);
      b.obj.position.set(p.x, 0, p.z);
      if (!b.station) b.obj.rotation.y = time * 0.15;
    }
  }

  function fillPoints(pp, pts, colorFn, step) {
    const n = Math.min(pp.max, Math.ceil(pts.length / (step || 1)));
    let j = 0;
    for (let i = 0; i < pts.length && j < pp.max; i += (step || 1), j++) {
      const p = pts[i];
      pp.pos[j * 3] = p.x; pp.pos[j * 3 + 1] = 0.05; pp.pos[j * 3 + 2] = p.z;
      const c = colorFn(p, i / Math.max(1, pts.length - 1));
      pp.col[j * 3] = c[0]; pp.col[j * 3 + 1] = c[1]; pp.col[j * 3 + 2] = c[2];
    }
    pp.g.setDrawRange(0, j);
    pp.g.attributes.position.needsUpdate = true; pp.g.attributes.color.needsUpdate = true;
    return n;
  }

  /* Prediction: dotted line coloured by what happens. */
  S.setPrediction = function (res, opts) {
    opts = opts || {};
    const base = res.end === 'dock' ? [0.45, 1, 0.65] : [0.37, 0.94, 1];
    fillPoints(predPts, res.points, (p, f) => {
      const fade = 1 - f * 0.65;
      if (p.h) return [1 * fade, 0.55 * fade, 0.2 * fade];
      return [base[0] * fade, base[1] * fade, base[2] * fade];
    }, opts.step || 2);
    // End marker.
    endSprite.visible = false;
    const last = res.points[res.points.length - 1];
    if (res.end === 'crash' || res.end === 'hull') {
      endSprite.visible = true; endSprite.position.set(last.x, 0.4, last.z);
      endSprite.material.color.set(res.end === 'crash' ? 0xff5a5a : 0xffa04d);
    }
    // Closest approach to the moving target (only when not docking).
    if (opts.closest && res.end !== 'dock' && res.best && isFinite(res.best.d)) {
      const b = res.best;
      closestLine.geometry.setFromPoints([new T.Vector3(b.x, 0.05, b.z), new T.Vector3(b.tx, 0.05, b.tz)]);
      closestLine.computeLineDistances(); closestLine.visible = true;
      ghostRing.position.set(b.tx, 0.05, b.tz); ghostRing.visible = !opts.targetStatic;
      ghostRing.scale.setScalar((sysRef.bodies[leg.target].capture || 1.6));
    } else { closestLine.visible = false; ghostRing.visible = false; }
    captureRing.material.color.set(res.end === 'dock' ? 0x7dffb2 : 0x5ef0ff);
    captureFill.material.color.set(res.end === 'dock' ? 0x7dffb2 : 0x5ef0ff);
  };
  S.clearPrediction = function () { predPts.g.setDrawRange(0, 0); endSprite.visible = false; closestLine.visible = false; ghostRing.visible = false; captureRing.material.color.set(0x5ef0ff); captureFill.material.color.set(0x5ef0ff); };
  S.setHint = function (res) { fillPoints(hintPts, res.points, (p, f) => [0.9 * (1 - f * 0.5), 0.85 * (1 - f * 0.5), 0.5 * (1 - f * 0.5)], 3); };
  S.clearHint = function () { hintPts.g.setDrawRange(0, 0); };

  S.setTrail = function (pts) {
    const n = Math.min(trail.max, pts.length);
    const start = pts.length - n;
    for (let i = 0; i < n; i++) {
      const p = pts[start + i], f = i / Math.max(1, n - 1);
      trail.pos[i * 3] = p.x; trail.pos[i * 3 + 1] = 0.03; trail.pos[i * 3 + 2] = p.z;
      const b = 0.15 + f * 0.85;
      trail.col[i * 3] = 0.5 * b; trail.col[i * 3 + 1] = 0.9 * b; trail.col[i * 3 + 2] = 1 * b;
    }
    trail.g.setDrawRange(0, n);
    trail.g.attributes.position.needsUpdate = true; trail.g.attributes.color.needsUpdate = true;
  };
  S.clearTrail = function () { trail.g.setDrawRange(0, 0); };

  S.setAim = function (x, z, angle, power, visible, color) {
    aim.visible = !!visible && power > 0.01;
    if (!aim.visible) return;
    const len = 1.2 + power * 0.55;
    aim.position.set(x, 0.1, z); aim.rotation.y = -angle;
    aim.userData.shaft.scale.y = len; aim.userData.shaft.position.x = 0.9 + len / 2;
    aim.userData.head.position.x = 0.9 + len + 0.3;
    aim.userData.shaft.material.color.set(color || 0xffd166);
  };

  S.setShip = function (x, z, heading, opts) {
    opts = opts || {};
    ship.group.visible = opts.visible !== false;
    ship.group.position.set(x, 0, z);
    ship.body.rotation.y = -heading;
    ship.thrust = Math.max(ship.thrust, opts.thrust || 0);
  };
  S.shipThrust = v => { ship.thrust = Math.max(ship.thrust, v); };

  S.setCamera = function (o) {
    if (o.focus) cam.tFocus.set(o.focus.x, 0, o.focus.z);
    if (o.dist) cam.tDist = o.dist;
    if (o.yaw !== undefined) cam.tYaw = o.yaw;
    if (o.pitch !== undefined) cam.tPitch = o.pitch;
    if (o.snap) { cam.focus.copy(cam.tFocus); cam.dist = cam.tDist; cam.yaw = cam.tYaw; cam.pitch = cam.tPitch; }
  };
  S.userOrbit = (dy, dp) => { cam.user.yaw += dy; cam.user.pitch = Math.max(-0.6, Math.min(0.45, cam.user.pitch + dp)); };
  S.userZoom = f => { cam.user.zoom = Math.max(0.45, Math.min(2.2, cam.user.zoom * f)); };
  S.resetView = () => { cam.user.yaw = 0; cam.user.pitch = 0; cam.user.zoom = 1; };

  function updateCamera(dt) {
    const k = 1 - Math.exp(-dt * 2.6);
    cam.focus.lerp(cam.tFocus, k);
    cam.dist += (cam.tDist * cam.user.zoom - cam.dist) * k;
    cam.yaw += (cam.tYaw - cam.yaw) * k; cam.pitch += (cam.tPitch - cam.pitch) * k;
    const yaw = cam.yaw + cam.user.yaw, pitch = Math.max(0.2, Math.min(1.45, cam.pitch + cam.user.pitch));
    camera.position.set(cam.focus.x + cam.dist * Math.cos(pitch) * Math.sin(yaw), cam.dist * Math.sin(pitch), cam.focus.z + cam.dist * Math.cos(pitch) * Math.cos(yaw));
    camera.lookAt(cam.focus);
  }

  /* Ending: a swarm of cargo drones launches from the depot to every station. */
  S.launchDrones = function (targets) {
    const R = P.rng(5);
    for (let i = 0; i < 46; i++) {
      const s = glowSprite([0x7fe3ff, 0xffd166, 0x9be27a, 0xff8fa3][i % 4], 3.4);
      scene.add(s);
      const tg = targets[i % targets.length];
      drones.push({ s, t0: i * 0.18 + R() * 0.2, dur: 3 + R() * 2.5, from: { x: -14, z: 0 }, to: tg, bend: (R() - 0.5) * 30 });
    }
  };

  let time = 0;
  /* view: { t, dt, title, labels } */
  S.frame = function (v) {
    if (!renderer) return;
    const dt = v.dt || 0.016; time += dt;
    if (sysRef) placeBodies(v.t, time);
    if (giantMesh) giantMesh.rotation.y = time * 0.03;
    if (ringsMesh) ringsMesh.rotation.z = time * 0.01;
    for (const [o, axis, sp] of spinners) o.rotation[axis] += sp * dt;
    blinkers.forEach((s, i) => { s.material.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(time * 2.4 + i * 1.7)); });
    for (const k in pods) { const p = pods[k]; p.core.rotation.y += dt * 1.5; p.core.position.y = Math.sin(time * 2 + p.g.position.x) * 0.15; }
    if (debris) {
      const d = debris;
      d.data.forEach((r, i) => {
        d.q.setFromAxisAngle(r.ax, r.ph + time * r.sp);
        d.v.set(r.x, r.y + Math.sin(time * 0.5 + r.ph) * 0.1, r.z); d.sc.setScalar(r.s);
        d.m.compose(d.v, d.q, d.sc); d.im.setMatrixAt(i, d.m);
      });
      d.im.instanceMatrix.needsUpdate = true;
    }
    // Target capture ring follows the target.
    if (leg && bodies[leg.target]) {
      const p = bodies[leg.target].obj.position;
      const pulse = 1 + Math.sin(time * 3) * 0.04;
      captureRing.position.set(p.x, 0.02, p.z); captureFill.position.set(p.x, 0.01, p.z);
      captureRing.scale.setScalar((sysRef.bodies[leg.target].capture || 1.6) * pulse);
      captureRing.visible = captureFill.visible = !v.hideTarget;
    } else captureRing.visible = captureFill.visible = false;
    // Engine.
    ship.thrust = Math.max(0, ship.thrust - dt * 1.4);
    const th = ship.thrust;
    ship.flame.visible = th > 0.02; ship.flame.scale.set(1, 0.4 + th * 1.6 + Math.random() * 0.15 * th, 1);
    ship.flame.position.x = -0.65 - (0.2 + th * 0.8);
    ship.glow.scale.setScalar(1.4 + th * 3);
    ship.red.material.opacity = Math.sin(time * 6) > 0 ? 1 : 0.2; ship.green.material.opacity = Math.sin(time * 6 + 3) > 0 ? 1 : 0.2;
    // Drones.
    for (let i = drones.length - 1; i >= 0; i--) {
      const d = drones[i], q = (v.droneT || 0) - d.t0;
      if (q < 0) { d.s.visible = false; continue; }
      const f = Math.min(1, q / d.dur), e = f * f * (3 - 2 * f);
      const mx = (d.from.x + d.to.x) / 2 - (d.to.z - d.from.z) * d.bend / 100, mz = (d.from.z + d.to.z) / 2 + (d.to.x - d.from.x) * d.bend / 100;
      const x = (1 - e) * (1 - e) * d.from.x + 2 * (1 - e) * e * mx + e * e * d.to.x;
      const z = (1 - e) * (1 - e) * d.from.z + 2 * (1 - e) * e * mz + e * e * d.to.z;
      d.s.visible = true; d.s.position.set(x, 0.3, z); d.s.material.opacity = f < 1 ? 1 : Math.max(0, 1 - (q - d.dur) * 2);
      if (f >= 1 && q - d.dur > 0.6) { d.t0 += d.dur + 2 + Math.random() * 2; [d.from, d.to] = [d.to, d.from]; }
    }
    updateCamera(dt);
    renderer.render(scene, camera);
  };

  /* ---------- picking and projection ---------- */
  const _v = { ndc: null, hit: null };
  S.pick = function (cx, cy) {
    if (!renderer) return null;
    if (!_v.ndc) { _v.ndc = new T.Vector2(); _v.hit = new T.Vector3(); }
    _v.ndc.set((cx / W) * 2 - 1, -(cy / H) * 2 + 1);
    raycaster.setFromCamera(_v.ndc, camera);
    const ok = raycaster.ray.intersectPlane(groundPlane, _v.hit);
    return ok ? { x: _v.hit.x, z: _v.hit.z } : null;
  };
  S.project = function (x, y, z) {
    const v = new T.Vector3(x, y, z).project(camera);
    return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, visible: v.z < 1 && v.z > -1 };
  };
  S.bodyScreen = function (id, lift) {
    const b = bodies[id];
    if (!b) return null;
    const p = b.obj.position;
    return S.project(p.x, (lift || 0), p.z);
  };
  S.bodyIds = () => Object.keys(bodies);
  S.bodyInfo = id => bodies[id];

  /* Compile shaders up front so the first frame doesn't stutter. */
  S.warmup = function () { renderer.compile(scene, camera); };

  LH.Scene = S;
})();
