#!/usr/bin/env node
/* SLINGSHOT — automated checks. Run: node tools/verify.js
 *
 * 1. Every track: the lane clears every planet, no solid rock sits on it.
 * 2. An autopilot flies every race with the real physics, with a rookie
 *    pilot and with the ready-made pilot for that chapter, and compares its
 *    time to the rivals (no rubber band) so difficulty stays fair.
 * 3. Shortcuts: the miners' corridor and the Needle can be flown.
 * 4. Trials: each puzzle can be solved (and the slingshot trial is much
 *    faster with a slingshot than without).
 * 5. Dialogue: every jump target, speaker, skill and chapter link exists. */
'use strict';
const P = require('../js/physics.js'), W = require('../js/world.js'), C = require('../js/content.js'), A = require('./autopilot.js');
const world = P.buildWorld(W);
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) fails++; };
const real = t => t / C.gameSpeed;
const f1 = x => x.toFixed(1);

console.log('\nTRACKS');
for (const id in world.tracks) {
  const tr = world.tracks[id];
  let minAlt = 1e9, who = '';
  for (let i = 0; i < tr.n; i++) for (const b of world.bodies) { const a = Math.hypot(tr.x[i] - b.x, tr.z[i] - b.z) - b.R; if (a < minAlt) { minAlt = a; who = b.id; } }
  let onLane = 0;
  for (const r of world.rocks) { if (!r.solid || r.kind === 'barrier') continue; const n = P.nearest(tr, r.x, r.z); if (n.d < tr.half + r.r) onLane++; }
  ok(minAlt > 20 && onLane === 0, `${tr.def.name}: lap ${tr.L.toFixed(0)} units, ${tr.gates.length} gates, closest planet ${who} at ${f1(minAlt)}, rocks on lane ${onLane}`);
}

console.log('\nRACES (autopilot vs rivals, real seconds)');
function rivalsTime(tr, id) {
  const vp = P.speedProfile(tr, Object.assign({ accel: 24, decel: 55 }, tr.def.ai));
  return C.rivals.map(r => {
    const ai = P.newAI({ s: -40, lane: 0, skill: r.skill * C.pace[id] });
    let t = 0;
    while (ai.s < tr.def.laps * tr.L && t < 900) { P.aiStep(ai, tr, vp, 1 / 60, { mul: 1, t, started: true }); t += 1 / 60; }
    return { id: r.id, t: real(t) };
  });
}
const chapterOf = { ivo: 0, slingshot: 1, shoal: 2, grand: 3 };
for (const id in world.tracks) {
  const tr = world.tracks[id];
  const riv = rivalsTime(tr, id);
  const lin = riv.find(r => r.id === 'lin').t, last = riv.find(r => r.id === 'pell').t;
  const preset = C.presetStats[chapterOf[id]];
  world.rocks.forEach(r => { if (r.kind === 'barrier') r.off = id === 'shoal'; });
  for (const [label, st, pace] of [['rookie, 90% pace', { engine: 1, handling: 1, nav: 1 }, 0.9], ['chapter pilot, 90% pace', preset, 0.9], ['chapter pilot, 100% pace', preset, 1]]) {
    const r = A.race(world, tr, st, { pace });
    const t = real(r.total);
    const place = 1 + riv.filter(x => x.t < t).length;
    ok(r.finished, `${tr.def.name} · ${label}: ${r.finished ? f1(t) + 's' : 'DID NOT FINISH'} → ${place}${['', 'st', 'nd', 'rd'][place] || 'th'} (Lin ${f1(lin)}s, Pell ${f1(last)}s)`);
  }
}

console.log('\nSHORTCUTS');
{
  const tr = world.tracks.shoal;
  world.rocks.forEach(r => { if (r.kind === 'barrier') r.off = false; });
  const shut = A.race(world, tr, { engine: 1, handling: 1 }, { shortcut: 'corridor', laps: 1, maxT: 200 });
  world.rocks.forEach(r => { if (r.kind === 'barrier') r.off = true; });
  const open = A.race(world, tr, { engine: 1, handling: 1 }, { shortcut: 'corridor', laps: 1 });
  const main = A.race(world, tr, { engine: 1, handling: 1 }, { laps: 1 });
  ok(open.finished, `Miners’ corridor (open): ${f1(real(open.total))}s vs main lane ${f1(real(main.total))}s`);
  ok(shut.rocks > 0, `Miners’ corridor (closed): the barrier blocks it (${shut.rocks} bumps)`);
  const g = world.tracks.grand;
  const n1 = A.race(world, g, { engine: 1, handling: 1 }, { shortcut: 'needle', laps: 1 });
  const n2 = A.race(world, g, { engine: 1, handling: 2 }, { shortcut: 'needle', laps: 1 });
  const gm = A.race(world, g, { engine: 1, handling: 2 }, { laps: 1 });
  ok(n2.finished && n2.total < gm.total, `The Needle (Handling 2): ${f1(real(n2.total))}s vs main lane ${f1(real(gm.total))}s, ${n2.rocks} bumps; Handling 1: ${n1.rocks} bumps`);
}

console.log('\nTRIALS');
/* Grid A* around solid rocks, so the checker weaves through ice like a pilot would. */
function path(x0, z0, x1, z1, pad) {
  const cell = 6, minX = Math.min(x0, x1) - 220, minZ = Math.min(z0, z1) - 220, maxX = Math.max(x0, x1) + 220, maxZ = Math.max(z0, z1) + 220;
  const nx = Math.ceil((maxX - minX) / cell), nz = Math.ceil((maxZ - minZ) / cell);
  const block = new Uint8Array(nx * nz);
  for (const r of world.rocks) {
    if (!r.solid || r.off) continue;
    const rr = r.r + (pad || 5);
    for (let i = Math.floor((r.x - rr - minX) / cell); i <= Math.ceil((r.x + rr - minX) / cell); i++)
      for (let j = Math.floor((r.z - rr - minZ) / cell); j <= Math.ceil((r.z + rr - minZ) / cell); j++) {
        if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
        if (Math.hypot(minX + i * cell - r.x, minZ + j * cell - r.z) < rr) block[j * nx + i] = 1;
      }
  }
  for (const b of world.bodies) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (Math.hypot(minX + i * cell - b.x, minZ + j * cell - b.z) < b.R + 8) block[j * nx + i] = 1;
  const id = (i, j) => j * nx + i, si = Math.round((x0 - minX) / cell), sj = Math.round((z0 - minZ) / cell), ti = Math.round((x1 - minX) / cell), tj = Math.round((z1 - minZ) / cell);
  block[id(si, sj)] = 0; block[id(ti, tj)] = 0;
  const g = new Float32Array(nx * nz).fill(Infinity), from = new Int32Array(nx * nz).fill(-1), open = [[0, si, sj]];
  g[id(si, sj)] = 0;
  while (open.length) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
    const [, i, j] = open.splice(bi, 1)[0];
    if (i === ti && j === tj) break;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz || block[id(a, b)]) continue;
      const ng = g[id(i, j)] + Math.hypot(di, dj);
      if (ng < g[id(a, b)]) { g[id(a, b)] = ng; from[id(a, b)] = id(i, j); open.push([ng + Math.hypot(ti - a, tj - b), a, b]); }
    }
  }
  if (from[id(ti, tj)] < 0) return null;
  const out = []; let c = id(ti, tj);
  while (c >= 0) { out.unshift({ x: minX + (c % nx) * cell, z: minZ + Math.floor(c / nx) * cell }); c = from[c]; }
  return out.filter((p, k) => k % 3 === 0 || k === out.length - 1);
}
/* Follow a waypoint path with the seek controller. */
function follow(s, pts, prm, speed, extra, maxT) {
  let k = 0, t = 0, bumps = 0; const ev = [];
  while (k < pts.length && t < maxT) {
    while (k < pts.length - 1 && Math.hypot(pts[k].x - s.x, pts[k].z - s.z) < 14) k++;
    ev.length = 0;
    P.stepShip(s, A.seek(s, pts[k].x, pts[k].z, speed, 12, k === pts.length - 1), wobj, prm, P.DT, ev);
    if (extra) extra();
    bumps += ev.filter(e => e.type === 'rock').length;
    if (k === pts.length - 1 && Math.hypot(pts[k].x - s.x, pts[k].z - s.z) < 9) return { t, bumps, ok: true };
    t += P.DT;
  }
  return { t, bumps, ok: false };
}
const wobj = { bodies: world.bodies, grid: world.grid };
// Dead Stop: fly to each ring, flip and burn, stop inside.
{
  const d = W.trials.deadstop, prm = P.params({ engine: 1, handling: 1 }, true);
  const s = P.newShip(d.start.x, d.start.z, d.start.h);
  let ring = 0, hold = 0, t = 0;
  while (ring < d.rings.length && t < 200) {
    const r = d.rings[ring], dx = r.x - s.x, dz = r.z - s.z, dist = Math.hypot(dx, dz);
    const want = Math.atan2(dz, dx), vel = s.speed > 2 ? Math.atan2(s.vz, s.vx) : want;
    const stopDist = (s.speed * s.speed) / (2 * prm.thrust * 0.8) + 6;
    const closing = (s.vx * dx + s.vz * dz) / Math.max(dist, 1e-3);
    let inp;
    if (dist > stopDist && closing < 55) inp = { steer: A.steerFor(s, want), thrust: 1, retro: 0 };
    else if (s.speed > 1.5) { const back = vel + Math.PI; inp = { steer: P.clamp(P.wrapA(back - s.h) * 3, -1, 1), thrust: Math.abs(P.wrapA(back - s.h)) < 0.3 ? 1 : 0, retro: 0 }; }
    else inp = { steer: A.steerFor(s, want), thrust: dist > 3 ? 0.25 : 0, retro: 0 };
    P.stepShip(s, inp, wobj, prm, P.DT, []);
    if (Math.hypot(r.x - s.x, r.z - s.z) < d.ringR - 1.5 && s.speed < d.stopSpeed) { hold += P.DT; if (hold >= d.hold * C.gameSpeed) { ring++; hold = 0; } } else hold = 0;
    t += P.DT;
  }
  ok(ring === d.rings.length, `Dead Stop: solved by a flip-and-burn autopilot in ${f1(real(t))}s (gold under ${d.medals[0]}s)`);
}
// Borrowed Speed: dive to the skim band, ride it round, leave toward the beacon.
function borrowed(skimAlt, st) {
  const d = W.trials.borrowed, prm = P.params(st || { engine: 1, handling: 1 }, true);
  const s = P.newShip(d.start.x, d.start.z, d.start.h);
  s.vx = Math.cos(d.start.h) * d.start.v; s.vz = Math.sin(d.start.h) * d.start.v; s.fuel = d.fuel * prm.fuelMul;
  const R = world.bodies[0].R + skimAlt;
  let phase = 0, tier = 0;
  const ev = [];
  for (let t = 0; t < d.time * C.gameSpeed; t += P.DT) {
    const r = Math.hypot(s.x, s.z), a = Math.atan2(s.z, s.x);
    let want;
    if (phase === 0) { const ta = a - Math.acos(Math.min(1, R / r)); want = Math.atan2(Math.sin(ta) * R - s.z, Math.cos(ta) * R - s.x); if (r < R + 40) phase = 1; }
    if (phase === 1) {
      want = a - Math.PI / 2 + P.clamp((skimAlt - (r - 220)) * 0.04, -0.5, 0.5);
      if (Math.abs(P.wrapA(Math.atan2(d.beacon.z - s.z, d.beacon.x - s.x) - (a - Math.PI / 2))) < 0.25) phase = 2;
    }
    if (phase === 2) want = Math.atan2(d.beacon.z - s.z, d.beacon.x - s.x);
    ev.length = 0;
    P.stepShip(s, { steer: A.steerFor(s, want), thrust: (phase === 0 && s.speed < 70) || (phase === 1 && s.speed < 66) ? 1 : 0, retro: 0 }, wobj, prm, P.DT, ev);
    ev.forEach(e => { if (e.type === 'slingshot') tier = Math.max(tier, e.tier); });
    if (Math.hypot(d.beacon.x - s.x, d.beacon.z - s.z) < d.beacon.r) return { done: true, t: real(t), tier };
  }
  return { done: false, tier };
}
{
  const d = W.trials.borrowed;
  const skim = borrowed(25), wide = borrowed(150), wideEng = borrowed(150, { engine: 3, handling: 1 });
  ok(skim.done && skim.tier >= 2 && skim.t <= d.medals[0] + 1, `Borrowed Speed: skimming Kessa reaches the beacon in ${skim.done ? f1(skim.t) + 's' : 'no time'} with a ${['no', 'blue', 'orange', 'purple'][skim.tier]} slingshot (gold under ${d.medals[0]}s, limit ${d.time}s)`);
  ok(!wide.done, `Borrowed Speed: going wide with a stock engine ${wide.done ? 'works (' + f1(wide.t) + 's) - too easy' : 'runs out of fuel: the slingshot is needed'}`);
  ok(wideEng.done, `Borrowed Speed: an Engine 3 fuel tank can brute-force the wide route (${wideEng.done ? f1(wideEng.t) + 's' : 'fails'}): a second, stat-based solution`);
}
// Clearance: find the rig, the beacon route fits the window, an Engine 2 rocket can tow the hauler.
{
  const d = W.trials.clearance, prm = P.params({ engine: 1, handling: 1 }, true);
  const s0 = P.newShip(d.start.x, d.start.z, d.start.h);
  const toRig = path(s0.x, s0.z, d.rig.x + 34, d.rig.z, 5);
  const fr = toRig ? follow(s0, toRig, prm, 34, null, 200) : { ok: false };
  ok(fr.ok, `Clearance (find the rig): ${fr.ok ? f1(real(fr.t)) + 's through the ice, ' + fr.bumps + ' bumps' : 'no path'}`);
  const s = P.newShip(d.rig.x + 34, d.rig.z, Math.PI / 2);
  let total = 0, bumps = 0, okAll = true, firstAt = null, cx = s.x, cz = s.z;
  for (let k = 0; k < 3; k++) {
    const b = d.beacons[k], pts = path(cx, cz, b.x, b.z, 5);
    if (!pts) { okAll = false; break; }
    const r = follow(s, pts, prm, 40, null, 120);
    if (!r.ok) { okAll = false; break; }
    if (firstAt === null) firstAt = total + r.t; total += r.t; bumps += r.bumps; cx = s.x; cz = s.z;
  }
  const span = okAll ? real(total - firstAt) : Infinity;
  ok(okAll && span < d.window, `Clearance (beacons): all three in ${f1(span)}s of a ${d.window}s window, ${bumps} ice bumps`);
  for (const eng of [1, 2]) {
    const pr = P.params({ engine: eng, handling: 1 }, true);
    const sh = P.newShip(d.hauler.x - 14, d.hauler.z, Math.PI);
    const h = { x: d.hauler.x, z: d.hauler.z, vx: 0, vz: 0, drag: 0.6, gScale: 0.5 };
    const pts = path(sh.x, sh.z, d.rig.x - 10, d.rig.z, 6);
    let delivered = false;
    const r = pts ? follow(sh, pts, pr, 26, () => {
      P.stepDrifter(h, wobj, P.DT); P.tether(sh, h, 12, 10 * pr.tow, P.DT, 1, d.hauler.mass);
      if (Math.hypot(d.rig.x - h.x, d.rig.z - h.z) < d.rig.r + 38) delivered = true;
    }, 150) : { t: 0 };
    ok(eng === 1 || delivered, `Clearance (tow, Engine ${eng}): ${delivered ? 'hauler delivered (' + f1(real(r.t)) + 's)' : 'not delivered (path ' + (pts ? pts.length : 0) + ', ship at ' + sh.x.toFixed(0) + ',' + sh.z.toFixed(0) + ', hauler ' + h.x.toFixed(0) + ',' + h.z.toFixed(0) + ', ' + (r.bumps || 0) + ' bumps)'}${eng === 1 ? ' (the dialogue option needs Engine 2 anyway)' : ''}`);
  }
}

console.log('\nSTORY');
{
  const ids = new Set(Object.keys(C.dialogues));
  let bad = [];
  for (const id in C.dialogues) {
    const lines = C.dialogues[id], labels = new Set(lines.filter(l => l.id).map(l => l.id));
    lines.forEach((l, i) => {
      if (!C.people[l.who]) bad.push(`${id}[${i}] unknown speaker ${l.who}`);
      if (l.go && !labels.has(l.go)) bad.push(`${id}[${i}] go -> ${l.go}`);
      (l.choices || []).forEach(c => {
        if (c.go && !labels.has(c.go)) bad.push(`${id}[${i}] choice go -> ${c.go}`);
        for (const k in c.req || {}) if (!C.stats[k]) bad.push(`${id}[${i}] unknown skill ${k}`);
        if (c.req && !lines[i].choices.some(o => !o.req)) bad.push(`${id}[${i}] every choice is locked`);
      });
    });
  }
  for (const ch of C.chapters) for (const st of ch.steps) {
    if (st.dlg && !ids.has(st.dlg)) bad.push(`chapter ${ch.id} missing dialogue ${st.dlg}`);
    if (st.race && !world.tracks[st.race]) bad.push(`chapter ${ch.id} missing track ${st.race}`);
    if (st.trial && !W.trials[st.trial]) bad.push(`chapter ${ch.id} missing trial ${st.trial}`);
  }
  for (const id of ['ama', 'ama_done', 'mayday', 'rescued']) if (!ids.has(id)) bad.push('missing scene ' + id);
  ok(bad.length === 0, `Dialogue: ${Object.keys(C.dialogues).length} scenes, all links resolve` + (bad.length ? '\n      ' + bad.join('\n      ') : ''));
  ok(C.chapters.length >= 3, `${C.chapters.length} chapters, ${C.chapters.reduce((a, c) => a + c.steps.filter(s => s.race || s.trial).length, 0)} playable levels (4 races + 3 trials)`);
}

console.log(fails ? `\n${fails} check(s) failed.\n` : '\nAll checks passed.\n');
process.exit(fails ? 1 : 0);
