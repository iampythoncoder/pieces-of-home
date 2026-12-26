/* PIECES OF HOME — real coastlines as 3D shapes, for the two action puzzles.
 *   SG.Landform.points(name, turn, flip)  the outline, [[x, y]], centred, longest reach 1
 *   SG.Landform.slab(kit, name, r)        a slab of crust: the painted map on top, layered rock down the sides
 *   SG.Landform.ring(T, pts, w)           a flat glowing band along the outline (uv.y runs across it)
 *   SG.Landform.svg(name, turn)           the same outline as an SVG path in a -1..1 box, for the HUD */
(function () {
  'use strict';
  const SG = window.SG, E = SG.EarthMap, RAD = Math.PI / 180, raw = {};
  const outline = name => {
    if (raw[name]) return raw[name]; const p = E.coast(name, 3), la = p.map(q => q[1]), lo = p.map(q => q[0]), cy = (Math.min(...la) + Math.max(...la)) / 2, k = Math.cos(Math.max(-60, Math.min(60, cy)) * RAD), x0 = (Math.min(...lo) + Math.max(...lo)) / 2;
    const q = p.map(v => [(v[0] - x0) * k, v[1] - cy]), m = Math.max(...q.map(v => Math.hypot(v[0], v[1]))); return (raw[name] = { pts: q.map(v => [v[0] / m, v[1] / m]), lon: x0, lat: cy, k, m });
  };
  const L = SG.Landform = {
    points(name, turn, flip) { const a = (turn || 0) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); return outline(name).pts.map(([x, y]) => { if (flip) x = -x; return [x * c - y * s, x * s + y * c]; }); },
    svg: (name, turn) => 'M' + L.points(name, turn).map(p => p[0].toFixed(3) + ' ' + (-p[1]).toFixed(3)).join('L') + 'Z',
    shape(T, pts) { const s = new T.Shape(); pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); return s; },
    ring(T, pts, w) {
      const n = pts.length, pos = [], uv = [], ix = [];
      for (let i = 0; i <= n; i++) { const a = pts[(i + n - 1) % n], b = pts[i % n], c = pts[(i + 1) % n]; let dx = c[0] - a[0], dy = c[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; pos.push(b[0] - dy * w, b[1] + dx * w, 0, b[0] + dy * w, b[1] - dx * w, 0); uv.push(i / n, 0, i / n, 1); if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
    },
    slab(kit, name, r, own) {
      const T = kit.T, o = outline(name), keep = x => { own && own.push(x); return x; }, geo = keep(new T.ExtrudeGeometry(L.shape(T, o.pts), { depth: 0.30, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.03, bevelSegments: 2, curveSegments: 1 })), p = geo.attributes.position, uv = geo.attributes.uv, side = geo.groups[1], pad = 1.06;
      for (let i = 0; i < p.count; i++) { const s = side && i >= side.start && i < side.start + side.count; if (s) uv.setXY(i, Math.atan2(p.getY(i), p.getX(i)) * 1.6, (p.getZ(i) + 0.05) / 0.4); else uv.setXY(i, 0.5 + p.getX(i) / pad / 2, 0.5 + p.getY(i) / pad / 2); }
      const h = o.m * pad, map = E.paintBox(o.lon - h / o.k, o.lat - h, o.lon + h / o.k, o.lat + h, 512, 512), t = keep(new T.CanvasTexture(map)); t.encoding = T.sRGBEncoding; t.anisotropy = 8; const st = keep(new T.CanvasTexture(kit.canv.strata)), sg = keep(new T.CanvasTexture(kit.canv.strataGlow)); st.encoding = sg.encoding = T.sRGBEncoding; st.wrapS = sg.wrapS = T.RepeatWrapping;
      const top = keep(new T.MeshStandardMaterial({ map: t, color: 0xa9ab98, bumpMap: t, bumpScale: 0.06, roughness: 0.82, metalness: 0, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.05 })), wall = keep(new T.MeshStandardMaterial({ map: st, bumpMap: st, bumpScale: 0.05, emissiveMap: sg, emissive: 0xffffff, emissiveIntensity: 1.4, roughness: 0.95 }));
      const m = new T.Mesh(geo, [top, wall]); m.scale.setScalar(r); return m;
    },
  };
})();
