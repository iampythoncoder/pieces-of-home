/* PIECES OF HOME — the rules of Break It Out. No drawing here: tools/verify.js plays it too.
 * Everything floats, so nothing falls: a rock stays put until something hits it. Fuel tanks go off when they are
 * hit or when a blast reaches them; a blast throws loose rocks and tears the crust off the trapped piece.
 * Iron walls stop rocks and blasts. A stage is won when no crust is left.
 *   data: gun [x, y], piece [x, y, r], tanks [[x, y]], rocks [[x, y, r]], walls [[x1, y1, x2, y2]], moons [[x, y, r, pull]]
 *   Z.start(stage), Z.fire(s, angle), Z.step(s) (one tick, 1/120 s), Z.path(stage state, angle), Z.hint(s) */
(function (root, factory) {
  const Z = factory();
  if (typeof module === 'object' && module.exports) module.exports = Z;
  else { root.SG = root.SG || {}; root.SG.Smash = Z; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const Z = {}, H = Z.H = 1 / 120, BALL = Z.BALL = 2.4, SPEED = 78, TANK = Z.TANK = 2.5, BLAST = Z.BLAST = 17, WALL = Z.WALL = 1.6, EDGE = [66, 42];
  const near = (w, x, y) => { const dx = w[2] - w[0], dy = w[3] - w[1], t = Math.max(0, Math.min(1, ((x - w[0]) * dx + (y - w[1]) * dy) / (dx * dx + dy * dy || 1))); return [w[0] + dx * t, w[1] + dy * t]; };
  /* Is the straight line from a to b clear of iron and moons? */
  Z.clear = (d, ax, ay, bx, by) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.8); for (let i = 1; i < n; i++) { const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n; for (const w of d.walls || []) { const p = near(w, x, y); if (Math.hypot(p[0] - x, p[1] - y) < WALL * 0.8) return false; } for (const m of d.moons || []) if (Math.hypot(m[0] - x, m[1] - y) < m[2]) return false; } return true; };

  Z.start = function (d) {
    const b = [], add = (k, x, y, r, m) => b.push({ k, x, y, r, m, vx: 0, vy: 0, on: true, awake: false, fuse: -1, id: b.length });
    (d.tanks || []).forEach(t => add('tank', t[0], t[1], TANK, 1.2)); (d.rocks || []).forEach(t => add('rock', t[0], t[1], t[2], t[2] * t[2] * 0.22));
    const P = d.piece, n = d.crust || Math.round(2 * Math.PI * (P[2] + 3) / 5.6); for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI + 0.3; add('crust', P[0] + Math.cos(a) * (P[2] + 3), P[1] + Math.sin(a) * (P[2] + 3), 2.7 + 0.35 * Math.sin(i * 2.4), 1.8); }
    return { d, b, ball: null, t: 0, shots: 0, booms: 0, ev: [], since: 9 };
  };
  Z.left = s => s.b.filter(q => q.on && q.k === 'crust' && !q.awake).length;
  Z.won = s => Z.left(s) === 0;
  Z.fire = function (s, a) { if (!Z.ready(s)) return false; const g = s.d.gun; s.ball = { k: 'ball', x: g[0], y: g[1], r: BALL, m: 3.2, vx: Math.cos(a) * SPEED, vy: Math.sin(a) * SPEED, on: true, awake: true, fuse: -1, age: 0 }; s.shots++; s.since = 0; s.ev.push({ k: 'fire' }); return true; };
  /* You can throw again once the last rock has gone and nothing is about to blow. */
  Z.ready = s => !s.ball && !s.b.some(q => q.on && q.fuse >= 0) && s.since > 0.35;
  const pull = (d, q) => { for (const m of d.moons || []) { const dx = m[0] - q.x, dy = m[1] - q.y, r2 = Math.max(m[2] * m[2], dx * dx + dy * dy), r = Math.sqrt(r2), a = m[3] / r2; q.vx += dx / r * a * H; q.vy += dy / r * a * H; } };
  function light(q, wait) { if (q.fuse < 0) q.fuse = wait; }
  function boom(s, t) {
    t.on = false; s.booms++; s.ev.push({ k: 'boom', x: t.x, y: t.y, n: s.booms });
    for (const q of s.ball ? s.b.concat(s.ball) : s.b) {
      if (!q.on) continue; const dx = q.x - t.x, dy = q.y - t.y, d = Math.hypot(dx, dy) || 0.01, e = d - q.r; if (e > BLAST || !Z.clear(s.d, t.x, t.y, q.x, q.y)) continue;
      if (q.k === 'tank') { light(q, 0.07 + d * 0.0065); continue; }
      const v = (16 + 46 * (1 - Math.max(0, e) / BLAST)) / Math.sqrt(q.m); if (q.k === 'crust' && !q.awake) s.ev.push({ k: 'crack', x: q.x, y: q.y }); q.awake = true; q.vx += dx / d * v; q.vy += dy / d * v;
    }
  }
  function meet(s, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, r = a.r + b.r, d2 = dx * dx + dy * dy; if (d2 >= r * r) return; const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d, v = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (v > 7) for (const q of [a, b]) if (q.k === 'tank') light(q, 0.02);
    if (v > 9) for (const q of [a, b]) if (q.k === 'crust' && !q.awake) { q.awake = true; s.ev.push({ k: 'crack', x: q.x, y: q.y }); }
    const fix = q => (q.k === 'crust' && !q.awake ? 0 : 1 / q.m), ia = fix(a), ib = fix(b), k = ia + ib; if (!k) return; const o = (r - d) / k; a.x -= nx * o * ia; a.y -= ny * o * ia; b.x += nx * o * ib; b.y += ny * o * ib;
    if (v > 0) { const j = 1.6 * v / k; a.vx -= nx * j * ia; a.vy -= ny * j * ia; b.vx += nx * j * ib; b.vy += ny * j * ib; if (ia) a.awake = true; if (ib) b.awake = true; if (v > 6) s.ev.push({ k: 'hit', x: a.x + nx * a.r, y: a.y + ny * a.r, v }); }
  }
  /* Bounce off something that never moves. */
  function wallHit(s, q, x, y, r) { const dx = q.x - x, dy = q.y - y, d = Math.hypot(dx, dy) || 0.01; if (d >= r + q.r) return; const nx = dx / d, ny = dy / d, v = q.vx * nx + q.vy * ny; q.x = x + nx * (r + q.r); q.y = y + ny * (r + q.r); if (v < 0) { q.vx -= 1.6 * v * nx; q.vy -= 1.6 * v * ny; if (v < -7) { if (q.k === 'tank') light(q, 0.02); s.ev.push({ k: 'clang', x: x + nx * r, y: y + ny * r, v: -v }); } } }
  Z.step = function (s) {
    s.t += H; s.since += H; const d = s.d, all = s.ball ? s.b.concat(s.ball) : s.b;
    for (const q of s.b) if (q.on && q.fuse >= 0) { q.fuse -= H; if (q.fuse < 0) boom(s, q); }
    for (const q of all) {
      if (!q.on || !q.awake) continue; pull(d, q); if (q.k !== 'ball') { const f = 1 - 0.30 * H; q.vx *= f; q.vy *= f; } q.x += q.vx * H; q.y += q.vy * H;
      for (const w of d.walls || []) { const p = near(w, q.x, q.y); wallHit(s, q, p[0], p[1], WALL); } for (const m of d.moons || []) wallHit(s, q, m[0], m[1], m[2]); wallHit(s, q, d.piece[0], d.piece[1], d.piece[2]);
      if (Math.abs(q.x) > EDGE[0] || Math.abs(q.y) > EDGE[1]) q.on = false;
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (a.on && b.on && (a.awake || b.awake)) meet(s, a, b); }
    if (s.ball) { s.ball.age += H; if (!s.ball.on || s.ball.age > 3.2 || (s.ball.age > 0.6 && Math.hypot(s.ball.vx, s.ball.vy) < 14)) s.ball = null; }
  };
  /* Where a throw would go, up to the first thing it hits. */
  Z.path = function (s, a) {
    const d = s.d, q = { x: d.gun[0], y: d.gun[1], vx: Math.cos(a) * SPEED, vy: Math.sin(a) * SPEED }, out = [[q.x, q.y]]; let hit = null;
    for (let i = 0; i < 360 && !hit; i++) {
      pull(d, q); q.x += q.vx * H; q.y += q.vy * H; if (i % 3 === 0) out.push([q.x, q.y]); if (Math.abs(q.x) > EDGE[0] || Math.abs(q.y) > EDGE[1]) break;
      for (const w of d.walls || []) { const p = near(w, q.x, q.y); if (Math.hypot(p[0] - q.x, p[1] - q.y) < WALL + BALL) hit = 'wall'; } for (const m of d.moons || []) if (Math.hypot(m[0] - q.x, m[1] - q.y) < m[2] + BALL) hit = 'moon'; if (Math.hypot(d.piece[0] - q.x, d.piece[1] - q.y) < d.piece[2] + BALL) hit = 'piece';
      for (const b of s.b) if (b.on && Math.hypot(b.x - q.x, b.y - q.y) < b.r + BALL) hit = b.k;
    }
    out.push([q.x, q.y]); return { pts: out, hit };
  };
  Z.copy = s => ({ d: s.d, b: s.b.map(q => Object.assign({}, q)), ball: s.ball && Object.assign({}, s.ball), t: s.t, shots: s.shots, booms: s.booms, ev: [], since: s.since });
  /* Throw once at an angle and let it all play out. */
  Z.play = function (s, a) { const q = Z.copy(s); q.since = 9; Z.fire(q, a); for (let i = 0; i < 120 * 9; i++) { Z.step(q); if (i % 30 === 0 && Z.won(q)) break; if (i > 240 && !q.ball && !q.b.some(x => x.on && (x.fuse >= 0 || (x.awake && Math.hypot(x.vx, x.vy) > 6)))) break; } q.ev.length = 0; return q; };
  /* The best throw from here: { a, left }: an angle in the middle of the widest run of the best ones. */
  Z.hint = function (s, step) {
    const n = step || 180, r = []; let best = 1e9; for (let i = 0; i < n; i++) { const a = -1.35 + 2.7 * i / (n - 1), p = Z.path(s, a); const left = !p.hit || p.hit === 'wall' || p.hit === 'moon' ? 1e6 : Z.left(Z.play(s, a)); r.push([a, left]); best = Math.min(best, left); }
    let g = null, at = 0; for (let i = 0; i <= n; i++) if (i === n || r[i][1] !== best) { if (i > at && (!g || i - at > g[1] - g[0])) g = [at, i]; at = i + 1; } if (!g) return null; return { a: r[(g[0] + g[1] - 1) >> 1][0], left: best };
  };
  return Z;
});
