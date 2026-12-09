/* SPINWARD — renderer.
 * Everything on screen is drawn with code on a 2D canvas: the starfield, the
 * gas giant Veyra (procedural noise), the station, the crew and all effects.
 * No image files are used. */
(function () {
  'use strict';
  const SW = window.SW = window.SW || {};
  const Lg = SW.Logic;
  const TAU = Math.PI * 2;
  const R = { mouse: { x: 0, y: 0 } };
  let cvs, ctx, W = 0, H = 0, dpr = 1;
  let L = null;                       // current station layout (px)
  let planetTex = null, starLayers = [], starsKey = '', ringTex = [], ringKey = '';
  const flashes = [];                 // lightning on the planet

  R.init = function (canvas) { cvs = canvas; ctx = canvas.getContext('2d'); R.resize(); };
  R.resize = function () {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr);
    cvs.style.width = W + 'px'; cvs.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R.W = W; R.H = H; ringKey = '';
  };
  R.ctx = () => ctx;

  /* ---------- colour helpers ---------- */
  const clamp01 = v => Math.max(0, Math.min(1, v));
  R.gColor = g => (g <= 0.001 ? '#b9a9ff' : g < 0.55 ? '#7fe6ff' : g < 0.85 ? '#ffd36e' : '#ff9f5a');
  const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };
  R.rgba = rgba;

  /* ---------- noise (periodic in x so the planet texture tiles) ---------- */
  function hash(i, j, seed) {
    let h = (i * 374761393 + j * 668265263 + seed * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
  }
  function vnoise(x, y, px, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px;
    const a = hash(x0, yi, seed), b = hash(x1, yi, seed), c = hash(x0, yi + 1, seed), d = hash(x1, yi + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, px, oct, seed) {
    let s = 0, amp = 0.5, f = 1, norm = 0;
    for (let o = 0; o < oct; o++) { s += amp * vnoise(x * f, y * f, px * f, seed + o * 17); norm += amp; amp *= 0.5; f *= 2; }
    return s / norm;
  }

  /* ---------- the gas giant Veyra ---------- */
  R.buildPlanet = function () {
    const TW = 768, TH = 384;
    const c = document.createElement('canvas'); c.width = TW; c.height = TH;
    const g = c.getContext('2d');
    const img = g.createImageData(TW, TH), d = img.data;
    const stops = [[9, 20, 50], [20, 48, 98], [40, 88, 150], [92, 148, 204], [176, 214, 236], [124, 150, 214], [70, 76, 152], [30, 52, 112], [14, 32, 74]];
    const n = stops.length;
    for (let y = 0; y < TH; y++) {
      const lat = y / TH;
      for (let x = 0; x < TW; x++) {
        const nx = (x / TW) * 8;
        const warp = fbm(nx, lat * 6, 8, 4, 3) - 0.5;
        const turb = fbm(nx * 2, lat * 22 + warp * 3, 16, 3, 9) - 0.5;
        let band = lat * 9 + warp * 1.7 + turb * 0.55;
        band = ((band % n) + n) % n;
        const i0 = Math.floor(band), i1 = (i0 + 1) % n, f = band - i0, s = f * f * (3 - 2 * f);
        const c0 = stops[i0], c1 = stops[i1];
        const fine = (vnoise(nx * 6, lat * 70, 48, 21) - 0.5) * 22;
        const k = (y * TW + x) * 4;
        d[k] = c0[0] + (c1[0] - c0[0]) * s + fine;
        d[k + 1] = c0[1] + (c1[1] - c0[1]) * s + fine;
        d[k + 2] = c0[2] + (c1[2] - c0[2]) * s + fine * 1.2;
        d[k + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // A great storm oval, drawn twice so it survives the horizontal wrap.
    for (const ox of [0, TW]) {
      const sx = TW * 0.32 - ox, sy = TH * 0.63;
      const grd = g.createRadialGradient(sx, sy, 2, sx, sy, 46);
      grd.addColorStop(0, 'rgba(235,245,255,0.75)'); grd.addColorStop(0.35, 'rgba(150,170,235,0.55)');
      grd.addColorStop(0.7, 'rgba(70,80,160,0.35)'); grd.addColorStop(1, 'rgba(40,50,120,0)');
      g.save(); g.translate(sx, sy); g.scale(1.9, 0.62); g.translate(-sx, -sy);
      g.fillStyle = grd; g.beginPath(); g.arc(sx, sy, 46, 0, TAU); g.fill(); g.restore();
    }
    planetTex = c;
  };

  function planetGeom() {
    const pr = Math.max(W, H) * 0.46;
    return { pr, px: W * 0.86, py: H + pr * 0.36 };
  }

  function drawPlanet(t, alpha, storm, reduce) {
    if (!planetTex) return;
    const { pr, px, py } = planetGeom();
    ctx.save();
    ctx.globalAlpha = alpha;
    // Atmosphere glow behind the disc.
    const atm = ctx.createRadialGradient(px, py, pr * 0.96, px, py, pr * 1.12);
    atm.addColorStop(0, 'rgba(110,190,255,0.35)'); atm.addColorStop(0.4, 'rgba(80,140,255,0.12)'); atm.addColorStop(1, 'rgba(60,100,255,0)');
    ctx.fillStyle = atm; ctx.beginPath(); ctx.arc(px, py, pr * 1.12, 0, TAU); ctx.fill();
    ctx.translate(px, py); ctx.rotate(-0.32);
    ctx.beginPath(); ctx.arc(0, 0, pr, 0, TAU); ctx.clip();
    const scale = (pr * 2) / planetTex.height, tw = planetTex.width * scale;
    let off = ((t * 7) % tw);
    ctx.drawImage(planetTex, -pr * 2.2 - off, -pr, tw, pr * 2);
    ctx.drawImage(planetTex, -pr * 2.2 - off + tw, -pr, tw, pr * 2);
    // Lightning (chapter 3).
    if (storm) {
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i]; const age = t - f.t0;
        if (age > f.dur) { flashes.splice(i, 1); continue; }
        const flick = (Math.sin(age * 90) > -0.2 ? 1 : 0.35) * (1 - age / f.dur);
        const fx = Math.cos(f.a) * f.r * pr, fy = Math.sin(f.a) * f.r * pr;
        const gg = ctx.createRadialGradient(fx, fy, 0, fx, fy, pr * 0.11);
        gg.addColorStop(0, `rgba(240,235,255,${0.9 * flick})`); gg.addColorStop(0.3, `rgba(190,170,255,${0.45 * flick})`); gg.addColorStop(1, 'rgba(120,100,255,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(fx, fy, pr * 0.11, 0, TAU); ctx.fill();
        if (!reduce) {
          ctx.strokeStyle = `rgba(245,240,255,${0.8 * flick})`; ctx.lineWidth = 1.3; ctx.beginPath();
          let x = fx, y = fy; ctx.moveTo(x, y);
          for (let s = 0; s < 6; s++) { x += (f.seed[s] - 0.5) * pr * 0.05; y += pr * 0.012 + f.seed[s + 1] * pr * 0.01; ctx.lineTo(x, y); }
          ctx.stroke();
        }
      }
    }
    // Shading: lit from the upper left, darker limb and night side.
    const sh = ctx.createRadialGradient(-pr * 0.42, -pr * 0.5, pr * 0.05, 0, 0, pr * 1.02);
    sh.addColorStop(0, 'rgba(255,255,255,0.12)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)');
    sh.addColorStop(0.82, 'rgba(2,4,14,0.55)'); sh.addColorStop(1, 'rgba(2,4,14,0.92)');
    ctx.fillStyle = sh; ctx.fillRect(-pr, -pr, pr * 2, pr * 2);
    const term = ctx.createLinearGradient(-pr, -pr, pr, pr);
    term.addColorStop(0, 'rgba(0,0,0,0)'); term.addColorStop(0.55, 'rgba(0,0,0,0.05)'); term.addColorStop(1, 'rgba(1,2,8,0.75)');
    ctx.fillStyle = term; ctx.fillRect(-pr, -pr, pr * 2, pr * 2);
    ctx.restore();
    // Thin bright rim on the lit side.
    ctx.save(); ctx.globalAlpha = alpha * 0.8;
    ctx.strokeStyle = 'rgba(170,220,255,0.55)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px, py, pr, Math.PI * 1.02, Math.PI * 1.62); ctx.stroke(); ctx.restore();
  }

  R.lightning = function (t) {
    const seed = []; for (let i = 0; i < 8; i++) seed.push(Math.random());
    flashes.push({ t0: t, dur: 0.35 + Math.random() * 0.3, a: -Math.PI * (0.55 + Math.random() * 0.4), r: 0.35 + Math.random() * 0.5, seed });
  };

  /* ---------- starfield ---------- */
  function buildStars() {
    starLayers = [];
    const area = W * H;
    const defs = [
      { n: area / 1500, min: 0.4, max: 1.0, a: [0.25, 0.7], depth: 4, drift: 1.2 },
      { n: area / 5200, min: 0.8, max: 1.5, a: [0.5, 0.9], depth: 10, drift: 3 },
      { n: area / 26000, min: 1.3, max: 2.2, a: [0.7, 1], depth: 20, drift: 6, glow: true },
    ];
    defs.forEach((def, li) => {
      const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      const g = c.getContext('2d'); g.scale(dpr, dpr);
      if (li === 0) {
        // Faint nebula wash on the farthest layer.
        const blobs = [[0.18, 0.28, 0.5, '30,90,120'], [0.72, 0.18, 0.42, '70,40,120'], [0.4, 0.8, 0.5, '20,60,110']];
        for (const [bx, by, br, col] of blobs) {
          const rr = br * Math.max(W, H);
          const gr = g.createRadialGradient(bx * W, by * H, 0, bx * W, by * H, rr);
          gr.addColorStop(0, `rgba(${col},0.16)`); gr.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = gr; g.fillRect(0, 0, W, H);
        }
      }
      for (let i = 0; i < def.n; i++) {
        const x = Math.random() * W, y = Math.random() * H;
        const s = def.min + Math.random() * (def.max - def.min);
        const tint = Math.random();
        const col = tint < 0.15 ? '255,214,170' : tint < 0.35 ? '170,205,255' : '235,242,255';
        const a = def.a[0] + Math.random() * (def.a[1] - def.a[0]);
        if (def.glow) {
          const gr = g.createRadialGradient(x, y, 0, x, y, s * 4);
          gr.addColorStop(0, `rgba(${col},${a * 0.5})`); gr.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, s * 4, 0, TAU); g.fill();
        }
        g.fillStyle = `rgba(${col},${a})`; g.beginPath(); g.arc(x, y, s / 2, 0, TAU); g.fill();
      }
      starLayers.push({ c, def });
    });
    starsKey = W + 'x' + H + '@' + dpr;
  }
  R.buildStars = buildStars;

  R.drawBackground = function (t, opts) {
    opts = opts || {};
    ctx.fillStyle = '#03050b'; ctx.fillRect(0, 0, W, H);
    if (starsKey !== W + 'x' + H + '@' + dpr) buildStars();
    const alpha = opts.alpha === undefined ? 1 : opts.alpha;
    ctx.save(); ctx.globalAlpha = alpha;
    for (const { c, def } of starLayers) {
      const ox = ((t * def.drift + R.mouse.x * def.depth) % W + W) % W;
      const oy = R.mouse.y * def.depth;
      ctx.drawImage(c, -ox, oy, W, H); ctx.drawImage(c, W - ox, oy, W, H);
    }
    ctx.restore();
    // A small far moon for depth.
    if (alpha > 0) {
      const mx = W * 0.14, my = H * 0.17, mr = Math.max(7, Math.min(W, H) * 0.014);
      ctx.save(); ctx.globalAlpha = alpha;
      const mg = ctx.createRadialGradient(mx - mr * 0.4, my - mr * 0.4, 1, mx, my, mr);
      mg.addColorStop(0, '#d8dde6'); mg.addColorStop(0.7, '#7c8596'); mg.addColorStop(1, '#2a2f3a');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill(); ctx.restore();
    }
    drawPlanet(t, alpha, opts.storm, opts.reduce);
    if (opts.flash && opts.flash > 0) { ctx.fillStyle = `rgba(200,190,255,${opts.flash})`; ctx.fillRect(0, 0, W, H); }
  };

  /* ---------- station layout ---------- */
  R.layout = function (n, opts) {
    opts = opts || {};
    const geo = Lg.ringGeometry(n);
    const top = opts.top !== undefined ? opts.top : 64, bottom = opts.bottom !== undefined ? opts.bottom : 160;
    const availH = Math.max(200, H - top - bottom);
    let Rpx = Math.min(W * (opts.wFrac || 0.46), availH / 2) * (opts.scale || 1);
    Rpx = Math.max(118, Rpx);
    const cx = opts.cx !== undefined ? opts.cx : W / 2;
    const cy = opts.cy !== undefined ? opts.cy : top + availH / 2;
    L = {
      n, geo, R: Rpx, cx, cy, hub: geo.hub * Rpx, gap: geo.gap * Rpx,
      rings: geo.rings.map(r => ({ outer: r.outer * Rpx, inner: r.inner * Rpx, mid: r.mid * Rpx, band: (r.outer - r.inner) * Rpx })),
    };
    R.L = L;
    return L;
  };

  const ang = s => -Math.PI / 2 + s * (Math.PI / 4);
  R.ang = ang;
  R.polar = (r, a) => ({ x: L.cx + Math.cos(a) * r, y: L.cy + Math.sin(a) * r });

  /* Where a crew member stands: on the floor side of the band, a little
   * clockwise of the sector centre (the centre is used by systems). */
  R.crewRadius = k => L.rings[k].inner + L.rings[k].band * 0.7;
  R.CREW_OFF = 0.27;
  R.hubSlot = function (i, n) {
    const a = -Math.PI / 2 + (i + 0.5) * (TAU / Math.max(n, 5)) + 0.3;
    return R.polar(L.hub * 0.58, a);
  };

  /* Screen position of a graph node, given visual ring angles. */
  R.nodeXY = function (st, vis, node, hubPos) {
    const K = st.rings.length;
    if (node === K * Lg.S) return hubPos || { x: L.cx, y: L.cy };
    const k = Math.floor(node / Lg.S), a = node % Lg.S;
    const s = Lg.localOf(st.rings[k], a);
    return R.polar(R.crewRadius(k), ang(s + vis[k] + R.CREW_OFF));
  };

  /* A path (list of nodes) as a dense polyline that follows the rings. */
  R.pathPoints = function (st, vis, path, hubPos) {
    const pts = [];
    const K = st.rings.length, H_ = K * Lg.S;
    for (let i = 0; i < path.length; i++) {
      const n = path[i];
      if (i === 0) { pts.push(R.nodeXY(st, vis, n, hubPos)); continue; }
      const p = path[i - 1];
      if (n !== H_ && p !== H_ && Math.floor(n / Lg.S) === Math.floor(p / Lg.S)) {
        const k = Math.floor(n / Lg.S);
        const s0 = Lg.localOf(st.rings[k], p % Lg.S), s1 = Lg.localOf(st.rings[k], n % Lg.S);
        let d = s1 - s0; if (d > 4) d -= 8; if (d < -4) d += 8;
        for (let j = 1; j <= 8; j++) pts.push(R.polar(R.crewRadius(k), ang(s0 + d * (j / 8) + vis[k] + R.CREW_OFF)));
      } else if (n === H_ || p === H_) {
        const k = n === H_ ? Math.floor(p / Lg.S) : Math.floor(n / Lg.S);
        const a = (n === H_ ? p : n) % Lg.S;
        const edge = R.polar(L.hub * 0.92, ang(a));
        if (n === H_) { pts.push(edge); pts.push(hubPos || { x: L.cx, y: L.cy }); } else { pts.push(edge); pts.push(R.nodeXY(st, vis, n)); }
      } else {
        const k0 = Math.floor(p / Lg.S), k1 = Math.floor(n / Lg.S), a = n % Lg.S;
        pts.push(R.polar(R.crewRadius(k0), ang(a)));
        pts.push(R.polar(R.crewRadius(k1), ang(a)));
        pts.push(R.nodeXY(st, vis, n));
      }
    }
    return pts;
  };

  /* Which ring is under a screen point? */
  R.ringAt = function (x, y) {
    if (!L) return -1;
    const d = Math.hypot(x - L.cx, y - L.cy);
    for (let k = 0; k < L.rings.length; k++) {
      const r = L.rings[k];
      if (d <= r.outer + L.gap * 0.5 && d >= r.inner - L.gap * 0.5) return k;
    }
    return -1;
  };
  R.angleAt = (x, y) => Math.atan2(y - L.cy, x - L.cx);

  /* ---------- ring textures (static detail, rotated each frame) ---------- */
  function buildRingTextures(st) {
    ringTex = L.rings.map((r, k) => {
      const size = Math.ceil(r.outer * 2 + 10);
      const c = document.createElement('canvas'); c.width = Math.ceil(size * dpr); c.height = Math.ceil(size * dpr);
      const g = c.getContext('2d'); g.scale(dpr, dpr); g.translate(size / 2, size / 2);
      const green = st && st.rings[k] && st.rings[k].greenhouseSectors;
      g.beginPath(); g.arc(0, 0, r.outer, 0, TAU); g.arc(0, 0, r.inner, 0, TAU, true);
      const gr = g.createRadialGradient(0, 0, r.inner, 0, 0, r.outer);
      gr.addColorStop(0, '#0c121d'); gr.addColorStop(0.55, '#141c2a'); gr.addColorStop(0.9, '#1e2839'); gr.addColorStop(1, '#273246');
      g.fillStyle = gr; g.fill();
      // Panel seams.
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * TAU;
        g.strokeStyle = i % 8 === 4 ? 'rgba(160,190,220,0.13)' : i % 2 ? 'rgba(160,190,220,0.035)' : 'rgba(160,190,220,0.06)';
        g.lineWidth = 1; g.beginPath();
        g.moveTo(Math.cos(a) * (r.inner + 2), Math.sin(a) * (r.inner + 2));
        g.lineTo(Math.cos(a) * (r.outer - 2), Math.sin(a) * (r.outer - 2)); g.stroke();
      }
      // Deck mid line.
      g.strokeStyle = 'rgba(160,190,220,0.06)'; g.setLineDash([3, 5]);
      g.beginPath(); g.arc(0, 0, r.inner + r.band * 0.5, 0, TAU); g.stroke(); g.setLineDash([]);
      // Floor (the outer edge) and ceiling.
      g.lineWidth = 3; g.strokeStyle = '#2f3c52'; g.beginPath(); g.arc(0, 0, r.outer - 2.5, 0, TAU); g.stroke();
      g.lineWidth = 1; g.strokeStyle = 'rgba(150,175,205,0.55)'; g.beginPath(); g.arc(0, 0, r.outer - 0.5, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(120,145,175,0.35)'; g.beginPath(); g.arc(0, 0, r.inner + 0.5, 0, TAU); g.stroke();
      // Windows and status lights along the band.
      const rnd = mulberry(1000 + k * 77);
      const nWin = Math.round(r.outer / 4);
      for (let i = 0; i < nWin; i++) {
        const a = rnd() * TAU, rr = r.inner + r.band * (0.16 + rnd() * 0.12);
        const lit = rnd() < 0.45;
        g.save(); g.translate(Math.cos(a) * rr, Math.sin(a) * rr); g.rotate(a);
        g.fillStyle = lit ? `rgba(255,${200 + Math.floor(rnd() * 40)},150,${0.35 + rnd() * 0.4})` : 'rgba(90,110,140,0.25)';
        g.fillRect(-1, -2, 2, 4); g.restore();
      }
      // Rivets.
      g.fillStyle = 'rgba(170,190,215,0.18)';
      for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU + 0.03; g.beginPath(); g.arc(Math.cos(a) * (r.outer - 6), Math.sin(a) * (r.outer - 6), 0.8, 0, TAU); g.fill(); }
      return { c, size };
    });
    ringKey = L.R + ':' + L.rings.length + ':' + dpr;
  }

  function mulberry(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---------- icons ---------- */
  function icon(kind, x, y, s, col) {
    ctx.save(); ctx.translate(x, y); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = Math.max(1.2, s * 0.14); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const u = s * 0.55;
    if (kind === 'motor') {
      ctx.beginPath(); ctx.arc(0, 0, u * 0.62, 0, TAU); ctx.stroke();
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * u * 0.62, Math.sin(a) * u * 0.62); ctx.lineTo(Math.cos(a) * u, Math.sin(a) * u); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 0, u * 0.2, 0, TAU); ctx.fill();
    } else if (kind === 'alert') {
      ctx.beginPath(); ctx.moveTo(-u, 0); ctx.quadraticCurveTo(0, -u * 1.05, u, 0); ctx.quadraticCurveTo(0, u * 1.05, -u, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, u * 0.3, 0, TAU); ctx.fill();
    } else if (kind === 'vault') {
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; ctx.beginPath(); ctx.moveTo(Math.cos(a) * u, Math.sin(a) * u); ctx.lineTo(-Math.cos(a) * u, -Math.sin(a) * u); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 0, u * 0.18, 0, TAU); ctx.fill();
    } else if (kind === 'medbay') {
      ctx.lineWidth = s * 0.26; ctx.beginPath(); ctx.moveTo(0, -u * 0.8); ctx.lineTo(0, u * 0.8); ctx.moveTo(-u * 0.8, 0); ctx.lineTo(u * 0.8, 0); ctx.stroke();
    } else if (kind === 'beacon') {
      ctx.beginPath(); ctx.moveTo(0, u); ctx.lineTo(0, -u * 0.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -u * 0.35, u * 0.18, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -u * 0.35, u * 0.55, -Math.PI * 0.85, -Math.PI * 0.15); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -u * 0.35, u * 0.9, -Math.PI * 0.8, -Math.PI * 0.2); ctx.stroke();
    } else if (kind === 'eye') {
      ctx.beginPath(); ctx.moveTo(-u, 0); ctx.quadraticCurveTo(0, -u, u, 0); ctx.quadraticCurveTo(0, u, -u, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, u * 0.28, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  R.icon = icon;

  /* ---------- crew sprite ---------- */
  function patch(kind, x, y, s, col) {
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, s * 0.25);
    if (kind === 'W') { ctx.fillRect(-s * 0.15, -s * 0.5, s * 0.3, s); ctx.fillRect(-s * 0.5, -s * 0.15, s, s * 0.3); }
    else if (kind === 'I') { ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, s * 0.12, 0, TAU); ctx.fill(); }
    else if (kind === 'H') { ctx.beginPath(); ctx.ellipse(0, 0, s * 0.22, s * 0.5, 0.6, 0, TAU); ctx.fill(); }
    else if (kind === 'T') { ctx.beginPath(); ctx.moveTo(-s * 0.55, 0.1 * s); ctx.lineTo(0, -s * 0.3); ctx.lineTo(s * 0.55, 0.1 * s); ctx.stroke(); }
    else if (kind === 'A') { ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * (TAU * 2 / 5); ctx.lineTo(Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5); } ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }

  R.drawCrew = function (def, x, y, size, opts) {
    opts = opts || {};
    const c = ctx;
    c.save();
    c.globalAlpha = opts.alpha === undefined ? 1 : opts.alpha;
    if (opts.glow) {
      const g = c.createRadialGradient(x, y, size * 0.6, x, y, size * 2.4);
      g.addColorStop(0, rgba(def.color, 0.45)); g.addColorStop(1, rgba(def.color, 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, y, size * 2.4, 0, TAU); c.fill();
    }
    // Shoulders / suit.
    c.fillStyle = shade(def.color, -0.25);
    c.beginPath(); c.ellipse(x, y + size * 0.78, size * 0.95, size * 0.5, 0, Math.PI, TAU); c.fill();
    // Helmet.
    const hg = c.createRadialGradient(x - size * 0.35, y - size * 0.4, size * 0.1, x, y, size);
    hg.addColorStop(0, shade(def.color, 0.45)); hg.addColorStop(0.6, def.color); hg.addColorStop(1, shade(def.color, -0.35));
    c.fillStyle = hg; c.beginPath(); c.arc(x, y, size, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = Math.max(1, size * 0.1); c.stroke();
    // Visor.
    const face = opts.face || 0;
    c.fillStyle = def.visor;
    c.beginPath(); c.ellipse(x + face * size * 0.12, y - size * 0.05, size * 0.66, size * 0.46, 0, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = Math.max(1, size * 0.09);
    c.beginPath(); c.arc(x + face * size * 0.12 - size * 0.18, y - size * 0.2, size * 0.32, Math.PI * 1.1, Math.PI * 1.55); c.stroke();
    if (size > 14) patch(def.initial, x + size * 0.55, y + size * 0.72, size * 0.28, 'rgba(255,255,255,0.85)');
    if (opts.ring) { c.strokeStyle = opts.ring; c.lineWidth = 2; c.beginPath(); c.arc(x, y, size + 4, 0, TAU); c.stroke(); }
    c.restore();
  };

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const f = v => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  }
  R.shade = shade;

  /* Portrait for the dialogue box: a bigger crew sprite, or the AI's eye. */
  R.drawPortrait = function (c2, size, who, t) {
    const prev = ctx; ctx = c2;
    c2.clearRect(0, 0, size, size);
    const C = SW.Content;
    const bg = c2.createRadialGradient(size / 2, size * 0.4, 4, size / 2, size / 2, size * 0.7);
    bg.addColorStop(0, '#1b2638'); bg.addColorStop(1, '#070b13');
    c2.fillStyle = bg; c2.fillRect(0, 0, size, size);
    if (C.crew[who]) {
      R.drawCrew(C.crew[who], size / 2, size * 0.47 + Math.sin(t * 1.6) * 1.5, size * 0.3, { face: 0.4, glow: true });
    } else if (who === 'cairn') {
      for (let i = 0; i < 3; i++) { c2.strokeStyle = `rgba(159,180,199,${0.25 + i * 0.2})`; c2.lineWidth = 2; c2.beginPath(); c2.arc(size / 2, size / 2, size * (0.36 - i * 0.09), t * (0.4 + i * 0.3), t * (0.4 + i * 0.3) + TAU * 0.8); c2.stroke(); }
      const p = 0.6 + 0.4 * Math.sin(t * 3);
      c2.fillStyle = `rgba(190,220,240,${p})`; c2.beginPath(); c2.arc(size / 2, size / 2, size * 0.07, 0, TAU); c2.fill();
    } else if (who === 'kestrel') {
      c2.save(); c2.translate(size / 2, size / 2); c2.rotate(-0.5);
      c2.fillStyle = '#ffd166'; c2.beginPath(); c2.moveTo(size * 0.3, 0); c2.lineTo(-size * 0.2, -size * 0.14); c2.lineTo(-size * 0.12, 0); c2.lineTo(-size * 0.2, size * 0.14); c2.closePath(); c2.fill();
      c2.restore();
    } else {
      icon('eye', size / 2, size / 2, size * 0.4, 'rgba(159,180,199,0.7)');
    }
    ctx = prev;
  };

  /* ---------- the station ---------- */
  R.drawStation = function (V, t) {
    const st = V.st, power = V.power;
    const K = st.rings.length;
    if (ringKey !== L.R + ':' + K + ':' + dpr || V.rebuild) { buildRingTextures(st); V.rebuild = false; }
    const alpha = V.alpha === undefined ? 1 : V.alpha;
    ctx.save(); ctx.globalAlpha = alpha;

    // Soft shadow/glow behind the whole station.
    const halo = ctx.createRadialGradient(L.cx, L.cy, L.R * 0.2, L.cx, L.cy, L.R * 1.25);
    halo.addColorStop(0, 'rgba(60,110,170,0.10)'); halo.addColorStop(1, 'rgba(60,110,170,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(L.cx, L.cy, L.R * 1.25, 0, TAU); ctx.fill();

    const settled = k => Math.abs(V.vis[k] - V.target[k]) < 0.06;

    // Rings, outermost first.
    for (let k = 0; k < K; k++) {
      const ring = st.rings[k], r = L.rings[k], tex = ringTex[k];
      const rotA = V.vis[k] * (Math.PI / 4);
      const g = Lg.gravityOf(st, power, k);
      ctx.save(); ctx.translate(L.cx, L.cy);
      if (V.shake && V.shake.k === k) ctx.rotate(Math.sin((t - V.shake.t0) * 60) * 0.012 * Math.max(0, 1 - (t - V.shake.t0) / 0.35));
      ctx.rotate(rotA);
      ctx.drawImage(tex.c, -tex.size / 2, -tex.size / 2, tex.size, tex.size);

      // Greenhouse: plants, grow lights, floating water.
      if (ring.greenhouseSectors) drawGreenhouse(V, k, ring, r, t, g);

      // Gravity floor-light (colour = how heavy this deck is right now).
      const gc = R.gColor(g);
      ctx.strokeStyle = rgba(gc, 0.75); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r.outer - 1.5, 0, TAU); ctx.stroke();
      const fl = ctx.createRadialGradient(0, 0, r.outer - r.band * 0.35, 0, 0, r.outer);
      fl.addColorStop(0, rgba(gc, 0)); fl.addColorStop(1, rgba(gc, 0.13));
      ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(0, 0, r.outer, 0, TAU); ctx.arc(0, 0, r.outer - r.band * 0.35, 0, TAU, true); ctx.fill();

      // Selection / hover outline.
      if (V.selected === k || V.hover === k) {
        ctx.strokeStyle = V.selected === k ? 'rgba(130,240,255,0.85)' : 'rgba(130,240,255,0.45)';
        ctx.lineWidth = V.selected === k ? 2 : 1.4;
        ctx.beginPath(); ctx.arc(0, 0, r.outer + 2, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, r.inner - 2, 0, TAU); ctx.stroke();
      }

      // Conduits (radial). Live ones glow and pulse outward.
      for (const c of ring.conduits) {
        const a = ang(c.s);
        const abs = Lg.absOf(ring, c.s);
        const live = power.live[k][abs];
        const key = k + ':' + c.s;
        if (c.hidden && !live && !V.revealedHidden && !(V.discovered && V.discovered.has(key))) continue;
        const x0 = Math.cos(a) * (r.inner + 1), y0 = Math.sin(a) * (r.inner + 1);
        const x1 = Math.cos(a) * (r.outer - 3), y1 = Math.sin(a) * (r.outer - 3);
        if (live) {
          ctx.strokeStyle = 'rgba(94,240,255,0.25)'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          ctx.strokeStyle = '#5ef0ff'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          const p = (t * 1.4 + k * 0.3) % 1;
          ctx.fillStyle = '#e8feff'; ctx.beginPath(); ctx.arc(x0 + (x1 - x0) * p, y0 + (y1 - y0) * p, 2.2, 0, TAU); ctx.fill();
        } else {
          ctx.strokeStyle = c.hidden ? 'rgba(94,240,255,0.45)' : 'rgba(80,130,160,0.55)';
          ctx.lineWidth = 2.2; if (c.hidden) ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
        }
        ctx.fillStyle = live ? '#5ef0ff' : '#35566c';
        ctx.beginPath(); ctx.arc(x0, y0, 2.4, 0, TAU); ctx.arc(x1, y1, 2.4, 0, TAU); ctx.fill();
      }

      // Bulkheads.
      for (const b of ring.walls) {
        const a = ang(b + 0.5);
        const x0 = Math.cos(a) * (r.inner + 1), y0 = Math.sin(a) * (r.inner + 1);
        const x1 = Math.cos(a) * (r.outer - 1), y1 = Math.sin(a) * (r.outer - 1);
        ctx.lineCap = 'butt';
        ctx.strokeStyle = '#0a0f17'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.strokeStyle = '#c8d3e0'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.strokeStyle = '#ffb000'; ctx.lineWidth = 5; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
      }

      // Outer doors on this ring's outer edge (they accept ports from outside).
      for (const s of ring.outer) {
        const a = ang(s);
        ctx.strokeStyle = '#9fe9ff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, r.outer + 1, a - 0.07 * (L.R / r.outer), a + 0.07 * (L.R / r.outer)); ctx.stroke();
      }
      ctx.restore();

      // Jammed ring: clamps.
      if (ring.jammed) {
        for (let i = 0; i < 4; i++) {
          const a = ang(i * 2 + 1);
          const p0 = R.polar(r.inner - 3, a), p1 = R.polar(r.outer + 3, a);
          ctx.strokeStyle = 'rgba(255,107,107,0.9)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        }
      }
    }

    // Ports between rings: bridges when aligned, lips when not.
    const conns = Lg.connections(st);
    for (const cn of conns) {
      const ring = st.rings[cn.k], r = L.rings[cn.k];
      const ls = Lg.localOf(ring, cn.a);
      const a = ang(ls + V.vis[cn.k]);
      const rIn = cn.k < K - 1 ? L.rings[cn.k + 1].outer : L.hub;
      const ok = cn.aligned && !cn.sealed && settled(cn.k) && (cn.k === K - 1 || settled(cn.k + 1));
      drawPort(cn, a, r.inner, rIn, ok, t);
    }

    // Power couplings across gaps (hub outlet or inner conduit -> next ring).
    for (let k = K - 1; k >= 0; k--) {
      for (let a = 0; a < 8; a++) {
        if (!power.arrive[k][a]) continue;
        const from = k === K - 1 ? L.hub : L.rings[k + 1].outer;
        const ok = settled(k) && (k === K - 1 || settled(k + 1));
        if (!ok) continue;
        const aa = ang(a);
        const p0 = R.polar(from - 1, aa), p1 = R.polar(L.rings[k].inner + 1, aa);
        ctx.strokeStyle = 'rgba(94,240,255,0.35)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        ctx.strokeStyle = '#bff9ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      }
    }

    drawHub(V, t);

    // Systems (consumers), drawn upright.
    for (let k = 0; k < K; k++) {
      const ring = st.rings[k], r = L.rings[k];
      for (const c of ring.consumers) {
        if (c.hidden) continue;
        const a = ang(c.s + V.vis[k]);
        const p = R.polar(r.inner + r.band * 0.44, a);
        const on = power.on[c.id];
        const s = Math.max(9, r.band * 0.2);
        const col = { motor: '#ffd36e', alert: '#ffb347', vault: '#9fd8ff', medbay: '#ff7a8a', beacon: '#ffd166' }[c.kind] || '#5ef0ff';
        if (on) {
          const gl = ctx.createRadialGradient(p.x, p.y, s * 0.5, p.x, p.y, s * 2.6);
          gl.addColorStop(0, rgba(col, 0.55)); gl.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(p.x, p.y, s * 2.6, 0, TAU); ctx.fill();
        }
        if (V.pulse && V.pulse[c.id] && t - V.pulse[c.id] < 1.5 && t >= V.pulse[c.id]) {
          const q = (t - V.pulse[c.id]) / 1.5;
          ctx.strokeStyle = rgba(col, 1 - q); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, s + q * s * 3, 0, TAU); ctx.stroke();
        }
        ctx.fillStyle = on ? rgba(col, 0.95) : '#0b1220';
        ctx.strokeStyle = on ? '#ffffff' : rgba(col, 0.7); ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, TAU); ctx.fill(); ctx.stroke();
        icon(c.kind, p.x, p.y, s * 1.15, on ? '#0b1220' : rgba(col, 0.85));
        // Unpowered: a small blinking dot. Powered: a check notch. Shape, not only colour.
        if (!on && Math.sin(t * 5) > 0) { ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.arc(p.x + s * 0.75, p.y - s * 0.75, 2.6, 0, TAU); ctx.fill(); }
        if (V.labels !== false) {
          ctx.font = `600 ${Math.max(10, Math.min(12, s * 0.9))}px "IBM Plex Sans", system-ui, sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          const label = c.label + (on ? '' : ' · off');
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = 'rgba(5,9,16,0.78)'; ctx.fillRect(p.x - tw / 2 - 4, p.y + s + 3, tw + 8, 15);
          ctx.fillStyle = on ? '#e8f6ff' : '#9fb0c3'; ctx.fillText(label, p.x, p.y + s + 4.5);
        }
      }
      // Room labels (only where no system sits).
      if (V.labels !== false) for (const rm of ring.rooms) {
        if (ring.consumers.some(c => c.s === rm.s && !c.hidden)) continue;
        const p = R.polar(r.inner + r.band * 0.42, ang(rm.s + V.vis[k] - 0.02));
        ctx.font = '500 10px "IBM Plex Sans", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(170,190,215,0.42)'; ctx.fillText(rm.label, p.x, p.y);
      }
    }

    // Gravity chips. They sit on a sector boundary near each deck's floor,
    // where systems (sector centres) and ports never pass underneath.
    if (V.labels !== false) {
      const a = -Math.PI * 0.875;
      for (let k = 0; k < K; k++) {
        const g = Lg.gravityOf(st, power, k);
        chip(R.polar(L.rings[k].outer - L.rings[k].band * 0.2, a), g <= 0.001 ? '0 g' : g.toFixed(2) + ' g', R.gColor(g));
      }
      chip({ x: L.cx, y: L.cy }, '0 g', R.gColor(0), true);
    }

    // Hint arrow.
    if (V.hint && V.hint.type === 'turn') {
      const k = V.hint.ring, r = L.rings[k];
      const pulse = 0.55 + 0.45 * Math.sin(t * 6);
      const a0 = -Math.PI / 2 - 0.55 * V.hint.dir, a1 = -Math.PI / 2 + 0.55 * V.hint.dir;
      ctx.strokeStyle = `rgba(255,209,102,${pulse})`; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(L.cx, L.cy, r.mid, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke();
      const tip = R.polar(r.mid, a1), back = R.polar(r.mid, a1 - 0.12 * V.hint.dir);
      const nx = (tip.x - back.x), ny = (tip.y - back.y), len = Math.hypot(nx, ny) || 1;
      const ux = nx / len, uy = ny / len;
      ctx.fillStyle = `rgba(255,209,102,${pulse})`; ctx.beginPath();
      ctx.moveTo(tip.x + ux * 9, tip.y + uy * 9); ctx.lineTo(tip.x - uy * 8, tip.y + ux * 8); ctx.lineTo(tip.x + uy * 8, tip.y - ux * 8); ctx.closePath(); ctx.fill();
    }

    // Route preview.
    if (V.preview && V.preview.pts.length > 1) {
      const pts = V.preview.pts;
      ctx.save();
      ctx.strokeStyle = rgba(V.preview.color, 0.9); ctx.lineWidth = 2.5; ctx.setLineDash([7, 6]); ctx.lineDashOffset = -t * 30;
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (const p of pts) ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.restore();
    }

    // Crew on the rings and in the hub.
    for (const c of V.crewDraw || []) R.drawCrew(c.def, c.x, c.y, c.size, c.opts);

    // Failure mark.
    if (V.fail && t - V.fail.t0 < 2.2 && t >= V.fail.t0) {
      const q = (t - V.fail.t0) / 2.2, s = 8;
      ctx.strokeStyle = `rgba(255,107,107,${1 - q})`; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(V.fail.x - s, V.fail.y - s); ctx.lineTo(V.fail.x + s, V.fail.y + s); ctx.moveTo(V.fail.x + s, V.fail.y - s); ctx.lineTo(V.fail.x - s, V.fail.y + s); ctx.stroke();
      ctx.beginPath(); ctx.arc(V.fail.x, V.fail.y, s * 1.9 + q * 10, 0, TAU); ctx.stroke();
    }

    // Beacon launch beam.
    if (V.beam) drawBeam(V, t);
    ctx.restore();
  };

  function chip(p, text, col, hub) {
    ctx.font = '600 11px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 10;
    ctx.fillStyle = 'rgba(5,9,16,0.82)'; ctx.strokeStyle = rgba(col, 0.6); ctx.lineWidth = 1;
    roundRect(p.x - w / 2, p.y - 8, w, 16, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = col; ctx.fillText(text, p.x, p.y + 0.5);
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  R.roundRect = roundRect;

  function drawPort(cn, a, rOut, rIn, ok, t) {
    const len = rOut - rIn;
    const mid = (rOut + rIn) / 2;
    ctx.save(); ctx.translate(L.cx, L.cy); ctx.rotate(a + Math.PI / 2);
    // In this frame the port points along -y (toward the hub is +y... ) use y = -radius.
    const w = Math.max(9, Math.min(14, L.R * 0.05));
    if (ok) {
      const glow = cn.kind === 'ramp' ? '125,255,178' : '255,209,102';
      ctx.fillStyle = `rgba(${glow},0.22)`; ctx.fillRect(-w, -rOut - 2, w * 2, len + 4);
      ctx.fillStyle = '#0e1a22'; ctx.fillRect(-w * 0.7, -rOut, w * 1.4, len);
      ctx.strokeStyle = `rgba(${glow},0.95)`; ctx.lineWidth = 1.6; ctx.strokeRect(-w * 0.7, -rOut, w * 1.4, len);
    } else {
      // A lip sticking halfway into the gap.
      ctx.fillStyle = cn.sealed ? 'rgba(80,20,24,0.95)' : '#101a26';
      ctx.fillRect(-w * 0.6, -rOut, w * 1.2, len * 0.55);
      ctx.strokeStyle = cn.sealed ? 'rgba(255,107,107,0.9)' : 'rgba(150,180,210,0.55)'; ctx.lineWidth = 1.2;
      ctx.strokeRect(-w * 0.6, -rOut, w * 1.2, len * 0.55);
    }
    const col = cn.sealed ? '#ff6b6b' : ok ? (cn.kind === 'ramp' ? '#7dffb2' : '#ffd166') : 'rgba(190,210,230,0.75)';
    const y0 = -rOut + 2, y1 = ok ? -rIn - 2 : -rOut + len * 0.55 - 1;
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.4;
    if (cn.sealed) {
      const cy = (y0 + y1) / 2, s = Math.min(4, (y1 - y0) / 2);
      ctx.beginPath(); ctx.moveTo(-s, cy - s); ctx.lineTo(s, cy + s); ctx.moveTo(s, cy - s); ctx.lineTo(-s, cy + s); ctx.stroke();
    } else if (cn.kind === 'ladder') {
      const rx = w * 0.38;
      ctx.beginPath(); ctx.moveTo(-rx, y0); ctx.lineTo(-rx, y1); ctx.moveTo(rx, y0); ctx.lineTo(rx, y1); ctx.stroke();
      const n = Math.max(2, Math.floor((y1 - y0) / 3.2));
      for (let i = 1; i < n; i++) { const y = y0 + ((y1 - y0) * i) / n; ctx.beginPath(); ctx.moveTo(-rx, y); ctx.lineTo(rx, y); ctx.stroke(); }
    } else {
      // Ramp: chevrons.
      const n = ok ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const y = y0 + ((y1 - y0) * (i + 0.5)) / n;
        ctx.beginPath(); ctx.moveTo(-w * 0.4, y - 2); ctx.lineTo(0, y + 2); ctx.lineTo(w * 0.4, y - 2); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawHub(V, t) {
    const hr = L.hub, st = V.st;
    ctx.save(); ctx.translate(L.cx, L.cy);
    const g = ctx.createRadialGradient(-hr * 0.3, -hr * 0.3, hr * 0.1, 0, 0, hr);
    g.addColorStop(0, '#34445e'); g.addColorStop(0.7, '#1a2436'); g.addColorStop(1, '#101724');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, hr, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(160,190,220,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
    // Slowly turning collar detail (purely decorative).
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + t * 0.06;
      ctx.strokeStyle = i % 3 ? 'rgba(160,190,220,0.15)' : 'rgba(94,240,255,0.35)';
      ctx.lineWidth = 1.2; ctx.beginPath();
      ctx.moveTo(Math.cos(a) * hr * 0.78, Math.sin(a) * hr * 0.78); ctx.lineTo(Math.cos(a) * hr * 0.88, Math.sin(a) * hr * 0.88); ctx.stroke();
    }
    // Docking port.
    ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, hr * 0.3, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,209,102,0.12)'; ctx.fill();
    // Reactor outlets.
    for (const a of st.hub.outlets) {
      const aa = ang(a);
      ctx.fillStyle = '#5ef0ff';
      ctx.beginPath(); ctx.arc(Math.cos(aa) * hr, Math.sin(aa) * hr, 3.4, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(94,240,255,0.25)'; ctx.beginPath(); ctx.arc(Math.cos(aa) * hr, Math.sin(aa) * hr, 7 + Math.sin(t * 4 + a) * 1.5, 0, TAU); ctx.fill();
    }
    // Hatches.
    for (const a of st.hub.hatches) {
      const aa = ang(a);
      ctx.strokeStyle = '#9fe9ff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, hr + 1, aa - 0.2, aa + 0.2); ctx.stroke();
    }
    ctx.restore();
  }

  function drawGreenhouse(V, k, ring, r, t, g) {
    // Called inside the ring's rotated frame.
    const lights = (V.lights && V.lights[k]) || [];
    for (const s of ring.greenhouseSectors) {
      const a0 = ang(s - 0.5) + 0.02, a1 = ang(s + 0.5) - 0.02;
      const li = lights[s] || 0;
      if (li > 0) {
        ctx.fillStyle = `rgba(255,120,220,${0.10 * li})`;
        ctx.beginPath(); ctx.arc(0, 0, r.outer - 3, a0, a1); ctx.arc(0, 0, r.inner + 2, a1, a0, true); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = `rgba(255,190,240,${0.75 * li})`; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, r.inner + 3, a0 + 0.05, a1 - 0.05); ctx.stroke();
      }
      // Plants rooted on the floor (outer edge), swaying more when floating.
      const sway = g <= 0.001 ? 0.35 : 0.08;
      for (let i = 0; i < 4; i++) {
        const pa = a0 + (a1 - a0) * ((i + 0.6) / 4.4);
        const base = r.outer - 4, h = r.band * (0.22 + ((s * 7 + i * 3) % 5) * 0.03);
        const bx = Math.cos(pa) * base, by = Math.sin(pa) * base;
        const wob = Math.sin(t * 1.3 + i + s) * sway;
        const tx = Math.cos(pa + wob * 0.06) * (base - h), ty = Math.sin(pa + wob * 0.06) * (base - h);
        ctx.strokeStyle = li > 0 ? '#6fe39a' : '#3c7a57'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.fillStyle = li > 0 ? '#8ff5b5' : '#3f8a60';
        ctx.beginPath(); ctx.ellipse(tx, ty, 3.2, 1.6, pa + 0.9 + wob, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse((bx + tx) / 2, (by + ty) / 2, 2.6, 1.3, pa - 0.9 - wob, 0, TAU); ctx.fill();
      }
    }
    // Water droplets (stored in ring-local coordinates).
    const drops = V.water && V.water.k === k ? V.water.drops : null;
    if (drops) {
      for (const d of drops) {
        const a = ang(d.s), rr = r.inner + r.band * d.r;
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        ctx.fillStyle = `rgba(150,220,255,${0.55 + d.size * 0.1})`;
        ctx.beginPath(); ctx.arc(x, y, d.size, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(x - d.size * 0.3, y - d.size * 0.3, d.size * 0.35, 0, TAU); ctx.fill();
      }
    }
  }

  function drawBeam(V, t) {
    const b = V.beam, q = clamp01((t - b.t0) / 0.6);
    const fade = Math.max(0, 1 - Math.max(0, t - b.t0 - 2.4) / 1.6);
    if (!b.from || fade <= 0) return;
    const p = b.from, a = Math.atan2(p.y - L.cy, p.x - L.cx);
    const far = { x: p.x + Math.cos(a) * 3000 * q, y: p.y + Math.sin(a) * 3000 * q };
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [w, al] of [[40, 0.12], [16, 0.3], [5, 0.9]]) {
      ctx.strokeStyle = `rgba(255,220,140,${al * fade})`; ctx.lineWidth = w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(far.x, far.y); ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const age = (t - b.t0 - i * 0.35);
      if (age < 0 || age > 2) continue;
      ctx.strokeStyle = `rgba(255,220,140,${(1 - age / 2) * 0.6 * fade})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 10 + age * 160, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- particles (screen space) ---------- */
  const parts = [];
  R.spark = function (x, y, col, n, speed) {
    for (let i = 0; i < (n || 14); i++) {
      const a = Math.random() * TAU, v = (speed || 80) * (0.3 + Math.random());
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.5 + Math.random() * 0.5, size: 1 + Math.random() * 2, col: col || '#5ef0ff' });
    }
  };
  R.floatText = function (x, y, text, col) { parts.push({ x, y, vx: 0, vy: -26, life: 0, max: 1.6, text, col: col || '#ffd166' }); };
  R.drawParticles = function (dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96;
      const a = 1 - p.life / p.max;
      if (p.text) {
        ctx.font = '700 15px "Chakra Petch", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(3,5,11,' + a * 0.7 + ')'; ctx.fillText(p.text, p.x + 1, p.y + 1);
        ctx.fillStyle = rgba(p.col, a); ctx.fillText(p.text, p.x, p.y);
      } else {
        ctx.fillStyle = rgba(p.col, a); ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      }
    }
  };

  /* ---------- loading screen ----------
   * Three broken rings spin out of sync. Each time a real loading task
   * finishes (fonts, the planet texture, the starfield, the route solver),
   * one ring decelerates and locks with its gap at the top. When all three
   * line up, a beam of light drops through the gaps and ignites the hub. */
  R.drawLoading = function (S, t) {
    const cx = W / 2, cy = H * 0.46;
    const base = Math.min(W, H) * 0.2;
    const alpha = S.alpha === undefined ? 1 : S.alpha;
    ctx.save(); ctx.globalAlpha = alpha;
    // Vignette.
    const vg = ctx.createRadialGradient(cx, cy, base * 0.5, cx, cy, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(10,20,36,0.0)'); vg.addColorStop(1, 'rgba(0,0,0,0.65)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    const expand = S.expand || 0;
    for (let i = 0; i < 3; i++) {
      const ring = S.rings[i];
      const rr = base * (1 - i * 0.24) * (1 + expand * (1.6 + i * 0.25));
      const gapA = 0.42;
      const a0 = ring.angle - Math.PI / 2 + gapA / 2, a1 = ring.angle - Math.PI / 2 + TAU - gapA / 2;
      const lockFlash = ring.lockT ? Math.max(0, 1 - (t - ring.lockT) / 0.6) : 0;
      const col = ring.locked ? '#7dffb2' : '#5ef0ff';
      ctx.globalAlpha = alpha * (1 - expand);
      ctx.strokeStyle = rgba(col, 0.12 + lockFlash * 0.3); ctx.lineWidth = 12 + lockFlash * 14;
      ctx.beginPath(); ctx.arc(cx, cy, rr, a0, a1); ctx.stroke();
      ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(cx, cy, rr, a0, a1); ctx.stroke();
      // Tick marks.
      ctx.strokeStyle = rgba(col, 0.35); ctx.lineWidth = 1;
      for (let j = 0; j < 48; j++) {
        const a = ring.angle + (j / 48) * TAU - Math.PI / 2;
        const rel = ((a - a0) % TAU + TAU) % TAU;
        if (rel > a1 - a0) continue;
        const l = j % 6 === 0 ? 7 : 3;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (rr + 5), cy + Math.sin(a) * (rr + 5)); ctx.lineTo(cx + Math.cos(a) * (rr + 5 + l), cy + Math.sin(a) * (rr + 5 + l)); ctx.stroke();
      }
      // Gap edge caps.
      ctx.fillStyle = col;
      for (const ea of [a0, a1]) { ctx.beginPath(); ctx.arc(cx + Math.cos(ea) * rr, cy + Math.sin(ea) * rr, 2.6, 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = alpha;
    // Hub.
    const hubGlow = S.hub || 0;
    const hr = base * 0.16;
    const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, hr * (2 + hubGlow * 6));
    hg.addColorStop(0, `rgba(230,255,255,${0.35 + hubGlow * 0.65})`); hg.addColorStop(0.3, `rgba(94,240,255,${0.15 + hubGlow * 0.4})`); hg.addColorStop(1, 'rgba(94,240,255,0)');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(cx, cy, hr * (2 + hubGlow * 6), 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(160,230,255,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, hr, 0, TAU); ctx.stroke();
    // Beam through the aligned gaps.
    if (S.beam > 0) {
      const by = -20 + (cy + 20) * Math.min(1, S.beam);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const [w, al] of [[34, 0.1], [12, 0.3], [3, 1]]) {
        ctx.strokeStyle = `rgba(200,255,240,${al * (1 - expand)})`; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(cx, -20); ctx.lineTo(cx, by); ctx.stroke();
      }
      ctx.restore();
    }
    // Shockwave.
    if (S.wave > 0) {
      ctx.strokeStyle = `rgba(190,255,240,${Math.max(0, 1 - S.wave)})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, base * 0.2 + S.wave * Math.max(W, H) * 0.7, 0, TAU); ctx.stroke();
    }
    // Text.
    ctx.globalAlpha = alpha * (1 - expand);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 13px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillStyle = '#9fe9ff';
    ctx.fillText('RING ALIGNMENT  ' + String(Math.round(S.progress * 100)).padStart(3, ' ') + '%', cx, cy + base + 42);
    ctx.font = '500 11px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillStyle = 'rgba(159,200,230,0.7)';
    ctx.fillText(S.status || '', cx, cy + base + 62);
    // Corner header.
    ctx.textAlign = 'left'; ctx.font = '500 11px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillStyle = 'rgba(159,200,230,0.6)';
    ctx.fillText('HALCYON STATION  //  EMERGENCY CHANNEL 7', 18, 22);
    ctx.textAlign = 'right';
    ctx.fillText('ORBIT: VEYRA  //  9.4 LY FROM EARTH', W - 18, 22);
    // Terminal log.
    ctx.textAlign = 'left';
    const lh = 17, lx = Math.max(16, W * 0.04);
    let ly = H - 24 - (S.log.length - 1) * lh;
    ctx.font = `500 ${W < 520 ? 10 : 12}px "IBM Plex Mono", ui-monospace, monospace`;
    for (const line of S.log) {
      const red = line.red;
      if (red && Math.sin(t * 8) < -0.3) { ly += lh; continue; }
      ctx.fillStyle = red ? '#ff6b6b' : line.dim ? 'rgba(159,200,230,0.5)' : 'rgba(200,230,250,0.85)';
      ctx.fillText(line.text, lx, ly);
      ly += lh;
    }
    // Scanlines.
    ctx.globalAlpha = alpha * 0.06; ctx.fillStyle = '#000';
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
    ctx.restore();
  };

  SW.Render = R;
})();
