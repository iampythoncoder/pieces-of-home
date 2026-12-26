/* PIECES OF HOME — Into the Crack: the first puzzle. A flight down the split in the Earth's crust, over the
 * molten core. Rows of gates are shaped like real places; fly through the one that matches the gold shape.
 * There's no way to fail: a wrong gate bounces you back and closes. Rows are in puz-action.js.
 * The canyon is one moving mesh whose whole shape is worked out in its shader, so it never runs out. */
(function () {
  'use strict';
  const SG = window.SG; SG.Play = SG.Play || {};
  SG.Play.gap = function (X) {
  const { $, G, S, A, clamp, toast, showTipBox, winPuzzle, endBriefing, hyp, isTouch } = X, PI = Math.PI;
  const NAME = { australia: 'Australia', africa: 'Africa', southAmerica: 'South America', greenland: 'Greenland', madagascar: 'Madagascar' };
  const FIRST = 520, STEP = 340, BOX = [23, 13], calm = () => !!X.settings.reduce, io = p => { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); }, lerp = (a, b, k) => a + (b - a) * k;
  /* The middle of the crack, s units along it. The shader below uses the same curve. */
  const cx = s => 20 * Math.sin(s / 190) + 7 * Math.sin(s / 83), cy = s => 7 * Math.sin(s / 150);
  let st = null, hooked = false;

  const NOISE = `float h1(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(h1(i), h1(i+vec3(1,0,0)), f.x), mix(h1(i+vec3(0,1,0)), h1(i+vec3(1,1,0)), f.x), f.y), mix(mix(h1(i+vec3(0,0,1)), h1(i+vec3(1,0,1)), f.x), mix(h1(i+vec3(0,1,1)), h1(i+vec3(1,1,1)), f.x), f.y), f.z); }`;
  const CAN_VS = `uniform float uS; varying vec3 vW; varying vec3 vN; varying vec3 vL; ${NOISE}
    vec3 wall(float q, float s){ float a = abs(q), g = sign(q); vec2 p = a < 0.28 ? vec2(a / 0.28 * 30.0, -36.0) : a < 0.80 ? mix(vec2(30.0, -36.0), vec2(47.0, 60.0), (a - 0.28) / 0.52) : mix(vec2(47.0, 60.0), vec2(420.0, 52.0), (a - 0.80) / 0.20);
      float w = smoothstep(0.24, 0.36, a) * smoothstep(0.90, 0.78, a), n = n3(vec3(s * 0.022, p.y * 0.030, g * 7.0)), m = n3(vec3(s * 0.075, p.y * 0.085, g * 3.0 + 9.0)), l = n3(vec3(s * 0.016 + 3.0, floor(p.y * 0.13 + n * 2.0), g));
      p.x -= w * ((n - 0.45) * 26.0 + (m - 0.5) * 9.0 + (l - 0.5) * 7.0) - w * 5.0; p.y += (1.0 - w) * step(0.5, a) * ((n3(vec3(s * 0.02, p.x * 0.02, 5.0)) - 0.5) * 22.0 + (m - 0.5) * 5.0) + (1.0 - smoothstep(0.2, 0.3, a)) * (m - 0.5) * 3.0;
      return vec3(p.x * g + 20.0 * sin(s / 190.0) + 7.0 * sin(s / 83.0), p.y + 7.0 * sin(s / 150.0), -s); }
    void main(){ float s = position.y + uS, q = position.x; vec3 p = wall(q, s), a = wall(q + 0.006, s) - p, b = wall(q, s + 1.2) - p; vN = normalize(cross(a, b)); vL = vec3(q, p.y - 7.0 * sin(s / 150.0), s); vW = (modelMatrix * vec4(p, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`;
  const CAN_FS = `uniform float uT, uFog, uDawn; uniform vec3 uSun; varying vec3 vW; varying vec3 vN; varying vec3 vL; ${NOISE}
    vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
    float crack(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = h2(i + g); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }
    void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.0) n = -n; float s = vL.z, y = vL.y, a = abs(vL.x);
      vec3 q = vec3(s * 0.22, y * 0.55, vL.x * 40.0); float d = n3(q), d2 = n3(q * 3.1), e = 0.5; vec3 bump = vec3(0.0, n3(q + vec3(0.0, e, 0.0)) - d, n3(q + vec3(e, 0.0, 0.0)) - d) * 0.9 + vec3(0.0, n3(q * 3.1 + vec3(0.0, e, 0.0)) - d2, n3(q * 3.1 + vec3(e, 0.0, 0.0)) - d2) * 0.5; n = normalize(n - bump);
      float bands = n3(vec3(y * 0.32 + n3(vec3(s * 0.02, y * 0.05, 2.0)) * 5.0, 3.0, 1.0)), rough = 0.55 + 0.35 * d2; vec3 rock = mix(vec3(0.085, 0.052, 0.040), vec3(0.27, 0.165, 0.10), bands) * (0.55 + 0.75 * d); rock = mix(rock, vec3(0.36, 0.30, 0.24), smoothstep(0.72, 0.80, bands) * 0.6); rock = mix(rock, vec3(0.045, 0.060, 0.040) * (0.6 + d), smoothstep(48.0, 58.0, y));
      vec3 L = normalize(mix(uSun, vec3(0.05, 0.22, -1.0), uDawn)); float nl = max(dot(n, L), 0.0); vec3 h = normalize(L + v); float al = rough * rough, nh = max(dot(n, h), 0.0), D = al * al / (3.1416 * pow(nh * nh * (al * al - 1.0) + 1.0, 2.0) + 1e-4), sky = 0.5 + 0.5 * n.y;
      float open = smoothstep(-30.0, 60.0, y); vec3 c = rock * (nl * vec3(3.4, 2.7, 2.0) * open + sky * vec3(0.16, 0.22, 0.36) * (0.25 + open)) + vec3(1.0, 0.85, 0.65) * D * 0.05 * nl * open;
      float up = exp(-(y + 36.0) / 21.0), fl = 0.75 + 0.35 * n3(vec3(s * 0.05, uT * 1.3, 4.0)); c += rock * vec3(5.2, 1.25, 0.18) * up * (0.35 + 0.65 * max(-n.y * 0.5 + 0.6, 0.0)) * fl;
      float seam = smoothstep(0.045, 0.0, abs(n3(vec3(s * 0.045, y * 0.07, a * 9.0)) - 0.5)) * smoothstep(30.0, -30.0, y); c += vec3(1.0, 0.24, 0.03) * seam * (0.6 + 0.8 * up) * fl;
      if (a < 0.30) { vec2 p = vec2(vL.x * 9.0, s * 0.035 - uT * 0.05); p += 0.25 * vec2(n3(vec3(p * 2.0, uT * 0.12)), n3(vec3(p * 2.0, 5.0 + uT * 0.12))); float k = crack(p), f = crack(p * 2.7 + 3.0); float hot = smoothstep(0.24, 0.0, k) + 0.4 * smoothstep(0.14, 0.0, f); vec3 lava = mix(vec3(0.05, 0.012, 0.006), vec3(1.0, 0.24, 0.02), clamp(hot, 0.0, 1.0)) + vec3(1.0, 0.65, 0.22) * pow(clamp(hot, 0.0, 1.4), 3.0) * 0.9; c = mix(lava * 1.25 * fl, c, smoothstep(0.255, 0.30, a)); }
      float z = length(cameraPosition - vW), fog = 1.0 - exp(-pow(z / uFog, 1.6)); vec3 fc = mix(vec3(0.42, 0.115, 0.03), mix(vec3(0.10, 0.085, 0.13), vec3(1.05, 0.44, 0.17), uDawn), smoothstep(-20.0, 55.0, y)); c = mix(c, fc, fog * max(smoothstep(300.0, 60.0, a * 47.0), uDawn)); gl_FragColor = vec4(sqrt(max(c, 0.0)), 1.0); }`;
  const NET_FS = `uniform float uT, uK; uniform vec3 uG[3]; varying vec2 vU; void main(){ vec2 p = vU / 5.2; vec2 r = vec2(1.0, 1.732), a = mod(p, r) - r * 0.5, b = mod(p - r * 0.5, r) - r * 0.5, g = dot(a, a) < dot(b, b) ? a : b; g = abs(g); float e = 0.5 - max(dot(g, normalize(r)), g.x), l = smoothstep(0.055, 0.0, e), k = 1.0; for (int i = 0; i < 3; i++) if (uG[i].z > 0.0) k *= smoothstep(uG[i].z * 1.02, uG[i].z * 1.25, length(vU - uG[i].xy));
      float w = 0.5 + 0.5 * sin(length(vU) * 0.35 - uT * 5.0), f = smoothstep(46.0, 26.0, length(vU * vec2(1.0, 1.35))); gl_FragColor = vec4(vec3(0.25, 0.75, 1.0) * (l * (0.35 + 0.65 * w) + 0.035) * k * f * uK, 1.0); }`;
  const FILL_FS = `uniform float uT, uK, uHot; uniform vec3 uC; varying vec2 vU; void main(){ float a = 0.5 + 0.5 * sin(vU.x * 9.0 + uT * 2.0 + 2.0 * sin(vU.y * 6.0 - uT * 1.4)), b = 0.5 + 0.5 * sin(vU.y * 34.0 - uT * 5.0); gl_FragColor = vec4(uC * (0.10 + 0.13 * a + 0.06 * b + 0.30 * uHot) * uK, 1.0); }`;
  const RING_FS = `uniform float uT, uK, uHot; uniform vec3 uC; varying vec2 vU; void main(){ float d = abs(vU.y - 0.5) * 2.0, core = smoothstep(0.30, 0.10, d), glow = pow(1.0 - d, 2.4), run = pow(0.5 + 0.5 * sin(vU.x * 25.13 - uT * 5.0), 6.0); gl_FragColor = vec4((mix(uC, vec3(1.0), 0.65) * core * (0.85 + 0.8 * uHot) + uC * glow * (0.55 + 0.6 * run + 0.7 * uHot)) * uK, 1.0); }`;

  function startGap(def) {
    close(); if (!hooked) { hooked = true; S.onFrame(() => { if (st && (G.pz !== st.z || G.ret || G.showEarth || G.cut || G.scene !== 'puzzle')) close(); }); }
    const z = G.pz, K = S.kit(), T = K.T, root = new T.Group(), own = [], keep = o => { own.push(o); return o; }, L = SG.Landform, add = { transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, side: T.DoubleSide };
    root.position.set(def.at.x, def.at.y, def.at.z + 1500); K.scene.add(root); Object.assign(z, { moves: 0, unit: 'wrong gates', par: def.extra, fin: null, sparks: 0 });
    st = { z, K, T, root, own, t: 0, s: 0, v: 150, x: 0, y: 3, tx: 0, ty: 3, vx: 0, vy: 0, row: 0, kick: 0, intro: calm() ? 0.6 : 2.6, combo: 0, uT: { value: 0 }, next: 260, show: 0 };
    const cols = 88, rows = 170, g = keep(new T.PlaneGeometry(2, rows * 4.4, cols, rows)), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXY(i, p.getX(i), p.getY(i) + rows * 2.2 - 60);
    st.can = new T.Mesh(g, keep(new T.ShaderMaterial({ uniforms: { uS: { value: 0 }, uT: st.uT, uFog: { value: 330 }, uSun: { value: K.sunDir.clone() }, uDawn: { value: 0 } }, vertexShader: CAN_VS, fragmentShader: CAN_FS, side: T.DoubleSide }))); st.can.frustumCulled = false; root.add(st.can);
    // Rows of gates across the crack.
    const vs = 'varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', vr = 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', rnd = (a => () => (a = a * 16807 % 2147483647) / 2147483647)(1 + Math.floor(Math.random() * 1e6));
    st.rows = def.rows.map((r, i) => {
      const o = r[2] || {}, s = FIRST + STEP * i, grp = new T.Group(); grp.position.set(cx(s), cy(s) + 1, -s); root.add(grp);
      const list = [{ k: r[0], ok: true }].concat(r[1].map((k, j) => ({ k, flip: !!(o.flip && j === 0 && k === r[0]) }))), n = list.length, R = n === 2 ? 10 : 8.4; for (let a = n - 1; a > 0; a--) { const b = Math.floor(rnd() * (a + 1)); [list[a], list[b]] = [list[b], list[a]]; }
      const net = new T.Mesh(keep(new T.PlaneGeometry(108, 84)), keep(new T.ShaderMaterial(Object.assign({ uniforms: { uT: st.uT, uK: { value: 0 }, uG: { value: [0, 1, 2].map(() => new T.Vector3()) } }, vertexShader: vs, fragmentShader: NET_FS }, add)))); net.position.z = -0.4; grp.add(net);
      const gates = list.map((q, j) => {
        const x = n === 2 ? [-13, 13][j] : [-18.5, 0, 18.5][j], y = n === 2 ? 0 : [-3, 4.5, -3][j], pts = L.points(q.k, o.turn || 0, q.flip), u = { uT: st.uT, uK: { value: 0 }, uHot: { value: 0 }, uC: { value: new T.Color(0x35b8ff) } }, m = new T.Group(); m.position.set(x, y, 0); m.scale.setScalar(R); grp.add(m);
        m.add(new T.Mesh(keep(new T.ShapeGeometry(L.shape(T, pts))), keep(new T.ShaderMaterial(Object.assign({ uniforms: u, vertexShader: vs, fragmentShader: FILL_FS }, add))))); const ring = new T.Mesh(keep(L.ring(T, pts, 0.085)), keep(new T.ShaderMaterial(Object.assign({ uniforms: u, vertexShader: vr, fragmentShader: RING_FS }, add)))); ring.position.z = 0.03; m.add(ring);
        net.material.uniforms.uG.value[j].set(x, y, R); return Object.assign(q, { x, y, R, u, m, off: 0, hot: 0 });
      });
      return { s, grp, net, gates, k: r[0], turn: o.turn || 0, tries: 0, gone: 0 };
    });
    // A trail of sparks to chase between the gates.
    st.sp = []; st.rows.forEach((r, i) => { const a = i ? r.s - STEP + 70 : 130, b = r.s - 78, n = 13, ph = rnd() * 6; for (let k = 0; k < n; k++) { const q = k / (n - 1), s = lerp(a, b, q); st.sp.push({ s, x: Math.sin(ph + q * 4.4) * 14 * (1 - q * 0.5), y: 2 + Math.cos(ph * 2 + q * 3.6) * 7 * (1 - q * 0.4), on: true }); } });
    const sg = keep(new T.BufferGeometry()); sg.setAttribute('position', new T.BufferAttribute(new Float32Array(st.sp.length * 3), 3)); st.spk = new T.Points(sg, keep(new T.PointsMaterial({ size: 5.2, map: K.tex.dot, color: 0xffcf6a, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }))); st.spk.frustumCulled = false; root.add(st.spk);
    // Boulders hanging in the crack, and embers rising off the lava.
    const N = 130, end = FIRST + STEP * def.rows.length + 300, bo = new T.InstancedMesh(K.rockGeometry(13, 1), K.fragMat('rock'), N), o = new T.Object3D(); bo.frustumCulled = false; st.bo = { m: bo, o, l: Array.from({ length: N }, () => { const s = rnd() * end, a = rnd() * 6.28, near = rnd() < 0.3, d = near ? 1.18 : 1.45 + rnd() * 0.5; return { s, x: Math.cos(a) * 25 * d, y: Math.sin(a) * 19 * d + 3, r: near ? 0.7 + rnd() * 1.4 : 0.6 + Math.pow(rnd(), 2) * 4.4, a: rnd() * 6, w: (rnd() - 0.5) * 1.2 }; }) }; root.add(bo);
    const E = calm() ? 260 : 1500, eg = keep(new T.BufferGeometry()), ep = new Float32Array(E * 3); for (let i = 0; i < E * 3; i++) ep[i] = Math.random(); eg.setAttribute('position', new T.BufferAttribute(ep, 3)); st.em = new T.Points(eg, keep(new T.ShaderMaterial({ uniforms: { uS: { value: 0 }, uT: st.uT, uPx: { value: 700 } }, vertexShader: 'uniform float uS, uT, uPx; varying float vA; void main(){ vec3 q = position; float d = mod(q.z * 420.0 - uS, 420.0), s = uS + d - 24.0, k = fract(q.y + uT * (0.05 + 0.10 * q.x)); vec3 p = vec3((q.x - 0.5) * 66.0 + 5.0 * sin(uT * 1.3 + q.z * 40.0), -36.0 + 92.0 * k, -s); p.x += 20.0 * sin(s / 190.0) + 7.0 * sin(s / 83.0); p.y += 7.0 * sin(s / 150.0); vec4 m = modelViewMatrix * vec4(p, 1.0); vA = (1.0 - k) * smoothstep(420.0, 200.0, d) * (0.5 + 0.5 * sin(uT * 9.0 + q.z * 99.0)); gl_PointSize = clamp((0.35 + 0.7 * fract(q.x * 77.0)) * uPx / max(-m.z, 1.0), 1.0, 22.0); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying float vA; void main(){ float a = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(mix(vec3(1.0, 0.25, 0.04), vec3(1.0, 0.78, 0.4), a) * a * a * vA * 1.3, 1.0); }', transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }))); st.em.frustumCulled = false; root.add(st.em);
    // Two ribbons of light from the tug's engines.
    const W = 44, tg = keep(new T.BufferGeometry()); tg.setAttribute('position', new T.BufferAttribute(new Float32Array(W * 4 * 3), 3)); const tc = new Float32Array(W * 4 * 3), ti = []; for (let r = 0; r < 2; r++) for (let i = 0; i < W; i++) { const k = (r * W + i) * 2, f = 0.6 * Math.pow(1 - i / (W - 1), 1.6); for (let j = 0; j < 2; j++) { tc[(k + j) * 3] = 0.25 * f; tc[(k + j) * 3 + 1] = 0.85 * f; tc[(k + j) * 3 + 2] = 1.0 * f; } if (i < W - 1) ti.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    tg.setAttribute('color', new T.BufferAttribute(tc, 3)); tg.setIndex(ti); st.tr = { W, l: [], m: new T.Mesh(tg, keep(new T.MeshBasicMaterial(Object.assign({ vertexColors: true, opacity: 0.9 }, add)))) }; st.tr.m.frustumCulled = false; root.add(st.tr.m);
    st.dawn = new T.Group(); st.dawn.visible = false; for (const [c, w, h] of [[0xfff6e2, 190, 190], [0xffb45a, 760, 620], [0xff6a2a, 2600, 520], [0xff8a4a, 1500, 1500]]) { const q = K.glowSprite(c, w); q.scale.set(w, h, 1); q.material.depthTest = false; q.renderOrder = -2; st.dawn.add(q); } root.add(st.dawn);
    st.wave = new T.Mesh(keep(new T.RingGeometry(0.82, 1, 80)), keep(new T.MeshBasicMaterial(Object.assign({ color: 0xffd98a, opacity: 0 }, add)))); st.wave.visible = false; root.add(st.wave); st.wt = 9;
    // The gold shape to match.
    const el = document.createElement('div'); el.id = 'gap-key'; el.innerHTML = '<span>Match this shape</span><svg viewBox="-1.12 -1.12 2.24 2.24" aria-hidden="true"><path/></svg><b></b>'; document.body.appendChild(el); st.el = el;
    document.body.classList.add('action'); A.startMusic('calm'); S.look = 'core'; key(); stats(); S.clearTrail(); A.play('boost'); A.engine && A.engine(true);
  }
  function close() { if (!st) return; const s = st; st = null; s.K.scene.remove(s.root); s.own.forEach(o => o.dispose()); s.bo.m.dispose(); s.el.remove(); document.body.classList.remove('action'); X.canvasEl.style.cursor = ''; S.look = null; S.blur = undefined; S.ship({ visible: false }); A.engine && A.engine(false); if (S.fx()) S.fx().clear(); }
  function key() { const r = st.rows[st.row], el = st.el; el.classList.toggle('gone', !r); if (!r) return; el.querySelector('path').setAttribute('d', SG.Landform.svg(r.k)); el.querySelector('b').textContent = NAME[r.k]; el.setAttribute('role', 'status'); el.setAttribute('aria-label', 'Match this shape: ' + NAME[r.k]); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  function stats() { const n = st.rows.length; $('#obj-stats').innerHTML = `<span class="bd-chips">${st.rows.map((_, i) => `<i class="${i < st.row ? 'on' : i === st.row ? 'now' : ''}"></i>`).join('')}</span><span class="bd-stage">${st.row < n ? `Gate ${st.row + 1} of ${n}` : 'Home free'} · ${st.z.sparks} spark${st.z.sparks === 1 ? '' : 's'}</span>`; }

  /* ================= PLAY ================= */
  const at = (x, y, s) => [st.root.position.x + cx(s) + x, st.root.position.y + cy(s) + y, st.root.position.z - s];
  const pickOf = r => { let b = null, d = 1e9; for (const q of r.gates) { if (q.off) continue; const e = hyp(st.x - q.x, (st.y - 1 - q.y) * 0.8); if (e < d) { d = e; b = q; } } return b; };
  function cross(r) {
    const q = pickOf(r), f = S.fx(), z = st.z; if (!q) return;
    if (q.ok) {
      r.gone = 0.0001; st.row++; st.kick = 1; st.v = calm() ? 110 : 205; st.wt = 0; st.wave.position.set(cx(r.s) + q.x, cy(r.s) + 1 + q.y, -r.s - 2); q.u.uC.value.setHex(0xffc65a); const n = Math.min(8, st.row); A.play('boost'); [62, 66, 69, 74].forEach((m, i) => A.play('note', m + [0, 2, 4, 5, 7, 9, 11, 12, 12][n] + (i > 2 ? 0 : 0))); A.play('saved');
      if (f) f.burst({ at: at(q.x, 1 + q.y, r.s + 4), n: calm() ? 700 : 5200, speed: calm() ? 60 : 120, life: 1.7, size: 0.8, drag: 1.2, src: q.R * 0.8, dir: [0, 0, -1], cone: 0.35, colors: [0xffffff, 0xffc65a, 0xff7a20] }); if (!calm()) { S.shake(2.4); G.flash = Math.max(G.flash || 0, 0.16); }
      key(); stats(); st.hot = 0; if (st.row >= st.rows.length) finale();
    } else {
      z.moves++; r.tries++; q.off = 0.0001; st.v = -170; st.combo = 0; q.u.uC.value.setHex(0xff4a3a); A.play('misfit'); A.play('bump'); if (!calm()) S.shake(4); if (f) f.burst({ at: at(q.x, 1 + q.y, r.s - 3), n: 1400, speed: 70, life: 0.9, size: 0.6, dir: [0, 0, 1], cone: 0.4, colors: [0xffffff, 0xff6a4a, 0x801808] });
      toast(q.flip ? 'So close! That one’s a mirror image' : `That’s ${NAME[q.k]}. Look for ${NAME[r.k]}`); if (r.tries > 1) st.hot = 1; stats();
    }
  }
  function finale() { const z = st.z; z.fin = { t: 0 }; X.hideTip(); endBriefing(); A.play('lift'); $('#hud').classList.add('hidden'); S.look = 'dusk'; X.banner('You’re through!', 'Straight up, and out into the sun', 2.8); }
  function hint() { const z = st && st.z, H = z && z.def.hints; if (!st || z.fin || z.done) return; z.hintIdx++; A.play('ui'); st.hot = 1; if (z.hintIdx <= H.length) showTipBox('Hint', H[z.hintIdx - 1] + ' The right gate is glowing gold.', 7000); }

  function stepGap(dt) {
    if (!st) return; const z = st.z, S0 = S, k = G.keys, T = st.T, gp = X.pad && X.pad(); if (G.paused) dt = 0; dt = Math.min(dt, 0.05); const t = st.t += dt; st.uT.value = t; X.readPadBoard();
    // Steering: the tug follows the pointer, or the arrows push it along.
    const ax = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0) + (gp && Math.abs(gp.axes[0]) > 0.2 ? gp.axes[0] : 0), ay = (k.ArrowUp || k.KeyW ? 1 : 0) - (k.ArrowDown || k.KeyS ? 1 : 0) - (gp && Math.abs(gp.axes[1]) > 0.2 ? gp.axes[1] : 0);
    if (ax || ay) { st.tx = clamp(st.tx + ax * 46 * dt, -BOX[0], BOX[0]); st.ty = clamp(st.ty + ay * 34 * dt, -BOX[1] + 2, BOX[1] + 2); st.used = true; }
    if (st.used && G.brief && t > 6.5) endBriefing(); if (st.used && st.told === true) { st.told = 1; X.hideTip(); }
    const r = st.rows[st.row], fin = z.fin, near = r ? r.s - st.s : 999, best = r && near < 150 ? pickOf(r) : null; let gx = st.tx, gy = st.ty; if (best && near < 70) { const a = 0.55 * io(1 - near / 70); gx = lerp(gx, best.x, a); gy = lerp(gy, best.y + 1, a); } if (fin) { gx = lerp(st.tx, 0, io(fin.t)); gy = lerp(st.ty, 4, io(fin.t)); }
    const e = 1 - Math.exp(-dt * 6.5), nx = st.x + (gx - st.x) * e, ny = st.y + (gy - st.y) * e; if (dt) { st.vx += ((nx - st.x) / dt - st.vx) * Math.min(1, dt * 9); st.vy += ((ny - st.y) / dt - st.vy) * Math.min(1, dt * 9); } st.x = nx; st.y = ny;
    // Quick between the gates, slower in front of them so there's time to compare. The first one waits for you to steer.
    const idle = st.row === 0 && !st.used && near < 125, cruise = idle ? Math.max(0, (near - 95) * 1.2) : (near < 235 ? 54 : 104) * (calm() ? 0.75 : 1); if (idle && near < 118 && !st.told) { st.told = true; if (innerWidth < 720) endBriefing(); showTipBox('Steer', isTouch() ? 'Drag to move the tug. Line up with the gold shape.' : 'Move the mouse, or press the arrow keys, to line up with the gold shape.', 9000); } st.v += ((fin ? 150 : cruise) - st.v) * (1 - Math.exp(-dt * (st.v < 0 ? 2.6 : idle ? 3.5 : 1.5))); const was = st.s; st.s += st.v * dt; if (r && was < r.s && st.s >= r.s) { st.s = r.s - (cross(r), 0); if (st.v < 0) st.s = r.s - 1; }
    st.intro = Math.max(0, st.intro - dt); st.kick = Math.max(0, st.kick - dt * 0.85); if (fin && dt) { fin.t += dt; if (fin.t > 4.6 && !z.done) winPuzzle(); }
    const dive = calm() ? 0 : 112 * Math.pow(io(st.intro / 2.6), 1.2), climb = fin ? 150 * io((fin.t - 0.5) / 3.6) : 0, alt = dive + climb, s = st.s, px = cx(s) + st.x, py = cy(s) + st.y + alt;
    // What the lava throws up beside you.
    if (st.s > st.next && !fin) { st.next += 170 + Math.random() * 120; const f = S0.fx(), side = Math.random() < 0.5 ? -1 : 1, as = st.s + 150, p = at(side * 25, -24, as); if (f) { f.puff({ at: p, size: 17, life: 2.4 }); f.burst({ at: p, n: 2600, speed: 95, life: 2.1, size: 0.9, dir: [0, 1, 0], cone: 0.5, pull: [0, -46, 0], drag: 0.7 }); } A.play('blast', 0); if (!calm()) S0.shake(0.9); }
    // Sparks.
    const P = st.spk.geometry.attributes.position; let got = 0; st.sp.forEach((q, i) => { if (q.on && q.s < s + 3 && q.s > s - 6 && hyp(q.x - st.x, q.y - st.y) < 6.2) { q.on = false; got++; } const v = q.on && q.s > s - 30; P.setXYZ(i, v ? cx(q.s) + q.x : 0, v ? cy(q.s) + q.y + Math.sin(t * 3 + i) * 0.4 : -9999, -q.s); }); P.needsUpdate = true; st.spk.material.size = 5.2 + Math.sin(t * 9) * 0.7;
    if (got) { z.sparks += got; st.combo++; A.play('note', [74, 76, 78, 81, 83, 86, 88, 90, 93][st.combo % 9]); stats(); } else if (st.sp.some(q => q.on && !q.miss && q.s < s - 6 && (q.miss = true))) st.combo = 0;
    // Gates light up as you near them; the one you're lined up with is brightest.
    st.rows.forEach((q, i) => { const d = q.s - s, on = q.gone ? Math.max(0, 1 - (q.gone += dt) * 2.2) : io((620 - d) / 260) * (i === st.row ? 1 : 0.42); q.grp.visible = d > -60 && d < 640 && on > 0; q.net.material.uniforms.uK.value = on * (q.gone ? 1 : 0.8); q.gates.forEach(w => { if (w.off) w.off += dt; const h = w === best && i === st.row ? 1 : 0, tip = st.hot && w.ok && i === st.row; w.hot += (h - w.hot) * Math.min(1, dt * 10); w.u.uHot.value = tip ? 0.6 + 0.6 * Math.sin(t * 7) : w.hot; if (tip) w.u.uC.value.setHex(0xffc65a); w.u.uK.value = on * (w.off ? Math.max(0.10, 1 - w.off * 1.6) : 1); w.m.scale.setScalar(w.R * (1 + 0.05 * w.hot + (q.gone && w.ok ? q.gone * 1.4 : 0))); }); });
    st.wt += dt; const wk = st.wt / 0.7; st.wave.visible = wk < 1; st.wave.scale.setScalar(8 + 58 * io(wk)); st.wave.material.opacity = 0.8 * Math.pow(1 - Math.min(1, wk), 2);
    const b = st.bo; b.l.forEach((q, i) => { q.a += q.w * dt; b.o.position.set(cx(q.s) + q.x, cy(q.s) + q.y + Math.sin(t * 0.7 + i) * 0.8, -q.s); b.o.rotation.set(q.a, q.a * 1.4, i); b.o.scale.setScalar(q.r); b.o.updateMatrix(); b.m.setMatrixAt(i, b.o.matrix); }); b.m.instanceMatrix.needsUpdate = true;
    st.can.material.uniforms.uS.value = Math.floor(s / 4.4) * 4.4; st.can.material.uniforms.uFog.value = 330 + climb * 6 + dive * 3; st.em.material.uniforms.uS.value = s; st.em.material.uniforms.uPx.value = innerHeight * Math.min(devicePixelRatio || 1, 1.75) * 0.9;
    // The tug, banking into its turns, with light streaming off both engines.
    const slope = (cx(s + 6) - cx(s - 6)) / 12, rise = (fin ? 0.62 * Math.sin(PI * io((fin.t - 0.4) / 3.8)) : 0) - (dive > 1 ? 0.5 * Math.sin(PI * io(st.intro / 2.6)) : 0), bank = clamp(st.vx * 0.024 + slope * 1.2, -0.85, 0.85), hd = -PI / 2 + clamp(st.vx * 0.006, -0.3, 0.3) + slope * 0.8, o = st.root.position;
    S0.ship({ visible: true, x: o.x + px, y: o.y + py, z: o.z - s, h: hd, bank, pitch: clamp(st.vy * 0.014, -0.35, 0.35) + rise, thrust: 0.55 + 0.45 * st.kick, boost: st.kick > 0.15 || st.intro > 0 || fin ? 1 : 0, bump: st.v < -20 ? 1 : 0, steer: clamp(st.vx * 0.05, -1, 1), scale: 1.55, trail: false, marker: 0 }, dt);
    const R = st.tr, cb = Math.cos(bank), sb = Math.sin(bank); if (dt) { R.l.unshift([px, py, -s + 4.6, cb, sb]); if (R.l.length > R.W) R.l.pop(); } const tp = R.m.geometry.attributes.position; for (let side = 0; side < 2; side++) for (let i = 0; i < R.W; i++) { const q = R.l[Math.min(i, R.l.length - 1)] || [px, py, -s + 4.6, 1, 0], w = (side ? 1 : -1) * 1.5, a = 0.10 * (1 - i / R.W) + 0.02, m = (side * R.W + i) * 2; tp.setXYZ(m, q[0] + (w - a) * q[3], q[1] - (w - a) * q[4] + 0.2, q[2]); tp.setXYZ(m + 1, q[0] + (w + a) * q[3], q[1] - (w + a) * q[4] + 0.2, q[2]); } tp.needsUpdate = true;
    // The camera, close behind and a little loose, so speed and turns are felt.
    const boost = Math.max(st.kick, st.intro / 2.6 * 0.8, fin ? 0.35 : 0), back = 25 - 5 * boost, cs = s - back, tall = innerWidth < innerHeight ? 1.5 : 1, look = s + 46, fx = st.x * 0.62, fy = st.y * 0.58; S0.blur = calm() ? 0 : 0.75; S0.burst = Math.max(S0.burst || 0, calm() ? 0 : 0.10 * st.kick);
    R.m.material.opacity = 0.9 * (fin ? Math.max(0, 1 - fin.t / 1.4) : 1);
    const cam = { px: o.x + cx(cs) + fx, py: o.y + cy(cs) + fy + 6.2 + alt * (fin ? 0.965 : 1.06), pz: o.z - cs + (tall - 1) * 20, lx: o.x + cx(look) + st.x * 0.42 + 0, ly: o.y + cy(look) + st.y * 0.42 + 1.4 + alt * (fin ? 0.985 : 0.80), lz: o.z - look };
    // The Sun comes up dead ahead as you leave the crack.
    const dw = fin ? io((fin.t - 0.5) / 2.6) : 0; st.can.material.uniforms.uDawn.value = dw; st.dawn.visible = dw > 0; if (dw) { st.dawn.position.set(cx(s), 30 + 105 * dw, -s - 1150); st.dawn.children.forEach((q, i) => { q.material.opacity = dw * [1, 0.85, 0.55, 0.5][i]; }); }
    S0.camLook(Object.assign(cam, { fov: (calm() ? 60 : 58 + 24 * boost) * (tall > 1 ? 1.18 : 1), hard: true, snap: true, roll: calm() ? 0 : -bank * 0.20, reduce: calm() }), dt);
  }

  /* ================= INPUT ================= */
  const point = e => { if (!st || G.paused) return; st.tx = clamp((e.clientX / innerWidth * 2 - 1) * 30, -BOX[0], BOX[0]); st.ty = clamp((0.54 - e.clientY / innerHeight) * 36, -BOX[1] + 2, BOX[1] + 2); st.used = true; };
  X.on.gap = {
    dir() { return true; }, action() { if (st && st.z.fin && st.z.fin.t > 1.6) st.z.fin.t = Math.max(st.z.fin.t, 4.6); return true; }, undo() { return true; }, reset() { X.restartPuzzle(); return true; }, hint() { hint(); return true; },
    pointer(e) { if (G.brief && st && st.t > 2) endBriefing(); point(e); return true; }, move(e) { point(e); return true; }, release() { return true; },
  };
  /* For tests: line up with the right gate (or a wrong one). */
  X.gapSteer = wrong => { const r = st && st.rows[st.row]; if (!r) return null; const q = r.gates.find(w => !w.off && !!w.ok !== !!wrong) || r.gates.find(w => w.ok); st.tx = q.x; st.ty = q.y + 1; return q.k; };
  X.gapState = () => st && { row: st.row, s: Math.round(st.s), v: Math.round(st.v), sparks: st.z.sparks, wrong: st.z.moves, fin: st.z.fin };
  return { startGap, stepGap };
  };
})();
