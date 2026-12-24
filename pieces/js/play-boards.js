/* PIECES OF HOME — sliding, signal, mirror and jigsaw boards (rules in boards.js).
 * Loaded before main.js, which calls this once with X, its shared helpers (see the end of main.js).
 * X.save is the current save. X.on[type] can take over input for a puzzle type: see "Mode hooks" in main.js.
 *
 * STAGE    the ground, cell lights, markers, particles and beams every board shares
 * PLACES   how each board's place looks (def.scene): ocean, ice, magnet, yard, relay, vault, prism
 * SLIDE, RELAY, MIRROR, FIT   the puzzles
 * Everything a board draws lives in one group, thrown away when the board closes. */
(function () {
  'use strict';
  const SG = window.SG; SG.Play = SG.Play || {};
  SG.Play.boards = function (X) {
  const { $, G, B, S, A, clamp, toast, showTipBox, tip, setWarn, winPuzzle, boardOpen, cpos, stepBoard, modeText, setStats, callout, DIRN } = X;
  const C = 12, PI = Math.PI, TAU = PI * 2;
  const calm = () => !!X.settings.reduce;
  const ease = p => p * p * (3 - 2 * p), out3 = p => 1 - Math.pow(1 - p, 3);

  /* ================= STAGE ================= */
  let K = null, T = null, st = null, hooked = false;
  const COL = { cyan: 0x5ef0ff, amber: 0xffb347, green: 0x7dffb2, red: 0xff6b5a, gold: 0xffd166, white: 0xffffff, north: 0xff5a4e, south: 0x4f9dff };
  const kept = {};
  /* Geometry and textures shared by every replay: made once, never thrown away. */
  const keep = (k, f) => { if (!kept[k]) { kept[k] = f(); kept[k].keep = true; } return kept[k]; };
  const mat4 = (p, r, s) => new T.Matrix4().compose(new T.Vector3(...(p || [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(r || [0, 0, 0]))), typeof s === 'number' ? new T.Vector3(s, s, s) : new T.Vector3(...(s || [1, 1, 1])));
  /* Join [geometry, matrix] pairs into one geometry, so a machine costs one draw call. */
  function merge(list) {
    const pos = [], nor = [];
    for (const [g0, m] of list) {
      const g = g0.index ? g0.toNonIndexed() : g0.clone(); if (m) g.applyMatrix4(m);
      const p = g.attributes.position.array, n = g.attributes.normal.array;
      for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
      g.dispose(); if (g0 !== g) g0.dispose();
    }
    const o = new T.BufferGeometry();
    o.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    return o;
  }
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), cyl = (a, b, h, n, open) => new T.CylinderGeometry(a, b, h, n || 16, 1, !!open);
  const glowMat = (color, op) => new T.MeshBasicMaterial({ color, transparent: true, opacity: op === undefined ? 1 : op, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false });

  const CELL_VS = 'varying vec2 vQ; uniform vec2 uSize; void main(){ vQ = vec2(uv.x, 1.0 - uv.y) * uSize; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const CELL_FS = `
    varying vec2 vQ; uniform vec2 uSize; uniform sampler2D uCells; uniform float uTime, uGrid; uniform vec3 uCol; uniform vec4 uA, uB;
    float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
    void main(){
      vec2 c = floor(vQ), f = fract(vQ) - 0.5; float b = max(abs(f.x), abs(f.y));
      vec3 t = texture2D(uCells, (c + 0.5) / uSize).rgb;
      vec3 col = uCol * smoothstep(0.465, 0.495, b) * uGrid;
      col += t * ((1.0 - smoothstep(0.40, 0.46, b)) * 0.30 + smoothstep(0.35, 0.43, b) * smoothstep(0.475, 0.45, b) * 1.1);
      #if MODE == 1
        // Ocean floor: rippling light, the ridge's crack, new floor either side of it, and the push.
        vec2 w = vQ * 1.5; float ca = abs(sin(w.x + sin(w.y * 1.3 + uTime * 0.7)) + sin(w.y * 1.1 + sin(w.x * 1.7 - uTime * 0.5)));
        col += vec3(0.05, 0.20, 0.24) * pow(clamp(1.0 - ca * 0.9, 0.0, 1.0), 3.0) * 0.8;
        float d = abs(vQ.x - uA.x + (vn(vec2(vQ.y * 2.2, 3.0)) - 0.5) * 0.34);
        float fl = 0.65 + 0.35 * vn(vec2(vQ.y * 3.0, uTime * 1.6));
        float age = clamp(d / max(uA.w, 0.001), 0.0, 1.0);
        float nf = step(d, uA.w) * step(0.001, uA.w);
        col += nf * mix(vec3(1.0, 0.34, 0.06), vec3(0.16, 0.05, 0.03), sqrt(age)) * (0.30 + 0.5 * step(0.5, fract(d * 5.0))) * (0.35 + 0.65 * uA.y) * fl;
        col += vec3(1.0, 0.42, 0.10) * exp(-d * d * 110.0) * (0.55 + uA.y * 1.6) * fl;
        col += vec3(1.0, 0.30, 0.05) * exp(-d * 2.6) * uA.y * 0.42 * fl;
        col += vec3(1.0, 0.55, 0.18) * exp(-pow((abs(vQ.x - uA.x) - uA.z) * 3.2, 2.0)) * step(0.0, uA.z) * uB.x;
      #elif MODE == 2
        // A magnet's field lines, drawn from north (uA.xy) to south (uA.zw) as iron filings show them.
        vec2 n = vQ - uA.xy, s = vQ - uA.zw; float psi = (atan(n.y, n.x) - atan(s.y, s.x)) / 6.28318530718 * 22.0;
        float l = abs(fract(psi) - 0.5) * 2.0, wd = max(fwidth(psi), 0.0001); wd = min(wd, 0.6);
        float line = smoothstep(1.0 - wd * 2.6, 1.0 - wd * 0.4, l);
        float ph = log(length(n) / max(length(s), 0.001));
        float dash = 0.35 + 0.65 * smoothstep(0.2, 1.0, 0.5 + 0.5 * sin(ph * 7.0 - uTime * 2.4));
        col += mix(vec3(1.0, 0.34, 0.28), vec3(0.30, 0.60, 1.0), smoothstep(-1.2, 1.2, ph)) * line * dash * (0.42 + uB.x);
      #elif MODE == 3
        // Relay station: a slow ring of signal spreading from the transmitter.
        float r = length(vQ - uA.xy); col += vec3(0.10, 0.42, 0.55) * pow(0.5 + 0.5 * sin(r * 2.4 - uTime * 2.2), 14.0) * 0.22 * exp(-r * 0.25);
        col += vec3(0.35, 1.0, 0.75) * exp(-pow((r - uB.y) * 1.4, 2.0)) * uB.x;
      #elif MODE == 4
        // Vault: light leaks from the middle as the locks go.
        vec2 q = vQ - uSize * 0.5; float r = length(q), a = atan(q.y, q.x);
        float ray = pow(0.5 + 0.5 * sin(a * 12.0 + sin(r * 0.6 - uTime * 0.6)), 4.0);
        col += vec3(1.0, 0.72, 0.30) * uA.x * (exp(-r * 0.75) * 0.9 + ray * exp(-r * (1.2 - min(uA.x, 1.0) * 0.75)) * 0.55) * smoothstep(min(uSize.x, uSize.y) * 0.5, 1.5, r);
        col += vec3(1.0, 0.78, 0.36) * exp(-pow((r - uB.y) * 1.8, 2.0)) * uB.x;
      #elif MODE == 5
        // Frost that glints as the light moves.
        float g = h1(floor(vQ * 26.0)); col += vec3(0.55, 0.80, 1.0) * step(0.985, g) * pow(0.5 + 0.5 * sin(uTime * 1.7 + g * 900.0), 8.0) * 0.55;
      #elif MODE == 6
        // Three soft washes of colour that only show once the light is split.
        vec2 q = vQ - uA.xy; float a = atan(q.y, q.x), r = length(q);
        vec3 rb = 0.5 + 0.5 * cos(a * 2.0 + uTime * 0.3 + vec3(0.0, 2.1, 4.2)); col += rb * exp(-r * 0.42) * 0.16 * uB.x;
        float g = h1(floor(vQ * 26.0)); col += vec3(0.7, 0.7, 1.0) * step(0.988, g) * pow(0.5 + 0.5 * sin(uTime * 1.4 + g * 900.0), 8.0) * 0.5;
      #elif MODE == 7
        float sw = fract(uTime * 0.09) * (uSize.x + 6.0) - 3.0; col += vec3(1.0, 0.55, 0.12) * exp(-pow((vQ.x - sw) * 1.3, 2.0)) * 0.10 * (1.0 + 6.0 * uB.x);
      #endif
      gl_FragColor = vec4(col, 1.0);
    }`;
  const DOT_VS = 'attribute vec4 aCol; attribute float aSize; varying vec4 vC; uniform float uS; void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(220.0, aSize * uS / max(1.0, -mv.z)); }';
  const DOT_FS = 'varying vec4 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - r); gl_FragColor = vec4(vC.rgb * vC.a * (a * a * 1.2 + 0.6 * smoothstep(0.35, 0.0, r)), 1.0); }';
  const BEAM_VS = 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  /* A beam of light: a white-hot core, a soft coloured glow, and dust drifting through it.
   * uCut = how far along it (world units) the light has got; uGhost = 1 for a "what if" beam. */
  const BEAM_FS = `
    varying vec2 vU; uniform vec3 uCol; uniform float uTime, uLen, uCut, uGhost, uAmp;
    float h1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
    void main(){
      float x = vU.x * uLen, v = (vU.y - 0.5) * 2.0; if (x > uCut) discard;
      float core = exp(-v * v * 190.0), halo = exp(-v * v * 16.0) * (1.0 - v * v);
      float dust = pow(vn(vec2(x * 0.55 - uTime * 3.0, v * 5.0 + uTime * 0.4)), 3.0);
      float mote = step(0.965, h1(floor(vec2(x * 1.3 - uTime * 5.0, v * 9.0))));
      vec3 lit = uCol * halo * (0.42 + dust * 1.0) + mix(uCol, vec3(1.0), 0.75) * core * 1.15 + uCol * mote * halo * 1.1;
      float tip = exp(-(uCut - x) * 0.25) * step(uCut, uLen - 0.01); lit += uCol * tip * halo * 1.6;
      float dash = smoothstep(0.35, 0.45, abs(fract(x * 0.22 - uTime * 1.4) - 0.5) * 2.0);
      vec3 gh = uCol * (exp(-v * v * 60.0) * 0.75 * dash + halo * 0.10);
      gl_FragColor = vec4(mix(lit * uAmp, gh, uGhost), 1.0);
    }`;
  const addShader = (vs, fs, uni, defs) => new T.ShaderMaterial({ uniforms: uni, vertexShader: vs, fragmentShader: fs, defines: defs || {}, extensions: { derivatives: true }, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false });

  const DOTS = 700;
  function makeDots(n) {
    const g = new T.BufferGeometry(), a = (k, s) => { const x = new T.BufferAttribute(new Float32Array(n * s), s); x.usage = T.DynamicDrawUsage; g.setAttribute(k, x); return x; };
    const d = { pos: a('position', 3), col: a('aCol', 4), size: a('aSize', 1), n: 0 };
    d.mat = addShader(DOT_VS, DOT_FS, { uS: { value: 500 } }); d.obj = new T.Points(g, d.mat); d.obj.frustumCulled = false; d.obj.renderOrder = 6; g.setDrawRange(0, 0);
    d.put = (x, y, z, c, al, s) => { const i = d.n; if (i >= n) return; d.pos.setXYZ(i, x, y, z); d.col.setXYZW(i, c.r, c.g, c.b, al); d.size.setX(i, s); d.n++; };
    d.flush = () => { g.setDrawRange(0, d.n); d.pos.needsUpdate = d.col.needsUpdate = d.size.needsUpdate = true; d.n = 0; };
    return d;
  }
  const colCache = new Map();
  const colOf = h => { let c = colCache.get(h); if (!c) colCache.set(h, c = new T.Color(h)); return c; };

  /* Open a board: our own ground instead of the plain metal tray. */
  function openStage(def, w, h, mode) {
    closeStage();
    K = K || S.kit(); T = K.T;
    if (!hooked) { hooked = true; S.onFrame(frame); }
    const z = G.pz;
    S.boardSet(def.at.x, def.at.z, w, h, { bare: true });
    const zx = def.at.x, zz = def.at.z, vw = w + 0.9, vh = h + 0.9;
    z.bw = vw; z.bh = vh; z.ew = 0; z.cur = null; def.at = { x: zx, z: zz + 5 };   // a little lower, clear of the button bar
    document.body.classList.add('boarding'); $('#board-bar').classList.remove('hidden'); $('#b-undo').classList.remove('hidden');
    A.stopMusic(); A.startMusic('calm');
    st = { z, def, w, h, cx: zx, cz: zz, g: new T.Group(), ents: new Map(), ticks: [], fx: [], bits: [], marks: [], beams: [], ghosts: [], fin: null, heat: 0, bw: vw, bh: vh };
    st.g.position.set(st.cx, 0, st.cz); K.scene.add(st.g);
    K.boardLight.intensity = st.fill = 0.6200001;
    // The lit squares.
    st.data = new Uint8Array(w * h * 4); st.tex = new T.DataTexture(st.data, w, h, T.RGBAFormat); st.tex.magFilter = st.tex.minFilter = T.NearestFilter; st.tex.needsUpdate = true;
    st.now = new Float32Array(w * h * 3); st.want = new Float32Array(w * h * 3);
    st.uni = { uSize: { value: new T.Vector2(w, h) }, uCells: { value: st.tex }, uTime: { value: 0 }, uGrid: { value: 0.4 }, uCol: { value: new T.Color(0x5ef0ff) }, uA: { value: new T.Vector4(0, 0, -1, 0) }, uB: { value: new T.Vector4(0, 0, 0, 0) } };
    const top = new T.Mesh(new T.PlaneGeometry(w * C, h * C).rotateX(-PI / 2), addShader(CELL_VS, CELL_FS, st.uni, { MODE: mode })); top.position.y = -0.42; top.renderOrder = 1; st.g.add(top);
    st.dots = makeDots(DOTS); st.g.add(st.dots.obj);
    // Keyboard cursor: four corner brackets.
    const r = C * 0.5, cg = keep('cursor', () => merge([0, 1, 2, 3].flatMap(k => { const sx = k === 1 || k === 2 ? 1 : -1, sz = k > 1 ? 1 : -1; return [[box(3.4, 0.1, 0.55), mat4([sx * (r - 1.5), 0, sz * r])], [box(0.55, 0.1, 3.4), mat4([sx * r, 0, sz * (r - 1.5)])]]; })));
    st.cursor = new T.Mesh(cg, glowMat(0xffffff, 0.95)); st.cursor.visible = false; st.cursor.renderOrder = 5; st.g.add(st.cursor);
    PLACES[def.scene](def, w, h);
    frame(0, 0, true);
    return st;
  }
  function closeStage() {
    if (!st) return;
    const s = st; st = null; document.body.classList.remove('boarding');
    K.scene.remove(s.g);
    const seen = new Set(), drop = m => { if (m && !m.keep && !seen.has(m)) { seen.add(m); m.dispose(); } };
    s.g.traverse(o => { if (o.geometry && !o.isSprite) drop(o.geometry); if (o.material) [].concat(o.material).forEach(drop); if (o.isInstancedMesh) o.dispose(); });
    // The shared board props make some shapes afresh each time. Anything still used elsewhere just uploads again.
    s.ents.forEach(g => g.traverse(o => {
      if (o.isSprite) { drop(o.material); return; }
      if (!o.geometry) return;
      drop(o.geometry);
      if (o.geometry.type === 'RingGeometry') drop(o.material);
      else if (o.material && o.material.isMeshBasicMaterial && o.material.map) { drop(o.material.map); drop(o.material); }
    }));
    s.tex.dispose();
    if (Math.abs(K.boardLight.intensity - s.fill) < 1e-9) K.boardLight.intensity = 0;
    X.canvasEl.style.cursor = '';
  }
  /* Props from the shared kit (js/props.js) that these boards still use; keeps hold of each one's group. */
  function ents(list, snap) {
    const fresh = list.filter(e => !st.ents.has(e.id)), had = fresh.length ? new Set(K.boardGroup.children) : null;
    S.boardEntities(list, snap);
    if (had) K.boardGroup.children.filter(c => !had.has(c)).forEach((g, i) => st.ents.set(fresh[i].id, g));
  }
  const ent = id => st.ents.get(id);
  const lx = x => (x - (st.w - 1) / 2) * C, lz = y => (y - (st.h - 1) / 2) * C;   // cell → place in our group
  const cx = i => i % st.w, cy = i => Math.floor(i / st.w), LX = i => lx(cx(i)), LZ = i => lz(cy(i));

  /* ---------- squares, markers, sparks ---------- */
  function lightCells(list) {
    st.want.fill(0);
    for (const [i, hex, k] of list) { const c = colOf(hex), j = i * 3; st.want[j] = Math.max(st.want[j], c.r * k); st.want[j + 1] = Math.max(st.want[j + 1], c.g * k); st.want[j + 2] = Math.max(st.want[j + 2], c.b * k); }
  }
  const MARK = {
    chev: () => { const s = new T.Shape(); s.moveTo(-1.5, -2.2); s.lineTo(1.0, 0); s.lineTo(-1.5, 2.2); s.lineTo(-0.2, 2.2); s.lineTo(2.3, 0); s.lineTo(-0.2, -2.2); return new T.ShapeGeometry(s).rotateX(-PI / 2); },
    ring: () => new T.RingGeometry(C * 0.36, C * 0.42, 40).rotateX(-PI / 2),
    x: () => merge([[box(6.4, 0.1, 1.1), mat4([0, 0, 0], [0, PI / 4, 0])], [box(6.4, 0.1, 1.1), mat4([0, 0, 0], [0, -PI / 4, 0])]]),
  };
  /* Flat markers on the board: {k, x, y (cells), d (direction), col, op, s, still}. */
  function setMarks(list) {
    st.marks.forEach(m => { m.visible = false; });
    const n = {};
    for (const q of list) {
      let m = st.marks.filter(o => o.kind === q.k)[n[q.k] || 0]; n[q.k] = (n[q.k] || 0) + 1;
      if (!m) { m = new T.Mesh(keep('mark_' + q.k, MARK[q.k]), glowMat(0xffffff)); m.kind = q.k; m.renderOrder = 4; st.g.add(m); st.marks.push(m); }
      m.visible = true; m.q = q; m.material.color.setHex(q.col); m.position.set(lx(q.x), q.h || 0.5, lz(q.y)); m.rotation.y = q.d === undefined ? 0 : [PI / 2, 0, -PI / 2, PI][q.d]; m.scale.setScalar(q.s || 1);
    }
  }
  /* o: {n, col, size, grow, life, spread, v: [x, y, z], jit, drag, al}. Positions are in our group. */
  function puff(x, y, z, o) {
    for (let i = 0; i < (o.n || 1); i++) {
      if (st.bits.length > DOTS - 60) return;
      const r = () => Math.random() * 2 - 1, sp = o.spread || 0, j = o.jit || 0, v = o.v || [0, 0, 0];
      st.bits.push({ x: x + r() * sp, y: y + r() * sp * 0.5, z: z + r() * sp, vx: v[0] + r() * j, vy: v[1] + r() * j, vz: v[2] + r() * j, t: 0, life: (o.life || 0.8) * (0.7 + Math.random() * 0.6), col: colOf(o.col || 0xffffff), size: o.size || 2, grow: o.grow || 0, drag: o.drag || 0, al: o.al || 0.9 });
    }
  }
  /* Short-lived objects: tick(p) runs with p from 0 to 1, then the object goes. */
  function fx(obj, life, tick) { st.g.add(obj); st.fx.push({ obj, life, t: 0, tick }); tick(0); }
  function shock(x, z, col, size, life) { const m = new T.Mesh(keep('shock', () => new T.RingGeometry(0.94, 1, 64).rotateX(-PI / 2)), glowMat(col, 0.9)); m.position.set(x, 0.7, z); fx(m, life || 0.6, p => { m.scale.setScalar(2 + out3(p) * size); m.material.opacity = 0.9 * (1 - p) * (calm() ? 0.5 : 1); }); }
  const COLUMN_FS = 'varying vec2 vU; uniform vec3 uCol; uniform float uK; void main(){ float a = pow(1.0 - vU.y, 1.8) * uK; gl_FragColor = vec4(uCol * a, 1.0); }';
  function column(x, z, col, r, h, life) {
    const u = { uCol: { value: new T.Color(col) }, uK: { value: 0 } }, m = new T.Mesh(keep('column', () => cyl(1, 1, 1, 28, true).translate(0, 0.5, 0)), addShader(BEAM_VS, COLUMN_FS, u)); m.position.set(x, 0, z);
    fx(m, life, p => { const k = Math.min(1, p * 6) * Math.min(1, (1 - p) * 2.5); m.scale.set(r * (0.6 + 0.4 * out3(p)), h * out3(Math.min(1, p * 2)), r * (0.6 + 0.4 * out3(p))); u.uK.value = 0.42 * k * (calm() ? 0.6 : 1); });
  }
  const shake = a => { if (!calm()) S.shake(a); };

  /* ---------- words on the board ---------- */
  function textTex(t, col, plate) {
    return keep('txt' + t + col + (plate || ''), () => {
      const c = K.mk(128, 128), g = c.getContext('2d');
      if (plate) { g.beginPath(); g.arc(64, 64, 54, 0, 7); g.fillStyle = plate; g.fill(); g.lineWidth = 6; g.strokeStyle = col; g.stroke(); }
      g.fillStyle = plate ? '#fff' : col; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (SHAPE[t]) { g.beginPath(); SHAPE[t](g); g.fill(); } else { g.font = '700 78px "Chakra Petch", system-ui, sans-serif'; g.fillText(t, 64, 70); }
      const x = new T.CanvasTexture(c); x.encoding = T.sRGBEncoding; return x;
    });
  }
  const SHAPE = {
    tri: g => { g.moveTo(64, 28); g.lineTo(98, 92); g.lineTo(30, 92); g.closePath(); }, dot: g => g.arc(64, 64, 32, 0, 7), sq: g => g.rect(34, 34, 60, 60),
    dia: g => { g.moveTo(64, 24); g.lineTo(100, 64); g.lineTo(64, 104); g.lineTo(28, 64); g.closePath(); },
  };
  /* A badge that always faces you. */
  function badge(t, col, size, plate) { const s = new T.Sprite(new T.SpriteMaterial({ map: textTex(t, col, plate || 'rgba(6,14,26,0.86)'), transparent: true, depthWrite: false, depthTest: false, toneMapped: false })); s.scale.set(size, size, 1); s.renderOrder = 8; st.g.add(s); return s; }
  /* Paint on the ground. */
  function decal(t, col, size, x, z, op) { const m = new T.Mesh(new T.PlaneGeometry(size, size).rotateX(-PI / 2), new T.MeshBasicMaterial({ map: textTex(t, col), transparent: true, opacity: op || 0.8, depthWrite: false, toneMapped: false })); m.position.set(x, -0.3, z); m.renderOrder = 2; st.g.add(m); return m; }

  /* ---------- beams ---------- */
  const beamGeo = () => keep('beam', () => { const a = new T.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0.5, 0, 0).toNonIndexed(), b = new T.PlaneGeometry(1, 1).translate(0.5, 0, 0).toNonIndexed(), g = new T.BufferGeometry(); for (const [k, n] of [['position', 3], ['uv', 2]]) { const u = a.attributes[k].array, v = b.attributes[k].array, o = new Float32Array(u.length * 2); o.set(u); o.set(v, u.length); g.setAttribute(k, new T.BufferAttribute(o, n)); } return g; });
  /* Beam number k of a pool, from (ax, az) to (bx, bz) in our group. */
  function beamAt(pool, k, ax, az, bx, bz, col, y, wide, ghost) {
    let m = pool[k];
    if (!m) { m = pool[k] = new T.Mesh(beamGeo(), addShader(BEAM_VS, BEAM_FS, { uCol: { value: new T.Color() }, uTime: st.uni.uTime, uLen: { value: 1 }, uCut: { value: 1e9 }, uGhost: { value: 0 }, uAmp: { value: 1 } })); m.frustumCulled = false; m.renderOrder = 5; st.g.add(m); }
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 0.001, u = m.material.uniforms;
    m.visible = true; m.position.set(ax, y || 3.4, az); m.rotation.y = -Math.atan2(dz, dx); m.scale.set(L, wide || 5, wide || 5); u.uCol.value.setHex(col); u.uLen.value = L; u.uGhost.value = ghost ? 1 : 0; u.uCut.value = 1e9; u.uAmp.value = 1;
    return m;
  }
  const hideFrom = (pool, k) => { for (let i = k; i < pool.length; i++) if (pool[i]) pool[i].visible = false; };

  /* ---------- every frame ---------- */
  function frame(dt, clock, first) {
    if (!st) return;
    const z = st.z;
    if (first) { /* the opening frame always draws */ } else if (G.pz !== z || G.ret || G.showEarth || G.cut || G.scene !== 'puzzle') { closeStage(); return; }
    if (G.paused) dt = 0;
    const t = st.uni.uTime.value += dt, k = 1 - Math.exp(-dt * 14);
    let moved = false;
    for (let i = 0; i < st.now.length; i++) { const d = st.want[i] - st.now[i]; if (Math.abs(d) > 0.004) { st.now[i] += d * k; moved = true; } }
    if (moved || !dt) { for (let i = 0, j = 0; i < st.now.length; i += 3, j += 4) { st.data[j] = Math.min(255, st.now[i] * 255); st.data[j + 1] = Math.min(255, st.now[i + 1] * 255); st.data[j + 2] = Math.min(255, st.now[i + 2] * 255); st.data[j + 3] = 255; } st.tex.needsUpdate = true; }
    for (const m of st.marks) if (m.visible) {
      const q = m.q, w = q.still ? 0 : Math.sin(t * 4.5), f = q.d !== undefined && !q.still ? w * 0.7 : 0;
      m.material.opacity = (q.op || 0.8) * (0.8 + 0.2 * w); m.position.x = lx(q.x) + B.DX[q.d || 0] * (q.d === undefined ? 0 : f); m.position.z = lz(q.y) + (q.d === undefined ? 0 : B.DY[q.d] * f);
      if (q.k === 'ring' && !q.still) m.scale.setScalar((q.s || 1) * (1 + 0.05 * w));
    }
    if (st.cursor.visible) st.cursor.scale.setScalar(1 + 0.04 * Math.sin(t * 5));
    for (const f of st.fx.slice()) { f.t += dt; const p = Math.min(1, f.t / f.life); f.tick(p); if (p >= 1) { st.g.remove(f.obj); st.fx.splice(st.fx.indexOf(f), 1); f.obj.traverse(o => { if (o.material) o.material.dispose(); if (o.geometry && !o.isSprite && !o.geometry.keep) o.geometry.dispose(); }); } }
    for (const f of st.ticks) f(dt, t);
    if (st.view) st.view(dt, t);
    if (st && st.fin) stepFinale(dt, t);
    if (!st) return;
    let n = 0;
    for (const b of st.bits) {
      b.t += dt; if (b.t >= b.life) continue;
      const dr = Math.exp(-b.drag * dt); b.vx *= dr; b.vy *= dr; b.vz *= dr; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const p = b.t / b.life; st.dots.put(b.x, b.y, b.z, b.col, b.al * Math.min(1, p * 8) * (1 - p), b.size + b.grow * p); st.bits[n++] = b;
    }
    st.bits.length = n;
    if (st.flow) st.flow(t);
    const s = K.size(); st.dots.mat.uniforms.uS.value = s.H * K.renderer.getPixelRatio() / (2 * Math.tan(K.camera.fov * PI / 360));
    st.dots.flush();
  }
  /* The finishing moment: runs before the results. Any key or click skips it. */
  function finale(dur, tick, done) { if (st.fin) return; st.fin = { t: 0, dur: calm() ? Math.min(dur, 1.4) : dur, tick, done }; lightCells([]); setMarks([]); st.cursor.visible = false; if (st.ghostArm) st.ghostArm.visible = false; hideFrom(st.ghosts, 0); X.canvasEl.style.cursor = ''; X.hideTip(); setWarn(''); }
  function stepFinale(dt, t) {
    const f = st.fin, z = st.z; if (z.done) return;
    f.t += dt; const p = Math.min(1, f.t / f.dur);
    if (!calm()) { z.bw = st.bw * (1 - 0.16 * ease(p)); z.bh = st.bh * (1 - 0.16 * ease(p)); }   // a slow push in
    f.tick(p, dt, t);
    if (p >= 1) winPuzzle();
  }
  const skipFinale = () => { if (st && st.fin) { if (st.fin.t > 0.4) st.fin.t = st.fin.dur; return true; } return false; };
  function once(f, key, cond, go) { if (cond && !f[key]) { f[key] = true; go(); } }

  /* Progress chips in the goal panel. */
  const chips = (n, total, now) => `<span class="bd-chips">${Array.from({ length: total }, (_, i) => `<i class="${i < n ? 'on' : i === n ? 'now' : ''}"></i>`).join('')}</span>${now ? `<span class="bd-stage">${now}</span>` : ''}`;
  const score = (z, what, extra) => `<span class="bd-row">${extra}</span><span>${what} <b>${z.moves}</b></span><span>Best <b>${z.par}</b></span>`;
  function hintBox(title, text) { G.tipAfterBrief = null; if (G.brief) X.endBriefing(); showTipBox(title, text, 15000); A.play('ui'); }

  /* ================= PLACES =================
   * Each paints its ground once (kept for replays) and stands its scenery round the edge,
   * never in the way of the squares. */
  /* Paint a ground texture: rgb(X, Z, n) per pixel, X and Z in world units from the middle. draw(g, s) adds detail. */
  function ground(key, W, D, rgb, draw) {
    return keep('ground_' + key, () => {
      const pw = 512, ph = Math.round(pw * D / W), c = K.mk(pw, ph), g = c.getContext('2d'), im = g.createImageData(pw, ph), d = im.data;
      for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
        const X0 = (x / pw - 0.5) * W, Z0 = (y / ph - 0.5) * D, n = K.fbm(x / 34, y / 34, 64, 4, 11), v = rgb(X0, Z0, n, K.hash(x, y, 5)), i = (y * pw + x) * 4;
        d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      const big = K.mk(1024, Math.round(1024 * D / W)), b = big.getContext('2d'); b.imageSmoothingQuality = 'high'; b.drawImage(c, 0, 0, big.width, big.height);
      if (draw) { b.save(); b.translate(big.width / 2, big.height / 2); b.scale(1024 / W, 1024 / W); draw(b); b.restore(); }
      const t = new T.CanvasTexture(big); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t;
    });
  }
  /* A piece of ground broken off its world: flat under the squares, hills and a ragged drop at the edge. */
  function island(key, w, h, o, rgb, draw) {
    const W = w * C, D = h * C, m = o.margin || 20, EW = W + m * 2 + 16, ED = D + m * 2 + 16;
    const geo = keep('island_' + key, () => {
      const g = new T.PlaneGeometry(EW, ED, 84, 74).rotateX(-PI / 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y0 = p.getZ(i), ox = Math.max(0, Math.abs(x) - W / 2 - 1), oz = Math.max(0, Math.abs(y0) - D / 2 - 1), out = Math.hypot(ox, oz);
        if (!out) continue;
        const n = K.fbm(x / 13 + 20, y0 / 13 + 20, 64, 3, o.seed || 3), n2 = K.fbm(x / 26 + 9, y0 / 26 + 9, 64, 2, (o.seed || 3) + 5), lim = m * (0.45 + n2 * 0.75);
        let y = Math.min(1, out / 5) * (n - 0.35) * (o.hill || 7);
        if (out > lim) { const q = out - lim; y -= q * 1.6 + q * q * 0.22; p.setX(i, x - Math.sign(x) * Math.min(ox, q * 0.45)); p.setZ(i, y0 - Math.sign(y0) * Math.min(oz, q * 0.45)); }
        p.setY(i, y);
      }
      g.computeVertexNormals(); return g;
    });
    const tex = ground(key, EW, ED, rgb, draw), me = new T.Mesh(geo, new T.MeshStandardMaterial({ map: tex, roughness: o.rough || 0.95, metalness: o.metal || 0 }));
    me.position.y = -0.62; st.g.add(me); return me;
  }
  /* A built deck: a bevelled slab with a painted top, and lit edges. */
  function deck(key, w, h, o, rgb, draw) {
    const W = w * C + (o.pad || 10), D = h * C + (o.pad || 10), tex = ground(key, W, D, rgb, draw);
    const top = new T.Mesh(new T.PlaneGeometry(W, D).rotateX(-PI / 2), new T.MeshStandardMaterial({ map: tex, roughness: o.rough || 0.6, metalness: o.metal === undefined ? 0.35 : o.metal })); top.position.y = -0.6; st.g.add(top);
    const body = new T.Mesh(merge([[box(W + 2.4, 4, D + 2.4), mat4([0, -2.8, 0])], [box(W - 6, 5, D - 6), mat4([0, -6.6, 0])], [box(W + 2.6, 1.5, 1.4), mat4([0, -0.7, D / 2 + 0.6])], [box(W + 2.6, 1.5, 1.4), mat4([0, -0.7, -D / 2 - 0.6])], [box(1.4, 1.5, D + 2.6), mat4([W / 2 + 0.6, -0.7, 0])], [box(1.4, 1.5, D + 2.6), mat4([-W / 2 - 0.6, -0.7, 0])]]), new T.MeshStandardMaterial({ color: o.body || 0x39424f, metalness: 0.35, roughness: 0.6 })); st.g.add(body);
    const e = 0.35, rim = new T.Mesh(merge([[box(W + 1.6, e, e), mat4([0, 0.2, D / 2 + 0.6])], [box(W + 1.6, e, e), mat4([0, 0.2, -D / 2 - 0.6])], [box(e, e, D + 1.6), mat4([W / 2 + 0.6, 0.2, 0])], [box(e, e, D + 1.6), mat4([-W / 2 - 0.6, 0.2, 0])]]), glowMat(o.edge || 0x5ef0ff, 0.6)); st.g.add(rim);
    return { W, D, rim, top };
  }
  const add = (geo, mat, x, y, z, s, ry) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); if (s) m.scale.setScalar(s); if (ry) m.rotation.y = ry; st.g.add(m); return m; };
  const glow = (col, size, x, y, z, op) => { const s = K.glowSprite(col, size); s.position.set(x, y, z); if (op !== undefined) s.material.opacity = op; st.g.add(s); return s; };
  function scatter(geo, mat, list) { const m = new T.InstancedMesh(geo, mat, list.length); list.forEach((q, i) => m.setMatrixAt(i, mat4(q[0], q[1], q[2]))); st.g.add(m); return m; }
  const rand = seed => { let i = 0; return () => K.hash(i++, seed, 77); };
  const rock = (seed, d) => { const g = K.rockGeometry(seed, d); g.keep = true; return g; };
  /* Posts: every board's walls carry the same amber lamp, so "this blocks you" always reads the same. */
  function posts(cells, geo, mat, top) {
    scatter(geo, mat, cells.map((i, n) => [[LX(i), 0, LZ(i)], [0, n * 1.05, 0], 1]));
    add(merge(cells.map(i => [new T.SphereGeometry(0.85, 14, 10), mat4([LX(i), top, LZ(i)])])), new T.MeshBasicMaterial({ color: 0xffc477, toneMapped: false }));
    const g = cells.map(i => glow(0xffb35e, 11, LX(i), top, LZ(i), 0.6));
    st.ticks.push((dt, t) => g.forEach((s, i) => { s.material.opacity = 0.45 + 0.2 * Math.sin(t * 2 + i * 2); }));
  }
  const wallCells = P => { const l = []; for (let i = 0; i < P.w * P.h; i++) if (P.wall[i]) l.push(i); return l; };
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const crater = (g, x, y, r) => {
    let q = g.createRadialGradient(x - r * 0.15, y + r * 0.2, 0, x, y, r); q.addColorStop(0, 'rgba(0,0,0,0.34)'); q.addColorStop(0.75, 'rgba(0,0,0,0.16)'); q.addColorStop(0.9, 'rgba(255,255,255,0.16)'); q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = r * 0.08; g.beginPath(); g.arc(x, y, r * 0.88, 0.2, 2.6); g.stroke();
  };

  const PLACES = {
    /* A slab of Atlantic seafloor: basalt with matching stripes either side of the ridge, black smokers, tube worms. */
    ocean(def, w, h) {
      const rx = (def.ridge - w / 2) * C, W = w * C, D = h * C;
      st.uni.uGrid.value = 0.30; st.uni.uCol.value.setHex(0x4fc4dd); st.uni.uA.value.set(def.ridge, 0.15, -1, 0);
      island('ocean', w, h, { margin: 24, hill: 11, seed: 4, rough: 0.8 }, (X0, Z0, n, r) => {
        const d = Math.abs(X0 - rx + (n - 0.5) * 7), band = Math.sin(d * 0.42 + Math.sin(d * 0.13) * 2) > 0 ? 1 : 0.76, hot = Math.exp(-d * 0.16);
        const c = mix([20, 40, 52], [52, 82, 90], sm(0.28, 0.72, n)), k = band * (0.85 + r * 0.22);
        return [c[0] * k + hot * 58, c[1] * k + hot * 12, c[2] * k];
      }, g => { const R = rand(9); for (let i = 0; i < 260; i++) { const x = (R() - 0.5) * (W + 50), y = (R() - 0.5) * (D + 50), r = 0.7 + R() * 2.1; g.strokeStyle = `rgba(4,14,20,${0.10 + R() * 0.16})`; g.lineWidth = 0.35; g.beginPath(); g.ellipse(x, y, r * 1.4, r, R() * 3, 0, 7); g.stroke(); g.fillStyle = 'rgba(150,200,205,0.05)'; g.fill(); } });
      const dark = new T.MeshStandardMaterial({ color: 0x1f2c33, roughness: 0.8, flatShading: true });
      const col = keep('basalt', () => merge([[0, 0, 8.6, 2.1], [2.9, 0.6, 5.4, 1.7], [-2.7, 1.0, 6.4, 1.7], [0.9, 2.9, 4.2, 1.6], [-1.0, -2.9, 6.8, 1.7], [2.2, -2.2, 3.4, 1.5], [-2.9, -1.7, 3.0, 1.4]].map(([x, z, H, r]) => [cyl(r * 0.96, r * 1.06, H, 6), mat4([x, H / 2 - 0.6, z], [0, 0.3, 0])])));
      posts(wallCells(B.slideParse(def)), col, dark, 9.0);
      // Chimneys at both ends of the ridge, smoking harder as it wakes.
      const chim = keep('chimney', () => merge([[0, 0, 15, 1.5, 3.2], [3.6, 1.2, 9, 1.1, 2.3], [-3.3, -0.8, 11, 1.2, 2.4], [1.2, -3.4, 6.5, 0.9, 1.9], [-1.6, 3.2, 5, 0.8, 1.8]].map(([x, z, H, a, b]) => [cyl(a, b, H, 9), mat4([x, H / 2 - 1, z], [0.05 * x, x, 0.04 * z])])));
      const vents = [[rx, -D / 2 - 11], [rx - 2, D / 2 + 11]];
      vents.forEach(([x, z], i) => { add(chim, dark, x, 0, z, i ? 0.62 : 1); const s = glow(0xff7a30, i ? 14 : 22, x, i ? 5 : 10, z, 0.5); st.ticks.push((dt, t) => { s.material.opacity = 0.35 + st.heat * 0.35 + 0.1 * Math.sin(t * 7 + i); }); });
      let acc = 0;
      st.ticks.push(dt => { acc += dt * (5 + st.heat * 16); while (acc > 1) { acc--; const [x, z] = vents[Math.random() < 0.6 ? 0 : 1], up = z < 0 ? 14 : 8.5; puff(x + (Math.random() - 0.5) * 2, up, z, { col: Math.random() < 0.35 + st.heat * 0.3 ? 0xff8a3c : 0x5f8fa0, size: 4, grow: 9, life: 2.6, v: [0.8, 7, -1], jit: 1.4, al: 0.16 }); } });
      // Tube worms, white with red plumes, round the vents; drifting flecks everywhere.
      const R = rand(21), tubes = [], tips = []; vents.forEach(([x, z]) => { for (let i = 0; i < 16; i++) { const a = R() * TAU, r = 5 + R() * 6, H = 2.4 + R() * 3; tubes.push([[x + Math.cos(a) * r * 1.5, H / 2 - 0.6, z + Math.sin(a) * r * 0.55], [(R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4], [1, H, 1]]); tips.push([[x + Math.cos(a) * r * 1.5, H - 0.4, z + Math.sin(a) * r * 0.55], [0, 0, 0], [1, 1.5, 1]]); } });
      scatter(keep('tube', () => cyl(0.32, 0.36, 1, 7)), new T.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.8 }), tubes); scatter(keep('tubetip', () => new T.SphereGeometry(0.55, 8, 6)), new T.MeshStandardMaterial({ color: 0xd8342c, emissive: 0x5a0c08, roughness: 0.6 }), tips);
      scatter(rock(9, 1), dark, Array.from({ length: 22 }, (_, i) => { const s = i % 4; const u = R() - 0.5; return [[s < 2 ? u * W * 1.1 : (s === 2 ? 1 : -1) * (W / 2 + 6 + R() * 8), 0, s < 2 ? (s ? 1 : -1) * (D / 2 + 6 + R() * 8) : u * D * 1.1], [R() * 6, R() * 6, 0], 1 + R() * 2.2]; }).filter(q => Math.abs(q[0][0] - rx) > 13));
      const snow = Array.from({ length: 60 }, () => [R() * W * 1.2 - W * 0.6, R() * 26 + 2, R() * D * 1.2 - D * 0.6, R() * 6]);
      st.flow = t => { for (const s of snow) { const y = 28 - ((28 - s[1] + t * 0.9) % 26); st.dots.put(s[0] + Math.sin(t * 0.4 + s[3]) * 2, y, s[2] + Math.cos(t * 0.3 + s[3]) * 2, colOf(0x9fe4ee), 0.26, 0.9); } };
    },
    /* The Moon's south pole: grey dust, craters, frost in the shadows, the miners' lamps. */
    ice(def, w, h) {
      const W = w * C, D = h * C; st.uni.uGrid.value = 0.42; st.uni.uCol.value.setHex(0x86b4d8);
      island('ice', w, h, { margin: 26, hill: 13, seed: 12 }, (X0, Z0, n, r) => {
        const v = (52 + n * 78) * (0.88 + r * 0.16), f = sm(0.52, 0.66, K.fbm(X0 / 30 + 30, Z0 / 30 + 30, 64, 3, 40)), out = Math.max(Math.abs(X0) - W / 2, Math.abs(Z0) - D / 2) > 0 ? 1.12 : 0.78;
        return mix([v * out, v * 0.99 * out, v * 1.02 * out], [122 * out, 158 * out, 190 * out], f * 0.62);
      }, g => { const R = rand(33); for (let i = 0; i < 70; i++) crater(g, (R() - 0.5) * (W + 60), (R() - 0.5) * (D + 60), 0.8 + Math.pow(R(), 3) * 9); });
      crystals([[-W / 2 - 9, -D / 2 - 4, 1.2], [W / 2 + 9, D / 2 - 14, 1.0], [-W / 2 - 8, D / 2 - 6, 0.8], [6, -D / 2 - 11, 1.1], [W / 2 + 10, -D / 2 + 4, 0.7]], 0xbfe6ff, 0x1d5a80);
      const R = rand(5); scatter(rock(17, 1), new T.MeshStandardMaterial({ color: 0x8d9097, roughness: 1, flatShading: true }), Array.from({ length: 20 }, (_, i) => [[(i % 2 ? 1 : -1) * (W / 2 + 6 + R() * 12), 0, (R() - 0.5) * D * 1.2], [R() * 6, R() * 6, 0], 0.7 + R() * 2]));
      lamps([[-W / 2 - 6, D / 2 + 7], [W / 2 + 6, D / 2 + 7], [-W / 2 - 6, -D / 2 - 7], [W / 2 + 6, -D / 2 - 7]], 0xffd9a0);
    },
    /* An icy asteroid far from the Sun: dark violet ground, tall clear crystals. */
    prism(def, w, h) {
      const W = w * C, D = h * C; st.uni.uGrid.value = 0.40; st.uni.uCol.value.setHex(0x9a8cff);
      const P = B.mirrorParse(def), p = P.prisms[0]; st.uni.uA.value.set(p % w + 0.5, Math.floor(p / w) + 0.5, 0, 0);
      island('prism', w, h, { margin: 24, hill: 15, seed: 27, rough: 0.7 }, (X0, Z0, n, r) => {
        const c = mix([24, 20, 44], [70, 62, 104], sm(0.3, 0.75, n)), f = sm(0.54, 0.64, K.fbm(X0 / 22 + 12, Z0 / 22 + 12, 64, 3, 71)), k = 0.86 + r * 0.2;
        const q = mix(c, [84, 104, 150], f * 0.55); return [q[0] * k, q[1] * k, q[2] * k];
      }, g => { const R = rand(41); g.lineCap = 'round'; for (let i = 0; i < 46; i++) { let x = (R() - 0.5) * (W + 40), y = (R() - 0.5) * (D + 40), a = R() * 6; g.strokeStyle = `rgba(170,190,255,${0.07 + R() * 0.12})`; g.lineWidth = 0.3 + R() * 0.4; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { a += (R() - 0.5) * 1.3; x += Math.cos(a) * 5; y += Math.sin(a) * 5; g.lineTo(x, y); } g.stroke(); } });
      crystals([[-W / 2 - 9, -D / 2 - 5, 1.7], [W / 2 + 10, -D / 2 - 2, 1.5], [W / 2 + 9, D / 2 - 4, 1.1], [-12, -D / 2 - 11, 1.2], [26, -D / 2 - 10, 0.9], [-W / 2 - 9, D / 2 + 4, 1.0]], 0xcabfff, 0x3a2a90);
      lamps([[-W / 2 - 6, D / 2 + 7], [W / 2 + 6, D / 2 + 7]], 0xc9b8ff);
    },
    /* A magnet yard: a steel table with a giant magnet's poles at either side. */
    magnet(def, w, h) {
      const P = B.slideParse(def), N = P.sockets[P.sockPole.indexOf(1)], Z = P.sockets[P.sockPole.indexOf(2)];
      st.uni.uGrid.value = 0.30; st.uni.uCol.value.setHex(0x8fb0d8); st.uni.uA.value.set(N % w + 0.5, Math.floor(N / w) + 0.5, Z % w + 0.5, Math.floor(Z / w) + 0.5);
      const d = deck('magnet', w, h, { pad: 12, body: 0x1c2029, edge: 0x9fc4ff, metal: 0.45, rough: 0.55 }, (X0, Z0, n, r) => { const v = (24 + n * 20) * (0.8 + r * 0.42), e = Math.max(Math.abs(X0) - w * C / 2, Math.abs(Z0) - h * C / 2) > 0 ? 1.7 : 1; return [v * e, v * 1.1 * e, v * 1.34 * e]; });
      // Horseshoe magnets, red for north and blue for south, gripping the table.
      const arm = keep('horseshoe', () => merge([[new T.TorusGeometry(15, 3.4, 12, 30, PI), mat4([0, 0, 0], [0, 0, 0])]])), tipG = keep('magtip', () => merge([[cyl(3.5, 3.5, 7, 20), mat4([-15, -3.5, 0])], [cyl(3.5, 3.5, 7, 20), mat4([15, -3.5, 0])]]));
      [[-1, 0xb01408, 'N'], [1, 0x0a3fae, 'S']].forEach(([s, c, t]) => {
        const g = new T.Group(); g.add(new T.Mesh(arm, new T.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0 }))); g.add(new T.Mesh(tipG, K.metal(0x8d98a6, 0.35)));
        g.rotation.set(0, PI / 2, 0); g.position.set(s * (d.W / 2 + 7), 5.5, 0); st.g.add(g); const b = badge(t, '#fff', 9, s < 0 ? 'rgba(210,50,40,0.95)' : 'rgba(40,110,225,0.95)'); b.position.set(s * (d.W / 2 + 7), 27, 0); 
      });
    },
    /* The tractor test range: hazard paint, distance marks, and a crane with a paperclip chain. */
    yard(def, w, h) {
      const W = w * C, D = h * C; st.uni.uGrid.value = 0.34; st.uni.uCol.value.setHex(0xffb066);
      const d = deck('yard', w, h, { pad: 14, body: 0x2a241c, edge: 0xffa040, metal: 0.3, rough: 0.7 }, (X0, Z0, n, r) => {
        const o = Math.max(Math.abs(X0) - W / 2, Math.abs(Z0) - D / 2); if (o > 1.2) { const s = ((X0 + Z0) % 9 + 9) % 9 < 4.5; return s ? [206, 140, 34] : [26, 24, 24]; }
        const v = (30 + n * 24) * (0.82 + r * 0.36); return [v * 1.12, v * 1.04, v];
      }, g => { g.strokeStyle = 'rgba(255,190,110,0.20)'; g.lineWidth = 0.7; [14, 26, 38].forEach(r => { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }); });
      const steel = K.metal(0x9a5c10, 0.5), dark = K.metal(0x262b31, 0.45), z0 = -d.D / 2 - 6, H = 26, HW = d.W / 2 + 4;
      add(merge([[box(3, H, 3), mat4([-HW, H / 2 - 4, z0])], [box(3, H, 3), mat4([HW, H / 2 - 4, z0])], [box(HW * 2 + 6, 3, 3.6), mat4([0, H - 4, z0])], ...Array.from({ length: 9 }, (_, i) => [box(0.9, 4.6, 0.9), mat4([-HW + 5 + i * (HW * 2 - 10) / 8, H - 7.4, z0], [0, 0, i % 2 ? 0.7 : -0.7])]), [box(HW * 2, 1, 1.4), mat4([0, H - 9.6, z0])]]), steel);
      const trol = new T.Group(); st.g.add(trol); trol.position.set(0, H - 10, z0);
      trol.add(new T.Mesh(merge([[box(6, 2.4, 5), mat4([0, 0, 0])], [cyl(0.3, 0.3, 6, 6), mat4([0, -3.5, 0])], [cyl(4.2, 4.2, 2.2, 24), mat4([0, -7, 0])]]), dark)); const mg = K.glowSprite(0xffa040, 16); mg.position.y = -8.4; mg.material.opacity = 0.5; trol.add(mg);
      const clip = keep('clip', () => { const g = new T.TorusGeometry(0.75, 0.16, 6, 16); g.scale(0.62, 1.25, 1); return g; }), silver = K.metal(0xe6edf5, 0.2), chain = Array.from({ length: 6 }, (_, i) => { const m = new T.Mesh(clip, silver); m.rotation.y = i % 2 ? PI / 2 : 0; trol.add(m); return m; });
      st.ticks.push((dt, t) => { trol.position.x = Math.sin(t * 0.22) * HW * 0.62; const v = Math.cos(t * 0.22) * 0.22; chain.forEach((m, i) => { const a = v * (i + 1) * 0.35 + Math.sin(t * 1.6 - i * 0.4) * 0.03 * i; m.position.set(-a * (i + 1) * 1.4, -9.2 - i * 1.55, 0); m.rotation.z = a; }); });
      lamps([[-HW, d.D / 2 + 3], [HW, d.D / 2 + 3]], 0xffb35e);
    },
    /* A relay station bolted to a belt asteroid. */
    relay(def, w, h) {
      const W = w * C, D = h * C, P = B.relayParse(def); st.uni.uGrid.value = 0.16; st.uni.uA.value.set(P.src[0] % w + 0.5, Math.floor(P.src[0] / w) + 0.5, 0, 0); st.uni.uB.value.y = -9;
      const d = deck('relay', w, h, { pad: 12, body: 0x121b26, edge: 0x5ef0ff, metal: 0.4, rough: 0.6 }, (X0, Z0, n, r) => { const v = (15 + n * 12) * (0.88 + r * 0.22), o = Math.max(Math.abs(X0) - W / 2, Math.abs(Z0) - D / 2) > 0 ? 2.3 : 1; return [v * o, v * 1.35 * o, v * 1.8 * o]; },
        g => { const s = 4.2; g.strokeStyle = 'rgba(110,190,225,0.13)'; g.lineWidth = 0.28; for (let y = -14; y < 15; y++) for (let x = -14; x < 15; x++) { const X0 = (x + (y & 1) / 2) * s * 1.732, Y0 = y * s * 1.5; g.beginPath(); for (let k = 0; k < 7; k++) { const a = k * PI / 3 + PI / 6; g[k ? 'lineTo' : 'moveTo'](X0 + Math.cos(a) * s * 0.92, Y0 + Math.sin(a) * s * 0.92); } g.stroke(); } });
      const rk = SG.EarthMap ? K.fragMat('rock') : K.metal(0x777777, 1); rk.keep = true;
      add(rock(23, 2), rk, -d.W / 2 + 2, -44, 0, 34); add(rock(31, 2), rk, d.W / 2 - 6, -46, -14, 34);
      // Lattice masts at the back corners, blinking.
      const mast = keep('mast', () => { const l = []; for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 4; l.push([cyl(0.22, 0.42, 24, 6), mat4([Math.cos(a) * 1.5, 11, Math.sin(a) * 1.5], [Math.sin(a) * -0.045, 0, Math.cos(a) * 0.045])]); } for (let i = 0; i < 6; i++) l.push([box(2.8 - i * 0.3, 0.2, 2.8 - i * 0.3), mat4([0, 2 + i * 4, 0], [0, PI / 4 * (i % 2), 0])]); l.push([cyl(0.1, 0.1, 7, 5), mat4([0, 26, 0])]); return merge(l); });
      [[-1, 0], [1, 1.6]].forEach(([s, ph]) => { const x = s * (d.W / 2 + 1), z = -d.D / 2 - 1; add(mast, K.metal(0x5b6875, 0.4), x, 0, z); const g = glow(0xff5a4e, 9, x, 29.6, z); st.ticks.push((dt, t) => { g.material.opacity = 0.15 + 0.85 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + ph), 6); }); });
    },
    /* The vault: steel rings round the board that turn as each lock is filled. */
    vault(def, w, h) {
      const W = w * C, R0 = W * 0.735; st.uni.uGrid.value = 0.34; st.uni.uCol.value.setHex(0xe0b36a); st.uni.uB.value.y = -9;
      const tex = ground('vault', R0 * 2, R0 * 2, (X0, Z0, n, r) => {
        const q = Math.hypot(X0, Z0), a = Math.atan2(Z0, X0), br = K.hash(Math.floor(q * 5), 3, 9), sheen = 0.72 + 0.30 * Math.pow(Math.abs(Math.sin(a * 1.5 + 0.5)), 2), v = (44 + br * 16 + n * 12) * sheen * (q > R0 - 5 ? 1.5 : 1); return [v * 1.0, v * 1.02, v * 1.12];
      }, g => { g.strokeStyle = 'rgba(222,170,86,0.5)'; [16, 30, 46, R0 - 6].forEach((r, i) => { g.lineWidth = i === 3 ? 1.1 : 0.6; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }); g.lineWidth = 0.35; g.strokeStyle = 'rgba(222,170,86,0.28)'; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, l = i % 4 ? 2 : 5; g.beginPath(); g.moveTo(Math.cos(a) * (R0 - 7), Math.sin(a) * (R0 - 7)); g.lineTo(Math.cos(a) * (R0 - 7 - l), Math.sin(a) * (R0 - 7 - l)); g.stroke(); } });
      const floor = add(new T.CircleGeometry(R0, 96).rotateX(-PI / 2), new T.MeshStandardMaterial({ map: tex, metalness: 0.45, roughness: 0.45 }), 0, -0.6, 0); floor.renderOrder = 0;
      const ringGeo = (r0, r1, H, n, sz) => { const s = new T.Shape(); s.absarc(0, 0, r1, 0, TAU); const q = new T.Path(); q.absarc(0, 0, r0, 0, TAU, true); s.holes.push(q); const l = [[new T.ExtrudeGeometry(s, { depth: H, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.5, bevelSegments: 1, curveSegments: 72 }).rotateX(-PI / 2), mat4([0, -H + 0.6, 0])]]; for (let i = 0; i < n; i++) { const a = i / n * TAU, m = (r0 + r1) / 2; l.push([i % 3 ? cyl(sz * 0.55, sz * 0.6, 1.3, 10) : box(r1 - r0 - 1.2, 1.7, sz * 1.5), mat4([Math.cos(a) * m, 1.4, Math.sin(a) * m], [0, -a, 0])]); } return merge(l); };
      st.rings = [[R0 + 0.4, R0 + 7, 5, 24, 1.9, 0x39414d], [R0 + 7.8, R0 + 14, 8, 30, 1.7, 0x7a4f12], [R0 + 15, R0 + 25, 12, 36, 2.6, 0x262d37]].map(([a, b, H, n, s, c], i) => { const m = add(keep('vring' + i, () => ringGeo(a, b, H, n, s)), new T.MeshStandardMaterial({ color: c, metalness: 0.55, roughness: 0.38 }), 0, -i * 1.6, 0); m.turn = 0; m.want = 0; m.dir = i % 2 ? -1 : 1; return m; });
      // The hub: a great wheel in the middle where the four blocks are.
      add(keep('hubbase', () => merge([[cyl(11.2, 12.2, 4, 40), mat4([0, 1.4, 0])], [cyl(8, 9.4, 1.6, 40), mat4([0, 4.1, 0])]])), new T.MeshStandardMaterial({ color: 0x2b323c, metalness: 0.55, roughness: 0.42 }), 0, 0, 0);
      const wheel = st.wheel = add(keep('wheel', () => { const l = [[new T.TorusGeometry(8.4, 0.85, 10, 48), mat4([0, 0, 0], [PI / 2, 0, 0])], [cyl(2.6, 3.0, 2.6, 24), mat4([0, 0, 0])]]; for (let k = 0; k < 6; k++) { const a = k * PI / 3; l.push([box(8.4, 0.9, 1.1), mat4([Math.cos(a) * 4.2, 0, Math.sin(a) * 4.2], [0, -a, 0])]); l.push([new T.SphereGeometry(1.3, 12, 8), mat4([Math.cos(a) * 9.4, 0, Math.sin(a) * 9.4])]); } return merge(l); }), new T.MeshStandardMaterial({ color: 0xa8691a, metalness: 0.6, roughness: 0.3 }), 0, 7, 0);
      const core = glow(0xffc866, 20, 0, 9, 0, 0.4); wheel.turn = 0; wheel.want = 0;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, z], i) => { const g = glow(0xffb35e, 10, x * 7.6, 5.4, z * 7.6, 0.6); st.ticks.push((dt, t) => { g.material.opacity = 0.45 + 0.2 * Math.sin(t * 2 + i); }); });
      st.ticks.push((dt, t) => { const k = 1 - Math.exp(-dt * 3.2); for (const m of st.rings.concat(wheel)) { m.turn += (m.want - m.turn) * k; m.rotation.y = m.turn; } core.material.opacity = 0.3 + st.heat * 0.5 + 0.08 * Math.sin(t * 3); });
    },
  };
  function crystals(list, col, em) {
    const geo = keep('crystal', () => merge([[0, 0, 11, 1.9, 0, 0], [2.6, 0.8, 7.5, 1.4, 0.3, -0.35], [-2.4, 1.2, 8, 1.5, 0.25, 0.32], [0.6, -2.4, 6, 1.3, -0.4, -0.1], [-1.4, -1.8, 4.6, 1.1, -0.35, 0.4]].flatMap(([x, z, H, r, a, b]) => [[cyl(r, r * 0.8, H, 6), mat4([x, H / 2 - 1, z], [a, 0.4, b])], [new T.ConeGeometry(r, r * 1.7, 6), mat4([x - Math.sin(b) * (H / 2 + r * 0.85), H / 2 - 1 + Math.cos(b) * Math.cos(a) * (H / 2 + r * 0.85), z + Math.sin(a) * (H / 2 + r * 0.85)], [a, 0.4, b])]])));
    scatter(geo, new T.MeshStandardMaterial({ color: col, emissive: em, emissiveIntensity: 0.7, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.86, flatShading: true }), list.map(([x, z, s], i) => [[x, 0, z], [0, i * 1.3, 0], s]));
    list.forEach(([x, z, s]) => glow(col, 20 * s, x, 5 * s, z, 0.22));
  }
  function lamps(list, col) {
    scatter(keep('lamp', () => merge([[cyl(0.4, 0.6, 7, 8), mat4([0, 3, 0])], [cyl(1.4, 1.8, 0.8, 10), mat4([0, -0.4, 0])], [box(1.8, 1.0, 1.8), mat4([0, 6.8, 0])]])), K.metal(0x4a525c, 0.4), list.map(([x, z]) => [[x, 0, z]]));
    list.forEach(([x, z]) => { glow(col, 14, x, 7.6, z, 0.75); glow(0xffffff, 4, x, 7.6, z, 0.8); });
  }

  /* ================= SLIDE ================= */
  const countBits = m => { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; };
  function startSlide(def) {
    const z = G.pz, Pz = B.slideParse(def);
    Object.assign(z, { P: Pz, st: B.slideStart(Pz), hist: [], anim: [], pull: false, canPull: true, unit: 'moves', face: 0, heading: -PI / 2, look: null, next: null, seen: 0, job: null, stuck: false });
    z.sol = B.slideSolve(Pz, true); z.par = z.sol ? z.sol.moves : 99;
    openStage(def, Pz.w, Pz.h, { ocean: 1, magnet: 2, vault: 4, yard: 7 }[def.scene]);
    $('#b-pull').classList.remove('hidden');
    z.pos = Pz.chunks.map(c => ({ x: LX(c), z: LZ(c), y: 0, in: -1 })); z.tug = { x: LX(Pz.ship), z: LZ(Pz.ship), y: 4 };
    const walls = wallCells(Pz), F = [];
    if (def.scene === 'magnet' || def.scene === 'yard') walls.forEach(i => { const p = cpos(cx(i), cy(i)); z.fixed = (z.fixed || []).concat({ id: 'w' + i, kind: 'buoy', x: p.x, z: p.z }); });
    // Clamps: poles, or vault numbers with a steel cap over the shut ones.
    st.caps = [];
    Pz.sockets.forEach((i, s) => {
      const pole = Pz.sockPole[s], c = pole === 1 ? COL.north : COL.south;
      if (pole) { const r = K.flatRing(C * 0.5, c, 1.1); r.position.set(LX(i), 0.25, LZ(i)); r.material.opacity = 0.75; st.g.add(r); const b = badge(pole === 1 ? 'N' : 'S', '#fff', 6.2, pole === 1 ? 'rgba(205,45,36,0.96)' : 'rgba(36,104,220,0.96)'); b.position.set(LX(i) + 4.6, 2.2, LZ(i) + 4.6); F.push([s, r, b]); }
      if (Pz.vault) {
        const cap = new T.Group(); cap.position.set(LX(i), 0, LZ(i));
        cap.add(new T.Mesh(keep('cap', () => merge([[cyl(4.9, 5.4, 2.6, 8), mat4([0, 1.1, 0])], [cyl(3.9, 4.7, 1.3, 8), mat4([0, 3.0, 0])], ...[0, 1, 2, 3].map(k => [box(1.5, 3.4, 3.2), mat4([Math.cos(k * PI / 2) * 5, 1.4, Math.sin(k * PI / 2) * 5], [0, -k * PI / 2, 0])])])), new T.MeshStandardMaterial({ color: 0x3d4653, metalness: 0.6, roughness: 0.35 })));
        st.g.add(cap); const b = badge(String(s + 1), '#ffd28a', 7, 'rgba(40,28,10,0.92)'); b.position.set(LX(i), 6.6, LZ(i)); st.caps.push({ cap, b, open: s === 0 ? 1 : 0, want: s === 0 ? 1 : 0 });
      }
    });
    st.poleRings = F;
    // Chunks: a pole badge, or a steel hoop on the iron ones.
    st.tags = Pz.chunks.map((c, k) => {
      const g = new T.Group(); st.g.add(g); const pole = Pz.pole[k];
      if (pole) { const h = K.flatRing(C * 0.47, pole === 1 ? COL.north : COL.south, 1.3); h.position.y = 2; g.add(h); const b = badge(pole === 1 ? 'N' : 'S', '#fff', 6.6, pole === 1 ? 'rgba(205,45,36,0.96)' : 'rgba(36,104,220,0.96)'); st.g.remove(b); b.position.set(0, 10.5, 0); g.add(b); }
      if (Pz.train) { const m = new T.Mesh(keep('hoop', () => merge([[new T.TorusGeometry(C * 0.47, 0.5, 8, 36), mat4([0, 0, 0], [PI / 2, 0, 0])], ...[0, 1, 2, 3].map(q => [box(2.2, 1.7, 2.2), mat4([Math.cos(q * PI / 2) * C * 0.47, 0, Math.sin(q * PI / 2) * C * 0.47])])])), K.metal(0xb9c2cc, 0.3)); m.position.y = 3.6; g.add(m); }
      return g;
    });
    st.pullBeam = [];
    st.view = slideView;
    slideDraw(true);
  }
  function slideEnts(snap) {
    const z = G.pz, Pz = z.P, list = (z.fixed || []).slice();
    Pz.sockets.forEach((i, s) => { const p = cpos(cx(i), cy(i)); list.push({ id: 's' + i, kind: 'socket', x: p.x, z: p.z, filled: !!((z.seen >> s) & 1) }); });
    z.pos.forEach((v, k) => list.push({ id: 'k' + k, kind: 'chunk', x: st.cx + v.x, z: st.cz + v.z, y: v.y, seed: 21 + k * 5 }));
    ents(list, snap);
  }
  /* Everything that shows the current position: goal panel, arrows, previews. */
  function slideDraw(snap) {
    const z = G.pz, Pz = z.P; if (!st || st.z !== z) return;
    if (snap) slideEnts(true);
    $('#b-pull').innerHTML = modeText(z.pull); $('#b-pull').classList.toggle('pull', z.pull);
    const n = countBits(z.seen), stage = z.def.stages && z.def.stages[n];
    setStats(score(z, 'Moves', chips(n, Pz.sockets.length, stage)));
    slideMarks();
  }
  /* Arrows for every direction that does something; a full preview for the one you point at. */
  function slideMarks() {
    const z = G.pz, Pz = z.P, marks = [], cells = [];
    if (z.anim.length || z.done || st.fin) { setMarks([]); lightCells([]); return; }
    const sx = cx(z.st.ship), sy = cy(z.st.ship), tint = z.pull ? COL.amber : COL.cyan;
    const look = z.look && B.slideMove(Pz, z.st, z.look.d, z.look.pull).ok ? z.look : null;
    for (let d = 0; d < 4; d++) {
      const r = B.slideMove(Pz, z.st, d, z.pull); if (!r.ok) continue;
      const on = look && look.d === d && look.pull === z.pull;
      if (z.pull) { const a = r.anim[0]; marks.push({ k: 'chev', x: cx(a.from) - B.DX[d] * 0.68, y: cy(a.from) - B.DY[d] * 0.68, d: (d + 2) % 4, col: tint, op: on ? 1 : 0.75, s: 1.1, h: 1 }); (r.pulled || []).forEach(k => marks.push({ k: 'ring', x: cx(z.st.chunks[k]), y: cy(z.st.chunks[k]), col: tint, op: 0.6, s: 1.2 })); }
      else { const e = r.anim[0]; marks.push({ k: 'chev', x: sx + B.DX[d] * 0.72, y: sy + B.DY[d] * 0.72, d, col: tint, op: on ? 1 : 0.7, h: 1 }); if (e.who === 'ship' && !on) marks.push({ k: 'ring', x: cx(e.to), y: cy(e.to), col: tint, op: 0.2, s: 0.55, still: true }); }
    }
    // Where the ridge will push things after the next lock.
    if (Pz.ridge && !look) B.slideSpread(Pz, z.st).forEach(a => { const d = a.to > a.from ? 1 : 3; marks.push({ k: 'chev', x: cx(a.from) + B.DX[d] * 0.62, y: cy(a.from), d, col: 0xff8a3c, op: 0.9, s: 0.9, h: 1 }); cells.push([a.to, a.lock >= 0 ? COL.green : 0xff7a30, a.lock >= 0 ? 0.55 : 0.28]); });
    if (look) {
      const r = B.slideMove(Pz, z.st, look.d, look.pull);
      for (const a of r.anim) {
        if (a.ev) continue;
        const col = a.why === 'spread' ? 0xff8a3c : a.who === 'ship' ? COL.cyan : COL.amber, step = a.d;
        for (let i = a.from; ; i += B.DX[step] + B.DY[step] * Pz.w) { cells.push([i, col, i === a.to ? 0.55 : 0.32]); if (i === a.to) break; }
        marks.push({ k: 'ring', x: cx(a.to), y: cy(a.to), col: a.lock >= 0 ? COL.green : col, op: 1, s: a.lock >= 0 ? 1.25 : 0.95 });
        if (a.lock >= 0) cells.push([a.to, COL.green, 1]);
        if (a.hit === 'repel' || a.hit === 'shut') { const n = a.to + B.DX[a.d] + B.DY[a.d] * Pz.w; marks.push({ k: 'x', x: cx(n), y: cy(n), col: COL.red, op: 1, h: 4.5 }); }
      }
    }
    setMarks(marks); lightCells(cells);
  }
  /* Break a move into beats: slides one after another, then locks, eruptions and vault doors. */
  function beats(Pz, st0, r) {
    const out = []; let locked = st0.locked;
    const lock = items => {
      const L = items.filter(a => a.lock >= 0); if (!L.length) return;
      out.push({ type: 'lock', items: L, t: 0, dur: 0.42 }); L.forEach(a => { locked |= 1 << a.lock; });
      if (Pz.vault && locked !== Pz.all) out.push({ type: 'open', s: countBits(locked), t: 0, dur: calm() ? 0.5 : 0.95 });
    };
    for (let i = 0; i < r.anim.length;) {
      const a = r.anim[i];
      if (a.ev === 'spread') { const items = []; i++; while (i < r.anim.length && r.anim[i].why === 'spread') items.push(r.anim[i++]); if (locked !== Pz.all) out.push({ type: 'spread', items, t: 0, dur: calm() ? 0.6 : 1.0 }); lock(items); continue; }
      const items = [a]; i++; while (i < r.anim.length && r.anim[i].why === 'train') items.push(r.anim[i++]);
      const far = Math.max(...items.map(q => Math.abs(LX(q.to) - LX(q.from)) + Math.abs(LZ(q.to) - LZ(q.from))));
      out.push({ type: 'move', items, t: 0, dur: Math.max(0.13, 0.07 + far / 175) }); lock(items);
    }
    return out;
  }
  function slideMove(d) {
    const z = G.pz; if (z.done || !st || st.fin) return;
    if (z.anim.length) { z.next = d; return; }   // remembered, and made as soon as this one lands
    const r = B.slideMove(z.P, z.st, d, z.pull); z.face = d; z.look = null;
    if (!r.ok) {
      A.play('blocked'); shake(0.3); z.bump = { d, t: 0 };
      if (z.pull) { z.noPull = (z.noPull || 0) + 1; if (z.noPull === 2) toast('Nothing to pull that way. Press <b>E</b> to go back to PUSH.'); }
      slideMarks(); return;
    }
    z.hist.push({ st: B.slideCopy(z.st), moves: z.moves, sol: z.sol }); z.moves++; z.sol = undefined; z.job = null; z.held = null;
    z.anim = beats(z.P, z.st, r); z.st = r.st; z.wasPull = z.pull;
    A.play(z.pull ? 'tow' : 'boost'); slideDraw(false);
  }
  /* One beat of the animation; returns true when it's over. */
  function stepBeat(b, dt) {
    const z = G.pz, Pz = z.P; if (!b.t) startBeat(b);
    b.t += dt; const p = Math.min(1, b.t / b.dur);
    if (b.type === 'move' || b.type === 'spread' || b.type === 'glide') {
      const slow = b.type === 'spread' ? clamp((p - 0.35) / 0.5, 0, 1) : p;
      for (const a of b.items) {
        const o = a.who === 'ship' ? z.tug : z.pos[a.who], x0 = a.fx === undefined ? LX(a.from) : a.fx, z0 = a.fz === undefined ? LZ(a.from) : a.fz, L = Math.abs(LX(a.to) - x0) + Math.abs(LZ(a.to) - z0);
        // Cars of a train move at one speed, so the short trips finish first.
        const q = b.type === 'spread' ? ease(slow) : b.type === 'glide' ? out3(p) : a.who === 'ship' || a.why === 'pull' || a.why === 'train' ? Math.pow(Math.min(1, p * (b.items.length > 1 ? b.far / Math.max(1, L) : 1)), 1.35) : p;
        o.x = x0 + (LX(a.to) - x0) * q; o.z = z0 + (LZ(a.to) - z0) * q;
        if (a.who !== 'ship' && b.type === 'move' && Math.random() < 0.7) puff(o.x, 3, o.z, { col: 0x9fd8ff, size: 1.6, life: 0.4, spread: 2.5, al: 0.35 });
      }
    } else if (b.type === 'lock') for (const a of b.items) { const o = z.pos[a.who]; o.y = -1.5 * ease(p) + Math.sin(p * PI) * 2.6; }
    if (p >= 1) endBeat(b);
    return p >= 1;
  }
  function startBeat(b) {
    const z = G.pz; b.far = b.items ? Math.max(1, ...b.items.map(q => Math.abs(LX(q.to) - LX(q.from)) + Math.abs(LZ(q.to) - LZ(q.from)))) : 1;
    if (b.type === 'spread') {
      const n = countBits(z.seen); st.wave = 0; st.floor = n; A.play('bump'); shake(0.8 + n * 0.7);
      callout(['', 'The ridge spreads!', 'Lava rises!'][n] || 'The ridge spreads!', '#ff9a4c');
      for (let i = 0; i < 46; i++) puff((z.P.ridge - st.w / 2) * C, 0.5, (Math.random() - 0.5) * st.h * C, { col: Math.random() < 0.5 ? 0xff7a30 : 0xffc060, size: 2.6, life: 1.1, v: [0, 13, 0], jit: 9, drag: 1.4 });
    }
    if (b.type === 'open') { const c = st.caps[b.s]; c.want = 1; turnVault(0.9); A.play('clunk'); shake(0.7 + b.s * 0.5); callout(`Clamp ${b.s + 1} opens`, '#ffd28a'); st.uni.uB.value.y = 0; st.ringWave = 1; }
    if (b.type === 'lock') for (const a of b.items) {
      const x = LX(a.to), y = LZ(a.to), col = z.P.pole[a.who] ? (z.P.pole[a.who] === 1 ? COL.north : COL.south) : COL.green;
      z.seen |= 1 << a.lock; A.play('dock'); shake(0.9); shock(x, y, COL.green, C * 1.9); shock(x, y, col, C * 1.1, 0.45); column(x, y, COL.green, 5, 34, 1.1); puff(x, 2, y, { n: 26, col: 0xbfffe0, size: 2, life: 0.7, v: [0, 9, 0], jit: 13, drag: 2 }); slideEnts(true); slideDraw(false);
    }
  }
  function endBeat(b) {
    const z = G.pz; if (b.type !== 'move') return;
    for (const a of b.items) {
      const x = LX(a.to) + B.DX[a.d] * C * 0.5, y = LZ(a.to) + B.DY[a.d] * C * 0.5;
      if (typeof a.hit === 'number') { A.play('knock'); shake(0.7); puff(x, 3.5, y, { n: 12, col: 0xffe0a0, size: 1.8, life: 0.4, jit: 16, drag: 3 }); }
      else if (a.hit === 'repel') { A.play('fence'); shock(LX(a.to) + B.DX[a.d] * C, LZ(a.to) + B.DY[a.d] * C, z.P.pole[a.who] === 1 ? COL.north : COL.south, C * 1.1, 0.7); if (!z.saidRepel) { z.saidRepel = true; callout('Same poles push apart', '#ffb0a8'); } }
      else if (a.hit === 'shut') { A.play('clunk'); shake(0.4); }
      else if (a.lock < 0 && a.hit !== null) { A.play('nudge'); puff(x, 2, y, { n: 6, col: 0x9fd8ff, size: 1.6, life: 0.35, jit: 8, drag: 3 }); }
    }
    if (b.items.length > 1 && !z.saidTrain) { z.saidTrain = true; callout('Stuck together: they all come', '#ffc36b'); }
  }
  function turnVault(k) { if (!st.rings) return; st.rings.forEach((m, i) => { m.want += m.dir * k * (0.6 + i * 0.25); }); st.wheel.want += k * 2.4; }
  function stepSlide(dt) {
    const z = G.pz; stepBoard(dt); if (!st || st.z !== z) return;
    if (z.anim.length) { let left = dt; while (z.anim.length && left > 0) { const b = z.anim[0], room = Math.max(0.0001, b.dur - b.t); if (stepBeat(b, Math.min(left, room))) z.anim.shift(); left -= room; } slideEnts(true); if (!z.anim.length) slideLanded(); }
    // Look for dead ends a little at a time, so no frame waits for it.
    if (z.job && !st.fin) { const t0 = performance.now(); while (!z.job.done && performance.now() - t0 < 2.5) z.job.step(40); if (z.job.done) { z.sol = z.job.result; z.job = null; slideVerdict(z.jobMoved); } }
    if (st.fin) { z.heading += dt * 0; }
    const want = [-PI / 2, 0, PI / 2, PI][z.face]; let dh = ((want - z.heading + PI) % TAU + TAU) % TAU - PI; z.heading += dh * Math.min(1, dt * 18);
    const b = z.anim[0], mv = b && b.type === 'move' && b.items[0].who === 'ship';
    let ox = 0, oz = 0; if (z.bump) { z.bump.t += dt; const q = Math.sin(Math.min(1, z.bump.t / 0.22) * PI) * 1.6; ox = B.DX[z.bump.d] * q; oz = B.DY[z.bump.d] * q; if (z.bump.t > 0.22) z.bump = null; }
    S.ship({ x: st.cx + z.tug.x + ox, z: st.cz + z.tug.z + oz, h: z.heading, thrust: mv ? 1 : 0.1, scale: 1.9, y: z.tug.y, trail: false }, dt);
  }
  function slideLanded() {
    const z = G.pz, won = B.slideWon(z.P, z.st);
    if (won) { z.next = null; slideFinale(); return; }
    if (z.next !== null) { const d = z.next; z.next = null; slideCheck(true); slideMove(d); return; }
    slideDraw(false); slideCheck(true);
  }
  /* Per-frame looks: tags follow the chunks, caps sink, the ridge glows, the tractor beam shines. */
  function slideView(dt, t) {
    const z = G.pz, Pz = z.P, U = st.uni;
    st.tags.forEach((g, k) => { const v = z.pos[k], up = 2 + Math.sin(K.clock() * 2 + st.cx + v.x) * 0.3 - 2; g.position.set(v.x, v.y + up, v.z); });
    st.caps.forEach((c, s) => { c.open += (c.want - c.open) * Math.min(1, dt * 5); c.cap.position.y = -7 * c.open; c.cap.rotation.y = c.open * 2.4; c.cap.visible = c.open < 0.97; const full = (z.seen >> s) & 1; c.b.visible = !full; c.b.position.y = 6.6 - c.open * 1.5 + (c.want ? Math.sin(t * 3) * 0.6 : 0); c.b.material.opacity = c.want ? 1 : 0.6; });
    st.poleRings.forEach(([s, r, b]) => { const full = (z.seen >> s) & 1; b.visible = !full; r.material.opacity = full ? 0.25 : 0.6 + 0.2 * Math.sin(t * 3); });
    const n = countBits(z.seen), heat = Pz.ridge ? [0.12, 0.42, 0.72, 1][n] : n / Pz.sockets.length; st.heat += (heat - st.heat) * Math.min(1, dt * 2.5);
    if (Pz.ridge) { U.uA.value.y = st.heat + (st.wave >= 0 ? 0.7 * Math.exp(-st.wave * 0.8) : 0); U.uA.value.w += ((st.floor || 0) * 0.17 - U.uA.value.w) * Math.min(1, dt * 2); if (st.wave >= 0) { st.wave += dt * 7; U.uA.value.z = st.wave; U.uB.value.x = Math.max(0, 1 - st.wave / 5); if (st.wave > 6) { st.wave = -1; U.uA.value.z = -1; } } }
    if (Pz.vault) { U.uA.value.x = st.fin ? U.uA.value.x : st.heat * 0.5; if (st.ringWave) { U.uB.value.y += dt * 9; U.uB.value.x = Math.max(0, 1 - U.uB.value.y / 7); if (U.uB.value.y > 7) st.ringWave = 0; } }
    if (st.def.scene === 'magnet' && !st.fin) U.uB.value.x = 0.05 + 0.10 * n;
    // Tractor beam while pulling; a faint one to whatever you'd pull.
    const b = z.anim[0]; let k = 0;
    if (b && b.type === 'move' && b.items[0].why === 'pull') b.items.forEach((a, i) => { const v = z.pos[a.who], o = i ? z.pos[b.items[i - 1].who] : z.tug; if (Math.abs(v.x - o.x) + Math.abs(v.z - o.z) > 4) beamAt(st.pullBeam, k++, o.x, o.z, v.x, v.z, COL.amber, 4.4, 6); });
    hideFrom(st.pullBeam, k);
  }
  /* Put the pieces where the current state says, sliding them there. */
  function slideSync() {
    const z = G.pz, items = [];
    z.seen = z.st.locked;
    z.st.chunks.forEach((c, k) => { const v = z.pos[k]; if (c < 0) return; v.y = 0; items.push({ who: k, to: c, from: c, fx: v.x, fz: v.z, lock: -1 }); });
    // Locked chunks: work out which clamp each is in from where it last was.
    const free = z.P.sockets.filter((i, s) => (z.st.locked >> s) & 1);
    z.st.chunks.forEach((c, k) => { if (c >= 0) return; const v = z.pos[k], i = free.sort((a, b) => Math.hypot(LX(a) - v.x, LZ(a) - v.z) - Math.hypot(LX(b) - v.x, LZ(b) - v.z)).shift(); v.x = LX(i); v.z = LZ(i); v.y = -1.5; });
    items.push({ who: 'ship', to: z.st.ship, from: z.st.ship, fx: z.tug.x, fz: z.tug.z, lock: -1 });
    const n = countBits(z.seen); st.floor = z.P.ridge ? n : 0; st.caps.forEach((c, s) => { c.want = s <= n ? 1 : 0; });
    z.anim = [{ type: 'glide', items, t: 0, dur: 0.2, quiet: true }];
  }
  function slideUndo() {
    const z = G.pz; if (!z.hist.length || z.done || !st || st.fin) return;
    const h = z.hist.pop(), was = countBits(z.st.locked); z.st = h.st; z.moves = h.moves; z.next = null; z.look = null; z.held = null; z.job = null; z.sol = h.sol;
    slideSync(); if (countBits(z.st.locked) < was) turnVault(-0.9);
    A.play('ui'); slideDraw(false); slideEnts(true); z.undone = true; slideVerdict(false);
  }
  function slideReset() {
    const z = G.pz; if (z.done || !st || st.fin) return true;
    const n = countBits(z.st.locked);
    z.st = B.slideStart(z.P); z.hist = []; z.moves = 0; z.next = null; z.look = null; z.held = null; z.pull = false; z.job = null; z.sol = B.slideSolve(z.P, true);
    slideSync(); if (n) turnVault(-0.9 * n);
    A.play('ui'); slideEnts(true); slideDraw(false); slideVerdict(false); return true;
  }
  /* Can this still be finished from here? If not, say so now rather than twenty moves later.
   * Only looks as far as a player would ever go: a win 100 moves away is a dead end too. */
  function slideCheck(moved) {
    const z = G.pz; if (B.slideWon(z.P, z.st)) return;
    if (z.sol !== undefined) { slideVerdict(moved); return; }
    z.job = B.slideSearch(z.P, z.canPull, 400000, z.st, z.par * 2 + 4); z.jobMoved = moved;
    if (moved && z.moves === 2 && z.canPull) tip('pull');
  }
  function slideVerdict(moved) {
    const z = G.pz, was = z.stuck; z.stuck = z.sol === null;
    if (moved && z.stuck && !was) z.stucks = (z.stucks || 0) + 1;
    setWarn(z.stuck ? 'Dead end! ' + (X.isTouch && X.isTouch() ? 'Tap Undo, or Hint to see how far back.' : 'Undo (Z), or press H to see how far back.') : '');
    $('#b-undo').classList.toggle('pulse', z.stuck);
  }
  const solFrom = (z, s) => B.slideSolve(z.P, z.canPull, 400000, s, z.par * 2 + 4);
  function slideHint() {
    const z = G.pz, H = z.def.hints || []; if (z.done || z.anim.length || !st || st.fin) return;
    if (z.sol === undefined) { z.job = null; z.sol = solFrom(z, z.st); slideVerdict(false); }
    const idea = z.hintIdx < H.length ? ' Idea: ' + H[z.hintIdx] : '', say = f => DIRN[f.d] + (f.pull ? ' (pull)' : '');
    z.hintIdx++;
    if (z.sol && z.sol.first) {
      const f = z.sol.first; z.pull = f.pull; z.look = { d: f.d, pull: f.pull, hint: true }; slideDraw(false);
      hintBox(`Next move: ${say(f)}`, `${z.sol.moves} move${z.sol.moves > 1 ? 's' : ''} to finish from here.${idea}`); return;
    }
    for (let i = z.hist.length - 1, back = 1; i >= 0; i--, back++) {
      const h = z.hist[i]; if (h.sol === undefined) h.sol = solFrom(z, h.st);
      if (h.sol && h.sol.first) { hintBox('Undo first', `Undo ${back} move${back > 1 ? 's' : ''} (Z${back > 1 ? ' ×' + back : ''}), then go ${say(h.sol.first)}.`); return; }
    }
  }
  function slideFinale() {
    const z = G.pz, U = st.uni, sc = z.def.scene; slideDraw(false);
    const rise = (p, a) => z.pos.forEach((v, k) => { const q = clamp((p - a - k * 0.07) / 0.45, 0, 1); v.y = -1.5 + ease(q) * 13; });
    const beamUp = () => z.pos.forEach((v, k) => { column(v.x, v.z, sc === 'magnet' ? (z.P.pole[k] === 1 ? COL.north : COL.south) : sc === 'ocean' ? 0x6fe0ff : COL.gold, 6, 90, 1.9); puff(v.x, 3, v.z, { n: 18, col: 0xfff0c0, size: 2.2, life: 1.2, v: [0, 16, 0], jit: 8, drag: 0.8 }); });
    if (sc === 'ocean') {
      finale(3.4, (p, dt, t) => {
        const f = st.fin; U.uA.value.y = 1 + p * 1.1; st.floor = 3 + p * 16; st.heat = 1 + p * 0.6;
        once(f, 'a', p > 0.02, () => { callout('New ocean floor!', '#ffb060'); A.play('sling3'); shake(2.2); });
        [0.05, 0.28, 0.5].forEach((q, i) => once(f, 'w' + i, p > q, () => { st.wave = 0; shake(1.4); A.play('bump'); }));
        const x = (z.P.ridge - st.w / 2) * C; for (let i = 0; i < 3; i++) puff(x, 1, (Math.random() - 0.5) * st.h * C, { col: Math.random() < 0.5 ? 0xff7a30 : 0xffd080, size: 3, life: 1.3, v: [0, 17, 0], jit: 10, drag: 1 });
        once(f, 'b', p > 0.42, () => { beamUp(); A.play('saved'); }); rise(p, 0.45); slideEnts(true);
      });
    } else if (sc === 'vault') {
      finale(3.6, (p, dt, t) => {
        const f = st.fin; U.uA.value.x = 0.5 + ease(p) * 1.7; st.heat = 1 + p;
        once(f, 'a', p > 0.01, () => { callout('The vault opens!', '#ffd28a'); A.play('lift'); shake(1.6); turnVault(3.2); });
        [0.12, 0.27, 0.42].forEach((q, i) => once(f, 'c' + i, p > q, () => { A.play('clunk'); shake(1.1); U.uB.value.y = 0; st.ringWave = 1; }));
        st.wheel.position.y = 7 + ease(clamp((p - 0.3) / 0.6, 0, 1)) * 12;
        once(f, 'b', p > 0.5, () => { column(0, 0, 0xffd080, 13, 120, 1.8); beamUp(); A.play('saved'); if (!calm()) G.flash = 0.25; }); rise(p, 0.5); slideEnts(true);
      });
    } else finale(2.4, (p, dt) => {
      const f = st.fin; U.uB.value.x = sc === 'magnet' ? 0.3 + Math.sin(p * PI) * 0.9 : Math.sin(p * PI);
      once(f, 'a', p > 0.02, () => { callout(sc === 'magnet' ? 'Both poles locked!' : 'All three locked!', '#7dffb2'); A.play('saved'); });
      once(f, 'b', p > 0.18, beamUp); rise(p, 0.2); slideEnts(true);
    });
  }
  /* The direction of a square in line with the tug, or -1. */
  function lineDir(e) { const z = G.pz, c = X.boardCellFromEvent(e); if (!c || !c.inside) return -1; const dx = c.x - cx(z.st.ship), dy = c.y - cy(z.st.ship); return dx === 0 && dy ? (dy < 0 ? 0 : 2) : dy === 0 && dx ? (dx > 0 ? 1 : 3) : -1; }
  function lookAt(d) { const z = G.pz, was = z.look; if (z.anim.length) return; if (d < 0 ? !was || was.hint : was && was.d === d && was.pull === z.pull) return; z.look = d < 0 ? null : { d, pull: z.pull }; slideMarks(); }
  const live = () => st && st.z === G.pz;
  X.on.slide = {
    key(code, e) { if (!live()) return false; if (st.fin) return code !== 'KeyP' && code !== 'Escape' ? skipFinale() : false; if (e.shiftKey && code in X.DIRKEY) { lookAt(X.DIRKEY[code]); return true; } return false; },
    dir() { return live() && skipFinale(); },
    action() { if (!live()) return false; if (skipFinale()) return true; const z = G.pz; z.pull = !z.pull; if (z.look) z.look.pull = z.pull; A.play('ui'); slideDraw(false); return true; },
    undo() { slideUndo(); return true; }, reset: slideReset,
    pointer(e) { if (!live()) return false; if (skipFinale()) return true; const d = lineDir(e); if (d >= 0) slideMove(d); else { const c = X.boardCellFromEvent(e); if (c && c.inside && !G.pz.anim.length) { A.play('blocked'); if (!G.pz.saidLine) { G.pz.saidLine = true; toast('Click a square in line with your tug: up, down, left or right.'); } } } return true; },
    move(e) { if (!live() || st.fin || e.pointerType === 'touch') return true; const d = lineDir(e); lookAt(d); X.canvasEl.style.cursor = d >= 0 && B.slideMove(G.pz.P, G.pz.st, d, G.pz.pull).ok ? 'pointer' : ''; return true; },
  };

  /* ================= SIGNAL AND LIGHT: shared ================= */
  /* Arrow keys jump to the nearest thing you can use in that direction, not square by square. */
  function jump(cells, cur, d) {
    let best = -1, bs = 1e9; const x0 = cur === null ? -1 : cx(cur), y0 = cur === null ? 0 : cy(cur);
    if (cur === null) return cells[0];
    for (const i of cells) { const dx = cx(i) - x0, dy = cy(i) - y0, f = dx * B.DX[d] + dy * B.DY[d], s = Math.abs(dx * B.DY[d]) + Math.abs(dy * B.DX[d]); if (f <= 0) continue; const v = f + s * 2.2; if (v < bs) { bs = v; best = i; } }
    return best < 0 ? cur : best;
  }
  function setCursor(i) { const z = G.pz; z.curCell = i; st.cursor.visible = i !== null; if (i !== null) st.cursor.position.set(LX(i), 0.6, LZ(i)); }
  const cellOf = e => { const c = X.boardCellFromEvent(e); return c && c.inside ? c.y * st.w + c.x : -1; };

  /* ================= RELAY =================
   * Links glow by how strong the signal still is: white-blue when fresh, amber on its last link.
   * The dots on a link count how many more links it can cross. */
  const ARM = m => keep('arm' + m, () => { const l = [[cyl(1.75, 1.95, 1.5, 12), mat4([0, 0.95, 0])]]; for (let d = 0; d < 4; d++) if (m & (1 << d)) { l.push([box(B.DX[d] ? C / 2 : 1.7, 1.0, B.DX[d] ? 1.7 : C / 2), mat4([B.DX[d] * C / 4, 0.75, B.DY[d] * C / 4])]); l.push([box(B.DX[d] ? 1.0 : 2.5, 1.5, B.DX[d] ? 2.5 : 1.0), mat4([B.DX[d] * (C / 2 - 0.6), 0.8, B.DY[d] * (C / 2 - 0.6)])]); } return merge(l); });
  const CORE = m => keep('core' + m, () => { const l = [[cyl(1.15, 1.15, 0.3, 12), mat4([0, 1.8, 0])]]; for (let d = 0; d < 4; d++) if (m & (1 << d)) l.push([box(B.DX[d] ? C / 2 - 0.2 : 0.8, 0.3, B.DX[d] ? 0.8 : C / 2 - 0.2), mat4([B.DX[d] * C / 4, 1.35, B.DY[d] * C / 4])]); return merge(l); });
  const FADE = [0xff9d3c, 0xffd166, 0x7ff0d8, 0x5ef0ff, 0xb8f8ff], strong = l => FADE[clamp(l, 0, 4)];
  function startRelay(def) {
    const z = G.pz, Pz = B.relayParse(def);
    Object.assign(z, { P: Pz, rot: B.relayStart(Pz), hist: [], par: def.par, unit: 'turns', hover: -1, curCell: null, tip: -1, winAt: -1 });
    openStage(def, Pz.w, Pz.h, 3);
    const links = [], bolted = []; st.links = [];
    const mt = K.metal(0x66788c, 0.42), mf = K.metal(0x222a34, 0.5), list = [];
    Pz.cells.forEach((c, i) => {
      const p = cpos(cx(i), cy(i));
      if (c.base) {
        (c.turn ? links : bolted).push(i);
        const g = new T.Group(); g.position.set(LX(i), 0, LZ(i)); g.add(new T.Mesh(ARM(c.base), c.turn ? mt : mf)); const core = new T.Mesh(CORE(c.base), new T.MeshBasicMaterial({ color: 0x26323e, toneMapped: false })); g.add(core); g.rotation.y = -c.r0 * PI / 2; st.g.add(g);
        const gl = glow(0x5ef0ff, 13, LX(i), 2.2, LZ(i), 0);
        st.links[i] = { g, core, gl, on: 0, lit: false, at: 0, left: 0, rot: c.r0 };
      } else if (c.c === 'A') list.push({ id: 'c' + i, kind: 'src', x: p.x, z: p.z });
      else if (c.c === 'R') list.push({ id: 'c' + i, kind: 'dish', x: p.x, z: p.z, on: false });
      else if (c.c === '#') list.push({ id: 'c' + i, kind: 'rock', x: p.x, z: p.z, seed: i });
      else if (c.c === 'x') broken(i); else if (c.c === 'B') booster(i);
    });
    const tile = keep('tile', () => { const s = new T.Shape(), a = C * 0.44, r = 1.5; s.moveTo(-a + r, -a); s.lineTo(a - r, -a); s.lineTo(a, -a + r); s.lineTo(a, a - r); s.lineTo(a - r, a); s.lineTo(-a + r, a); s.lineTo(-a, a - r); s.lineTo(-a, -a + r); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 1 }).rotateX(-PI / 2); g.translate(0, -0.75, 0); return g; });
    scatter(tile, new T.MeshStandardMaterial({ color: 0x16202b, metalness: 0.3, roughness: 0.6 }), links.map(i => [[LX(i), 0, LZ(i)]]));
    if (bolted.length) scatter(tile, new T.MeshStandardMaterial({ color: 0x0b0f14, metalness: 0.3, roughness: 0.6 }), bolted.map(i => [[LX(i), 0, LZ(i)]]));
    if (links.length) scatter(keep('turnring', () => new T.TorusGeometry(2.9, 0.2, 6, 36).rotateX(PI / 2)), K.metal(0xb87a1c, 0.35), links.map(i => [[LX(i), 0.3, LZ(i)]]));
    if (bolted.length) scatter(keep('bolts', () => merge([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cyl(0.62, 0.62, 0.7, 6), mat4([a * 3.9, 0.3, b * 3.9])]))), K.metal(0x5a6573, 0.4), bolted.map(i => [[LX(i), 0, LZ(i)]]));
    ents(list, true); st.dishList = list.filter(e => e.kind === 'dish');
    st.ghostArm = null; st.on = new Uint8Array(Pz.w * Pz.h);
    st.view = relayView; st.flow = relayFlowDots;
    relayDraw(true);
  }
  function broken(i) {
    const x = LX(i), y = LZ(i);
    add(keep('burnt', () => { const l = [[cyl(1.9, 2.3, 1.1, 9), mat4([0.3, 0.3, 0], [0.2, 0, 0.15])]]; for (let d = 0; d < 4; d++) { l.push([box(B.DX[d] ? 2.6 : 1.6, 0.9, B.DX[d] ? 1.6 : 2.6), mat4([B.DX[d] * 4.6, 0.4 + (d % 2) * 0.3, B.DY[d] * 4.6], [0.25 * (d - 1), 0.5 * (d - 1.5), 0.2])]); } l.push([box(1.4, 0.4, 0.9), mat4([2.2, 0, 2.6], [0, 0.7, 0])]); l.push([box(1.1, 0.4, 0.7), mat4([-2.4, 0, -2.2], [0, 0.3, 0])]); return merge(l); }), new T.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.9, metalness: 0.2 }), x, 0, y);
    const b = badge('x', '#ff8a78', 5.4); b.material.map = textTex('✕', '#ff8a78', 'rgba(40,10,8,0.9)'); b.position.set(x, 4.6, y);
    const g = glow(0xff7a3c, 12, x, 1.4, y, 0.2); let next = 1 + Math.random() * 2;
    st.ticks.push(dt => { next -= dt; g.material.opacity *= Math.exp(-dt * 5); g.material.opacity = Math.max(0.14, g.material.opacity); if (next < 0) { next = 1.2 + Math.random() * 2.6; g.material.opacity = calm() ? 0.3 : 0.9; puff(x, 1.4, y, { n: 9, col: 0xffc070, size: 1.3, life: 0.5, v: [0, 9, 0], jit: 12, drag: 1.5 }); } });
  }
  function booster(i) {
    const x = LX(i), y = LZ(i); st.boosters = st.boosters || [];
    add(keep('boostbase', () => merge([[cyl(4.9, 5.4, 1.4, 8), mat4([0, 0, 0], [0, PI / 8, 0])], [cyl(2.2, 3.2, 1.6, 16), mat4([0, 1.4, 0])], [cyl(0.7, 0.9, 5, 12), mat4([0, 4, 0])], ...[0, 1, 2, 3].map(d => [box(B.DX[d] ? 2.4 : 2.0, 1.2, B.DX[d] ? 2.0 : 2.4), mat4([B.DX[d] * 4.9, 0.7, B.DY[d] * 4.9])])])), K.metal(0x6d7f92, 0.35), x, 0, y);
    const coils = [2.6, 4.2, 5.8].map((h, k) => { const m = add(keep('coil', () => new T.TorusGeometry(1.9, 0.36, 8, 28).rotateX(PI / 2)), new T.MeshBasicMaterial({ color: 0x3a4854, toneMapped: false }), x, h, y, 1.12 - k * 0.16); return m; });
    st.boosters.push({ i, coils, gl: glow(0x5ef0ff, 24, x, 5, y, 0), on: false, k: 0 });
  }
  /* Show the network as it is now. wave = light newly reached links one after another. */
  function relayDraw(snap) {
    const z = G.pz, Pz = z.P; if (!st || st.z !== z) return false;
    const f = z.flow = B.relayFlow(Pz, z.rot), now = st.uni.uTime.value; let first = 1e9, last = 0;
    f.on.forEach((v, i) => { if (v && !st.on[i]) first = Math.min(first, f.step[i]); });
    f.on.forEach((v, i) => { const L = st.links[i], late = v && !st.on[i] && !snap ? (f.step[i] - first) * 0.09 + 0.12 : 0; last = Math.max(last, late); if (L) { L.lit = !!v; L.at = now + late; L.left = f.left[i]; L.rot = z.rot[i]; } st.due = st.due || []; st.due[i] = now + late; });
    st.on = f.on; z.settled = now + last + 0.1;
    const lit = Pz.dishes.filter(i => f.on[i]).length, bst = Pz.boosters.filter(i => f.on[i]).length;
    setStats(score(z, 'Turns', chips(lit, Pz.dishes.length, `Dishes ${lit}/${Pz.dishes.length} · Boosters ${bst}/${Pz.boosters.length}`)));
    relayMarks(); return lit === Pz.dishes.length;
  }
  function relayMarks() {
    const z = G.pz, Pz = z.P, cells = [], marks = [], h = z.hover >= 0 ? z.hover : z.curCell === null ? -1 : z.curCell;
    if (st.fin) return;
    z.flow.fade.forEach(i => marks.push({ k: 'ring', x: cx(i), y: cy(i), col: 0xff9d3c, op: 0.9, s: 1.12, h: 1.2 }));
    if (z.tip >= 0) { marks.push({ k: 'ring', x: cx(z.tip), y: cy(z.tip), col: COL.gold, op: 1, s: 1.3, h: 2.6 }); cells.push([z.tip, COL.gold, 0.9]); }
    if (st.ghostArm) st.ghostArm.visible = false;
    if (h >= 0 && Pz.cells[h].turn && z.winAt < 0) {
      // What one more turn would do: green squares gain the signal, red ones lose it.
      const r = z.rot.slice(); r[h]++; const f = B.relayFlow(Pz, r); cells.push([h, COL.white, 0.35]);
      f.on.forEach((v, i) => { if (v && !z.flow.on[i]) cells.push([i, COL.green, 0.85]); else if (!v && z.flow.on[i]) cells.push([i, COL.red, 0.7]); });
      if (!st.ghostArm) { st.ghostArm = new T.Mesh(CORE(5), glowMat(0x9dffc8, 0.3)); st.ghostArm.renderOrder = 5; st.g.add(st.ghostArm); }
      st.ghostArm.geometry = CORE(Pz.cells[h].base); st.ghostArm.position.set(LX(h), 1.6, LZ(h)); st.ghostArm.scale.set(1.02, 1, 1.02); st.ghostArm.rotation.y = -(z.rot[h] + 1) * PI / 2; st.ghostArm.visible = true; st.ghostArm.material.color.setHex(f.on[h] ? 0x9dffc8 : 0xa9b8c8);
    }
    setMarks(marks); lightCells(cells);
  }
  function relayView(dt, t) {
    const z = G.pz, Pz = z.P, k = 1 - Math.exp(-dt * 14), c = new T.Color();
    st.links.forEach((L, i) => {
      if (!L) return;
      L.g.rotation.y += (-L.rot * PI / 2 - L.g.rotation.y) * k;
      const on = L.lit && t >= L.at ? 1 : 0; if (on && !L.was) L.pop = 1; L.was = on; L.pop = Math.max(0, (L.pop || 0) - dt * 3); L.on += (on - L.on) * k;
      const wave = Math.pow(0.5 + 0.5 * Math.sin(t * 5 - z.flow.step[i] * 1.25), 3), w = st.fin ? 1 : 0.62 + 0.38 * wave;
      c.setHex(st.fin ? 0x9dffc8 : strong(L.left)); L.core.material.color.setHex(Pz.cells[i].turn ? 0x2b3a49 : 0x1a222b).lerp(c, L.on * w); if (L.pop > 0) L.core.material.color.lerp(colOf(0xffffff), L.pop * 0.7);
      L.gl.material.color.copy(c); L.gl.material.opacity = L.on * (0.12 + 0.05 * L.left + 0.22 * wave) + L.pop * 0.5;
    });
    for (const b of st.boosters || []) {
      const on = !!z.flow.on[b.i] && t >= st.due[b.i]; if (on && !b.on) { A.play('lead'); shock(LX(b.i), LZ(b.i), COL.cyan, C * 2.4, 0.8); puff(LX(b.i), 5, LZ(b.i), { n: 20, col: 0x9ff3ff, size: 2, life: 0.8, jit: 12, drag: 2 }); if (!z.done && !st.fin) callout('Signal boosted!', '#5ef0ff'); }
      b.on = on; b.k += ((on ? 1 : 0) - b.k) * k; b.gl.material.opacity = b.k * (0.5 + 0.2 * Math.sin(t * 5)); b.coils.forEach((m, j) => m.material.color.setHex(0x3a4854).lerp(colOf(0xb8f8ff), b.k * (0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 6 - j * 1.4), 2))));
    }
    let sync = false; for (const e of st.dishList) { const i = +e.id.slice(1), on = !!z.flow.on[i] && t >= st.due[i]; if (on !== e.on) { e.on = on; sync = true; if (on) { A.play('dock'); shock(LX(i), LZ(i), COL.green, C * 2, 0.7); column(LX(i), LZ(i), COL.green, 4, 40, 1.1); if (!st.fin) callout(`Dish ${Pz.dishes.filter(q => z.flow.on[q]).length} of ${Pz.dishes.length}`, '#7dffb2'); } } }
    if (sync) ents(Pz.cells.map((q, i) => ({ q, i })).filter(o => 'AR#'.includes(o.q.c)).map(({ q, i }) => { const p = cpos(cx(i), cy(i)), d = st.dishList.find(e => e.id === 'c' + i); return d || { id: 'c' + i, kind: q.c === 'A' ? 'src' : 'rock', x: p.x, z: p.z, seed: i }; }), false);
    if (z.winAt >= 0 && t >= z.winAt && !st.fin) relayFinale();
  }
  /* Bright beads of signal running along the links, and the "links left" dots. */
  function relayFlowDots(t) {
    const z = G.pz, f = z.flow; if (!f) return;
    f.on.forEach((v, i) => {
      if (!v || t < st.due[i]) return;
      const a = f.from[i];
      if (a >= 0) { const L = st.links[i] ? f.left[i] + 1 : 4, q0 = (t * 1.5) % 1, c = colOf(st.fin ? 0xbfffe0 : strong(Math.min(4, L))); for (let k = 0; k < 2; k++) { const q = (q0 + k / 2) % 1; st.dots.put(LX(a) + (LX(i) - LX(a)) * q, 2.4, LZ(a) + (LZ(i) - LZ(a)) * q, c, 0.35 + 0.15 * L, 2.0 + 0.35 * L); } }
      if (st.links[i] && !st.fin) for (let k = 0; k < 4; k++) st.dots.put(LX(i) - 3.9 + k * 1.35, 1.2, LZ(i) + 4.15, colOf(k < f.left[i] ? strong(f.left[i]) : 0x2c3f50), k < f.left[i] ? 1.5 : 0.9, 1.9);
    });
  }
  function relayClick(x, y) {
    const z = G.pz, Pz = z.P; if (z.done || !st || st.fin || z.winAt >= 0 || x < 0 || y < 0 || x >= Pz.w || y >= Pz.h) return;
    const i = y * Pz.w + x, c = Pz.cells[i];
    if (!c.turn) { if (c.base || c.c === 'x' || c.c === 'B') { A.play('blocked'); toast(c.c === 'x' ? 'That link is burnt out. Find a way round it.' : c.c === 'B' ? 'A booster: it sends the signal on at full strength, all four ways.' : 'That link is bolted down.'); } return; }
    z.hist.push(z.rot.slice()); z.rot[i]++; z.moves++; z.tip = -1; A.play('cell'); puff(LX(i), 1.5, LZ(i), { n: 7, col: 0xffe0a0, size: 1.2, life: 0.35, jit: 10, drag: 3 });
    const won = relayDraw(false), f = z.flow;
    if (f.fade.length && !z.saidFade) { z.saidFade = true; callout('The signal fades out here', '#ffb36a'); }
    if (won) z.winAt = z.settled + 0.25;
  }
  function relayHint() {
    const z = G.pz, H = z.def.hints || []; if (z.done || !st || st.fin || z.winAt >= 0) return;
    const idea = z.hintIdx < H.length ? H[z.hintIdx] : ''; z.hintIdx++;
    const s = B.relaySolve(z.P, 12, z.rot);
    if (!s) { hintBox('Hint', (idea ? idea + ' ' : '') + 'If it’s in a tangle, Reset (R) puts every link back.'); return; }
    // Start with a link the signal is already pointing at.
    const f = z.flow, touch = i => f.on[i] || [0, 1, 2, 3].some(d => { const x = cx(i) + B.DX[d], y = cy(i) + B.DY[d], j = y * st.w + x; return x >= 0 && y >= 0 && x < st.w && y < st.h && f.on[j] && (B.relayMask(z.P, z.rot, j) & (1 << ((d + 2) % 4))); });
    const [i, n] = s.plan.slice().sort((a, b) => (touch(b[0]) - touch(a[0])) || f.step[a[0]] - f.step[b[0]])[0];
    z.tip = i; relayMarks(); hintBox('Turn the gold link' + (n > 1 ? ` ${n} times` : ''), `${s.clicks} turn${s.clicks > 1 ? 's' : ''} to finish from here.${idea ? ' Idea: ' + idea : ''}`);
  }
  function relayFinale() {
    const z = G.pz, Pz = z.P;
    finale(2.8, (p, dt, t) => {
      const f = st.fin; st.uni.uB.value.x = 1.2 * (1 - p); st.uni.uB.value.y = p * 12;
      once(f, 'a', p > 0.01, () => { callout('Relay online!', '#7dffb2'); A.play('sling2'); });
      Pz.dishes.forEach((i, k) => once(f, 'd' + k, p > 0.15 + k * 0.14, () => { A.play('gate', 0.4 + k * 0.3); column(LX(i), LZ(i), COL.green, 5, 130, 1.8); shock(LX(i), LZ(i), COL.cyan, C * 3, 0.9); puff(LX(i), 6, LZ(i), { n: 22, col: 0xbfffe0, size: 2.4, life: 1.2, v: [0, 26, 0], jit: 7, drag: 0.6 }); }));
      once(f, 'b', p > 0.6, () => A.play('saved'));
    });
  }
  const relayUse = () => { const z = G.pz; if (z.curCell === null) { setCursor(z.P.turn[0]); relayMarks(); } else relayClick(cx(z.curCell), cy(z.curCell)); };
  X.on.relay = {
    key(code) { if (!live()) return false; if (st.fin) return code !== 'KeyP' && code !== 'Escape' ? skipFinale() : false; if (code === 'KeyH') { relayHint(); return true; } if (code === 'KeyE') return X.on.relay.action(); return false; },
    dir(d) { if (!live() || st.fin) return true; const z = G.pz; z.hover = -1; setCursor(jump(z.P.turn, z.curCell, d)); relayMarks(); return true; },
    action() { if (!live()) return false; if (!skipFinale()) { G.pz.hover = -1; relayUse(); } return true; },
    undo() { const z = G.pz; if (!live() || st.fin || z.winAt >= 0 || !z.hist.length) return true; z.rot = z.hist.pop(); z.moves = Math.max(0, z.moves - 1); z.tip = -1; A.play('ui'); relayDraw(false); return true; },
    reset() { const z = G.pz; if (!live() || st.fin || z.winAt >= 0) return true; z.rot = B.relayStart(z.P); z.hist = []; z.moves = 0; z.tip = -1; A.play('ui'); relayDraw(false); return true; },
    pointer(e) { if (!live()) return false; if (skipFinale()) return true; const i = cellOf(e); if (i >= 0) { setCursor(null); G.pz.hover = e.pointerType === 'touch' ? -1 : i; relayClick(cx(i), cy(i)); } return true; },
    move(e) { if (!live() || st.fin || e.pointerType === 'touch') return true; const z = G.pz, i = cellOf(e), t = i >= 0 && z.P.cells[i].turn; X.canvasEl.style.cursor = t ? 'pointer' : ''; if (z.hover !== (t ? i : -1)) { z.hover = t ? i : -1; if (t) setCursor(null); relayMarks(); } return true; },
  };

  /* ================= MIRROR ================= */
  const LIGHT = [0xffdf8c, 0xff5548, 0x4cf08a, 0x5a9cff], SYMBOL = ['dia', 'tri', 'dot', 'sq'], PLATE = ['rgba(80,72,48,0.94)', 'rgba(190,40,32,0.95)', 'rgba(20,130,66,0.95)', 'rgba(36,92,214,0.95)'];
  function startMirror(def) {
    const z = G.pz, Pz = B.mirrorParse(def), sol = B.mirrorSolve(Pz);
    Object.assign(z, { P: Pz, ms: B.mirrorStart(Pz), hist: [], unit: 'flips', par: sol ? sol.clicks : 9, hover: -1, curCell: null, tip: -1, queue: [], shownMelt: 0, winAt: -1 });
    openStage(def, Pz.w, Pz.h, def.scene === 'prism' ? 6 : 5);
    z.trace = B.mirrorTrace(Pz, z.ms);
    mirrorEnts(true);
    // Ice. A frozen piece uses the shared crystal; plain ice is a cluster of its own.
    st.ice = Pz.ice.map((i, k) => {
      const frozen = Pz.frozen.includes(k), gl = Pz.glass[k], o = { i, k, gl, frozen, melt: 0, heat: 0, x: LX(i), z: LZ(i) };
      if (frozen) { const g = ent('c' + i); o.g = g; o.box = g.userData.box; o.piece = g.children[0]; o.mat = o.box.children[0].material; o.y0 = o.piece.position.y; if (gl) { o.mat.color.setHex([0, 0xff9a90, 0x9dffc0, 0x9cc4ff][gl]); o.mat.emissive.setHex([0, 0x5a120c, 0x0c4a22, 0x102f7a][gl]); } }
      else {
        o.box = new T.Group(); o.box.position.set(o.x, 0, o.z); st.g.add(o.box);
        o.layers = [1, 0.76, 0.5].map((s, n) => { const m = new T.Mesh(keep('iceblock', () => { const g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let q = 0; q < p.count; q++) { const v = [p.getX(q), p.getY(q), p.getZ(q)].map(a => Math.sign(a) * Math.pow(Math.abs(a), 0.55)), k2 = 0.9 + 0.2 * K.fbm(v[0] * 2 + 9, v[2] * 2 + v[1] + 9, 64, 2, 8); p.setXYZ(q, v[0] * k2 * C * 0.37, (v[1] * 0.5 + 0.5) * k2 * C * 0.5, v[2] * k2 * C * 0.37); } g.computeVertexNormals(); return g; }), new T.MeshStandardMaterial({ color: [0xdaf2ff, 0xa8dcff, 0x7cc4ff][n], transparent: true, opacity: [0.34, 0.36, 0.6][n], roughness: 0.1, emissive: 0x0d3850, depthWrite: false })); m.scale.setScalar(s); o.box.add(m); return m; });
        o.box.add(new T.Mesh(kept.iceblock, K.fresnel(0xc8f0ff, 2.2, 0.9)));
      }
      if (def.scene === 'prism') { o.badge = badge(SYMBOL[gl], '#fff', 5.6, PLATE[gl]); o.badge.position.set(o.x, 11.5, o.z); const r = K.flatRing(C * 0.48, LIGHT[gl], 1.2); r.position.set(o.x, 0.2, o.z); st.g.add(r); o.ring = r; }
      return o;
    });
    // The prism: a glass cube with crossed coloured layers, like the one inside a projector.
    Pz.prisms.forEach(i => {
      const g = new T.Group(); g.position.set(LX(i), 0, LZ(i)); st.g.add(g); st.prism = g;
      g.add(new T.Mesh(cyl(4.6, 5.2, 1.2, 28), new T.MeshStandardMaterial({ color: 0x3a2f5c, roughness: 0.7, metalness: 0.2 })));
      const cube = new T.Mesh(box(6.2, 6.2, 6.2), new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false })); cube.position.y = 3.8; g.add(cube);
      const edge = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(6.2, 6.2, 6.2)), new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, toneMapped: false })); edge.position.y = 3.8; g.add(edge);
      [[1, PI / 4], [3, -PI / 4]].forEach(([c, a]) => { const m = new T.Mesh(new T.PlaneGeometry(8.6, 6.1), glowMat(LIGHT[c], 0.34)); m.position.y = 3.8; m.rotation.y = a; g.add(m); });
      const s = K.glowSprite(0xffffff, 20); s.position.y = 4; s.material.opacity = 0.25; g.add(s); st.prismGlow = s;
    });
    st.sprites = Array.from({ length: 24 }, () => { const s = K.glowSprite(0xffffff, 9); s.visible = false; st.g.add(s); return s; });
    st.beadSprites = [];
    st.ghostBar = add(box(C * 0.98, 5, 0.35), glowMat(0x6fc8ff, 0.16), 0, 3.4, 0); st.ghostBar.visible = false;
    st.view = mirrorView; mirrorShow(z.trace, null); mirrorDraw(true);
  }
  function mirrorEnts(snap) {
    const z = G.pz, Pz = z.P, list = [], mi = new Map(Pz.mirrors.map((i, k) => [i, k]));
    for (let i = 0; i < Pz.w * Pz.h; i++) {
      const p = cpos(cx(i), cy(i)), ch = Pz.g[cy(i)][cx(i)], k = Pz.ice.indexOf(i), e = { id: 'c' + i, x: p.x, z: p.z };
      if (ch === 'E') list.push(Object.assign(e, { kind: 'emitter' }));
      else if (ch === '#') list.push(Object.assign(e, { kind: 'rock', seed: i + 3 }));
      else if (k >= 0) { if (Pz.frozen.includes(k)) list.push(Object.assign(e, { kind: 'ice', hit: false })); }
      else if (ch === '*') list.push(Object.assign(e, { kind: 'window', hit: z.trace.bad.has(i) }));
      else if (mi.has(i)) list.push(Object.assign(e, { kind: 'mirror', rot: z.ms.m[mi.get(i)] ? -PI / 4 : PI / 4 }));
      else if (ch === 'F' || ch === 'B') list.push(Object.assign(e, { kind: 'mirror', fixed: true, rot: ch === 'B' ? -PI / 4 : PI / 4 }));
    }
    ents(list, snap);
  }
  /* Corner points of a beam in our group: it only needs a point where it turns or ends. */
  function corners(b) {
    const pts = [], P = b.path;
    P.forEach((c, k) => {
      if (c < 0) { const d = -1 - c, q = P[k - 1]; pts.push([LX(q) + B.DX[d] * C * 1.7, LZ(q) + B.DY[d] * C * 1.7]); return; }
      const a = P[k - 1], n = P[k + 1];
      if (a !== undefined && n !== undefined && n >= 0 && c - a === n - c) return;
      if (a !== undefined && n !== undefined && n < 0 && c - a === B.DX[-1 - n] + B.DY[-1 - n] * st.w) return;
      const stop = n === undefined && b.end !== 'prism' && b.end !== 'loop' ? { ice: 0.30, rock: 0.32, window: 0.28 }[b.end] || 0 : 0;
      let x = LX(c), y = LZ(c); if (stop && a !== undefined) { x -= Math.sign(LX(c) - LX(a)) * C * stop; y -= Math.sign(LZ(c) - LZ(a)) * C * stop; } pts.push([x, y]);
    });
    return pts;
  }
  const same = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; };
  /* Show a trace. from = the trace before it: light that hasn't changed stays, the rest runs out along its new way. */
  function mirrorShow(tr, from) {
    const z = G.pz; z.trace = tr; let k = 0; st.runs = []; const lens = [];
    tr.beams.forEach((b, n) => {
      const pts = corners(b), old = from && from.beams.find(o => o.col === b.col && o.src === b.src && o.path[0] === b.path[0]);
      const keepN = old ? same(old.path, b.path) : 0, held = !from ? 1e9 : old && keepN === b.path.length && keepN === old.path.length ? 1e9 : Math.max(0, (keepN - 1) * C);
      let base = 0; if (b.col) { const par = tr.beams.findIndex((o, q) => q < n && o.src === b.src && o.end === 'prism' && o.path[o.path.length - 1] === b.path[0]); base = par >= 0 ? lens[par] : 0; }
      const run = { segs: [], base, len: 0, held, col: b.col, pts, end: b.end };
      for (let i = 0; i < pts.length - 1; i++) { const m = beamAt(st.beams, k++, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], tr.bad.size && b.end === 'window' ? 0xff7a5a : LIGHT[b.col], 3.5, 6.5), L = m.scale.x; run.segs.push([m, run.len, L]); run.len += L; }
      lens[n] = base + run.len; st.runs.push(run);
    });
    hideFrom(st.beams, k);
    // The light head starts where the first change is.
    let start = 1e9; st.runs.forEach(r => { if (r.held < 1e8) start = Math.min(start, r.base + r.held); });
    st.head = start > 1e8 ? 1e9 : start; st.total = Math.max(1, ...lens);
  }
  /* The board after a flip: goal panel and markers. */
  function mirrorDraw(snap) {
    const z = G.pz, Pz = z.P; if (!st || st.z !== z) return false;
    const tr = z.trace, melt = Pz.melt, n = melt ? Pz.ice.filter((_, k) => (z.shownMelt >> k) & 1).length : tr.lit.size, all = Pz.ice.length;
    setStats(score(z, 'Flips', chips(n, all, tr.bad.size ? '<b class="bd-bad">Too bright for the crew!</b>' : melt ? `Ice melted ${n}/${all}` : `Lit at once ${n}/${all}`)));
    mirrorMarks(); return B.mirrorWon(Pz, z.ms);
  }
  const ghostOff = () => { hideFrom(st.ghosts, 0); st.ghostBar.visible = false; };
  function mirrorMarks() {
    const z = G.pz, Pz = z.P, cells = [], marks = [], h = z.hover >= 0 ? z.hover : z.curCell === null ? -1 : z.curCell; ghostOff();
    if (st.fin) return;
    if (z.tip >= 0) { marks.push({ k: 'ring', x: cx(z.tip), y: cy(z.tip), col: COL.gold, op: 1, s: 1.3, h: 1 }); cells.push([z.tip, COL.gold, 0.9]); }
    z.trace.bad.forEach(i => cells.push([i, COL.red, 1]));
    const k = Pz.mirrors.indexOf(h);
    if (k >= 0 && h !== z.flipped && !z.queue.length && z.winAt < 0) {
      // Where the light would go if you flipped this one. (Not straight after a flip: let the real light be seen.)
      const s = B.mirrorCopy(z.ms); s.m[k] = 1 - s.m[k]; const tr = B.mirrorTrace(Pz, s); let n = 0; cells.push([h, COL.white, 0.4]);
      st.ghostBar.visible = true; st.ghostBar.position.set(LX(h), 3.4, LZ(h)); st.ghostBar.rotation.y = s.m[k] ? -PI / 4 : PI / 4;
      const had = new Set(z.trace.beams.map(b => b.col + ':' + b.path.join()));
      tr.beams.forEach(b => {
        if (had.has(b.col + ':' + b.path.join())) return;
        const old = z.trace.beams.find(o => o.col === b.col && o.src === b.src && o.path[0] === b.path[0]), from = old ? Math.max(0, same(old.path, b.path) - 1) : 0, pts = corners(Object.assign({}, b, { path: b.path.slice(from) }));
        for (let i = 0; i < pts.length - 1; i++) beamAt(st.ghosts, n++, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], tr.bad.size && b.end === 'window' ? COL.red : LIGHT[b.col], 3.6, 5.2, true);
      });
      hideFrom(st.ghosts, n);
      tr.lit.forEach(q => { if (!z.trace.lit.has(q) || Pz.melt) cells.push([Pz.ice[q], tr.bad.size && Pz.melt ? COL.amber : COL.green, 1]); });
      tr.dim.forEach(q => { if (!z.trace.dim.has(q)) { cells.push([Pz.ice[q], COL.amber, 0.7]); marks.push({ k: 'x', x: cx(Pz.ice[q]), y: cy(Pz.ice[q]) + 0.0, col: COL.amber, op: 0.9, h: 9 }); } });
      tr.bad.forEach(i => { cells.push([i, COL.red, 1]); marks.push({ k: 'x', x: cx(i), y: cy(i), col: COL.red, op: 1, h: 9 }); });
      if (!Pz.melt) z.trace.lit.forEach(q => { if (!tr.lit.has(q)) cells.push([Pz.ice[q], COL.red, 0.7]); });
    }
    setMarks(marks); lightCells(cells);
  }
  function mirrorClick(x, y) {
    const z = G.pz, Pz = z.P; if (z.done || !st || st.fin || z.winAt >= 0) return;
    const i = y * Pz.w + x, k = x >= 0 && y >= 0 && x < Pz.w && y < Pz.h ? Pz.mirrors.indexOf(i) : -1;
    if (k < 0) { if (x >= 0 && y >= 0 && x < Pz.w && y < Pz.h) { const c = Pz.g[y][x], say = { F: 'That mirror is fixed in place.', B: 'That mirror is fixed in place.', P: 'The prism: red turns left, green goes straight on, blue turns right.', '*': 'The crew’s window. Keep the light off it.' }[c]; if (say) { A.play('blocked'); toast(say); } } return; }
    if (z.queue.length) { z.click = [x, y]; return; }   // still melting: flip as soon as it's done
    z.hist.push({ ms: B.mirrorCopy(z.ms), moves: z.moves }); const r = B.mirrorFlip(Pz, z.ms, k); z.ms = r.st; z.moves++; z.tip = -1; z.flipped = i; A.play('cell');
    puff(LX(i), 3, LZ(i), { n: 8, col: 0xffe9b0, size: 1.3, life: 0.4, jit: 10, drag: 3 });
    const hadBad = z.trace.bad.size; z.queue = r.steps.slice(); mirrorNext(); z.hadBad = hadBad; mirrorEnts(false); mirrorDraw(false);
  }
  /* Play the next step: the light runs out, then whatever it reaches melts. */
  function mirrorNext() {
    const z = G.pz, s = z.queue[0], old = z.trace; mirrorShow(s.trace, old); mirrorEnts(false);
    z.phase = 'run'; z.phaseT = 0;
  }
  function mirrorView(dt, t) {
    const z = G.pz, Pz = z.P, U = st.uni;
    if (st.head < 1e8) { st.head += dt * 190; if (st.head > st.total + 1) st.head = 1e9; }
    let n = 0;
    st.runs.forEach(r => {
      const cut = r.held > 1e8 ? 1e9 : Math.max(r.held, st.head - r.base);
      r.segs.forEach(([m, a, L]) => { m.visible = cut > a; m.material.uniforms.uCut.value = cut - a > L ? 1e9 : cut - a; m.material.uniforms.uAmp.value = st.fin ? 1.3 : 1; });
      r.pts.forEach((p, i) => { const d = i ? r.segs[i - 1][1] + r.segs[i - 1][2] : 0, s = st.sprites[n]; if (cut < d - 0.1 || !s || (i === r.pts.length - 1 && r.end === 'space')) return; n++; s.visible = true; s.position.set(p[0], 3.6, p[1]); s.material.color.setHex(LIGHT[r.col]); const e = i === r.pts.length - 1 ? 14 : 8; s.scale.set(e, e, 1); s.material.opacity = 0.65 + 0.15 * Math.sin(t * 9 + i); });
    });
    for (let i = n; i < st.sprites.length; i++) st.sprites[i].visible = false;
    // Coloured beams carry their own shape along them, so you never need the colour alone.
    let q = 0; for (const r of st.runs) { if (!r.col || st.head < 1e8) continue; const s = st.beadSprites[q] || (st.beadSprites[q] = badge(SYMBOL[r.col], '#fff', 3.6, PLATE[r.col])); s.material.map = textTex(SYMBOL[r.col], '#fff', PLATE[r.col]); s.visible = true; const d = (t * 16 + q * 7) % r.len, g = r.segs.find(v => d <= v[1] + v[2]) || r.segs[r.segs.length - 1], f = (d - g[1]) / g[2], i = r.segs.indexOf(g); s.position.set(r.pts[i][0] + (r.pts[i + 1][0] - r.pts[i][0]) * f, 5, r.pts[i][1] + (r.pts[i + 1][1] - r.pts[i][1]) * f); q++; }
    for (let i = q; i < st.beadSprites.length; i++) st.beadSprites[i].visible = false;
    if (st.prismGlow) { const on = z.trace.beams.some(b => b.end === 'prism'); U.uB.value.x += ((on ? 1 + (st.fin ? 2.5 : 0) : 0) - U.uB.value.x) * Math.min(1, dt * 4); st.prismGlow.material.opacity = 0.18 + 0.35 * U.uB.value.x; }
    // The melting itself.
    if (z.queue.length) {
      const s = z.queue[0]; z.phaseT += dt;
      if (z.phase === 'run' && st.head >= 1e8) {
        z.phase = s.melted.length ? 'melt' : 'end'; z.phaseT = 0;
        if (s.melted.length) { A.play('burn'); mirrorMarks(); }
        else {
          if (s.trace.bad.size && !z.hadBad) { A.play('warn'); if (!z.saidBad) { z.saidBad = true; callout('Too bright! Move the light', '#ff9d8a'); } }
          if (!Pz.melt) { const was = z.wasLit || 0; if (s.trace.lit.size > was) A.play('dock'); z.wasLit = s.trace.lit.size; }
        }
      }
      if (z.phase === 'melt') {
        const p = Math.min(1, z.phaseT / (calm() ? 0.5 : 0.95));
        s.melted.forEach(k => { const o = st.ice[k]; o.melt = p; if (Math.random() < 0.9) puff(o.x, 2 + p * 3, o.z, { n: 2, col: 0xd8f2ff, size: 4, grow: 8, life: 1.2, spread: 3, v: [0, 9, 0], jit: 4, drag: 0.6, al: 0.26 }); });
        if (p >= 1) { s.melted.forEach(k => { const o = st.ice[k]; z.shownMelt |= 1 << k; A.play('dock'); shock(o.x, o.z, 0xbfe9ff, C * 1.8); puff(o.x, 4, o.z, { n: 30, col: 0xe4f7ff, size: 3, grow: 6, life: 1.1, v: [0, 6, 0], jit: 15, drag: 2, al: 0.4 }); if (!o.frozen && !z.saidMelt) { z.saidMelt = true; callout('Melted! The light shines on', '#bfe9ff'); } }); z.phase = 'end'; }
      }
      if (z.phase === 'end') {
        z.queue.shift();
        if (B.mirrorWon(Pz, z.ms) && (!Pz.melt || z.shownMelt === z.ms.melt)) { z.queue = []; mirrorDraw(false); z.winAt = t + (Pz.melt ? 0.1 : 0.5); }
        else if (z.queue.length) { mirrorNext(); mirrorDraw(false); }
        else { mirrorDraw(false); if (z.click) { const c = z.click; z.click = null; mirrorClick(c[0], c[1]); } }
      }
    }
    // Ice: plain blocks lose a layer at a time; lit pieces glow and steam.
    for (const o of st.ice) {
      const lit = z.trace.lit.has(o.k) && st.head >= 1e8, gone = (z.shownMelt >> o.k) & 1, m = gone ? 1 : o.melt; o.heat += ((lit ? 1 : 0) - o.heat) * Math.min(1, dt * 5);
      if (o.layers) { o.layers.forEach((L, i) => { const q = clamp(m * 3.2 - i, 0, 1); L.visible = q < 1; L.scale.setScalar([1, 0.76, 0.5][i] * (1 - q * 0.45)); L.material.opacity = [0.34, 0.36, 0.6][i] * (1 - q); }); o.box.children[3].visible = m < 0.3; o.box.visible = m < 1; }
      else {
        const k = Pz.melt ? 1 - m : 1 - 0.3 * o.heat; o.box.scale.setScalar(Math.max(0.001, k)); o.box.visible = k > 0.03; if (!Pz.melt) { o.mat.opacity = 0.62 - 0.22 * o.heat; o.mat.emissiveIntensity = 1 + 1.6 * o.heat; if (lit && Math.random() < dt * 14) puff(o.x, 6, o.z, { col: 0xdcefff, size: 3, grow: 7, life: 1.2, spread: 2, v: [0, 8, 0], jit: 2, al: 0.22 }); }
        o.piece.position.y = o.y0 + (st.fin ? st.lift || 0 : 0) + (m >= 1 || o.heat > 0.5 ? Math.sin(t * 2) * 0.3 : 0); o.piece.rotation.y += dt * (0.2 + o.heat + m);
      }
      if (o.badge) { o.badge.position.y = 11.5 + (st.fin ? st.lift || 0 : 0); o.ring.material.opacity = 0.35 + 0.6 * o.heat; }
    }
    if (z.winAt >= 0 && t >= z.winAt && !st.fin) mirrorFinale();
  }
  function mirrorFinale() {
    const z = G.pz, Pz = z.P, pcs = st.ice.filter(o => o.frozen);
    finale(Pz.melt ? 2.4 : 3.0, (p, dt, t) => {
      const f = st.fin; st.lift = ease(clamp((p - 0.15) / 0.7, 0, 1)) * 13;
      once(f, 'a', p > 0.01, () => { callout(Pz.melt ? 'The piece is free!' : 'All the colours at once!', Pz.melt ? '#bfe9ff' : '#ffffff'); A.play('saved'); });
      pcs.forEach((o, k) => once(f, 'p' + k, p > 0.1 + k * 0.1, () => { A.play('gate', 0.3 + k * 0.2); column(o.x, o.z, LIGHT[o.gl], 6, 100, 1.9); shock(o.x, o.z, LIGHT[o.gl], C * 2.6, 0.9); puff(o.x, 4, o.z, { n: 26, col: 0xfff2d0, size: 2.4, life: 1.2, v: [0, 15, 0], jit: 9, drag: 0.8 }); }));
      // Put every colour back together and you get white.
      if (st.prism) once(f, 'w', p > 0.55, () => { const x = st.prism.position.x, y = st.prism.position.z; column(x, y, 0xffffff, 9, 120, 1.4); shock(x, y, 0xffffff, C * 5, 1.1); A.play('sling2'); });
    });
  }
  function mirrorHint() {
    const z = G.pz, H = z.def.hints || []; if (z.done || !st || st.fin || z.winAt >= 0 || z.queue.length) return;
    const idea = z.hintIdx < H.length ? ' Idea: ' + H[z.hintIdx] : ''; z.hintIdx++;
    const s = B.mirrorSolve(z.P, z.ms); if (!s || !s.list.length) { hintBox('Undo first', 'Press Undo (Z), or Reset (R) to start again.' + idea); return; }
    z.tip = z.P.mirrors[s.list[0]]; z.hover = -1; setCursor(null); mirrorMarks(); hintBox('Flip the gold mirror', `${s.clicks} flip${s.clicks > 1 ? 's' : ''} to finish from here.${idea}`);
  }
  function mirrorSet(ms, moves) { const z = G.pz; z.ms = ms; z.moves = moves; z.queue = []; z.click = null; z.tip = -1; z.flipped = -1; z.shownMelt = ms.melt; st.ice.forEach(o => { o.melt = (ms.melt >> o.k) & 1; }); const old = z.trace; mirrorShow(B.mirrorTrace(z.P, ms), old); z.wasLit = z.trace.lit.size; mirrorEnts(false); A.play('ui'); mirrorDraw(false); }
  const mirrorBusy = () => !live() || !!st.fin || G.pz.winAt >= 0;
  X.on.mirror = {
    key(code) { if (!live()) return false; if (st.fin) return code !== 'KeyP' && code !== 'Escape' ? skipFinale() : false; if (code === 'KeyH') { mirrorHint(); return true; } if (code === 'KeyE') return X.on.mirror.action(); return false; },
    dir(d) { if (mirrorBusy()) return true; const z = G.pz; z.hover = -1; z.flipped = -1; setCursor(jump(z.P.mirrors, z.curCell, d)); mirrorMarks(); return true; },
    action() { if (!live()) return false; if (skipFinale()) return true; const z = G.pz; z.hover = -1; if (z.curCell === null) { setCursor(z.P.mirrors[0]); mirrorMarks(); } else mirrorClick(cx(z.curCell), cy(z.curCell)); return true; },
    undo() { const z = G.pz; if (mirrorBusy() || !z.hist.length) return true; const h = z.hist.pop(); mirrorSet(h.ms, h.moves); return true; },
    reset() { const z = G.pz; if (mirrorBusy()) return true; z.hist = []; mirrorSet(B.mirrorStart(z.P), 0); return true; },
    pointer(e) { if (!live()) return false; if (skipFinale()) return true; const i = cellOf(e); if (i >= 0) { setCursor(null); G.pz.hover = e.pointerType === 'touch' ? -1 : G.pz.P.mirrors.includes(i) ? i : -1; mirrorClick(cx(i), cy(i)); } return true; },
    move(e) { if (!live() || st.fin || e.pointerType === 'touch') return true; const z = G.pz, i = cellOf(e), m = i >= 0 && z.P.mirrors.includes(i); X.canvasEl.style.cursor = m ? 'pointer' : ''; if (z.hover !== (m ? i : -1)) { z.hover = m ? i : -1; z.flipped = -1; if (m) setCursor(null); mirrorMarks(); } return true; },
  };
  // The Hint button calls main.js directly, so signal and light boards answer it here first.
  $('#b-hint').addEventListener('click', e => { const h = G.pz && live() && { relay: relayHint, mirror: mirrorHint }[G.pz.type]; if (h) { e.stopImmediatePropagation(); h(); } }, true);

  /* ---------- FIT (jigsaw) ---------- */
  function startFit(def) {
    const z = G.pz, Pz = B.fitParse(def);
    z.P = Pz; z.fs = B.fitStart(Pz); z.rots = (def.start || Pz.pieces.map(() => 0)).slice(); z.held = null; z.ghost = null; z.hist = [];
    boardOpen(def, Pz.w, Math.max(Pz.h, 6), 9);
    z.trayX = Pz.w + 1;
    $('#b-rot').classList.remove('hidden');
    fitDraw(true);
  }
  function traySlot(k) { const z = G.pz; return { x: z.trayX + (k % 2) * 4.5, y: Math.floor(k / 2) * 3.2 }; }
  function fitDraw(snap) {
    const z = G.pz, Pz = z.P, list = [];
    for (let y = 0; y < Pz.h; y++) for (let x = 0; x < Pz.w; x++) { const t = Pz.g[y][x]; if (t !== '.') { const p = cpos(x, y); list.push({ id: 'g' + x + '_' + y, kind: 'cell', t, x: p.x, z: p.z }); } }
    Pz.pieces.forEach((pc, k) => {
      const placed = z.fs.placed[k], held = z.held === k;
      const r = placed ? placed.r : z.rots[k], cells = B.fitRotate(pc, r);
      let ax, ay, yy = 0.6;
      if (placed) { ax = placed.x; ay = placed.y; }
      else if (held && z.ghost) { ax = z.ghost.x; ay = z.ghost.y; yy = 3.5; }
      else { const s = traySlot(k); ax = s.x; ay = s.y; yy = held ? 3 : 0.6; }
      const p = cpos(ax, ay);
      list.push({ id: 'p' + k, kind: 'piece', cells, x: p.x, z: p.z, y: yy, sel: held });
    });
    S.boardEntities(list, snap);
    const done = z.fs.placed.filter(Boolean).length;
    setStats(`Pieces placed <b>${done}/${Pz.pieces.length}</b><span> · </span>Wrong placements <b>${z.mistakes}</b>`);
  }
  function fitPick(k) { const z = G.pz; if (z.done) return; if (z.fs.placed[k]) { z.hist.push(JSON.stringify(z.fs.placed)); z.rots[k] = z.fs.placed[k].r; z.fs.placed[k] = null; } z.held = k; A.play('ui'); fitDraw(false); }
  function fitRotate() { const z = G.pz; if (z.held === null) { toast('Pick up a piece first.'); return; } z.rots[z.held] = (z.rots[z.held] + 1) % 4; A.play('choice'); fitDraw(false); }
  function fitPlace() {
    const z = G.pz; if (z.held === null || !z.ghost) return;
    const k = z.held, why = B.fitCheck(z.P, z.fs, k, z.ghost.x, z.ghost.y, z.rots[k]);
    if (why === 'coast') { z.mistakes++; A.play('blocked'); S.shake(0.4); toast('The coastline doesn’t match: land must sit on land, ocean on ocean.', 'warn'); fitDraw(false); return; }
    if (why) { A.play('blocked'); return; }
    z.hist.push(JSON.stringify(z.fs.placed));
    z.fs.placed[k] = { x: z.ghost.x, y: z.ghost.y, r: z.rots[k] }; z.held = null; A.play('dock');
    fitDraw(false);
    if (B.fitWon(z.P, z.fs)) { A.play('saved'); setTimeout(() => G.pz === z && winPuzzle(), 600); }
  }
  function fitHover(x, y) {
    const z = G.pz; if (z.held === null) return;
    const cells = B.fitRotate(z.P.pieces[z.held], z.rots[z.held]);
    const w = Math.max(...cells.map(c => c.x)) + 1, h = Math.max(...cells.map(c => c.y)) + 1;
    const gx = x - Math.floor((w - 1) / 2), gy = y - Math.floor((h - 1) / 2);
    if (x < 0 || y < 0 || x >= z.P.w + 1 || y >= z.P.h + 1) { if (z.ghost) { z.ghost = null; fitDraw(false); } return; }
    if (!z.ghost || z.ghost.x !== gx || z.ghost.y !== gy) { z.ghost = { x: gx, y: gy }; fitDraw(false); }
  }
  function fitClick(x, y) {
    const z = G.pz, Pz = z.P;
    // Clicked a tray piece?
    for (let k = 0; k < Pz.pieces.length; k++) {
      if (z.fs.placed[k]) continue;
      const s = traySlot(k), cells = B.fitRotate(Pz.pieces[k], z.rots[k]);
      if (cells.some(c => Math.round(s.x + c.x) === x && Math.round(s.y + c.y) === y) || (x >= s.x - 0.5 && x <= s.x + 3.5 && y >= s.y - 0.5 && y <= s.y + 2.5)) { if (z.held === k) { fitRotate(); } else { z.held = k; z.ghost = null; A.play('ui'); fitDraw(false); } return; }
    }
    if (z.held !== null) { fitHover(x, y); fitPlace(); return; }
    // Clicked a placed piece? Lift it.
    const occ = B.fitOccupancy(Pz, z.fs, -1);
    if (x >= 0 && y >= 0 && x < Pz.w && y < Pz.h && occ[y * Pz.w + x] >= 0) fitPick(occ[y * Pz.w + x]);
  }

  return { startSlide, slideDraw, slideMove, stepSlide, slideUndo, slideCheck, slideHint, startRelay, relayDraw, relayClick, startMirror, mirrorDraw, mirrorClick, startFit, fitDraw, fitPick, fitRotate, fitPlace, fitHover, fitClick };
  };
})();
