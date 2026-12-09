/* PIECES OF HOME — proves every puzzle can be solved.
 *   node tools/verify.js            (all puzzles)
 *   node tools/verify.js japan      (one puzzle)
 * Grid puzzles are solved by search (fewest moves). Flying puzzles are flown
 * by a simple autopilot using the game's real rules (js/flight.js), or
 * searched over burn angles and release times. Conversations are walked to
 * check that a rank-1 pilot can always win and every link resolves. */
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
  const opt = { pull: !!(p.needs && p.needs.tractor), brakes: 0 };
  const a = M.solve(Pz, opt), an = M.analyze(Pz, opt);
  const AR = '↑→↓←';
  ok(!!a, `${p.name}: solvable${a ? ` in ${a.moves} moves (${a.path.map(m => AR[m[0]] + (m[1] === 'pull' ? 'pull' : '')).join(' ')})` : ''}`);
  if (a) console.log(`      ${an.states} positions, ${Math.round(an.deadRatio * 100)}% dead ends, ${an.firstGood} of ${an.firstMoves} first moves still winnable`);
  ok(!!p.map && typeof p.map === 'string', `${p.name}: has a map region for its pieces`);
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
  if (ends.length === 2) ok(ends[0].welds !== ends[1].welds && ends[0].at !== ends[1].at, `${p.name}: the two routes weld in a different order and finish in a different place`);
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
}

console.log('\nGRID PUZZLES');
for (const id of W.order) {
  const p = W.puzzles[id]; if (!want(id)) continue;
  if (p.type === 'slide') {
    const Pz = B.slideParse(p);
    const a = B.slideSolve(Pz, !!p.magnet || !!(p.needs && p.needs.tractor));
    ok(!!a, `${p.name}: solvable${a ? ` in ${a.moves} moves (${a.path.join(', ')})` : ''}`);
    if (!p.magnet) { const b = B.slideSolve(Pz, true); if (b) console.log(`      with Tractor 2 pull: ${b.moves} moves`); }
    else { const b = B.slideSolve(Pz, false); console.log(`      without pull: ${b ? b.moves + ' moves' : 'impossible (the tractor is needed)'}`); }
    if (p.needs && p.needs.tractor) { const b = B.slideSolve(Pz, false); ok(!b, `${p.name}: really needs the Tractor 2 pull`); }
  } else if (p.type === 'relay') {
    const Pz = B.relayParse(p);
    ok(!B.relayWon(Pz, B.relayStart(Pz)), `${p.name}: starts unsolved`);
    const a = B.relaySolve(Pz, 16);
    ok(!!a && a.clicks === p.par, `${p.name}: solvable in ${a ? a.clicks : '?'} clicks (par in data: ${p.par})`);
  } else if (p.type === 'mirror') {
    const Pz = B.mirrorParse(p);
    ok(!B.mirrorWon(Pz, B.mirrorStart(Pz)), `${p.name}: starts unsolved`);
    const a = B.mirrorSolve(Pz);
    let count = 0; const n = Pz.mirrors.length, s0 = B.mirrorStart(Pz);
    for (let m = 0; m < (1 << n); m++) if (B.mirrorWon(Pz, s0.map((v, k) => ((m >> k) & 1) ? 1 - v : v))) count++;
    ok(!!a, `${p.name}: solvable in ${a ? a.clicks : '?'} flips (${count} of ${1 << n} mirror settings work)`);
  } else if (p.type === 'fit') {
    const Pz = B.fitParse(p);
    const sols = B.fitSolve(Pz, 5);
    ok(sols.length === 1, `${p.name}: exactly one way to fit the pieces (${sols.length} found)`);
    const st = { placed: Pz.pieces.map(() => null) };
    ok(!B.fitWon(Pz, st), `${p.name}: starts unsolved`);
  }
}

console.log('\nFLYING PUZZLES');
if (want('aroundback')) {
  const p = W.puzzles.aroundback;
  // Turn to a heading, burn for a while, then coast. Search the options.
  const wins = [];
  let total = 0;
  for (let a = -60; a <= 60; a += 1) for (let b = 0.4; b <= 1.21; b += 0.1) {
    total++;
    const T = F.make(p, W, rookie), h = a * Math.PI / 180;
    let tier = 0;
    // A sensible player: aim, burn, then (turning is free) keep the nose on the piece,
    // so the slingshot boost fires toward it.
    run(T, T => {
      for (const e of T.ev) if (e.type === 'slingshot') tier = Math.max(tier, e.tier);
      const f = T.frags[0], s = T.ship;
      if (T.burn && s.fuel <= p.fuel - b) return { inp: { steer: P.clamp(P.wrapA(Math.atan2(f.z - s.z, f.x - s.x) - s.h) * 4, -1, 1), thrust: 0, retro: 0 } };
      const err = P.wrapA(h - s.h); const burning = Math.abs(err) < 0.04 && s.fuel > p.fuel - b; T.burn = T.burn || burning;
      return { inp: { steer: T.burn ? 0 : P.clamp(err * 4, -1, 1), thrust: (burning || (T.burn && s.fuel > p.fuel - b)) ? 1 : 0, retro: 0 } };
    }, 30);
    if (T.won) wins.push({ a, b: f1(b), t: f1(T.t), tier });
  }
  ok(wins.length >= total * 0.04, `Around the Back: ${wins.length} of ${total} burn plans reach the piece in time; best ${wins.length ? wins.sort((x, y) => x.t - y.t)[0].t + 's at ' + wins[0].a + '°' : '-'}`);
  if (wins.length) console.log('      working headings: ' + [...new Set(wins.map(w => w.a))].join(', ') + '°');
  ok(wins.every(w => w.tier >= 1), `Around the Back: every winning route uses a slingshot (${wins.filter(w => !w.tier).length} without)`);
}
if (want('bendit')) {
  const p = W.puzzles.bendit, n = p.pads.length, good = [];
  const combos = [[]]; for (let i = 0; i < n; i++) { combos.push([i]); for (let j = i + 1; j < n; j++) combos.push([i, j]); }
  for (const c of combos) if (F.beaconRun(p, W, c, 1 / 60, false).ok) good.push(c.map(i => i + 1).join('+') || 'none');
  ok(good.length >= 1 && good.length <= 3 && good.indexOf('none') < 0, `Bend It: ${good.length} of ${combos.length} beacon choices work (${good.join(', ')})`);
}
if (want('letgo')) {
  const p = W.puzzles.letgo, wins = [];
  for (let tr = 0.5; tr < 20; tr += 0.05) {
    const T = F.make(p, W, rookie);
    let done = false;
    run(T, T => { if (!done && T.t >= tr) { done = true; return { act: true }; } return {}; }, 40);
    if (T.won) wins.push(tr);
  }
  const groups = []; wins.forEach(t => { const g = groups[groups.length - 1]; if (g && t - g[1] < 0.11) g[1] = t; else groups.push([t, t]); });
  ok(wins.length > 0, `Let Go Now: ${groups.length} release window(s) per ${f1(2 * Math.PI / p.sling.w)}s turn: ${groups.map(g => f1(g[0]) + '–' + f1(g[1] + 0.05) + 's').join(', ')} (${f1(groups.length ? groups[0][1] - groups[0][0] + 0.05 : 0)}s wide)`);
}
if (want('rhythm')) {
  const p = W.puzzles.rhythm;
  for (const L of p.lanes) {
    const window = (L.gap - 2 * (8 + P.SHIP_R)) / Math.abs(L.v), cross = (2 * (8 + P.SHIP_R) + 4) / 18;
    ok(window > cross * 1.8, `Rock Rhythm lane at z=${L.z}: a ${f1(window)}s opening vs ${f1(cross)}s to cross at 18 u/s`);
  }
  // Autopilot: wait at each calm strip for a clear lane, then cross.
  const zs = [p.frags[0].z].concat(p.lanes.map(L => L.z)).sort((a, b) => a - b);
  const stops = []; for (let i = 0; i < zs.length - 1; i++) stops.push((zs[i] + zs[i + 1]) / 2);
  const T = F.make(p, W, rookie);
  let leg = 'out', idx = stops.length - 1;
  const lane = [];
  const clearAhead = (T, zFrom, zTo, x) => {
    // Is the lane between here and the next stop clear while we cross it (at ~10 u/s average)?
    const L = p.lanes.find(L => (L.z - zFrom) * (L.z - zTo) < 0); if (!L) return true;
    const li = p.lanes.indexOf(L), dz = Math.abs(L.z - zFrom), t0 = T.t;
    const a = Math.max(0, (dz - 12) / 14 - 0.3), b = (dz + 12) / 14 + 0.6;
    for (let t = a; t <= b; t += 0.1) {
      T.t = t0 + t; F.laneRocks(T, lane);
      for (const k of lane) if (k.lane === li && Math.abs(k.x - x) < k.r + 8) { T.t = t0; return false; }
    }
    T.t = t0; return true;
  };
  run(T, T => {
    const s = T.ship, x = -1500;
    if (leg === 'out') {
      const f = T.frags[0];
      if (idx < 0) {
        if (hyp(f.x - s.x, f.z - s.z) < f.r + 8 && hyp(f.vx - s.vx, f.vz - s.vz) < 6) { leg = 'back'; idx = 0; return { act: true }; }
        return { inp: arrive(T, f.x, f.z, { stopAt: f.r + 4, vmax: 14 }) };
      }
      const target = stops[idx];
      if (Math.abs(s.z - target) < 4 && s.speed < 2.5) { const nz = idx > 0 ? stops[idx - 1] : p.frags[0].z + 12; if (clearAhead(T, s.z, nz, x)) idx--; return { inp: arrive(T, x, target) }; }
      return { inp: arrive(T, x, target, { vmax: 16 }) };
    }
    // back, towing
    if (idx >= stops.length) return { inp: arrive(T, p.goal.catcher.x, p.goal.catcher.z, { vmax: 12, k: 0.4 }) };
    const target = stops[idx];
    if (Math.abs(s.z - target) < 5 && s.speed < 2.5) { const nz = idx < stops.length - 1 ? stops[idx + 1] : p.goal.catcher.z; if (clearAhead(T, s.z, nz, x)) idx++; return { inp: arrive(T, x, target, { k: 0.4 }) }; }
    return { inp: arrive(T, x, target, { vmax: 12, k: 0.4 }) };
  }, 300);
  ok(T.won, `Rock Rhythm: autopilot crosses out and back in ${f1(T.t)}s with ${T.hull}/3 hull${T.failed ? ' FAILED: ' + T.failed : ''}`);
}
if (want('heavy')) {
  const p = W.puzzles.heavy, c = p.goal.catcher;
  // One clean bump: put the tug just behind the shard moving straight at it,
  // then let the game's own collision and gravity code play it out.
  const sols = [];
  for (const vc of [14, 18, 22, 26]) for (let k = 0; k < 360; k++) {
    const th = k * Math.PI / 180, T = F.make(p, W, rookie), f = T.frags[0];
    T.ship.x = f.x - Math.cos(th) * 11; T.ship.z = f.z - Math.sin(th) * 11; T.ship.h = th;
    T.ship.vx = Math.cos(th) * vc; T.ship.vz = Math.sin(th) * vc;
    run(T, () => ({ inp: { thrust: 0, retro: 0, steer: 0 } }), p.time);
    if (T.won) sols.push({ deg: k, vc, t: T.t });
  }
  const best = sols.sort((a, b) => a.t - b.t)[0];
  ok(sols.length > 0, `Heavy Lift: one clean bump can send the shard in (${sols.length} of 1440 bumps work${best ? `; e.g. ${best.vc} u/s at ${best.deg}°, arriving after ${f1(best.t)}s` : ''})`);
  const spread = [...new Set(sols.map(s => s.deg))];
  console.log('      working bump directions: ' + (spread.length ? spread[0] + '°–' + spread[spread.length - 1] + '°' : '-') + ' (humans can also correct with more bumps)');
  const T3 = run(F.make(p, W, { thrusters: 1, tractor: 3, scanner: 1, comms: 1 }), T => {
    const f = T.frags[0], s = T.ship;
    if (!T.tow) { if (hyp(f.x - s.x, f.z - s.z) < f.r + 8 && hyp(f.vx - s.vx, f.vz - s.vz) < 5) return { act: true }; return { inp: arrive(T, f.x, f.z, { stopAt: f.r + 4 }) }; }
    return { inp: arrive(T, c.x, c.z, { vmax: 18, k: 0.4 }) };
  }, p.time + 1);
  ok(T3.won, `Heavy Lift: with Tractor 3 you can clamp and tow it instead (${f1(T3.t)}s)`);
}
if (want('flare')) {
  const p = W.puzzles.flare, sh = p.shelters, dir = p.flares.dir;
  const spots = sh.map(s => ({ x: s.x + dir[0] * (s.r + 16), z: s.z + dir[1] * (s.r + 16) }));
  spots.forEach((q, i) => ok(F.inShadow({ def: p }, q.x, q.z), `Solar Flare: a shadow behind rock ${i + 1}`));
  const T = F.make(p, W, rookie);
  let k = -1;
  run(T, T => {
    const s = T.ship, f = T.frags[0];
    if (!T.tow) { if (hyp(f.x - s.x, f.z - s.z) < f.r + 8 && hyp(f.vx - s.vx, f.vz - s.vz) < 5) { k = 0; return { act: true }; } return { inp: arrive(T, f.x, f.z, { stopAt: f.r + 4, vmax: 10 }) }; }
    const st = F.flareState(T);
    const tgt = k < spots.length ? spots[k] : p.goal.catcher;
    const here = hyp(tgt.x - s.x, tgt.z - s.z) < 6 && s.speed < 2;
    if (here && k < spots.length) {
      const nxt = k + 1 < spots.length ? spots[k + 1] : p.goal.catcher, need = hyp(nxt.x - s.x, nxt.z - s.z) / 12 + 1.5;
      if (st.phase === 'calm' && st.left > need) k++;
    }
    return { inp: arrive(T, tgt.x, tgt.z, { vmax: 18, k: 0.4 }) };
  }, 200);
  ok(T.won, `Solar Flare: shelter-hopping autopilot delivers in ${f1(T.t)}s with ${T.hull}/3 hull${T.failed ? ' FAILED: ' + T.failed : ''}`);
}

if (C && C.dialogues) {
  console.log('\nCONVERSATIONS');
  for (const id of W.order) {
    const p = W.puzzles[id]; if (p.type !== 'talk' || !want(id)) continue;
    const sc = C.dialogues[p.scene];
    ok(!!sc, `${p.name}: scene "${p.scene}" exists`);
    if (!sc) continue;
    const ids = new Set(sc.filter(l => l.id).map(l => l.id));
    let bad = [];
    sc.forEach(l => { if (l.go && !ids.has(l.go)) bad.push(l.go); (l.choices || []).forEach(c => { if (c.go && !ids.has(c.go)) bad.push(c.go); }); });
    ok(!bad.length, `${p.name}: every link resolves${bad.length ? ' (missing ' + bad.join(', ') + ')' : ''}`);
    // Can a rank-1 pilot with no evidence flags reach a win? Breadth-first over (line, flags).
    const start = { i: 0, flags: {} }, seen = new Set();
    let q = [start], won = false, steps = 0;
    const idx = id => sc.findIndex(l => l.id === id);
    while (q.length && !won && steps < 20000) {
      const nq = [];
      for (const st of q) {
        steps++;
        const l = sc[st.i]; if (!l) continue;
        const key = st.i + JSON.stringify(st.flags); if (seen.has(key)) continue; seen.add(key);
        const flags = Object.assign({}, st.flags, l.set || {});
        if (l.win) { won = true; break; }
        if (l.choices) {
          for (const c of l.choices) {
            if (c.req && Object.keys(c.req).some(k => (rookie[k] || 1) < c.req[k])) continue;
            if (c.needs && [].concat(c.needs).some(f => !flags[f])) continue;
            if (c.once && flags['_once_' + st.i + '_' + c.t]) continue;
            const f2 = Object.assign({}, flags, c.set || {}); if (c.once) f2['_once_' + st.i + '_' + c.t] = 1;
            if (c.win) { won = true; break; }
            nq.push({ i: c.go ? idx(c.go) : st.i + 1, flags: f2 });
          }
        } else if (!l.end) nq.push({ i: l.go ? idx(l.go) : st.i + 1, flags });
      }
      q = nq;
    }
    ok(won, `${p.name}: a rank-1 pilot can win it`);
  }
}

/* ---------- the campaign: choices, replays and old saves ---------- */
if (!only) {
  console.log('\nCAMPAIGN');
  const fresh = () => ({ done: {}, stats: Object.assign({}, rookie) });
  for (const pick of ['iceland', 'srilanka']) {
    const sv = fresh(), other = pick === 'iceland' ? 'srilanka' : 'iceland', dept = pick === 'iceland' ? 'eng' : 'agri', odept = pick === 'iceland' ? 'agri' : 'eng';
    K.ensure(sv);
    ok(K.pending(sv, 1) === 'c1' && K.lockedWhy(sv, 'iceland') && K.lockedWhy(sv, 'madagascar'), `${pick}: Level 1 waits for the Ark decision`);
    ok(K.commit(sv, 'c1', pick) && !K.commit(sv, 'c1', other) && sv.camp.choices.c1 === pick, `${pick}: commit sticks; a second commit is refused`);
    const ord = K.order(sv, 1, W.levels[0].puzzles);
    ok(ord[0] === pick && ord[1] === 'madagascar' && ord[2] === other && ord.length === 7, `${pick}: order ${ord.slice(0, 3).join(' → ')} → …`);
    ok(sv.camp.trust[dept] === 2 && sv.camp.trust[odept] === 1 && K.isDeferred(sv, other), `${pick}: ${dept} trust up, ${other} deferred`);
    const t = K.mendTools(sv, 'madagascar', W.puzzles.madagascar);
    ok(pick === 'iceland' ? t.brakes === 1 && !t.brace.length : t.brakes === 0 && t.brace[0] === 'A', `${pick}: Madagascar tools ${JSON.stringify(t)}`);
    for (const id of [pick, 'madagascar', other]) { sv.done[id] = { stars: 3 }; K.recovered(sv, id); }
    const snap = JSON.stringify(sv.camp);
    for (const id of [pick, 'madagascar', other]) K.recovered(sv, id);   // replays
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
