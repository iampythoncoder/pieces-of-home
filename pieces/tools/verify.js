/* PIECES OF HOME — proves every puzzle can be solved.
 *   node tools/verify.js            (all puzzles)
 *   node tools/verify.js japan      (one puzzle)
 * Grid puzzles are solved by search (fewest moves). Flying puzzles are flown
 * by a simple autopilot using the game's real rules (js/flight.js), or
 * searched over burn angles and release times. Conversations are solved with
 * their own rules, then attacked with random clicks, which must not win. */
'use strict';
const P = require('../js/physics.js');
const B = require('../js/boards.js');
const M = require('../js/mend.js');
const F = require('../js/flight.js');
const W = require('../js/puzzles.js');
let C = null; try { C = require('../js/content.js'); } catch (e) { /* content not written yet */ }
const K = require('../js/campaign.js');
const only = process.argv[2];
let fails = 0;
const ok = (c, msg) => { console.log((c ? '  ✓ ' : '  ✗ ') + msg); if (!c) fails++; };
const f1 = x => (Math.round(x * 10) / 10).toFixed(1);
const DT = P.DT;
const rookie = { thrusters: 1, tractor: 1, scanner: 1, comms: 1 };
const hyp = Math.hypot;

/* ---------- autopilot ----------
 * Point the main engine along the velocity change you need. Braking happens
 * naturally: the needed change points backwards, so the tug flips round. */
function arrive(T, tx, tz, opt) {
  opt = opt || {};
  const s = T.ship, tvx = opt.tvx || 0, tvz = opt.tvz || 0;
  const mass = 1 + (T.tow ? T.tow.frag.mass : 0);
  const acc = T.prm.thrust / mass * (opt.k || 0.55);
  const dx = tx - s.x, dz = tz - s.z, d = hyp(dx, dz) || 1e-6;
  const rvx = s.vx - tvx, rvz = s.vz - tvz, rv = hyp(rvx, rvz);
  // Allow for the second or so it takes to flip round before braking.
  const room = Math.max(0, d - (opt.stopAt || 0) - rv * 0.9);
  const sp = Math.min(opt.vmax || 30, Math.sqrt(2 * acc * room), d * 1.2);
  const g = P.gravity(T.bodies, s.x, s.z);
  const dvx = (dx / d) * sp - rvx - g.ax * 0.6, dvz = (dz / d) * sp - rvz - g.az * 0.6, m = hyp(dvx, dvz);
  const want = Math.atan2(dvz, dvx), err = P.wrapA(want - s.h);
  // Small corrections behind the nose: use the retro thrusters instead of flipping.
  if (Math.abs(err) > 2.5 && m < 9) return { steer: P.clamp(P.wrapA(want + Math.PI - s.h) * 3, -1, 1), thrust: 0, retro: m > 0.4 ? Math.min(1, m / 3) : 0 };
  return { steer: P.clamp(err * 3.5, -1, 1), thrust: m > (opt.slack || 0.5) && Math.abs(err) < 0.35 ? Math.min(1, m / 4) : 0, retro: 0 };
}
function run(T, ctl, maxT) {
  let act = false;
  for (let t = 0; t < (maxT || 240) && !T.won && !T.failed; t += DT) {
    const r = ctl(T) || {};
    T.ev.length = 0;
    F.step(T, r.inp || { thrust: 0, retro: 0, steer: 0 }, DT, !!r.act);
  }
  return T;
}
/* Clamp a fragment then deliver it to a catcher. Returns a controller. */
function fetchAndDeliver(order) {
  let k = 0, wait = 0;
  return T => {
    const c = T.def.goal.catcher;
    if (wait > 0) { wait -= DT; }
    if (!T.tow) {
      const f = T.frags.find(x => x.id === order[k]) || T.frags.find(x => !x.delivered);
      if (!f || f.delivered) { k++; return {}; }
      const dd = hyp(f.x - T.ship.x, f.z - T.ship.z), rv = hyp(f.vx - T.ship.vx, f.vz - T.ship.vz);
      if (dd < f.r + 8 && rv < T.prm.clampV - 3 && wait <= 0) { wait = 0.5; return { act: true }; }
      return { inp: arrive(T, f.x, f.z, { tvx: f.vx, tvz: f.vz, stopAt: f.r + 4 }) };
    }
    const f = T.tow.frag;
    if (f.delivered) { k++; return {}; }
    // Bring the piece (not the tug) to the catcher: aim the tug a little past it.
    const ax = c.x + (c.x - f.x) * 0.0, az = c.z + (c.z - f.z) * 0.0;
    const r = arrive(T, ax, az, { vmax: 22, k: 0.4 });
    if (T.ev.some(e => e.type === 'deliver')) k++;
    return { inp: r };
  };
}

const want = id => !only || only === id;
const out = { slide: {}, relay: {}, mirror: {} };

console.log('\nMEND PUZZLES');
for (const id of W.order) {
  const p = W.puzzles[id]; if (!want(id) || p.type !== 'mend') continue;
  let Pz = null;
  try { Pz = M.parse(p); } catch (e) { ok(false, `${p.name}: board parses (${e.message})`); continue; }
  ok(!M.won(Pz, M.start(Pz)), `${p.name}: starts unsolved`);
  if (p.shared) { sharedChecks(p, Pz); continue; }
  // Everyone has PULL from the start; it also reaches far more positions, so the count is capped.
  const opt = { pull: true, brakes: 0 }, CAP = 20000;
  const a = M.solve(Pz, opt), an = M.analyze(Pz, opt, CAP);
  const AR = '↑→↓←', words = path => path.map(m => m[1] === 'scan' ? 'SCAN' : AR[m[0]] + (m[1] === 'pull' ? 'pull' : '')).join(' ');
  ok(!!a, `${p.name}: solvable${a ? ` in ${a.moves} moves (${words(a.path)})` : ''}`);
  if (a) ideaChecks(p, Pz, opt, a, words);
  if (a) console.log(an.states >= CAP ? `      over ${CAP} positions` : `      ${an.states} positions, ${Math.round(an.deadRatio * 100)}% dead ends, ${an.firstGood} of ${an.firstMoves} first moves still winnable`);
  for (const o of [{ pull: true, pullGroups: true }, { pull: true, pullGroups: true, brakes: 1 }]) { const b = M.solve(Pz, o); ok(!!b && b.moves <= (a ? a.moves : 0), `${p.name}: upgrades (${Object.keys(o).join(', ')}) never make it longer (${b ? b.moves : '?'})`); }
  ok(!!p.map && typeof p.map === 'string', `${p.name}: has a map region for its pieces`);
}

/* Each mending board has one idea of its own (vents, a loose stone, a tide, a current, quakes, a
 * hidden piece). It must matter: with it taken away the board can't be solved in the same number of
 * moves. Boards stay gentle (2 to 7 moves), don't fall to random flying, and their bonus goal can be done. */
function ideaChecks(p, Pz, opt, a, words) {
  ok(a.moves >= 2 && a.moves <= 7, `${p.name}: gentle length (${a.moves}, allowed 2 to 7)`);
  const bare = Object.assign({}, p, { grid: p.grid.map(r => r.replace(/[\^>v<o]/g, '.')) }); delete bare.lanes; delete bare.shift;
  const has = [Pz.pad.some(v => v >= 0) && 'vent', Pz.stones.length && 'loose stone', p.lanes && 'current', p.shift && p.shift.kind, /[a-z]/.test(p.grid.join('').replace(/[ov]/g, '')) && 'hidden piece'].filter(Boolean);
  ok(has.length > 0 && Array.isArray(p.idea) && !!p.idea[1], `${p.name}: has an idea of its own (${has.join(', ')}), explained in its panel`);
  if (has.includes('hidden piece')) ok(a.path.some(m => m[1] === 'scan'), `${p.name}: the hidden piece has to be scanned`);
  else { const b = M.search(M.parse(bare), opt, null, 600000, a.moves); b.run(); ok(!b.result, `${p.name}: without the ${has.join(' and ')} there is no ${a.moves}-move route`); }
  // Same start, same moves, same end: nothing on the board is left to chance.
  const play = () => { let st = M.start(Pz); for (const [d, k] of a.path) st = M.move(Pz, st, d, k, opt).st; return M.key(st); };
  ok(play() === play(), `${p.name}: the same moves always end the same way`);
  let seed = 11, wins = 0; const N = 1000, L = M.moveList(opt, Pz), rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let t = 0; t < N; t++) { let st = M.start(Pz); for (let i = 0; i < a.moves * 2; i++) { const [d, k] = L[Math.floor(rnd() * L.length)], r = M.move(Pz, st, d, k, opt); if (r.ok) st = r.st; if (M.won(Pz, st)) { wins++; break; } } }
  ok(wins / N <= 0.15, `${p.name}: random flying seldom wins (${(wins / N * 100).toFixed(1)}% in ${a.moves * 2} tries at a move)`);
  if (p.goal) { const g = p.goal.kind === 'noundo' ? a : M.solveGoal(Pz, opt, p.goal.kind, 600000); ok(!!g && g.moves <= a.moves + 3, `${p.name}: bonus goal “${p.goal.text}” can be done in ${g ? `${g.moves} (${words(g.path)})` : '?'}`); }
}

/* The campaign's shared puzzle: stock thrusters can't solve it, and each crew tool opens its own
 * route. Replaying a route with its tool taken away must break at the step the tool was for. */
function sharedChecks(p, Pz) {
  const AR = '↑→↓←', fmt = path => path.map(m => m[1] === 'brace' ? 'BRACE' : AR[m[0]] + (m[1] === 'brake' ? 'brake' : '')).join(' ');
  ok(!M.solve(Pz, {}), `${p.name}: no route with stock thrusters`);
  { const pu = M.solve(Pz, { pull: true, pullGroups: true }); ok(!pu || !!p.noPull, `${p.name}: ${pu ? `Tractor pull would solve it with no crew tool (${pu.moves} moves), so the board turns pull off (noPull)` : 'no route with the Tractor pull either'}`); }
  const routes = [['Iceland: +1 brake', { brakes: 1 }, 'brake'], ['Sri Lanka: the Plough’s brace', { brace: [p.braceTarget] }, 'brace']], ends = [];
  for (const [name, opt, tool] of routes) {
    const a = M.solve(Pz, opt);
    ok(!!a && a.path.some(m => m[1] === tool), `${p.name}, ${name}: solvable in ${a ? a.moves : '?'} (${a ? fmt(a.path) : ''})`);
    if (!a) continue;
    let st = M.start(Pz); const welds = [];
    for (const [d, k] of a.path) { const r = M.move(Pz, st, d, k, opt); welds.push(...r.welds.map(w => w.join(''))); st = r.st; }
    ends.push({ welds: welds.join('|'), at: st.tx.join(',') + '/' + st.ty.join(',') });
    const an = M.analyze(Pz, opt); console.log(`      welds ${welds.join(' then ')} · ${an.states} positions, ${an.firstGood} of ${an.firstMoves} first moves winnable`);
    // The same moves without the tool: a brake becomes a full slide, a brace is skipped.
    let s2 = M.start(Pz), broke = -1;
    a.path.forEach(([d, k], i) => {
      if (k === 'brace') return;
      const r = M.move(Pz, s2, d, k === 'brake' ? 'push' : k, {});
      if (broke < 0 && (!r.ok || r.st.tug !== stAt(Pz, a.path, opt, i).tug || r.st.tx.join() + r.st.ty.join() !== stAt(Pz, a.path, opt, i).tx.join() + stAt(Pz, a.path, opt, i).ty.join())) broke = i;
      if (r.ok) s2 = r.st;
    });
    ok(!M.won(Pz, s2) && broke >= 0, `${p.name}, ${name}: the same moves without the ${tool} fail (first different at move ${broke + 1}: ${a.path[broke] ? fmt([a.path[broke]]) : '?'})`);
  }
  // The brace's decisive impact: play the brace route to its last move, release the brace, push.
  {
    const ob = { brace: [p.braceTarget] }, a = M.solve(Pz, ob), last = a.path[a.path.length - 1], before = stAt(Pz, a.path, ob, a.path.length - 2);
    const held = M.move(Pz, before, last[0], last[1], ob), loose = M.move(Pz, Object.assign(M.copy(before), { br: 0 }), last[0], last[1], {});
    const k = Pz.letters.indexOf(p.braceTarget), moved = loose.st.tx[k] !== before.tx[k] || loose.st.ty[k] !== before.ty[k];
    ok(M.won(Pz, held.st) && held.anim.some(x => x.hit === 'brace') && !M.won(Pz, loose.st) && moved, `${p.name}: at the final impact the braced cape holds and welds; released, the same push knocks it ${moved ? 'off' : '?'} and nothing welds`);
  }
  if (ends.length === 2) ok(ends[0].at !== ends[1].at, `${p.name}: the two routes finish in different places`);
  // Every state a player can reach here is solvable (Thrusters 2 adds a brake to either choice).
  for (const opt of [{ brakes: 2 }, { brakes: 1, brace: [p.braceTarget] }]) { const a = M.solve(Pz, opt); ok(!!a, `${p.name}: solvable with ${JSON.stringify(opt)} in ${a ? a.moves : '?'}`); }
}
function stAt(Pz, path, opt, i) { let st = M.start(Pz); for (let j = 0; j <= i; j++) st = M.move(Pz, st, path[j][0], path[j][1], opt).st; return st; }

// Flight school sits outside the 28 pieces: following the coach's steps, in order, must weld it,
// and no step may be refused (the tutorial forces exactly these moves).
if (W.puzzles.training) {
  const p = W.puzzles.training, Pz = M.parse(p), opt = { pull: true, brakes: 0 };
  let st = M.start(Pz), allOk = true;
  ok(!M.won(Pz, st), `${p.name}: starts unsolved`);
  p.coach.forEach((c, i) => { const r = M.move(Pz, st, c.d, c.kind, opt); if (!r || !r.ok) { allOk = false; return; } st = r.st; if (i < p.coach.length - 1 && M.won(Pz, st)) allOk = false; });
  ok(allOk && M.won(Pz, st), `${p.name}: the ${p.coach.length} coached moves weld it, and only the last one finishes`);
  const a = M.solve(Pz, opt);
  ok(!!a && a.moves === p.coach.length, `${p.name}: no shorter route skips a lesson (best ${a ? a.moves : '?'})`);
  ok(!M.solve(Pz, {}), `${p.name}: can't be finished without PULL`);
  ok(p.coach.every(c => c.watch && c.after && c.text && c.nudge) && p.coach.some(c => c.kind === 'push') && p.coach.some(c => c.kind === 'pull' && c.on && c.needPull), `${p.name}: every step is explained, and both push and pull are shown`);
}

console.log('\nGRID PUZZLES');
/* How often blind play wins: 3000 tries of twice the best move count, same dice every run. */
const luck = (start, moves, won, n) => { let seed = 7, w = 0; const d = k => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * k); }; for (let i = 0; i < 3000; i++) { let st = start(); for (let k = 0; k < n; k++) { st = moves(st, d); if (won(st)) { w++; break; } } } return w / 30; };
for (const id of W.order) {
  const p = W.puzzles[id]; if (!want(id)) continue;
  if (p.type === 'slide') {
    const Pz = B.slideParse(p);
    const a = B.slideSolve(Pz, true);   // everyone has PULL
    ok(!!a, `${p.name}: solvable${a ? ` in ${a.moves} moves (${a.path.join(', ')})` : ''}`);
    { const b = B.slideSolve(Pz, false); console.log(`      without pull: ${b ? b.moves + ' moves' : 'impossible'}`); if (p.magnet) ok(!b, `${p.name}: really needs PULL`); }
    if (p.needs && p.needs.tractor) { const b = B.slideSolve(Pz, false); ok(!b, `${p.name}: really needs PULL`); }
    if (a) {
      ok(a.moves >= 4 && a.moves <= 7, `${p.name}: gentle, 4 to 7 moves`);
      // Replay the best plan with this board's own rule taken away: it must not work any more.
      const plain = Object.assign({}, p, { ridge: undefined, train: false, grid: p.grid.map(q => q.replace(/[123NZ]/g, 'x').replace(/n/g, 'o').replace(/s/g, 'o')) }), Q = B.slideParse(plain);
      let q = B.slideStart(Q), real = B.slideStart(Pz);
      for (const m of a.list) { q = B.slideMove(Q, q, m.d, m.pull).st; real = B.slideMove(Pz, real, m.d, m.pull).st; }
      ok(B.slideWon(Pz, real) && !B.slideWon(Q, q), `${p.name}: the best plan works, and only because of the board's own rule`);
      let front = [B.slideStart(Pz)], dead = 0; const seen = new Set();
      for (let n = 0; n < 3; n++) { const nx = []; for (const t of front) for (let d = 0; d < 4; d++) for (const pull of [false, true]) { const m = B.slideMove(Pz, t, d, pull), key = m.ok && B.slideKey(Pz, m.st); if (!m.ok || seen.has(key)) continue; seen.add(key); if (!B.slideSolve(Pz, true, 400000, m.st, a.moves * 2 + 4)) dead++; nx.push(m.st); } front = nx; }
      ok(!dead, `${p.name}: no dead ends in the first 3 moves (${seen.size} positions)`);
      const l = luck(() => B.slideStart(Pz), (t, d) => B.slideWon(Pz, t) ? t : B.slideMove(Pz, t, d(4), d(2) === 1).st, t => B.slideWon(Pz, t), a.moves * 2);
      ok(l < 5, `${p.name}: random moves win ${f1(l)}% of the time`);
    }
  } else if (p.type === 'relay') {
    const Pz = B.relayParse(p);
    ok(!B.relayWon(Pz, B.relayStart(Pz)), `${p.name}: starts unsolved`);
    const a = B.relaySolve(Pz, 16);
    ok(!!a && a.clicks === p.par, `${p.name}: solvable in ${a ? a.clicks : '?'} clicks (par in data: ${p.par})`);
    if (p.power && a) {
      const far = B.relayParse(Object.assign({}, p, { power: 99 })), b = B.relaySolve(far, 16);
      ok(b && b.clicks < a.clicks, `${p.name}: the fading signal matters (${b ? b.clicks : '?'} clicks if it never faded)`);
      const l = luck(() => B.relayStart(Pz), (t, d) => { const i = Pz.turn[d(Pz.turn.length)], u = t.slice(); u[i]++; return u; }, t => B.relayWon(Pz, t), a.clicks * 2);
      ok(l < 5, `${p.name}: random turns win ${f1(l)}% of the time`);
    }
  } else if (p.type === 'mirror') {
    const Pz = B.mirrorParse(p);
    ok(!B.mirrorWon(Pz, B.mirrorStart(Pz)), `${p.name}: starts unsolved`);
    const a = B.mirrorSolve(Pz);
    ok(!!a && a.clicks >= 4 && a.clicks <= 5, `${p.name}: solvable in ${a ? a.clicks : '?'} flips`);
    if (a) {
      let t = B.mirrorStart(Pz); for (const k of a.list) t = B.mirrorFlip(Pz, t, k).st;
      ok(B.mirrorWon(Pz, t), `${p.name}: the best plan works when played flip by flip`);
      const off = p.melt ? Object.assign({}, p, { melt: false }) : Object.assign({}, p, { grid: p.grid.map(q => q.replace('P', '.')) });
      ok(!B.mirrorSolve(B.mirrorParse(off)), `${p.name}: impossible without ${p.melt ? 'melting' : 'the prism'}`);
      const all = new Map([[JSON.stringify(B.mirrorStart(Pz)), B.mirrorStart(Pz)]]); for (const q of all.values()) Pz.mirrors.forEach((_, k) => { const r = B.mirrorFlip(Pz, q, k).st, key = JSON.stringify(r); if (!all.has(key)) all.set(key, r); });
      const dead = [...all.values()].filter(q => !B.mirrorSolve(Pz, q)).length;
      ok(!dead, `${p.name}: no dead ends (${dead} of ${all.size} positions)`);
      const l = luck(() => B.mirrorStart(Pz), (q, d) => B.mirrorFlip(Pz, q, d(Pz.mirrors.length)).st, q => B.mirrorWon(Pz, q), a.clicks * 2);
      ok(l < 20, `${p.name}: random flips win ${f1(l)}% of the time`);
    }
  } else if (p.type === 'fit') {
    const Pz = B.fitParse(p);
    const sols = B.fitSolve(Pz, 5);
    ok(sols.length === 1, `${p.name}: exactly one way to fit the pieces (${sols.length} found)`);
    const st = { placed: Pz.pieces.map(() => null) };
    ok(!B.fitWon(Pz, st), `${p.name}: starts unsolved`);
  }
}

console.log('\nFLYING PUZZLES');
/* Every flight below is won by an autopilot pressing only the player's keys (thrust, brake,
 * turn, E), at the lowest ship ranks, then again fully upgraded. */
const ace = { thrusters: 3, tractor: 3, scanner: 3, comms: 1 };
if (want('aroundback')) {
  const p = W.puzzles.aroundback, moon = W.bodies.find(b => b.id === 'moon'), buoy = p.buoys[0];
  // Hold thrust. Aim into each skim ring, wait for the wanted charge, then steer for the gate.
  const fly = (stats, c0, late, skim) => {
    const T = F.make(p, W, stats); let lit = 0;
    return run(T, T => {
      const s = T.ship, g = p.gates[T.leg] || T.frags[0], b = [moon, buoy][T.leg], toGate = P.wrapA(Math.atan2(g.z - s.z, g.x - s.x) - s.h);
      let steer = 0;
      if (T.leg >= 2 || !skim || T.slings > T.cp.slings) steer = toGate * 3;
      else if (s.charge > 0) { lit = s.charge >= (T.leg ? 0.28 : c0) ? lit + DT : 0; if (lit > late && Math.abs(toGate) < 1.4) steer = toGate * 3; }
      else { const d = hyp(b.x - s.x, b.z - s.z), off = b.R + b.band * 0.45; if (d > off) steer = P.wrapA(Math.atan2(b.z - s.z, b.x - s.x) + (T.leg ? 1 : -1) * Math.asin(off / d) - s.h) * 3; }
      return { inp: { thrust: 1, retro: 0, steer: P.clamp(steer, -1, 1) } };
    }, 60);
  };
  for (const [name, st] of [['rank 1', rookie], ['rank 3', ace]]) {
    const all = []; for (const c of [0.28, 0.45, 0.6, 1]) for (const late of [0, 0.15, 0.3]) all.push(fly(st, c, late, true));
    const won = all.filter(T => T.won), t = won.map(T => T.t).sort((a, b) => a - b);
    ok(won.length >= 10, `Around the Back, ${name}: ${won.length} of 12 slingshot plans catch the piece, ${f1(t[0])}–${f1(t[t.length - 1])}s, ${all.filter(T => T.won && !T.retries).length} with no retry`);
    ok(won.every(T => T.slings >= 2), `Around the Back, ${name}: every win uses both slingshots`);
    ok(all.some(T => T.won && T.gold), `Around the Back, ${name}: the gold goal (purple round the Moon) can be reached`);
    const slow = fly(st, 0, 0, false); ok(!slow.won && slow.retries > 0, `Around the Back, ${name}: flying straight at the gates never works (${slow.retries} tries)`);
    // The engine's limit is below every gate, whatever the rank.
    const T = F.make(Object.assign({}, p, { bodies: [], buoys: [], gates: null, goal: {} }), W, st); let top = 0; run(T, T => { top = Math.max(top, T.ship.speed); return { inp: { thrust: 1, retro: 0, steer: 0 } }; }, 12);
    ok(top < p.gates[0].need - 10 && top < p.run.v, `Around the Back, ${name}: the engine tops out at ${f1(top / 10)} km/s; the gates need ${p.gates.map(g => f1(g.need / 10)).join(' and ')}`);
  }
}
for (const id of ['bendit', 'coreshard']) if (want(id)) {
  const p = W.puzzles[id];
  p.stages.forEach((_, i) => {
    const d = F.beaconStage(p, i), n = d.pads.length, good = [], combos = [];
    const pick = (from, c) => { combos.push(c); if (c.length < d.maxBeacons) for (let a = from; a < n; a++) pick(a + 1, c.concat([a])); };
    pick(0, []);
    for (const c of combos) if (F.beaconRun(d, W, c, 1 / 60, false).ok) good.push(c);
    ok(good.length >= 1 && good.length <= 2 && good.every(c => c.length === d.maxBeacons), `${p.name}, stage ${i + 1}: ${good.length} of ${combos.length} beacon choices work (pads ${good.map(c => c.map(x => x + 1).join('+')).join(', ')}), using all ${d.maxBeacons}`);
    ok(good.every(c => F.beaconRun(d, W, c, 1 / 30, false).ok), `${p.name}, stage ${i + 1}: the preview line and the real launch agree`);
  });
}
if (want('dynamo')) {
  const D = require('../js/dynamo.js'), p = W.puzzles.dynamo, N = D.SLOTS;
  p.stages.forEach((s, i) => {
    const t = D.table(s), n0 = D.left(s, D.start(s), t), name = `${p.name}, stage ${i + 1}`;
    ok(n0 >= 2 && n0 <= 8, `${name}: solvable, in ${n0} turns at best`);
    ok(t.every(v => v >= 0), `${name}: no position is a dead end (all ${t.length} can still be solved)`);
    let rot = D.start(s), k = 0, h; while ((h = D.hint(s, rot, t)) && k < 40) { rot = D.turn(s, rot, h.ring, h.dir); k++; }
    ok(D.won(s, rot) && k === n0, `${name}: following the hints lights every lamp in ${k} turns`);
    if (s.drag) { const free = Object.assign({}, s, { drag: false }); let r = D.start(s), q = D.start(s), g; const tt = D.table(free); while ((g = D.hint(free, q, tt))) { q = D.turn(free, q, g.ring, g.dir); r = D.turn(s, r, g.ring, g.dir); } ok(!D.won(s, r), `${name}: ignoring the drag doesn't solve it`); }
    let seed = 5, w = 0; const d = m => { seed = seed * 16807 % 2147483647; return seed % m; };
    for (let a = 0; a < 3000; a++) { let r = D.start(s); for (let b = 0; b < n0 * 2; b++) { r = D.turn(s, r, d(s.rings.length), d(2) ? 1 : -1); if (D.won(s, r)) { w++; break; } } }
    ok(w / 3000 <= (i ? 0.1 : 0.4), `${name}: random turning seldom wins (${(w / 30).toFixed(1)}%)`);
    ok(s.lamps.every(l => l >= 0 && l < N) && new Set(s.lamps).size === s.lamps.length && s.rings.every(r => new Set(r.map(x => x[0])).size === r.length && new Set(r.map(x => x[1])).size === r.length), `${name}: no two channels share an end`);
  });
  console.log(`      ★★★ in ${D.par(p) + p.extra} turns (best ${D.par(p)})`);
}
if (want('smash')) {
  const Z = require('../js/smash.js'), p = W.puzzles.smash;
  p.stages.forEach((d, i) => {
    const name = `Break It Out, stage ${i + 1}`, N = 180; let good = 0;
    for (let k = 0; k < N; k++) { if (Z.won(Z.play(Z.start(d), (k / (N - 1) - 0.5) * 2.4))) good++; }
    ok(good / N >= 0.15, `${name}: one throw wins from ${Math.round(good / N * 100)}% of angles`);
    const s0 = Z.start(d), h = Z.hint(s0, 90); ok(h && Z.won(Z.play(s0, h.a)), `${name}: the hint's throw wins`);
    // Throwing anywhere at all, as many times as it takes, always gets there in the end.
    let seed = 3, most = 0, sum = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, T = 60;
    for (let t = 0; t < T; t++) { let s = Z.start(d), n = 0; while (!Z.won(s) && n < 60) { s = Z.play(s, (rnd() - 0.5) * 2.4); n++; } most = Math.max(most, n); sum += n; }
    ok(most < 60, `${name}: random throws always finish (${(sum / T).toFixed(1)} on average, ${most} at worst)`);
  });
}
if (want('gap')) {
  const p = W.puzzles.gap, win = { SG: {} }; new Function('window', 'document', require('fs').readFileSync(__dirname + '/../js/earthmap.js', 'utf8'))(win, {}); const co = n => win.SG.EarthMap.coast(n, 1);
  ok(p.rows.every(r => r[1].length >= 1 && r[1].length <= 2 && r[1].every(k => k !== r[0] || (r[2] && r[2].flip))), 'Into the Crack: every row has one right gate and one or two wrong ones');
  ok(p.rows.every(r => [r[0], ...r[1]].every(k => (co(k) || []).length > 8)), 'Into the Crack: every gate is a real coastline from the map');
}
if (want('lights')) {
  const { L } = require('../js/globerules.js'), p = W.puzzles.lights;
  p.stages.forEach((s, i) => {
    const name = `City Lights, stage ${i + 1}`, st = L.starts(s), ids = Object.keys(s.cities);
    ok(st.length >= 1 && st.length < ids.length, `${name}: ${s.wires.length} cables, winnable from ${st.length} of ${ids.length} cities`);
    let q = L.start(), n = 0, h; while (!L.won(s, q) && n++ < 60) { h = L.hint(s, q); q = h.start ? { path: [h.start], used: [] } : L.draw(q, h); }
    ok(L.won(s, q) && n === s.wires.length + 1, `${name}: following the hints lights every cable once`);
    let seed = 9; const d = n => { seed = seed * 16807 % 2147483647; return seed % n; };
    let w = 0, back = true; for (let k = 0; k < 2000; k++) { let r = { path: [ids[d(ids.length)]], used: [] }, m; while ((m = L.moves(s, r)).length) r = L.draw(r, m[d(m.length)]); if (L.won(s, r)) w++; else if (k < 60) { const g = L.hint(s, r); if (!g.back && !g.restart) back = false; } }
    ok(w / 2000 < [0.5, 0.25, 0.1][i] && back, `${name}: random drawing wins ${(w / 20).toFixed(0)}% of the time, and a dead end always gets a way back`);
  });
}
if (want('wind')) {
  const G = require('../js/globerules.js'), p = W.puzzles.wind;
  p.stages.forEach((s, i) => {
    const name = `The Long Wind, stage ${i + 1}`, a = G.W.wins(s), n0 = G.W.left(s, G.W.start(s), a);
    ok(a.length === 1 && n0 >= 2, `${name}: 1 of ${1 << s.storms.length} settings works, ${n0} flips from the start`);
    ok(a[0] && a[0].every((v, k) => !G.W.won(s, a[0].map((x, j) => j === k ? -x : x))), `${name}: every storm matters`);
    ok(a[0] && s.streams.every((m, k) => G.W.trace(Object.assign({}, s, { streams: s.streams.map(q => Object.assign({}, q, { r: q.r * 0.6 })) }), a[0], k).hit), `${name}: the winning stream lands well inside its target`);
    let v = G.W.start(s), k = 0, h; while ((h = G.W.hint(s, v, a)) && k++ < 20) v[h.storm] *= -1; ok(G.W.won(s, v) && k === n0, `${name}: following the hints wins in ${k} flips`);
  });
}
if (want('letgo')) {
  const p = W.puzzles.letgo;
  p.stages.forEach((st, i) => {
    const T = F.make(p, W, rookie); T.st = st; const wins = [], span = st.catcher.move ? 36 : 2 * Math.PI / Math.abs(st.w), r = p.sling.R + 9;
    for (let t = 0; t < span; t += 1 / 60) {
      const a = st.w * t + 1, f = { x: p.sling.cx + Math.cos(a) * r, z: p.sling.cz + Math.sin(a) * r, vx: -Math.sin(a) * r * st.w, vz: Math.cos(a) * r * st.w };
      if (F.slingRun(T, f, t).ok) { const g = wins[wins.length - 1]; if (g && t - g[1] < 0.03) g[1] = t; else wins.push([t, t]); }
    }
    const w = wins.map(g => g[1] - g[0]);
    ok(wins.length && Math.max(...w) >= 0.45 && Math.min(...w) >= 0.4, `Let Go Now, "${st.title}": let go within ${w.map(x => x.toFixed(2)).join(' / ')}s, one turn every ${f1(2 * Math.PI / Math.abs(st.w))}s`);
  });
  // Press E a human moment after the line turns gold; also try letting go at once, to check a miss costs only that throw.
  const play = (react, early) => { let gold = 0, k = 0; const T = F.make(p, W, rookie); return run(T, T => { if (!T.tow) { gold = 0; return {}; } if (early && !T.tries) return { act: true }; if (k++ % 2) return {}; gold = F.slingRun(T, T.tow.frag, T.t).ok ? gold + 2 * DT : 0; return { act: gold > react }; }, 120); };
  const T = play(0.25, false); ok(T.won && T.tries === 3, `Let Go Now: reacting 0.25 s after the line turns gold lands all three in ${T.tries} throws (${f1(T.t)}s)`);
  const M = play(0.2, true); ok(M.won && M.tries === 4 && M.retries === 1, `Let Go Now: a wild first throw only costs that throw (${M.tries} throws in all)`);
}
if (want('rhythm')) {
  const p = W.puzzles.rhythm, x0 = p.at.x, st = p.pads.map(q => q.z), home = p.goal.catcher.z;
  const stops = [st[0], st[1], p.frags[0].z + 9, st[1], st[0], home], from = [p.start.z, st[0], st[1], p.frags[0].z + 9, st[1], st[0]];
  // How long do the lamps stay green for each crossing?
  for (const [name, stats] of [['rank 1', rookie], ['rank 3', ace]]) {
    const T = F.make(p, W, stats), green = from.map((z, leg) => {
      T.ship.z = z; T.leg = leg; T.tow = leg >= 3 ? { frag: T.frags[0] } : null; let r = 0, m = 0; const L = F.beatLen(T);
      for (let t = 0; t < 12; t += 0.05) { T.beat = t / L; r = F.goNow(T) ? r + 0.05 : 0; m = Math.max(m, r); } return m;
    });
    ok(Math.min(...green) >= 1.1, `Rock Rhythm, ${name}: the lamps stay green ${green.map(f1).join(' / ')}s on the six crossings`);
  }
  // React a quarter second after green, then fly straight to the next stop. `crash`: first charge ahead without looking.
  const fly = (stats, crash) => {
    let go = false, leg = -1, seen = 0; const T = F.make(p, W, stats);
    return run(T, T => {
      const s = T.ship, f = T.frags[0];
      if (T.leg !== leg) { leg = T.leg; go = false; seen = 0; }
      if (crash && !T.retries) return { inp: { thrust: 0, retro: 0, steer: 0, ...arrive(T, x0, p.lanes[0].z, { vmax: 14 }) } };
      if (!T.tow && T.leg >= 2 && hyp(f.x - s.x, f.z - s.z) < f.r + 12 && s.speed < 9) return { act: true };
      if (!go) { seen = Math.abs(P.wrapA((T.leg >= 3 ? 1 : -1) * Math.PI / 2 - s.h)) < 0.1 && F.goNow(T) ? seen + DT : 0; if (seen > 0.25) go = true; else return { inp: Math.abs(s.x - x0) > 6 || s.speed > 3 ? arrive(T, x0, from[T.leg], { vmax: 6 }) : { thrust: 0, retro: 0, steer: P.clamp(P.wrapA((T.leg >= 3 ? 1 : -1) * Math.PI / 2 - s.h) * 3, -1, 1) } }; }
      // Full thrust until the rows are behind, then brake for the next stop.
      const dir = T.leg >= 3 ? 1 : -1, rows = p.lanes.some(q => (q.z - s.z) * dir > -13 && (stops[T.leg] - q.z) * dir > 0);
      if (rows) return { inp: { thrust: 1, retro: 0, steer: P.clamp((P.wrapA(dir * Math.PI / 2 - s.h) + (s.x - x0) * 0.02 * dir) * 3, -1, 1) } };
      return { inp: s.speed > 12 ? { thrust: 0, retro: 1, steer: 0 } : arrive(T, x0, stops[T.leg], { vmax: 12, k: 0.5 }) };
    }, 240);
  };
  for (const [name, stats] of [['rank 1', rookie], ['rank 3', ace]]) { const T = fly(stats); ok(T.won && !T.retries && T.hits === 0, `Rock Rhythm, ${name}: crossing on green brings the piece home in ${f1(T.t)}s with ${T.hits} hit(s)`); }
  const T = fly(rookie, true); ok(T.won && T.retries === 1, `Rock Rhythm: after crashing out it restarts at a checkpoint and can still be won (${T.retries} retry, ${f1(T.t)}s)`);
}
if (want('heavy')) {
  const p = W.puzzles.heavy, answers = [];
  p.stages.forEach((st, i) => {
    const T = F.make(p, W, rookie); T.st = st; T.bodies = P.prepBodies(st.buoys || []); T.phys = { bodies: T.bodies, grid: null };
    let best = null; const wide = [0.4, 0.7, 1].map(pow => {
      let run = 0, b = 0, at = 0; for (let k = 0; k < 720; k++) { const o = F.cueRun(T, k * Math.PI / 360 - Math.PI, pow), good = o.ok && (i === 0 || o.banks >= 1); if (good) { run++; if (run > b) { b = run; at = (k - run / 2 + 0.5) / 2 - 180; } } else run = 0; }
      if (pow === 0.7) best = at; return b / 2;
    });
    answers.push(best);
    ok(Math.min(...wide) >= 7, `Heavy Lift, "${st.title}": aim window ${wide.map(x => x + '°').join(' / ')} at low / middle / full power (about ${f1(best)}°)`);
    let direct = 0; if (i) for (let k = 0; k < 360; k++) { const o = F.cueRun(T, k * Math.PI / 180, 0.7); if (o.ok && !o.banks) direct++; }
    if (i) ok(direct === 0, `Heavy Lift, "${st.title}": no shot goes in without a bank`);
  });
  const play = first => { const T = F.make(p, W, rookie); return run(T, T => {
    const q = T.cue; if (q.mode !== 'aim' || T.pause > 0) return {};
    const e = P.wrapA((answers[T.stage] + (first && !T.tries ? 40 : 0)) * Math.PI / 180 - q.a);
    if (!q.on && Math.abs(e) > 0.01) return { inp: { steer: P.clamp(e * 6, -1, 1), thrust: 0, retro: 0 } };
    return { inp: { steer: 0, retro: 0, thrust: q.armed && q.pow < 0.7 ? 1 : 0 } };
  }, 120); };
  const A1 = play(false), A2 = play(true);
  ok(A1.won && A1.tries === 3, `Heavy Lift: three shots, three hits with the keys (${f1(A1.t)}s)`);
  ok(A2.won && A2.tries === 4, `Heavy Lift: a missed shot only costs that shot (${A2.tries} shots)`);
  const T3 = run(F.make(p, W, ace), T => {
    if (T.pause > 0) return {}; if (T.cue.mode === 'aim') return { act: true };
    // Go round the boulder on the open side, then to the catcher.
    const s = T.ship, c = T.st.catcher, k = (T.st.boulders || [])[0]; let g = c;
    if (k && s.x < k.x + 10) g = { x: k.x + 14, z: k.z - k.r - 22 };
    return { inp: arrive(T, g.x, g.z, { vmax: 16, k: 0.35 }) };
  }, 240);
  ok(T3.won, `Heavy Lift: with Tractor 3 you can clamp the shard and tow it instead (${f1(T3.t)}s)`);
}
if (want('flare')) {
  const p = W.puzzles.flare, sh = p.shelters;
  const fly = (stats, reckless) => {
    const T = F.make(p, W, stats); let k = 0, calm = 0;
    return run(T, T => {
      const s = T.ship, f = T.frags[0], st = F.flareState(T);
      if (!T.tow) { if (hyp(f.x - s.x, f.z - s.z) < f.r + 11 && s.speed < 9) return { act: true }; return { inp: arrive(T, f.x, f.z, { stopAt: f.r + 6, vmax: 20 }) }; }
      if (reckless && !T.retries) return { inp: arrive(T, -3250, 3700, { vmax: 14, k: 0.4 }) };
      const n = T.shel.length, spot = i => i < n ? { x: T.shel[i].x, z: 3622 } : p.goal.catcher;
      k = Math.max(0, T.leg - 2);
      // Hide by the current rock; leave for the next one when the wave has gone and there's time.
      const here = T.leg >= 2, next = spot(here ? k + 1 : 0), need = hyp(next.x - s.x, next.z - s.z) / 20 + 1.5;
      const going = st.phase === 'calm' && st.left > need + (T.going ? -99 : 0) || T.going && st.phase === 'warn' && st.left > 1.5 && hyp(next.x - s.x, next.z - s.z) < 60;
      if (T.legWas !== T.leg) { T.legWas = T.leg; T.going = false; } else T.going = !!going;
      const g = going || !here ? next : spot(k);
      return { inp: arrive(T, g.x, g.z, { vmax: 24, k: 0.42 }) };
    }, 240);
  };
  for (const [name, st] of [['rank 1', rookie], ['rank 3', ace]]) { const T = fly(st); ok(T.won && !T.retries, `Solar Flare, ${name}: shadow-hopping autopilot delivers in ${f1(T.t)}s with ${T.hits} hit(s)`); }
  const T = fly(rookie, true); ok(T.won && T.retries === 1, `Solar Flare: staying in the open sends you back to a checkpoint, and it's still winnable (${T.retries} retry, ${f1(T.t)}s)`);
  // Each hop is short enough for one quiet spell, even at rank 1.
  const hop = Math.max(...sh.slice(1).map((s, i) => s.x + (s.move || 0) - sh[i].x + (sh[i].move || 0))), quiet = p.flares.calm + p.flares.warn;
  ok(hop / 20 + 2.5 < quiet, `Solar Flare: the longest hop (${hop} units) takes about ${f1(hop / 20 + 2.5)}s; the quiet spell lasts ${quiet}s`);
}
{
  const p = W.puzzles.flyschool;
  if (want('flyschool')) {
    const T = run(F.make(p, W, rookie), fetchAndDeliver(['a']), 120);
    ok(T.won && !T.retries, `Flying Lesson: clamp and deliver works at rank 1 (${f1(T.t)}s)`);
    const L = run(F.make(p, W, rookie), T => T.retries ? fetchAndDeliver(['a'])(T) : { inp: { thrust: 1, retro: 0, steer: 0 } }, 60);
    ok(L.won && L.retries === 1, 'Flying Lesson: flying off the edge just puts you back');
  }
}

if (C && C.dialogues) {
  console.log('\nCONVERSATIONS');
  const R = require('../js/puz-talk.js').rules;
  let seed = 7; const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return Math.floor(seed / 0x7fffffff * n) % n; };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  for (const id of W.order) {
    const p = W.puzzles[id]; if (p.type !== 'talk' || !want(id)) continue;
    const sc = C.dialogues[p.scene], r = R[p.scene];
    ok(!!sc && !!r, `${p.name}: scene "${p.scene}" and its rules exist`);
    if (!sc || !r) continue;
    const ids = new Set(sc.filter(l => l.id).map(l => l.id)), need = new Set(['intro', 'open', 'win', 'out']);
    sc.forEach(l => (l.choices || []).forEach(c => need.add(c.go)));
    const open = (sc.find(l => l.id === 'open') || {}).choices || [];
    ok(open.some(c => !c.req && !c.stay), `${p.name}: a rank-1 pilot can open the talk`);
    // Every start a skill can give: each must be winnable with no wrong answer, and every reply must have a line.
    const starts = { council: [{}], miners: [{}, { free: true, warm: 1 }], salvage: [{}, { law: true, warm: 1 }], beacon: [{}, { hole: true }] }[p.scene];
    if (p.scene === 'salvage') r.asks.forEach(q => need.add(q.id));
    let clean = true, luck = 0, perfect = 0; const N = 2000;
    for (const o of starts) {
      const st = r.init(o); let n = 0;
      while (!r.done(st) && n++ < 40) {
        const m = r.moves(st).find(x => r.play(JSON.parse(JSON.stringify(st)), x).ok === true);
        if (!m) break; need.add(r.play(st, m).line);
      }
      if (!r.done(st)) clean = false;
    }
    ok(clean, `${p.name}: solvable with no wrong answers (${plural(starts.length, 'way')} in)`);
    // Blind clicking: random answers until the talk ends, from the easiest start. Wrong answers use up patience, so nobody gets stuck: it ends and restarts.
    for (let k = 0; k < N; k++) {
      const o = starts[starts.length - 1], st = r.init(o), lives = R.patience + (o.warm || 0); let bad = 0, n = 0;
      while (!r.done(st) && bad < lives && n++ < 500) { const ms = r.moves(st), v = r.play(st, ms[rnd(ms.length)]); need.add(v.line); if (v.ok === false) bad++; }
      if (r.done(st)) { luck++; if (!bad) perfect++; }
    }
    ok(luck / N < 0.05 && perfect / N < 0.005, `${p.name}: blind clicking wins ${f1(luck / N * 100)}% of the time (perfect: ${f1(perfect / N * 100)}%)`);
    const lost = [...need].filter(x => !ids.has(x));
    ok(!lost.length, `${p.name}: every reply has a line${lost.length ? ' (missing ' + lost.join(', ') + ')' : ''}`);
    if (p.scene === 'council') {
      const good = who => Object.keys(r.regions).filter(q => !Object.keys(r.needs).some(w => w !== who && r.breaks(q, w)));
      ok(good().length === 1 && good()[0] === r.answer, `${p.name}: only ${r.regions[r.answer].name} suits all four`);
      ok(Object.keys(r.needs).every(w => good(w).length === 2), `${p.name}: leave out any one need and two places are left`);
    } else if (p.scene === 'miners') {
      const cr = r.order.map(k => r.craters[k]);
      ok(cr.filter(c => !r.everLit(c)).length === 1 && cr.every(c => !r.lit(c, 0.4)), `${p.name}: one crater floor never sees the Sun, and all five start dark`);
      ok(cr.every(c => r.everLit(c) === (r.temp(c, 7) > r.iceMax)), `${p.name}: noon shows which floors get too warm for ice`);
      ok(r.oneWay > r.dial.lo && r.oneWay < r.dial.hi && r.oneWay * 2 > r.dial.hi, `${p.name}: signal takes ${r.oneWay.toFixed(2)} s; the echo time is not accepted`);
    } else if (p.scene === 'salvage') {
      const S = r.samples, d = k => r.density(S[k]);
      ok(Object.keys(S).every(k => k === 'dull' || !(d(k) > 7.6 && S[k].mag === 3)), `${p.name}: only one rock is as dense as iron and strongly magnetic`);
      ok(Object.keys(S).some(k => S[k].g > S.dull.g) && d('cubes') > 7 && !S.cubes.mag && S.black.mag >= 2 && d('black') < 4, `${p.name}: the heaviest rock, the lead ore and the magnetic basalt are each caught by a test`);
    } else if (p.scene === 'beacon') {
      const pairs = Object.keys(r.agree).concat(Object.keys(r.clash), Object.keys(r.fair).map(x => x.split(':')[1]));
      ok(pairs.every(k => k === r.key(...k.split('+')) && k.split('+').every(c => r.cards[c])), `${p.name}: every link uses real cards`);
      const t = r.cards.pump.text.match(/\d\d:\d\d/g).map(x => +x.slice(0, 2) * 60 + +x.slice(3));
      ok(t.every((x, i) => !i || x - t[i - 1] < 10) && t[0] < 160 && t[t.length - 1] > 160, `${p.name}: Tamsin never had the 10 minutes to reach the hatch at 02:40 and return`);
    }
  }
}

/* ---------- the campaign: choices, replays and old saves ---------- */
if (!only) {
  console.log('\nCAMPAIGN');
  ok(!K.pending({ done: {} }, 1), 'City Lights comes before the first choice on the Ark');
  ok(W.order.length === W.pieceCount && new Set(W.order).size === W.pieceCount, `every one of the ${W.pieceCount} pieces has its own puzzle`);
  ok(W.levels[0].puzzles.slice(0, 4).every((id, i, l) => !i || W.puzzles[id].type !== W.puzzles[l[i - 1]].type), 'no two of the first four puzzles in a row are the same kind');
  ok(new Set(W.tour.map(id => W.puzzles[id].type)).size === W.tour.length, `Highlights: ${W.tour.length} puzzles, all different kinds`);
  const fresh = () => ({ done: { lights: { stars: 3 } }, stats: Object.assign({}, rookie) });
  for (const pick of ['iceland', 'srilanka']) {
    const sv = fresh(), other = pick === 'iceland' ? 'srilanka' : 'iceland', dept = pick === 'iceland' ? 'eng' : 'agri', odept = pick === 'iceland' ? 'agri' : 'eng';
    K.ensure(sv);
    ok(K.pending(sv, 1) === 'c1' && K.lockedWhy(sv, 'iceland') && K.lockedWhy(sv, 'madagascar'), `${pick}: Level 1 waits for the Ark decision`);
    ok(K.commit(sv, 'c1', pick) && !K.commit(sv, 'c1', other) && sv.camp.choices.c1 === pick, `${pick}: commit sticks; a second commit is refused`);
    const ord = K.order(sv, 1, W.levels[0].puzzles);
    ok(ord.slice(0, 7).join() === ['gap', 'smash', 'lights', pick, 'wind', other, 'madagascar'].join() && ord.length === 9, `${pick}: order ${ord.slice(0, 7).join(' → ')} → …`);
    ok(sv.camp.trust[dept] === 2 && sv.camp.trust[odept] === 1 && K.isDeferred(sv, other), `${pick}: ${dept} trust up, ${other} deferred`);
    const t = K.mendTools(sv, 'madagascar', W.puzzles.madagascar);
    ok(pick === 'iceland' ? t.brakes === 1 && !t.brace.length : t.brakes === 0 && t.brace[0] === 'A', `${pick}: Madagascar tools ${JSON.stringify(t)}`);
    for (const id of [pick, other, 'madagascar']) { sv.done[id] = { stars: 3 }; K.recovered(sv, id); }
    const snap = JSON.stringify(sv.camp);
    for (const id of [pick, other, 'madagascar']) K.recovered(sv, id);   // replays
    ok(JSON.stringify(sv.camp) === snap, `${pick}: replaying puzzles changes nothing`);
    ok(sv.camp.trust.eng === 2 && sv.camp.trust.agri === 2 && sv.camp.ship.power === 2 && sv.camp.ship.greenhouse === 1 && !sv.camp.deferred.length, `${pick}: once both are home, nobody is behind (trust ${JSON.stringify(sv.camp.trust)})`);
    ok(K.talk(sv, 'kessa').length && K.talk(sv, 'tomas').length && K.talk(sv, 'sol').length && K.reaction(sv, other), `${pick}: crew lines and callbacks exist for every state`);
  }
  // An old save from before the campaign (Iceland, Sri Lanka and Madagascar done).
  const old = { done: { iceland: { stars: 3 }, srilanka: { stars: 3 }, madagascar: { stars: 3 }, japan: { stars: 2 } }, stats: { thrusters: 2, tractor: 1, scanner: 1, comms: 1 }, xp: 825 };
  const before = JSON.stringify(old.done);
  K.ensure(old);
  ok(old.camp.legacy && old.camp.choices.c1 === 'iceland' && !old.camp.deferred.length && JSON.stringify(old.done) === before && old.xp === 825, 'old save: migrated (Iceland first), progress and XP untouched');
  ok(!K.pending(old, 1) && !K.lockedWhy(old, 'madagascar'), 'old save: nothing re-locked');
  const nada = { done: {} }; K.ensure(nada); ok(!nada.camp.legacy && !nada.camp.choices.c1, 'a save with nothing done gets a fresh campaign');
}

console.log(fails ? `\n${fails} check(s) FAILED` : '\nAll checks passed.');
process.exit(fails ? 1 : 0);
