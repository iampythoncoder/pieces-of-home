/* PIECES OF HOME — the big story scenes between levels, and the films for the two globe puzzles.
 * Built with the same stage as the puzzle films (films.js). The words are in content.js (C.cutscenes);
 * this file only decides what you see while they are said. The intro's 'hammer', 'impact' and 'broken'
 * shots are in main.js and impact.js.
 * World coordinates: Earth sits at (0, 0, 0) with a radius of 110. */
(function () {
  'use strict';
  const SG = window.SG, kit = SG.FilmKit; if (!kit) return;
  const { F, film, seg, io, out, inn, lerp, clamp, rnd, bump, Q, L } = kit, PI = Math.PI, TAU = PI * 2, R = 110;
  const W = SG.World, ARK = W ? [W.ark.x, 22, W.ark.z] : [430, 22, -290], body = id => { const b = W && W.bodies.find(q => q.id === id); return b ? [b.x, 0, b.z] : [1500, 0, -700]; }, MOON = body('moon'), PALLAS = body('pallas');
  const SUN = [0.5514, 0.4511, -0.7018], add = (a, b, k) => [a[0] + b[0] * (k || 1), a[1] + b[1] * (k || 1), a[2] + b[2] * (k || 1)], mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, yawOf = a => Math.atan2(a[2], a[0]);
  const X = () => kit.X, S = () => kit.S, T = () => kit.T;
  const wide = () => innerWidth > innerHeight;

  /* ---------- shared pieces of staging ---------- */
  /* A plain camera, world to world, for shots that need a long lens. */
  F.eye = function (p, l, fov) { S().camLook({ px: p[0], py: p[1], pz: p[2], lx: l[0], ly: l[1], lz: l[2], fov: fov || 48, snap: true, reduce: this.reduce }, this.dt || 0.016); };
  /* A convoy of little ships, each with an engine trail. fleet.go(t, k): t = seconds, k = how many are out (0..1). */
  F.fleet = function (o) {
    const Tn = T(), n = o.n || 70, hull = new Tn.InstancedMesh(new Tn.ConeGeometry(0.75, 3.4, 6).rotateX(PI / 2), this.own(new Tn.MeshBasicMaterial({ color: 0xe8eef4 })), n);
    const tm = this.own(new Tn.ShaderMaterial({ transparent: true, depthWrite: false, blending: Tn.AdditiveBlending, toneMapped: false, side: Tn.DoubleSide, uniforms: { c: { value: new Tn.Color(o.color || 0xffa24a) } },
      vertexShader: 'varying float vL; void main(){ vL = clamp(position.z + 1.0, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 c; varying float vL; void main(){ gl_FragColor = vec4(mix(c, vec3(1.0, 0.95, 0.85), vL * vL) * vL * vL * 0.9, 1.0); }' }));
    const tail = new Tn.InstancedMesh(new Tn.CylinderGeometry(0.5, 0.05, 1, 6, 1, true).rotateX(PI / 2).translate(0, 0, -0.5), tm, n); hull.frustumCulled = tail.frustumCulled = false; this.put(hull); this.put(tail);
    const M = new Tn.Matrix4(), q = new Tn.Quaternion(), v = new Tn.Vector3(), s = new Tn.Vector3(), p = new Tn.Vector3(), z = new Tn.Vector3(0, 0, 1), sh = [];
    const a = o.from, b = o.to, up = o.arc || [0, 90, 0];
    for (let i = 0; i < n; i++) { const w = o.wide || 40, e = o.end || 26; sh.push({ d: i / n, a: [rnd(-w, w), rnd(-w, w) * 0.7, rnd(-w, w)], b: [rnd(-e, e), rnd(-e, e) * 0.4, rnd(-e, e)], u: rnd(0.6, 1.4), s: rnd(0.7, 1.4) }); }
    const at = (c, k) => { const m = k * (1 - k) * 4, A = add(a, c.a, 1 - k), B = add(b, c.b, k); return [lerp(A[0], B[0], k) + up[0] * m * c.u, lerp(A[1], B[1], k) + up[1] * m * c.u, lerp(A[2], B[2], k) + up[2] * m * c.u]; };
    return { go(t, amount) {
      sh.forEach((c, i) => {
        const k = (t / (o.secs || 14) + c.d) % 1, on = i / n < (amount === undefined ? 1 : amount) ? Math.min(1, k * 12) * Math.min(1, (1 - k) * 12) : 0, x = at(c, k), y = at(c, Math.min(1, k + 0.01));
        p.set(x[0], x[1], x[2]); v.set(y[0] - x[0], y[1] - x[1], y[2] - x[2]).normalize(); q.setFromUnitVectors(z, v); const g = c.s * (o.size || 1) * on;
        hull.setMatrixAt(i, M.compose(p, q, s.setScalar(g || 1e-5))); tail.setMatrixAt(i, M.compose(p.addScaledVector(v, -1.5 * g), q, s.set(g * 1.6 || 1e-5, g * 1.6 || 1e-5, g * (o.tail || 20) || 1e-5)));
      }); hull.instanceMatrix.needsUpdate = tail.instanceMatrix.needsUpdate = true;
    } };
  };
  /* Earth from its night side, the Sun coming up over the edge. k: 0 dark .. 1 full day. */
  F.sunrise = function (o) {
    o = o || {}; const back = [-SUN[0], -SUN[1], -SUN[2]], y0 = yawOf(back);
    this.cam({ at: [0, 0, 0], dist: o.dist || [330, 400], yaw: [y0 + (o.a || 0.27), y0 + (o.b || 1.5)], pitch: o.pitch || [-0.33, 0.02], dur: o.dur || 9, drift: 0, e: o.e || (q => Math.pow(clamp(q, 0, 1), 1.7)) });
  };
  /* A chunk of crust with sparks and dust pouring off it. */
  F.trail = function (p, v, hex) { for (let i = 0; i < (this.reduce ? 2 : 5); i++) this.emit(p[0] + rnd(-9, 9), p[1] + rnd(-9, 9), p[2] + rnd(-9, 9), v[0] * 0.25 + rnd(-6, 6), v[1] * 0.25 + rnd(-6, 6), v[2] * 0.25 + rnd(-6, 6), rnd(0.5, 1.7), rnd(1.4, 5), kit.rgb(i % 3 ? hex || 0xff8a3a : 0xffe0b0), 0.4); };
  /* Follow a piece thrown from Earth to somewhere far away. The camera starts ahead of it, looking back at Earth, then swings round behind. */
  F.fling = function (t, piece, to, stop, secs) {
    const u = unit(to), len = Math.hypot(to[0], to[1], to[2]) - stop, k = seg(t, 0, secs), path = q => { const e = Math.pow(q, 2.1), d = lerp(165, len, e); return [u[0] * d, Math.sin(q * PI) * 60, u[2] * d]; }, p = path(k), p2 = path(Math.min(1, k + 0.01)), v = [(p2[0] - p[0]) * 100 / secs, 0, (p2[2] - p[2]) * 100 / secs];
    piece.position.set(p[0], p[1], p[2]); piece.rotation.set(t * 0.7, t * 0.5, t * 0.3); if (k < 1) this.trail(p, v);
    const y = yawOf(u); this.cam({ at: p, dist: [105, 128], yaw: [y - 0.25, y - PI + 0.28], pitch: [0.1, 0.24], dur: secs * 0.85, drift: 0 });
  };
  const flag = (f, t, id, sound) => f.cue(t, () => { const i = X().pieceIndex(id); if (i < 0) return; S().earthFlash(i); kit.A.play(sound || 'spark', 2); });
  const zero = () => new Array(W.pieceCount).fill(0);

  const story = (id, spec) => film(id, Object.assign({ dim: 1, fill: 0, card: 'none', story: true, origin: { x: 0, y: 0, z: 0 }, lines: () => X().C.cutscenes[id] }, spec));

  /* ================= THE INTRO ================= */
  story('intro', {
    build(f) {
      f.in('ark', () => { f.fl = f.fleet({ from: [40, 60, -70], to: add(ARK, [0, -6, 0]), arc: [60, 70, 30], n: 90, wide: 60, secs: 11, tail: 26 }); });
      f.in('loom', () => { f.threads = [0, 1, 2, 3, 4].map(() => f.beam(0x18b8ff, 4, 0x8ff0ff)); f.spark = f.glow(0xbff6ff, 26, 0, 0, 0, 0); });
      f.in('tug', () => { f.ray = f.beam(0x5ef0ff, 0.5); f.scan = f.wave(0x7dffb2, 0, 0, 0); f.rk = f.chunk('crust', 4.6, 9, 0, 0, 0); });
    },
    shots: {
      earth(f, t) { f.sunrise({ dur: 10 }); f.sfx(0.3, 'lift'); },
      ark(f, t) {   // every ship on Earth, all going the same way
        f.fl.go(t + 6); f.sfx(0.2, 'whoosh');
        f.cam({ at: [add(ARK, [-90, 20, 60]), add(ARK, [0, 4, 0])], dist: [205, 235], yaw: [2.3, 1.35], pitch: [0.3, 0.12], dur: 9 });
      },
      loom(f, t) {   // the net pulses, throws its threads, and one piece comes home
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
      go(f, t) {   // and away, toward the broken Earth
        const k = inn(seg(t, 0.8, 5.5)), p = u => { const q = inn(seg(u, 0.8, 5.5)); return [lerp(268, 120, q), lerp(34, 60, q), lerp(200, 175, q) - 40 * Math.sin(q * PI)]; };
        f.fly(p, t, { h: 3.5, thrust: 0.4 + 0.6 * k, boost: t > 1 ? 1 : 0, scale: 1.9, trail: true }); f.sfx(0.9, 'boost'); f.sfx(0.2, 'lift');
        f.cam({ at: [[250, 30, 190], [60, 20, 60]], dist: [66, 250], yaw: [0.35, 0.72], pitch: [0.12, 0.2], dur: 6 });
      },
    },
  });

  /* ================= LEVEL 1 ================= */
  story('l1_start', {
    build(f) { f.in('dead', () => { f.threads = [0, 1, 2, 3, 4, 5, 6].map(() => f.beam(0x18b8ff, 4, 0x8ff0ff)); f.core = f.glow(0x40e0ff, 90, 0, 0, 0, 0); }); },
    shots: {
      drift(f, t) {   // skim past the loose pieces
        f.sfx(0.2, 'whoosh'); const a = 0.15 - t * 0.055; f.tug({ x: Math.cos(a) * 236, y: 40 - t * 1.6, z: Math.sin(a) * 236, h: a - PI / 2, thrust: 0.6, scale: 2, bank: -0.25 });
        f.cam({ at: [[Math.cos(a) * 228, 38 - t, Math.sin(a) * 228], [110, 10, -10]], dist: [74, 330], yaw: [0.75, -0.1], pitch: [0.04, 0.2], dur: 8 });
      },
      dead(f, t) {   // the Loom reaches for the pieces, and can't remember where they go
        const fl = t < 3 ? 1 : Math.max(0, 1 - (t - 3) / 1.1) * (Math.sin(t * 47) > -0.2 ? 1 : 0.15); f.sfx(0.7, 'tow'); f.sfx(3, 'warn'); f.sfx(3.9, 'lose');
        f.threads.forEach((b, n) => { const p = S().earthPiecePos(n * 4 % W.pieceCount), d = unit([p.x, p.y, p.z]), k = io(seg(t, 0.6 + n * 0.14, 1.7 + n * 0.14)), r = lerp(84, Math.hypot(p.x, p.y, p.z), k); b.aim([d[0] * 84, d[1] * 84, d[2] * 84], [d[0] * r, d[1] * r, d[2] * r], (k > 0 ? 0.75 : 0) * fl); });
        f.core.material.opacity = 0.5 * seg(t, 0.3, 1.2) * fl; f.cam({ at: [0, 0, 0], dist: [400, 450], yaw: [0.1, 0.45], pitch: [0.22, 0.36], dur: 8 });
      },
    },
  });
  story('l1_end', {
    build(f) { f.in('fling', () => { f.bit = f.chunk('crust', 15, 4); f.hot = f.glow(0xff8a3a, 60); f.bit.add(f.hot); f.hot.position.set(0, 0, 0); f.hot.material.opacity = 0.35; }); },
    shots: {
      home(f, t) { ['japan', 'iceland', 'madagascar', 'srilanka'].forEach((id, i) => flag(f, 1.1 + i * 1.1, id)); f.cam({ dist: [440, 370], yaw: [0.6, -0.3], pitch: [0.34, 0.2], dur: 7 }); },
      fling(f, t) { f.sfx(0.1, 'boost'); f.sfx(2.6, 'whoosh'); f.fling(t, f.bit, MOON, 90, 7); },
      lv2(f, t) { f.sfx(0.1, 'lift'); earthrise(f, t, 5); },
    },
  });

  /* ================= LEVEL 2: THE MOON ================= */
  /* Low over the Moon's dark hills, a long lens, and Earth climbing out from behind them. */
  function earthrise(f, t, secs) {
    const d = unit([-MOON[0], 0, -MOON[2]]), side = [-d[2], 0, d[0]], k = f.reduce ? 1 : out(seg(t, 0, secs)), p = add(add(MOON, d, -78), side, lerp(-9, 4, k)); p[1] = lerp(27, 41, k);
    const talk = f.line && f.line.text, l = add(MOON, d, 120); l[1] = p[1] + 7 - (talk ? 14 : 4); if (talk && wide()) { l[0] -= side[0] * 22; l[2] -= side[2] * 22; } f.eye(p, l, 21);
  }
  story('l2_start', {
    build(f) {
      f.in('miners', () => {
        f.hs = [0, 1, 2].map(i => f.hauler(0.34)); f.ice = f.ent({ kind: 'ice' }, 0, 0, 0, 0.34); f.wink = f.glow(0x9fe8ff, 14, 0, 0, 0, 0);
      });
    },
    shots: {
      rise(f, t) { f.sfx(0.2, 'lift'); earthrise(f, t, 7); f.tug({ visible: false }); },
      miners(f, t) {   // three ice haulers in convoy over the craters, lamps sweeping
        const y0 = yawOf(SUN) + 0.3, at = (u, h) => { const a = y0 + u; return [MOON[0] + Math.cos(a) * (44.5 + h) * Math.cos(0.42), (44.5 + h) * Math.sin(0.42), MOON[2] + Math.sin(a) * (44.5 + h) * Math.cos(0.42)]; };
        f.hs.forEach((h, i) => { const u = -0.35 + t * 0.055 - i * 0.16, p = at(u, 2.4 + Math.sin(t * 2 + i) * 0.25), q = at(u + 0.02, 2.4); h.position.set(p[0], p[1], p[2]); h.rotation.set(0, -Math.atan2(q[2] - p[2], q[0] - p[0]), 0); if (Math.random() < 0.5) f.emit(p[0], p[1] - 1.2, p[2], rnd(-1.5, 1.5), rnd(0.4, 2), rnd(-1.5, 1.5), 1.4, 3.4, [0.55, 0.6, 0.68], 0.5); if (!i) { const r = at(u - 0.09, 2.3); f.ice.position.set(r[0], r[1], r[2]); f.wink.position.set(r[0], r[1] + 2, r[2]); f.wink.material.opacity = 0.35 + 0.3 * Math.sin(t * 5); } });
        f.sfx(0.2, 'rock'); f.sfx(2.2, 'knock'); const c = at(-0.4 + t * 0.055, 3); f.cam({ at: c, dist: [26, 36], yaw: [y0 + 0.35, y0 - 0.2], pitch: [0.34, 0.6], dur: 7, drift: 0 });
      },
    },
  });
  story('l2_end', {
    build(f) {
      f.in('fling', () => { f.bit = f.chunk('crust', 26, 8); f.hot = f.glow(0xff8a3a, 90); f.bit.add(f.hot); f.hot.material.opacity = 0.35; });
      f.in('tagged', () => { f.mag = f.magpie(); f.prize = f.chunk('crust', 24, 8); f.tag = f.sign('PROPERTY OF MAGPIE', 30, '#ff8fb6', '#1a0a12', 40); f.prize.add(f.tag); f.tag.position.set(0, 4, 27); f.lamp = f.glow(0xff4f8a, 34, 0, 0, 0, 0); });
    },
    shots: {
      hail(f, t) { f.sfx(0.2, 'blip'); earthrise(f, t + 2, 7); },
      fling(f, t) { f.sfx(0.1, 'boost'); f.sfx(2.6, 'whoosh'); f.fling(t, f.bit, PALLAS, 170, 7); },
      tagged(f, t) { magpieShot(f, t); },
    },
  });

  /* ================= LEVEL 3: THE BELT ================= */
  const M0 = add(PALLAS, [250, 10, -130]);
  function magpieShot(f, t) {   // out of the dark, claws open, and a tag goes on
    const k = out(seg(t, 0, 3.2)), yw = 0.7, p = [M0[0] - lerp(230, 78, k), M0[1] + lerp(38, 7, k), M0[2] - lerp(30, 0, k)];
    f.mag.position.set(p[0], p[1] + Math.sin(t) * 0.8, p[2]); f.mag.rotation.set(0.08 * Math.sin(t * 0.7), 0, 0); f.mag.claw(io(seg(t, 1.4, 3.2)) - 0.35 * io(seg(t, 3.4, 4.2))); f.mag.lampS.material.opacity = 0.5 + 0.5 * Math.sin(t * 7); f.mag.eng.forEach(e => { e.material.opacity = 1 - 0.6 * k; });
    f.prize.position.set(M0[0], M0[1], M0[2]); f.prize.rotation.y = 0.15 * Math.sin(t * 0.4); f.tag.visible = t > 3.5; f.lamp.position.set(M0[0], M0[1], M0[2] + 32); f.lamp.material.opacity = bump(t, 3.4, 0.7);
    f.sfx(0.3, 'warn'); f.sfx(1.5, 'burn'); f.sfx(3.5, 'clamp'); f.shake(3.5, 1.5);
    f.cam({ at: add(M0, [-34, 2, 0]), dist: [118, 150], yaw: [yw + 0.75, yw + 0.35], pitch: [0.02, 0.2], dur: 7 });
  }
  story('l3_start', {
    build(f) {
      f.in('belt', () => { f.rk = []; for (let i = 0; i < 26; i++) { const m = f.rock(i + 3, 2 + Math.pow(Math.random(), 2) * 13, 0, 0, 0); f.rk.push({ m, x: rnd(-1, 1), y: rnd(-0.75, 0.75), z: Math.random(), r: rnd(-0.6, 0.6) }); } });
      f.in('mag', () => { f.mag = f.magpie(); f.prize = f.chunk('crust', 24, 8); f.tag = f.sign('PROPERTY OF MAGPIE', 30, '#ff8fb6', '#1a0a12', 40); f.prize.add(f.tag); f.tag.position.set(0, 4, 27); f.lamp = f.glow(0xff4f8a, 34, 0, 0, 0, 0); });
      f.in('ignore', () => { f.m2 = f.magpie(); });
    },
    shots: {
      belt(f, t) {   // flying through the rocks, and Pallas slides out from behind them
        const fw = unit([-0.72, 0, 0.69]), sd = [-fw[2], 0, fw[0]], c0 = add(PALLAS, fw, -330), k = out(seg(t, 0, 8)), c = add(c0, fw, 110 * k); c[1] = lerp(34, 16, k);
        f.rk.forEach(q => { const d = ((q.z * 300 - t * 34) % 300 + 300) % 300, s = q.x * (30 + d * 0.5); const near = Math.abs(q.x) < 0.22 ? (q.x < 0 ? -26 : 26) : 0, p = add(add(c, fw, d - 14), sd, s + near); q.m.position.set(p[0], c[1] + q.y * (20 + d * 0.3), p[2]); q.m.rotation.set(t * q.r, t * q.r * 1.3, q.x); });
        f.tug(Object.assign({ h: yawOf(fw) + 0.1 * Math.sin(t), thrust: 0.7, scale: 1.7, bank: 0.3 * Math.sin(t * 0.9), trail: false }, (() => { const p = add(add(c, fw, 66), sd, 9 * Math.sin(t * 0.8)); return { x: p[0], y: c[1] - 7 + 2 * Math.sin(t * 1.3), z: p[2] }; })()));
        f.sfx(0.2, 'burn'); f.sfx(2.2, 'whoosh'); f.sfx(4.6, 'rock'); const l = add(PALLAS, sd, f.line && f.line.text && wide() ? -26 : 0); l[1] = f.line && f.line.text ? -22 : 0; f.eye(c, l, 48);
      },
      mag(f, t) { magpieShot(f, t); },
      ignore(f, t) {   // Wren goes straight underneath
        const p = u => [M0[0] - 120 + u * 62, M0[1] - 22 + 8 * Math.sin(u), M0[2] + 34 - u * 16]; f.m2.position.set(M0[0] + 10, M0[1] + 16, M0[2]); f.m2.rotation.set(-0.12, 0, 0); f.fly(p, t, { boost: 1, thrust: 1, scale: 2, trail: true }); f.sfx(0.1, 'boost');
        const c = p(t); f.cam({ at: [lerp(c[0], M0[0], 0.4), c[1] + 8, c[2]], dist: [96, 130], yaw: [1.35, 0.8], pitch: [-0.05, 0.12], dur: 4 });
      },
    },
  });
  story('l3_end', {
    build(f) { },
    shots: {
      whole(f, t) { ['bigrelay', 'shell', 'salvage', 'heavy', 'flare'].forEach((id, i) => flag(f, 0.7 + i * 0.7, id)); f.cam({ dist: [440, 350], yaw: [0.5, -0.3], pitch: [0.4, 0.18], dur: 6 }); },
      quiet(f, t) {   // the solar wind, stripping the new air away
        const n = f.reduce ? 3 : 9, u = [-SUN[2], 0, SUN[0]], w = unit([SUN[1] * u[2], SUN[2] * u[0] - SUN[0] * u[2], -SUN[1] * u[0]]);
        for (let i = 0; i < n; i++) { const a = rnd(0, TAU), r = 40 + 170 * Math.sqrt(Math.random()), p = add(add([SUN[0] * 330, SUN[1] * 330, SUN[2] * 330], u, Math.cos(a) * r), w, Math.sin(a) * r), hit = r < 118; f.emit(p[0], p[1], p[2], -SUN[0] * 260, -SUN[1] * 260, -SUN[2] * 260, hit ? 0.85 : 2.4, rnd(2.5, 5), [1, 0.72, 0.36], 0); }
        if (t > 1.2) for (let i = 0; i < (f.reduce ? 2 : 6); i++) { const a = rnd(0, TAU), p = add([u[0] * Math.cos(a) * 118, u[1] * Math.cos(a) * 118, u[2] * Math.cos(a) * 118], w, Math.sin(a) * 118), v = 45 + 50 * Math.random(); f.emit(p[0], p[1], p[2], -SUN[0] * v + p[0] * 0.05, -SUN[1] * v + p[1] * 0.05, -SUN[2] * v + p[2] * 0.05, rnd(1.4, 3), rnd(12, 24), [0.22, 0.45, 0.8], 0); }
        f.dim = lerp(1, 0.55, seg(t, 0.5, 3)); f.sfx(0.3, 'lose'); f.sfx(1, 'burn'); f.sfx(3.6, 'whoosh'); const y = yawOf(u); f.cam({ dist: [330, 420], yaw: [y + 0.5, y + 0.05], pitch: [0.26, 0.14], dur: 9 });
      },
      heart(f, t) { f.dim = lerp(0.55, 1, seg(t, 0, 2)); f.sfx(0.2, 'mayday'); f.cam({ dist: [430, 225], yaw: [0.4, -0.1], pitch: [0.4, 0.5], dur: 6, e: inn }); },
      pip(f, t) { const a = 0.1, x = Math.cos(a) * 236, z = Math.sin(a) * 236; f.tug({ x, y: 24 + Math.sin(t) * 1.2, z, h: a + PI, thrust: 0.15, scale: 1.9, trail: false }); f.sfx(0.1, 'lift'); f.cam({ at: [x, 24, z], dist: [40, 74], yaw: [a - 0.6, a - 0.25], pitch: [0.08, 0.16], dur: 5 }); },
    },
  });

  /* ================= LEVEL 4: THE CORE ================= */
  story('l4_start', {
    build(f) {
      f.in('check', () => { f.dr = [0, 1, 2, 3].map(i => f.drone(1.1)); f.arc = f.glow(0xbfe8ff, 12, 0, 0, 0, 0); });
      f.in('shards', () => { f.sh = [0, 1, 2, 3, 4, 5, 6].map(i => f.chunk('core', 5 + (i % 3) * 3, i + 2)); });
    },
    shots: {
      lv4(f, t) { f.sfx(0.3, 'mayday'); f.cam({ dist: [470, 240], yaw: [0.7, 0.05], pitch: [0.08, 0.34], dur: 6, e: inn }); },
      shards(f, t) { f.sh.forEach((m, i) => { const a = -0.3 + i * 0.21 + t * 0.035, r = 176 + (i * 37 % 40); m.position.set(Math.cos(a) * r, 16 + Math.sin(i * 2.1) * 34, Math.sin(a) * r); m.rotation.set(t * 0.3 + i, t * 0.24, 0); f.trailT = (f.trailT || 0) + 1; if (f.trailT % 4 === 0) f.emit(m.position.x, m.position.y, m.position.z, rnd(-3, 3), rnd(-3, 3), rnd(-3, 3), 1.6, 2, [1, 0.45, 0.12], 0.3); }); f.sfx(0.2, 'burn'); f.cam({ at: [[Math.cos(0.1) * 176, 14, Math.sin(0.1) * 176], [Math.cos(0.4) * 100, 6, Math.sin(0.4) * 100]], dist: [84, 260], yaw: [-0.15, 0.4], pitch: [0.06, 0.26], dur: 9 }); },
      check(f, t) {   // drones all over the tug, one last weld
        const c = add(ARK, [92, 6, 66]); f.tug({ x: c[0], y: c[1], z: c[2], h: 0.5, thrust: 0.08, scale: 2, trail: false, clamp: bump(t, 4.4, 1) }); f.dr.forEach((d, i) => { const a = i * PI / 2 + t * (i % 2 ? 0.5 : -0.4), r = 11 + i; d.position.set(c[0] + Math.cos(a) * r, c[1] + 2 + 3 * Math.sin(t * 0.9 + i * 2), c[2] + Math.sin(a) * r); d.rotation.y = -a + PI; });
        const z = Math.sin(t * 31) > 0.1 && Math.sin(t * 1.9) > 0; f.arc.position.set(c[0] - 2, c[1] + 2.4, c[2] + 1.4); f.arc.material.opacity = z ? (f.reduce ? 0.35 : 0.9) : 0; if (z) f.sparks(c[0] - 2, c[1] + 2.4, c[2] + 1.4, 2, 0xffe0a0, 11, 0.35, 0.8); f.sfx(0.4, 'clunk'); f.sfx(2, 'weld'); f.sfx(4.4, 'clamp');
        f.cam({ at: c, dist: [34, 46], yaw: [1.15, 0.6], pitch: [0.14, 0.24], dur: 8 });
      },
    },
  });
  story('l4_end', {
    build(f) {
      f.in('tagoff', () => { f.mag = f.magpie(); f.tag = f.sign('PROPERTY OF MAGPIE', 26, '#ff8fb6', '#1a0a12', 40); f.put(f.tag); f.tag.material.side = T().DoubleSide; });
      f.in('homeward', () => { f.fl = f.fleet({ from: add(ARK, [0, -4, 0]), to: [60, 70, -62], arc: [50, 60, 40], n: 90, wide: 30, end: 46, secs: 12, tail: 26, color: 0x7fd8ff }); });
      f.in('descent', () => { f.f2 = f.fleet({ from: add(ARK, [60, 40, 0]), to: [-30, 70, 84], arc: [-60, 150, 190], n: 60, wide: 40, end: 40, secs: 13, tail: 22 }); });
    },
    shots: {
      alive(f, t) {   // start under the curtains of light, rise until the whole field is in view
        f.cue(0, () => S().earthCity(0, true)); f.sfx(0.2, 'lift'); f.sfx(2.4, 'finishGood'); f.cam({ at: [[0, 92, 0], [0, 0, 0]], dist: [150, 430], yaw: [1.3, 0.3], pitch: [0.16, 0.4], dur: 13 });
      },
      tagoff(f, t) {   // the tag tumbles off into space
        const a = 0.2 + t * 0.012, c = [Math.cos(a) * 262, 26, Math.sin(a) * 262], k = seg(t, 1.6, 7); f.mag.position.set(c[0], c[1] + Math.sin(t) * 0.8, c[2]); f.mag.rotation.set(0, -(a + PI / 2), 0); f.mag.lampS.material.opacity = 0.3; f.mag.claw(0.15 + 0.4 * bump(t, 1.1, 1.2));
        f.tag.position.set(c[0] + Math.cos(a) * lerp(20, 34, k) - Math.sin(a) * 20, c[1] - 6 - 16 * k, c[2] + Math.sin(a) * lerp(20, 34, k) + Math.cos(a) * 20); f.tag.rotation.set(k * 5, PI / 2 - a + k * 3, k * 2); f.sfx(1.4, 'clunk'); f.sfx(1.8, 'whoosh');
        f.cam({ at: c, dist: [96, 140], yaw: [a - 0.35, a + 0.2], pitch: [0.06, 0.16], dur: 8 });
      },
      homeward(f, t) { f.fl.go(t, seg(t, 0, 5)); f.sfx(0.3, 'lift'); f.cam({ at: [add(ARK, [0, 0, 0]), mix(ARK, [0, 0, 0], 0.55)], dist: [170, 400], yaw: [0.25, 1.15], pitch: [0.12, 0.3], dur: 11 }); },
      descent(f, t) {   // people are home: the lights come back on
        f.cue(0.6, () => S().earthCity(1)); f.f2.go(t + 4); f.sfx(0.2, 'finishGood'); f.sunrise({ dur: 9, a: 0.3, b: 1.6, dist: [340, 420], pitch: [-0.3, 0.12] }); },
    },
  });

  /* ================= THE TWO GLOBE PUZZLES ================= */
  const globe = f => { const g = SG.Globe.make(X(), { x: f.o.x, y: f.o.y, z: f.o.z }); f.own({ dispose() { g.close(); } }); f.gl = g; return g; };
  const tilt = f => { const talk = f.line && f.line.text; return talk ? 6 : 0; };
  film('lights', {
    place: 'The Loom’s memory of Earth', card: 'lit', cardFor: 4.2, fill: 0, dim: 1,
    lines: [L('lit', 'reyes', 'The Loom never forgot us. This is Earth at night, just the way it was.'), Q('out', 3), L('one', 'pip', 'It’s all gone dark! No, wait. There’s one light left. Down there!')],
    build(f) {
      const g = globe(f); g.U.uClouds.value = 0.5; g.U.uAll.value = 1; g.look({ lon: 12, lat: 38, dist: 205, snap: true });
      f.star = g.sprite(0xffc36b, 10); f.star.position.copy(g.pos(g.dir(151.2, -33.9), 1.015)); f.star.material.opacity = 0; f.halo = g.sprite(0xffe9c0, 30); f.halo.position.copy(f.star.position); f.halo.material.opacity = 0;
    },
    shots: {
      lit(f, t, dt) {   // drifting over the lights of Europe and Asia
        const g = f.gl, k = f.reduce ? 0.6 : io(seg(t, 0, 9)); g.U.uAll.value = 1; g.sunAt(g.cam.lon - 158, 10); g.look({ lon: lerp(-6, 92, k), lat: lerp(44, 26, k) - tilt(f), dist: lerp(178, 232, k), ease: 30, full: true, snap: t < 0.02 }); g.step(dt); f.sfx(0.3, 'lift');
      },
      out(f, t, dt) {   // a flicker, a second flicker, and nothing
        const g = f.gl; g.sunAt(g.cam.lon - 158, 10); const fl = t < 0.35 ? 1 : t < 0.5 ? 0.15 : t < 0.85 ? 0.85 : t < 1 ? 0.08 : t < 1.15 ? 0.5 : 0; g.U.uAll.value += ((f.reduce ? (t < 1 ? 1 - t : 0) : fl) - g.U.uAll.value) * Math.min(1, dt * 26); f.sfx(0.35, 'blocked'); f.sfx(0.85, 'blocked'); f.sfx(1.15, 'lose');
        g.look({ lon: 96, lat: 20, dist: lerp(232, 300, io(seg(t, 0, 3))), ease: 6, full: true }); g.step(dt);
      },
      one(f, t, dt) {   // one city, still blinking
        const g = f.gl, on = seg(t, 1.2, 1.6), b = Math.pow(0.5 + 0.5 * Math.sin(t * 5), 3); g.U.uAll.value = 0; g.sunAt(g.cam.lon - 158, 10); f.star.material.opacity = on * (0.35 + 0.65 * b); f.star.scale.setScalar(8 + 5 * b); f.halo.material.opacity = on * 0.4 * b; f.halo.scale.setScalar(20 + 30 * b); f.sfx(1.3, 'spark', 1); f.sfx(2.6, 'note', 74); f.sfx(3.8, 'note', 78);
        const k = io(seg(t, 0.2, 5)); g.look({ lon: lerp(96, 143, k), lat: lerp(20, -30, k) - tilt(f), dist: lerp(300, 198, k), ease: 30, full: true }); g.step(dt);
      },
    },
  });
  /* Grains running along the sphere from a to b between two fractions of the way, over height h. */
  function stream(f, a, b, k0, k1, n, col, spread) {
    const g = f.gl, A = g.dir(a[0], a[1]), B = g.dir(b[0], b[1]), ang = A.angleTo(B), at = (k, w) => { const m = Math.sin(k * PI) * 6 + w; const lo = lerp(a[0], b[0], k), la = lerp(a[1], b[1], k) + m; return g.dir(lo, la); };
    for (let i = 0; i < n; i++) { const k = lerp(k0, k1, Math.random()), w = rnd(-1, 1) * (spread || 4), p = at(k, w), q = at(Math.min(1.02, k + 0.01), w), sp = 100 * 30 * ang / 1.0 * 0.006, h = 101.5 + rnd(0, 2.5); f.emit(p.x * h, p.y * h, p.z * h, (q.x - p.x) * h * sp, (q.y - p.y) * h * sp, (q.z - p.z) * h * sp, rnd(0.6, 1.3), rnd(0.5, 1.5), col, 0); }
  }
  film('wind', {
    place: 'The Sahara', card: 'dust', cardFor: 4, fill: 0, dim: 1,
    lines: [L('dust', 'reyes', 'The Sahara. Nothing grows here. But watch what the wind does with it.'), Q('cross', 4.6), L('storm', 'pip', 'Um. Doctor Reyes? What are THOSE?')],
    build(f) {
      const g = globe(f), a = g.dir(-60, -5); g.U.uClouds.value = 0.35; g.U.uAll.value = 0; g.sunAt(-25, 22); g.U.uDry.value[0].set(a.x, a.y, a.z, 14 * PI / 180); g.U.uGreen.value[0] = 0;
      f.storms = SG.StormShader ? [[-26, 7, 15], [-8, 13, 12], [-43, 15, 12]].map((q, i) => { const m = new g.T.Mesh(g.disc(g.dir(q[0], q[1]), q[2], 1.022), g.keep(new g.T.ShaderMaterial({ uniforms: { uS: { value: 1 }, uA: { value: i * 1.7 }, uT: g.U.uT, uHot: { value: 0 }, uOpen: { value: 0 }, uSunL: g.U.uSun }, vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SG.StormShader, transparent: true, depthWrite: false }))); m.renderOrder = 3; m.visible = false; g.root.add(m); return m; }) : [];
      g.look({ lon: 14, lat: 26, dist: 150, snap: true });
    },
    shots: {
      dust(f, t, dt) {   // low over the dunes as the dust lifts off
        const g = f.gl, k = io(seg(t, 0, 7)); f.sfx(0.2, 'burn'); f.sfx(1.4, 'whoosh'); stream(f, [16, 22], [-60, -5], 0, 0.06 + 0.3 * k, f.reduce ? 3 : 10, [1, 0.72, 0.36], 5);
        g.look({ lon: lerp(20, 4, k), lat: lerp(29, 22, k) - tilt(f) * 0.6, dist: lerp(150, 190, k), ease: 30, full: true }); g.step(dt);
      },
      cross(f, t, dt) {   // riding the plume to the forest
        const g = f.gl, k = io(seg(t, 0, 3.6)); stream(f, [16, 20], [-60, -5], Math.max(0, k - 0.45), Math.min(1, k + 0.12), f.reduce ? 3 : 10, [1, 0.72, 0.36], 5); g.U.uGreen.value[0] = io(seg(t, 2.8, 4.4)) * 0.98;
        g.look({ lon: lerp(0, -54, k), lat: lerp(19, 0, k), dist: lerp(190, 205, k), ease: 30, full: true }); g.step(dt); f.sfx(0.1, 'whoosh'); [62, 66, 69, 74].forEach((n, i) => f.sfx(2.9 + i * 0.22, 'note', n));
      },
      storm(f, t, dt) {   // and then the storms spin up, right in the way
        const g = f.gl, k = io(seg(t, 0, 2.4)); g.U.uGreen.value[0] = Math.max(0, 0.98 * (1 - seg(t, 1.6, 3.4))); f.storms.forEach((m, i) => { const on = io(seg(t, 0.3 + i * 0.5, 1.9 + i * 0.5)), U = m.material.uniforms; m.visible = on > 0; U.uOpen.value = on; U.uA.value = i * 1.7 + t * (f.reduce ? 0.3 : 1.1 + 2.4 * (1 - on)); f.sfx(0.4 + i * 0.5, 'thunder'); });
        if (t < 1.4) stream(f, [16, 20], [-60, -5], 0, 0.9 - 0.6 * seg(t, 0, 1.4), 4, [1, 0.72, 0.36], 6);
        g.look({ lon: lerp(-54, -27, k), lat: lerp(0, 5, k) - tilt(f), dist: lerp(205, 262, k), ease: 30, full: true }); g.step(dt);
      },
    },
  });
})();
