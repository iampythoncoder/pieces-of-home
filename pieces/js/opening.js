/* PIECES OF HOME — the opening. It starts the moment New game is pressed, from the exact picture on the
 * title screen, and is cut to its own score (A.score in audio.js):
 *   launch   the camera is torn off Earth, past the Moon, out into the dark
 *   over     the Hammer goes over your head
 *   strike   everything we threw at it
 *   board, bay   everyone runs for the Arks, and the door shuts behind the last of them (boarding.js)
 *   exodus   the Arks take off, and the lights go out
 *   rush, near, sky   three quick cuts, then silence        impact   (impact.js)
 *   title    the name builds itself out of shards, with the Sun behind the broken Earth
 *   loom, tug, go     what you have, and what to do
 * Highlights plays a shorter cut of the same shots (SG.Films.trailer). The words are in content.js. */
(function () {
  'use strict';
  const SG = window.SG, kit = SG.FilmKit; if (!kit || !kit.story) return;
  const { F, film, seg, io, out, inn, lerp, clamp, rnd, bump, story, unit, add, mix, yawOf, zero, SUN, ARK, MOON } = kit, PI = Math.PI, TAU = PI * 2, W = SG.World;
  const X = () => kit.X, S = () => kit.S, T = () => kit.T, score = (...a) => { const s = kit.A.score; if (s) s.play(...a); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const IN = unit([1700, 420, -1500]), OUTW = IN.map(v => -v);            // where the Hammer comes from, and where it is going
  const SIDE = unit(cross(OUTW, [0, 1, 0])), UP = unit(cross(SIDE, OUTW)), FAR = IN.map(v => v * 3300);
  const from = (o, ...p) => { let r = o; for (let i = 0; i < p.length; i += 2) r = add(r, p[i], p[i + 1]); return r; };

  /* ---------- tools for this film ---------- */
  /* A hand-held camera with a real lens: position, target, then { fov, roll, hand, up }. */
  F.lens = function (p, l, o) {
    o = o || {}; const asp = innerWidth / Math.max(1, innerHeight), d = Math.hypot(l[0] - p[0], l[1] - p[1], l[2] - p[2]), h = this.reduce ? 0 : (o.hand === undefined ? 0.25 : o.hand) * 0.01 * d, t = this.T;
    const j = s => (Math.sin(t * 1.7 + s) * 0.5 + Math.sin(t * 4.3 + s * 2.1) * 0.28 + Math.sin(t * 11.7 + s * 3.3) * 0.12) * h; let fov = o.fov || 45;
    if (asp < 1.4) fov = Math.min(112, 2 * Math.atan(Math.tan(fov * PI / 360) * Math.pow(1.4 / asp, 0.62)) * 180 / PI);   // narrow screens: a wider lens keeps the subject in frame
    S().camLook({ px: p[0], py: p[1], pz: p[2], lx: l[0] + j(0), ly: l[1] + j(2), lz: l[2] + j(5), fov, hard: true, roll: (o.roll || 0) * (this.reduce ? 0 : 1), up: o.up, snap: true, reduce: this.reduce }, this.dt || 0.016);
  };
  /* Streaks of light rushing past the lens. w.go(speed, k): speed in units a second (minus = flying backwards). */
  F.warp = function (n, hex) {
    const Tn = T(), g = new Tn.BufferGeometry(), a = new Float32Array(n * 16), e = new Float32Array(n * 8), ix = [];
    for (let i = 0; i < n; i++) {
      const q = rnd(0, TAU), r = 5 + Math.pow(Math.random(), 0.7) * 95, z = Math.random(), w = rnd(0.05, 0.2) * (0.5 + r / 40);
      for (let j = 0; j < 4; j++) { a.set([Math.cos(q) * r, Math.sin(q) * r, z, w], (i * 4 + j) * 4); e.set([j >> 1, j & 1 ? 1 : -1], (i * 4 + j) * 2); } const b = i * 4; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
    g.setAttribute('position', new Tn.BufferAttribute(new Float32Array(n * 12), 3)); g.setAttribute('a', new Tn.BufferAttribute(a, 4)); g.setAttribute('e', new Tn.BufferAttribute(e, 2)); g.setIndex(ix);
    const m = new Tn.ShaderMaterial({ transparent: true, depthWrite: false, blending: Tn.AdditiveBlending, side: Tn.DoubleSide, toneMapped: false, uniforms: { uZ: { value: 0 }, uL: { value: 1 }, uK: { value: 0 }, c: { value: new Tn.Color(hex || 0xbfdcff) } },
      vertexShader: 'attribute vec4 a; attribute vec2 e; uniform float uZ, uL, uK; varying float vK; varying vec2 vE; void main(){ float z = -mod(a.z * 460.0 + uZ, 460.0), zz = min(z - e.x * uL, -0.7); vec2 w = vec2(-a.y, a.x) / length(a.xy) * a.w * e.y; vE = e; vK = uK * (1.0 - smoothstep(260.0, 460.0, -z)) * smoothstep(0.0, 30.0, -z); gl_Position = projectionMatrix * vec4(a.xy + w, zz, 1.0); }',
      fragmentShader: 'uniform vec3 c; varying float vK; varying vec2 vE; void main(){ float s = 1.0 - abs(vE.y); gl_FragColor = vec4(mix(c, vec3(1.0), 0.4 * s) * s * vK * (1.0 - vE.x * 0.7), 1.0); }' });
    const o = new Tn.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; this.put(o); const u = m.uniforms;
    o.go = (speed, k) => { u.uZ.value = (u.uZ.value - speed * (this.dt || 0.016)) % 460; u.uL.value = 2 + Math.abs(speed) * 0.045; u.uK.value = this.reduce ? 0 : k; o.visible = u.uK.value > 0.004; }; return o;
  };
  /* A ball of fire that boils, cools to smoke and tears apart. b.go(k, size) with k 0..1. */
  F.fire = function (seed) {
    const fx = S().fx && S().fx(), vol = fx && fx.volume({ seed: seed * 0.37, steps: this.reduce ? 18 : 30 }); if (vol) { this.put(vol); return vol; }   // a real volume where the browser can (gpufx.js), else this shell
    const Tn = T(), m = new Tn.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { k: { value: 0 }, s: { value: seed || 0 } },
      vertexShader: `uniform float k, s; varying vec3 vP; varying float vF; varying float vH; float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
        void main(){ vec3 q = position * 2.1 + s; float d = n(q + k * 0.8) * 0.65 + n(q * 2.3 - k) * 0.35; vH = d; vP = position; vec3 p = position * (0.62 + 0.62 * d); vec4 mv = modelViewMatrix * vec4(p, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float k, s; varying vec3 vP; varying float vF; varying float vH; float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
        float bil(vec3 p){ return abs(2.0 * n(p) - 1.0) * 0.5 + abs(2.0 * n(p * 2.1 + 3.0) - 1.0) * 0.27 + abs(2.0 * n(p * 4.3 + 9.0) - 1.0) * 0.15 + abs(2.0 * n(p * 8.9) - 1.0) * 0.08; }
        void main(){ vec3 p = vP + 0.18 * vec3(n(vP * 3.0 + k), n(vP * 3.0 + 5.0 - k), n(vP * 3.0 + 9.0)); float f = bil(p * 3.2 + s - vec3(0.0, k * 0.9, 0.0)), t = 1.42 - k * 2.1 - f * 1.25 + (vH - 0.5) * 1.1 + 0.25 * vF;
          vec3 c = vec3(0.045, 0.036, 0.034) * (0.5 + 1.6 * f); c = mix(c, vec3(0.62, 0.055, 0.006), smoothstep(-0.10, 0.28, t)); c = mix(c, vec3(1.0, 0.36, 0.045), smoothstep(0.22, 0.62, t)); c = mix(c, vec3(1.0, 0.80, 0.48) * 1.2, smoothstep(0.62, 1.15, t));
          float edge = smoothstep(0.10, 0.75, vF + (0.35 - f) * 0.55), rot = 1.0 - smoothstep(-0.12, 0.30, k * 1.25 - 0.55 + (f - 0.35) * 1.1); gl_FragColor = vec4(c, clamp(edge * rot, 0.0, 1.0)); }` });
    const o = new Tn.Mesh(new Tn.SphereGeometry(1, 72, 48), m); this.put(o); o.visible = false; o.go = (k, size) => { o.visible = k > 0 && k < 1; m.uniforms.k.value = k; o.scale.setScalar(size || 1); }; return o;
  };
  /* Thousands of people leaving at once: ships that rise off the ground around `c` and bend towards the Ark. */
  F.exodus = function (c, fwd, n) {
    const Tn = T(), hull = new Tn.InstancedMesh(new Tn.ConeGeometry(0.16, 0.9, 5).rotateX(PI / 2), this.own(new Tn.MeshBasicMaterial({ color: 0xf2f6ff })), n), side = unit(cross(fwd, c));
    const tm = this.own(new Tn.ShaderMaterial({ transparent: true, depthWrite: false, blending: Tn.AdditiveBlending, toneMapped: false, side: Tn.DoubleSide,
      vertexShader: 'varying float vL; void main(){ vL = clamp(position.z + 1.0, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vL; void main(){ float a = vL * vL; gl_FragColor = vec4(mix(vec3(1.0, 0.45, 0.12), vec3(1.0, 0.93, 0.8), a) * a * a * 0.95, 1.0); }' }));
    const tail = new Tn.InstancedMesh(new Tn.CylinderGeometry(0.13, 0.03, 1, 5, 1, true).rotateX(PI / 2).translate(0, 0, -0.5), tm, n); hull.frustumCulled = tail.frustumCulled = false; this.put(hull); this.put(tail);
    const M = new Tn.Matrix4(), q = new Tn.Quaternion(), v = new Tn.Vector3(), s = new Tn.Vector3(), p = new Tn.Vector3(), z = new Tn.Vector3(0, 0, 1), sh = [];
    for (let i = 0; i < n; i++) {
      // Thickest just ahead of the camera, thinning towards the horizon.
      const a = Math.pow(Math.random(), 1.35) * 0.95 + 0.02, w = rnd(-1, 1) * (0.05 + a * 0.62), g = unit(from(c, fwd, Math.tan(a) * 0.9, side, w)), h = rnd(20, 46);
      sh.push({ d: Math.random() * 10.5 - 4.5, s: rnd(0.3, 0.62), a: g.map(k => k * 109.6), b: from(g.map(k => k * (110 + h)), fwd, h * 0.35), e: from(ARK, [0, 1, 0], rnd(-14, 14), side, rnd(-40, 40)), r: rnd(5.5, 8.5) });
    }
    const at = (o, u) => { const k = Math.pow(u, 1.7), i = 1 - k; return [0, 1, 2].map(j => i * i * o.a[j] + 2 * i * k * o.b[j] + k * k * o.e[j]); };
    return { go: t => { sh.forEach((o, i) => { const u = clamp((t - o.d) / o.r, 0, 1), on = u > 0 && u < 1, x = at(o, u), y = at(o, Math.min(1, u + 0.012)), sp = Math.hypot(y[0] - x[0], y[1] - x[1], y[2] - x[2]); p.set(x[0], x[1], x[2]); v.set(y[0] - x[0], y[1] - x[1], y[2] - x[2]).normalize(); if (!sp) v.set(o.a[0], o.a[1], o.a[2]).normalize(); q.setFromUnitVectors(z, v); const g = on ? o.s : 1e-5; hull.setMatrixAt(i, M.compose(p, q, s.set(g, g, g))); tail.setMatrixAt(i, M.compose(p, q, s.set(g * 1.2, g * 1.2, on ? Math.min(20, 1.4 + sp * 9) : 1e-5))); }); hull.instanceMatrix.needsUpdate = tail.instanceMatrix.needsUpdate = true; } };
  };

  /* ---------- the title: every letter is broken in three, and mends ---------- */
  function lettering() {
    const el = document.createElement('div'); el.id = 'op-title'; el.setAttribute('aria-label', 'Pieces of Home'); const bits = [], seeds = [0.13, 0.71, 0.37, 0.92, 0.55, 0.24, 0.83, 0.46]; let n = 0;
    ['Pieces', 'of', 'Home'].forEach(w => {
      const word = document.createElement('span'); word.className = 'w'; el.appendChild(word);
      [...w].forEach(ch => {
        const s = document.createElement('span'); s.className = 'l'; s.textContent = ch; word.appendChild(s); const i = n++, r = k => seeds[(i * 3 + k) % 8], cx = 38 + r(0) * 24, cy = 36 + r(1) * 28, a0 = r(2) * TAU;
        for (let j = 0; j < 3; j++) {
          const b = document.createElement('i'), a = a0 + j * TAU / 3, pt = q => (cx + Math.cos(q) * 260).toFixed(1) + '% ' + (cy + Math.sin(q) * 260).toFixed(1) + '%'; b.textContent = ch; b.setAttribute('aria-hidden', 'true');
          b.style.clipPath = `polygon(${cx}% ${cy}%, ${pt(a)}, ${pt(a + TAU / 6)}, ${pt(a + TAU / 3)})`; s.appendChild(b); const o = a + TAU / 6;
          bits.push({ b, s, i, j, x: Math.cos(o) * rnd(90, 330) + (i - 5.5) * 34, y: Math.sin(o) * rnd(70, 230), r: rnd(-150, 150), z: rnd(1.6, 3.2) });
        }
      });
    });
    return { el, bits, n };
  }

  /* ---------- the shots ---------- */
  const flash = (f, v) => { S().burst = Math.max(S().burst || 0, f.reduce ? v * 0.14 : v); };
  const rock = (p, s, d) => { d = d || OUTW; S().asteroid({ x: p[0], y: p[1], z: p[2], dx: d[0], dy: d[1], dz: d[2], s }); };
  const HARD = { bay: 1, over: 1, near: 1, sky: 1, hush: 1, rush: 1, impact: 1 };
  // The evacuation is filmed low over the night side, looking along the ground to the sunrise.
  const DAWN = 0.40;                                                      // how far past the edge of night the camera hangs
  function dawnSpot(turn) { const a = unit(cross(SUN, [0, 1, 0])), b = unit(cross(a, SUN)), r = [0, 1, 2].map(i => b[i] * Math.cos(turn) + a[i] * Math.sin(turn)); return unit(add(r, SUN, -DAWN)); }

  function build(f) {
    f.tidy(9000); S().guides(false); S().asteroid({ x: 9000, y: 0, z: 0, dx: 1, dy: 0, dz: 0 }); S().asteroid(null);   // clear the stage, and build the Hammer now rather than mid-shot
    f.rush = f.warp(280); f.smoke = f.warp(150, 0xff9a4a);
    f.in('strike', () => {
      f.shots8 = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => ({ hit: i < 8 ? 0.85 + i * 0.27 : 3.35, p: f.glow(0xd8f0ff, 3.4, 0, 0, 0, 0), b: f.beam(0x6fc4ff, 0.24, 0xeaf6ff), fl: f.glow(i % 2 ? 0xffb060 : 0xfff0d8, 10, 0, 0, 0, 0), d: unit([rnd(-0.55, 0.55), rnd(-0.5, 0.5), 1]), o: [rnd(-46, 46), rnd(-30, 34)] }));
      f.ball = [f.fire(3), f.fire(11), f.fire(23)]; f.ring = f.wave(0x8a5a34, 0, 0, 0); f.bits = [];
      for (let i = 0; i < 22; i++) { const m = f.rock(i + 60, rnd(0.8, 3.6), 0, 0, 0, 1); f.bits.push({ m, v: unit([rnd(-1, 1), rnd(-1, 1), rnd(0.1, 1.1)]), s: rnd(16, 62), r: rnd(-3, 3) }); }
    });
    f.in('board', () => { f.field = f.boarding(); });
    f.in('exodus', () => { let best = 0, bd = -9; for (let i = 0; i < 24; i++) { const c = dawnSpot(i / 24 * TAU), l = c[1] * 0.2 + S().cityGlow(from(c, unit(add(SUN, c, -dot(SUN, c))), 0.16)); if (l > bd) { bd = l; best = c; } } f.c0 = best; f.fw = unit(add(SUN, best, -dot(SUN, best))); f.out = f.exodus(f.c0, f.fw, f.reduce ? 200 : 700); });
    f.in('loom', () => { f.threads = [0, 1, 2, 3, 4].map(() => f.beam(0x18b8ff, 4, 0x8ff0ff)); f.spark = f.glow(0xbff6ff, 26, 0, 0, 0, 0); });
    f.in('tug', () => { f.ray = f.beam(0x5ef0ff, 0.5); f.scan = f.wave(0x7dffb2, 0, 0, 0); f.rk = f.chunk('crust', 4.6, 9, 0, 0, 0); });
    f.in('go', () => {
      const a = Math.atan2(SUN[2], SUN[0]) + PI - 0.7, D = f.dive = { fw: [Math.cos(a), 0, Math.sin(a)] }; D.rt = unit(cross(D.fw, UP)); f.jet = f.beam(0x46b4ff, 0.55, 0xeaf8ff);
      for (let i = 0; i < 34; i++) { const d = rnd(-300, 160), q = rnd(0, TAU), r = rnd(16, 70), w = from([0, lerp(222, 182, seg(d, -330, 0)), 0], D.fw, d, D.rt, Math.cos(q) * r * 1.5, UP, Math.sin(q) * r * 0.6); f.rock(i + 200, rnd(0.5, 3.4), w[0], w[1], w[2], 1); }
    });
    const L = f.logo = lettering(); f.card.parentNode.insertBefore(L.el, f.card.nextSibling);
  }
  const shots = {
    launch(f, t) {   // the title picture itself, and then something tears the camera away from it
      f.cue(0, () => {
        const c = kit.K.camera, V = T().Vector3, d = new V(0, 0, -1).applyQuaternion(c.quaternion); let p = [c.position.x, c.position.y, c.position.z]; f.l0 = add(p, [d.x, d.y, d.z], 430); f.v0 = c.fov;
        if (Math.hypot(...p) > 900 || Math.hypot(...p) < 200) { p = [205, 90, 231]; f.l0 = [-130, 0, 0]; f.v0 = 46; } f.p0 = p;
        const m = from(MOON, SIDE, 74, UP, 40); f.way = new (T().CatmullRomCurve3)([p, add(mix(p, m, 0.45), UP, 30), m, mix(m, FAR, 0.5), FAR].map(q => new V(q[0], q[1], q[2])), false, 'centripetal');
        S().arkShow(false); S().loomShow(false); kit.A.score && kit.A.score.on(); score('heart', 1.1); if (X().save.done && Object.keys(X().save.done).length) flash(f, 0.3);
      });
      if (f.reduce) { const k = io(t / 4.2); f.lens(add(f.p0, unit(f.p0), 90 * k), mix(f.l0, [0, 0, 0], k), { fov: f.v0, hand: 0 }); f.cue(1.2, () => score('riser', 2.6, 0.6)); return; }
      const T0 = 0.62, T1 = 3.5, e = q => { q = clamp(q, 0, 1); const a = Math.pow(q, 2.7); return a / (a + Math.pow(1 - q, 2.7)); }, at = u => f.way.getPointAt(e(seg(u, T0, T1))), k = seg(t, T0, T1), p = at(t), b = at(t + 0.016), sp = p.distanceTo(b) / 0.016, g = Math.min(1, sp / 1500);
      const pull = io(seg(t, 0, T0)), l = mix(f.l0, [0, 0, 0], io(seg(t, T0, T0 + 0.7)));
      f.lens([p.x, p.y, p.z], l, { fov: lerp(f.v0 - 6 * pull, 44, io(k)) + 58 * Math.pow(g, 0.8), roll: 0.62 * Math.sin(k * PI) * g, hand: 0.1 + 1.2 * g });
      f.rush.go(-sp * 0.55, 0.95 * g); f.cue(T0 - 0.12, () => { score('riser', T1 - T0 - 0.15); score('pass', 1); f.reduce || S().shake(3); }); f.cue(1.86, () => score('pass', 1.2)); f.cue(T1 - 0.12, () => score('drop'));
    },
    over(f, t) {   // it goes over your head, and it goes on, and on
      const d = -360 + 165 * t, s = 3, h = from(FAR, OUTW, d, UP, 96, SIDE, 12); rock(h, s); f.cue(0.9, () => score('over', 5.6)); f.cue(0.2, () => score('air', 3));
      const near = Math.exp(-Math.pow((d - 60) / 190, 2)), up = 0.42 * io(seg(t, 1.6, 2.6)) * (1 - 0.86 * io(seg(t, 3.5, 5.6)));
      f.lens(FAR, from(FAR, OUTW, Math.cos(up) * 900, UP, Math.sin(up) * 900), { fov: lerp(44, 62, io(seg(t, 1.4, 3))), hand: 0.12 + 1.7 * near, roll: 0.05 * Math.sin(t * 0.8) });
      if (t > 1.9 && !f.reduce) for (let i = 0; i < 5; i++) { const q = from(FAR, OUTW, rnd(20, 260), UP, rnd(10, 60), SIDE, rnd(-80, 90)); f.emit(q[0], q[1], q[2], OUTW[0] * 170 + rnd(-14, 14), OUTW[1] * 170 + rnd(-22, 4), OUTW[2] * 170 + rnd(-14, 14), rnd(0.6, 1.8), rnd(1, 3.6), kit.rgb(i % 3 ? 0xff7a28 : 0xffd9a0), 0.2); }
    },
    strike(f, t) {   // nine ships full of everything we had, then the Hammer comes out of the fire
      const R0 = 34, s = 1.75, go = 330 * inn(seg(t, 4.5, 7.3)), H0 = IN.map(v => v * 1700), h = from(H0, OUTW, 9 * t + go), base = from(H0, OUTW, 205 + 9 * t, SIDE, 62, UP, -20); rock(h, s);
      const big = seg(t, 3.35, 6.6), toW = q => from(H0, SIDE, q[0], UP, q[1], OUTW, q[2]);
      f.shots8.forEach((q, i) => {
        const T1 = q.hit, k = seg(t, T1 - 0.95, T1), k2 = Math.max(0, k - 0.18), a = [62 + q.o[0], -20 + q.o[1], 330], b = [q.d[0] * R0, q.d[1] * R0, q.d[2] * R0 * 0.95 + 9 * T1], c = u => toW([0, 1, 2].map(j => lerp(a[j], b[j], u))), p = c(k), on = k > 0 && k < 1;
        q.p.position.set(...p); q.p.material.opacity = on ? 1 : 0; q.b.aim(c(k2), p, on ? 0.9 : 0); const z = seg(t, T1, T1 + (i < 8 ? 0.5 : 1.1)), w = c(1);
        q.fl.position.set(...from(w, OUTW, 6)); q.fl.material.opacity = z > 0 ? Math.pow(1 - z, 2) : 0; q.fl.scale.setScalar((i < 8 ? 46 : 330) * (0.35 + 0.65 * Math.sqrt(z)));
        f.cue(T1, () => { if (i < 8) { score('hit', 0.8 + i * 0.05); S().fx() && S().fx().burst({ at: w, n: 420, speed: 64, life: 1.2, size: 0.9, dir: OUTW, cone: 0.35 }); if (!f.reduce) S().shake(0.8); } else { kit.A.score && kit.A.score.cut(0.02); score('drop'); score('boom', 1.1); flash(f, 0.6); S().fx() && S().fx().burst({ at: w, n: 9000, speed: 330, life: 4.2, size: 1.7, drag: 0.9, swirl: 30, src: 14, dir: OUTW, cone: 0.25 }); if (!f.reduce) S().shake(7); } });
      });
      const c0 = toW([0, 0, R0 + 32]); f.ball.forEach((b, i) => { b.position.set(...from(c0, SIDE, [0, -34, 30][i], UP, [0, 17, -14][i], OUTW, [0, -12, -4][i])); b.rotation.set(i, t * 0.12, i * 2); b.go(seg(t, 3.35 + i * 0.07, 6.5 + i * 0.25), lerp(20, [92, 70, 64][i], out(seg(t, 3.35, 5.4)))); });
      f.ring.position.set(...c0); f.ring.quaternion.setFromUnitVectors(new (T().Vector3)(0, 0, 1), new (T().Vector3)(...unit(from([0, 0, 0], OUTW, 1, UP, 0.5)))); f.ring.go(big * 1.6, 10, 330);
      f.bits.forEach(q => { const u = Math.max(0, t - 3.38), m = (1 - Math.exp(-0.5 * u)) / 0.5 * q.s; q.m.visible = u > 0; q.m.position.set(...toW([q.v[0] * (R0 + m), q.v[1] * (R0 + m), 30 + q.v[2] * (R0 + m * 1.5)])); q.m.rotation.set(u * q.r, u * q.r * 0.7, 0); });
      f.cue(0, () => score('drive', 3.3, 0.9)); f.cue(4.75, () => { score('braam', 26, 3); if (!f.reduce) S().shake(2); }); f.cue(6.5, () => score('pass', 1.3));
      if (t > 4.6 && t < 7) f.embers && !f.reduce && [0, 1, 2, 3].forEach(() => { const q = from(h, SIDE, rnd(-36, 36), UP, rnd(-36, 36), OUTW, 24); f.emit(q[0], q[1], q[2], OUTW[0] * 60 + rnd(-30, 30), OUTW[1] * 60 + rnd(-30, 30), OUTW[2] * 60 + rnd(-30, 30), 1.2, rnd(1, 3), kit.rgb(0xff8a38), 0.5); });
      f.lens(from(base, SIDE, -8 * io(t / 7)), from(H0, OUTW, 9 * t + go * 0.6), { fov: lerp(40, 32, io(seg(t, 0, 3.2))) + 24 * io(seg(t, 5, 6.7)), hand: 0.25 + 1.2 * bump(t, 3.3, 1.6) + 1.5 * io(seg(t, 5.4, 6.8)), roll: -0.05 + 0.1 * seg(t, 0, 7) });
    },
    board(f, t) {   // running with them, then up over their heads to see how many there are
      const B = f.field, V = 9.5; B.step(t); B.door(0, 1); f.cue(0, () => { S().asteroid(null); f.mus = S().kit().clock() + (f.id === 'trailer' ? 7.4 : 14.2); score('exodus', f.id === 'trailer' ? 7.4 : 14.2); }); f.cue(0.05, () => score('crowd', f.id === 'trailer' ? 3.3 : 5.2));
      const k = io(seg(t, 1.5, 4.7)), x = -92 + V * Math.min(t, 1.5) + (1 - Math.exp(-0.9 * Math.max(0, t - 1.5))) / 0.9 * V, c = [x - 6 * k, lerp(2.7, 31, k), lerp(1.5, -20, k)];
      B.crowd(t + 9, { from: -112, to: 104, cam: k < 0.35 ? [c[0], c[2]] : null, crew: [[-3, 18.5, -2.4], [-3, -18.5, 2.4], [24, 18, -1.9]] }); if (!f.reduce) B.steam(1);
      f.lens(B.at(...c), B.at(lerp(30, 58, k), lerp(9.5, 47, k), lerp(-1, 7, k)), { fov: lerp(62, 58, k), hand: lerp(1.5, 0.2, k), roll: 0.03 * Math.sin(t * 2.1) * (1 - k) });
    },
    bay(f, t) {   // from inside: the last of them come up the ramp, with that thing burning in the sky behind
      const B = f.field, shut = Math.pow(seg(t, 2.55, 4.0), 1.5); f.sets.board.visible = true; B.step(t + 5); B.door(shut, 0.16); f.cue(0, () => score('crowd', 2.8)); f.cue(2.45, () => score('door', 1.5));
      B.crowd(t, { last: 2.75, n: 170, crew: [[33, 17.5, -2.2]] });
      f.lens(B.at(lerp(98, 90, t / 4.2), lerp(23, 21.5, t / 4.2), -5), B.at(0, lerp(21, 25, io(t / 4)), lerp(-1, 3, io(t / 4))), { fov: lerp(52, 44, io(t / 4)), hand: 0.3 }); f.cue(4.0, () => { if (!f.reduce) S().shake(1.2); });
    },
    exodus(f, t) {   // low over the last lit cities, with everyone rising past the camera into the sunrise
      const E = 6.4; f.cue(0, () => { S().arkShow(true); S().loomShow(false); if (f.mus && f.mus - S().kit().clock() < 4) score('exodus', 6.6); });   // a slow voice can outlast the music, so it goes round again
      const c = f.c0, k = io(seg(t, 0, E)), alt = lerp(5, 40, Math.pow(seg(t, 0, E), 1.9)), dir = unit(add(c, f.fw, 0.12 * k)), p = dir.map(v => v * (110 + alt)), lift = lerp(0.02, 0.12, k);
      const l = from(p, f.fw, 100, c, -16 + 100 * lift); f.out.go(t * 1.2); f.cue(3.7, () => S().earthCity(0));
      f.lens(p, mix(l, ARK, 0.12 * k + 0.62 * io(seg(t, 3.2, E))), { fov: lerp(58, 44, k), hand: 0.16, up: dir, roll: 0.06 * (1 - k) });
    },
    rush(f, t) {   // riding on its back
      f.cue(0, () => { score('drive', 3.75, 1.25); score('riser', 3.7, 1.1); }); const h = IN.map(v => v * lerp(1150, 620, t / 1.1)); rock(h, 2);
      f.lens(from(h, OUTW, -58, UP, 50, SIDE, 18), from(h, OUTW, 400, UP, 0), { fov: 74, hand: 1.1, roll: 0.12 }); f.smoke.go(700, 0.5);
    },
    near(f, t) {   // past the Moon, close enough to feel it go by
      f.cue(0.1, () => score('pass', 1.2)); const d = unit([0.72, 0.1, 0.62]), p = from(from(MOON, [1, 0, 0], -30), d, 118, [0, 1, 0], 12), l = from(MOON, [0, 1, 0], 34), fw = unit(add(l, p, -1)), rt = unit(cross(fw, [0, 1, 0])), up = cross(rt, fw);
      const at = k => from(p, fw, lerp(620, 34, Math.pow(k, 0.8)), rt, lerp(150, -62, Math.pow(k, 1.5)), up, lerp(96, 16, k)), k = clamp(t / 1.1, 0, 1), h = at(k), b = at(k + 0.02); rock(h, 1.25, unit(add(h, b, -1)));
      f.lens(p, mix(l, h, 0.12), { fov: 58, hand: 0.5 + 2 * k * k, roll: -0.1 });
    },
    sky(f, t) {   // the view from home: it slides across the Sun, and then it is the sky
      const k = clamp(t / 1.65, 0, 1), a = unit(cross(SUN, [0, 1, 0])), c = unit(from(unit(cross(a, SUN)), SUN, -0.03)), p = c.map(v => v * 121), h = from(p, SUN, lerp(900, 62, Math.pow(k, 1.35)), c, lerp(26, 4, k), a, lerp(70, 0, Math.pow(k, 0.7))); rock(h, 1.6, SUN.map(v => -v));
      f.lens(p, from(p, SUN, 100, c, lerp(-6, 3, k)), { fov: lerp(62, 50, k), hand: 0.35 + 2.4 * k * k, up: c }); if (!f.reduce) S().burst = 0.25 * Math.pow(k, 8);
    },
    hush(f) { f.black = 1; f.cue(0, () => { S().asteroid(null); S().burst = 0; if (kit.A.score) kit.A.score.cut(0.012); }); f.lens([330, 60, 0], [0, 0, 0], {}); },
    impact(f, t, dt) {   // impact.js, with time slowed right down as it lands
      const q = t - 1.7, slow = f.reduce || q < 0 ? 1 : q < 0.75 ? 0.3 : lerp(0.3, 1, io(seg(q, 0.75, 1.7))); SG.Impact.shot(dt * slow);
      f.cue(1.72, () => { score('drop'); score('braam', 26, 4.2); }); f.cue(3.4, () => score('air', 2)); f.cue(5.62, () => { score('braam', 22, 3.4); score('boom', 1.2); });
      const b = t - 5.75; if (b > 0 && b < 3) f.smoke.go(520 * Math.exp(-b * 0.9), 0.8 * bump(b, 0, 3)); else f.smoke.go(0, 0);
    },
    title(f, t) {   // the Sun comes through the gaps, and the name puts itself together
      f.cue(0, () => { S().earthPieces(zero(), false); S().earthCity(0); score('riser', 2.35, 0.7); score('air', 2.4); }); const LOCK = 2.5, L = f.logo, calm = f.reduce;
      L.el.style.display = 'flex'; let live = 0;
      for (const q of L.bits) {
        const t0 = 0.3 + q.i * 0.135 + q.j * 0.06, k = seg(t, t0, t0 + 0.72), e = 1 - Math.pow(1 - k, 4), w = 1 - e, out2 = seg(t, 5.7, 6.5), d = calm ? 0 : 1;
        q.b.style.transform = k >= 1 && !out2 ? 'none' : `translate(${((w * d + out2 * 0.12 * d) * q.x).toFixed(1)}px, ${((w * d + out2 * 0.12 * d) * q.y).toFixed(1)}px) rotate(${((w + out2 * 0.1) * d * q.r).toFixed(1)}deg) scale(${(1 + w * d * q.z).toFixed(3)})`;
        q.b.style.opacity = (Math.min(1, k * 2.5) * (1 - out2)).toFixed(3); if (k >= 1) live++; if (q.j === 2) f.cue(t0 + 0.42, () => score('shard', q.i));
      }
      const g = Math.max(0, 1 - Math.abs(t - LOCK) * (t < LOCK ? 5 : 0.8)); L.el.style.textShadow = g > 0.01 ? `0 0 ${(8 + 50 * g).toFixed(0)}px rgba(255, 214, 150, ${(0.85 * g).toFixed(2)})` : 'none'; L.el.style.transform = `scale(${(0.94 + 0.012 * t + 0.02 * g).toFixed(4)})`;
      f.cue(LOCK, () => { score('title'); flash(f, 0.42); if (!calm) S().shake(3); });
      const a = lerp(-0.2, 0.1, t / 6.5), q = unit(from(SUN.map(v => -v), unit(cross(SUN, [0, 1, 0])), a, [0, 1, 0], 0.05)); f.lens(q.map(v => v * lerp(560, 640, out(t / 6.5))), [0, 0, 0], { fov: 46, hand: 0.08, roll: lerp(-0.08, 0.02, t / 6.5) });
      f.fadeOut = seg(t, 6.1, 6.6);
    },
    loom(f, t) {   // the net pulses, throws its threads, and one piece comes home
      f.logo.el.style.display = 'none'; f.cue(0, () => S().loomShow(true)); f.cue(0, () => kit.A.startMusic('calm'));
      f.cue(0, () => { const y = 0.2, c = unit([Math.cos(y) * 0.5 + Math.sin(y) * 0.8, 0.4, Math.sin(y) * 0.5 - Math.cos(y) * 0.8]); let b = 0, bd = -9; for (let i = 0; i < W.pieceCount; i++) { const d = S().earthPieceDir(i), q = d ? d.x * c[0] + d.y * c[1] + d.z * c[2] : -9; if (q > bd) { bd = q; b = i; } } f.pick = b; f.mates = []; for (let i = 0; i < W.pieceCount && f.mates.length < 4; i++) { const d = S().earthPieceDir(i); if (i !== b && d && d.x * c[0] + d.y * c[1] + d.z * c[2] > -0.1) f.mates.push(i); } });
      f.sfx(0.6, 'lift'); f.cue(3.4, () => { const a = zero(); a[f.pick] = 1; S().earthPieceSpeed(f.pick, 2.6); S().earthPieces(a, true); kit.A.play('tow'); }); f.cue(6.05, () => { S().earthFlash(f.pick); kit.A.play('dock'); if (!f.reduce) S().shake(1.5); });
      [f.pick].concat(f.mates || []).forEach((i, n) => { const b = f.threads[n]; if (!b || i === undefined) return; const p = S().earthPiecePos(i), d = unit([p.x, p.y, p.z]), on = n ? 0.4 * bump(t, 1 + n * 0.5, 2.6) : io(seg(t, 1.8, 2.8)) * (1 - seg(t, 6, 6.8)); b.aim([d[0] * 84, d[1] * 84, d[2] * 84], [p.x, p.y, p.z], on * (0.8 + 0.2 * Math.sin(t * 18 + n))); if (!n) { f.spark.position.set(p.x, p.y, p.z); f.spark.material.opacity = on * 0.6; } });
      f.cam({ at: [0, 0, 0], dist: [480, 400], yaw: [0.6, 0.2], pitch: [0.36, 0.2], dur: 8 });
    },
    tug(f, t) {   // close on the tug: the clamp, the beam, the scanner
      f.cue(0, () => S().earthPieces(zero(), false));
      const x = 236, z = 176, y = 26, c = [x + 20, y + 1, z - 6]; f.tug({ x, y, z, h: -0.2, thrust: 0.25 + 0.15 * Math.sin(t), clamp: bump(t, 1.6, 1.2), pull: t > 2.8 && t < 4.4, trail: false, scale: 1.9 });
      const pull = seg(t, 2.8, 4.4); f.rk.position.set(lerp(c[0] + 12, c[0], io(pull)), c[1] + Math.sin(t) * 0.5, c[2]); f.rk.rotation.set(t * 0.3, t * 0.4, 0); f.ray.aim([x + 7, y + 0.6, z - 1.5], [f.rk.position.x, f.rk.position.y, f.rk.position.z], bump(t, 2.7, 1.9));
      f.scan.position.set(x, y, z); f.scan.go(seg(t, 4.4, 6), 4, 62); f.sfx(1.6, 'clamp'); f.sfx(2.8, 'tow'); f.sfx(4.4, 'blip');
      f.cam({ at: [[x, y, z], [x + 10, y + 1, z - 2]], dist: [34, 62], yaw: [0.1, 0.95], pitch: [0.06, 0.2], dur: 7 });
    },
    go(f, t) {   // boost, and a low run right over the top of the broken Earth
      const D = f.dive, k = io(seg(t, 1.2, 4.6)), b = bump(t, 1.2, 3.6), at = u => { const q = io(seg(u, 1.2, 4.6)), d = -330 + 12 * Math.min(u, 16) + 270 * q; return from([0, lerp(222, 182, q), 0], D.fw, d, D.rt, 26 * Math.sin(u * 0.42)); }, p = at(t), n = at(t + 0.1), h = Math.atan2(n[2] - p[2], n[0] - p[0]);
      f.tug({ x: p[0], y: p[1], z: p[2], h, bank: 0.42 * Math.sin(t * 0.42 + 1.2), thrust: 0.35 + 0.65 * Math.min(1, b * 2), boost: b > 0.05 ? 1 : 0, scale: 1.7, trail: false });
      const back = unit(add(p, n, -1)), noz = from(p, back, 6); f.jet.aim(noz, from(noz, back, 2 + 34 * b), b < 0.04 ? 0 : 0.2 + 0.8 * b); f.rush.go(-520 * b, 0.7 * b);
      f.sfx(0.2, 'lift'); f.sfx(1.2, 'boost'); f.cue(1.15, () => { if (!f.reduce) S().shake(1.6); });
      const c = at(t - 0.05), cam = from(c, D.fw, -(30 + 22 * b), D.rt, -13 + 5 * k, UP, 8 + 3 * k); f.lens(cam, from(p, D.fw, 40, D.rt, -6, UP, lerp(-9, -20, k)), { fov: 48 + (f.reduce ? 6 : 26) * b, hand: 0.1 + 0.9 * b, roll: 0.10 * Math.sin(t * 0.42 + 0.6) });
    },
  };

  // Every shot has its own colour grade (cinema.js).
  const LOOK = { over: 'fire', strike: 'fire', board: 'dusk', bay: 'dusk', exodus: 'dusk', rush: 'fire', near: 'moon', sky: 'fire', hush: 'hush', impact: 'fire', title: 'dusk' };
  for (const k in shots) { const f0 = shots[k]; shots[k] = (f, t, dt) => { S().look = LOOK[k] || null; f0(f, t, dt); }; }
  const spec = { build, shots, hard: HARD };
  const tidy = id => { const m = SG.Films[id], stop = m.stop; m.stop = x => { const s = kit.A && kit.A.score; stop(x); S().look = null; if (S().fx()) S().fx().clear(); S().asteroid(null); S().guides(true); S().arkShow(true); S().loomShow(true); S().burst = Math.min(S().burst || 0, 0.4); document.querySelectorAll('#op-title').forEach(e => e.remove()); if (s) { s.off(); kit.A.startMusic('calm'); } }; };
  story('intro', spec); tidy('intro');
  story('trailer', spec); tidy('trailer');
})();
