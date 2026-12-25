/* PIECES OF HOME — The Long Wind: drawing, input and sound. Rules in globerules.js, data in puz-globe.js,
 * the globe itself in globe.js. Loaded before main.js, which calls this once with X.
 * Every streak on screen is moved by the same wind the rules use, so what you see is what decides it. */
(function () {
  'use strict';
  const SG = window.SG; SG.Play = SG.Play || {};
  SG.Play.wind = function (X) {
  const { $, G, S, A, clamp, toast, showTipBox, winPuzzle, endBriefing, isTouch } = X, W = SG.GlobeRules.W, RAD = Math.PI / 180;
  const calm = () => !!X.settings.reduce, io = p => { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); };
  const KIND = { dust: [1.0, 0.60, 0.13], rain: [0.22, 0.74, 1.0] }, NP = 3400, AMB = 1300;
  let st = null, hooked = false;

  /* A storm seen from above: cloud wound into arms by its spin, a clear eye, and a ring of moving
   * marks that shows which way it turns. */
  const STORM = `uniform float uS, uA, uT, uHot, uOpen; uniform vec3 uSunL; varying vec2 vUv; varying vec3 vP;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float fb(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.07 + 13.1; a *= 0.5; } return s; }
    void main(){ float r = length(vUv), a = atan(vUv.y, vUv.x); if (r > 1.0) discard; float lr = log(r + 0.05);
      float w = a - uA + uS * 2.3 * lr; vec2 q = vec2(cos(w), sin(w)) * (r * 5.0 + 1.2);
      float arms = 0.5 + 0.5 * cos(w * 3.0), cl = fb(q + 4.0), c2 = fb(q * 2.4 + 9.0);
      float d = smoothstep(0.34, 0.80, cl * 0.75 + arms * 0.36 * smoothstep(0.08, 0.35, r) + (1.0 - r) * 0.34 - r * 0.20 + (c2 - 0.5) * 0.35);
      d *= smoothstep(0.80, 0.42, r) * smoothstep(0.045, 0.105, r) * uOpen; float wall = exp(-pow((r - 0.115) * 26.0, 2.0)) * uOpen;
      float shade = 0.50 + 0.62 * fb(q * 1.7 + 2.0) + 0.25 * c2; vec3 tint = mix(vec3(1.0, 0.86, 0.74), vec3(0.80, 0.93, 1.0), uS * 0.5 + 0.5);
      vec3 c = tint * (shade * (0.55 + 0.55 * max(dot(normalize(vP), uSunL), 0.0)) + wall * 0.25); float al = clamp(d + wall * 0.7, 0.0, 0.96);
      float bolt = step(0.985, h(vec2(floor(uT * 7.0), uS + uSunL.x * 7.0))) * smoothstep(0.5, 0.0, length(vUv - 0.4 * vec2(sin(floor(uT * 7.0) * 3.0), cos(floor(uT * 7.0) * 5.0)))); c += vec3(0.7, 0.85, 1.0) * bolt * 1.6;
      float m = fract((a - uA * 0.5) * 12.0 / 6.28318), ar = abs(r - 0.90) * 16.0, chev = uS >= 0.0 ? m + ar * 0.45 : 1.0 - m + ar * 0.45; float mark = smoothstep(0.50, 0.58, chev) * smoothstep(0.98, 0.90, chev) * smoothstep(1.0, 0.75, ar);
      float k = mark * (0.55 + 0.45 * uHot) * uOpen; c = mix(c, mix(tint, vec3(1.0), 0.5), k); al = max(al, k); float rim = smoothstep(0.03, 0.0, abs(r - 0.965)) * uHot * uOpen; c = mix(c, vec3(1.0), rim); al = max(al, rim * 0.9);
      gl_FragColor = vec4(c, al); }`;
  SG.StormShader = STORM;   // the film before this puzzle uses the same storms (story.js)

  function startWind(def) {
    close(); if (!hooked) { hooked = true; S.onFrame(frame); }
    const z = G.pz, g = SG.Globe.make(X, def.at), T = g.T;
    Object.assign(z, { stage: 0, moves: 0, unit: 'flips', par: def.stages.reduce((a, s) => a + W.left(s, W.start(s)), 0) + def.extra, fin: null, sel: 0 });
    st = { z, g, T, t: 0, storms: [], hist: [], marks: [], greens: [0, 0, 0], calm: { value: 1 }, rung: [] }; g.U.uClouds.value = 0.3;
    // The wind itself: short streaks whose tails trail behind their heads.
    const P = st.P = { pos: new Float32Array(NP * 6), col: new Float32Array(NP * 8), h: [], tl: new Float32Array(NP * 3), age: new Float32Array(NP), life: new Float32Array(NP), kind: new Int8Array(NP), lift: new Float32Array(NP) };
    const geo = g.keep(new T.BufferGeometry()); geo.setAttribute('position', new T.BufferAttribute(P.pos, 3)); geo.setAttribute('color', new T.BufferAttribute(P.col, 4));
    P.geo = geo; P.obj = new T.LineSegments(geo, g.keep(new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }))); P.obj.frustumCulled = false; P.obj.renderOrder = 4; g.root.add(P.obj);
    // Bright grains riding on the front of the dust and rain, so the streams have body.
    const gg = g.keep(new T.BufferGeometry()); P.gp = new Float32Array((NP - AMB) * 3); P.gc = new Float32Array((NP - AMB) * 4); gg.setAttribute('position', new T.BufferAttribute(P.gp, 3)); gg.setAttribute('color', new T.BufferAttribute(P.gc, 4)); P.gg = gg;
    P.grain = new T.Points(gg, g.keep(new T.PointsMaterial({ size: 1.9, map: g.K.tex.dot, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }))); P.grain.frustumCulled = false; P.grain.renderOrder = 5; g.root.add(P.grain);
    for (let i = 0; i < NP; i++) { P.h.push([0, 1, 0]); P.age[i] = 1; P.life[i] = 0; P.kind[i] = i < AMB ? -1 : 0; }
    st.path = [0, 1].map(k => { const q = g.keep(new T.BufferGeometry()); q.setAttribute('position', new T.BufferAttribute(new Float32Array(900), 3)); const l = new T.Line(q, g.keep(new T.LineBasicMaterial({ color: k ? 0x6fcfff : 0xffc46a, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }))); l.frustumCulled = false; g.root.add(l); return l; });
    document.body.classList.add('boarding', 'globing'); $('#board-bar').classList.remove('hidden'); $('#b-undo').classList.remove('hidden');
    A.startMusic('calm'); build(0);
  }
  /* On a tall, narrow screen, stand further back so both shores fit. */
  const tall = () => clamp(1.12 / (innerWidth / innerHeight), 1, 1.42);
  function build(i) {
    const z = st.z, s = z.def.stages[i], g = st.g, T = st.T, U = g.U;
    st.storms.forEach(q => { g.root.remove(q.m); g.root.remove(q.glow); }); st.marks.forEach(m => m.objs.forEach(o => g.root.remove(o))); $('#labels').innerHTML = '';
    Object.assign(z, { stage: i, s, spins: W.start(s), sel: 0, pause: 0, from: z.moves, wins: W.wins(s) }); st.hist = []; st.fill = s.streams.map(() => 0); st.over = -1;
    st.field = W.prep(s, z.spins);
    st.storms = s.storms.map((q, k) => {
      const d = g.dir(q[0], q[1]), mat = g.keep(new T.ShaderMaterial({ uniforms: { uS: { value: q[2] }, uA: { value: k * 1.7 }, uT: U.uT, uHot: { value: 0 }, uOpen: { value: 0 }, uSunL: U.uSun }, vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: STORM, transparent: true, depthWrite: false }));
      const m = new T.Mesh(g.disc(d, 10.5, 1.022), mat); m.renderOrder = 3; g.root.add(m); const glow = g.sprite(0x9fe0ff, 34); glow.position.copy(g.pos(d, 1.05)); glow.material.opacity = 0;
      return { d, m, u: mat.uniforms, s: q[2], glow, pop: 0 };
    });
    // The land at the end of each stream, the source, and the calms.
    st.marks = []; const lab = (d, text, cls) => { const el = document.createElement('span'); el.className = 'city ' + (cls || ''); el.textContent = text; $('#labels').appendChild(el); return { d, el }; };
    st.tags = [];
    s.streams.forEach((m, k) => {
      const d = g.dir(m.to[0], m.to[1]), f = g.dir(m.from[0], m.from[1]), c = m.kind === 'rain' ? 0x6fd0ff : 0xffc061; U.uDry.value[k].set(d.x, d.y, d.z, (m.r + 3) * RAD); U.uGreen.value[k] = st.greens[k] = 0;
      const ring = new T.Mesh(g.disc(d, m.r * 1.08, 1.012, 48), g.keep(new T.ShaderMaterial({ uniforms: { uT: U.uT, uF: { value: 0 }, uC: { value: new T.Color(c) } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float uT, uF; uniform vec3 uC; varying vec2 vUv; void main(){ float r = length(vUv), a = atan(vUv.x, vUv.y) / 6.28318 + 0.5; float e = smoothstep(0.045, 0.0, abs(r - 0.93)); float on = step(a, uF); float dash = step(0.5, fract(a * 28.0 + uT * 0.25)); gl_FragColor = vec4(mix(uC, vec3(0.55, 1.0, 0.6), on), e * max(on, dash * 0.75)); }', transparent: true, depthWrite: false }))); ring.renderOrder = 2; g.root.add(ring);
      const src = g.sprite(c, 30); src.position.copy(g.pos(f, 1.02)); st.marks.push({ ring, src, objs: [ring, src] });
      st.tags.push(lab(d, m.name, 'big')); st.tags.push(lab(f, m.kind === 'rain' ? 'Rain' : 'Sahara dust'));
    });
    for (let k = s.streams.length; k < 3; k++) U.uDry.value[k].w = 0;
    (s.walls || []).forEach(w => {
      const d = g.dir(w[0], w[1]), m = new T.Mesh(g.disc(d, w[2], 1.01), g.keep(new T.ShaderMaterial({ uniforms: { uT: U.uT, uO: st.calm }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float uT, uO; varying vec2 vUv; void main(){ float r = length(vUv); float rip = 0.5 + 0.5 * sin(r * 22.0 + uT * 1.6); gl_FragColor = vec4(mix(vec3(0.01, 0.02, 0.05), vec3(0.45, 0.55, 0.75), rip * 0.16 + smoothstep(0.05, 0.0, abs(r - 0.95)) * 0.7), smoothstep(1.0, 0.86, r) * 0.72 * uO); }', transparent: true, depthWrite: false }))); m.renderOrder = 2; g.root.add(m); st.marks.push({ objs: [m] }); st.tags.push(lab(d, 'Dead calm'));
    });
    const v = s.view; if (!i) { g.sunAt(v.lon + 24, 28); g.look({ lon: v.lon + (calm() ? 0 : 85), lat: calm() ? v.lat : 24, dist: calm() ? v.dist : 560, snap: true, ease: 1 }); } else { X.banner(s.title, `${i + 1} of ${z.def.stages.length}`, 1.8); toast(s.say); A.play('whoosh'); }
    g.look({ lon: v.lon, lat: v.lat, dist: v.dist * tall(), ease: 1.25 }); trace(); stats(); for (let k = 0; k < NP; k++) st.P.life[k] = 0;
  }
  function close() { if (!st) return; const s = st; st = null; s.g.close(); document.body.classList.remove('boarding', 'globing', 'core-on'); $('#labels').innerHTML = ''; X.canvasEl.style.cursor = ''; }
  /* Where each stream really goes, from the rules. */
  function trace() {
    const z = st.z, s = z.s; st.tr = s.streams.map((_, k) => W.trace(s, z.spins, k));
    st.path.forEach((l, k) => { const t = st.tr[k]; l.visible = !!t; if (!t) return; const a = l.geometry.attributes.position, n = Math.min(300, t.pts.length), step = Math.max(1, Math.floor(t.pts.length / 300)); let c = 0; for (let i = 0; i < n && i * step < t.pts.length; i++) { const p = t.pts[i * step], h = SG.Globe.R * 1.016; a.setXYZ(i, p[0] * h, p[1] * h, p[2] * h); c++; } a.needsUpdate = true; l.geometry.setDrawRange(0, c); });
  }
  function stats() {
    const z = st.z, s = z.s, hit = st.tr.filter(t => t.hit).length;
    const tell = s.streams.map((m, k) => st.tr[k].hit ? `${m.name} reached` : st.tr[k].end === 'wall' ? `${m.kind === 'rain' ? 'Rain' : 'Dust'} lost in the calm` : `${m.kind === 'rain' ? 'Rain' : 'Dust'} missing ${m.name}`).join(' · ');
    $('#obj-stats').innerHTML = `<span class="bd-chips">${z.def.stages.map((_, i) => `<i class="${i < z.stage ? 'on' : i === z.stage ? 'now' : ''}"></i>`).join('')}</span><span class="bd-stage">${tell}</span>`; return hit;
  }

  /* ================= PLAY ================= */
  const busy = () => !st || st.z.done || st.z.fin || st.z.pause > 0 || G.paused;
  function flip(k, back) {
    if (busy()) return false; const z = st.z; endBriefing(); if (!back) { st.hist.push(k); z.moves++; }
    z.spins[k] = -z.spins[k]; z.sel = k; const q = st.storms[k]; q.pop = 1; st.show = -1; A.play('whoosh'); A.play('thunder'); if (!calm()) S.shake(0.8);
    const was = st.tr.map(t => t.hit); trace(); stats(); st.tr.forEach((t, i) => { if (t.hit && !was[i]) A.play('spark', 1); }); return true;
  }
  function undo() { if (busy() || !st.hist.length) return; const k = st.hist.pop(); st.z.moves = Math.max(st.z.from, st.z.moves - 1); flip(k, true); }
  function reset() { if (busy()) return; const z = st.z; z.spins = W.start(z.s); z.moves = z.from; st.hist = []; A.play('ui'); trace(); stats(); }
  function hint() {
    if (busy()) return; const z = st.z, H = z.def.hints; z.hintIdx++; A.play('ui'); if (z.hintIdx <= H.length) { showTipBox(`Hint ${z.hintIdx} of ${H.length}`, H[z.hintIdx - 1], 14000); return; }
    const h = W.hint(z.s, z.spins, z.wins); if (!h) return; st.show = h.storm; showTipBox('Next step', `Flip the storm that’s glowing. ${h.left === 1 ? 'That finishes it.' : `${h.left} flips to go.`}`, 12000);
  }
  function solved() {
    const z = st.z; A.play('saved'); st.show = -1; if (z.stage + 1 < z.def.stages.length) { z.pause = calm() ? 1.2 : 2.4; return; }
    z.fin = { t: 0, dur: calm() ? 3 : 6.5 }; document.body.classList.add('core-on'); $('#board-bar').classList.add('hidden'); $('#labels').innerHTML = ''; st.tags = []; X.hideTip(); X.banner('The forest breathes', 'The desert feeds it, one grain at a time', 4);
    const c = st.g.cam; st.g.look({ lon: c.lon - 34, lat: 6, dist: 345, ease: calm() ? 9 : 0.6, full: true }); A.play('lift'); setTimeout(() => A.play('finishGood'), 1300);
  }
  const skipFinale = () => { const f = st && st.z.fin; if (!f) return false; if (f.t > 1.4) f.t = f.dur; return true; };

  const vel = [0, 0, 0];
  function spawn(P, i, s, view) {
    const amb = i < AMB, R = SG.Globe.R; let d;
    if (amb) { const a = Math.random() * 6.283, r = Math.acos(1 - Math.random() * 0.42) , e = view, x = Math.abs(e.y) > 0.95 ? new st.T.Vector3(1, 0, 0) : new st.T.Vector3(0, 1, 0), u = x.cross(e).normalize(), w = e.clone().cross(u); d = e.clone().multiplyScalar(Math.cos(r)).addScaledVector(u, Math.sin(r) * Math.cos(a)).addScaledVector(w, Math.sin(r) * Math.sin(a)); P.kind[i] = -1; }
    else { const k = i % s.streams.length, m = s.streams[k], q = Math.sqrt(Math.random()) * 2.1, a = Math.random() * 6.283; d = st.g.dir(m.from[0] + Math.cos(a) * q, m.from[1] + Math.sin(a) * q); P.kind[i] = k; }
    const h = P.h[i]; h[0] = d.x; h[1] = d.y; h[2] = d.z; P.tl[i * 3] = d.x; P.tl[i * 3 + 1] = d.y; P.tl[i * 3 + 2] = d.z; P.life[i] = amb ? 1.4 + Math.random() * 2.4 : 6.5 + Math.random(); P.age[i] = amb ? 0 : 0; P.lift[i] = R * (1.012 + Math.random() * (amb ? 0.006 : 0.022));
  }
  function blow(dt, s, power) {
    const P = st.P, F = st.field, goals = s.streams.map(m => ({ n: st.g.dir(m.to[0], m.to[1]), c: Math.cos(m.r * 0.72 * RAD) })), walls = (s.walls || []).map(w => ({ n: st.g.dir(w[0], w[1]), c: Math.cos(w[2] * RAD) })), eye = st.g.dir(st.g.cam.lon, st.g.cam.lat), sp = dt * 0.62, tk = 1 - Math.exp(-dt * 5.5); let left = Math.ceil(dt * 300);
    for (let i = 0; i < NP; i++) {
      const h = P.h[i], amb = i < AMB, j = i * 6, c8 = i * 8, g4 = (i - AMB) * 4;
      if (P.age[i] >= P.life[i]) { if (!amb && left-- <= 0) { P.col[c8 + 3] = P.col[c8 + 7] = P.gc[g4 + 3] = 0; continue; } spawn(P, i, s, eye); if (amb && st.t < 0.5) P.age[i] = Math.random() * P.life[i]; }
      P.age[i] += dt; W.vel(h, F, vel); let x = h[0] + vel[0] * sp, y = h[1] + vel[1] * sp, z = h[2] + vel[2] * sp; const l = 1 / Math.hypot(x, y, z); h[0] = x *= l; h[1] = y *= l; h[2] = z *= l;
      const T3 = i * 3; P.tl[T3] += (x - P.tl[T3]) * tk; P.tl[T3 + 1] += (y - P.tl[T3 + 1]) * tk; P.tl[T3 + 2] += (z - P.tl[T3 + 2]) * tk;
      let b;
      if (amb) { const f = P.age[i] / P.life[i]; b = Math.sin(Math.min(1, f) * Math.PI) * 0.5; P.col[c8] = P.col[c8 + 4] = 0.8; P.col[c8 + 1] = P.col[c8 + 5] = 0.93; P.col[c8 + 2] = P.col[c8 + 6] = 1; P.col[c8 + 3] = b; }
      else {
        const k = P.kind[i], g = goals[k]; if (!g) { P.age[i] = 99; continue; }
        if (x * g.n.x + y * g.n.y + z * g.n.z > g.c) P.age[i] = Math.max(P.age[i], P.life[i] - 0.5);   // it settles
        for (const w of walls) if (x * w.n.x + y * w.n.y + z * w.n.z > w.c) P.age[i] = Math.max(P.age[i], P.life[i] - 0.45);
        b = Math.min(1, P.age[i] * 2) * Math.min(1, (P.life[i] - P.age[i]) * 2.2) * power; const c = KIND[s.streams[k].kind], q = (i - AMB) * 3, e = P.lift[i] * 1.001;
        const tw = Math.abs(Math.sin(i * 1.7 + st.t * 5)), hi = i % 6 ? 0 : 0.6; for (let m = 0; m < 3; m++) { const v = c[m] + (1 - c[m]) * hi * tw; P.col[c8 + m] = P.col[c8 + 4 + m] = c[m]; P.gc[g4 + m] = v; } P.col[c8 + 3] = b * 0.55; P.gc[g4 + 3] = b * (0.45 + 0.5 * tw); P.gp[q] = x * e; P.gp[q + 1] = y * e; P.gp[q + 2] = z * e;
      }
      P.col[c8 + 7] = 0; const r = P.lift[i]; P.pos[j] = x * r; P.pos[j + 1] = y * r; P.pos[j + 2] = z * r; P.pos[j + 3] = P.tl[T3] * r; P.pos[j + 4] = P.tl[T3 + 1] * r; P.pos[j + 5] = P.tl[T3 + 2] * r;
    }
    P.geo.attributes.position.needsUpdate = P.geo.attributes.color.needsUpdate = P.gg.attributes.position.needsUpdate = P.gg.attributes.color.needsUpdate = true;
  }
  function frame(dt) {
    if (!st) return; const z = st.z; if (G.pz !== z || G.ret || G.showEarth || G.cut || G.scene !== 'puzzle') { close(); return; }
    if (G.paused) dt = 0; const t = st.t += dt, g = st.g, s = z.s, k = 1 - Math.exp(-dt * 8), hot = z.kb ? z.sel : st.over;
    st.storms.forEach((q, i) => {
      // A storm slows, stops and turns round; the wind follows it.
      q.s += clamp(z.spins[i] - q.s, -dt * 3.4, dt * 3.4); st.field[i].s = q.s; q.u.uS.value = q.s; q.u.uA.value += q.s * dt * (calm() ? 0.5 : 1.25); q.u.uOpen.value += (1 - q.u.uOpen.value) * (1 - Math.exp(-dt * 1.6)); q.pop = Math.max(0, q.pop - dt * 1.4);
      const h = i === hot && !busy() ? 1 : st.show === i ? 0.6 + 0.4 * Math.sin(t * 7) : 0; q.u.uHot.value += (h - q.u.uHot.value) * k; q.glow.material.opacity = q.pop * 0.55 + (st.show === i ? 0.3 + 0.2 * Math.sin(t * 7) : 0); q.glow.material.color.setHex(st.show === i ? 0xffd166 : 0x9fe0ff); q.glow.scale.setScalar(30 + (1 - q.pop) * 26);
    });
    if (dt) blow(dt, s, 1);
    s.streams.forEach((_, i) => {
      const hit = st.tr[i].hit, f = st.fill[i] = clamp(st.fill[i] + dt * (hit ? 0.42 : -0.7) * (hit && !busy() || z.fin || z.pause ? 1 : hit ? 0.42 : 1), 0, 1), m = st.marks[i];
      const step = Math.floor(f * 5); if (step > (st.rung[i] || 0) && !z.fin) A.play('note', [62, 66, 69, 74, 78, 81][step] + i * 5); st.rung[i] = step;
      m.ring.material.uniforms.uF.value = f; st.greens[i] = f; g.U.uGreen.value[i] = f; m.src.scale.setScalar(26 + 3 * Math.sin(t * 2.4 + i)); m.src.material.opacity = 0.5; st.path[i].material.opacity = (0.22 + 0.08 * Math.sin(t * 3)) * (z.fin ? Math.max(0, 1 - z.fin.t) : 1);
    });
    st.tags.forEach(q => { const p = g.screen(q.d, 1.02); q.el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -50%)`; q.el.style.opacity = p.front ? 1 : 0; });
    if (dt && !busy() && st.fill.every(f => f >= 1)) solved();
    if (z.pause > 0 && dt) { z.pause -= dt; if (z.pause <= 0) { z.pause = 0; build(z.stage + 1); } }
    if (z.fin && dt && !z.done) { z.fin.t += dt; st.calm.value = Math.max(0, 1 - z.fin.t * 0.8); g.U.uDry.value.forEach((d, i) => { if (d.w > 0 && i < s.streams.length) d.w += dt * 0.012; }); if (z.fin.t >= z.fin.dur) winPuzzle(); }
  }
  function stepWind(dt) { X.readPadBoard(); if (st) st.g.step(dt); }

  /* ================= INPUT ================= */
  const under = e => { const p = st.g.pick(e); if (!p) return -1; let b = -1, bd = Math.cos((isTouch() ? 11 : 10) * RAD); st.storms.forEach((q, i) => { const d = p.dot(q.d); if (d > bd) { bd = d; b = i; } }); return b; };
  X.on.wind = {
    dir(d) { if (busy()) { skipFinale(); return true; } const z = st.z, n = st.storms.length; if (z.kb) z.sel = (z.sel + (d === 1 || d === 2 ? 1 : n - 1)) % n; z.kb = true; endBriefing(); A.play('hover'); return true; },
    action() { if (busy()) { skipFinale(); return true; } if (!st.z.kb) { st.z.kb = true; return true; } flip(st.z.sel); return true; },
    undo() { undo(); return true; }, reset() { reset(); return true; }, hint() { hint(); return true; },
    pointer(e) { if (skipFinale() || busy()) return true; st.z.kb = false; const k = under(e); if (k >= 0) flip(k); return true; },
    move(e) { if (!st) return true; const k = busy() ? -1 : under(e); if (k !== st.over && k >= 0) A.play('hover'); st.over = k; if (k >= 0) st.z.kb = false; X.canvasEl.style.cursor = k >= 0 ? 'pointer' : ''; return true; },
  };
  /* For tests: flip the next storm on the shortest way to a win. */
  X.windSolve = () => { if (busy()) return null; const h = W.hint(st.z.s, st.z.spins, st.z.wins); return h && flip(h.storm) ? h : null; };
  X.windState = () => st && { stage: st.z.stage, spins: st.z.spins, fill: st.fill, hit: st.tr.map(t => t.end), fin: st.z.fin, screen: st.storms.map(q => { const p = st.g.screen(q.d, 1.02); return [Math.round(p.x), Math.round(p.y)]; }) };
  return { startWind, stepWind };
  };
})();
