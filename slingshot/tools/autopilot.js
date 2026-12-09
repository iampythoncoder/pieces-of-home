/* SLINGSHOT — autopilot. Flies the real player physics along a path.
 * Used by tools/verify.js to prove every track and trial can be finished,
 * and to measure lap times so the rivals can be tuned against them. */
(function (root, factory) {
  const A = factory(typeof module === 'object' && module.exports ? require('../js/physics.js') : root.SG.Physics);
  if (typeof module === 'object' && module.exports) module.exports = A;
  else root.SG.Autopilot = A;
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const A = {};
  /* Steering input that points the rocket's VELOCITY along `want` (radians),
   * aiming the nose a little past it to cancel drift and gravity. */
  A.steerFor = function (s, want, gain) {
    const vel = s.speed > 3 ? Math.atan2(s.vz, s.vx) : s.h;
    const err = P.wrapA(want - vel);
    const nose = want + P.clamp(err * 1.1, -0.9, 0.9);
    return P.clamp(P.wrapA(nose - s.h) * (gain || 3.2), -1, 1);
  };
  /* Fly toward (tx, tz) at up to `speed`: point the nose along the velocity
   * change we need and burn when it's lined up (so it never coasts away). */
  A.seek = function (s, tx, tz, speed, decel, arrive) {
    const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz) || 1e-6;
    const sp = arrive ? Math.min(speed, Math.sqrt(2 * (decel || 15) * d) + 2) : speed;
    const dvx = (dx / d) * sp - s.vx, dvz = (dz / d) * sp - s.vz, m = Math.hypot(dvx, dvz);
    const want = m > 1 ? Math.atan2(dvz, dvx) : Math.atan2(dz, dx);
    const err = P.wrapA(want - s.h);
    return { steer: P.clamp(err * 3.2, -1, 1), thrust: m > 2 && Math.abs(err) < 0.45 ? 1 : 0, retro: 0 };
  };
  /* Drive one race on track `tr` with stats `st`. Returns lap times etc. */
  A.race = function (world, tr, st, opt) {
    opt = opt || {};
    const prm = P.params(st, true);
    const laps = opt.laps || tr.def.laps;
    const vp = P.speedProfile(tr, { aLat: opt.aLat || 40, vTop: prm.vmax + 6, skim: 30, accel: prm.thrust * 0.8, decel: prm.retro * 1.4 });
    const g0 = P.at(tr, -40);
    const s = P.newShip(g0.x, g0.z, Math.atan2(g0.tz, g0.tx));
    const w = { bodies: world.bodies, grid: world.grid };
    let hint = P.nearest(tr, s.x, s.z).i, sU = -40, next = 0, lapsDone = -1, t = 0, lapStart = 0;
    const lapTimes = [], ev = [];
    let bumps = 0, rocks = 0, slings = [0, 0, 0, 0], useSc = opt.shortcut ? tr.shortcuts.find(x => x.id === opt.shortcut) : null, onSc = -1;
    while (t < (opt.maxT || 600)) {
      const nr = P.nearest(tr, s.x, s.z, hint, 160);
      let ds = (nr.i - hint) * tr.step; if (ds > tr.L / 2) ds -= tr.L; if (ds < -tr.L / 2) ds += tr.L;
      sU += ds; hint = nr.i;
      // Target: a point ahead on the lane (or along a shortcut path).
      const look = 16 + s.speed * 0.5;
      let tx, tz;
      const sMod = ((sU % tr.L) + tr.L) % tr.L;
      if (useSc && (onSc >= 0 || Math.abs(((sMod - useSc.s0 + tr.L * 1.5) % tr.L) - tr.L / 2) < 30)) {
        if (onSc < 0) onSc = 0;
        while (onSc < useSc.pts.length - 1 && Math.hypot(useSc.pts[onSc].x - s.x, useSc.pts[onSc].z - s.z) < look) onSc++;
        tx = useSc.pts[onSc].x; tz = useSc.pts[onSc].z;
        if (onSc >= useSc.pts.length - 1 && Math.hypot(tx - s.x, tz - s.z) < look) onSc = -2;
      } else {
        if (onSc === -2 && Math.abs(((sMod - useSc.s1 + tr.L * 1.5) % tr.L) - tr.L / 2) > 200) onSc = -1;
        const q = P.at(tr, sU + look); tx = q.x; tz = q.z;
      }
      const want = Math.atan2(tz - s.z, tx - s.x);
      const vt = (onSc >= 0 ? prm.vmax * 0.92 : vp[P.idx(tr, sU + 10)]) * (opt.pace || 1);
      const inp = { steer: A.steerFor(s, want), thrust: s.speed < vt ? 1 : 0, retro: s.speed > vt + 10 ? 1 : 0 };
      const x0 = s.x, z0 = s.z;
      ev.length = 0;
      P.stepShip(s, inp, w, prm, P.DT, ev);
      for (const e of ev) { if (e.type === 'bump') bumps++; else if (e.type === 'rock') rocks++; else if (e.type === 'slingshot') slings[e.tier]++; }
      const g = tr.gates[next];
      if (P.crossGate(g, x0, z0, s.x, s.z)) {
        if (next === 0) { lapsDone++; if (lapsDone > 0) { lapTimes.push(t - lapStart); } lapStart = t; if (lapsDone >= laps) break; }
        next = (next + 1) % tr.gates.length;
      }
      t += P.DT;
    }
    return { finished: lapsDone >= laps, lapTimes, total: lapTimes.reduce((a, b) => a + b, 0), bumps, rocks, slings, gatesMissed: lapsDone < laps ? next : 0 };
  };
  return A;
});
