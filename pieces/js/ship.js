/* Pieces of Home: the player's tug "Mender", hull number W-07.
 *
 *   SG.ShipModel.build(THREE, { color }) -> { g, body, update(dt, st), setColor(hex) }
 *
 * The nose points along +x, up is +y and starboard (right) is +z. The tug is
 * about 6 units long, 4 wide and 1.6 tall, centred near the origin. Every
 * mesh, texture and effect is generated here in code; nothing is downloaded.
 *
 * The caller owns g.position / g.rotation / g.scale / g.visible. update()
 * animates everything inside (a small lean on an inner group, engines,
 * lights, shield, clamp arms, tractor beam). st fields are all optional:
 *   thrust 0..1   retro 0..1   steer -1..1 (+ = turning to starboard)
 *   boost 0..3 (exhaust colour tier)   bump 0..1 (shield flash on rising edge)
 *   towing bool   clamp 0..1 (0 open, 1 closed)   pull bool (tractor beam)
 */
(function () {
  'use strict';
  const SG = (window.SG = window.SG || {});
  const TIERS = [0xffa040, 0x6fb6ff, 0xffa030, 0xd06bff];

  function build(THREE, opts) {
    const T = THREE, PI = Math.PI;
    opts = opts || {};
    let accent = new T.Color(opts.color === undefined ? 0x5ef0ff : opts.color).getHex();

    /* ---------- small helpers ---------- */
    const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
    const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    const lerp = (a, b, t) => a + (b - a) * t;
    const lin = hex => new T.Color(hex).convertSRGBToLinear();
    const cssOf = hex => '#' + new T.Color(hex).getHexString();
    /* The accent is a light neon: right for glowing lines, washed out as paint beside white.
     * So big painted areas use a deeper shade of the same hue, and lettering picks whichever
     * of white or graphite reads on it. */
    function paintShade(hex) {
      const h = new T.Color(hex).getHSL({}), d = h.h * 360, c = new T.Color();
      // Greens stay strong when dark; reds, oranges and violets need more light or they turn brown, red or navy.
      c.setHSL(h.h, Math.max(0.9, h.s), d < 18 || d > 300 ? 0.58 : d < 65 ? 0.47 : d > 235 ? 0.55 : d > 170 ? 0.36 : 0.31);
      return { css: '#' + c.getHexString(), light: 0.3 * c.r + 0.59 * c.g + 0.11 * c.b > 0.5 };
    }
    function M(p, r, s) {
      const q = new T.Quaternion();
      if (r) q.setFromEuler(new T.Euler(r[0] || 0, r[1] || 0, r[2] || 0, r[3] || 'XYZ'));
      const sc = s === undefined ? [1, 1, 1] : typeof s === 'number' ? [s, s, s] : s;
      return new T.Matrix4().compose(new T.Vector3(p[0], p[1], p[2]), q, new T.Vector3(sc[0], sc[1], sc[2]));
    }
    const MIRROR = new T.Matrix4().makeScale(1, 1, -1);
    const mirror = m => new T.Matrix4().multiplyMatrices(MIRROR, m || new T.Matrix4());

    /* Merge many parts that share one material into one mesh (one draw call).
     * Mirrored parts (negative determinant) get their triangle winding fixed. */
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
        const VC = !b.col && b.g.attributes.color ? b.g.attributes.color.array : null;
        for (let i = 0; i < cnt; i++) {
          const k = i % 3, s = b.flip ? (k === 1 ? i + 1 : k === 2 ? i - 1 : i) : i, d = o + i;
          pos[d * 3] = P[s * 3]; pos[d * 3 + 1] = P[s * 3 + 1]; pos[d * 3 + 2] = P[s * 3 + 2];
          nor[d * 3] = N[s * 3]; nor[d * 3 + 1] = N[s * 3 + 1]; nor[d * 3 + 2] = N[s * 3 + 2];
          if (U) { uv[d * 2] = U[s * 2]; uv[d * 2 + 1] = U[s * 2 + 1]; }
          if (col && VC) { col[d * 3] = VC[s * 3]; col[d * 3 + 1] = VC[s * 3 + 1]; col[d * 3 + 2] = VC[s * 3 + 2]; }
          else if (col) { const c = b.col || { r: 1, g: 1, b: 1 }; col[d * 3] = c.r; col[d * 3 + 1] = c.g; col[d * 3 + 2] = c.b; }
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
    Bucket.prototype.pair = function (geo, m, col) { m = m || new T.Matrix4(); this.add(geo, m, col); this.add(geo, mirror(m), col); return this; };
    Bucket.prototype.mesh = function (mat) { return new T.Mesh(merge(this.list, this.withColor), mat); };

    /* A cylinder between two points. */
    function rod(a, b, r0, r1, seg) {
      const A = new T.Vector3().fromArray(a), B = new T.Vector3().fromArray(b), d = B.clone().sub(A), L = d.length();
      const geo = new T.CylinderGeometry(r1 === undefined ? r0 : r1, r0, L, seg || 8, 1, false);
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
      geo.applyMatrix4(new T.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new T.Vector3(1, 1, 1)));
      return geo;
    }
    /* Cubic interpolation through [x, a, b, ...] keys, per channel. */
    function spline(keys, x) {
      x = Math.max(keys[0][0], Math.min(keys[keys.length - 1][0], x));
      let i = 0; while (i < keys.length - 2 && x > keys[i + 1][0]) i++;
      const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
      const h = k2[0] - k1[0], t = clamp01((x - k1[0]) / h), t2 = t * t, t3 = t2 * t, out = [];
      for (let c = 1; c < k1.length; c++) {
        const m1 = (k2[c] - k0[c]) / ((k2[0] - k0[0]) || 1) * h, m2 = (k3[c] - k1[c]) / ((k3[0] - k1[0]) || 1) * h;
        out.push((2 * t3 - 3 * t2 + 1) * k1[c] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * k2[c] + (t3 - t2) * m2);
      }
      return out;
    }

    /* ---------- hull shape: a lofted superellipse, wide and chunky ---------- */
    const HX0 = -2.02, HX1 = 1.86, HCAP = 1.5, NT = 3.0, NB = 3.6;
    const HK = [ // x, half width, height above centre, depth below, centre y
      [-2.02, 0.64, 0.38, 0.30, 0.04],
      [-1.72, 0.88, 0.50, 0.38, 0.03],
      [-1.05, 1.03, 0.58, 0.43, 0.02],
      [-0.25, 1.06, 0.60, 0.45, 0.00],
      [0.50, 0.97, 0.53, 0.44, -0.02],
      [1.10, 0.80, 0.38, 0.40, -0.05],
      [HCAP, 0.62, 0.25, 0.34, -0.07],
    ];
    function hullSec(x) {
      if (x <= HCAP) { const k = spline(HK, x); return { w: k[0], ht: k[1], hb: k[2], yc: k[3] }; }
      const c = HK[HK.length - 1], f = Math.sqrt(Math.max(0, 1 - Math.pow((x - HCAP) / (HX1 - HCAP), 2)));
      return { w: c[1] * f, ht: c[2] * f, hb: c[3] * f, yc: c[4] };
    }
    const hullTop = (x, z) => { const s = hullSec(x), q = Math.min(1, Math.abs(z || 0) / s.w); return s.yc + s.ht * Math.pow(1 - Math.pow(q, NT), 1 / NT); };
    const hullBot = x => { const s = hullSec(x); return s.yc - s.hb; };
    function sePt(sec, th, nT, nB) {
      const c = Math.cos(th), s = Math.sin(th), n = s >= 0 ? nT : nB, e = 2 / n;
      return [sec.yc + (s >= 0 ? sec.ht : sec.hb) * Math.sign(s) * Math.pow(Math.abs(s), e), sec.w * Math.sign(c) * Math.pow(Math.abs(c), e)];
    }
    /* One ring: NQ points per quadrant at equal arc length, starting at the
     * belly and going belly -> starboard -> top -> port. Returns [y, z] pairs. */
    function ring(sec, nT, nB, NQ) {
      const out = [], F = 48;
      for (let q = 0; q < 4; q++) {
        const a0 = -PI / 2 + q * PI / 2, pts = [], len = [0];
        for (let i = 0; i <= F; i++) { pts.push(sePt(sec, a0 + i / F * PI / 2, nT, nB)); if (i) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); }
        const L = len[F];
        for (let j = 0; j < NQ; j++) {
          const target = j / NQ * L; let i = 1; while (i < F && len[i] < target) i++;
          const f = (target - len[i - 1]) / ((len[i] - len[i - 1]) || 1);
          out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]);
        }
      }
      out.push(out[0]);
      return out;
    }
    function quarterArc(sec, top) { let L = 0, p0 = null; for (let i = 0; i <= 32; i++) { const p = sePt(sec, (top ? 0 : -PI / 2) + i / 32 * PI / 2, NT, NB); if (p0) L += Math.hypot(p[0] - p0[0], p[1] - p0[1]); p0 = p; } return L; }
    /* Loft rings along x. uv.x runs tail -> nose, uv.y runs around from the belly. */
    function loft(xs, secFn, uFn, nT, nB, NQ, tipN) {
      const NV = NQ * 4, R = xs.length, pos = new Float32Array(R * (NV + 1) * 3), uv = new Float32Array(R * (NV + 1) * 2), idx = [];
      for (let i = 0; i < R; i++) {
        const r = ring(secFn(xs[i]), nT, nB, NQ);
        for (let j = 0; j <= NV; j++) { const k = i * (NV + 1) + j; pos[k * 3] = xs[i]; pos[k * 3 + 1] = r[j][0]; pos[k * 3 + 2] = r[j][1]; uv[k * 2] = uFn(xs[i]); uv[k * 2 + 1] = j / NV; }
      }
      for (let i = 0; i < R - 1; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setIndex(idx);
      geo.computeVertexNormals();
      const n = geo.attributes.normal;
      for (let i = 0; i < R; i++) { // weld the seam normals under the belly
        const a = i * (NV + 1), b = a + NV, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
        n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
      }
      if (tipN) { const a = (R - 1) * (NV + 1); for (let j = 0; j <= NV; j++) n.setXYZ(a + j, tipN[0], tipN[1], tipN[2]); }
      return geo;
    }
    const hxs = [];
    for (let i = 0; i <= 23; i++) hxs.push(HX0 + (HCAP - HX0) * i / 23);
    for (let k = 1; k <= 7; k++) hxs.push(HCAP + (HX1 - HCAP) * Math.sin(k / 7 * PI / 2));
    const hullU = x => (x - HX0) / (HX1 - HX0);

    /* Engine pods */
    const PX0 = -2.32, PX1 = -0.12, PZ = 1.5, PY = -0.04;
    const PK = [[-2.32, 0.29], [-2.05, 0.37], [-1.35, 0.41], [-0.62, 0.39], [-0.24, 0.335], [-0.12, 0.315]];
    const podSec = x => { const r = spline(PK, x)[0]; return { w: r, ht: r * 0.96, hb: r * 0.92, yc: 0 }; };
    const pxs = []; for (let i = 0; i <= 13; i++) pxs.push(PX0 + (PX1 - PX0) * i / 13);

    /* Canopy: a teardrop bubble on the top front */
    const CX = 0.62, CY = hullTop(0.62) - 0.07, CAF = 0.6, CAB = 0.85, CAY = 0.36, CAZ = 0.44;

    /* ---------- texture atlas (paint) + emissive map ---------- */
    const AT = 1024;
    const REG = { // canvas px: x, y, w, h
      hull: [0, 0, 1024, 600],
      pod: [0, 608, 512, 200],
      pylon: [0, 816, 512, 200],
      arm: [520, 608, 248, 96],
      chevron: [776, 608, 248, 96],
      radiator: [520, 712, 248, 96],
      spine: [776, 712, 248, 96],
      white: [520, 816, 248, 96],
      graphite: [776, 816, 248, 96],
      wing: [520, 920, 248, 96],
      claw: [776, 920, 248, 96],
    };
    function region(geo, name) {
      const r = REG[name], uv = geo.attributes.uv, pad = 3;
      for (let i = 0; i < uv.count; i++) {
        const s = clamp01(uv.getX(i)), t = clamp01(uv.getY(i));
        uv.setXY(i, (r[0] + pad + s * (r[2] - 2 * pad)) / AT, 1 - (r[1] + pad + (1 - t) * (r[3] - 2 * pad)) / AT);
      }
      return geo;
    }
    function planarUV(geo, ax, ay) {
      geo.computeBoundingBox();
      const bb = geo.boundingBox, p = geo.attributes.position, lo = [bb.min.x, bb.min.y, bb.min.z], hi = [bb.max.x, bb.max.y, bb.max.z], uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)]; uv[i * 2] = (v[ax] - lo[ax]) / ((hi[ax] - lo[ax]) || 1); uv[i * 2 + 1] = (v[ay] - lo[ay]) / ((hi[ay] - lo[ay]) || 1); }
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      return geo;
    }
    const atlasCanvas = document.createElement('canvas'), emiCanvas = document.createElement('canvas');
    atlasCanvas.width = atlasCanvas.height = emiCanvas.width = emiCanvas.height = AT;
    const atlasTex = new T.CanvasTexture(atlasCanvas), emiTex = new T.CanvasTexture(emiCanvas);
    for (const t of [atlasTex, emiTex]) { t.encoding = T.sRGBEncoding; t.anisotropy = 8; }

    const WHITE = '#e7e4dd', WHITE2 = '#d6d2c9', GRAPH = '#2b3038', GRAPH2 = '#383e48', HAZ_Y = '#f3b51b', HAZ_K = '#1b1c20';
    let seed = 1;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    function hazard(c, x, y, w, h, step, vee) {
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
      c.fillStyle = HAZ_Y; c.fillRect(x, y, w, h); c.fillStyle = HAZ_K;
      const half = vee ? h / 2 : h;
      for (let pass = 0; pass < (vee ? 2 : 1); pass++) {
        const y0 = y + pass * half, dir = pass ? -1 : 1;
        for (let k = -2 * h; k < w + 2 * h; k += step) {
          c.beginPath();
          if (dir > 0) { c.moveTo(x + k, y0); c.lineTo(x + k + step / 2, y0); c.lineTo(x + k + step / 2 - half, y0 + half); c.lineTo(x + k - half, y0 + half); }
          else { c.moveTo(x + k - half, y0); c.lineTo(x + k + step / 2 - half, y0); c.lineTo(x + k + step / 2, y0 + half); c.lineTo(x + k, y0 + half); }
          c.closePath(); c.fill();
        }
      }
      c.restore();
    }
    function grime(c, x, y, w, h, n, a) {
      for (let i = 0; i < n; i++) { c.fillStyle = rnd() < 0.6 ? `rgba(10,12,16,${a * rnd()})` : `rgba(255,255,255,${a * 0.6 * rnd()})`; c.fillRect(x + rnd() * w, y + rnd() * h, 1 + rnd() * 2, 1 + rnd() * 1.5); }
    }
    function panelLine(c, x0, y0, x1, y1) {
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(12,15,20,0.55)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x0 + 1.5, y0 + 1.5); c.lineTo(x1 + 1.5, y1 + 1.5); c.stroke();
    }
    function rivets(c, x0, y0, x1, y1, gap) {
      const L = Math.hypot(x1 - x0, y1 - y0), n = Math.floor(L / gap);
      for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; c.fillStyle = 'rgba(10,12,16,0.45)'; c.fillRect(x - 1, y - 1, 2, 2); c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(x, y, 1, 1); }
    }
    function plainPanel(c, name, fill) {
      const r = REG[name];
      c.fillStyle = fill; c.fillRect(r[0], r[1], r[2], r[3]);
      grime(c, r[0], r[1], r[2], r[3], 120, 0.12);
      c.strokeStyle = 'rgba(10,12,16,0.5)'; c.lineWidth = 2; c.strokeRect(r[0] + 6, r[1] + 6, r[2] - 12, r[3] - 12);
      rivets(c, r[0] + 6, r[1] + 6, r[0] + r[2] - 6, r[1] + 6, 12); rivets(c, r[0] + 6, r[1] + r[3] - 6, r[0] + r[2] - 6, r[1] + r[3] - 6, 12);
    }
    /* Text sized in model units: sx, sy are canvas px per model unit along the text's own x and y. */
    function decalText(c, txt, cx, cy, rot, sx, sy, size, fill, stroke, weight) {
      c.save(); c.translate(cx, cy); c.rotate(rot); c.scale(sx / 100, sy / 100);
      c.font = `${weight || 900} ${Math.round(size * 132)}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (stroke) { c.lineJoin = 'round'; c.lineWidth = size * 26; c.strokeStyle = stroke; c.strokeText(txt, 0, 0); }
      c.fillStyle = fill; c.fillText(txt, 0, 0);
      c.restore();
    }

    function paintHull(c, e, A, P, INK) {
      const R = REG.hull, X = u => R[0] + u * R[2], Y = v => R[1] + (1 - v) * R[3];
      const poly = (ctx, pts, fill) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
      const band = (f0, f1, u0, u1) => { const pts = []; for (let i = 0; i <= 48; i++) { const u = u0 + (u1 - u0) * i / 48; pts.push([u, f0(u)]); } for (let i = 48; i >= 0; i--) { const u = u0 + (u1 - u0) * i / 48; pts.push([u, f1(u)]); } return pts; };
      const pxU = R[2] / (HX1 - HX0);
      const pxV = (x, top) => 0.25 * R[3] / quarterArc(hullSec(x), top);
      c.save(); c.beginPath(); c.rect(R[0], R[1], R[2], R[3]); c.clip();
      e.save(); e.beginPath(); e.rect(R[0], R[1], R[2], R[3]); e.clip();
      // Base two-tone: off-white above, graphite below a waterline that sweeps up at the nose.
      c.fillStyle = WHITE; c.fillRect(R[0], R[1], R[2], R[3]);
      const vb = u => 0.232 + 0.05 * smooth(0.58, 0.88, u);
      poly(c, band(() => -0.02, vb, -0.01, 1.01), GRAPH);
      poly(c, band(u => 1 - vb(u), () => 1.02, -0.01, 1.01), GRAPH);
      // Graphite engine section, cut in a V on top.
      const V = [[-0.01, -0.02], [0.075, -0.02], [0.075, 0.2], [0.14, 0.5], [0.075, 0.8], [0.075, 1.02], [-0.01, 1.02]];
      poly(c, V, GRAPH);
      // The livery: one broad panel of paint over the deck. It starts at the V, runs either
      // side of the canopy and tapers to the anti-glare panel.
      const edge = u => (u < 0.4 ? 0.155 : 0.155 - 0.085 * smooth(0.4, 0.84, u));
      const deck = [[0.14, 0.5], [0.1065, 0.345]];
      for (let i = 0; i <= 20; i++) { const u = 0.115 + 0.72 * i / 20; deck.push([u, 0.5 - edge(u)]); }
      for (let i = 20; i >= 0; i--) { const u = 0.115 + 0.72 * i / 20; deck.push([u, 0.5 + edge(u)]); }
      deck.push([0.1065, 0.655]);
      poly(c, deck, P); e.globalAlpha = 0.16; poly(e, deck, P); e.globalAlpha = 1;
      for (const sg of [1, -1]) { // white pinstripe just inside the edge, graphite one just outside
        poly(c, band(u => 0.5 + sg * (edge(u) - 0.02), u => 0.5 + sg * (edge(u) - 0.013), 0.125, 0.8), WHITE);
        poly(c, band(u => 0.5 + sg * (edge(u) + 0.008), u => 0.5 + sg * (edge(u) + 0.013), 0.115, 0.82), GRAPH);
      }
      // Accent seam along the V (glows).
      for (const ctx of [c, e]) { ctx.strokeStyle = A; ctx.lineWidth = 4; ctx.globalAlpha = ctx === e ? 0.9 : 1; ctx.beginPath(); ctx.moveTo(X(0.075), Y(0.2)); ctx.lineTo(X(0.14), Y(0.5)); ctx.lineTo(X(0.075), Y(0.8)); ctx.stroke(); ctx.globalAlpha = 1; }
      // Anti-glare panel ahead of the canopy.
      poly(c, [[0.835, 0.43], [0.905, 0.42], [0.905, 0.58], [0.835, 0.57]], GRAPH);
      // A wedge of paint along each flank, deep at the tail, with a glowing line on its top edge.
      const s0 = 0.075, s1 = 0.905, deep = u => 0.052 - 0.03 * smooth(0.1, 0.85, u);
      for (const m of [v => v, v => 1 - v]) {
        const wedge = band(u => m(vb(u)), u => m(vb(u) + deep(u)), s0, s1), line = band(u => m(vb(u) + deep(u)), u => m(vb(u) + deep(u) + 0.007), s0, s1);
        poly(c, wedge, P); e.globalAlpha = 0.16; poly(e, wedge, P); e.globalAlpha = 1;
        poly(c, line, A); e.globalAlpha = 0.8; poly(e, line, A); e.globalAlpha = 1;
      }
      // Hazard band around the nose, then a graphite nose cap.
      hazard(c, X(0.905), R[1], X(0.955) - X(0.905), R[3], 22, false);
      c.fillStyle = GRAPH; c.fillRect(X(0.955), R[1], R[2] - X(0.955) + R[0], R[3]);
      // Panel lines: frames around the hull and seams along it.
      for (const u of [0.2, 0.285, 0.46, 0.6, 0.77]) { panelLine(c, X(u), Y(1), X(u), Y(0)); rivets(c, X(u) + 5, Y(1), X(u) + 5, Y(0), 9); }
      for (const v of [0.12, 0.36, 0.64, 0.88]) panelLine(c, X(0.075), Y(v), X(0.905), Y(v));
      for (const v of [0.3, 0.7]) panelLine(c, X(0.2), Y(v), X(0.46), Y(v));
      panelLine(c, X(0.6), Y(0.45), X(0.77), Y(0.45)); panelLine(c, X(0.6), Y(0.55), X(0.77), Y(0.55));
      // Hatches and vents.
      const hatch = (u0, v0, u1, v1, label) => {
        c.strokeStyle = 'rgba(12,15,20,0.6)'; c.lineWidth = 2; c.strokeRect(X(u0), Y(v1), X(u1) - X(u0), Y(v0) - Y(v1));
        c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 1; c.strokeRect(X(u0) + 2, Y(v1) + 2, X(u1) - X(u0), Y(v0) - Y(v1));
        if (label) { c.fillStyle = 'rgba(20,24,30,0.75)'; c.font = '600 9px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, (X(u0) + X(u1)) / 2, (Y(v0) + Y(v1)) / 2); }
      };
      hatch(0.21, 0.28, 0.275, 0.33, 'FUEL'); hatch(0.21, 0.67, 0.275, 0.72, 'FUEL');
      hatch(0.47, 0.37, 0.53, 0.42, 'O2'); hatch(0.47, 0.58, 0.53, 0.63, 'O2');
      hatch(0.3, 0.13, 0.44, 0.2, ''); hatch(0.3, 0.8, 0.44, 0.87, '');
      for (let i = 0; i < 6; i++) for (const v of [0.31, 0.69]) { c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(X(0.02 + i * 0.008), Y(v + 0.025), 3, Y(v - 0.025) - Y(v + 0.025)); }
      // NO STEP marks by the pylon roots.
      c.fillStyle = 'rgba(30,34,40,0.8)'; c.font = '700 10px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.save(); c.translate(X(0.24), Y(0.385)); c.fillText('NO STEP', 0, 0); c.restore();
      c.save(); c.translate(X(0.24), Y(0.615)); c.rotate(PI); c.fillText('NO STEP', 0, 0); c.restore();
      // Hull number on the top deck (reads across the ship, seen from behind) and both flanks.
      const xT = -0.58, xS = 0.53;
      decalText(c, 'W-07', X(hullU(xT)), Y(0.5), PI / 2, pxV(xT, true), pxU, 0.3, INK, null);
      decalText(c, 'W-07', X(hullU(xS)), Y(0.318), 0, pxU, pxV(xS, true), 0.17, GRAPH, null);
      decalText(c, 'W-07', X(hullU(xS)), Y(0.682), PI, pxU, pxV(xS, true), 0.17, GRAPH, null);
      // Ship name under the stripe, on the graphite.
      decalText(c, 'MENDER', X(hullU(0.25)), Y(0.2), 0, pxU, pxV(0.25, false), 0.07, WHITE2, null, 700);
      decalText(c, 'MENDER', X(hullU(0.25)), Y(0.8), PI, pxU, pxV(0.25, false), 0.07, WHITE2, null, 700);
      // Little Earth emblem on each flank (the tug's whole job).
      for (const v of [0.322, 0.678]) {
        const cx = X(hullU(-0.12)), cy = Y(v), rx = 0.085 * pxU, ry = 0.085 * pxV(-0.12, true);
        c.fillStyle = '#1f5fa8'; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, PI * 2); c.fill();
        c.fillStyle = '#3f9a4a'; c.beginPath(); c.ellipse(cx - rx * 0.25, cy - ry * 0.2, rx * 0.4, ry * 0.32, 0.4, 0, PI * 2); c.fill();
        c.beginPath(); c.ellipse(cx + rx * 0.35, cy + ry * 0.3, rx * 0.28, ry * 0.25, -0.3, 0, PI * 2); c.fill();
        c.strokeStyle = WHITE; c.lineWidth = 2; c.beginPath(); c.moveTo(cx - rx * 0.1, cy - ry); c.lineTo(cx + rx * 0.15, cy - ry * 0.2); c.lineTo(cx - rx * 0.1, cy + ry * 0.3); c.lineTo(cx + rx * 0.1, cy + ry); c.stroke();
        c.strokeStyle = GRAPH; c.lineWidth = 2; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, PI * 2); c.stroke();
      }
      // Portholes near the nose (emissive, warm).
      for (const v of [0.3, 0.7]) for (let i = 0; i < 3; i++) {
        const cx = X(0.795 + i * 0.016), cy = Y(v);
        c.fillStyle = '#0b1622'; c.fillRect(cx - 4, cy - 5, 8, 10);
        e.fillStyle = '#ffd59a'; e.fillRect(cx - 3, cy - 4, 6, 8);
      }
      // Weathering: scorch at the tail, belly grime, speckle and streaks.
      let g = c.createLinearGradient(X(0), 0, X(0.16), 0); g.addColorStop(0, 'rgba(8,6,4,0.55)'); g.addColorStop(1, 'rgba(8,6,4,0)');
      c.fillStyle = g; c.fillRect(X(0), R[1], X(0.16) - X(0), R[3]);
      g = c.createLinearGradient(0, Y(1), 0, Y(0.86)); g.addColorStop(0, 'rgba(0,0,0,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(R[0], Y(1), R[2], Y(0.86) - Y(1));
      g = c.createLinearGradient(0, Y(0), 0, Y(0.14)); g.addColorStop(0, 'rgba(0,0,0,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(R[0], Y(0.14), R[2], Y(0) - Y(0.14));
      grime(c, R[0], R[1], R[2], R[3], 2600, 0.14);
      for (let i = 0; i < 70; i++) { const y = R[1] + rnd() * R[3], x = X(0.1 + rnd() * 0.75), L = 20 + rnd() * 70; c.strokeStyle = `rgba(20,18,16,${0.04 + rnd() * 0.06})`; c.lineWidth = 1 + rnd() * 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x - L, y + (rnd() - 0.5) * 3); c.stroke(); }
      c.restore(); e.restore();
    }
    function paintPod(c, e, A, P, INK) {
      const R = REG.pod, X = s => R[0] + s * R[2], Y = t => R[1] + (1 - t) * R[3];
      const poly = (ctx, pts, fill) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
      c.save(); c.beginPath(); c.rect(R[0], R[1], R[2], R[3]); c.clip();
      e.save(); e.beginPath(); e.rect(R[0], R[1], R[2], R[3]); e.clip();
      c.fillStyle = WHITE; c.fillRect(R[0], R[1], R[2], R[3]);
      // A block of paint over the back, its front edge raked into an arrow that points forward.
      const slab = d => [[0, 0], [0.42 + d, 0], [0.62 + d, 0.5], [0.42 + d, 1], [0, 1]];
      poly(c, slab(0.075), P); poly(c, slab(0.03), WHITE); poly(c, slab(0), P);
      e.globalAlpha = 0.16; poly(e, slab(0), P); e.globalAlpha = 1;
      // Graphite belly, tail and lip.
      c.fillStyle = GRAPH; c.fillRect(R[0], Y(0.2), R[2], Y(0) - Y(0.2)); c.fillRect(R[0], Y(1), R[2], Y(0.8) - Y(1));
      c.fillRect(R[0], R[1], X(0.1) - R[0], R[3]); c.fillRect(X(0.9), R[1], R[2], R[3]);
      // Glowing band behind the intake.
      for (const ctx of [c, e]) { ctx.fillStyle = A; ctx.globalAlpha = ctx === e ? 0.75 : 1; ctx.fillRect(X(0.815), R[1], X(0.85) - X(0.815), R[3]); ctx.globalAlpha = 1; }
      for (const s of [0.3, 0.52, 0.74]) { panelLine(c, X(s), Y(1), X(s), Y(0)); rivets(c, X(s) + 4, Y(1), X(s) + 4, Y(0), 9); }
      for (const t of [0.36, 0.64]) panelLine(c, X(0.1), Y(t), X(0.8), Y(t));
      // Engine number on both sides.
      const pu = R[2] / (PX1 - PX0), pv = R[3] / (2 * PI * 0.39);
      decalText(c, '07', X(0.4), Y(0.285), 0, pu, pv, 0.24, INK, null); decalText(c, '07', X(0.4), Y(0.715), PI, pu, pv, 0.24, INK, null);
      const g = c.createLinearGradient(X(0), 0, X(0.2), 0); g.addColorStop(0, 'rgba(8,6,4,0.55)'); g.addColorStop(1, 'rgba(8,6,4,0)'); c.fillStyle = g; c.fillRect(R[0], R[1], X(0.2) - R[0], R[3]);
      grime(c, R[0], R[1], R[2], R[3], 700, 0.14);
      c.restore(); e.restore();
    }
    function paintPylon(c, A) {
      const R = REG.pylon, X = s => R[0] + s * R[2], Y = t => R[1] + (1 - t) * R[3];
      c.fillStyle = GRAPH; c.fillRect(R[0], R[1], R[2], R[3]);
      c.fillStyle = GRAPH2; c.fillRect(R[0], Y(0.62), R[2], Y(0.3) - Y(0.62));
      c.fillStyle = A; c.fillRect(R[0], Y(0.7), R[2], Y(0.64) - Y(0.7));
      hazard(c, X(0.0), Y(0.22), R[2], Y(0.08) - Y(0.22), 18, false);
      for (const s of [0.3, 0.55, 0.8]) panelLine(c, X(s), Y(1), X(s), Y(0));
      grime(c, R[0], R[1], R[2], R[3], 500, 0.12);
    }
    /* Winglets and pod fins: paint, a white stripe, a glowing tip. */
    function paintWing(c, e, A, P) {
      const R = REG.wing;
      c.fillStyle = P; c.fillRect(R[0], R[1], R[2], R[3]);
      e.fillStyle = P; e.globalAlpha = 0.16; e.fillRect(R[0], R[1], R[2], R[3]);
      c.fillStyle = WHITE; c.fillRect(R[0], R[1] + R[3] * 0.24, R[2], R[3] * 0.13);
      c.fillStyle = A; c.fillRect(R[0], R[1], R[2], R[3] * 0.1); e.fillStyle = A; e.globalAlpha = 0.8; e.fillRect(R[0], R[1], R[2], R[3] * 0.1); e.globalAlpha = 1;
      c.fillStyle = GRAPH; c.fillRect(R[0], R[1] + R[3] * 0.84, R[2], R[3] * 0.16);
      grime(c, R[0], R[1], R[2], R[3], 200, 0.12);
    }
    /* Talons, knuckle at the left and tip at the right: safety yellow, two black bands, worn steel tip. */
    function paintClaw(c) {
      const R = REG.claw;
      c.fillStyle = HAZ_Y; c.fillRect(R[0], R[1], R[2], R[3]);
      c.fillStyle = HAZ_K; for (const s of [0.2, 0.36]) c.fillRect(R[0] + s * R[2], R[1], R[2] * 0.075, R[3]);
      c.fillStyle = '#4b525d'; c.fillRect(R[0] + 0.76 * R[2], R[1], R[2] * 0.24, R[3]);
      c.fillStyle = '#aeb6c0'; c.fillRect(R[0] + 0.92 * R[2], R[1], R[2] * 0.08, R[3]);
      grime(c, R[0], R[1], R[2], R[3], 260, 0.2);
    }
    function paintArm(c) {
      const R = REG.arm;
      hazard(c, R[0], R[1] + 14, R[2], R[3] - 28, 24, true);
      c.fillStyle = WHITE; c.fillRect(R[0], R[1], R[2], 14); c.fillRect(R[0], R[1] + R[3] - 14, R[2], 14);
      c.strokeStyle = 'rgba(10,12,16,0.6)'; c.lineWidth = 2; c.strokeRect(R[0] + 3, R[1] + 3, R[2] - 6, R[3] - 6);
      grime(c, R[0], R[1], R[2], R[3], 200, 0.16);
    }
    function paintRadiator(c) {
      const R = REG.radiator;
      c.fillStyle = '#3b4149'; c.fillRect(R[0], R[1], R[2], R[3]);
      for (let x = R[0] + 6; x < R[0] + R[2] - 4; x += 7) { c.fillStyle = '#69717c'; c.fillRect(x, R[1] + 5, 2, R[3] - 10); c.fillStyle = '#22262c'; c.fillRect(x + 2, R[1] + 5, 2, R[3] - 10); }
      c.strokeStyle = '#1c2026'; c.lineWidth = 4; c.strokeRect(R[0] + 2, R[1] + 2, R[2] - 4, R[3] - 4);
    }
    function paintSpine(c, A) {
      const R = REG.spine;
      c.fillStyle = GRAPH; c.fillRect(R[0], R[1], R[2], R[3]);
      for (let x = R[0] + 30; x < R[0] + R[2] - 40; x += 9) { c.fillStyle = '#15181d'; c.fillRect(x, R[1] + 22, 4, R[3] - 44); c.fillStyle = '#4a515c'; c.fillRect(x + 4, R[1] + 22, 1, R[3] - 44); }
      c.fillStyle = A; c.fillRect(R[0], R[1] + 8, R[2], 5); c.fillRect(R[0], R[1] + R[3] - 13, R[2], 5);
      grime(c, R[0], R[1], R[2], R[3], 200, 0.12);
    }
    function paintAll() {
      const c = atlasCanvas.getContext('2d'), e = emiCanvas.getContext('2d'), A = cssOf(accent), ps = paintShade(accent), P = ps.css, INK = ps.light ? GRAPH : WHITE;
      seed = 1;
      c.fillStyle = GRAPH; c.fillRect(0, 0, AT, AT);
      e.fillStyle = '#000'; e.fillRect(0, 0, AT, AT);
      paintHull(c, e, A, P, INK); paintPod(c, e, A, P, INK); paintPylon(c, A); paintWing(c, e, A, P); paintClaw(c);
      paintArm(c); hazard(c, REG.chevron[0], REG.chevron[1], REG.chevron[2], REG.chevron[3], 20, false);
      paintRadiator(c); paintSpine(c, A); plainPanel(c, 'white', WHITE); plainPanel(c, 'graphite', GRAPH);
      atlasTex.needsUpdate = true; emiTex.needsUpdate = true;
    }
    paintAll();

    /* ---------- environment map: dark space, cool sky above, warm sun ---------- */
    function makeEnv() {
      const S = 64, sun = new T.Vector3(0.55, 0.45, -0.7).normalize(), earth = new T.Vector3(-0.4, -0.75, 0.5).normalize(), imgs = [];
      const face = [(a, b) => [1, -b, -a], (a, b) => [-1, -b, a], (a, b) => [a, 1, b], (a, b) => [a, -1, -b], (a, b) => [a, -b, 1], (a, b) => [-a, -b, -1]];
      const enc = x => Math.round(255 * Math.min(1, x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055));
      for (let f = 0; f < 6; f++) {
        const cv = document.createElement('canvas'); cv.width = cv.height = S;
        const ctx = cv.getContext('2d'), img = ctx.createImageData(S, S);
        for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
          const d = face[f]((i + 0.5) / S * 2 - 1, (j + 0.5) / S * 2 - 1), l = Math.hypot(d[0], d[1], d[2]);
          const x = -d[0] / l, y = d[1] / l, z = d[2] / l; // three.js flips cube maps in x
          const up = smooth(-0.3, 1, y), ds = Math.max(0, x * sun.x + y * sun.y + z * sun.z), de = Math.max(0, x * earth.x + y * earth.y + z * earth.z);
          const band = Math.exp(-Math.pow((y - 0.08) * 7, 2)) * 0.05;
          const sp = Math.pow(ds, 220) * 14 + Math.pow(ds, 12) * 0.35, ep = Math.pow(de, 3);
          const r = 0.006 + up * 0.05 + band + sp * 1.0 + ep * 0.05, g = 0.008 + up * 0.07 + band + sp * 0.93 + ep * 0.09, b = 0.016 + up * 0.12 + band * 1.1 + sp * 0.82 + ep * 0.16;
          const k = (j * S + i) * 4; img.data[k] = enc(r); img.data[k + 1] = enc(g); img.data[k + 2] = enc(b); img.data[k + 3] = 255;
        }
        ctx.putImageData(img, 0, 0); imgs.push(cv);
      }
      const tex = new T.CubeTexture(imgs); tex.encoding = T.sRGBEncoding; tex.needsUpdate = true;
      return tex;
    }
    const env = makeEnv();

    /* ---------- materials ---------- */
    const mPaint = new T.MeshStandardMaterial({ map: atlasTex, emissiveMap: emiTex, emissive: 0xffffff, metalness: 0.22, roughness: 0.4, envMap: env, envMapIntensity: 1.0 });
    const mMetal = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.82, roughness: 0.32, envMap: env, envMapIntensity: 1.4 });
    const mGlass = new T.MeshStandardMaterial({ color: lin(0x0e2238), metalness: 0.95, roughness: 0.05, envMap: env, envMapIntensity: 2.2, emissive: lin(0x0a2a40) });
    const mGlow = new T.MeshBasicMaterial({ color: lin(accent), toneMapped: false });
    const mBulb = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const mHot = new T.MeshBasicMaterial({ color: lin(TIERS[0]), toneMapped: false });
    const mHeat = new T.MeshBasicMaterial({ vertexColors: true, color: lin(0xff4a12), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide });

    const C_STEEL = 0x9aa3ad, C_DARK = 0x3a3f48, C_GUN = 0x23272d, C_BRONZE = 0xb98a4e, C_GOLD = 0xe0a530, C_CHROME = 0xd6dbe1, C_YEL = 0xf2b21a, C_GRAPH = 0x2e333b;

    /* ---------- the build ---------- */
    const g = new T.Group(); g.rotation.order = 'YXZ'; g.name = 'mender';
    const body = new T.Group(); g.add(body);
    const rig = new T.Group(); body.add(rig); // update() leans this one; the caller can use body freely

    const paint = new Bucket(false), metal = new Bucket(true), glow = new Bucket(false), bulbs = new Bucket(true), hot = new Bucket(false), heat = new Bucket(true);

    // Hull, spine and keel.
    paint.add(region(loft(hxs, hullSec, hullU, NT, NB, 13, [1, 0, 0]), 'hull'));
    const tail = new T.Shape(ring(hullSec(HX0), NT, NB, 8).map(p => new T.Vector2(p[1], p[0])));
    metal.add(new T.ShapeGeometry(tail), M([HX0 + 0.002, 0, 0], [0, -PI / 2, 0]), C_GUN);
    const spine = new T.BoxGeometry(1.0, 0.13, 0.32, 10, 1, 1); spine.translate(-1.45, 0, 0);
    { const p = spine.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + hullTop(p.getX(i)) + 0.02); spine.computeVertexNormals(); }
    paint.add(region(spine, 'spine'));
    paint.add(region(new T.BoxGeometry(2.0, 0.1, 0.5), 'graphite'), M([-0.55, hullBot(-0.55) + 0.02, 0]));

    // Engine pods on short swept pylons, with winglets carrying the nav lights.
    // (The pod is symmetrical, so both sides use it unmirrored: a mirrored copy would flip its lettering.)
    const pod = region(loft(pxs, podSec, x => (x - PX0) / (PX1 - PX0), 2.5, 2.5, 7, null), 'pod');
    for (const z of [PZ, -PZ]) paint.add(pod, M([0, PY, z]));
    const pylon = new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-0.55, 0.72), new T.Vector2(-1.02, 1.5), new T.Vector2(-1.8, 1.5), new T.Vector2(-1.62, 0.72)]), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 1 });
    pylon.rotateX(PI / 2); pylon.translate(0, 0.03, 0);
    paint.pair(region(planarUV(pylon, 0, 2), 'pylon'));
    const wing = new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-0.8, 1.82), new T.Vector2(-1.27, 2.07), new T.Vector2(-1.58, 2.07), new T.Vector2(-1.62, 1.82)]), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 });
    wing.rotateX(PI / 2); wing.translate(0, PY + 0.02, 0);
    paint.pair(region(planarUV(wing, 0, 2), 'wing'));
    // Swept fins on the pods, canted outward so their paint shows from behind and above.
    const pfin = new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-1.02, 0), new T.Vector2(-1.62, 0.4), new T.Vector2(-2.08, 0.46), new T.Vector2(-1.98, 0)]), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 1 });
    pfin.translate(0, 0, -0.015);
    paint.pair(region(planarUV(pfin, 0, 1), 'wing'), M([0, PY + 0.3, PZ + 0.08], [0.42, 0, 0]));
    metal.pair(rod([-1.2, -0.3, 0.8], [-1.45, -0.24, 1.3], 0.03), null, C_STEEL);
    metal.pair(rod([-0.9, -0.3, 0.86], [-1.0, -0.26, 1.28], 0.025), null, C_STEEL);

    // Radiator fins on the top rear, canted outward, with a heat glow overlay.
    const finShape = new T.Shape([new T.Vector2(-0.95, 0), new T.Vector2(-1.42, 0.4), new T.Vector2(-1.94, 0.4), new T.Vector2(-1.86, 0)]);
    const onHull = (geo, cant, z) => { geo.rotateX(cant); geo.translate(0, 0, z); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + hullTop(p.getX(i), z) - 0.04); geo.computeVertexNormals(); return geo; };
    const fin = new T.ExtrudeGeometry(finShape, { depth: 0.036, bevelEnabled: false }); fin.translate(0, 0, -0.018);
    planarUV(fin, 0, 1); onHull(fin, 0.42, 0.3);
    paint.pair(region(fin, 'radiator'));
    for (const off of [0.021, -0.021]) {
      const hg = new T.ShapeGeometry(finShape); hg.translate(0, 0, off);
      const p = hg.attributes.position, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const k = Math.pow(clamp01(p.getY(i) / 0.4), 1.6); col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k; }
      hg.setAttribute('color', new T.BufferAttribute(col, 3)); onHull(hg, 0.42, 0.3);
      heat.pair(hg);
    }

    // Main engine: thrust collar, bell with cooling rings, hot throat.
    const BELL = [[0.47, -0.7], [0.53, -0.71], [0.5, -0.62], [0.42, -0.4], [0.35, -0.2], [0.31, -0.06], [0.3, 0], [0.25, 0], [0.27, -0.06], [0.31, -0.2], [0.38, -0.4], [0.45, -0.62], [0.47, -0.7]].map(p => new T.Vector2(p[0], p[1]));
    const bellGeo = n => { const b = new T.LatheGeometry(BELL, n); b.rotateZ(-PI / 2); return b; };
    const ringGeo = (r, tube, n) => new T.TorusGeometry(r, tube, 4, n || 24).rotateY(PI / 2);
    const MAINX = HX0 - 0.16, MAINY = 0.03;
    metal.add(new T.CylinderGeometry(0.34, 0.45, 0.18, 24, 1, false).rotateZ(PI / 2), M([HX0 - 0.08, MAINY, 0]), C_DARK);
    metal.add(bellGeo(24), M([MAINX, MAINY, 0]), C_STEEL);
    for (const [x, r] of [[-0.2, 0.36], [-0.4, 0.435], [-0.6, 0.505]]) metal.add(ringGeo(r, 0.02), M([MAINX + x, MAINY, 0]), C_BRONZE);
    hot.add(new T.CircleGeometry(0.27, 20).rotateY(-PI / 2), M([MAINX - 0.04, MAINY, 0]));
    // Pod engines: smaller bells.
    const PB = 0.62, PODX = PX0 - 0.1;
    metal.pair(new T.CylinderGeometry(0.2, 0.3, 0.12, 18, 1, false).rotateZ(PI / 2), M([PX0 - 0.04, PY, PZ]), C_DARK);
    metal.pair(bellGeo(16), M([PODX, PY, PZ], null, PB), C_STEEL);
    metal.pair(ringGeo(0.35, 0.02, 16), M([PODX - 0.4 * PB, PY, PZ], null, PB), C_BRONZE);
    hot.pair(new T.CircleGeometry(0.165, 16).rotateY(-PI / 2), M([PODX - 0.03, PY, PZ]));
    // Pod intakes: lip, fan, spinner and an accent glow ring.
    metal.pair(new T.TorusGeometry(0.3, 0.035, 6, 20).rotateY(PI / 2), M([PX1, PY, PZ]), C_CHROME);
    metal.pair(new T.CircleGeometry(0.32, 24).rotateY(PI / 2), M([PX1 - 0.09, PY, PZ]), C_GUN);
    metal.pair(new T.ConeGeometry(0.085, 0.16, 12).rotateZ(-PI / 2), M([PX1 - 0.02, PY, PZ]), C_STEEL);
    for (let i = 0; i < 9; i++) metal.pair(new T.BoxGeometry(0.015, 0.27, 0.055), M([PX1 - 0.08, PY, PZ], [i * 2 * PI / 9, 0, 0]).multiply(M([0, 0.15, 0], [0, 0.5, 0])), C_DARK);
    glow.pair(ringGeo(0.255, 0.012, 20), M([PX1 - 0.05, PY, PZ]));

    // Canopy: glossy teardrop bubble plus frame.
    const can = new T.SphereGeometry(1, 28, 10, 0, PI * 2, 0, PI / 2);
    { const p = can.attributes.position, n = can.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const ax = p.getX(i) > 0 ? CAF : CAB, x = p.getX(i) * ax, y = p.getY(i) * CAY, z = p.getZ(i) * CAZ;
        p.setXYZ(i, x, y, z);
        const nx = x / (ax * ax), ny = y / (CAY * CAY), nz = z / (CAZ * CAZ), l = Math.hypot(nx, ny, nz) || 1; n.setXYZ(i, nx / l, ny / l, nz / l);
      } }
    const canopy = new T.Mesh(can, mGlass); canopy.position.set(CX, CY, 0); rig.add(canopy);
    const dome = (ph, th, k) => { const sx = Math.cos(ph) * Math.sin(th), ax = sx > 0 ? CAF : CAB; k = k || 1.012; return new T.Vector3(CX + sx * ax * k, CY + Math.cos(th) * CAY * k, Math.sin(ph) * Math.sin(th) * CAZ * k); };
    const rim = []; for (let i = 0; i < 48; i++) rim.push(dome(i / 48 * PI * 2, PI / 2, 1.0));
    metal.add(new T.TubeGeometry(new T.CatmullRomCurve3(rim, true), 48, 0.035, 5, true), null, C_GUN);
    const bar = []; for (let i = 0; i <= 16; i++) { const a = -PI / 2 + i / 16 * PI; bar.push(a < 0 ? dome(PI, -a) : dome(0, a)); }
    metal.add(new T.TubeGeometry(new T.CatmullRomCurve3(bar), 20, 0.022, 5, false), null, C_GUN);
    const kx = 0.3 / CAF, kk = Math.sqrt(1 - kx * kx), wsh = [];
    for (let i = 0; i <= 12; i++) { const b = i / 12 * PI; wsh.push(new T.Vector3(CX + 0.3, CY + Math.sin(b) * CAY * kk * 1.012, Math.cos(b) * CAZ * kk * 1.012)); }
    metal.add(new T.TubeGeometry(new T.CatmullRomCurve3(wsh), 12, 0.022, 5, false), null, C_GUN);

    // Antenna mast with a strobe on top.
    const ANT = [-0.95, hullTop(-0.95, -0.6) - 0.01, -0.6], ANTT = 0.3;
    metal.add(new T.BoxGeometry(0.14, 0.07, 0.11), M(ANT), C_DARK);
    metal.add(new T.CylinderGeometry(0.014, 0.024, 0.56, 6).translate(0, 0.28, 0), M(ANT, [0, 0, ANTT]), C_STEEL);
    metal.add(new T.TorusGeometry(0.05, 0.008, 4, 14).rotateX(PI / 2).translate(0, 0.42, 0), M(ANT, [0, 0, ANTT]), C_STEEL);
    const antTip = new T.Vector3(0, 0.57, 0).applyEuler(new T.Euler(0, 0, ANTT)).add(new T.Vector3().fromArray(ANT));
    bulbs.add(new T.SphereGeometry(0.03, 8, 6), M(antTip.toArray()), 0xbfc7d0);

    // Nav light bulbs on the winglet tips (port red, starboard green).
    const NAV = [-1.3, PY + 0.02, 2.1];
    bulbs.add(new T.SphereGeometry(0.045, 10, 8), M([NAV[0], NAV[1], -NAV[2]]), 0x8a1410);
    bulbs.add(new T.SphereGeometry(0.045, 10, 8), M(NAV), 0x0f7a30);

    // Push bumper across the nose with hazard stripes.
    paint.add(region(new T.CylinderGeometry(0.105, 0.105, 0.92, 20, 1, true).rotateX(PI / 2), 'chevron'), M([1.84, -0.08, 0]));
    metal.pair(new T.SphereGeometry(0.105, 12, 8), M([1.84, -0.08, 0.46]), C_GUN);
    metal.pair(new T.BoxGeometry(0.24, 0.08, 0.07), M([1.7, -0.08, 0.3]), C_DARK);

    // Clamp-arm shoulder housings.
    paint.pair(region(new T.BoxGeometry(0.44, 0.3, 0.22), 'graphite'), M([1.12, -0.1, 0.74]));

    // RCS quads: front flanks and pod sides.
    const JETS = [
      { p: [0.95, 0.12, -0.93], d: [0, 0, -1] }, { p: [0.95, 0.12, 0.93], d: [0, 0, 1] },
      { p: [-2.05, PY, -1.93], d: [0, 0, -1] }, { p: [-2.05, PY, 1.93], d: [0, 0, 1] },
      { p: [1.09, 0.12, -0.84], d: [1, 0, 0] }, { p: [1.09, 0.12, 0.84], d: [1, 0, 0] },
      { p: [-0.24, PY - 0.1, -1.88], d: [1, 0, 0] }, { p: [-0.24, PY - 0.1, 1.88], d: [1, 0, 0] },
    ];
    for (const z of [1, -1]) {
      metal.add(new T.BoxGeometry(0.2, 0.13, 0.12), M([0.97, 0.12, z * 0.86]), C_DARK);
      metal.add(new T.BoxGeometry(0.22, 0.13, 0.12), M([-2.05, PY, z * 1.84]), C_DARK);
      metal.add(new T.BoxGeometry(0.14, 0.1, 0.1), M([-0.32, PY - 0.1, z * 1.84]), C_DARK);
    }
    for (const j of JETS) {
      const d = new T.Vector3().fromArray(j.d), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d);
      const nz = new T.CylinderGeometry(0.028, 0.04, 0.06, 8, 1, true); nz.translate(0, -0.03, 0);
      metal.add(nz, new T.Matrix4().compose(new T.Vector3().fromArray(j.p), q, new T.Vector3(1, 1, 1)), C_GUN);
    }

    // Tractor emitter under the nose: mount, then a gimballed dish that spins.
    metal.add(new T.BoxGeometry(0.34, 0.12, 0.22), M([1.3, hullBot(1.3) - 0.02, 0]), C_DARK);
    const DISH = [1.38, -0.63, 0];
    metal.add(rod([1.3, hullBot(1.3) - 0.04, 0], DISH, 0.045), null, C_STEEL);
    const dishG = new T.Group(); dishG.position.fromArray(DISH); rig.add(dishG);
    const dishM = new Bucket(true), dishGlow = new Bucket(false);
    const DP = [[0.001, -0.03], [0.08, -0.03], [0.215, 0.075], [0.2, 0.085], [0.1, 0.03], [0.001, 0.012]].map(p => new T.Vector2(p[0], p[1]));
    dishM.add(new T.LatheGeometry(DP, 24).rotateZ(-PI / 2), null, C_STEEL);
    for (let i = 0; i < 3; i++) { const a = PI / 2 + i * 2 * PI / 3; dishM.add(rod([0.075, Math.sin(a) * 0.19, Math.cos(a) * 0.19], [0.25, 0, 0], 0.012), null, C_DARK); }
    dishGlow.add(new T.SphereGeometry(0.045, 10, 8), M([0.25, 0, 0]));
    dishGlow.add(ringGeo(0.205, 0.012, 20), M([0.08, 0, 0]));
    dishG.add(dishM.mesh(mMetal)); dishG.add(dishGlow.mesh(mGlow));

    /* Clamp arms: shoulder pivot -> upper arm -> elbow pivot -> claw. The port
     * arm is the starboard arm mirrored, so the same angles drive both. */
    const ARM0 = [1.28, -0.1, 0.84], UPPER = 0.95;
    const upperPaint = new Bucket(false), upperMetal = new Bucket(true), foreMetal = new Bucket(true), foreGlow = new Bucket(false);
    upperMetal.add(new T.CylinderGeometry(0.13, 0.13, 0.32, 16), null, C_STEEL);
    upperMetal.add(new T.CylinderGeometry(0.06, 0.06, 0.34, 10), null, C_GUN);
    upperPaint.add(region(new T.BoxGeometry(0.78, 0.2, 0.2), 'arm'), M([0.5, 0, 0]));
    upperMetal.add(rod([0.12, -0.03, 0.13], [0.82, -0.03, 0.12], 0.032), null, C_CHROME);
    upperMetal.add(rod([0.1, -0.03, 0.13], [0.45, -0.03, 0.125], 0.05), null, C_DARK);
    upperMetal.add(new T.CylinderGeometry(0.11, 0.11, 0.28, 14), M([UPPER, 0, 0]), C_STEEL);
    upperMetal.add(new T.CylinderGeometry(0.05, 0.05, 0.3, 10), M([UPPER, 0, 0]), C_GUN);
    // Forearm with its own ram, then a wrist knuckle.
    foreMetal.add(new T.BoxGeometry(0.42, 0.13, 0.15), M([0.24, 0, 0]), C_GRAPH);
    foreMetal.add(rod([0.08, 0, 0.12], [0.3, 0, 0.12], 0.038), null, C_DARK);
    foreMetal.add(rod([0.28, 0, 0.12], [0.5, 0, 0.11], 0.022), null, C_CHROME);
    foreMetal.add(new T.CylinderGeometry(0.105, 0.105, 0.2, 14), M([0.48, 0, 0.03]), C_STEEL);
    foreMetal.add(new T.CylinderGeometry(0.05, 0.05, 0.29, 10), M([0.48, 0, 0.03]), C_GUN);
    /* Hooked talons, two stacked, tapering to a point; a short thumb closes against them.
     * Drawn from above as an arc: x forward, z inward is negative. */
    const TAL = { x: 0.5, z: -0.25, r: 0.32, a0: 1.75, a1: -0.42 };
    const talon = depth => {
      const N = 11, out = [], inn = [];
      for (let i = 0; i <= N; i++) {
        const k = i / N, a = lerp(TAL.a0, TAL.a1, k), w = 0.085 * Math.pow(1 - k, 0.7) + 0.006, p = r => new T.Vector2(TAL.x + Math.cos(a) * r, TAL.z + Math.sin(a) * r);
        out.push(p(TAL.r + w)); inn.unshift(p(TAL.r - w * 0.9));
      }
      const geo = new T.ExtrudeGeometry(new T.Shape(out.concat(inn)), { depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 1 });
      geo.rotateX(PI / 2); // shape y becomes z
      const p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i) - TAL.z, p.getX(i) - TAL.x); uv.setXY(i, clamp01((TAL.a0 - a) / (TAL.a0 - TAL.a1)), 0.5); }
      return region(geo, 'claw');
    };
    const forePaint = new Bucket(false);
    forePaint.add(talon(0.05), M([0, 0.105, 0])); forePaint.add(talon(0.05), M([0, -0.055, 0]));
    const thumb = new T.ExtrudeGeometry(new T.Shape([[0.4, 0], [0.52, -0.04], [0.63, -0.17], [0.655, -0.33], [0.55, -0.24], [0.44, -0.13]].map(p => new T.Vector2(p[0], p[1]))), { depth: 0.07, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 1 });
    thumb.rotateX(PI / 2); foreMetal.add(thumb, M([0, 0.035, 0]), C_STEEL);
    // Grip pads between the talons.
    for (const k of [0.45, 0.62, 0.78]) { const a = lerp(TAL.a0, TAL.a1, k); foreMetal.add(new T.BoxGeometry(0.05, 0.13, 0.07), M([TAL.x + Math.cos(a) * (TAL.r - 0.015), 0, TAL.z + Math.sin(a) * (TAL.r - 0.015)], [0, -a, 0]), C_GUN); }
    foreGlow.add(new T.BoxGeometry(0.26, 0.022, 0.045), M([0.22, 0.072, 0]));
    foreGlow.add(new T.CylinderGeometry(0.03, 0.03, 0.02, 10), M([0.48, 0.152, 0.03]));
    const upperGeo = { p: merge(upperPaint.list, false), m: merge(upperMetal.list, true) }, foreGeo = { p: merge(forePaint.list, false), m: merge(foreMetal.list, true), gl: merge(foreGlow.list, false) };
    const arms = [];
    for (const side of [1, -1]) {
      const root = new T.Group(); root.position.set(ARM0[0], ARM0[1], ARM0[2] * side); root.scale.z = side; rig.add(root);
      const sh = new T.Group(); root.add(sh);
      sh.add(new T.Mesh(upperGeo.p, mPaint)); sh.add(new T.Mesh(upperGeo.m, mMetal));
      const el = new T.Group(); el.position.x = UPPER; sh.add(el);
      el.add(new T.Mesh(foreGeo.p, mPaint)); el.add(new T.Mesh(foreGeo.m, mMetal)); el.add(new T.Mesh(foreGeo.gl, mGlow));
      arms.push({ sh, el });
    }

    // Static meshes.
    const meshes = { paint: paint.mesh(mPaint), metal: metal.mesh(mMetal), glow: glow.mesh(mGlow), bulbs: bulbs.mesh(mBulb), hot: hot.mesh(mHot), heat: heat.mesh(mHeat) };
    for (const k in meshes) rig.add(meshes[k]);

    /* ---------- effects ---------- */
    const glowCanvas = document.createElement('canvas'); glowCanvas.width = glowCanvas.height = 128;
    { const c = glowCanvas.getContext('2d'), gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.2)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.04)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 128, 128); }
    const glowTex = new T.CanvasTexture(glowCanvas);
    const sprite = (color, size, pos) => { const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: lin(color), blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })); s.scale.set(size, size, 1); s.position.fromArray(pos); rig.add(s); return s; };

    const NOISE = 'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' +
      'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }\n';

    // Exhaust: all three engines and both layers (plume + white-hot core) in one draw call.
    const ENG = [{ o: [MAINX - 0.71, MAINY, 0], r: 0.4, k: 1 }, { o: [PODX - 0.71 * PB, PY, PZ], r: 0.25, k: 0.72 }, { o: [PODX - 0.71 * PB, PY, -PZ], r: 0.25, k: 0.72 }];
    const exGeo = (() => {
      const parts = [];
      for (let e = 0; e < 3; e++) for (let layer = 0; layer < 2; layer++) {
        const c = new T.CylinderGeometry(1, 1, 1, 18, 14, true); c.translate(0, -0.5, 0); c.rotateZ(-PI / 2);
        const n = c.attributes.position.count;
        c.setAttribute('aEng', new T.BufferAttribute(new Float32Array(n).fill(e), 1));
        c.setAttribute('aLayer', new T.BufferAttribute(new Float32Array(n).fill(layer), 1));
        parts.push(c);
      }
      const out = new T.BufferGeometry(), names = ['position', 'aEng', 'aLayer'];
      let total = 0; for (const p of parts) total += p.index.count;
      const arrs = { position: new Float32Array(total * 3), aEng: new Float32Array(total), aLayer: new Float32Array(total) };
      let o = 0;
      for (const p of parts) { const idx = p.index.array; for (let i = 0; i < idx.length; i++, o++) for (const nm of names) { const a = p.attributes[nm], s = a.itemSize; for (let k = 0; k < s; k++) arrs[nm][o * s + k] = a.array[idx[i] * s + k]; } }
      out.setAttribute('position', new T.BufferAttribute(arrs.position, 3)); out.setAttribute('aEng', new T.BufferAttribute(arrs.aEng, 1)); out.setAttribute('aLayer', new T.BufferAttribute(arrs.aLayer, 1));
      return out;
    })();
    const exMat = new T.ShaderMaterial({
      uniforms: {
        uO0: { value: new T.Vector3().fromArray(ENG[0].o) }, uO1: { value: new T.Vector3().fromArray(ENG[1].o) }, uO2: { value: new T.Vector3().fromArray(ENG[2].o) },
        uP0: { value: new T.Vector3(0.5, 0.4, 0.3) }, uP1: { value: new T.Vector3(0.4, 0.25, 0.3) }, uP2: { value: new T.Vector3(0.4, 0.25, 0.3) },
        uTime: { value: 0 }, uDiam: { value: 3.5 }, uNode: { value: 0 }, uCol: { value: lin(TIERS[0]) }, uHot: { value: new T.Color(1.0, 0.93, 0.82) },
      },
      vertexShader: [
        'uniform vec3 uO0, uO1, uO2, uP0, uP1, uP2; uniform float uTime, uDiam, uNode;',
        'attribute float aEng; attribute float aLayer;',
        'varying float vT, vFace, vI, vL, vE, vLens; varying vec2 vA;',
        'void main(){',
        '  vec3 o; vec3 q;',
        '  if (aEng < 0.5) { o = uO0; q = uP0; } else if (aEng < 1.5) { o = uO1; q = uP1; } else { o = uO2; q = uP2; }',
        '  float t = -position.x, core = aLayer;',
        '  float r = q.y * mix(1.0, 0.42, core);',
        '  r *= mix(1.0, 1.18, smoothstep(0.0, 0.3, t) * (1.0 - core));',
        '  r *= pow(max(1.0 - t, 0.0), mix(0.8, 1.1, core));',
        '  float lens = sin(3.14159265 * fract(t * uDiam));',
        '  r *= mix(1.0, 0.32 + 0.68 * lens, uNode * core);',
        '  r *= 1.0 + 0.06 * sin(uTime * 41.0 + t * 11.0 + aEng * 2.3);',
        '  vec3 p = o + vec3(position.x * max(q.x, 0.02), position.y * r, position.z * r);',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
        '  vec3 n = normalize(normalMatrix * vec3(0.0, position.y, position.z));',
        '  vFace = abs(dot(n, normalize(-mv.xyz)));',
        '  vT = t; vA = position.yz; vI = q.z; vL = core; vE = aEng; vLens = lens;',
        '  gl_Position = projectionMatrix * mv;',
        '}'].join('\n'),
      fragmentShader: [
        'uniform float uTime, uNode; uniform vec3 uCol, uHot;',
        'varying float vT, vFace, vI, vL, vE, vLens; varying vec2 vA;',
        NOISE,
        'void main(){',
        '  float t = vT; vec2 a = vA * 1.7 + vec2(vE * 3.7, 0.0);',
        '  float n = noise(vec2(a.x, a.y + t * 5.0 - uTime * 7.0)) * 0.6 + noise(vec2(a.x * 2.3, a.y * 2.3 + t * 12.0 - uTime * 17.0)) * 0.4;',
        '  float face = pow(vFace, mix(1.7, 1.0, vL));',
        '  float along = smoothstep(0.0, 0.05, t) * pow(1.0 - t, mix(1.0, 1.6, vL));',
        '  float diam = mix(1.0, 0.3 + 1.4 * vLens, uNode * vL);',
        '  float k = face * along * mix((0.3 + 0.7 * n) * 0.42, (0.85 + 0.3 * n) * 0.9, vL) * diam;',
        '  vec3 col = mix(uCol, uHot, vL * 0.85 * (1.0 - t * 0.5));',
        '  gl_FragColor = linearToOutputTexel(vec4(col * k * vI, 1.0));',
        '}'].join('\n'),
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false,
    });
    const exhaust = new T.Mesh(exGeo, exMat); exhaust.frustumCulled = false; exhaust.renderOrder = 2; rig.add(exhaust);
    const nozGlow = ENG.map(e => sprite(TIERS[0], 1, [e.o[0] + 0.05, e.o[1], e.o[2]]));

    // RCS puffs: eight little jets in one draw call; uniform uJ[i] sets each one's strength.
    const rcsGeo = (() => {
      const P = [], N = [], J = [], TT = [], B = [];
      JETS.forEach((j, id) => {
        const c = new T.CylinderGeometry(0.045, 0.22, 0.9, 10, 4, true); c.translate(0, -0.45, 0); // nozzle end at origin, widens toward -y
        const d = new T.Vector3().fromArray(j.d), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), d);
        const base = new T.Vector3().fromArray(j.p).addScaledVector(d, 0.04);
        const nonIdx = c.toNonIndexed(), p = nonIdx.attributes.position, n = nonIdx.attributes.normal, v = new T.Vector3(), w = new T.Vector3();
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i); const t = clamp01(-v.y / 0.9); v.applyQuaternion(q).add(base); w.fromBufferAttribute(n, i).applyQuaternion(q);
          P.push(v.x, v.y, v.z); N.push(w.x, w.y, w.z); J.push(id); TT.push(t); B.push(base.x, base.y, base.z);
        }
      });
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
      geo.setAttribute('aJet', new T.Float32BufferAttribute(J, 1)); geo.setAttribute('aT', new T.Float32BufferAttribute(TT, 1)); geo.setAttribute('aBase', new T.Float32BufferAttribute(B, 3));
      return geo;
    })();
    const rcsMat = new T.ShaderMaterial({
      uniforms: { uJ: { value: new Array(8).fill(0) }, uTime: { value: 0 }, uCol: { value: new T.Color(0.75, 0.9, 1.0) } },
      vertexShader: [
        'uniform float uJ[8]; uniform float uTime;',
        'attribute float aJet; attribute float aT; attribute vec3 aBase;',
        'varying float vT, vI, vFace, vS;',
        'void main(){',
        '  float I = uJ[int(aJet + 0.5)];',
        '  vec3 p = aBase + (position - aBase) * (0.25 + 0.75 * I) * (1.0 + 0.14 * sin(uTime * 53.0 + aJet * 1.7));',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
        '  vFace = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));',
        '  vT = aT; vI = I; vS = aJet;',
        '  gl_Position = projectionMatrix * mv;',
        '}'].join('\n'),
      fragmentShader: [
        'uniform vec3 uCol; uniform float uTime;',
        'varying float vT, vI, vFace, vS;',
        'void main(){',
        '  float f = pow(vFace, 0.8) * pow(1.0 - vT, 1.4);',
        '  float fl = 0.7 + 0.3 * sin(uTime * 61.0 + vS * 3.1 - vT * 24.0);',
        '  gl_FragColor = linearToOutputTexel(vec4(uCol * f * fl * vI * 2.6, 1.0));',
        '}'].join('\n'),
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false,
    });
    const rcs = new T.Mesh(rcsGeo, rcsMat); rcs.frustumCulled = false; rcs.renderOrder = 2; rcs.visible = false; rig.add(rcs);

    // Nav lights and strobe.
    const navR = sprite(0xff2418, 0.9, [NAV[0] + 0.02, NAV[1], -NAV[2] - 0.03]);
    const navG = sprite(0x22ff66, 0.9, [NAV[0] + 0.02, NAV[1], NAV[2] + 0.03]);
    const strobe = sprite(0xffffff, 1.0, antTip.toArray());
    const coreSpr = sprite(accent, 0.5, [DISH[0] + 0.25, DISH[1], 0]);
    const snapSpr = sprite(0xfff2c0, 1, [2.73, -0.1, 0]); snapSpr.material.opacity = 0; snapSpr.visible = false;

    // Shield bubble: fresnel rim, hex cells, and a ripple from the hit point.
    const shieldMat = new T.ShaderMaterial({
      uniforms: { uCol: { value: lin(accent).lerp(new T.Color(1, 1, 1), 0.25) }, uInt: { value: 0 }, uTime: { value: 0 }, uHit: { value: new T.Vector3(1, 0, 0) }, uHitT: { value: 1 } },
      vertexShader: 'varying vec3 vN, vV, vP; varying vec2 vUv; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; vUv = uv; gl_Position = projectionMatrix * mv; }',
      fragmentShader: [
        'uniform vec3 uCol, uHit; uniform float uInt, uTime, uHitT;',
        'varying vec3 vN, vV, vP; varying vec2 vUv;',
        'float hexd(vec2 p){ p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5; p = abs(fract(p) - 0.5); return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0); }',
        'void main(){',
        '  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));',
        '  float rim = pow(f, 2.6);',
        '  float hx = 1.0 - smoothstep(0.0, 0.1, hexd(vec2(vUv.x * 34.641, vUv.y * 14.0)));',
        '  float d = distance(normalize(vP), uHit);',
        '  float wave = exp(-pow((d - uHitT * 2.2) * 5.0, 2.0)) * (1.0 - uHitT);',
        '  float shim = 0.75 + 0.25 * sin(vUv.y * 50.0 + uTime * 3.0);',
        '  float a = rim * 0.9 + hx * (0.1 + rim * 0.6 + wave * 1.5) * shim + wave * 0.5;',
        '  if (!gl_FrontFacing) a *= 0.4;',
        '  gl_FragColor = linearToOutputTexel(vec4(uCol * a * uInt, 1.0));',
        '}'].join('\n'),
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false,
    });
    const shield = new T.Mesh(new T.SphereGeometry(1, 32, 20), shieldMat); shield.scale.set(3.6, 1.45, 2.65); shield.position.x = 0.05; shield.renderOrder = 3; shield.visible = false; rig.add(shield);

    // Tractor beam: a widening cone from the emitter with rings that travel back toward the tug.
    const bGeo = new T.CylinderGeometry(1, 1, 1, 24, 12, true); bGeo.translate(0, 0.5, 0); bGeo.rotateZ(-PI / 2);
    const beamMat = new T.ShaderMaterial({
      uniforms: { uCol: { value: lin(accent) }, uInt: { value: 0 }, uTime: { value: 0 }, uLen: { value: 7 }, uR0: { value: 0.1 }, uR1: { value: 0.95 } },
      vertexShader: [
        'uniform float uLen, uR0, uR1, uTime; varying float vT, vFace; varying vec2 vA;',
        'void main(){',
        '  float t = position.x;',
        '  float r = mix(uR0, uR1, pow(t, 0.8)) * (1.0 + 0.05 * sin(t * 30.0 - uTime * 9.0));',
        '  vec4 mv = modelViewMatrix * vec4(t * uLen, position.y * r, position.z * r, 1.0);',
        '  vFace = abs(dot(normalize(normalMatrix * vec3(0.0, position.y, position.z)), normalize(-mv.xyz)));',
        '  vT = t; vA = position.yz;',
        '  gl_Position = projectionMatrix * mv;',
        '}'].join('\n'),
      fragmentShader: [
        'uniform vec3 uCol; uniform float uInt, uTime; varying float vT, vFace; varying vec2 vA;',
        'void main(){',
        '  float t = vT, ang = atan(vA.y, vA.x);',
        '  float rings = pow(0.5 + 0.5 * sin(t * 44.0 + uTime * 11.0), 6.0);',
        '  float spiral = pow(0.5 + 0.5 * sin(ang * 5.0 + t * 16.0 + uTime * 5.0), 8.0);',
        '  float edge = pow(1.0 - vFace, 1.5);',
        '  float fade = smoothstep(0.0, 0.03, t) * pow(1.0 - t, 1.8);',
        '  float a = (0.05 + 0.4 * edge + rings * (0.12 + 0.55 * edge) + spiral * 0.18) * fade;',
        '  gl_FragColor = linearToOutputTexel(vec4(uCol * a * uInt, 1.0));',
        '}'].join('\n'),
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false,
    });
    const beam = new T.Mesh(bGeo, beamMat); beam.position.set(DISH[0] + 0.25, DISH[1], 0); beam.frustumCulled = false; beam.renderOrder = 2; beam.visible = false; rig.add(beam);

    /* ---------- animation ---------- */
    const S = { time: 0, th: 0, heat: 0, steer: 0, retro: 0, flick: 1, jets: new Array(8).fill(0), clamp: 0, clampV: 0, closed: false, snap: 0, shield: 0, hitT: 1, prevBump: 0, beam: 0, tow: 0 };
    const exCol = lin(TIERS[0]), TIER_LIN = TIERS.map(lin);
    const OPEN = [-0.38, 0.2], SHUT = [0.12, 0.4]; // shut: the talon tips just meet on the centre line

    function update(dt, st) {
      st = st || {};
      dt = Math.min(Math.max(+dt || 0, 0), 0.1);
      const t = (S.time += dt);
      const thrust = clamp01(+st.thrust || 0), retro = clamp01(+st.retro || 0), steer = Math.max(-1, Math.min(1, +st.steer || 0));
      const boost = Math.max(0, Math.min(3, Math.round(+st.boost || 0))), bump = clamp01(+st.bump || 0), towing = !!st.towing, pull = !!st.pull;
      const ease = r => 1 - Math.exp(-dt * r);

      // Engines.
      S.th += (thrust - S.th) * ease(9);
      S.heat += (Math.max(thrust, boost ? 1 : 0) - S.heat) * ease(1.1);
      S.flick += (0.86 + Math.random() * 0.28 - S.flick) * Math.min(1, dt * 30);
      const p = S.th, bst = boost ? 1 : 0;
      exCol.lerp(TIER_LIN[boost], ease(10));
      exMat.uniforms.uCol.value.copy(exCol); mHot.color.copy(exCol).multiplyScalar(0.55 + 1.3 * p + 0.6 * bst);
      exMat.uniforms.uTime.value = t; exMat.uniforms.uNode.value = Math.min(1, Math.pow(p, 1.3) * 0.9 + bst * 0.4);
      const L = (0.36 + 2.3 * p + 1.1 * bst) * S.flick, I = 0.3 + 0.75 * p + 0.35 * bst, W = 1 + 0.08 * p + 0.14 * bst;
      ENG.forEach((e, i) => { exMat.uniforms['uP' + i].value.set(L * e.k, e.r * W, I); });
      nozGlow.forEach((s, i) => { const k = ENG[i].k, sz = (1.0 + 1.5 * p + 0.9 * bst) * k * (0.92 + 0.16 * S.flick); s.scale.set(sz, sz, 1); s.material.color.copy(exCol); s.material.opacity = 0.3 + 0.35 * p + 0.15 * bst; });
      mHeat.opacity = 0.02 + 0.45 * S.heat;

      // RCS: steering couples a front jet with the opposite rear one; retro fires the forward jets.
      const tgt = [Math.max(0, steer), Math.max(0, -steer), Math.max(0, -steer), Math.max(0, steer), retro, retro, retro, retro];
      let any = 0;
      for (let i = 0; i < 8; i++) { const k = tgt[i] > S.jets[i] ? 30 : 12; S.jets[i] += (tgt[i] - S.jets[i]) * ease(k); rcsMat.uniforms.uJ.value[i] = S.jets[i] * (0.8 + 0.2 * Math.random()); any = Math.max(any, S.jets[i]); }
      rcs.visible = any > 0.01; rcsMat.uniforms.uTime.value = t;

      // Nav lights blink together; the strobe double-flashes.
      const ph = (t % 1.4) / 1.4, nav = smooth(0, 0.04, ph) * (1 - smooth(0.5, 0.56, ph));
      navR.material.opacity = navG.material.opacity = 0.1 + 0.9 * nav;
      navR.scale.setScalar(0.7 + 0.5 * nav); navG.scale.setScalar(0.7 + 0.5 * nav);
      const sp = t % 2.2, fl = (sp < 0.05 || (sp > 0.16 && sp < 0.21)) ? 1 : 0;
      strobe.material.opacity = 0.06 + 0.94 * fl; strobe.scale.setScalar(0.5 + 1.6 * fl);

      // Shield: flash and ripple on each new bump, faint glow while towing.
      if (bump > 0.5 && S.prevBump <= 0.5) {
        S.hitT = 0; S.shield = Math.max(S.shield, 1.25);
        const a = (Math.random() - 0.5) * 2.2; shieldMat.uniforms.uHit.value.set(Math.cos(a), (Math.random() - 0.5) * 0.4, Math.sin(a)).normalize();
      }
      S.prevBump = bump;
      S.tow += ((towing ? 1 : 0) - S.tow) * ease(3);
      S.shield = Math.max(S.shield * Math.exp(-dt * 3.2), bump * 0.9, 0.05 * S.tow);
      S.hitT = Math.min(1, S.hitT + dt * 1.5);
      shieldMat.uniforms.uInt.value = S.shield; shieldMat.uniforms.uHitT.value = S.hitT; shieldMat.uniforms.uTime.value = t;
      shield.visible = S.shield > 0.002;

      // Clamp arms: a stiff spring so a short clamp pulse still snaps shut.
      const target = clamp01(+st.clamp || 0);
      for (let n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n, i = 0; i < n; i++) {
        const closing = target > S.clamp, k = closing ? 1100 : 260, damp = closing ? 34 : 28;
        S.clampV += ((target - S.clamp) * k - S.clampV * damp) * h; S.clamp += S.clampV * h;
      }
      S.clamp = Math.max(-0.08, Math.min(1.08, S.clamp));
      if (!S.closed && S.clamp > 0.9) { S.closed = true; if (S.clampV > 1.5) S.snap = 1; }
      if (S.clamp < 0.6) S.closed = false;
      const c = S.clamp;
      for (const a of arms) { a.sh.rotation.y = lerp(OPEN[0], SHUT[0], c); a.el.rotation.y = lerp(OPEN[1], SHUT[1], c); }
      S.snap *= Math.exp(-dt * 9);
      snapSpr.visible = S.snap > 0.02; snapSpr.material.opacity = S.snap; snapSpr.scale.setScalar(0.5 + 1.8 * S.snap);

      // Tractor beam and emitter.
      S.beam += ((pull ? 1 : 0) - S.beam) * ease(pull ? 7 : 4);
      beam.visible = S.beam > 0.01; beamMat.uniforms.uInt.value = S.beam * (0.85 + 0.15 * Math.sin(t * 23)); beamMat.uniforms.uTime.value = t;
      dishG.rotation.x += dt * (0.5 + 6 * S.beam);
      const coreI = Math.max(0.3 + 0.15 * Math.sin(t * 3), S.beam, 0.65 * S.tow);
      coreSpr.material.opacity = coreI; coreSpr.scale.setScalar(0.35 + 0.9 * coreI);

      // A little life in the hull: lean into turns, nose up on thrust, slow drift.
      S.steer += (steer - S.steer) * ease(4); S.retro += (retro - S.retro) * ease(5);
      rig.rotation.x = S.steer * 0.14 + Math.sin(t * 1.3) * 0.008;
      rig.rotation.z = p * 0.025 - S.retro * 0.035 + Math.sin(t * 0.9) * 0.006;
    }

    function setColor(hex) {
      accent = new T.Color(hex).getHex();
      paintAll();
      const L = lin(accent);
      mGlow.color.copy(L); beamMat.uniforms.uCol.value.copy(L); coreSpr.material.color.copy(L);
      shieldMat.uniforms.uCol.value.copy(L).lerp(new T.Color(1, 1, 1), 0.25);
    }

    function dispose() {
      g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      for (const t of [atlasTex, emiTex, env, glowTex]) t.dispose();
      upperGeo.p.dispose(); upperGeo.m.dispose(); foreGeo.p.dispose(); foreGeo.m.dispose(); foreGeo.gl.dispose();
    }

    update(0, {});
    return { g, body, update, setColor, dispose, parts: { rig, arms, shield, beam, exhaust, rcs, canopy, dish: dishG }, atlas: atlasCanvas };
  }

  SG.ShipModel = { build, tiers: TIERS };
})();
