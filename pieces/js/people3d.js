/* PIECES OF HOME — 3D talking characters.
 * Every character is sculpted in code (no model files). The head is one
 * continuous surface: a distance field (skull, jaw, cheeks, brow, nose, lids)
 * wrapped with a fine grid that is cut along the mouth, so lips really part.
 * Eyelids are opened per pixel, hair is built from combed locks, and each
 * outfit is painted and stitched to fit the job. They're lit like a film
 * close-up and drawn by their own small renderer, so the portrait can sit in
 * the dialogue box or stand big in a cutscene. */
(function () {
  'use strict';
  const SG = window.SG = window.SG || {};
  const H = { ready: false };
  const PI = Math.PI, TAU = PI * 2, RAD = PI / 180;
  let T, renderer, scene, camera, canvas, rim, holder = null, cur = null;
  const built = {};
  const st = { talk: 0, wide: 0, oo: 0, speaking: false, word: 0, blink: 0, nextBlink: 2, look: { x: 0, y: 0 }, lookT: { x: 0, y: 0 }, nextLook: 1, t: 0, level: null, feel: 'calm', pose: null };

  /* face: proportions (1 = average). mood: resting smile. lash: eyelash weight. */
  const LOOKS = {
    oduya: { skin: 0x7a4a30, hair: 0xcfcac2, eyes: 0x4a2c16, trim: 0xffd166, style: 'sleekbun', outfit: 'officer', top: 0x24304f, age: 0.75, lash: 0.8, mood: 0.12, face: { jaw: 0.96, nose: 1.05, noseW: 1.2, lips: 1.3, cheek: 1.15 }, earrings: 0xffd166 },
    reyes: { skin: 0xc98f63, hair: 0x35211a, eyes: 0x6a4424, trim: 0x7dffb2, style: 'long', outfit: 'field', top: 0x2b6a50, lash: 1, mood: 0.35, glasses: 0x2a2018, face: { jaw: 0.9, chin: 0.92, nose: 0.92, lips: 1.12 } },
    pip: { skin: 0xf0c4a0, hair: 0xe0602a, eyes: 0x3f86b8, trim: 0xffd166, style: 'spiky', outfit: 'jumpsuit', top: 0xd0662a, freckles: 1, lash: 0.4, mood: 0.6, kid: true, goggles: true, face: { jaw: 0.94, chin: 0.72, nose: 0.74, noseW: 0.95, lips: 0.85, cheek: 1.35, brow: 0.4, eye: 1.13 } },
    tomas: { skin: 0xb27c57, hair: 0xe9e4da, eyes: 0x5a4020, trim: 0xc8e36b, style: 'cap', outfit: 'plaid', top: 0x5c6e34, age: 1, beard: 1.15, mood: 0.3, face: { jaw: 1.06, nose: 1.2, noseW: 1.2, brow: 1.4, wide: 1.03 } },
    bram: { skin: 0xecc3a2, hair: 0x7c5434, eyes: 0x4a7a9a, trim: 0x9fd3ff, style: 'crop', outfit: 'suit', top: 0xc9d2da, beard: 0.8, age: 0.35, mood: 0.1, helmet: true, face: { jaw: 1.14, nose: 1.12, noseW: 1.1, brow: 1.4, wide: 1.05 } },
    marlo: { skin: 0xe6b994, hair: 0x1b1a28, eyes: 0x5a3426, trim: 0xff6b9a, style: 'bob', outfit: 'leather', top: 0x5a2036, lash: 1.2, mood: 0.2, lipTint: 0xa8304a, earrings: 0xff8fb0, face: { jaw: 0.9, chin: 0.95, nose: 0.88, lips: 1.15, cheek: 1.1 } },
    rook: { skin: 0x70442f, hair: 0x17141a, eyes: 0x4a2e1a, trim: 0xb0a4ff, style: 'curls', outfit: 'flight', top: 0x40386c, stubble: 0.5, mood: 0.25, face: { jaw: 1.08, nose: 1.08, noseW: 1.25, lips: 1.3, brow: 1.2 } },
    tamsin: { skin: 0xf3cdb0, hair: 0xc8642a, eyes: 0x4f8a50, trim: 0xffa34d, style: 'capbraids', outfit: 'mechanic', top: 0x6a4a2c, freckles: 1, lash: 0.8, mood: 0.45, smudge: true, face: { jaw: 0.94, nose: 0.86, lips: 1.0, cheek: 1.15 } },
    juno: { skin: 0x98613f, hair: 0x4a2a58, eyes: 0x4a2c18, trim: 0xf2c48d, style: 'messybun', outfit: 'apron', top: 0x8a4a3a, lash: 1, mood: 0.65, face: { jaw: 1.0, nose: 0.98, noseW: 1.12, lips: 1.2, cheek: 1.4, wide: 1.03 } },
    ark: { skin: 0xdba981, hair: 0x33211a, eyes: 0x5a4026, trim: 0xf2c48d, style: 'part', outfit: 'comms', top: 0x32435c, headset: true, mood: 0.15, face: { jaw: 1.03, nose: 1.0 } },
    wren: { skin: 0xa9754f, hair: 0x231712, eyes: 0x4c321c, trim: 0x5ef0ff, style: 'tousled', outfit: 'flight', top: 0x17505e, lash: 0.7, mood: 0.3, face: { jaw: 0.97, nose: 0.94, lips: 1.08 } },
    kessa: { skin: 0x683f2a, hair: 0x18120f, eyes: 0x4a2c18, trim: 0xffb35e, style: 'puff', outfit: 'engineer', top: 0x4a4e58, lash: 1, mood: 0.2, earrings: 0xffb35e, face: { jaw: 0.98, nose: 1.0, noseW: 1.25, lips: 1.35, cheek: 1.1 } },
    sol: { skin: 0xd2a37a, hair: 0x2a2430, eyes: 0x4a6080, trim: 0x9fd3ff, style: 'part', outfit: 'sweater', top: 0x28486e, glasses: 0x3a4656, mood: 0.18, face: { jaw: 0.96, chin: 0.96, nose: 1.04, brow: 0.9 } },
  };

  /* Faces. smile (corners up/down), lift (whole brow), inner (inner ends of the brows: up = worry, down = cross),
   * eye (upper lid height), low (lower lid: under 1 squeezes up into a smile), tilt/nod (head), look (gaze up), jaw (how far the mouth moves). */
  const FEEL = {
    calm: { smile: 0, lift: 0, inner: 0, eye: 1, low: 1, tilt: 0, nod: 0, look: 0, jaw: 1 },
    happy: { smile: 1, lift: 0.04, inner: 0.004, eye: 0.9, low: 0.34, tilt: 0.07, nod: -0.03, look: 0, jaw: 1.18 },
    proud: { smile: 0.6, lift: 0.014, inner: 0.024, eye: 0.84, low: 0.55, tilt: -0.07, nod: 0.05, look: 0, jaw: 0.95 },
    worried: { smile: -0.75, lift: 0.022, inner: 0.1, eye: 1.14, low: 1.05, tilt: 0.06, nod: 0.03, look: 0, jaw: 0.95 },
    sad: { smile: -0.95, lift: -0.012, inner: 0.115, eye: 0.68, low: 0.9, tilt: 0.1, nod: 0.1, look: -0.1, jaw: 0.75 },
    surprised: { smile: 0.05, lift: 0.115, inner: 0.012, eye: 1.42, low: 1.22, tilt: 0, nod: -0.07, look: 0, jaw: 1.45 },
    stern: { smile: -0.8, lift: -0.05, inner: -0.1, eye: 0.7, low: 0.62, tilt: 0, nod: 0.08, look: 0, jaw: 0.95 },
    thinking: { smile: -0.3, lift: 0.03, inner: -0.045, eye: 0.88, low: 0.72, tilt: 0.14, nod: -0.05, look: 0.15, jaw: 0.9 },
  };

  /* ---------- maths ---------- */
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const gauss = (x, w) => Math.exp(-(x * x) / (w * w));
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function h3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  function noise(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let u = x - X, v = y - Y, w = z - Z;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    return lerp(lerp(lerp(h3(X, Y, Z), h3(X + 1, Y, Z), u), lerp(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), u), v),
      lerp(lerp(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), u), lerp(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), u), v), w);
  }
  const ell = (x, y, z, a, b, c) => { const p = x / a, q = y / b, r = z / c, k0 = Math.sqrt(p * p + q * q + r * r), u = p / a, v = q / b, w = r / c, k1 = Math.sqrt(u * u + v * v + w * w); return k1 < 1e-6 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1; };
  const sph = (x, y, z, r) => Math.sqrt(x * x + y * y + z * z) - r;
  const cap = (x, y, z, ax, ay, az, bx, by, bz, r0, r1) => { const dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - lerp(r0, r1, t); };
  const lin = hex => new T.Color(hex).convertSRGBToLinear();
  const css = hex => '#' + new T.Color(hex).getHexString();
  const mat = (color, o) => new T.MeshStandardMaterial(Object.assign({ color: lin(color), roughness: 0.6, metalness: 0 }, o || {}));

  /* ---------- the head ---------- */
  const EX = 0.325, EY = 0.06, EZ = 0.70, EA = 0.195;       // eye centre and half-width
  const MLAT = Math.atan2(-0.485, 0.93);                    // latitude of the line between the lips
  function headSdf(L) {
    const F = Object.assign({ wide: 1, jaw: 1, chin: 1, nose: 1, noseW: 1, lips: 1, brow: 1, cheek: 1, eye: 1 }, L.face);
    const f = (x, y, z) => {
      x = Math.abs(x);
      let d = ell(x, y - 0.24, z + 0.12, 0.84 * F.wide, 0.86, 0.97);
      d = smin(d, ell(x, y + 0.18, z - 0.12, 0.70 * F.wide, 0.80, 0.78), 0.25);
      d = smin(d, ell(x, y + 0.58, z - 0.22, 0.54 * F.jaw, 0.42, 0.57), 0.24);
      d = smin(d, ell(x, y + 0.88, z - 0.62, 0.19 * F.jaw, 0.145 * F.chin, 0.15), 0.26);
      if (z > 0.1) {
        d = smin(d, sph(x - 0.41, y + 0.2, z - 0.60, 0.215 * (0.55 + 0.45 * F.cheek)), 0.24);
        d = smin(d, cap(x, y, z, 0.10, 0.34, 0.845, 0.5, 0.31, 0.62, 0.055 + 0.022 * F.brow, 0.05), 0.16);
        d = smax(d, -sph(x - EX, y - EY, z - 1.05, 0.22), 0.16);
        d = smin(d, sph(x - EX, y - EY, z - EZ, 0.236 * F.eye), 0.045);
        d = smin(d, ell(x, y + 0.49, z - 0.72, 0.31, 0.24, 0.225), 0.16);
        const n = F.nose;
        d = smin(d, cap(x, y, z, 0, 0.27, 0.84, 0, -0.13, 0.97 + 0.06 * n, 0.045, 0.075 * n), 0.13);
        d = smin(d, sph(x, y + 0.165, z - (0.98 + 0.08 * n), 0.10 * n), 0.075);
        d = smin(d, ell(x - 0.092 * F.noseW * n, y + 0.195, z - (0.925 + 0.05 * n), 0.062 * n, 0.062 * n, 0.08), 0.05);
        d = smax(d, -ell(x - 0.052 * F.noseW * n, y + 0.275, z - (0.95 + 0.075 * n), 0.032 * n, 0.038, 0.05), 0.03);
      }
      return d;
    };
    f.F = F;
    return f;
  }
  /* Outermost surface along a ray from (cx,cy,cz). */
  function cast(f, cx, cy, cz, dx, dy, dz, from) {
    let t = from || 2;
    for (let i = 0; i < 60; i++) { const d = f(cx + dx * t, cy + dy * t, cz + dz * t); if (d < 0.0008) break; t -= Math.max(d * 0.85, 0.001); if (t < 0.05) break; }
    return t;
  }
  /* Spread n samples over [a,b], denser where dens() is high. */
  function spread(a, b, n, dens) {
    const M = 400, c = [0]; for (let i = 1; i <= M; i++) c.push(c[i - 1] + dens(a + (b - a) * (i - 0.5) / M));
    const out = []; let j = 0;
    for (let i = 0; i <= n; i++) { const w = c[M] * i / n; while (j < M - 1 && c[j + 1] < w) j++; out.push(a + (b - a) * (j + clamp((w - c[j]) / (c[j + 1] - c[j]), 0, 1)) / M); }
    return out;
  }
  function headGeometry(L, f) {
    const F = f.F, HC = 74, age = L.age || 0;
    const half = spread(0, PI, HC, x => 1 + 3 * gauss(x, 0.55));
    const lonA = half.slice(1).reverse().map(x => -x).concat(half), NC = lonA.length;           // -π … 0 … π
    const dens = y => 1 + 5 * gauss(y - MLAT, 0.13) + 1.6 * gauss(y, 0.35);
    const lo = spread(-1.45, MLAT, 56, dens), hi = spread(MLAT, PI / 2, 78, dens), rows = lo.concat(hi), SEAM = lo.length - 1, NR = rows.length;
    const N = NR * NC, pos = new Float32Array(N * 3), rig = new Float32Array(N * 4), skin = new Float32Array(N * 3);
    const mw = 0.265 * (0.75 + 0.25 * F.lips);
    const prev = new Float32Array(HC + 1).fill(2);
    for (let r = 0; r < NR; r++) for (let k = 0; k <= HC; k++) {
      const lon = half[k], below = r <= SEAM;
      const la = rows[r], cl = Math.cos(la), dx = Math.sin(lon) * cl, dy = Math.sin(la), dz = Math.cos(lon) * cl;
      const t = cast(f, 0, 0, 0, dx, dy, dz, Math.min(2, prev[k] + 0.25)); prev[k] = t;
      let x = dx * t, y = dy * t, z = dz * t;
      // Lips: two soft rolls either side of the seam.
      const s = (la - MLAT) * t, u = x / mw; let lip = 0;
      if (z > 0.4 && Math.abs(u) < 1.02) {
        const w = Math.max(0, 1 - u * u), hu = (0.088 * Math.pow(w, 0.75) * (1 - 0.24 * gauss(u, 0.16) + 0.1 * gauss(Math.abs(u) - 0.3, 0.16))) * F.lips, hl = 0.108 * Math.pow(w, 0.62) * F.lips;
        const h = below ? hl : hu, q = Math.abs(s) / Math.max(h, 1e-4);
        if (q < 1.25) {
          const roll = q < 1 ? Math.pow(4 * q * (1 - q) * 0.92 + 0.08, 0.6) : 0;
          const am = (below ? 0.052 : 0.042) * F.lips * Math.pow(w, 0.35);
          x += dx * am * roll; y += dy * am * roll * 0.5; z += dz * am * roll;
          if (q < 0.2) z -= 0.035 * (1 - q / 0.2) * Math.pow(w, 0.4);
          lip = 1 - smooth(0.9, 1.12, q);
        }
      }
      if (z > 0.4) z -= 0.018 * gauss(x, 0.035) * gauss(y + 0.355, 0.045);                                      // philtrum
      if (z > 0.35) z -= 0.022 * gauss(y + 0.66, 0.05) * gauss(x, 0.2);                                           // under the lower lip
      const ax = Math.abs(x);
      if (z > 0.3 && y < -0.16 && y > -0.62) { const cx = 0.155 + (-(y + 0.2)) * 0.5, g = gauss(ax - cx, 0.035) * smooth(-0.62, -0.5, y) * smooth(-0.16, -0.24, y); z -= g * (0.008 + 0.028 * age); }
      // How far each point follows the jaw, the mouth corners, the cheeks, the brows.
      const prof = Math.abs(u) < 1 ? Math.pow(1 - u * u, 0.6) : 0, front = smooth(-0.15, 0.45, z);
      const jaw = below ? lerp(prof, 1, smooth(0, 0.26, -s)) * front : -0.12 * prof * smooth(0.2, 0, s);
      const corner = z > 0.3 ? gauss((ax - mw) / 1.4, 0.13) * gauss(s, 0.16) : 0;
      const cheek = z > 0.2 ? gauss(ax - 0.42, 0.2) * gauss(y + 0.2, 0.17) : 0;
      const brow = z > 0.3 ? gauss(y - 0.36, 0.13) * gauss(ax - 0.3, 0.28) : 0;
      for (const sg of [1, -1]) {
        const c = NC - 1 >> 1, i = r * NC + c + sg * k;
        pos[i * 3] = x * sg; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        rig[i * 4] = jaw; rig[i * 4 + 1] = corner * sg; rig[i * 4 + 2] = cheek; rig[i * 4 + 3] = brow;
        skin[i * 3] = lip; skin[i * 3 + 1] = s; skin[i * 3 + 2] = u * sg;
      }
    }
    const idx = [];
    for (let r = 0; r < NR - 1; r++) { if (r === SEAM) continue; for (let c = 0; c < NC - 1; c++) { const a = r * NC + c, b = a + 1, d = a + NC, e = d + 1; idx.push(a, b, d, b, e, d); } }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aRig', new T.BufferAttribute(rig, 4)); g.setAttribute('aSkin', new T.BufferAttribute(skin, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  /* Shared shader code: how the face moves, and the shape of the eye opening. */
  const GL_MOVE = `
    attribute vec4 aRig; uniform vec4 uFace; uniform vec2 uBrow;   // uFace: open, smile, round, wide. uBrow: lift, inner-end lift
    float browUp(float x){ float q = smoothstep(0.50, 0.12, abs(x)); return uBrow.x + uBrow.y * (q * 1.35 - 0.35); }
    vec3 facePose(vec3 p){
      float j = aRig.x * uFace.x; p.y -= j * 0.27; p.z -= j * 0.09;
      float c = aRig.y, a = abs(c), s = sign(c);
      p.x += s * a * (uFace.y * 0.05 + uFace.w * 0.04 - uFace.z * 0.09); p.y += a * (uFace.y > 0.0 ? uFace.y * 0.085 : uFace.y * 0.095); p.z -= a * uFace.y * 0.025;
      float lipz = exp(-pow((p.y + 0.5) / 0.16, 2.0)) * exp(-pow(p.x / 0.2, 2.0)) * step(0.5, p.z); p.z += lipz * uFace.z * 0.05;
      p.y += aRig.z * uFace.y * 0.035; p.z += aRig.z * uFace.y * 0.03;
      p.y += aRig.w * browUp(p.x); p.x -= aRig.w * sign(p.x) * max(0.0, -uBrow.y) * 0.35;
      return p; }
`;
  const GL_LID = `
    uniform vec4 uLid;   // blink, upper height, lower height, tilt
    float lidT(float x){ return clamp(1.0 - x * x / ${(EA * EA).toFixed(5)}, 0.0, 1.0); }
    float lidLo(float x){ return -uLid.z * pow(lidT(x), 0.85) + uLid.w * x; }
    float lidUp(float x){ float o = uLid.y * pow(lidT(x + 0.02), 0.62) + uLid.w * x; return mix(o, lidLo(x) + 0.004, uLid.x); }
`;
  const GL_NOISE = `
    float ph3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float pn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(mix(ph3(i), ph3(i+vec3(1,0,0)), f.x), mix(ph3(i+vec3(0,1,0)), ph3(i+vec3(1,1,0)), f.x), f.y),
                 mix(mix(ph3(i+vec3(0,0,1)), ph3(i+vec3(1,0,1)), f.x), mix(ph3(i+vec3(0,1,1)), ph3(i+vec3(1,1,1)), f.x), f.y), f.z); }
`;
  const v3 = c => `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`;

  function skinMaterial(L, U, face) {
    const base = lin(L.skin), lum = base.r * 0.3 + base.g * 0.6 + base.b * 0.1, dark = smooth(0.32, 0.08, lum);
    const lipC = L.lipTint ? lin(L.lipTint) : base.clone().lerp(lin(dark > 0.5 ? 0x7a3030 : 0xb8504a), 0.52);
    const m = new T.MeshStandardMaterial({ color: base, roughness: 0.55, metalness: 0, envMapIntensity: 0.42 });
    if (face) { m.alphaToCoverage = true; m.blending = T.CustomBlending; m.blendSrc = T.OneFactor; m.blendDst = T.ZeroFactor; m.blendSrcAlpha = T.OneFactor; m.blendDstAlpha = T.OneFactor; }
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying vec3 vP; varying vec3 vSk;\n' + (face ? 'attribute vec3 aSkin;\n' + GL_MOVE : '') + sh.vertexShader.replace('#include <begin_vertex>', face ? 'vec3 transformed = facePose(position); vP = position; vSk = aSkin;' : 'vec3 transformed = position; vP = position; vSk = vec3(0.0);');
      sh.fragmentShader = 'varying vec3 vP; varying vec3 vSk;\n' + (face ? GL_LID : '') + GL_NOISE + sh.fragmentShader
        .replace('#include <color_fragment>', `
          vec3 sP = vP; float ax = abs(sP.x), mott = pn3(sP * 7.0) - 0.5, gloss = 0.0;
          diffuseColor.rgb *= 1.0 + mott * 0.10 + (pn3(sP * 34.0) - 0.5) * 0.06;
          ${face ? `
          vec3 warm = ${v3(base.clone().multiply(new T.Color(1.12, 0.66, 0.58)))};
          float ch = exp(-pow((ax - 0.46) / 0.2, 2.0) - pow((sP.y + 0.2) / 0.17, 2.0)) * step(0.0, sP.z);
          float ns = exp(-pow(sP.x / 0.13, 2.0) - pow((sP.y + 0.18) / 0.12, 2.0)) * step(0.7, sP.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, warm, clamp(ch * ${(0.55 - dark * 0.25 + (L.kid ? 0.2 : 0)).toFixed(2)} + ns * 0.4, 0.0, 0.85));
          float ue = exp(-pow((ax - 0.31) / 0.16, 2.0) - pow((sP.y + 0.115) / 0.045, 2.0)) * step(0.3, sP.z);
          diffuseColor.rgb *= 1.0 - ue * ${(0.12 + 0.2 * (L.age || 0)).toFixed(2)};
          float bz = smoothstep(-0.18, -0.42, sP.y + (0.5 - ax) * 0.25) * smoothstep(-0.1, 0.25, sP.z) * step(-0.2, sP.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, ${v3(lin(L.hair).lerp(base, 0.35))}, bz * ${(L.stubble || 0).toFixed(2)} * (0.45 + 0.55 * pn3(sP * 90.0)));
          ${L.freckles ? 'float fz = exp(-pow(sP.x / 0.55, 2.0) - pow((sP.y + 0.12) / 0.17, 2.0)) * step(0.3, sP.z); float fk = smoothstep(0.60, 0.72, pn3(sP * 26.0 + 3.0)) + smoothstep(0.66, 0.74, pn3(sP * 44.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.115, 0.045), clamp(fk * fz, 0.0, 1.0) * 0.55);' : ''}
          ${L.smudge ? 'float sm = smoothstep(0.42, 0.7, pn3(vec3(sP.x * 9.0 + sP.y * 5.0, sP.y * 22.0, 2.0))) * exp(-pow((sP.x - 0.5) / 0.13, 2.0) - pow((sP.y + 0.27) / 0.08, 2.0)) * step(0.0, sP.z); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.03, 0.03), sm * 0.75);' : ''}
          diffuseColor.rgb = mix(diffuseColor.rgb, ${v3(lipC)} * (0.88 + 0.24 * pn3(vec3(vSk.z * 26.0, vSk.y * 6.0, 1.0))), vSk.x * ${L.lipTint ? '0.95' : '0.8'});
          diffuseColor.rgb *= 1.0 - 0.6 * vSk.x * exp(-pow(vSk.y / 0.012, 2.0));
          diffuseColor.rgb *= 1.0 - 0.72 * exp(-pow((ax - 0.055) / 0.04, 2.0) - pow((sP.y + 0.262) / 0.025, 2.0)) * step(0.9, sP.z);
          gloss = vSk.x * 0.2 + ns * 0.1;
          // Eye opening, lashes and lid crease.
          float ex = ax - ${EX.toFixed(3)}, ey = sP.y - ${EY.toFixed(3)};
          float up = lidUp(ex), lw = lidLo(ex), inEye = sP.z > 0.55 && abs(ex) < ${EA.toFixed(3)} ? min(up - ey, ey - lw) : -1.0;
          if (sP.z > 0.55 && abs(ex) < 0.27) {
            float lashW = (0.012 + 0.017 * smoothstep(-0.05, 0.19, ex)) * ${(0.65 + 0.6 * (L.lash || 0)).toFixed(2)};
            float inX = smoothstep(0.205, 0.17, abs(ex + 0.004));
            float lu = (1.0 - smoothstep(lashW * 0.75, lashW * 1.15, ey - up)) * step(-0.02, ey - up) * inX;
            float wing = ${(L.lash || 0) > 0.6 ? '1.0' : '0.0'} * (1.0 - smoothstep(0.004, 0.012, abs(ey - up - (ex - 0.17) * 0.55))) * smoothstep(0.15, 0.17, ex) * smoothstep(0.235, 0.2, ex);
            float wl = (1.0 - smoothstep(0.006, 0.016, lw - ey)) * step(-0.02, lw - ey) * inX;
            float cr = exp(-pow((ey - (uLid.y * pow(lidT(ex * 0.92), 0.6) + uLid.w * ex + 0.052 - uLid.x * 0.02)) / 0.011, 2.0)) * smoothstep(0.23, 0.13, abs(ex));
            diffuseColor.rgb *= 1.0 - cr * 0.42;
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.42, 0.40), wl * 0.85);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.009, 0.009), max(lu, wing) * 0.95);
          }
          float aa = fwidth(inEye) + 1e-5; diffuseColor.a = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, inEye);
          if (diffuseColor.a < 0.02) discard;` : ''}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness - gloss + mott * 0.12, 0.2, 1.0);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float q = 64.0; vec3 g = vec3(pn3(vP * q), pn3(vP * q + 7.3), pn3(vP * q + 13.7)) - 0.5; normal = normalize(normal + g * 0.055);
          ${face && L.age ? `float fl = sin((sP.y - 0.52 + 0.03 * cos(sP.x * 5.0)) * 62.0) * smoothstep(0.42, 0.5, sP.y) * smoothstep(0.82, 0.66, sP.y) * smoothstep(0.5, 0.2, ax) * step(0.2, sP.z);
          float cf = sin((sP.y - 0.06) * 75.0 + (ax - 0.55) * 20.0) * exp(-pow((ax - 0.60) / 0.06, 2.0) - pow((sP.y - 0.05) / 0.12, 2.0)) * step(0.2, sP.z);
          normal = normalize(normal + vec3(0.0, (fl + cf) * ${(0.16 * L.age).toFixed(3)}, 0.0));` : ''} }`)
        // Light bleeding through skin: a warm band just past the edge of the light.
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          { float nl = dot(normal, directionalLights[0].direction), wr = max(0.0, (nl + 0.45) / 1.45) - max(0.0, nl);
            reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * wr * vec3(0.62, 0.20, 0.12) * 0.6; }
          #endif`)
        .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );');
    };
    m.customProgramCacheKey = () => 'skin' + (face ? L.id : 'n' + L.skin);
    return m;
  }

  /* Eyeballs don't turn: the iris is drawn where the character looks. */
  function eyeMaterial(L, U, side) {
    const c = lin(L.eyes), m = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.7 });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying vec3 vE;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = position;');
      sh.fragmentShader = 'varying vec3 vE; uniform vec2 uGaze;\n' + GL_LID + GL_NOISE + sh.fragmentShader
        .replace('#include <color_fragment>', `
          vec3 gz = normalize(vec3(uGaze.x, uGaze.y, 1.0)), en = normalize(vE);
          vec3 gx = normalize(cross(vec3(0.0, 1.0, 0.0), gz)), gy = cross(gz, gx);
          vec2 q = vec2(dot(en, gx), dot(en, gy)); float r = dot(en, gz) > 0.0 ? length(q) : 2.0, an = atan(q.y, q.x);
          vec3 wht = mix(vec3(0.80, 0.775, 0.75), vec3(0.62, 0.36, 0.31), smoothstep(0.55, 1.0, abs(en.x)) * 0.6);
          float fib = pn3(vec3(cos(an) * 9.0, sin(an) * 9.0, r * 5.0)) * 0.6 + pn3(vec3(cos(an) * 24.0, sin(an) * 24.0, r * 3.0)) * 0.4;
          vec3 irisC = ${v3(c)};
          vec3 ir = irisC * (0.55 + 1.7 * fib) * (1.0 + 1.5 * smoothstep(0.15, -0.35, q.y));    // light pools in the lower half
          ir = mix(ir, irisC * 2.4 + vec3(0.05, 0.025, 0.0), smoothstep(0.30, 0.20, r) * 0.45);
          float IR = 0.52, PR = 0.215;
          ir *= 1.0 - 0.85 * smoothstep(IR * 0.80, IR, r);
          ir = mix(vec3(0.004), ir, smoothstep(PR - 0.02, PR + 0.025, r));
          vec3 ec = mix(ir, wht, smoothstep(IR - 0.025, IR + 0.03, r));
          float exx = vE.x * ${side.toFixed(1)}, sh0 = smoothstep(-0.005, 0.105, lidUp(exx) - vE.y), sh1 = smoothstep(-0.01, 0.04, vE.y - lidLo(exx));
          ec *= mix(0.22, 1.0, sh0) * mix(0.6, 1.0, sh1);
          diffuseColor.rgb = ec;
          float hl = smoothstep(0.115, 0.085, length((q - vec2(-0.17, 0.20)) * vec2(1.0, 1.15))) + 0.45 * smoothstep(0.055, 0.035, length(q - vec2(0.17, -0.17)));`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.0, 0.98, 0.95) * hl * 0.9 * step(0.0, lidUp(exx) - vE.y);');
    };
    m.customProgramCacheKey = () => 'eye' + L.eyes + side;
    return m;
  }

  /* ---------- hair ---------- */
  function hairMaterial(L, U, posed, brow) {
    const c = lin(L.hair), lum = c.r * 0.3 + c.g * 0.6 + c.b * 0.1;
    const m = new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.62, side: T.DoubleSide, envMapIntensity: 0.5 });
    const sp = c.clone().lerp(new T.Color(1, 0.95, 0.9), 0.35).multiplyScalar(lum > 0.3 ? 0.26 : 0.27);
    m.onBeforeCompile = sh => {
      if (posed || brow) Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute vec3 aTan; attribute vec2 aSt; varying vec3 vTan; varying vec2 vSt;\n' + (posed ? GL_MOVE : brow ? 'uniform vec2 uBrow;\n' : '') + sh.vertexShader.replace('#include <begin_vertex>', (posed ? 'vec3 transformed = facePose(position);' : brow ? 'vec3 transformed = position; { float q = smoothstep(0.50, 0.12, abs(position.x)); transformed.y += uBrow.x + uBrow.y * (q * 1.35 - 0.35); transformed.x -= sign(position.x) * max(0.0, -uBrow.y) * 0.35; }' : '#include <begin_vertex>') + '\nvTan = normalMatrix * aTan; vSt = aSt;');
      sh.fragmentShader = 'varying vec3 vTan; varying vec2 vSt;\n' + GL_NOISE + sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat strand = pn3(vec3(vSt.x * 34.0, vSt.y * 2.2, 0.0)) * 0.55 + pn3(vec3(vSt.x * 90.0, vSt.y * 3.0, 5.0)) * 0.45;\ndiffuseColor.rgb *= 0.45 + 1.1 * strand;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 tt = normalize(vTan), bb = normalize(cross(normal, tt)); normal = normalize(normal + bb * (strand - 0.5) * 0.85); }')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { vec3 tt = normalize(vTan); vec3 vv = normalize(vViewPosition);
            for (int i = 0; i < NUM_DIR_LIGHTS; i++) { { vec3 hv = normalize(directionalLights[i].direction + vv); float nl = clamp(dot(normal, directionalLights[i].direction) * 0.8 + 0.2, 0.0, 1.0);
              float a = dot(normalize(tt + normal * (strand - 0.5) * 0.3), hv), s = sqrt(max(0.0, 1.0 - a * a));
              reflectedLight.directSpecular += directionalLights[i].color * ${v3(sp)} * (pow(s, 90.0) * 0.55 + pow(s, 18.0) * 0.10) * nl; } }`.replace('for (int i = 0; i < NUM_DIR_LIGHTS; i++) {', '#pragma unroll_loop_start\nfor ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {').replace('* nl; } }', '* nl; }\n}\n#pragma unroll_loop_end\n }'));
    };
    m.customProgramCacheKey = () => 'hair' + L.hair + (posed ? 'p' : brow ? 'b' : '');
    return m;
  }
  /* Collects hair geometry: ribbons of hair swept along paths, and shells. */
  function Hair(L, R) { this.p = []; this.n = []; this.c = []; this.t = []; this.s = []; this.i = []; this.rig = null; this.col = lin(L.hair); this.R = R; }
  Hair.prototype.vert = function (p, n, t, sx, sy, k) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.t.push(t.x, t.y, t.z); this.s.push(sx, sy); this.c.push(this.col.r * k, this.col.g * k, this.col.b * k); return this.p.length / 3 - 1; };
  /* One lock: pts = [{p, n}], w = half-width, h = half-thickness; tapers at both ends. */
  Hair.prototype.lock = function (pts, w, h, o) {
    o = o || {}; const S = 7, n = pts.length, shade = (o.shade || 1) * (0.82 + 0.36 * this.R()), sx = this.R() * 40; let first = -1;
    const tg = new T.Vector3(), sd = new T.Vector3(), nn = new T.Vector3(), q = new T.Vector3(), qn = new T.Vector3();
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(n - 1, i + 1)].p;
      tg.copy(b).sub(a).normalize(); sd.copy(tg).cross(pts[i].n).normalize(); nn.copy(sd).cross(tg).normalize();
      const k = Math.min(1, Math.pow(u / (o.in || 0.14), 0.6)) * Math.min(1, Math.pow((1 - u) / (o.out || 0.55), 0.75)), ww = Math.max(0.0015, w * k), hh = Math.max(0.0015, h * k);
      for (let j = 0; j < S; j++) {
        const an = j / S * TAU, ca = Math.cos(an), sa = Math.sin(an);
        q.copy(pts[i].p).addScaledVector(sd, ca * ww).addScaledVector(nn, sa * hh); qn.copy(sd).multiplyScalar(ca / ww).addScaledVector(nn, sa / hh).normalize();
        const id = this.vert(q, qn, tg, sx + ca * w * 6, u * (o.len || 3), shade * (0.8 + 0.2 * Math.min(1, u * 5)) * (0.86 + 0.14 * sa)); if (first < 0) first = id;
      }
      if (i) for (let j = 0; j < S; j++) { const j2 = (j + 1) % S, A = first + (i - 1) * S, B = first + i * S; this.i.push(A + j, B + j, A + j2, A + j2, B + j, B + j2); }
    }
  };
  Hair.prototype.mesh = function (m) {
    if (!this.i.length) return null;
    const g = new T.BufferGeometry(), F32 = (a, k) => new T.Float32BufferAttribute(a, k);
    g.setAttribute('position', F32(this.p, 3)); g.setAttribute('normal', F32(this.n, 3)); g.setAttribute('color', F32(this.c, 3)); g.setAttribute('aTan', F32(this.t, 3)); g.setAttribute('aSt', F32(this.s, 2)); g.setIndex(this.i);
    const x = new T.Mesh(g, m); x.castShadow = x.receiveShadow = true; return x;
  };
  /* Where hair grows: the lowest latitude at each angle round the head (0° = the face). */
  const HC0 = { x: 0, y: 0.1, z: -0.05 };
  const LINE = [[0, 47], [22, 47], [42, 40], [56, 26], [66, 8], [75, -8], [84, 6], [96, 17], [110, 8], [122, -18], [145, -34], [180, -37]];
  function lineAt(tab, deg) { deg = Math.abs(deg); for (let i = 1; i < tab.length; i++) if (deg <= tab[i][0]) { const t = (deg - tab[i - 1][0]) / (tab[i][0] - tab[i - 1][0]); return lerp(tab[i - 1][1], tab[i][1], t * t * (3 - 2 * t)); } return tab[tab.length - 1][1]; }
  function scalpKit(f, tab) {
    const V = (x, y, z) => new T.Vector3(x, y, z);
    const grad = p => { const e = 0.004; return V(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e)).normalize(); };
    const dir = (lon, lat) => V(Math.sin(lon * RAD) * Math.cos(lat * RAD), Math.sin(lat * RAD), Math.cos(lon * RAD) * Math.cos(lat * RAD));
    const at = (d, lift) => { const t = cast(f, HC0.x, HC0.y, HC0.z, d.x, d.y, d.z, 2.2) + (lift || 0); return V(HC0.x + d.x * t, HC0.y + d.y * t, HC0.z + d.z * t); };
    const inside = d => { const lat = Math.asin(clamp(d.y, -1, 1)) / RAD, lon = Math.atan2(d.x, d.z) / RAD; return lat - lineAt(tab, lon); };
    return { V, grad, dir, at, inside };
  }
  /* The hair's body: a combed shell from the pole (crown or bun) out to the hairline. */
  function hairShell(hr, K, pole, thick, ridge, o) {
    o = o || {}; const NA = 150, NR = 30, pd = pole.clone().normalize(), ux = new T.Vector3(1, 0, 0).cross(pd).normalize(), uz = pd.clone().cross(ux).normalize();
    const base = hr.p.length / 3, P = [];
    const lim = [];
    for (let j = 0; j <= NA; j++) {
      const az = (j % NA) / NA * TAU, d = new T.Vector3(), ax = ux.clone().multiplyScalar(Math.cos(az)).addScaledVector(uz, Math.sin(az));
      let a = 0.12; while (a < 3 && K.inside(d.copy(pd).multiplyScalar(Math.cos(a)).addScaledVector(ax, Math.sin(a))) > 0) a += 0.02;
      lim.push(a);
    }
    for (let k = 0; k < 2; k++) { const c = lim.slice(); for (let j = 0; j < NA; j++) lim[j] = (c[(j + NA - 1) % NA] + 2 * c[j] + c[(j + 1) % NA]) / 4; lim[NA] = lim[0]; }
    for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) {
      const u = i / NR, az = j / NA * TAU, ax = ux.clone().multiplyScalar(Math.cos(az)).addScaledVector(uz, Math.sin(az)), a = lim[j] * Math.pow(u, 0.9) + 0.001;
      const d = pd.clone().multiplyScalar(Math.cos(a)).addScaledVector(ax, Math.sin(a));
      const rd = (noise(Math.cos(az) * 11 + 20, Math.sin(az) * 11 + 20, u * 1.2) - 0.5) * ridge * Math.min(1, u * 3) + (noise(Math.cos(az) * 30 + 40, Math.sin(az) * 30 + 40, u * 1.5) - 0.5) * ridge * 0.5 * Math.min(1, u * 2);
      const th = (thick * (o.shape ? o.shape(d) : 1) + rd) * Math.pow(1 - Math.pow(u, 7), 0.8) - 0.006 * smooth(0.96, 1, u);
      P.push({ p: K.at(d, th), az, u });
    }
    const W = NA + 1, tv = new T.Vector3(), a1 = new T.Vector3(), nn = new T.Vector3();
    for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) {
      const q = P[i * W + j], up = P[Math.max(0, i - 1) * W + j].p, dn = P[Math.min(NR, i + 1) * W + j].p, l = P[i * W + (j + NA - 1) % NA].p, r = P[i * W + (j + 1) % NA].p;
      tv.copy(dn).sub(up).normalize(); a1.copy(r).sub(l); nn.copy(a1).cross(tv).normalize(); if (i < 2) nn.copy(pd); if (nn.dot(tv.copy(q.p).sub(HC0)) < 0) nn.negate();
      tv.copy(dn).sub(up).normalize();
      hr.vert(q.p, nn, tv, j / NA * 11, q.u * 2, 0.92 * (0.8 + 0.4 * noise(Math.cos(q.az) * 7, Math.sin(q.az) * 7, 3)));
    }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = base + i * W + j, b = a + 1, c = a + W, d = c + 1; hr.i.push(a, c, b, b, c, d); }
  }
  /* Comb a lock over the head from direction d0. flow(p, u) gives the way it wants to go. */
  function comb(K, f, d0, len, steps, flow, lift) {
    const pts = []; let p = K.at(d0, lift(0)); const h = len / steps;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps; let n = K.grad(p); pts.push({ p: p.clone(), n: n.clone() });
      const v = flow(p, u, n), out = lift(u, p), d = f(p.x, p.y, p.z);
      const vn = v.dot(n); if (d < 0.5 && !(vn > 0 && p.y < 0.05 && len > 0.7)) v.addScaledVector(n, -vn * (d < out + 0.05 ? 1 : 0.2));   // long hair falls free below the ears
      p = p.clone().addScaledVector(v.normalize(), h);
      const d2 = f(p.x, p.y, p.z); if (d2 < out) p.addScaledVector(K.grad(p), out - d2);
    }
    return pts;
  }

  function buildHair(L, f, R, head, U) {
    const hr = new Hair(L, R), V = (x, y, z) => new T.Vector3(x, y, z), up = V(0, 1, 0);
    const style = L.style, capped = style === 'cap' || style === 'capbraids';
    let tab = LINE;
    if (style === 'long' || style === 'bob' || style === 'capbraids') tab = LINE.map(([a, b]) => [a, a > 60 ? Math.min(b, a > 100 ? -30 : -4) : b]);
    if (style === 'cap') tab = LINE.map(([a, b]) => [a, a < 40 ? 55 : b]);
    if (style === 'spiky') tab = LINE.map(([a, b]) => [a, b - (a < 50 ? 3 : 0)]);
    const K = scalpKit(f, tab), scatter = (n, test) => { const o = []; for (let i = 0, g = 0; o.length < n && g < n * 30; g++) { const y = 1 - (i++ % (n * 3) + R()) / (n * 3) * 1.7, r = Math.sqrt(Math.max(0, 1 - y * y)), a = R() * TAU, d = V(Math.sin(a) * r, y, Math.cos(a) * r); if (K.inside(d) > (test || 4)) o.push(d); } return o; };
    const toward = (q, d) => p => q.clone().sub(p).add(d || V(0, 0, 0));
    const curls = (list, r0, r1, center) => {   // tight coils: small overlapping rings
      for (const e of list) { const n = e.n, a = V(n.y, -n.x, 0.2).normalize(), b = n.clone().cross(a).normalize(), rr = lerp(r0, r1, R()), pts = [], ph = R() * TAU, turns = 1.35;
        for (let i = 0; i <= 12; i++) { const t = i / 12, q = ph + t * turns * TAU, c = Math.cos(q) * rr, s = Math.sin(q) * rr; pts.push({ p: e.p.clone().addScaledVector(a, c).addScaledVector(b, s).addScaledVector(n, t * rr * 0.9), n }); }
        hr.lock(pts, rr * 0.42, rr * 0.4, { in: 0.2, out: 0.25, shade: 1.05, len: 2 }); }
    };
    const bun = (c, r, turns, w) => {   // a coiled bun
      hr.lock([0, 0.25, 0.5, 0.75, 1].map(t => ({ p: c.clone().add(V(0, (t - 0.5) * r * 1.3, 0)), n: V(0, 0, 1) })), r * 0.8, r * 0.8, { in: 0.3, out: 0.3, shade: 0.7 });
      const axis = c.clone().sub(V(0, 0.2, 0)).normalize(), a = V(1, 0, 0), b = axis.clone().cross(a).normalize(), a2 = b.clone().cross(axis).normalize();
      for (let k = 0; k < turns; k++) { const pts = [], ph = R() * TAU, lat0 = lerp(-0.9, 0.8, (k + 0.5) / turns), ln = 2.4 + R() * 1.6;
        for (let i = 0; i <= 16; i++) { const t = i / 16, q = ph + t * ln, la = lat0 + 0.35 * Math.sin(q * 1.1 + k), rr = r * Math.cos(la), n = a2.clone().multiplyScalar(Math.cos(q) * Math.cos(la)).addScaledVector(b, Math.sin(q) * Math.cos(la)).addScaledVector(axis, Math.sin(la)); pts.push({ p: c.clone().addScaledVector(n, r * (0.96 + 0.08 * R() / 2)), n }); }
        hr.lock(pts, w, w * 0.5, { in: 0.12, out: 0.2, len: 4 }); }
    };
    const pulled = (pole, n, lift) => { for (let i = 0; i < n; i++) { const lon = (i / n) * 360 - 180 + (R() - 0.5) * 6, la = lineAt(tab, lon) + 1.5, d = K.dir(lon, la), end = K.at(pole, 0.03), len = d.angleTo(pole) * 1.02; hr.lock(comb(K, f, d, len, 12, toward(end), u => 0.012 + lift * Math.sin(Math.min(1, u * 1.1) * PI * 0.55)), 0.05 + R() * 0.03, 0.022, { in: 0.1, out: 0.08, len: 4 }); } };

    if (style === 'sleekbun' || style === 'messybun') {
      const pole = K.dir(180, style === 'messybun' ? 62 : 48);
      hairShell(hr, K, pole, 0.055, 0.05); pulled(pole, 84, 0.05);
      const c = K.at(pole, style === 'messybun' ? 0.27 : 0.2); bun(c, style === 'messybun' ? 0.36 : 0.32, style === 'messybun' ? 44 : 30, style === 'messybun' ? 0.055 : 0.07);
      if (style === 'messybun') for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, d = K.dir(s * (48 + R() * 26), 26 + R() * 14); hr.lock(comb(K, f, d, 0.75 + R() * 0.45, 12, (p, u) => V(s * 0.25 + Math.sin(u * 7 + i) * 0.35, -1, 0.1), u => 0.03 + u * 0.05), 0.02, 0.012, { len: 3 }); }
      if (style === 'messybun') for (let i = 0; i < 12; i++) { const a = R() * TAU, n = V(Math.cos(a), 0.6 + R(), Math.sin(a) * 0.5).normalize(); hr.lock([0, 1, 2, 3, 4].map(k => ({ p: c.clone().addScaledVector(n, 0.3 + k * 0.06).add(V(0, -k * k * 0.008, 0)), n: V(0, 0, 1) })), 0.022, 0.012); }
    } else if (style === 'puff') {
      const pole = K.dir(180, 72); hairShell(hr, K, pole, 0.045, 0.045); pulled(pole, 70, 0.03);
      const c = K.at(pole, 0.36), list = []; for (let i = 0; i < 330; i++) { const y = 1 - (i + 0.5) / 330 * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996, n = V(Math.cos(a) * r, y, Math.sin(a) * r); list.push({ p: c.clone().add(V(n.x * 0.56, n.y * 0.42, n.z * 0.5)), n }); }
      hr.lock([0, 1, 2, 3, 4].map(k => ({ p: c.clone().add(V((k - 2) * 0.25, 0, 0)), n: V(0, 0, 1) })), 0.38, 0.4, { in: 0.35, out: 0.35, shade: 0.5 }); curls(list, 0.05, 0.085);
    } else if (style === 'curls') {
      hairShell(hr, K, up, 0.05, 0.02, { shape: d => 0.3 + 0.9 * smooth(0.1, 0.7, d.y) });
      const list = []; for (let i = 0; i < 620; i++) { const y = 1 - (i + 0.5) / 620 * 1.6, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, d = V(Math.cos(a) * r, y, Math.sin(a) * r), ins = K.inside(d); if (ins < 2 || (d.y < 0.35 && i % 2)) continue; const p = K.at(d, 0.02 + 0.09 * smooth(0.2, 0.8, d.y)); list.push({ p, n: K.grad(p) }); }
      curls(list, 0.04, 0.062);
    } else if (style === 'long' || style === 'bob') {
      const long = style === 'long', px = long ? 0.12 : -0.16, pole = V(px, 1, 0.12);
      hairShell(hr, K, pole, 0.07, 0.05);
      const n = long ? 230 : 170;
      for (let i = 0; i < n; i++) {
        const s = i % 2 ? 1 : -1, z = lerp(0.62, -0.75, Math.pow((i >> 1) / (n / 2), 0.9)), d = V(px + s * 0.03, 0.86, z).normalize(), fr = smooth(0.1, 0.62, z), ph = R() * 6, w = long ? 0.35 : 0.08;
        const len = long ? 3.0 + R() * 0.35 : 2.0 + R() * 0.1;
        hr.lock(comb(K, f, d, len, 26, (p, u) => {
          const side = V(s * (u < 0.3 ? 1.5 : 0.12), u < 0.3 ? -0.35 : -1, (p.z > 0.15 ? -1.1 * fr - 0.1 : 0) * (u < 0.5 ? 1 : 0.1));
          side.x += Math.sin(u * 11 + ph) * w * smooth(0.3, 0.6, u); side.z += Math.cos(u * 11 + ph) * w * 0.6 * smooth(0.3, 0.6, u);
          if (!long) { side.x -= s * 1.4 * smooth(0.82, 1, u); side.z += 0.7 * smooth(0.7, 1, u) * (p.z > -0.2 ? 1 : -0.2); }
          return side;
        }, u => 0.045 + 0.05 * Math.sin(Math.min(1, u * 1.4) * PI * 0.5) + R() * 0.02 + (long ? 0.03 * u : 0.05 * smooth(0.4, 0.8, u))), (long ? 0.085 : 0.07) + R() * 0.04, 0.034, { in: 0.06, out: long ? 0.24 : 0.14, len: 6 });
      }
      // The mass of hair behind the neck.
      for (let i = 0; i < 70; i++) { const lon = lerp(100, 260, (i + R()) / 70), d = K.dir(lon > 180 ? lon - 360 : lon, lerp(-22, 25, R())), ph = R() * 6; hr.lock(comb(K, f, d, (long ? 1.75 : 0.72) + R() * 0.2, 14, (p, u) => V((long ? 0.12 : -0.1) * Math.sign(d.x) + Math.sin(u * 8 + ph) * (long ? 0.22 : 0.05), -1, 0.05), u => 0.05 + 0.1 * u), 0.12, 0.045, { in: 0.1, out: 0.2, len: 5, shade: 0.7 }); }
      if (!long) for (let i = 0; i < 30; i++) { const lon = lerp(-46, 46, i / 29), d = K.dir(lon * 0.55, 72); hr.lock(comb(K, f, d, 0.72 + 0.12 * Math.abs(lon) / 46, 12, p => V(lon * 0.012, -1, 0.5), u => 0.06 + 0.05 * u), 0.058, 0.022, { in: 0.1, out: 0.16, len: 3 }); }
    } else if (style === 'spiky' || style === 'tousled' || style === 'part' || style === 'crop') {
      const pole = K.dir(180, 66), big = style === 'spiky' ? 1 : style === 'tousled' ? 0.62 : style === 'part' ? 0.32 : 0.16;
      hairShell(hr, K, pole, style === 'crop' ? 0.03 : 0.05, 0.05, { shape: d => 0.35 + 0.8 * smooth(0.15, 0.7, d.y) });
      const list = scatter(style === 'spiky' ? 170 : 210, 3);
      for (const d of list) {
        const topness = smooth(0.25, 0.8, d.y), ph = R() * 6;
        const len = lerp(0.26, style === 'crop' ? 0.3 : style === 'spiky' ? 0.62 : 0.62, topness) * (0.75 + 0.5 * R());
        const flow = (p, u, n) => {
          if (style === 'spiky') return V(d.x * 0.8 + Math.sin(ph) * 0.35, 0.75, (d.z > 0.2 ? 0.5 : -0.4)).addScaledVector(n, 1.1).add(V(0, -u * 0.6, 0));
          if (style === 'tousled') return V(0.9 + Math.sin(ph) * 0.4, 0.1 - u * 0.6, d.z > 0.1 ? 0.75 : -0.5).multiplyScalar(topness).add(V(0, -(1 - topness), -0.35 * (1 - topness)));
          if (style === 'part') { const s = d.x > -0.34 ? 1 : -1; return V(s * 1.0, 0.05, -0.35 + Math.sin(ph) * 0.2).multiplyScalar(topness).add(V(0, -(1 - topness), -0.5 * (1 - topness))); }
          return V(Math.sin(ph) * 0.2, -0.2 - (1 - topness), 0.7 * topness - 0.2);
        };
        const pts = comb(K, f, d, len, 9, flow, u => 0.02 + big * topness * (0.05 + 0.24 * Math.sin(Math.min(1, u * 1.2) * PI * 0.55)) * (0.6 + 0.6 * h3(ph * 99 | 0, 1, 2)));
        hr.lock(pts, lerp(0.035, 0.075, topness) * (0.8 + 0.5 * R()), lerp(0.014, 0.032, topness), { in: 0.12, out: style === 'spiky' ? 0.85 : 0.6, len: 2 });
      }
      if (style === 'tousled' || style === 'part') for (let i = 0; i < 26; i++) { const lon = lerp(-38, 38, i / 25), d = K.dir(lon, 50 + R() * 5), s = style === 'part' ? (d.x > -0.3 ? 1 : -1) : 1; hr.lock(comb(K, f, d, 0.5 + R() * 0.2, 10, (p, u) => style === 'part' ? V(s, 0.9 - u * 1.5, -0.2) : V(0.55 + 0.4 * Math.sin(i), 0.5 - u * 1.9, 0.6), u => 0.03 + 0.15 * Math.sin(Math.min(1, u * 1.1) * PI)), 0.055, 0.028, { in: 0.1, out: 0.7, len: 2 }); }
    } else if (capped) {
      hairShell(hr, K, up, 0.035, 0.03);
      for (let i = 0; i < 120; i++) { const lon = lerp(style === 'cap' ? 62 : 50, 180, R()) * (i % 2 ? 1 : -1), d = K.dir(lon, lerp(lineAt(tab, lon) + 5, 34, R())); hr.lock(comb(K, f, d, 0.3 + R() * 0.15, 8, () => V(0, -1, -0.45), u => 0.03 + 0.04 * u + R() * 0.012), 0.045, 0.02, { out: 0.5 }); }
      if (style === 'capbraids') for (const s of [-1, 1]) for (let k = 0; k < 3; k++) for (let seg = 0; seg < 1; seg++) {
        const pts = [], N = 46; for (let i = 0; i <= N; i++) { const t = i / N, q = t * 24 + k * TAU / 3, y = -0.42 - t * 1.75, r = 0.075 * (1 - t * 0.35), out = 0.80 + 0.12 * Math.sin(t * PI * 0.6); pts.push({ p: V(s * out + Math.sin(q) * r, y, 0.02 + 0.42 * smooth(0.1, 0.8, t) + Math.sin(q * 2) * r * 0.5), n: V(Math.sin(q) * 0.3, 0, 1).normalize() }); }
        hr.lock(pts, 0.062, 0.05, { in: 0.05, out: 0.12, len: 12 });
      }
      if (style === 'capbraids') for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, d = K.dir(s * lerp(30, 56, R()), 44); hr.lock(comb(K, f, d, 0.55 + R() * 0.3, 10, (p, u) => V(s * 0.8, -1, -0.1), u => 0.03 + 0.05 * u), 0.04, 0.018, { len: 2 }); }
    }
    const mesh = hr.mesh(hairMaterial(L, U)); if (mesh) head.add(mesh);
    if (style === 'capbraids') for (const s of [-1, 1]) { const tie = new T.Mesh(new T.TorusGeometry(0.07, 0.03, 10, 20), mat(L.trim, { roughness: 0.5 })); tie.rotation.x = PI / 2; tie.position.set(s * 0.90, -1.98, 0.42); head.add(tie); }

    // Eyebrows: fine hairs laid along the brow.
    const bh = new Hair(L, R); if (L.age > 0.5 && L.style === 'sleekbun') bh.col.multiplyScalar(0.55); else if (bh.col.r > 0.25 && !L.age) bh.col.multiplyScalar(0.6);
    const fem = (L.lash || 0) > 0.6, bk = (L.face && L.face.brow) || 1;
    for (const s of [-1, 1]) for (let i = 0; i < 26; i++) {
      const t = i / 25, x = lerp(0.115, 0.53, t), arch = fem ? 0.075 : 0.05, y = 0.335 + arch * Math.sin(Math.min(1, t * 1.25) * PI * 0.62) - 0.055 * smooth(0.6, 1, t);
      const d = V(s * x, y - HC0.y, 0.86 - x * x * 0.55).normalize(), ln = lerp(0.075, 0.13, smooth(0, 0.35, t)), tall = lerp(0.9, 0.35, t) * (fem ? 0.75 : 1);
      for (let r = 0; r < 2; r++) bh.lock(comb(K, f, V(d.x, d.y + (r - 0.5) * 0.028 * tall, d.z).normalize(), ln, 5, () => V(s * lerp(0.35, 1, smooth(0, 0.3, t)), lerp(0.9, -0.28, smooth(0, 0.75, t)), -0.4), u => 0.008 + 0.014 * Math.sin(u * PI)), 0.017 * (0.7 + 0.4 * bk), 0.011, { in: 0.2, out: 0.6, len: 1 });
    }
    const brows = bh.mesh(hairMaterial(L, U, false, true)); brows.frustumCulled = false; brows.castShadow = false; head.add(brows);

    // Beard and moustache. The beard rides on the jaw.
    let beard = null;
    if (L.beard) {
      const bd = new Hair(L, R), ms = new Hair(L, R), LB = L.beard;
      for (let i = 0; i < 330; i++) {
        const lon = lerp(-84, 84, (i + R()) / 330), al = Math.abs(lon), top = al > 26 ? lerp(-34, 0, smooth(26, 78, al)) : -46 + 8 * smooth(14, 26, al), lat = lerp(top, -62, Math.pow(R(), 0.9)), d = V(Math.sin(lon * RAD) * Math.cos(lat * RAD), Math.sin(lat * RAD), Math.cos(lon * RAD) * Math.cos(lat * RAD));
        const o0 = cast(f, 0, 0, 0, d.x, d.y, d.z), p0 = V(d.x * o0, d.y * o0, d.z * o0), dd = p0.sub(V(HC0.x, HC0.y, HC0.z)).normalize(), side = smooth(20, 70, al);
        bd.lock(comb(K, f, dd, lerp(0.42, 0.2, side) * LB * (0.8 + 0.4 * R()), 8, (p, u) => V(-Math.sign(lon) * 0.12 + Math.sin(i) * 0.18, -1, 0.35 * (1 - side) - 0.1 - u * 0.3), u => 0.02 + (0.05 + 0.07 * (1 - side)) * LB * Math.sin(Math.min(1, u * 1.3) * PI * 0.5) * (0.5 + 0.6 * R())), 0.052, 0.024, { in: 0.12, out: 0.5, len: 2 });
      }
      for (const s of [-1, 1]) for (let i = 0; i < 26; i++) { const t = i / 25, x = lerp(0.015, 0.2, t), y = -0.352 - 0.045 * t + (R() - 0.5) * 0.03, d = V(s * x, y - HC0.y, 1.0).normalize(); ms.lock(comb(K, f, d, 0.2 + 0.06 * R(), 7, (p, u) => V(s * (0.6 + 0.6 * t), -0.75 - 0.3 * t, -0.1), u => 0.02 + 0.055 * Math.sin(Math.min(1, u * 1.15) * PI * 0.7) * LB), 0.036, 0.022, { in: 0.15, out: 0.5, len: 2 }); }
      beard = new T.Group(); beard.add(bd.mesh(hairMaterial(L, U))); head.add(beard); head.add(ms.mesh(hairMaterial(L, U)));
    }
    return { brows, beard };
  }

  /* ---------- ears, neck, body ---------- */
  function earGeometry() {
    const A = 40, B = 14, p = [], idx = [];
    const outline = a => { const c = Math.cos(a), s = Math.sin(a); return [c * (0.112 + 0.035 * s) * (s < -0.3 ? 1 - 0.3 * (-s - 0.3) : 1), s * 0.205 - 0.012 * c]; };
    const prof = (r, a) => { const s = Math.sin(a), fr = Math.cos(a) > 0.55 ? 0.45 : 1; return 0.055 * r + 0.045 * gauss(r - 0.9, 0.11) * fr - 0.055 * gauss(r - 0.32, 0.28) + 0.035 * gauss(r - 0.62, 0.1) * smooth(0.5, -0.4, Math.cos(a)) * smooth(-0.8, -0.2, s) + 0.02 * smooth(-0.6, -1, s); };
    for (let i = 0; i <= B; i++) for (let j = 0; j <= A; j++) { const r = i / B, a = j / A * TAU, o = outline(a); p.push(o[0] * r, o[1] * r, prof(r, a)); }
    for (let i = 1; i <= 5; i++) for (let j = 0; j <= A; j++) { const t = i / 5, a = j / A * TAU, o = outline(a), r = 1 - 0.35 * t + 0.03 * Math.sin(t * PI); p.push(o[0] * r, o[1] * r, prof(1, a) - 0.02 - 0.12 * t); }
    const W = A + 1, NR = B + 6; for (let i = 0; i < NR - 1; i++) for (let j = 0; j < A; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function lathe(prof, seg, a0, a1) { return new T.LatheGeometry(prof.map(q => new T.Vector2(q[0], q[1])), seg || 64, a0 || 0, a1 || TAU); }
  /* The torso, from its own distance field: chest, sloping shoulders, upper arms, cloth folds. */
  function torsoGeometry(k, puff) {
    const f = (x, y, z) => {
      const X = Math.abs(x);
      let d = ell(X, y + 2.95, z + 0.12, 1.12 * k, 1.15, 0.66);
      d = smin(d, cap(X, y, z, 0, -2.02, -0.16, 1.02 * k, -2.30, -0.14, 0.30, 0.36), 0.3);
      d = smin(d, cap(X, y, z, 1.10 * k, -2.42, -0.12, 1.42 * k, -3.9, 0, 0.36, 0.33), 0.16);
      const fold = noise(x * 2.6 + 3, y * 5.5 + X * 3, z * 2 + 1) - 0.5, arm = smooth(0.8, 1.1, X);
      return d - puff - fold * (0.05 + 0.03 * arm) - Math.sin((y * 1.0 + X * 0.8) * 16 + noise(x * 3, y * 3, 0) * 5) * 0.009 * arm;
    };
    const NA = 150, NR = 80, p = [], uv = [], idx = [];
    for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) {
      const la = lerp(PI / 2, -0.75, i / NR), a = j / NA * TAU, c = Math.cos(la), t = cast(f, 0, -2.75, -0.1, Math.sin(a) * c, Math.sin(la), Math.cos(a) * c, 2.6);
      const x = Math.sin(a) * c * t, y = -2.75 + Math.sin(la) * t, z = -0.1 + Math.cos(a) * c * t; p.push(x, y, z); uv.push(x / 3.6 + 0.5, (y + 3.7) / 2.2);
    }
    const W = NA + 1; for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = i * W + j, b = a + 1, q = a + W, d = q + 1; idx.push(a, q, b, b, q, d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.userData.f = f; return g;
  }
  /* Outfits are painted flat (seen from the front) and projected on, with a matching height map. */
  function outfitTextures(L, R) {
    const W = 1440, Hh = 880, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = Hh; return c; };
    const cc = mk(), bc = mk(), g = cc.getContext('2d'), b = bc.getContext('2d');
    const X = x => (x / 3.6 + 0.5) * W, Y = y => (1 - (y + 3.7) / 2.2) * Hh, top = new T.Color(L.top), tint = k => css(top.clone().multiplyScalar(k)), trim = css(L.trim);
    g.fillStyle = tint(1); g.fillRect(0, 0, W, Hh); b.fillStyle = '#808080'; b.fillRect(0, 0, W, Hh);
    const poly = (pts, fill, h) => { for (const s of [1, -1]) { g.fillStyle = fill; g.beginPath(); pts.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](X(q[0] * s), Y(q[1]))); g.closePath(); g.fill(); if (h) { b.fillStyle = h; b.beginPath(); pts.forEach((q, i) => b[i ? 'lineTo' : 'moveTo'](X(q[0] * s), Y(q[1]))); b.closePath(); b.fill(); } } };
    const line = (pts, col, w, h, both) => { for (const s of both === false ? [1] : [1, -1]) for (const [q, c2, w2] of [[g, col, w], [b, h || '#505050', w]]) { q.strokeStyle = c2; q.lineWidth = w2; q.lineJoin = 'round'; q.beginPath(); pts.forEach((v, i) => q[i ? 'lineTo' : 'moveTo'](X(v[0] * s), Y(v[1]))); q.stroke(); } };
    const stitch = (pts, col) => { g.setLineDash([7, 6]); b.setLineDash([7, 6]); line(pts, col || 'rgba(255,255,255,0.28)', 2, '#a8a8a8'); g.setLineDash([]); b.setLineDash([]); };
    const zip = () => { line([[0, -1.7], [0, -3.7]], 'rgba(0,0,0,0.55)', 20, '#5a5a5a', false); for (let y = -1.7; y > -3.7; y -= 0.022) { g.fillStyle = '#b9c2cc'; g.fillRect(X(-0.014), Y(y), 11, 3.4); b.fillStyle = '#e0e0e0'; b.fillRect(X(-0.014), Y(y), 11, 3.4); } };
    const pocket = (x, y, w, h, fill) => { const p = [[x, y], [x + w, y - 0.03], [x + w, y - h], [x, y - h]]; poly(p, fill, '#949494'); line(p.concat([p[0]]), 'rgba(0,0,0,0.4)', 3); stitch([[x + 0.02, y - 0.02], [x + w - 0.02, y - 0.05], [x + w - 0.02, y - h + 0.02], [x + 0.02, y - h + 0.02], [x + 0.02, y - 0.02]]); line([[x, y - 0.1], [x + w, y - 0.13]], 'rgba(0,0,0,0.35)', 3); };
    const patch = (x, y, r, kind) => { g.save(); g.translate(X(x), Y(y)); const q = r / 3.6 * W; g.fillStyle = trim; g.beginPath(); g.arc(0, 0, q, 0, TAU); g.fill(); g.fillStyle = '#0d1a30'; g.beginPath(); g.arc(0, 0, q * 0.86, 0, TAU); g.fill(); g.fillStyle = '#2f7fd0'; g.beginPath(); g.arc(0, q * 0.12, q * 0.52, 0, TAU); g.fill(); g.fillStyle = '#54b36a'; g.beginPath(); g.ellipse(-q * 0.15, 0, q * 0.24, q * 0.16, 0.5, 0, TAU); g.ellipse(q * 0.2, q * 0.3, q * 0.17, q * 0.12, -0.4, 0, TAU); g.fill(); g.strokeStyle = trim; g.lineWidth = q * 0.09; g.beginPath(); g.ellipse(0, q * 0.1, q * 0.74, q * 0.22, -0.4, 0, TAU); g.stroke(); g.restore(); b.fillStyle = '#a0a0a0'; b.beginPath(); b.arc(X(x), Y(y), q, 0, TAU); b.fill(); };
    const tape = (x, y, w, txt) => { g.fillStyle = 'rgba(8,12,20,0.85)'; g.fillRect(X(x), Y(y), w / 3.6 * W, 34); g.fillStyle = trim; g.font = '700 24px system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText(txt, X(x) + 9, Y(y) + 18); b.fillStyle = '#a4a4a4'; b.fillRect(X(x), Y(y), w / 3.6 * W, 34); };
    const yoke = [[0, -1.9], [0.62, -2.02], [1.35, -2.28], [1.42, -2.5], [0.62, -2.36], [0, -2.42]];
    const strap = (x0, x1, w, col) => { poly([[x0, -1.8], [x0 + w, -1.8], [x1 + w, -3.7], [x1, -3.7]], col, '#b4b4b4'); stitch([[x0 + 0.02, -1.8], [x1 + 0.02, -3.7]]); stitch([[x0 + w - 0.02, -1.8], [x1 + w - 0.02, -3.7]]); };
    const o = L.outfit;
    if (o === 'officer') { poly([[0, -1.7], [0.34, -1.8], [0.2, -3.7], [0, -3.7]], tint(1.18)); line([[0.36, -1.8], [0.21, -3.7]], trim, 7, '#c0c0c0'); line([[0.95, -2.02], [1.0, -2.6], [0.9, -3.7]], 'rgba(0,0,0,0.4)', 4); for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { g.fillStyle = trim; g.beginPath(); g.arc(X(s * (0.115 - k * 0.006)), Y(-2.08 - k * 0.24), 11, 0, TAU); g.fill(); b.fillStyle = '#ffffff'; b.beginPath(); b.arc(X(s * 0.11), Y(-2.08 - k * 0.24), 11, 0, TAU); b.fill(); }
      const rib = ['#c0392b', '#f1c40f', '#2e86de', '#27ae60', '#ecf0f1', '#8e44ad', '#e67e22', '#16a085', '#c0392b']; for (let i = 0; i < 9; i++) { g.fillStyle = rib[i]; g.fillRect(X(0.42) + (i % 3) * 38, Y(-2.40) + Math.floor(i / 3) * 17, 35, 14); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(X(0.42) + (i % 3) * 38 + 15, Y(-2.40) + Math.floor(i / 3) * 17, 5, 14); } patch(-0.62, -2.5, 0.13); }
    else if (o === 'plaid') { for (let i = -20; i < 40; i++) { const q = i * 72; g.fillStyle = 'rgba(20,30,8,0.42)'; g.fillRect(q, 0, 30, Hh); g.fillRect(0, q, W, 30); g.fillStyle = 'rgba(232,214,140,0.42)'; g.fillRect(q + 46, 0, 5, Hh); g.fillRect(0, q + 46, W, 5); g.fillStyle = 'rgba(160,60,30,0.35)'; g.fillRect(q + 58, 0, 9, Hh); g.fillRect(0, q + 58, W, 9); }
      strap(0.42, 0.40, 0.2, '#3c5478'); poly([[0, -2.75], [0.62, -2.75], [0.75, -3.7], [0, -3.7]], '#3c5478', '#b0b0b0'); line([[0, -2.75], [0.62, -2.75], [0.75, -3.7]], '#27384f', 5); stitch([[0, -2.79], [0.58, -2.79]], 'rgba(255,190,90,0.7)'); line([[0, -1.7], [0, -2.75]], 'rgba(0,0,0,0.35)', 4, null, false); }
    else if (o === 'leather') { poly([[0, -1.7], [0.42, -1.8], [0.12, -3.7], [0, -3.7]], '#1a1620', '#606060'); poly([[0.3, -1.72], [0.62, -1.98], [0.70, -2.42], [0.5, -2.52], [0.15, -3.3], [0.12, -3.3]], tint(1.3), '#c4c4c4'); line([[0.62, -1.98], [0.70, -2.42], [0.5, -2.52], [0.13, -3.5]], 'rgba(0,0,0,0.6)', 5); stitch([[0.6, -2.02], [0.67, -2.4], [0.48, -2.49], [0.14, -3.3]], trim); line([[0.92, -2.05], [0.98, -2.8], [0.9, -3.7]], 'rgba(0,0,0,0.5)', 4); line([[0.7, -2.75], [0.95, -2.68]], '#c9ced6', 7, '#d0d0d0'); for (let i = 0; i < 260; i++) { g.strokeStyle = R() < 0.5 ? 'rgba(255,200,210,0.06)' : 'rgba(0,0,0,0.10)'; g.lineWidth = 1 + R() * 2; const x = R() * W, y = R() * Hh; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 20, y + R() * 30 - 15, x + 40 * R(), y + R() * 50 - 25); g.stroke(); } }
    else if (o === 'field') { poly([[0, -1.7], [0.36, -1.75], [0.28, -3.7], [0, -3.7]], '#e6e0d0', '#6a6a6a'); line([[0, -1.7], [0, -3.7]], 'rgba(0,0,0,0.18)', 3, null, false); for (let y = -2.15; y > -3.7; y -= 0.26) { g.fillStyle = '#b8ab90'; g.beginPath(); g.arc(X(0.03), Y(y), 7, 0, TAU); g.fill(); } poly([[0.26, -1.72], [0.56, -1.95], [0.60, -2.5], [0.30, -2.75]], tint(1.3), '#bcbcbc'); line([[0.56, -1.95], [0.60, -2.5], [0.30, -2.75], [0.28, -3.7]], 'rgba(0,0,0,0.45)', 4); pocket(0.52, -2.68, 0.42, 0.42, tint(1.12)); line([[1.0, -2.05], [1.02, -3.7]], 'rgba(0,0,0,0.35)', 4); patch(0.80, -2.42, 0.10); }
    else if (o === 'apron') { for (let y = 0; y < Hh; y += 44) { g.fillStyle = 'rgba(255,235,210,0.20)'; g.fillRect(0, y, W, 16); } poly([[0, -2.35], [0.56, -2.32], [0.72, -3.7], [0, -3.7]], '#ead9b8', '#b8b8b8'); line([[0, -2.35], [0.56, -2.32], [0.72, -3.7]], '#b89a68', 6, '#d0d0d0'); poly([[0.44, -1.8], [0.56, -1.8], [0.56, -2.36], [0.44, -2.36]], '#ead9b8', '#b8b8b8'); pocket(0.10, -2.75, 0.3, 0.3, '#dcc79e'); g.fillStyle = 'rgba(170,70,30,0.35)'; g.beginPath(); g.ellipse(X(-0.28), Y(-2.62), 26, 15, 0.5, 0, TAU); g.fill(); }
    else if (o === 'sweater') { for (let x = 0; x < W; x += 9) { b.fillStyle = 'rgba(0,0,0,0.35)'; b.fillRect(x, 0, 4, Hh); } for (let y = -2.5; y > -2.75; y -= 0.13) line([[0, y], [1.6, y]], y < -2.6 ? '#e8eef6' : trim, 20, '#a0a0a0'); patch(0.55, -2.32, 0.11); poly([[0, -1.7], [0.3, -1.75], [0, -2.18]], '#eef2f7', '#6a6a6a'); line([[0.31, -1.75], [0, -2.2]], tint(1.5), 14, '#c0c0c0'); }
    else {   // work suits: flight, jumpsuit, mechanic, engineer, comms, pressure suit
      poly(yoke, o === 'suit' ? '#4a6f94' : tint(o === 'comms' ? 1.35 : 0.68), '#8c8c8c'); line([[0, -2.42], [0.62, -2.36], [1.42, -2.5]], trim, o === 'suit' ? 12 : 8, '#bdbdbd'); stitch([[0, -2.46], [0.62, -2.40], [1.42, -2.54]]);
      line([[0.96, -2.1], [1.04, -2.6], [0.96, -3.7]], 'rgba(0,0,0,0.4)', 4); zip();
      pocket(0.34, -2.62, 0.44, 0.4, tint(0.86)); patch(0.70, -2.26, 0.125); tape(o === 'engineer' ? -1.08 : -0.86, -2.52, 0.46, L.name);
      if (o === 'flight') strap(0.2, 0.26, 0.13, '#1b2330');
      if (o === 'engineer') { strap(0.36, 0.44, 0.24, '#e07a1c'); for (const s of [1, -1]) { g.fillStyle = '#f4f1cf'; g.fillRect(X(s * 0.52) - 14, 0, 28, Hh); } poly([[0, -2.92], [1.1, -2.9], [1.1, -3.08], [0, -3.1]], '#f4f1cf', '#b0b0b0'); }
      if (o === 'jumpsuit') { poly([[-0.98, -2.9], [-0.7, -2.86], [-0.68, -3.15], [-0.95, -3.18]].map(q => [-q[0], q[1]]), '#4f83b8', '#a8a8a8'); stitch([[0.98, -2.9], [0.7, -2.86], [0.68, -3.15], [0.95, -3.18], [0.98, -2.9]], '#ffe9a8'); }
      if (o === 'mechanic') for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(15,12,10,${0.05 + R() * 0.16})`; g.beginPath(); g.ellipse(R() * W, R() * Hh, 14 + R() * 50, 8 + R() * 22, R() * 3, 0, TAU); g.fill(); }
      if (o === 'suit') for (const y of [-2.75, -3.05, -3.35]) line([[1.0, y], [1.7, y - 0.08]], 'rgba(0,0,0,0.3)', 7);
    }
    // Weave, wear and shading.
    const im = g.getImageData(0, 0, W, Hh), d = im.data; for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, n = ((x ^ y) & 1 ? 5 : -5) + (h3(x, y, 1) - 0.5) * 12; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(im, 0, 0);
    const map = new T.CanvasTexture(cc), bump = new T.CanvasTexture(bc); map.encoding = T.sRGBEncoding; map.anisotropy = bump.anisotropy = 4;
    return { map, bump };
  }

  function build(id) {
    const L = Object.assign({ id, name: id.toUpperCase() }, LOOKS[id] || LOOKS.ark), R = rng(id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7));
    const root = new T.Group(), head = new T.Group(), body = new T.Group(); root.add(body, head); body.position.y = L.kid ? 0.42 : 0.35;
    const add = (p, g, m, x, y, z, rx, ry, rz) => { const o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
    const f = headSdf(L), F = f.F;
    const U = { uFace: { value: new T.Vector4(0, L.mood || 0, 0, 0) }, uBrow: { value: new T.Vector2() }, uLid: { value: new T.Vector4(0, 0.104 * F.eye * (1 - 0.18 * (L.age || 0)), 0.082 * F.eye, (L.lash || 0) > 0.6 ? 0.10 : 0.02) }, uGaze: { value: new T.Vector2() } };
    // Head, ears, neck.
    const hm = add(head, headGeometry(L, f), skinMaterial(L, U, true)); hm.frustumCulled = false;
    const plain = skinMaterial(L, U, false), eg = earGeometry();
    for (const s of [-1, 1]) { const e = add(head, eg, plain, s * (0.80 * F.wide + 0.005), 0.0, -0.10, 0, s * (PI / 2 - 0.42), 0); e.rotation.order = 'YXZ'; e.scale.set(s === 1 ? 1.02 : -1.02, 1.02, 1); if (s < 0) e.material = Object.assign(plain.clone(), { side: T.DoubleSide, onBeforeCompile: plain.onBeforeCompile, customProgramCacheKey: plain.customProgramCacheKey }); }
    const nk = (L.kid ? 0.82 : 1) * (0.82 + 0.14 * F.jaw);
    const neck = add(body, lathe([[0.50, -2.35], [0.47, -2.10], [0.435, -1.92], [0.41, -1.7], [0.395, -1.4], [0.40, -1.1], [0.42, -0.75]], 48), plain, 0, 0, -0.10); neck.scale.set(nk, 1, nk * 0.98);
    // Eyes.
    const ballG = new T.SphereGeometry(0.212 * F.eye, 48, 32);
    for (const s of [-1, 1]) { const b = add(head, ballG, eyeMaterial(L, U, s), s * EX, EY, EZ); b.castShadow = b.receiveShadow = false; }
    // Inside the mouth.
    const inM = new T.MeshBasicMaterial({ color: lin(0x42161a) }), jawG = new T.Group(); head.add(jawG);
    const cave = add(head, new T.SphereGeometry(1, 24, 16), inM, 0, -0.58, 0.46); cave.scale.set(0.40, 0.25, 0.16); cave.castShadow = false;
    const teethM = mat(0xf3ede0, { roughness: 0.25 });
    const teeth = (parent, y, h, r, up) => { const g = new T.CylinderGeometry(r, r * 0.97, h, 60, 3, true, -0.72, 1.44), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 - 0.035 * Math.pow(Math.abs(Math.cos(a * 11)), 14); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); const e = Math.pow(Math.abs(a) / 0.72, 2.2) * 0.062; if (p.getY(i) * up < 0) p.setY(i, p.getY(i) + e * up); } g.computeVertexNormals(); const m = add(parent, g, teethM, 0, y, 0.545); m.scale.x = 0.77; m.castShadow = false; return m; };
    teeth(head, -0.462, 0.10, 0.29, 1); teeth(jawG, -0.525, 0.07, 0.275, -1);
    const tongue = add(jawG, new T.SphereGeometry(1, 24, 14), mat(0xb85558, { roughness: 0.35 }), 0, -0.575, 0.66); tongue.scale.set(0.15, 0.045, 0.15); tongue.castShadow = false;
    // Hair, brows, beard.
    const hair = buildHair(L, f, R, head, U);

    // Clothes.
    const tx = outfitTextures(L, R), leather = L.outfit === 'leather', suit = L.outfit === 'suit';
    const cloth = new T.MeshStandardMaterial({ map: tx.map, bumpMap: tx.bump, bumpScale: 0.022, roughness: leather ? 0.42 : suit ? 0.6 : 0.88, envMapIntensity: leather ? 0.9 : 0.5 });
    const bw = L.kid ? 0.8 : L.lash > 0.6 ? 0.9 : id === 'bram' ? 1.12 : 1.0, tg = torsoGeometry(bw, suit ? 0.09 : L.kid ? 0.05 : 0.02); add(body, tg, cloth);
    const topM = mat(new T.Color(L.top).multiplyScalar(leather ? 1.25 : 0.85).getHex(), { roughness: leather ? 0.42 : 0.85, side: T.DoubleSide }), trimM = mat(L.trim, { roughness: 0.45 }), metal = c => mat(c, { metalness: 0.85, roughness: 0.28, envMapIntensity: 1.3 });
    const collar = (m, r0, r1, y0, y1, gap, flare) => { const g = lathe([[r0, y0], [r1, y1], [r1 + 0.05, y1 + 0.012], [r1 + 0.085 + flare, y1 - 0.02], [r0 + 0.10 + flare, y0 + 0.02], [r0 + 0.1, y0 - 0.05]], 72, gap, TAU - gap * 2); const c = add(body, g, m, 0, 0, -0.08, 0.12); return c; };
    if (L.outfit === 'officer') { collar(topM, 0.52, 0.47, -2.06, -1.70, 0.22, 0); collar(trimM, 0.53, 0.485, -1.745, -1.70, 0.22, 0.004);
      for (const s of [-1, 1]) { const e = add(body, new T.BoxGeometry(0.50, 0.045, 0.27, 6, 1, 1), mat(0x1a2338), s * 0.93 * bw, -1.915, -0.12, 0, 0, -s * 0.24); for (let k = 0; k < 4; k++) add(e, new T.BoxGeometry(0.035, 0.02, 0.27), metal(0xffd166), s * (-0.12 + k * 0.085), 0.03, 0); add(e, new T.CylinderGeometry(0.04, 0.04, 0.03, 16), metal(0xffd166), -s * 0.2, 0.03, 0); }
      const star = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + PI / 2, r = i % 2 ? 0.045 : 0.105; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } add(body, new T.ExtrudeGeometry(star, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), metal(0xffd166), 0.62 * bw, -2.27, cast(tg.userData.f, 0.62 * bw, -2.27, 0, 0, 0, 1, 2) + 0.01, -0.35, 0.3); }
    else if (suit) {
      const ringM = metal(0xd5dce4); add(body, lathe([[0.98, -1.98], [1.02, -1.80], [1.10, -1.72], [1.16, -1.74], [1.18, -1.86], [1.12, -1.96], [0.98, -1.98]], 96), ringM, 0, 0, -0.1); add(body, new T.TorusGeometry(1.165, 0.022, 10, 96), mat(L.trim, { emissive: lin(L.trim).multiplyScalar(0.5) }), 0, -1.80, -0.1, PI / 2);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.13; add(body, new T.CylinderGeometry(0.035, 0.035, 0.06, 12), metal(0x8894a2), Math.sin(a) * 1.17, -1.88, -0.1 + Math.cos(a) * 1.17, PI / 2, 0, -a); }
      const hose = (s) => add(body, new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(s * 0.62, -2.72, 0.72), new T.Vector3(s * 0.86, -2.5, 0.92), new T.Vector3(s * 1.02, -2.15, 0.72), new T.Vector3(s * 0.98, -1.92, 0.42)]), 40, 0.06, 12), mat(0x39424e, { roughness: 0.5 })); hose(1); hose(-1);
      add(body, new T.BoxGeometry(0.62, 0.42, 0.14), mat(0xb6c0ca, { roughness: 0.45 }), 0, -2.72, 0.68, -0.15); for (let i = 0; i < 3; i++) add(body, new T.CylinderGeometry(0.04, 0.04, 0.05, 14), mat([0xff6b5a, 0x7dffb2, 0xffd166][i], { emissive: lin([0xff6b5a, 0x7dffb2, 0xffd166][i]).multiplyScalar(0.5) }), -0.17 + i * 0.17, -2.64, 0.77, PI / 2 - 0.15);
    } else if (L.outfit === 'sweater') { collar(mat(0xeef2f7, { roughness: 0.85, side: T.DoubleSide }), 0.54, 0.47, -2.04, -1.78, 0.30, 0.07); }
    else if (L.outfit === 'field' || L.outfit === 'plaid' || leather) { collar(topM, 0.56, 0.50, -2.08, leather ? -1.60 : -1.74, leather ? 0.62 : 0.42, leather ? 0.13 : 0.09); }
    else if (L.outfit === 'apron') { add(body, new T.TorusGeometry(0.60, 0.05, 12, 60), mat(0xead9b8, { roughness: 0.9 }), 0, -2.02, -0.08, PI / 2 + 0.18); }
    else { collar(topM, 0.55, 0.49, -2.08, -1.74, 0.20, 0.02); collar(trimM, 0.56, 0.505, -1.785, -1.745, 0.20, 0.024); }
    if (L.outfit === 'plaid') { const nm = mat(0xb0432e, { roughness: 0.9 }); const n = add(body, new T.TorusGeometry(0.50, 0.105, 16, 60), nm, 0, -1.92, -0.03, PI / 2 + 0.22); n.scale.z = 1.1; add(body, new T.SphereGeometry(0.11, 20, 14), nm, 0, -2.02, 0.52); for (const s of [-1, 1]) { const k = add(body, new T.ConeGeometry(0.1, 0.34, 14), nm, s * 0.09, -2.2, 0.56, -0.2, 0, PI + s * 0.4); k.scale.z = 0.4; } }
    if (L.outfit === 'jumpsuit') { const h = add(body, new T.TorusGeometry(0.64, 0.17, 18, 60), mat(new T.Color(L.top).multiplyScalar(0.8).getHex(), { roughness: 0.9 }), 0, -1.98, -0.2, PI / 2 + 0.28); h.scale.set(1.05, 1, 0.9); }
    if (L.outfit === 'flight') for (const s of [-1, 1]) { const z = cast(tg.userData.f, s * 0.29, -2.38, 0, 0, 0, 1, 2); add(body, new T.BoxGeometry(0.2, 0.13, 0.05), metal(0x9aa5b2), s * 0.29, -2.38, z + 0.02, -0.3); }

    // Things worn on the head.
    if (L.style === 'cap' || L.style === 'capbraids') {
      const cm = mat(L.style === 'cap' ? 0x7f9a3a : 0xd97a28, { roughness: 0.82, side: T.DoubleSide }), dk = mat(L.style === 'cap' ? 0x55691f : 0x8d4a14, { roughness: 0.82, side: T.DoubleSide }), cap3 = new T.Group(); head.add(cap3); cap3.position.set(0, 0.46, -0.10); cap3.rotation.x = -0.13;
      const w = 0.93 * F.wide, g = new T.SphereGeometry(1, 96, 40, 0, TAU, 0, PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), seam = Math.pow(Math.abs(Math.cos(a * 3)), 40) * 0.012 * Math.min(1, Math.hypot(x, z) * 3), wr = (noise(x * 4, y * 5, z * 4) - 0.5) * 0.03 * y; const k = 1 - seam + wr, sq = 1 + 0.10 * Math.sin(y * PI) ; p.setXYZ(i, x * k * w * sq, y * 0.80 * k, z * k * 1.09 * sq); } g.computeVertexNormals(); add(cap3, g, cm);
      add(cap3, new T.TorusGeometry(1, 0.026, 10, 90), dk, 0, 0.015, 0, PI / 2).scale.set(w * 1.005, 1.095, 1.6); add(cap3, new T.SphereGeometry(0.055, 16, 10), dk, 0, 0.80, 0).scale.y = 0.5;
      const bg = new T.BufferGeometry(), bp = [], bi = [], BA = 40, BR = 10; for (let sd = 0; sd < 2; sd++) for (let i = 0; i <= BR; i++) for (let j = 0; j <= BA; j++) { const a = lerp(-1.02, 1.02, j / BA), r = i / BR, out = 0.60 * Math.pow(Math.cos(a / 1.02 * PI / 2), 0.55) * r, x = Math.sin(a) * w * (1.0 + 0.02 * r), z = Math.cos(a) * 1.09 + out; bp.push(x, -0.02 - x * x * 0.22 * (0.4 + r) - r * 0.10 - (sd ? 0.035 : 0), z); }
      const BW = BA + 1, off = (BR + 1) * BW; for (let sd = 0; sd < 2; sd++) for (let i = 0; i < BR; i++) for (let j = 0; j < BA; j++) { const a = sd * off + i * BW + j, b = a + 1, c = a + BW, d = c + 1; sd ? bi.push(a, b, c, b, d, c) : bi.push(a, c, b, b, c, d); } for (let j = 0; j < BA; j++) { const a = BR * BW + j, b = a + 1, c = off + a, d = c + 1; bi.push(a, c, b, b, c, d); }
      bg.setAttribute('position', new T.Float32BufferAttribute(bp, 3)); bg.setIndex(bi); bg.computeVertexNormals(); add(cap3, bg, dk);
      const pc = document.createElement('canvas'); pc.width = pc.height = 128; const q = pc.getContext('2d'); q.fillStyle = '#f3ead2'; q.beginPath(); q.arc(64, 64, 62, 0, TAU); q.fill(); q.strokeStyle = L.style === 'cap' ? '#55691f' : '#8d4a14'; q.lineWidth = 7; q.beginPath(); q.arc(64, 64, 54, 0, TAU); q.stroke(); q.fillStyle = q.strokeStyle;
      if (L.style === 'cap') { q.beginPath(); q.moveTo(64, 104); q.quadraticCurveTo(58, 70, 64, 56); q.stroke(); q.beginPath(); q.ellipse(46, 54, 22, 11, 0.6, 0, TAU); q.ellipse(83, 46, 22, 11, -0.7, 0, TAU); q.fill(); } else { for (let i = 0; i < 8; i++) { q.save(); q.translate(64, 64); q.rotate(i / 8 * TAU); q.fillRect(-8, -40, 16, 18); q.restore(); } q.lineWidth = 15; q.beginPath(); q.arc(64, 64, 22, 0, TAU); q.stroke(); }
      const pt = new T.CanvasTexture(pc); pt.encoding = T.sRGBEncoding; const pm = add(cap3, new T.CircleGeometry(0.2, 40), new T.MeshStandardMaterial({ map: pt, roughness: 0.8, transparent: true }), 0, 0.34, 1.085, -0.36); pm.castShadow = false;
    }
    if (L.goggles || L.style === 'capbraids' || L.outfit === 'engineer') {
      const gg = new T.Group(), eng = L.outfit === 'engineer', hi = L.style === 'capbraids'; head.add(gg); gg.position.set(0, hi ? 0.70 : eng ? 0.66 : 0.70, hi ? 0.99 : eng ? 0.80 : 0.82); gg.rotation.x = hi ? -0.45 : -0.68;
      const fr = eng ? mat(0xffb35e, { roughness: 0.4 }) : mat(0x3a2c22, { roughness: 0.55 }), glass = new T.MeshPhysicalMaterial({ color: lin(eng ? 0xfff0c0 : 0x59c8d8), roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.55, envMapIntensity: 2.2 });
      if (!hi) for (const s of [-1, 1]) { add(gg, new T.CylinderGeometry(0.225, 0.25, 0.13, 40, 1, true), Object.assign(fr.clone(), { side: T.DoubleSide }), s * 0.27, 0, 0.04, PI / 2, 0, 0).rotation.y = s * 0.2; add(gg, new T.TorusGeometry(0.225, 0.03, 12, 44), metal(eng ? 0xc8ced6 : 0xc09a58), s * 0.27, 0, 0.11, 0, s * 0.2); const gl = add(gg, new T.SphereGeometry(0.225, 32, 14, 0, TAU, 0, 0.9), glass, s * 0.27, 0, -0.03, PI / 2); gl.castShadow = false; }
      if (!hi) { add(gg, new T.BoxGeometry(0.1, 0.05, 0.05), metal(0xc09a58), 0, 0, 0.09); const pts = []; for (let i = 0; i <= 30; i++) { const a = lerp(0.5, TAU - 0.5, i / 30); const d = new T.Vector3(Math.sin(a), 0.50 + 0.12 * Math.cos(a), Math.cos(a)).normalize(), t = cast(f, 0, 0.1, -0.05, d.x, d.y, d.z) + 0.13; pts.push(new T.Vector3(d.x * t, 0.1 + d.y * t, -0.05 + d.z * t)); } const sg = add(head, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 80, 0.055, 8), mat(0x2a2420, { roughness: 0.9 })); sg.castShadow = false; }
    }
    if (L.style === 'messybun') { const pts = []; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, d = new T.Vector3(Math.sin(a), 0.72 + 0.30 * Math.cos(a), Math.cos(a)).normalize(), t = cast(f, 0, 0.1, -0.05, d.x, d.y, d.z) + 0.075; pts.push(new T.Vector3(d.x * t, 0.1 + d.y * t, -0.05 + d.z * t)); } const c = new T.CatmullRomCurve3(pts, true); for (let k = 0; k < 3; k++) { const b = add(head, new T.TubeGeometry(c, 140, 0.05, 10, true), mat([0xd9553a, 0xe8683f, 0xc94a34][k], { roughness: 0.85 })); b.position.set(0, (k - 1) * 0.062, (1 - k) * 0.022); } }
    if (L.headset) {
      const dk = mat(0x20262f, { roughness: 0.45, envMapIntensity: 1 }), pts = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * PI, d = new T.Vector3(Math.cos(a), Math.sin(a) * 1.05, -0.02).normalize(), t = cast(f, 0, 0.1, -0.05, d.x, d.y, d.z) + 0.12; pts.push(new T.Vector3(d.x * t, 0.1 + d.y * t, -0.05 + d.z * t)); }
      const bd = add(head, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 70, 0.05, 12), dk); bd.scale.z = 1.0;
      for (const s of [-1, 1]) { const x = s * 0.93 * F.wide; add(head, new T.CylinderGeometry(0.235, 0.25, 0.12, 40), dk, x, 0.0, -0.06, 0, 0, PI / 2); add(head, new T.TorusGeometry(0.19, 0.07, 14, 40), mat(0x3a4350, { roughness: 0.8 }), x - s * 0.08, 0.0, -0.06, 0, PI / 2); add(head, new T.TorusGeometry(0.2, 0.014, 10, 44), mat(L.trim, { emissive: lin(L.trim).multiplyScalar(0.6) }), x + s * 0.062, 0.0, -0.06, 0, PI / 2); add(head, new T.CylinderGeometry(0.1, 0.12, 0.03, 30), metal(0x8d99a8), x + s * 0.07, 0, -0.06, 0, 0, PI / 2); }
      add(head, new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(-0.98, -0.08, 0.02), new T.Vector3(-0.95, -0.32, 0.42), new T.Vector3(-0.68, -0.52, 0.86), new T.Vector3(-0.36, -0.56, 1.08)]), 40, 0.02, 10), dk); const mc = add(head, new T.SphereGeometry(0.075, 24, 16), mat(0x14181e, { roughness: 0.95 }), -0.32, -0.56, 1.10); mc.scale.set(1.25, 0.85, 0.85);
    }
    if (L.glasses) {
      const fm = mat(L.glasses, { roughness: 0.28, metalness: 0.25, envMapIntensity: 1.2 }), gm = new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.10, roughness: 0.02, envMapIntensity: 2.5, depthWrite: false });
      const sq = id === 'sol', shp = (r) => { const s = new T.Shape(); for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU, c = Math.cos(a), q = Math.sin(a), e = sq ? 0.55 : 0.88, x = Math.sign(c) * Math.pow(Math.abs(c), e) * r * 1.04, y = Math.sign(q) * Math.pow(Math.abs(q), e) * r * (sq ? 0.76 : 0.92); s[i ? 'lineTo' : 'moveTo'](x, y); } return s; };
      const gs = new T.Group(); head.add(gs); gs.position.set(0, EY - 0.005, 1.045);
      for (const s of [-1, 1]) { const fr = shp(0.262); fr.holes.push(shp(0.232)); const g3 = new T.ExtrudeGeometry(fr, { depth: 0.022, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 2, curveSegments: 4 }); add(gs, g3, fm, s * 0.335, 0, -0.02, 0, s * 0.10); const ln = add(gs, new T.ShapeGeometry(shp(0.235)), gm, s * 0.335, 0, -0.005, 0, s * 0.10); ln.castShadow = false;
        add(head, new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(s * 0.59, 0.13, 1.01), new T.Vector3(s * 0.72, 0.13, 0.80), new T.Vector3(s * 0.90 * F.wide, 0.11, 0.2), new T.Vector3(s * 0.91 * F.wide, 0.10, -0.12)]), 30, 0.017, 8), fm); }
      add(head, new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(-0.085, 0.09, 1.045), new T.Vector3(0, 0.125, 1.065), new T.Vector3(0.085, 0.09, 1.045)]), 16, 0.016, 8), fm);
    }
    if (L.earrings) for (const s of [-1, 1]) { const x = s * 0.875 * F.wide; id === 'marlo' ? add(head, new T.TorusGeometry(0.10, 0.014, 10, 40), metal(L.earrings), x, -0.33, -0.05, 0, 0.5) : (add(head, new T.SphereGeometry(0.036, 20, 14), metal(L.earrings), x, -0.215, -0.03), id === 'kessa' && add(head, new T.ConeGeometry(0.045, 0.16, 16), metal(L.earrings), x, -0.33, -0.03)); }
    if (L.helmet) {
      const gl = add(head, new T.SphereGeometry(1.52, 64, 48), new T.MeshPhysicalMaterial({ color: lin(0xcfeaff), transparent: true, opacity: 0.10, roughness: 0.02, metalness: 0, envMapIntensity: 2.6, depthWrite: false }), 0, -0.14, -0.06); gl.castShadow = gl.receiveShadow = false; gl.renderOrder = 5;
      const shell = new T.SphereGeometry(1.56, 64, 40, PI * 0.93, PI * 1.14, 0, PI * 0.80), hs = add(head, shell, mat(0xe3e8ee, { roughness: 0.35, side: T.DoubleSide }), 0, -0.14, -0.06); hs.castShadow = false;
      for (const s of [-1, 1]) { add(head, new T.CylinderGeometry(0.19, 0.23, 0.16, 36), metal(0xa9b4c0), s * 1.52, -0.05, -0.12, 0, 0, PI / 2); add(head, new T.SphereGeometry(0.07, 18, 12), new T.MeshBasicMaterial({ color: 0xfff3d0 }), s * 1.33, 0.75, 0.30); add(head, new T.CylinderGeometry(0.1, 0.13, 0.22, 24), mat(0x39424e), s * 1.33, 0.75, 0.19, PI / 2); }
    }
    root.traverse(o => { if (o.isMesh && o.material.transparent) o.castShadow = false; });
    if (L.kid) { root.scale.setScalar(0.93); root.position.y = -0.12; }
    else if (L.style === 'puff' || L.style === 'messybun') { root.scale.setScalar(0.93); root.position.y = -0.16; }
    else if (L.helmet) { root.scale.setScalar(0.88); root.position.y = -0.10; }
    root.userData = { L, U, head, body, jaw: jawG, brows: hair.brows, beard: hair.beard };
    return root;
  }

  /* A little photo studio for reflections: soft boxes round a dark room. */
  function studio() {
    const s = new T.Scene(), box = (c, k, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    s.add(new T.Mesh(new T.SphereGeometry(20, 24, 16), new T.MeshBasicMaterial({ color: 0x1b2433, side: T.BackSide })));
    box(0xfff1df, 7, 5, 6, -7, 5, 8); box(0xbfd8ff, 2.2, 3, 8, 9, 1, 5); box(0xffffff, 3, 8, 3, 0, 11, 0); box(0x86b6ff, 2, 4, 8, 7, 2, -9); box(0x33251c, 1, 18, 18, 0, -10, 0);
    const g = new T.PMREMGenerator(renderer), rt = g.fromScene(s, 0.03); g.dispose(); return rt.texture;
  }

  H.init = function () {
    T = window.THREE; if (!T) return false;
    try {
      canvas = document.createElement('canvas'); canvas.className = 'person3d';
      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.98;
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
      scene = new T.Scene(); scene.environment = studio();
      camera = new T.PerspectiveCamera(22, 1, 0.1, 100); camera.position.set(0, -0.35, 10.6); camera.lookAt(0, -0.48, 0);
      const key = new T.DirectionalLight(0xfff0de, 1.38); key.position.set(-3.2, 3.4, 5.2); scene.add(key);
      key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -3.4, near: 1, far: 14 }); key.shadow.bias = -0.0012; key.shadow.normalBias = 0.025; key.shadow.radius = 4;
      scene.add(new T.HemisphereLight(0xa8c0f0, 0x2a1a20, 0.42));
      rim = new T.DirectionalLight(0x5ef0ff, 2.6); rim.position.set(4, 2.4, -4.2); scene.add(rim);
      const rim2 = new T.DirectionalLight(0xffb070, 1.3); rim2.position.set(-4, 1.5, -3.4); scene.add(rim2);
      H.ready = true; warm();
    } catch (e) { H.ready = false; if (window.console) console.warn('3D portraits off:', e); }
    return H.ready;
  };
  /* Sculpt everyone in the background, one at a time, so nobody has to wait for a face. */
  function warm() {
    const todo = ['oduya', 'ark', 'reyes', 'pip', 'kessa', 'tomas'].concat(Object.keys(LOOKS)), idle = window.requestIdleCallback ? fn => window.requestIdleCallback(fn, { timeout: 900 }) : fn => setTimeout(fn, 400);
    let rt = null;
    // Sculpt, then draw once off-screen: that sends it to the graphics card early.
    const next = () => { const id = todo.shift(); if (!id) { if (rt) rt.dispose(); return; } if (!built[id]) { make(id); prime(id); } idle(next); };
    const prime = id => {
      if (id === cur) return;
      rt = rt || new T.WebGLRenderTarget(8, 8); rt.texture.encoding = T.sRGBEncoding;
      const was = built[cur] && built[cur].visible; if (built[cur]) built[cur].visible = false;
      built[id].visible = true; renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); built[id].visible = false;
      if (built[cur]) built[cur].visible = was;
    };
    setTimeout(() => idle(next), 1500);
  }
  function make(id) { const p = built[id] = build(id); p.visible = false; scene.add(p); return p; }
  /* Put the character canvas inside `el`, sized to it. */
  H.mount = function (el) {
    if (!H.ready || !el) return false;
    if (canvas.parentNode !== el) { el.innerHTML = ''; el.appendChild(canvas); }
    holder = el; H.resize();
    return true;
  };
  H.resize = function () {
    if (!holder) return;
    const w = holder.clientWidth || 200, h = holder.clientHeight || 230;
    renderer.setSize(w, h, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  H.show = function (id) {
    if (!H.ready) return;
    if (!LOOKS[id]) id = 'ark';
    if (!built[id]) make(id);
    for (const k in built) built[k].visible = k === id;
    if (cur !== id) { st.pose = null; st.word = 0.6; st.lookT = { x: 0, y: 0 }; }
    cur = id;
    rim.color.setHex(LOOKS[id].trim);
  };
  /* The face to hold until told otherwise: one of FEEL. */
  H.feel = name => { st.feel = FEEL[name] ? name : 'calm'; };
  H.moods = Object.keys(FEEL);
  H.talking = on => { st.speaking = !!on; };
  H.word = () => { st.word = 1; st.shape = Math.random(); };
  H.level = v => { st.level = v; };     // real audio loudness 0..1 when a recording plays
  H.visible = () => !!(holder && holder.offsetParent && cur);
  H.ids = Object.keys(LOOKS);

  H.frame = function (dt) {
    if (!H.ready || !cur || !H.visible()) return;
    st.t += dt;
    const c = built[cur].userData, U = c.U, t = st.t, L = c.L;
    // Ease towards the mood's face. While they talk it breathes a little, so nobody looks frozen.
    const want = FEEL[st.feel], ps = st.pose || (st.pose = Object.assign({}, FEEL.calm)), live = 0.88 + 0.12 * Math.sin(t * 1.7);
    for (const k in want) ps[k] += ((FEEL.calm[k] + (want[k] - FEEL.calm[k]) * live) - ps[k]) * Math.min(1, dt * 5.5);
    const lids = c.lids || (c.lids = { up: U.uLid.value.y, low: U.uLid.value.z });
    // Mouth: real loudness when we have it, otherwise syllable-like motion while speaking.
    let target = 0;
    if (st.level !== null && st.level !== undefined) target = Math.min(1, st.level * 2.4);
    else if (st.speaking) target = 0.16 + 0.55 * Math.max(0, Math.sin(t * 15.5) * 0.6 + Math.sin(t * 9.1 + 1.3) * 0.4) + st.word * 0.25;
    st.talk += (target - st.talk) * Math.min(1, dt * 18);
    st.word = Math.max(0, st.word - dt * 3);
    const o = st.talk, sh = Math.sin(t * 5.3 + (st.shape || 0) * 6), act = smooth(0.02, 0.2, o);
    st.oo += ((sh > 0.35 ? 0.8 : 0) * act - st.oo) * Math.min(1, dt * 12); st.wide += ((sh < -0.3 ? 0.7 : 0) * act - st.wide) * Math.min(1, dt * 12);
    const open = o * 0.6 * ps.jaw, rest = (L.mood || 0) * (ps.smile < 0 ? Math.max(0, 1 + ps.smile * 2) : 1);
    U.uFace.value.set(open, clamp((rest + ps.smile) * (1 - act * 0.3), -1, 1.25), st.oo, st.wide);
    c.jaw.position.set(0, -open * 0.27, -open * 0.09);
    if (c.beard) c.beard.position.set(0, -open * 0.20, -open * 0.05);
    // Blinks.
    st.nextBlink -= dt;
    if (st.nextBlink <= 0) { st.blink = 0.17; st.nextBlink = 2.2 + Math.random() * 3.2; }
    let lid = 0; if (st.blink > 0) { st.blink -= dt; lid = Math.sin(clamp(1 - st.blink / 0.17, 0, 1) * PI); }
    // Eyes glance around, mostly at you.
    st.nextLook -= dt;
    if (st.nextLook <= 0) { st.nextLook = 0.7 + Math.random() * 2.2; st.lookT = Math.random() < 0.6 ? { x: 0, y: 0 } : { x: (Math.random() - 0.5) * 0.5, y: (Math.random() - 0.5) * 0.22 }; }
    st.look.x += (st.lookT.x - st.look.x) * Math.min(1, dt * 14); st.look.y += (st.lookT.y - st.look.y) * Math.min(1, dt * 14);
    c.head.rotation.y = Math.sin(t * 0.45) * 0.09 + st.look.x * 0.28;
    c.head.rotation.x = Math.sin(t * 0.6) * 0.025 - st.word * 0.035 + (st.speaking ? 0.02 : 0) + ps.nod;
    c.head.rotation.z = Math.sin(t * 0.37) * 0.03 + ps.tilt;
    U.uGaze.value.set(st.look.x - c.head.rotation.y * 0.8, st.look.y + c.head.rotation.x * 0.8 - 0.02 + ps.look);      // eyes stay on you as the head turns
    U.uLid.value.x = clamp(Math.max(lid, (L.mood || 0) * 0.08 - st.look.y * 0.4), 0, 1);
    U.uLid.value.y = lids.up * ps.eye; U.uLid.value.z = lids.low * ps.low;
    U.uBrow.value.set(st.word * 0.028 + (st.speaking ? 0.008 : 0) + ps.lift, ps.inner);
    c.body.scale.y = 1 + Math.sin(t * 1.5) * 0.006;
    c.head.position.y = Math.sin(t * 1.5) * 0.01;
    renderer.render(scene, camera);
  };
  SG.People = H;
})();
