/* PIECES OF HOME — flying puzzles and Bend It: scenery, camera, HUD and sound.
 * The rules live in flight.js and physics.js, the puzzles in puz-flight.js.
 * Loaded before main.js, which calls this once with X, its shared helpers (see the end of main.js).
 * X.save is the current save. X.on[type] can take over input for a puzzle type: see "Mode hooks" in main.js. */
(function () {
  'use strict';
  const SG = window.SG; SG.Play = SG.Play || {};
  SG.Play.flight = function (X) {
  const { $, G, P, F, Wd, S, A, esc, clamp, hyp, fmt, persist, settings, toast, callout, setWarn, setPrompt, openModal, closeModal, isTouch, showHint, winPuzzle, endBriefing, startText, readInput, trainEnd } = X;
  const PI = Math.PI, TIER = [0x3b6d8c, 0x6fb6ff, 0xffa030, 0xd06bff], TIERN = ['', 'BLUE', 'ORANGE', 'PURPLE'];
  const CY = 0x5ef0ff, GO = 0x7dffb2, GOLD = 0xffd166, WARN = 0xff6b5a, VIO = 0xc59bff;
  const css = h => '#' + h.toString(16).padStart(6, '0');

  /* ================= SCENERY KIT =================
   * Everything a puzzle adds lives in one group. Geometries and one-off materials are
   * tracked and disposed when it ends; shader materials and the effects pool are made once. */
  let K = null, T3 = null, fx = null, cur = null;
  const mats = {};
  const GL = 'varying vec3 vW; varying vec2 vU; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  const NOISE = 'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); } float fb(vec2 p){ return n2(p) * 0.5 + n2(p * 2.1) * 0.3 + n2(p * 4.3) * 0.2; }';
  function shader(key, uni, frag, opt) {
    if (!mats[key]) mats[key] = new T3.ShaderMaterial(Object.assign({ uniforms: uni(), vertexShader: GL, fragmentShader: NOISE + 'varying vec3 vW; varying vec2 vU;' + frag, transparent: true, depthWrite: false, side: T3.DoubleSide, toneMapped: false, blending: T3.AdditiveBlending }, opt || {}));
    return mats[key];
  }
  const own = o => { cur.own.push(o); return o; };
  const lin = c => new T3.Color(c).convertSRGBToLinear();   // the renderer writes sRGB
  const glow = (c, o) => own(new T3.MeshBasicMaterial({ color: lin(c), transparent: true, opacity: o === undefined ? 0.9 : o, blending: T3.AdditiveBlending, depthWrite: false, side: T3.DoubleSide, toneMapped: false }));
  const lamp = c => own(new T3.MeshBasicMaterial({ color: lin(c), transparent: true, toneMapped: false }));   // a lit tube that keeps its colour
  const solid = (c, r, m, e) => own(new T3.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: e || 0 }));
  function mesh(geo, mat, x, y, z, parent) { const m = new T3.Mesh(own(geo), mat); m.position.set(x || 0, y || 0, z || 0); (parent || cur.g).add(m); return m; }
  function spr(c, size, x, y, z, op, parent) { const s = K.glowSprite(c, size); own(s.material); s.position.set(x, y, z); if (op !== undefined) s.material.opacity = op; (parent || cur.g).add(s); return s; }
  function ring(r, w, c, op, x, y, z) { const m = mesh(new T3.RingGeometry(r - w, r, 72), glow(c, op), x, y, z); m.rotation.x = -PI / 2; return m; }
  /* Many rocks in one draw call. list: [{x, y, z, s, seed}] */
  const _m = { q: null };
  function rocks(list, seed, detail) {
    const im = new T3.InstancedMesh(K.rockGeometry(seed, detail || 0), K.fragMat('rock'), list.length);
    im.frustumCulled = false; const q = new T3.Quaternion(), e = new T3.Euler(), v = new T3.Vector3(), s = new T3.Vector3(), m = new T3.Matrix4();
    list.forEach((k, i) => { e.set(k.a || i * 1.7, i * 2.3, i * 0.9); q.setFromEuler(e); v.set(k.x, k.y, k.z); s.setScalar(k.s); m.compose(v, q, s); im.setMatrixAt(i, m); });
    cur.g.add(im); return im;
  }
  function placeRock(im, i, x, y, z, s, rx, ry) { const o = _m; o.e.set(rx, ry, i); o.q.setFromEuler(o.e); o.v.set(x, y, z); o.s.setScalar(s); o.m.compose(o.v, o.q, o.s); im.setMatrixAt(i, o.m); }

  /* A flat glowing ribbon through (x, z) points. */
  function Ribbon(max) {
    const g = new T3.BufferGeometry(), pos = new Float32Array(max * 6), col = new Float32Array(max * 8), idx = [];
    for (let i = 0; i < max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new T3.BufferAttribute(pos, 3)); g.setAttribute('aC', new T3.BufferAttribute(col, 4)); g.setIndex(idx);
    const uni = { t: { value: 0 }, dash: { value: 0 } };
    const mesh = new T3.Mesh(g, new T3.ShaderMaterial({ uniforms: uni, transparent: true, depthWrite: false, side: T3.DoubleSide, blending: T3.AdditiveBlending, toneMapped: false,
      vertexShader: 'attribute vec4 aC; varying vec4 vC; void main(){ vC = aC; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float t, dash; varying vec4 vC; void main(){ float p = fract(vC.a * 0.045 - t * 1.4); float k = dash > 0.5 ? smoothstep(0.0, 0.12, p) * smoothstep(0.75, 0.55, p) : 0.75 + 0.6 * smoothstep(0.8, 1.0, p); gl_FragColor = vec4(vC.rgb * k, 1.0); }' }));
    mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 3;
    const c = new T3.Color();
    return { mesh, uni, set(pts, color, w, o) {
      o = o || {}; const n = pts ? Math.min(max, pts.length >> 1) : 0; mesh.visible = n > 1; if (n < 2) return;
      c.setHex(color).convertSRGBToLinear(); uni.dash.value = o.dash ? 1 : 0; let L = 0;
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), x = pts[i * 2], z = pts[i * 2 + 1]; let dx = pts[b * 2] - pts[a * 2], dz = pts[b * 2 + 1] - pts[a * 2 + 1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        if (i) L += Math.hypot(x - pts[i * 2 - 2], z - pts[i * 2 - 1]);
        const f = i / (n - 1), k = (o.fade ? 1 - f * 0.9 : 1) * (o.bright || 1), ww = w * (o.taper ? 1 - f : 1), y = o.y || 0.9;
        pos.set([x - dz * ww, y, z + dx * ww, x + dz * ww, y, z - dx * ww], i * 6);
        for (let j = 0; j < 2; j++) col.set([c.r * k, c.g * k, c.b * k, L], i * 8 + j * 4);
      }
      g.setDrawRange(0, (n - 1) * 6); g.attributes.position.needsUpdate = true; g.attributes.aC.needsUpdate = true;
    } };
  }
  /* One pool of sparks for every burst. */
  function Sparks(max) {
    const g = new T3.BufferGeometry(), pos = new Float32Array(max * 3), col = new Float32Array(max * 3), p = []; for (let i = 0; i < max; i++) { p.push({ l: 0, x: 0, y: 0, z: 0, u: 0, v: 0, w: 0, c: [0, 0, 0], d: 1 }); pos[i * 3 + 1] = -9999; }
    g.setAttribute('position', new T3.BufferAttribute(pos, 3)); g.setAttribute('color', new T3.BufferAttribute(col, 3));
    const obj = new T3.Points(g, new T3.PointsMaterial({ size: 3.4, map: K.tex.dot, vertexColors: true, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, toneMapped: false })); obj.frustumCulled = false; let at = 0; const c = new T3.Color();
    return { obj, burst(x, z, color, n, sp, o) { o = o || {}; c.setHex(color).convertSRGBToLinear(); if (settings.reduce) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { const q = p[at = (at + 1) % max], a = Math.random() * 6.283, e = (Math.random() - 0.3) * 1.2, s = sp * (0.35 + Math.random() * 0.65); q.x = x; q.y = o.y || 1; q.z = z; q.u = Math.cos(a) * Math.cos(e) * s + (o.vx || 0); q.v = Math.sin(e) * s; q.w = Math.sin(a) * Math.cos(e) * s + (o.vz || 0); q.d = q.l = (o.life || 0.9) * (0.5 + Math.random() * 0.5); q.c = [c.r, c.g, c.b]; } },
      step(dt) { let live = false; for (let i = 0; i < max; i++) { const q = p[i]; if (q.l <= 0) { if (pos[i * 3 + 1] !== -9999) { pos[i * 3 + 1] = -9999; live = true; } continue; } live = true; q.l -= dt; const k = Math.exp(-1.8 * dt); q.u *= k; q.v *= k; q.w *= k; q.x += q.u * dt; q.y += q.v * dt; q.z += q.w * dt; pos[i * 3] = q.x; pos[i * 3 + 1] = q.y; pos[i * 3 + 2] = q.z; const f = Math.max(0, q.l / q.d); for (let j = 0; j < 3; j++) col[i * 3 + j] = q.c[j] * f; } if (live) { g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; } },
      clear() { for (const q of p) q.l = 0; } };
  }
  function kit() {
    if (K) return;
    K = S.kit(); T3 = K.T;
    Object.assign(_m, { q: new T3.Quaternion(), e: new T3.Euler(), v: new T3.Vector3(), s: new T3.Vector3(), m: new T3.Matrix4() });
    fx = { g: new T3.Group(), aim: Ribbon(700), ghost: Ribbon(700), trail: Ribbon(90), sparks: Sparks(260), arrow: null, pts: [] };
    fx.g.add(fx.aim.mesh, fx.ghost.mesh, fx.trail.mesh, fx.sparks.obj);
    const sh = new T3.Shape(); sh.moveTo(3.4, 0); sh.lineTo(-1.6, 2.3); sh.lineTo(-0.5, 0); sh.lineTo(-1.6, -2.3); sh.lineTo(3.4, 0);
    const ag = new T3.ShapeGeometry(sh); ag.rotateX(-PI / 2); fx.arrow = new T3.Mesh(ag, new T3.MeshBasicMaterial({ color: GO, transparent: true, opacity: 0.95, side: T3.DoubleSide, depthTest: false, toneMapped: false })); fx.arrow.renderOrder = 9; fx.g.add(fx.arrow);
  }
  S.onFrame(dt => {
    if (!cur) return;
    const z = G.pz;
    if (z !== cur.z || G.ret || G.showEarth || G.cut) { end(); return; }
    fx.aim.uni.t.value = fx.ghost.uni.t.value = fx.trail.uni.t.value = K.clock(); fx.sparks.step(dt);
  });
  /* Start a set piece for this puzzle object. */
  function begin(z) {
    kit(); end();
    cur = { z, g: new T3.Group(), own: [], old: [], tick: null, yaw: null, k: 0 };
    K.scene.add(cur.g); K.scene.add(fx.g); fx.aim.mesh.visible = fx.ghost.mesh.visible = fx.trail.mesh.visible = fx.arrow.visible = false; fx.sparks.clear(); fx.pts.length = 0;
    hud(true);
  }
  function freeOld() { for (const c of cur.old) c.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isSprite) o.material.dispose(); }); cur.old = []; }
  function wipe() { for (const o of cur.own) o.dispose(); cur.own = []; for (const c of [...cur.g.children]) { cur.g.remove(c); if (c.isInstancedMesh) c.dispose(); } }
  function end() {
    if (!cur) return;
    wipe(); freeOld(); K.scene.remove(cur.g); K.scene.remove(fx.g); cur = null; hud(false); A.stopRace();
  }
  /* scene.js builds the pieces, catcher, pads and sling hub. Keep hold of them so they can be freed. */
  function props(def) {
    freeOld(); S.clear();
    const groups = K.scene.children.filter(c => c.isGroup && c !== cur.g && c !== fx.g && c !== K.boardGroup), n = groups.map(c => c.children.length);
    S.flightSet(def);
    const fg = groups.find((c, i) => c.children.length > n[i]); cur.old = fg ? [...fg.children] : [];
    cur.catcher = cur.old.find(c => c.userData.spin) || null;
    if (cur.catcher) { const c = def.goal && def.goal.catcher || def.catcher; cur.beam = beam(c.r); cur.beam.position.set(c.x, 0, c.z); }
  }
  /* A soft pillar of light over the catcher: you can see it from anywhere. */
  function beam(r) {
    const g = new T3.Group(), m = mesh(new T3.CylinderGeometry(r * 0.96, r * 0.96, 46, 40, 1, true), shader('beam', () => ({ col: { value: new T3.Color(CY).convertSRGBToLinear() }, t: { value: 0 } }), 'uniform vec3 col; uniform float t; void main(){ float y = vU.y; float k = pow(1.0 - y, 2.2) * (0.20 + 0.10 * smoothstep(0.86, 1.0, fract(y * 3.0 - t * 0.5))); gl_FragColor = vec4(col * k, 1.0); }'), 0, 23, 0, g);
    m.renderOrder = 2; cur.g.add(g); return g;
  }
  /* A tall lamp post. Returns the lamp so its colour can change. */
  function post(x, z, c, h) {
    h = h || 7; const g = new T3.Group(); g.position.set(x, 0, z); cur.g.add(g);
    mesh(new T3.CylinderGeometry(0.45, 0.8, h, 8), cur.postMat || (cur.postMat = solid(0x7d8a9c, 0.45, 0.6)), 0, h / 2 - 1, 0, g);
    const bulb = mesh(new T3.SphereGeometry(1.25, 14, 10), own(new T3.MeshBasicMaterial({ color: lin(c), toneMapped: false })), 0, h, 0, g), halo = spr(c, 11, 0, h, 0, 0.6, g);
    return { g, set(col, k) { bulb.material.color.setHex(col).convertSRGBToLinear(); halo.material.color.setHex(col).convertSRGBToLinear(); halo.material.opacity = 0.35 + 0.5 * (k === undefined ? 0.5 : k); halo.scale.setScalar(9 + 7 * (k || 0)); } };
  }
  /* A big upright ring to fly through. */
  function hoop(x, z, tx, tz, r, c) {
    const g = new T3.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(tx, tz); cur.g.add(g);
    mesh(new T3.TorusGeometry(r, 1.5, 10, 80), solid(0x65748a, 0.35, 0.7), 0, 0, 0, g);
    const lit = mesh(new T3.TorusGeometry(r - 1.9, 0.8, 8, 80), lamp(c), 0, 0, 0, g), veil = mesh(new T3.CircleGeometry(r - 2, 60), glow(c, 0.06), 0, 0, 0, g), lamps = [];
    for (let i = 0; i < 12; i++) { const a = i * PI / 6; lamps.push(spr(c, 9, Math.cos(a) * r, Math.sin(a) * r, 0, 0.7, g)); }
    return { g, set(col, k) { lit.material.color.setHex(col).convertSRGBToLinear(); veil.material.color.setHex(col).convertSRGBToLinear(); veil.material.opacity = 0.04 + 0.12 * k; for (const l of lamps) { l.material.color.setHex(col).convertSRGBToLinear(); l.scale.setScalar(7 + 8 * k); } } };
  }
  /* The glowing ring round a body where a slingshot charges. dir = which way it carries you. */
  function skimRing(key, b, dir) {
    const m = shader('skim' + key, () => ({ c: { value: new T3.Vector2() }, a: { value: 1 }, b: { value: 2 }, t: { value: 0 }, dir: { value: 1 }, ch: { value: 0 }, col: { value: new T3.Color(CY).convertSRGBToLinear() } }),
      'uniform vec2 c; uniform float a, b, t, dir, ch; uniform vec3 col; void main(){ vec2 d = vW.xz - c; float r = length(d), q = clamp((r - a) / (b - a), 0.0, 1.0), an = atan(d.y, d.x) * dir; float v = abs(q - 0.5) * 2.0; float ar = fract(an * 2.546 + v * 0.35 - t * 0.55); float arrow = smoothstep(0.0, 0.05, ar) * smoothstep(0.24, 0.12, ar) * smoothstep(1.0, 0.7, v); float edge = smoothstep(0.05, 0.0, 1.0 - q) + smoothstep(0.05, 0.0, q) * 0.5; float k = 0.10 + 0.10 * ch + arrow * (0.45 + 0.6 * ch) + edge * 0.9; gl_FragColor = vec4(col * k, 1.0); }');
    const u = m.uniforms; u.c.value.set(b.x, b.z); u.a.value = b.R + 1; u.b.value = b.R + b.band; u.dir.value = dir; u.col.value.setHex(CY).convertSRGBToLinear(); u.ch.value = 0;
    const r = mesh(new T3.RingGeometry(b.R + 1, b.R + b.band, 120, 1), m, b.x, 0.3, b.z); r.rotation.x = -PI / 2; return u;
  }
  /* Drifting debris either side of a path, for a sense of speed. */
  function debris(list, seed) { rocks(list, seed, 0); }
  function scatter(R, n, box, keep, smin, smax) { const o = []; let g = 0; while (o.length < n && g++ < n * 20) { const x = box[0] + R() * (box[2] - box[0]), z = box[1] + R() * (box[3] - box[1]), s = smin + Math.pow(R(), 3) * (smax - smin), y = -(s + 5 + R() * 34); if (keep(x, z, s)) o.push({ x, y, z, s }); } return o; }

  /* ================= HUD =================
   * A small panel of our own: which beat you're on, a meter, and a card that says what went wrong. */
  function hud(on) {
    let el = $('#fl');
    if (!el) { el = document.createElement('div'); el.id = 'fl'; el.innerHTML = '<div id="fl-title"><small></small><b></b></div><div id="fl-top"><div class="fl-dots"></div><span></span></div><div id="fl-why" aria-live="polite"><b></b><p></p></div><div id="fl-meter"><span></span><div class="fl-bar"><i></i><em></em></div><b></b></div>'; $('#hud').insertBefore(el, $('#hud').firstChild); }
    el.className = on ? '' : 'hidden'; $('#hud').classList.toggle('fl-on', on); $('#hud').classList.remove('fl-go'); $('#prompt').classList.remove('fl-now'); $('#b-launch').classList.remove('pulse'); meter(null); why(null); $('#fl-title').classList.remove('show'); el._d = ''; $('#fl-top span').textContent = '';
    // Nothing left over from the last puzzle.
    for (const q of ['#banner', '#callout']) $(q).classList.remove('show');
  }
  const put = (el, k, v) => { if (el[k] !== v) el[k] = v; };
  function dots(i, n, text) { const el = $('#fl'), key = i + '/' + n + text; if (el._d === key) return; el._d = key; $('#fl-top .fl-dots').innerHTML = Array.from({ length: n }, (_, k) => `<i class="${k < i ? 'done' : k === i ? 'cur' : ''}"></i>`).join(''); $('#fl-top span').textContent = text; }
  function title(small, big) { const el = $('#fl-title'); el.querySelector('small').textContent = small; el.querySelector('b').textContent = big; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
  /* meter({label, v (0-1), mark (0-1), text, col}) or meter(null) */
  function meter(o) {
    const el = $('#fl-meter'); el.classList.toggle('hidden', !o); if (!o) return;
    put(el.children[0], 'textContent', o.label); const bar = el.querySelector('i'), mk = el.querySelector('em');
    bar.style.width = (100 * clamp(o.v, 0, 1)).toFixed(1) + '%'; bar.style.background = o.col || ''; mk.style.display = o.mark === undefined ? 'none' : ''; if (o.mark !== undefined) mk.style.left = (o.mark * 100) + '%'; put(el.children[2], 'textContent', o.text || '');
  }
  const WHY = {
    slow: ['Too slow for the gate', 'It opens at slingshot speed. Stay in the glowing ring until an arch lights up, then steer out.'],
    noskim: ['You missed the ring', 'Steer into the glowing ring first. It swings you round and charges a slingshot.'],
    wide: ['You missed the gate', 'The boost pushes the way your nose points. Point at the gate as you leave the ring.'],
    away: ['The piece got away', 'Point straight at it and hold thrust while you’re still fast.'],
    lost: ['Too far out', 'The Ark pulled you back. Follow the green arrow.'],
    hull: ['Too many bumps', 'Wait on a lamp pad until the lamps ahead turn green.'],
    flare: ['Too much radiation', 'When the Sun flashes, stop in the dark strip behind a rock.'],
    missed: ['Missed', ''], moon: ['It hit the Moon', 'Let go when the line is gold all the way.'], offbank: ['Off the cushion', 'Close! Your aim is kept: nudge it and shoot again.'],
  };
  function why(k, extra) { const el = $('#fl-why'); if (!k) { el.classList.remove('show'); return; } el.querySelector('b').textContent = WHY[k][0]; el.querySelector('p').textContent = extra || WHY[k][1]; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
  const keys = list => { if (!isTouch()) $('#obj-keys').innerHTML = list.map(([k, t]) => `<span><kbd>${k}</kbd> ${t}</span>`).join(''); };
  const FLYKEYS = [['↑', 'thrust'], ['← →', 'turn'], ['↓', 'brake'], ['E', 'clamp'], ['Tab', 'zoom']];
  function stars(def, text) { const got = (X.save.flags.gold || {})[def.id]; $('#obj-stars').innerHTML = `<span class="g">★★★ ${esc(text)}</span>${def.gold ? `<span class="fl-gold${got ? ' got' : ''}">${got ? '◆ Gold done' : '◇ Gold'}: ${esc(def.gold)}</span>` : ''}`; }
  function finish(gold) {
    const z = G.pz, id = z.def.id;
    if (gold) { const f = X.save.flags; f.gold = f.gold || {}; if (!f.gold[id]) toast('<b>◆ GOLD GOAL!</b> ' + esc(z.def.gold)); f.gold[id] = true; }
    if (!z.def.school) A.stopRace();
    winPuzzle();
  }

  /* ================= CAMERA ================= */
  /* Look along `yaw` at (x, z) from behind and above. v = velocity, so the camera keeps up. */
  function cam(o, dt) {
    if (cur.yaw === null || o.snapYaw) cur.yaw = o.yaw; else cur.yaw += P.wrapA(o.yaw - cur.yaw) * Math.min(1, dt * (o.turn || 2));
    cur.far = (cur.far || 0) + ((G.far ? 1 : 0) - (cur.far || 0)) * Math.min(1, dt * 4);
    const tall = o.fit || (innerHeight > innerWidth ? 1.45 : 1), h = (o.h + cur.far * 210) * tall, b = (o.back + cur.far * 90) * tall, e = o.ease || 4, fx = Math.cos(cur.yaw), fz = Math.sin(cur.yaw), vx = (o.vx || 0) / e, vz = (o.vz || 0) / e, a = o.ahead || 0;
    S.camLook({ px: o.x - fx * b + vx, py: h, pz: o.z - fz * b + vz, lx: o.x + fx * a + vx, ly: o.ly || 0, lz: o.z + fz * a + vz, fov: (o.fov || 56), ease: e, reduce: settings.reduce }, dt);
  }

  /* ================= FLIGHTS ================= */
  const NAMES = { crust: 'Piece of Earth', mantle: 'Mantle rock', core: 'Core shard' };
  function startFlight(def) {
    const z = G.pz;
    z.T = F.make(def, Wd, X.save.stats, { assist: settings.assist });
    z.pred = []; z.path = []; z.lane = []; z.dt = 0; z.fails0 = z.fails;
    begin(z);
    $('#speedo').classList.toggle('hidden', !!(def.cue || def.sling)); $('#spd').textContent = '0.0'; $('#fuelrow').classList.add('hidden');
    $('#hullpips').innerHTML = z.T.hull0 ? '<i></i>'.repeat(z.T.hull0) : '';
    A.stopMusic(); if (!def.lanes) A.startRace(-1); else A.stopRace(); A.engine(true);
    const art = def.school ? schoolArt : def.gates ? gateArt : def.sling ? slingArt : def.lanes ? laneArt : def.cue ? cueArt : def.flares ? flareArt : plainArt;
    art(def, z.T);
    if (def.sling || def.cue) { z.par = 4; z.unit = def.sling ? 'throws' : 'shots'; z.moves = 0; }
    else if (def.lanes || def.flares) { z.par = 0; z.unit = 'hits'; z.moves = 0; }
    if (def.school) { z.school = { thrust: 0, turn: 0, coast: 0, brake: 0, clamp: 0, deliver: 0 }; z.fails = 0; renderSchool(); }
    if (def.type === 'scan') { $('#clues').classList.remove('hidden'); $('#clues').innerHTML = `<div class="clue rule"><b>What to look for</b>${esc(def.rule)}</div>`; }
  }
  function plainArt(def) { props(def); cur.view = T => ({ x: T.ship.x, z: T.ship.z, vx: T.ship.vx, vz: T.ship.vz, yaw: def.camYaw || 0, h: 40, back: 58, ahead: 14 }); cur.tick = () => {}; }

  /* ---------- FLYING LESSON: no clock, one control at a time ---------- */
  const SCHOOL = [   // key, title, what to do (keyboard), what to do (touch), how much counts as done, keycaps
    ['thrust', 'Thrust', 'Hold ↑ (or W) to fire your engine.', 'Hold THRUST to fire your engine.', 0.4, ['↑']],
    ['turn', 'Turn', 'Press ← or → (or A and D) to turn your tug.', 'Hold ◀ or ▶ to turn your tug.', 0.4, ['←', '→']],
    ['coast', 'Drift', 'Get moving, then let go of every key. There’s no air to slow you down, so you keep going.', 'Get moving, then let go. There’s no air to slow you down, so you keep going.', 0.8, []],
    ['brake', 'Brake', 'Hold ↓ (or S) to slow down.', 'Hold BRAKE to slow down.', 0.4, ['↓']],
    ['clamp', 'Clamp', 'Follow the green arrow to the piece. Fly up to it slowly. When you’re close, press E.', 'Follow the green arrow to the piece. Fly up to it slowly. When you’re close, tap E.', 0.5, ['E']],
    ['deliver', 'Deliver', 'Tow it into the Loom catcher ring and stop inside.', 'Tow it into the Loom catcher ring and stop inside.', 0.5, ['↑', '↓']],
  ];
  const KEYCODES = { '↑': ['KeyW', 'ArrowUp'], '↓': ['KeyS', 'ArrowDown'], '←': ['KeyA', 'ArrowLeft'], '→': ['KeyD', 'ArrowRight'], E: ['KeyE', 'Space', 'Enter'] };
  function schoolStep() {
    const z = G.pz; let i = SCHOOL.findIndex(r => z.school[r[0]] < r[4]); if (i < 0) i = SCHOOL.length - 1;
    const r = SCHOOL[i]; return [i, r[1], isTouch() ? r[3] : r[2]];
  }
  function renderSchool() {
    const z = G.pz; if (!z || !z.school) return;
    const [i, title, text] = schoolStep(), key = SCHOOL.map(r => z.school[r[0]] >= r[4] ? 1 : 0).join(''), el = $('#coach');
    if (z.schoolKey !== key) {
      if (z.schoolKey) { A.play('xp'); callout('GOOD!', '#7dffb2'); fx.sparks.burst(z.T.ship.x, z.T.ship.z, GO, 26, 30); }
      z.schoolKey = key;
      el.innerHTML = `<div class="coach-top"><small>Flying lesson · ${i + 1} of ${SCHOOL.length}</small><button class="linkish" id="coach-skip">Skip lesson</button></div>
        <div class="dots">${SCHOOL.map((_, k) => `<i class="${key[k] === '1' ? 'done' : k === i ? 'cur' : ''}"></i>`).join('')}</div>
        <b>${esc(title)}</b><p>${esc(text)}</p><div class="fl-learn">${isTouch() ? '' : SCHOOL[i][5].map(k => `<kbd data-k="${k}">${k}</kbd>`).join('')}<div class="fl-bar"><i></i></div></div>`;
      el.classList.remove('hidden');
      el.querySelector('#coach-skip').onclick = () => { A.play('ui'); trainEnd(true); };
    }
    el.querySelectorAll('kbd[data-k]').forEach(k => k.classList.toggle('on', KEYCODES[k.dataset.k].some(c => G.keys[c])));
    el.querySelector('.fl-bar i').style.width = Math.min(100, 100 * z.school[SCHOOL[i][0]] / SCHOOL[i][4]) + '%';
  }
  function schoolWin() {
    const z = G.pz; z.done = true; A.engine(false); setPrompt(''); setWarn(''); $('#coach').classList.add('hidden'); A.play('medal');
    X.save.flown = true; persist();
    const next = !!G.trainAfter;
    const m = openModal(`<p class="kicker">Flying lesson complete</p><h2>You can fly, Wren</h2>
      <p>From here on, a slip never costs you the whole flight. You go back to the last checkpoint and try again.</p>
      <div class="row"><button class="btn go" id="t-go">${next ? 'First flight' : 'Done'}</button></div>`, { noClose: true });
    m.querySelector('#t-go').onclick = () => { A.play('ui'); closeModal(true); trainEnd(true); };
  }
  function schoolArt(def, T) {
    props(def);
    const s = def.start, c = def.goal.catcher, f = def.frags[0], dx = Math.cos(s.h), dz = Math.sin(s.h), R = P.rng(12);
    // A practice yard: rings on the ground, a runway of lamps, and the Moon at the far end.
    [30, 56, 82, 108].forEach((r, i) => ring(r, 0.35, CY, 0.32 - i * 0.045, def.zone.x, -2, def.zone.z)); ring(def.zone.r, 1, CY, 0.35, def.zone.x, -2, def.zone.z);
    ring(13, 0.8, CY, 0.8, s.x, -0.6, s.z); ring(9, 0.4, CY, 0.5, s.x, -0.6, s.z);
    const lamps = []; for (let i = 0; i < 5; i++) for (const q of [-1, 1]) lamps.push(post(s.x + dx * (18 + i * 19) - dz * q * 20, s.z + dz * (18 + i * 19) + dx * q * 20, CY, 5));
    const halo = ring(15, 0.9, GOLD, 0.9, f.x, -0.4, f.z);
    debris(scatter(R, 60, [def.zone.x - 260, def.zone.z - 260, def.zone.x + 260, def.zone.z + 260], (x, z, q) => hyp(x - def.zone.x, z - def.zone.z) > 95 + q && hyp(x - 1500, z + 700) > 76 + q, 1.5, 12), 9);
    cur.view = T => ({ x: T.ship.x, z: T.ship.z, vx: T.ship.vx, vz: T.ship.vz, yaw: def.camYaw, h: 34, back: 50, ahead: 20 });
    cur.tick = (T, dt, t) => { lamps.forEach((l, i) => l.set(CY, Math.max(0, Math.sin(t * 3 - (i >> 1) * 0.8)))); halo.visible = !T.tow && !T.frags[0].delivered; halo.position.set(T.frags[0].x, -0.4, T.frags[0].z); halo.scale.setScalar(1 + Math.sin(t * 4) * 0.07); };
  }

  /* ---------- AROUND THE BACK ---------- */
  function gateArt(def, T) {
    props(def); if (cur.beam) cur.beam.visible = false;
    keys([['↑', 'thrust'], ['← →', 'turn'], ['↓', 'brake'], ['Tab', 'zoom']]);
    const moon = T.bodies[0], buoy = T.bodies[1], R = P.rng(4);
    const u = [skimRing('A', moon, 1), skimRing('B', buoy, -1)];
    // Three arches over the Moon's ring: they light up blue, orange and purple as you charge.
    const arches = [-62, 0, 58].map((d, i) => {
      const a = d * PI / 180, r = moon.R + moon.band / 2 + 1, g = new T3.Group(); g.position.set(moon.x + Math.cos(a) * r, 0, moon.z + Math.sin(a) * r); g.rotation.y = -a; cur.g.add(g);
      const m = mesh(new T3.TorusGeometry(moon.band / 2 + 2, 0.9, 8, 40, PI), solid(0x65748a, 0.35, 0.7), 0, -1, 0, g), l = mesh(new T3.TorusGeometry(moon.band / 2 + 0.6, 0.55, 8, 40, PI), lamp(TIER[0]), 0, -1, 0, g), h = spr(TIER[i + 1], 26, 0, moon.band / 2 + 1, 0, 0, g);
      return { m, l, h, i };
    });
    // The gravity buoy: the same machine you place yourself in Bend It.
    const bg = new T3.Group(); bg.position.set(buoy.x, 0, buoy.z); cur.g.add(bg);
    mesh(new T3.SphereGeometry(6, 28, 18), own(new T3.MeshBasicMaterial({ color: lin(VIO), toneMapped: false })), 0, 0, 0, bg); spr(VIO, 60, 0, 0, 0, 0.8, bg);
    const g1 = mesh(new T3.TorusGeometry(11, 0.7, 10, 60), solid(0xe5b452, 0.3, 0.9), 0, 0, 0, bg), g2 = mesh(new T3.TorusGeometry(9, 0.6, 10, 60), solid(0xc9d3df, 0.35, 0.7), 0, 0, 0, bg);
    const hoops = def.gates.map(g => hoop(g.x, g.z, g.tx, g.tz, g.r, WARN));
    // Runway lamps along the way: they rush past, and they show the route.
    const lane = (x0, z0, x1, z1, n, w) => { const o = [], L = hyp(x1 - x0, z1 - z0), nx = -(z1 - z0) / L, nz = (x1 - x0) / L; for (let i = 0; i < n; i++) for (const q of [-1, 1]) { const f = i / (n - 1); o.push(spr(CY, 3, x0 + (x1 - x0) * f + nx * w * q, -1, z0 + (z1 - z0) * f + nz * w * q, 0.8)); } return o; };
    const lights = [lane(def.start.x - 10, def.start.z, moon.x - 62, moon.z - 66, 9, 17), lane(def.gates[0].x, def.gates[0].z + 14, buoy.x - 40, buoy.z - 44, 7, 26), lane(def.gates[1].x + 16, def.gates[1].z, def.gates[1].x + 520, def.gates[1].z + 14, 16, 34)];
    const path = [[def.start.x, def.start.z, moon.x, moon.z - 60], [moon.x + 40, moon.z + 50, buoy.x - 30, buoy.z], [buoy.x, buoy.z + 40, buoy.x + 700, buoy.z + 70]];
    const clear = (x, z, s) => path.every(([a, b, c, d]) => { const L2 = (c - a) ** 2 + (d - b) ** 2, k = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / L2, 0, 1), dd = hyp(a + (c - a) * k - x, b + (d - b) * k - z); return dd > 30 + s; }) && hyp(x - moon.x, z - moon.z) > 85 && hyp(x - buoy.x, z - buoy.z) > 66;
    const list = scatter(R, 150, [1180, -960, 2300, -80], clear, 1.2, 14); list.forEach((k, i) => { if (i % 3 === 0) k.y = -k.y * 0.25 - k.s; });
    debris(list.slice(0, 75), 9); debris(list.slice(75), 13);
    const tail = spr(GOLD, 26, 0, 0, 0, 0.6);
    cur.view = T => {
      const s = T.ship, v = s.speed > 6 ? Math.atan2(s.vz, s.vx) : s.h, b = T.bodies[T.leg], inRing = s.charge > 0 && b;
      return { x: s.x, z: s.z, vx: s.vx, vz: s.vz, yaw: v, turn: inRing ? 2.6 : 3, h: inRing ? 40 : 27, back: inRing ? 56 : 46, ahead: inRing ? 14 : 34, fov: 58 + (settings.reduce ? 0 : Math.max(0, s.speed - 45) * 0.26), ease: 5 };
    };
    cur.intro = () => ({ x: 1480, z: -560, yaw: -PI / 2 + 0.18, h: 330, back: 300, ahead: 10, ease: 2, fov: 50 });
    cur.tick = (T, dt, t) => {
      const s = T.ship, leg = T.leg, lit = s.chargeTier;
      u.forEach((q, i) => { q.t.value = t; const on = i === leg && s.charge > 0; q.ch.value += ((on ? s.charge : 0) - q.ch.value) * Math.min(1, dt * 5); q.col.value.setHex(on && lit ? TIER[lit] : i === leg ? CY : 0x24506a).convertSRGBToLinear(); });
      arches.forEach(a => { const on = !leg && lit > a.i; a.l.material.color.setHex(on ? TIER[a.i + 1] : TIER[0]).convertSRGBToLinear(); a.l.material.opacity = on ? 1 : 0.35; a.h.material.opacity = on ? 0.9 : 0; });
      g1.rotation.x = t * 0.9; g1.rotation.y = t * 0.5; g2.rotation.y = t * 1.1; g2.rotation.x = 1 + t * 0.4;
      hoops.forEach((h, i) => h.set(i < leg ? GO : i === leg && s.speed >= def.gates[i].need ? GO : i === leg ? 0xff8a5a : 0x5a6474, i === leg ? 0.5 + 0.5 * Math.sin(t * 5) : i < leg ? 0.4 : 0));
      lights.forEach((l, i) => l.forEach((q, k) => { const p = Math.max(0, Math.sin(t * 6 - (k >> 1) * 0.9)); q.material.opacity = i === leg ? 0.35 + p * 0.65 : 0.12; q.scale.setScalar(i === leg ? 2.5 + p * 3 : 2); }));
      const f = T.frags[0]; tail.position.set(f.x - 9, 0, f.z); tail.visible = leg >= 2;
      const g = def.gates[leg], need = g ? g.need : def.run.v;
      meter({ label: 'SPEED', v: s.speed / 120, mark: need / 120, text: g ? `${(s.speed * 0.1).toFixed(1)} / ${(need * 0.1).toFixed(1)}` : 'CATCH IT!', col: s.speed >= need ? css(GO) : css(WARN) });
      dots(leg, 3, ['Swing round the Moon', 'Swing round the buoy', 'Catch the piece'][leg]);
      const out = s.charge > 0 && lit > 0;
      if (!cur.z.waiting && !T.down) setPrompt(T.wait ? (isTouch() ? 'Tap THRUST to go' : 'Press ↑ to go') : leg < 2 && s.boostT > 0 ? 'Point at the gate!' : out ? `${TIERN[lit]} lit: steer out to the gate${lit < 3 ? ', or hold on for more' : '!'}` : s.charge > 0 ? 'Charging… let the ring carry you' : leg < 2 && T.slings <= T.cp.slings ? 'Steer into the glowing ring' : '');
    };
  }

  /* ---------- LET GO NOW ---------- */
  function slingArt(def, T) {
    keys([['E', 'let go']]);
    const g0 = def.sling, build = i => {
      const st = def.stages[i]; wipe(); cur.postMat = null;
      props(Object.assign({}, def, { goal: { catcher: st.catcher }, sling: Object.assign({}, g0, { w: st.w, a0: 0 }) }));
      const dir = Math.atan2(st.catcher.z - g0.cz, st.catcher.x - g0.cx); cur.dir = dir;
      // The launch deck: a dark plate, tick lamps that race round the way the arm turns, and a rack for waiting pieces.
      const deck = mesh(new T3.CylinderGeometry(58, 62, 2.4, 64), own(new T3.MeshBasicMaterial({ color: 0x03060c, transparent: true, opacity: 0.86 })), g0.cx, -6, g0.cz); deck.renderOrder = -1;
      ring(58, 0.8, GOLD, 0.5, g0.cx, -4.7, g0.cz); ring(43.5, 0.4, GOLD, 0.35, g0.cx, -4.7, g0.cz); ring(24, 0.4, CY, 0.25, g0.cx, -4.7, g0.cz);
      const ticks = []; for (let k = 0; k < 28; k++) { const a = k * PI / 14; ticks.push(spr(GOLD, 4, g0.cx + Math.cos(a) * 51, -4, g0.cz + Math.sin(a) * 51, 0.3)); }
      // Sweet spot: the part of the circle where letting go works (drawn when the catcher stands still).
      let arc = null;
      if (!st.catcher.move) {
        const r = g0.R + 9, on = []; for (let k = 0; k < 360; k++) { const a = k * PI / 180; on.push(F.slingRun(T, { x: g0.cx + Math.cos(a) * r, z: g0.cz + Math.sin(a) * r, vx: -Math.sin(a) * r * st.w, vz: Math.cos(a) * r * st.w }, 0).ok); }
        const k0 = on.findIndex((v, k) => v && !on[(k + 359) % 360]); let n = 0; while (k0 >= 0 && on[(k0 + n) % 360]) n++;
        if (n) { arc = mesh(new T3.RingGeometry(r - 5, r + 5, 24, 1, -(k0 + n) * PI / 180, n * PI / 180), glow(GOLD, 0.35), g0.cx, -4.4, g0.cz); arc.rotation.x = -PI / 2; }
      } else { // Rails for the gliding catcher.
        const m = st.catcher.move; for (const q of [-1, 1]) mesh(new T3.BoxGeometry(m[0] * 2 + 70, 0.5, 0.8), glow(CY, 0.4), st.catcher.x, -3, st.catcher.z + q * (st.catcher.r + 3));
      }
      const R = P.rng(20 + i), list = scatter(R, 70, [g0.cx - 260, g0.cz - 280, g0.cx + 420, g0.cz + 280], (x, z, s) => hyp(x - g0.cx, z - g0.cz) > 74 + s && hyp(x - 1500, z + 700) > 80 && hyp(x - st.catcher.x, z - st.catcher.z) > 60 + s, 1.5, 11); debris(list, 9 + i * 4);
      const land = ring(st.catcher.r, 1, GOLD, 0.8, 0, 0.4, 0); land.visible = false;   // where the gliding catcher will be when the piece arrives
      cur.sl = { ticks, arc, land };
    };
    build(0); cur.stage = build;
    cur.view = T => {
      const st = T.st, c = F.catcherAt(T), f = T.fly || (T.pause > 0 ? T.frags[T.stage] : null), D = hyp(c.x - g0.cx, c.z - g0.cz), k = T.stage === 1 ? 0.5 : 0.42;
      if (f && !settings.reduce) { cur.k = Math.min(1, cur.k + 0.02); const q = 0.35 + 0.4 * cur.k; return { x: f.x * q + (g0.cx + (c.x - g0.cx) * 0.55) * (1 - q), z: f.z * q + (g0.cz + (c.z - g0.cz) * 0.55) * (1 - q), yaw: cur.dir, h: 74 + D * 0.12, back: 96, ahead: 0, ease: 3 }; }
      cur.k = 0; return { x: g0.cx + (c.x - g0.cx) * k, z: g0.cz + (c.z - g0.cz) * k, yaw: cur.dir, h: 78 + D * 0.32, back: 82 + D * 0.42, ahead: 0, ease: 2.4 };
    };
    cur.tick = (T, dt, t) => {
      const st = T.st, c = F.catcherAt(T); if (cur.catcher) { cur.catcher.position.set(c.x, 0, c.z); cur.beam.position.set(c.x, 0, c.z); }
      cur.sl.ticks.forEach((s, k) => { const p = Math.max(0, Math.cos(k * PI / 14 - T.arm.a)); s.material.opacity = 0.12 + Math.pow(p, 6) * 0.9; s.scale.setScalar(3 + Math.pow(p, 6) * 5); });
      let gold = false; cur.sl.land.visible = false;
      if (T.tow && !(T.pause > 0)) {
        const r = F.slingRun(T, T.tow.frag, T.t, cur.z.path); gold = r.ok; if (gold && st.catcher.move) { const e = F.catcherAt(T, T.t + r.t); cur.sl.land.visible = true; cur.sl.land.position.set(e.x, 0.4, e.z); } const n = Math.min(cur.z.path.length, 2 * Math.round(60 * (r.t + 0.02)), 2 * Math.round(60 * 4.6 * T.prm.guide) * (T.stage < 2 || gold ? 9 : 1));
        const pts = []; for (let i = 0; i < n; i += 8) pts.push(cur.z.path[i], cur.z.path[i + 1]);
        fx.aim.set(pts, gold ? GOLD : r.hit ? 0xff7a66 : 0x4fd0a0, gold ? 1.7 : 0.8, { bright: gold ? 1.5 : 0.8, dash: !gold });
      } else fx.aim.set(null);
      if (gold && !cur.gold) A.play('gate', 0.8); cur.gold = gold;
      if (cur.sl.arc) cur.sl.arc.material.opacity = gold ? 0.9 : 0.28 + 0.1 * Math.sin(t * 4);
      T.frags.forEach((f, i) => { if (i > T.stage) { f.rx = g0.cx - Math.cos(cur.dir) * 72 + Math.sin(cur.dir) * (i - T.stage) * 17; f.rz = g0.cz - Math.sin(cur.dir) * 72 - Math.cos(cur.dir) * (i - T.stage) * 17; } });
      if (T.fly) trail(T.fly.x, T.fly.z, dt, GOLD); else fx.pts.length = 0;
      dots(T.stage, 3, st.title); meter(null);
      setPrompt(cur.z.waiting ? '' : T.tow && !(T.pause > 0) ? (gold ? (isTouch() ? 'NOW! Tap E' : 'NOW! Press E') : 'Wait for the line to turn gold') : '');
      $('#prompt').classList.toggle('fl-now', gold);
    };
  }
  function trail(x, z, dt, col) { cur.tr = (cur.tr || 0) + dt; const p = fx.pts; if (cur.tr > 0.02 || !p.length) { cur.tr = 0; p.unshift(x, z); if (p.length > 120) p.length = 120; } else { p[0] = x; p[1] = z; } fx.trail.set(p, col, 1.3, { fade: true, taper: true, bright: 1.1 }); }

  /* ---------- ROCK RHYTHM ---------- */
  function laneArt(def, T) {
    props(Object.assign({}, def, { lanes: null, pads: null })); keys(FLYKEYS);
    const X0 = def.at.x, W0 = def.box.w, R = P.rng(31), z0 = def.box.z0, z1 = def.box.z1, wall = [[], []];
    // Canyon walls: big rocks stacked down both sides, with dust glowing between them.
    for (const q of [-1, 1]) for (let z = z0 - 60; z < z1 + 70; z += 18) for (let k = 0; k < 2; k++) { const s = 11 + R() * 13; wall[k % 2].push({ x: X0 + q * (W0 + 13 + s * 0.8 + k * 24 + R() * 10), y: k * -12 + (R() - 0.35) * 22 + (k === 0 ? -4 : 0), z: z + R() * 14, s }); }
    for (let i = 0; i < 12; i++) wall[0].push({ x: X0 + (R() - 0.5) * 190, y: -14 - R() * 26, z: z0 - 46 - R() * 70, s: 16 + R() * 18 });
    // Nearest rocks first, so the ones behind are skipped by the depth test.
    for (const w of wall) w.sort((a, b) => Math.abs(a.x - X0) - Math.abs(b.x - X0));
    rocks(wall[0], 21, 1); rocks(wall[1], 25, 1);
    for (let i = 0; i < 4; i++) spr(i % 2 ? 0x2a4a8a : 0x6a3a6a, 150, X0 + (i % 2 ? -1 : 1) * 95, -40, z0 + i * (z1 - z0) / 3, 0.2);
    // One glowing strip per row, one cell mark per step, and the rocks that ride along it.
    const strips = def.lanes.map((L, i) => { const m = shader('strip' + i, () => ({ x0: { value: 0 }, cell: { value: 26 }, dir: { value: 1 }, pulse: { value: 0 }, off: { value: 0 }, col: { value: new T3.Color() } }), 'uniform float x0, cell, dir, pulse, off; uniform vec3 col; void main(){ float x = (vW.x - x0) / cell + 0.5; float f = abs(fract(x) - 0.5) * 2.0; float v = abs(vU.y - 0.5) * 2.0; float line = smoothstep(0.93, 1.0, f) * 0.5; float ch = fract(x * 3.0 - v * dir * 0.4); float ar = smoothstep(0.0, 0.1, ch) * smoothstep(0.4, 0.25, ch) * smoothstep(0.75, 0.5, v) * 0.16; float e = smoothstep(0.88, 1.0, v); gl_FragColor = vec4(col * ((0.10 + line + ar) * (0.6 + pulse) + e * (0.35 + pulse * 0.9)), 1.0); }'); m.uniforms.x0.value = X0; m.uniforms.dir.value = L.dir; const p = mesh(new T3.PlaneGeometry(W0 * 2 + 34, 23), m, X0, -5, L.z); p.rotation.x = -PI / 2; return m.uniforms; });
    const n = F.laneRocks(T, []).length + 24, im = new T3.InstancedMesh(K.rockGeometry(29, 1), K.fragMat('rock'), n); im.frustumCulled = false; im.instanceMatrix.setUsage(T3.DynamicDrawUsage); cur.g.add(im);
    const halos = Array.from({ length: n }, () => { const s = spr(0xff8a4a, 30, 0, -3, 0, 0.35); s.visible = false; return s; });
    // Lamp pads: a lit bar across the canyon with a post at each end.
    const zs = [def.start.z - 24].concat(def.pads.map(p => p.z)), lamps = zs.concat(def.frags[0].z + 14).map((z, i) => { const b = i && i < 3 ? mesh(new T3.PlaneGeometry(W0 * 2, 26), glow(CY, 0.07), X0, -5, z) : null; if (b) { b.rotation.x = -PI / 2; for (const q of [-13, 13]) { const l = mesh(new T3.PlaneGeometry(W0 * 2, 0.8), glow(CY, 0.55), X0, -4.8, z + q); l.rotation.x = -PI / 2; } } return { z, b, p: [post(X0 - 34, z, CY, 9), post(X0 + 34, z, CY, 9)] }; });
    const go = mesh(new T3.PlaneGeometry(26, 1), glow(GO, 0.22), X0, -4.5, 0); go.rotation.x = -PI / 2; go.visible = false;
    cur.view = T => { const s = T.ship, home = T.leg >= def.beat.fastLeg; return { x: X0 + (s.x - X0) * 0.6, z: s.z, vx: s.vx * 0.6, vz: s.vz, yaw: home ? PI / 2 : -PI / 2, turn: 1.8, h: 56, back: 52, ahead: 26, ease: 4 }; };
    let pulse = 0, green = false;
    cur.beat = nB => { pulse = 1; const four = nB % 4; A.play(four === 0 ? 'knock' : 'clunk', four === 0 ? 3 : 0); if (green) A.play('gate', four === 0 ? 0.75 : 0.45); };
    cur.tick = (T, dt, t) => {
      pulse *= Math.exp(-5 * dt); const s = T.ship, home = T.leg >= def.beat.fastLeg, ahead = F.rowsAhead(T);
      strips.forEach((u, i) => { u.pulse.value = pulse * (settings.reduce ? 0.3 : 1); u.col.value.setHex(ahead.includes(i) ? 0xff8a4a : 0x7a4a5a).convertSRGBToLinear(); });
      const L = F.laneRocks(T, cur.z.lane); L.forEach((k, i) => { if (i < n) { placeRock(im, i, k.x, 0, k.z, k.r * 1.12 * (1 + pulse * 0.05), t * 0.5 + k.k, k.k * 1.9 + T.beat * 0.5); halos[i].visible = true; halos[i].position.set(k.x, -3, k.z); halos[i].material.opacity = 0.22 + pulse * 0.4; } });
      for (let i = L.length; i < n; i++) { placeRock(im, i, 0, -9999, 0, 0.001, 0, 0); halos[i].visible = false; } im.instanceMatrix.needsUpdate = true;
      const facing = T.tow || T.leg < 2 || T.leg >= 3;
      green = !T.down && facing && ahead.length > 0 && F.goNow(T);
      const atPad = home ? [def.frags[0].z + 14, ...def.pads.map(p => p.z)].some(z => Math.abs(s.z - z) < 20) : zs.some(z => Math.abs(s.z - z) < 30);
      lamps.forEach(l => { const near = Math.abs(l.z - s.z) < 30; for (const p of l.p) p.set(near && ahead.length ? (green ? GO : WARN) : CY, near ? 0.5 + pulse * 0.5 : 0.1); });
      const far = ahead.length ? def.lanes[ahead[ahead.length - 1]].z + (home ? 14 : -14) : 0; go.visible = green && atPad && !!far; if (go.visible) { go.position.set(s.x, -4.5, (s.z + far) / 2); go.scale.y = Math.abs(far - s.z); }
      dots(home ? 2 : T.leg >= 2 ? 1 : 0, 3, home ? 'Bring it home: faster beat' : T.leg >= 2 ? 'Grab the piece' : 'Cross on the beat');
      meter({ label: 'BEAT', v: ((Math.floor(T.beat) % 4) + 1) / 4, text: green ? 'GO' : 'WAIT', col: green ? css(GO) : css(WARN) });
      setPrompt(cur.z.waiting || T.down ? '' : !T.tow && nearFrag(T) ? clampText(T) : ahead.length && atPad ? (green ? 'GO! Straight across' : 'Wait for the green lamps') : home && !ahead.length ? 'Into the ring, then stop' : '');
      $('#prompt').classList.toggle('fl-now', green && atPad);
    };
  }

  /* ---------- HEAVY LIFT ---------- */
  function cueArt(def, T) {
    const build = i => {
      const st = def.stages[i]; wipe(); cur.postMat = null; props(Object.assign({}, def, { goal: { catcher: st.catcher } }));
      const m = st.mid, w = 122, d = 92;
      // The table: a lit deck in space with rails of lamps.
      const felt = mesh(new T3.PlaneGeometry(w * 2, d * 2), shader('felt', () => ({ c: { value: new T3.Vector2() } }), 'uniform vec2 c; void main(){ vec2 p = (vW.xz - c) / 14.0; vec2 g = abs(fract(p) - 0.5); float l = smoothstep(0.47, 0.5, max(g.x, g.y)); vec2 e = abs(vU - 0.5) * 2.0; float rim = smoothstep(0.985, 1.0, max(e.x, e.y)); float v = 1.0 - 0.6 * dot(e, e) * 0.5; gl_FragColor = vec4(mix(vec3(0.018, 0.075, 0.085) * v + vec3(0.05, 0.22, 0.24) * l, vec3(0.37, 0.94, 1.0), rim), 0.93); }', { blending: T3.NormalBlending }), m.x, -9, m.z); felt.rotation.x = -PI / 2; felt.renderOrder = -2; felt.material.uniforms.c.value.set(m.x, m.z);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]]) post(m.x + x * w, m.z + z * d, CY, 8);
      cur.slabs = (st.slabs || []).map(q => { const L = q.x2 - q.x1, g = new T3.Group(); g.position.set((q.x1 + q.x2) / 2, 0, q.z1 - 5); cur.g.add(g); mesh(new T3.BoxGeometry(L + 8, 13, 13), solid(0x5a6068, 0.38, 0.85), 0, -1, 0, g); mesh(new T3.BoxGeometry(L + 8, 1, 0.8), glow(GOLD, 0.8), 0, 5.6, 6.6, g); const face = mesh(new T3.PlaneGeometry(L + 8, 12), glow(GOLD, 0.16), 0, -1, 6.7, g); for (let k = 0; k <= 6; k++) mesh(new T3.BoxGeometry(1, 14, 1.2), solid(0x33383f, 0.5, 0.8), -L / 2 + k * L / 6, -1, 6.4, g); return face; });
      (st.boulders || []).forEach((b, k) => { rocks([{ x: b.x, y: 0, z: b.z, s: b.r * 1.08 }], 29 - k * 4, 1); });
      cur.wells = (st.buoys || []).map(b => { mesh(new T3.SphereGeometry(5, 24, 16), own(new T3.MeshBasicMaterial({ color: lin(VIO), toneMapped: false })), b.x, 0, b.z); spr(VIO, 46, b.x, 0, b.z, 0.8); return [0, 1, 2].map(() => ring(34, 0.6, VIO, 0.5, b.x, -4, b.z)); }).flat();
      cur.ball = ring(9.5, 0.8, GOLD, 0.8, 0, 0.5, 0); cur.pow = ring(17, 1.6, GOLD, 0.5, 0, 0.4, 0);
      debris(scatter(P.rng(8 + i), 60, [m.x - 320, m.z - 300, m.x + 320, m.z + 260], (x, z) => Math.abs(x - m.x) > w + 18 || Math.abs(z - m.z) > d + 18, 2, 18), 13);
      fx.ghost.set(null); cur.last = null;
      if (T.prm.heavyClamp) keys([['← →', 'aim'], ['hold ↑', 'power, let go to shoot'], ['↓', 'cancel'], ['E', 'clamp and tow (Tractor 3)']]); else keys([['← →', 'aim'], ['hold ↑', 'power, let go to shoot'], ['↓', 'cancel']]);
    };
    build(0); cur.stage = build;
    cur.view = T => { const m = T.st.mid, f = T.frags[0], live = T.cue.mode !== 'aim' && !settings.reduce ? 0.28 : 0.06; return { x: m.x + (f.x - m.x) * live, z: m.z + (f.z - m.z) * live + 22, yaw: -PI / 2, h: 172 - (live > 0.1 ? 18 : 0), back: 90, ahead: 0, ease: 2.4, fov: 52, fit: Math.max(1, 1.32 * innerHeight / innerWidth) }; };
    cur.tick = (T, dt, t) => {
      const q = T.cue, f = T.frags[0], s = T.ship, aim = q.mode === 'aim' && !(T.pause > 0);
      if (aim) {
        const p = cur.z.path, r = F.cueRun(T, q.a, q.on ? q.pow : q.last, p), pts = [f.x, f.z]; let L = 0, i = 0;
        // Guide length grows with the Scanner, and after two misses on the same shot.
        const max = (T.missed >= 2 ? 400 : [150, 205, 215][T.stage] * T.prm.guide);
        for (; i + 3 < p.length && L < max; i += 2) { L += hyp(p[i + 2] - p[i], p[i + 3] - p[i + 1]); if (i % 4 === 0) pts.push(p[i], p[i + 1]); }
        fx.aim.set(pts, GOLD, 1.1, { dash: true, fade: !(r.ok && i + 4 >= p.length), bright: 1.3 }); cur.ball.visible = pts.length > 4; cur.ball.position.set(pts[pts.length - 2], 0.5, pts[pts.length - 1]);
        cur.roll = [f.x, f.z];
      } else { fx.aim.set(null); cur.ball.visible = false; if (q.mode === 'roll') { const l = cur.roll; if (hyp(l[l.length - 2] - f.x, l[l.length - 1] - f.z) > 2) l.push(f.x, f.z); } }
      if (cur.last) fx.ghost.set(cur.last, 0xff6b5a, 0.7, { bright: 0.35, dash: true }); else fx.ghost.set(null);
      if (q.mode === 'dash') trail(s.x, s.z, dt, CY); else if (q.mode === 'roll' || q.mode === 'in') trail(f.x, f.z, dt, 0xff9a4a); else { fx.pts.length = 0; fx.trail.set(null); }
      cur.pow.visible = aim; cur.pow.position.set(f.x, 0.4, f.z); const k = 0.75 + (q.on ? q.pow : 0) * 0.9; cur.pow.scale.setScalar(k); cur.pow.material.opacity = q.on ? 0.95 : 0.3; cur.pow.material.color.setHex(q.on && q.pow > 0.98 ? WARN : GOLD).convertSRGBToLinear();
      cur.wells.forEach((w, i) => { const g = 1 - ((t * 0.4 + i / 3) % 1); w.scale.setScalar(0.25 + g); w.material.opacity = 0.7 * (1 - g); });
      cur.slabs.forEach(x => { x.material.opacity += (0.16 - x.material.opacity) * Math.min(1, dt * 3); });
      dots(T.stage, 3, T.st.title); meter(aim || q.on ? { label: 'POWER', v: q.on ? q.pow : 0, mark: q.last, text: q.on ? Math.round(q.pow * 100) + '%' : '' } : null);
      setPrompt(cur.z.waiting || !aim ? '' : q.on ? (isTouch() ? 'Let go to shoot · BRAKE cancels' : 'Let go to shoot · ↓ cancels') : isTouch() ? '◀ ▶ aim · hold THRUST for power' : '← → aim · hold ↑ for power');
    };
  }

  /* ---------- SOLAR FLARE ---------- */
  function flareArt(def, T) {
    props(Object.assign({}, def, { shelters: null, flares: null })); keys(FLYKEYS);
    const f = def.flares, cx = -3000, cz = (f.z0 + f.z1) / 2, N = def.shelters.length, HOLE = 'float hole(vec2 p){ float s = 0.0; for (int i = 0; i < 4; i++) { float dz = p.y - sh[i].y; s = max(s, step(0.0, dz) * smoothstep(' + f.shadow.toFixed(1) + ', ' + (f.shadow - 24).toFixed(1) + ', dz) * smoothstep(sh[i].z * 0.97, sh[i].z * 0.89, abs(p.x - sh[i].x))); } return s; }';
    const uni = () => ({ sh: { value: Array.from({ length: 4 }, () => new T3.Vector3(0, 0, 0.001)) }, fr: { value: new T3.Vector2(-9999, -9999) }, warn: { value: 0 }, t: { value: 0 }, me: { value: -1 } });
    // Sunlit dust below the flight path: rock shadows are cut out of it, so cover is easy to see.
    const floor = shader('floor', uni, 'uniform vec3 sh[4]; uniform vec2 fr; uniform float warn, t;' + HOLE + ' float wave(float z, float f){ float d = f - z; return d > 0.0 ? exp(-d / 34.0) : exp(d / 3.0); } void main(){ vec2 p = vW.xz; float s = hole(p), n = fb(p * 0.02 + vec2(t * 0.02, 0.0)), g = fb(p * 0.11); vec3 lit = mix(vec3(0.30, 0.13, 0.045), vec3(0.62, 0.34, 0.13), n) * (0.55 + 0.6 * g) * (0.75 + warn * 0.7); vec3 dark = vec3(0.012, 0.05, 0.085) + vec3(0.02, 0.16, 0.2) * warn * (0.6 + 0.4 * sin(t * 8.0)); vec3 c = mix(lit, dark, s); float w = max(wave(p.y, fr.x), wave(p.y, fr.y)); c += vec3(2.4, 1.15, 0.35) * w * (1.0 - s); vec2 e = abs(vU - 0.5) * 2.0; float a = smoothstep(1.0, 0.72, e.x) * smoothstep(1.0, 0.7, e.y); gl_FragColor = vec4(c, a * 0.94); }', { blending: T3.NormalBlending, toneMapped: true });
    const curtain = shader('curtain', uni, 'uniform vec3 sh[4]; uniform vec2 fr; uniform float t;' + HOLE + ' void main(){ float y = vU.y, n = fb(vec2(vW.x * 0.05, y * 2.6 - t * 1.6)); float k = pow(1.0 - y, 1.3) * smoothstep(0.18, 0.85, n + (1.0 - y) * 0.45); float s = hole(vW.xz); vec2 e = abs(vU - 0.5) * 2.0; gl_FragColor = vec4(mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.86, 0.5), k) * k * 1.7 * (1.0 - s) * smoothstep(1.0, 0.8, e.x), 1.0); }');
    const fl = mesh(new T3.PlaneGeometry(1150, f.z1 - f.z0 + 160), floor, cx, -8, cz); fl.rotation.x = -PI / 2; fl.renderOrder = -2;
    const walls = [0, 1].map(() => { const m = mesh(new T3.PlaneGeometry(1150, 58), curtain, cx, 20, 0); m.visible = false; m.renderOrder = 4; return m; });
    // The Sun, huge and low beyond the rocks.
    const sunM = shader('sun', () => ({ t: { value: 0 }, warn: { value: 0 } }), 'uniform float t, warn; void main(){ vec2 q = (vU - 0.5) * 2.0; float r = length(q); if (r > 1.0) discard; float mu = sqrt(1.0 - r * r); vec2 p = q / (0.5 + mu * 0.6) * 4.5; float n = fb(p + fb(p * 1.4 + t * 0.08) * 1.4 + t * 0.03), sp = smoothstep(0.27, 0.16, fb(q * 3.1 + 7.3)); vec3 c = mix(vec3(1.0, 0.30, 0.05), vec3(1.0, 0.80, 0.36), smoothstep(0.25, 0.75, n)) * (0.45 + 0.75 * mu); c *= 1.0 - sp * 0.75; gl_FragColor = vec4(c * (1.15 + warn * 1.1), smoothstep(1.0, 0.985, r)); }', { blending: T3.NormalBlending });
    const sun = mesh(new T3.PlaneGeometry(760, 760), sunM, cx, 40, f.z0 - 900), corona = spr(0xff8a3a, 1500, cx, 40, f.z0 - 905, 0.55), flash = spr(0xffe0a0, 620, cx, 120, f.z0 - 860, 0);
    const arcs = [0, 1, 2].map(i => { const a = mesh(new T3.TorusGeometry(56 + i * 26, 5 - i, 8, 40, PI), glow(0xff7a30, 0.5), cx, 0, f.z0 - 880); return a; });
    // Shelter rocks, with a lit edge on the Sun's side.
    const im = new T3.InstancedMesh(K.rockGeometry(25, 1), K.fragMat('rock'), N); im.frustumCulled = false; im.instanceMatrix.setUsage(T3.DynamicDrawUsage); cur.g.add(im);
    const rims = T.shel.map(s => spr(0xff9a4a, s.r * 2.6, s.x, 4, s.z - s.r * 0.8, 0.45)), marks = T.shel.map(s => { const m = ring(9, 0.8, GO, 0.8, s.x, -1, s.z + 48); return m; });
    debris(scatter(P.rng(17), 90, [cx - 560, f.z0 - 40, cx + 560, f.z1 + 60], (x, z, s) => Math.abs(z - 3610) > 70 + s, 1.5, 13), 9);
    const mU = [floor.uniforms, curtain.uniforms]; let heat = 0;
    cur.view = T => ({ x: T.ship.x + 4, z: T.ship.z - 2, vx: T.ship.vx, vz: T.ship.vz, yaw: -0.62, h: 62, back: 74, ahead: 12, ease: 3.6, ly: 6 });
    cur.flash = () => { cur.fl = 1; };
    cur.tick = (T, dt, t) => {
      const st = F.flareState(T), s = T.ship, w = T.leg < 1 ? 0 : st.phase === 'warn' ? 0.35 + 0.65 * st.k : st.phase === 'burn' ? 1 : 0, hid = F.shadowAt(T, s.x, s.z);
      heat += (w - heat) * Math.min(1, dt * 3); cur.fl = Math.max(0, (cur.fl || 0) - dt * 1.4);
      for (const u of mU) { T.shel.forEach((k, i) => u.sh.value[i].set(k.x, k.z, k.r)); u.fr.value.set(st.fronts[0] === undefined ? -9999 : st.fronts[0], st.fronts[1] === undefined ? -9999 : st.fronts[1]); u.t.value = t; u.warn.value = heat; }
      walls.forEach((m, i) => { m.visible = st.fronts[i] !== undefined; if (m.visible) m.position.z = st.fronts[i]; });
      sunM.uniforms.t.value = t; sunM.uniforms.warn.value = heat * (settings.reduce ? 0.3 : 1); const sx = cx + (s.x - cx) * 0.9 + 560; for (const o of [sun, corona, flash]) o.position.x = sx; corona.material.opacity = 0.5 + heat * 0.3; flash.material.opacity = settings.reduce ? 0 : cur.fl * 0.8;
      arcs.forEach((a, i) => { a.position.x = sx - 120 + i * 90; a.position.y = -60 + heat * (90 + i * 30); a.rotation.z = Math.sin(t * 0.3 + i) * 0.2; a.material.opacity = heat * 0.7; });
      T.shel.forEach((k, i) => { placeRock(im, i, k.x, 0, k.z, k.r * 1.06, 0.3 + i, i * 2 + (k.move ? t * 0.08 : 0)); rims[i].position.set(k.x, 4, k.z - k.r * 0.8); rims[i].material.opacity = 0.3 + heat * 0.6; const m = marks[i], next = i === Math.max(0, T.leg - 1) || (st.phase !== 'calm' && i === T.leg - 2); m.visible = !!T.tow && next && T.leg - 1 <= N; m.position.set(k.x, -1, k.z + 48); m.material.color.setHex(hid === i ? GO : GOLD).convertSRGBToLinear(); m.scale.setScalar(1 + Math.sin(t * 5) * 0.08); }); im.instanceMatrix.needsUpdate = true;
      const all = N + 2; dots(Math.min(T.leg, all - 1), all, !T.tow ? 'Clamp the piece' : T.leg >= f.doubleLeg ? 'Double waves!' : T.leg === 3 ? 'This shadow drifts' : T.leg > N ? 'Last dash' : 'Hop to the next shadow');
      const calm = st.phase === 'calm'; if (T.leg >= 1) meter({ label: st.phase === 'burn' ? 'WAVE' : 'NEXT WAVE', v: st.phase === 'burn' ? 1 - st.k : st.left / (f.calm + f.warn), text: st.phase === 'burn' ? 'STAY HIDDEN' : st.left.toFixed(0) + 's', col: st.phase === 'burn' ? css(WARN) : calm ? css(GO) : css(GOLD) }); else meter(null);
      const danger = T.leg >= 1 && !calm && !T.down;
      setWarn(danger && hid < 0 ? (st.phase === 'burn' ? 'WAVE COMING: GET BEHIND A ROCK' : 'GET INTO A SHADOW') : '');
      setPrompt(cur.z.waiting || T.down ? '' : !T.tow ? (nearFrag(T) ? clampText(T) : '') : danger && hid >= 0 ? (st.n > 1 ? 'Safe here. Two waves: wait for both' : 'Safe here. Stay put') : calm && st.left > 7 && hid >= 0 ? 'Clear! Go to the next shadow' : inCatcher(T) ? 'Stop inside the ring' : '');
      $('#prompt').classList.toggle('fl-now', danger && hid >= 0);
    };
  }

  /* ---------- every frame ---------- */
  function nearFrag(T) { const s = T.ship; return T.frags.find(f => !f.delivered && hyp(f.x - s.x, f.z - s.z) < f.r + 13); }
  function clampText(T) { const f = nearFrag(T), s = T.ship; return f && hyp(f.vx - s.vx, f.vz - s.vz) > T.prm.clampV ? 'Too fast to clamp: brake' : isTouch() ? 'Tap E to clamp' : 'Press E to clamp'; }
  function inCatcher(T) { const c = T.def.goal.catcher, f = T.tow && T.tow.frag; return f && c && hyp(f.x - c.x, f.z - c.z) < c.r + 14; }
  function drawFlight(T, dt) {
    const z = G.pz, s = T.ship, def = T.def, v = z.waiting && cur.intro ? cur.intro(T) : cur.view(T);
    cam(v, dt);
    S.ship({ x: s.x, z: s.z, h: s.h, vx: T.down > 0 ? 0 : s.vx, vz: T.down > 0 ? 0 : s.vz, thrust: s.thrustOut, retro: s.retroOut, steer: T.down > 0 || z.waiting ? 0 : G.input.steer, boost: s.boostT > 0 ? s.boostTier : 0, bump: s.bumpT > 0 ? 1 : 0, towing: !!T.tow, clamp: T.tow ? 1 : 0, scale: def.sling ? 1.6 : 1.8 }, dt);
    S.flightUpdate({ frags: T.frags.map((f, i) => def.sling && i > T.stage ? { x: f.rx || f.x, z: f.rz || f.z } : f), rocks: T.rocks, ship: s }, dt);
    if (T.tow && !T.tow.sling) S.setTether(s.x, s.z, T.tow.frag.x, T.tow.frag.z); else S.setTether(null);
    const t = K.clock(); if (mats.beam) mats.beam.uniforms.t.value = t;
    cur.tick(T, dt, t);
    if (def.sling || def.cue && T.cue.mode !== 'tow') { fx.arrow.visible = false; S.setPrediction(null); }
    else {
      // Coast line, engine trail, and an arrow by the tug that always points where to go.
      if (T.down > 0 || z.waiting) S.setPrediction(null); else { P.predict(s, T.phys, T.prm, def.gates ? 1.2 : T.prm.predict * 0.7, z.pred); S.setPrediction(z.pred, s.boostT > 0 ? TIER[s.boostTier] : undefined); }
      if (T.down <= 0 && !z.waiting && (s.thrustOut > 0.1 || s.boostT > 0 || s.speed > 50)) trail(s.x - Math.cos(s.h) * 5, s.z - Math.sin(s.h) * 5, dt, s.boostT > 0 ? TIER[s.boostTier] : 0x3a9fd0); else if (fx.pts.length) { fx.pts.length = Math.max(0, fx.pts.length - 4); fx.trail.set(fx.pts, 0x3a9fd0, 1.6, { fade: true, taper: true }); }
      const o = objectivePoint(T); fx.arrow.visible = !!o && !(T.down > 0);
      if (o) { const d = hyp(o.x - s.x, o.z - s.z), a = Math.atan2(o.z - s.z, o.x - s.x), r = 15 + Math.sin(t * 6) * 1; fx.arrow.visible = fx.arrow.visible && d > 24; fx.arrow.position.set(s.x + Math.cos(a) * r, 2, s.z + Math.sin(a) * r); fx.arrow.rotation.y = -a; fx.arrow.material.color.setHex(o.c || GO).convertSRGBToLinear(); }
    }
    A.engineSet(T.down > 0 ? 0 : s.thrustOut + s.retroOut * 0.5, def.sling ? 0 : s.speed, s.boostT > 0); A.skim(T.down > 0 ? 0 : s.charge || 0);
    if (z.waiting) meter(null);
    updateFlightLabels(T);
  }
  function stepFlight(dt) {
    const z = G.pz, T = z.T, def = z.def;
    if (!cur || cur.z !== z) return;
    readInput();
    if (!z.starred && !def.school) { z.starred = true; stars(def, def.sling ? 'in 4 throws or fewer' : def.cue ? 'in 4 shots or fewer' : def.lanes || def.flares ? 'with no hits' : def.stars ? `under ${def.stars.time[0]} s` : ''); }
    if (z.waiting) {
      // Hold still until you touch a control (or the briefing ends).
      if (def.cue && G.brief) put($('#dialogue .next'), 'textContent', isTouch() ? '◀ ▶ aim · hold THRUST for power' : '← → aim · hold ↑ for power, let go to shoot');
      if (G.input.thrust || G.input.retro || G.input.steer || G.act) { z.waiting = false; G.act = false; setPrompt(''); endBriefing(true); if (def.stages) title('Shot 1 of 3'.replace('Shot', def.sling ? 'Throw' : 'Shot'), def.stages[0].title); }
      else { G.act = false; drawFlight(T, dt); setPrompt(G.brief ? '' : def.cue ? (isTouch() ? 'Tap ◀ or ▶ to start' : 'Press ← or → to start') : startText(def)); return; }
    }
    let act = G.act; G.act = false;
    z.acc = (z.acc || 0) + dt;
    let n = 0;
    while (z.acc >= P.DT && n < 30 && !T.won) { z.acc -= P.DT; n++; T.ev.length = 0; F.step(T, G.input, P.DT, act); act = false; for (const e of T.ev) flightEvent(e); }
    z.t = T.t; z.fails = z.fails0 + T.retries;
    if (z.par !== undefined) z.moves = T.tries !== undefined ? T.tries : T.hits;
    if (z.school) {
      const sc = z.school, s = T.ship, brake = G.input.retro || (G.input.thrust && (s.vx * Math.cos(s.h) + s.vz * Math.sin(s.h)) < -1);
      if (G.input.thrust) sc.thrust += dt; if (G.input.steer && sc.thrust >= 0.4) sc.turn += dt;
      if (sc.turn >= 0.4 && !G.input.thrust && !G.input.retro && s.speed > 4) sc.coast += dt;
      if (brake && sc.coast >= 0.8) sc.brake += dt;
      if (T.tow) sc.clamp = 1;
      renderSchool();
    }
    if (T.won) { drawFlight(T, dt); finish(def.sling || def.cue ? T.tries === 3 : def.goldTime ? !T.hits && T.t < def.goldTime : !!T.gold); return; }
    drawFlight(T, dt);
    // HUD
    $('#hud').classList.toggle('fl-go', T.t > 7);   // flying now: shrink the goal panel
    const s = T.ship; put($('#spd'), 'textContent', (s.speed * 0.1).toFixed(1));
    if (T.hull0 && z.hullWas !== T.hull) { z.hullWas = T.hull; $('#hullpips').innerHTML = Array.from({ length: T.hull0 }, (_, i) => `<i class="${i < T.hull ? '' : 'off'}"></i>`).join(''); }
    const bits = [`Time <b>${fmt(T.t)}</b>`];
    if (def.stages) bits.push(`${def.sling ? 'Throws' : 'Shots'} <b>${T.tries}</b>`);
    else if (T.hull0) bits.push(`Hits <b>${T.hits}</b>`); else if (T.retries) bits.push(`Tries <b>${T.retries + 1}</b>`);
    if (def.type === 'scan') bits.push(`Scanned <b>${T.rocks.filter(r => r.scanned).length}/3</b>`);
    put($('#obj-stats'), 'innerHTML', bits.join('<span> · </span>'));
  }
  function flightEvent(e) {
    const z = G.pz, T = z.T, s = T.ship, sp = fx.sparks;
    switch (e.type) {
      case 'clamp': A.play('clamp'); callout('CLAMPED', css(CY)); sp.burst(s.x, s.z, CY, 24, 26); break;
      case 'tooFast': A.play('blocked'); toast('Too fast to clamp. Brake first.', 'warn'); break;
      case 'tooHeavy': A.play('blocked'); toast('Too heavy for your clamp (Tractor 3 could). Shoot it instead.', 'warn'); break;
      case 'release': A.play('tow'); if (T.def.sling) { S.shake(0.8); sp.burst(T.fly.x, T.fly.z, GOLD, 26, 40, { vx: T.fly.vx * 0.4, vz: T.fly.vz * 0.4 }); } break;
      case 'deliver': A.play('saved'); callout(T.def.stages ? ['CAUGHT!', 'WHAT A SHOT!', 'PERFECT!'][T.stage] : 'LOCKED IN!', css(GO)); { const c = T.def.stages ? F.catcherAt(T) : T.def.goal.catcher; sp.burst(c.x, c.z, GO, 70, 60, { life: 1.4 }); sp.burst(c.x, c.z, GOLD, 40, 34, { life: 1.6 }); } S.shake(1); cur.last = null; if (z.school) z.school.deliver = 1; break;
      case 'stage': cur.stage(e.i); title(`${T.def.sling ? 'Throw' : 'Shot'} ${e.i + 1} of 3`, T.def.stages[e.i].title); A.play('whoosh'); if (T.def.cue) cur.yaw = null; break;
      case 'miss': A.play('misfit'); why(e.why, e.why === 'missed' && T.def.sling ? (e.near < 25 ? 'So close! Let go a tiny bit sooner or later.' : 'Wait for the line to touch the catcher and turn gold.') : e.why === 'missed' ? 'Look at where the dotted line ends, then turn a little.' : ''); setTimeout(() => { if (G.pz === z) why(null); }, 2200); if (T.def.cue) cur.last = (cur.roll || []).slice(); if (T.missed === 2 && T.def.cue) toast('Longer aim line switched on.'); if (T.missed === 2 || T.missed === 4) showHint(); break;
      case 'charge': A.play('tow'); break;
      case 'cancel': A.play('ui'); break;
      case 'dash': A.play('boost'); S.shake(0.6 + e.pow); break;
      case 'bump': case 'rock': A.play('bump'); S.shake(0.8); sp.burst(s.x, s.z, 0xffb060, 14, 26); break;
      case 'knock': A.play('knock', 2); A.play('bump'); S.shake(2); sp.burst((s.x + T.frags[0].x) / 2, (s.z + T.frags[0].z) / 2, 0xffb060, 46, 60); break;
      case 'bank': A.play('knock', 4); A.play('spark', 2); S.shake(1.2); sp.burst(T.frags[0].x, T.frags[0].z - 6, GOLD, 40, 46); if (e.what === 'bank') { callout('BANK!', css(GOLD)); cur.slabs.forEach(x => { x.material.opacity = 0.9; }); } break;
      case 'hit': A.play('warn'); A.play('bump'); S.shake(2); callout(e.why === 'flare' ? 'RADIATION!' : 'BUMPED!', css(WARN)); sp.burst(s.x, s.z, e.why === 'flare' ? 0xffa040 : 0xffb060, 40, 44); break;
      case 'safe': A.play('gate', 0.9); callout('SAFE!', css(GO)); break;
      case 'near': A.play('spark', 1); sp.burst((s.x + e.x) / 2, (s.z + e.z) / 2, CY, 16, 30); callout('CLOSE ONE!', css(CY)); break;
      case 'beat': cur.beat(e.n); break;
      case 'flare': if (e.phase === 'warn') { A.play('mayday'); callout(e.n > 1 ? 'DOUBLE FLARE!' : 'FLARE!', css(GOLD)); if (cur.flash) cur.flash(); } else if (e.phase === 'burn') A.play('whoosh'); else if (e.phase === 'calm') { A.play('land', 2); callout('ALL CLEAR', css(GO)); } break;
      case 'slingshot': callout(`${TIERN[e.tier]} SLINGSHOT!`, css(TIER[e.tier])); A.play('sling' + e.tier); S.shake(1.6); sp.burst(s.x, s.z, TIER[e.tier], 60, 50); break;
      case 'gate': A.play('finish'); callout(e.i ? 'GO GET IT!' : `GATE OPEN · ${(e.v * 0.1).toFixed(1)} km/s`, css(GO)); sp.burst(s.x, s.z, GO, 60, 70, { vx: s.vx * 0.5, vz: s.vz * 0.5 }); S.shake(1); break;
      case 'slow': A.play('fence'); break;
      case 'checkpoint': if (!T.tow || e.leg > (T.def.lanes ? 3 : 1)) { A.play('xp'); callout('CHECKPOINT', css(CY)); } break;
      case 'retry': A.play('lose'); setPrompt(''); setWarn(''); why(e.why, e.why === 'slow' ? `You hit it at ${(s.speed * 0.1).toFixed(1)} km/s. ${WHY.slow[1]}` : ''); break;
      case 'respawn': why(null); S.clearTrail(); fx.pts.length = 0; cur.yaw = null; S.snapCamera(); A.play('streak'); if (T.retries === 1 || T.retries === 3) showHint(); break;
      case 'scan': {
        A.play('gate'); const r = T.rocks.find(x => x.id === e.id), k = T.rocks.indexOf(r);
        const extra = X.save.stats.scanner >= 2 ? `<em>Scanner 2: ${esc(r.extra)}</em>` : '';
        const el = document.createElement('div'); el.className = 'clue'; el.dataset.id = r.id; el.innerHTML = `<b>Rock ${'ABC'[k]}</b>${esc(r.clue)}${extra}`;
        $('#clues').appendChild(el); callout('SCANNED', '#7dffb2'); break;
      }
      case 'wrong': { A.play('lose'); const el = $(`#clues .clue[data-id="${e.id}"]`); if (el) el.classList.add('wrong'); toast('That one isn’t from Earth.', 'warn'); break; }
      case 'correct': A.play('saved'); callout('THAT’S EARTH!', '#7dffb2'); break;
    }
  }
  /* Where should the player go next? */
  function objectivePoint(T) {
    const s = T.ship, def = T.def, g = def.goal || {};
    if (def.type === 'scan') { const r = T.rocks.find(r => !r.scanned); return r ? { x: r.x, z: r.z } : null; }
    if (def.sling || def.cue) return T.tow && def.cue ? T.st.catcher : null;
    if (def.gates) {
      const gt = def.gates[T.leg]; if (!gt) return { x: T.frags[0].x, z: T.frags[0].z, c: GOLD };
      if (T.slings > T.cp.slings || s.chargeTier) return gt;
      const b = T.bodies[T.leg]; if (s.charge > 0) return null;
      // Aim for the inside of the ring, on the side that swings you the right way.
      const d = hyp(b.x - s.x, b.z - s.z), a = Math.atan2(b.z - s.z, b.x - s.x) + (T.leg ? 1 : -1) * Math.asin(Math.min(1, (b.R + b.band * 0.5) / d)); return { x: s.x + Math.cos(a) * d, z: s.z + Math.sin(a) * d, c: CY };
    }
    if (!T.tow) { const f = T.frags.find(f => !f.delivered); return f ? { x: f.x, z: f.z, c: GOLD } : null; }
    if (def.flares) { const i = T.leg - 1; if (i < T.shel.length) return { x: T.shel[i].x, z: T.shel[i].z + 48 }; }
    return g.catcher;
  }
  function label(key, x, z, text, cls) {
    let el = G.labels[key];
    if (!el) { el = document.createElement('div'); el.className = 'lbl'; $('#labels').appendChild(el); G.labels[key] = el; }
    const p = S.project(x, 8, z);
    el.style.display = p.on && p.front ? '' : 'none'; el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    if (el._t !== text) { el._t = text; el.textContent = text; } const c = 'lbl ' + (cls || ''); if (el.className !== c) el.className = c;
  }
  const unlabel = key => { if (G.labels[key]) G.labels[key].style.display = 'none'; };
  function updateFlightLabels(T) {
    const def = T.def, g = def.goal || {}, s = T.ship;
    if (!def.sling && !def.cue) T.frags.forEach((f, i) => { if (!f.delivered && T.tow === null && hyp(f.x - s.x, f.z - s.z) > 16) label('f' + i, f.x, f.z, NAMES[f.kind] || 'Piece'); else unlabel('f' + i); });
    T.rocks.forEach((r, i) => label('r' + i, r.x, r.z, `Rock ${'ABC'[i]}${r.wrong ? ' ✗' : r.scanned ? ' ✓' : ''}`, r.scanned ? 'go' : ''));
    if (def.gates) def.gates.forEach((q, i) => { if (i === T.leg) label('g' + i, q.x, q.z, `Speed gate ${(q.need * 0.1).toFixed(1)}`, s.speed >= q.need ? 'go' : 'gold'); else unlabel('g' + i); });
    const c = def.sling ? F.catcherAt(T) : def.cue ? T.st.catcher : g.catcher; if (c && (!def.lanes || T.tow)) label('c', c.x, c.z, 'Loom catcher', 'gold');
    // Arrow to the objective when it's off screen.
    const o = objectivePoint(T), ar = $('#arrow'), panel = $('#hud-obj');
    if (!o) { ar.classList.add('hidden'); panel.classList.remove('see-through'); return; }
    const p = S.project(o.x, 0, o.z);
    // Never hide the thing you're flying to behind the goal panel.
    const pr = panel.getBoundingClientRect(); panel.classList.toggle('see-through', !G.pz.waiting && p.on && p.front && p.x > pr.left - 10 && p.x < pr.right + 8 && p.y > pr.top - 10 && p.y < pr.bottom + 10);
    if (p.on && p.front || fx.arrow.visible || T.down > 0) { ar.classList.add('hidden'); return; }
    const W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2;
    let dx = p.x - cx, dy = p.y - cy; if (!p.front) { dx = -dx; dy = -dy; }
    const a = Math.atan2(dy, dx), r = Math.min(W, H) * 0.42;
    ar.classList.remove('hidden'); ar.style.left = (cx + Math.cos(a) * r) + 'px'; ar.style.top = (cy + Math.sin(a) * r) + 'px'; ar.style.transform = `rotate(${a}rad)`;
    ar.querySelector('span').textContent = Math.round(hyp(o.x - s.x, o.z - s.z)) + 'm';
  }

  /* ================= BEACON (Bend It) =================
   * z.def is always the current stage, so main.js reads the right pads. */
  // One framing per stage, chosen so the launcher, pads, chips and catcher all clear the goal panel.
  const VIEW = [{ x: 1480, z: -760, yaw: -0.67, h: 290 }, { x: 1520, z: -620, yaw: -1.67, h: 290 }], TALL = [{ x: 1580, z: -740, yaw: -2.3, h: 500 }, { x: 1600, z: -640, yaw: 2.5, h: 500 }];
  const view = () => { const z = G.pz, b = z.base, tall = innerHeight > innerWidth; if (!b.view) return (tall ? TALL : VIEW)[z.stage];
    const v = tall ? b.tall : b.view, c = F.beaconStage(b, z.stage).catcher; return tall ? v : Object.assign({}, v, { z: v.z + (c.z > 0 ? 62 : -8), h: v.h + 30 }); };   // keep the catcher clear of the buttons
  const earthly = z => z.base.bodies[0] === 'earth';
  function startBeacon(def) {
    const z = G.pz;
    z.base = def; z.stage = 0; z.launches = 0; z.par = def.par || 3; z.unit = 'launches'; z.moves = 0; z.fails0 = z.fails; z.misses = 0;
    begin(z);
    $('#board-bar').classList.remove('hidden'); $('#b-launch').classList.remove('hidden'); $('#b-undo').classList.add('hidden');
    A.stopMusic(); A.startMusic('calm');
    beaconStage(0);
  }
  function beaconStage(i) {
    const z = G.pz, d = z.def = F.beaconStage(z.base, i), R = P.rng(40 + i);
    z.stage = i; z.on = d.pads.map(() => false); z.flying = null; z.cur = 0; z.ghost = null; z.pause = 0;
    wipe(); cur.postMat = null; $('#labels').innerHTML = ''; G.labels = {};
    props(d); S.clearTrail(); S.ship({ visible: false }, 0.016);
    const big = d.big || 1;   // round Earth everything is further away, so it's drawn larger
    // Loose chips of crust, each in its own ring, and a few rocks for depth.
    cur.chips = d.chips.map((c, k) => { const g = new T3.Group(); g.position.set(c.x, 0, c.z); cur.g.add(g); const m = mesh(new T3.OctahedronGeometry(4.2 * big, 0), solid(GOLD, 0.35, 0.4, 0x8a5a10), 0, 3, 0, g); spr(GOLD, 30 * big, 0, 3, 0, 0.7, g); const r = ring(d.chipR, 0.9 * big, GOLD, 0.8, 0, 0.2, 0); g.add(r); return { g, m, r, got: false }; });
    cur.halo = d.pads.map(p => ring(10.5 * big, big, VIO, 0.7, p.x, 0.5, p.z));
    cur.sel = ring(12 * big, 0.8 * big, 0xffffff, 0.8, 0, 0.6, 0); cur.sel.visible = false;
    cur.wells = d.pads.map(p => [0, 1].map(() => { const r = ring(62 * big, 0.7 * big, VIO, 0.4, p.x, -2, p.z); r.visible = false; return r; }));
    if (earthly(z)) { coreStage(d); debris(scatter(R, 90, [-620, -460, 620, 430], (x, z, s) => hyp(x, z) > 235 && d.pads.concat(d.chips, [d.catcher, d.launch]).every(q => hyp(q.x - x, q.z - z) > 60 + s), 2, 12), 31 + i * 4); }
    else debris(scatter(R, 80, [1200, -1000, 1880, -420], (x, z, s) => hyp(x - 1500, z + 700) > 84 && d.pads.concat(d.chips, [d.catcher, d.launch]).every(q => hyp(q.x - x, q.z - z) > 30 + s), 1.4, 11), 9 + i * 4);
    keys([['Click', 'a pad'], ['1-' + d.pads.length, 'pads'], ['Enter', 'launch'], ['H', 'hint']]);
    if (i) { title(`Stage ${i + 1} of ${z.base.stages.length}`, d.title); toast(d.say || 'Now you have two beacons, and two chips to pick up.'); A.play('whoosh'); }
    beaconPreview();
  }
  /* Round Earth: a red-hot shard in the launcher, and bigger pads and beacons. */
  function coreStage(d) {
    const g = cur.old[cur.old.length - 1];   // the piece waiting in the launcher (see S.flightSet)
    if (g) { const hot = K.fragMat('core'); g.traverse(o => { if (o.isMesh) o.material = hot; }); g.scale.multiplyScalar(1.9); spr(0xff7a2a, 70, 0, 0, 0, 0.8, g); }
    cur.old.forEach(o => { if (o !== g && d.pads.some(p => p.x === o.position.x && p.z === o.position.z)) o.scale.setScalar(d.big); });
  }
  const padsOn = z => z.on.map((v, i) => v ? i : -1).filter(i => i >= 0);
  function beaconPreview() {
    const z = G.pz; if (!cur || cur.z !== z) return;
    const d = z.def, pads = padsOn(z), r = F.beaconRun(d, Wd, pads, 1 / 30);
    // Stage 1 shows the whole path. In stage 2 a better Scanner sees further ahead.
    const secs = z.stage ? [9, 13, 99][X.save.stats.scanner - 1] : 99;
    z.pv = r; z.whole = secs * 30 * 2 >= r.path.length; z.preview = []; const n = Math.min(r.path.length, Math.floor(secs * 30) * 2); for (let i = 0; i < n; i += 4) z.preview.push(r.path[i], r.path[i + 1]);
    z.sees = r.got.map(t => t >= 0 && t <= secs);
    $('#obj-stats').innerHTML = `Beacons <b>${pads.length}/${d.maxBeacons}</b><span> · </span>Chips <b>${z.sees.filter(Boolean).length}/${d.chips.length}</b><span> · </span>Launches <b>${z.launches}</b>`;
  }
  function toggleBeacon(i) {
    const z = G.pz; if (!z.pads0 && i >= z.def.pads.length) return; if (z.flying || z.pause > 0) return;
    z.cur = i; why(null);
    if (!z.on[i] && padsOn(z).length >= z.def.maxBeacons) {
      if (z.def.maxBeacons === 1) z.on = z.on.map(() => false);   // one beacon: just move it
      else { A.play('blocked'); toast(`Only ${z.def.maxBeacons} beacons. Click a lit pad to take one back.`); return; }
    }
    z.on[i] = !z.on[i]; A.play(z.on[i] ? 'cell' : 'ui'); if (z.on[i]) fx.sparks.burst(z.def.pads[i].x, z.def.pads[i].z, VIO, 30, 36); beaconPreview();
  }
  function launchBeacon() {
    const z = G.pz; if (z.flying || z.pause > 0) return;
    z.flying = { r: F.beaconRun(z.def, Wd, padsOn(z), 1 / 60), t: 0, k: 0 };
    { const f = z.flying, p = f.r.path; f.n = p.length / 2 - 1; if (!f.r.ok) for (let k = 0; k < f.n; k++) if (earthly(z) ? Math.abs(p[k * 2]) > 520 || Math.abs(p[k * 2 + 1]) > 400 : p[k * 2] > 1840 || p[k * 2] < 1230 || p[k * 2 + 1] > -480 || p[k * 2 + 1] < -960) { f.n = k; break; } }   // a miss ends at the edge of the board
    why(null); z.launches++; z.moves = z.launches; A.play('boost'); S.shake(1); fx.pts.length = 0;
    cur.chips.forEach(c => { c.got = false; }); endBriefing(); beaconPreview(); $('#b-launch').classList.add('hidden');
  }
  function stepBeacon(dt) {
    const z = G.pz; if (!cur || cur.z !== z) return;
    X.readPadBoard(); if (G.paused) return;
    const d = z.def, t = K.clock();
    if (!z.starred) { z.starred = true; stars(z.base, `in ${z.base.par || 3} launches or fewer`); }
    if (mats.beam) mats.beam.uniforms.t.value = t;
    let pos = null, fl = z.flying;
    if (fl) {
      fl.t += dt * (earthly(z) ? 3.2 : 2.3); const p = fl.r.path, N = fl.n, k = Math.min(N, Math.floor(fl.t * 60)); pos = { x: p[k * 2], z: p[k * 2 + 1] };
      fl.r.got.forEach((g, i) => { if (g >= 0 && g * 60 <= k && !cur.chips[i].got) { cur.chips[i].got = true; A.play('spark', i + 1); callout('CHIP!', css(GOLD)); fx.sparks.burst(d.chips[i].x, d.chips[i].z, GOLD, 40, 40); } });
      trail(pos.x, pos.z, dt * 2, GOLD);
      if (k >= N) {
        const r = fl.r, all = []; for (let i = 0; i <= N * 2; i += 10) all.push(p[i], p[i + 1]); z.flying = null; fx.pts.length = 0; fx.trail.set(null); $('#b-launch').classList.remove('hidden');
        if (r.ok) { A.play('saved'); callout('CAUGHT!', css(GO)); fx.sparks.burst(d.catcher.x, d.catcher.z, GO, 80, 60, { life: 1.4 }); z.pause = 1.3; z.hold = pos; $('#b-launch').classList.add('hidden'); }
        else {
          z.ghost = all; z.misses++; z.fails = z.fails0 + z.misses; A.play('misfit'); cur.chips.forEach(c => { c.got = false; });
          why('missed', r.hit === 'chips' ? 'It reached the catcher, but missed a chip on the way.' : r.hit === 'moon' ? 'It hit the Moon. Bend the path away from it.' : r.hit === 'earth' ? 'It came too close and hit Earth. Bend the path wider.' : r.hit === 'space' ? 'It sailed past the catcher. The faint red line shows where it went.' : 'It hit a beacon. Try another pad.'); $('#fl-why b').textContent = r.hit === 'moon' ? 'It hit the Moon' : r.hit === 'earth' ? 'It hit Earth' : 'Not quite'; setTimeout(() => { if (G.pz === z) why(null); }, 3000);
          if (z.hintIdx < z.misses) showHint();
        }
      }
    } else if (z.pause > 0) {
      pos = z.hold; z.pause -= dt;
      if (z.pause <= 0) { $('#b-launch').classList.remove('hidden'); if (z.stage + 1 < z.base.stages.length) { beaconStage(z.stage + 1); return; } finish(z.launches === z.base.stages.length); return; }
    }
    const win = !fl && z.whole && z.pv.ok, busy = !!fl || z.pause > 0;
    if (busy) fx.aim.set(null); else fx.aim.set(z.preview, win ? GOLD : VIO, (win ? 1.8 : 1.3) * (d.big || 1), { fade: !z.whole, bright: win ? 1.5 : 1.15 });
    fx.ghost.set(!busy && z.ghost, 0xff6b5a, 0.7 * (d.big || 1), { bright: 0.35, dash: true });
    cur.chips.forEach((c, i) => { const on = c.got || !busy && z.sees[i]; c.m.visible = !c.got; c.m.rotation.y = t * 1.5 + i; c.m.position.y = 3 + Math.sin(t * 2 + i); c.r.material.color.setHex(on ? GO : GOLD).convertSRGBToLinear(); c.r.scale.setScalar(on ? 1.12 : 1 + Math.sin(t * 4 + i) * 0.05); });
    cur.wells.forEach((w, i) => w.forEach((r, k) => { r.visible = z.on[i]; const g = 1 - ((t * 0.5 + k / 2) % 1); r.scale.setScalar(0.15 + g * 0.85); r.material.opacity = 0.75 * (1 - g); }));
    cur.halo.forEach((h, i) => { h.visible = !busy; h.material.opacity = z.on[i] ? 1 : 0.4 + 0.3 * Math.sin(t * 3 + i); });
    $('#hud').classList.toggle('fl-go', !G.brief || z.launches > 0 || z.on.some(Boolean));
    const p = d.pads[z.cur]; cur.sel.visible = !!z.kb && !busy; if (p) cur.sel.position.set(p.x, 0.6, p.z);
    // The board stays framed; during a launch the camera leans in after the piece.
    const mid = view(), q = pos && !settings.reduce ? 0.34 : 0; cam({ x: mid.x + ((pos || mid).x - mid.x) * q, z: mid.z + ((pos || mid).z - mid.z) * q, yaw: mid.yaw, h: mid.h * (1 - q * 0.8), back: mid.h * 0.6 * (1 - q * 0.7), ahead: 0, ease: 2.2, fov: 54, fit: innerHeight > innerWidth ? 1 : Math.max(1, 1.72 * innerHeight / innerWidth) }, dt);
    S.flightUpdate({ beacons: z.on, launched: pos || { x: d.launch.x, z: d.launch.z } }, dt);
    dots(z.stage, z.base.stages.length, d.title);
    setPrompt(busy || G.brief ? '' : win ? (isTouch() ? 'That’s it! Tap Launch' : 'That’s it! Press Launch') : ''); $('#prompt').classList.toggle('fl-now', win);
    $('#b-launch').classList.toggle('pulse', win);
    d.pads.forEach((p, i) => label('p' + i, p.x, p.z, z.on[i] ? `${i + 1} ✓` : `${i + 1}`, z.on[i] ? 'go' : ''));
    label('c', d.catcher.x, d.catcher.z, 'Loom catcher', 'gold');
  }
  X.on.beacon = {
    dir(d) { const z = G.pz, yw = view().yaw, p = z.def.pads.map(q => ({ x: -q.x * Math.sin(yw) + q.z * Math.cos(yw), z: -q.x * Math.cos(yw) - q.z * Math.sin(yw) })), c = p[z.cur] || p[0]; z.kb = true; let b = z.cur, bs = 1e9; const ux = [0, 1, 0, -1][d], uz = [-1, 0, 1, 0][d]; p.forEach((q, i) => { const dx = q.x - c.x, dz = q.z - c.z, al = dx * ux + dz * uz, off = Math.abs(dx * uz) + Math.abs(dz * ux); if (i !== z.cur && al > 6 && al + off * 1.6 < bs) { bs = al + off * 1.6; b = i; } }); z.cur = b; A.play('hover'); return true; },
    action() { G.pz.kb = true; toggleBeacon(G.pz.cur); return true; },
    undo() { const z = G.pz; if (!z.flying && z.on) { launchBeacon(); return true; } return false; },
  };

  return { startFlight, schoolStep, schoolWin, stepFlight, label, startBeacon, beaconPreview, toggleBeacon, launchBeacon, stepBeacon };
  };
})();
