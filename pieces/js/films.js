/* PIECES OF HOME — the short film before each puzzle. main.js plays SG.Films[id] the first time
 * a puzzle opens: { lines: [{ who, text, shot, hold }], shots: { name(t, dt, X, c) }, start(X), stop(X) }.
 *
 * Every film here is staged by the same small set of tools:
 *   film(id, { place, card, lines, build(f), shots: { name(f, t, dt) } })
 *     build   makes the props once. f.o is the puzzle's own spot (def.at); f.root sits there, so
 *             every coordinate in a film is local: (0, 0, 0) is where the board will be.
 *     shots   run every frame; t is the seconds since that shot began (it runs on across lines).
 *     f.set(shot)     a group that only shows during that shot
 *     f.cam({...})    camera: at, dist, yaw, pitch, each a value or [from, to] over dur seconds.
 *                     It leaves room for the dialogue box, and pulls back on narrow screens.
 *     f.cue(t, fn), f.sfx(t, name)   once, at t seconds into the shot
 *     f.tug, f.plough, f.slab (a real island, cut into pieces), f.drone, f.magpie, f.hauler ...
 * Everything a film makes is thrown away in stop(), however it ends. */
(function () {
  'use strict';
  const SG = window.SG, PI = Math.PI, TAU = PI * 2;
  SG.Films = {};
  // scene.js keeps its prop builder to itself; note the one it makes, so films can use the same props.
  let PR = null;
  if (SG.Props && SG.Props.make) { const make = SG.Props.make; SG.Props.make = function () { return (PR = make.apply(this, arguments)); }; }

  let X = null, S = null, A = null, K = null, T = null, now = null, hooked = false, plough = null;

  /* ---------- small maths ---------- */
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
  const io = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };            // ease in and out
  const out = k => 1 - Math.pow(1 - clamp(k, 0, 1), 3), inn = k => Math.pow(clamp(k, 0, 1), 2.4), lin = k => clamp(k, 0, 1);
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);                         // 0..1 while t goes a..b
  const bump = (t, a, d) => { const k = (t - a) / d; return k < 0 || k > 1 ? 0 : Math.sin(k * PI); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const L = (shot, who, text) => ({ shot, who, text }), Q = (shot, hold) => ({ shot, hold });

  /* ---------- the stage ---------- */
  const PN = 640;
  const P_VS = 'attribute vec4 pc; attribute float ps; varying vec4 vC; uniform float uPx; void main(){ vC = pc; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(ps * uPx * projectionMatrix[1][1] / -mv.z, 0.0, 90.0); gl_Position = projectionMatrix * mv; }';
  const P_FS = 'varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(vC.rgb * a * a * vC.a, 1.0); }';

  function Stage(id, spec) {
    const def = SG.World.puzzles[id] || { level: 1, name: '' }, at = spec.origin || def.at;
    this.id = id; this.def = def; this.spec = spec; this.reduce = !!X.settings.reduce;
    this.o = { x: at.x, y: at.y || 0, z: at.z };
    this.root = new T.Group(); this.root.position.set(this.o.x, this.o.y, this.o.z); K.scene.add(this.root);
    this.sets = {}; this.shot = null; this.t = 0; this.T = 0; this.line = null; this.fired = []; this.cueI = 0;
    this.owned = []; this.ticks = []; this.sx = 0; this.sy = 0; this.ship = null;
    // One pool of soft glowing particles for the whole film.
    const g = new T.BufferGeometry(), own = this;
    this.p = { pos: new Float32Array(PN * 3), col: new Float32Array(PN * 4), size: new Float32Array(PN), v: [], n: 0, g };
    g.setAttribute('position', new T.BufferAttribute(this.p.pos, 3)); g.setAttribute('pc', new T.BufferAttribute(this.p.col, 4)); g.setAttribute('ps', new T.BufferAttribute(this.p.size, 1));
    const m = new T.ShaderMaterial({ uniforms: { uPx: { value: 400 } }, vertexShader: P_VS, fragmentShader: P_FS, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    this.p.obj = new T.Points(g, m); this.p.obj.frustumCulled = false; this.root.add(this.p.obj); this.p.mat = m;
    for (let i = 0; i < PN; i++) own.p.v.push(null);
    K.boardLight.intensity = spec.fill === undefined ? 0.8 : spec.fill;
    // Title card and the soft dip to black between shots.
    this.fade = document.createElement('div'); this.fade.id = 'film-fade';
    this.card = document.createElement('div'); this.card.id = 'film-card'; this.card.className = def.boss ? 'boss' : '';
    const lv = SG.World.levels[def.level - 1];
    this.card.innerHTML = '<small></small><b></b><span></span>';
    this.card.children[0].textContent = def.boss ? 'Boss puzzle' : def.bonus ? 'Hidden puzzle' : 'Level ' + def.level + ' · ' + lv.title;
    this.card.children[1].textContent = def.name; this.card.children[2].textContent = spec.place || lv.where;
    const lb = document.getElementById('letterbox'); lb.parentNode.insertBefore(this.fade, lb); lb.parentNode.insertBefore(this.card, lb.nextSibling);
    // A click or tap anywhere on the picture goes on (the dialogue box is hidden in silent shots). Touch screens have no Escape, so they get a Skip button.
    this.skip = document.createElement('button'); this.skip.id = 'film-skip'; this.skip.type = 'button'; this.skip.textContent = 'Skip'; lb.parentNode.insertBefore(this.skip, this.card.nextSibling);
    const mine = () => now === this && X.G.cut && X.G.cut.film === SG.Films[this.id] && window.PIECES;
    this.fade.addEventListener('click', () => { if (mine()) { X.V.stop(); window.PIECES.nextCutLine(); } });
    this.skip.addEventListener('click', () => { if (mine()) window.PIECES.endCutscene(); });
  }
  const F = Stage.prototype;

  F.set = function (name) { let g = this.sets[name]; if (!g) { g = this.sets[name] = new T.Group(); g.visible = false; this.root.add(g); } return g; };
  F.own = function (x) { this.owned.push(x); return x; };
  F.put = function (obj, x, y, z, s) { obj.position.set(x || 0, y || 0, z || 0); if (s) obj.scale.setScalar(s); (this.into || this.root).add(obj); return obj; };
  F.in = function (name, fn) { const was = this.into; this.into = name ? this.set(name) : this.root; fn(); this.into = was; };
  F.cue = function (t, fn) { const i = this.cueI++; if (!this.fired[i] && this.t >= t) { this.fired[i] = true; fn(); } };
  F.sfx = function (t, name, p) { this.cue(t, () => A.play(name, p)); };
  F.shake = function (t, a) { this.cue(t, () => { if (!this.reduce) S.shake(a); }); };

  /* Camera. Values may be [from, to]. The subject is kept clear of the dialogue box and portrait. */
  F.cam = function (o) {
    const k0 = (o.e || io)(this.t / (o.dur || 5)), k = this.reduce ? 0.72 + 0.28 * k0 : k0;
    const v = (a, d) => a === undefined ? d : Array.isArray(a) ? lerp(a[0], a[1], k) : a;
    const p = o.at || [0, 0, 0], at = Array.isArray(p[0]) ? p[0].map((q, i) => lerp(q, p[1][i], k)) : p;
    const asp = innerWidth / Math.max(1, innerHeight), fov = 48, narrow = asp < 1;
    const fit = asp < 1.5 ? Math.min(2.3, Math.pow(1.5 / asp, o.wide === undefined ? 0.7 : o.wide)) : 1;
    const dist = v(o.dist, 100) * fit, yaw = v(o.yaw, PI / 2) + (this.reduce ? 0 : this.t * (o.drift === undefined ? 0.006 : o.drift)), pitch = v(o.pitch, 0.3);
    const talk = !!(this.line && this.line.text), tx = o.sx !== undefined ? o.sx : talk && !narrow ? 0.2 : 0, ty = o.sy !== undefined ? o.sy : talk ? (narrow ? 0.3 : 0.2) : 0;
    const e = this.t < 0.02 ? 1 : 1 - Math.exp(-this.dt * 2.6); this.sx += (tx - this.sx) * e; this.sy += (ty - this.sy) * e;
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw), hh = Math.tan(fov / 2 * PI / 180) * dist;
    // right = (sin, 0, -cos) and up, from the orbit angles
    const ox = -this.sx * hh * asp, oy = -this.sy * hh, rx = sy, rz = -cy, ux = -cy * sp, uy = cp, uz = -sy * sp;
    const lx = this.o.x + at[0] + rx * ox + ux * oy, ly = this.o.y + at[1] + uy * oy, lz = this.o.z + at[2] + rz * ox + uz * oy;
    S.camLook({ px: lx + cy * cp * dist, py: ly + sp * dist, pz: lz + sy * cp * dist, lx, ly, lz, fov, snap: true, reduce: this.reduce }, this.dt || 0.016);
  };
  /* The last shot of a film: settle over the puzzle's own spot, looking the way its board does. */
  F.land = function (o) {
    o = o || {};
    this.cam({ at: o.at || [o.from || [0, 8, 0], [0, 0, 0]], dist: o.dist || [150, 112], yaw: o.yaw || [PI / 2 + 0.55, PI / 2], pitch: o.pitch || [0.24, 0.92], dur: o.dur || 4.2, drift: 0, wide: o.wide, sy: this.line && this.line.text ? (innerWidth < innerHeight ? 0.3 : 0.27) : 0 });
    if (this.grid) this.grid.material.opacity = 0.5 * io(seg(this.t, 0.8, 3));
  };
  /* Faint board lines that fade in as the camera lands. */
  F.board = function () {
    const g = this.def.grid; if (!g) return;
    const C = S.CELL, w = g[0].length * C, h = g.length * C, p = [];
    for (let x = 0; x <= g[0].length; x++) p.push(x * C - w / 2, 0, -h / 2, x * C - w / 2, 0, h / 2);
    for (let y = 0; y <= g.length; y++) p.push(-w / 2, 0, y * C - h / 2, w / 2, 0, y * C - h / 2);
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    this.grid = new T.LineSegments(geo, this.own(new T.LineBasicMaterial({ color: 0x3fb8d0, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })));
    this.grid.position.y = -1; this.set('land').add(this.grid);
  };

  /* The player's tug (S.ship), in local coordinates; h is the heading. Hidden in any frame that doesn't ask for it. */
  F.tug = function (o) { this.ship = o; };
  /* Fly along a path p(t) -> [x, y, z]: heading, bank and dust follow from the motion. */
  F.fly = function (path, t, o) {
    const a = path(t - 0.03), b = path(t + 0.03), c = path(t), vx = (b[0] - a[0]) / 0.06, vz = (b[2] - a[2]) / 0.06, a2 = path(t + 0.2), b2 = path(t + 0.26);
    const h = Math.hypot(vx, vz) > 0.4 ? Math.atan2(vz, vx) : (this.lastH || 0), h2 = Math.hypot(b2[0] - a2[0], b2[2] - a2[2]) > 0.02 ? Math.atan2(b2[2] - a2[2], b2[0] - a2[0]) : h;
    this.lastH = h; const turn = Math.atan2(Math.sin(h2 - h), Math.cos(h2 - h));
    this.tug(Object.assign({ x: c[0], y: c[1], z: c[2], h, vx, vz, steer: clamp(turn * 3, -1, 1), bank: clamp(turn * 1.6, -0.7, 0.7), thrust: 0.6 }, o));
    return c;
  };
  function drawTug(f, dt) {
    const s = f.ship; f.ship = null;
    if (!s) { S.ship({ visible: false }, dt); return; }
    S.ship(Object.assign({ trail: Math.abs(s.y || 0) < 1.5, marker: 0, scale: 2 }, s, { x: f.o.x + s.x, y: f.o.y + (s.y || 0.4), z: f.o.z + s.z }), dt);
  }
  /* Tomas's helper tug. One model, built the first time it's needed. */
  F.crewTug = function (o, dt) {
    if (!plough) { plough = SG.ShipModel.build(T, { color: 0xc8e36b }); plough.g.rotation.order = 'YXZ'; }
    if (plough.g.parent !== this.root) this.root.add(plough.g);
    plough.g.visible = true; plough.shown = true; plough.g.position.set(o.x, o.y, o.z); plough.g.rotation.set(o.bank || 0, -(o.h || 0), 0); plough.g.scale.setScalar(o.scale || 2.2); plough.update(dt, o);
  };

  /* ---------- particles ---------- */
  F.emit = function (x, y, z, vx, vy, vz, life, size, color, drag) {
    const i = this.p.n++ % PN; this.p.v[i] = { x, y, z, vx, vy, vz, t: 0, life, size, c: color, drag: drag || 0 };
  };
  const rgb = hex => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  F.sparks = function (x, y, z, n, hex, spd, size, life) {
    const c = rgb(hex); if (this.reduce) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) { const u = rnd(-1, 1), a = rnd(0, TAU), r = Math.sqrt(1 - u * u), v = spd * rnd(0.3, 1); this.emit(x, y, z, Math.cos(a) * r * v, u * v, Math.sin(a) * r * v, (life || 1) * rnd(0.5, 1), (size || 0.8) * rnd(0.5, 1.2), c, 1.2); }
  };
  F.dust = function (x, y, z, n, hex, spd, size, life) { this.sparks(x, y, z, n, hex, spd, (size || 7), life || 1.8); };
  /* Embers rising all the time from a box around a point: rate per second. */
  F.embers = function (x, y, z, w, d, rate, hex, up) {
    this.emb = (this.emb || 0) + rate * this.dt; const c = rgb(hex);
    while (this.emb > 1) { this.emb--; this.emit(x + rnd(-w, w), y, z + rnd(-d, d), rnd(-1, 1), (up || 5) * rnd(0.5, 1.3), rnd(-1, 1), rnd(1, 2.4), rnd(0.4, 1.1), c, 0.1); }
  };
  function stepParticles(f, dt) {
    const p = f.p; p.mat.uniforms.uPx.value = K.renderer.domElement.height * 0.5;
    for (let i = 0; i < PN; i++) {
      const q = p.v[i]; if (!q) continue;
      q.t += dt; if (q.t >= q.life) { p.v[i] = null; p.size[i] = 0; p.col[i * 4 + 3] = 0; continue; }
      const k = q.t / q.life, d = Math.exp(-q.drag * dt); q.vx *= d; q.vy *= d; q.vz *= d; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      p.pos[i * 3] = q.x; p.pos[i * 3 + 1] = q.y; p.pos[i * 3 + 2] = q.z; p.size[i] = q.size;
      p.col[i * 4] = q.c[0]; p.col[i * 4 + 1] = q.c[1]; p.col[i * 4 + 2] = q.c[2]; p.col[i * 4 + 3] = Math.min(1, k * 8) * (1 - k) * (q.size > 3 ? 0.28 : 1);
    }
    p.g.attributes.position.needsUpdate = p.g.attributes.pc.needsUpdate = p.g.attributes.ps.needsUpdate = true;
  }

  /* ---------- simple props ---------- */
  const keep = geo => { geo.userData.keep = true; return geo; };          // cached and shared by the game: never dispose
  F.glow = function (hex, size, x, y, z, op) { const s = K.glowSprite(hex, size); if (op !== undefined) s.material.opacity = op; return this.put(s, x, y, z); };
  F.rock = function (seed, r, x, y, z, detail) { const m = new T.Mesh(keep(K.rockGeometry(seed, detail === undefined ? 1 : detail)), K.fragMat('rock')); this.put(m, x, y, z); m.scale.setScalar(r); return m; };
  F.chunk = function (kind, r, seed, x, y, z) { const g = PR.chunk(kind, r, seed); keep(g.userData.mesh.geometry); return this.put(g, x, y, z); };
  /* A board prop from props.js: buoy, dish, mirror, emitter, ice, window, pipe, socket. */
  F.ent = function (e, x, y, z, s) {
    const g = PR.ent(typeof e === 'string' ? { kind: e } : e), u = g.userData, set = this.into || this.root;
    if (u.sync) u.sync(e); this.put(g, x, y, z, s);
    if (e === 'window') g.traverse(o => { if (o.material && o.material.isMeshBasicMaterial && o.material.map) this.own(o.material.map); });   // painted afresh for each window
    if (u.tick) this.ticks.push(dt => { if (set.visible || set === this.root) u.tick(dt, this.T); });
    return g;
  };
  F.gear = function (g, x, y, z, s) { const u = g.userData; this.put(g, x, y, z, s); this.ticks.push(dt => { if (u.spin) u.spin.rotation.y += dt * 0.4; if (u.tick) u.tick(dt, this.T); }); return g; };
  F.basic = function (hex, op, add) { return this.own(new T.MeshBasicMaterial({ color: hex, transparent: op !== undefined, opacity: op === undefined ? 1 : op, blending: add ? T.AdditiveBlending : T.NormalBlending, depthWrite: op === undefined, side: T.DoubleSide, toneMapped: false })); };
  /* A soft cone of light: bright at the lamp (the tip), gone at the far end. */
  F.fadeCone = function (hex, k) {
    return this.own(new T.ShaderMaterial({ uniforms: { c: { value: new T.Color(hex) }, k: { value: k } }, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
      vertexShader: 'varying vec2 vU; varying vec3 vN; varying vec3 vV; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 c; uniform float k; varying vec2 vU; varying vec3 vN; varying vec3 vV; void main(){ float a = pow(max(vU.y, 0.0), 1.3) * pow(abs(dot(normalize(vN), normalize(vV))), 1.4) * k; gl_FragColor = vec4(c * a, 1.0); }' }));
  };
  /* A light beam between two points: b.aim([x,y,z], [x,y,z], opacity). */
  F.beam = function (hex, w, mid) {
    const g = new T.Group(), geo = new T.CylinderGeometry(1, 1, 1, 10, 1, true), up = new T.Vector3(0, 1, 0), d = new T.Vector3();
    const core = new T.Mesh(geo, this.basic(mid || 0xffffff, 0.9, true)), halo = new T.Mesh(geo, this.basic(hex, 0.4, true)); g.add(core); g.add(halo); this.put(g);
    g.aim = (a, b, op) => {
      g.visible = op > 0.01; d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = d.length() || 1; d.divideScalar(len);
      g.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); g.quaternion.setFromUnitVectors(up, d); core.scale.set(w * 0.3, len, w * 0.3); halo.scale.set(w, len, w);
      core.material.opacity = 0.9 * op; halo.material.opacity = 0.4 * op;
    };
    g.visible = false; return g;
  };
  /* Clear the belt's loose rocks away from the stage (they come back for the last shot, and in end()). */
  F.tidy = function (r) {
    const M = new T.Matrix4(), v = new T.Vector3(); this.rocks = [];
    K.scene.children.forEach(m => {
      if (!m.isInstancedMesh) return; const was = m.instanceMatrix.array.slice(), now = was.slice();
      for (let i = 0; i < m.count; i++) { M.fromArray(was, i * 16); v.setFromMatrixPosition(M); if (Math.hypot(v.x - this.o.x, v.z - this.o.z) < r) { now[i * 16] = now[i * 16 + 5] = now[i * 16 + 10] = 0; now[i * 16 + 1] = now[i * 16 + 2] = now[i * 16 + 4] = now[i * 16 + 6] = now[i * 16 + 8] = now[i * 16 + 9] = 0; } }
      this.rocks.push({ m, was, now });
    });
    this.rocksOut = null;
  };
  F.clearRocks = function (on) { if (!this.rocks || this.rocksOut === on) return; this.rocksOut = on; for (const r of this.rocks) { r.m.instanceMatrix.array.set(on ? r.now : r.was); r.m.instanceMatrix.needsUpdate = true; } };
  /* A flat ring that spreads and fades: call r.go(t, from, to) with t 0..1. */
  F.wave = function (hex, x, y, z) {
    const m = new T.Mesh(new T.RingGeometry(0.975, 1, 96), this.basic(hex, 0, true)); m.rotation.x = -PI / 2; this.put(m, x, y, z);
    m.go = (k, r0, r1) => { m.visible = k > 0 && k < 1; m.scale.setScalar(lerp(r0, r1, out(k))); m.material.opacity = 0.8 * (1 - k) * (1 - k); }; return m;
  };
  /* Painted words: a tag, a hull name. */
  F.sign = function (text, w, hex, bg, size) {
    const c = K.mk(512, 128), g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, 512, 128); g.strokeStyle = hex; g.lineWidth = 8; g.strokeRect(8, 8, 496, 112); }
    g.fillStyle = hex; g.font = '700 ' + (size || 64) + 'px "Avenir Next", Futura, "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 68);
    const m = this.basic(0xffffff, 1); m.map = this.own(new T.CanvasTexture(c)); m.map.encoding = T.sRGBEncoding; m.side = T.FrontSide;
    return new T.Mesh(new T.PlaneGeometry(w, w / 4), m);
  };
  F.group = function (fn) { const g = new T.Group(); this.put(g); const was = this.into; this.into = g; fn(g); this.into = was; return g; };
  /* Fresh hull paint etc. built from props.js parts: parts = [[bucket, material], ...] */
  const meshes = parts => { const g = new T.Group(); for (const [b, m] of parts) { const x = b.mesh(m); if (x) g.add(x); } return g; };

  /* ---------- a real island, cut into pieces ----------
   * Painted and outlined from the game's own map. o: { lon, lat, deg (height in degrees), asp, size (world
   * units, north to south), split(lon, lat) -> piece, where(lon, lat) -> keep it?, mask(u, v) for plates that
   * aren't islands, thick, paint(ctx, w, h), n }. Returns { g, parts: [{ g, hot, home }] }:
   * every part turns about its own middle; home is where it belongs; hot(k) lights its broken edge. */
  F.slab = function (o) {
    const E = SG.EarthMap, asp = o.asp || 1, ny = o.n || 84, nx = Math.round(ny * asp), H = o.px || 400, Wd = Math.round(H * asp), hx = o.deg * asp / 2 / Math.cos(o.lat * PI / 180);
    const lon0 = o.lon - hx, lon1 = o.lon + hx, lat0 = o.lat - o.deg / 2, lat1 = o.lat + o.deg / 2, N3 = E.noise3;
    const map = E.paintBox(lon0, lat0, lon1, lat1, Wd, H, { extras: true }), read = c => c.getContext('2d').getImageData(0, 0, Wd, H).data, sea = read(map.rough), rel = read(map.relief);
    if (o.paint) o.paint(map.getContext('2d'), Wd, H);
    const px = (u, v) => (clamp(Math.floor(v * H), 0, H - 1) * Wd + clamp(Math.floor(u * Wd), 0, Wd - 1)) * 4, cells = nx * ny;
    let on = new Uint8Array(cells);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const u = (i + 0.5) / nx, v = (j + 0.5) / ny, edge = i < 2 || j < 2 || i > nx - 3 || j > ny - 3;
      on[j * nx + i] = !edge && (o.mask ? o.mask(u, v) : sea[px(u, v)] > 150 && (!o.where || o.where(lerp(lon0, lon1, u), lerp(lat1, lat0, v)))) ? 1 : 0;
    }
    if (!o.mask) {   // drop specks, then grow the land by a strip of shallow sea
      const seen = new Uint8Array(cells), groups = [];
      for (let s = 0; s < cells; s++) if (on[s] && !seen[s]) { const st = [s], g = []; seen[s] = 1; while (st.length) { const c = st.pop(); g.push(c); for (const n of [c - 1, c + 1, c - nx, c + nx]) if (on[n] && !seen[n]) { seen[n] = 1; st.push(n); } } groups.push(g); }
      const big = Math.max(...groups.map(g => g.length)); groups.forEach(g => { if (g.length < big * (o.speck || 0.05)) g.forEach(c => { on[c] = 0; }); });
      for (let it = 0; it < 2; it++) { const w = on.slice(); for (let c = nx; c < cells - nx; c++) if (!on[c] && (on[c - 1] || on[c + 1] || on[c - nx] || on[c + nx])) w[c] = 1; on = w; }
    }
    const id = new Int8Array(cells).fill(-1); let count = 1;
    for (let c = 0; c < cells; c++) if (on[c]) {
      const u = (c % nx + 0.5) / nx, v = (Math.floor(c / nx) + 0.5) / ny, j = (N3(u * 7 + 3, v * 7, 1.5) - 0.5) * 0.12 + (N3(u * 23, v * 23 + 5, 4.5) - 0.5) * 0.05, j2 = (N3(u * 7, v * 7 + 9, 6.5) - 0.5) * 0.12 + (N3(u * 23 + 8, v * 23, 2.5) - 0.5) * 0.05;
      id[c] = o.split ? o.split(lerp(lon0, lon1, u + j / asp), lerp(lat1, lat0, v + j2), u + j / asp, v + j2) : 0; count = Math.max(count, id[c] + 1);
    }
    const at = (i, j) => i < 0 || j < 0 || i >= nx || j >= ny ? -1 : id[j * nx + i], VW = nx + 1, vn = VW * (ny + 1);
    const vx = new Float32Array(vn), vz = new Float32Array(vn), dist = new Float32Array(vn).fill(1e3), nb = new Map();
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = j * VW + i; vx[k] = i / nx; vz[k] = j / ny; if (at(i, j) < 0 || at(i - 1, j) < 0 || at(i, j - 1) < 0 || at(i - 1, j - 1) < 0) dist[k] = 0; }
    for (let j = 1; j <= ny; j++) for (let i = 1; i < nx; i++) { const k = j * VW + i; dist[k] = Math.min(dist[k], dist[k - 1] + 1, dist[k - VW] + 1, dist[k - VW - 1] + 1.41, dist[k - VW + 1] + 1.41); }
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i > 0; i--) { const k = j * VW + i; dist[k] = Math.min(dist[k], dist[k + 1] + 1, dist[k + VW] + 1, dist[k + VW + 1] + 1.41, dist[k + VW - 1] + 1.41); }
    // Smooth the stair-steps: outline corners slide toward their neighbours along the outline. Corners are shared, so pieces still fit.
    const link = (a, b) => { if (!nb.has(a)) nb.set(a, []); nb.get(a).push(b); };
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = j * VW + i; if (i < nx && at(i, j) !== at(i, j - 1)) { link(k, k + 1); link(k + 1, k); } if (j < ny && at(i, j) !== at(i - 1, j)) { link(k, k + VW); link(k + VW, k); } }
    for (let it = 0; it < 5; it++) { const mv = []; nb.forEach((l, k) => { if (l.length === 2) mv.push([k, vx[k] * 0.4 + (vx[l[0]] + vx[l[1]]) * 0.3, vz[k] * 0.4 + (vz[l[0]] + vz[l[1]]) * 0.3]); }); for (const [k, x, z] of mv) { vx[k] = x; vz[k] = z; } }
    const sx = o.size * asp, sz = o.size, th = o.thick || o.size * 0.24, dm = ny * 0.2, hi = o.rise === undefined ? o.size * 0.05 : o.rise;
    const X3 = k => (vx[k] - 0.5) * sx, Z3 = k => (vz[k] - 0.5) * sz;
    const top = k => { const q = px(vx[k], vz[k]); return (sea[q] > 150 ? 0.25 + rel[q] / 255 * hi : 0) * Math.min(1, dist[k] / 3) + (o.bend ? o.bend(vx[k] - 0.5, vz[k] - 0.5) : 0); };
    const low = k => { const u = vx[k], v = vz[k]; return -th * (0.24 + 0.76 * Math.pow(Math.min(1, dist[k] / dm), 0.65)) * (0.7 + 0.6 * N3(u * 9 + 2, v * 9, 3.3)) - Math.abs(N3(u * 26, v * 26, 8.8) - 0.5) * th * 0.35 + (o.bend ? o.bend(u - 0.5, v - 0.5) : 0); };
    const cap = this.own(new T.MeshStandardMaterial({ map: this.tex(map, true), roughnessMap: o.mask ? null : this.tex(map.rough), bumpMap: this.tex(map.relief), bumpScale: 0.25, roughness: o.mask ? 0.62 : 1, metalness: 0, envMap: PR.env, envMapIntensity: 0.7 }));
    if (!F.strata) F.strata = PR.chunk('crust', 1, 11).userData.mesh.material[1];
    const g = new T.Group(), parts = [];
    for (let p = 0; p < count; p++) {
      const pos = [], uv = [], it = [], ib = [], tI = new Map(), bI = new Map(), hp = [], hc = []; let cx = 0, cz = 0, n = 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (id[j * nx + i] === p) { cx += X3(j * VW + i); cz += Z3(j * VW + i); n++; }
      if (!n) continue; cx /= n; cz /= n;
      const vt = k => { if (!tI.has(k)) { tI.set(k, pos.length / 3); pos.push(X3(k) - cx, top(k), Z3(k) - cz); uv.push(vx[k], 1 - vz[k]); } return tI.get(k); };
      const strata = y => clamp(1 + y / (th * 1.35) * 0.97, 0.02, 1);
      const side = (k, y) => { const ang = (vx[k] * sx + vz[k] * sz) / o.size * 3; pos.push(X3(k) - cx, y, Z3(k) - cz); uv.push(ang, strata(y)); return pos.length / 3 - 1; };
      const vb = k => { if (!bI.has(k)) bI.set(k, side(k, low(k))); return bI.get(k); };
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        if (id[j * nx + i] !== p) continue;
        const a = j * VW + i, b = a + 1, c = a + VW, d = c + 1;
        it.push(vt(a), vt(c), vt(b), vt(b), vt(c), vt(d)); ib.push(vb(a), vb(b), vb(c), vb(b), vb(d), vb(c));
        for (const [q, r, o2] of [[a, b, at(i, j - 1)], [b, d, at(i + 1, j)], [d, c, at(i, j + 1)], [c, a, at(i - 1, j)]]) {
          if (o2 === p) continue;
          const ym = k => lerp(top(k), low(k), 0.5), qx = side(q, top(q)), rx = side(r, top(r)), q1 = side(q, ym(q)), r1 = side(r, ym(r)), q2 = side(q, low(q)), r2 = side(r, low(r));
          ib.push(qx, rx, q1, rx, r1, q1, q1, r1, q2, r1, r2, q2);
          if (o2 >= 0) { // a crack: a glowing curtain just outside the broken face, brightest at the bottom like hot rock
            const nxv = -(vz[r] - vz[q]) * -1, nzv = -(vx[r] - vx[q]), l = Math.hypot(nxv, nzv) || 1, ox = nxv / l * 0.12, oz = nzv / l * 0.12;
            const V = (k, y, c2) => { hp.push(X3(k) - cx + ox, y, Z3(k) - cz + oz); hc.push(c2 * 0.9, c2 * 0.25, c2 * 0.03); };
            const t0 = [q, top(q) + 0.05, 0.8], t1 = [r, top(r) + 0.05, 0.8], m0 = [q, lerp(top(q), low(q), 0.3), 0.07], m1 = [r, lerp(top(r), low(r), 0.3), 0.07], b0 = [q, low(q), 0.7], b1 = [r, low(r), 0.7];
            for (const s of [t0, t1, m0, t1, m1, m0, m0, m1, b0, m1, b1, b0]) V(...s);
          }
        }
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(it.concat(ib)); geo.addGroup(0, it.length, 0); geo.addGroup(it.length, ib.length, 1); geo.computeVertexNormals();
      const pg = new T.Group(), hot = this.own(new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
      pg.add(new T.Mesh(geo, [cap, F.strata]));
      if (hp.length) { const hg = new T.BufferGeometry(); hg.setAttribute('position', new T.Float32BufferAttribute(hp, 3)); hg.setAttribute('color', new T.Float32BufferAttribute(hc, 3)); pg.add(new T.Mesh(hg, hot)); }
      pg.position.set(cx, 0, cz); g.add(pg);
      parts.push({ g: pg, home: [cx, 0, cz], hot: k => { hot.opacity = k; hot.visible = k > 0.01; }, to(x, y, z, rx, ry, rz) { pg.position.set(cx + x, y, cz + z); pg.rotation.set(rx || 0, ry || 0, rz || 0); } });
    }
    (this.into || this.root).add(g);
    return { g, parts, cap };
  };
  F.tex = function (c, srgb) { const t = this.own(new T.CanvasTexture(c)); if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };

  /* ---------- bigger props ---------- */
  /* A little Ark drone: a round body with one eye. d.eye(hex) changes its mood. */
  F.drone = function (s) {
    const m = new PR.Bucket(), d = new PR.Bucket(), sol = new PR.Bucket(), M = PR.M;
    m.add(new T.SphereGeometry(1, 20, 14)); d.add(PR.torusY(1.02, 0.12, 8, 28)); d.add(new T.CylinderGeometry(0.62, 0.62, 0.3, 20), M([0.86, 0, 0], [0, 0, PI / 2]));
    for (const q of [1, -1]) { d.add(new T.BoxGeometry(0.14, 0.14, 0.9), M([0, 0, q * 1.3])); sol.add(new T.BoxGeometry(1.1, 0.06, 1.5), M([0, 0, q * 2.3])); }
    d.add(new T.CylinderGeometry(0.04, 0.04, 1, 6), M([-0.3, 1.4, 0]));
    const g = meshes([[m, PR.mat.light], [d, PR.mat.dark], [sol, PR.mat.solar]]), em = this.basic(0x5ef0ff), eye = new T.Mesh(new T.SphereGeometry(0.42, 14, 10), em); eye.position.x = 0.86; g.add(eye);
    const gl = K.glowSprite(0x5ef0ff, 3.4); gl.position.set(1.3, 0, 0); g.add(gl);
    g.eye = (hex, k) => { em.color.setHex(hex); gl.material.color.setHex(hex); gl.material.opacity = k === undefined ? 0.8 : k; }; g.rotation.order = 'YXZ';
    return this.put(g, 0, 0, 0, s || 2);
  };
  /* The Magpie Salvage ship: a long black scavenger with two folding claws and a claim light. About 100 long, nose +x. */
  F.magpie = function () {
    const B = () => new PR.Bucket(), M = PR.M, dark = B(), mid = B(), pink = B(), warm = B(), black = B(), cyl = PR.cyl, box = PR.rbox, claws = [];
    dark.add(PR.lathe([[2, -34], [8, -31], [10.5, -18], [11, 6], [9, 22], [4, 34], [0.5, 37]], 10), M([0, 0, 0], [0, 0, -PI / 2]));
    mid.add(box(40, 5, 12, 1.4), M([-6, 9, 0])); black.add(box(16, 5, 9, 1.4), M([12, 11, 0])); mid.add(box(9, 4, 6, 1), M([14, 15, 0]));
    for (const s of [1, -1]) {
      mid.add(box(24, 7, 6, 1.6), M([-14, -2, s * 13])); black.add(cyl(4.2, 5, 12, 14), M([-34, -2, s * 13], [0, 0, PI / 2])); warm.add(cyl(3.5, 3.5, 0.6, 18), M([-40.2, -2, s * 13], [0, 0, PI / 2]));
      dark.add(box(12, 1.6, 12, 0.8), M([-12, 1, s * 7])); pink.add(box(20, 0.6, 0.6, 0.1), M([-14, 1.8, s * 15.6]));
      black.add(PR.lathe([[0.1, 0], [3.8, 1], [5.4, 6]], 6), M([-26, 6, s * 7], [s * 0.3, 0, 0.5]));
    }
    // Mismatched crates strapped along the spine: other people's lost property.
    [[-22, 14, 3, 6], [-15, 14, -3, 5], [-20, 14, -4, 4], [-7, 13.5, 3.5, 5], [-1, 13.5, -3, 4]].forEach(([x, y, z, s], i) => (i % 2 ? mid : dark).add(box(s, s * 0.8, s, 0.5), M([x, y, z], [0, i, 0])));
    for (let i = 0; i < 9; i++) warm.add(new T.BoxGeometry(1.1, 0.9, 0.3), M([-12 + i * 3.4, 2.4, 10.6])); for (let i = 0; i < 9; i++) warm.add(new T.BoxGeometry(1.1, 0.9, 0.3), M([-12 + i * 3.4, 2.4, -10.6]));
    warm.add(new T.BoxGeometry(0.4, 1.6, 6.4), M([18.4, 15.6, 0])); pink.add(PR.torusY(9.3, 0.35, 8, 40), M([21.5, 0, 0], [0, 0, PI / 2]));
    const g = meshes([[dark, PR.mat.dark], [mid, PR.mat.mid], [black, PR.mat.black], [pink, PR.lamp(0xff4f8a)], [warm, PR.lamp(0xffc98a)]]);
    for (const s of [1, -1]) {
      const a = new T.Group(), b = new T.Group(), c1 = B(), c2 = B(), y = B(); a.position.set(24, -7, s * 7); g.add(a); b.position.set(20, 0, 0); a.add(b);
      c1.add(box(21, 2.6, 2.6, 0.6), M([10, 0, 0])); y.add(new T.SphereGeometry(2.4, 14, 10), M([20, 0, 0])); y.add(new T.SphereGeometry(2.6, 14, 10)); c2.add(box(15, 2, 2.2, 0.5), M([7, 0, 0])); c2.add(new T.ConeGeometry(1.6, 6, 6), M([16, 0, -s * 1.6], [0, 0, -PI / 2]));
      a.add(meshes([[c1, PR.mat.mid], [y, PR.mat.gold]])); b.add(meshes([[c2, PR.mat.dark]])); claws.push([a, b, s]);
    }
    const nameL = this.sign('MAGPIE SALVAGE', 26, '#ff8fb6', null, 54); nameL.position.set(-13, -1.5, 16.2); g.add(nameL); const nameR = nameL.clone(); nameR.position.z = -16.2; nameR.rotation.y = PI; g.add(nameR);
    const lampS = K.glowSprite(0xff6b9a, 14); lampS.position.set(26, -9, 0); g.add(lampS); const eng = [1, -1].map(s => { const e = K.glowSprite(0xffa060, 16); e.position.set(-42, -2, s * 13); g.add(e); return e; });
    // k: 0 folded, 1 reaching out to grab
    g.claw = k => claws.forEach(([a, b, s]) => { a.rotation.y = -s * lerp(0.2, 0.62, k); b.rotation.y = s * lerp(0.3, 1.25, k); a.rotation.z = -lerp(0.1, 0.3, k); });
    g.lampS = lampS; g.eng = eng; g.claw(0); g.rotation.order = 'YXZ'; return this.put(g);
  };
  /* One of Bram's ice haulers: a stubby yellow tractor with big lamps. Nose +x, about 12 long. */
  F.hauler = function (s) {
    const B = () => new PR.Bucket(), M = PR.M, y = B(), d = B(), w = B(), box = PR.rbox;
    y.add(box(9, 5, 7, 1.2), M([0, 0, 0])); y.add(box(4, 3.4, 5.4, 0.9), M([2.6, 4, 0])); d.add(box(3, 2, 8.4, 0.5), M([-3.6, 0, 0])); d.add(box(10, 1.2, 1.4, 0.3), M([0, -3, 2.8])); d.add(box(10, 1.2, 1.4, 0.3), M([0, -3, -2.8]));
    for (const q of [1, -1]) { d.add(PR.cyl(1.7, 2, 4, 14), M([-5, 0.4, q * 2.4], [0, 0, PI / 2])); w.add(new T.SphereGeometry(0.8, 12, 8), M([4.7, 1, q * 2.4])); d.add(PR.torusY(0.95, 0.2, 6, 18), M([4.6, 1, q * 2.4], [0, 0, PI / 2])); }
    w.add(new T.BoxGeometry(0.2, 1.4, 4), M([4.7, 4.3, 0]));
    const paint = this.own(new T.MeshStandardMaterial({ color: 0xe0a126, map: PR.panelTex, metalness: 0.4, roughness: 0.5, envMap: PR.env })), g = meshes([[y, paint], [d, PR.mat.dark], [w, PR.lamp(0xfff0c0)]]);
    for (const q of [1, -1]) { const l = K.glowSprite(0xffe0a0, 9); l.position.set(5.6, 1, q * 2.4); g.add(l); const e = K.glowSprite(0xff9a50, 6); e.position.set(-7.6, 0.4, q * 2.4); g.add(e); }
    const st = K.glowSprite(0xffa000, 8); st.position.set(1.6, 6.6, 0); g.add(st); this.ticks.push(() => { st.material.opacity = 0.15 + 0.85 * Math.max(0, Math.sin(this.T * 5)); }); g.rotation.order = 'YXZ';
    return this.put(g, 0, 0, 0, s || 1);
  };

  /* ---------- running a film ---------- */
  function begin(id, spec) {
    end(); S = X.S; A = X.A; K = S.kit(); T = K.T;
    if (!hooked) { hooked = true; S.onFrame(frame); }
    now = new Stage(id, spec);
    try { spec.build && spec.build(now); if (now.sets.land) now.board(); } catch (e) { console.warn('film ' + id, e); }
    // Compile and upload now, behind the black, so no shot stutters when it first appears.
    now.owned.forEach(x => { if (x.isTexture) K.renderer.initTexture(x); }); K.renderer.compile(K.scene, K.camera);
  }
  const spec1 = f => !!f.spec.shots[f.shot];   // the intro borrows a few shots from main.js; leave those alone
  /* Runs inside S.frame, just before drawing, so the first frame of every line is already staged. */
  function frame(dt) {
    const f = now; if (!f) return;
    const c = X.G.cut; if (!c || !c.film || c.film !== SG.Films[f.id]) { end(); return; }   // the player left for another screen
    const ln = c.lines[c.i]; if (!ln) return;
    if (ln.shot !== f.shot) { f.first = f.shot === null; f.black = f.fadeOut = 0; f.shot = ln.shot; f.t = 0; f.fired = []; f.p.v.fill(null); f.p.size.fill(0); for (const k in f.sets) f.sets[k].visible = k === ln.shot; } else f.t += dt;
    f.line = ln; f.dt = dt; f.T += dt; f.cueI = 0;
    if (plough) plough.shown = false;
    f.clearRocks(f.shot !== 'land');
    try { const s = f.spec.shots[f.shot]; if (s) s(f, f.t, dt); for (const k of f.ticks) k(dt); } catch (e) { if (!f.bad) { f.bad = e; console.warn('film ' + f.id + ' ' + f.shot, e); } }
    if (plough) plough.g.visible = plough.shown;
    drawTug(f, dt); stepParticles(f, dt);
    if (!spec1(f)) { f.fade.style.opacity = 0; if (!f.ship) return; }
    // Shots fade up from black, unless they are listed as hard cuts; a shot can also hold black (f.black) or fade itself out (f.fadeOut).
    const hard = f.spec.hard && f.spec.hard[f.shot] && !f.reduce; f.fade.style.opacity = Math.max(f.black || 0, f.fadeOut || 0, hard ? 0 : f.first && f.spec.hard ? 0 : 1 - io(f.t / (f.reduce ? 0.7 : 0.28))).toFixed(3);
    const cs = f.spec.card || c.lines[0].shot, show = f.shot === cs && f.t > 0.45 && f.t < (f.spec.cardFor || 3.9); if (show !== f.cardOn) { f.cardOn = show; f.card.classList.toggle('on', show); }
  }
  function end() {
    const f = now; now = null; if (!f) return;
    f.fade.remove(); f.card.remove(); f.skip.remove(); S.ship({ visible: false }); K.boardLight.intensity = 0; f.clearRocks(false);
    if (plough && plough.g.parent) plough.g.parent.remove(plough.g);   // the model is kept for next time, out of the scene
    f.root.traverse(o => {
      if (o.geometry && !o.geometry.userData.keep && !o.isSprite) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) if (m.isSpriteMaterial || m.isShaderMaterial || (m.isMeshBasicMaterial && m.transparent)) m.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    f.owned.forEach(x => x.dispose()); K.scene.remove(f.root);
  }
  // Earth is dimmed behind the action (spec.dim), so the props stay the brightest thing on screen.
  const blank = () => { if (now) S.earthDim(now.dim === undefined ? (now.spec.dim === undefined ? 0.5 : now.spec.dim) : now.dim); };
  function film(id, spec) {
    const shots = {}; for (const k in spec.shots) shots[k] = blank;   // drawn from frame(), above
    SG.Films[id] = { lines: spec.lines, shots, start(x) { X = x; begin(id, spec); }, stop() { end(); } };
  }

  /* ================= LEVEL 1: LOW ORBIT ================= */
  const c1of = s => (s && s.camp && s.camp.choices && s.camp.choices.c1) || null;
  /* Drift a cut island apart: k 0 (whole) .. 1 (loose), each part along its own direction. */
  const drift = (parts, dirs, k, t, wob) => parts.forEach((p, i) => { const d = dirs[i] || [0, 0, 0]; p.to(d[0] * k, d[1] * k + Math.sin(t * 0.8 + i * 2) * (wob || 0.6) * k, d[2] * k, (d[3] || 0) * k, (d[4] || 0) * k, (d[5] || 0) * k); });
  /* A debris storm: streaks racing past and distant violet lightning. */
  F.storm = function (rate, r) {
    this.st = (this.st || 0) + rate * this.dt;
    while (this.st > 1) { this.st--; this.emit(-r * 1.6, rnd(-0.6, 0.9) * r, rnd(-1.6, 0.6) * r, rnd(90, 170), rnd(-6, 6), rnd(-6, 6), rnd(1.4, 2.2), rnd(0.8, 2), Math.random() < 0.5 ? [0.75, 0.6, 1] : [1, 0.8, 0.6], 0); }
    if (!this.streak) {
      const m = this.streak = new T.InstancedMesh(new T.BoxGeometry(1, 0.16, 0.16), this.basic(0xcdb8ff, 0.5, true), 90); m.frustumCulled = false; this.root.add(m);
      this.sk = []; for (let i = 0; i < 90; i++) this.sk.push({ x: rnd(-2, 2), y: rnd(-0.8, 1), z: rnd(-1.8, 0.75), v: rnd(1.3, 2.6), l: rnd(6, 22) });
    }
    const n = Math.min(90, Math.round(rate)), M4 = new T.Matrix4(); this.streak.count = n;
    for (let i = 0; i < n; i++) { const q = this.sk[i]; q.x += q.v * this.dt * (this.reduce ? 0.4 : 1); if (q.x > 2) q.x -= 4; M4.makeScale(q.l, 1, 1).setPosition(q.x * r, q.y * r, q.z * r); this.streak.setMatrixAt(i, M4); }
    this.streak.instanceMatrix.needsUpdate = true;
    if (!this.bolts) this.bolts = [0, 1, 2].map(i => this.glow(0xa98bff, r * 1.5, (i - 1) * r * 1.1, r * 0.5, -r * 1.4, 0));
    this.bolts.forEach((b, i) => { const k = Math.max(0, Math.sin(this.T * (1.9 + i * 0.7) + i * 2)); b.material.opacity = this.reduce ? 0.12 : 0.08 + 0.5 * Math.pow(k, 14); });
  };

  film('iceland', {
    place: 'North Atlantic · in two halves',
    lines: s => [Q('whole', 4.4), L('rift', 'reyes', 'Iceland sits right where two of Earth’s plates pull apart. It was splitting long before the asteroid came.'),
      L('land', 'kessa', c1of(s) === 'srilanka' ? 'The storm’s gone, Wren. My archive is still on that island. Let’s get it back in one piece.' : 'And my archive is somewhere in the middle. In one piece, I hope. Unlike the island.')],
    build(f) {
      const R = SG.EarthMap.regions.iceland;
      f.isle = f.slab({ lon: R.lon, lat: R.lat, deg: 4.2, asp: 1.35, size: 52, split: (lon, lat) => (lon < -18.6 + (lat - 65) * 0.9 ? 0 : 1) });
      f.heat = f.glow(0xff6a20, 60, 0, -10, 0, 0);
      f.in('whole', () => { f.ring = f.wave(0xffa050, 0, 1, 0); });
      f.in('land', () => {}); f.apart = 0;
    },
    shots: {
      whole(f, t) {
        const k = out(seg(t, 1.5, 4.4)); f.apart = k;
        f.isle.parts.forEach(p => p.hot(seg(t, 0.5, 1.6))); drift(f.isle.parts, [[-9, 1.5, 1, 0.06, 0.05, 0.10], [9, -1.5, -1, -0.05, -0.06, -0.09]], k, t);
        f.heat.material.opacity = 0.7 * seg(t, 1.2, 2); f.ring.go(seg(t, 1.5, 2.7), 4, 60);
        f.sfx(0.5, 'warn'); f.sfx(1.5, 'bump'); f.shake(1.5, 3); f.cue(1.5, () => { f.sparks(0, 0, 0, 90, 0xff8a30, 26, 1.1, 1.8); f.dust(0, -4, 0, 24, 0xff5a18, 12, 11, 2.4); });
        if (t > 1.5) f.embers(0, -8, 0, 5, 20, 60, 0xff7a28, 9);
        f.cam({ dist: [82, 98], yaw: [PI / 2 - 0.35, PI / 2 + 0.05], pitch: [0.62, 0.42], dur: 4.4 });
      },
      rift(f, t) {   // low between the halves, along the glowing crack
        const k = 1 + t * 0.05; drift(f.isle.parts, [[-9, 1.5, 1, 0.06, 0.05, 0.10], [9, -1.5, -1, -0.05, -0.06, -0.09]], k, t);
        f.isle.parts.forEach(p => p.hot(0.85 + 0.15 * Math.sin(t * 5))); f.heat.material.opacity = 0.75 + 0.1 * Math.sin(t * 3);
        f.embers(0, -9, 0, 5, 22, 90, 0xff8030, 8); f.sfx(0.1, 'whoosh');
        f.cam({ at: [[-2, 3, 10], [2, 0, -10]], dist: [46, 34], yaw: [PI / 2 + 0.42, PI / 2 + 0.1], pitch: [0.34, 0.24], dur: 7, sx: innerWidth > innerHeight ? 0.16 : 0 });
      },
      land(f, t) {
        drift(f.isle.parts, [[-15, 0, 4, 0, 0.12, 0], [15, 0, -4, 0, -0.1, 0]], io(t / 3) * 0.7 + 0.6, t, 0.3); f.isle.parts.forEach(p => p.hot(0.6)); f.heat.material.opacity = 0.35;
        f.embers(0, -6, 0, 8, 20, 14, 0xff8030, 5);
        const p = u => { const k = out(u / 3.4); return [lerp(-120, -44, k), 6 * (1 - k) + 1, lerp(70, 26, k) - 10 * Math.sin(k * PI)]; };
        f.fly(p, t, { thrust: t < 2.4 ? 0.8 : 0.15, retro: t > 2 && t < 3 ? 0.8 : 0 }); f.sfx(0.2, 'boost'); f.land();
      },
    },
  });

  film('srilanka', {
    place: 'Indian Ocean · in two halves',
    lines: s => [L('drop', 'pip', 'It’s shaped like a teardrop!'), Q('cradle', 4.6),
      L('land', 'tomas', c1of(s) === 'iceland' ? 'We waited for this one, Wren. There’s a seed vault in those hills. Please, bring it home.' : 'There’s a seed vault in those hills. Four hundred people are waiting for what’s inside.')],
    build(f) {
      const R = SG.EarthMap.regions.srilanka;
      f.isle = f.slab({ lon: R.lon, lat: R.lat, deg: 4.4, asp: 0.72, size: 56, where: lon => lon > 79.6, split: (lon, lat) => (lat > 7.75 + (lon - 80.7) * 0.15 ? 0 : 1) });
      // The seed vault: a tiny green light in the hills of the southern half.
      f.vault = K.glowSprite(0x9dff6a, 7); f.vault.position.set(-2, 4, 4); f.isle.parts[1].g.add(f.vault);
      f.in('cradle', () => { f.probe = f.drone(2.4); f.w1 = f.wave(0xd8f6ff, 0, 3, 0); }); f.in('land', () => {});
    },
    shots: {
      drop(f, t) {   // hanging in the dark like a tear on Earth's cheek
        f.vault.material.opacity = 0.2 + 0.8 * Math.pow(Math.max(0, Math.sin(t * 2.6)), 3); f.isle.parts.forEach(p => { p.to(0, 0, 0); p.hot(0.25); }); f.isle.g.rotation.set(0.95, Math.sin(t * 0.5) * 0.25, 0); f.isle.g.position.y = 4;
        if (Math.random() < 0.25) f.emit(rnd(-14, 14), rnd(-24, -14), rnd(4, 12), 0, -4, 0, 2, 0.6, [0.5, 0.8, 1], 0);
        f.cam({ dist: [118, 84], yaw: [PI / 2 - 0.3, PI / 2], pitch: [0.05, 0.14], dur: 5 });
      },
      cradle(f, t) {   // a drone nudges one half into the other: the first stops dead, the second flies off
        const [a, b] = f.isle.parts; f.isle.g.rotation.set(0, 0, 0); f.isle.g.position.y = 0;
        const h1 = 1.1, h2 = 2.1, z = lerp(-20, -3, seg(t, h1, h2)), off = Math.max(0, t - h2) * 19;
        a.to(0, 0, z, 0, 0.1, 0); b.to(-off * 0.12, off * 0.1, 2 + off, off * 0.012, off * 0.02, 0); a.hot(0.4); b.hot(0.4);
        const zf = a.home[2] + z - 25; const d = f.probe; d.position.set(1, 2, t < h1 ? lerp(zf - 48, zf + 6.5, inn(t / h1)) : lerp(zf + 6, -52, out((t - h1) / 1.6))); d.rotation.y = -PI / 2; d.rotation.z = t > h1 ? 0.5 * Math.exp(-(t - h1) * 1.5) * Math.sin((t - h1) * 12) : 0;
        d.eye(t > h2 + 0.5 ? 0xffc35a : 0x5ef0ff); f.sfx(0.1, 'whoosh'); f.sfx(h1, 'nudge'); f.sfx(h2, 'knock', 1); f.shake(h2, 1.6); f.sfx(h2 + 0.8, 'misfit');
        f.cue(h2, () => f.sparks(0, 2, 4, 50, 0xffd9a0, 24, 0.9, 1)); f.w1.position.z = 4; f.w1.go(seg(t, h2, h2 + 0.9), 4, 44);
        f.vault.material.opacity = 0.9;
        f.cam({ at: [[0, 0, -8], [0, 0, 18]], dist: [80, 92], yaw: 0.5, pitch: [0.42, 0.34], dur: 4.6, e: io });
      },
      land(f, t) {
        const [a, b] = f.isle.parts, k = out(t / 3); a.to(4, 0, -14, 0, 0.15, 0); b.to(-6, 0, lerp(44, 12, k), 0, 0.1 - k * 0.3, 0); a.hot(0.3); b.hot(0.3); f.vault.material.opacity = 0.5 + 0.5 * Math.sin(t * 4);
        const p = u => { const q = out(u / 3.2); return [lerp(100, 30, q), 1, lerp(70, 34, q)]; }; f.fly(p, t, { thrust: t < 2 ? 0.8 : 0.1, retro: t > 1.8 && t < 3 ? 0.8 : 0 });
        f.sfx(0.1, 'boost'); f.land();
      },
    },
  });

  film('madagascar', {
    place: 'Indian Ocean · in three pieces', cardFor: 3.8,
    lines: s => c1of(s) === 'srilanka'
      ? [Q('storm', 4), L('plough', 'tomas', 'That’s the Plough. When she holds something, it stays held.'), L('land', 'pip', 'The storm can blow all it likes!')]
      : [Q('storm', 4), L('brake', 'kessa', 'Test one. Brake on my mark. Three, two… ah. You’ve stopped already.'), L('land', 'kessa', 'It works. Try not to sound surprised.')],
    build(f) {
      const R = SG.EarthMap.regions.madagascar;
      f.isle = f.slab({ lon: R.lon, lat: R.lat, deg: 14.6, asp: 0.6, size: 74, where: lon => lon > 43, split: (lon, lat) => (lat > -16.6 ? 0 : lat > -21.6 ? 1 : 2) });
      f.in('brake', () => { f.wall = f.rock(47, 15, 34, 0, -8, 2); f.peb = f.rock(9, 1.1, 0, 0, 0); f.w = f.wave(0x9fe9ff, 0, 1, 0); });
      f.in('plough', () => { f.b = [0, 1, 2, 3].map(() => f.beam(0xc8e36b, 0.8)); f.w2 = f.wave(0xc8e36b, 0, 5, 0); f.stone = f.rock(25, 5, 0, 0, 0); });
      f.in('land', () => {});
    },
    shots: {
      storm(f, t) {
        f.storm(f.reduce ? 25 : 90, 90); const d = [[-6, 4, -14, 0.5, 0.4, 0.3], [2, 0, 2, -0.3, 0.2, 0.4], [16, -4, 12, 0.6, -0.5, -0.4]];
        drift(f.isle.parts, d, 0.4 + t * 0.32, t, 2); f.isle.parts.forEach(p => p.hot(0.6)); f.sfx(0.3, 'whoosh'); f.sfx(1.4, 'bump'); f.shake(1.4, 2.5); f.sfx(2.6, 'whoosh');
        f.cam({ dist: [130, 112], yaw: [PI / 2 + 0.5, PI / 2 - 0.1], pitch: [0.2, 0.34], dur: 4 });
      },
      brake(f, t) {   // full speed at a boulder, and a dead stop with a metre to spare
        f.isle.g.position.set(0, -14, -70); f.storm(f.reduce ? 8 : 24, 90);
        const T0 = 2.6, stop = 13, x = t < T0 ? lerp(-92, stop, Math.pow(t / T0, 1.25)) : stop, retro = t > T0 - 0.35 && t < T0 + 0.35;
        f.tug({ x, y: 0.4, z: -8, h: 0, vx: t < T0 ? 45 : 0, vz: 0, thrust: t < T0 - 0.4 ? 1 : 0.05, retro: retro ? 1 : 0, scale: 2.4 });
        const u = Math.max(0, t - T0); f.peb.position.set(t < T0 ? x + 4 : Math.min(18.5, stop + 4 + u * 9) - Math.max(0, u - 0.17) * 3, 4 + (u > 0.17 ? Math.sin(Math.min(1, u - 0.17) * 2) * 2 : 0), -8 + u * 1.5); f.peb.rotation.set(t * 3, t * 2, 0);
        f.wall.rotation.y = 0.4 + t * 0.02; f.w.position.set(stop + 6, 0.4, -8); f.w.go(seg(t, T0, T0 + 0.7), 2, 22);
        f.sfx(0.05, 'boost'); f.sfx(T0 - 0.2, 'burn'); f.sfx(T0, 'clunk'); f.sfx(T0 + 0.2, 'land', 1); f.cue(T0 - 0.05, () => f.dust(stop + 6, 1, -8, 14, 0x9fe9ff, 14, 5, 0.9));
        f.cam({ at: [[-24, 0, -8], [14, 2, -8]], dist: [66, 44], yaw: [PI / 2 + 0.35, PI / 2 - 0.12], pitch: [0.2, 0.16], dur: 2.8, e: io });
      },
      plough(f, t, dt) {   // she drops in over the tumbling cape, grips it, and a stray rock bounces off
        f.storm(f.reduce ? 8 : 30, 90); const g = seg(t, 1.5, 2.1), cape = f.isle.parts[2], w = 1 - out(g);
        f.isle.parts[0].to(-14, 0, -44, 0.2, 0.2, 0); f.isle.parts[1].to(-8, 0, -34, -0.1, 0.1, 0.1); cape.to(4, w * 3, -18, w * 0.5 * Math.sin(t * 2), w * t * 0.25, w * 0.4); f.isle.parts.forEach(p => p.hot(0.4));
        const cx = cape.home[0] + 4, cz = cape.home[2] - 18, y = lerp(60, 15, out(t / 1.7)); f.crewTug({ x: cx, y, z: cz, h: -PI / 2, scale: 3, thrust: t < 1.6 ? 0.8 : 0.1, clamp: g, pull: g > 0.5 }, dt);
        [[-9, -6], [9, -6], [9, 7], [-9, 7]].forEach(([dx, dz], i) => f.b[i].aim([cx + dx * 0.12, y - 1, cz + dz * 0.12], [cx + dx, 2, cz + dz], g * (0.7 + 0.15 * Math.sin(t * 9 + i))));
        const h = 3.1, s = t < h ? lerp(74, 15, t / h) : 15 + (t - h) * 16; f.stone.position.set(cx + s, 1 + Math.max(0, t - h) * 5, cz + 3 + Math.max(0, t - h) * 4); f.stone.rotation.set(t * 2, t, 0);
        f.w2.position.set(cx, 3, cz); f.w2.go(seg(t, 1.6, 2.5), 4, 34); f.sfx(0.1, 'whoosh'); f.sfx(1.6, 'clamp'); f.sfx(h, 'rock'); f.shake(h, 1); f.cue(h, () => f.sparks(cx + 11, 2, cz + 3, 40, 0xffd9a0, 22, 0.9, 1));
        f.cam({ at: [cx, 5, cz], dist: [96, 72], yaw: [PI / 2 + 0.5, PI / 2 + 0.15], pitch: [0.18, 0.3], dur: 3.4 });
      },
      land(f, t, dt) {
        f.isle.g.position.set(0, 0, 0); f.storm(f.reduce ? 8 : 26, 100); const k = out(t / 3); f.isle.parts[0].to(-20, 0, -6, 0, 0.2, 0); f.isle.parts[1].to(2, 0, 0, 0, -0.1, 0); f.isle.parts[2].to(18, 0, 6, 0, 0.3 * k, 0); f.isle.parts.forEach(p => p.hot(0.3));
        const p = u => { const q = out(u / 3); return [lerp(-130, -44, q), 1, lerp(50, -10, q)]; }; f.fly(p, t, { thrust: t < 2 ? 0.8 : 0.1, retro: t > 1.8 && t < 2.8 ? 1 : 0 }); f.sfx(0.1, 'boost');
        if (f.b && c1of(X.save) === 'srilanka') f.crewTug({ x: lerp(100, 34, k), y: 16, z: lerp(-60, 6, k), h: PI - 0.4, scale: 2.4, thrust: 0.4 }, dt);
        f.land();
      },
    },
  });

  film('britain', {
    place: 'North Sea · in three pieces',
    lines: [L('cloud', 'pip', 'Look! It still has its own weather!'), L('snow', 'reyes', 'That’s its rain, Pip. Out here every drop freezes solid.'), L('land', 'pip', 'So Wren has to fix it… in the snow. Best job ever.')],
    build(f) {
      const R = SG.EarthMap.regions.britain;
      f.isle = f.slab({ lon: R.lon, lat: R.lat, deg: 10.2, asp: 0.62, size: 78, speck: 0.3, where: (lon, lat) => !(lon < -5.3 && lat < 55.35 && lat > 50.6) && !(lat < 51 && lon > 1.42) && lat > 49.8, split: (lon, lat) => (lat > 55.9 ? 0 : lat > 53.4 ? 1 : 2) });
      const puff = new T.SphereGeometry(1, 18, 12), cm = f.own(new T.MeshStandardMaterial({ color: 0xb8c2d2, roughness: 1, emissive: 0x57657c, emissiveIntensity: 0.35 }));
      f.cloud = f.group(() => { [[0, 0, 0, 6], [6, -1, 1, 4.6], [-6, -0.8, 0.5, 5], [11, -2, 0, 3], [-11, -2, 0, 3.2], [2.5, 2.6, -1, 4.6], [-3.6, 2.2, 1, 4.2]].forEach(([x, y, z, s]) => { const m = new T.Mesh(puff, cm); f.put(m, x, y, z); m.scale.set(s, s * 0.72, s); }); });
      f.in('land', () => {});
      f.flake = (n, x, y, z) => { for (let i = 0; i < n; i++) if (Math.random() < 0.55) f.emit(x + rnd(-11, 11), y, z + rnd(-5, 5), rnd(-1.4, 1.4), rnd(-9, -5), rnd(-1.4, 1.4), rnd(1.6, 3), rnd(0.5, 1.1), [0.85, 0.94, 1], 0.3); };
    },
    shots: {
      cloud(f, t) {   // three pieces in a leaning stack, and one stubborn grey cloud above the top one
        drift(f.isle.parts, [[-4, 6, -6, 0.1, 0.1, 0.12], [3, 0, 0, 0, -0.05, -0.06], [-2, -5, 8, -0.06, 0.08, 0.05]], 1, t, 0.8); const s = f.isle.parts[0]; f.cloud.position.set(s.home[0] - 2 + Math.sin(t * 0.7) * 2, 27, s.home[2] - 4); f.flake(3, f.cloud.position.x, 23, f.cloud.position.z);
        f.sfx(0.4, 'spark', 1); f.cam({ at: [[0, 4, 0], [-3, 18, -24]], dist: [140, 66], yaw: [PI / 2 - 0.4, PI / 2 + 0.2], pitch: [0.3, 0.12], dur: 3.6 });
      },
      snow(f, t) {   // the tug slides in underneath; the cloud decides to follow it
        drift(f.isle.parts, [[-4, 6, -6, 0.1, 0.1, 0.12], [3, 0, 0, 0, -0.05, -0.06], [-2, -5, 8, -0.06, 0.08, 0.05]], 1.2, t, 0.8);
        const p = u => [lerp(-54, 44, io(u / 5.5)), 13, 10 + Math.sin(u * 0.8) * 3], c = f.fly(p, t, { scale: 2.2, thrust: 0.35 }), k = io(seg(t, 1.4, 4.4)), x = lerp(-10, p(Math.max(0, t - 0.35))[0], k);
        f.cloud.position.set(x, 30 + Math.sin(t * 2) * 0.6, lerp(-16, c[2] - 1, io(t / 2.2))); f.flake(5, f.cloud.position.x, 26, f.cloud.position.z); f.sfx(2, 'blip'); f.sfx(3.2, 'spark', 2);
        f.cam({ at: [[-16, 20, 6], [26, 22, 8]], dist: [74, 58], yaw: [PI / 2 + 0.25, PI / 2 - 0.2], pitch: 0.14, dur: 5.5 });
      },
      land(f, t) {
        const k = io(t / 3.4); drift(f.isle.parts, [[8, 0, 4], [-12, 0, 0], [6, 0, 6]], k, t, 0.3); const p = u => [lerp(-60, 36, out(u / 3.4)), 1, lerp(40, 22, out(u / 3.4))], c = f.fly(p, t, { thrust: t < 2 ? 0.7 : 0.1 });
        f.cloud.position.set(c[0] - 4 * Math.exp(-t) - 3, 15, c[2] - 1); f.cloud.scale.setScalar(lerp(1, 0.6, k)); f.flake(2, c[0] - 3, 12, c[2]); f.sfx(0.1, 'boost'); f.land();
      },
    },
  });

  film('council', {
    place: 'Aboard the Ark',
    lines: [Q('ark', 3.4), L('votes', 'oduya', 'That’s nine votes today. Nine votes, nine ties.'), L('pop', 'reyes', 'And now we’ve broken the projector.'), L('land', 'oduya', 'Somebody find Wren. Please.')],
    build(f) {
      // The Ark hangs 30 above the map plane; the council deck set floats high above it, open to the stars.
      f.deck = [0, 330, 150]; const [dx, dy, dz] = f.deck;
      f.in(null, () => {
        f.room = f.group(g => {
          const metal = new PR.Bucket(), dark = new PR.Bucket(), lamp = new PR.Bucket(), M = PR.M;
          dark.add(PR.cyl(46, 47, 2, 48), M([0, -1, 0])); metal.add(PR.torusY(46, 0.9, 8, 72)); metal.add(PR.torusY(46, 1.4, 8, 72), M([0, 36, 0]));
          for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + 0.13; if (Math.cos(a - 0.85) < 0.3) metal.add(PR.cyl(0.7, 1.1, 36, 8), M([Math.cos(a) * 46, 18, Math.sin(a) * 46])); lamp.add(new T.BoxGeometry(0.5, 0.3, 7), M([Math.cos(a) * 34, 0.12, Math.sin(a) * 34], [0, -a + PI / 2, 0])); }
          dark.add(PR.lathe([[4, 0], [3, 3], [9, 6], [14, 7], [14, 8], [0.1, 8]], 40)); lamp.add(PR.torusY(13.6, 0.22, 6, 64), M([0, 8.1, 0]));
          g.add(metal.mesh(PR.mat.light)); g.add(dark.mesh(PR.mat.dark)); g.add(lamp.mesh(PR.lamp(0x5ef0ff)));
        });
        f.room.position.set(dx, dy, dz);
      });
      // Four seats, four very different council members, seen as small figures round the table.
      f.folk = [['tomas', 0x4c5a14, 1.05], ['pip', 0xb8400c, 0.74], ['reyes', 0x0c5a34, 1], ['oduya', 0x12295c, 1.05]].map(([who, col, s], i) => {
        const a = -0.05 + i * 0.6, g = new T.Group(), cloth = f.own(new T.MeshStandardMaterial({ color: col, roughness: 0.85 })), skin = f.own(new T.MeshStandardMaterial({ color: new T.Color(SG.Content.people[who].skin).multiplyScalar(0.62), roughness: 0.7 })), hair = f.own(new T.MeshStandardMaterial({ color: new T.Color(SG.Content.people[who].hair).multiplyScalar(0.55), roughness: 0.9 }));
        g.add(new T.Mesh(PR.lathe([[3.4, 0], [3.1, 3], [2.9, 6], [3.2, 8.4], [2.2, 10], [0.9, 10.6]], 24), cloth)); const head = new T.Group(); head.position.y = 12.8; head.add(new T.Mesh(new T.SphereGeometry(2.1, 22, 16), skin)); const hm = new T.Mesh(new T.SphereGeometry(2.35, 22, 16, 0, TAU, 0, PI * 0.52), hair); hm.rotation.x = -0.35; head.add(hm); g.add(head); for (const q of [1, -1]) { const ey = new T.Mesh(new T.SphereGeometry(0.3, 10, 8), PR.mat.black); ey.position.set(q * 0.75, 0.25, 1.95); head.add(ey); }
        const arms = [1, -1].map(q => { const p = new T.Group(); p.position.set(q * 3, 9, 0); const m = new T.Mesh(new T.CylinderGeometry(0.8, 0.7, 6, 10), cloth); m.position.y = -3; p.add(m); const h = new T.Mesh(new T.SphereGeometry(0.95, 12, 8), skin); h.position.y = -6.3; p.add(h); g.add(p); return p; });
        f.room.add(g); g.position.set(Math.cos(a) * -19, i === 1 ? 4.5 : 0, Math.sin(a) * -19); if (i === 1) { const st = new T.Mesh(PR.cyl(3, 3.4, 6, 16), PR.mat.mid); st.position.y = -3; g.add(st); }  g.rotation.y = Math.atan2(-g.position.x, -g.position.z); g.scale.setScalar(s); return { g, head, arms };
      });
      // The hologram: four candidate regions, painted from the map.
      f.holo = [[31, 24], [-70, -18], [9, 23], [-150, 2]].map(([lon, lat]) => {
        const m = f.own(new T.MeshBasicMaterial({ map: f.tex(SG.EarthMap.paintBox(lon - 13, lat - 13, lon + 13, lat + 13, 160, 160), true), color: 0xbdf4ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
        const d = new T.Mesh(new T.CircleGeometry(9.5, 40), m), r = new T.Mesh(new T.RingGeometry(9.8, 10.3, 48), f.basic(0x5ef0ff, 0, true)); d.add(r); d.position.set(0, 21.5, 0); f.room.add(d); d.ring = r; return d;
      });
      f.cone = new T.Mesh(new T.CylinderGeometry(10, 3, 12, 32, 1, true), f.basic(0x5ef0ff, 0.1, true)); f.cone.position.y = 14; f.room.add(f.cone);
      f.gl = K.glowSprite(0x5ef0ff, 40); f.gl.position.y = 20; f.gl.material.opacity = 0.3; f.room.add(f.gl); f.dc = f.deck;
    },
    shots: {
      ark(f, t) { f.sfx(0.3, 'lead'); f.cam({ at: [[0, 34, 0], [0, 42, 0]], dist: [330, 172], yaw: [0.1, 0.75], pitch: [0.1, 0.2], dur: 4.6 }); },
      votes(f, t, dt) {   // each region flips up, gets argued down, and the next one takes its place, faster and faster
        const n = Math.floor(Math.pow(t * 1.05, 1.45)), k = n % 4; f.holo.forEach((d, i) => { const on = i === k ? 1 : 0; d.material.opacity += (on * 0.95 - d.material.opacity) * Math.min(1, dt * 14); d.ring.material.opacity = d.material.opacity * 0.8; d.rotation.y = 0.75 + Math.sin(t * 0.8) * 0.3; });
        if (n !== f.nv) { f.nv = n; A.play(n % 2 ? 'blocked' : 'choice'); }
        f.folk.forEach((p, i) => { const up = i === k || i === (k + 2) % 4; p.arms[i % 2].rotation.x = lerp(p.arms[i % 2].rotation.x, up ? -2.7 : -0.5, Math.min(1, dt * 9)); p.head.rotation.y = Math.sin(t * 2.2 + i * 2) * 0.5; p.head.rotation.z = Math.sin(t * 3 + i) * 0.1; });
        f.cone.material.opacity = 0.12 + 0.04 * Math.sin(t * 20); f.cam({ at: [f.dc[0], f.dc[1] + 16, f.dc[2]], dist: [80, 60], yaw: [0.5, 0.95], pitch: [0.22, 0.12], dur: 6, wide: 0.55 });
      },
      pop(f, t, dt) {
        const on = t < 0.75 ? 1 : 0; f.holo.forEach((d, i) => { d.material.opacity = on * (f.reduce ? 0.35 : Math.random() * 0.8); d.ring.material.opacity = d.material.opacity; d.rotation.z = on * i; }); f.cone.material.opacity = on * 0.2; f.gl.material.opacity = on ? 0.6 : 0.3 * Math.exp(-(t - 0.75) * 2);
        f.sfx(0, 'warn'); f.sfx(0.75, 'rock'); const [x, y, z] = f.dc; f.cue(0.75, () => { f.sparks(x, y + 10, z, 90, 0xffd070, 26, 0.9, 1.4); f.dust(x, y + 9, z, 16, 0x8898aa, 7, 8, 3); }); if (t > 1 && Math.random() < 0.3) f.emit(x + rnd(-2, 2), y + 9, z + rnd(-2, 2), 0, rnd(4, 7), 0, 2.4, 5, [0.3, 0.34, 0.4], 0.2);
        f.folk.forEach((p, i) => { p.head.rotation.y *= 0.9; p.head.rotation.x = 0; p.head.rotation.z = 0; p.g.position.y = (i === 1 ? 4.5 : 0) + bump(t, 0.75, 0.35) * 1.6; p.arms.forEach(a => { a.rotation.x = lerp(a.rotation.x, t > 0.75 && t < 1.8 ? -2.2 : -0.2, Math.min(1, dt * 8)); }); if (i === 1 && t > 2) p.head.rotation.y = Math.sin(t * 3) * 0.6; });
        f.cam({ at: [f.dc[0], f.dc[1] + 14, f.dc[2]], dist: [54, 48], yaw: [0.85, 0.75], pitch: 0.1, dur: 5, wide: 0.55 });
      },
      land(f, t) {   // outside again: the tug turns for the docks
        const p = u => { const a = 2.2 - out(u / 5) * 1.5, r = lerp(175, 118, out(u / 5)); return [Math.cos(a) * r, 40 + (1 - out(u / 5)) * 10, Math.sin(a) * r]; }; f.fly(p, t, { scale: 2.6, thrust: 0.6 }); f.sfx(0.2, 'boost');
        f.cam({ at: [[0, 40, 0], [0, 14, 0]], dist: [215, 160], yaw: [1.1, 0.6], pitch: [0.14, 0.35], dur: 5, drift: 0 });
      },
    },
  });

  film('cuba', {
    place: 'Caribbean Sea · in four pieces',
    lines: [L('swim', 'pip', 'It looks like a crocodile!'), L('snap', 'reyes', 'People in Cuba say that too. And it’s about to come apart.'), Q('land', 3.6)],
    build(f) {
      f.isle = f.slab({ lon: -79.55, lat: 21.55, deg: 4.4, asp: 2.55, size: 44, n: 52, px: 260, speck: 0.3, where: (lon, lat) => !(lon > -74.05 && lat < 20.5), split: lon => (lon < -82.3 ? 0 : lon < -79.7 ? 1 : lon < -77.2 ? 2 : 3) });
      f.fish = f.rock(13, 2.6, 0, 0, 0); f.fishGlow = f.glow(0xffd9a0, 8, 0, 0, 0, 0.4); f.w = f.wave(0xffb060, 0, 1, 0); f.in('land', () => {});
      // Swim: the tail follows the head a moment later.
      f.wag = (t, amp, open) => f.isle.parts.forEach((p, i) => { const q = i - 1.5, ph = t * 2.6 - i * 0.75; p.to(q * open, Math.sin(ph) * amp * 0.5, Math.sin(ph) * amp, 0, Math.cos(ph) * -0.05 * amp, 0); p.hot(clamp(open, 0, 1)); });
    },
    shots: {
      swim(f, t) {   // the western end is the... tail? Either way, it swims. A pebble drifts by and the "head" snaps at it.
        f.wag(t, 1.6, 0.25); const s = 2.3, x = lerp(96, 60, t / s); f.fish.visible = f.fishGlow.visible = true;
        const after = Math.max(0, t - s); f.fish.position.set(x + after * 34, 3 + Math.sin(t * 2) * 2 + after * 12, 8 - after * 18); f.fish.rotation.set(t * 2, t * 3, 0); f.fishGlow.position.copy(f.fish.position);
        const h = f.isle.parts[3], b = bump(t, s - 0.45, 0.8); h.g.position.x += b * 7; h.g.position.z -= b * 2; h.g.rotation.y += Math.sin(clamp((t - s + 0.45) / 0.8, 0, 1) * TAU) * 0.35; f.sfx(s - 0.2, 'whoosh'); f.sfx(s, 'clunk');
        f.cam({ at: [[34, 0, 0], [14, 0, 0]], dist: [92, 122], yaw: [PI / 2 - 0.5, PI / 2 - 0.12], pitch: [0.42, 0.62], dur: 4.5, wide: 1 });
      },
      snap(f, t) {
        const hits = [1.6, 2.5, 3.4], open = 0.25 + hits.reduce((a, h) => a + out(seg(t, h, h + 0.8)) * 1.6, 0); f.wag(t * 0.5, 1.1, open); f.fish.visible = f.fishGlow.visible = false;
        hits.forEach((h, i) => { f.sfx(h, 'knock', i); f.shake(h, 1.2); const p = f.isle.parts[i + 1], x = p.home[0] - 14; f.cue(h, () => { f.sparks(x, 0, p.home[2], 44, 0xff9a40, 20, 1, 1.4); f.dust(x, -3, p.home[2], 12, 0xff5a18, 9, 8, 1.8); }); });
        f.cam({ at: [[-26, 0, -4], [22, 0, 4]], dist: [70, 82], yaw: [PI / 2 + 0.3, PI / 2 - 0.2], pitch: [0.3, 0.44], dur: 5 });
      },
      land(f, t) {
        const k = out(t / 3), d = [[-2, 0, -16, 0, 0.3, 0], [-2, 0, 12, 0, -0.2, 0], [2, 0, -10, 0, 0.25, 0], [4, 0, 18, 0, -0.3, 0]]; f.isle.parts.forEach((p, i) => { const v = d[i]; p.to((i - 1.5) * lerp(5, -2, k) + v[0] * k, 0, v[2] * k, 0, v[4] * k, 0); p.hot(0.5); });
        const p = u => { const q = out(u / 3); return [lerp(20, 8, q), 1, lerp(120, 27, q)]; }; f.fly(p, t, { thrust: t < 1.8 ? 0.8 : 0.1, retro: t > 1.7 && t < 2.7 ? 1 : 0 }); f.sfx(0.1, 'boost'); f.land({ dist: [150, 124], dur: 3.6, wide: 0.85 });
      },
    },
  });

  film('japan', {
    place: 'Four islands on the Ring of Fire', card: 'title', cardFor: 4,
    lines: [Q('rise', 4.6), L('stairs', 'reyes', 'Japan. Four main islands, along the edge of the Ring of Fire. It’s still shaking.'), L('title', 'pip', 'Whoa. Wren looks tiny.'), Q('land', 3)],
    build(f) {
      const R = SG.EarthMap.regions.japan, isK = (lon, lat) => lon < 132.02 && lat < 34.1 && lat < 33.98 + (131 - lon) * 0.02;
      f.isle = f.slab({ lon: 137.4, lat: 38, deg: 16.5, asp: 0.98, size: 120, n: 110, px: 560, speck: 0.03, thick: 26, rise: 7, where: (lon, lat) => !(lon < 129.4 && lat > 33.6) && !(lon < 139.2 && lat > 41.4) && lat < 45.7 && lon < 145.9 && lat > 30.9,
        split: (lon, lat) => (lat > 41.42 && lon > 139.3 ? 0 : isK(lon, lat) ? 3 : lon > 132 && lon < 134.85 && lat < 34.28 ? 2 : 1) });
      // Volcano lights: the ring, glowing under and around the islands.
      f.fire = []; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, r = 118 + (i % 3) * 9; f.fire.push([f.glow(0xff5a18, 26 + (i % 4) * 8, Math.cos(a) * r, -26 + (i % 5) * 2, Math.sin(a) * r * 0.8, 0), i * 0.09]); }
      f.lava = f.glow(0xff4a10, 210, 0, -44, 0, 0); f.step = [[14, 14, -10], [4, 4, -2], [-2, -10, 10], [-14, -18, 4]]; f.in('land', () => {});
      f.stand = (t, k, shake) => f.isle.parts.forEach((p, i) => { const s = f.step[i] || [0, 0, 0], j = f.reduce ? 0 : shake * 0.35; p.to(s[0] * k + rnd(-j, j), s[1] * k + Math.sin(t * 0.7 + i) * 0.8, s[2] * k + rnd(-j, j), 0.02 * i, 0, 0.03); p.hot(0.3); });
      f.ringFire = (t, k) => { f.fire.forEach(([g, d]) => { g.material.opacity = k * seg(t, d, d + 0.5) * (0.5 + 0.25 * Math.sin(f.T * 2 + d * 30)); }); f.lava.material.opacity = 0.5 * k; };
    },
    shots: {
      rise(f, t) {   // out of the smoke, one island at a time, south to north
        f.ringFire(t, 1); f.isle.parts.forEach((p, i) => { const n = 3 - i, k = out(seg(t, 0.7 + n * 0.75, 1.9 + n * 0.75)), s = f.step[i]; p.g.visible = k > 0; p.to(s[0], lerp(-70, s[1], k), s[2], 0, 0, 0); p.hot(0.3 + 0.7 * (1 - k)); });
        [0, 1, 2, 3].forEach(n => { const p = f.isle.parts[3 - n], a = 0.75 + n * 0.75; f.sfx(a, n === 3 ? 'bump' : 'knock', n); f.shake(a, 1.5 + n); f.cue(a, () => { f.dust(p.home[0], -28, p.home[2], 26, 0xff5a18, 24, 16, 2.6); f.sparks(p.home[0], -20, p.home[2], 40, 0xffa040, 34, 1.4, 2); }); });
        f.embers(0, -30, 0, 60, 50, 80, 0xff7a28, 22); f.cam({ at: [[-34, -8, 30], [6, 2, -4]], dist: [92, 134], yaw: [PI / 2 + 0.6, PI / 2 + 0.15], pitch: [0.08, 0.36], dur: 4.6, wide: 0.9 });
      },
      stairs(f, t) {   // climb the staircase from Kyushu to Hokkaido
        f.isle.parts.forEach(p => { p.g.visible = true; }); f.ringFire(9, 1); const q = bump(t % 2.6, 0.3, 0.9); f.stand(t, 1, q); if (Math.floor(t / 2.6) !== f.nq) { f.nq = Math.floor(t / 2.6); if (t > 0.2) A.play('bump'); }
        f.embers(0, -24, 0, 60, 50, 60, 0xff8030, 16); f.cam({ at: [[-36, -10, 36], [30, 14, -34]], dist: [62, 78], yaw: [PI / 2 + 0.55, PI / 2 - 0.05], pitch: [0.2, 0.32], dur: 6.5 });
      },
      title(f, t) {   // the size of it: a very small tug in front of a very large country
        f.ringFire(9, 1); f.stand(t, 1, 0.2); f.embers(0, -30, 0, 70, 60, 70, 0xff7a28, 20); f.sfx(0.4, 'mayday');
        f.tug({ x: innerWidth > innerHeight ? lerp(4, 22, out(t / 6)) : lerp(-26, -6, out(t / 6)), y: innerWidth > innerHeight ? -9 : -14, z: 74, h: 0, vx: 5, vz: 0, thrust: 0.6, scale: innerWidth > innerHeight ? 1.6 : 2.2, trail: false }); f.cam({ at: [[0, 2, 34], [0, 0, 28]], dist: [104, 90], yaw: [PI / 2 - 0.12, PI / 2 + 0.02], pitch: 0.05, dur: 6, sy: innerWidth > innerHeight ? 0.12 : 0.28 });
      },
      land(f, t) {
        const k = io(t / 2.6); f.ringFire(9, 1 - k * 0.8); f.stand(t, 1 - k * 0.4, 0.1); f.isle.g.scale.setScalar(lerp(1, 0.62, k)); f.isle.g.position.y = -4 * k;
        f.tug({ x: lerp(-4, 0, k), y: 2, z: lerp(64, 56, k), h: -PI / 2, vx: 0, vz: -14, thrust: 0.7, trail: false }); f.sfx(0.1, 'boost'); f.land({ dist: [170, 122], dur: 3 });
      },
    },
  });

  film('hidden', {
    place: 'Not on any chart',
    lines: [L('empty', 'reyes', 'There’s nothing there, Wren. The chart is completely empty.'), Q('ping', 4.6), L('land', 'pip', 'It’s Tasmania! People are always leaving it off the map.')],
    build(f) {
      const R = SG.EarthMap.regions.hidden;
      f.isle = f.slab({ lon: R.lon, lat: R.lat, deg: 4.1, asp: 1.05, size: 62, speck: 0.3, where: (lon, lat) => lat < -40.5, split: (lon, lat) => (lat > -42 ? 0 : 2) + (lon > 146.6 ? 1 : 0) });
      f.isle.mats = []; f.isle.parts.forEach(p => { const gh = new T.Mesh(p.g.children[0].geometry, f.own(K.fresnel(0x7dffb2, 1.6, 0))); p.g.add(gh); p.gh = gh; });
      f.in(null, () => { f.w = [0, 1, 2].map(() => f.wave(0x7dffb2, 0, 1, 0)); }); f.in('land', () => {}); f.tx = -58;
    },
    shots: {
      empty(f, t) {   // one tug, a lot of nothing
        f.isle.g.visible = false; f.w.forEach(w => { w.visible = false; }); f.fly(u => [lerp(-90, f.tx, out(u / 6)), 1, 14], t, { thrust: 0.25, scale: 2.2 }); f.sfx(1.2, 'blip'); f.sfx(2.6, 'blip'); f.sfx(4, 'blip');
        f.cam({ at: [[-72, 2, 14], [-52, 2, 14]], dist: [34, 110], yaw: [-PI / 2 - 0.7, -PI / 2 - 0.1], pitch: [0.1, 0.2], dur: 6, wide: 0 });
      },
      ping(f, t) {   // three scanner rings; each one leaves a little more island behind
        f.isle.g.visible = true; const ks = [0.5, 1.6, 2.7]; ks.forEach((a, i) => { f.w[i].position.set(f.tx, 1.5, 14); f.w[i].go(seg(t, a, a + 1.7), 2, 150); f.sfx(a, 'gate', i / 2); });
        f.isle.parts.forEach((p, i) => { const seen = ks.reduce((n, a, j) => n + (t > a + 0.45 + i * 0.1 ? [0.35, 0.35, 0.3][j] : 0), 0); p.g.children[0].visible = t > 3.3; p.gh.visible = t < 4.3; p.gh.material.uniforms.intensity.value = (t > 3.3 ? 1.6 * (4.3 - t) : seen) * (f.reduce ? 1 : 0.85 + 0.15 * Math.sin(t * 30 + i)); p.to((i % 2 ? 5 : -5), Math.sin(t + i) * 0.8, i < 2 ? -5 : 5, 0, 0, 0); p.hot(t > 3.3 ? seg(t, 3.3, 4) * 0.4 : 0); });
        f.sfx(3.3, 'saved'); f.cue(3.3, () => f.sparks(0, 4, 0, 90, 0x7dffb2, 40, 1, 1.6)); f.tug({ x: f.tx, y: 1, z: 14, h: 0, thrust: 0.05, scale: 2.2 }); f.cam({ at: [[-24, 0, 6], [-8, 0, 2]], dist: [118, 104], yaw: [PI / 2 + 0.3, PI / 2 + 0.1], pitch: [0.3, 0.5], dur: 4.6, wide: 0.9 });
      },
      land(f, t) {
        const k = io(t / 3); f.isle.parts.forEach((p, i) => { p.g.children[0].visible = true; p.gh.visible = false; p.to((i % 2 ? 5 : -5) * (1 + k), 0, (i < 2 ? -5 : 5) * (1 + k * 0.6), 0, (i - 1.5) * 0.12 * k, 0); p.hot(0.4); }); f.w.forEach(w => { w.visible = false; });
        f.fly(u => { const q = u < 0 ? 0 : out(u / 2.6); return [f.tx + 14 * q, 1, 14 + 12 * Math.sin(q * PI)]; }, t, { thrust: 0.4, scale: 2.2 }); f.land();
      },
    },
  });

  /* ================= LEVEL 2: THE MOON ================= */
  film('aroundback', {
    place: 'Behind the Moon', dim: 1,
    lines: [L('slip', 'sol', 'It’s falling away behind the Moon. In a moment we won’t be able to see it, or hear it.'), L('chase', 'kessa', 'That’s full power, Wren! It’s all she’s got! And that rock is still faster.'), Q('land', 4)],
    build(f) {
      f.piece = f.chunk('crust', 9, 11, 0, 0, 0); f.ping = f.glow(0x7dffb2, 16, 0, 0, 0, 0);
      f.in('chase', () => { f.bar = f.group(() => { f.cells = []; for (let i = 0; i < 10; i++) { const m = new T.Mesh(new T.PlaneGeometry(1.5, 2.6), f.basic(0x5ef0ff, 0.9, true)); f.put(m, (i - 4.5) * 1.9, 0, 0); f.cells.push(m); } const fr = new T.LineSegments(new T.EdgesGeometry(new T.PlaneGeometry(20.4, 4)), f.own(new T.LineBasicMaterial({ color: 0x9fe9ff, transparent: true, opacity: 0.8 }))); f.put(fr, 0, 0, 0); }); });
      f.at = [150, 0, 190]; f.tugAt = [-238, 0, -67]; f.name = f.sign('SPEED', 11, '#9fe9ff', null, 76); f.name.position.set(0, 4.2, 0); f.name.material.transparent = true; f.name.material.blending = T.AdditiveBlending; f.bar.add(f.name);
    },
    shots: {
      slip(f, t) {   // its beacon blinks... blinks... and the edge of the Moon swallows it
        const k = t / 5.2, x = lerp(-46, 74, k), z = lerp(92, 6, io(k)); f.piece.position.set(x, 6, z); f.piece.userData.mesh.rotation.set(t * 0.25, t * 0.3, 0); f.ping.position.set(x, 14, z);
        const b = Math.max(0, Math.sin(t * 5)); f.ping.material.opacity = b; [0.3, 1.55, 2.8].forEach((a, i) => f.sfx(a, 'gate', 1 - i * 0.3)); f.sfx(4.6, 'lose');
        f.cam({ at: [[-20, 2, 34], [0, 0, 8]], dist: [150, 170], yaw: PI - 0.12, pitch: [0.08, 0.14], dur: 5.5 });
      },
      chase(f, t) {   // flat out, needle jammed at the top, and the piece still shrinks into the distance
        const [x, y, z] = f.tugAt, full = seg(t, 0.2, 1.9), j = full >= 1 && !f.reduce ? 0.18 : 0; f.tug({ x: x + rnd(-j, j), y: 1 + rnd(-j, j), z, h: 0, vx: 60, vz: 0, thrust: 0.3 + 0.7 * full, scale: 2.6, trail: false }); f.bar.position.set(x + 4 + rnd(-j, j), 14.4, z); f.bar.quaternion.copy(K.camera.quaternion);
        const n = Math.floor(full * 10); f.cells.forEach((c, i) => { c.material.color.setHex(i > 7 ? 0xff5a4a : i > 4 ? 0xffc35a : 0x5ef0ff); c.material.opacity = i < n ? (n > 9 ? 0.7 + 0.3 * Math.sin(t * 24) : 0.9) : 0.08; }); if (n !== f.left) { f.left = n; A.play('gate', n / 10); } f.sfx(0.1, 'boost'); f.sfx(2, 'warn'); f.sfx(3.4, 'warn');
        const u = 26 + Math.pow(t, 1.8) * 9; f.piece.position.set(x + u, 5, z + 9 + u * 0.12); f.piece.userData.mesh.rotation.set(t, t * 0.8, 0); f.ping.position.set(x + u, 13, z + 9 + u * 0.12); f.ping.material.opacity = 0.4 + 0.4 * Math.sin(t * 6); f.ping.scale.setScalar(16 + u * 0.08);
        for (let i = 0; i < 2; i++) f.emit(x + 90, rnd(-24, 34), z + rnd(-50, 40), -130, 0, 0, 1.4, rnd(0.5, 1.1), [0.7, 0.85, 1], 0);
        f.cam({ at: [x + 8, 6, z + 2], dist: [54, 66], yaw: [PI + 0.95, PI + 0.5], pitch: [0.2, 0.2], dur: 5 });
      },
      land(f, t) {   // up and over the Moon to find the piece on the far side, then back down behind the tug
        f.piece.position.set(...f.at); f.ping.position.set(f.at[0], 12, f.at[2]); f.ping.material.opacity = 0.5 + 0.5 * Math.sin(t * 5); f.ping.scale.setScalar(40); f.sfx(0.1, 'whoosh');
        // Dust streaming past the Moon, bent by its gravity.
        for (let i = 0; i < 2; i++) { const a = rnd(2.2, 5.6), r = rnd(50, 66); f.emit(Math.cos(a) * r, rnd(-2, 2), Math.sin(a) * r, -Math.sin(a) * 34, 0, Math.cos(a) * 34, 1.3, 1.5, [0.4, 0.95, 1], 0); }
        const [x, , z] = f.tugAt; f.tug({ x: x - 40 + 40 * out(t / 4), y: 0.4, z, h: 0, vx: 30, vz: 0, thrust: 0.5, scale: 1.6 });
        f.cam({ at: [[120, 0, 150], [-196, 0, -56]], dist: [130, 118], yaw: [PI - 0.7, PI + 0.06], pitch: [0.5, 0.36], dur: 4, drift: 0 });
      },
    },
  });

  film('bendit', {
    place: 'Mass driver range, the Moon', dim: 1,
    lines: [Q('fire', 3.4), L('miss', 'reyes', 'A straight shot. And a very straight miss.'), L('bend', 'sol', 'The Moon’s pull isn’t enough to turn it. So we bring some gravity of our own.'), Q('land', 2.8)],
    build(f) {
      const d = f.def, ox = f.o.x, oz = f.o.z, Lc = d.launch || { x: 1290, z: -890, vx: 24, vz: 7 }, net = d.catcher || { x: 1643, z: -654, r: 20 }, a = Math.atan2(Lc.vz, Lc.vx); f.a = a; f.l = [Lc.x - ox, 0, Lc.z - oz]; f.c = [net.x - ox, 0, net.z - oz];
      f.rail = f.gear(PR.launcher(26), f.l[0] - Math.cos(a) * 13, 0, f.l[2] - Math.sin(a) * 13); f.rail.rotation.y = -a;
      f.coil = [0, 1, 2, 3, 4, 5].map(i => { const x = -11 + i * 4.4; return f.glow(0xc59bff, 12, f.rail.position.x + Math.cos(a) * x, 1, f.rail.position.z + Math.sin(a) * x, 0); });
      f.net = f.gear(PR.catcher(net.r), ...f.c); f.ball = f.rock(17, 2.5, 0, 0, 0); f.sad = f.glow(0xff6b5a, 60, f.c[0], 6, f.c[2], 0);
      f.in('bend', () => { f.b = f.gear(PR.gravBeacon(0xc59bff), 0, 84, 0, 1.6); f.w = [0, 1, 2].map(() => f.wave(0xc59bff, 0, 84, 0)); });
      f.path = u => [f.l[0] + Math.cos(a) * u, 1, f.l[2] + Math.sin(a) * u];
    },
    shots: {
      fire(f, t) {   // coils light one after another, and it's gone
        const T0 = 2; f.ball.visible = true; f.ball.position.set(...f.path(t < T0 ? -20 : -20 + (t - T0) * 260)); f.ball.rotation.set(t, t * 1.3, 0);
        f.coil.forEach((g, i) => { g.material.opacity = 0.9 * seg(t, 0.4 + i * 0.25, 0.6 + i * 0.25) * (t > T0 ? Math.exp(-(t - T0) * 3) : 1); f.sfx(0.4 + i * 0.25, 'gate', i / 5); });
        f.sfx(T0, 'boost'); f.shake(T0, 2.2); f.cue(T0, () => { const p = f.path(2); f.sparks(p[0], 2, p[2], 80, 0xc59bff, 46, 1.2, 1); });
        f.cam({ at: f.path(t < T0 ? -10 : -10 + (t - T0) * 30), dist: [48, 74], yaw: [f.a + PI + 0.75, f.a + PI + 0.35], pitch: [0.24, 0.16], dur: 3.4 });
      },
      miss(f, t) {   // from behind the catcher: here it comes... there it goes. The net's light droops red.
        const u = lerp(-150, 210, t / 4), p = [f.c[0] + u, 15 + u * 0.03, f.c[2] - 24]; f.ball.visible = true; f.ball.scale.setScalar(5); f.ball.position.set(...p); f.ball.rotation.set(t * 2, t, 0); if (t < 4) f.emit(p[0], p[1], p[2], 0, 0, 0, 1, 2.6, [0.75, 0.6, 1], 0);
        f.sfx(1.2, 'whoosh'); f.sfx(2.6, 'misfit'); f.sad.material.opacity = 0.35 * seg(t, 2.4, 2.8); f.net.rotation.z = -0.16 * io(seg(t, 2.6, 3.4)); f.coil.forEach(g => { g.material.opacity = 0; });
        f.cam({ at: [f.c[0] - 6, 6, f.c[2] - 8], dist: [100, 92], yaw: [PI / 2 + 0.25, PI / 2 - 0.15], pitch: [0.14, 0.22], dur: 4.6 });
      },
      bend(f, t) {   // a beacon wakes up, and pebbles that flew straight begin to curve
        f.net.rotation.z = 0; f.sad.material.opacity = 0; f.ball.visible = false; const on = io(seg(t, 1, 1.8)); f.b.scale.setScalar(0.4 + 1.2 * on); f.sfx(1, 'lead');
        f.w.forEach((w, i) => w.go(on ? ((t - 1) * 0.45 + i / 3) % 1 : 0, 46, 6)); f.acc = (f.acc || 0) + 46 * f.dt; while (f.acc > 1) { f.acc--; f.emit(-80, 84 + rnd(-1, 1), rnd(-40, -14), 34, 0, 0, 5.5, 2.7, [1, 0.88, 0.6], 0); }
        if (on > 0.3) for (const q of f.p.v) if (q) { const dx = -q.x, dz = -q.z, r2 = Math.max(90, dx * dx + dz * dz), r = Math.sqrt(r2), g = 11000 * on / r2; q.vx += dx / r * g * f.dt; q.vz += dz / r * g * f.dt; }
        f.cam({ at: [4, 84, 0], dist: [100, 124], yaw: [PI / 2 + 0.4, PI / 2 + 0.1], pitch: [0.6, 0.95], dur: 6 });
      },
      land(f, t) { f.ball.visible = true; f.ball.scale.setScalar(2.5); f.ball.position.set(...f.path(-20)); f.sfx(0.1, 'whoosh'); f.cam({ at: [[f.l[0], 0, f.l[2]], [0, 0, -10]], dist: [80, 400], yaw: [PI / 2 + 0.7, PI / 2], pitch: [0.4, 1.0], dur: 2.8, drift: 0, wide: 0.9 }); },
    },
  });

  film('mirror', {
    place: 'Bram’s ice field, the Moon', dim: 1,
    lines: [L('drill', 'bram', 'Frozen solid. We tried a drill on it. The ice won.'), Q('beam', 4.4), L('land', 'bram', 'Sunlight! Now that’s clever. But keep it out of my crew’s window!')],
    build(f) {
      f.ice = f.ent('ice', 0, 0, 0, 3.4); f.in('drill', () => {
        f.dr = f.drone(3); f.dr.eye(0xffc35a); f.bit = new T.Group(); const c = new T.Mesh(new T.ConeGeometry(0.42, 2.8, 10), PR.mat.gold); c.rotation.z = -PI / 2; c.position.x = 1.4; f.bit.add(c); f.bit.position.x = 1.2; f.dr.add(f.bit);
      });
      f.in('beam', () => { f.em = f.ent('emitter', -64, -6, 10, 1.7); f.mi = f.ent({ kind: 'mirror' }, 34, -8, 10, 1.9); f.b1 = f.beam(0xffd166, 1.6); f.b2 = f.beam(0xffd166, 1.6); f.hab = f.ent('window', 26, -10, -52, 2.4); f.shut = new T.Mesh(PR.cyl(9.1, 9.1, 11.6, 28, true), PR.mat.dark); f.shut.rotation.z = PI / 2; f.put(f.shut, 26, -0.6, -52); f.hot = f.glow(0xfff0c0, 40, 0, 0, 0, 0); });
      f.in('land', () => { f.la = f.ent('ice', 24, 0, 22, 1); f.ent('emitter', -36, 0, -8, 1); f.ent({ kind: 'mirror' }, 12, 0, -24, 1).rotation.y = PI / 4; f.ent({ kind: 'mirror' }, -24, 0, 18, 1).rotation.y = -PI / 4; f.ent({ kind: 'mirror' }, 24, 0, 6, 1).rotation.y = PI / 4; f.ent('window', -34, 0, 30, 0.9); });
    },
    shots: {
      drill(f, t) {   // a tiny drone, a huge block, a very bent drill bit
        f.ice.visible = true; f.ice.position.set(0, -10, 0); f.ice.rotation.y = 0.4; const s = 2.7, on = t > 0.8 && t < s, x = t < 0.8 ? lerp(-46, -21, out(t / 0.8)) : t < s ? -21 + Math.sin(t * 60) * 0.15 : lerp(-21, -36, out((t - s) / 1.4));
        f.dr.position.set(x, 3, 6); f.dr.rotation.y = 0.06; f.dr.rotation.z = t > s ? 1.4 * Math.exp(-(t - s)) * Math.sin((t - s) * 9) : 0; f.dr.eye(t > s ? 0xff6b5a : 0xffc35a); f.bit.rotation.set(t < s ? t * 40 : 0, 0, t < s ? 0 : -1.1);
        if (on) { f.emit(-14, 3, 6, rnd(-26, -6), rnd(-6, 16), rnd(-10, 12), 0.7, 1, Math.random() < 0.5 ? [1, 0.85, 0.5] : [0.75, 0.93, 1], 0.6); } f.sfx(0.8, 'burn'); f.sfx(1.4, 'burn'); f.sfx(2, 'burn'); f.sfx(s, 'clunk'); f.sfx(s + 0.6, 'misfit');
        f.cam({ at: [-9, 1, 4], dist: [76, 64], yaw: [PI / 2 + 0.6, PI / 2 + 0.3], pitch: [0.1, 0.14], dur: 4.5 });
      },
      beam(f, t) {   // the collector catches the Sun; the beam swings... straight at somebody's window
        f.ice.visible = false; const a = [-64, 2.8, 10], m = [34, 0, 10], on = seg(t, 0.5, 0.8), sw = io(seg(t, 1.2, 2.8)), th = lerp(PI + 1.0, -PI / 2 - 0.13, sw), hit = t > 2.75, end = hit ? [26, 0, -42] : [34 + Math.cos(th) * 90, 0, 10 + Math.sin(th) * 90];
        f.b1.aim(a, m, on); f.b2.aim(m, end, seg(t, 0.8, 1)); f.mi.rotation.y = -(th / 2) - PI / 2; const sh = seg(t, 2.95, 3.12); f.shut.visible = sh > 0; f.shut.scale.set(1, Math.max(0.02, sh), 1); f.hot.position.set(end[0], 0, end[2] + 1); f.hot.material.opacity = hit ? 0.8 : 0;
        f.sfx(0.5, 'boost'); f.sfx(1.2, 'lift'); f.sfx(2.75, 'warn'); f.sfx(3, 'clamp'); f.hab.position.y = -10 + bump(t, 2.8, 0.4) * 2.4;
        f.cam({ at: [[-24, 0, 4], [18, 0, -20]], dist: [118, 96], yaw: [PI / 2 + 0.55, PI / 2 - 0.35], pitch: [0.26, 0.42], dur: 3.4 });
      },
      land(f, t) { f.ice.visible = false; f.sfx(0.2, 'lead'); f.land({ dist: [130, 116] }); },
    },
  });

  film('letgo', {
    place: 'The Loom’s sling arm', dim: 1,
    lines: [Q('wind', 4.2), L('spin', 'pip', 'Wren? Are you okay in there? I’m dizzy just watching!'), L('land', 'ark', 'Sling arm at full speed. Reminder: the sling arm has no brakes.')],
    build(f) {
      const s = f.def.sling || { cx: 1300, cz: -760, R: 34 }; f.h = [s.cx - f.o.x, 0, s.cz - f.o.z]; f.R = s.R + 9; f.hub = f.gear(PR.slingHub(), ...f.h); f.ang = 0;
      f.arm = f.group(g => { const m = new PR.Bucket(), d = new PR.Bucket(), n = 9; for (const q of [1, -1]) m.add(new T.BoxGeometry(f.R - 6, 0.5, 0.5), PR.M([(f.R - 6) / 2, 0, q * 1.1])); for (let i = 0; i < n; i++) d.add(new T.BoxGeometry(0.4, 0.4, 3.1), PR.M([(i + 0.5) * (f.R - 6) / n, 0, 0], [0, i % 2 ? 0.8 : -0.8, 0])); g.add(m.mesh(PR.mat.gold)); g.add(d.mesh(PR.mat.dark)); }); f.arm.position.set(f.h[0], 0.6, f.h[2]);
      f.piece = f.chunk('crust', 6.5, 11, 0, 0, 0); f.net = f.gear(PR.catcher(26), f.h[0], 0, f.h[2] + 120); f.tr = f.wave(0xffd166, f.h[0], 0.2, f.h[2]);
      f.swing = (w, o) => { f.ang += w * f.dt * (f.reduce ? 0.5 : 1); const a = f.ang, x = f.h[0] + Math.cos(a) * (f.R - 6), z = f.h[2] + Math.sin(a) * (f.R - 6); f.arm.rotation.y = -a; f.hub.userData.head.rotation.y = -a; f.piece.position.set(f.h[0] + Math.cos(a) * (f.R + 6), 0.6, f.h[2] + Math.sin(a) * (f.R + 6)); f.piece.userData.mesh.rotation.y = -a; f.tug(Object.assign({ x, y: 0.6, z, h: a + PI / 2 * 0, thrust: 0.1, towing: true, clamp: 1, scale: 1.5 }, o)); if (w > 1.5) for (let i = 0; i < 3; i++) { const b = a - Math.random() * 0.1; f.emit(f.h[0] + Math.cos(b) * (f.R + 8), 1, f.h[2] + Math.sin(b) * (f.R + 8), 0, 0, 0, 0.8, 1.6, [1, 0.8, 0.4], 0); } return [x, z, a]; };
    },
    shots: {
      wind(f, t) {   // it creaks into motion, then stops creaking and starts to hum
        const w = 0.15 + Math.pow(t / 4.2, 2) * 4.4; f.swing(w); [0.2, 1.4, 2.3, 2.95, 3.45, 3.85].forEach((a, i) => f.sfx(a, i < 2 ? 'clunk' : 'gate', i / 5)); f.sfx(0.3, 'lift'); f.tr.go(seg(t, 3.3, 4.3), f.R, f.R + 20);
        f.cam({ at: f.h, dist: [84, 128], yaw: [PI / 2 + 0.7, PI / 2 + 0.2], pitch: [0.16, 0.44], dur: 4.2, wide: 0.9 });
      },
      spin(f, t) {   // riding on the arm: the tug holds still and the whole sky goes round
        f.tr.visible = false; const [x, z, a] = f.swing(1.9); if (Math.floor(f.ang / TAU) !== f.lap) { f.lap = Math.floor(f.ang / TAU); A.play('whoosh'); }
        if (f.reduce) f.cam({ at: f.h, dist: 118, yaw: PI / 2 + 0.3, pitch: 0.3, dur: 5 });   // gentler: watch from outside instead of riding along
        else f.cam({ at: [x + Math.cos(a) * 6, 1.5, z + Math.sin(a) * 6], dist: [44, 38], yaw: a + PI + 0.35, pitch: 0.17, dur: 5, drift: 0 });
      },
      land(f, t) { f.tr.visible = false; f.swing(2.1 - 1.6 * io(t / 3.5)); f.sfx(0.2, 'warn'); f.cam({ at: [[f.h[0], 0, f.h[2]], [f.h[0] + 20, 0, f.h[2] + 48]], dist: [110, innerWidth < innerHeight ? 215 : 320], yaw: [PI / 2 + 0.5, PI / 2], pitch: [0.3, 0.86], dur: 4.2, drift: 0, wide: 0.9, sy: innerWidth < innerHeight ? 0.3 : 0.27 }); },
    },
  });

  film('pushpull', {
    place: 'Magnet field, the Moon', dim: 1,
    lines: [L('near', 'reyes', 'Those chunks are natural magnets, Wren. Keep anything steel away from the…'), Q('clang', 3), L('land', 'kessa', 'That was my good wrench.')],
    build(f) {
      f.iron = f.chunk('iron', 11, 9, 18, 0, 0); f.iron2 = f.chunk('iron', 7, 14, 52, 5, -46);
      const std = c => f.own(new T.MeshStandardMaterial({ color: c, metalness: 0.7, roughness: 0.3, envMap: PR.env }));
      const wrench = f.group(g => { const b = new PR.Bucket(); b.add(new T.BoxGeometry(5, 0.8, 0.45)); b.add(new T.TorusGeometry(1.05, 0.42, 8, 18, 4.6), PR.M([3.2, 0, 0], [0, 0, -2.3])); b.add(new T.TorusGeometry(0.85, 0.36, 8, 18), PR.M([-3, 0, 0])); g.add(b.mesh(std(0xd3dae4))); });
      const box = f.group(g => { const b = new PR.Bucket(); b.add(PR.rbox(3.6, 2.4, 2, 0.4)); g.add(b.mesh(std(0xc23a2a))); const h = new T.Mesh(new T.TorusGeometry(0.8, 0.18, 6, 16, PI), std(0xd3dae4)); h.position.y = 1.3; g.add(h); });
      const mug = f.group(g => { const b = new PR.Bucket(); b.add(PR.cyl(0.9, 0.8, 1.9, 18)); b.add(new T.TorusGeometry(0.55, 0.16, 6, 14), PR.M([1.1, 0, 0])); g.add(b.mesh(std(0x3a8ad0))); });
      const bolts = [0, 1, 2, 3, 4].map(i => f.group(g => { const b = new PR.Bucket(); b.add(PR.cyl(0.6, 0.6, 0.5, 6)); b.add(PR.cyl(0.28, 0.28, 1.6, 8), PR.M([0, -0.9, 0])); g.add(b.mesh(PR.mat.gold)); }));
      // [thing, leaves at, where it sticks (direction from the chunk's middle)]
      f.loot = [[bolts[0], 0.35, [-0.8, 0.5, 0.45]], [bolts[1], 0.5, [-0.95, -0.1, 0.4]], [mug, 0.75, [-0.55, 0.75, 0.55]], [bolts[2], 0.95, [-0.6, -0.5, 0.75]], [box, 1.15, [-0.55, 0.1, 0.95]], [bolts[3], 1.35, [-0.2, 0.8, 0.7]], [bolts[4], 1.45, [0.1, 0.4, 0.95]], [wrench, 1.9, [-0.1, -0.25, 1.05]]];
      // Find the real surface under each spot, so nothing floats or sinks in.
      { const ray = new T.Raycaster(), mesh = f.iron.userData.mesh; f.iron.userData.mesh.rotation.set(0.2, 0.7, 0); f.root.updateMatrixWorld(true); const mid = new T.Vector3(); f.iron.getWorldPosition(mid);
        f.loot.forEach(l => { const d = new T.Vector3(...l[2]).normalize(); ray.set(mid.clone().addScaledVector(d, 60), d.clone().negate()); const h = ray.intersectObject(mesh, false)[0]; l[3] = h ? 60 - h.distance + 0.7 : 11; l[2] = d.toArray(); l[0].scale.setScalar(1.7); }); }
      f.w = f.wave(0x8fb8ff, 18, 0, 0); f.w2 = f.wave(0x8fb8ff, 18, 0, 0);
      f.stuck = t => f.loot.forEach(([g, a, d, r], i) => { const k = inn((t - a) / 0.42), x1 = 18 + d[0] * r, y1 = d[1] * r, z1 = d[2] * r; g.visible = t > a - 0.05; g.position.set(lerp(-25, x1, k), lerp(3, y1, k), lerp(4 - i * 0.4, z1, k)); g.rotation.set(k < 1 ? t * 9 : i, k < 1 ? t * 7 : i * 2, k < 1 ? 0 : i * 1.3); });
    },
    shots: {
      near(f, t) {   // the tug edges closer; the field gives it a nervous little tug of its own
        f.stuck(-1); const x = lerp(-70, -30, out(t / 5)), j = t > 3 && !f.reduce ? Math.sin(t * 40) * 0.15 : 0; f.tug({ x: x + j, y: 0.6, z: 3, h: 0.05, thrust: t < 2 ? 0.3 : 0.05, retro: t > 3 ? 0.4 : 0, scale: 2.2 });
        f.iron.userData.mesh.rotation.set(0.2, t * 0.12, 0); f.w.go((t * 0.5) % 1, 40, 11); f.w2.go((t * 0.5 + 0.5) % 1, 40, 11); f.sfx(3, 'warn'); f.cam({ at: [[4, 1, 0], [-4, 1, 0]], dist: [96, 72], yaw: [PI / 2 + 0.35, PI / 2 + 0.05], pitch: [0.26, 0.16], dur: 5.5, wide: 1.2 });
      },
      clang(f, t) {
        f.stuck(t); f.w.visible = f.w2.visible = false; f.iron.userData.mesh.rotation.set(0.2, 0.7, 0); f.loot.forEach(([, a], i) => { f.sfx(a + 0.42, i === 7 ? 'clamp' : 'clunk'); }); f.shake(2.32, 1.4);
        f.tug({ x: -30 - 3 * out(seg(t, 0.3, 1.5)), y: 0.6, z: 3, h: 0.05, thrust: 0.05, retro: 1, bump: t > 0.3 && t < 0.5 ? 1 : 0, scale: 2.2 }); f.cam({ at: [[-4, 1, 0], [innerWidth > innerHeight ? 10 : 2, 1, 2]], wide: 1, dist: [70, 50], yaw: [PI / 2 + 0.05, PI / 2 - 0.12], pitch: 0.15, dur: 3 });
      },
      land(f, t) {
        f.stuck(99); f.iron2.position.set(24, 0, -24); const k = io(t / 3.5); f.root.updateMatrixWorld(); f.iron.position.set(18, 0, 0); f.tug({ x: -36, y: 0.6, z: lerp(3, 26, k), h: lerp(0.05, -0.6, k), thrust: 0.2, scale: 1.9, trail: false }); f.sfx(1, 'lose'); f.land({ from: [6, 4, 0], dist: [84, 116], pitch: [0.2, 0.92] });
      },
    },
  });

  film('miners', {
    place: 'Bram’s ice camp, the Moon', dim: 1,
    lines: [L('haul', 'bram', 'Easy, crew! Forty tonnes of good ice, and one funny green rock.'), Q('hide', 3.8), L('land', 'bram', 'Well, well. Come shopping, have you?')],
    build(f) {   // the Moon's middle is at (40, 0, 60) here, so the camp sits just above its surface
      f.ice = f.ent('ice', 0, 0, 0, 2.6); f.h1 = f.hauler(1.15); f.h2 = f.hauler(1.15); f.ca = f.beam(0xffb050, 0.24); f.cb = f.beam(0xffb050, 0.24);
      f.in('hide', () => { f.bo = f.rock(47, 11, 34, 0, -44, 2); f.cone = new T.Mesh(new T.ConeGeometry(10, 110, 32, 1, true).translate(0, -55, 0), f.fadeCone(0xfff0c0, 0.9)); f.put(f.cone, 0, 0, 0); f.sp = f.glow(0xfff0c0, 34, 0, 0, 0, 0); });
      f.convoy = (x, z, y, t, h) => { const c = Math.cos(h), s = Math.sin(h), b = Math.sin(t * 1.7) * 0.6; f.h1.position.set(x + c * 30 - s * 6, y + b, z + s * 30 + c * 6); f.h2.position.set(x + c * 28 + s * 7, y - b, z + s * 28 - c * 7); f.h1.rotation.y = f.h2.rotation.y = -h; f.ice.position.set(x, y - 8, z); f.ice.rotation.set(0.05 * Math.sin(t), -h + 0.3, 0.05 * Math.cos(t * 1.3));
        for (const [r, q] of [[f.h1, f.ca], [f.h2, f.cb]]) q.aim([r.position.x - c * 7, r.position.y, r.position.z - s * 7], [x + c * 9, y - 1, z + s * 9], 0.55); };
    },
    shots: {
      haul(f, t) {   // over the Moon's edge comes a procession: two tractors, one enormous block of ice
        f.convoy(lerp(76, -6, t / 6.5), -8, 6, t, PI); f.sfx(0.2, 'lift'); f.sfx(1.6, 'clunk'); f.sfx(3.2, 'clunk'); if (Math.random() < 0.5) f.emit(f.ice.position.x + rnd(-8, 8), -6, -8 + rnd(-8, 8), rnd(2, 8), rnd(-3, 0), 0, 2, 0.8, [0.75, 0.93, 1], 0);
        f.cam({ at: [[42, 2, -8], [4, 2, -8]], dist: [92, 78], yaw: [-PI / 2 - 0.35, -PI / 2 + 0.2], pitch: [0.06, 0.16], dur: 6, sx: innerWidth > innerHeight ? 0.12 : 0 });
      },
      hide(f, t) {   // the tug waits behind a boulder. The searchlight goes past. The searchlight comes back.
        f.convoy(-26, -12, 6, t, PI); const p = [54, 11, -50]; f.tug({ x: p[0], y: 1 + 10 * io(seg(t, 1.3, 2)) + (t > 2.7 && !f.reduce ? Math.sin(t * 30) * 0.12 : 0), z: p[2], h: PI + 0.2, trail: false, thrust: 0.02, scale: 1.7 });
        const src = [-34, 14, -46], a = t < 1.5 ? lerp(-0.55, 0.42, io(t / 1.5)) : t < 2.1 ? 0.42 : lerp(0.42, 0, out((t - 2.1) / 0.5)), dx = p[0] - src[0], dy = -3, dz = p[2] - src[2], ca = Math.cos(a), sa = Math.sin(a), d = new T.Vector3(dx * ca - dz * sa, dy, dx * sa + dz * ca).normalize();
        f.cone.position.set(...src); f.cone.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), d); f.sp.position.set(p[0] - 3, 12, p[2]); f.sp.material.opacity = 0.7 * seg(t, 2.5, 2.7); f.bo.visible = true; f.bo.position.set(36, -3, -52);
        f.sfx(0.2, 'blip'); f.sfx(2.6, 'warn'); f.cam({ at: [[24, 2, -48], [38, 2, -50]], dist: [92, 58], yaw: [-PI / 2 + 0.5, -PI / 2 + 0.25], pitch: [0.2, 0.14], dur: 3.4 });
      },
      land(f, t) {
        f.convoy(-14, 10, 4, t, 0.5); f.tug({ x: 44, y: 1, z: -22 + Math.sin(t) * 0.5, h: 2.4, thrust: 0.03, scale: 1.8 }); f.sfx(0.2, 'lead');
        f.cam({ at: [[16, 0, -4], [0, 0, 0]], dist: [98, 150], yaw: [-0.95, -0.35], pitch: [0.2, 0.35], dur: 5, drift: 0, sx: 0.1, sy: innerWidth > innerHeight ? 0.12 : 0.28 });
      },
    },
  });

  film('ocean', {
    place: 'Three plates of the Atlantic', card: 'title', cardFor: 4, dim: 1,
    lines: [Q('under', 4.4), L('ridge', 'reyes', 'That’s the floor of the Atlantic. Nobody has ever seen it in sunlight before.'), Q('title', 4.2), Q('land', 2.8)],
    build(f) {
      const N3 = SG.EarthMap.noise3, cut = (u, v) => (u < 0.47 + 0.09 * Math.sin(v * 8) ? (v < 0.56 ? 0 : 1) : 2);
      f.sea = f.slab({ lon: -16, lat: -28, deg: 30, asp: 1.35, size: 118, n: 96, px: 520, thick: 26, rise: 0, bend: (u, v) => -26 * (u * u + v * v),
        mask: (u, v) => { const x = (u - 0.5) * 2, y = (v - 0.5) * 2, a = Math.atan2(y, x); return Math.hypot(x, y) < 0.84 + 0.14 * (N3(Math.cos(a) * 2 + 5, Math.sin(a) * 2, 1) - 0.5) + 0.1 * (N3(Math.cos(a) * 7, Math.sin(a) * 7 + 3, 2) - 0.5) + 0.06 * Math.cos(a * 4); }, split: (lo, la, u, v) => cut(u, v),
        paint(g, w, h) {   // dark basalt under a skin of frozen sea, ruled with fracture zones; the spreading ridge glows down the middle
          g.fillStyle = 'rgba(14, 26, 40, 0.42)'; g.fillRect(0, 0, w, h); const rx = v => w * (0.47 + 0.09 * Math.sin(v * 8));
          g.lineWidth = 2; for (let i = 0; i < 26; i++) { const y = h * (i + 0.5) / 26 + rnd(-5, 5); g.strokeStyle = i % 2 ? 'rgba(150, 190, 215, 0.16)' : 'rgba(0, 6, 14, 0.4)'; g.beginPath(); for (let x = 0; x <= w; x += 12) g.lineTo(x, y + Math.sin(x * 0.012 + i) * 5 + (N3(x * 0.03, i, 2) - 0.5) * 12); g.stroke(); }
          for (const [lw, c] of [[34, 'rgba(8, 12, 18, 0.5)'], [16, 'rgba(120, 40, 12, 0.6)'], [6, 'rgba(255, 120, 30, 0.95)'], [2, 'rgba(255, 225, 150, 1)']]) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); for (let y = 0; y <= h; y += 7) g.lineTo(rx(y / h) + (N3(y * 0.05, 3, 1) - 0.5) * 26, y); g.stroke(); }
        } });
      f.at3 = [[-10, 5, -8, 0.05, 0.05, 0.08], [-9, -5, 11, -0.05, -0.06, 0.06], [13, 0, 2, 0.02, 0.04, -0.08]];
      f.stones = [0, 1, 2, 3, 4, 5].map(i => f.rock(21 + i * 4, 2.2 + i % 3, 0, 0, 0)); f.warm = f.glow(0xff6a20, 120, 0, -26, 0, 0.2);
      f.drip = n => { for (let i = 0; i < n; i++) if (Math.random() < 0.5) f.emit(rnd(-70, 70), rnd(-24, 4), rnd(-55, 55), rnd(-2, 2), rnd(-5, -1), rnd(-2, 2), rnd(1.6, 3), rnd(0.6, 1.5), [0.7, 0.9, 1], 0); };
    },
    shots: {
      under(f, t) {   // something very large slides over your head and puts the Moon out
        f.sea.g.position.set(lerp(-150, 6, out(t / 4.4)), 34, 0); drift(f.sea.parts, f.at3, 0.5, t, 0.6); f.sea.parts.forEach(p => p.hot(0.8)); f.stones.forEach((s, i) => { s.position.set(lerp(-90, 40, t / 5) + i * 16 - 40, 20 - i * 5, 40 - i * 13); s.rotation.set(t * 0.4 + i, t * 0.3, 0); }); f.warm.position.set(f.sea.g.position.x, 14, 0); f.warm.material.opacity = 0.4;
        f.drip(3); f.sfx(0.1, 'lift'); f.sfx(1.6, 'bump'); f.shake(1.6, 2); f.sfx(3.2, 'bump'); f.shake(3.2, 1.4);
        f.tug({ x: -14, y: -6, z: 46, h: 0.4, thrust: 0.05, scale: 1.5, trail: false }); f.cam({ at: [[-10, 4, 20], [4, 18, 0]], dist: [108, 122], yaw: [PI / 2 + 0.5, PI / 2 + 0.1], pitch: [-0.2, -0.32], dur: 4.4, wide: 0.9 });
      },
      ridge(f, t) {   // skimming the glowing mountain range that made the ocean
        f.sea.g.position.set(0, 0, 0); drift(f.sea.parts, f.at3, 0.35 + t * 0.03, t, 0.5); f.sea.parts.forEach(p => p.hot(0.9)); f.warm.position.set(0, -26, 0); f.warm.material.opacity = 0.35; f.embers(-4, -6, 0, 8, 44, 40, 0xff7a28, 8); f.drip(2); f.stones.forEach((s, i) => s.position.set(-70 + i * 30, -34, -30));
        f.fly(u => [Math.sin(u * 0.7) * 9 - 2, 9, lerp(52, -44, u / 6.5)], t, { scale: 1.4, thrust: 0.6 }); f.cam({ at: [[-2, 3, 34], [2, 0, -30]], dist: [66, 84], yaw: [PI / 2 + 0.45, PI / 2 - 0.1], pitch: [0.3, 0.46], dur: 6.5 });
      },
      title(f, t) {   // they shoulder into each other: too big, too close, nobody giving way
        const hits = [0.9, 2.1, 3.1], q = hits.reduce((a, h) => a + bump(t, h - 0.45, 0.5), 0), k = 1.25 - q * 0.9; drift(f.sea.parts, f.at3, k, t, 0.5); f.sea.parts.forEach(p => p.hot(0.5 + q * 0.5)); f.warm.material.opacity = 0.2 + 0.4 * q; f.drip(2);
        hits.forEach((h, i) => { f.sfx(h - 0.2, i === 2 ? 'bump' : 'knock', 0); f.shake(h - 0.2, 2.6); f.cue(h - 0.2, () => { f.sparks(-3, 2, -30 + i * 30, 70, 0xffb060, 40, 1.4, 1.6); f.dust(-3, 2, -30 + i * 30, 18, 0x9fd8ff, 20, 13, 2.2); }); });
        f.tug({ x: 12, y: 4, z: 78, h: -PI / 2, thrust: 0.05, scale: 1.5, trail: false }); f.cam({ at: [[0, 4, 12], [0, 2, 8]], dist: [168, 152], yaw: [PI / 2 + 0.1, PI / 2 - 0.05], pitch: [0.24, 0.3], dur: 4.2, sy: -0.1, wide: 0.9 });
      },
      land(f, t) { const k = io(t / 2.6); drift(f.sea.parts, f.at3, 1.2 + k * 0.4, t, 0.4); f.sea.g.scale.setScalar(lerp(1, 0.55, k)); f.stones.forEach(s => { s.visible = false; }); f.sea.parts.forEach(p => p.hot(0.4)); f.sfx(0.1, 'whoosh'); f.land({ at: [[0, 8, 0], [0, 0, 8]], dist: [180, 146], dur: 2.8 }); },
    },
  });

  film('tractortest', {
    place: 'A very bad tangle', dim: 1,
    lines: [L('knot', 'pip', 'How did it even get in there?'), Q('pull', 4.6), L('land', 'reyes', 'So. Pull one thing, and everything comes with it. Good to know.')],
    build(f) {
      f.knot = f.group(() => {
        f.bu = [[-24, 0, -12], [18, 3, -20], [26, -2, 12], [-14, -3, 18], [2, 4, 0]].map(([x, y, z], i) => { const b = f.ent('buoy', x, y, z, 1.25); b.rotation.set(0.35 * Math.sin(i * 2.1), i, 0.4 * Math.cos(i * 1.7)); return b; });
        f.chunk('iron', 7, 9, -10, 3, 6); f.chunk('iron', 6.4, 14, 14, 1, -6); f.chunk('iron', 5.6, 19, 1, -4, -13);
        const cm = f.own(new T.MeshStandardMaterial({ color: 0xd8922a, roughness: 0.6, metalness: 0.2, envMap: PR.env })), V = (x, y, z) => new T.Vector3(x, y, z), rope = pts => f.put(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p)), true), 160, 0.42, 7, true), cm));
        rope([[-24, 6, -12], [-9, 11, 5], [2, 9, 0], [14, 9, -5], [18, 6, -20], [12, 0, -12], [2, -2, 2], [-16, 0, 12], [-16, 7, 2]]); rope([[26, 4, 12], [14, 7, 2], [-2, 6, 12], [-14, 2, 18], [-16, -4, 6], [2, 0, -8], [18, -3, 2]]); rope([[-14, 5, 18], [-9, -4, 5], [6, -5, -8], [14, 8, -4], [4, 11, 6], [-10, 9, -2]]);
      });
      f.b = f.beam(0xffb35e, 1.1);
    },
    shots: {
      knot(f, t) { f.knot.rotation.set(0.1 * Math.sin(t * 0.6), t * 0.22, 0.05); f.knot.position.set(0, 0, 0); f.knot.scale.set(1, 1, 1); f.tug({ x: lerp(-74, -52, out(t / 3.4)), y: 1, z: 22, h: -0.35, thrust: 0.1, scale: 2 }); f.sfx(1, 'blip'); f.cam({ at: [[4, 2, 0], [-12, 2, 4]], dist: [66, 100], yaw: [PI / 2 - 0.5, PI / 2 + 0.1], pitch: [0.3, 0.24], dur: 4 }); },
      pull(f, t) {   // it stretches... it stretches... twang.
        const s = 2.9, a = 3.4 * 0.22, k = Math.pow(seg(t, 0.8, s), 1.5), q = Math.max(0, t - s), ring = q ? Math.exp(-q * 2.4) * Math.cos(q * 15) : 0, sx = q ? 1 + ring * 0.28 : 1 + k * 0.55; f.knot.rotation.set(0, a, 0.02 * Math.sin(t * 30) * k * (q ? 0 : 1)); f.knot.scale.set(sx, 1 / Math.sqrt(sx), 1 / Math.sqrt(sx)); f.knot.position.x = q ? -14 * Math.exp(-q * 1.6) * Math.cos(q * 6) : -14 * k;
        const x = q ? lerp(-84, -47, out(q / 0.5)) - 14 * out(Math.max(0, q - 0.5)) : lerp(-52, -84, k); f.tug({ x, y: 1, z: 8, h: q > 0.45 ? q * 2.4 * Math.exp(-q * 0.4) : 0, thrust: 0, retro: q ? 0 : 1, pull: t > 0.5 && !q, bump: q > 0.45 && q < 0.6 ? 1 : 0, scale: 2, trail: false });
        f.b.aim([x + 6, 1, 8], [-12 * sx + f.knot.position.x, 3, 6], t > 0.5 && !q ? 0.8 : 0); f.sfx(0.5, 'tow'); f.sfx(1.2, 'lift'); f.sfx(s, 'boost'); f.sfx(s + 0.45, 'bump'); f.shake(s + 0.45, 1.6); f.cue(s + 0.45, () => f.sparks(-38, 1, 8, 50, 0xffd9a0, 24, 1, 1));
        f.cam({ at: [[-24, 1, 4], [-30, 1, 4]], dist: [88, 94], yaw: PI / 2 + 0.12, pitch: 0.2, dur: 4, drift: 0 });
      },
      land(f, t) { f.knot.position.x = 0; f.knot.scale.setScalar(0.92); f.knot.rotation.set(0, 0.75 + t * 0.05, 0); f.tug({ x: -50, y: 1, z: 20, h: 0.4 + 0.4 * Math.exp(-t) * Math.sin(t * 5), thrust: 0.05, scale: 1.8 }); f.sfx(0.4, 'misfit'); f.land({ from: [-12, 2, 4] }); },
    },
  });

  /* ================= LEVEL 3: THE BELT ================= */
  film('rhythm', {
    place: 'The drumming canyon', dim: 1,
    lines: [L('beat', 'pip', 'Listen! The rocks are keeping time!'), Q('bonk', 4.8), L('land', 'oduya', 'That was our last survey drone. It never could dance.')],
    build(f) {
      // Canyon walls, and rows of rock that all step one cell on every beat.
      const R = SG.Physics.rng(12), M4 = new T.Matrix4(), q = new T.Quaternion(), wall = new T.InstancedMesh(keep(K.rockGeometry(25, 1)), PR.rockFlat, 64), c = new T.Color();
      for (let i = 0; i < 64; i++) { const s = i % 2 ? 1 : -1, r = 13 + R() * 17; q.setFromEuler(new T.Euler(R() * 6, R() * 6, 0)); M4.compose(new T.Vector3(s * (100 + R() * 34), -26 + R() * 62, -230 + (i >> 1) * 14 + R() * 8), q, new T.Vector3(r, r * 1.2, r)); wall.setMatrixAt(i, M4); const k = 0.7 + R() * 0.4; wall.setColorAt(i, c.setRGB(k, k * 0.9, k * 0.82)); } f.put(wall); wall.frustumCulled = false;
      f.rows = [[82, 1, 'XX...'], [-22, -1, 'X....'], [-54, 1, 'X...X'], [-128, 1, 'XX...']].map(([z, dir, pat], n) => { const l = []; for (let i = 0; i < 9; i++) if (pat[i % 5] === 'X') l.push({ i, m: f.rock(47 + (i + n) % 3 * 7, 11, 0, 0, z, 2), a: i * 1.3 + n }); return { z, dir, l }; });
      f.lamps = [[-64, 30], [64, 30], [-64, -88], [64, -88]].map(([x, z]) => f.glow(0xffc35a, 18, x, 3, z, 0.4)); f.piece = f.chunk('crust', 7, 11, 0, 1, -174);
      f.drum = t => {   // t in beats: rocks rest, then hop to the next cell
        const n = Math.floor(t), h = io(seg(t - n, 0, 0.28)); f.rows.forEach(r => r.l.forEach(o => { let c = ((o.i + r.dir * (n + h)) % 9 + 9) % 9; o.m.position.set((c - 4) * 26, 1.5 * Math.sin(h * PI), r.z); o.m.scale.setScalar(11 * (Math.min(1, c * 2 + 0.01, (9 - c) * 2))); o.m.rotation.set(0.3, o.a, r.dir * -(n + h) * 0.9); }));
        const k = Math.exp(-(t - n) * 5); f.lamps.forEach(l => { l.material.opacity = 0.25 + 0.7 * k; l.scale.setScalar(16 + 12 * k); }); if (n !== f.bn) { f.bn = n; A.play('nudge'); if (!(n % 4)) A.play('gate', 0.1); } return n;
      };
      f.in('bonk', () => { f.dr = f.drone(3); f.stars = [0, 1, 2].map(() => f.glow(0xffe08a, 6, 0, 0, 0, 0)); });
    },
    shots: {
      beat(f, t) { f.drum(t * 1.25); f.cam({ at: [[0, 3, 64], [0, 2, 40]], dist: [112, 100], yaw: [PI / 2 + 0.24, PI / 2 + 0.04], pitch: [0.16, 0.3], dur: 5 }); },
      bonk(f, t) {   // it waits... it counts... it goes on three-and-a-half
        const B = 1.25, hit = 2.52; f.drum(t * B); const d = f.dr; if (t < hit) { d.position.set(-13 + Math.sin(t * 2) * 1, 4 + Math.abs(Math.sin(t * B * PI)) * 1.6, t < 1.9 ? 116 : lerp(116, 92, inn((t - 1.9) / 0.62))); d.rotation.set(0, PI / 2, Math.sin(t * B * PI) * 0.2); d.eye(0x5ef0ff); }
        else { const u = t - hit; d.position.set(-13 + 34 * u, 6 + 26 * u - 4 * u * u, 92 + 14 * u); d.rotation.set(u * 7, PI / 2 + u * 9, u * 4); d.eye(0xffc35a); }
        f.stars.forEach((s, i) => { const a = t * 6 + i * TAU / 3; s.material.opacity = t > hit + 0.3 ? 0.9 : 0; s.position.set(d.position.x + Math.cos(a) * 6, d.position.y + 5, d.position.z + Math.sin(a) * 6); });
        f.sfx(1.85, 'whoosh'); f.sfx(hit, 'rock'); f.shake(hit, 1.6); f.sfx(hit + 0.5, 'misfit'); f.cue(hit, () => f.sparks(-13, 4, 90, 50, 0xffd9a0, 28, 1.1, 1));
        const k = f.reduce ? 0 : io(seg(t, hit, hit + 1.6)); f.cam({ at: [lerp(-8, 12, k), lerp(5, 26, k), 92], dist: [92, 104], yaw: [PI / 2 - 0.45, PI / 2 - 0.2], pitch: 0.2, dur: 4.6 });
      },
      land(f, t) { f.drum(t * 1.25); f.tug({ x: 0, y: 0.4, z: lerp(210, 140, out(t / 2.4)), h: -PI / 2, vz: -20, vx: 0, thrust: t < 1.6 ? 0.7 : 0.05, retro: t > 1.6 && t < 2.4 ? 0.8 : 0, scale: 1.8 }); f.sfx(0.1, 'boost'); f.cam({ at: [[0, 12, 20], [0, 0, 106]], dist: [190, 118], yaw: PI / 2, pitch: [0.3, 0.55], dur: 3.6, drift: 0 }); },
    },
  });

  film('salvage', {
    place: 'Claimed by Magpie Salvage', dim: 1,
    lines: [Q('find', 4), L('shadow', 'marlo', 'Magpie Salvage. Lovely rock. Shame about the tag on it.'), L('land', 'pip', 'What tag? …Oh. THAT tag.')],
    build(f) {
      f.piece = f.chunk('crust', 30, 77, 0, 0, 0); f.tidy(150); f.mag = f.magpie(); f.cone = new T.Mesh(new T.ConeGeometry(30, 66, 40, 1, true).translate(0, -33, 0), f.fadeCone(0xff5a92, 0.5)); f.put(f.cone, 0, 0, 0);
      f.tag = f.sign('CLAIMED', 30, '#ffe3ee', '#a01c4c', 84); f.put(f.tag, 0, 0, 34); f.pin = f.glow(0xff4f8a, 34, 0, 0, 34, 0); f.spot = f.glow(0xff5a92, 95, 0, 16, 0, 0);
      f.hang = (x, y, z, h, t) => { f.mag.position.set(x, y + Math.sin(t * 0.8) * 0.8, z); f.mag.rotation.set(0, h, 0.02 * Math.sin(t)); f.mag.eng.forEach(e => { e.material.opacity = 0.6 + 0.3 * Math.random(); }); };
    },
    shots: {
      find(f, t) {   // the biggest piece yet, just floating there. Then something blocks the stars.
        f.tag.visible = f.pin.visible = f.cone.visible = false; f.spot.material.opacity = 0; f.piece.userData.mesh.rotation.y = t * 0.1; f.fly(u => [lerp(-100, -46, out(u / 3.4)), 6, 34], t, { thrust: 0.4, scale: 1.7, trail: false });
        f.hang(lerp(210, 34, io(seg(t, 1.6, 4.4))), 56, -14, PI, t); f.mag.claw(0); f.sfx(0.3, 'lead'); f.sfx(1.8, 'lift'); f.shake(2.8, 1.2); f.sfx(2.8, 'bump'); f.cam({ at: [[-34, 2, 10], [4, 22, 0]], dist: [92, 176], yaw: [PI / 2 + 0.5, PI / 2 + 0.12], pitch: [0.22, 0.05], dur: 4 });
      },
      shadow(f, t) {   // the claim light snaps on, and the claws come down round the piece
        f.hang(34, 56, -14, PI, t); const on = t > 0.5 ? (t < 0.8 && !f.reduce ? (Math.sin(t * 60) > 0 ? 1 : 0.2) : 1) : 0; f.cone.visible = on > 0; f.cone.position.set(6, 50, -10); f.cone.material.uniforms.k.value = 0.5 * on; f.spot.material.opacity = 0.32 * on; f.mag.lampS.scale.setScalar(on ? 34 : 14); f.mag.claw(io(seg(t, 1.4, 3))); f.piece.userData.mesh.rotation.y = 0.4 + t * 0.1;
        const k = out(seg(t, 3, 3.25)); f.tag.visible = f.pin.visible = t > 3; f.tag.scale.setScalar(lerp(2.6, 1, k)); f.tag.position.set(0, -3, 36); f.tag.rotation.set(-0.08, 0.06, -0.09); f.pin.position.set(0, -3, 34); f.pin.material.opacity = 0.7 * Math.exp(-(t - 3) * 2); f.sfx(0.5, 'warn'); f.sfx(1.4, 'lift'); f.sfx(3.2, 'clamp'); f.shake(3.2, 1.6);
        f.tug({ x: -46 - 8 * out(seg(t, 0.5, 1.2)), y: 6, z: 34, h: 0.15, retro: t > 0.5 && t < 1.2 ? 1 : 0, scale: 1.7, trail: false }); f.cam({ at: [[12, 26, 0], [8, 21, 6]], dist: [196, 176], yaw: [PI / 2 + 0.3, PI / 2 - 0.12], pitch: [0.02, 0.1], dur: 5, sy: 0.16 });
      },
      land(f, t) {
        f.hang(34, 56, -14, PI, t); f.mag.claw(1); f.cone.visible = f.tag.visible = true; f.tag.scale.setScalar(1); f.spot.material.opacity = 0.3; f.pin.material.opacity = 0.2 + 0.2 * Math.sin(t * 4); f.sfx(0.4, 'blip'); f.tug({ x: lerp(-54, -30, out(t / 2)), y: 2, z: 58, h: -0.5, thrust: 0.1, scale: 1.5, trail: false });
        f.cam({ at: [[-8, 0, 44], [4, 14, 0]], dist: [56, 190], yaw: [PI / 2 - 0.1, 0.75], pitch: [0.08, 0.2], dur: 5.4, e: k => io(seg(k, 0.35, 1)), drift: 0 });
      },
    },
  });

  film('beacon', {
    place: 'The guide beacon, 02:40 ship time', dim: 1,
    lines: [Q('shine', 3.8), L('dark', 'sol', 'The beacon just went out! The drones can’t see where they’re going!'), L('land', 'sol', 'It didn’t fail. It was switched off. And somebody on that ship is still awake.')],
    build(f) {
      f.tower = f.ent('buoy', 0, -10, 0, 3.4); f.bulbs = []; f.tower.traverse(c => { if (c.isMesh && (c.material.isMeshBasicMaterial || (c.material.emissive && c.material.emissive.r > 0.3))) f.bulbs.push([c, c.material]); }); f.tidy(190); f.halo = f.glow(0xffd9a0, 90, 0, 20, 0, 0.9); f.sw = [0, 1].map(() => { const m = new T.Mesh(new T.ConeGeometry(11, 120, 24, 1, true).translate(0, -60, 0).rotateZ(PI / 2), f.fadeCone(0xffe0a8, 0.4)); return f.put(m, 0, 20, 0); });
      f.dr = []; for (let i = 0; i < 11; i++) { const d = f.drone(2); d.seed = [rnd(-1, 1), rnd(-0.6, 0.8), rnd(-1, 1)]; f.dr.push(d); }
      f.path = u => { const a = u * 0.5; return [Math.cos(a) * 62, 8 + Math.sin(a * 2) * 5, Math.sin(a) * 40 + 6]; };
      f.in('land', () => { f.mag = f.magpie(); f.mag.position.set(20, 6, -66); f.mag.rotation.y = -0.25; f.win = f.glow(0xffc98a, 12, 0, 0, 0, 1); f.win.position.copy(new T.Vector3(8, 2.4, 11.4).applyEuler(f.mag.rotation).add(f.mag.position)); f.fig = new T.Mesh(PR.cyl(0.7, 0.9, 2.6, 10), PR.mat.black); });
      f.light = k => { f.halo.material.opacity = 0.9 * k; f.halo.visible = k > 0.01; f.bulbs.forEach(([c, m]) => { c.material = k > 0.01 ? m : PR.mat.dark; }); f.tower.children.forEach((c, i) => { if (c.isSprite) c.visible = k > 0.01; }); f.sw.forEach((m, i) => { m.visible = k > 0.01; m.rotation.y = f.T * 0.9 + i * PI; m.material.uniforms.k.value = 0.4 * k; }); };
    },
    shots: {
      shine(f, t) {   // a lighthouse in the dark, and eleven drones on a perfectly neat road round it
        f.light(1); f.dr.forEach((d, i) => { const u = t * 0.55 + i * 0.42, p = f.path(u), q = f.path(u + 0.05); d.position.set(...p); d.rotation.set(0, -Math.atan2(q[2] - p[2], q[0] - p[0]), 0); d.eye(0x5ef0ff); }); f.sfx(0.4, 'lead'); f.sfx(2.4, 'gate', 0.6);
        f.cam({ at: [[0, 8, 0], [0, 10, 0]], dist: [170, 128], yaw: [PI / 2 + 0.5, PI / 2 + 0.05], pitch: [0.36, 0.2], dur: 4 });
      },
      dark(f, t) {   // clunk. Eleven worried yellow eyes, and no road.
        const off = 0.9, k = t < off ? 1 : t < off + 0.35 && !f.reduce ? (Math.sin(t * 70) > 0 ? 0.5 : 0) : 0; f.light(k); const u0 = 3.8 * 0.55, w = Math.max(0, t - off);
        f.dr.forEach((d, i) => { const u = u0 + Math.min(t, off) * 0.55 + i * 0.42, p = f.path(u), s = d.seed, g = out(w / 4) * 26; d.position.set(p[0] + s[0] * g + Math.sin(w * 1.3 + i) * 3 * Math.min(1, w), p[1] + s[1] * g, p[2] + s[2] * g); d.rotation.y = -Math.atan2(-Math.sin(u * 0.5) * 62, 0) * 0 + i * 2 + Math.sin(w * 1.8 + i * 1.7) * 1.3 * Math.min(1, w); d.rotation.z = Math.sin(w * 2.6 + i) * 0.25 * Math.min(1, w); d.eye(w > 0.4 ? 0xffc35a : 0x5ef0ff, w > 0.4 && Math.sin(t * 6 + i * 2) > 0.4 ? 0.2 : 0.9); });
        // Two of them find each other the hard way.
        const h = 3; if (w > 0) { const a = f.dr[3], b = f.dr[8], q = seg(t, off + 0.4, h), v = Math.max(0, t - h); a.position.set(lerp(-26, 4.2, inn(q)) - v * 9, 24 + v * 2, 30); b.position.set(lerp(36, 9, inn(q)) + v * 9, 24.5 - v * 1.5, 30); if (v) { a.rotation.z = v * 4; b.rotation.z = -v * 3.4; } }
        f.sfx(off, 'clunk'); f.sfx(off + 0.3, 'lose'); f.sfx(h, 'knock', 2); f.cue(h, () => f.sparks(6.5, 24, 30, 36, 0xffd9a0, 18, 0.9, 0.9)); f.cam({ at: [[0, 10, 0], [4, 14, 10]], dist: [120, 100], yaw: [PI / 2 + 0.03, PI / 2 - 0.15], pitch: [0.2, 0.14], dur: 5 });
      },
      land(f, t) {   // across the dark to the Magpie. One porthole is lit. Then it isn't.
        f.light(0); f.dr.forEach((d, i) => { const p = f.path(i * 1.15), s = d.seed; d.position.set(p[0] + s[0] * 26 + Math.sin(t + i) * 3, p[1] + s[1] * 22, Math.min(12, p[2] + s[2] * 20)); d.rotation.y = i * 2 + Math.sin(t * 1.4 + i); d.eye(0xffc35a, Math.sin(t * 5 + i * 2) > 0.3 ? 0.2 : 0.9); });
        const outAt = 4.6; f.win.material.opacity = t < outAt ? 0.8 + 0.2 * Math.sin(t * 7) : 0; f.sfx(outAt, 'ui'); f.sfx(0.6, 'lift'); const w = f.win.position; f.cam({ at: [[4, 10, 0], [w.x * 0.8, w.y, w.z]], dist: [104, 74], yaw: [PI / 2 - 0.15, PI / 2 - 0.3], pitch: [0.14, 0.1], dur: 4.6 });
      },
    },
  });

  film('heavy', {
    place: 'Four times your weight', dim: 1,
    lines: [L('pull', 'reyes', 'That’s a piece of Earth’s core, Wren. It weighs four times what you do.'), Q('break', 5.4), L('land', 'pip', 'Do that again! But on purpose!')],
    build(f) {
      f.shard = f.chunk('core', 13, 11, 0, 0, 0); f.b = f.beam(0xffb35e, 1.2); f.balls = []; let n = 0;
      for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) { const m = f.rock(47 + (n % 3) * 7, 4.6, 0, 0, 0); m.home = [66 + r * 9, (i - r / 2) * 10.4]; const a = (i - r / 2) * 0.55 + rnd(-0.15, 0.15); m.go = [Math.cos(a), Math.sin(a), rnd(14, 30) * (0.7 + r * 0.16)]; n++; f.balls.push(m); }
      f.rack = u => f.balls.forEach((m, i) => { const d = m.go[2] * (1 - Math.exp(-u * 0.9)) * 1.6; m.position.set(m.home[0] + m.go[0] * d, 0, m.home[1] + m.go[1] * d); m.rotation.set(i + u * m.go[2] * 0.08, i, u * 0.7); }); f.w = f.wave(0xffb35e, 0, 0, 0);
    },
    shots: {
      pull(f, t) {   // full power, beam straining, and the shard has not noticed
        f.rack(0); const j = f.reduce ? 0 : Math.sin(t * 47) * 0.3; f.shard.position.set(0, 0, 0); f.shard.userData.mesh.rotation.set(0.2, t * 0.02, 0.1); f.tug({ x: -46 + j, y: 0.5, z: j * 0.4, h: PI, thrust: 0.6 + 0.4 * Math.sin(t * 3), scale: 2.2, trail: false }); f.b.aim([-40 + j, 0.5, 0], [-10, 0, 0], 0.75 + 0.2 * Math.sin(t * 30));
        for (let i = 0; i < 2; i++) f.emit(-38, 0.5, rnd(-3, 3), rnd(20, 44), rnd(-3, 3), rnd(-5, 5), 0.5, 1.5, [1, 0.6, 0.25], 0.5); f.sfx(0.3, 'tow'); f.sfx(1.4, 'lift'); f.sfx(3, 'warn'); f.cam({ at: [[-28, 0, 0], [-16, 0, 0]], dist: [60, 88], yaw: [PI / 2 + 0.5, PI / 2 + 0.12], pitch: [0.12, 0.2], dur: 5 });
      },
      break(f, t) {   // the beam slips; the tug loops the loop, thumps the shard from behind, and the shard... rolls
        const slip = 0.6, hit = 2.1, far = 3.35, u = Math.max(0, t - hit), sx = u * 32 * (t > far ? 0 : 1) + (t > far ? (far - hit) * 32 + (1 - Math.exp(-(t - far))) * 9 : 0); f.shard.position.set(sx, 0, 0); f.shard.userData.mesh.rotation.set(0.2, 0.1, 0.1 - sx * 0.07);
        f.b.aim([-40, 0.5, 0], [-10, 0, 0], t < slip ? 0.9 : 0); if (t < hit) f.fly(v => { if (v < slip) return [-46, 1, 0]; const a = (v - slip) / (hit - slip), an = PI + a * TAU * 0.98; return [-56 + Math.cos(an) * -12 * Math.sin(a * PI) * 2.2 - 28 * Math.sin(a * PI) + lerp(0, 36, inn(a)), 1, Math.sin(an) * 34 * Math.sin(a * PI)]; }, t, { scale: 2.2, thrust: 1, trail: false }); else f.tug({ x: -20 - 16 * out(u / 1.4), y: 1, z: 0, h: Math.sin(u * 5) * 0.4 * Math.exp(-u), bump: u < 0.2 ? 1 : 0, scale: 2.2, trail: false });
        f.rack(Math.max(0, t - far)); f.w.position.set(-12, 0.5, 0); f.w.go(seg(t, hit, hit + 0.8), 3, 34); f.sfx(slip, 'boost'); f.sfx(hit, 'bump'); f.shake(hit, 2); f.sfx(far, 'rock'); f.sfx(far + 0.08, 'knock', 2); f.sfx(far + 0.2, 'knock', 1); f.sfx(far + 0.36, 'clunk'); f.shake(far, 2.2); f.cue(hit, () => f.sparks(-12, 1, 0, 50, 0xffb35e, 26, 1.1, 1)); f.cue(far, () => { f.sparks(60, 1, 0, 70, 0xffd9a0, 34, 1.1, 1.2); f.dust(66, 0, 0, 14, 0xb8a898, 14, 9, 1.8); });
        const k = f.reduce ? io(seg(t, 1, 5)) : io(seg(t, hit - 0.2, far + 0.4)); f.cam({ at: [lerp(-30, 52, k), 0, 0], dist: [96, 124], yaw: [PI / 2 + 0.12, PI / 2 - 0.2], pitch: [0.24, 0.4], dur: 5 });
      },
      land(f, t) { f.rack(2 + t * 0.2); const k = out(t / 3); f.shard.position.set(lerp(49, 0, k), 0, lerp(0, 34, k)); f.shard.userData.mesh.rotation.z -= f.dt * 0.6 * (1 - k); f.b.visible = false; f.fly(u => [lerp(-60, 0, out(u / 3)), 1, lerp(20, 64, out(u / 3)) + 12 * Math.sin(out(u / 3) * PI)], t, { scale: 1.8, thrust: 0.4, h: t > 2.2 ? -PI / 2 : lerp(0.4, -PI / 2, k), trail: false }); f.sfx(0.2, 'boost'); f.land({ at: [[10, 6, 0], [0, 0, 38]], dist: [130, 150] }); },
    },
  });

  film('flare', {
    place: 'Open space, 400 million km from the Sun', card: 'wave', dim: 1,
    lines: [L('sun', 'oduya', 'Flare! A big one! Everybody find some shade!'), Q('wave', 5), L('land', 'pip', 'Good job, big rocks. Best sunscreen ever.')],
    build(f) {
      // The Sun, close up: its own little stage, far above the map.
      f.su = [0, 2600, 0]; f.in('sun', () => {
        const VS = 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
        const FS = `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float t;
          float h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
          float fb(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.07 + 1.7; a *= 0.5; } return s; }
          void main(){ vec3 p = normalize(vP); float w = fb(p * 5.0 + t * 0.06); float a = fb(p * 9.0 + w * 2.4 - t * 0.05), g = n(p * 60.0 + t * 0.4); float spot = smoothstep(0.62, 0.72, fb(p * 3.1 + 4.0));
            float v = a * 1.25 + g * 0.22 - spot * 0.55; vec3 c = mix(vec3(0.75, 0.10, 0.01), vec3(1.0, 0.45, 0.05), smoothstep(0.35, 0.65, v)); c = mix(c, vec3(1.0, 0.88, 0.48), smoothstep(0.62, 0.95, v));
            float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0); gl_FragColor = vec4(c * (1.0 + rim * 0.5) + vec3(1.0, 0.4, 0.08) * rim * 0.7, 1.0); }`;
        f.sm = new T.ShaderMaterial({ uniforms: { t: { value: 0 } }, vertexShader: VS, fragmentShader: FS }); f.put(new T.Mesh(new T.SphereGeometry(150, 96, 64), f.sm), ...f.su); const VU = 'varying vec2 v; void main(){ v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', NZ = 'float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }';
        f.cm = new T.ShaderMaterial({ uniforms: { r: { value: 0.4 }, t: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: VU, fragmentShader: NZ + 'varying vec2 v; uniform float r, t; void main(){ float d = length(v), a = atan(v.y, v.x), s = 0.65 + 0.7 * n(vec2(a * 7.0, d * 3.0 - t * 0.25)); float k = exp(-max(0.0, d - r) * 8.0 / s) * smoothstep(1.0, 0.7, d); gl_FragColor = vec4(mix(vec3(0.9, 0.2, 0.02), vec3(1.0, 0.62, 0.22), k) * k * 0.95, 1.0); }' });
        f.cor = f.put(new T.Mesh(new T.PlaneGeometry(900, 900), f.cm), ...f.su); f.VU = VU; f.NZ = NZ;
        // Loops of glowing gas standing on the edge; they grow until one snaps.
        f.loops = [[0, 26, 5], [0.05, 38, 4], [-0.06, 50, 3.2], [0.02, 64, 2.4]].map(([a, r, w]) => { const m = new T.Mesh(new T.TorusGeometry(r, w * 0.5, 10, 60, PI), f.basic(0xff5a18, 0.4, true)), g = new T.Mesh(new T.TorusGeometry(r, w * 1.4, 10, 60, PI), f.basic(0xff4a10, 0.22, true)); m.add(g); m.g2 = g; f.put(m, f.su[0] + 100, f.su[1] + 103, f.su[2] + 16); m.rotation.set(0, a * 3 + 0.5, -0.77 + a); return m; }); f.boom = f.glow(0xfff0c0, 10, f.su[0] + 135, f.su[1] + 138, f.su[2] + 20, 0);
      });
      f.shel = [[-46, -6, 15], [4, -12, 18], [56, -4, 14]]; f.in(null, () => { f.rk = f.shel.map(([x, z, r], i) => f.rock(60 + i, r, x, 0, z, 2)); f.dr = [0, 1, 2].map(() => f.drone(2.6)); f.front = f.group(g => { const c = [0xffa040, 0xff7020, 0xffd080]; f.wm = c.map((h, i) => { const mt = new T.ShaderMaterial({ uniforms: { c: { value: new T.Color(h) }, t: { value: 0 }, s: { value: i * 7 } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: f.VU, fragmentShader: f.NZ + 'varying vec2 v; uniform vec3 c; uniform float t, s; void main(){ float w = 0.5 + 0.7 * n(vec2(v.x * 9.0 + s, t * 1.6 + s)); float y = v.y * 3.2 / w; float k = exp(-y * y) * (0.35 + 0.65 * n(vec2(v.x * 34.0 + s, v.y * 3.0 - t * 5.0))) * smoothstep(1.0, 0.7, abs(v.x)); gl_FragColor = vec4(c * k * 0.55, 1.0); }' }), m = new T.Mesh(new T.PlaneGeometry(520, 130), mt); m.position.z = i * -9; g.add(m); return mt; }); }); }); f.in('land', () => {}); f.dr2 = f.dr[2];
      f.rays = (z0, n) => { for (let i = 0; i < n; i++) { const x = rnd(-120, 120); f.emit(x, rnd(-3, 9), z0 + rnd(-10, 0), 0, 0, 90, 1.5, rnd(1, 2), Math.random() < 0.5 ? [1, 0.75, 0.35] : [1, 0.5, 0.2], 0); } for (const q of f.p.v) if (q && q.vz > 50) for (const [x, z, r] of f.shel) if (Math.abs(q.x - x) < r && q.z > z - r * 0.7) q.t = 99; };   // rocks stop the stream, and leave a real shadow in it
    },
    shots: {
      sun(f, t) {
        f.rk.concat(f.dr, [f.front]).forEach(o => { o.visible = false; }); f.sm.uniforms.t.value = f.cm.uniforms.t.value = f.T; f.cor.lookAt(K.camera.position); { const D = Math.max(160, K.camera.position.distanceTo(f.cor.getWorldPosition(new T.Vector3()))); f.cm.uniforms.r.value = 150 / Math.sqrt(1 - 22500 / (D * D)) / 450; } const B = 2.7, k = seg(t, 0, B), v = Math.max(0, t - B); f.loops.forEach((m, i) => { const s = (0.35 + 0.75 * io(seg(t, i * 0.25, B))) * (1 + v * (1.3 + i * 0.3)); m.scale.set(s * (1 - 0.12 * i * k), s * (1 + 0.3 * k), s); const o = (0.3 + 0.25 * k + 0.05 * Math.sin(t * 9 + i)) * Math.exp(-v * 3.4); m.material.opacity = o; m.g2.material.opacity = o * 0.35; });
        f.boom.scale.setScalar(20 + 330 * out(v / 1.2)); f.boom.material.opacity = v ? (f.reduce ? 0.35 : 0.95) * Math.exp(-v * 1.3) : 0; f.sfx(0.2, 'lift'); f.sfx(B - 0.1, 'mayday'); f.sfx(B, 'bump'); f.shake(B, 3.4);
        const [x, y, z] = f.su; f.cue(B, () => { f.sparks(x + 135, y + 138, z + 20, 220, 0xffb050, 130, 4.4, 2.6); f.dust(x + 135, y + 138, z + 20, 40, 0xff7a28, 90, 40, 2.6); }); f.cam({ at: [[x + 80, y + 92, z], [x + 112, y + 118, z]], dist: [250, 212], yaw: [PI / 2 - 0.3, PI / 2 - 0.06], pitch: 0.06, dur: 5 });
      },
      wave(f, t) {   // three drones, three rocks. Two are quick. One is having a nice day.
        f.rk.concat(f.dr, [f.front]).forEach(o => { o.visible = true; }); const zf = lerp(-190, 170, seg(t, 1.5, 3.9)); f.wm.forEach(m => { m.uniforms.t.value = f.T; }); f.front.position.set(0, 4, zf); f.front.visible = t > 1.4 && t < 4; if (t > 1.5 && t < 4.2) f.rays(Math.min(zf, 120), f.reduce ? 3 : 8);
        const spot = [[-46, 24], [4, 26], [56, 24]]; f.dr.forEach((d, i) => { const go = [0.35, 0.55, 2.55][i], a = [[-24, 52], [26, 48], [88, 44]][i], k = out(seg(t, go, go + (i === 2 ? 0.45 : 0.7))), late = i === 2 && t > 2.62; d.position.set(lerp(a[0], spot[i][0], k), 3 + Math.sin(t * 2 + i) * 0.8, lerp(a[1], spot[i][1], k)); d.rotation.set(0, i === 2 && t < 2.4 ? t * 1.4 : PI * 0.9 * k + 0.4, late ? 0.25 * Math.sin(t * 22) * Math.exp(-(t - 2.6)) : 0); d.eye(late ? 0xff6b5a : t > 0.3 && i < 2 ? 0xffc35a : i === 2 && t > 2.3 ? 0xffc35a : 0x5ef0ff); });
        if (t > 2.8 && Math.random() < 0.4) f.emit(f.dr2.position.x + rnd(-2, 2), 6, f.dr2.position.z, rnd(-1, 1), rnd(3, 7), 0, 1.8, 4.5, [0.4, 0.38, 0.36], 0.2); f.sfx(0.3, 'warn'); f.sfx(1.6, 'whoosh'); f.sfx(2.5, 'boost'); f.shake(2.6, 1.4); f.sfx(2.75, 'misfit'); f.sfx(4.4, 'blip');
        f.cam({ at: [[4, 0, 10], [26, 0, 14]], dist: [128, 92], yaw: [PI / 2 + 0.3, PI / 2 - 0.1], pitch: [0.62, 0.42], dur: 5 });
      },
      land(f, t) {
        f.rk.forEach(o => { o.visible = true; }); f.front.visible = false; f.dr.forEach((d, i) => { d.visible = true; const [x, z] = [[-46, 26], [4, 28], [56, 26]][i]; d.position.set(x + (i < 2 ? 5 : 0), 3 + (i === 2 ? 0 : Math.abs(Math.sin(t * 4 + i)) * 2), z); d.rotation.set(0, -PI / 2 + 0.3 * Math.sin(t * 2 + i), 0); d.eye(i === 2 ? 0xffc35a : 0x5ef0ff); }); if (Math.random() < 0.2) f.emit(56, 6, 26, 0, 4, 0, 1.8, 4, [0.35, 0.34, 0.33], 0.2);
        f.fly(u => [lerp(-150, -62, out(u / 3)), 1, 40], t, { scale: 1.9, thrust: t < 2 ? 0.6 : 0.05 }); f.sfx(0.2, 'boost'); f.cam({ at: [[20, 4, 20], [-20, 0, 24]], dist: [104, 132], yaw: [PI / 2 - 0.2, PI - 0.55], pitch: [0.24, 0.5], dur: 5, drift: 0 });
      },
    },
  });

  film('bigrelay', {
    place: 'The belt relay station', dim: 1,
    lines: [L('fade', 'ark', 'Belt relay online. Signal strong. Signal fair. Signal faint. Sig…'), Q('out', 3.6), L('land', 'sol', 'The Ark can’t even finish a sentence. We have to boost that signal.')],
    build(f) {
      f.tidy(200); f.src = f.ent('src', -78, -4, 24, 1.5); f.di = [[-22, 16, 1.9], [30, -4, 2.1], [82, -30, 2.3]].map(([x, z, s]) => { const d = f.ent({ kind: 'dish', on: true }, x, -4, z, s); d.p = [x, 8, z]; d.lit = true; return d; }); f.pul = [0, 1, 2, 3, 4, 5].map(() => f.glow(0x5ef0ff, 14, 0, 0, 0, 0)); f.w = f.wave(0x5ef0ff, -78, 10, 24);
      f.way = [[-78, 10, 24], ...f.di.map(d => [d.p[0], 12, d.p[2]])]; f.at4 = u => { const n = clamp(Math.floor(u), 0, 2), k = clamp(u - n, 0, 1), a = f.way[n], b = f.way[n + 1]; return [lerp(a[0], b[0], k), lerp(a[1], b[1], k) + Math.sin(k * PI) * 9, lerp(a[2], b[2], k)]; };
      f.dish = (i, on) => { const d = f.di[i]; if (d.lit !== on) { d.lit = on; d.userData.sync({ on }); } };
      f.in('land', () => { f.pipe = []; [[-36, -24, 10], [-12, -24, 5], [12, -12, 7], [-24, 12, 6], [24, 24, 3], [0, 0, 7], [36, -36, 12]].forEach(([x, z, mask], i) => { const p = f.ent({ kind: 'pipe', mask, on: false }, x, 0, z, 1); p.spinAt = i * 0.35; f.pipe.push(p); }); });
    },
    shots: {
      fade(f, t) {   // pulses hop from dish to dish, each hop a little dimmer
        [0, 1, 2].forEach(i => f.dish(i, true)); const reach = lerp(3, 1.2, seg(t, 2, 5.5)); f.pul.forEach((p, i) => { const u = (t * 0.8 + i * 0.5) % 3, k = clamp(1.25 - u / reach, 0, 1); p.position.set(...f.at4(u)); p.material.opacity = k; p.scale.setScalar(6 + 14 * k); p.material.color.setHex(k > 0.55 ? 0x5ef0ff : k > 0.25 ? 0xffc35a : 0xff6b5a); }); f.w.go((t * 0.8) % 1, 4, 24);
        if (Math.floor(t / 1.25) !== f.pn && t < 5) { f.pn = Math.floor(t / 1.25); A.play('gate', 1 - f.pn * 0.3); } f.cam({ at: [[-30, 6, 16], [34, 6, -4]], dist: [96, 122], yaw: [PI / 2 + 0.55, PI / 2 + 0.05], pitch: [0.22, 0.2], dur: 6 });
      },
      out(f, t) {   // one... two... three.
        const off = [2.1, 1.3, 0.5]; [2, 1, 0].forEach(i => { const a = off[i], fl = t > a - 0.25 && t < a && !f.reduce ? Math.sin(t * 80) > 0 : t < a; f.dish(i, fl); const d = f.di[i]; d.children[1].rotation.x = -0.55 + 1.0 * io(seg(t, a, a + 0.6)) + 0.12 * Math.sin((t - a) * 9) * Math.exp(-Math.max(0, t - a) * 3) * (t > a ? 1 : 0); f.sfx(a, 'clunk'); f.sfx(a + 0.05, 'gate', (2 - i) * -0.3 + 0.4); f.cue(a, () => f.sparks(d.p[0], 14, d.p[2], 26, 0xffd070, 16, 0.8, 0.9)); });
        f.pul.forEach(p => { p.material.opacity = 0; }); f.w.visible = false; f.sfx(2.7, 'lose'); f.src.children.forEach(c => { if (c.isSprite) c.visible = t < 2.6; }); f.cam({ at: [[34, 6, -6], [18, 6, 2]], dist: [130, 150], yaw: [PI / 2 + 0.03, PI / 2 + 0.16], pitch: [0.16, 0.22], dur: 3.6 });
      },
      land(f, t) {   // down onto the grid of links, spinning loose
        [f.src, ...f.di].forEach(o => { o.visible = t < 1; }); f.src.children.forEach(c => { if (c.isSprite) c.visible = false; }); f.pul.forEach(p => { p.material.opacity = 0; }); f.pipe.forEach((p, i) => { p.rotation.y = -PI / 2 * (io(seg(t, 0.8 + p.spinAt, 1.2 + p.spinAt)) + io(seg(t, 3 + p.spinAt, 3.4 + p.spinAt))); f.sfx(1 + p.spinAt, 'ui'); }); f.land({ from: [16, 8, 0], dist: [170, 122] });
      },
    },
  });

  film('shell', {
    place: 'Three plates and a vault, Pallas', fill: 0.3, card: 'title', cardFor: 4, dim: 1,
    lines: [Q('rise', 4.8), L('vault', 'reyes', 'Those three plates once carried whole oceans. And somebody built a vault to hold them.'), Q('title', 4), Q('land', 3)],
    build(f) {   // Pallas (radius 50) sits exactly here, so the plates circle it and the board opens in front
      const N3 = SG.EarthMap.noise3, plate = (lon, lat, s) => f.slab({ lon, lat, deg: 44, asp: 1.2, size: 104, n: 74, px: 420, thick: 20, rise: 5, bend: (u, v) => -46 * (u * u + v * v), mask: (u, v) => { const x = (u - 0.5) * 2, y = (v - 0.5) * 2, a = Math.atan2(y, x); return Math.hypot(x, y) < 0.8 + 0.2 * (N3(Math.cos(a) * 2 + s, Math.sin(a) * 2, s) - 0.5) + 0.12 * (N3(Math.cos(a) * 6 + s, Math.sin(a) * 6, 4) - 0.5) + 0.09 * Math.cos(a * 3 + s); } });
      f.tidy(190); f.pl = [plate(82, 8, 1), plate(128, -18, 3), plate(60, -34, 5)]; f.gl = f.glow(0xff6a20, 240, 0, -20, -40, 0.2); f.st = []; for (let i = 0; i < 14; i++) f.st.push(f.rock(9 + (i % 5) * 4, 1.6 + (i % 4) * 1.1, 0, 0, 0));
      f.lock = [1, 2, 3].map((n, i) => { const g = f.group(() => { f.ent('socket', 0, 0, 0, 5.4); }), s = f.sign(String(n), 58, '#ffd98a', null, 118); s.material.transparent = true; s.material.blending = T.AdditiveBlending; s.rotation.x = -PI / 2; s.position.y = 2.4; g.add(s); const lid = [1, -1].map(q => { const m = new T.Mesh(new T.CylinderGeometry(27, 27, 2.4, 40, 1, false, q > 0 ? 0 : PI, PI), PR.mat.dark); g.add(m); m.q = q; return m; }); g.lid = k => lid.forEach(m => { m.position.set(m.q * 30 * k, 3.4, 0); }); g.lid(1); return g; });
      f.orbit = (t, k) => { f.pl.forEach((p, i) => { const a = 2.6 + i * 2.05 + t * 0.12, r = 128; p.g.position.set(Math.cos(a) * r, lerp(-90, [34, -14, 14][i], k), Math.sin(a) * r); p.g.rotation.set(0.5 * Math.cos(a), -a * 0.4, 0.5 * Math.sin(a)); }); f.st.forEach((m, i) => { const a = i * 0.45 + t * 0.2, r = 88 + (i % 4) * 16; m.position.set(Math.cos(a) * r, Math.sin(i * 2) * 26, Math.sin(a) * r); m.rotation.set(t * 0.5 + i, t * 0.3, 0); }); };
    },
    shots: {
      rise(f, t) {   // from behind a whole asteroid, something bigger than the asteroid
        f.lock.forEach(l => { l.visible = false; }); f.orbit(t, out(t / 4)); f.pl[1].g.visible = f.pl[2].g.visible = false; const p = f.pl[0]; p.g.position.set(lerp(-40, 14, io(t / 4.8)), lerp(-40, 66, io(t / 4.4)), -92); p.g.rotation.set(1.15, 0.2, 0); f.gl.material.opacity = 0.3; f.gl.position.set(0, 30, -120); f.sfx(0.2, 'lift'); f.sfx(1.5, 'bump'); f.sfx(3.2, 'bump'); f.shake(1.5, 2); f.shake(3.2, 2.4);
        f.tug({ x: lerp(-60, -34, out(t / 4)), y: 6, z: 96, h: -0.6, thrust: 0.1, scale: 1.4, trail: false }); f.cam({ at: [[-10, 4, 0], [0, 26, -10]], dist: [186, 224], yaw: [PI / 2 + 0.24, PI / 2 - 0.02], pitch: [0.1, 0.0], dur: 4.8, wide: 0.9 });
      },
      vault(f, t) {   // three giant clamps under the plates; two of them slam shut
        f.orbit(t + 5, 1); f.pl.forEach((q, i) => { q.g.visible = true; q.g.scale.setScalar(0.62); q.g.position.set((i - 1) * 104, [-34, -30, -34][i] + Math.sin(t + i * 2) * 1.5, i === 1 ? 6 : 24); q.g.rotation.set(0.7, (1 - i) * 0.25 + t * 0.03, (1 - i) * 0.15); }); f.pl[1].g.position.set(0, 26, 34); f.lock.forEach((l, i) => { l.visible = true; l.position.set((i - 1) * 70, -62, 96 - Math.abs(i - 1) * 8); l.scale.setScalar(1); const a = 2 + i * 0.7; l.lid(i === 0 ? 1.02 : 1 - inn(seg(t, a, a + 0.35))); if (i) { f.sfx(a + 0.33, 'clamp'); f.shake(a + 0.33, 1.8); f.cue(a + 0.33, () => f.sparks((i - 1) * 70, -56, 92, 40, 0xffd98a, 26, 1.2, 1)); } }); f.gl.position.set(0, -62, 90); f.gl.material.opacity = 0.12;
        f.tug({ x: -70 + 12 * Math.sin(t * 0.6), y: -46, z: 112, h: -0.4 + t * 0.1, thrust: 0.1, scale: 1.6, trail: false }); f.cam({ at: [[-50, -58, 96], [0, -58, 92]], dist: [120, 176], yaw: [PI / 2 + 0.4, PI / 2 + 0.03], pitch: [0.5, 0.4], dur: 5.4, wide: 0.9, sy: 0.1 });
      },
      title(f, t) {   // the plates come round and shoulder a boulder into gravel on the way
        f.lock.forEach(l => { l.visible = false; }); f.orbit(t + 12, 1); f.pl.forEach(p => { p.g.visible = true; p.g.scale.setScalar(1); }); const [a, b, c] = f.pl, k = io(t / 4); a.g.position.set(-86, 26 - k * 6, 20); a.g.rotation.set(0.9, 0.3 + t * 0.03, 0.35); b.g.position.set(90, 12 + k * 6, 26); b.g.rotation.set(0.85, -0.3 - t * 0.03, -0.35); c.g.position.set(0, -58 + k * 4, 34); c.g.rotation.set(0.55, t * 0.04, 0); const h = 1.6, m = f.st[0]; m.scale.setScalar(t < h ? 9 : 0.001); m.position.set(lerp(20, -36, t / h), 22, 74); m.rotation.set(t * 2, t, 0); f.cue(h, () => { f.sparks(-36, 22, 74, 90, 0xffc080, 40, 2, 1.8); f.dust(-36, 22, 74, 24, 0xa89888, 26, 14, 2.4); }); f.sfx(h, 'rock'); f.sfx(h + 0.05, 'bump'); f.shake(h, 2.6); f.sfx(0.1, 'mayday');
        f.gl.position.set(0, 0, -60); f.gl.material.opacity = 0.35; f.tug({ x: 4, y: 2, z: 118, h: -PI / 2, thrust: 0.05, scale: 1.3, trail: false }); f.cam({ at: [[0, 2, 20], [0, -2, 20]], dist: [230, 206], yaw: [PI / 2 + 0.1, PI / 2 - 0.03], pitch: 0.06, dur: 4, wide: 0.9 });
      },
      land(f, t) { f.st[0].scale.setScalar(0.001); f.lock.forEach((l, i) => { l.visible = true; l.position.set([-30, 34, 8][i], 20 + 0 * i, [66, 60, 96][i]); l.scale.setScalar(0.36); l.lid(i ? 0 : 1); }); const k = io(t / 2.6); f.pl.forEach((p, i) => { p.g.scale.setScalar(lerp(1, 0.3, k)); p.g.position.set(lerp([-86, 90, 0][i], [-46, 48, 0][i], k), lerp([20, 18, -54][i], 22, k), lerp(30, [92, 88, 58][i], k)); p.g.rotation.set(0.9 * (1 - k), i, 0); }); f.sfx(0.1, 'whoosh'); f.gl.material.opacity = 0.1; f.land({ at: [[0, 6, 20], [0, 18, 74]], dist: [230, 118], dur: 3 }); },
    },
  });

  film('twinsuns', {
    place: 'The prism field', dim: 1,
    lines: [L('suns', 'pip', 'Two sunrises! At the same time!'), L('prism', 'reyes', 'And there’s the best part. White light is every colour, all travelling together.'), Q('land', 3.4)],
    build(f) {
      f.em = [[-66, -20], [-66, 26]].map(([x, z]) => f.ent('emitter', x, -8, z, 2.2)); f.sun = f.em.map((e, i) => f.glow(i ? 0xffc870 : 0xfff0d0, 10, e.position.x, 4, e.position.z, 0)); f.em.forEach(e => { e.lamps = e.children.filter(c => c.isSprite || (c.geometry && c.geometry.type === 'SphereGeometry')); });
      f.pr = f.group(g => { const geo = new T.CylinderGeometry(11, 11, 16, 3); g.add(new T.Mesh(geo, f.own(new T.MeshStandardMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.28, roughness: 0.04, metalness: 0.1, envMap: PR.env, envMapIntensity: 2, depthWrite: false })))); const e = new T.LineSegments(new T.EdgesGeometry(geo), f.own(new T.LineBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.9, toneMapped: false }))); g.add(e); const base = new T.Mesh(PR.cyl(9, 11, 3, 24), PR.mat.dark); base.position.y = -10; g.add(base); }); f.pr.position.set(0, 4, 4);
      f.tidy(200); const COL = [0xff0a06, 0xff4a04, 0xffb800, 0x08ff14, 0x0890ff, 0x1018ff, 0x7008ff]; f.ray = COL.map(c => f.beam(c, 1.7, c)); f.w = [f.beam(0xfff0d0, 1.5), f.beam(0xfff0d0, 1.5)]; f.ice = [[64, -34, 0xff5048], [74, 0, 0x5aff80], [62, 38, 0x5a80ff]].map(([x, z, c]) => { const g = f.ent('ice', x, -6, z, 1.9); g.halo = f.glow(c, 46, x, 4, z, 0); return g; });
      f.lit = k => f.em.forEach((e, i) => { const q = seg(k, i * 0.35, i * 0.35 + 0.3); e.lamps.forEach(l => { l.visible = q > 0.02; }); f.sun[i].material.opacity = 0.85 * q; f.sun[i].scale.setScalar(20 + 75 * q); });
    },
    shots: {
      suns(f, t) {   // two collectors open their eyes in the dark
        f.pr.visible = false; f.ice.forEach(g => { g.visible = false; }); f.ray.concat(f.w).forEach(b => { b.visible = false; }); f.lit(clamp((t - 0.6) / 2.4, 0, 1)); f.sfx(0.6, 'lead'); f.sfx(1.45, 'saved'); f.tug({ x: -44, y: 0, z: lerp(16, 6, out(t / 4)), h: PI, thrust: 0.05, scale: 1.5, trail: false });
        f.cam({ at: [[-34, 2, 4], [-46, 4, 3]], dist: [92, 78], yaw: [0.62, 0.22], pitch: [0.05, 0.12], dur: 5, sx: innerWidth > innerHeight ? 0.12 : 0 });
      },
      prism(f, t) {   // two white beams go into the glass; seven colours come out, and the ice lights up
        f.pr.visible = true; f.ice.forEach(g => { g.visible = true; }); f.lit(1); f.sun.forEach(s => { s.scale.setScalar(52); }); f.pr.rotation.y = PI / 6 + 0.05 * Math.sin(t); const on = seg(t, 0.4, 0.8), fan = io(seg(t, 1.3, 2.6)); f.w.forEach((b, i) => { b.aim([-62, 4, [-20, 26][i]], [-4, 4, [2, 6][i]], on); });
        f.ray.forEach((b, i) => { const a = (i - 3) * 0.17 * fan, l = 92; b.aim([4, 4, 4], [4 + Math.cos(a) * l, 4, 4 + Math.sin(a) * l], seg(t, 1.1, 1.5) * (0.75 + 0.1 * Math.sin(t * 6 + i))); }); f.ice.forEach((g, i) => { g.halo.material.opacity = 0.55 * seg(t, 2.2 + i * 0.3, 2.7 + i * 0.3); f.sfx(2.2 + i * 0.3, 'spark', i); }); f.sfx(0.4, 'boost'); f.sfx(1.3, 'levelUp');
        f.cam({ at: [[-20, 0, 4], [26, 0, 4]], dist: [92, 126], yaw: [PI / 2 + 0.4, PI / 2 + 0.02], pitch: [0.3, 0.72], dur: 4.4, wide: 0.9 });
      },
      land(f, t) { f.pr.visible = true; f.ice.forEach(g => { g.visible = true; }); f.lit(1); f.sun.forEach(s => { s.scale.setScalar(40); }); const k = 1 - io(seg(t, 0.2, 1.8)); f.w.forEach((b, i) => b.aim([-62, 4, [-20, 26][i]], [-4, 4, [2, 6][i]], k)); f.ray.forEach((b, i) => { const a = (i - 3) * 0.17; b.aim([4, 4, 4], [4 + Math.cos(a) * 92, 4, 4 + Math.sin(a) * 92], 0.75 * k); }); f.ice.forEach(g => { g.halo.material.opacity = 0.55 * k + 0.08; }); f.sfx(0.2, 'whoosh'); f.land({ from: [16, 2, 2], dist: innerWidth > innerHeight ? [140, 122] : [170, 165], dur: 3.4, wide: 1.1 }); },
    },
  });

  /* ================= LEVEL 4: THE CORE ================= */
  film('hawaii', {
    place: 'The middle of the Pacific', card: 'grow', cardFor: 4,
    lines: [Q('grow', 6.4), L('line', 'reyes', 'One hot spot, and one very slow conveyor belt. It’s been building islands for eighty million years.'), L('land', 'pip', 'So Hawaii is still being made? That’s the best thing I’ve ever heard.')],
    build(f) {
      // Oldest first: Kauai, Oahu, Maui and its neighbours, the Big Island.
      f.isle = f.slab({ lon: -157.5, lat: 20.5, deg: 4.3, asp: 1.5, size: 74, n: 120, px: 520, speck: 0.012, thick: 13, rise: 6, split: lon => (lon < -159 ? 0 : lon < -157.5 ? 1 : lon < -155.96 ? 2 : 3) });
      const h = f.isle.parts[3] ? f.isle.parts[3].home : [30, 0, 18]; f.hs = [h[0], h[2]];
      f.vent = f.glow(0xff5a18, 60, h[0], -16, h[2], 0.9); f.vent2 = f.glow(0xffb060, 26, h[0], -9, h[2], 0.9); f.lamp = f.beam(0xff6a20, 5, 0xffc070); f.born = [0.4, 1.7, 3.0, 4.3]; f.w = f.wave(0xffa050, h[0], 0, h[2]);
      // k: how long ago each island was born, 0..1 (1 = carried all the way home)
      f.pose = t => f.isle.parts.forEach((p, i) => { const a = f.born[i], up = out(seg(t, a, a + 0.9)), go = io(seg(t, a + 0.7, 5.9)); p.g.visible = t > a; p.to((f.hs[0] - p.home[0]) * (1 - go), lerp(-22, Math.sin(f.T * 0.8 + i) * 0.4, up), (f.hs[1] - p.home[2]) * (1 - go), 0, 0, 0); p.hot(1 - go); });
      f.plume = k => { f.vent.material.opacity = 0.75 * k + 0.15 * Math.sin(f.T * 5); f.vent2.material.opacity = 0.8 * k; f.lamp.aim([f.hs[0], -80, f.hs[1]], [f.hs[0], -9, f.hs[1]], 0.5 * k); f.embers(f.hs[0], -12, f.hs[1], 5, 5, 60 * k, 0xff8a30, 16); };
      f.in('land', () => {});
    },
    shots: {
      grow(f, t) {   // the fire stays where it is; each island rises out of it and is carried away
        f.pose(t); f.plume(1); f.w.go(seg((t - 0.4) % 1.3, 0, 1.1), 4, 40); f.born.forEach((a, i) => { f.sfx(a, i === 3 ? 'bump' : 'knock', i); f.shake(a, 1 + i * 0.5); f.cue(a + 0.2, () => { f.dust(f.hs[0], -4, f.hs[1], 16, 0xd8d0c8, 18, 11, 2); f.sparks(f.hs[0], 0, f.hs[1], 40, 0xff9a40, 30, 1.2, 1.4); }); });
        f.cam({ at: [[24, -4, 14], [2, -2, 2]], dist: [74, 122], yaw: [PI / 2 - 0.45, PI / 2 + 0.05], pitch: [0.22, 0.46], dur: 6.2, wide: 0.9 });
      },
      line(f, t) { f.pose(9); f.plume(1); f.w.visible = false; f.fly(u => [lerp(-56, 20, out(u / 6)), 11, lerp(26, 24, u / 6)], t, { scale: 1.3, thrust: 0.4, trail: false }); f.cam({ at: [[-26, 2, 0], [18, 0, 12]], dist: [60, 74], yaw: [PI / 2 + 0.35, PI / 2 - 0.1], pitch: [0.3, 0.26], dur: 6.5 }); },
      land(f, t) { const k = io(seg(t, 0.3, 3)); f.pose(9); f.plume(1 - k * 0.6); f.w.visible = false; f.isle.parts.forEach((p, i) => { const d = [[-10, 0.3], [-4, -0.25], [6, 0.2], [13, -0.3]][i] || [0, 0]; p.to(d[0] * k, Math.sin(t + i) * 0.7, (i % 2 ? 6 : -5) * k, 0, d[1] * k, 0); p.hot(0.35 * k); }); f.cue(0.4, () => f.shake(0.4, 2)); f.sfx(0.4, 'rock'); f.fly(u => [lerp(20, -8, out(u / 3)), 9, lerp(24, 40, out(u / 3))], t, { scale: 1.8, thrust: 0.3, trail: false }); f.land(); },
    },
  });

  film('newzealand', {
    place: 'Where two plates meet',
    lines: [Q('slip', 4.8), L('fault', 'reyes', 'Two plates are grinding past each other, right down the middle of the country. It’s stuck, until it isn’t.'), L('land', 'oduya', 'These are the last islands, Wren. After this, every coastline is back where it belongs.')],
    build(f) {
      f.isle = f.slab({ lon: 172.6, lat: -40.7, deg: 14.4, asp: 0.92, size: 112, n: 118, px: 560, speck: 0.03, thick: 22, rise: 9, where: (lon, lat) => lat > -48 && lon > 165 && lon < 179.4,
        split: (lon, lat) => (lat > -40.4 && lon > 172.5 && !(lat < -40.2 && lon < 174) ? 0 : lat - (-44) > (lon - 168.5) * 0.62 + 0.2 ? 1 : 2) });
      f.fire = f.glow(0xff4a10, 150, -14, -30, 16, 0); f.steam = [[14, 2, -26], [10, 2, -20], [18, 2, -30]];
      f.geyser = (t, a, i) => { const k = bump(t, a, 1.5), s = f.steam[i]; if (k > 0) for (let n = 0; n < 3; n++) f.emit(s[0], s[1] + 3, s[2], rnd(-2, 2), 26 * k * rnd(0.6, 1), rnd(-2, 2), 1.3, 3.6, [0.75, 0.9, 1], 0.9); };
      f.in('land', () => {});
      f.pose = (gap, s, jit) => f.isle.parts.forEach((p, i) => { const j = f.reduce ? 0 : jit; p.to((i === 2 ? s : i === 1 ? -s : 0) * 0.62 + rnd(-j, j) + (i === 0 ? gap * 0.5 : 0), Math.sin(f.T * 0.7 + i) * 0.5, (i === 2 ? -s : i === 1 ? s : 0) * 0.78 + rnd(-j, j) - (i === 0 ? gap : 0), 0, 0, 0); });
    },
    shots: {
      slip(f, t) {   // the strain builds, then the whole South Island jumps
        const go = 2.2, k = seg(t, go, go + 0.35), s = 5.5 * out(k); f.pose(0, s, t < go ? 0.16 * seg(t, 0.4, go) : 0.7 * Math.exp(-(t - go) * 2.2)); f.isle.parts.forEach((p, i) => p.hot(i ? (t < go ? seg(t, 0.4, go) : 1) : 0.1)); f.fire.material.opacity = 0.5 * (t < go ? seg(t, 0.4, go) : 1);
        f.sfx(0.5, 'warn'); f.sfx(1.4, 'warn'); f.sfx(go, 'mayday'); f.sfx(go, 'bump'); f.shake(go, 6); f.cue(go, () => { for (let i = 0; i < 6; i++) { f.dust(-34 + i * 9, 2, 40 - i * 9, 9, 0xc8b8a0, 14, 8, 1.8); f.sparks(-34 + i * 9, 0, 40 - i * 9, 16, 0xff8a40, 26, 1.1, 1.3); } });
        f.geyser(t, 2.7, 0); f.geyser(t, 3.1, 1); f.geyser(t, 3.4, 2); f.cam({ at: [[-16, 0, 20], [-6, 0, 6]], dist: [84, 136], yaw: [PI / 2 - 0.5, PI / 2 - 0.12], pitch: [0.24, 0.52], dur: 4.6, wide: 0.9 });
      },
      fault(f, t) { f.pose(0, 5.5, 0.05); f.isle.parts.forEach((p, i) => p.hot(i ? 0.8 : 0.1)); f.fire.material.opacity = 0.45; for (let i = 0; i < 3; i++) f.geyser(t % 3.2, 0.3 + i * 0.8, i); f.fly(u => { const q = io(u / 6); return [lerp(-44, 24, q), 14, lerp(50, -22, q)]; }, t, { scale: 1.3, thrust: 0.5, trail: false }); f.cam({ at: [[-30, 2, 32], [2, 2, 0]], dist: [62, 84], yaw: [PI / 2 + 0.5, PI / 2 + 0.1], pitch: [0.3, 0.36], dur: 6.5 }); },
      land(f, t) { const k = io(seg(t, 0.2, 3)); f.pose(12 * k, 5.5 + 5 * k, 0); f.isle.parts.forEach(p => p.hot(0.5)); f.fire.material.opacity = 0.4 * (1 - k); f.fly(u => [lerp(24, -30, out(u / 3)), 10, lerp(-22, 56, out(u / 3))], t, { scale: 2, thrust: 0.4, trail: false }); f.land({ dist: [170, 150] }); },
    },
  });

  film('coreshard', {
    place: 'Eight thousand tonnes of iron, still glowing', card: 'pass', dim: 1,
    lines: [Q('pass', 5), L('tow', 'kessa', 'You’re not towing that. Nobody’s towing that. So let’s be clever about it.'), L('land', 'reyes', 'Throw it, and let Earth do the pulling. It’s been catching things for four billion years.')],
    build(f) {
      f.sh = [[15, 3], [10, 5], [11, 8]].map(([r, s]) => { const g = f.group(q => { const m = f.chunk('core', r, s, 0, 0, 0); q.userData.m = m; }); g.add(K.glowSprite(0xff6a20, r * 7)); return g; });
      f.path = (u, r, y) => [Math.cos(u) * r, (y || 0) + Math.sin(u * 2) * 8, Math.sin(u) * r * 0.86]; f.b = f.beam(0xffb35e, 1.3); f.arc = []; for (let i = 0; i < 60; i++) f.arc.push(f.glow(0xffd166, 7, 0, 0, 0, 0));
      f.spin = (g, k) => { const m = g.userData.m.userData.mesh || g.userData.m; m.rotation.x += f.dt * k; m.rotation.y += f.dt * k * 0.7; };
      f.trailOf = p => { for (let i = 0; i < 2; i++) f.emit(p[0] + rnd(-5, 5), p[1] + rnd(-5, 5), p[2] + rnd(-5, 5), rnd(-4, 4), rnd(-3, 3), rnd(-4, 4), rnd(1, 2), rnd(2, 5), [1, 0.42, 0.12], 0.4); };
    },
    shots: {
      pass(f, t) {   // three glowing mountains come round the edge of the world
        f.sh.forEach((g, i) => { const u = 2.7 - t * 0.3 + i * 0.34, p = f.path(u, 215 + i * 24, i * 9 - 6); g.position.set(...p); f.spin(g, 0.25); f.trailOf(p); }); f.sfx(0.3, 'lift'); f.sfx(2.4, 'rock'); f.cam({ at: [[-60, 0, 90], [30, 0, 120]], dist: [230, 250], yaw: [PI / 2 + 0.35, PI / 2 - 0.1], pitch: [0.08, 0.2], dur: 5 });
      },
      tow(f, t) {   // the tug pulls. The shard does not care. The beam gives up first.
        const snap = 2.8, g = f.sh[0], j = f.reduce ? 0 : Math.sin(t * 50) * 0.35, c = [0, 0, 215]; g.position.set(c[0], 0, c[2]); f.spin(g, 0.03); f.sh[1].position.set(-120, 24, 150); f.sh[2].position.set(130, -20, 130); f.spin(f.sh[1], 0.1); f.spin(f.sh[2], 0.1);
        const u = Math.max(0, t - snap), x = 46 + (t < snap ? 2 * out(t) : 60 * out(u / 1.6)); f.tug({ x: x + (t < snap ? j : 0), y: 1, z: c[2] + (t < snap ? j * 0.4 : Math.sin(u * 7) * 5 * Math.exp(-u)), h: t < snap ? 0 : Math.sin(u * 6) * 0.9 * Math.exp(-u * 0.8), thrust: t < snap ? 1 : 0.1, scale: 2, trail: false }); f.b.aim([x - 6, 1, c[2]], [13, 0, c[2]], t < snap ? 0.75 + 0.2 * Math.sin(t * 34) : 0);
        f.sfx(0.3, 'tow'); f.sfx(1.6, 'warn'); f.sfx(snap, 'clunk'); f.sfx(snap + 0.05, 'boost'); f.shake(snap, 2.5); f.cue(snap, () => f.sparks(28, 1, c[2], 60, 0xffb35e, 30, 1.1, 1)); f.cam({ at: [[10, 0, c[2]], [34, 0, c[2]]], dist: [84, 104], yaw: [PI / 2 + 0.4, PI / 2 + 0.05], pitch: [0.12, 0.2], dur: 5.5 });
      },
      land(f, t) {   // the plan, drawn in gold: once round the world and home
        f.b.visible = false; const n = f.arc.length, k = out(seg(t, 0.3, 2.8)) * n; f.arc.forEach((s, i) => { const u = 3.5 + i / n * 5, p = [Math.cos(u) * (290 - Math.sin(i / n * PI) * 80), 1, Math.sin(u) * (260 - Math.sin(i / n * PI) * 60)]; s.position.set(...p); s.material.opacity = i < k ? 0.55 + 0.4 * Math.sin(t * 5 - i * 0.4) : 0; });
        const q = seg(t, 1.2, 6.5), u = 3.5 + q * 5, p = [Math.cos(u) * (290 - Math.sin(q * PI) * 80), 1, Math.sin(u) * (260 - Math.sin(q * PI) * 60)]; f.sh[0].position.set(...p); f.spin(f.sh[0], 0.5); if (q > 0 && q < 1) f.trailOf(p); f.sh[1].visible = f.sh[2].visible = false; f.sfx(1.2, 'streak'); f.cam({ at: [0, 0, 0], dist: [520, 640], yaw: [PI / 2 + 0.3, PI / 2], pitch: [0.5, 1.02], dur: 4.4, drift: 0 });
      },
    },
  });

  film('dynamo', {
    place: 'Six thousand kilometres down', card: 'fall', cardFor: 4.4, fill: 0.5,
    lines: [Q('fall', 5), L('still', 'reyes', 'This is the middle of the world, Wren. It turned for four billion years. And then Hammer hit, and it stopped.'), L('ark', 'oduya', 'All decks, this is your captain. Go and find a window.'), L('land', 'pip', 'Everybody’s watching, Wren. All of us. No pressure! Well. Some pressure.')],
    build(f) {
      const DM = SG.DynamoMats, iron = f.own(new T.MeshStandardMaterial({ color: 0x080504, metalness: 0.15, roughness: 0.92, envMap: PR.env, envMapIntensity: 0.08 })), hot = f.basic(0xffa040, 0.0, true); f.hot = hot;
      f.core = f.glow(0xff6a20, 120, 0, 0, 0, 0.7); f.molten = f.own(DM.core()); f.cracks = []; f.ball = new T.Mesh(new T.SphereGeometry(15, 40, 28), f.molten); f.put(f.ball); f.ball2 = f.glow(0xffd080, 44, 0, 0, 0, 0.8);
      f.rings = [0, 1, 2, 3].map(i => f.group(g => { const r0 = 24 + i * 16, sh = new T.Shape(); sh.absarc(0, 0, r0 + 13, 0, TAU, false); const h = new T.Path(); h.absarc(0, 0, r0, 0, TAU, true); sh.holes.push(h); g.add(new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 4, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.5, curveSegments: 64 }).rotateX(-PI / 2), iron)); const cr = f.own(DM.crack(i + 1)); f.cracks.push(cr); const top = new T.Mesh(new T.RingGeometry(r0 + 0.5, r0 + 12.5, 96, 1).rotateX(-PI / 2), cr); top.position.y = 4.6; top.renderOrder = 1; g.add(top); for (let k = 0; k < 3; k++) { const m = new T.Mesh(new T.TorusGeometry(r0 + 6.5, 0.9, 8, 40, 1.1 + (i + k) % 3 * 0.3).rotateX(PI / 2), hot); m.position.y = 5; m.rotation.y = k * 2.1 + i; g.add(m); } }));
      f.wall = []; for (let i = 0; i < 46; i++) { const a = i * 2.39996, r = 74 + (i % 5) * 13, m = f.chunk(i % 3 ? 'mantle' : 'core', 9 + (i % 4) * 4, i + 2, Math.cos(a) * r, 60 + i * 15, Math.sin(a) * r); f.wall.push(m); }
      f.in('ark', () => { f.arkWin = [];
        const hull = f.own(new T.MeshStandardMaterial({ color: 0x20262e, metalness: 0.3, roughness: 0.7, envMap: PR.env, envMapIntensity: 0.5 })), trim = f.own(new T.MeshStandardMaterial({ color: 0x0c0f13, metalness: 0.3, roughness: 0.8 })), who = f.basic(0x0a0806, 1);
        const box = (w, h, d, m, x, y, z) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); f.put(b, x, y, z); return b; };
        box(320, 130, 6, hull, 0, 0, -4); for (let y = -3; y <= 2; y++) box(320, 1.1, 2, trim, 0, y * 11 + 5.5, -0.6); for (let x = -12; x <= 12; x += 2) box(0.7, 130, 1.6, trim, x * 13 / 2 * 1 + 6.5, 0, -0.7);
        for (let y = 0; y < 5; y++) for (let x = 0; x < 13; x++) { box(10.4, 7.4, 0.8, trim, (x - 6) * 13, (y - 2) * 11, -0.5); const n = (x * 5 + y * 3) % 4; for (let k = 0; k < n; k++) { const h = 1 + ((x + k * 3 + y) % 3) * 0.22, px = (x - 6) * 13 + (k - (n - 1) / 2) * 2.4, py = (y - 2) * 11 - 3; const b = new T.Mesh(new T.CircleGeometry(1.15 * h, 14, 0, PI), who); f.put(b, px, py, 0.12); const c = new T.Mesh(new T.CircleGeometry(0.72 * h, 14), who); f.put(c, px, py + 1.75 * h, 0.12); } } for (let y = 0; y < 5; y++) for (let x = 0; x < 13; x++) { const m = new T.Mesh(new T.PlaneGeometry(9, 6), f.basic(0x141c28, 1)); f.put(m, (x - 6) * 13, (y - 2) * 11, 0); f.arkWin.push([m, 0.4 + ((x * 7 + y * 5) % 17) * 0.17]); } });
      f.turn = (v, k) => { f.rings.forEach((g, i) => { g.visible = true; g.rotation.y += f.dt * v * (i % 2 ? -1 : 1) * (1.3 - i * 0.2); }); f.hot.opacity = k; f.heatT = (f.heatT || 0) + f.dt * (1 + Math.abs(v) * 6); f.cracks.forEach(c => { c.uniforms.uT.value = f.heatT; c.uniforms.uK.value = k; }); f.molten.uniforms.uT.value = f.heatT; f.molten.uniforms.uK.value = 0.15 + k; f.core.material.opacity = 0.4 + 0.4 * k; };
    },
    shots: {
      fall(f, t) {   // down through the mantle, past walls of hot rock, to the heart
        const k = inn(seg(t, 0, 4.6)); f.wall.forEach((m, i) => { m.visible = true; m.rotation.y = t * 0.1 + i; }); f.turn(0, 0.12); const y = lerp(640, 66, out(seg(t, 0, 4.8))); f.tug({ x: 0, y: y - 34, z: 26, h: -PI / 2, thrust: 0.2, scale: 1.6, trail: false }); f.sfx(0.2, 'lift'); f.sfx(3.6, 'bump'); f.embers(0, y - 120, 0, 60, 60, 60, 0xff7a28, 30);
        f.cam({ at: [0, y - 40, 0], dist: lerp(118, 150, k), yaw: [PI / 2 + 0.8, PI / 2 + 0.2], pitch: [0.72, 0.5], dur: 5 });
      },
      still(f, t) {   // one last twitch, then nothing
        f.wall.forEach(m => { m.visible = false; }); const v = 0.5 * bump(t, 0.6, 0.5) - 0.2 * bump(t, 1.2, 0.5); f.turn(v, 0.12 + 0.5 * bump(t, 0.6, 1.1)); f.sfx(0.6, 'clunk'); f.sfx(1.3, 'lose'); f.embers(0, 2, 0, 60, 60, 24, 0xff7a28, 5); f.tug({ x: 0, y: 14, z: 104, h: -PI / 2, thrust: 0.05, scale: 1.7, trail: false }); f.cam({ at: [[0, 4, 20], [0, 0, 10]], dist: [120, 172], yaw: [PI / 2 + 0.35, PI / 2 - 0.05], pitch: [0.12, 0.3], dur: 6.5 });
      },
      ark(f, t) {   // window by window, the whole ship wakes up
        f.rings.forEach(g => { g.visible = false; }); f.ball.visible = f.ball2.visible = f.core.visible = false; f.arkWin.forEach(([m, a], i) => { const on = seg(t, a, a + 0.2); m.material.color.setHex(0x141c28).lerp(new T.Color(i % 5 ? 0xffd9a0 : 0xbfe8ff), on); }); for (let i = 0; i < 6; i++) f.sfx(0.5 + i * 0.4, 'blip'); f.cam({ at: [[-10, 0, 0], [0, 0, 0]], dist: [96, 128], yaw: [PI / 2 + 0.3, PI / 2 + 0.05], pitch: 0.04, dur: 5 });
      },
      land(f, t) { f.wall.forEach(m => { m.visible = false; }); f.ball.visible = f.ball2.visible = f.core.visible = true; f.turn(0, 0.15 + 0.1 * Math.sin(t * 3)); f.fly(u => [lerp(70, 0, out(u / 3)), 16, lerp(80, 104, out(u / 3))], t, { scale: 1.6, thrust: 0.3, trail: false }); f.land({ dist: [190, 210], pitch: [0.3, 1.05] }); },
    },
  });
  /* story.js builds the scenes between levels with the same tools. */
  SG.FilmKit = { F, film, seg, io, out, inn, lerp, clamp, rnd, bump, rgb, Q, L, get X() { return X; }, get S() { return S; }, get A() { return A; }, get K() { return K; }, get T() { return T; }, get PR() { return PR; } };
})();
