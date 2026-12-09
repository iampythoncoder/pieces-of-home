/* Pieces of Home: the Ark, where everyone lives after the impact.
 *
 *   SG.ArkModel.build(THREE) -> { g, update(dt), setStatus({ power, greenhouse, tracking }, snap) }
 *
 * The long axis is +y. About 190 units across the habitat ring and 190 tall from
 * the engine bells to the mast tip, centred near the origin. Every mesh, texture
 * and light is generated here in code; nothing is downloaded.
 *
 * Top to bottom:
 *   mast and beacon, bridge with its window band, two tracking dishes     y  58 .. 98
 *   docking collar: four ports, one shuttle docked, floodlights           y  31 .. 38
 *   habitat ring: 24 modules, greenhouse canopies, 6 lattice spokes        y  10   (spins)
 *     with lift cars running up and down them
 *   farm torus: glass all round, 4 spokes                                 y -14   (spins the other way,
 *                                                                                  so the ship doesn't turn)
 *   solar wings with nav lights on the tips                               y -30
 *   propellant tanks in gold foil                                         y -42
 *   fusion reactor: plasma ring in a cage, four radiators                 y -62
 *   engine block: five bells, idling                                      y -80 .. -92
 * Two more shuttles fly a slow loop around the ship.
 *
 * setStatus follows the campaign's ship status (0..3 each): power lights the windows,
 * the plasma ring and the radiators; greenhouse turns the farm glass from violet grow
 * lamps to green; tracking lights the dish and mast beacons. */
(function () {
  'use strict';
  const SG = (window.SG = window.SG || {});

  function build(THREE) {
    const T = THREE, PI = Math.PI, TAU = PI * 2;

    /* ---------- small helpers ---------- */
    const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
    const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    const lerp = (a, b, t) => a + (b - a) * t;
    const lin = hex => new T.Color(hex).convertSRGBToLinear();
    function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    function M(p, r, s) {
      const q = new T.Quaternion();
      if (r) q.setFromEuler(new T.Euler(r[0] || 0, r[1] || 0, r[2] || 0, r[3] || 'XYZ'));
      const sc = s === undefined ? [1, 1, 1] : typeof s === 'number' ? [s, s, s] : s;
      return new T.Matrix4().compose(new T.Vector3(p[0], p[1], p[2]), q, new T.Vector3(sc[0], sc[1], sc[2]));
    }
    /* A matrix that points local +y along dir, at p. */
    function aimY(p, dir, s) {
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dir[0], dir[1], dir[2]).normalize());
      const sc = s === undefined ? [1, 1, 1] : typeof s === 'number' ? [s, s, s] : s;
      return new T.Matrix4().compose(new T.Vector3(p[0], p[1], p[2]), q, new T.Vector3(sc[0], sc[1], sc[2]));
    }
    const polar = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];

    /* Merge parts that share one material into one mesh (one draw call). */
    function merge(list, withColor) {
      const baked = []; let n = 0;
      for (const p of list) {
        const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
        if (!g.attributes.normal) g.computeVertexNormals();
        if (p.m) g.applyMatrix4(p.m);
        baked.push({ g, flip: !!p.m && p.m.determinant() < 0, col: p.col === undefined ? null : lin(p.col) });
        n += g.attributes.position.count;
      }
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = withColor ? new Float32Array(n * 3) : null;
      let o = 0;
      for (const b of baked) {
        const P = b.g.attributes.position.array, N = b.g.attributes.normal.array, U = b.g.attributes.uv ? b.g.attributes.uv.array : null, cnt = b.g.attributes.position.count;
        for (let i = 0; i < cnt; i++) {
          const k = i % 3, s = b.flip ? (k === 1 ? i + 1 : k === 2 ? i - 1 : i) : i, d = o + i;
          pos[d * 3] = P[s * 3]; pos[d * 3 + 1] = P[s * 3 + 1]; pos[d * 3 + 2] = P[s * 3 + 2];
          nor[d * 3] = N[s * 3]; nor[d * 3 + 1] = N[s * 3 + 1]; nor[d * 3 + 2] = N[s * 3 + 2];
          if (U) { uv[d * 2] = U[s * 2]; uv[d * 2 + 1] = U[s * 2 + 1]; }
          if (col) { const c = b.col || { r: 1, g: 1, b: 1 }; col[d * 3] = c.r; col[d * 3 + 1] = c.g; col[d * 3 + 2] = c.b; }
        }
        o += cnt; b.g.dispose();
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      if (col) geo.setAttribute('color', new T.BufferAttribute(col, 3));
      geo.computeBoundingSphere();
      return geo;
    }
    function Bucket(withColor) { this.list = []; this.withColor = !!withColor; }
    Bucket.prototype.add = function (geo, m, col) { this.list.push({ geo, m, col }); return this; };
    Bucket.prototype.mesh = function (mat) { const m = new T.Mesh(merge(this.list, this.withColor), mat); this.list = []; return m; };

    /* A cylinder between two points. */
    function rod(a, b, r0, r1, seg) {
      const A = new T.Vector3().fromArray(a), B = new T.Vector3().fromArray(b), d = B.clone().sub(A), L = d.length();
      const geo = new T.CylinderGeometry(r1 === undefined ? r0 : r1, r0, L, seg || 8, 1, false);
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
      geo.applyMatrix4(new T.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new T.Vector3(1, 1, 1)));
      return geo;
    }
    /* A box from a to b (its long side), w wide and h thick; up picks the roll. */
    function beam(a, b, w, h, up) {
      const A = new T.Vector3().fromArray(a), B = new T.Vector3().fromArray(b), d = B.clone().sub(A), L = d.length();
      const geo = new T.BoxGeometry(w, L, h || w);
      const y = d.clone().normalize(), u = new T.Vector3().fromArray(up || [0, 1, 0]);
      let x = new T.Vector3().crossVectors(y, u); if (x.lengthSq() < 1e-6) x = new T.Vector3().crossVectors(y, new T.Vector3(1, 0, 0)); x.normalize();
      const z = new T.Vector3().crossVectors(x, y).normalize();
      const m = new T.Matrix4().makeBasis(x, y, z); m.setPosition(A.clone().add(B).multiplyScalar(0.5));
      geo.applyMatrix4(m);
      return geo;
    }
    const lathe = (pts, seg) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), seg || 32);
    const ringY = (r, tube, rs, ts) => new T.TorusGeometry(r, tube, rs, ts).rotateX(PI / 2);

    /* A closed rounded-rectangle profile (x = radial, y = up), counter-clockwise, with
     * texture v by arc length and where each face starts and ends in v. */
    function roundRect(hw, hh, cr, nc) {
      const C = [[hw - cr, -hh + cr, -PI / 2], [hw - cr, hh - cr, 0], [-hw + cr, hh - cr, PI / 2], [-hw + cr, -hh + cr, PI]];
      const pts = [], marks = [];
      for (const [cx, cy, a0] of C) { marks.push(pts.length); for (let i = 0; i <= nc; i++) { const a = a0 + i / nc * PI / 2; pts.push([cx + Math.cos(a) * cr, cy + Math.sin(a) * cr]); } }
      pts.push(pts[0].slice());
      const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const L = len[len.length - 1], v = len.map(x => x / L);
      const st = k => v[marks[k]], en = k => v[marks[k] + nc];
      return { pts, v, faces: { outer: [en(0), st(1)], top: [en(1), st(2)], inner: [en(2), st(3)], bottom: [en(3), 1] } };
    }
    /* Sweep a profile round the y axis at radius R, from angle a0 to a1. Outward faces. */
    function sweep(R, a0, a1, prof, segs) {
      const np = prof.pts.length, pos = [], uv = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const a = a0 + (a1 - a0) * i / segs, c = Math.cos(a), s = Math.sin(a);
        for (let j = 0; j < np; j++) { const [dr, dy] = prof.pts[j]; pos.push((R + dr) * c, dy, (R + dr) * s); uv.push(1 - i / segs, prof.v[j]); }
      }
      for (let i = 0; i < segs; i++) for (let j = 0; j < np - 1; j++) {
        const a = i * np + j, b = a + np, c = a + 1, d = b + 1;
        idx.push(a, c, b, c, d, b);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }
    /* A flat cap in the radial plane at angle a, shaped like the profile. */
    function cap(R, a, prof) {
      const sh = new T.Shape(prof.pts.slice(0, -1).map(p => new T.Vector2(p[0], p[1]))), geo = new T.ShapeGeometry(sh);
      const p = geo.attributes.position, c = Math.cos(a), s = Math.sin(a);
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, (R + x) * c, y, (R + x) * s); }
      geo.computeVertexNormals();
      return geo;
    }

    /* ---------- painted textures ---------- */
    const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    function texOf(c, srgb, rep) {
      const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 4;
      if (rep) { t.wrapS = T.RepeatWrapping; t.repeat.set(rep, 1); }
      return t;
    }
    const R = rng(7);
    const shade = (hex, k) => { const c = new T.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };
    /* Hull plating in the rectangle (x, y, w, h): panels of random width, seams, rivets. */
    function plates(g, x, y, w, h, base, rowH, rnd) {
      for (let yy = y; yy < y + h - 1; yy += rowH) {
        const hh = Math.min(rowH, y + h - yy);
        for (let xx = x; xx < x + w - 1;) {
          const ww = Math.min(x + w - xx, 26 + Math.floor(rnd() * 90));
          g.fillStyle = shade(base, (rnd() - 0.5) * 0.07); g.fillRect(xx, yy, ww, hh);
          if (rnd() < 0.18) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(xx + 4, yy + 4, Math.max(2, ww - 8), Math.max(2, hh - 8)); }
          g.fillStyle = 'rgba(20,28,38,0.55)'; g.fillRect(xx, yy, 2, hh);
          g.fillStyle = 'rgba(255,255,255,0.35)';
          for (let ry = yy + 4; ry < yy + hh - 2; ry += 7) g.fillRect(xx + 4, ry, 1.5, 1.5);
          xx += ww;
        }
        g.fillStyle = 'rgba(20,28,38,0.6)'; g.fillRect(x, yy, w, 2);
      }
    }
    function hazard(g, x, y, w, h, vertical) {
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      g.fillStyle = '#1b1d22'; g.fillRect(x, y, w, h);
      g.fillStyle = '#f2b21a';
      const L = vertical ? h : w, S = 14;
      for (let k = -2; k < L / S + 2; k++) {
        g.beginPath();
        if (vertical) { g.moveTo(x, y + k * S); g.lineTo(x + w, y + k * S + w); g.lineTo(x + w, y + k * S + w + S / 2); g.lineTo(x, y + k * S + S / 2); }
        else { g.moveTo(x + k * S, y); g.lineTo(x + k * S + S / 2, y); g.lineTo(x + k * S + S / 2 + h, y + h); g.lineTo(x + k * S + h, y + h); }
        g.fill();
      }
      g.restore();
    }
    /* A row of windows: frames on the paint, lit panes on the glow map. */
    function windows(g, e, x, y, w, ww, wh, step, litP, rnd) {
      for (let xx = x; xx + ww <= x + w; xx += step) {
        g.fillStyle = '#26303c'; g.fillRect(xx - 2, y - 2, ww + 4, wh + 4);
        g.fillStyle = '#0c141e'; g.fillRect(xx, y, ww, wh);
        if (rnd() < litP) {
          const warm = rnd() < 0.72;
          e.fillStyle = warm ? (rnd() < 0.5 ? '#ffd9a0' : '#ffc77a') : '#bfe6ff';
          e.globalAlpha = 0.65 + rnd() * 0.35; e.fillRect(xx, y, ww, wh); e.globalAlpha = 1;
        }
      }
    }

    // Spine modules: u around the cylinder, v along it (canvas top = top of the module).
    function paintSpine(decal) {
      const W = 1024, H = 256, c = cv(W, H), ce = cv(W, H), g = c.getContext('2d'), e = ce.getContext('2d'), rnd = rng(decal ? 31 : 13);
      e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
      plates(g, 0, 0, W, H, '#bcc5ce', 42, rnd);
      hazard(g, 0, 4, W, 12); hazard(g, 0, H - 16, W, 12);
      g.fillStyle = '#3fc9d3'; g.fillRect(0, 22, W, 5); g.fillRect(0, H - 27, W, 5);
      windows(g, e, 8, 96, W - 16, 12, 18, 24, 0.7, rnd);
      windows(g, e, 20, 130, W - 32, 12, 18, 24, 0.6, rnd);
      if (decal) {
        g.fillStyle = '#16304a'; g.fillRect(560, 44, 330, 44); g.fillRect(140, 168, 300, 52);
        g.font = 'bold 40px system-ui, Arial, sans-serif'; g.fillStyle = '#f4f7fa'; g.textBaseline = 'middle';
        g.fillText('A R K  ·  01', 586, 67);
        g.font = 'bold 26px system-ui, Arial, sans-serif'; g.fillText('HOME  WHILE  WE  MEND', 156, 194);
        // a small globe emblem
        g.beginPath(); g.arc(470, 194, 22, 0, TAU); g.fillStyle = '#2f6fb0'; g.fill();
        g.fillStyle = '#5bb34a'; g.beginPath(); g.ellipse(463, 188, 9, 12, 0.4, 0, TAU); g.fill(); g.beginPath(); g.ellipse(478, 203, 6, 7, -0.3, 0, TAU); g.fill();
        g.strokeStyle = '#5ef0ff'; g.lineWidth = 3; g.beginPath(); g.arc(470, 194, 27, 0, TAU); g.stroke();
      }
      return { map: texOf(c, true), emi: texOf(ce, true) };
    }
    // Habitat ring modules: u along the module, v around the profile (faces from roundRect).
    function paintRing(prof) {
      const W = 1024, H = 512, c = cv(W, H), ce = cv(W, H), g = c.getContext('2d'), e = ce.getContext('2d'), rnd = rng(19);
      e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
      const yOf = v => (1 - v) * H, band = f => [yOf(prof.faces[f][1]), yOf(prof.faces[f][0])];
      plates(g, 0, 0, W, H, '#c3cad2', 38, rnd);
      // Outer face: two rows of cabin windows.
      { const [y0, y1] = band('outer'), hgt = y1 - y0;
        windows(g, e, 22, y0 + hgt * 0.2, W - 44, 13, Math.max(8, hgt * 0.2), 26, 0.74, rnd);
        windows(g, e, 34, y0 + hgt * 0.56, W - 68, 13, Math.max(8, hgt * 0.2), 26, 0.62, rnd); }
      // Top: hatches, a walkway and handrail.
      { const [y0, y1] = band('top'), hgt = y1 - y0;
        g.fillStyle = '#8f99a5'; g.fillRect(0, y0 + hgt * 0.42, W, hgt * 0.16);
        g.fillStyle = 'rgba(255,255,255,0.5)'; for (let x = 0; x < W; x += 18) g.fillRect(x, y0 + hgt * 0.44, 9, 2);
        for (let k = 0; k < 6; k++) { const x = 60 + k * 160 + rnd() * 30; g.fillStyle = '#525c68'; g.fillRect(x, y0 + hgt * 0.12, 44, hgt * 0.22); g.fillStyle = '#f2b21a'; g.fillRect(x, y0 + hgt * 0.12, 44, 3); } }
      // Inner face: the accent stripe, a row of small portholes.
      { const [y0, y1] = band('inner'), hgt = y1 - y0;
        g.fillStyle = '#2aa9b4'; g.fillRect(0, y0 + hgt * 0.12, W, hgt * 0.14);
        windows(g, e, 40, y0 + hgt * 0.5, W - 80, 9, Math.max(6, hgt * 0.16), 40, 0.5, rnd); }
      // Underside: darker, with radiator slats.
      { const [y0, y1] = band('bottom'); g.fillStyle = 'rgba(30,36,44,0.45)'; g.fillRect(0, y0, W, y1 - y0);
        g.fillStyle = 'rgba(210,220,230,0.25)'; for (let x = 8; x < W; x += 12) g.fillRect(x, y0 + 4, 4, y1 - y0 - 8); }
      hazard(g, 0, 0, 16, H, true); hazard(g, W - 16, 0, 16, H, true);
      g.font = 'bold 22px system-ui, Arial, sans-serif'; g.fillStyle = '#1d2b3c'; g.textBaseline = 'middle';
      { const [y0, y1] = band('outer'); g.fillText('HAB', 40, (y0 + y1) / 2); g.fillText('HAB', W - 92, (y0 + y1) / 2); }
      return { map: texOf(c, true), emi: texOf(ce, true) };
    }
    // Greenhouse glass. The glow map keeps grow lamps in red + blue and plants in green, so the
    // material's emissive colour picks what shows: violet lamps over bare beds, then green growth.
    function paintGlass() {
      const W = 1024, H = 256, c = cv(W, H), ce = cv(W, H), g = c.getContext('2d'), e = ce.getContext('2d'), rnd = rng(23);
      g.fillStyle = '#0b1a24'; g.fillRect(0, 0, W, H);
      e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
      e.globalCompositeOperation = 'lighter';
      for (let y = 0; y < H; y += 32) for (let x = 0; x < W; x += 48) {
        g.fillStyle = '#3a2a1c'; g.fillRect(x + 4, y + 20, 40, 9);                       // the bed
        g.fillStyle = 'rgba(120,200,160,0.08)'; g.fillRect(x + 3, y + 3, 42, 17);
        for (let k = 0; k < 7; k++) {                                                    // a row of plants
          const px = x + 7 + k * 5.6 + rnd() * 2, h = 5 + rnd() * 9, l = 0.45 + rnd() * 0.55;
          e.fillStyle = `rgba(0,${Math.round(255 * l)},0,1)`;
          e.beginPath(); e.ellipse(px, y + 22 - h * 0.5, 2.2 + rnd() * 1.6, h * 0.5, (rnd() - 0.5) * 0.5, 0, TAU); e.fill();
        }
        e.fillStyle = 'rgba(255,0,255,1)'; e.fillRect(x + 5, y + 4, 38, 3);              // the grow lamp
        e.fillStyle = 'rgba(70,0,90,1)'; e.fillRect(x + 5, y + 7, 38, 12);               // its light on the leaves
      }
      e.globalCompositeOperation = 'source-over';
      g.fillStyle = '#c9d4de'; for (let x = 0; x < W; x += 48) g.fillRect(x, 0, 3, H); for (let y = 0; y < H; y += 32) g.fillRect(0, y, W, 3);
      return { map: texOf(c, true, 6), emi: texOf(ce, true, 6) };
    }
    function paintSolar() {
      const W = 256, H = 512, c = cv(W, H), g = c.getContext('2d');
      g.fillStyle = '#c9a24a'; g.fillRect(0, 0, W, H);
      const cw = (W - 12) / 4, ch = (H - 12) / 12;
      for (let j = 0; j < 12; j++) for (let i = 0; i < 4; i++) {
        const x = 6 + i * cw, y = 6 + j * ch, gr = g.createLinearGradient(x, y, x + cw, y + ch);
        gr.addColorStop(0, '#1c3a7a'); gr.addColorStop(0.55, '#0d1f48'); gr.addColorStop(1, '#16306a');
        g.fillStyle = gr; g.fillRect(x + 1, y + 1, cw - 2, ch - 2);
        g.fillStyle = 'rgba(170,190,220,0.45)'; for (let k = 1; k < 4; k++) g.fillRect(x + 1, y + k * ch / 4, cw - 2, 1);
      }
      return texOf(c, true);
    }
    function paintFoil() {
      const W = 256, H = 256, c = cv(W, H), g = c.getContext('2d'), rnd = rng(41);
      g.fillStyle = '#c9952e'; g.fillRect(0, 0, W, H);
      for (let k = 0; k < 420; k++) {
        const x = rnd() * W, y = rnd() * H, s = 8 + rnd() * 26, l = rnd();
        g.fillStyle = l < 0.5 ? `rgba(90,52,8,${0.12 + rnd() * 0.18})` : `rgba(255,236,170,${0.12 + rnd() * 0.25})`;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * s * 2, y + (rnd() - 0.5) * s * 2); g.lineTo(x + (rnd() - 0.5) * s * 2, y + (rnd() - 0.5) * s * 2); g.fill();
      }
      g.fillStyle = 'rgba(60,40,10,0.5)'; g.fillRect(0, 40, W, 6); g.fillRect(0, H - 46, W, 6);
      return texOf(c, true);
    }
    // Radiators: u across the fin, v along it (v = 0 at the reactor end).
    function paintRadiator() {
      const W = 256, H = 512, c = cv(W, H), ce = cv(W, H), g = c.getContext('2d'), e = ce.getContext('2d');
      g.fillStyle = '#d7dce2'; g.fillRect(0, 0, W, H); e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
      for (let x = 10; x < W; x += 18) {
        g.fillStyle = '#8c97a3'; g.fillRect(x, 0, 6, H);
        const gr = e.createLinearGradient(0, H, 0, 0);
        gr.addColorStop(0, 'rgba(255,120,40,1)'); gr.addColorStop(0.5, 'rgba(255,70,20,0.55)'); gr.addColorStop(1, 'rgba(160,30,10,0.12)');
        e.fillStyle = gr; e.fillRect(x + 1, 0, 4, H);
      }
      g.fillStyle = 'rgba(30,36,44,0.6)'; for (let y = 0; y < H; y += 64) g.fillRect(0, y, W, 3);
      hazard(g, 0, H - 14, W, 14);
      return { map: texOf(c, true), emi: texOf(ce, true) };
    }
    function paintBridge() {
      const W = 1024, H = 64, c = cv(W, H), ce = cv(W, H), g = c.getContext('2d'), e = ce.getContext('2d');
      g.fillStyle = '#0a121c'; g.fillRect(0, 0, W, H); e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 32) {
        g.fillStyle = '#5b6878'; g.fillRect(x, 0, 4, H);
        const gr = e.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(190,240,255,0.95)'); gr.addColorStop(1, 'rgba(90,200,255,0.55)');
        e.fillStyle = gr; e.fillRect(x + 6, 10, 24, H - 20);
      }
      g.fillStyle = '#5b6878'; g.fillRect(0, 0, W, 6); g.fillRect(0, H - 6, W, 6);
      return { map: texOf(c, true, 3), emi: texOf(ce, true, 3) };
    }
    function glowTex() {
      const c = cv(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      return texOf(c, false);
    }
    // A starry sky with the sun and Earth in it, for reflections (the same idea as the tug's).
    function makeEnv() {
      const S = 64, sun = new T.Vector3(0.55, 0.45, -0.7).normalize(), earth = new T.Vector3(-0.85, -0.1, 0.5).normalize(), imgs = [];
      const face = [(a, b) => [1, -b, -a], (a, b) => [-1, -b, a], (a, b) => [a, 1, b], (a, b) => [a, -1, -b], (a, b) => [a, -b, 1], (a, b) => [-a, -b, -1]];
      const enc = x => Math.round(255 * Math.min(1, x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055));
      for (let f = 0; f < 6; f++) {
        const c = cv(S, S), ctx = c.getContext('2d'), img = ctx.createImageData(S, S);
        for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
          const d = face[f]((i + 0.5) / S * 2 - 1, (j + 0.5) / S * 2 - 1), l = Math.hypot(d[0], d[1], d[2]);
          const x = -d[0] / l, y = d[1] / l, z = d[2] / l;
          const up = smooth(-0.3, 1, y), ds = Math.max(0, x * sun.x + y * sun.y + z * sun.z), de = Math.max(0, x * earth.x + y * earth.y + z * earth.z);
          const sp = Math.pow(ds, 220) * 14 + Math.pow(ds, 12) * 0.35, ep = Math.pow(de, 4);
          const r = 0.006 + up * 0.05 + sp + ep * 0.06, g = 0.008 + up * 0.07 + sp * 0.93 + ep * 0.12, b = 0.016 + up * 0.12 + sp * 0.82 + ep * 0.22;
          const k = (j * S + i) * 4; img.data[k] = enc(r); img.data[k + 1] = enc(g); img.data[k + 2] = enc(b); img.data[k + 3] = 255;
        }
        ctx.putImageData(img, 0, 0); imgs.push(c);
      }
      const tex = new T.CubeTexture(imgs); tex.encoding = T.sRGBEncoding; tex.needsUpdate = true;
      return tex;
    }

    const env = makeEnv(), gTex = glowTex();
    const HAB = roundRect(4.8, 3.8, 1.6, 4), COLLAR = roundRect(5.4, 4.4, 1.2, 3);
    const tSpine = paintSpine(false), tDecal = paintSpine(true), tRing = paintRing(HAB), tGlass = paintGlass(), tRad = paintRadiator(), tBridge = paintBridge();
    tSpine.map.wrapS = tSpine.emi.wrapS = T.RepeatWrapping;

    /* ---------- materials ---------- */
    const std = o => new T.MeshStandardMaterial(Object.assign({ envMap: env, envMapIntensity: 1.1 }, o));
    const mSpine = std({ map: tSpine.map, emissiveMap: tSpine.emi, emissive: 0xffffff, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.5 });
    const mDecal = std({ map: tDecal.map, emissiveMap: tDecal.emi, emissive: 0xffffff, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.5 });
    const mRing = std({ map: tRing.map, emissiveMap: tRing.emi, emissive: 0xffffff, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.48 });
    const mMetal = std({ vertexColors: true, metalness: 0.78, roughness: 0.34, envMapIntensity: 1.35, side: T.DoubleSide });
    const mGlass = std({ map: tGlass.map, emissiveMap: tGlass.emi, emissive: 0x8a5bff, emissiveIntensity: 0.4, metalness: 0.65, roughness: 0.1, envMapIntensity: 2.0 });
    const mSolar = std({ map: paintSolar(), metalness: 0.55, roughness: 0.22, envMapIntensity: 1.8, side: T.DoubleSide });
    const mFoil = std({ map: paintFoil(), metalness: 0.92, roughness: 0.3, envMapIntensity: 1.6, side: T.DoubleSide });
    const mRad = std({ map: tRad.map, emissiveMap: tRad.emi, emissive: 0xffffff, emissiveIntensity: 0.5, metalness: 0.2, roughness: 0.6, side: T.DoubleSide });
    const mBridge = std({ map: tBridge.map, emissiveMap: tBridge.emi, emissive: 0xffffff, emissiveIntensity: 1.0, metalness: 0.8, roughness: 0.08, envMapIntensity: 2.2 });
    const mBulb = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const mPlasma = new T.MeshBasicMaterial({ color: 0xbff6ff, toneMapped: false });
    const mBell = new T.MeshBasicMaterial({ color: 0xff9a4a, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide });
    const mPlume = new T.MeshBasicMaterial({ color: 0x7fc8ff, transparent: true, opacity: 0.12, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide });
    const sprite = (color, size, op) => { const s = new T.Sprite(new T.SpriteMaterial({ map: gTex, color, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: op === undefined ? 1 : op })); s.scale.set(size, size, 1); return s; };

    const C_STEEL = 0x9aa3ad, C_LIGHT = 0xd4dae1, C_DARK = 0x3a3f48, C_GUN = 0x262a31, C_BRONZE = 0xb98a4e, C_WHITE = 0xe9edf1, C_TEAL = 0x3fc9d3;

    /* ---------- the build ---------- */
    const g = new T.Group(); g.name = 'ark';
    const spinA = new T.Group(), spinB = new T.Group(); g.add(spinA); g.add(spinB);
    const metal = new Bucket(true), metalA = new Bucket(true), metalB = new Bucket(true), bulbs = new Bucket(true), bulbsA = new Bucket(true);
    const blinkers = [], beacons = [];

    /* Spine: a structural core, textured modules, collars between them, and an outside truss. */
    metal.add(new T.CylinderGeometry(4.2, 4.2, 112, 20, 1, true), M([0, 4, 0]), C_GUN);
    const spineMods = new Bucket(false), decalMods = new Bucket(false);
    [[-24, 8], [-4, 9], [45, 9]].forEach(([y, h]) => spineMods.add(new T.CylinderGeometry(6.6, 6.6, h, 32, 1, false), M([0, y, 0])));
    decalMods.add(new T.CylinderGeometry(6.8, 6.8, 10, 32, 1, false), M([0, 21, 0]));
    g.add(spineMods.mesh(mSpine)); g.add(decalMods.mesh(mDecal));
    [-28.6, -19.4, -9, 1, 15.6, 26.4, 40, 50].forEach(y => { metal.add(new T.CylinderGeometry(7.4, 7.4, 1.3, 32), M([0, y, 0]), C_DARK); metal.add(new T.TorusGeometry(7.4, 0.28, 6, 40), M([0, y + 0.7, 0], [PI / 2, 0, 0]), C_STEEL); });
    // Truss rails and cross-bracing on two faces.
    for (let k = 0; k < 4; k++) {
      const a = PI / 4 + k * PI / 2, p0 = polar(9.4, a, -27), p1 = polar(9.4, a, 50);
      metal.add(beam(p0, p1, 0.55, 0.55), null, C_STEEL);
      if (k % 2 === 0) {
        const b = a + PI / 2;
        for (let y = -27; y < 49; y += 5.5) metal.add(beam(polar(9.4, a, y), polar(9.4, b, y + 5.5), 0.28, 0.28), null, C_STEEL);
      }
      for (let y = -24; y < 50; y += 8) bulbs.add(new T.BoxGeometry(0.5, 0.5, 0.5), M(polar(9.9, a, y)), 0x7ff3ff);
    }

    /* Docking collar: four ports with lit rims; a shuttle sits in one; floodlights. */
    metal.add(new T.CylinderGeometry(10.5, 10.5, 7, 32), M([0, 34, 0]), C_LIGHT);
    metal.add(new T.CylinderGeometry(11, 11, 0.8, 32), M([0, 37.6, 0]), C_DARK);
    metal.add(new T.CylinderGeometry(11, 11, 0.8, 32), M([0, 30.4, 0]), C_DARK);
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2, d = [Math.cos(a), 0, Math.sin(a)];
      metal.add(rod(polar(10, a, 34), polar(15.5, a, 34), 2.6, 2.6, 20), null, C_STEEL);
      metal.add(ringY(2.6, 0.35, 8, 28), aimY(polar(15.6, a, 34), d), C_DARK);
      bulbs.add(ringY(2.0, 0.16, 6, 28), aimY(polar(15.9, a, 34), d), k === 0 ? 0x7dff9a : 0xffd27a);
      const f = sprite(0xfff1d6, 7, 0.55); f.position.set(...polar(12, a + 0.35, 38.5)); g.add(f);
    }

    /* Bridge: a lathed command deck with a window band, and the mast. */
    g.add(new T.Mesh(lathe([[0.01, 57.6], [4.8, 57.8], [7.4, 59.4], [11.6, 62.4], [12.5, 64], [12.5, 66.6], [11.8, 68.1], [9.2, 70.4], [5.4, 72], [1.6, 72.7], [0.01, 72.8]], 48), std({ map: tSpine.map, emissiveMap: tSpine.emi, emissive: 0xffffff, emissiveIntensity: 0.5, metalness: 0.35, roughness: 0.45, side: T.DoubleSide })));
    { const band = new T.Mesh(new T.CylinderGeometry(12.56, 12.56, 2.3, 64, 1, true), mBridge); band.position.y = 65.3; g.add(band); }
    metal.add(new T.TorusGeometry(12.6, 0.3, 6, 64), M([0, 66.55, 0], [PI / 2, 0, 0]), C_STEEL);
    metal.add(new T.TorusGeometry(12.6, 0.3, 6, 64), M([0, 64.05, 0], [PI / 2, 0, 0]), C_STEEL);
    metal.add(rod([0, 72.6, 0], [0, 96, 0], 0.6, 0.25, 8), null, C_LIGHT);
    metal.add(beam([-5, 82, 0], [5, 82, 0], 0.35, 0.35), null, C_STEEL);
    metal.add(beam([0, 88, -3.6], [0, 88, 3.6], 0.3, 0.3), null, C_STEEL);
    [[-5, 82, 0], [5, 82, 0], [0, 88, -3.6], [0, 88, 3.6]].forEach((p, i) => { metal.add(rod(p, [p[0], p[1] + 3, p[2]], 0.08, 0.04, 4), null, C_STEEL); bulbs.add(new T.SphereGeometry(0.35, 8, 6), M(p), 0xff4a3a); blinkers.push({ s: sprite(0xff4a3a, 3.2), p, ph: i * 0.4, kind: 'red' }); });
    for (let k = 0; k < 6; k++) metal.add(rod(polar(3.4, k * PI / 3, 71.6), polar(5.8, k * PI / 3, 76 + (k % 2) * 3), 0.07, 0.05, 4), null, C_STEEL);
    const beacon = sprite(0x5ef0ff, 16); beacon.position.set(0, 97, 0); g.add(beacon); beacons.push(beacon);

    /* Tracking dishes on arms: a big one that sweeps, a small one fixed. */
    function dish(r, f, col) {
      const b = new Bucket(true), pts = [];
      for (let i = 0; i <= 10; i++) { const x = r * i / 10; pts.push([Math.max(0.01, x), x * x / (4 * f)]); }
      b.add(lathe(pts, 36), null, col);
      const top = r * r / (4 * f);
      b.add(new T.TorusGeometry(r, 0.14, 6, 48), M([0, top, 0], [PI / 2, 0, 0]), C_STEEL);
      for (let k = 0; k < 3; k++) b.add(rod(polar(r * 0.92, k * TAU / 3, top), [0, f, 0], 0.07, 0.07, 4), null, C_STEEL);
      b.add(new T.ConeGeometry(r * 0.08, r * 0.18, 10), M([0, f - r * 0.06, 0], [PI, 0, 0]), C_DARK);
      for (let k = 0; k < 8; k++) b.add(beam([0, 0.2, 0], polar(r * 0.95, k * PI / 4, top - 0.2), 0.12, 0.3), null, C_DARK);
      b.add(rod([0, -1.6, 0], [0, 0.3, 0], 0.5, 0.7, 10), null, C_DARK);
      return b.mesh(mMetal);
    }
    const dishA = new T.Group(); dishA.position.set(17.5, 66, 0); g.add(dishA);
    metal.add(beam([10.5, 64.8, 0], [17.5, 66, 0], 1.0, 1.0), null, C_STEEL);
    const dA = dish(8, 5.5, C_WHITE); dA.rotation.set(0, 0, -1.05); dA.position.y = 1.6; dishA.add(dA);
    const bA = sprite(0x9fffb0, 5); bA.position.set(4.8, 7.4, 0); dishA.add(bA); beacons.push(bA);
    const dishB = new T.Group(); dishB.position.set(-9, 69.6, 7.5); g.add(dishB);
    metal.add(beam([-5, 69, 4], [-9, 69.6, 7.5], 0.7, 0.7), null, C_STEEL);
    const dB = dish(4.6, 3.4, C_LIGHT); dB.rotation.set(0.9, 0.5, 0.6); dB.position.y = 1.0; dishB.add(dB);
    const bB = sprite(0x9fffb0, 3.6); bB.position.set(-2, 4.6, 3); dishB.add(bB); beacons.push(bB);

    /* Habitat ring (spins): 24 modules joined by collars, glass canopies on every third,
     * six lattice spokes with lift cars, and running lights. */
    const RA = 82, YA = 10, NA = 24, step = TAU / NA, gap = 0.021;
    const habMods = new Bucket(false), canopies = new Bucket(false);
    const DOME = (() => { const pts = [], n = 10; for (let i = 0; i <= n; i++) { const a = i / n * PI; pts.push([Math.cos(a) * 3.3, 3.6 + Math.sin(a) * 2.6]); } pts.push([3.3, 3.6]); const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, v: len.map(x => x / len[len.length - 1]) }; })();
    for (let k = 0; k < NA; k++) {
      const a0 = k * step, a1 = (k + 1) * step;
      habMods.add(sweep(RA, a0 + gap * 0.5, a1 - gap * 0.5, HAB, 10), M([0, YA, 0]));
      metalA.add(sweep(RA, a0 - gap, a0 + gap, COLLAR, 2), M([0, YA, 0]), C_DARK);
      metalA.add(cap(RA, a0 - gap, COLLAR), M([0, YA, 0]), C_DARK);
      metalA.add(cap(RA, a0 + gap, COLLAR), M([0, YA, 0]), C_DARK);
      if (k % 3 === 1) {
        { const cg = sweep(RA - 0.4, a0 + gap * 2.2, a1 - gap * 2.2, DOME, 8), u = cg.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) / 6); canopies.add(cg, M([0, YA, 0])); }
        metalA.add(cap(RA - 0.4, a0 + gap * 2.2, DOME), M([0, YA, 0]), C_LIGHT);
        metalA.add(cap(RA - 0.4, a1 - gap * 2.2, DOME), M([0, YA, 0]), C_LIGHT);
      }
      // running lights on the outer face, a little antenna mast on some modules
      bulbsA.add(new T.BoxGeometry(0.5, 0.5, 0.5), M(polar(RA + 5.0, a0 + step * 0.5, YA + 3.0)), k % 2 ? 0xffe0a8 : 0x9ff2ff);
      bulbsA.add(new T.BoxGeometry(0.5, 0.5, 0.5), M(polar(RA + 5.0, a0 + step * 0.5, YA - 3.0)), 0xffe0a8);
      if (k % 4 === 3) { metalA.add(rod(polar(RA + 2.5, a0 + step * 0.5, YA + 3.8), polar(RA + 2.5, a0 + step * 0.5, YA + 8), 0.12, 0.06, 5), null, C_STEEL); }
    }
    spinA.add(habMods.mesh(mRing)); spinA.add(canopies.mesh(mGlass));
    // Hub bearing.
    metalA.add(new T.CylinderGeometry(15.5, 15.5, 5, 40), M([0, YA, 0]), C_LIGHT);
    metalA.add(new T.TorusGeometry(15.5, 0.6, 8, 48), M([0, YA + 2.6, 0], [PI / 2, 0, 0]), C_DARK);
    metalA.add(new T.TorusGeometry(15.5, 0.6, 8, 48), M([0, YA - 2.6, 0], [PI / 2, 0, 0]), C_DARK);
    for (let k = 0; k < 24; k++) bulbsA.add(new T.BoxGeometry(0.45, 0.45, 0.45), M(polar(15.9, k * TAU / 24, YA)), k % 6 ? 0x7ff3ff : 0xffffff);
    // Lattice spokes: four longerons, zig-zag bracing on every face.
    const lifts = [];
    for (let s = 0; s < 6; s++) {
      const a = s * PI / 3 + step * 0.5, dir = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)], r0 = 15.5, r1 = RA - 4.6, hw = 1.3;
      const cornerAt = (r, cx, cy) => [dir[0] * r + side[0] * cx, YA + cy, dir[2] * r + side[2] * cx];
      const cs = [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]];
      cs.forEach(([cx, cy]) => metalA.add(beam(cornerAt(r0, cx, cy), cornerAt(r1, cx, cy), 0.34, 0.34), null, C_STEEL));
      for (let f = 0; f < 4; f++) {
        const A = cs[f], B = cs[(f + 1) % 4];
        let flip = false;
        for (let r = r0; r < r1 - 3.4; r += 3.4) { const P0 = flip ? A : B, P1 = flip ? B : A; metalA.add(beam(cornerAt(r, P0[0], P0[1]), cornerAt(r + 3.4, P1[0], P1[1]), 0.18, 0.18), null, C_STEEL); flip = !flip; }
      }
      // where the spoke meets the ring
      metalA.add(new T.BoxGeometry(5, 5, 5), aimY(cornerAt(r1 + 0.6, 0, 0), [0, 1, 0]), C_DARK);
      // the lift car
      const car = new Bucket(true), cb = new Bucket(true);
      car.add(new T.BoxGeometry(4.0, 3.6, 3.6), null, C_WHITE);
      car.add(new T.BoxGeometry(4.2, 0.4, 3.8), M([0, 1.9, 0]), C_TEAL);
      cb.add(new T.BoxGeometry(2.8, 0.7, 3.7), M([0, 0.4, 0]), 0xffe2a8);
      const cg = new T.Group(); cg.add(car.mesh(mMetal)); cg.add(cb.mesh(mBulb)); cg.rotation.y = -a; spinA.add(cg);
      lifts.push({ g: cg, dir, r0: r0 + 4, r1: r1 - 4, ph: s * 1.7, sp: 0.09 + (s % 3) * 0.02 });
    }
    spinA.add(metalA.mesh(mMetal)); spinA.add(bulbsA.mesh(mBulb));

    /* Farm torus (spins the other way): glass all round, ribs, a keel ring and four spokes. */
    const RB = 58, YB = -14, rb = 5.2;
    { const farm = new T.Mesh(new T.TorusGeometry(RB, rb, 28, 160), mGlass); farm.rotation.x = PI / 2; farm.position.y = YB; spinB.add(farm); }
    for (let k = 0; k < 32; k++) { const a = k * TAU / 32; metalB.add(new T.TorusGeometry(rb + 0.12, 0.26, 6, 24), M(polar(RB, a, YB), [0, -a, 0]), C_LIGHT); }
    metalB.add(new T.TorusGeometry(RB, 1.0, 8, 160), M([0, YB - rb - 0.6, 0], [PI / 2, 0, 0]), C_DARK);
    metalB.add(new T.TorusGeometry(RB - rb - 0.3, 0.7, 8, 140), M([0, YB, 0], [PI / 2, 0, 0]), C_STEEL);
    metalB.add(new T.CylinderGeometry(12.5, 12.5, 4, 36), M([0, YB, 0]), C_LIGHT);
    metalB.add(new T.TorusGeometry(12.5, 0.5, 8, 40), M([0, YB + 2.1, 0], [PI / 2, 0, 0]), C_DARK);
    for (let s = 0; s < 4; s++) {
      const a = PI / 4 + s * PI / 2;
      metalB.add(rod(polar(12.4, a, YB), polar(RB - rb + 0.3, a, YB), 1.4, 1.4, 12), null, C_STEEL);
      metalB.add(rod(polar(12.4, a + 0.04, YB + 1.9), polar(RB - rb, a + 0.025, YB + 1.9), 0.35, 0.35, 6), null, C_BRONZE);
      for (let r = 18; r < RB - 8; r += 9) metalB.add(ringY(1.55, 0.22, 6, 18), aimY(polar(r, a, YB), [Math.cos(a), 0, Math.sin(a)]), C_DARK);
    }
    spinB.add(metalB.mesh(mMetal));

    /* Solar wings: four booms with panel pairs, nav lights on the tips. */
    const solar = new Bucket(false);
    metal.add(new T.CylinderGeometry(8.6, 8.6, 4.4, 32), M([0, -30, 0]), C_LIGHT);
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2, d = [Math.cos(a), 0, Math.sin(a)], sd = [-Math.sin(a), 0, Math.cos(a)];
      metal.add(rod(polar(8, a, -30), polar(90, a, -30), 0.75, 0.55, 10), null, C_STEEL);
      metal.add(new T.BoxGeometry(3, 3, 3), M(polar(10, a, -30), [0, -a, 0]), C_DARK);
      for (let i = 0; i < 6; i++) {
        const r = 22 + i * 11.6, c = polar(r, a, -30);
        for (const sgn of [-1, 1]) {
          const pc = [c[0] + sd[0] * 7.4 * sgn, c[1], c[2] + sd[2] * 7.4 * sgn];
          const geo = new T.PlaneGeometry(10.6, 12.6);
          const m = new T.Matrix4().makeBasis(new T.Vector3(...d), new T.Vector3(...sd), new T.Vector3(0, 1, 0));
          const tilt = new T.Matrix4().makeRotationAxis(new T.Vector3(...d), 0.42 * sgn);
          m.premultiply(tilt); m.setPosition(pc[0], pc[1], pc[2]);
          solar.add(geo, m);
          metal.add(beam([c[0], c[1], c[2]], pc, 0.18, 0.18), null, C_STEEL);
        }
      }
      const tip = polar(90.8, a, -30), col = k === 0 ? 0xff3a2e : k === 2 ? 0x3aff6a : 0xffffff;
      bulbs.add(new T.SphereGeometry(0.6, 8, 6), M(tip), col);
      blinkers.push({ s: sprite(col, 6), p: tip, ph: k * 0.25, kind: k % 2 ? 'strobe' : 'nav' });
    }
    g.add(solar.mesh(mSolar));

    /* Propellant tanks in gold foil, strapped round the spine. */
    const tanks = new Bucket(false);
    for (let k = 0; k < 6; k++) {
      const a = k * TAU / 6 + PI / 6, p = polar(10.4, a, -42), pts = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8 * PI / 2; pts.push([Math.max(0.01, Math.sin(t) * 3.4), -7 - Math.cos(t) * 2.6]); }
      for (let i = 0; i <= 8; i++) { const t = i / 8 * PI / 2; pts.push([Math.max(0.01, Math.cos(t) * 3.4), 7 + Math.sin(t) * 2.6]); }
      tanks.add(lathe(pts, 24), M(p));
      [-4, 4].forEach(dy => metal.add(new T.TorusGeometry(3.5, 0.22, 6, 28), M([p[0], p[1] + dy, p[2]], [PI / 2, 0, 0]), C_DARK));
      metal.add(rod(polar(6.5, a, -42), polar(7.5, a, -42), 0.4, 0.4, 6), null, C_STEEL);
    }
    g.add(tanks.mesh(mFoil));
    metal.add(new T.CylinderGeometry(5.6, 5.6, 22, 24), M([0, -42, 0]), C_DARK);

    /* Fusion reactor: a plated sphere, a plasma ring inside a cage, four radiators. */
    const YR = -62;
    const reactor = new T.Mesh(new T.SphereGeometry(8.4, 40, 28), mSpine); reactor.position.y = YR; g.add(reactor);
    metal.add(new T.CylinderGeometry(5.2, 7.4, 6, 24), M([0, -51.8, 0]), C_STEEL);
    const plasma = new T.Mesh(new T.TorusGeometry(12.8, 1.1, 14, 96), mPlasma); plasma.rotation.x = PI / 2; plasma.position.y = YR; g.add(plasma);
    const pGlow = sprite(0x7fe8ff, 46, 0.35); pGlow.position.y = YR; g.add(pGlow);
    for (let k = 0; k < 20; k++) { const a = k * TAU / 20; metal.add(new T.TorusGeometry(2.0, 0.3, 6, 18), M(polar(12.8, a, YR), [0, -a, 0]), C_DARK); }
    [YR + 2.4, YR - 2.4].forEach(y => metal.add(new T.TorusGeometry(12.8, 0.4, 6, 96), M([0, y, 0], [PI / 2, 0, 0]), C_STEEL));
    for (let k = 0; k < 4; k++) { const a = k * PI / 2 + PI / 8; metal.add(beam(polar(8, a, YR), polar(12.8, a, YR), 0.6, 0.6), null, C_STEEL); }
    const rads = new Bucket(false);
    for (let k = 0; k < 4; k++) {
      const a = PI / 4 + k * PI / 2, d = new T.Vector3(Math.cos(a), 0, Math.sin(a)), up = new T.Vector3(0, 1, 0), n = new T.Vector3().crossVectors(d, up);
      const geo = new T.PlaneGeometry(17, 30), m = new T.Matrix4().makeBasis(up, d, n); m.setPosition(...polar(30, a, YR));
      rads.add(geo, m);
      metal.add(beam(polar(15, a, YR + 8.5), polar(45.5, a, YR + 8.5), 0.5, 0.5), null, C_DARK);
      metal.add(beam(polar(15, a, YR - 8.5), polar(45.5, a, YR - 8.5), 0.5, 0.5), null, C_DARK);
      metal.add(beam(polar(9, a, YR), polar(15.5, a, YR), 1.2, 1.2), null, C_STEEL);
    }
    g.add(rads.mesh(mRad));

    /* Engine block: a skirt, a thrust plate and five bells with an idle glow. */
    metal.add(lathe([[9, -70.5], [11.5, -75], [12.4, -79], [12.4, -80]], 40), null, C_LIGHT);
    metal.add(new T.CylinderGeometry(9.1, 9.1, 0.6, 40), M([0, -70.5, 0]), C_DARK);
    metal.add(new T.CylinderGeometry(12.6, 12.6, 1.6, 40), M([0, -80.8, 0]), C_DARK);
    const bellShape = (rt, re, L) => { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([rt + (re - rt) * Math.pow(t, 1.6), -t * L]); } return pts; };
    const bellsAt = [[0, 0, 4.6, 11], [7, 0, 3.4, 8.5], [0, 7, 3.4, 8.5], [-7, 0, 3.4, 8.5], [0, -7, 3.4, 8.5]];
    const bellIn = new Bucket(false), plumes = [];
    bellsAt.forEach(([x, z, re, L]) => {
      metal.add(lathe(bellShape(re * 0.3, re, L), 36), M([x, -81.6, z]), C_GUN);
      metal.add(new T.TorusGeometry(re, 0.18, 6, 36), M([x, -81.6 - L, z], [PI / 2, 0, 0]), C_BRONZE);
      metal.add(rod([x, -81.6, z], [x * 0.6, -79, z * 0.6], 0.6, 0.6, 8), null, C_STEEL);
      bellIn.add(lathe(bellShape(re * 0.26, re * 0.93, L * 0.98), 24), M([x, -81.6, z]));
      const pl = new T.Mesh(new T.ConeGeometry(re * 0.9, L * 2.2, 24, 1, true), mPlume); pl.position.set(x, -81.6 - L - L * 1.1, z); g.add(pl); plumes.push(pl);
    });
    g.add(bellIn.mesh(mBell));

    /* Greebles: small boxes and pipes on the spine modules and the ring's top and bottom. */
    function greebles(count, place, mat, parent) {
      const im = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat, count), col = new T.Color(), r = rng(53 + count);
      for (let i = 0; i < count; i++) { im.setMatrixAt(i, place(r)); col.copy(lin([C_STEEL, C_LIGHT, C_DARK, C_WHITE, C_BRONZE][Math.floor(r() * 5)])); im.setColorAt(i, col); }
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      parent.add(im); return im;
    }
    const mGreeb = std({ color: 0xffffff, metalness: 0.7, roughness: 0.4, envMapIntensity: 1.2 });
    greebles(260, r => { const a = r() * TAU, ys = [-24, -4, 45], y = ys[Math.floor(r() * 3)] + (r() - 0.5) * 6, s = [0.6 + r() * 1.6, 0.4 + r() * 1.4, 0.3 + r() * 0.8]; return M(polar(6.6 + s[2] * 0.4, a, y), [0, -a, 0], [s[2], s[1], s[0]]); }, mGreeb, g);
    greebles(320, r => { const a = r() * TAU, top = r() < 0.6 && Math.floor(a / step) % 3 !== 1, s = [0.5 + r() * 2.2, 0.3 + r() * 0.9, 0.5 + r() * 1.6]; return M(polar(RA + (r() - 0.5) * 6.5, a, YA + (top ? 3.8 + s[1] / 2 : -3.8 - s[1] / 2)), [0, -a, 0], s); }, mGreeb, spinA);

    /* Shuttles: one docked at port 0, two flying a slow loop. */
    function shuttle() {
      const b = new Bucket(true), w = new Bucket(true);
      b.add(new T.BoxGeometry(5.2, 1.5, 2.2), null, C_WHITE);
      b.add(new T.ConeGeometry(1.15, 2.2, 12), M([3.7, 0.05, 0], [0, 0, -PI / 2], [1, 1, 0.9]), C_WHITE);
      b.add(new T.BoxGeometry(2.6, 0.22, 6.4), M([-0.9, -0.3, 0]), C_LIGHT);
      b.add(new T.BoxGeometry(1.6, 1.8, 0.2), M([-2.2, 1.2, 0]), C_TEAL);
      b.add(new T.CylinderGeometry(0.5, 0.65, 0.8, 10), M([-2.9, 0, 0.55], [0, 0, PI / 2]), C_DARK);
      b.add(new T.CylinderGeometry(0.5, 0.65, 0.8, 10), M([-2.9, 0, -0.55], [0, 0, PI / 2]), C_DARK);
      w.add(new T.BoxGeometry(1.2, 0.4, 1.9), M([2.1, 0.6, 0]), 0x9fe7ff);
      w.add(new T.BoxGeometry(0.1, 0.5, 0.5), M([-3.32, 0, 0.55]), 0xffa060);
      w.add(new T.BoxGeometry(0.1, 0.5, 0.5), M([-3.32, 0, -0.55]), 0xffa060);
      const sg = new T.Group(); sg.add(b.mesh(mMetal)); sg.add(w.mesh(mBulb));
      const blink = sprite(0xffffff, 3); blink.position.set(-0.5, 1.2, 0); sg.add(blink);
      sg.userData.blink = blink;
      return sg;
    }
    const docked = shuttle(); docked.position.set(...polar(18.6, 0, 34)); g.add(docked);
    const flyers = [0, 1].map(i => { const s = shuttle(); g.add(s); return { g: s, ph: i * PI, r: 118 + i * 14, tilt: 0.22 + i * 0.16, sp: 0.06 - i * 0.012 }; });

    // Static buckets.
    g.add(metal.mesh(mMetal)); g.add(bulbs.mesh(mBulb));
    blinkers.forEach(b => { b.s.position.set(b.p[0], b.p[1], b.p[2]); g.add(b.s); });

    /* ---------- status and animation ---------- */
    const st = { power: 1, greenhouse: 0, tracking: 1 }, cur = { power: 1, greenhouse: 0, tracking: 1 };
    const cBare = new T.Color(0.75, 0.0, 0.95), cGrow = new T.Color(0.55, 1.0, 0.7), cTmp = new T.Color();
    function setStatus(s, snap) {
      if (!s) return;
      ['power', 'greenhouse', 'tracking'].forEach(k => { if (typeof s[k] === 'number') st[k] = Math.max(0, Math.min(3, s[k])); });
      if (snap) Object.assign(cur, st);
    }
    let t = 0;
    function update(dt) {
      t += dt;
      const k = Math.min(1, dt * 1.5);
      cur.power += (st.power - cur.power) * k; cur.greenhouse += (st.greenhouse - cur.greenhouse) * k; cur.tracking += (st.tracking - cur.tracking) * k;
      spinA.rotation.y += dt * 0.045;
      spinB.rotation.y -= dt * 0.065;
      // Power: window light, a flicker when it's low, the plasma ring and the radiators.
      const p = cur.power / 3, flick = cur.power < 1.6 ? (Math.sin(t * 13.7) * Math.sin(t * 5.3) > 0.82 ? 0.55 : 1) : 1;
      const win = (0.12 + 1.0 * p) * flick;
      mSpine.emissiveIntensity = mDecal.emissiveIntensity = mRing.emissiveIntensity = win;
      mBridge.emissiveIntensity = 0.5 + 0.7 * p;
      const pulse = 0.85 + 0.15 * Math.sin(t * 2.6) + 0.06 * Math.sin(t * 11.3);
      mPlasma.color.setRGB(0.75, 0.96, 1).multiplyScalar((0.25 + 0.95 * p) * pulse);
      pGlow.material.opacity = (0.08 + 0.4 * p) * pulse;
      mRad.emissiveIntensity = 0.15 + 0.75 * p;
      // Greenhouse: violet grow lamps over bare beds, turning green as things grow.
      const gh = cur.greenhouse / 3;
      cTmp.copy(cBare).lerp(cGrow, smooth(0, 0.7, gh)); mGlass.emissive.copy(cTmp);
      mGlass.emissiveIntensity = 0.45 + 0.6 * gh;
      // Tracking: beacons lit one by one; the big dish sweeps.
      beacons.forEach((b, i) => { const on = clamp01(cur.tracking - i); b.material.opacity = on * (i === 0 ? 0.55 + 0.45 * Math.sin(t * 3) : 0.6 + 0.4 * Math.sin(t * 2.1 + i)); });
      dishA.rotation.y = Math.sin(t * 0.12) * 0.8;
      dishB.rotation.y = 0.6 + Math.sin(t * 0.09 + 1) * 0.3;
      // Nav lights: red/green steady pulse, white strobes double-flash.
      blinkers.forEach(b => {
        let o;
        if (b.kind === 'strobe') { const c = (t + b.ph) % 1.6; o = c < 0.06 || (c > 0.18 && c < 0.24) ? 1 : 0; }
        else if (b.kind === 'red') o = (Math.sin((t + b.ph) * 2.2) > 0.2) ? 0.9 : 0.15;
        else o = 0.55 + 0.35 * Math.sin((t + b.ph) * 1.4);
        b.s.material.opacity = o;
      });
      // Lift cars ride their spokes.
      lifts.forEach(l => { const r = lerp(l.r0, l.r1, 0.5 + 0.5 * Math.sin(t * l.sp + l.ph)); l.g.position.set(l.dir[0] * r, YA, l.dir[2] * r); });
      // Engines idle.
      const idle = 0.09 + 0.03 * Math.sin(t * 17) + 0.02 * Math.sin(t * 7.1);
      mPlume.opacity = idle * (0.5 + 0.5 * p); mBell.opacity = 0.35 + 0.25 * p + 0.05 * Math.sin(t * 9);
      plumes.forEach((pl, i) => { pl.scale.y = 1 + 0.06 * Math.sin(t * 13 + i); });
      // Shuttles.
      docked.userData.blink.material.opacity = (t % 2) < 0.1 ? 1 : 0.1;
      flyers.forEach((f, i) => {
        const a = t * f.sp + f.ph, x = Math.cos(a) * f.r, z = Math.sin(a) * f.r, y = Math.sin(a) * f.r * Math.sin(f.tilt) * 0.4 + 18 - i * 30;
        f.g.position.set(x, y, z);
        const dx = -Math.sin(a), dz = Math.cos(a); f.g.rotation.set(0, -Math.atan2(dz, dx), Math.cos(a) * 0.15);
        f.g.userData.blink.material.opacity = ((t + i * 0.7) % 1.4) < 0.08 ? 1 : 0.08;
      });
    }
    setStatus({ power: 1, greenhouse: 0, tracking: 1 }, true);
    update(0);
    return { g, update, setStatus, spinA, spinB };
  }

  SG.ArkModel = { build };
})();
