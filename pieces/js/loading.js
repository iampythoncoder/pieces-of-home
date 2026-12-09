/* PIECES OF HOME — the loading screen.
 * Drawn on a 2D canvas before three.js has loaded, so it starts at once.
 * A short film that is also the loading bar:
 *   1. black, then stars and a nebula
 *   2. Earth, whole and turning (day and night, clouds, a rim of air)
 *   3. Hammer streaks in; the impact cracks Earth into 28 shards around its hot core
 *   4. as the game loads, the Loom pulls the shards home one by one and its ring assembles
 *   5. ring flash, Earth whole again, then the canvas fades into the 3D title screen
 * After the first visit (localStorage 'pieces-loader-seen') it starts at step 4.
 *
 * main.js uses: L.init(canvas), L.resize(), L.draw(dt) → true once the ending has played,
 * L.finish() (first call = loading done, play on to the end; any later call = skip now),
 * and the fields L.progress (0..1) and L.status.
 * Heavy painting (Earth map, clouds, shard cut) is sliced across frames, so the
 * first frame is instant and the frame rate holds on slow machines. */
(function () {
  'use strict';
  const SG = window.SG = window.SG || {};
  const L = { progress: 0, status: 'Waking the Ark', storyTime: 0 };   // storyTime: read-only, for testing

  const N = 28, TAU = Math.PI * 2, SEEN_KEY = 'pieces-loader-seen';
  const TW = 1024, TH = 512, TWM = TW - 1, CW = 512, CH = 256, CWM = CW - 1;
  const DISPLAY = '"Chakra Petch", "IBM Plex Sans", system-ui, sans-serif';
  const MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';
  const CYAN = '94,240,255', AMBER = '255,186,84';
  // Sunlight in view space (x right, y up, z toward us): from the upper left.
  const SUN = (() => { const x = -0.78, y = 0.32, z = 0.54, l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; })();
  const HIT = [0.46, -0.36];                 // where Hammer strikes, in planet radii (y down)
  const RING = { r: 1.4, fy: 0.27, tilt: -0.32 };
  const RCT = Math.cos(RING.tilt), RST = Math.sin(RING.tilt);
  const TILT = 0.38, PITCH = 0.3;            // Earth's axis leans right, north pole tipped toward us
  const SPIN = 0.085, CLOUD_DRIFT = 0.014, ROT0 = 0.35;
  const SEP = 0.3;                           // seconds from impact until the shards fly apart
  const CORE_R = 0.8;
  const FULL = { full: true, eIn0: 0.35, eIn1: 1.7, ast0: 2.1, hit: 3.4, re0: 5.0, reDur: 2.1, fly: 0.85, out0: 0.6, out1: 1.7 };
  const SHORT = { full: false, re0: 0.45, reDur: 2.9, fly: 0.8, out0: 0.45, out1: 1.35 };
  const CAPTIONS = [
    [0.8, 2.95, ['They saw Hammer coming.', 'Everyone made it to the Ark.']],
    [3.95, 5.1, ['Earth broke into 28 pieces.']],
    [5.3, 7.4, ['Now the Loom pulls them home.']],
  ];

  /* ---------- helpers ---------- */
  const sat = x => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smooth = (a, b, x) => { const k = sat((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  const mix = (a, b, k) => a + (b - a) * k;
  const easeOut = k => 1 - (1 - k) * (1 - k) * (1 - k);
  const easeIO = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const c255 = v => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* 3D value noise: sampled on the sphere, so maps have no seam and no pinched poles. */
  const PERM = new Uint8Array(512), VAL = new Float32Array(256);
  (function () {
    const R = rng(1234), p = [];
    for (let i = 0; i < 256; i++) { p.push(i); VAL[i] = R(); }
    for (let i = 255; i > 0; i--) { const j = (R() * (i + 1)) | 0, t = p[i]; p[i] = p[j]; p[j] = t; }
    for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  })();
  function vn(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const X = xi & 255, Y = yi & 255, Z = zi & 255;
    const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z, B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
    const a0 = VAL[PERM[AA]], b0 = VAL[PERM[BA]], c0 = VAL[PERM[AB]], d0 = VAL[PERM[BB]];
    const a1 = VAL[PERM[AA + 1]], b1 = VAL[PERM[BA + 1]], c1 = VAL[PERM[AB + 1]], d1 = VAL[PERM[BB + 1]];
    const x00 = a0 + (b0 - a0) * u, x10 = c0 + (d0 - c0) * u, x01 = a1 + (b1 - a1) * u, x11 = c1 + (d1 - c1) * u;
    const y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
    return y0 + (y1 - y0) * w;
  }
  function fbm(x, y, z, oct) {
    let s = 0, a = 0.5, n = 0;
    for (let o = 0; o < oct; o++) { s += a * vn(x, y, z); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; z = z * 2.03 + 9.2; }
    return s / n;
  }

  /* ---------- state ---------- */
  let cvs = null, ctx = null, W = 1, H = 1, dpr = 1, mq = null;
  let T = FULL, t = 0, st = 0;              // real time, and story time (which waits for assets)
  let loaded = false, loadedAt = 0, skipT = -1, endT = -1, done = false, lastOp = -1;
  let progShown = 0, discRes = 400;
  const cam = { x: 0, y: 0, u: 1 };         // planet centre (CSS px) and CSS px per planet radius
  let sky = null, skyDirty = true, nebula = null, twinkles = [];
  let glint = null, dotEmber = null, dotCyan = null, dotWhite = null, haloCv = null, coreCv = null, astCv = null, atmoCv = null;
  let tex = null, cloud = null, lut = null, earthCv = null, earthCx = null, earthImg = null, earth32 = null;
  let labels = null, shards = [], order = [];
  let earthReady = false, assetsReady = false, frozen = false;
  let rotFreeze = ROT0, crotFreeze = ROT0;
  let started = 0, lastStart = -9, lastLock = -9, hitFx = false, sepFx = false;
  let parts = [];
  let statusNow = '', statusPrev = '', statusT = -9, statusPrevT = -9;
  const jobs = [];

  const reducedMotion = () => !!((mq && mq.matches) || document.documentElement.classList.contains('reduce'));
  function layout() { const r = Math.max(60, Math.min(W * 0.25, H * 0.225)); return { x: W / 2, y: H * 0.455, r }; }
  function saveSeen() { try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) { /* private mode */ } }

  /* ================= BACKGROUND WORK (sliced across frames) ================= */
  function runJobs(budget) {
    const t0 = performance.now();
    while (jobs.length) {
      let r;
      try { r = jobs[0].next(); } catch (e) { console.error('Loader:', e); r = { done: true }; }
      if (r.done) jobs.shift();
      if (performance.now() - t0 > budget) break;
    }
  }

  /* A soft nebula, painted small and stretched (it is blurry anyway). */
  function* jobNebula() {
    const NW = 256, NH = 144, c = mk(NW, NH), g = c.getContext('2d'), img = g.createImageData(NW, NH), d = img.data;
    for (let y = 0; y < NH; y++) {
      for (let x = 0; x < NW; x++) {
        const u = x / NW, v = y / NH;
        const w = vn(u * 3 + 1.3, v * 1.7 + 7.1, 4.2);
        const n = fbm(u * 3.4 + w * 1.5, v * 1.9 + w * 0.9, 1.7, 4);
        const band = Math.exp(-Math.pow((v - (0.12 + u * 0.7)) / 0.27, 2));
        let dens = smooth(0.4, 0.78, n) * (0.2 + 0.8 * band);
        dens *= 0.5 + 0.5 * smooth(0.3, 0.62, vn(u * 9 + 2, v * 5, 2.2));
        const hue = smooth(0.3, 0.7, vn(u * 2.1 + 5, v * 1.6, 8.8));
        const k = (y * NW + x) * 4;
        d[k] = mix(84, 16, hue) * dens; d[k + 1] = mix(36, 84, hue) * dens; d[k + 2] = mix(132, 122, hue) * dens; d[k + 3] = 255;
      }
      if ((y & 15) === 15) yield;
    }
    g.putImageData(img, 0, 0);
    nebula = c; skyDirty = true;
  }

  /* Earth's surface as an equirectangular map, packed as r | g << 8 | b << 16 | meta << 24,
   * where meta = city lights (0..127) | 128 for open ocean (it gets the sun glint). */
  function* jobTexture() {
    tex = new Uint32Array(TW * TH);
    let src = null;
    try {
      const M = SG.EarthMap;
      // The sliced painter keeps the film smooth while the map is drawn.
      if (M && typeof M.paintSteps === 'function') src = yield* M.paintSteps(TW, TH);
      else if (M && typeof M.paint === 'function') { src = M.paint(TW, TH); if (src && !src.width && src.canvas) src = src.canvas; }
    } catch (e) { console.warn('Loader: SG.EarthMap.paint failed; using the built-in painter.', e); src = null; }
    if (src && src.width > 0 && src.height > 0) {
      let data = null;
      try {
        if (typeof ImageData !== 'undefined' && src instanceof ImageData) { const c0 = mk(src.width, src.height); c0.getContext('2d').putImageData(src, 0, 0); src = c0; }
        const c = mk(TW, TH), g = c.getContext('2d'); g.drawImage(src, 0, 0, TW, TH); data = g.getImageData(0, 0, TW, TH).data;
      } catch (e) { data = null; }
      if (data) { yield; yield* classifyMap(data); return; }
    }
    yield* paintEarth();
  }
  function* classifyMap(d) {
    for (let y = 0; y < TH; y++) {
      const lat = (0.5 - (y + 0.5) / TH) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat), A = Math.abs(lat) / (Math.PI / 2);
      for (let x = 0; x < TW; x++) {
        const k = (y * TW + x) * 4, r = d[k], g = d[k + 1], b = d[k + 2];
        const ice = r > 190 && g > 190 && b > 190, ocean = !ice && b > r + 14 && b >= g - 6;
        let li = 0;
        if (!ocean && !ice && A < 0.72) {
          const lon = (x + 0.5) / TW * TAU, px = cl * Math.cos(lon), pz = cl * Math.sin(lon);
          const q = vn(px * 95 + 3.3, sl * 95 + 1.1, pz * 95 + 8.8), pop = vn(px * 7 + 2, sl * 7 + 6, pz * 7 + 1);
          li = Math.pow(sat((q - 0.58) / 0.3), 1.5) * smooth(0.4, 0.7, pop) * (g > r * 0.9 ? 1 : 0.3);
        }
        tex[y * TW + x] = r | (g << 8) | (b << 16) | (((ocean ? 128 : 0) | Math.round(li * 127)) << 24);
      }
      if ((y & 15) === 15) yield;
    }
  }
  /* The built-in painter: continents from warped noise, sea level set so ~30% is land,
   * biomes from latitude and rainfall, ice caps, city lights. */
  function* paintEarth() {
    const LW = 512, LH = 256, cont = new Float32Array(LW * LH), lc = new Float32Array(LW), ls = new Float32Array(LW);
    for (let x = 0; x < LW; x++) { const a = (x + 0.5) / LW * TAU; lc[x] = Math.cos(a); ls[x] = Math.sin(a); }
    const hist = new Float32Array(512); let tot = 0;
    for (let y = 0; y < LH; y++) {
      const lat = (0.5 - (y + 0.5) / LH) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
      for (let x = 0; x < LW; x++) {
        const px = cl * lc[x], pz = cl * ls[x];
        const w = vn(px * 1.8 + 11.3, sl * 1.8 + 3.1, pz * 1.8 + 7.7) - 0.5;
        const v = fbm(px * 1.5 + w * 1.1 + 3.3, sl * 1.5 - w * 0.7 + 1.1, pz * 1.5 + w * 0.9 + 5.5, 5);
        cont[y * LW + x] = v; hist[Math.min(511, Math.max(0, (v * 512) | 0))] += cl; tot += cl;
      }
      if ((y & 3) === 3) yield;
    }
    let acc = 0, thr = 0.5;
    for (let i = 0; i < 512; i++) { acc += hist[i]; if (acc >= tot * 0.69) { thr = (i + 0.5) / 512; break; } }
    const MW = 128, MH = 64, moist = new Float32Array(MW * MH); let mlo = 1, mhi = 0;
    for (let y = 0; y < MH; y++) {
      const lat = (0.5 - (y + 0.5) / MH) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
      for (let x = 0; x < MW; x++) {
        const a = (x + 0.5) / MW * TAU, m = fbm(cl * Math.cos(a) * 2.2 + 40, sl * 2.2 + 12, cl * Math.sin(a) * 2.2 + 3, 3);
        moist[y * MW + x] = m; if (m < mlo) mlo = m; if (m > mhi) mhi = m;
      }
    }
    for (let i = 0; i < moist.length; i++) moist[i] = (moist[i] - mlo) / Math.max(1e-6, mhi - mlo);
    yield;
    const tc = new Float32Array(TW), ts = new Float32Array(TW);
    for (let x = 0; x < TW; x++) { const a = (x + 0.5) / TW * TAU; tc[x] = Math.cos(a); ts[x] = Math.sin(a); }
    const bil = (arr, w, h, fx, fy) => {
      let x0 = Math.floor(fx); const wx = fx - x0; x0 = ((x0 % w) + w) % w; const x1 = (x0 + 1) % w;
      const y0 = Math.max(0, Math.min(h - 1, Math.floor(fy))), y1 = Math.min(h - 1, y0 + 1), wy = sat(fy - Math.floor(fy));
      return (arr[y0 * w + x0] * (1 - wx) + arr[y0 * w + x1] * wx) * (1 - wy) + (arr[y1 * w + x0] * (1 - wx) + arr[y1 * w + x1] * wx) * wy;
    };
    for (let y = 0; y < TH; y++) {
      const lat = (0.5 - (y + 0.5) / TH) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat), A = Math.abs(lat) / (Math.PI / 2);
      const fy = (y + 0.5) / TH * LH - 0.5, my = (y + 0.5) / TH * MH - 0.5;
      const desertBand = 0.62 * Math.exp(-Math.pow((A - 0.27) / 0.13, 2));
      for (let x = 0; x < TW; x++) {
        const px = cl * tc[x], pz = cl * ts[x];
        const det = vn(px * 22 + 1.7, sl * 22 + 9.2, pz * 22 + 4.4);
        const h = bil(cont, LW, LH, (x + 0.5) / TW * LW - 0.5, fy) + (det - 0.5) * 0.03 - thr;
        const m = bil(moist, MW, MH, (x + 0.5) / TW * MW - 0.5, my);
        let r, g, b, meta = 0;
        if (h > 0) {
          const e = sat(h / 0.13);
          const dry = smooth(0.42, 0.75, desertBand + (0.55 - m) * 0.95 - e * 0.15);
          const lush = sat(1.25 - m * 1.5);
          r = mix(30, 98, lush); g = mix(68, 108, lush); b = mix(30, 54, lush);
          r = mix(r, 206, dry); g = mix(g, 174, dry); b = mix(b, 122, dry);
          const tun = smooth(0.56, 0.72, A); r = mix(r, 118, tun); g = mix(g, 110, tun); b = mix(b, 94, tun);
          const rk = smooth(0.5, 0.95, e) * 0.6; r = mix(r, 124, rk); g = mix(g, 110, rk); b = mix(b, 96, rk);
          const sn = smooth(0.84, 1.0, e + A * 0.25) * smooth(0.6, 0.9, e); r = mix(r, 236, sn); g = mix(g, 240, sn); b = mix(b, 244, sn);
          const v = 0.86 + det * 0.28; r *= v; g *= v; b *= v;
          if (A < 0.72) {
            const q = vn(px * 95 + 3.3, sl * 95 + 1.1, pz * 95 + 8.8);
            let li = Math.pow(sat((q - 0.56) / 0.3), 1.5) * smooth(0.3, 0.7, m) * (1 - dry * 0.85) * (1 - tun);
            if (h < 0.02) li *= 1.7;
            meta = Math.min(127, Math.round(li * 127));
          }
        } else {
          const dp = sat(-h / 0.11), deep = smooth(0.12, 0.85, dp), shelf = 1 - smooth(0, 0.14, dp);
          r = mix(13, 5, deep); g = mix(52, 24, deep); b = mix(110, 66, deep);
          r = mix(r, 34, shelf); g = mix(g, 112, shelf); b = mix(b, 150, shelf);
          const v = 0.94 + det * 0.12; r *= v; g *= v; b *= v;
          meta = 128;
        }
        const iceK = h > 0 ? smooth(0.74, 0.79, A + (det - 0.5) * 0.1) : smooth(0.83, 0.89, A + (det - 0.5) * 0.1);
        if (iceK > 0) { r = mix(r, 232, iceK); g = mix(g, 240, iceK); b = mix(b, 247, iceK); if (iceK > 0.5) meta = 0; }
        tex[y * TW + x] = c255(r) | (c255(g) << 8) | (c255(b) << 16) | (meta << 24);
      }
      if ((y & 7) === 7) yield;
    }
  }

  /* Clouds: streaky bands, thicker at the equator and mid-latitudes, thin over the deserts. */
  function* jobClouds() {
    cloud = new Uint8Array(CW * CH);
    for (let y = 0; y < CH; y++) {
      const lat = (0.5 - (y + 0.5) / CH) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat), A = Math.abs(lat) / (Math.PI / 2);
      const band = 0.07 * Math.exp(-Math.pow(A / 0.1, 2)) - 0.07 * Math.exp(-Math.pow((A - 0.27) / 0.1, 2)) + 0.06 * Math.exp(-Math.pow((A - 0.62) / 0.12, 2));
      for (let x = 0; x < CW; x++) {
        const a = (x + 0.5) / CW * TAU, px = cl * Math.cos(a), pz = cl * Math.sin(a);
        const w = vn(px * 2 + 4, sl * 2 + 8, pz * 2 + 1) - 0.5;
        const n = fbm(px * 2.6 + w * 1.3 + 20, sl * 5.2 + 3, pz * 2.6 - w * 1.3, 4);
        cloud[y * CW + x] = Math.round(Math.pow(smooth(0.5, 0.73, n + band), 1.1) * 228);
      }
      if ((y & 7) === 7) yield;
    }
  }

  /* Per-pixel lookup for the Earth disc: where each pixel lands on the map, and its lighting
   * (sunlight, night side, dusk band, air haze at the rim, ocean glint). Rendering a frame
   * then only has to shift the map by the rotation. */
  function* jobLUT() {
    const D = discRes, n = D * D, h = D / 2;
    const U = new Int32Array(n), RT = new Int32Array(n), RC = new Int32Array(n);
    const day = new Uint8Array(n), night = new Uint8Array(n), fres = new Uint8Array(n), spec = new Uint8Array(n), twi = new Uint8Array(n), alpha = new Uint8Array(n);
    const list = [];
    const Lx = SUN[0], Ly = SUN[1], Lz = SUN[2];
    let hx = Lx, hy = Ly, hz = Lz + 1; const hl = Math.hypot(hx, hy, hz); hx /= hl; hy /= hl; hz /= hl;
    const ct = Math.cos(TILT), stl = Math.sin(TILT), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
    for (let py = 0; py < D; py++) {
      for (let px = 0; px < D; px++) {
        const x0 = (px + 0.5 - h) / h, y0 = -(py + 0.5 - h) / h, r = Math.hypot(x0, y0);
        const cov = (1 - r) * h + 0.5;
        if (cov <= 0) continue;
        const i = py * D + px;
        const rr = Math.min(r, 0.9995), f = r > 0 ? rr / r : 0, nx = x0 * f, ny = y0 * f, nz = Math.sqrt(1 - rr * rr);
        const ax = nx * ct - ny * stl, ay = nx * stl + ny * ct;     // undo the lean
        const by = ay * cp + nz * sp, bz = -ay * sp + nz * cp;      // undo the tip
        const lat = Math.asin(Math.max(-1, Math.min(1, by))), lon = Math.atan2(ax, bz);
        U[i] = Math.round((lon / TAU + 0.5) * TW * 16);
        const row = Math.min(TH - 1, Math.max(0, Math.floor((0.5 - lat / Math.PI) * TH)));
        RT[i] = row * TW; RC[i] = (row >> 1) * CW;
        const ndl = nx * Lx + ny * Ly + nz * Lz;
        day[i] = Math.round(255 * Math.min(1, smooth(-0.04, 0.45, ndl) * 0.82 + sat(ndl) * 0.3));
        night[i] = Math.round(255 * (1 - smooth(-0.32, -0.03, ndl)));
        twi[i] = Math.round(255 * 0.32 * Math.exp(-Math.pow((ndl - 0.02) / 0.07, 2)));
        fres[i] = Math.round(255 * Math.min(1, Math.pow(1 - nz, 2.4) * 1.1) * (0.2 + 0.8 * smooth(-0.3, 0.5, ndl)));
        spec[i] = Math.round(255 * Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), 90) * 0.5 * smooth(0, 0.25, ndl));
        alpha[i] = Math.round(255 * Math.min(1, cov));
        list.push(i);
      }
      if ((py & 31) === 31) yield;
    }
    earthCv = mk(D, D); earthCx = earthCv.getContext('2d'); earthImg = earthCx.createImageData(D, D); earth32 = new Uint32Array(earthImg.data.buffer);
    lut = { D, U, RT, RC, day, night, fres, spec, twi, alpha, list: Int32Array.from(list) };
  }

  /* The glow of air around the limb, brighter on the sunlit side, warm at the dusk line. */
  function* jobAtmo() {
    const S = 320, ext = 1.32, c = mk(S, S), g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
    const l2 = Math.hypot(SUN[0], SUN[1]), lx = SUN[0] / l2, ly = -SUN[1] / l2;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const X = ((x + 0.5) / S * 2 - 1) * ext, Y = ((y + 0.5) / S * 2 - 1) * ext, r = Math.hypot(X, Y);
        if (r < 0.86) continue;
        const facing = (X * lx + Y * ly) / r, lit = 0.16 + 0.84 * smooth(-0.55, 0.75, facing);
        let a = r < 1 ? smooth(0.88, 1.0, r) * 0.5 : Math.exp(-(r - 1) * 15) * 0.78 + Math.exp(-(r - 1) * 4.5) * 0.17;
        a *= lit * (1 - smooth(1.08, 1.3, r));
        const warm = 0.55 * Math.exp(-Math.pow((facing + 0.1) / 0.22, 2));
        const k = (y * S + x) * 4;
        d[k] = mix(98, 255, warm); d[k + 1] = mix(170, 150, warm); d[k + 2] = mix(255, 90, warm); d[k + 3] = c255(a * 255);
      }
      if ((y & 31) === 31) yield;
    }
    g.putImageData(img, 0, 0); atmoCv = c;
  }

  /* Cut the disc into 28 shards: a warped Voronoi pattern, with smaller pieces near the
   * impact. Labels are per pixel, so the shards tile exactly. For each shard: its bounding
   * box, distance to its broken edges, a heat-glow sprite, a side-wall sprite and a bevel. */
  function* jobShards() {
    const D = lut.D, h = D / 2, q = D / 440, R = rng(28);
    const SX = new Float32Array(N), SY = new Float32Array(N);
    const dens = (x, y) => 0.5 + 4 * Math.exp(-((x - HIT[0]) * (x - HIT[0]) + (y - HIT[1]) * (y - HIT[1])) / 0.2);
    let n = 0, guard = 0;
    while (n < N && guard++ < 60000) {
      const x = R() * 2 - 1, y = R() * 2 - 1; if (x * x + y * y > 0.9) continue;
      const w = dens(x, y); if (R() * 4.5 > w) continue;
      const md = (guard > 30000 ? 0.1 : 0.24) / Math.sqrt(w);
      let ok = true; for (let k = 0; k < n; k++) if ((SX[k] - x) * (SX[k] - x) + (SY[k] - y) * (SY[k] - y) < md * md) { ok = false; break; }
      if (ok) { SX[n] = x; SY[n] = y; n++; }
    }
    for (; n < N; n++) { SX[n] = R() * 1.2 - 0.6; SY[n] = R() * 1.2 - 0.6; }
    const G = 72;
    for (let it = 0; it < 3; it++) {
      const ax = new Float64Array(N), ay = new Float64Array(N), aw = new Float64Array(N);
      for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
        const x = (gx + 0.5) / G * 2 - 1, y = (gy + 0.5) / G * 2 - 1; if (x * x + y * y > 1) continue;
        let b = 0, bd = 1e9; for (let k = 0; k < N; k++) { const dd = (x - SX[k]) * (x - SX[k]) + (y - SY[k]) * (y - SY[k]); if (dd < bd) { bd = dd; b = k; } }
        const w = dens(x, y); ax[b] += x * w; ay[b] += y * w; aw[b] += w;
      }
      for (let k = 0; k < N; k++) if (aw[k] > 0) { SX[k] = ax[k] / aw[k]; SY[k] = ay[k] / aw[k]; }
      yield;
    }
    labels = new Int8Array(D * D).fill(-1);
    for (let py = 0; py < D; py++) {
      for (let px = 0; px < D; px++) {
        const i = py * D + px; if (!lut.alpha[i]) continue;
        let x = (px + 0.5 - h) / h, y = (py + 0.5 - h) / h;
        const wx = (vn(x * 2.4 + 3.1, y * 2.4 + 1.7, 0.5) - 0.5) * 0.22 + (vn(x * 11 + 7.7, y * 11 + 2.2, 1.5) - 0.5) * 0.06 + (vn(x * 38 + 1.1, y * 38 + 5.5, 2.5) - 0.5) * 0.02;
        const wy = (vn(x * 2.4 + 9.4, y * 2.4 + 5.3, 3.5) - 0.5) * 0.22 + (vn(x * 11 + 4.4, y * 11 + 8.8, 4.5) - 0.5) * 0.06 + (vn(x * 38 + 6.6, y * 38 + 2.2, 5.5) - 0.5) * 0.02;
        x += wx; y += wy;
        let b = 0, bd = 1e9; for (let k = 0; k < N; k++) { const dx = x - SX[k], dy = y - SY[k], dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; b = k; } }
        labels[i] = b;
      }
      if ((py & 7) === 7) yield;
    }
    const list = [];
    for (let k = 0; k < N; k++) list.push({ id: k, n: 0, sx: 0, sy: 0, minx: D, miny: D, maxx: -1, maxy: -1, tr: -1, lock: -1 });
    for (let py = 0; py < D; py++) for (let px = 0; px < D; px++) {
      const l = labels[py * D + px]; if (l < 0) continue;
      const s = list[l]; s.n++; s.sx += px; s.sy += py;
      if (px < s.minx) s.minx = px; if (px > s.maxx) s.maxx = px; if (py < s.miny) s.miny = py; if (py > s.maxy) s.maxy = py;
    }
    yield;
    const lab = (x, y) => (x < 0 || y < 0 || x >= D || y >= D ? -1 : labels[y * D + x]);
    const pad = Math.ceil(8 * q), MR = rng(77);
    for (const s of list) {
      if (!s.n) continue;
      s.cx = s.sx / s.n; s.cy = s.sy / s.n;
      s.x0 = s.minx - pad; s.y0 = s.miny - pad; s.w = s.maxx - s.minx + 1 + pad * 2; s.h = s.maxy - s.miny + 1 + pad * 2;
      const w = s.w, hh = s.h, dist = new Float32Array(w * hh), id = s.id;
      for (let yy = 0; yy < hh; yy++) for (let xx = 0; xx < w; xx++) {
        const gx = s.x0 + xx, gy = s.y0 + yy; let d0 = 1e6;
        if (lab(gx, gy) === id) {
          const a = lab(gx + 1, gy), b = lab(gx - 1, gy), c = lab(gx, gy + 1), e = lab(gx, gy - 1);
          if ((a >= 0 && a !== id) || (b >= 0 && b !== id) || (c >= 0 && c !== id) || (e >= 0 && e !== id)) d0 = 0;
        }
        dist[yy * w + xx] = d0;
      }
      for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; let v = dist[i];
        if (x > 0 && dist[i - 1] + 1 < v) v = dist[i - 1] + 1;
        if (y > 0) {
          if (dist[i - w] + 1 < v) v = dist[i - w] + 1;
          if (x > 0 && dist[i - w - 1] + 1.414 < v) v = dist[i - w - 1] + 1.414;
          if (x < w - 1 && dist[i - w + 1] + 1.414 < v) v = dist[i - w + 1] + 1.414;
        }
        dist[i] = v;
      }
      for (let y = hh - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x; let v = dist[i];
        if (x < w - 1 && dist[i + 1] + 1 < v) v = dist[i + 1] + 1;
        if (y < hh - 1) {
          if (dist[i + w] + 1 < v) v = dist[i + w] + 1;
          if (x < w - 1 && dist[i + w + 1] + 1.414 < v) v = dist[i + w + 1] + 1.414;
          if (x > 0 && dist[i + w - 1] + 1.414 < v) v = dist[i + w - 1] + 1.414;
        }
        dist[i] = v;
      }
      const hc = mk(w, hh), hi = hc.getContext('2d').createImageData(w, hh), hd = hi.data;
      const wc = mk(w, hh), wi = wc.getContext('2d').createImageData(w, hh), wd = wi.data;
      const bev = new Uint8Array(w * hh);
      for (let yy = 0; yy < hh; yy++) for (let xx = 0; xx < w; xx++) {
        const i = yy * w + xx, gx = s.x0 + xx, gy = s.y0 + yy, inside = lab(gx, gy) === id, dd = dist[i], k4 = i * 4;
        const a = inside ? Math.exp(-dd / (2.0 * q)) : 0.5 * Math.exp(-dd / (3.2 * q));
        if (a > 0.004) { hd[k4] = 255; hd[k4 + 1] = 105 + 140 * a * a; hd[k4 + 2] = 25 + 170 * a * a * a * a; hd[k4 + 3] = c255(a * 255); }
        if (inside) {
          const hot = Math.exp(-dd / (5 * q));
          wd[k4] = mix(46, 168, hot); wd[k4 + 1] = mix(22, 64, hot); wd[k4 + 2] = mix(14, 20, hot); wd[k4 + 3] = lut.alpha[gy * D + gx];
          bev[i] = Math.round(170 * Math.exp(-dd / (1.3 * q)));
        }
      }
      hc.getContext('2d').putImageData(hi, 0, 0); wc.getContext('2d').putImageData(wi, 0, 0);
      s.heat = hc; s.wall = wc; s.bev = bev;
      // Home, in planet radii (y down), and how it flies apart.
      s.hx = s.cx / h - 1; s.hy = s.cy / h - 1;
      const len = Math.hypot(s.hx, s.hy);
      let dx, dy;
      if (len < 0.05) { const a = MR() * TAU; dx = Math.cos(a); dy = Math.sin(a); } else { dx = s.hx / len; dy = s.hy / len; }
      const ix = s.hx - HIT[0], iy = s.hy - HIT[1], il = Math.hypot(ix, iy) + 1e-6, near = Math.exp(-il * il / 0.5);
      dx += ix / il * 0.7 * near; dy += iy / il * 0.7 * near;
      // Inner pieces come toward us (framing the core); outer ones scatter in depth.
      let dz = len < 0.42 ? 0.35 + MR() * 0.4 : (MR() - 0.45) * 1.2;
      const dl = Math.hypot(dx, dy, dz); s.dx = dx / dl; s.dy = dy / dl; s.dz = dz / dl;
      s.out = 0.36 + MR() * 0.36 + near * 0.25;
      s.spin = (MR() - 0.5) * 1.7; s.spinRate = (MR() - 0.5) * 0.24; s.swirl = (MR() - 0.5) * 0.07;
      s.tumble = 0.35 + MR() * 0.6; s.ph = MR() * TAU;
      yield;
    }
    shards = list.filter(s => s.n > 0);
    // The Loom brings them back in a sweep, clockwise from the left.
    const ang = s => { let a = Math.atan2(s.hy, s.hx) - Math.PI; while (a < 0) a += TAU; return a; };
    order = shards.map((s, i) => i).sort((a, b) => ang(shards[a]) - ang(shards[b]));
    order.forEach((si, j) => { shards[si].slot = j; });
  }

  /* Small sprites: the molten core, its halo, Hammer, glow dots, star glints. */
  function* jobSprites() {
    const S = 256, c = mk(S, S), g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data, h = S / 2;
    const ramp = [[0, 18, 2, 0], [0.32, 110, 18, 4], [0.55, 214, 62, 10], [0.74, 255, 138, 30], [0.9, 255, 212, 112], [1, 255, 250, 226]];
    const col = k => { for (let i = 1; i < ramp.length; i++) if (k <= ramp[i][0]) { const a = ramp[i - 1], b = ramp[i], f = (k - a[0]) / (b[0] - a[0]); return [mix(a[1], b[1], f), mix(a[2], b[2], f), mix(a[3], b[3], f)]; } return ramp[ramp.length - 1].slice(1); };
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const X = (x + 0.5 - h) / h, Y = (y + 0.5 - h) / h, r = Math.hypot(X, Y), cov = (1 - r) * h + 0.5;
        if (cov <= 0) continue;
        const rr = Math.min(r, 0.999), nz = Math.sqrt(1 - rr * rr);
        const v = fbm(X * 2.6 + 4.1, Y * 2.6 + 1.3, nz * 2.6 + 7.7, 4);
        const vein = Math.exp(-Math.pow((v - 0.5) / 0.03, 2));
        const k = sat(0.16 + 0.44 * nz + 0.55 * vein + (v - 0.5) * 0.5 + Math.pow(1 - nz, 3) * 0.25);
        const cc = col(k), i4 = (y * S + x) * 4;
        d[i4] = cc[0]; d[i4 + 1] = cc[1]; d[i4 + 2] = cc[2]; d[i4 + 3] = c255(cov * 255);
      }
      if ((y & 31) === 31) yield;
    }
    g.putImageData(img, 0, 0); coreCv = c;
    haloCv = radial(128, [[0, '255,150,60', 0.9], [0.32, '255,110,30', 0.5], [0.6, '255,80,20', 0.14], [1, '255,60,10', 0]]);
    dotEmber = radial(32, [[0, '255,236,190', 1], [0.25, '255,170,70', 0.8], [0.6, '255,100,30', 0.2], [1, '255,80,20', 0]]);
    dotCyan = radial(32, [[0, '235,255,255', 1], [0.25, CYAN, 0.8], [0.6, CYAN, 0.18], [1, CYAN, 0]]);
    dotWhite = radial(64, [[0, '255,255,255', 1], [0.2, '255,250,235', 0.7], [0.5, '255,220,170', 0.2], [1, '255,200,150', 0]]);
    glint = (() => {
      const gc = mk(64, 64), gg = gc.getContext('2d');
      gg.drawImage(radial(64, [[0, '255,255,255', 1], [0.08, '220,235,255', 0.9], [0.25, '160,190,255', 0.16], [1, '160,190,255', 0]]), 0, 0);
      gg.globalCompositeOperation = 'lighter';
      const sp = gg.createLinearGradient(0, 0, 64, 0); sp.addColorStop(0, 'rgba(200,220,255,0)'); sp.addColorStop(0.5, 'rgba(225,238,255,0.75)'); sp.addColorStop(1, 'rgba(200,220,255,0)');
      gg.fillStyle = sp; gg.fillRect(0, 31.3, 64, 1.4);
      const sv = gg.createLinearGradient(0, 0, 0, 64); sv.addColorStop(0, 'rgba(200,220,255,0)'); sv.addColorStop(0.5, 'rgba(225,238,255,0.75)'); sv.addColorStop(1, 'rgba(200,220,255,0)');
      gg.fillStyle = sv; gg.fillRect(31.3, 0, 1.4, 64);
      return gc;
    })();
    yield;
    // Hammer: a lumpy, cratered rock lit from the upper left.
    const A = 128, ac = mk(A, A), ag = ac.getContext('2d'), ai = ag.createImageData(A, A), ad = ai.data, ah = A / 2, R = rng(99), craters = [];
    for (let i = 0; i < 8; i++) craters.push([R() * 1.2 - 0.6, R() * 1.2 - 0.6, 0.09 + R() * 0.18]);
    for (let y = 0; y < A; y++) for (let x = 0; x < A; x++) {
      const X = (x + 0.5 - ah) / ah, Y = (y + 0.5 - ah) / ah, r = Math.hypot(X, Y), th = Math.atan2(Y, X);
      const rad = 0.8 + (vn(Math.cos(th) * 1.6 + 5, Math.sin(th) * 1.6 + 2, 0.3) - 0.5) * 0.4 + (vn(Math.cos(th) * 4.5 + 1, Math.sin(th) * 4.5 + 7, 3.1) - 0.5) * 0.12;
      const cov = (rad - r) * ah + 0.5; if (cov <= 0) continue;
      const qq = Math.min(r / rad, 0.999), nz = Math.sqrt(1 - qq * qq), nx = X / rad, ny = -Y / rad;
      const ndl = nx * SUN[0] + ny * SUN[1] + nz * SUN[2] + (vn(X * 6, Y * 6, 4.4) - 0.5) * 0.5;
      let alb = 0.55 + (fbm(X * 3 + 1, Y * 3 + 2, 0.7, 3) - 0.5) * 0.7;
      for (const cr of craters) { const dd = Math.hypot(X - cr[0], Y - cr[1]) / cr[2]; if (dd < 1) alb *= 0.68 + 0.32 * dd * dd; else if (dd < 1.25) alb *= 1.14; }
      const lit = 0.06 + Math.max(0, ndl) * 1.1, i4 = (y * A + x) * 4;
      ad[i4] = c255(140 * alb * lit); ad[i4 + 1] = c255(124 * alb * lit); ad[i4 + 2] = c255(110 * alb * lit); ad[i4 + 3] = c255(cov * 255);
    }
    ag.putImageData(ai, 0, 0); astCv = ac;
  }
  function radial(S, stops) {
    const c = mk(S, S), g = c.getContext('2d'), gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    for (const [o, rgb, a] of stops) gr.addColorStop(o, `rgba(${rgb},${a})`);
    g.fillStyle = gr; g.fillRect(0, 0, S, S); return c;
  }

  /* ================= EARTH ================= */
  function renderEarth(rot, crot) {
    const l = lut, U = l.U, RT = l.RT, RC = l.RC, day = l.day, night = l.night, fres = l.fres, spec = l.spec, twi = l.twi, al = l.alpha, list = l.list;
    const out = earth32, tx = tex, cl = cloud;
    const off = Math.round(-rot / TAU * TW * 16), coff = Math.round(-crot / TAU * TW * 16);
    for (let k = 0, n = list.length; k < n; k++) {
      const i = list[k], uf = U[i] + off, f = uf & 15, f0 = 16 - f, u0 = (uf >> 4) & TWM, row = RT[i];
      const t0 = tx[row + u0], t1 = tx[row + ((u0 + 1) & TWM)];
      let r = ((t0 & 255) * f0 + (t1 & 255) * f) >> 4;
      let g = (((t0 >>> 8) & 255) * f0 + ((t1 >>> 8) & 255) * f) >> 4;
      let b = (((t0 >>> 16) & 255) * f0 + ((t1 >>> 16) & 255) * f) >> 4;
      const meta = t0 >>> 24, c = cl[RC[i] + (((U[i] + coff) >> 5) & CWM)], ic = 255 - c;
      const lit = day[i] + 10;
      r = (r * lit) >> 8; g = (g * lit) >> 8; b = (b * lit) >> 8;
      if (meta & 128) { const s = (spec[i] * ic) >> 8; r += s; g += (s * 232) >> 8; b += (s * 205) >> 8; }
      if (c) { const w = (236 * lit) >> 8; r += ((w - r) * c) >> 8; g += ((w + 3 - g) * c) >> 8; b += ((w + 10 - b) * c) >> 8; }
      const li = meta & 127; if (li) { const q = (li * night[i] * ic) >> 16; r += q; g += (q * 200) >> 8; b += (q * 120) >> 8; }
      const tw = twi[i]; if (tw) { const q = (tw * (30 + (c >> 1))) >> 8; r += q; g += (q * 120) >> 8; b += (q * 70) >> 8; }
      const fr = fres[i]; if (fr) { r += ((100 - r) * fr) >> 8; g += ((170 - g) * fr) >> 8; b += ((255 - b) * fr) >> 8; }
      out[i] = (al[i] << 24) | ((b > 255 ? 255 : b) << 16) | ((g > 255 ? 255 : g) << 8) | (r > 255 ? 255 : r);
    }
    earthCx.putImageData(earthImg, 0, 0);
  }
  /* Bake the current Earth image into the shards' surface sprites (with a dark bevel on broken edges). */
  function freeze() {
    const D = lut.D;
    for (const s of shards) {
      const w = s.w, h = s.h, c = mk(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), o = new Uint32Array(img.data.buffer);
      for (let yy = 0; yy < h; yy++) {
        const gy = s.y0 + yy; if (gy < 0 || gy >= D) continue;
        for (let xx = 0; xx < w; xx++) {
          const gx = s.x0 + xx; if (gx < 0 || gx >= D) continue;
          const gi = gy * D + gx; if (labels[gi] !== s.id) continue;
          const px = earth32[gi], m = 255 - s.bev[yy * w + xx];
          o[yy * w + xx] = (px & 0xff000000) | ((((px >>> 16) & 255) * m >> 8) << 16) | ((((px >>> 8) & 255) * m >> 8) << 8) | ((px & 255) * m >> 8);
        }
      }
      g.putImageData(img, 0, 0); s.surf = c;
    }
    frozen = true;
  }

  /* ================= STORY ================= */
  function advanceStory(dt) {
    let hold = Infinity;
    if (T.full) { if (!earthReady) hold = T.eIn0 - 0.05; else if (!assetsReady) hold = T.ast0 - 0.05; }
    else if (!frozen) hold = 0;
    st = Math.max(st, Math.min(st + dt, hold));
  }
  const tauOf = () => (T.full ? st - (T.hit + SEP) : st + 2.6);   // seconds the shards have been drifting

  function update(dt, reduce) {
    const target = Math.min(1, Math.max(0, +L.progress || 0));
    progShown += (target - progShown) * Math.min(1, dt * 4);
    if (Math.abs(target - progShown) < 0.003) progShown = target;
    if (!frozen && assetsReady) {
      if (!T.full) { rotFreeze = crotFreeze = ROT0; renderEarth(rotFreeze, crotFreeze); freeze(); }
      else if (st >= T.hit) { rotFreeze = ROT0 + SPIN * T.hit; crotFreeze = rotFreeze + CLOUD_DRIFT * T.hit; renderEarth(rotFreeze, crotFreeze); freeze(); }
    }
    if (T.full && frozen && !hitFx) { hitFx = true; spawnImpact(reduce); }
    if (T.full && hitFx && !sepFx && st >= T.hit + SEP) { sepFx = true; spawnCrackEmbers(reduce); }
    if (frozen && endT < 0) {
      const NS = shards.length, allow = sat((st - T.re0) / T.reDur);
      const want = Math.min(NS, Math.floor(NS * Math.min(progShown, allow) + 1e-6));
      if (started < want && st - lastStart >= 0.06) { shards[order[started]].tr = st; started++; lastStart = st; }
      let home = 0;
      for (const s of shards) {
        if (s.tr >= 0 && s.lock < 0 && st - s.tr >= T.fly) { s.lock = st; lastLock = st; spawnLockSparks(s, reduce); }
        if (s.lock >= 0) home++;
      }
      if (loaded && home === NS && st - lastLock >= 0.12) { endT = st; saveSeen(); }
    }
    stepParticles(dt);
  }
  function homeCount() { let n = 0; for (const s of shards) if (s.lock >= 0) n++; return n; }

  /* Where a shard is this frame: drifting, flying home, or locked. */
  function shardFrame(s, reduce) {
    let x = s.hx, y = s.hy, z = 0, rot = 0, sq = 1;
    const tau = tauOf();
    if (tau > 0) {
      const amp = reduce ? 0.62 : 1, e = 1 - Math.exp(-tau * 2.4);
      const d = (s.out * e + Math.min(0.22, tau * 0.025)) * amp;
      const sw = s.swirl * tau * (reduce ? 0.4 : 1), cs = Math.cos(sw), sn = Math.sin(sw), ox = s.dx * d, oy = s.dy * d;
      x += ox * cs - oy * sn + Math.sin(tau * 0.8 + s.ph) * 0.012 * e;
      y += ox * sn + oy * cs + Math.cos(tau * 0.7 + s.ph) * 0.012 * e;
      z = s.dz * d;
      rot = (s.spin * e + s.spinRate * tau) * (reduce ? 0.35 : 1);
      sq = reduce ? 1 : 1 - 0.2 * e * (0.5 - 0.5 * Math.cos(s.tumble * tau + s.ph));
    }
    let heat;
    if (T.full && st < T.hit + SEP) heat = 0;                  // the crack pass draws these
    else heat = 0.42 + 0.58 * Math.exp(-Math.max(0, tau) * 0.5);
    if (s.tr >= 0) {
      const k = sat((st - s.tr) / T.fly), q = easeIO(k);
      x = mix(x, s.hx, q); y = mix(y, s.hy, q); z = mix(z, 0, q); rot = mix(rot, 0, q); sq = mix(sq, 1, q);
      heat = mix(heat, 0.95, q);
    }
    if (s.lock >= 0) { x = s.hx; y = s.hy; z = 0; rot = 0; sq = 1; heat = 0.13 + 0.87 * Math.exp(-(st - s.lock) * 1.5); }
    if (endT >= 0) heat = Math.max(heat, 1 - (st - endT) * 2.5);
    const pf = 1 / (1 - z * 0.28);
    s.fx = x * pf; s.fy = y * pf; s.fz = z; s.fpf = pf; s.frot = rot; s.fsq = sq; s.fheat = heat;
    s.fd = Math.hypot(s.fx - s.hx, s.fy - s.hy);
  }

  /* ================= PARTICLES ================= */
  function spawn(x, y, vx, vy, life, size, kind) { if (parts.length < 400) parts.push({ x, y, vx, vy, life, max: life, size, kind }); }
  function spawnImpact(reduce) {
    const n = reduce ? 30 : 80, base = Math.atan2(HIT[1], HIT[0]);
    for (let i = 0; i < n; i++) {
      const a = base + (Math.random() - 0.5) * 2.6, sp = 0.35 + Math.pow(Math.random(), 2) * 1.7, rock = Math.random() < 0.4;
      spawn(HIT[0], HIT[1], Math.cos(a) * sp, Math.sin(a) * sp, 0.8 + Math.random() * 1.6, rock ? 0.006 + Math.random() * 0.012 : 0.012 + Math.random() * 0.02, rock ? 0 : 1);
    }
  }
  function spawnCrackEmbers(reduce) {
    const n = reduce ? 16 : 44;
    for (let i = 0; i < n && shards.length; i++) {
      const s = shards[(Math.random() * shards.length) | 0], a = Math.random() * TAU, sp = 0.08 + Math.random() * 0.35;
      spawn(s.hx + Math.cos(a) * 0.06, s.hy + Math.sin(a) * 0.06, s.dx * sp + Math.cos(a) * 0.05, s.dy * sp + Math.sin(a) * 0.05, 1 + Math.random() * 1.4, 0.01 + Math.random() * 0.014, 1);
    }
  }
  function spawnLockSparks(s, reduce) {
    const n = reduce ? 2 : 6;
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, sp = 0.12 + Math.random() * 0.3; spawn(s.hx, s.hy, Math.cos(a) * sp, Math.sin(a) * sp, 0.35 + Math.random() * 0.35, 0.012, 2); }
  }
  function stepParticles(dt) {
    const drag = Math.exp(-dt * 0.9);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life -= dt;
      if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      p.vx *= drag; p.vy *= drag; p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }

  /* ================= DRAWING ================= */
  function buildSky() {
    const w = cvs.width, h = cvs.height;
    if (!sky || sky.width !== w || sky.height !== h) sky = mk(w, h);
    const g = sky.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#01030a'; g.fillRect(0, 0, w, h);
    if (nebula) { g.imageSmoothingEnabled = true; g.globalAlpha = 0.95; g.drawImage(nebula, 0, 0, w, h); g.globalAlpha = 1; }
    const R = rng(77), count = Math.max(260, Math.min(1500, Math.round(W * H / 1700)));
    for (let i = 0; i < count; i++) {
      let x = R(), y = R();
      if (R() > 0.35 + 0.65 * Math.exp(-Math.pow((y - (0.12 + x * 0.7)) / 0.22, 2))) { x = R(); y = R(); }
      const m = Math.pow(R(), 3.2), s = (0.5 + m * 1.6) * dpr, tint = R();
      const rgb = tint < 0.12 ? '255,226,196' : tint < 0.3 ? '190,210,255' : '235,242,255';
      g.fillStyle = `rgba(${rgb},${(0.22 + m * 0.78).toFixed(3)})`;
      if (s < 1.3 * dpr) g.fillRect(x * w, y * h, s, s);
      else { g.beginPath(); g.arc(x * w, y * h, s * 0.6, 0, TAU); g.fill(); g.fillStyle = `rgba(${rgb},0.08)`; g.beginPath(); g.arc(x * w, y * h, s * 2.4, 0, TAU); g.fill(); }
    }
    const vg = g.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.25, w / 2, h * 0.46, Math.hypot(w, h) * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.62)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    twinkles = [];
    for (let i = 0; i < 12; i++) twinkles.push({ x: R(), y: R(), s: 0.5 + R() * 0.8, p: R() * TAU, f: 0.6 + R() * 1.4 });
    skyDirty = false;
  }
  const toPlanet = () => ctx.setTransform(dpr * cam.u, 0, 0, dpr * cam.u, dpr * cam.x, dpr * cam.y);
  const toScreen = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  function drawShard(s, alpha) {
    const g = ctx, m = dpr * cam.u * 2 / lut.D * s.fpf, co = Math.cos(s.frot), si = Math.sin(s.frot);
    const a = co * m * s.fsq, b = si * m * s.fsq, c = -si * m, d = co * m;
    const ex = dpr * (cam.x + s.fx * cam.u), ey = dpr * (cam.y + s.fy * cam.u), ox = s.x0 - s.cx, oy = s.y0 - s.cy;
    g.globalAlpha = alpha;
    if (s.fd > 0.004) {      // the broken side wall, seen on the side that faces the core
      const r = Math.hypot(s.fx, s.fy) || 1, th = 0.048 * s.fpf * Math.min(1, s.fd / 0.12);
      const vx = -s.fx / r * th * cam.u * dpr, vy = -s.fy / r * th * cam.u * dpr;
      for (let j = 4; j >= 1; j--) { g.setTransform(a, b, c, d, ex + vx * j / 4, ey + vy * j / 4); g.drawImage(s.wall, ox, oy); }
    }
    g.setTransform(a, b, c, d, ex, ey); g.drawImage(s.surf, ox, oy);
    if (s.fheat > 0.02) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = alpha * Math.min(1, s.fheat); g.drawImage(s.heat, ox, oy);
      if (s.fheat > 0.7) { g.globalAlpha = alpha * (s.fheat - 0.7) * 2; g.drawImage(s.heat, ox, oy); }
      g.globalCompositeOperation = 'source-over';
    }
  }
  function drawCore(a) {
    const g = ctx; toPlanet();
    g.globalAlpha = a; g.save(); g.rotate(t * 0.05); g.drawImage(coreCv, -CORE_R, -CORE_R, CORE_R * 2, CORE_R * 2); g.restore();
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * (0.22 + 0.1 * Math.sin(t * 3.1));
    g.save(); g.rotate(-t * 0.08 + 1); g.drawImage(coreCv, -CORE_R, -CORE_R, CORE_R * 2, CORE_R * 2); g.restore();
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  function ringPt(phi, sc) {
    const lx = Math.cos(phi) * RING.r * sc, ly = Math.sin(phi) * RING.r * RING.fy * sc;
    return [lx * RCT - ly * RST, lx * RST + ly * RCT];
  }
  const slotPhi = j => Math.PI + (j + 0.5) / shards.length * TAU + st * 0.04;
  function drawRing(front, ringA, endE) {
    if (ringA <= 0.003 || !shards.length) return;
    const g = ctx, px = 1 / cam.u, NS = shards.length, span = TAU / NS * 0.74;
    const flash = endE >= 0 ? Math.exp(-endE * 3) : 0, grow = endE >= 0 ? 1 + 0.55 * easeOut(sat((endE - 0.05) / 0.95)) : 1;
    toPlanet(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    // faint guide rails
    g.globalAlpha = ringA * 0.16; g.strokeStyle = `rgb(${CYAN})`; g.lineWidth = px;
    g.beginPath(); g.ellipse(0, 0, RING.r * grow, RING.r * RING.fy * grow, RING.tilt, front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke();
    g.globalAlpha = ringA * 0.08;
    g.beginPath(); g.ellipse(0, 0, RING.r * 1.07 * grow, RING.r * RING.fy * 1.07 * grow, RING.tilt, front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke();
    for (let j = 0; j < NS; j++) {
      const s = shards[order[j]], phi = slotPhi(j);
      if ((Math.sin(phi) > 0) !== front) continue;
      let a = 0.2, rs = 1, white = 0;
      if (s.tr >= 0) { const k = easeOut(sat((st - s.tr) / (T.fly * 0.7))); a = mix(0.2, 0.7, k); rs = 1 + 0.22 * (1 - k); }
      if (s.lock >= 0) { const f = Math.exp(-(st - s.lock) * 3.5); a = 0.85 + 0.15 * f; white = f; }
      white = Math.max(white, flash);
      const depth = front ? 1 : 0.7;
      g.beginPath();
      for (let k = 0; k <= 6; k++) { const p = ringPt(phi - span / 2 + span * k / 6, rs * grow); if (k) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }
      const cr = Math.round(mix(94, 255, white)), cg = Math.round(mix(240, 255, white));
      g.strokeStyle = `rgb(${cr},${cg},255)`;
      g.globalAlpha = ringA * a * 0.3 * depth; g.lineWidth = 9 * px * depth; g.stroke();
      g.globalAlpha = ringA * a * depth; g.lineWidth = (front ? 3 : 2) * px; g.stroke();
    }
    if (flash > 0.01) {
      g.globalAlpha = flash * 0.7 * ringA; g.strokeStyle = 'rgb(200,250,255)'; g.lineWidth = 3.5 * px;
      g.beginPath(); g.ellipse(0, 0, RING.r * grow, RING.r * RING.fy * grow, RING.tilt, front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke();
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  /* The Loom's threads: a line from each ring slot to the shard it is pulling home. */
  function drawThreads(ringA) {
    const g = ctx, px = 1 / cam.u; toPlanet(); g.globalCompositeOperation = 'lighter';
    for (let j = 0; j < shards.length; j++) {
      const s = shards[order[j]];
      if (s.tr < 0) continue;
      if (s.lock < 0) {
        const k = sat((st - s.tr) / T.fly), a = Math.pow(Math.sin(Math.PI * k), 0.7) * 0.6 * ringA;
        if (a > 0.01) {
          const p = ringPt(slotPhi(j), 1 + 0.22 * (1 - easeOut(sat((st - s.tr) / (T.fly * 0.7))))), mx = (p[0] + s.fx) / 2 * 1.12, my = (p[1] + s.fy) / 2 * 1.12;
          g.globalAlpha = a; g.strokeStyle = `rgb(${CYAN})`; g.lineWidth = 1.1 * px;
          g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(mx, my, s.fx, s.fy); g.stroke();
          const u = (t * 1.4 + j * 0.37) % 1, iu = 1 - u;
          const bx = iu * iu * p[0] + 2 * iu * u * mx + u * u * s.fx, by = iu * iu * p[1] + 2 * iu * u * my + u * u * s.fy, bs = 0.03;
          g.globalAlpha = a * 1.4; g.drawImage(dotCyan, bx - bs, by - bs, bs * 2, bs * 2);
        }
      } else {
        const u = (st - s.lock) / 0.7;
        if (u < 1) {
          g.globalAlpha = (1 - u) * 0.55 * ringA; g.strokeStyle = `rgb(${CYAN})`; g.lineWidth = 1.5 * px;
          g.beginPath(); g.arc(s.hx, s.hy, 0.03 + 0.26 * easeOut(u), 0, TAU); g.stroke();
        }
      }
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  function drawParticles() {
    if (!parts.length) return;
    const g = ctx; toPlanet();
    for (const p of parts) {
      const k = p.life / p.max;
      if (p.kind === 0) { g.globalCompositeOperation = 'source-over'; g.globalAlpha = Math.min(1, k * 2); g.fillStyle = '#4a3c33'; g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
      else { g.globalCompositeOperation = 'lighter'; g.globalAlpha = k; const s = p.size * (0.4 + 0.6 * k); g.drawImage(p.kind === 2 ? dotCyan : dotEmber, p.x - s, p.y - s, s * 2, s * 2); }
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  /* Hammer's path, in planet radii: from off-screen top right to the impact point. */
  function hammerAt(u, base, zoom) {
    const uu = base.r * zoom, sx = (W * 1.03 - base.x) / uu, sy = (-H * 0.07 - base.y) / uu, ex = HIT[0], ey = HIT[1];
    const mx = (sx + ex) / 2, my = (sy + ey) / 2, nx = -(ey - sy), ny = ex - sx, nl = Math.hypot(nx, ny) || 1;
    const cx = mx + nx / nl * 0.35, cy = my + ny / nl * 0.35, iu = 1 - u;
    return [iu * iu * sx + 2 * iu * u * cx + u * u * ex, iu * iu * sy + 2 * iu * u * cy + u * u * ey];
  }
  function drawHammer(base, zoom) {
    const g = ctx, u0 = sat((st - T.ast0) / (T.hit - T.ast0));
    if (u0 <= 0 || u0 >= 1) return null;
    const u = Math.pow(u0, 1.3), p = hammerAt(u, base, zoom), pb = hammerAt(Math.max(0, u - 0.05), base, zoom);
    const sz = mix(0.012, 0.085, Math.pow(u0, 1.6)), dx = p[0] - pb[0], dy = p[1] - pb[1], dl = Math.hypot(dx, dy) || 1;
    toPlanet();
    // streak
    const len = Math.min(1.1, 0.15 + dl * 9), tx = p[0] - dx / dl * len, ty = p[1] - dy / dl * len;
    const gr = g.createLinearGradient(p[0], p[1], tx, ty);
    gr.addColorStop(0, 'rgba(255,236,200,0.85)'); gr.addColorStop(0.25, 'rgba(255,170,90,0.35)'); gr.addColorStop(1, 'rgba(255,120,60,0)');
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.strokeStyle = gr;
    g.globalAlpha = smooth(0, 0.15, u0); g.lineWidth = sz * 1.5; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(tx, ty); g.stroke();
    g.lineWidth = sz * 0.5; g.stroke();
    const gs = sz * 3.2; g.globalAlpha = 0.5 * smooth(0, 0.2, u0); g.drawImage(dotWhite, p[0] - gs, p[1] - gs, gs * 2, gs * 2);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.save(); g.translate(p[0], p[1]); g.rotate(st * 1.3); g.drawImage(astCv, -sz, -sz, sz * 2, sz * 2); g.restore();
    return { x: p[0], y: p[1], s: sz, u: u0 };
  }
  function drawReticle(h) {
    const g = ctx, a0 = smooth(T.ast0 + 0.08, T.ast0 + 0.3, st) * (1 - smooth(T.hit - 0.12, T.hit, st));
    if (a0 <= 0) return;
    const blink = st - T.ast0 < 0.45 && Math.floor(st * 14) % 2 ? 0.35 : 1, a = a0 * blink;
    const x = cam.x + h.x * cam.u, y = cam.y + h.y * cam.u, r = Math.max(13, h.s * cam.u * 2.4), arm = r * 0.42;
    toScreen(); g.strokeStyle = `rgba(${AMBER},${a})`; g.lineWidth = 1.5;
    g.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(x + sx * r, y + sy * (r - arm)); g.lineTo(x + sx * r, y + sy * r); g.lineTo(x + sx * (r - arm), y + sy * r); }
    g.stroke();
    const right = x + r + 150 < W, lx = right ? x + r + 10 : x - r - 10;
    g.textAlign = right ? 'left' : 'right'; g.textBaseline = 'alphabetic';
    g.fillStyle = `rgba(${AMBER},${a})`; g.font = `600 12px ${DISPLAY}`; spacing(g, 2.4); g.fillText('HAMMER', lx, y - 2);
    g.fillStyle = `rgba(${AMBER},${a * 0.8})`; g.font = `500 10px ${MONO}`; spacing(g, 1);
    g.fillText(`IMPACT  T−${Math.max(0, T.hit - st).toFixed(1)} S`, lx, y + 12);
    spacing(g, 0);
  }
  function spacing(g, px) { if ('letterSpacing' in g) g.letterSpacing = px + 'px'; }

  function drawCaptions(base) {
    if (!T.full) return;
    const g = ctx; toScreen();
    const fs = Math.max(13, Math.min(17, Math.round(base.r * 0.064))), y0 = Math.min(H - 100, base.y + base.r * 1.9);
    g.font = `600 ${fs}px ${DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; spacing(g, fs * 0.22);
    for (const [a, b, lines] of CAPTIONS) {
      if (st < a || st > b) continue;
      const k = smooth(a, a + 0.4, st) * (1 - smooth(b - 0.4, b, st)), lift = (1 - smooth(a, a + 0.6, st)) * 6;
      lines.forEach((ln, i) => {
        const y = y0 + (i - (lines.length - 1)) * fs * 1.75 + lift;
        g.fillStyle = `rgba(0,0,0,${k * 0.5})`; g.fillText(ln.toUpperCase(), W / 2, y + 1);
        g.fillStyle = `rgba(226,236,250,${k * 0.92})`; g.fillText(ln.toUpperCase(), W / 2, y);
      });
    }
    spacing(g, 0);
  }
  function drawStatus(hudA) {
    let text = '';
    if (!loaded) text = String(L.status || '');
    else if (endT >= 0) text = 'Ready';
    else if (frozen && started > 0) text = 'Loom online';
    if (text !== statusNow) { statusPrev = statusNow; statusPrevT = t; statusNow = text; statusT = t; }
    const g = ctx; toScreen();
    const bw = Math.min(440, W - 48), x0 = (W - bw) / 2, y = H - 64;
    g.font = `500 10.5px ${MONO}`; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; spacing(g, 1.6);
    const dots = '.'.repeat(1 + (Math.floor(t * 2.5) % 3)), room = bw - (frozen ? 96 : 0);
    if (g.measureText((statusNow + ' ...').toUpperCase()).width > room) spacing(g, 0);
    const pa = 1 - smooth(0, 0.15, t - statusPrevT), na = smooth(0.15, 0.4, t - statusT);
    if (pa > 0 && statusPrev) { g.fillStyle = `rgba(176,196,222,${hudA * pa * 0.8})`; g.fillText(statusPrev.toUpperCase(), x0, y); }
    if (statusNow) { g.fillStyle = `rgba(176,196,222,${hudA * na * 0.8})`; g.fillText(statusNow.toUpperCase() + (endT < 0 && progShown < 1 ? ' ' + dots : ''), x0, y); }
    if (frozen) {
      const home = homeCount(), ca = hudA * (T.full ? smooth(T.hit + 0.6, T.hit + 1.2, st) : 1);
      g.textAlign = 'right'; g.fillStyle = `rgba(${CYAN},${ca * 0.9})`; g.fillText(`${home}/${N} HOME`, x0 + bw, y);
    }
    spacing(g, 0);
    const la = hudA * (loaded ? 1 - smooth(0, 0.8, t - loadedAt) * 0.6 : 1), ly = y + 10;
    g.fillStyle = `rgba(${CYAN},${0.14 * la})`; g.fillRect(x0, ly, bw, 1);
    const fw = bw * (loaded ? 1 : progShown);
    g.fillStyle = `rgba(${CYAN},${0.85 * la})`; g.fillRect(x0, ly, fw, 1);
    if (dotCyan) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = la * 0.9; g.drawImage(dotCyan, x0 + fw - 6, ly - 5.5, 12, 12); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  function render(reduce) {
    const g = ctx, base = layout();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.imageSmoothingEnabled = true; if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high';
    g.fillStyle = '#010309'; g.fillRect(0, 0, cvs.width, cvs.height);

    /* camera: a slow push in, the impact shake, and at the end a glide onto the 3D Earth */
    const push = T.full ? easeOut(sat(st / 9)) : easeOut(sat(st / 4));
    const zoom = reduce ? 1 : T.full ? 0.9 + 0.1 * push : 0.96 + 0.04 * push;
    cam.x = base.x; cam.y = base.y; cam.u = base.r * zoom;
    const endE = endT >= 0 ? st - endT : -1;
    if (endE >= 0) {
      const k = easeIO(sat((endE - T.out0) / (T.out1 - T.out0))), tg = k > 0 ? target3D(base) : null;
      if (tg) { cam.x = mix(cam.x, tg.x, k); cam.y = mix(cam.y, tg.y, k); cam.u = mix(cam.u, tg.r, k); }
    }
    let shx = 0, shy = 0;
    if (!reduce && T.full && st >= T.hit) {
      const e = st - T.hit, a = 11 * (base.r / 240) * Math.exp(-e * 5.5);
      if (a > 0.05) { shx = a * (Math.sin(e * 71) * 0.6 + Math.sin(e * 37 + 1) * 0.4); shy = a * (Math.sin(e * 63 + 2) * 0.6 + Math.sin(e * 29) * 0.4); }
    }
    cam.x += shx; cam.y += shy;

    /* sky */
    if (nebula && skyDirty) buildSky();
    const skyA = T.full ? smooth(0.1, 1.5, t) : smooth(0, 0.5, t);
    if (sky && skyA > 0) {
      const sc = 1 + 0.03 * push, w = cvs.width * sc, h = cvs.height * sc;
      g.globalAlpha = skyA; g.drawImage(sky, (cvs.width - w) / 2 + shx * dpr * 0.25, (cvs.height - h) / 2 + shy * dpr * 0.25, w, h);
      if (glint) {
        g.globalCompositeOperation = 'lighter';
        for (const s of twinkles) {
          const z = (0.5 + 0.5 * Math.sin(t * s.f + s.p)), sz = s.s * 18 * dpr;
          g.globalAlpha = skyA * (0.25 + 0.55 * z); g.drawImage(glint, s.x * cvs.width - sz / 2, s.y * cvs.height - sz / 2, sz, sz);
        }
        g.globalCompositeOperation = 'source-over';
      }
      g.globalAlpha = 1;
    }

    /* the planet */
    const NS = shards.length, home = frozen ? homeCount() : 0, homeFrac = NS ? home / NS : 0;
    let ringA = 0;
    if (frozen) ringA = T.full ? smooth(T.re0 - 0.7, T.re0 + 0.2, st) : smooth(0.15, 0.7, st);
    if (endE >= 0) ringA *= 1 - smooth(0.25, 0.95, endE);
    drawRing(false, ringA, endE);

    const liveA = endE >= 0 ? smooth(0.05, 0.4, endE) : (T.full && !frozen ? 1 : 0);
    const shardA = T.full ? 1 : smooth(0, 0.6, st);
    if (frozen && liveA < 1) {
      // core halo, back shards, the core, front shards
      let coreA = T.full ? smooth(0, 0.35, st - T.hit) : shardA;
      coreA *= 1 - 0.72 * homeFrac;
      toPlanet(); g.globalCompositeOperation = 'lighter';
      const pulse = 1 + 0.03 * Math.sin(t * 2.3) + (T.full ? 0.25 * Math.exp(-Math.max(0, st - T.hit - SEP) * 3) * (st > T.hit + SEP ? 1 : 0) : 0);
      g.globalAlpha = coreA * 0.6; g.drawImage(haloCv, -1.9 * pulse, -1.9 * pulse, 3.8 * pulse, 3.8 * pulse);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      for (const s of shards) shardFrame(s, reduce);
      const sorted = shards.slice().sort((a, b) => a.fz - b.fz);
      let i = 0;
      for (; i < sorted.length && sorted[i].fz < -0.01; i++) drawShard(sorted[i], shardA * 0.92);
      drawCore(shardA * (1 - liveA));
      for (; i < sorted.length; i++) drawShard(sorted[i], shardA);
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
      // The fresh crack: glowing lines racing out from the impact, the untouched surface beyond.
      if (T.full && st < T.hit + SEP + 0.05) {
        const e = st - T.hit, rr = 2.4 * easeOut(sat(e / 0.32));
        toPlanet(); g.save(); g.beginPath(); g.rect(-4, -4, 8, 8); g.arc(HIT[0], HIT[1], Math.max(0.001, rr), 0, TAU); g.clip('evenodd');
        g.drawImage(earthCv, -1, -1, 2, 2); g.restore();
        toPlanet(); g.save(); g.beginPath(); g.arc(HIT[0], HIT[1], Math.max(0.001, rr), 0, TAU); g.clip();
        g.globalCompositeOperation = 'lighter';
        for (const s of shards) {
          const m = dpr * cam.u * 2 / lut.D;
          g.setTransform(m, 0, 0, m, dpr * (cam.x + s.hx * cam.u), dpr * (cam.y + s.hy * cam.u));
          g.globalAlpha = 1; g.drawImage(s.heat, s.x0 - s.cx, s.y0 - s.cy);
          g.globalAlpha = 0.6; g.drawImage(s.heat, s.x0 - s.cx, s.y0 - s.cy);
        }
        g.restore(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      }
    }
    // Whole Earth: before the impact, and again at the end.
    const wholeA = T.full && !frozen ? smooth(T.eIn0, T.eIn1, st) : liveA;
    if (lut && tex && cloud && wholeA > 0) {
      const rot = endE >= 0 ? rotFreeze + SPIN * endE : ROT0 + SPIN * st, crot = endE >= 0 ? crotFreeze + (SPIN + CLOUD_DRIFT) * endE : rot + CLOUD_DRIFT * st;
      renderEarth(rot, crot);
      toPlanet();
      if (!frozen) { g.globalAlpha = smooth(T.eIn0 - 0.3, T.eIn0 + 0.15, st); g.fillStyle = '#000'; g.beginPath(); g.arc(0, 0, 0.995, 0, TAU); g.fill(); }
      g.globalAlpha = frozen ? wholeA : Math.pow(wholeA, 1.4); g.drawImage(earthCv, -1, -1, 2, 2); g.globalAlpha = 1;
    }
    // The air: fades with the impact and returns as the pieces come home.
    let atmA = 0;
    if (!frozen) atmA = T.full ? smooth(T.eIn0, T.eIn0 + 0.9, st) : 0;
    else { atmA = Math.max(T.full ? 1 - smooth(0, 0.6, st - T.hit) : 0, 0.65 * homeFrac); if (endE >= 0) atmA = mix(atmA, 1, liveA); }
    if (atmoCv && atmA > 0) { toPlanet(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = atmA; g.drawImage(atmoCv, -1.32, -1.32, 2.64, 2.64); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }

    /* impact */
    if (T.full && frozen && st >= T.hit) {
      const e = st - T.hit, px = 1 / cam.u;
      toPlanet(); g.globalCompositeOperation = 'lighter';
      if (e < 1.3) { const r = 0.16 + 0.6 * easeOut(Math.min(1, e / 0.8)); g.globalAlpha = Math.pow(1 - e / 1.3, 2); g.drawImage(dotWhite, HIT[0] - r, HIT[1] - r, r * 2, r * 2); g.globalAlpha *= 0.8; g.drawImage(haloCv, HIT[0] - r * 1.4, HIT[1] - r * 1.4, r * 2.8, r * 2.8); }
      if (e < 0.9) {
        g.save(); g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.clip();
        g.globalAlpha = (1 - e / 0.9) * 0.75; g.strokeStyle = 'rgb(255,224,180)'; g.lineWidth = 2.5 * px;
        g.beginPath(); g.arc(HIT[0], HIT[1], 1.7 * easeOut(e / 0.9), 0, TAU); g.stroke(); g.restore();
      }
      if (e < 1.6) {
        const k = easeOut(e / 1.6), rx = 1.05 + 2.6 * k;
        g.globalAlpha = Math.pow(1 - e / 1.6, 1.5) * 0.5; g.strokeStyle = 'rgb(255,214,170)'; g.lineWidth = (1.5 + 4 * (1 - k)) * px;
        g.beginPath(); g.ellipse(0, 0, rx, rx * 0.3, -0.3, 0, TAU); g.stroke();
      }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    drawParticles();
    let ham = null;
    if (T.full && st > T.ast0 && st < T.hit && astCv) ham = drawHammer(base, zoom);

    drawRing(true, ringA, endE);
    if (frozen && ringA > 0) drawThreads(ringA);
    if (ringA > 0.02 && frozen && endE < 0) {
      const p = ringPt(0, 1), lx = cam.x + p[0] * cam.u + 12, ly = cam.y + p[1] * cam.u + 4;
      if (lx + 40 < W) { toScreen(); g.font = `500 10px ${MONO}`; g.textAlign = 'left'; spacing(g, 2); g.fillStyle = `rgba(${CYAN},${ringA * 0.6})`; g.fillText('LOOM', lx, ly); spacing(g, 0); }
    }
    // The ring flash: the Loom lets go and Earth is whole.
    if (endE >= 0 && endE < 1.2) {
      toPlanet(); g.globalCompositeOperation = 'lighter';
      const f = Math.exp(-endE * 4) * (reduce ? 0.5 : 1);
      g.globalAlpha = f * 0.55; g.drawImage(dotCyan, -1.8, -1.8, 3.6, 3.6);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }

    /* screen-space: reticle, flashes, words */
    if (ham) drawReticle(ham);
    toScreen();
    if (T.full && st >= T.hit) {
      const a = (reduce ? 0.28 : 0.9) * Math.exp(-(st - T.hit) * 6.5);
      if (a > 0.004) { g.fillStyle = `rgba(255,246,232,${a})`; g.fillRect(0, 0, W, H); }
    }
    if (endE >= 0) {
      const a = (reduce ? 0.08 : 0.24) * Math.exp(-endE * 5);
      if (a > 0.004) { g.fillStyle = `rgba(200,250,255,${a})`; g.fillRect(0, 0, W, H); }
    }
    drawCaptions(base);
    const hudA = (T.full ? smooth(0.3, 1.2, t) : smooth(0, 0.4, t)) * (endE >= 0 ? 1 - smooth(T.out0 - 0.2, T.out0 + 0.3, endE) : 1);
    drawStatus(hudA);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';

    /* fade out into the 3D title */
    let op = 1;
    if (endE >= 0) { const k = sat((endE - T.out0) / (T.out1 - T.out0)); op = 1 - smooth(0.12, 1, k); if (k >= 1) done = true; }
    if (skipT >= 0) { const k = sat((t - skipT) / 0.45); op = Math.min(op, 1 - k * k * (3 - 2 * k)); if (k >= 1) done = true; }
    if (Math.abs(op - lastOp) > 0.001 || (done && lastOp !== 0)) { lastOp = done ? 0 : op; cvs.style.opacity = lastOp.toFixed(3); }
  }

  /* Where the game's 3D Earth is on screen, so the hand-off lands on it. */
  function target3D(base) {
    try {
      const S = SG.Scene;
      if (!S || typeof S.ready !== 'function' || !S.ready() || typeof S.project !== 'function') return null;
      const wd = SG.World, b = wd && wd.bodies && wd.bodies.find ? wd.bodies.find(x => x.id === 'earth') : null;
      const ex = b ? b.x : 0, ez = b ? b.z : 0, er = b ? b.R : 110;
      const p = S.project(ex, 0, ez), x = p.x, y = p.y, front = p.front;
      const q = S.project(ex, er, ez), r = Math.hypot(q.x - x, q.y - y) * 1.03;
      if (!front || !isFinite(x) || !isFinite(y) || !(r > base.r * 0.25) || r > base.r * 4) return null;
      return { x, y, r };
    } catch (e) { return null; }
  }

  /* ================= PUBLIC ================= */
  L.init = function (canvas) {
    cvs = canvas; ctx = canvas.getContext('2d');
    let seen = false;
    try { seen = !!localStorage.getItem(SEEN_KEY); } catch (e) { seen = false; }
    T = seen ? SHORT : FULL;
    try { mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) { mq = null; }
    cvs.style.opacity = '1'; lastOp = 1;
    L.resize();
    const b = layout();
    discRes = Math.max(240, Math.min(560, Math.round(b.r * 2 * dpr / 2) * 2));
    jobs.push(jobNebula(), jobTexture(), jobClouds(), jobLUT(), jobAtmo(), (function* () { earthReady = true; })(), jobShards(), jobSprites(), (function* () { assetsReady = true; })());
  };
  L.resize = function () {
    if (!cvs) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, window.innerWidth); H = Math.max(1, window.innerHeight);
    cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr);
    cvs.style.width = W + 'px'; cvs.style.height = H + 'px';
    skyDirty = true;
  };
  L.draw = function (dt) {
    if (!ctx) return false;
    if (done) return true;
    dt = Math.min(0.1, Math.max(0, +dt || 0));
    t += dt;
    const reduce = reducedMotion();
    advanceStory(dt);
    update(dt, reduce);
    render(reduce);
    L.storyTime = st;
    const waiting = (T.full && ((!earthReady && st >= T.eIn0 - 0.06) || (!assetsReady && st >= T.ast0 - 0.06))) || (!T.full && !frozen);
    runJobs(waiting ? 22 : t < 0.4 ? 14 : 8);
    return done;
  };
  /* First call: everything is loaded, play on to the end. Any later call: skip to the end now. */
  L.finish = function () {
    if (!loaded) { loaded = true; loadedAt = t; return; }
    if (skipT < 0 && !done) { skipT = t; saveSeen(); }
  };
  SG.Loading = L;
})();
