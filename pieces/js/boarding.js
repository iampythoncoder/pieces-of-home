/* PIECES OF HOME — the boarding scene in the opening: a launch field at dusk, the Hammer already burning in
 * the sky, and a crowd running up the ramp of an Ark ship before it takes off.
 *   f.boarding() -> { at(x, y, z), crowd(t, o), door(k), step(t) }   used by the board and bay shots in opening.js
 * The set sits far away from everything else, inside its own sky. 2 units = 1 metre. The ship's doorway is at
 * x = 40 and faces -x; the ramp runs from x = 0 up to the doorway. Everyone is drawn with one instanced mesh,
 * and the graphics card swings their arms and legs, so a few hundred runners cost next to nothing. */
(function () {
  'use strict';
  const SG = window.SG, kit = SG.FilmKit; if (!kit) return;
  const { F, clamp, lerp, rnd, seg, io } = kit, PI = Math.PI, TAU = PI * 2, BASE = [0, 6500, 0];
  const DOOR = 40, DECK = 12, HALF = 22, TOP = 44;                        // the doorway: x, floor, half width, top

  /* ---------- light: dusk behind you, a warm doorway ahead ---------- */
  const LIGHT = `
    uniform vec3 uB; uniform float uT, uDoor, uIn;
    const vec3 DUSK = vec3(-0.913, 0.10, 0.396);
    vec3 warmC(){ return vec3(1.0, 0.66, 0.34); }
    vec3 haze(vec3 d){ float k = pow(clamp(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(DUSK.x, 0.0, DUSK.z))) * 0.5 + 0.5, 0.0, 1.0), 2.2); return mix(vec3(0.010, 0.017, 0.050), vec3(0.40, 0.115, 0.042), k); }
    vec3 lit(vec3 p, vec3 n, vec3 alb){
      float inside = smoothstep(34.0, 48.0, p.x) * step(11.0, p.y + 0.5);
      vec3 L = vec3(50.0, 27.0, clamp(p.z, -16.0, 16.0)) - p; float d = length(L); L /= d;
      float open = 1.0 - uDoor * 0.85, face = clamp(L.x * 1.2 + 0.1, 0.0, 1.0);
      vec3 c = warmC() * max(0.0, (dot(n, L) + 0.25) / 1.25) * face * 1500.0 / (d * d + 620.0) * open * uIn;
      c += mix(vec3(0.020, 0.012, 0.012), vec3(0.020, 0.032, 0.080), n.y * 0.5 + 0.5) * (1.0 - 0.7 * inside);
      c += vec3(1.0, 0.32, 0.11) * 0.42 * max(0.0, dot(n, DUSK)) * (1.0 - inside * uDoor);
      c += inside * uIn * warmC() * (0.12 + 0.24 * max(0.0, n.y) + 0.10 * max(0.0, -n.x));
      return alb * c;
    }
    // Highlights (GGX) from the two big lights, for metal and wet things.
    float ggx(vec3 n, vec3 v, vec3 l, float r){ vec3 h = normalize(v + l); float a = r * r, nh = max(0.0, dot(n, h)), nl = max(0.0, dot(n, l)), k = nh * nh * (a * a - 1.0) + 1.0; return a * a / (3.14 * k * k) * nl * (0.05 + 0.95 * pow(1.0 - max(0.0, dot(v, h)), 5.0) + 0.25); }
    vec3 shine(vec3 p, vec3 n, vec3 v, float r){ vec3 L = vec3(36.0, 27.0, clamp(p.z, -20.0, 20.0)) - p; float d = length(L); return vec3(1.0, 0.36, 0.13) * 0.55 * ggx(n, v, DUSK, r) + warmC() * ggx(n, v, L / d, r) * 260.0 / (d * d + 300.0) * uIn + haze(reflect(-v, n)) * 0.10 * (1.0 - r); }
    vec3 done(vec3 c, vec3 p, vec3 cam){ vec3 d = p - cam; float l = length(d); c = mix(c, haze(d) * 0.9, 1.0 - exp(-l * 0.0010)); return sqrt(1.0 - exp(-c * 1.35)); }`;

  /* ---------- one person, built standing, facing +x. Joints are data on every vertex ---------- */
  const SKIN = 0, HAIR = 1, COAT = 2, LEGS = 3, SHOE = 4, PACK = 5, LONG = 6, EYE = 7, WAND = 8;
  function personGeometry(T) {
    const pos = [], nor = [], piv = [], ja = [], jb = [];
    const add = (g, o) => {
      const m = new T.Matrix4().compose(new T.Vector3(...o.p), new T.Quaternion().setFromEuler(new T.Euler(...(o.r || [0, 0, 0]))), new T.Vector3(...(o.s || [1, 1, 1]))), x = g.index ? g.toNonIndexed() : g; x.applyMatrix4(m);
      const P = x.attributes.position, N = x.attributes.normal, j = o.j || {}, v = j.v || [0, 0, 0, 0], a = j.a || [0, 0, 0, 0], b = j.b || [0, 0];
      for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); piv.push(...v); ja.push(...a); jb.push(b[0], b[1], o.t, j.limb || 0); }
      x.dispose(); g.dispose();
    };
    const cyl = (r0, r1, h, n) => new T.CylinderGeometry(r1, r0, h, n || 7, 1), ball = (r, a, b) => new T.SphereGeometry(r, a || 8, b || 6);
    add(new T.LatheGeometry([[0.01, 1.62], [0.33, 1.64], [0.35, 1.86], [0.30, 2.2], [0.36, 2.58], [0.33, 2.80], [0.16, 2.93], [0.12, 3.0], [0.01, 3.02]].map(q => new T.Vector2(...q)), 11), { p: [0, 0, 0], s: [0.74, 1, 1.14], t: COAT });
    add(cyl(0.11, 0.11, 0.24), { p: [0.02, 3.0, 0], t: SKIN }); add(ball(0.255, 11, 9), { p: [0.05, 3.24, 0], s: [1, 1.14, 0.9], t: SKIN });
    add(new T.SphereGeometry(0.285, 11, 6, 0, TAU, 0, 1.75), { p: [0.005, 3.27, 0], r: [0, 0, 0.42], s: [1, 1.08, 0.96], t: HAIR });
    add(ball(0.2, 9, 8), { p: [-0.17, 3.0, 0], s: [0.7, 1.7, 1.05], t: LONG }); for (const z of [-0.09, 0.09]) add(ball(0.034, 6, 5), { p: [0.272, 3.28, z], t: EYE });
    add(new T.BoxGeometry(0.34, 0.78, 0.56), { p: [-0.40, 2.36, 0], t: PACK }); add(new T.BoxGeometry(0.16, 0.34, 0.42), { p: [-0.60, 2.18, 0], t: PACK });
    // Legs and arms: the first joint swings with the stride, the second only bends as the limb comes forward.
    for (const s of [1, -1]) {
      const ph = s > 0 ? 0 : PI, z = 0.17 * s, leg = { v: [0, 1.80, 0, 1.0], a: [0.86, ph, 0.12, -1.55], b: [ph + 0.35, -0.22], limb: 1 };
      add(cyl(0.135, 0.19, 0.88), { p: [0, 1.39, z], t: LEGS, j: Object.assign({}, leg, { limb: 1.5 }) }); add(ball(0.135, 8, 6), { p: [0, 1.0, z], t: LEGS, j: leg }); add(cyl(0.085, 0.13, 0.84), { p: [0, 0.58, z], t: LEGS, j: leg });
      add(ball(0.14, 9, 7), { p: [0.10, 0.10, z], s: [1.75, 0.72, 0.86], t: SHOE, j: leg });
      const za = 0.44 * s, arm = { v: [0, 2.74, 0, 2.16], a: [-0.80, ph, 0.05, 0.35], b: [ph, 1.45], limb: s > 0 ? 2 : 3 };
      add(ball(0.135, 9, 7), { p: [0, 2.73, za * 0.97], t: COAT, j: Object.assign({}, arm, { limb: arm.limb + 0.5 }) }); add(cyl(0.105, 0.132, 0.6), { p: [0, 2.44, za], t: COAT, j: Object.assign({}, arm, { limb: arm.limb + 0.5 }) });
      add(ball(0.102, 8, 6), { p: [0, 2.16, za], t: COAT, j: arm }); add(cyl(0.08, 0.103, 0.5), { p: [0, 1.91, za], t: COAT, j: arm }); add(ball(0.095, 8, 6), { p: [0, 1.62, za], t: SKIN, j: arm });
      if (s < 0) add(cyl(0.05, 0.05, 0.75, 7), { p: [0, 1.24, za], t: WAND, j: arm });
    }
    const g = new T.InstancedBufferGeometry(), A = (n, a, k) => g.setAttribute(n, new T.BufferAttribute(new Float32Array(a), k));
    A('position', pos, 3); A('normal', nor, 3); A('jv', piv, 4); A('ja', ja, 4); A('jb', jb, 4); return g;
  }
  const PERSON = `
    attribute vec4 jv, ja, jb, iP, iA; attribute vec3 iSkin, iHair, iCoat, iLegs; uniform float uT;
    vec2 rot(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
    // iP: where (and which way). iA: stride phase, stride size (0 stands still), height, flags (1 pack, 2 long hair, 4 riding on shoulders, 8 waving a light)
    vec3 pose(out vec3 n){
      vec3 p = position; n = normal; float amp = iA.y, fl = iA.w, pack = mod(fl, 2.0), lng = mod(floor(fl / 2.0), 2.0), sit = mod(floor(fl / 4.0), 2.0), wav = mod(floor(fl / 8.0), 2.0), limb = floor(jb.w), up = fract(jb.w) * 2.0;
      if ((jb.z == 5.0 && pack < 0.5) || (jb.z == 6.0 && lng < 0.5) || (jb.z == 8.0 && wav < 0.5)) p = vec3(0.0, 2.4, 0.0);
      float a1 = ja.z * amp + ja.x * amp * sin(iA.x + ja.y), a2 = jb.y * (0.12 + 0.88 * amp) + ja.w * amp * max(0.0, cos(iA.x + jb.x));
      if (limb == 1.0 && sit > 0.5) { a1 = 1.35; a2 = -1.5; } if (limb > 1.0 && sit > 0.5) { a1 = limb > 2.0 ? 2.75 + 0.25 * sin(uT * 7.0) : 1.0; a2 = limb > 2.0 ? 0.25 : 0.7; }
      if (limb == 3.0 && wav > 0.5) { a1 = 2.35 + 0.5 * sin(uT * 5.0 + iP.x); a2 = 0.45; }
      if (limb > 0.5) { if (up < 0.5) { p.xy = jv.zw + rot(p.xy - jv.zw, a2); n.xy = rot(n.xy, a2); } p.xy = jv.xy + rot(p.xy - jv.xy, a1); n.xy = rot(n.xy, a1); }
      p.xy = rot(p.xy, -0.15 * amp); n.xy = rot(n.xy, -0.15 * amp); p.y += amp * 0.20 * abs(cos(iA.x)) - amp * 0.1; p *= iA.z;
      p.xz = rot(p.xz, iP.w); n.xz = rot(n.xz, iP.w); return p + iP.xyz; }`;

  function crowdMesh(T, f, U, n) {
    const g = personGeometry(T), I = (k, s) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * s), s); g.setAttribute(k, a); return a; }, P = I('iP', 4), A = I('iA', 4), sk = I('iSkin', 3), ha = I('iHair', 3), co = I('iCoat', 3), le = I('iLegs', 3); P.setUsage(T.DynamicDrawUsage); A.setUsage(T.DynamicDrawUsage);
    const pick = l => l[Math.floor(Math.random() * l.length)], c = new T.Color(), put = (a, i, hex, j) => { c.setHex(hex).convertSRGBToLinear(); const k = 1 + rnd(-j, j); a.setXYZ(i, c.r * k, c.g * k, c.b * k); };
    const SK = [0xf0c8a4, 0xe0ac82, 0xc68a5c, 0x9a6440, 0x74482c, 0x54321f], HA = [0x14100e, 0x2a1a10, 0x4a2e1a, 0x8a5a2c, 0xb8b0a8, 0x6a2c16], CO = [0xc8452e, 0x2f6ea8, 0xe0a030, 0x3c7a58, 0x7a4a8a, 0xd8d2c4, 0x39424e, 0xb85a80, 0x50606e, 0x8a5a34, 0x2a8a96, 0xe06a2a], LE = [0x26303e, 0x3a3a40, 0x5a4a3a, 0x1c2430, 0x4a5560, 0x6a5a48], who = [];
    // Families run together: a grown-up, sometimes with a child beside them or up on their shoulders.
    let lead = null;
    for (let i = 0; i < n; i++) {
      put(sk, i, pick(SK), 0.08); put(ha, i, pick(HA), 0.15); put(co, i, pick(CO), 0.2); put(le, i, pick(LE), 0.2);
      const kid = lead && Math.random() < 0.55, r = kid && !lead.rider && Math.random() < 0.35;
      const w = kid ? { with: lead, dx: r ? 0 : rnd(-0.8, 0.8), dz: r ? 0 : (Math.random() < 0.5 ? 1 : -1) * rnd(1.3, 1.7), h: r ? 0.52 : rnd(0.56, 0.74), ride: r } : { s: rnd(0, 1), z: rnd(-1, 1), v: rnd(11.5, 15.5), h: rnd(0.92, 1.08), dx: 0, dz: 0 };
      if (r) lead.rider = true; w.ph = rnd(0, TAU); w.fl = r ? 4 + (Math.random() < 0.5 ? 2 : 0) : (Math.random() < (kid ? 0.5 : 0.62) ? 1 : 0) + (Math.random() < 0.42 ? 2 : 0); who.push(w); lead = kid ? null : w;
    }
    const mat = f.own(new T.ShaderMaterial({ uniforms: U, vertexShader: PERSON + `varying vec3 vP; varying vec3 vN; varying vec3 vC; varying float vE; void main(){ vec3 n, p = pose(n); vP = p; vN = n; float t = jb.z; vE = t == 8.0 ? 1.0 : t == 7.0 ? 0.4 : 0.0; vC = t == 0.0 ? iSkin : t == 1.0 || t == 6.0 ? iHair : t == 2.0 ? iCoat : t == 3.0 ? iLegs : t == 5.0 ? iLegs * 0.5 + iCoat.zxy * 0.5 : t == 4.0 ? vec3(0.06) : vec3(0.02); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: LIGHT + `varying vec3 vP; varying vec3 vN; varying vec3 vC; varying float vE; void main(){ if (vE > 0.5) { gl_FragColor = vec4(1.9, 0.8, 0.25, 1.0); return; } vec3 n = normalize(vN), cam = cameraPosition - uB, v = normalize(cam - vP); vec3 c = lit(vP, n, vC); float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0) * step(vE, 0.2); c += rim * (smoothstep(-0.2, 0.7, dot(n, DUSK)) * vec3(1.0, 0.34, 0.10) * max(0.0, dot(DUSK, -v)) * 0.85 + warmC() * max(0.0, -v.x) * 0.5 * uIn * smoothstep(140.0, 20.0, 40.0 - vP.x)); gl_FragColor = vec4(done(c, vP, cam), 1.0); }` }));
    // Their shadows, thrown across the tarmac by the light of the doorway. The stencil stops overlaps from doubling up.
    const sh = f.own(new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, stencilWrite: true, stencilFunc: T.EqualStencilFunc, stencilRef: 0, stencilZPass: T.IncrementStencilOp,
      vertexShader: PERSON + `varying float vK; void main(){ vec3 n, p = pose(n), L = vec3(58.0, 40.0, iP.z * 0.25); float h = min(p.y - iP.y, 34.0); vec3 s = L + (p - L) * (L.y - iP.y) / (L.y - iP.y - h); s.y = iP.y + 0.05; vK = smoothstep(4.0, -6.0, iP.x) * smoothstep(-230.0, -90.0, iP.x); gl_Position = projectionMatrix * modelViewMatrix * vec4(s, 1.0); }`,
      fragmentShader: 'uniform float uDoor; varying float vK; void main(){ if (vK < 0.01) discard; gl_FragColor = vec4(0.012, 0.012, 0.022, 0.62 * vK * (1.0 - uDoor)); }' }));
    const m = new T.Mesh(g, mat), s = new T.Mesh(g, sh); m.frustumCulled = s.frustumCulled = false; s.renderOrder = 1; f.put(m); f.put(s);
    const ground = x => x < 0 ? 0 : x > DOOR ? DECK : x / DOOR * DECK;
    /* o: { from, to: the stretch they fill (they loop round it), gone: false; last: seconds until the last one is in; cam: [x, z] to keep clear; n } */
    m.go = (t, o) => {
      const len = o.to - o.from; let k = 0; const N = Math.min(n, o.n || n);
      for (let i = 0; i < N; i++) {
        const w = who[i], L = w.with || w; let x, v = L.v * (o.speed || 1);
        if (o.last) x = DOOR + 4 - v * (o.last * Math.pow(L.s, 0.8) * 1.0 - t) * 1.0; else x = o.from + ((L.s * len + v * t) % len);
        x += w.dx || 0; const wide = 1 + 1.9 * io(clamp((-x - 4) / 150, 0, 1)); let z = L.z * 16 * wide + (w.dz || 0);
        if (o.cam) { const dx = x - o.cam[0], dz = z - o.cam[1], near = Math.max(0, 1 - Math.abs(dx) / 13); if (near && Math.abs(dz) < 3.4) z += (dz < 0 ? -1 : 1) * (3.4 - Math.abs(dz)) * io(near); }
        P.setXYZW(k, x, ground(x) + (w.ride ? 2.05 * L.h : 0) - (w.ride ? 0.2 : 0), z, 0); A.setXYZW(k, (w.with && w.ride ? L.ph : w.ph) + t * v * (w.with && !w.ride ? 0.98 : 0.72), w.ride ? 0 : 1, x > 104 ? 0 : w.h, w.fl); k++;
      }
      // Ground crew, waving everyone in with lit wands.
      for (const c of o.crew || []) { if (k >= n) break; P.setXYZW(k, c[0], ground(c[0]), c[1], c[2] || 0); A.setXYZW(k, 0, 0, 1.04, 8); co.setXYZ(k, 0.85, 0.42, 0.04); k++; }
      g.instanceCount = k; for (const a of [P, A, co]) a.needsUpdate = true;
    };
    m.who = who; return m;
  }

  /* ---------- the ship ---------- */
  function shipParts(T, PR) {
    const B = () => new PR.Bucket(), M = PR.M, hull = B(), dark = B(), warm = B(), blue = B(), red = B(), box = (w, h, d) => new T.BoxGeometry(w, h, d);
    const slab = (pts, hole, depth, x, bev) => { const s = new T.Shape(pts.map(p => new T.Vector2(...p))); if (hole) s.holes.push(new T.Path(hole.map(p => new T.Vector2(...p)))); return [new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bev || 2, bevelSize: bev || 2, bevelSegments: 2, curveSegments: 4 }), M([x, 0, 0], [0, PI / 2, 0])]; };
    const door = [[-HALF, DECK], [-HALF, TOP - 6], [-HALF + 6, TOP], [HALF - 6, TOP], [HALF, TOP - 6], [HALF, DECK]];
    hull.add(...slab([[-46, 6], [-64, 26], [-64, 58], [-44, 88], [44, 88], [64, 58], [64, 26], [46, 6]], door.map(p => [p[0] * 1.09, p[1] < 13 ? 9 : p[1] + 2]), 108, 44));
    hull.add(...slab([[-34, 86], [-40, 104], [-26, 122], [26, 122], [40, 104], [34, 86]], null, 74, 66)); hull.add(...slab([[-15, 120], [-18, 134], [-10, 142], [10, 142], [18, 134], [15, 120]], null, 34, 84, 1.5));
    dark.add(...slab([[-30, 7], [-32, 40], [-23, 52], [23, 52], [32, 40], [30, 7]], door, 5, 38, 1)); dark.add(box(2, 40, 50), M([112, 30, 0])); hull.add(box(72, 1.2, 46), M([75, DECK - 0.6, 0]));
    // The hold: ribs, ceiling lights, stacked crates along the walls.
    for (let i = 0; i < 6; i++) { const x = 50 + i * 11; for (const s of [1, -1]) dark.add(box(2, 33, 2.4), M([x, 27, s * 22])); dark.add(box(2, 2, 46), M([x, 44, 0])); warm.add(box(5.6, 0.4, 2.2), M([x + 5.5, 45, 9])); warm.add(box(5.6, 0.4, 2.2), M([x + 5.5, 45, -9])); }
    warm.add(box(0.6, 14, 15), M([110.4, 20, 0])); for (const [x, z, s] of [[88, 18, 6], [94, 18, 5], [88, -18, 6], [97, -17, 7], [70, 19, 4], [62, -19, 4]]) dark.add(box(s, s, s), M([x, DECK + s / 2, z], [0, x, 0]));
    // Ramp, rails and struts.
    const a = Math.atan2(DECK, DOOR), l = Math.hypot(DECK, DOOR); hull.add(box(l + 2, 1.2, 40), M([DOOR / 2, DECK / 2 - 0.6, 0], [0, 0, a])); for (const s of [1, -1]) { dark.add(box(l, 1.6, 1.2), M([DOOR / 2, DECK / 2 + 0.7, s * 20], [0, 0, a])); warm.add(box(l - 2, 0.3, 0.5), M([DOOR / 2, DECK / 2 + 1.7, s * 20], [0, 0, a])); }
    for (let i = 1; i < 12; i++) dark.add(box(0.5, 0.25, 38), M([i / 12 * DOOR, i / 12 * DECK + 0.05, 0], [0, 0, a]));
    // Engines, legs, lights.
    for (const x of [66, 132]) for (const s of [1, -1]) {
      hull.add(PR.lathe([[10, 14], [15, 20], [17, 40], [15, 66], [9, 78], [0.1, 82]], 22), M([x, 0, s * 84])); dark.add(PR.lathe([[12, 6], [9.4, 15], [10.5, 20]], 22), M([x, 0, s * 84])); blue.add(PR.cyl(9.4, 9.4, 0.6, 22), M([x, 8, s * 84])); dark.add(box(12, 10, 22), M([x, 44, s * 66])); red.add(new T.SphereGeometry(0.9, 8, 6), M([x, 83, s * 84]));
      dark.add(box(5, 26, 5), M([x - 6, 10, s * 50], [s * 0.22, 0, 0])); dark.add(box(13, 1.6, 13), M([x - 6, 0.8, s * 54]));
    }
    for (let r = 0; r < 3; r++) for (let i = 0; i < 26; i++) if ((i * 7 + r * 5) % 9 > 1) for (const s of [1, -1]) warm.add(box(1.9, 1.2, 0.5), M([50 + i * 3.7, 40 + r * 6, s * 66.1]));
    for (let i = 0; i < 17; i++) if (i % 5 !== 3) warm.add(box(0.5, 1.5, 2.6), M([63.8, 104, -29 + i * 3.6])); for (let i = 0; i < 5; i++) warm.add(box(0.5, 2, 3), M([82.4, 130, -9 + i * 4.5])); for (const s of [1, -1]) { warm.add(box(0.5, 34, 0.9), M([36.8, 28, s * 25.4])); blue.add(box(0.5, 0.7, 34), M([41.7, 74, s * 26])); } warm.add(box(0.5, 0.9, 40), M([36.8, 48, 0]));
    return { hull, dark, warm, blue, red };
  }

  const SKY = LIGHT + `
    varying vec3 vD; float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
    float fb(vec2 p){ return n2(p) * 0.5 + n2(p * 2.1 + 7.0) * 0.27 + n2(p * 4.3 + 3.0) * 0.15 + n2(p * 8.7) * 0.08; }
    void main(){ vec3 d = normalize(vD); float e = max(d.y, 0.0), toD = dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(DUSK.x, 0.0, DUSK.z))) * 0.5 + 0.5;
      vec3 c = mix(haze(d), vec3(0.006, 0.012, 0.045), smoothstep(0.0, 0.50, e)); c += vec3(0.50, 0.11, 0.05) * pow(toD, 3.0) * exp(-e * 7.0) * 0.5;
      float st = h2(floor(d.xz / (d.y + 0.35) * 190.0)); c += step(0.9965, st) * smoothstep(0.12, 0.5, e) * (0.5 + 0.5 * sin(uT * 3.0 + st * 900.0)) * 0.7;
      // The Hammer: a second, smaller sun that shouldn't be there, dragging a tail.
      vec3 H = normalize(vec3(-0.93, 0.27, -0.12)), hx = normalize(cross(H, vec3(0.25, 1.0, 0.1))), hy = cross(hx, H); vec2 q = vec2(dot(d, hx), dot(d, hy)); float f = step(0.0, dot(d, H)), r = length(q), tl = q.x * 0.72 + q.y * 0.69, tw = abs(q.y * 0.72 - q.x * 0.69);
      vec2 cu = d.xz / (e + 0.16) * 0.9 + vec2(uT * 0.006, 0.0); float cl = smoothstep(0.46, 0.80, fb(cu)) * smoothstep(0.02, 0.16, e); vec3 cc = haze(d) * 0.55 + vec3(1.0, 0.30, 0.08) * f * exp(-r * 4.2) * 0.75; c = mix(c, cc, cl * 0.8);
      c += f * (vec3(1.0, 0.42, 0.13) * exp(-r * 10.0) * 0.7 + vec3(1.0, 0.8, 0.5) * exp(-r * 46.0) * 5.0 + vec3(1.0, 0.42, 0.12) * step(0.0, tl) * exp(-tw * (60.0 - 70.0 * min(tl, 0.6))) * exp(-tl * 3.4) * 1.3);
      // A city along the horizon, its windows still lit.
      float az = atan(d.z, d.x); for (int i = 0; i < 2; i++) { float N = i == 0 ? 210.0 : 120.0, k = floor(az * N / 6.2832), w = fract(az * N / 6.2832), hh = (0.012 + 0.075 * pow(h2(vec2(k, float(i) * 9.0 + 1.0)), 3.0)) * smoothstep(0.25, 0.75, toD) * (i == 0 ? 1.25 : 0.8); if (d.y < hh && w < 0.88) { vec3 b = haze(d) * (i == 0 ? 0.42 : 0.22); vec2 g = vec2(w * 7.0, d.y * 420.0), id = floor(g); float on = step(0.60, h2(id + k * 13.0)) * step(0.25, fract(g.x)) * step(0.3, fract(g.y)); c = b + on * vec3(1.0, 0.58, 0.24) * 0.42; } }
      if (d.y < 0.0) c = haze(d) * 0.35; c = 1.0 - exp(-c * 1.35); gl_FragColor = vec4(sqrt(c) + f * exp(-r * 60.0) * 0.9, 1.0); }`;

  const GROUND = LIGHT + `varying vec3 vP; float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
    float line(float x, float w){ float a = fwidth(x) + 0.001; return 1.0 - smoothstep(w, w + a, abs(x)); }
    void main(){ vec3 cam = cameraPosition - uB, v = normalize(vP - cam); vec2 p = vP.xz; float g = n2(p * 0.55) * 0.5 + n2(p * 2.7) * 0.3 + n2(p * 9.0) * 0.2, wet = smoothstep(0.42, 0.66, n2(p * 0.045 + 3.0) * 0.6 + n2(p * 0.17) * 0.4);
      vec3 alb = vec3(0.085, 0.088, 0.098) * (0.6 + 0.8 * g); vec2 j = abs(fract(p / 34.0) - 0.5) * 34.0; alb *= 1.0 - 0.5 * max(line(17.0 - j.x, 0.16), line(17.0 - j.y, 0.16));
      float paint = 0.0; for (int i = -1; i <= 1; i += 2) { float z = float(i) * (21.0 + 26.0 * smoothstep(0.0, 170.0, -p.x)); paint = max(paint, line(p.y - z, 0.5) * step(p.x, 0.0)); } paint = max(paint, step(-9.0, p.x) * step(p.x, -1.0) * step(abs(p.y), 20.0) * step(0.5, fract((p.x + p.y) * 0.11))); alb = mix(alb, vec3(0.62, 0.46, 0.10), paint * (0.55 + 0.4 * g));
      vec3 n = normalize(vec3((n2(p * 3.1) - 0.5) * 0.10 * (1.2 - wet), 1.0, (n2(p * 3.1 + 9.0) - 0.5) * 0.10 * (1.2 - wet))), c = lit(vP, n, alb);
      // Guide lights that run towards the ramp.
      for (int i = -1; i <= 1; i += 2) { float z = float(i) * (23.5 + 26.0 * smoothstep(0.0, 170.0, -p.x)), k = floor(p.x / 9.0); vec2 q = vec2(p.x - (k + 0.5) * 9.0, p.y - z); float on = 0.25 + 1.75 * pow(max(0.0, sin(k * 0.7 - uT * 7.0)), 6.0); c += step(p.x, 0.0) * vec3(1.0, 0.62, 0.22) * on * (exp(-dot(q, q) * 5.0) * 2.4 + exp(-length(q) * 0.8) * 0.16); }
      // Wet tarmac: the doorway and the burning sky, upside down.
      vec3 r = reflect(v, n); float fr = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(-v, n)), 4.0), gl = mix(0.22, 0.95, wet) * fr; float t = (40.0 - vP.x) / max(r.x, 1e-3); vec3 q = vP + r * t; float sf = 1.5 + t * 0.035; float hit = step(0.0, r.x) * step(vP.x, 40.0) * smoothstep(22.0 + sf, 22.0 - sf, abs(q.z)) * smoothstep(12.0 - sf, 12.0 + sf, q.y) * smoothstep(44.0 + sf, 44.0 - sf, q.y);
      c += gl * (haze(r) * 0.9 * (1.0 - smoothstep(0.0, 0.1, r.x) * smoothstep(100.0, 70.0, q.y) * smoothstep(120.0, 60.0, abs(q.z))) + hit * vec3(1.9, 1.15, 0.52) * (1.0 - uDoor));
      gl_FragColor = vec4(done(c, vP, cam), 1.0); }`;

  F.boarding = function () {
    const T = kit.K.T, K = kit.K, PR = kit.PR, f = this, was = f.into, set = new T.Group(); set.position.set(...BASE); (was || f.root).add(set); f.into = set;
    const U = { uB: { value: new T.Vector3(...BASE) }, uT: { value: 0 }, uDoor: { value: 0 }, uIn: { value: 1 }, uMap: { value: PR.panelTex } };
    const VS = 'varying vec3 vS; varying vec3 vP; varying vec3 vN; uniform vec3 uB; void main(){ vS = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz - uB; gl_Position = projectionMatrix * viewMatrix * w; }';
    const paint = (hex, map) => f.own(new T.ShaderMaterial({ side: T.DoubleSide, uniforms: Object.assign({ alb: { value: new T.Color(hex) } }, U), vertexShader: VS, fragmentShader: LIGHT + `uniform vec3 alb; uniform sampler2D uMap; varying vec3 vS; varying vec3 vP; varying vec3 vN; void main(){ vec3 n = normalize(vN); vec3 cam = cameraPosition - uB; if (dot(n, cam - vP) < 0.0) n = -n; vec3 a = abs(n); vec2 q = a.x > a.y && a.x > a.z ? vS.zy : a.y > a.z ? vS.xz : vS.xy; float m = ${map ? 'texture2D(uMap, q * 0.0165).r; float hh = m; m = m * m * 1.35' : '1.0, hh = 1.0'}; vec3 v = normalize(cam - vP); ${map ? 'vec3 g = vec3(texture2D(uMap, q * 0.0165 + vec2(0.003, 0.0)).r - hh, texture2D(uMap, q * 0.0165 + vec2(0.0, 0.003)).r - hh, 0.0) * 1.1; n = normalize(n - (a.x > a.y && a.x > a.z ? g.zyx : a.y > a.z ? g.xzy : g.xyz));' : ''} vec3 c = lit(vS, n, alb * m); float ro = ${map ? 'mix(0.62, 0.30, smoothstep(0.70, 0.86, hh))' : '0.55'}; c += shine(vS, n, v, ro); float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0); c += rim * 0.10 * haze(-v); gl_FragColor = vec4(done(c, vP, cam), 1.0); }` }));
    const lamp = (r, g, b) => f.own(new T.MeshBasicMaterial({ color: new T.Color(r, g, b), toneMapped: false })), parts = shipParts(T, PR), mats = { hull: paint(0x9aa2ae, true), dark: paint(0x34383f), warm: lamp(1.7, 1.15, 0.62), blue: lamp(0.55, 1.15, 1.9), red: lamp(1.9, 0.25, 0.15) }, ship = new T.Group();
    for (const k in parts) ship.add(parts[k].mesh(mats[k])); set.add(ship);
    // Other Arks, all along the field, doors open.
    for (const [x, z, y] of [[70, 235, 0], [70, -235, 0], [150, 470, 0], [150, -470, 0], [330, 150, 0], [360, -330, 0]]) { const c = ship.clone(); c.position.set(x, y, z); set.add(c); f.glow(0xffb060, 150, x + 24, 26, z, 0.42); }
    const sign = f.sign('ARK 07', 62, '#dfe6ee', null, 92); sign.position.set(41.2, 65, 0); sign.rotation.y = -PI / 2; sign.material.transparent = true; sign.material.opacity = 0.72; set.add(sign);
    const sky = new T.Mesh(new T.SphereGeometry(3000, 48, 32), f.own(new T.ShaderMaterial({ side: T.BackSide, uniforms: U, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SKY }))); set.add(sky);
    const ground = new T.Mesh(new T.PlaneGeometry(5600, 5600, 1, 1).rotateX(-PI / 2), f.own(new T.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: GROUND }))); set.add(ground);
    // Bags and boxes nobody had room for, and floodlights on masts.
    const junk = new PR.Bucket(), mast = new PR.Bucket(), lamps = new PR.Bucket(), M = PR.M; for (let i = 0; i < 30; i++) { const x = rnd(-170, -6), s = rnd(0.7, 1.9), z = (Math.random() < 0.5 ? 1 : -1) * rnd(19, 27) * (1 + 1.5 * clamp(-x / 150, 0, 1)); junk.add(new T.BoxGeometry(s * 1.5, s, s * 0.7), M([x, s / 2, z], [0, rnd(0, 3), i % 5 ? 0 : 1.57])); }
    f.cones = []; for (const [x, z] of [[-34, 62], [-34, -62], [-150, 104], [-150, -104]]) { mast.add(PR.cyl(1.1, 0.6, 62, 8), M([x, 31, z])); mast.add(new T.BoxGeometry(2.4, 5, 12), M([x, 62, z])); for (let i = 0; i < 4; i++) lamps.add(new T.BoxGeometry(0.6, 3.4, 2.2), M([x + 1.6, 62, z - 4.4 + i * 2.9])); f.glow(0xdfe9ff, 46, x + 3, 62, z, 0.55); const g = new T.CylinderGeometry(1.5, 22, 70, 20, 1, true).translate(0, -35, 0), c = new T.Mesh(g, f.fadeCone(0xaec4ff, 0.085)); c.position.set(x + 2, 62, z); c.rotation.set((z > 0 ? 1 : -1) * 0.62, 0, 0.35); set.add(c); }
    set.add(junk.mesh(paint(0x6a5038))); set.add(mast.mesh(mats.dark)); set.add(lamps.mesh(lamp(1.5, 1.6, 1.8)));
    const glow = f.glow(0xffb468, 120, 34, 27, 0, 0.30), eng = []; for (const x of [66, 132]) for (const s of [1, -1]) eng.push(f.glow(0x5aa8ff, 60, x, 7, s * 84, 0.5));
    // Three ships already away, climbing on their own light.
    const up = [[-420, -640, 1.3], [620, 420, 0], [760, -520, 2.1]].map(([x, z, d]) => ({ x, z, d, b: f.beam(0xff9440, 9, 0xfff0d0), g: f.glow(0xffd9a0, 120, x, 0, z, 0.9) }));
    const door = new PR.Bucket(), edge = new PR.Bucket(); door.add(new T.BoxGeometry(2.4, 34, 47)); for (let i = 0; i < 4; i++) door.add(new T.BoxGeometry(3.4, 1.6, 47), M([0, -12 + i * 8, 0])); edge.add(new T.BoxGeometry(0.3, 0.5, 43), M([1.4, -15.6, 0])); const gate = new T.Group(); gate.add(door.mesh(mats.hull)); gate.add(edge.mesh(lamp(1.15, 0.46, 0.10))); set.add(gate);
    const people = crowdMesh(T, f, U, f.reduce ? 240 : 440); f.into = was;
    return {
      at: (x, y, z) => [BASE[0] + x, BASE[1] + y, BASE[2] + z], crowd: people.go, who: people.who,
      door(k, lamps2) { set.visible = true; gate.position.set(43.5, lerp(63, DECK + 17.4, k), 0); gate.visible = k > 0.001; U.uDoor.value = k; U.uIn.value = lamps2 === undefined ? 1 : lamps2; glow.material.opacity = 0.30 * (1 - k); },
      step(t) { U.uT.value = t; const p = 0.45 + 0.12 * Math.sin(t * 13) + 0.1 * Math.sin(t * 31); eng.forEach(e => { e.material.opacity = p; }); up.forEach(s => { const k = Math.pow(Math.max(0, t + s.d), 1.8) * 26, y = 90 + k; s.g.position.y = y; s.b.aim([s.x, Math.max(0, y - 240), s.z], [s.x, y, s.z], 0.55); }); },
      steam(n) { for (let i = 0; i < n; i++) { const s = Math.random() < 0.5 ? 1 : -1; f.emit(BASE[0] + 62 + rnd(-8, 8), BASE[1] + 3, BASE[2] + s * 80 + rnd(-8, 8), rnd(-26, -4), rnd(0.5, 5), -s * rnd(2, 14), rnd(1.6, 3), rnd(12, 26), [0.30, 0.34, 0.44], 0.4); } },
    };
  };
})();
