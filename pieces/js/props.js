/* PIECES OF HOME — detailed props for the puzzle boards and the flying puzzles.
 *
 *   SG.Props.make(THREE, kit) -> api      (scene.js calls this once, in S.init)
 *
 * Everything here is built in code: painted canvas textures (hull panels, regolith),
 * a small reflection map so the metal has something to reflect, and models merged
 * into a few meshes each so a full board stays cheap to draw. Board props share one
 * template per kind; only the parts that change per cell (lights, glows) are made per
 * instance.
 *
 * A board prop is a THREE.Group at the cell centre (y = 0 is the deck). It may carry
 *   userData.sync(e)        called whenever the board state changes (e = the entity)
 *   userData.tick(dt, t)    called every frame
 * scene.js falls back to its old behaviour for anything this file doesn't provide. */
(function () {
  'use strict';
  const SG = window.SG = window.SG || {};

  function make(T, kit) {
    const PI = Math.PI, TAU = PI * 2;
    const C = kit.cell || 12, mk = kit.mk, rng = kit.rng, glowSprite = kit.glowSprite, rockGeometry = kit.rockGeometry;
    const N3 = (SG.EarthMap && SG.EarthMap.noise3) || (() => 0.5);
    const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
    const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
    const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    const lerp = (a, b, t) => a + (b - a) * t;

    /* ---------- geometry helpers ---------- */
    function M(p, r, s) {
      const q = new T.Quaternion();
      if (r) q.setFromEuler(new T.Euler(r[0] || 0, r[1] || 0, r[2] || 0));
      const sc = s === undefined ? [1, 1, 1] : typeof s === 'number' ? [s, s, s] : s;
      return new T.Matrix4().compose(new T.Vector3(p[0], p[1], p[2]), q, new T.Vector3(sc[0], sc[1], sc[2]));
    }
    function merge(list) {
      let n = 0;
      const parts = list.map(([g, m]) => {
        let x = g.index ? g.toNonIndexed() : g.clone();
        if (m) x.applyMatrix4(m);
        if (!x.attributes.normal) x.computeVertexNormals();
        n += x.attributes.position.count;
        return x;
      });
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
      let o = 0;
      for (const x of parts) {
        const c = x.attributes.position.count;
        pos.set(x.attributes.position.array, o * 3); nor.set(x.attributes.normal.array, o * 3);
        if (x.attributes.uv) uv.set(x.attributes.uv.array, o * 2);
        o += c; x.dispose();
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
      g.computeBoundingSphere();
      return g;
    }
    function Bucket() { this.l = []; }
    Bucket.prototype.add = function (g, m) { this.l.push([g, m || null]); return this; };
    Bucket.prototype.mesh = function (mat) { return this.l.length ? new T.Mesh(merge(this.l), mat) : null; };
    function scaleUV(g, su, sv) { const uv = g.attributes.uv; if (!uv) return g; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * (sv === undefined ? su : sv)); return g; }
    function rrectShape(w, d, r) {
      const s = new T.Shape(), x = -w / 2, y = -d / 2; r = Math.min(r, w / 2, d / 2);
      s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
      s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
      s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
      s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
      return s;
    }
    /* A rounded, bevelled box centred on the origin. */
    function rbox(w, h, d, r, bev) {
      bev = bev === undefined ? Math.min(0.3, h * 0.22, w * 0.1) : bev;
      const g = new T.ExtrudeGeometry(rrectShape(w - 2 * bev, d - 2 * bev, Math.max(0.02, r - bev)), { depth: Math.max(0.01, h - 2 * bev), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 5 });
      g.rotateX(-PI / 2); g.computeBoundingBox();
      const bb = g.boundingBox; g.translate(0, -(bb.min.y + bb.max.y) / 2, 0);
      return scaleUV(g, 1 / Math.max(w, d));
    }
    /* Lathe from [radius, y] pairs listed bottom to top (faces point outward). */
    const lathe = (pts, seg) => new T.LatheGeometry(pts.map(p => new T.Vector2(Math.max(0.0001, p[0]), p[1])), seg || 24);
    const cyl = (r0, r1, h, seg, open) => new T.CylinderGeometry(r1, r0, h, seg || 16, 1, !!open);
    const torusY = (R, r, rs, ts) => new T.TorusGeometry(R, r, rs || 8, ts || 32).rotateX(PI / 2);
    const box = (w, h, d) => new T.BoxGeometry(w, h, d);
    /* A rod between two points. */
    function rod(a, b, r, seg) {
      const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), L = d.length();
      const g = new T.CylinderGeometry(r, r, L, seg || 6, 1, true);
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
      return g.applyMatrix4(new T.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new T.Vector3(1, 1, 1)));
    }

    /* ---------- painted textures ---------- */
    const texOf = (c, srgb, rep) => { const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; if (rep) t.repeat.set(rep[0], rep[1]); return t; };
    /* Hull plating: panels of slightly different shades, seams, rivets, grime. Tiles. */
    function paintPanel(seed) {
      const S = 512, c = mk(S, S), g = c.getContext('2d'), R = rng(seed);
      g.fillStyle = '#c9ccd0'; g.fillRect(0, 0, S, S);
      const rects = [];
      (function split(x, y, w, h, d) {
        if (d === 0 || (d < 3 && R() < 0.3) || w < 96 || h < 96) { rects.push([x, y, w, h]); return; }
        if (w >= h) { const k = Math.round((0.3 + R() * 0.4) * w / 32) * 32; split(x, y, k, h, d - 1); split(x + k, y, w - k, h, d - 1); }
        else { const k = Math.round((0.3 + R() * 0.4) * h / 32) * 32; split(x, y, w, k, d - 1); split(x, y + k, w, h - k, d - 1); }
      })(0, 0, S, S, 5);
      for (const [x, y, w, h] of rects) {
        const v = 188 + Math.floor(R() * 40);
        g.fillStyle = `rgb(${v},${v + 2},${v + 5})`; g.fillRect(x, y, w, h);
        const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0.08)');
        g.fillStyle = gr; g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x, y, w, 2); g.fillRect(x, y, 2, h);
        g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x, y + 2, w, 1); g.fillRect(x + 2, y, 1, h);
        if (R() < 0.6) {
          g.fillStyle = 'rgba(40,40,44,0.6)';
          const step = 14 + Math.floor(R() * 8);
          for (let k = x + 8; k < x + w - 4; k += step) { g.fillRect(k, y + 6, 2, 2); g.fillRect(k, y + h - 8, 2, 2); }
        }
        if (R() < 0.18 && w > 60 && h > 40) {   // a hatch
          g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2; g.strokeRect(x + w * 0.25, y + h * 0.3, w * 0.5, h * 0.4);
          g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + w * 0.45, y + h * 0.45, w * 0.1, 3);
        }
      }
      for (let i = 0; i < 40; i++) {   // grime and scuffs
        const x = R() * S, y = R() * S, r = 10 + R() * 60, gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(30,26,22,${0.05 + R() * 0.08})`); gr.addColorStop(1, 'rgba(30,26,22,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1;
      for (let i = 0; i < 60; i++) { const x = R() * S, y = R() * S, a = R() * PI, l = 6 + R() * 30; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      return c;
    }
    /* Running lights: bright dashes on black, for emissive strips that scroll. */
    function paintDash() {
      const c = mk(128, 8), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 8);
      for (let i = 0; i < 4; i++) { const gr = g.createLinearGradient(i * 32, 0, i * 32 + 22, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.8, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0.2)'); g.fillStyle = gr; g.fillRect(i * 32, 1, 22, 6); }
      return c;
    }
    /* Habitat windows: a band of lit and dark windows. */
    function paintWindows(seed) {
      const c = mk(256, 32), g = c.getContext('2d'), R = rng(seed); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 32);
      for (let i = 0; i < 16; i++) { const on = R() < 0.8, w = on ? (R() < 0.25 ? '#9fe8ff' : '#ffd9a0') : '#141820'; g.fillStyle = w; g.fillRect(i * 16 + 3, 8, 10, 16); if (on) { g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(i * 16 + 4, 9, 3, 6); } }
      return c;
    }
    /* Little solar panel cells. */
    function paintSolar() {
      const c = mk(128, 128), g = c.getContext('2d'); g.fillStyle = '#0b1830'; g.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { const gr = g.createLinearGradient(x * 32, y * 16, x * 32 + 30, y * 16 + 14); gr.addColorStop(0, '#1d3d78'); gr.addColorStop(1, '#0c1d42'); g.fillStyle = gr; g.fillRect(x * 32 + 1, y * 16 + 1, 30, 14); }
      g.fillStyle = 'rgba(200,220,255,0.35)'; for (let x = 0; x <= 4; x++) g.fillRect(x * 32, 0, 1, 128);
      return c;
    }
    /* Reflection map: dark space, a soft blue glow below (Earth), nebula wisps and the sun. */
    function makeEnv() {
      const W = 512, H = 256, c = mk(W, H), g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#04060c'); gr.addColorStop(0.42, '#121c2c'); gr.addColorStop(0.5, '#1d2a3c'); gr.addColorStop(0.62, '#0d1420'); gr.addColorStop(1, '#040507');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      const R = rng(5);
      for (let i = 0; i < 14; i++) {
        const x = R() * W, y = H * (0.15 + R() * 0.7), r = 30 + R() * 90, col = R() < 0.5 ? '90,60,140' : '40,110,130', rg = g.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, `rgba(${col},0.22)`); rg.addColorStop(1, `rgba(${col},0)`); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      { const rg = g.createRadialGradient(W * 0.2, H * 0.9, 0, W * 0.2, H * 0.9, 160); rg.addColorStop(0, 'rgba(70,140,230,0.55)'); rg.addColorStop(1, 'rgba(70,140,230,0)'); g.fillStyle = rg; g.fillRect(0, H * 0.4, W, H * 0.6); }
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + R() * 0.7})`; g.fillRect(R() * W, R() * H, 1, 1); }
      const sd = kit.sunDir || new T.Vector3(0.55, 0.45, -0.7).normalize();
      const u = Math.atan2(sd.z, sd.x) / TAU + 0.5, v = Math.asin(Math.max(-1, Math.min(1, sd.y))) / PI + 0.5, sx = u * W, sy = (1 - v) * H;
      for (const dx of [-W, 0, W]) {
        const rg = g.createRadialGradient(sx + dx, sy, 0, sx + dx, sy, 70); rg.addColorStop(0, 'rgba(255,250,235,1)'); rg.addColorStop(0.08, 'rgba(255,240,210,1)'); rg.addColorStop(0.3, 'rgba(255,200,140,0.35)'); rg.addColorStop(1, 'rgba(255,180,120,0)');
        g.fillStyle = rg; g.fillRect(sx + dx - 70, sy - 70, 140, 140);
      }
      const t = new T.CanvasTexture(c); t.mapping = T.EquirectangularReflectionMapping; t.encoding = T.sRGBEncoding;
      if (!kit.renderer || !T.PMREMGenerator) return t;
      const pm = new T.PMREMGenerator(kit.renderer), out = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose();
      return out;
    }

    /* A silvered mirror: bright sky streaks so it reads as reflective even against black space. */
    function paintMirror() {
      const c = mk(256, 128), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 128);
      gr.addColorStop(0, '#9fb6cf'); gr.addColorStop(0.35, '#e9f3ff'); gr.addColorStop(0.5, '#b8cce2'); gr.addColorStop(0.62, '#f4f9ff'); gr.addColorStop(1, '#8aa2bd');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
      g.globalAlpha = 0.35; g.fillStyle = '#ffffff';
      for (const [x, w] of [[40, 10], [70, 4], [150, 18], [190, 5]]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w - 60, 128); g.lineTo(x - 60, 128); g.fill(); }
      return c;
    }
    const env = makeEnv();
    const panelTex = texOf(paintPanel(11), true), dashTex = texOf(paintDash(), false), solarTex = texOf(paintSolar(), true);

    /* ---------- materials ---------- */
    const std = o => new T.MeshStandardMaterial(Object.assign({ envMap: env, envMapIntensity: 1.0 }, o));
    /* Full PBR sets from one painted picture: relief (seams, rivets, hatches) becomes a normal map; bright worn paint
     * is smooth, grime and seams are rough. three.js reads roughness from green and metalness from blue. */
    function pbr(c, o) {
      o = o || {}; const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data, n = mk(w, h), r = mk(w, h), gn = n.getContext('2d'), gr = r.getContext('2d'), N = gn.createImageData(w, h), Q = gr.createImageData(w, h), H = new Float32Array(w * h), k = o.depth || 2.2, r0 = o.smooth === undefined ? 0.26 : o.smooth, r1 = o.rough === undefined ? 0.86 : o.rough;
      for (let i = 0; i < w * h; i++) H[i] = (s[i * 4] * 0.3 + s[i * 4 + 1] * 0.59 + s[i * 4 + 2] * 0.11) / 255;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, l = H[y * w + (x + w - 1) % w], q = H[y * w + (x + 1) % w], u = H[((y + h - 1) % h) * w + x], d = H[((y + 1) % h) * w + x], a = (l - q) * k, b = (d - u) * k, m = 1 / Math.sqrt(a * a + b * b + 1), j = i * 4, e = clamp01((H[i] - 0.45) / 0.45), f = N3(x / w * 9, y / h * 9, 4.2); N.data[j] = 127.5 + 127.5 * a * m; N.data[j + 1] = 127.5 + 127.5 * b * m; N.data[j + 2] = 127.5 + 127.5 * m; Q.data[j] = 255; Q.data[j + 1] = 255 * clamp01(r1 + (r0 - r1) * e + (f - 0.5) * 0.35); Q.data[j + 2] = 255 * clamp01(0.35 + 0.65 * e); N.data[j + 3] = Q.data[j + 3] = 255; }
      gn.putImageData(N, 0, 0); gr.putImageData(Q, 0, 0); const rt = texOf(r, false); return { normalMap: texOf(n, false), normalScale: new T.Vector2(o.k || 0.8, o.k || 0.8), roughnessMap: rt, metalnessMap: o.metal === false ? null : rt };
    }
    const panelPBR = pbr(panelTex.image);
    const mat = {
      light: std(Object.assign({ color: 0xe2e7ee, map: panelTex, metalness: 0.62, roughness: 0.80 }, panelPBR)),
      mid: std(Object.assign({ color: 0x8e9aab, map: panelTex, metalness: 0.75, roughness: 0.78 }, panelPBR)),
      dark: std(Object.assign({ color: 0x343c48, map: panelTex, metalness: 0.70, roughness: 0.92 }, panelPBR)),
      black: std({ color: 0x14181e, metalness: 0.4, roughness: 0.6 }),
      gold: std({ color: 0xe5b452, metalness: 1, roughness: 0.28, envMapIntensity: 1.3 }),
      copper: std({ color: 0xcf7c4c, metalness: 1, roughness: 0.34, envMapIntensity: 1.2 }),
      chrome: std({ color: 0xffffff, map: texOf(paintMirror(), true), emissiveMap: texOf(paintMirror(), true), emissive: 0xffffff, emissiveIntensity: 0.45, metalness: 0.85, roughness: 0.12, envMapIntensity: 2.5 }),
      white: std({ color: 0xf2f5f8, metalness: 0.15, roughness: 0.35, side: T.DoubleSide }),
      solar: std({ color: 0xffffff, map: solarTex, metalness: 0.7, roughness: 0.25, envMapIntensity: 1.5, side: T.DoubleSide }),
      glass: std({ color: 0x0d1c2c, metalness: 0.2, roughness: 0.04, envMapIntensity: 1.8, transparent: true, opacity: 0.6 }),
    };
    const lampCache = new Map();
    const lamp = hex => { if (!lampCache.has(hex)) lampCache.set(hex, new T.MeshBasicMaterial({ color: hex, toneMapped: false })); return lampCache.get(hex); };
    const glowMat = (hex, op) => new T.MeshBasicMaterial({ color: hex, transparent: true, opacity: op === undefined ? 1 : op, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    function sprite(color, size, y, op) { const s = glowSprite(color, size); if (y !== undefined) s.position.y = y; if (op !== undefined) s.material.opacity = op; return s; }

    /* Rock: colour comes from the geometry (vertex colours: albedo, craters, cavities),
     * fine grain from the regolith texture. */
    /* Rock surface: soft mottling, fine grain and the odd small pit. Tiles both ways, and is
     * projected triplanar, so it is gentle on purpose: the shape and the light do the rest. */
    function paintRegolith() {
      const W = 512, c = mk(W, W), g = c.getContext('2d'), img = g.createImageData(W, W), d = img.data;
      const pn = (x, y, P, sd) => {   // value noise that wraps every P cells in x and y
        const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
        const x0 = ((xi % P) + P) % P, y0 = ((yi % P) + P) % P, x1 = (x0 + 1) % P, y1 = (y0 + 1) % P;
        const a = kit.hash(x0, y0, sd), b = kit.hash(x1, y0, sd), cc = kit.hash(x0, y1, sd), dd = kit.hash(x1, y1, sd);
        return a + (b - a) * u + (cc - a) * w + (a - b - cc + dd) * u * w;
      };
      const fb = (x, y, P, o, sd) => { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * pn(x * f, y * f, P * f, sd + i * 13); n += a; a *= 0.5; f *= 2; } return s / n; };
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        const u = x / W, v = y / W;
        const mott = fb(u * 6, v * 6, 6, 4, 3), grain = fb(u * 48, v * 48, 48, 2, 9), sp = kit.hash(x, y, 1);
        let val = 210 + (mott - 0.5) * 66 + (grain - 0.5) * 26 + (sp - 0.5) * 12;
        if (sp > 0.997) val += 18;   // the odd bright mineral fleck
        const k = (y * W + x) * 4;
        d[k] = d[k + 1] = d[k + 2] = Math.max(0, Math.min(255, val)); d[k + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      const R = rng(41);
      for (let i = 0; i < 100; i++) {
        const x = R() * W, y = R() * W, r = 2 + Math.pow(R(), 2.5) * 11;
        for (const dx of [-W, 0, W]) for (const dy of [-W, 0, W]) {
          if (x + dx < -r * 2 || x + dx > W + r * 2 || y + dy < -r * 2 || y + dy > W + r * 2) continue;
          const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          gr.addColorStop(0, 'rgba(0,0,0,0.2)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.08)'); gr.addColorStop(0.88, 'rgba(255,255,255,0.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(x + dx, y + dy, r, 0, TAU); g.fill();
        }
      }
      return c;
    }
    const regC = paintRegolith(), regolith = texOf(regC, true), regolithBump = texOf(regC, false);
    regolith.wrapS = regolith.wrapT = regolithBump.wrapS = regolithBump.wrapT = T.RepeatWrapping;
    /* Triplanar: the rock texture and bumps are projected from three sides in the rock's own
     * space, so there are no seams and no pinched poles however the rock is shaped. */
    function triplanar(m, sc) {
      const S = sc.toFixed(3);
      m.onBeforeCompile = sh => {
        sh.vertexShader = 'varying vec3 vObjP;\nvarying vec3 vObjN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position; vObjN = normal;');
        const TRI = 'varying vec3 vObjP; varying vec3 vObjN;\n' +
          'vec3 triW(){ vec3 w = abs(normalize(vObjN)); w = w * w * w * w; return w / (w.x + w.y + w.z); }\n' +
          'vec4 triTex(sampler2D t, float s){ vec3 w = triW(); vec3 p = vObjP * s; return texture2D(t, p.yz) * w.x + texture2D(t, p.xz + 0.37) * w.y + texture2D(t, p.xy + 0.71) * w.z; }\n';
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\n' + TRI)
          .replace('#include <map_fragment>', '#ifdef USE_MAP\n diffuseColor *= mapTexelToLinear(triTex(map, ' + S + '));\n#endif')
          .replace('#include <bumpmap_pars_fragment>', T.ShaderChunk.bumpmap_pars_fragment.replace(/vec2 dHdxy_fwd\(\) \{[\s\S]*?return vec2\( dBx, dBy \);\s*\}/, 'vec2 dHdxy_fwd() { float th = bumpScale * triTex(bumpMap, ' + S + ').x; return vec2(dFdx(th), dFdy(th)); }'));
      };
      m.customProgramCacheKey = () => 'tri' + S;
      return m;
    }
    const rockMat = triplanar(new T.MeshStandardMaterial({ vertexColors: true, map: regolith, bumpMap: regolithBump, bumpScale: 0.45, roughness: 0.95, metalness: 0.02, envMap: env, envMapIntensity: 0.2 }), 1.1);
    const rockFlat = triplanar(new T.MeshStandardMaterial({ vertexColors: true, map: regolith, bumpMap: regolithBump, bumpScale: 0.45, roughness: 1, metalness: 0 }), 1.1);

    /* Materials with emissive and roughness per vertex (attributes `emis` and `rough`). */
    const VEIN_GLSL = `
      varying vec3 vObjP;
      float vh3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float vn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(vh3(i), vh3(i + vec3(1,0,0)), f.x), mix(vh3(i + vec3(0,1,0)), vh3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(vh3(i + vec3(0,0,1)), vh3(i + vec3(1,0,1)), f.x), mix(vh3(i + vec3(0,1,1)), vh3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      vec3 vh33(vec3 p){ p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
      // Distance to the nearest cell wall of a 3D Voronoi pattern: a network of polygonal cracks.
      float crackEdge(vec3 p){
        vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
          vec3 g = vec3(float(x), float(y), float(z)), r = g + vh33(i + g) - f; float d = dot(r, r);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
        return sqrt(d2) - sqrt(d1);
      }
      float veinAt(vec3 p, float sc, float w){
        vec3 q = p * sc; q += (vec3(vn3(q * 1.7), vn3(q * 1.7 + 4.1), vn3(q * 1.7 + 8.3)) - 0.5) * 0.45;   // wobble the walls
        float main = 1.0 - smoothstep(w * 0.2, w, crackEdge(q));
        float fine = (1.0 - smoothstep(w * 0.1, w * 0.45, crackEdge(q * 2.4 + 5.0))) * smoothstep(0.45, 0.7, vn3(q * 0.9 + 2.0));
        return main + fine * 0.5;
      }`;
    /* Per-vertex emission and roughness. With veins = {sc, w, col}, glowing fractures are drawn per pixel. */
    function vertexFx(m, veins) {
      m.onBeforeCompile = sh => {
        sh.vertexShader = 'attribute vec3 emis;\nattribute float rough;\nvarying vec3 vEmis;\nvarying float vRough;\n' + (veins ? 'varying vec3 vObjP;\n' : '') + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvEmis = emis; vRough = rough;' + (veins ? ' vObjP = position;' : ''));
        let fs = sh.fragmentShader
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vRough;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vEmis * uFxGlow;');
        if (veins) {
          const c = new T.Color(veins.col);
          fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\nfloat vein = veinAt(vObjP, ' + veins.sc.toFixed(2) + ', ' + veins.w.toFixed(3) + ');\ndiffuseColor.rgb *= 1.0 - min(vein, 1.0) * 0.7;')
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(' + [c.r, c.g, c.b].map(v => v.toFixed(3)).join(',') + ') * vein * uFxGlow;');
          fs = VEIN_GLSL + '\n' + fs;
        }
        sh.uniforms.uFxGlow = m.userData.glow;
        sh.fragmentShader = 'varying vec3 vEmis;\nvarying float vRough;\nuniform float uFxGlow;\n' + fs;
      };
      if (veins) m.customProgramCacheKey = () => 'vein' + veins.sc + veins.w + veins.col;
      m.userData.glow = { value: 1 };
      return m;
    }
    const chunkMat = vertexFx(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMap: env, envMapIntensity: 0.6 }));
    const chunkMetal = vertexFx(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0.8, envMap: env, envMapIntensity: 1.2 }));
    const coreMat = vertexFx(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0.55, envMap: env, envMapIntensity: 0.45 }), { sc: 2.2, w: 0.058, col: 0xff6a1a });
    coreMat.userData.glow.value = 2.1;
    const mantleMat = vertexFx(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMap: env, envMapIntensity: 0.4 }), { sc: 2.0, w: 0.1, col: 0xff5a10 });
    mantleMat.userData.glow.value = 2.0;
    const hammerMat = vertexFx(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0.1, envMap: env, envMapIntensity: 0.9 }), { sc: 1.7, w: 0.045, col: 0xff4a10 });
    hammerMat.userData.glow.value = 0.9;

    /* ---------- pieces of Earth and other chunks ---------- */
    const chunkCache = new Map();
    const BANDS = [[0.16, [0.24, 0.17, 0.11]], [0.1, [0.42, 0.31, 0.2]], [0.04, [0.62, 0.52, 0.38]], [-0.03, [0.46, 0.4, 0.34]], [-0.1, [0.66, 0.42, 0.28]], [-0.18, [0.36, 0.33, 0.31]], [-0.28, [0.2, 0.19, 0.2]], [-0.4, [0.15, 0.1, 0.09]]];
    function chunkGeometry(kind, seed) {
      const key = kind + ':' + seed;
      if (chunkCache.has(key)) return chunkCache.get(key);
      const src = rockGeometry(seed, 3), geo = src.clone(), p = geo.attributes.position, n = p.count;
      const col = new Float32Array(n * 3), emis = new Float32Array(n * 3), rough = new Float32Array(n);
      const so = seed * 0.913, R = rng(seed * 7 + 3);
      const wet = 0.32 + R() * 0.22;   // how much of the top is ocean
      for (let i = 0; i < n; i++) {
        let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        let c = [0.4, 0.38, 0.36], e = [0, 0, 0], r = 1;
        if (kind === 'crust') {
          // A slab of crust: a gently domed surface on top, fractured sides, hot rock below.
          if (y > 0.16) y = 0.16 + (y - 0.16) * 0.22 + 0.06 * Math.max(0, 1 - (x * x + z * z));
          p.setY(i, y);
          if (y > 0.15) {
            const ln = N3(x * 2.3 + so, z * 2.3 + 1.7, so * 0.5), dry = N3(x * 3.1 + 4.4, z * 3.1 + so, 2.2), hi = N3(x * 9 + so, z * 9, 7.1);
            if (ln > wet) {
              const k = smooth(wet, wet + 0.06, ln);
              c = dry > 0.58 ? [0.62, 0.5, 0.3] : [lerp(0.2, 0.28, dry), lerp(0.4, 0.36, dry), 0.15];
              if (hi > 0.66) c = [0.46, 0.42, 0.37];
              c = c.map((v, j) => lerp([0.78, 0.72, 0.5][j], v, k));   // pale beach at the coast
              r = 1;
            } else {
              const sh = smooth(wet - 0.12, wet, ln);
              c = [lerp(0.02, 0.06, sh), lerp(0.1, 0.34, sh), lerp(0.3, 0.46, sh)]; r = 0.32;
            }
            const cl = N3(x * 3.6 + 9.1, z * 3.6 + so, 4.4);
            if (cl > 0.7) { const k = smooth(0.7, 0.8, cl) * 0.8; c = c.map(v => lerp(v, 0.95, k)); r = lerp(r, 1, k); }
          } else if (y > -0.42) {
            const w = y + (N3(x * 6 + so, y * 3, z * 6) - 0.5) * 0.05;
            let k = 0; while (k < BANDS.length - 1 && w < BANDS[k + 1][0]) k++;
            const g = 0.85 + 0.3 * N3(x * 14, y * 40 + so, z * 14);
            c = BANDS[k][1].map(v => v * g);
            const vein = Math.max(0, 1 - Math.abs(N3(x * 5 + 2, y * 9, z * 5 + so) - 0.5) * 24) * smooth(-0.05, -0.38, y);
            e = [vein * 1.6, vein * 0.45, vein * 0.05];
          } else {
            const t = smooth(-0.42, -0.7, y), hot = 0.6 + 0.4 * N3(x * 5 + so, y * 5, z * 5);
            c = [lerp(0.15, 0.32, t), lerp(0.1, 0.07, t), 0.05];
            e = [t * hot * 2.4, t * hot * 0.75, t * hot * 0.12];
          }
        } else if (kind === 'mantle') {
          const ridge = 1 - Math.abs(N3(x * 3.4 + so, y * 3.4, z * 3.4) - 0.5) * 2, fine = 1 - Math.abs(N3(x * 9, y * 9 + so, z * 9) - 0.5) * 2;
          const crack = Math.max(smooth(0.9, 0.975, ridge), smooth(0.93, 0.985, fine) * 0.7);
          c = [0.13 + crack * 0.04, 0.075, 0.05]; r = 0.9;
          e = [0.09 + crack * 0.25, 0.018 + crack * 0.06, 0];
        } else if (kind === 'core') {
          // Iron-nickel: dark, faintly banded metal, split by a fine network of glowing fractures.
          const v = 0.15 + (N3(x * 4 + so, y * 4, z * 4) - 0.5) * 0.1 + (N3(x * 2, y * 22 + so, z * 2) - 0.5) * 0.05;
          c = [v * 0.95, v * 0.93, v]; r = 0.72 + 0.2 * N3(x * 9, y * 9 + so, z * 9);
          e = [0.012, 0.003, 0];
        } else if (kind === 'iron') {
          const s = N3(x * 2 + so, y * 14, z * 2), v = 0.3 + (s - 0.5) * 0.16;
          c = [v, v * 0.97, v * 0.95]; r = 0.3 + 0.2 * N3(x * 8, y * 8, z * 8 + so);
        } else if (kind === 'chondrite') {
          const sp = kit.hash(Math.round(x * 40), Math.round(y * 40 + z * 27), seed);
          const v = 0.4 + (N3(x * 4 + so, y * 4, z * 4) - 0.5) * 0.15;
          c = sp > 0.9 ? [0.78, 0.74, 0.66] : sp < 0.06 ? [0.16, 0.15, 0.14] : [v, v * 0.97, v * 0.93];
        } else if (kind === 'earth') {
          const v = 0.66 + (N3(x * 4 + so, y * 4, z * 4) - 0.5) * 0.2;
          c = [v, v * 0.95, v * 0.86];
        }
        col.set(c, i * 3); emis.set(e, i * 3); rough[i] = r;
      }
      if (kind === 'crust') kit.smoothNormals(geo);
      geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.setAttribute('emis', new T.BufferAttribute(emis, 3)); geo.setAttribute('rough', new T.BufferAttribute(rough, 1));
      chunkCache.set(key, geo);
      return geo;
    }
    /* A broken-off piece of the real planet: a true patch of the map on top (raised where the
     * mountains are), torn rock layers round the sides, and hot mantle still glowing underneath. */
    const COASTS = [[12.5, 42.5, 13], [36, 27, 14], [-81, 26, 13], [102, 8, 15], [-4, 54, 12], [23, 38, 11], [128, 35, 13], [-72, 19, 11], [147, -39, 13], [-110, 26, 13], [48, 28, 13], [121, 13, 14], [10, 58, 13], [-6, 37, 12]];
    const crustCache = new Map();
    let crustSide = null;
    function crust(seed) {
      if (crustCache.has(seed)) return crustCache.get(seed);
      const E = SG.EarthMap, R = rng(seed * 17 + 5), so = seed * 1.71, N = 320, pos = [], uv = [], idx = [];
      const [lon, lat, sp] = COASTS[Math.floor(R() * COASTS.length) % COASTS.length], hx = sp / 2 / Math.cos(lat * PI / 180);
      const map = E.paintBox(lon - hx, lat - sp / 2, lon + hx, lat + sp / 2, N, N, { extras: true });
      const rel = map.relief.getContext('2d').getImageData(0, 0, N, N).data, sea = map.rough.getContext('2d').getImageData(0, 0, N, N).data;
      const height = (u, v) => { const k = (clamp(Math.floor((1 - v) * N), 0, N - 1) * N + clamp(Math.floor(u * N), 0, N - 1)) * 4; return sea[k] > 150 ? 0.012 + rel[k] / 255 * 0.11 : 0; };
      // The torn outline: a rough polygon with chipped edges.
      const A = 144, nv = 8 + Math.floor(R() * 4), vs = []; for (let i = 0; i < nv; i++) vs.push([(i + (R() - 0.5) * 0.65) / nv * TAU, 0.86 + R() * 0.24]);
      const edge = a => {
        let i = 0; while (i < nv && vs[i][0] <= a) i++;
        const p = vs[(i + nv - 1) % nv], q = vs[i % nv], px = Math.cos(p[0]) * p[1], pz = Math.sin(p[0]) * p[1], qx = Math.cos(q[0]) * q[1], qz = Math.sin(q[0]) * q[1];
        const dx = Math.cos(a), dz = Math.sin(a), ex = qx - px, ez = qz - pz, t = (px * ez - pz * ex) / (dx * ez - dz * ex);
        return t + (N3(dx * 4 + so, dz * 4, 1.5) - 0.5) * 0.10 + (N3(dx * 13 + so, dz * 13, 4.5) - 0.5) * 0.07;
      };
      const rim = []; for (let j = 0; j <= A; j++) rim.push(edge((j % A) / A * TAU));
      const TR = 44, dome = d => 0.08 + 0.12 * Math.max(0, 1 - d * d * 0.8);   // by true distance, so the sea stays smooth
      for (let i = 0; i <= TR; i++) for (let j = 0; j <= A; j++) {
        const q = i / TR, a = j / A * TAU, x = Math.cos(a) * rim[j] * q, z = Math.sin(a) * rim[j] * q, u = 0.5 + x * 0.44, v = 0.5 - z * 0.44;
        pos.push(x, dome(rim[j] * q) + height(u, v) * smooth(1, 0.9, q) - 0.02 * smooth(0.95, 1, q), z); uv.push(u, v);
      }
      const W = A + 1, tri = (o, rows) => { for (let i = 0; i < rows; i++) for (let j = 0; j < A; j++) { const a = o + i * W + j, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); } };
      tri(0, TR); const topCount = idx.length, base = pos.length / 3, SR = 34;
      for (let i = 0; i <= SR; i++) for (let j = 0; j <= A; j++) {
        const t = i / SR, a = j / A * TAU, dx = Math.cos(a), dz = Math.sin(a);
        // Steep broken cliffs, then ledges stepping in to a ragged keel.
        const step = Math.floor(t * 6 + N3(dx * 2 + so, dz * 2, 8.1) * 2) / 7, shrink = Math.pow(Math.max(0, 1 - Math.pow(t, 2.1)), 0.62);
        const crag = (Math.abs(N3(dx * 5 + so, t * 3.5, dz * 5) - 0.5) * 0.30 + (N3(dx * 15, t * 11 + so, dz * 15) - 0.5) * 0.10 - 0.05 * step) * smooth(0, 0.08, t);
        const r0 = Math.max(0, rim[j] * shrink * (1 - 0.06 * smooth(0, 0.06, t)) - crag * (0.4 + 0.6 * shrink));
        const deep = 0.80 + 0.28 * N3(dx * 1.6 + so, dz * 1.6, 3.3);
        pos.push(dx * r0, dome(rim[j]) - 0.02 - t * deep, dz * r0); uv.push(j / A * 3, 1 - t * 0.97);
      }
      tri(base, SR);
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const nm = geo.attributes.normal, seam = (o, rows) => { for (let i = 0; i <= rows; i++) { const a = o + i * W, b = a + A, x = nm.getX(a) + nm.getX(b), y = nm.getY(a) + nm.getY(b), z = nm.getZ(a) + nm.getZ(b), l = Math.hypot(x, y, z) || 1; nm.setXYZ(a, x / l, y / l, z / l); nm.setXYZ(b, x / l, y / l, z / l); } }; seam(0, TR); seam(base, SR);
      geo.addGroup(0, topCount, 0); geo.addGroup(topCount, idx.length - topCount, 1);
      const tx = (c, srgb) => { const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };
      if (!crustSide) { const S2 = (c, srgb) => { const t = tx(c, srgb); t.wrapS = T.RepeatWrapping; return t; }, st = S2(kit.canv.strata, true); crustSide = new T.MeshStandardMaterial({ map: st, bumpMap: st, bumpScale: 0.05, emissiveMap: S2(kit.canv.strataGlow, true), emissive: 0xffffff, emissiveIntensity: 1.5, roughness: 0.95, envMap: env, envMapIntensity: 0.45 }); }
      const top = new T.MeshStandardMaterial({ map: tx(map, true), roughnessMap: tx(map.rough), bumpMap: tx(map.relief), bumpScale: 0.03, roughness: 1, metalness: 0, envMap: env, envMapIntensity: 0.75 });
      const out = { geo, mats: [top, crustSide] }; crustCache.set(seed, out); return out;
    }
    const puffGeo = new T.SphereGeometry(1, 20, 14);
    const puffMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x8fa6c8, emissiveIntensity: 0.22, transparent: true, opacity: 0.93 });
    /* A chunk you tow or scan. Same interface as before: a Group with userData.mesh. */
    function chunk(kind, r, seed) {
      seed = seed || 3;
      const g = new T.Group();
      let m;
      if (kind === 'rock') { m = new T.Mesh(rockGeometry(seed, 2), rockMat); }
      else if (kind === 'crust' && kit.canv && kit.canv.strata && SG.EarthMap && SG.EarthMap.paintBox) {
        const c = crust(seed), R = rng(seed * 5 + 1); m = new T.Mesh(c.geo, c.mats); r *= 1.12;
        // A few small clouds still hang over it.
        const puffs = new Bucket();
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + R() * 1.2, d = 0.3 + R() * 0.32, s = 0.075 + R() * 0.035; for (let k = 0; k < 5; k++) puffs.add(puffGeo, M([Math.cos(a) * d + (k - 2) * s * 0.85, 0.36 + (k % 2) * s * 0.25, Math.sin(a) * d + (R() - 0.5) * s], [0, 0, 0], [s * (1.15 - Math.abs(k - 2) * 0.25), s * 0.55, s * 0.85])); }
        m.add(puffs.mesh(puffMat));
      }
      else m = new T.Mesh(chunkGeometry(kind, seed), kind === 'core' ? coreMat : kind === 'mantle' ? mantleMat : kind === 'iron' ? chunkMetal : chunkMat);
      m.scale.setScalar(r); g.add(m);
      if (kind === 'mantle' || kind === 'core') { const gl = sprite(0xff7a30, r * 3.4, 0, kind === 'core' ? 0.18 : 0.36); g.add(gl); }
      if (kind === 'crust') { const gl = sprite(0xff6a20, r * 2.6, -r * 0.55, 0.35); g.add(gl); }
      g.userData.mesh = m;
      return g;
    }

    /* ---------- board deck ---------- */
    const DECK_VS = 'varying vec2 vQ; uniform vec2 uOrigin; uniform float uCell; void main(){ vec4 wp = modelMatrix*vec4(position,1.0); vQ = (wp.xz - uOrigin)/uCell + 0.5; gl_Position = projectionMatrix*viewMatrix*wp; }';
    const DECK_FS = `
      uniform vec2 uSize; uniform float uTime, uGlow; uniform vec3 uCol; varying vec2 vQ;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec2 q = vQ, cid = floor(q), f = fract(q) - 0.5, a = abs(f);
        float inside = step(0.0, q.x) * step(q.x, uSize.x) * step(0.0, q.y) * step(q.y, uSize.y);
        float bx = max(a.x, a.y);
        float tile = smoothstep(0.475, 0.455, bx);
        float bevel = smoothstep(0.40, 0.455, bx) * tile;
        float side = dot(normalize(f + 1e-4), vec2(-0.6, -0.8));
        float r = hh(cid);
        vec3 col = mix(vec3(0.028, 0.042, 0.066), vec3(0.042, 0.062, 0.094), r);
        col += hh(floor(q * vec2(80.0, 2.0)) + cid * 3.1) * 0.010;
        col += bevel * (0.035 + 0.05 * side) * vec3(0.55, 0.72, 1.0);
        float inner = smoothstep(0.30, 0.29, bx) * smoothstep(0.24, 0.25, bx);
        col += inner * 0.018;
        col *= mix(0.45, 1.0, tile);
        float groove = 1.0 - tile;
        float line = groove * (0.5 + 0.5 * sin(uTime * 1.3 + (cid.x * 0.9 + cid.y * 0.6)));
        vec2 cn = abs(f) - 0.5; float node = smoothstep(0.075, 0.0, length(cn));
        float pd = fract((q.x + q.y) * 0.07 - uTime * 0.22) - 0.5; float pulse = exp(-pd * pd * 90.0);
        float ring = smoothstep(0.01, 0.0, abs(length(f) - 0.2)) * 0.18 * (0.6 + 0.4 * sin(uTime * 2.0 + r * 6.0));
        float e = min(min(q.x, uSize.x - q.x), min(q.y, uSize.y - q.y));
        float fence = exp(-abs(e) * 14.0) * 0.9 + exp(-abs(e) * 2.5) * 0.05 * (1.0 - inside);
        float glow = (line * 0.07 + node * 0.35 + pulse * groove * 0.45 + ring * 0.5) * inside + fence;
        vec3 o = col * inside + uCol * glow * uGlow;
        gl_FragColor = vec4(o, inside > 0.5 ? 1.0 : clamp(glow * uGlow, 0.0, 1.0));
      }`;
    function deck(cx, cz, w, h, opt) {
      const g = new T.Group(), W = w * C, D = h * C;
      const plate = new T.Mesh(rbox(W + 7, 3, D + 7, 3, 0.8), mat.dark);
      plate.position.set(cx, -2.15, cz); g.add(plate);
      const under = new T.Mesh(rbox(W + 3, 2, D + 3, 2, 0.5), mat.black); under.position.set(cx, -4.2, cz); g.add(under);
      // uOrigin is the centre of cell (0, 0); the shader adds half a cell, so vQ runs 0..w across the board.
      const uni = { uOrigin: { value: new T.Vector2(cx - (w - 1) * C / 2, cz - (h - 1) * C / 2) }, uCell: { value: C }, uSize: { value: new T.Vector2(w, h) }, uTime: { value: 0 }, uGlow: { value: Math.min(1.2, ((opt && opt.gridAlpha) || 0.5) / 0.5) }, uCol: { value: new T.Color(0x5ef0ff) } };
      const top = new T.Mesh(new T.PlaneGeometry(W + 6, D + 6).rotateX(-PI / 2), new T.ShaderMaterial({ uniforms: uni, vertexShader: DECK_VS, fragmentShader: DECK_FS, transparent: true, depthWrite: true, toneMapped: false }));
      top.position.set(cx, -0.6, cz); g.add(top);
      // Rails with running lights around the edge.
      const rails = new Bucket(), lights = new Bucket(), pyl = new Bucket(), pylLamp = new Bucket();
      const hw = W / 2 + 3.4, hd = D / 2 + 3.4;
      [[0, -hd, W + 6, 0], [0, hd, W + 6, 0], [-hw, 0, D + 6, 1], [hw, 0, D + 6, 1]].forEach(([x, z, L, rot]) => {
        rails.add(box(L, 0.9, 0.9), M([cx + x, -0.5, cz + z], [0, rot ? PI / 2 : 0, 0]));
        lights.add(box(L, 0.25, 0.35), M([cx + x, -0.02, cz + z], [0, rot ? PI / 2 : 0, 0]));
      });
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => {
        const x = cx + sx * hw, z = cz + sz * hd;
        pyl.add(rbox(3.2, 1.2, 3.2, 0.8), M([x, -0.4, z]));
        pyl.add(cyl(1.0, 0.6, 4.2, 8), M([x, 2.0, z]));
        pyl.add(cyl(0.9, 0.9, 0.5, 8), M([x, 4.3, z]));
        pylLamp.add(new T.SphereGeometry(0.55, 12, 8), M([x, 4.85, z]));
      });
      g.add(rails.mesh(mat.mid));
      const dash = dashTex.clone(); dash.needsUpdate = true; dash.repeat.set(Math.round((W + D) / 8), 1);
      const lm = new T.MeshBasicMaterial({ color: 0x5ef0ff, map: dash, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
      g.add(lights.mesh(lm)); g.add(pyl.mesh(mat.light)); g.add(pylLamp.mesh(lamp(0x9ff6ff)));
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => { const s = sprite(0x5ef0ff, 9, 4.9, 0.7); s.position.x = cx + sx * hw; s.position.z = cz + sz * hd; g.add(s); });
      g.userData.tick = (dt, t) => { uni.uTime.value = t; dash.offset.x = -t * 0.15; };
      return g;
    }
    /* Board cursor: a ring with four corner brackets. One material, so callers can recolour it. */
    function cursor() {
      const b = new Bucket(), r = C * 0.55;
      b.add(new T.RingGeometry(r - 0.5, r, 48).rotateX(-PI / 2));
      for (let k = 0; k < 4; k++) {
        const a = k * PI / 2 + PI / 4, x = Math.cos(a) * r * 0.86, z = Math.sin(a) * r * 0.86;
        b.add(box(2.4, 0.05, 0.45), M([x, 0, z], [0, -a + PI / 4, 0])); b.add(box(0.45, 0.05, 2.4), M([x, 0, z], [0, -a + PI / 4, 0]));
      }
      return new T.Mesh(merge(b.l), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    }

    /* ---------- board props ---------- */
    const tpl = {};
    const keep = (k, f) => tpl[k] || (tpl[k] = f());
    /* The tile every machine sits on: a bevelled plate with a thin lit inlay. */
    function tileParts(b, inlay, dark) {
      (dark || b).add(rbox(C * 0.88, 0.9, C * 0.88, 1.2), M([0, -0.32, 0]));
      const s = C * 0.36;
      [[0, -s, 1], [0, s, 1], [-s, 0, 0], [s, 0, 0]].forEach(([x, z, h]) => inlay.add(box(h ? s * 2 - 0.6 : 0.22, 0.06, h ? 0.22 : s * 2 - 0.6), M([x, 0.16, z])));
    }
    function group(parts) { const g = new T.Group(); for (const [b, m] of parts) { const x = b.mesh(m); if (x) g.add(x); } return g; }

    function pipeTpl(mask, fixed) {
      return keep('pipe' + mask + (fixed ? 'f' : ''), () => {
        const tile = new Bucket(), inlay = new Bucket(), metal = new Bucket(), dark = new Bucket(), gold = new Bucket();
        tileParts(tile, inlay);
        metal.add(cyl(1.9, 1.9, 1.5, 8), M([0, 0.9, 0], [0, PI / 8, 0])); dark.add(cyl(1.5, 1.5, 0.3, 8), M([0, 1.8, 0], [0, PI / 8, 0]));
        for (let d = 0; d < 4; d++) {
          if (!(mask & (1 << d))) continue;
          const dx = [0, 1, 0, -1][d], dz = [-1, 0, 1, 0][d], rot = [PI / 2, 0, 0];
          const at = k => [dx * k, 0.9, dz * k], yr = dx ? [0, 0, PI / 2] : rot;
          metal.add(cyl(0.72, 0.72, C / 2 - 1.6, 12), M(at(C / 4 + 0.8), yr));
          dark.add(cyl(0.95, 0.95, 0.45, 12), M(at(2.9), yr)); dark.add(cyl(0.95, 0.95, 0.45, 12), M(at(C / 2 - 1.6), yr));
          metal.add(cyl(1.12, 1.12, 0.35, 12), M(at(C / 2 - 0.4), yr));
          dark.add(box(1.6, 0.7, 1.6), M([dx * (C / 2 - 2.4), -0.05, dz * (C / 2 - 2.4)]));
        }
        if (fixed) [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz]) => dark.add(cyl(0.55, 0.55, 0.5, 6), M([sx * C * 0.34, 0.3, sz * C * 0.34])));
        else gold.add(torusY(2.6, 0.22, 6, 40), M([0, 0.25, 0]));
        return group([[tile, fixed ? mat.black : mat.dark], [inlay, lamp(fixed ? 0x1c3440 : 0x2a6f84)], [metal, fixed ? mat.mid : mat.light], [dark, mat.dark], [gold, mat.gold]]);
      });
    }
    function pipeCore(mask) {
      const b = new Bucket();
      b.add(cyl(1.0, 1.0, 0.12, 8), M([0, 1.98, 0], [0, PI / 8, 0]));
      for (let d = 0; d < 4; d++) {
        if (!(mask & (1 << d))) continue;
        const dx = [0, 1, 0, -1][d], dz = [-1, 0, 1, 0][d];
        b.add(box(dx ? C / 2 - 1.8 : 0.42, 0.14, dx ? 0.42 : C / 2 - 1.8), M([dx * (C / 4 + 0.7), 1.62, dz * (C / 4 + 0.7)]));
      }
      return merge(b.l);
    }
    function srcTpl() {
      return keep('src', () => {
        const tile = new Bucket(), inlay = new Bucket(), metal = new Bucket(), dark = new Bucket(), copper = new Bucket(), glass = new Bucket();
        tileParts(tile, inlay);
        metal.add(lathe([[3.4, 0], [3.4, 0.6], [2.9, 1.2], [2.4, 1.4]], 24), M([0, 0, 0]));
        dark.add(cyl(2.4, 2.2, 0.5, 24), M([0, 1.6, 0]));
        for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; metal.add(box(0.5, 6.4, 0.9), M([Math.cos(a) * 1.95, 4.9, Math.sin(a) * 1.95], [0, -a, 0])); }
        [3.0, 4.6, 6.2].forEach(y => copper.add(torusY(1.75, 0.3, 8, 30), M([0, y, 0])));
        glass.add(cyl(1.45, 1.45, 6.2, 20, true), M([0, 4.9, 0]));
        metal.add(lathe([[2.3, 0], [2.3, 0.5], [1.6, 1.1], [0.7, 1.4]], 24), M([0, 8.0, 0]));
        return group([[tile, mat.dark], [inlay, lamp(0x2a6f84)], [metal, mat.light], [dark, mat.dark], [copper, mat.copper], [glass, mat.glass]]);
      });
    }
    function dishTpl() {
      return keep('dish', () => {
        const tile = new Bucket(), inlay = new Bucket(), metal = new Bucket(), dark = new Bucket();
        tileParts(tile, inlay);
        dark.add(cyl(1.9, 2.3, 0.9, 16), M([0, 0.45, 0]));
        metal.add(cyl(0.7, 0.9, 3.4, 12), M([0, 2.4, 0]));
        dark.add(box(3.2, 0.5, 1.0), M([0, 4.2, 0]));
        metal.add(box(0.4, 1.8, 0.8), M([-1.4, 4.9, 0])); metal.add(box(0.4, 1.8, 0.8), M([1.4, 4.9, 0]));
        return group([[tile, mat.dark], [inlay, lamp(0x2a6f84)], [metal, mat.light], [dark, mat.dark]]);
      });
    }
    function dishHead() {
      // The dish itself (its material glows when powered), feed struts and the horn.
      const pts = []; for (let i = 0; i <= 10; i++) { const r = i / 10 * 3.9; pts.push([r, r * r * 0.085]); }
      const dishGeo = lathe(pts, 32);
      const b = new Bucket();
      for (let k = 0; k < 3; k++) { const a = k * TAU / 3; b.add(rod([Math.cos(a) * 3.6, 1.1, Math.sin(a) * 3.6], [0, 3.2, 0], 0.08)); }
      b.add(cyl(0.35, 0.2, 0.9, 10), M([0, 3.4, 0]));
      b.add(cyl(0.55, 0.55, 0.5, 12), M([0, -0.1, 0]));
      return { dishGeo, rest: merge(b.l) };
    }
    function buoyTpl() {
      return keep('buoy', () => {
        const metal = new Bucket(), dark = new Bucket(), band = new Bucket(), glass = new Bucket(), solar = new Bucket();
        dark.add(cyl(3.4, 3.4, 0.8, 6), M([0, -0.2, 0])); metal.add(cyl(3.0, 2.6, 0.7, 6), M([0, 0.55, 0]));
        metal.add(lathe([[2.4, 0], [2.0, 3.0], [1.4, 6.0], [1.5, 6.4], [1.5, 7.2], [1.1, 7.6]], 6), M([0, 0.8, 0]));
        dark.add(cyl(1.7, 1.7, 0.6, 6), M([0, 4.6, 0]));
        band.add(cyl(1.75, 1.75, 0.25, 6, true), M([0, 4.6, 0]));
        glass.add(new T.SphereGeometry(1.0, 16, 10, 0, TAU, 0, PI / 2), M([0, 8.4, 0]));
        dark.add(rod([0.6, 8.4, 0], [0.6, 11.2, 0], 0.07)); dark.add(rod([-0.6, 8.4, 0.3], [-0.6, 10.2, 0.3], 0.06));
        for (const s of [1, -1]) { solar.add(box(0.12, 2.6, 1.5), M([s * 2.0, 2.6, 0], [0, 0, s * 0.35])); dark.add(box(0.7, 0.18, 0.18), M([s * 1.55, 2.6, 0])); }
        return group([[metal, mat.light], [dark, mat.dark], [band, lamp(0xffb35e)], [glass, lamp(0xffc477)], [solar, mat.solar]]);
      });
    }
    function socketTpl() {
      return keep('socket', () => {
        const dark = new Bucket(), metal = new Bucket(), lampB = new Bucket();
        dark.add(cyl(C * 0.45, C * 0.47, 0.7, 40), M([0, -0.3, 0]));
        metal.add(torusY(C * 0.43, 0.35, 8, 48), M([0, 0.12, 0]));
        dark.add(cyl(C * 0.33, C * 0.33, 0.2, 40), M([0, 0.02, 0]));
        for (let k = 0; k < 4; k++) {
          const a = k * PI / 2 + PI / 4, x = Math.cos(a) * C * 0.4, z = Math.sin(a) * C * 0.4;
          metal.add(rbox(1.6, 1.4, 2.4, 0.4), M([x, 0.8, z], [0, -a, 0]));
          dark.add(box(0.5, 0.9, 1.6), M([Math.cos(a) * C * 0.33, 1.1, Math.sin(a) * C * 0.33], [0, -a, 0]));
          lampB.add(new T.SphereGeometry(0.28, 8, 6), M([x, 1.6, z]));
        }
        for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; lampB.add(box(0.5, 0.08, 0.2), M([Math.cos(a) * C * 0.37, 0.14, Math.sin(a) * C * 0.37], [0, -a, 0])); }
        return group([[dark, mat.dark], [metal, mat.light], [lampB, lamp(0x9ff6ff)]]);
      });
    }
    function emitterTpl() {
      return keep('emitter', () => {
        const metal = new Bucket(), dark = new Bucket(), gold = new Bucket();
        dark.add(cyl(3.2, 3.4, 0.9, 20), M([0, 0, 0]));
        metal.add(lathe([[2.8, 0], [2.6, 0.9], [2.0, 1.4]], 20), M([0, 0.45, 0]));
        metal.add(cyl(0.9, 1.2, 1.6, 12), M([0, 2.4, 0]));
        dark.add(rbox(3.4, 2.6, 3.4, 0.6), M([0, 3.8, 0]));
        for (let i = -2; i <= 2; i++) dark.add(box(0.15, 2.2, 3.8), M([i * 0.55, 3.8, 0]));
        gold.add(torusY(1.55, 0.22, 8, 32), M([0, 5.15, 0]));
        metal.add(cyl(1.6, 1.4, 0.4, 24), M([0, 5.1, 0]));
        return group([[metal, mat.light], [dark, mat.dark], [gold, mat.gold]]);
      });
    }
    function mirrorTpl(fixed) {
      return keep('mirror' + (fixed ? 'f' : ''), () => {
        const metal = new Bucket(), dark = new Bucket(), ring = new Bucket(), face = new Bucket();
        dark.add(cyl(2.1, 2.4, 0.7, 20), M([0, 0, 0]));
        (fixed ? dark : ring).add(torusY(2.15, 0.22, 8, 36), M([0, 0.4, 0]));
        metal.add(cyl(1.4, 1.6, 0.6, 16), M([0, 0.65, 0]));
        const W = C * 0.98, Hh = 5.2;
        metal.add(box(0.7, Hh + 1.2, 0.9), M([-W / 2, 3.1, 0])); metal.add(box(0.7, Hh + 1.2, 0.9), M([W / 2, 3.1, 0]));
        dark.add(box(W + 0.7, 0.45, 0.95), M([0, 0.55 + 0.25, 0])); dark.add(box(W + 0.7, 0.45, 0.95), M([0, 5.75, 0]));
        dark.add(box(W - 0.5, Hh - 0.6, 0.3), M([0, 3.25, 0]));
        face.add(box(W - 0.6, Hh - 0.7, 0.12), M([0, 3.25, 0.21])); face.add(box(W - 0.6, Hh - 0.7, 0.12), M([0, 3.25, -0.21]));
        return group([[metal, fixed ? mat.mid : mat.light], [dark, mat.dark], [ring, mat.gold], [face, fixed ? mat.mid : mat.chrome]]);
      });
    }
    function habTpl() {
      return keep('window', () => {
        const metal = new Bucket(), dark = new Bucket(), solar = new Bucket(), gold = new Bucket();
        metal.add(cyl(3.6, 3.6, 7.4, 24), M([0, 3.9, 0], [0, 0, PI / 2]));
        for (const s of [1, -1]) {
          metal.add(new T.SphereGeometry(3.6, 24, 12, 0, TAU, 0, PI / 2).scale(1, 0.45, 1), M([s * 3.7, 3.9, 0], [0, 0, -s * PI / 2]));
          dark.add(cyl(3.75, 3.75, 0.45, 24), M([s * 2.8, 3.9, 0], [0, 0, PI / 2]));
          dark.add(box(1.0, 1.8, 4.4), M([s * 2.4, 0.7, 0]));
          dark.add(cyl(0.6, 0.6, 1.0, 12), M([s * 5.6, 3.9, 0], [0, 0, PI / 2]));
        }
        dark.add(box(6.5, 0.5, 5.0), M([0, -0.1, 0]));
        dark.add(rod([0, 7.4, 0], [0, 9.6, 0], 0.1));
        for (const s of [1, -1]) { solar.add(box(5.2, 0.1, 2.6), M([0, 7.65, s * 2.3], [s * 0.2, 0, 0])); dark.add(box(0.2, 0.3, 1.4), M([0, 7.45, s * 0.9])); }
        gold.add(new T.SphereGeometry(0.7, 12, 8), M([0, 3.9, -3.7]));
        return group([[metal, mat.light], [dark, mat.dark], [solar, mat.solar], [gold, mat.gold]]);
      });
    }
    /* Ice: a cracked crystal block with a piece of Earth frozen inside. */
    function iceBlock() {
      const geo = new T.IcosahedronGeometry(1, 2), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (N3(x * 2.3 + 1, y * 2.3, z * 2.3) - 0.5) * 0.35;
        const sx = Math.sign(x) * Math.pow(Math.abs(x), 0.6), sy = Math.sign(y) * Math.pow(Math.abs(y), 0.6), sz = Math.sign(z) * Math.pow(Math.abs(z), 0.6);
        p.setXYZ(i, sx * k * C * 0.36, (sy * k * 0.5 + 0.5) * C * 0.62, sz * k * C * 0.36);
      }
      geo.computeVertexNormals();
      return geo;
    }

    function ent(e) {
      let g;
      switch (e.kind) {
        case 'pipe': {
          g = new T.Group(); g.add(pipeTpl(e.mask, e.fixed).clone());
          const m = new T.MeshStandardMaterial({ color: 0x5a6878, emissive: 0x000000, metalness: 0.2, roughness: 0.4 });
          g.add(new T.Mesh(pipeCore(e.mask), m));
          const gl = sprite(0x5ef0ff, 7, 2.2, 0); g.add(gl);
          const ph = Math.random() * 6;
          let on = false;
          g.userData.sync = x => { on = !!x.on; m.color.setHex(on ? 0x9ff3ff : (x.fixed ? 0x3e4a58 : 0x5a6878)); m.emissive.setHex(on ? 0x1fb8e0 : 0x000000); };
          g.userData.tick = (dt, t) => { m.emissiveIntensity = on ? 1.3 + 0.5 * Math.sin(t * 5 + ph) : 1; gl.material.opacity = on ? 0.55 + 0.2 * Math.sin(t * 5 + ph) : 0; };
          break;
        }
        case 'src': {
          g = new T.Group(); g.add(srcTpl().clone());
          const core = new T.Mesh(cyl(0.85, 0.85, 6.0, 16), lamp(0x8ff4ff)); core.position.y = 4.9; g.add(core);
          const top = sprite(0x5ef0ff, 18, 9.6, 0.9); g.add(top);
          const mid = sprite(0x5ef0ff, 12, 4.9, 0.5); g.add(mid);
          g.userData.tick = (dt, t) => { const k = 0.8 + 0.2 * Math.sin(t * 3.2); top.material.opacity = 0.75 * k + 0.15; mid.material.opacity = 0.45 * k; core.scale.set(0.9 + 0.15 * k, 1, 0.9 + 0.15 * k); };
          break;
        }
        case 'dish': {
          g = new T.Group(); g.add(dishTpl().clone());
          const h = dishHead(), dm = new T.MeshStandardMaterial({ color: 0xeef2f6, map: panelTex, metalness: 0.35, roughness: 0.35, envMap: env, side: T.DoubleSide, emissive: 0x000000 });
          const head = new T.Group(); head.position.y = 5.4; head.rotation.x = -0.55; g.add(head);
          const d = new T.Mesh(h.dishGeo, dm); head.add(d); head.add(new T.Mesh(h.rest, mat.mid));
          const tipL = new T.Mesh(new T.SphereGeometry(0.32, 10, 8), new T.MeshBasicMaterial({ color: 0x40505e, toneMapped: false })); tipL.position.y = 3.9; head.add(tipL);
          const s = sprite(0x7dffb2, 13, 7, 0); g.add(s);
          let on = false;
          g.userData.dish = d; g.userData.glow = s;
          g.userData.sync = x => { on = !!x.on; dm.emissive.setHex(on ? 0x2a8a5a : 0x000000); tipL.material.color.setHex(on ? 0x9dffc8 : 0x40505e); };
          g.userData.tick = (dt, t) => { s.material.opacity = on ? 0.75 + 0.2 * Math.sin(t * 4) : 0; head.rotation.y = on ? head.rotation.y : Math.sin(t * 0.4) * 0.25; };
          break;
        }
        case 'buoy': {
          g = new T.Group(); g.add(buoyTpl().clone());
          const s = sprite(0xffb35e, 13, 8.8, 0.8); g.add(s);
          const ph = Math.random() * 6;
          g.userData.tick = (dt, t) => { s.material.opacity = 0.45 + 0.4 * Math.max(0, Math.sin(t * 2.4 + ph)); };
          break;
        }
        case 'socket': {
          g = new T.Group(); g.add(socketTpl().clone());
          const r1 = kit.flatRing(C * 0.3, 0x5ef0ff, 1.0), r2 = kit.flatRing(C * 0.18, 0x5ef0ff, 0.5); r1.position.y = r2.position.y = 0.2; g.add(r1); g.add(r2);
          const gl = sprite(0x5ef0ff, C * 1.1, 0.6, 0.35); g.add(gl);
          g.userData.rings = [r1, r2]; g.userData.glow = gl;
          let filled = false;
          g.userData.sync = x => { filled = !!x.filled; const c = filled ? 0x7dffb2 : 0x5ef0ff; r1.material.color.setHex(c); r2.material.color.setHex(c); gl.material.color.setHex(c); };
          g.userData.tick = (dt, t) => { r2.rotation.z += dt * (filled ? 0.2 : 1.2); const k = 1 + (filled ? 0 : 0.06 * Math.sin(t * 3)); r1.scale.set(k, k, 1); gl.material.opacity = filled ? 0.75 : 0.3 + 0.1 * Math.sin(t * 3); };
          break;
        }
        case 'rock': {
          g = new T.Group();
          const m = new T.Mesh(rockGeometry(e.seed || 7, 2), rockMat); m.scale.setScalar(C * 0.42); m.position.y = 1.5; m.rotation.set((e.seed || 7) * 1.3, (e.seed || 7) * 0.7, 0); g.add(m);
          const R = rng((e.seed || 7) * 3 + 1);
          for (let i = 0; i < 3; i++) { const p = new T.Mesh(rockGeometry(90 + i, 0), rockFlat), a = R() * TAU, d = C * (0.3 + R() * 0.12); p.scale.setScalar(0.5 + R() * 0.7); p.position.set(Math.cos(a) * d, -0.1, Math.sin(a) * d); g.add(p); }
          break;
        }
        case 'chunk': { g = chunk('crust', C * 0.45, e.seed || 21); g.position.y = 3; break; }
        case 'emitter': {
          g = new T.Group(); g.add(emitterTpl().clone());
          const core = new T.Mesh(new T.SphereGeometry(1.25, 20, 14), lamp(0xfff0b0)); core.position.y = 5.3; g.add(core);
          const s1 = sprite(0xffd166, 22, 5.4, 0.9), s2 = sprite(0xffffff, 6, 5.4, 0.9); g.add(s1); g.add(s2);
          g.userData.tick = (dt, t) => { s1.material.opacity = 0.75 + 0.15 * Math.sin(t * 6); };
          break;
        }
        case 'mirror': {
          g = new T.Group(); const m = mirrorTpl(!!e.fixed).clone(); g.add(m); g.userData.m = m;
          if (!e.fixed) { const s = sprite(0xffd166, 5, 0.5, 0.35); g.add(s); }
          break;
        }
        case 'ice': {
          g = new T.Group();
          const f = chunk('crust', C * 0.22, 5); f.position.y = 2.8; f.userData.mesh.rotation.set(0.3, 0.8, 0.2); g.add(f);
          const b = new T.Group(), geo = keep('iceGeo', iceBlock);
          b.add(new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.5, roughness: 0.08, metalness: 0.1, envMap: env, envMapIntensity: 1.8, emissive: 0x0b2c3e, depthWrite: false })));
          const shell = new T.Mesh(geo, kit.fresnel(0xbff2ff, 2.2, 0.9)); b.add(shell);
          b.add(sprite(0x9fe9ff, C * 0.9, C * 0.32, 0.25));
          g.add(b); g.userData.box = b;
          break;
        }
        case 'window': {
          g = new T.Group(); g.add(habTpl().clone());
          const wt = texOf(paintWindows(7), false); wt.repeat.set(2, 1);
          const band = new T.Mesh(cyl(3.64, 3.64, 4.6, 24, true), new T.MeshBasicMaterial({ map: wt, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); band.rotation.z = PI / 2; band.position.y = 3.9; g.add(band);
          const warn = sprite(0xff6b5a, 20, 4, 0); g.add(warn); g.userData.warn = warn;
          const nav = sprite(0xff4040, 3, 9.7, 0.8); g.add(nav);
          g.userData.tick = (dt, t) => { nav.material.opacity = (t % 1.6) < 0.12 ? 1 : 0.15; };
          break;
        }
        case 'cell': {
          g = new T.Group();
          const land = e.t === 'g' || e.t === 'G', pre = e.t === 'G' || e.t === 'W';
          if (pre) {
            const m = new T.Mesh(rbox(C * 0.96, 2, C * 0.96, 1.0, 0.3), land ? landMat() : waterMat()); g.add(m);
            if (land) g.add(trees(e.x * 3 + e.z));
          } else {
            const m = new T.Mesh(rbox(C * 0.92, 0.3, C * 0.92, 1.0, 0.1), new T.MeshBasicMaterial({ color: land ? 0x3f8f45 : 0x2a62a8, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false }));
            m.position.y = -0.4; g.add(m);
            const r = kit.flatRing(C * 0.3, land ? 0x7dffb2 : 0x6fb6ff, 0.3); r.position.y = -0.2; r.material.opacity = 0.4; g.add(r);
          }
          break;
        }
        case 'piece': g = new T.Group(); g.userData.sig = ''; break;
        default: return null;
      }
      return g;
    }
    let landM = null, waterM = null;
    function landMat() {
      if (landM) return landM;
      const c = mk(128, 128), g2 = c.getContext('2d'), img = g2.createImageData(128, 128), d = img.data;
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const n = kit.fbm(x / 128 * 6, y / 128 * 6, 6, 4, 13), k = (y * 128 + x) * 4; d[k] = 40 + n * 60; d[k + 1] = 95 + n * 70; d[k + 2] = 38 + n * 30; d[k + 3] = 255; }
      g2.putImageData(img, 0, 0);
      return (landM = new T.MeshStandardMaterial({ map: texOf(c, true), roughness: 0.9, metalness: 0, envMap: env, envMapIntensity: 0.4 }));
    }
    function waterMat() {
      return waterM || (waterM = new T.MeshStandardMaterial({ color: 0x1f5fae, roughness: 0.12, metalness: 0.1, envMap: env, envMapIntensity: 1.4, emissive: 0x061a33 }));
    }
    function trees(seed) {
      const b = new Bucket(), t = new Bucket(), R = rng(Math.abs(Math.round(seed)) + 3);
      for (let i = 0; i < 5; i++) { const x = (R() - 0.5) * C * 0.6, z = (R() - 0.5) * C * 0.6, h = 1.6 + R() * 1.6; b.add(new T.ConeGeometry(0.8 + R() * 0.4, h, 7), M([x, 1 + h / 2 + 0.4, z])); t.add(cyl(0.18, 0.18, 0.6, 5), M([x, 1.3, z])); }
      return group([[b, new T.MeshStandardMaterial({ color: 0x2a6a2c, roughness: 0.9, flatShading: true })], [t, mat.dark]]);
    }
    /* Pieces of the jigsaw puzzle: land and water cells. */
    function pieceCells(g, e) {
      while (g.children.length) g.remove(g.children[0]);
      e.cells.forEach((c, i) => {
        const land = c.t === 'g';
        const m = new T.Mesh(rbox(C * 0.94, 2.4, C * 0.94, 1.0, 0.35), land ? landMat() : waterMat());
        m.position.set(c.x * C, 0, c.y * C); g.add(m);
        if (land) { const tr = trees(c.x * 7 + c.y * 3 + i); tr.position.set(c.x * C, 0.2, c.y * C); g.add(tr); }
      });
      if (e.sel) { const out = sprite(0xffffff, C * 2.4, 0, 0.25); g.add(out); }
    }

    /* Light beams: a white-hot core inside a coloured glow. */
    function beam() {
      const g = new T.Group();
      const core = new T.Mesh(new T.BoxGeometry(1, 0.35, 0.35), glowMat(0xffffff, 0.95)); g.add(core);
      const halo = new T.Mesh(new T.BoxGeometry(1, 1.3, 1.3), glowMat(0xffd166, 0.55)); g.add(halo);
      g.material = halo.material;   // callers recolour the beam through .material.color
      return g;
    }

    /* ---------- flying-puzzle hardware ---------- */
    const SWIRL_FS = `uniform float uTime; uniform vec3 uCol; varying vec2 vUv;
      void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
        float rings = 0.5 + 0.5 * sin(r * 26.0 - uTime * 4.0); float sw = 0.5 + 0.5 * sin(a * 3.0 + r * 9.0 - uTime * 1.6);
        float k = smoothstep(1.0, 0.2, r) * (0.12 + 0.35 * rings * sw) + smoothstep(0.25, 0.0, r) * 0.5;
        gl_FragColor = vec4(uCol * k, k); }`;
    const UV_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
    /* The Loom catcher: four emitter towers on a spinning rail around a swirling field. */
    function catcher(r, color) {
      color = color || 0x5ef0ff;
      const g = new T.Group();
      const ring = kit.flatRing(r, color, 1.6); g.add(ring);
      const uni = { uTime: { value: 0 }, uCol: { value: new T.Color(color) } };
      const disc = new T.Mesh(new T.CircleGeometry(r, 64).rotateX(-PI / 2), new T.ShaderMaterial({ uniforms: uni, vertexShader: UV_VS, fragmentShader: SWIRL_FS, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
      disc.position.y = 0.05; g.add(disc);
      const spin = new T.Group(); g.add(spin);
      const metal = new Bucket(), dark = new Bucket(), lampB = new Bucket(), gold = new Bucket();
      dark.add(torusY(r + 2, 0.45, 8, 96), M([0, -0.6, 0]));
      for (let i = 0; i < 4; i++) {
        const a = i * PI / 2, x = Math.cos(a) * (r + 2), z = Math.sin(a) * (r + 2);
        dark.add(rbox(3.4, 1.2, 3.4, 0.8), M([x, -0.6, z], [0, -a, 0]));
        metal.add(lathe([[1.3, 0], [1.0, 2.5], [0.7, 5.0], [0.9, 5.4]], 10), M([x, 0, z]));
        gold.add(torusY(0.95, 0.16, 6, 20), M([x, 2.6, z]));
        dark.add(new T.SphereGeometry(1.05, 14, 10), M([x, 6.0, z]));
        lampB.add(new T.SphereGeometry(0.55, 12, 8), M([x - Math.cos(a) * 0.75, 6.0, z - Math.sin(a) * 0.75]));
        for (let k = 0; k < 6; k++) { const b = a + (k + 0.5) / 6 * PI / 2; lampB.add(box(0.6, 0.18, 0.3), M([Math.cos(b) * (r + 2), -0.05, Math.sin(b) * (r + 2)], [0, -b, 0])); }
      }
      spin.add(metal.mesh(mat.light)); spin.add(dark.mesh(mat.dark)); spin.add(gold.mesh(mat.gold)); spin.add(lampB.mesh(lamp(new T.Color(color).lerp(new T.Color(0xffffff), 0.4).getHex())));
      for (let i = 0; i < 4; i++) { const a = i * PI / 2, s = sprite(color, 7, 6.0, 0.8); s.position.x = Math.cos(a) * (r + 1.3); s.position.z = Math.sin(a) * (r + 1.3); spin.add(s); }
      g.userData.spin = spin; g.userData.ring = ring;
      g.userData.tick = (dt, t) => { uni.uTime.value = t; };
      return g;
    }
    /* A beacon pad: a hexagonal plate with a lit ring (returned separately so callers can dim it). */
    function pad(color) {
      const g = new T.Group();
      const plate = new T.Mesh(cyl(7.6, 8.0, 0.8, 6), mat.dark); plate.position.y = -0.7; g.add(plate);
      const rim = new T.Mesh(torusY(7.2, 0.25, 6, 6), mat.mid); rim.rotation.y = PI / 6; rim.position.y = -0.25; g.add(rim);
      const ring = kit.flatRing(7, color, 1); ring.position.y = 0.2; g.add(ring);
      for (let k = 0; k < 6; k++) { const a = k * PI / 3 + PI / 6, l = new T.Mesh(new T.SphereGeometry(0.35, 8, 6), lamp(color)); l.position.set(Math.cos(a) * 7.4, -0.1, Math.sin(a) * 7.4); g.add(l); }
      return { g, ring };
    }
    /* A gravity beacon: a glowing core inside two spinning gimbal rings. */
    function gravBeacon(color) {
      const b = new T.Group();
      const core = new T.Mesh(new T.SphereGeometry(2.4, 24, 16), lamp(color)); b.add(core);
      const shell = new T.Mesh(new T.SphereGeometry(2.9, 24, 16), kit.fresnel(color, 1.6, 1.2)); b.add(shell);
      const g1 = new T.Mesh(new T.TorusGeometry(4.2, 0.28, 8, 48), mat.gold), g2 = new T.Mesh(new T.TorusGeometry(3.6, 0.24, 8, 48), mat.light);
      b.add(g1); b.add(g2);
      b.add(sprite(color, 26));
      const wave = kit.flatRing(14, color, 0.6); b.add(wave); b.userData.wave = wave;
      b.userData.tick = (dt) => { g1.rotation.x += dt * 1.1; g1.rotation.y += dt * 0.6; g2.rotation.y -= dt * 1.4; g2.rotation.z += dt * 0.5; };
      return b;
    }
    /* The tether station at the middle of a sling. */
    function slingHub() {
      const g = new T.Group(), metal = new Bucket(), dark = new Bucket(), gold = new Bucket();
      dark.add(cyl(5.2, 5.6, 1.2, 8), M([0, -2.0, 0]));
      metal.add(lathe([[4.2, 0], [3.4, 2.0], [2.6, 7.5], [3.0, 8.5], [2.2, 9.6]], 24), M([0, -1.4, 0]));
      for (let k = 0; k < 6; k++) { const a = k * PI / 3; dark.add(box(0.5, 7.5, 1.2), M([Math.cos(a) * 3.2, 2.0, Math.sin(a) * 3.2], [0, -a, 0.08])); }
      gold.add(torusY(3.1, 0.35, 8, 36), M([0, 5.8, 0]));
      g.add(metal.mesh(mat.light)); g.add(dark.mesh(mat.dark)); g.add(gold.mesh(mat.gold));
      const head = new T.Group(); head.position.y = 8.4; g.add(head);
      head.add(new T.Mesh(rbox(5.6, 1.4, 2.4, 0.6), mat.mid));
      for (const s of [1, -1]) { const l = new T.Mesh(new T.SphereGeometry(0.5, 10, 8), lamp(0xffd166)); l.position.set(s * 2.9, 0, 0); head.add(l); }
      g.userData.head = head;
      return g;
    }
    /* The mass driver that fires a piece in the beacon puzzle: twin rails threaded through coils. */
    function launcher(len) {
      const g = new T.Group(), metal = new Bucket(), dark = new Bucket(), copper = new Bucket(), lampB = new Bucket();
      for (const s of [1, -1]) metal.add(box(len, 0.6, 0.7), M([0, 0.3, s * 1.5]));
      for (let i = 0; i < 6; i++) { const x = -len / 2 + 2 + i * (len - 4) / 5; copper.add(new T.TorusGeometry(2.4, 0.45, 8, 24), M([x, 0.6, 0], [0, PI / 2, 0])); lampB.add(box(0.3, 0.3, 0.3), M([x, 3.2, 0])); }
      for (let i = 0; i < 3; i++) { const x = -len / 2 + 3 + i * (len - 6) / 2; dark.add(box(1.6, 2.2, 5.6), M([x, -1.4, 0])); }
      dark.add(rbox(4, 3, 6.4, 0.8), M([-len / 2 - 1.5, 0, 0]));
      g.add(metal.mesh(mat.light)); g.add(dark.mesh(mat.dark)); g.add(copper.mesh(mat.copper)); g.add(lampB.mesh(lamp(0xc59bff)));
      return g;
    }

    return { env, mat, rockMat, rockFlat, hammerMat, chunk, deck, cursor, ent, pieceCells, beam, catcher, pad, gravBeacon, slingHub, launcher, panelTex, pbr, panelPBR, lamp, merge, Bucket, M, rbox, lathe, cyl, torusY };
  }

  SG.Props = { make };
})();
