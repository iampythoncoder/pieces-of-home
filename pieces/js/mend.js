/* PIECES OF HOME — MEND: the core puzzle. Rules and solver, no graphics.
 * The same code runs in the game and in tools/verify.js / tools/mend-search.js.
 *
 * The board is a grid in space. You fly a tug; pieces of Earth float around.
 *   1. SLIDE   An arrow fires your engine: the tug slides until something stops it.
 *   2. KNOCK   If the only thing a sliding body hits is a piece, it stops and the
 *              piece slides on in the same direction (Newton's cradle). Hitting a
 *              rock, the fence, your tug, or two things at once just stops it.
 *   3. WELD    When everything has stopped, pieces that touch in their real places
 *              (where they sat on Earth) weld together and move as one from then on.
 *   4. WIN     Every piece welded into the whole region. It can be anywhere.
 * Later tools: PULL (tractor: the first piece in line slides toward you and stops
 * against your tug), mascon pads (a slide that crosses one turns to its arrow),
 * open edges (anything that slides off is lost), BRAKE (move just one cell), BRACE (a crew
 * tug locks one designated piece where it is: it stops whatever hits it and never moves).
 *
 * One idea per place (every one is move-based, so the solver, hints and undo all know it):
 *   VENT    Iceland. A geyser: a slide that crosses it turns to its arrow (pads ^ > v <).
 *   STONES  Sri Lanka. Small loose rocks (o). They slide when hit, like a piece, but never weld.
 *   CURRENT Cuba. Whatever stops in the lane drifts along it until something is in the way.
 *           A drift is gentle: it doesn't knock anything on.
 *   TIDE    Great Britain. Every few moves everything loose in one row shifts a square: in, then out.
 *   QUAKE   Japan. The same, but the shaking row changes each time you weld (stages).
 *   SCAN    Tasmania. Ghost pieces (a-h) can be flown through. SCAN makes the ones in your row
 *           or column solid. It counts as a move.
 *
 * Puzzle definition:
 *   grid:   board rows.  .  space   #  rock   S  tug   A–H  piece cells
 *           ^ > v <  vent (turns a slide that enters it)   o  loose stone   a–h  ghost piece
 *   lanes:  [{ row, dir }]  current, the whole row (dir 1 right, 3 left)
 *   shift:  { kind: 'tide', row, dirs: [1, 3], every: 2 }
 *           { kind: 'quake', stages: [null, { row, dirs: [3], every: 3 }, ...] }   by number of welds
 *   region: the finished region, same letters, e.g. ['AAB', '.CB'].
 *   open:   true = no fence; sliding off the edge loses the piece (move refused).
 * Each piece's position is a translation (tx, ty): region cell (rx, ry) sits on
 * board cell (tx + rx, ty + ry). Two pieces are in their real places exactly when
 * their translations are equal, which makes welding cheap to test. */
(function (root, factory) {
  const M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  else { root.SG = root.SG || {}; root.SG.Mend = M; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const M = {};
  const DX = M.DX = [0, 1, 0, -1], DY = M.DY = [-1, 0, 1, 0];
  M.DIR_NAMES = ['up', 'right', 'down', 'left'];
  const PAD = { '^': 0, '>': 1, 'v': 2, '<': 3 };
  const EMPTY = -1, ROCK = -2, TUG = -3, STONE = 1000;   // bodies: a group id, STONE + n, or TUG

  /* ---------- parsing ---------- */
  M.parse = function (def) {
    const g = def.grid, h = g.length, w = Math.max(...g.map(r => r.length));
    const P = { w, h, rock: new Uint8Array(w * h), pad: new Int8Array(w * h).fill(-1), tug: -1, open: !!def.open, pieces: [], letters: '', stones: [], ghost: 0, flow: null, shift: null };
    const found = {}, ghosts = new Set();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = g[y][x] || '#', i = y * w + x;
      if (c === '#') P.rock[i] = 1;
      else if (c === 'S') P.tug = i;
      else if (PAD[c] !== undefined) P.pad[i] = PAD[c];
      else if (c === 'o') P.stones.push(i);
      else if (/[A-H]/.test(c)) (found[c] = found[c] || []).push([x, y]);
      else if (/[a-h]/.test(c)) { const L = c.toUpperCase(); (found[L] = found[L] || []).push([x, y]); ghosts.add(L); }
      else if (c !== '.') throw new Error(`Unknown cell "${c}" at ${x},${y}`);
    }
    if (P.tug < 0) throw new Error('No tug (S) on the board');
    // The finished region.
    const reg = def.region, cells = {};
    reg.forEach((row, ry) => [...row].forEach((c, rx) => { if (/[A-H]/.test(c)) (cells[c] = cells[c] || []).push([rx, ry]); }));
    P.letters = Object.keys(cells).sort().join('');
    P.regionW = Math.max(...reg.map(r => r.length)); P.regionH = reg.length;
    P.tx0 = []; P.ty0 = [];
    for (const L of P.letters) {
      const rc = cells[L], gc = found[L];
      if (!gc) throw new Error(`Piece ${L} is in the region but not on the board`);
      if (gc.length !== rc.length) throw new Error(`Piece ${L} has ${gc.length} cells on the board but ${rc.length} in the region`);
      // Translation from the first cell in reading order; every cell must agree.
      const sortC = a => a.slice().sort((p, q) => p[1] - q[1] || p[0] - q[0]);
      const r0 = sortC(rc), g0 = sortC(gc), tx = g0[0][0] - r0[0][0], ty = g0[0][1] - r0[0][1];
      r0.forEach((c, k) => { if (g0[k][0] - c[0] !== tx || g0[k][1] - c[1] !== ty) throw new Error(`Piece ${L} on the board is not the same shape as in the region`); });
      P.pieces.push({ id: L, cells: rc });
      P.tx0.push(tx); P.ty0.push(ty);
    }
    for (const L in found) if (!cells[L]) throw new Error(`Piece ${L} is on the board but not in the region`);
    const n = P.pieces.length;
    // Which pieces touch each other in the finished region.
    P.adj = [];
    for (let i = 0; i < n; i++) { P.adj.push([]); for (let j = 0; j < n; j++) P.adj[i].push(i !== j && P.pieces[i].cells.some(a => P.pieces[j].cells.some(b => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1))); }
    P.pairs = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (P.adj[i][j]) P.pairs.push([i, j]);
    P.pieces.forEach((p, k) => { if (ghosts.has(p.id)) P.ghost |= 1 << k; });
    if (def.lanes) {
      P.flow = new Int8Array(w * h).fill(-1);
      for (const l of def.lanes) for (let x = 0; x < w; x++) if (!P.rock[l.row * w + x]) P.flow[l.row * w + x] = l.dir;
    }
    if (def.shift) P.shift = { kind: def.shift.kind, stages: def.shift.stages || null, one: def.shift.stages ? null : def.shift };
    return P;
  };

  M.start = P => ({ tug: P.tug, tx: P.tx0.slice(), ty: P.ty0.slice(), brakes: 0, br: 0, sn: P.stones.slice(), clk: 0, found: 0 });
  M.copy = st => ({ tug: st.tug, tx: st.tx.slice(), ty: st.ty.slice(), brakes: st.brakes, br: st.br || 0, sn: st.sn.slice(), clk: st.clk, found: st.found });
  M.key = st => {
    let s = String.fromCharCode(st.tug + 32, st.brakes + 32, (st.br || 0) + 32, st.clk + 32, st.found + 32);
    for (let i = 0; i < st.tx.length; i++) s += String.fromCharCode(st.tx[i] + 96, st.ty[i] + 96);
    if (st.sn.length) s += String.fromCharCode(...st.sn.slice().sort((a, b) => a - b).map(c => c + 32));   // stones are all alike
    return s;
  };
  /* Is piece k solid? (Ghosts aren't, until a scan finds them.) */
  const solid = M.solid = (P, st, k) => !((P.ghost >> k) & 1) || !!((st.found >> k) & 1);

  /* ---------- groups ---------- */
  // Welded groups: pieces joined through region neighbours with equal translations.
  M.groups = function (P, st) {
    const n = P.pieces.length, par = []; for (let i = 0; i < n; i++) par.push(i);
    const find = i => (par[i] === i ? i : (par[i] = find(par[i])));
    for (const [i, j] of P.pairs) if (st.tx[i] === st.tx[j] && st.ty[i] === st.ty[j] && solid(P, st, i) && solid(P, st, j)) par[find(i)] = find(j);
    const gid = new Array(n), list = [], map = {};
    for (let i = 0; i < n; i++) { const r = find(i); if (map[r] === undefined) { map[r] = list.length; list.push([]); } gid[i] = map[r]; list[map[r]].push(i); }
    return { gid, list };
  };
  const joined = M.joined = (P, st, i, j) => st.tx[i] === st.tx[j] && st.ty[i] === st.ty[j] && solid(P, st, i) && solid(P, st, j);
  M.won = (P, st) => M.groups(P, st).list.length === 1;
  M.welds = (P, st) => P.pieces.length - M.groups(P, st).list.length;

  function occupancy(P, st, G) {
    const occ = new Int16Array(P.w * P.h).fill(EMPTY);
    for (let i = 0; i < occ.length; i++) if (P.rock[i]) occ[i] = ROCK;
    P.pieces.forEach((p, k) => { if (solid(P, st, k)) for (const c of p.cells) occ[(st.ty[k] + c[1]) * P.w + st.tx[k] + c[0]] = G.gid[k]; });
    st.sn.forEach((c, i) => { occ[c] = STONE + i; });
    occ[st.tug] = TUG;
    return occ;
  }
  /* Braced pieces (opt.brace lists the letters a crew tug may brace; st.br has a bit per
   * entry once it is braced). A welded group holding a braced piece is braced too. */
  function bracedGroups(P, st, G, opt) {
    const out = new Set(), L = (opt && opt.brace) || [];
    L.forEach((id, i) => { if ((st.br || 0) & (1 << i)) { const k = P.pieces.findIndex(p => p.id === id); if (k >= 0) out.add(G.gid[k]); } });
    return out;
  }
  M.braced = (P, st, opt) => { const G = M.groups(P, st), b = bracedGroups(P, st, G, opt); return P.pieces.map((p, k) => b.has(G.gid[k])); };
  function bodyCells(P, st, G, body) {
    if (body === TUG) return [[st.tug % P.w, Math.floor(st.tug / P.w)]];
    if (body >= STONE) { const c = st.sn[body - STONE]; return [[c % P.w, Math.floor(c / P.w)]]; }
    const out = [];
    for (const k of G.list[body]) for (const c of P.pieces[k].cells) out.push([st.tx[k] + c[0], st.ty[k] + c[1]]);
    return out;
  }

  /* Where a body is: the tug's or stone's cell, or the origin of a group's first piece. */
  function posOf(P, st, G, body) {
    if (body === TUG) return [st.tug % P.w, Math.floor(st.tug / P.w)];
    if (body >= STONE) { const c = st.sn[body - STONE]; return [c % P.w, Math.floor(c / P.w)]; }
    const k = G.list[body][0]; return [st.tx[k], st.ty[k]];
  }
  /* What an animation segment says about its body. */
  function who(P, G, body) {
    return body === TUG ? { body: 'tug', pieces: [] } : body >= STONE ? { body: 'stone', pieces: [], stone: body - STONE } : { body: 'group', pieces: G.list[body].map(k => P.pieces[k].id) };
  }
  /* Move a body one cell; returns its new cells. */
  function stepBody(P, st, G, occ, body, cells, dir) {
    for (const [x, y] of cells) occ[y * P.w + x] = EMPTY;
    const out = cells.map(([x, y]) => [x + DX[dir], y + DY[dir]]);
    for (const [x, y] of out) occ[y * P.w + x] = body;
    const di = DY[dir] * P.w + DX[dir];
    if (body === TUG) st.tug += di; else if (body >= STONE) st.sn[body - STONE] += di;
    else for (const k of G.list[body]) { st.tx[k] += DX[dir]; st.ty[k] += DY[dir]; }
    return out;
  }
  const canStep = (P, occ, body, cells, dir) => cells.every(([x, y]) => { const nx = x + DX[dir], ny = y + DY[dir]; if (nx < 0 || ny < 0 || nx >= P.w || ny >= P.h) return false; const o = occ[ny * P.w + nx]; return o === EMPTY || o === body; });
  /* Every loose body, the ones furthest along dir first (so a queue moves together). */
  function bodies(P, st, G, dir) {
    const all = [TUG].concat(st.sn.map((_, i) => STONE + i), G.list.map((_, i) => i).filter(i => solid(P, st, G.list[i][0])));
    return all.map(b => ({ b, cells: bodyCells(P, st, G, b) })).sort((p, q) => Math.max(...q.cells.map(c => c[0] * DX[dir] + c[1] * DY[dir])) - Math.max(...p.cells.map(c => c[0] * DX[dir] + c[1] * DY[dir])));
  }
  /* CURRENT: whatever rests in a lane is carried along it until it's blocked or out of the lane. */
  function drift(P, st, G, occ, anim, bz) {
    for (let guard = 0, any = true; any && guard < 20; guard++) {
      any = false;
      for (const dir of [1, 3, 0, 2]) for (const { b } of bodies(P, st, G, dir)) {
        if (bz && bz.has(b)) continue;
        let cells = bodyCells(P, st, G, b), steps = 0; const from = posOf(P, st, G, b);
        while (cells.some(([x, y]) => P.flow[y * P.w + x] === dir) && canStep(P, occ, b, cells, dir)) { cells = stepBody(P, st, G, occ, b, cells, dir); steps++; }
        if (steps) { any = true; anim.push(Object.assign(who(P, G, b), { from, to: posOf(P, st, G, b), way: [], dir, steps, hit: null, drift: true })); }
      }
    }
  }
  /* TIDE and QUAKE. What the board is counting toward now: { row, dir, every, left } or null.
   * left = moves until it shifts (1: your next move sets it off). */
  M.next = function (P, st) {
    const S = P.shift; if (!S) return null;
    const c = S.stages ? S.stages[Math.min(M.welds(P, st), S.stages.length - 1)] : S.one; if (!c) return null;
    return { kind: S.kind, row: c.row, every: c.every, dir: c.dirs[Math.floor(st.clk / c.every) % c.dirs.length], left: c.every - st.clk % c.every, cycle: c.every * c.dirs.length };
  };
  function shiftRow(P, st, G, occ, row, dir, kind, anim, bz) {
    const movers = [];
    for (const { b, cells } of bodies(P, st, G, dir)) {
      if (!cells.some(c => c[1] === row) || (bz && bz.has(b)) || !canStep(P, occ, b, cells, dir)) continue;
      const from = posOf(P, st, G, b); stepBody(P, st, G, occ, b, cells, dir);
      movers.push(Object.assign(who(P, G, b), { from, to: posOf(P, st, G, b), dir }));
    }
    anim.push({ body: 'shift', kind, row, dir, movers, pieces: movers.flatMap(m => m.pieces), from: [0, row], to: [0, row], way: [], steps: movers.length ? 1 : 0, hit: null });
  }

  /* Slide a body (TUG, a stone or a group id) in direction d until it stops; pass momentum on.
   * Mutates st and occ. Appends animation segments to anim. Returns false if
   * something slid off an open edge (the move is then refused). */
  function slide(P, st, G, occ, body, d, anim, bz) {
    if (body >= 0 && body < STONE && bz && bz.has(body)) {   // a braced group doesn't budge
      const p0 = [st.tx[G.list[body][0]], st.ty[G.list[body][0]]];
      anim.push({ body: 'group', pieces: G.list[body].map(k => P.pieces[k].id), from: p0, to: p0, way: [], dir: d, steps: 0, hit: 'brace' });
      return true;
    }
    let cells = bodyCells(P, st, G, body), dir = d, steps = 0;
    const way = [], seen = new Set();
    const pos0 = posOf(P, st, G, body);
    let hit = null, next = null, lost = false;
    for (;;) {
      const blockers = new Set(); let out = false;
      for (const [x, y] of cells) {
        const nx = x + DX[dir], ny = y + DY[dir];
        if (nx < 0 || ny < 0 || nx >= P.w || ny >= P.h) { out = true; continue; }
        const o = occ[ny * P.w + nx];
        if (o !== EMPTY && o !== body) blockers.add(o);
      }
      if (out && !blockers.size) { if (P.open) { lost = true; } else hit = 'edge'; break; }
      if (blockers.size) {
        if (blockers.size === 1) { const b = [...blockers][0]; hit = b === ROCK ? 'rock' : b === TUG ? 'tug' : bz && bz.has(b) ? 'brace' : 'piece'; if (b >= 0 && hit === 'piece') next = b; }
        else hit = 'many';
        if (out) hit = 'edge';
        if (hit !== 'piece') next = null;
        break;
      }
      // Step: move the body one cell.
      cells = stepBody(P, st, G, occ, body, cells, dir);
      steps++;
      // Vents turn a slide that enters them.
      let turn = -1;
      for (const [x, y] of cells) { const p = P.pad[y * P.w + x]; if (p >= 0) { turn = p; break; } }
      const here = posOf(P, st, G, body);
      if (turn >= 0 && turn !== dir) { way.push(here.slice()); dir = turn; }
      const sk = here[0] + ',' + here[1] + ',' + dir;
      if (seen.has(sk)) { hit = 'orbit'; break; }   // caught circling between pads
      seen.add(sk);
    }
    anim.push(Object.assign(who(P, G, body), { from: pos0, to: posOf(P, st, G, body), way, dir, steps, hit: lost ? 'lost' : hit }));
    if (next !== null && next >= STONE) anim[anim.length - 1].into = 'stone';
    if (lost) return false;
    if (next !== null) return slide(P, st, G, occ, next, dir, anim, bz);
    return true;
  }

  /* One move. kind: 'push' (default), 'pull', 'brake', 'scan' (d ignored) or 'brace' (d = which opt.brace entry).
   * opt: {pull, pullGroups, brakes, brace: ['C']}.
   * Returns {st, anim, ok, lost, welds, misfits}. ok = something moved. */
  M.move = function (P, st0, d, kind, opt) {
    opt = opt || {}; kind = kind || 'push';
    const st = M.copy(st0), G = M.groups(P, st), occ = occupancy(P, st, G), anim = [], bz = bracedGroups(P, st, G, opt);
    let fine = true;
    if (kind === 'brace') {
      const L = opt.brace || [], id = L[d], k = P.pieces.findIndex(p => p.id === id);
      if (k < 0 || (st.br & (1 << d)) || bz.has(G.gid[k])) return { st: st0, anim, ok: false };
      st.br = (st.br || 0) | (1 << d);
      anim.push({ body: 'brace', pieces: G.list[G.gid[k]].map(j => P.pieces[j].id), from: [st.tx[k], st.ty[k]], to: [st.tx[k], st.ty[k]], way: [], dir: 0, steps: 0, hit: 'brace', brace: id });
      return { st, anim, ok: true, welds: [], misfits: [], shiftWelds: [] };
    }
    if (kind === 'scan') {
      const tx = st.tug % P.w, ty = Math.floor(st.tug / P.w), got = []; let blocked = false;
      P.pieces.forEach((p, k) => {
        if (solid(P, st, k)) return;
        const cs = p.cells.map(c => [st.tx[k] + c[0], st.ty[k] + c[1]]);
        if (!cs.some(c => c[0] === tx || c[1] === ty)) return;
        if (cs.some(c => occ[c[1] * P.w + c[0]] !== EMPTY)) { blocked = true; return; }   // something is in the way
        st.found |= 1 << k; got.push(p.id);
      });
      if (!got.length) return { st: st0, anim, ok: false, scan: blocked ? 'blocked' : 'nothing' };
      anim.push({ body: 'scan', pieces: got, from: [tx, ty], to: [tx, ty], way: [], dir: 0, steps: 0, hit: null });
    } else if (kind === 'push') fine = slide(P, st, G, occ, TUG, d, anim, bz);
    else if (kind === 'brake') {
      if (!opt.brakes || st.brakes >= opt.brakes) return { st: st0, anim, ok: false };
      const x = st.tug % P.w + DX[d], y = Math.floor(st.tug / P.w) + DY[d];
      if (x < 0 || y < 0 || x >= P.w || y >= P.h) return { st: st0, anim, ok: false };
      const o = occ[y * P.w + x];
      st.brakes++;
      if (o === EMPTY) { occ[st.tug] = EMPTY; const from = [st.tug % P.w, Math.floor(st.tug / P.w)]; st.tug = y * P.w + x; occ[st.tug] = TUG; anim.push({ body: 'tug', pieces: [], from, to: [x, y], way: [], dir: d, steps: 1, hit: 'brake' }); }
      else if (o >= 0) { anim.push({ body: 'tug', pieces: [], from: [st.tug % P.w, Math.floor(st.tug / P.w)], to: [st.tug % P.w, Math.floor(st.tug / P.w)], way: [], dir: d, steps: 0, hit: 'piece' }); fine = slide(P, st, G, occ, o, d, anim, bz); }
      else return { st: st0, anim: [], ok: false };
    } else if (kind === 'pull') {
      if (!opt.pull) return { st: st0, anim, ok: false };
      let x = st.tug % P.w, y = Math.floor(st.tug / P.w), b = EMPTY;
      for (;;) { x += DX[d]; y += DY[d]; if (x < 0 || y < 0 || x >= P.w || y >= P.h) break; b = occ[y * P.w + x]; if (b !== EMPTY) break; }
      if (b < 0) return { st: st0, anim, ok: false };
      if (b < STONE && G.list[b].length > 1 && !opt.pullGroups) return { st: st0, anim, ok: false, tooHeavy: true };
      anim.push({ body: 'beam', pieces: who(P, G, b).pieces, from: [st.tug % P.w, Math.floor(st.tug / P.w)], to: [x, y], way: [], dir: d, steps: 0, hit: null });
      fine = slide(P, st, G, occ, b, (d + 2) % 4, anim, bz);
    }
    const ok = kind === 'scan' || anim.some(a => a.steps > 0);
    if (!fine) return { st: st0, anim, ok: false, lost: true };
    if (!ok) return { st: st0, anim, ok: false };
    if (P.flow) drift(P, st, G, occ, anim, bz);
    const mid = P.shift ? M.copy(st) : null;
    if (P.shift) {
      const w0 = G.list.length, Gn = M.groups(P, st);
      if (P.shift.stages && Gn.list.length !== w0) st.clk = 0;   // a weld starts the next stage
      else if (Gn.list.length > 1) {
        const n = M.next(P, st);
        if (n) { st.clk = (st.clk + 1) % n.cycle; if (n.left === 1) { shiftRow(P, st, Gn, occupancy(P, st, Gn), n.row, n.dir, n.kind, anim, bracedGroups(P, st, Gn, opt)); if (P.shift.stages && M.groups(P, st).list.length !== w0) st.clk = 0; } }
      }
    }
    // New welds, and pieces now touching in the wrong place.
    const welds = [], misfits = [], shiftWelds = [];   // shiftWelds: the ones the tide or quake made
    for (const [i, j] of P.pairs) if (joined(P, st, i, j) && !joined(P, st0, i, j)) { welds.push([P.pieces[i].id, P.pieces[j].id]); if (mid && !joined(P, mid, i, j)) shiftWelds.push([P.pieces[i].id, P.pieces[j].id]); }
    const G2 = M.groups(P, st), moved = new Set(anim.filter(a => (a.body === 'group' || a.body === 'shift') && a.steps > 0).flatMap(a => a.pieces));
    if (moved.size) {
      const occ2 = occupancy(P, st, G2), touch = new Set();
      P.pieces.forEach((p, k) => {
        if (!moved.has(p.id)) return;
        for (const c of p.cells) for (let dd = 0; dd < 4; dd++) {
          const x = st.tx[k] + c[0] + DX[dd], y = st.ty[k] + c[1] + DY[dd];
          if (x < 0 || y < 0 || x >= P.w || y >= P.h) continue;
          const o = occ2[y * P.w + x];
          if (o >= 0 && o < STONE && o !== G2.gid[k]) touch.add(Math.min(o, G2.gid[k]) + ':' + Math.max(o, G2.gid[k]));
        }
      });
      touch.forEach(s => misfits.push(s.split(':').map(g => G2.list[+g].map(k => P.pieces[k].id))));
    }
    return { st, anim, ok: true, welds, misfits, shiftWelds };
  };

  /* ---------- search ---------- */
  M.moveList = function (opt, P) {
    const out = [];
    for (let d = 0; d < 4; d++) out.push([d, 'push']);
    if (opt && opt.pull) for (let d = 0; d < 4; d++) out.push([d, 'pull']);
    if (opt && opt.brakes) for (let d = 0; d < 4; d++) out.push([d, 'brake']);
    if (opt && opt.brace) opt.brace.forEach((id, i) => out.push([i, 'brace']));
    if (P && P.ghost) out.push([0, 'scan']);
    return out;
  };
  /* Breadth-first search from st (default: the start). Returns the fewest moves
   * and the path [[d, kind], ...], or null. limit caps the states explored. */
  M.solve = (P, opt, st, limit) => { const q = M.search(P, opt, st, limit); q.run(); return q.result; };
  /* The same search in slices, so a game can spread it over frames: q.run(ms) works for about that
   * long and returns true once finished; then q.result is the answer (or null).
   * q.capped: it gave up on size, so null doesn't prove a dead end. */
  M.search = function (P, opt, st, limit, maxDepth) {
    opt = opt || {}; limit = limit || 600000; maxDepth = maxDepth || 1e9;
    const s0 = st || M.start(P), moves = M.moveList(opt, P), prev = new Map([[M.key(s0), null]]), now = () => (typeof performance === 'object' ? performance.now() : Date.now());
    const q = { done: false, result: null };
    if (M.won(P, s0)) { q.done = true; q.result = { moves: 0, path: [], states: 1 }; }
    let frontier = [s0], nxt = [], i = 0, depth = 1;
    q.run = ms => {
      const t0 = ms ? now() : 0;
      for (let n = 1; !q.done; n++) {
        if (i >= frontier.length) {
          if (!nxt.length || prev.size >= limit || depth >= maxDepth) { q.done = true; q.capped = !!nxt.length && prev.size >= limit; break; }
          frontier = nxt; nxt = []; i = 0; depth++;
        }
        const s = frontier[i++], ks = M.key(s);
        for (const [d, kind] of moves) {
          const r = M.move(P, s, d, kind, opt);
          if (!r.ok) continue;
          const k = M.key(r.st);
          if (prev.has(k)) continue;
          prev.set(k, [ks, d, kind]);
          if (M.won(P, r.st)) {
            const path = []; let c = k;
            while (prev.get(c)) { const [p, dd, kk] = prev.get(c); path.unshift([dd, kk]); c = p; }
            q.result = { moves: depth, path, states: prev.size }; q.done = true; break;
          }
          nxt.push(r.st);
        }
        if (ms && !(n & 15) && now() - t0 > ms) break;
      }
      return q.done;
    };
    return q;
  };
  /* The next move on a shortest solution from the current state, or null. */
  M.hint = function (P, st, opt) { const r = M.solve(P, opt, st, 400000); return r && r.path.length ? { d: r.path[0][0], kind: r.path[0][1], left: r.moves } : null; };

  /* ---------- bonus goals ----------
   * Optional, for replays. Each kind keeps one small number as you play: step(n, kind, result) → n,
   * and done(n) says whether finishing now would earn it. 'noundo' is watched by the game itself. */
  M.GOALS = {
    ride: { init: 0, step: (n, k, r) => (n || r.anim.some(a => a.body === 'tug' && a.way.length) ? 1 : 0), done: n => n > 0 },
    skip2: { init: 0, step: (n, k, r) => Math.min(2, n + (r.anim.some(a => a.body === 'stone' && a.steps > 0) ? 1 : 0)), done: n => n > 1 },
    shiftWeld: { init: 0, step: (n, k, r) => (r.shiftWelds && r.shiftWelds.length ? 1 : 0), done: n => n > 0 },
    rideShift: { init: 0, step: (n, k, r) => (n || r.anim.some(a => a.body === 'shift' && a.movers.some(m => m.body === 'tug')) ? 1 : 0), done: n => n > 0 },
    nopull: { init: 1, step: (n, k) => (k === 'pull' ? 0 : n), done: n => n > 0 },
    double: { init: 0, step: (n, k, r) => (r.welds.length > 1 ? 1 : 0), done: n => n > 0 },
    noundo: { init: 1, step: n => n, done: n => n > 0 },
  };
  /* Fewest moves that finish the board and meet its goal. */
  M.solveGoal = function (P, opt, kind, limit) {
    const B = M.GOALS[kind], moves = M.moveList(opt, P), s0 = M.start(P), seen = new Set([M.key(s0) + B.init]);
    let layer = [[s0, B.init, []]];
    while (layer.length && seen.size < (limit || 60000)) {
      const nxt = [];
      for (const [s, n, path] of layer) for (const [d, k] of moves) {
        const r = M.move(P, s, d, k, opt); if (!r.ok) continue;
        const m = B.step(n, k, r), won = M.won(P, r.st), p2 = path.concat([[d, k]]);
        if (won) { if (B.done(m)) return { moves: p2.length, path: p2 }; continue; }
        const key = M.key(r.st) + m; if (seen.has(key)) continue;
        seen.add(key); nxt.push([r.st, m, p2]);
      }
      layer = nxt;
    }
    return null;
  };

  /* Everything about a puzzle's state space, for designing levels:
   * reachable states, how many are dead ends (can't win from there), the best
   * solution length, how many first moves lead to a win at all. */
  M.analyze = function (P, opt, limit) {
    opt = opt || {}; limit = limit || 300000;
    const moves = M.moveList(opt, P), s0 = M.start(P), k0 = M.key(s0);
    const idx = new Map([[k0, 0]]), states = [s0], edges = [[]], depth = [0];
    for (let q = 0; q < states.length && states.length < limit; q++) {
      for (const [d, kind] of moves) {
        const r = M.move(P, states[q], d, kind, opt);
        if (!r.ok) continue;
        const k = M.key(r.st);
        let j = idx.get(k);
        if (j === undefined) { j = states.length; idx.set(k, j); states.push(r.st); edges.push([]); depth.push(depth[q] + 1); }
        edges[q].push(j);
      }
    }
    const capped = states.length >= limit;
    const win = states.map(s => M.won(P, s));
    // Backward reachability: which states can still reach a win.
    const rev = states.map(() => []); edges.forEach((es, i) => es.forEach(j => rev[j].push(i)));
    const live = new Uint8Array(states.length), q = [];
    win.forEach((w, i) => { if (w) { live[i] = 1; q.push(i); } });
    while (q.length) { const j = q.pop(); for (const i of rev[j]) if (!live[i]) { live[i] = 1; q.push(i); } }
    let best = Infinity; win.forEach((w, i) => { if (w && depth[i] < best) best = depth[i]; });
    const dead = states.reduce((n, s, i) => n + (live[i] ? 0 : 1), 0);
    const firstGood = edges[0].filter(j => live[j]).length;
    return { states: states.length, capped, dead, deadRatio: dead / states.length, best: best === Infinity ? null : best, firstMoves: edges[0].length, firstGood, solvable: !!live[0] };
  };
  return M;
});
