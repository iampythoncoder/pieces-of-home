/* PIECES OF HOME — what you see when a piece flies home after a win (main.js: returnShot / stepReturn).
 *   SG.Home.start(X, i, reduce)  piece i is about to fly
 *   SG.Home.land()               it has clicked in: sparks, a ring that runs over the ground, light down its edges
 *   SG.Home.step(dt)             every frame
 *   SG.Home.stop()               clears it away */
(function () {
  'use strict';
  const SG = window.SG, N = 420, R = 110; let st = null;
  const RING = `uniform float uA, uK; uniform vec3 uN; varying vec3 vP;
    float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    void main(){ float a = acos(clamp(dot(normalize(vP), uN), -1.0, 1.0)); float lead = exp(-pow((a - uA) * 26.0, 2.0)), wake = smoothstep(uA - 0.5, uA, a) * step(a, uA) * 0.28;
      float two = exp(-pow((a - uA * 0.62) * 34.0, 2.0)) * 0.5; float k = (lead + wake + two) * uK; gl_FragColor = vec4(mix(vec3(0.1, 0.75, 1.0), vec3(0.95, 1.0, 1.0), lead) * k, k); }`;
  SG.Home = {
    start(X, i, reduce) {
      this.stop(); const S = X.S, K = S.kit(), T = K.T, g = new T.Group(), own = [], keep = o => { own.push(o); return o; }, add = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false };
      K.scene.add(g); const pos = new Float32Array(N * 3).fill(1e6), col = new Float32Array(N * 3), geo = keep(new T.BufferGeometry()); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
      const pts = new T.Points(geo, keep(new T.PointsMaterial(Object.assign({ size: 4, map: K.tex.dot, vertexColors: true }, add)))); pts.frustumCulled = false; g.add(pts);
      const skin = new T.Mesh(keep(new T.SphereGeometry(R + 3.4, 96, 64)), keep(new T.ShaderMaterial(Object.assign({ uniforms: { uA: { value: 0 }, uK: { value: 0 }, uN: { value: new T.Vector3(0, 1, 0) } }, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: RING }, add)))); skin.visible = false; g.add(skin);
      const beam = new T.Mesh(keep(new T.CylinderGeometry(1, 1, 1, 10, 1, true)), keep(new T.MeshBasicMaterial(Object.assign({ color: 0x18b8ff, opacity: 0, side: T.DoubleSide }, add)))); g.add(beam);
      const glow = K.glowSprite(0xffb060, 40); glow.material.opacity = 0; own.push(glow.material); g.add(glow);
      st = { S, K, T, g, own, pos, col, pts, skin, beam, glow, i, reduce, ps: Array.from({ length: N }, () => ({ l: 0 })), n: 0, t: 0, landT: -1, last: null };
    },
    emit(p, v, life, c) { const q = st.ps[st.n = (st.n + 1) % N]; q.p = p.clone(); q.v = v; q.l = q.L = life; q.c = c; },
    land() {
      if (!st || st.landT >= 0) return; st.landT = st.t; const T = st.T, d = st.S.earthPieceDir(st.i); if (!d) return; st.skin.material.uniforms.uN.value.copy(d); if (st.reduce) return;
      const p = d.clone().multiplyScalar(R + 2), u = new T.Vector3(0, 1, 0).cross(d).normalize(), w = d.clone().cross(u);
      for (let k = 0; k < 150; k++) { const a = Math.random() * 6.283, s = 20 + 75 * Math.random(); this.emit(p.clone().addScaledVector(u, Math.cos(a) * 22).addScaledVector(w, Math.sin(a) * 22), u.clone().multiplyScalar(Math.cos(a) * s).addScaledVector(w, Math.sin(a) * s).addScaledVector(d, 12 + 40 * Math.random()), 0.6 + Math.random() * 1.1, k % 3 ? [1, 0.72, 0.32] : [0.6, 0.95, 1]); }
    },
    step(dt) {
      if (!st) return; const T = st.T, S = st.S; st.t += dt; const p = S.earthPiecePos(st.i), d = S.earthPieceDir(st.i), flying = st.landT < 0, a = st.t - st.landT;
      if (flying && d) {
        const from = d.clone().multiplyScalar(84), len = Math.max(0.1, p.distanceTo(from)); st.beam.position.copy(from).add(p).multiplyScalar(0.5); st.beam.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), p.clone().sub(from).normalize()); const w = 1.5 + 0.5 * Math.sin(st.t * 30); st.beam.scale.set(w, len, w); st.beam.material.opacity = Math.min(1, st.t * 2.5) * 0.8;
        st.glow.position.copy(p); st.glow.material.opacity = Math.min(0.45, st.t * 0.5);
        if (st.last && dt) { const v = p.clone().sub(st.last).multiplyScalar(1 / dt); if (v.length() > 8 && !st.reduce) for (let k = 0; k < 4; k++) this.emit(p.clone().add(new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(34)), v.clone().multiplyScalar(0.12), 0.5 + Math.random() * 0.8, k % 2 ? [1, 0.45, 0.14] : [1, 0.82, 0.5]); }
        st.last = p;
      } else if (!flying) {
        st.beam.material.opacity = Math.max(0, 0.8 - a * 4); st.glow.position.copy(p); st.glow.scale.setScalar(60 + 110 * Math.min(1, a * 2)); st.glow.material.opacity = Math.max(0, (st.reduce ? 0.25 : 0.8) * (1 - a / 0.9));
        const U = st.skin.material.uniforms; if (d) U.uN.value.copy(d); U.uA.value = 0.12 + a * 1.15; U.uK.value = Math.max(0, (st.reduce ? 0.35 : 0.85) * (1 - a / 1.9)); st.skin.visible = U.uK.value > 0;
      }
      st.ps.forEach((q, k) => { const j = k * 3; if (q.l <= 0) { st.pos[j] = 1e6; return; } q.l -= dt; q.p.addScaledVector(q.v, dt); const f = Math.max(0, q.l / q.L); st.pos[j] = q.p.x; st.pos[j + 1] = q.p.y; st.pos[j + 2] = q.p.z; for (let m = 0; m < 3; m++) st.col[j + m] = q.c[m] * f * f; });
      st.pts.geometry.attributes.position.needsUpdate = st.pts.geometry.attributes.color.needsUpdate = true;
    },
    stop() { if (!st) return; st.K.scene.remove(st.g); st.own.forEach(o => o.dispose()); st = null; },
  };
})();
