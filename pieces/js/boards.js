/* PIECES OF HOME — rules for the grid puzzles, with solvers.
 * No graphics here: the same code runs in the game and in tools/verify.js,
 * which uses the solvers to prove every puzzle can be beaten.
 *
 *   slide   zero-g sliding: things keep moving until something stops them,
 *           and a moving thing that hits a chunk passes its momentum on
 *   relay   rotate satellite links until every dish gets the signal
 *   mirror  flip mirrors to steer sunlight onto the ice
 *   fit     fit continent pieces into the gap, coastline matching
 *
 * Grids are arrays of strings; cell (x, y) is column x, row y. */
(function (root, factory) {
  const B = factory();
  if (typeof module === 'object' && module.exports) module.exports = B;
  else { root.SG = root.SG || {}; root.SG.Boards = B; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const B = {};
  // Directions: 0 up (north), 1 right (east), 2 down (south), 3 left (west).
  B.DX = [0, 1, 0, -1]; B.DY = [-1, 0, 1, 0];
  B.DIR_NAMES = ['up', 'right', 'down', 'left'];

  /* ======================= SLIDE =======================
   * #  buoy (blocks)      .  open space       S  your tug
   * o  Earth chunk        x  Loom clamp (socket): a chunk sliding over a
   *                          free clamp locks into it, and the clamp then
   *                          blocks like a buoy.
   * Moving: the tug slides until something stops it. If that something is
   * a chunk, the chunk takes the momentum and slides on (Newton's cradle).
   * With a tractor (puzzle.magnet, or Tractor rank 2), you can also PULL the
   * first chunk in a straight line toward you. */
  B.slideParse = function (def) {
    const g = def.grid, h = g.length, w = g[0].length;
    const P = { w, h, wall: new Uint8Array(w * h), sock: new Int16Array(w * h).fill(-1), sockets: [], ship: -1, chunks: [] };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = g[y][x] || '#', i = y * w + x;
      if (c === '#') P.wall[i] = 1;
      else if (c === 'S') P.ship = i;
      else if (c === 'o') P.chunks.push(i);
      else if (c === 'x') { P.sock[i] = P.sockets.length; P.sockets.push(i); }
    }
    return P;
  };
  B.slideStart = P => ({ ship: P.ship, chunks: P.chunks.slice(), locked: 0 });
  const sockLocked = (st, s) => (st.locked >> s) & 1;
  function blockerAt(P, st, i) {
    // What is in cell i? 'wall', 'ship', a chunk index, or null.
    if (P.wall[i]) return 'wall';
    const s = P.sock[i];
    if (s >= 0 && sockLocked(st, s)) return 'wall';
    if (st.ship === i) return 'ship';
    const k = st.chunks.indexOf(i);
    return k >= 0 ? k : null;
  }
  function next(P, i, d) {
    const x = i % P.w + B.DX[d], y = Math.floor(i / P.w) + B.DY[d];
    if (x < 0 || y < 0 || x >= P.w || y >= P.h) return -1;
    return y * P.w + x;
  }
  /* Slide one object (who = 'ship' or chunk index) in direction d.
   * Returns the list of animation steps. Mutates st. */
  function push(P, st, who, d, anim) {
    let pos = who === 'ship' ? st.ship : st.chunks[who];
    const from = pos;
    let hit = null, locked = -1;
    for (;;) {
      const n = next(P, pos, d);
      if (n < 0) { hit = 'edge'; break; }
      const b = blockerAt(P, st, n);
      if (b !== null) { hit = b; break; }
      pos = n;
      if (who !== 'ship') { const s = P.sock[pos]; if (s >= 0 && !sockLocked(st, s)) { locked = s; break; } }
    }
    if (who === 'ship') st.ship = pos; else st.chunks[who] = pos;
    if (pos !== from || locked >= 0) anim.push({ who, from, to: pos, lock: locked });
    if (locked >= 0) { st.locked |= 1 << locked; st.chunks[who] = -1; }
    // Momentum passes to a chunk we ran into.
    if (typeof hit === 'number' && locked < 0) push(P, st, hit, d, anim);
    return anim;
  }
  B.slideCopy = st => ({ ship: st.ship, chunks: st.chunks.slice(), locked: st.locked });
  /* A move. Returns {st, anim, ok}. ok = something moved. */
  B.slideMove = function (P, st0, d, pull) {
    const st = B.slideCopy(st0), anim = [];
    if (!pull) {
      push(P, st, 'ship', d, anim);
    } else {
      // Find the first thing in line; if it's a chunk, reel it in.
      let i = st.ship, k = null;
      for (;;) {
        i = next(P, i, d); if (i < 0) break;
        const b = blockerAt(P, st, i);
        if (b === null) continue;
        if (typeof b === 'number') k = b;
        break;
      }
      if (k !== null) push(P, st, k, (d + 2) % 4, anim);
    }
    st.chunks = st.chunks.filter(c => c >= 0);
    return { st, anim, ok: anim.length > 0 };
  };
  B.slideWon = (P, st) => st.locked === (1 << P.sockets.length) - 1;
  B.slideKey = st => st.ship + ':' + st.chunks.slice().sort((a, b) => a - b).join(',') + ':' + st.locked;
  /* Breadth-first search: the fewest moves to win. */
  B.slideSolve = function (P, canPull, limit) {
    const s0 = B.slideStart(P), seen = new Map([[B.slideKey(s0), null]]);
    let frontier = [s0], depth = 0;
    limit = limit || 400000;
    while (frontier.length && seen.size < limit) {
      const nxt = [];
      for (const st of frontier) {
        if (B.slideWon(P, st)) return { moves: depth, path: trace(seen, st), states: seen.size };
        for (let d = 0; d < 4; d++) for (const pull of canPull ? [false, true] : [false]) {
          const r = B.slideMove(P, st, d, pull);
          if (!r.ok) continue;
          const k = B.slideKey(r.st);
          if (seen.has(k)) continue;
          seen.set(k, { prev: B.slideKey(st), d, pull });
          nxt.push(r.st);
        }
      }
      frontier = nxt; depth++;
    }
    return null;
  };
  function trace(seen, st) {
    const out = []; let k = B.slideKey(st);
    while (seen.get(k)) { const e = seen.get(k); out.unshift((e.pull ? 'pull ' : '') + B.DIR_NAMES[e.d]); k = e.prev; }
    return out;
  }

  /* ======================= RELAY =======================
   * Each link tile has arms (bits N=1, E=2, S=4, W=8). Click to turn it 90°.
   *   |  straight   L  corner   T  three-way   +  cross
   *   i l t         the same, but bolted down (can't turn)
   *   A  the Ark's transmitter (sends on all sides)
   *   R  a dish that needs the signal      #  rock      .  empty */
  const BASE = { '|': 5, 'L': 3, 'T': 7, '+': 15, 'i': 5, 'l': 3, 't': 7 };
  const rotMask = (m, r) => { r = ((r % 4) + 4) % 4; return ((m << r) | (m >> (4 - r))) & 15; };
  B.rotMask = rotMask;
  B.relayParse = function (def) {
    const g = def.grid, h = g.length, w = g[0].length;
    const P = { w, h, cells: [], src: [], dishes: [], turn: [] };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = g[y][x], i = y * w + x;
      const r = def.rot ? +(def.rot[y][x] || 0) : 0;
      const cell = { c, base: BASE[c] || 0, r0: r, turn: c in BASE && c === c.toUpperCase() && c !== '+' };
      if (c === 'A') P.src.push(i); if (c === 'R') P.dishes.push(i);
      if (cell.turn) P.turn.push(i);
      P.cells.push(cell);
    }
    return P;
  };
  B.relayStart = P => P.cells.map(c => c.r0);
  B.relayMask = (P, rot, i) => { const c = P.cells[i]; if (c.c === 'A' || c.c === 'R') return 15; return rotMask(c.base, rot[i]); };
  /* Which cells carry the signal? */
  B.relayPowered = function (P, rot) {
    const on = new Uint8Array(P.w * P.h), q = P.src.slice();
    q.forEach(i => (on[i] = 1));
    while (q.length) {
      const a = q.shift();
      if (P.cells[a].c === 'R') continue;
      const ma = B.relayMask(P, rot, a);
      for (let d = 0; d < 4; d++) {
        if (!(ma & (1 << d))) continue;
        const x = a % P.w + B.DX[d], y = Math.floor(a / P.w) + B.DY[d];
        if (x < 0 || y < 0 || x >= P.w || y >= P.h) continue;
        const b = y * P.w + x;
        if (on[b] || !P.cells[b].base && P.cells[b].c !== 'R') continue;
        const mb = B.relayMask(P, rot, b);
        if (mb & (1 << ((d + 2) % 4))) { on[b] = 1; q.push(b); }
      }
    }
    return on;
  };
  B.relayWon = (P, rot) => { const on = B.relayPowered(P, rot); return P.dishes.every(i => on[i]); };
  /* Fewest clicks to win (each click = a quarter turn clockwise). */
  B.relaySolve = function (P, maxClicks) {
    const tiles = P.turn, rot = B.relayStart(P);
    const per = tiles.map(i => P.cells[i].c === '|' ? 1 : 3);   // a straight only has two different looks
    maxClicks = maxClicks || 14;
    for (let D = 0; D <= maxClicks; D++) {
      const clicks = new Array(tiles.length).fill(0);
      let found = null;
      (function rec(k, left) {
        if (found) return;
        if (k === tiles.length) { if (left === 0 && B.relayWon(P, rot)) found = clicks.slice(); return; }
        for (let c = 0; c <= Math.min(per[k], left); c++) {
          clicks[k] = c; rot[tiles[k]] = P.cells[tiles[k]].r0 + c;
          rec(k + 1, left - c);
          if (found) return;
        }
        rot[tiles[k]] = P.cells[tiles[k]].r0; clicks[k] = 0;
      })(0, D);
      if (found) return { clicks: D, plan: found.map((c, k) => [tiles[k], c]).filter(p => p[1]) };
    }
    return null;
  };

  /* ======================= MIRROR =======================
   *  E  sun collector (beam leaves in the direction from def.emit)
   *  / \  mirrors you can flip      F B  fixed mirrors (/ and \)
   *  I  ice to melt (must be hit)  *  crew window (must NOT be hit)
   *  #  rock (stops the beam)      .  open space */
  const REFLECT = { '/': [1, 0, 3, 2], '\\': [3, 2, 1, 0] };   // new dir for incoming dir 0..3
  B.mirrorParse = function (def) {
    const g = def.grid, h = g.length, w = g[0].length;
    const P = { w, h, g: g.map(r => r.split('')), emit: [], mirrors: [], ice: [], windows: [] };
    let e = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = g[y][x], i = y * w + x;
      if (c === 'E') P.emit.push({ i, d: 'URDL'.indexOf((def.emit || 'R')[e++] || 'R') });
      else if (c === '/' || c === '\\') P.mirrors.push(i);
      else if (c === 'I') P.ice.push(i);
      else if (c === '*') P.windows.push(i);
    }
    return P;
  };
  B.mirrorStart = P => P.mirrors.map(i => P.g[Math.floor(i / P.w)][i % P.w] === '/' ? 0 : 1);   // 0 '/', 1 '\'
  /* Trace every beam. Returns {paths: [[cells...]], hit: Set, bad: Set}. */
  B.mirrorTrace = function (P, st) {
    const kind = new Map(P.mirrors.map((i, k) => [i, st[k] ? '\\' : '/']));
    const hit = new Set(), bad = new Set(), paths = [];
    for (const em of P.emit) {
      let i = em.i, d = em.d;
      const path = [i], seen = new Set();
      for (let n = 0; n < 400; n++) {
        const x = i % P.w + B.DX[d], y = Math.floor(i / P.w) + B.DY[d];
        if (x < 0 || y < 0 || x >= P.w || y >= P.h) { path.push(-1 - d); break; }
        i = y * P.w + x; path.push(i);
        const key = i * 4 + d; if (seen.has(key)) break; seen.add(key);
        let c = P.g[y][x];
        if (kind.has(i)) c = kind.get(i); else if (c === 'F') c = '/'; else if (c === 'B') c = '\\';
        if (c === '#' || c === 'E') break;
        if (c === 'I') { hit.add(i); break; }
        if (c === '*') { bad.add(i); break; }
        if (c === '/' || c === '\\') d = REFLECT[c][d];
      }
      paths.push(path);
    }
    return { paths, hit, bad };
  };
  B.mirrorWon = (P, st) => { const t = B.mirrorTrace(P, st); return t.bad.size === 0 && P.ice.every(i => t.hit.has(i)); };
  B.mirrorSolve = function (P) {
    const n = P.mirrors.length, s0 = B.mirrorStart(P);
    let best = null;
    for (let m = 0; m < (1 << n); m++) {
      const st = s0.map((v, k) => ((m >> k) & 1) ? 1 - v : v);
      if (!B.mirrorWon(P, st)) continue;
      let c = 0; for (let k = 0; k < n; k++) c += (m >> k) & 1;
      if (!best || c < best.clicks) best = { clicks: c, st };
    }
    return best;
  };

  /* ======================= FIT =======================
   * The gap: g land, w ocean, . not part of the gap, G W already in place.
   * Pieces: small grids of g / w / . — turn them (no flipping) and place them
   * so every gap cell is covered by matching land or ocean. */
  B.fitPiece = function (rows) {
    const cells = [];
    rows.forEach((r, y) => r.split('').forEach((c, x) => { if (c !== '.') cells.push({ x, y, t: c }); }));
    return cells;
  };
  B.fitRotate = function (cells, r) {
    let out = cells.map(c => ({ x: c.x, y: c.y, t: c.t }));
    for (let k = 0; k < ((r % 4) + 4) % 4; k++) out = out.map(c => ({ x: -c.y, y: c.x, t: c.t }));
    const mx = Math.min(...out.map(c => c.x)), my = Math.min(...out.map(c => c.y));
    return out.map(c => ({ x: c.x - mx, y: c.y - my, t: c.t })).sort((a, b) => a.y - b.y || a.x - b.x);
  };
  B.fitParse = function (def) {
    const g = def.grid, h = g.length, w = g[0].length;
    return { w, h, g, pieces: def.pieces.map(B.fitPiece) };
  };
  B.fitStart = P => ({ placed: P.pieces.map(() => null) });    // per piece: {x, y, r} or null
  B.fitOccupancy = function (P, st, skip) {
    const occ = new Int16Array(P.w * P.h).fill(-1);
    st.placed.forEach((p, k) => { if (!p || k === skip) return; for (const c of B.fitRotate(P.pieces[k], p.r)) occ[(p.y + c.y) * P.w + p.x + c.x] = k; });
    return occ;
  };
  /* Can piece k go at (x, y) turned r? Returns null if fine, else a reason. */
  B.fitCheck = function (P, st, k, x, y, r) {
    const occ = B.fitOccupancy(P, st, k);
    let why = null;
    for (const c of B.fitRotate(P.pieces[k], r)) {
      const cx = x + c.x, cy = y + c.y;
      if (cx < 0 || cy < 0 || cx >= P.w || cy >= P.h) return 'outside';
      const g = P.g[cy][cx];
      if (g === '.') return 'outside';
      if (g === 'G' || g === 'W' || occ[cy * P.w + cx] >= 0) return 'overlap';
      if (g !== c.t) why = 'coast';
    }
    return why;
  };
  B.fitWon = function (P, st) {
    const occ = B.fitOccupancy(P, st, -1);
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const g = P.g[y][x]; if ((g === 'g' || g === 'w') && occ[y * P.w + x] < 0) return false; }
    return true;
  };
  /* Count solutions (stops at `cap`). */
  B.fitSolve = function (P, cap) {
    cap = cap || 2;
    const st = B.fitStart(P), used = P.pieces.map(() => false), sols = [];
    const occ = new Int16Array(P.w * P.h).fill(-1);
    const rots = P.pieces.map(p => { const seen = new Set(), out = []; for (let r = 0; r < 4; r++) { const c = B.fitRotate(p, r), k = JSON.stringify(c); if (!seen.has(k)) { seen.add(k); out.push({ r, c }); } } return out; });
    (function rec() {
      if (sols.length >= cap) return;
      let first = -1;
      for (let i = 0; i < P.w * P.h; i++) { const g = P.g[Math.floor(i / P.w)][i % P.w]; if ((g === 'g' || g === 'w') && occ[i] < 0) { first = i; break; } }
      if (first < 0) { sols.push(JSON.parse(JSON.stringify(st.placed))); return; }
      const fx = first % P.w, fy = Math.floor(first / P.w);
      for (let k = 0; k < P.pieces.length; k++) {
        if (used[k]) continue;
        for (const { r, c } of rots[k]) {
          const x = fx - c[0].x, y = fy - c[0].y;
          let ok = true;
          for (const q of c) {
            const cx = x + q.x, cy = y + q.y;
            if (cx < 0 || cy < 0 || cx >= P.w || cy >= P.h) { ok = false; break; }
            const g = P.g[cy][cx];
            if (g !== q.t || occ[cy * P.w + cx] >= 0) { ok = false; break; }
          }
          if (!ok) continue;
          for (const q of c) occ[(y + q.y) * P.w + x + q.x] = k;
          used[k] = true; st.placed[k] = { x, y, r };
          rec();
          for (const q of c) occ[(y + q.y) * P.w + x + q.x] = -1;
          used[k] = false; st.placed[k] = null;
        }
      }
    })();
    return sols;
  };

  return B;
});
