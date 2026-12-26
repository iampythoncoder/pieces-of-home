/* PIECES OF HOME — the intro's biggest moment: Hammer hits Earth.
 *   SG.Impact.start(X, breakUp)  begins the silent shot; breakUp() splits the globe
 *   SG.Impact.shot(dt)           moves everything and the camera, called by the 'impact' and 'broken' shots
 *   SG.Impact.settle()           jumps to the broken Earth (the player skipped ahead)
 *   SG.Impact.stop()             clears it all away
 * The rock lands, a ring of fire runs right round the planet with cracks glowing behind it, everything
 * goes quiet for a moment, and then Earth comes apart. */
(function () {
  'use strict';
  const SG = window.SG, HIT = 1.7, BREAK = 4.5, PI = Math.PI, FROM = [1700, 420, -1500];
  let st = null;
  const CRACK = `uniform float uA, uK, uT; uniform vec3 uN; varying vec3 vP; varying vec3 vV; varying vec3 vNo;
    float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
    float vein(vec3 p, float w){ return 1.0 - smoothstep(0.0, w, abs(n(p) - 0.5)); }
    void main(){ vec3 p = normalize(vP); float a = acos(clamp(dot(p, uN), -1.0, 1.0)); vec3 q = p + 0.09 * vec3(n(p * 9.0), n(p * 9.0 + 5.0), n(p * 9.0 + 9.0));
      float behind = smoothstep(uA, uA - 0.45, a), front = exp(-pow((a - uA) * 13.0, 2.0)), fire = 0.45 + 0.8 * n(p * 16.0 + uT * 2.0);
      float c = max(vein(q * 4.2, 0.030), vein(q * 8.5 + 3.0, 0.045) * 0.65) + 0.25 * vein(q * 4.2, 0.12), heat = exp(-a * 3.2) * smoothstep(0.0, 0.4, uA);
      float pulse = 0.8 + 0.2 * sin(uT * 9.0 - a * 7.0), edge = smoothstep(0.0, 0.25, dot(normalize(vNo), normalize(vV)));
      float line = clamp(c * behind * pulse, 0.0, 1.0), halo = vein(q * 4.2, 0.2) * behind, burn = behind * (0.42 + 0.3 * n(p * 5.0)), hot = clamp(front * fire + heat, 0.0, 1.0);
      vec3 col = mix(vec3(0.03, 0.012, 0.008), vec3(0.75, 0.10, 0.01), halo * 0.75); col = mix(col, mix(vec3(1.0, 0.26, 0.03), vec3(1.0, 0.72, 0.3), line * line), line); col = mix(col, vec3(1.0, 0.6, 0.24), hot);
      gl_FragColor = vec4(col, clamp(max(max(burn, halo * 0.7), max(line, hot)), 0.0, 1.0) * min(uK, 1.0) * edge); }`;
  const VS = 'varying vec3 vP; varying vec3 vV; varying vec3 vNo; void main(){ vP = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vNo = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }';

  function make(X) {
    const S = X.S, K = S.kit(), T = K.T, g = new T.Group(), n = new T.Vector3(...FROM).normalize(), calm = !!X.settings.reduce, own = [];
    const keep = o => { own.push(o); return o; }, blend = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false };
    K.scene.add(g); const hit = n.clone().multiplyScalar(111);
    const skin = new T.Mesh(keep(new T.SphereGeometry(113, 96, 64)), keep(new T.ShaderMaterial(Object.assign({ uniforms: { uA: { value: 0 }, uK: { value: 0 }, uT: { value: 0 }, uN: { value: n } }, vertexShader: VS, fragmentShader: CRACK }, blend, { blending: T.NormalBlending })))); skin.renderOrder = 3; g.add(skin);
    const glow = (c, x) => { const s = K.glowSprite(c, 1); s.position.copy(hit).multiplyScalar(x); s.material.opacity = 0; s.renderOrder = 5; own.push(s.material); g.add(s); return s; };
    const balls = [glow(0xffffff, 1.02), glow(0xffb050, 1.06), glow(0xff4a14, 1.1)], ringM = keep(new T.ShaderMaterial(Object.assign({ side: T.DoubleSide, uniforms: { uK: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float uK; varying vec2 vU; void main(){ float r = length(vU); float a = smoothstep(0.55, 0.97, r) * smoothstep(1.0, 0.975, r); gl_FragColor = vec4(mix(vec3(1.0, 0.45, 0.15), vec3(0.85, 0.95, 1.0), smoothstep(0.8, 0.97, r)) * a * uK, 1.0); }' }, blend)));
    const ring = new T.Mesh(keep(new T.RingGeometry(0.4, 1, 128, 1)), ringM); ring.position.copy(hit); ring.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), n); g.add(ring);
    const ring2 = new T.Mesh(ring.geometry, keep(ringM.clone())); ring2.rotation.x = PI / 2 - 0.35; g.add(ring2);
    // Everything thrown up by the hit, then everything thrown out by the break.
    const N = calm ? 500 : 2200, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), v = [], u = new T.Vector3(0, 1, 0).cross(n).normalize(), w = n.clone().cross(u);
    for (let i = 0; i < N; i++) {
      const first = i < N * 0.55, a = Math.random() * PI * 2;
      if (first) { const c = Math.pow(Math.random(), 0.6) * 1.15, sp = 40 + Math.pow(Math.random(), 2.4) * 330; v.push({ t0: HIT, p: hit.clone().addScaledVector(u, Math.cos(a) * 9 * Math.random()).addScaledVector(w, Math.sin(a) * 9 * Math.random()), v: n.clone().multiplyScalar(Math.cos(c) * sp).addScaledVector(u, Math.sin(c) * Math.cos(a) * sp).addScaledVector(w, Math.sin(c) * Math.sin(a) * sp), life: 1.4 + Math.random() * 3.2, h: Math.random(), drag: 0.55 }); }
      else { const d = new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); v.push({ t0: BREAK, p: d.clone().multiplyScalar(88), v: d.clone().multiplyScalar(20 + Math.pow(Math.random(), 2) * 150), life: 2 + Math.random() * 4, h: Math.random(), drag: 0.35 }); }
    }
    const geo = keep(new T.BufferGeometry()); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
    const pts = new T.Points(geo, keep(new T.PointsMaterial(Object.assign({ size: 3.6, map: K.tex.dot, vertexColors: true }, blend)))); pts.frustumCulled = false; g.add(pts);
    const M = calm ? 30 : 90, rocks = new T.InstancedMesh(keep(K.rockGeometry(31, 1)), keep(new T.MeshStandardMaterial({ color: 0x1e1713, roughness: 0.95, emissive: 0x5a1c06, emissiveIntensity: 0.5 })), M), rk = []; rocks.frustumCulled = false; rocks.count = 0; g.add(rocks);
    for (let i = 0; i < M; i++) { const a = Math.random() * PI * 2, c = Math.random() * 1.2, sp = 30 + Math.random() * 130; rk.push({ v: n.clone().multiplyScalar(Math.cos(c) * sp).addScaledVector(u, Math.sin(c) * Math.cos(a) * sp).addScaledVector(w, Math.sin(c) * Math.sin(a) * sp), s: 0.5 + Math.pow(Math.random(), 3) * 4, r: [Math.random() * 6, Math.random() * 6, Math.random() * 3 - 1.5] }); }
    return { X, S, K, T, g, n, hit, own, skin, balls, ring, ring2, pts, pos, col, v, rocks, rk, calm, t: 0, hitDone: false, broke: false, tmp: new T.Object3D() };
  }
  function breakUp(quiet) { if (st.broke) return; st.broke = true; if (!quiet && st.S.fx && st.S.fx()) st.S.fx().burst({ at: [0, 0, 0], n: 9000, speed: 190, life: 5.5, size: 1.2, drag: 0.45, swirl: 20, src: 84, colors: [0xffe0a8, 0xff6a1c, 0x7a1604] }); st.t = Math.max(st.t, BREAK); st.breakUp(); if (!quiet) { st.X.A.play('shatter'); st.X.G.flash = st.calm ? 0.15 : 0.7; if (!st.calm) st.S.shake(9); } }
  const I = SG.Impact = {
    get on() { return !!st; }, HOLD: 8.2,
    start(X, split) { I.stop(); st = make(X); st.breakUp = split; },
    settle() { if (st) breakUp(true); },
    shot(dt) {
      if (!st) return; const s = st, S = s.S, T = s.T, t = s.t += dt, a = t - HIT, b = t - BREAK, c01 = x => Math.max(0, Math.min(1, x));
      // The last seconds of the fall.
      if (t < HIT) { const k = Math.pow(1 - t / HIT, 1.15), d = 116 + k * 720, p = s.n.clone().multiplyScalar(d); S.asteroid({ x: p.x, y: p.y, z: p.z, dx: -s.n.x, dy: -s.n.y, dz: -s.n.z }); }
      else if (!s.hitDone) { s.hitDone = true; S.asteroid(null); if (S.fx && S.fx()) { const h = [s.hit.x, s.hit.y, s.hit.z], d = [s.n.x, s.n.y, s.n.z]; S.fx().puff({ at: s.n.clone().multiplyScalar(122).toArray(), size: 62, life: 3.4 }); S.fx().burst({ at: h, n: 9000, speed: 300, life: 4.6, size: 1.3, drag: 0.7, swirl: 26, src: 8, dir: d, cone: 0.42 }); } s.X.A.play('impact'); s.X.G.flash = s.calm ? 0.2 : 1; if (!s.calm) S.shake(12); }
      if (b >= 0) breakUp();
      const U = s.skin.material.uniforms; U.uT.value = t; U.uA.value = Math.max(0, a) * 1.35; U.uK.value = a < 0 ? 0 : b < 0 ? 0.75 + 0.55 * c01((a - 1.6) / 1.2) : Math.max(0, 1.3 - b * 1.6); s.skin.visible = U.uK.value > 0;
      s.balls.forEach((q, i) => { const k = c01(a / [0.7, 1.7, 3][i]); q.material.opacity = a < 0 ? 0 : (1 - k) * (1 - k) * [1, 0.95, 0.8][i]; q.scale.setScalar([170, 210, 300][i] * (0.25 + 0.75 * Math.sqrt(k))); });
      const rk = c01(a / 2.4); s.ring.scale.setScalar(6 + 420 * (1 - Math.pow(1 - rk, 2.2))); s.ring.material.uniforms.uK.value = a < 0 ? 0 : (1 - rk) * (1 - rk) * 0.32; s.ring.visible = a > 0 && rk < 1;
      const r2 = c01(b / 3); s.ring2.scale.setScalar(90 + 620 * (1 - Math.pow(1 - r2, 2))); s.ring2.material.uniforms.uK.value = b < 0 ? 0 : (1 - r2) * 0.4; s.ring2.visible = b > 0 && r2 < 1;
      for (let i = 0; i < s.v.length; i++) { const q = s.v[i], e = t - q.t0, o = i * 3; if (e < 0 || e > q.life) { s.col[o] = s.col[o + 1] = s.col[o + 2] = 0; continue; } const m = (1 - Math.exp(-q.drag * e)) / q.drag, f = 1 - e / q.life, h = f * (0.6 + 0.4 * q.h); s.pos[o] = q.p.x + q.v.x * m; s.pos[o + 1] = q.p.y + q.v.y * m; s.pos[o + 2] = q.p.z + q.v.z * m; s.col[o] = f; s.col[o + 1] = 0.12 * f + 0.68 * h * h; s.col[o + 2] = 0.5 * Math.pow(h, 5); }
      s.pts.geometry.attributes.position.needsUpdate = s.pts.geometry.attributes.color.needsUpdate = true;
      s.rocks.count = a > 0 ? s.rk.length : 0; if (a > 0) { const m = (1 - Math.exp(-0.4 * a)) / 0.4; s.rk.forEach((q, i) => { const o = s.tmp; o.position.copy(s.hit).addScaledVector(q.v, m); o.rotation.set(q.r[0] + a * q.r[2], q.r[1] + a, 0); o.scale.setScalar(q.s * Math.min(1, a * 5)); o.updateMatrix(); s.rocks.setMatrixAt(i, o.matrix); }); s.rocks.instanceMatrix.needsUpdate = true; }
      // The camera: low beside the target as it lands, drifting round, then pulling back to take it all in.
      const back = Math.max(0, b), yaw = Math.atan2(s.n.z, s.n.x) + 0.72 - Math.min(t, 6) * 0.05; const tall = Math.max(1, Math.min(2, 0.85 * innerHeight / innerWidth)); S.camOrbit({ x: 0, z: 0, dist: (330 + Math.min(t, HIT) * 14 + 130 * (1 - Math.exp(-back * 0.7))) * tall, yaw, pitch: 0.16 + 0.012 * Math.min(t, 6), fov: 50, ease: 3, snap: t - dt <= 0 }, dt);
    },
    stop() { if (!st) return; const s = st; st = null; s.K.scene.remove(s.g); s.own.forEach(o => o.dispose()); s.rocks.dispose && s.rocks.dispose(); },
  };
})();
