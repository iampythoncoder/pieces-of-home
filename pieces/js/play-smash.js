/* PIECES OF HOME — Break It Out: drawing, input and sound. Rules in smash.js, data in puz-action.js.
 * Point and click (or drag back like a slingshot) and a rock flies into a cloud of old fuel tanks.
 * The blasts are real volumes and graphics-card particles (gpufx.js). The big moments run in slow motion. */
(function () {
  'use strict';
  const SG = window.SG; SG.Play = SG.Play || {};
  SG.Play.smash = function (X) {
  const { $, G, S, A, clamp, toast, showTipBox, winPuzzle, endBriefing, isTouch, hyp } = X, Z = SG.Smash;
  const calm = () => !!X.settings.reduce, out = p => 1 - Math.pow(1 - clamp(p, 0, 1), 3), io = p => { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); }, lerp = (a, b, k) => a + (b - a) * k;
  let st = null, hooked = false, geo = null;

  /* The floor of the world far below: black crust with the core glowing up through the cracks. */
  const FLOOR = `uniform float uT; varying vec3 vP; vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i).x, h2(i+vec2(1,0)).x, f.x), mix(h2(i+vec2(0,1)).x, h2(i+vec2(1,1)).x, f.x), f.y); }
    float crack(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = h2(i + g); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }
    void main(){ vec2 p = vP.xz * 0.0085 + vec2(uT * 0.006, 0.0), w = p + 0.22 * vec2(n(p * 3.0), n(p * 3.0 + 7.0)); float c = crack(w), f = crack(w * 3.3 + 4.0), g = n(p * 2.0 + uT * 0.05), r = length(vP.xz * vec2(0.0032, 0.0042));
      float line = smoothstep(0.11, 0.0, c) + 0.35 * smoothstep(0.09, 0.0, f) * smoothstep(0.55, 0.1, c), halo = smoothstep(0.42, 0.0, c); vec3 rock = vec3(0.020, 0.018, 0.026) * (0.5 + 1.1 * n(p * 26.0)) * (0.6 + 0.8 * f);
      vec3 col = rock + vec3(0.55, 0.07, 0.008) * halo * halo * (0.25 + 0.75 * g) + mix(vec3(1.0, 0.20, 0.02), vec3(1.0, 0.72, 0.26), line * g) * line * (0.25 + 0.85 * g); col = mix(col, vec3(0.05, 0.022, 0.03), 0.42); col *= smoothstep(1.25, 0.25, r); gl_FragColor = vec4(sqrt(col), 1.0); }`;

  function parts(T, K) {   // shared shapes, built once
    if (geo) return geo; const PR = SG.FilmKit.PR, B = PR.Bucket, M = PR.M;
    const body = new B(), trim = new B(), hot = new B();
    // An old fuel tank: a pressed-steel capsule with straps, a valve and a warning lamp.
    body.add(PR.lathe([[0.01, -2.5], [0.9, -2.42], [1.55, -2.05], [1.78, -1.5], [1.8, 1.5], [1.55, 2.05], [0.9, 2.42], [0.01, 2.5]], 28), M([0, 0, 0]));
    for (const y of [-1.25, 0, 1.25]) trim.add(PR.cyl(1.92, 1.92, 0.26, 28), M([0, y, 0])); trim.add(PR.cyl(0.42, 0.55, 0.7, 14), M([0, 2.7, 0])); trim.add(PR.torusY(0.62, 0.11, 8, 18), M([0, 3.02, 0])); trim.add(PR.rbox(0.5, 1.5, 0.28, 0.08), M([0, 0, 1.9])); for (const a of [0, 1, 2, 3]) trim.add(PR.rbox(0.18, 5.2, 0.3, 0.05), M([Math.cos(a * 1.571 + 0.78) * 1.98, 0, Math.sin(a * 1.571 + 0.78) * 1.98]));
    hot.add(new T.SphereGeometry(0.34, 12, 8), M([0, 0.55, 2.1])); hot.add(PR.cyl(1.835, 1.835, 0.34, 28), M([0, 0.62, 0]));
    const red = PR.mat.light.clone(); red.color.setHex(0xd8341c); red.metalness = 0.5;
    return (geo = { PR, body: body.mesh().geometry, trim: trim.mesh().geometry, hot: hot.mesh().geometry, red });
  }

  function startSmash(def) {
    close(); if (!hooked) { hooked = true; S.onFrame(frame); }
    const z = G.pz, K = S.kit(), T = K.T, root = new T.Group(), own = [], PR0 = SG.FilmKit.PR; root.position.set(def.at.x, def.at.y, def.at.z); K.scene.add(root);
    Object.assign(z, { stage: 0, moves: 0, unit: 'throws', par: def.stages.length + def.extra, fin: null });
    st = { z, K, T, root, own, t: 0, acc: 0, ts: 1, slow: 0, aim: 0, drag: null, G: parts(T, K), stageG: null, cam: { x: 0, z: 0, d: 1, set: false }, intro: 0 };
    const keep = st.keep = o => { own.push(o); return o; };
    const fl = new T.Mesh(keep(new T.PlaneGeometry(1500, 1100).rotateX(-Math.PI / 2)), keep(new T.ShaderMaterial({ uniforms: { uT: { value: 0 } }, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: FLOOR }))); fl.position.y = -150; root.add(fl); st.floor = fl;
    // Rubble drifting in the depths between here and there.
    const N = 150, bits = new T.InstancedMesh(K.rockGeometry(9, 1), keep((() => { const m = PR0.rockMat.clone(); m.color.multiplyScalar(0.30); return m; })()), N), o = new T.Object3D(); bits.frustumCulled = false; st.bits = { m: bits, o, l: Array.from({ length: N }, () => ({ x: (Math.random() - 0.5) * 420, y: -62 - Math.random() * 70, z: (Math.random() - 0.5) * 300, r: 0.7 + Math.pow(Math.random(), 3) * 5, a: Math.random() * 6, v: (Math.random() - 0.5) * 0.25 })) }; root.add(bits);
    // The aiming line, the pull-back beam and the glow round the rock you're holding.
    const dg = keep(new T.BufferGeometry()); dg.setAttribute('position', new T.BufferAttribute(new Float32Array(60 * 3), 3)); st.dots = new T.Points(dg, keep(new T.PointsMaterial({ size: 3.4, map: K.tex.dot, color: 0xbfeeff, transparent: true, opacity: 1, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, toneMapped: false }))); st.dots.frustumCulled = false; st.dots.renderOrder = 8; root.add(st.dots);
    st.mark = K.glowSprite(0xffc35a, 12); st.mark.material.depthTest = false; st.mark.renderOrder = 8; root.add(st.mark);
    st.beam = new T.Mesh(keep(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), keep(new T.MeshBasicMaterial({ color: 0x5ef0ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }))); root.add(st.beam);
    st.ball = new T.Mesh(K.rockGeometry(17, 2), st.G.PR.rockMat); st.ball.scale.setScalar(Z.BALL); root.add(st.ball); st.halo = K.glowSprite(0x7fe6ff, 11); root.add(st.halo);
    st.trail = Array.from({ length: 16 }, () => { const s = K.glowSprite(0x9fe8ff, 3); s.material.opacity = 0; root.add(s); return s; }); st.tp = [];
    st.rings = Array.from({ length: 8 }, () => { const m = new T.Mesh(keep(new T.RingGeometry(0.93, 1, 72).rotateX(-Math.PI / 2)), keep(new T.MeshBasicMaterial({ color: 0xffc890, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }))); m.visible = false; root.add(m); return { m, t: -1 }; });
    st.shards = { m: new T.InstancedMesh(keep(new T.TetrahedronGeometry(0.55, 0)), st.G.PR.mat.dark, 260), l: [], o: new T.Object3D() }; st.shards.m.count = 0; st.shards.m.frustumCulled = false; root.add(st.shards.m);
    document.body.classList.add('action'); $('#board-bar').classList.remove('hidden'); $('#b-undo').classList.add('hidden'); A.startMusic('calm'); S.look = 'fire'; S.blur = 0.5; build(0);
  }
  function build(i) {
    const z = st.z, d = z.def.stages[i], T = st.T, K = st.K, g = new T.Group(); if (st.stageG) st.root.remove(st.stageG); st.stageG = g; st.root.add(g);
    z.stage = i; z.t0 = st.t; st.s = Z.start(d); st.d = d; st.hintA = null; st.wins = 0; st.pause = 0; st.fin = 0; st.drag = null; st.aim = i === 0 ? 0.12 : 0; st.intro = calm() ? 0 : i ? 1.2 : 2.6; st.t0 = st.t; st.dirty = true; st.late = [];
    const at = (o, x, y, h) => { o.position.set(x, h || 0, -y); g.add(o); return o; }, PR = st.G.PR;
    st.v = st.s.b.map((q, k) => {
      let o; if (q.k === 'tank') { o = new T.Group(); o.add(new T.Mesh(st.G.body, st.G.red), new T.Mesh(st.G.trim, PR.mat.mid)); const lm = st.keep(new T.MeshBasicMaterial({ color: 0xffb040, toneMapped: false })); o.add(new T.Mesh(st.G.hot, lm)); o.userData.lamp = lm; o.rotation.set(1.571 + (k % 3 - 1) * 0.35, 0, k * 1.9); }
      else { o = new T.Group(); const m = new T.Mesh(K.rockGeometry(31 + k * 3 % 21, 2), PR.rockMat); m.scale.setScalar(q.r * 1.12); o.add(m); o.rotation.set(k, k * 2.1, 0); if (q.k === 'crust') { const s = K.glowSprite(0xff6a20, q.r * 3.6); s.material.opacity = 0.30; o.add(s); } }
      at(o, q.x, q.y); return { o, w: [Math.sin(k * 7) * 0.16, Math.cos(k * 5) * 0.16, Math.sin(k * 3) * 0.12], on: true };
    });
    // The trapped piece of Earth.
    const p = d.piece; st.land = SG.Landform.slab(K, 'borneo', p[2] * 0.98, st.own); st.land.rotation.x = -Math.PI / 2; at(st.land, p[0], p[1], -1); st.lg = at(K.glowSprite(0x7fd8ff, p[2] * 4.6), p[0], p[1], -3); st.lg.material.opacity = 0.35;
    // Iron walls: box girders with a hazard light at each end. The little moon has craters and a faint field round it.
    (d.walls || []).forEach(w => { const L = hyp(w[2] - w[0], w[3] - w[1]) + Z.WALL * 2, a = Math.atan2(w[3] - w[1], w[2] - w[0]), o = new T.Group(), b = new PR.Bucket(), n = Math.max(2, Math.round(L / 5)); b.add(PR.rbox(L, 5, Z.WALL * 2, 0.4), PR.M([0, 0, 0])); for (let k = 0; k <= n; k++) b.add(PR.rbox(0.7, 6, Z.WALL * 2.5, 0.2), PR.M([(k / n - 0.5) * (L - 1), 0, 0])); o.add(b.mesh(PR.mat.dark)); for (const e of [-1, 1]) { const s = K.glowSprite(0xffb040, 5); s.position.set(e * (L / 2 - 0.4), 3.4, 0); o.add(s); } at(o, (w[0] + w[2]) / 2, (w[1] + w[3]) / 2); o.rotation.y = a; });
    st.moons = (d.moons || []).map(m => { const o = new T.Mesh(st.keep(new T.SphereGeometry(m[2], 40, 28)), st.keep(new T.MeshStandardMaterial({ map: K.tex.moon, roughness: 1, emissive: 0x9fb8e0, emissiveMap: K.tex.moon, emissiveIntensity: 0.12 }))); at(o, m[0], m[1]); const rs = [2.1, 3.0, 4.0].map((k, j) => { const r = new T.Mesh(st.keep(new T.RingGeometry(m[2] * k - 0.12, m[2] * k + 0.12, 80).rotateX(-Math.PI / 2)), st.keep(new T.MeshBasicMaterial({ color: 0x9fb8ff, transparent: true, opacity: 0.3 - j * 0.08, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }))); at(r, m[0], m[1], -1); return r; }); return { o, rs }; });
    if (i) { X.banner(d.title, `${i + 1} of ${z.def.stages.length}`, 1.7); toast(d.say); A.play('whoosh'); } stats();
  }
  function close() { if (!st) return; const s = st; st = null; s.K.scene.remove(s.root); s.own.forEach(o => o.dispose()); s.shards.m.dispose(); s.bits.m.dispose(); document.body.classList.remove('action'); $('#b-undo').classList.remove('hidden'); X.canvasEl.style.cursor = ''; S.look = null; S.blur = undefined; S.ship({ visible: false }); if (S.fx()) S.fx().clear(); }
  function stats() { const z = st.z, n = Z.left(st.s), t = st.s.b.filter(q => q.on && q.k === 'tank').length; const h = `<span class="bd-chips">${z.def.stages.map((_, i) => `<i class="${i < z.stage ? 'on' : i === z.stage ? 'now' : ''}"></i>`).join('')}</span><span class="bd-stage">${n ? `${n} rock${n > 1 ? 's' : ''} still stuck to the piece` : 'Free!'} · ${t} tank${t === 1 ? '' : 's'} left</span>`; if (h !== st.html) $('#obj-stats').innerHTML = st.html = h; }

  /* ================= PLAY ================= */
  const busy = () => !st || st.z.done || st.fin > 0 || G.paused, canThrow = () => !busy() && st.intro <= 0 && Z.ready(st.s);
  function fire() { if (!canThrow()) return false; const z = st.z; endBriefing(); X.hideTip(); Z.fire(st.s, st.aim); z.moves++; st.hintA = null; st.tp = []; A.play('boost'); if (!calm()) S.shake(0.8); st.kick = 1; stats(); return true; }
  function reset() { if (busy()) return; const z = st.z; A.play('ui'); build(z.stage); st.intro = 0; }
  function hint() {
    if (busy()) return; const z = st.z, H = z.def.hints; z.hintIdx++; A.play('ui'); if (z.hintIdx <= H.length) { showTipBox(`Hint ${z.hintIdx} of ${H.length}`, H[z.hintIdx - 1], 12000); return; }
    const h = Z.hint(st.s, 90); if (h) { st.hintA = h.a; showTipBox('Next step', 'Aim along the gold line, then let go.', 12000); }
  }
  /* A blast: fire, light, a ring, and bits of tank everywhere. */
  function bang(x, y, n, big) {
    const f = S.fx(), p = [st.root.position.x + x, st.root.position.y, st.root.position.z - y]; if (f) f.blast({ at: p, size: big || 12.5, n: 2200 }); A.play('blast', n); A.play('note', [62, 66, 69, 74, 78, 81, 86, 90, 93][Math.min(8, n)]);
    const r = st.rings.find(q => q.t < 0) || st.rings[0]; r.t = 0; r.m.position.set(x, 0.5, -y); if (!calm()) { S.shake(2.2 + Math.min(3, n * 0.35)); G.flash = Math.max(G.flash || 0, 0.10); }
    for (let i = 0; i < 16 && st.shards.l.length < 260; i++) { const a = Math.random() * 6.283, v = 20 + Math.random() * 60; st.shards.l.push({ x, y: 0, z: -y, vx: Math.cos(a) * v, vy: (Math.random() - 0.3) * 40, vz: Math.sin(a) * v, r: Math.random() * 6, w: 4 + Math.random() * 9, s: 0.5 + Math.random() * 1.3, t: 1.6 + Math.random() }); }
  }
  function freed() {   // no crust left: everything that can still go off goes off, and the piece rises out of it
    const s = st.s, z = st.z, p = st.d.piece; st.fin = 0.0001; st.slow = calm() ? 0 : 1.1; st.late = s.b.filter(q => q.on && q.k === 'tank').sort((a, b) => hyp(a.x - p[0], a.y - p[1]) - hyp(b.x - p[0], b.y - p[1])).map((q, i) => ({ q, t: 0.35 + i * 0.13 })); st.last = st.late.length ? st.late[st.late.length - 1].t : 0; A.play('saved'); X.hideTip(); stats();
    if (z.stage + 1 >= z.def.stages.length) { z.fin = { t: 0 }; $('#board-bar').classList.add('hidden'); X.banner('Free!', 'And not a scratch on it', 2.6); }
  }
  function frame(dt) {
    if (!st) return; const z = st.z; if (G.pz !== z || G.ret || G.showEarth || G.cut || G.scene !== 'puzzle') { close(); return; }
    if (G.paused) dt = 0; const T = st.T, s = st.s, d = st.d, t = st.t += dt, real = dt;
    st.slow = Math.max(0, st.slow - real); const want = st.slow > 0 ? 0.28 : 1; st.ts += (want - st.ts) * (1 - Math.exp(-real * (want < st.ts ? 26 : 5))); dt *= st.ts;
    // The rules, one small tick at a time.
    st.acc += dt; let guard = 0; while (st.acc >= Z.H && guard++ < 14) { st.acc -= Z.H; Z.step(s); } if (guard >= 14) st.acc = 0;
    let cr = 0; for (const e of s.ev) { if (e.k === 'boom') { bang(e.x, e.y, s.chain = (s.chain || 0) + 1); if (s.chain === 3 && !calm()) st.slow = 0.5; st.dirty = true; } else if (e.k === 'crack') { cr++; st.dirty = true; if (S.fx() && cr < 4) S.fx().burst({ at: [st.root.position.x + e.x, st.root.position.y, st.root.position.z - e.y], n: 260, speed: 30, life: 0.9, size: 0.4, colors: [0xffd9a0, 0xff7a2a, 0x5a1a06] }); } else if (e.k === 'hit' && e.v > 14) A.play('knock', 1); else if (e.k === 'clang') { A.play('clunk'); if (S.fx()) S.fx().burst({ at: [st.root.position.x + e.x, st.root.position.y, st.root.position.z - e.y], n: 160, speed: 40, life: 0.6, size: 0.35, colors: [0xffffff, 0xffc070, 0x803010] }); } }
    if (cr) A.play('rock'); s.ev.length = 0; if (Z.ready(s)) s.chain = 0;
    if (st.dirty) { st.dirty = false; stats(); } if (!st.fin && Z.won(s)) freed();
    // Draw every body where the rules say it is.
    s.b.forEach((q, i) => { const v = st.v[i], o = v.o; if (!q.on) { o.visible = false; return; } const k = q.awake ? 2.2 + hyp(q.vx, q.vy) * 0.05 : 1; o.position.set(q.x, Math.sin(t * 0.8 + i * 1.7) * (q.k === 'crust' && !q.awake ? 0 : 0.35), -q.y); o.rotation.x += v.w[0] * k * dt * 2; o.rotation.y += v.w[1] * k * dt * 2; if (q.k === 'tank') { const f = q.fuse >= 0, b = f ? 1 : 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 3 + i), 4); o.userData.lamp.color.setRGB(1 * b + (f ? 1 : 0), 0.62 * b + (f ? 0.9 : 0), 0.18 * b + (f ? 0.7 : 0)); o.scale.setScalar(f ? 1.12 : 1); } });
    const L = st.land, p = d.piece, fr = st.fin ? io((st.fin - 0.3) / 2) : 0; L.position.set(p[0], -1 + fr * 16, -p[1]); L.rotation.z = Math.sin(t * 0.4) * 0.06 + fr * 0.5; L.scale.setScalar(p[2] * 0.98 * (1 + 0.35 * fr)); st.lg.position.y = -3 + fr * 14; st.lg.material.opacity = 0.32 + 0.10 * Math.sin(t * 2.2) + 0.4 * fr; st.lg.scale.setScalar(p[2] * (4.6 + 3 * fr));
    st.moons.forEach(m => { m.o.rotation.y += dt * 0.15; m.rs.forEach((r, j) => { const k = (t * 0.35 + j / 3) % 1; r.scale.setScalar(1.35 - 0.5 * k); r.material.opacity = 0.34 * Math.sin(k * Math.PI); }); });
    for (const r of st.rings) if (r.t >= 0) { r.t += dt; const k = r.t / 0.8; r.m.visible = k < 1; r.m.scale.setScalar(2 + 24 * out(k)); r.m.material.opacity = 0.6 * (1 - k) * (1 - k); if (k >= 1) r.t = -1; }
    const sh = st.shards; let n = 0; sh.l = sh.l.filter(q => (q.t -= dt) > 0); for (const q of sh.l) { q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.r += q.w * dt; sh.o.position.set(q.x, q.y, q.z); sh.o.rotation.set(q.r, q.r * 0.7, 0); sh.o.scale.setScalar(q.s * Math.min(1, q.t * 2)); sh.o.updateMatrix(); sh.m.setMatrixAt(n++, sh.o.matrix); } sh.m.count = n; sh.m.instanceMatrix.needsUpdate = true;
    const bt = st.bits; bt.l.forEach((q, i) => { q.a += q.v * dt; bt.o.position.set(q.x, q.y, q.z); bt.o.rotation.set(q.a, q.a * 1.3, 0); bt.o.scale.setScalar(q.r); bt.o.updateMatrix(); bt.m.setMatrixAt(i, bt.o.matrix); }); bt.m.instanceMatrix.needsUpdate = true; st.floor.material.uniforms.uT.value = t;
    // Your tug, the rock in its beam, and the line it will fly.
    const g = d.gun, can = canThrow(), key = G.keys; if (can && !st.drag) { const turn = (key.ArrowUp || key.KeyW || key.ArrowLeft || key.KeyA ? 1 : 0) - (key.ArrowDown || key.KeyS || key.ArrowRight || key.KeyD ? 1 : 0); if (turn) { st.kv = Math.min(1, (st.kv || 0.15) + real * 1.4); st.aim = clamp(st.aim + turn * real * 0.9 * st.kv, -1.4, 1.4); endBriefing(); } else st.kv = 0; }
    const back = st.drag ? st.drag.k : 0, c = Math.cos(st.aim), sn = Math.sin(st.aim), hx = g[0] - c * back * 7, hy = g[1] - sn * back * 7, held = !s.ball && !st.fin; st.kick = Math.max(0, (st.kick || 0) - real * 2.2);
    if (s.ball) st.ball.position.set(s.ball.x, 0, -s.ball.y); else st.ball.position.set(hx, Math.sin(t * 1.6) * 0.3, -hy); st.ball.visible = !!s.ball || (held && Z.ready(s)); st.ball.rotation.x += dt * (s.ball ? 9 : 0.6); st.ball.rotation.z += dt * (s.ball ? 5 : 0.3); st.halo.position.copy(st.ball.position); st.halo.visible = st.ball.visible; st.halo.material.opacity = 0.28 + 0.4 * back + (s.ball ? 0.25 : 0);
    const sx = g[0] - c * (11 + back * 9 + st.kick * 6), sy = g[1] - sn * (11 + back * 9 + st.kick * 6); S.ship({ visible: st.fin < 2.2 || !z.fin, x: st.root.position.x + sx, y: st.root.position.y, z: st.root.position.z - sy, h: -st.aim, thrust: 0.15 + 0.5 * back, towing: held, pull: back > 0.05, scale: 1.75, trail: false, marker: 0 }, real);
    const bl = hyp(hx - sx, hy - sy); st.beam.visible = held && Z.ready(s); st.beam.position.set((hx + sx) / 2, -0.2, -(hy + sy) / 2); st.beam.rotation.y = st.aim; st.beam.scale.set(bl, 1, 1.6 + 1.2 * back); st.beam.material.opacity = 0.10 + 0.22 * back + 0.03 * Math.sin(t * 20);
    const sprite = st.trail; if (s.ball && real) { st.tp.unshift([s.ball.x, -s.ball.y]); if (st.tp.length > 48) st.tp.pop(); } else if (st.tp.length) st.tp.pop(); sprite.forEach((q, i) => { const w = st.tp[i * 3]; q.visible = !!w; if (w) { q.position.set(w[0], 0, w[1]); q.scale.setScalar(6.5 * (1 - i / 17)); q.material.opacity = 0.5 * (1 - i / 16); } });
    const show = held && Z.ready(s) && st.intro <= 0; st.dots.visible = show; st.mark.visible = false;
    if (show) { const a = st.hintA !== null && !st.drag && Math.abs(st.hintA - st.aim) > 0.02 && Math.floor(t * 2.4) % 2 ? st.hintA : st.aim, k = a === st.aim ? 0 : 1, q = Z.path(s, a), P = st.dots.geometry.attributes.position, m = q.pts.length; let u = 0, run = -(t * 16 % 3.4), lx = q.pts[0][0], ly = q.pts[0][1]; for (let i = 1; i < m && u < 60; i++) { const [x, y] = q.pts[i], e = hyp(x - lx, y - ly); run += e; if (run >= 3.4) { run -= 3.4; P.setXYZ(u++, x, 0, -y); } lx = x; ly = y; } st.dots.geometry.setDrawRange(0, u); P.needsUpdate = true; const good = q.hit === 'tank' || q.hit === 'crust'; st.dots.material.color.setHex(k || (st.hintA !== null && Math.abs(st.hintA - st.aim) <= 0.02) ? 0xffc35a : 0xbfeeff); const e = q.pts[m - 1]; st.mark.visible = !!q.hit; st.mark.position.set(e[0], 0, -e[1]); st.mark.material.color.setHex(good ? 0xffb347 : 0x6a7f95); st.mark.scale.setScalar((good ? 11 : 6) + 2 * Math.sin(t * 6)); }
    if (st.fin) {
      st.fin += real; for (const q of st.late) if (q.q.on && st.fin > q.t) { q.q.on = false; bang(q.q.x, q.q.y, 4 + st.late.indexOf(q)); }
      if (z.fin) { z.fin.t += real; if (st.fin > st.last + 2.5 && !z.done) winPuzzle(); } else if (st.fin > st.last + 2.0) build(z.stage + 1);
    }
  }
  function stepSmash(dt) {   // the camera: starts close on the trapped piece, then takes in the board; leans in on the big moments
    X.readPadBoard(); if (!st) return; const d = st.d, ins = X.boardInsets(), W = innerWidth, H = innerHeight, l = Math.min(ins.left || 0, W * 0.3), asp = (W - l) / H, p = d.piece; if (G.paused) dt = 0;
    st.intro = Math.max(0, st.intro - dt); const fov = 40, th = Math.tan(fov * Math.PI / 360), fit = Math.max(42 / th, 66 / (th * asp)) * (asp < 1 ? 0.96 : 1), k = io(1 - st.intro / 1.6), fr = st.fin ? io((st.fin - 0.15) / 1.4) : 0, c = st.cam, q = st.fin && z0() ? 1 : 0.65;
    const near = Math.max(1 - k, fr * 0.62 * q), dist = lerp(fit, 52, near), x = lerp(-1.5 - l / W * 34, p[0], near), y = lerp(0, -p[1], near) + 2, pit = lerp(1.08, 0.62, near), yaw = (1 - k) * -0.7 + fr * 0.35 * q + Math.sin(st.t * 0.13) * 0.03, e = c.set ? 1 - Math.exp(-dt * 5) : 1; c.set = true;
    for (const [n, v] of [['d', dist], ['x', x], ['z', y], ['p', pit], ['w', yaw]]) c[n] = c[n] === undefined ? v : c[n] + (v - c[n]) * e; const o = st.root.position, r = Math.cos(c.p) * c.d;
    S.camLook({ px: o.x + c.x + Math.sin(c.w) * r, py: o.y + Math.sin(c.p) * c.d, pz: o.z + c.z + Math.cos(c.w) * r, lx: o.x + c.x, ly: o.y + fr * 8, lz: o.z + c.z, fov, hard: true, snap: true, reduce: calm() }, dt);
  }
  const z0 = () => !!(st && st.z.fin);

  /* ================= INPUT ================= */
  const skip = () => { if (st && st.intro > 0) { st.intro = Math.min(st.intro, 0.35); return true; } return false; };
  /* Where on the board the pointer is, as the angle from the tug to it. */
  const ray = e => { const { T, camera } = st.K, r = st.ray || (st.ray = { c: new T.Raycaster(), p: new T.Plane(new T.Vector3(0, 1, 0), 0), v: new T.Vector3(), m: new T.Vector2() }); r.m.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); r.p.constant = -st.root.position.y; r.c.setFromCamera(r.m, camera); if (!r.c.ray.intersectPlane(r.p, r.v)) return; const x = r.v.x - st.root.position.x - st.d.gun[0], y = -(r.v.z - st.root.position.z) - st.d.gun[1]; if (hyp(x, y) > 5 && x > -4) st.aim = clamp(Math.atan2(y, Math.max(x, 0.01)), -1.4, 1.4); };
  X.on.smash = {
    dir() { skip(); return true; }, action() { if (!skip()) fire(); return true; }, undo() { return true; }, reset() { reset(); return true; }, hint() { hint(); return true; },
    pointer(e) { if (skip() || busy()) return true; if (Z.ready(st.s)) { ray(e); st.drag = { x: e.clientX, y: e.clientY, k: 0, far: false }; endBriefing(); } return true; },
    move(e) { if (!st) return true; X.canvasEl.style.cursor = canThrow() ? (st.drag ? 'grabbing' : 'grab') : ''; const q = st.drag; if (!q) { if (canThrow()) ray(e); return true; } const dx = q.x - e.clientX, dy = e.clientY - q.y, l = hyp(dx, dy); if (l < 26 && !q.far) return true; if (!q.far) { q.far = true; A.play('tow'); } q.k = clamp(l / 110, 0, 1); st.aim = clamp(Math.atan2(dy, Math.max(dx, 1)), -1.4, 1.4); return true; },
    release() { const q = st && st.drag; if (!q) return true; st.drag = null; if (!q.far || q.k > 0.18) fire(); return true; },
  };
  /* For tests: throw at the best angle. */
  X.smashSolve = () => { if (!canThrow()) return null; const h = Z.hint(st.s, 90); st.aim = h.a; return fire() ? h : null; };
  X.smashState = () => st && { stage: st.z.stage, left: Z.left(st.s), aim: st.aim, fin: st.fin, ready: canThrow() };
  return { startSmash, stepSmash };
  };
})();
