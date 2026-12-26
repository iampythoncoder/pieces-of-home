/* PIECES OF HOME — effects that run on the graphics card.
 *   Fx.burst(o)   up to 9,000 particles at once: each one works out its own path (drag, swirl, colour as it
 *                 cools) in the vertex shader, so an explosion costs the processor nothing
 *   Fx.puff(o)    real volume: a ball of fire and smoke, marched through step by step, lit from inside and by the Sun
 *   Fx.blast(o)   both together, with a flash: the standard big explosion
 * SG.GpuFx.make(T, kit) is called once by scene.js; everything is made then and reused. */
(function () {
  'use strict';
  const SG = window.SG = window.SG || {};

  /* 32 x 32 x 32 blocks of soft noise that tile, for the volumes. */
  function noise3D(T) {
    const n = 32, d = new Uint8Array(n * n * n), lat = {}, L = (p, s) => { if (!lat[p]) { const a = lat[p] = new Float32Array(p * p * p); let r = s * 7919 + 13; for (let i = 0; i < a.length; i++) { r = (r * 1103515245 + 12345) & 0x7fffffff; a[i] = (r >> 8 & 65535) / 65535; } } return lat[p]; };
    const at = (x, y, z, p, s) => { const a = L(p, s), X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = q => q * q * (3 - 2 * q), u = f(x - X), v = f(y - Y), w = f(z - Z), g = (i, j, k) => a[((X + i) % p) + ((Y + j) % p) * p + ((Z + k) % p) * p * p], l = (q, r, t) => q + (r - q) * t; return l(l(l(g(0, 0, 0), g(1, 0, 0), u), l(g(0, 1, 0), g(1, 1, 0), u), v), l(l(g(0, 0, 1), g(1, 0, 1), u), l(g(0, 1, 1), g(1, 1, 1), u), v), w); };
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = k => [x / n * k, y / n * k, z / n * k, k, k]; d[z * n * n + y * n + x] = 255 * (at(...q(4)) * 0.55 + at(...q(8)) * 0.29 + at(...q(16)) * 0.16); }
    const t = new T.DataTexture3D(d, n, n, n); t.format = T.RedFormat; t.type = T.UnsignedByteType; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
  }

  const P_VS = `attribute vec4 seed; uniform float uT, uLife, uSpeed, uSize, uDrag, uSwirl, uCone, uPx, uSrc; uniform vec3 uDir, uPull, uC0, uC1, uC2; varying vec3 vC;
    vec3 hs(vec3 p){ p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return -1.0 + 2.0 * fract(sin(p) * 43758.5453); }
    vec3 flow(vec3 p){ return sin(p.yzx * 1.7 + vec3(0.0, 2.1, 4.2)) * 0.6 + sin(p.zxy * 3.3 + vec3(1.3, 3.7, 0.4)) * 0.4; }
    void main(){
      float life = uLife * (0.35 + 0.65 * seed.w), k = uT / life; if (k >= 1.0 || uT < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
      float z = seed.x * 2.0 - 1.0, a = seed.y * 6.2832, r = sqrt(1.0 - z * z); vec3 d = normalize(mix(vec3(r * cos(a), r * sin(a), z), uDir, uCone) + 1e-4), h = hs(seed.xyz * 9.0);
      float v = uSpeed * (0.10 + 0.90 * pow(seed.z, 2.2)), m = (1.0 - exp(-uDrag * uT)) / max(uDrag, 0.01); vec3 p = d * (uSrc * seed.w + v * m) + h * uSrc * 0.4;
      p += flow(p * (3.0 / max(uSpeed * 0.5, 1.0)) + seed.w * 3.0) * uSwirl * (1.0 - exp(-uT * 1.5)) + uPull * uT * uT * 0.5;
      vC = mix(uC0, uC1, smoothstep(0.0, 0.30, k)); vC = mix(vC, uC2, smoothstep(0.30, 0.85, k)); vC *= (1.0 - k) * (1.0 - k) * (0.6 + 0.8 * abs(h.x)) * (0.75 + 0.25 * sin(uT * 40.0 * h.y + h.z * 9.0));
      vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0); float s = uSize * (0.35 + 1.3 * seed.w * seed.w) * uPx * projectionMatrix[1][1] / max(-mv.z, 0.1); float dim = min(1.0, s / 1.6); vC *= dim * dim; gl_PointSize = clamp(s, 1.6, 40.0); gl_Position = projectionMatrix * mv;
    }`, P_FS = 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0, a = max(0.0, 1.0 - d); gl_FragColor = vec4(vC * (a * a + pow(a, 6.0) * 1.6), 1.0); }';

  const V_VS = 'varying vec3 vP; varying vec3 vE; uniform vec3 uEye; void main(){ vP = position; vE = uEye; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const V_FS = `precision highp sampler3D; uniform sampler3D n3; uniform float k, seed, soot, calm; uniform vec3 sun, hot, warm; varying vec3 vP; varying vec3 vE;
    float dens(vec3 p, out float n){ float r = length(p); vec3 q = p * 0.42 * (1.0 + 0.25 * k) + seed - vec3(0.0, k * 0.16, 0.0); n = texture(n3, q).r * 0.60 + texture(n3, q * 2.3 + 0.3).r * 0.27 + texture(n3, q * 5.1 + 0.7).r * 0.13; return clamp((0.86 - r + (n - 0.52) * 2.0 - k * k * 0.75) * 3.4, 0.0, 1.0) * (1.0 - smoothstep(0.70, 0.99, r)); }
    void main(){ vec3 rd = normalize(vP - vE); float b = dot(vE, rd), c = dot(vE, vE) - 1.0, h = b * b - c; if (h < 0.0) discard; h = sqrt(h); float t0 = max(-b - h, 0.0), t1 = -b + h, st = (t1 - t0) / float(STEPS); float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec3 col = vec3(0.0); float T = 1.0, n, m;
      for (int i = 0; i < STEPS; i++) { vec3 p = vE + rd * (t0 + (float(i) + j) * st); float d = dens(p, n); if (d > 0.01) {
          float heat = clamp(1.35 - k * 1.9 - length(p) * 0.55 + (n - 0.5) * 1.9, 0.0, 1.6), shade = exp(-1.7 * dens(p + sun * 0.16, m)); vec3 e = mix(vec3(0.55, 0.05, 0.005), warm, smoothstep(0.08, 0.55, heat)); e = mix(e, hot, smoothstep(0.55, 1.15, heat));
          vec3 s = e * smoothstep(0.02, 0.30, heat) * (0.30 + 0.62 * heat) * (0.55 + 0.9 * n) + soot * vec3(0.105, 0.085, 0.080) * (0.25 + 1.5 * shade); float a = 1.0 - exp(-d * st * 7.5); col += T * a * s; T *= 1.0 - a; if (T < 0.03) break; } }
      float f = (1.0 - smoothstep(0.72, 1.0, k)); gl_FragColor = vec4(sqrt(col) * f * (1.0 - 0.45 * calm), (1.0 - T) * f); }`;

  SG.GpuFx = { make(T, kit) {
    const N = 9000, g = new T.BufferGeometry(), sd = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) sd[i] = Math.random(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('seed', new T.BufferAttribute(sd, 4));
    const pool = [], vols = [], c = new T.Color(), v3 = x => ({ value: new T.Vector3(...(x || [0, 0, 0])) }), num = x => ({ value: x }), rgb = (u, h, k) => { c.setHex(h); u.value.set(c.r * k, c.g * k, c.b * k); };
    for (let i = 0; i < 10; i++) {
      const u = { uT: num(-1), uLife: num(1), uSpeed: num(1), uSize: num(1), uDrag: num(1), uSwirl: num(0), uCone: num(0), uPx: num(400), uSrc: num(0), uDir: v3([0, 1, 0]), uPull: v3(), uC0: v3(), uC1: v3(), uC2: v3() };
      const gg = new T.BufferGeometry(); gg.setAttribute('position', g.attributes.position); gg.setAttribute('seed', g.attributes.seed); gg.setDrawRange(0, 0);
      const p = new T.Points(gg, new T.ShaderMaterial({ uniforms: u, vertexShader: P_VS, fragmentShader: P_FS, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); p.frustumCulled = false; p.visible = false; p.renderOrder = 7; p.userData.life = 0; kit.scene.add(p); pool.push({ p, u, t: -1, life: 0 });
    }
    const can3 = kit.renderer.capabilities.isWebGL2 && T.DataTexture3D, tex = can3 ? noise3D(T) : null, sphere = new T.IcosahedronGeometry(1.12, 3), inv = new T.Matrix4(), eye = new T.Vector3();
    /* One volume. m.go(k, size): k is its age from 0 (white hot) to 1 (gone). Null on browsers that can't, so callers keep a plain fallback. */
    function volume(o) {
      o = o || {}; if (!tex) return null; const w = kit.sunDir.clone();
      const m = new T.Mesh(sphere, new T.ShaderMaterial({ defines: { STEPS: o.steps || 26 }, uniforms: { n3: num(tex), k: num(0), seed: num(o.seed || 0), soot: num(o.soot === undefined ? 1 : o.soot), calm: num(0), sun: { value: w }, hot: v3(o.hot || [1.0, 0.86, 0.58]), warm: v3(o.warm || [1.0, 0.34, 0.045]), uEye: v3() }, vertexShader: V_VS, fragmentShader: V_FS, side: T.BackSide, transparent: true, depthWrite: false, toneMapped: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation }));
      m.geometry.userData.keep = true; m.visible = false; m.renderOrder = 6; const u = m.material.uniforms;
      m.onBeforeRender = (r, s, cam) => { inv.copy(m.matrixWorld).invert(); u.uEye.value.copy(eye.setFromMatrixPosition(cam.matrixWorld)).applyMatrix4(inv); };
      m.go = (k, size) => { m.visible = k > 0 && k < 1; u.k.value = k; if (size) m.scale.setScalar(size); }; m.seed = s => { u.seed.value = s; }; return m;
    }
    for (let i = 0; i < 8 && tex; i++) { const m = volume({ seed: i * 1.37, steps: 22 }); kit.scene.add(m); vols.push({ m, t: -1, life: 1, size: 1 }); }
    const oldest = l => l.reduce((a, b) => (b.t < 0 && a.t >= 0) || (a.t >= 0 && b.t >= 0 && b.t / b.life > a.t / a.life) ? b : a);
    const Fx = {
      volume, tex,
      /* { at: [x,y,z], n, speed, life, size, dir, cone (0 all round, 1 straight), drag, swirl, src (radius it starts from), pull, colors: [hot, warm, ember] } */
      burst(o) {
        const s = oldest(pool), u = s.u, cs = o.colors || [0xfff2d0, 0xff8a2a, 0xa01c04], b = o.bright || 1.5; s.t = u.uT.value = 0; s.life = u.uLife.value = o.life || 1.6; u.uSpeed.value = o.speed || 40; u.uSize.value = o.size || 0.8; u.uDrag.value = o.drag === undefined ? 1.6 : o.drag; u.uSwirl.value = o.swirl === undefined ? (o.speed || 40) * 0.12 : o.swirl; u.uCone.value = o.cone || 0; u.uSrc.value = o.src || 0;
        u.uDir.value.set(...(o.dir || [0, 1, 0])).normalize(); u.uPull.value.set(...(o.pull || [0, 0, 0])); rgb(u.uC0, cs[0], b); rgb(u.uC1, cs[1], b); rgb(u.uC2, cs[2], b * 0.8); s.p.position.set(...o.at); s.p.geometry.setDrawRange(0, Math.min(N, Math.round((o.n || 1500) * (Fx.calm ? 0.35 : Fx.low ? 0.5 : 1)))); s.p.visible = true; return s;
      },
      puff(o) { if (!vols.length) return null; const s = oldest(vols); s.t = 0; s.life = o.life || 2; s.size = o.size || 20; s.m.position.set(...o.at); s.m.seed(Math.random() * 9); s.m.material.uniforms.soot.value = o.soot === undefined ? 1 : o.soot; const h = o.hot || [1.0, 0.86, 0.58], w = o.warm || [1.0, 0.34, 0.045]; s.m.material.uniforms.hot.value.set(...h); s.m.material.uniforms.warm.value.set(...w); return s; },
      blast(o) { const s = o.size || 20; Fx.puff(Object.assign({ life: 1.7 }, o)); Fx.burst({ at: o.at, n: o.n || 2600, speed: s * 5.2, life: 1.9, size: s * 0.028, drag: 2.0, swirl: s * 0.5, src: s * 0.15, colors: o.colors }); },
      step(dt) {
        const px = kit.renderer.domElement.height * 0.5;
        for (const s of pool) if (s.t >= 0) { s.t += dt; s.u.uT.value = s.t; s.u.uPx.value = px; if (s.t > s.life) { s.t = -1; s.p.visible = false; } }
        for (const s of vols) if (s.t >= 0) { s.t += dt; const k = s.t / s.life; s.m.material.uniforms.calm.value = Fx.calm ? 1 : 0; s.m.go(Math.max(0.001, k), s.size * (0.30 + 0.70 * (1 - Math.pow(1 - Math.min(1, k * 1.25), 3)))); if (k >= 1) { s.t = -1; s.m.visible = false; } }
      },
      clear() { for (const s of pool) { s.t = -1; s.p.visible = false; } for (const s of vols) { s.t = -1; s.m.visible = false; } },
      /* Draw one of each off screen, so the first explosion doesn't stutter. */
      warm() { [pool[0] && pool[0].p, vols[0] && vols[0].m].forEach(m => { if (!m) return; const v = m.visible; m.visible = true; kit.renderer.compile(m, kit.camera); m.visible = v; }); },
    };
    return Fx;
  } };
})();
