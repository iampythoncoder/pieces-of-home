/* PIECES OF HOME — rules for the grid puzzles, with solvers.
 * No graphics here: the same code runs in the game and in tools/verify.js,
 * which uses the solvers to prove every puzzle can be beaten.
 *
 *   slide   zero-g sliding: things keep moving until something stops them,
 *           and a moving thing that hits a chunk passes its momentum on
 *   relay   rotate satellite links until every dish gets the signal, which fades with distance
 *   mirror  flip mirrors to steer sunlight onto the ice, melt through it, split it into colours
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
   * #  post (blocks)      .  open space       S  your tug
   * o  Earth chunk        x  Loom clamp: a chunk sliding over a free clamp locks
   *                          into it, and the clamp then blocks like a post.
   * Moving: the tug slides until something stops it. If that something is a chunk,
   * the chunk takes the momentum and slides on (Newton's cradle). PULL reels in the
   * first chunk in a straight line instead.
   *
   * Each board adds at most one rule of its own:
   *   n s, N Z    magnets: chunks with a north (n) or south (s) pole, clamps with a north (N) or
   *               south (Z) pole. A chunk locks into the clamp of the OTHER pole; a clamp of its
   *               own pole pushes it away, so to that chunk it is a wall. (Push and Pull)
   *   ridge: c    seafloor spreading. After every lock, each loose chunk moves one square away
   *               from the ridge line on the left edge of column c, if there is room.
   *               That can lock it, which makes the ridge spread again. (Ocean Floor)
   *   train       iron chunks that touch in a line are pulled together. (Tractor Test)
   *   1 2 3       vault clamps. Only the lowest free number is open; the others are shut and
   *               block everything like posts. (Shell Lock) */
  const POLE = { n: 1, s: 2, N: 1, Z: 2 };
  B.slideParse = function (def) {
    const g = def.grid, h = g.length, w = g[0].length;
    const P = { w, h, wall: new Uint8Array(w * h), sock: new Int16Array(w * h).fill(-1), sockets: [], sockPole: [], ship: -1, chunks: [], pole: [], ridge: def.ridge || 0, train: !!def.train, vault: false };
    const vault = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = g[y][x] || '#', i = y * w + x;
      if (c === '#') P.wall[i] = 1;
      else if (c === 'S') P.ship = i;
      else if (c === 'o' || c === 'n' || c === 's') { P.chunks.push(i); P.pole.push(POLE[c] || 0); }
      else if (c === 'x' || c === 'N' || c === 'Z') { P.sock[i] = P.sockets.length; P.sockets.push(i); P.sockPole.push(POLE[c] || 0); }
      else if (c >= '1' && c <= '9') vault[+c - 1] = i;
    }
    if (vault.length) { P.vault = true; vault.forEach((i, k) => { P.sock[i] = k; P.sockets.push(i); P.sockPole.push(0); }); }
    P.all = (1 << P.sockets.length) - 1;
    return P;
  };
  /* chunks[k] is the cell of chunk k, or -1 once it is locked. */
  B.slideStart = P => ({ ship: P.ship, chunks: P.chunks.slice(), locked: 0 });
  const sockLocked = (st, s) => (st.locked >> s) & 1;
  /* Is vault clamp s still shut? (Every lower number has to be filled first.) */
  B.slideShut = (P, st, s) => P.vault && !sockLocked(st, s) && s > 0 && !sockLocked(st, s - 1);
  function blockerAt(P, st, i, who) {
    // What stops `who` from entering cell i? 'wall', 'shut', 'repel', 'ship', a chunk index, or null.
    if (P.wall[i]) return 'wall';
    const s = P.sock[i];
    if (s >= 0) {
      if (sockLocked(st, s)) return 'wall';
      if (B.slideShut(P, st, s)) return 'shut';
    }
    if (st.ship === i) return 'ship';
    const k = st.chunks.indexOf(i);
    if (k >= 0) return k;
    if (s >= 0 && typeof who === 'number' && P.pole[who] && P.pole[who] === P.sockPole[s]) return 'repel';
    return null;
  }
  function next(P, i, d) {
    const x = i % P.w + B.DX[d], y = Math.floor(i / P.w) + B.DY[d];
    if (x < 0 || y < 0 || x >= P.w || y >= P.h) return -1;
    return y * P.w + x;
  }
  /* Slide one object (who = 'ship' or chunk index) in direction d, at most `max` squares.
   * Adds one animation step: {who, from, to, lock, hit, why}. Mutates st. */
  function push(P, st, who, d, anim, max, why) {
    let pos = who === 'ship' ? st.ship : st.chunks[who];
    const from = pos;
    let hit = null, locked = -1;
    for (let n = 0; n < (max || 99); n++) {
      const c = next(P, pos, d);
      if (c < 0) { hit = 'edge'; break; }
      const b = blockerAt(P, st, c, who);
      if (b !== null) { hit = b; break; }
      pos = c;
      if (who !== 'ship') { const s = P.sock[pos]; if (s >= 0) { locked = s; break; } }
    }
    if (who === 'ship') st.ship = pos; else st.chunks[who] = pos;
    if (pos !== from) anim.push({ who, from, to: pos, d, lock: locked, hit, why: why || 'push' });
    if (locked >= 0) { st.locked |= 1 << locked; st.chunks[who] = -1; }
    // Momentum passes to a chunk we ran into.
    if (typeof hit === 'number' && !max) push(P, st, hit, d, anim, 0, 'knock');
    return anim;
  }
  /* The ridge spreads: loose chunks move one square outward, the outermost first. */
  function spread(P, st, anim) {
    const side = k => (st.chunks[k] % P.w < P.ridge ? 3 : 1);
    const order = st.chunks.map((c, k) => k).filter(k => st.chunks[k] >= 0)
      .sort((a, b) => { const x = k => { const c = st.chunks[k] % P.w; return side(k) === 3 ? c : -c; }; return x(a) - x(b) || a - b; });
    anim.push({ ev: 'spread' });
    for (const k of order) push(P, st, k, side(k), anim, 1, 'spread');
  }
  B.slideCopy = st => ({ ship: st.ship, chunks: st.chunks.slice(), locked: st.locked });
  /* Where the next eruption would move each loose chunk: [{k, from, to, lock}]. */
  B.slideSpread = function (P, st0) {
    if (!P.ridge) return [];
    const st = B.slideCopy(st0), anim = [];
    spread(P, st, anim);
    return anim.filter(a => !a.ev).map(a => ({ k: a.who, from: a.from, to: a.to, lock: a.lock }));
  };
  /* A move. Returns {st, anim, ok, pulled}. ok = something moved. */
  B.slideMove = function (P, st0, d, pull) {
    const st = B.slideCopy(st0), anim = [];
    let pulled = null;
    if (!pull) {
      push(P, st, 'ship', d, anim);
    } else {
      // Find the first thing in line; if it's a chunk, reel it in (with its train, if chunks couple).
      let i = st.ship, k = null;
      for (;;) {
        i = next(P, i, d); if (i < 0) break;
        const b = blockerAt(P, st, i);
        if (b === null) continue;
        if (typeof b === 'number') k = b;
        break;
      }
      if (k !== null) {
        const cars = [k];
        if (P.train) for (let c = next(P, i, d); c >= 0; c = next(P, c, d)) { const q = st.chunks.indexOf(c); if (q < 0) break; cars.push(q); }
        pulled = cars;
        cars.forEach((q, n) => push(P, st, q, (d + 2) % 4, anim, 0, n ? 'train' : 'pull'));
      }
    }
    if (P.ridge) {
      const count = () => anim.filter(a => a.lock >= 0).length;
      for (let done = 0; done < count(); done++) spread(P, st, anim);
    }
    return { st, anim, ok: anim.length > 0, pulled };
  };
  B.slideWon = (P, st) => st.locked === P.all;
  /* Chunks of the same pole are interchangeable. */
  B.slideKey = function (P, st) {
    const c = st.chunks.map((x, k) => (P.pole[k] * 100 + (x < 0 ? 99 : x))).sort((a, b) => a - b);
    let k = st.ship * 64 + st.locked; for (const x of c) k = k * 300 + x;
    return k;
  };
  /* Breadth-first search: the fewest moves to win, from the start or from a given state.
   * maxDepth: give up beyond that many moves.
   * slideSearch does it a slice at a time, so the game can look for dead ends without dropping
   * a frame: call step(n) until done, then read result. slideSolve does it all at once. */
  B.slideSearch = function (P, canPull, limit, from, maxDepth) {
    const s0 = from ? B.slideCopy(from) : B.slideStart(P), seen = new Map([[B.slideKey(P, s0), null]]);
    const modes = canPull ? [false, true] : [false];
    let frontier = [s0], nxt = [], at = 0, depth = 0;
    limit = limit || 400000; maxDepth = maxDepth || 999;
    const J = { done: false, result: null };
    const end = r => { J.done = true; J.result = r; frontier = nxt = null; seen.clear(); };
    if (B.slideWon(P, s0)) end({ moves: 0, path: [], list: [], first: null, states: 1 });
    J.step = function (n) {
      while (!J.done && n-- > 0) {
        if (at >= frontier.length) { frontier = nxt; nxt = []; at = 0; depth++; if (!frontier.length || seen.size >= limit || depth >= maxDepth) { end(null); break; } }
        const st = frontier[at++], pk = B.slideKey(P, st);
        // Fewer loose chunks than free clamps can never win.
        let loose = 0, free = 0; for (const c of st.chunks) if (c >= 0) loose++;
        for (let s = 0; s < P.sockets.length; s++) if (!sockLocked(st, s)) free++;
        if (loose < free) continue;
        for (let d = 0; d < 4 && !J.done; d++) for (const pull of modes) {
          const r = B.slideMove(P, st, d, pull);
          if (!r.ok) continue;
          const k = B.slideKey(P, r.st);
          if (seen.has(k)) continue;
          seen.set(k, { prev: pk, d, pull });
          if (B.slideWon(P, r.st)) {
            const mv = []; let q = k, e; while ((e = seen.get(q))) { mv.unshift({ d: e.d, pull: !!e.pull }); q = e.prev; }
            end({ moves: depth + 1, path: mv.map(m => (m.pull ? 'pull ' : '') + B.DIR_NAMES[m.d]), list: mv, first: mv[0], states: seen.size });
            break;
          }
          nxt.push(r.st);
        }
      }
      return J.done;
    };
    return J;
  };
  B.slideSolve = function (P, canPull, limit, from, maxDepth) { const J = B.slideSearch(P, canPull, limit, from, maxDepth); while (!J.step(1e6)); return J.result; };

  /* ======================= RELAY =======================
   * Each link tile has arms (bits N=1, E=2, S=4, W=8). Click to turn it 90°.
   *   |  straight   L  corner   T  three-way   +  cross
   *   i l t         the same, but bolted down (can't turn)
   *   A  the Ark's transmitter (sends on all sides)
   *   B  a booster: passes the signal on, on all sides, at full strength
   *   R  a dish that needs the signal      x  a broken link (dead)
   *   #  rock      .  empty
   * power: radio fades with distance, so the signal can cross this many links after the
   * transmitter or a booster, and no more. Without it the signal never fades. */
  const BASE = { '|': 5, 'L': 3, 'T': 7, '+': 15, 'i': 5, 'l': 3, 't': 7 };
  const rotMask = (m, r) => { r = ((r % 4) + 4) % 4; return ((m << r) | (m >> (4 - r))) & 15; };
  B.rotMask = rotMask;
  B.relayParse = function (def) {
    const g = def.grid, h = g.length, w = g[0].length;
    const P = { w, h, cells: [], src: [], dishes: [], boosters: [], turn: [], power: def.power || 99 };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = g[y][x], i = y * w + x;
      const r = def.rot ? +(def.rot[y][x] || 0) : 0;
      const cell = { c, base: BASE[c] || 0, r0: r, turn: c in BASE && c === c.toUpperCase() && c !== '+' };
      if (c === 'A') P.src.push(i); if (c === 'R') P.dishes.push(i); if (c === 'B') P.boosters.push(i);
      if (cell.turn) P.turn.push(i);
      P.cells.push(cell);
    }
    return P;
  };
  B.relayStart = P => P.cells.map(c => c.r0);
  B.relayMask = (P, rot, i) => { const c = P.cells[i]; if (c.c === 'A' || c.c === 'R' || c.c === 'B') return 15; return rotMask(c.base, rot[i]); };
  /* Follow the signal. on[i] = 1 where it reaches; left[i] = links it can still cross after i;
   * from[i] = the cell it came from; step[i] = links since the transmitter; fade = lit links where it dies
   * while pointing at something that would have carried it on. `only` (optional) limits which tiles conduct. */
  B.relayFlow = function (P, rot, only) {
    const n = P.w * P.h, on = new Uint8Array(n), left = new Int16Array(n).fill(-1), from = new Int16Array(n).fill(-1), step = new Int16Array(n), fade = [], open = [];
    const q = P.src.slice(); q.forEach(i => { on[i] = 1; left[i] = P.power; });
    while (q.length) {
      const a = q.shift(), ca = P.cells[a].c;
      if (ca === 'R') continue;
      const ma = B.relayMask(P, rot, a);
      for (let d = 0; d < 4; d++) {
        if (!(ma & (1 << d))) continue;
        const x = a % P.w + B.DX[d], y = Math.floor(a / P.w) + B.DY[d];
        if (x < 0 || y < 0 || x >= P.w || y >= P.h) continue;
        const b = y * P.w + x, cb = P.cells[b], node = cb.c === 'R' || cb.c === 'B';
        if (!cb.base && !node) continue;
        if (only && cb.turn && !only[b]) { if (left[a] >= 1) open.push(b); continue; }
        if (!(B.relayMask(P, rot, b) & (1 << ((d + 2) % 4)))) continue;
        const l = node ? P.power : left[a] - 1;
        if (!node && left[a] < 1) { if (!on[b]) fade.push(a); continue; }
        if (on[b] && left[b] >= l) continue;
        if (!on[b]) { from[b] = a; step[b] = step[a] + 1; } else if (l > left[b]) { from[b] = a; step[b] = step[a] + 1; }
        on[b] = 1; left[b] = l; q.push(b);
      }
    }
    return { on, left, from, step, fade: [...new Set(fade)].filter(i => left[i] === 0), open };
  };
  B.relayPowered = (P, rot) => B.relayFlow(P, rot).on;
  B.relayWon = (P, rot) => { const on = B.relayPowered(P, rot); return P.dishes.every(i => on[i]); };
  /* Fewest clicks to win (each click = a quarter turn clockwise), from the start or from `from`.
   * Works outward from the transmitter: only links the signal is pointing at are worth turning. */
  B.relaySolve = function (P, maxClicks, from) {
    const rot = (from || B.relayStart(P)).slice(), base = rot.slice(), only = new Uint8Array(P.w * P.h);
    let found = null, nodes = 0;
    function rec(left) {
      if (found || ++nodes > 3e6) return;
      const f = B.relayFlow(P, rot, only);
      if (P.dishes.every(i => f.on[i])) { found = P.turn.map(i => [i, rot[i] - base[i]]).filter(p => p[1]); return; }
      if (!f.open.length) return;
      const t = f.open[0], n = P.cells[t].c === '|' ? 2 : 4;
      only[t] = 1;
      for (let c = 0; c < n && c <= left; c++) { rot[t] = base[t] + c; rec(left - c); if (found) break; }
      if (!found) rot[t] = base[t];
      only[t] = 0;
    }
    for (let D = 0; D <= (maxClicks || 14) && !found; D++) rec(D);
    return found && { clicks: found.reduce((a, p) => a + p[1], 0), plan: found };
  };

  /* ======================= MIRROR =======================
   *  E  sun collector (beam leaves in the direction from def.emit)
   *  / \  mirrors you can flip      F B  fixed mirrors (/ and \)
   *  I  ice with a piece of Earth in it       i  plain ice
   *  r g b  a frozen piece behind red, green or blue glass
   *  P  colour prism: white light leaves as red (turned left), green (straight on) and
   *     blue (turned right). Coloured light turns the same way.
   *  *  crew window (must NOT be hit)
   *  #  rock (stops the beam)      .  open space
   * Two kinds of board:
   *   melt: true   ice that is hit melts for good and the light then shines on through where it
   *                stood. Nothing melts while light is on a crew window. Win: every I is melted.
   *   otherwise    every piece has to be lit at the same moment. White light holds every
   *                colour, so it works on any glass; coloured light only on its own. */
  const REFLECT = { '/': [1, 0, 3, 2], '\\': [3, 2, 1, 0] };   // new dir for incoming dir 0..3
  const GLASS = { r: 1, g: 2, b: 3 };
  B.COLOURS = ['white', 'red', 'green', 'blue'];
  B.mirrorParse = function (def) {
    const g = def.grid, h = g.length, w = g[0].length;
    const P = { w, h, g: g.map(r => r.split('')), emit: [], mirrors: [], ice: [], glass: [], frozen: [], prisms: [], windows: [], melt: !!def.melt };
    let e = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = g[y][x], i = y * w + x;
      if (c === 'E') P.emit.push({ i, d: 'URDL'.indexOf((def.emit || 'R')[e++] || 'R') });
      else if (c === '/' || c === '\\') P.mirrors.push(i);
      else if (c === 'I' || c === 'i' || GLASS[c]) { if (c !== 'i') P.frozen.push(P.ice.length); P.ice.push(i); P.glass.push(GLASS[c] || 0); }
      else if (c === '*') P.windows.push(i);
      else if (c === 'P') P.prisms.push(i);
    }
    return P;
  };
  /* m[k]: 0 '/', 1 '\'. melt: bit k set once ice k has melted. */
  B.mirrorStart = P => ({ m: P.mirrors.map(i => P.g[Math.floor(i / P.w)][i % P.w] === '/' ? 0 : 1), melt: 0 });
  B.mirrorCopy = st => ({ m: st.m.slice(), melt: st.melt });
  /* Trace every beam. beams: [{path: [cells...], col, src}] (a last entry of -1-d means it left the
   * board going that way). lit: Set of ice numbers getting light that works; bad: windows hit. */
  B.mirrorTrace = function (P, st) {
    const kind = new Map(P.mirrors.map((i, k) => [i, st.m[k] ? '\\' : '/']));
    const lit = new Set(), dim = new Set(), bad = new Set(), beams = [], seen = new Set();
    const todo = P.emit.map((em, k) => ({ i: em.i, d: em.d, col: 0, src: k }));
    while (todo.length && beams.length < 60) {
      const b = todo.shift(), path = [b.i];
      let i = b.i, d = b.d, end = 'space';
      for (;;) {
        const x = i % P.w + B.DX[d], y = Math.floor(i / P.w) + B.DY[d];
        if (x < 0 || y < 0 || x >= P.w || y >= P.h) { path.push(-1 - d); break; }
        i = y * P.w + x; path.push(i);
        const key = (i * 4 + d) * 4 + b.col; if (seen.has(key)) { end = 'loop'; break; } seen.add(key);
        let c = P.g[y][x];
        if (kind.has(i)) c = kind.get(i); else if (c === 'F') c = '/'; else if (c === 'B') c = '\\';
        if (c === '#' || c === 'E') { end = 'rock'; break; }
        const k = P.ice.indexOf(i);
        if (k >= 0) { if ((st.melt >> k) & 1) continue; (!b.col || !P.glass[k] || b.col === P.glass[k] ? lit : dim).add(k); end = 'ice'; break; }
        if (c === '*') { bad.add(i); end = 'window'; break; }
        if (c === 'P') {
          end = 'prism';
          for (const col of b.col ? [b.col] : [1, 2, 3]) todo.push({ i, d: (d + [0, 3, 0, 1][col]) % 4, col, src: b.src });
          break;
        }
        if (c === '/' || c === '\\') d = REFLECT[c][d];
      }
      beams.push({ path, col: b.col, src: b.src, end });
    }
    return { beams, lit, dim, bad };
  };
  /* Flip mirror k and let the light do its work. steps: one trace for each layer of ice that goes,
   * [{trace, melted: [ice numbers]}]; the last step has nothing left to melt. */
  B.mirrorSettle = function (P, st) {
    const steps = [];
    for (;;) {
      const trace = B.mirrorTrace(P, st), melted = P.melt && !trace.bad.size ? [...trace.lit] : [];
      steps.push({ trace, melted });
      if (!melted.length) return steps;
      melted.forEach(k => (st.melt |= 1 << k));
    }
  };
  B.mirrorFlip = function (P, st0, k) { const st = B.mirrorCopy(st0); st.m[k] = 1 - st.m[k]; return { st, steps: B.mirrorSettle(P, st) }; };
  B.mirrorWon = function (P, st) {
    if (P.melt) return P.frozen.every(k => (st.melt >> k) & 1);
    const t = B.mirrorTrace(P, st); return t.bad.size === 0 && P.frozen.every(k => t.lit.has(k));
  };
  /* Fewest flips to win, from the start or from `from`. list: mirrors to flip, in order. */
  B.mirrorSolve = function (P, from) {
    const s0 = B.mirrorCopy(from || B.mirrorStart(P)), key = s => s.melt * 65536 + s.m.reduce((a, v) => a * 2 + v, 0);
    const seen = new Map([[key(s0), null]]);
    if (B.mirrorWon(P, s0)) return { clicks: 0, list: [], states: 1 };
    let frontier = [s0], n = 0;
    while (frontier.length) {
      const nxt = []; n++;
      for (const st of frontier) for (let k = 0; k < P.mirrors.length; k++) {
        const r = B.mirrorFlip(P, st, k).st, q = key(r);
        if (seen.has(q)) continue;
        seen.set(q, { prev: key(st), k });
        if (B.mirrorWon(P, r)) { const list = []; let e, c = q; while ((e = seen.get(c))) { list.unshift(e.k); c = e.prev; } return { clicks: n, list, st: r, states: seen.size }; }
        nxt.push(r);
      }
      frontier = nxt;
    }
    return null;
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
