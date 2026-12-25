/* PIECES OF HOME — rules and solvers for the two puzzles played on a whole globe. No graphics.
 * The same code runs in the game (play-lights.js, play-wind.js) and in tools/verify.js.
 *
 * LIGHTS (City Lights): draw one unbroken line that uses every cable exactly once.
 *   stage: { cities: { id: [lon, lat, name] }, wires: [[a, b], [a, b, 1]] }  (1 = one way, a to b)
 *   state: { path: [city, ...], used: [wire index, ...] }
 * WIND (The Long Wind): every storm spins one way or the other, and the winds between them carry a
 * stream of dust or rain. Flip storms until each stream reaches the land that needs it.
 *   stage: { storms: [[lon, lat, spin]], streams: [{ from: [lon, lat], to: [lon, lat], r }], walls: [[lon, lat, r]] }
 *   state: [spin, ...]  (1 = anticlockwise seen from above, -1 = clockwise)
 * Directions are unit vectors in the globe's own space, matching the painted map (see dir). */
(function (root, factory) {
  const R = factory();
  if (typeof module === 'object' && module.exports) module.exports = R;
  else { root.SG = root.SG || {}; root.SG.GlobeRules = R; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const RAD = Math.PI / 180;
  const dir = (lon, lat) => { const a = lon * RAD, b = lat * RAD, c = Math.cos(b); return [-c * Math.cos(a), Math.sin(b), c * Math.sin(a)]; };
  const lonLat = p => [Math.atan2(p[2], -p[0]) / RAD, Math.asin(Math.max(-1, Math.min(1, p[1]))) / RAD];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  /* ---------- lights ---------- */
  const L = {};
  L.start = () => ({ path: [], used: [] });
  L.at = st => st.path[st.path.length - 1];
  /* Cables that can be drawn next: [{ wire, to }]. */
  L.moves = function (s, st) {
    const at = L.at(st); if (!at) return [];
    const out = []; s.wires.forEach((w, i) => { if (st.used.includes(i)) return; if (w[0] === at) out.push({ wire: i, to: w[1] }); else if (w[1] === at && !w[2]) out.push({ wire: i, to: w[0] }); });
    return out;
  };
  L.draw = (st, m) => ({ path: st.path.concat([m.to]), used: st.used.concat([m.wire]) });
  L.won = (s, st) => st.used.length === s.wires.length;
  /* The rest of the line from here, or null if it can't be finished: [{ wire, to }, ...]. */
  L.solve = function (s, st) {
    const bad = new Set(), N = s.wires.length;
    const go = q => {
      if (q.used.length === N) return [];
      const key = L.at(q) + ':' + q.used.slice().sort((a, b) => a - b).join(','); if (bad.has(key)) return null;
      for (const m of L.moves(s, q)) { const r = go(L.draw(q, m)); if (r) return [m].concat(r); }
      bad.add(key); return null;
    };
    return go(st);
  };
  L.starts = s => Object.keys(s.cities).filter(c => L.solve(s, { path: [c], used: [] }));
  /* What to do next: { start }, { back: n } or { wire, to }. */
  L.hint = function (s, st) {
    if (!st.path.length) return { start: L.starts(s)[0] };
    for (let n = 0; n <= st.used.length; n++) {
      const q = { path: st.path.slice(0, st.path.length - n), used: st.used.slice(0, st.used.length - n) }, r = L.solve(s, q);
      if (r) return n ? { back: n } : r[0];
    }
    return { start: L.starts(s)[0], restart: true };
  };

  /* ---------- wind ---------- */
  const W = {};
  /* The trade winds blow west and toward the equator; past 30 degrees the westerlies blow east and away from it. */
  W.base = lat => -Math.cos(3 * lat * RAD) * 0.26;
  W.CORE = 0.08; W.PUSH = 0.17; W.REACH = 0.7;
  W.north = lat => (Math.abs(lat) > 60 ? 0 : -Math.sin(6 * lat * RAD) * 0.07);
  /* storms: [{ n: unit vector, s: spin (may be fractional while it turns round), k: strength }]. Radians a second. */
  W.vel = function (p, storms, out) {
    const lat = Math.asin(Math.max(-1, Math.min(1, p[1]))) / RAD, u = W.base(lat), w = W.north(lat), h = Math.hypot(p[0], p[2]) || 1e-6;
    // East on this globe is the way longitude grows.
    let x = p[2] / h * u - p[1] * p[0] / h * w, y = h * w, z = -p[0] / h * u - p[1] * p[2] / h * w;
    for (let i = 0; i < storms.length; i++) {
      const q = storms[i], n = q.n, dx = p[0] - n[0], dy = p[1] - n[1], dz = p[2] - n[2], d2 = dx * dx + dy * dy + dz * dz, r = Math.sqrt(d2); if (r > W.REACH) continue;
      const e = 1 - r / W.REACH, f = q.s * (q.k || 1) * W.PUSH / (d2 + W.CORE * W.CORE) * r * e * e / Math.max(r, 0.02);
      x += (n[1] * p[2] - n[2] * p[1]) * f; y += (n[2] * p[0] - n[0] * p[2]) * f; z += (n[0] * p[1] - n[1] * p[0]) * f;
    }
    out = out || []; out[0] = x; out[1] = y; out[2] = z; return out;
  };
  W.prep = (s, spins) => s.storms.map((q, i) => ({ n: dir(q[0], q[1]), s: spins ? spins[i] : q[2], k: q[3] || 1 }));
  W.start = s => s.storms.map(q => q[2]);
  /* Follow a stream from its source: { pts, hit, end: 'goal' | 'wall' | 'lost' }. */
  W.trace = function (s, spins, k, storms) {
    storms = storms || W.prep(s, spins);
    const m = s.streams[k], goal = dir(m.to[0], m.to[1]), gr = Math.cos(m.r * RAD), walls = (s.walls || []).map(w => ({ n: dir(w[0], w[1]), c: Math.cos(w[2] * RAD) }));
    let p = dir(m.from[0], m.from[1]); const pts = [p], v = [], q = [], h = 1 / 40, a = p;
    for (let i = 0; i < 40 * (s.life || 14); i++) {
      W.vel(p, storms, v); q[0] = p[0] + v[0] * h / 2; q[1] = p[1] + v[1] * h / 2; q[2] = p[2] + v[2] * h / 2; W.vel(q, storms, v);
      p = norm([p[0] + v[0] * h, p[1] + v[1] * h, p[2] + v[2] * h]); if (i % 2) pts.push(p);
      if (dot(p, goal) > gr) return { pts, hit: true, end: 'goal', t: i * h };
      for (const w of walls) if (dot(p, w.n) > w.c) return { pts, hit: false, end: 'wall', t: i * h };
    }
    return { pts, hit: false, end: 'lost', t: s.life || 14 };
  };
  W.won = (s, spins) => s.streams.every((_, k) => W.trace(s, spins, k).hit);
  /* Every setting of the storms that wins. */
  W.wins = function (s) {
    const n = s.storms.length, out = [];
    for (let m = 0; m < (1 << n); m++) { const v = []; for (let i = 0; i < n; i++) v.push(m >> i & 1 ? 1 : -1); if (W.won(s, v)) out.push(v); }
    return out;
  };
  const flips = (a, b) => a.reduce((n, v, i) => n + (v !== b[i] ? 1 : 0), 0);
  W.left = (s, spins, wins) => Math.min(...(wins || W.wins(s)).map(w => flips(w, spins)));
  /* The storm to flip next, on the shortest way to a win: { storm, left } or null. */
  W.hint = function (s, spins, wins) {
    wins = wins || W.wins(s); const best = wins.slice().sort((a, b) => flips(a, spins) - flips(b, spins))[0]; if (!best) return null;
    const i = best.findIndex((v, k) => v !== spins[k]); return i < 0 ? null : { storm: i, left: flips(best, spins) };
  };
  return { dir, lonLat, dot, cross, norm, RAD, L, W };
});
