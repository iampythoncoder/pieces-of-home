/* LONG HAUL — flight physics.
 * Pure functions only (no drawing), so the exact same code runs in the game
 * and in Node for automated level checks (tools/verify.js).
 *
 * The game is 3D, but all orbits lie on one flat plane (like the real solar
 * system), so physics runs in 2D: x and z. Moons and stations ride fixed
 * circular orbits ("on rails"); only the ship is simulated. Gravity follows
 * Newton's law: a = GM / r^2 toward each body. A fixed time step makes every
 * flight deterministic, so the predicted path always matches the real one. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.LH = root.LH || {}; root.LH.Physics = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DT = 1 / 60;          // simulation step (seconds)
  const SHIP_R = 0.35;        // ship collision radius
  const SOFT = 0.25;          // softening so gravity never divides by zero

  /* Position of a body or station at time t. */
  function posAt(sys, id, t) {
    const b = sys.bodies[id];
    if (!b) return { x: 0, z: 0 };
    if (b.fixed) return { x: b.fixed.x, z: b.fixed.z };
    const o = b.orbit;
    const parent = posAt(sys, o.parent || 'giant', t);
    const pgm = sys.bodies[o.parent || 'giant'].gm;
    const w = (o.dir || 1) * Math.sqrt(pgm / (o.r * o.r * o.r)) * (o.speed || 1);
    const a = o.phase + w * t;
    return { x: parent.x + Math.cos(a) * o.r, z: parent.z + Math.sin(a) * o.r };
  }

  function velAt(sys, id, t) {
    const h = 1e-3, a = posAt(sys, id, t - h), b = posAt(sys, id, t + h);
    return { x: (b.x - a.x) / (2 * h), z: (b.z - a.z) / (2 * h) };
  }

  /* Gravity bodies are cached per system for speed. */
  function gravList(sys) {
    if (!sys._grav) sys._grav = Object.keys(sys.bodies).filter(k => sys.bodies[k].gm > 0);
    return sys._grav;
  }

  /* Run a flight forward.
   * leg: { target, pods:[{id,x,z,r}] | pods on orbits, hazards:[...], bounds }
   * s0:  { x, z, vx, vz, t }
   * opts:{ maxT, recordEvery, hazardMul, stopAtDock (default true) }
   * Returns the path, what happened, and the closest approach to the target. */
  function simulate(sys, leg, s0, opts) {
    opts = opts || {};
    const maxT = opts.maxT || 30;
    const rec = opts.recordEvery || 3;
    const hazardMul = opts.hazardMul === undefined ? 1 : opts.hazardMul;
    const grav = gravList(sys);
    const pods = leg.pods || [];
    const hazards = leg.hazards || [];
    const target = leg.target;
    const tgt = sys.bodies[target];
    let x = s0.x, z = s0.z, vx = s0.vx, vz = s0.vz, t = s0.t || 0;
    const t0 = t;
    const points = [{ x, z, t, h: 0, hull: opts.hull0 || 0 }];
    const got = {};
    let hull = opts.hull0 || 0, end = 'timeout', endBody = null, n = 0, inHazard = null;
    let best = { d: Infinity, t: t0, x, z };
    const hazardTime = {};
    while (t - t0 < maxT) {
      // Acceleration from every body with mass.
      let ax = 0, az = 0;
      for (const id of grav) {
        const b = sys.bodies[id], p = posAt(sys, id, t);
        const dx = p.x - x, dz = p.z - z;
        const r2 = dx * dx + dz * dz + SOFT * SOFT;
        const inv = b.gm / (r2 * Math.sqrt(r2));
        ax += dx * inv; az += dz * inv;
      }
      vx += ax * DT; vz += az * DT;
      x += vx * DT; z += vz * DT;
      t += DT; n++;

      // Collisions with solid bodies.
      let hit = null;
      for (const id of Object.keys(sys.bodies)) {
        const b = sys.bodies[id];
        if (!b.radius || b.station) continue;
        const p = posAt(sys, id, t);
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < (b.radius + SHIP_R) ** 2) { hit = id; break; }
      }
      if (hit) { end = 'crash'; endBody = hit; break; }

      // Target station.
      if (tgt) {
        const p = posAt(sys, target, t);
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < best.d) best = { d, t, x, z, tx: p.x, tz: p.z };
        if (d < (tgt.capture || 1.6) && (!leg.needPods || leg.needPods.every(id => got[id]))) { end = 'dock'; break; }
      }

      // Cargo pods and buoys.
      for (const pod of pods) {
        if (got[pod.id]) continue;
        const pp = pod.orbit ? posAt({ bodies: Object.assign({}, sys.bodies, { _p: pod }) }, '_p', t) : pod;
        if ((pp.x - x) ** 2 + (pp.z - z) ** 2 < (pod.r || 1.1) ** 2) got[pod.id] = t;
      }

      // Hazards drain the hull while you are inside them.
      inHazard = null;
      for (const h of hazards) {
        let inside = false;
        if (h.type === 'belt') {
          const c = posAt(sys, h.around || 'giant', t);
          const d = Math.hypot(x - c.x, z - c.z);
          inside = d > h.r0 && d < h.r1 && (!h.gap || !inGap(x - c.x, z - c.z, h.gap));
        } else if (h.type === 'field') {
          inside = Math.hypot(x - h.x, z - h.z) < h.r && !(h.corridor && inCorridor(x, z, h));
        }
        if (inside) { hull += h.dps * hazardMul * DT; inHazard = h.id; hazardTime[h.id] = (hazardTime[h.id] || 0) + DT; }
      }
      if (n % rec === 0) points.push({ x, z, t, h: inHazard ? 1 : 0, hull });
      if (hull >= 100) { end = 'hull'; break; }
      if (Math.hypot(x, z) > (leg.bounds || sys.bounds || 90)) { end = 'lost'; break; }
    }
    points.push({ x, z, t, h: inHazard ? 1 : 0, hull });
    return { points, end, endBody, t, x, z, vx, vz, hull, got, best, hazardTime };
  }

  function inGap(dx, dz, gap) {
    let a = Math.atan2(dz, dx) - gap.a;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    return Math.abs(a) < gap.w / 2;
  }
  function inCorridor(x, z, h) {
    // A straight safe lane through a debris field.
    const c = h.corridor, dx = x - c.x, dz = z - c.z;
    const ux = Math.cos(c.a), uz = Math.sin(c.a);
    const perp = Math.abs(dx * -uz + dz * ux);
    return perp < c.w / 2;
  }

  /* Apply a burn (angle in radians, power in speed units) to a state. */
  function burn(s, angle, power) {
    return { x: s.x, z: s.z, vx: s.vx + Math.cos(angle) * power, vz: s.vz + Math.sin(angle) * power, t: s.t };
  }

  /* Ship state when docked at a station at time t (moves with the station). */
  function dockedState(sys, station, t) {
    const p = posAt(sys, station, t), v = velAt(sys, station, t);
    return { x: p.x, z: p.z, vx: v.x, vz: v.z, t };
  }

  /* Score a flight for the search: docking is good, less fuel is better,
   * required pods must be collected, hull damage is penalised. */
  function score(res, power, opts) {
    if (res.end === 'dock') return power + res.hull * 0.08 + (opts.wantPods ? opts.wantPods.filter(id => !res.got[id]).length * 50 : 0);
    return 1000 + res.best.d * 4 + (res.end === 'crash' ? 20 : 0);
  }

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* Find a good burn by random sampling, then refine the best few.
   * Used for hints in the game and to compute par in tools/verify.js.
   * opts: { pMax, fuel, waitMax, samples, refine, seed, start: state fn(wait) } */
  function search(sys, leg, startFn, opts) {
    const R = rng(opts.seed || 7);
    const pMax = Math.min(opts.pMax, opts.fuel === undefined ? Infinity : opts.fuel);
    const waitMax = opts.waitMax || 0;
    const sim = { maxT: opts.maxT || 30, recordEvery: 1000, hazardMul: opts.hazardMul };
    const run = c => simulate(sys, leg, burn(startFn(c.w), c.a, c.p), sim);
    // Robust mode: a route only counts as good if small nudges to the aim,
    // power and timing still dock. That keeps par within human reach.
    const robust = opts.robust;
    const evalC = c => {
      const res = run(c);
      let s = score(res, c.p, opts);
      if (res.end === 'dock') s += (res.t - startFn(c.w).t) * (opts.timeCost || 0);
      if (robust && res.end === 'dock') {
        let ok = 0;
        const RR = rng(Math.floor(c.a * 1e4) ^ Math.floor(c.p * 1e4));
        for (let i = 0; i < robust.n; i++) {
          const n = { a: c.a + (RR() - 0.5) * 2 * robust.da, p: Math.max(0, c.p + (RR() - 0.5) * 2 * robust.dp), w: Math.max(0, c.w + (RR() - 0.5) * 2 * (waitMax ? robust.dw : 0)) };
          if (run(n).end === 'dock') ok++;
        }
        c.rob = ok / robust.n;
        if (c.rob < robust.min) s += 40 * (robust.min - c.rob) + 5;
      }
      return s;
    };
    let pool = [];
    for (let i = 0; i < (opts.samples || 400); i++) {
      const c = { a: R() * Math.PI * 2, p: R() * pMax, w: waitMax ? R() * waitMax : 0 };
      c.s = evalC(c); pool.push(c);
    }
    pool.sort((a, b) => a.s - b.s);
    const top = pool.slice(0, opts.keep || 6);
    // Local refinement: shrinking random steps around each good candidate.
    for (const c of top) {
      let sa = 0.15, sp = pMax * 0.08, sw = waitMax * 0.1;
      for (let k = 0; k < (opts.refine || 60); k++) {
        const n = { a: c.a + (R() - 0.5) * 2 * sa, p: Math.max(0, Math.min(pMax, c.p + (R() - 0.5) * 2 * sp)), w: waitMax ? Math.max(0, Math.min(waitMax, c.w + (R() - 0.5) * 2 * sw)) : 0 };
        n.s = evalC(n);
        if (n.s < c.s) { c.a = n.a; c.p = n.p; c.w = n.w; c.s = n.s; } else { sa *= 0.97; sp *= 0.97; sw *= 0.97; }
      }
    }
    top.sort((a, b) => a.s - b.s);
    const b = top[0];
    if (b && robust) evalC(b);
    return b ? { angle: b.a, power: b.p, wait: b.w, score: b.s, ok: b.s < 1000, robustness: b.rob } : null;
  }

  return { DT, SHIP_R, posAt, velAt, simulate, burn, dockedState, search, rng };
});
