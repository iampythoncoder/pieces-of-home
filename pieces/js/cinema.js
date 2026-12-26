/* PIECES OF HOME — the camera. Everything the 3D scene draws goes through here on its way to the screen:
 *   glow (bloom), long light streaks, shafts of sunlight, motion blur, a lens that softens at the edges, a colour
 *   grade for each part of the story (GRADES), and grain.
 *   SG.Cinema.make(T, renderer) -> { size(w, h), quality(q), render(scene, camera, o) } or null if the browser can't.
 * It watches the real frame rate and steps itself down on slower computers, all the way to drawing
 * the scene directly, so it never costs anyone a playable game. */
(function () {
  'use strict';
  const SG = window.SG, VS = 'varying vec2 u; void main(){ u = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', HEAD = 'precision highp float; varying vec2 u; uniform sampler2D t; uniform vec2 px;';
  /* Best first. px = most pixels to draw, aa = smooth edges, mips = how wide the glow spreads, fx = streaks and sun shafts. */
  const LEVELS = [
    { px: 3.6e6, pr: 1.75, aa: 4, mips: 6, fx: true },
    { px: 2.3e6, pr: 1.5, aa: 4, mips: 5, fx: true },
    { px: 1.5e6, pr: 1.15, aa: 2, mips: 5, fx: true },
    { px: 1.0e6, pr: 1, aa: 0, mips: 4, fx: false },
    { px: 0.8e6, pr: 1, direct: true },
  ];
  /* Colour grades. lift: tints the shadows; gain: tints the highlights; gamma over 1 darkens the middle; con: contrast; sat: colour. */
  const GRADES = {
    space: { lift: [0.000, 0.004, 0.012], gain: [1.02, 1.00, 0.98], gamma: 1.00, con: 0.06, sat: 1.05 },
    moon: { lift: [0.002, 0.004, 0.010], gain: [0.98, 1.00, 1.04], gamma: 1.03, con: 0.14, sat: 0.82 },
    belt: { lift: [0.008, 0.002, 0.012], gain: [1.04, 0.99, 0.97], gamma: 1.02, con: 0.12, sat: 1.04 },
    core: { lift: [0.010, 0.002, 0.000], gain: [1.05, 0.99, 0.93], gamma: 1.02, con: 0.12, sat: 1.10 },
    fire: { lift: [0.000, 0.006, 0.016], gain: [1.07, 0.99, 0.90], gamma: 1.05, con: 0.20, sat: 1.10 },
    dusk: { lift: [0.002, 0.004, 0.018], gain: [1.05, 0.98, 0.93], gamma: 1.04, con: 0.16, sat: 1.10 },
    hush: { lift: [0.000, 0.002, 0.006], gain: [0.94, 0.98, 1.04], gamma: 1.08, con: 0.18, sat: 0.62 },
  };
  const DOWN = HEAD + `uniform float first; vec3 s(vec2 o){ vec3 c = max(texture2D(t, u + o * px).rgb, 0.0); if (first > 0.5) { c = min(c * c, vec3(5.0)); float l = max(c.r, max(c.g, c.b)), k = clamp(l - 0.55, 0.0, 0.6); k = k * k / 1.2; c *= max(k, l - 0.85) / max(l, 1e-4); c /= 1.0 + 0.25 * max(c.r, max(c.g, c.b)); } return c; }
    void main(){ vec3 a = s(vec2(0.0)) * 0.125; a += (s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) * 0.125; a += (s(vec2(-2.0, 0.0)) + s(vec2(2.0, 0.0)) + s(vec2(0.0, -2.0)) + s(vec2(0.0, 2.0))) * 0.0625; a += (s(vec2(-2.0, -2.0)) + s(vec2(2.0, -2.0)) + s(vec2(-2.0, 2.0)) + s(vec2(2.0, 2.0))) * 0.03125; gl_FragColor = vec4(a, 1.0); }`;
  const UP = HEAD + `uniform sampler2D b; uniform float k; void main(){ vec3 c = texture2D(b, u).rgb * 4.0; c += (texture2D(b, u + vec2(px.x, 0.0)).rgb + texture2D(b, u - vec2(px.x, 0.0)).rgb + texture2D(b, u + vec2(0.0, px.y)).rgb + texture2D(b, u - vec2(0.0, px.y)).rgb) * 2.0;
    c += texture2D(b, u + px).rgb + texture2D(b, u - px).rgb + texture2D(b, u + vec2(px.x, -px.y)).rgb + texture2D(b, u + vec2(-px.x, px.y)).rgb; gl_FragColor = vec4(texture2D(t, u).rgb + c / 16.0 * k, 1.0); }`;
  const STREAK = HEAD + `uniform float w, first; void main(){ vec3 c = vec3(0.0); float n = 0.0; for (int i = -7; i <= 7; i++) { float f = float(i), g = exp(-f * f * 0.045); vec3 s = texture2D(t, u + vec2(f * w * px.x, 0.0)).rgb; if (first > 0.5) { float l = max(s.r, max(s.g, s.b)); s = mix(vec3(l), s, 0.35) * smoothstep(0.35, 1.6, l) * vec3(0.55, 0.8, 1.25); } c += s * g; n += g; } gl_FragColor = vec4(c / n, 1.0); }`;
  const RAYS = HEAD + `uniform vec2 sun; uniform float w, first, asp; void main(){ vec2 d = (sun - u) * w; vec3 c = vec3(0.0); vec2 p = u; float g = 1.0, n = 0.0; for (int i = 0; i < 10; i++) { vec3 s = texture2D(t, p).rgb; if (first > 0.5) { vec2 q = (p - sun) * vec2(asp, 1.0); s *= smoothstep(0.34, 0.02, length(q)); } c += s * g; n += g; g *= 0.93; p += d; } gl_FragColor = vec4(c / n, 1.0); }`;
  const FINAL = HEAD + `uniform sampler2D bloom, streak, rays; uniform float kB, kS, kR, burst, cine, seed, grain, asp, blur, gGam, gCon, gSat; uniform vec3 gLift, gGain; uniform mat4 uInv, uWas;
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec3 roll(vec3 x){ const float a = 0.72; return mix(x, a + (1.0 - a) * (1.0 - exp(-(x - a) / (1.0 - a))), step(a, x)); }
    void main(){ vec2 d = u - 0.5; float r2 = dot(d * vec2(min(asp, 1.8) / 1.4, 1.0), d * vec2(min(asp, 1.8) / 1.4, 1.0)); vec2 o = d * r2 * (0.0035 + 0.0075 * cine + 0.03 * burst);
      vec3 c;
      // Motion blur: where was this bit of the picture a moment ago? Smear along the way there.
      vec2 mv = vec2(0.0); if (blur > 0.0) { vec4 q = uInv * vec4(u * 2.0 - 1.0, 1.0, 1.0), w = uWas * vec4(q.xyz / q.w, 1.0); if (w.w > 0.0) { mv = (u - (w.xy / w.w * 0.5 + 0.5)) * blur; float l = length(mv); mv *= min(1.0, 0.045 / max(l, 1e-5)); } }
      if (dot(mv, mv) > 6e-7) { float j = h(gl_FragCoord.xy + 0.37) - 0.5; vec3 s = vec3(0.0); for (int i = 0; i < 9; i++) { vec2 p = u + mv * ((float(i) + j) / 8.0 - 0.5); vec3 x = max(vec3(texture2D(t, p + o).r, texture2D(t, p).g, texture2D(t, p - o).b), 0.0); s += x * x; } c = s / 9.0; }
      else { c = max(vec3(texture2D(t, u + o).r, texture2D(t, u).g, texture2D(t, u - o).b), 0.0); c *= c; }
      c += texture2D(bloom, u).rgb * kB; if (kS > 0.0) c += texture2D(streak, u).rgb * kS; if (kR > 0.0) c += texture2D(rays, u).rgb * vec3(1.0, 0.82, 0.58) * kR;
      if (burst > 0.001) c = c * (1.0 + 1.6 * burst) + texture2D(bloom, u).rgb * burst * 1.4 + mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.95, 0.86), burst) * burst * burst * 3.0 * exp(-r2 * (30.0 - 24.0 * burst));
      c = sqrt(roll(c));
      float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, 1.07 + 0.05 * cine); vec3 e = c * c * (3.0 - 2.0 * c); c = mix(c, e, 0.12 + 0.16 * cine);
      c += (vec3(-0.006, 0.004, 0.016) * (1.0 - smoothstep(0.0, 0.45, l)) + vec3(0.022, 0.006, -0.020) * smoothstep(0.45, 1.0, l)) * (0.6 + 0.6 * cine);
      c = max(c * gGain + gLift * (1.0 - c), 0.0); c = pow(c, vec3(gGam)); l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, gSat); c = mix(c, c * c * (3.0 - 2.0 * c), gCon);
      c *= 1.0 - smoothstep(0.10, 0.62, r2) * (0.26 + 0.34 * cine);
      float g = h(gl_FragCoord.xy + seed) - 0.5; c += g * (1.0 / 255.0 + grain * (0.35 + 0.65 * (1.0 - l))); gl_FragColor = vec4(c, 1.0); }`;

  SG.Cinema = { GRADES, make(T, renderer) {
    if (!renderer.capabilities.isWebGL2 || !renderer.extensions.get('EXT_color_buffer_float') || !T.WebGLMultisampleRenderTarget) return null;
    const scene = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const quad = new T.Mesh(geo, null); quad.frustumCulled = false; scene.add(quad); const v2 = () => ({ value: new T.Vector2() }), n = v => ({ value: v === undefined ? null : v });
    const mat = (fs, un) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: Object.assign({ t: n(), px: v2() }, un), depthTest: false, depthWrite: false, toneMapped: false });
    const down = mat(DOWN, { first: n(0) }), up = mat(UP, { b: n(), k: n(1) }), str = mat(STREAK, { w: n(1), first: n(0) }), ray = mat(RAYS, { sun: v2(), w: n(0.05), first: n(0), asp: n(1) });
    const fin = mat(FINAL, { bloom: n(), streak: n(), rays: n(), kB: n(0), kS: n(0), kR: n(0), burst: n(0), cine: n(0), seed: n(0), grain: n(0), asp: n(1), blur: n(0), gGam: n(1), gCon: n(0), gSat: n(1), gLift: { value: new T.Vector3() }, gGain: { value: new T.Vector3(1, 1, 1) }, uInv: { value: new T.Matrix4() }, uWas: { value: new T.Matrix4() } });
    const vp = new T.Matrix4(), last = new T.Matrix4(), lastP = new T.Vector3(), lastQ = new T.Quaternion(), m0 = new T.Matrix4(), q0 = new T.Quaternion(), p0 = new T.Vector3(); let had = false, look = '';
    let W = 1, H = 1, lv = 0, low = false, was = null, main = null, D = [], U = [], ex = [], cine = 0, sunK = 0; const v = new T.Vector3();
    const half = (w, h) => { const r = new T.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false }); r.texture.generateMipmaps = false; return r; };
    const pass = (m, src, to) => { m.uniforms.t.value = src.texture; quad.material = m; renderer.setRenderTarget(to); renderer.render(scene, cam); };
    const px = (m, s) => m.uniforms.px.value.set(1 / s.width, 1 / s.height);
    function free() { [main].concat(D, U, ex).forEach(r => r && r.dispose()); main = null; D = []; U = []; ex = []; }
    function build() {
      free(); const L = LEVELS[low ? 4 : lv], pr = Math.min(window.devicePixelRatio || 1, L.pr, Math.sqrt(L.px / (W * H))); renderer.setPixelRatio(Math.max(0.6, pr)); renderer.setSize(W, H, false); if (L.direct) return;
      const s = renderer.getDrawingBufferSize(new T.Vector2()), o = { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, stencilBuffer: true };   // the stencil also gets us a 24-bit depth buffer; plain ones are 16-bit and flicker at planet distances
      main = L.aa ? new T.WebGLMultisampleRenderTarget(s.x, s.y, o) : new T.WebGLRenderTarget(s.x, s.y, o); if (L.aa) main.samples = L.aa; main.texture.encoding = T.sRGBEncoding; main.texture.generateMipmaps = false;
      let w = s.x, h = s.y; for (let i = 0; i < L.mips; i++) { w /= 2; h /= 2; D.push(half(w, h)); if (i < L.mips - 1) U.push(half(w, h)); }
      if (L.fx) { const e = D[2]; ex = [half(e.width, e.height), half(e.width, e.height), half(e.width, e.height), half(e.width, e.height)]; }
    }

    /* The governor: compares real time between frames, not work done, because the graphics card's share can't be measured directly. */
    const gov = { ts: [], last: 0, hold: 0, first: 0, lock: false, good: 0, fail: {} };
    function govern() {
      const now = performance.now(), d = now - gov.last; gov.last = now; if (low || gov.lock || document.hidden || d > 700 || d < 3) return; if (now < gov.hold) return;
      if (!gov.ts.length) gov.from = now; gov.ts.push(d); const c = gov.ts.length; if (c < 12 || (c < 70 && now - gov.from < 1500)) return; const m = gov.ts.sort((a, b) => a - b)[c >> 1]; gov.ts = [];
      // Running well: after a while try the next level up again (a loading hiccup may have caused the drop), but give up on a level that has failed twice.
      if (m <= 21) { if (!gov.good) gov.good = now; if (lv && now - gov.good > 5000 && (gov.fail[lv - 1] || 0) < 2) { lv--; gov.good = 0; gov.first = 0; gov.hold = now + 900; build(); } return; }
      gov.good = 0; gov.fail[lv] = (gov.fail[lv] || 0) + 1;
      if (!gov.first) gov.first = m;
      if (lv < LEVELS.length - 1) { lv = Math.min(LEVELS.length - 1, lv + (m > 45 ? 2 : 1)); gov.hold = now + 900; build(); }
      else { gov.lock = true; if (m > gov.first * 0.92) { lv = 1; build(); } }   // nothing helped, so the graphics weren't what was slow (a browser held to 30 fps, say)
    }
    return {
      get level() { return low ? 4 : lv; }, set level(x) { lv = x; gov.lock = true; build(); }, gov,
      size(w, h) { W = w; H = h; gov.hold = performance.now() + 900; build(); },
      quality(q) { if (q === was) return; was = q; low = q === 'low'; if (!low) { gov.lock = false; gov.first = 0; gov.good = 0; gov.fail = {}; lv = 0; } gov.ts = []; gov.hold = performance.now() + 1500; build(); },
      render(sc, camera, o) {
        govern(); if (!main) { renderer.setRenderTarget(null); renderer.render(sc, camera); return; }
        renderer.setRenderTarget(main); renderer.render(sc, camera); cine += ((o.cine ? 1 : 0) - cine) * Math.min(1, o.dt * 3);
        const F = fin.uniforms; D.forEach((d, i) => { const s = i ? D[i - 1] : main; px(down, s); down.uniforms.first.value = i ? 0 : 1; pass(down, s, d); });
        for (let i = D.length - 2, b = D[D.length - 1]; i >= 0; i--) { px(up, b); up.uniforms.b.value = b.texture; up.uniforms.k.value = 0.86; pass(up, D[i], U[i]); b = U[i]; }
        F.kS.value = F.kR.value = 0;
        // Motion blur follows the camera: the point it is looking at (o.focus away) is put back where the last frame's camera saw it.
        camera.updateMatrixWorld(); camera.matrixWorld.decompose(p0, q0, v); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        const step = p0.distanceTo(lastP), turn = 2 * Math.acos(Math.min(1, Math.abs(q0.dot(lastQ)))), cut = !had || turn > 0.35 || step > Math.max(60, (o.focus || 100) * 0.6); F.blur.value = cut || o.calm || !(o.blur > 0) ? 0 : o.blur * Math.min(1.6, 0.0125 / Math.max(o.dt, 0.004));
        if (F.blur.value) { // unproject to the focus distance, in world space
          const f = Math.max(1, o.focus || 100), e = camera.projectionMatrix.elements; m0.set(1 / e[0], 0, 0, e[8] / e[0], 0, 1 / e[5], 0, e[9] / e[5], 0, 0, 0, -1, 0, 0, 0, 1 / f); F.uInv.value.multiplyMatrices(camera.matrixWorld, m0); F.uWas.value.copy(last); }
        last.copy(vp); lastP.copy(p0); lastQ.copy(q0); had = true;
        const G = GRADES[o.grade] || GRADES.space, gk = o.grade !== look && cut ? 1 : Math.min(1, o.dt * 1.8); look = o.grade; v.set(...G.lift); F.gLift.value.lerp(v, gk); v.set(...G.gain); F.gGain.value.lerp(v, gk); for (const [a, b] of [['gGam', 'gamma'], ['gCon', 'con'], ['gSat', 'sat']]) F[a].value += (G[b] - F[a].value) * gk;
        if (ex.length) {
          const s = D[2]; px(str, s); str.uniforms.first.value = 1; str.uniforms.w.value = 1.6; pass(str, s, ex[0]); str.uniforms.first.value = 0; str.uniforms.w.value = 7; pass(str, ex[0], ex[1]); F.streak.value = ex[1].texture; F.kS.value = 0.16 + 0.5 * cine;
          v.copy(o.sun).applyMatrix4(camera.matrixWorldInverse); const front = v.z < 0; v.copy(o.sun).project(camera); const m = Math.max(Math.abs(v.x), Math.abs(v.y)), want = front ? Math.max(0, Math.min(1, (1.25 - m) / 0.35)) : 0; sunK += (want - sunK) * Math.min(1, o.dt * 5);
          if (sunK > 0.01 && front) { const q = ray.uniforms; q.sun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); q.asp.value = W / H; q.first.value = 1; q.w.value = 0.022; pass(ray, s, ex[2]); q.first.value = 0; q.w.value = 0.075; pass(ray, ex[2], ex[3]); F.rays.value = ex[3].texture; F.kR.value = sunK * (0.5 + 0.7 * cine); }
        }
        F.burst.value = o.burst || 0; F.bloom.value = U[0].texture; F.kB.value = 0.2 + 0.1 * cine; F.cine.value = cine; F.asp.value = W / H; F.grain.value = 0.010 + 0.022 * cine; F.seed.value = o.calm ? 0 : Math.random() * 500; pass(fin, main, null);
      },
    };
  } };
})();
