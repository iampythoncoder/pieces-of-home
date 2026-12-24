/* PIECES OF HOME — level search for Mend puzzles (a design aid, not part of the game).
 *   node tools/mend-search.js <spec> [tries] [seed]
 *   node tools/mend-search.js --check '<json def>'      analyse one hand-made board
 * Generates random boards for a spec, solves each one, and prints the best by
 * a score that rewards: a target solution length, many dead ends (wrong moves
 * matter), few winning first moves, few optimal solutions (one clear idea), and
 * few random-play wins. A designer then picks and tidies a board by hand. */
'use strict';
const M = require('../js/mend.js');

const SPECS = {
  // name: { region, w, h, rocks: [min, max], len: [min, max], opt, pads, open }
  brace2: { region: ['AB'], w: 6, h: 5, rocks: [2, 4], len: [4, 6] },
  side2: { region: ['A', 'B'], w: 6, h: 6, rocks: [2, 5], len: [5, 7] },
  three: { region: ['AB', 'C.'], w: 6, h: 6, rocks: [2, 5], len: [6, 9] },
  line3: { region: ['ABC'], w: 7, h: 5, rocks: [2, 5], len: [6, 9] },
  l4: { region: ['AB', 'CD'], w: 7, h: 6, rocks: [3, 6], len: [8, 12] },
  shapes3: { region: ['AAB', 'C.B'], w: 7, h: 6, rocks: [2, 6], len: [7, 11] },
  boss1: { region: ['.AB', 'CCB', 'D..'], w: 7, h: 7, rocks: [3, 7], len: [11, 16] },
  pull2: { region: ['AB'], w: 6, h: 6, rocks: [2, 5], len: [5, 8], opt: { pull: true }, needPull: true },
  pads2: { region: ['A', 'B'], w: 7, h: 6, rocks: [2, 4], pads: [1, 2], len: [5, 8] },
  // Level 1 slots
  easy2: { region: ['AB'], w: 6, h: 5, rocks: [1, 4], len: [3, 4] },
  cradle3: { region: ['ABC'], w: 7, h: 6, rocks: [2, 5], len: [6, 10], require: ['cradle'] },
  side3: { region: ['AB', '.C'], w: 7, h: 6, rocks: [2, 5], len: [7, 10], require: ['side'] },
  gb3: { region: ['A', 'B', 'C'], w: 7, h: 7, rocks: [2, 5], len: [7, 11] },
  mada3: { region: ['.A', 'BB', 'C.'], w: 7, h: 7, rocks: [2, 5], len: [8, 12] },
  mada3e: { region: ['.A', 'BB', 'C.'], w: 6, h: 6, rocks: [1, 4], len: [5, 7], require: ['side'] },
  cuba4: { region: ['AABC', '..DD'], w: 8, h: 7, rocks: [2, 6], len: [9, 14], require: ['group'] },
  japan5: { region: ['..AA', '.BB.', 'CC..', 'D...'], w: 8, h: 8, rocks: [3, 7], len: [12, 18] },
};

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function regionCells(region) {
  const cells = {};
  region.forEach((row, y) => [...row].forEach((c, x) => { if (/[A-H]/.test(c)) (cells[c] = cells[c] || []).push([x, y]); }));
  return cells;
}

function randomBoard(spec, R) {
  const { w, h } = spec, g = Array.from({ length: h }, () => Array(w).fill('.'));
  const free = () => { for (let t = 0; t < 200; t++) { const x = Math.floor(R() * w), y = Math.floor(R() * h); if (g[y][x] === '.') return [x, y]; } return null; };
  const nr = spec.rocks[0] + Math.floor(R() * (spec.rocks[1] - spec.rocks[0] + 1));
  for (let i = 0; i < nr; i++) { const p = free(); if (p) g[p[1]][p[0]] = '#'; }
  if (spec.pads) { const np = spec.pads[0] + Math.floor(R() * (spec.pads[1] - spec.pads[0] + 1)); for (let i = 0; i < np; i++) { const p = free(); if (p) g[p[1]][p[0]] = '^>v<'[Math.floor(R() * 4)]; } }
  const cells = regionCells(spec.region);
  for (const L of Object.keys(cells).sort()) {
    let placed = false;
    for (let t = 0; t < 200 && !placed; t++) {
      const tx = Math.floor(R() * (w + 2)) - 2, ty = Math.floor(R() * (h + 2)) - 2;
      if (cells[L].every(([x, y]) => { const X = tx + x, Y = ty + y; return X >= 0 && Y >= 0 && X < w && Y < h && g[Y][X] === '.'; })) {
        cells[L].forEach(([x, y]) => { g[ty + y][tx + x] = L; }); placed = true;
      }
    }
    if (!placed) return null;
  }
  const s = free(); if (!s) return null; g[s[1]][s[0]] = 'S';
  return { grid: g.map(r => r.join('')), region: spec.region, open: !!spec.open };
}

/* How many different shortest solutions; and how often random play wins. */
function countOptimal(P, opt, best) {
  if (!best) return 0;
  const moves = M.moveList(opt, P);
  let layer = new Map([[M.key(M.start(P)), { st: M.start(P), n: 1 }]]), seen = new Set(layer.keys()), wins = 0;
  for (let d = 0; d < best; d++) {
    const next = new Map();
    for (const { st, n } of layer.values()) for (const [dd, kind] of moves) {
      const r = M.move(P, st, dd, kind, opt); if (!r.ok) continue;
      const k = M.key(r.st);
      if (seen.has(k) && !next.has(k)) continue;
      const e = next.get(k); if (e) e.n += n; else next.set(k, { st: r.st, n });
    }
    for (const k of next.keys()) seen.add(k);
    layer = next;
  }
  for (const { st, n } of layer.values()) if (M.won(P, st)) wins += n;
  return wins;
}
function randomPlay(P, opt, best, tries, R) {
  const moves = M.moveList(opt, P); let wins = 0;
  for (let t = 0; t < tries; t++) {
    let st = M.start(P);
    for (let i = 0; i < best * 3; i++) {
      const [d, kind] = moves[Math.floor(R() * moves.length)];
      const r = M.move(P, st, d, kind, opt); if (r.ok) st = r.st;
      if (M.won(P, st)) { wins++; break; }
    }
  }
  return wins / tries;
}

function evaluate(def, spec, R) {
  let P; try { P = M.parse(def); } catch (e) { return null; }
  if (M.won(P, M.start(P))) return null;
  const opt = spec.opt || {};
  const a = M.analyze(P, opt, 120000);
  if (!a.solvable || a.capped) return null;
  if (a.best < spec.len[0] || a.best > spec.len[1]) return null;
  if (spec.needPull && M.solve(P, {}, null, 60000)) return null;
  // No welds already lined up at the start.
  if (M.groups(P, M.start(P)).list.length < P.pieces.length) return null;
  const sol = M.solve(P, opt), feat = features(P, opt, sol.path);
  if ((spec.require || []).some(r => !feat.includes(r))) return null;
  const optimal = countOptimal(P, opt, a.best);
  const rand = randomPlay(P, opt, a.best, 300, R);
  const score = a.best * 2 + a.deadRatio * 12 - (a.firstGood - 1) * 2 - Math.log2(optimal) * 1.5 - rand * 30 - countRocks(def) * 0.4;
  return { def, best: a.best, states: a.states, deadRatio: a.deadRatio, firstGood: a.firstGood, firstMoves: a.firstMoves, optimal, rand, score, feat };
}
const countRocks = def => def.grid.join('').split('#').length - 1;

/* What ideas does the shortest solution use? Replays it and reads the animation.
 *   cradle  momentum passed through a piece that didn't move
 *   side    a weld made by sliding alongside a partner (perpendicular to the seam)
 *   head    a weld made by sliding straight into a braced partner
 *   group   a welded group slid as one
 *   pull    the tractor was used
 *   pad     a slide was turned by a mascon pad */
function features(P, opt, path) {
  const f = new Set(); let st = M.start(P);
  const rel = {}; P.pairs.forEach(([i, j]) => { const a = P.pieces[i], b = P.pieces[j]; const v = a.cells.some(c => b.cells.some(d => c[0] === d[0] && Math.abs(c[1] - d[1]) === 1)); rel[a.id + b.id] = rel[b.id + a.id] = v ? 'v' : 'h'; });
  for (const [d, kind] of path) {
    const r = M.move(P, st, d, kind, opt);
    if (kind === 'pull') f.add('pull');
    r.anim.forEach((a, k) => {
      if (a.body === 'group' && a.steps === 0 && r.anim[k + 1] && r.anim[k + 1].body === 'group') f.add('cradle');
      if (a.body === 'group' && a.steps > 0 && a.pieces.length > 1) f.add('group');
      if (a.way.length) f.add('pad');
    });
    const last = r.anim.filter(a => a.body === 'group' && a.steps > 0).pop();
    for (const [x, y] of r.welds || []) {
      if (!last) continue;
      const horiz = last.dir % 2 === 1;
      f.add((rel[x + y] === 'h') === horiz ? 'head' : 'side');
    }
    st = r.st;
  }
  return [...f];
}
/* Remove rocks the puzzle doesn't need: keeps the board clean. A rock goes if
 * the puzzle without it is still solvable at least as long, with the same ideas. */
function prune(def, spec) {
  const opt = spec.opt || {};
  let cur = def, P = M.parse(cur), base = M.analyze(P, opt, 120000), feat = features(P, opt, M.solve(P, opt).path).sort().join();
  for (let changed = true; changed;) {
    changed = false;
    for (let y = 0; y < cur.grid.length && !changed; y++) for (let x = 0; x < cur.grid[y].length && !changed; x++) {
      if (cur.grid[y][x] !== '#') continue;
      const g = cur.grid.slice(); g[y] = g[y].slice(0, x) + '.' + g[y].slice(x + 1);
      const d2 = Object.assign({}, cur, { grid: g }), P2 = M.parse(d2), a = M.analyze(P2, opt, 120000);
      if (!a.solvable || a.capped || a.best < base.best) continue;
      if (spec.needPull && M.solve(P2, {}, null, 60000)) continue;
      const f2 = features(P2, opt, M.solve(P2, opt).path).sort().join();
      if ((spec.require || []).some(r => !f2.includes(r))) continue;
      cur = d2; changed = true;
    }
  }
  return cur;
}

function show(r) {
  const P = M.parse(r.def), sol = M.solve(P, (SPECS[r.spec] && SPECS[r.spec].opt) || r.opt || {});
  console.log(`[${(r.feat || []).join(' ')}] score ${r.score.toFixed(1)}  best ${r.best}  states ${r.states}  dead ${(r.deadRatio * 100).toFixed(0)}%  good first moves ${r.firstGood}/${r.firstMoves}  optimal solutions ${r.optimal}  random wins ${(r.rand * 100).toFixed(1)}%`);
  console.log('  ' + r.def.grid.join('\n  '));
  console.log('  solution: ' + sol.path.map(([d, k]) => (k === 'push' ? '' : k + ' ') + '↑→↓←'[d]).join(' '));
  console.log('  ' + JSON.stringify({ grid: r.def.grid, region: r.def.region }));
}

if (require.main === module) {
  const arg = process.argv[2];
  if (arg === '--check') {
    const def = JSON.parse(process.argv[3]), opt = def.opt || {};
    const r = evaluate(def, { len: [0, 99], opt }, rng(1)) || { def, score: 0, best: 0, states: 0, deadRatio: 0, firstGood: 0, firstMoves: 0, optimal: 0, rand: 0 };
    r.opt = opt; show(r);
    const a = M.analyze(M.parse(def), opt); console.log('  ', a);
  } else {
    const spec = SPECS[arg]; if (!spec) { console.log('Specs: ' + Object.keys(SPECS).join(', ')); process.exit(1); }
    const tries = +process.argv[3] || 3000, R = rng(+process.argv[4] || 1), found = [];
    for (let t = 0; t < tries; t++) {
      const def = randomBoard(spec, R); if (!def) continue;
      const r = evaluate(def, spec, R); if (r) { r.spec = arg; found.push(r); }
    }
    found.sort((a, b) => b.score - a.score);
    console.log(`${found.length} solvable candidates from ${tries} tries\n`);
    found.slice(0, +process.argv[5] || 6).forEach(r => {
      const d2 = prune(r.def, spec);
      const r2 = d2 === r.def ? r : (evaluate(d2, Object.assign({}, spec, { len: [0, 99] }), rng(2)) || r);
      r2.spec = arg; show(r2);
    });
  }
}
module.exports = { evaluate, show, SPECS, features, prune };
