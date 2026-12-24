/* PIECES OF HOME (from SLINGSHOT) — flight physics, tracks and rival AI. No graphics in here.
 *
 * The race happens in one flat plane (the planets' equator), seen in 3D.
 * Your rocket obeys Newton: thrust pushes along the nose, nothing slows you
 * down when you let go, and every planet pulls on you (a = GM / r²).
 * Flight Assist fires small side thrusters to cancel sideways drift, with a
 * limited force, so it steers like a drifting kart without free brakes.
 *
 * This file runs in the browser (window.SG.Physics) and in Node
 * (module.exports), so tools/verify.js test-drives every track with the
 * exact same code the game uses. */
(function (root, factory) {
  const P = factory();
  if (typeof module === 'object' && module.exports) module.exports = P;
  else { root.SG = root.SG || {}; root.SG.Physics = P; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const P = {};
  P.DT = 1 / 120;        // fixed physics step (seconds)
  P.SHIP_R = 1.6;        // collision radius of a rocket

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const wrapA = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  P.clamp = clamp; P.wrapA = wrapA;

  /* Small seeded random generator, so asteroid fields are identical every run. */
  P.rng = function (seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ---------- stats → ship numbers ----------
   * Index 0, 1, 2 = rank 1, 2, 3. */
  P.STAT = {
    thrust:  [34, 39, 45],     // main engine, units/s²
    retro:   [20, 22, 25],     // retro thrusters (weaker than the main engine)
    vmax:    [72, 79, 87],     // flight computer speed limit, units/s
    turn:    [2.25, 2.6, 2.95],// how fast the nose turns, rad/s
    side:    [20, 27, 35],     // strongest sideways push Flight Assist can make
    predict: [1.6, 3, 5],      // prediction line length, seconds
    fuel:    [1, 1.3, 1.6],    // fuel tank in trials (multiplier)
    tow:     [1, 1.5, 2],      // tether strength when towing
  };
  P.params = function (st, assist) {
    const e = clamp((st.engine || 1) - 1, 0, 2), h = clamp((st.handling || 1) - 1, 0, 2), n = clamp((st.nav || 1) - 1, 0, 2);
    const V = P.STAT;
    return {
      thrust: V.thrust[e], retro: V.retro[e], vmax: V.vmax[e], tow: V.tow[e], fuelMul: V.fuel[e],
      turn: V.turn[h], side: assist === false ? 0 : V.side[h], grip: assist === false ? 0 : 2.6,
      predict: V.predict[n], boostAcc: 46, boostV: 38,
    };
  };

  /* ---------- planets and moons ---------- */
  P.prepBodies = list => list.map(b => Object.assign({}, b, { gm: b.g * b.R * b.R }));

  /* Gravity from every body, plus which body you are closest to skimming. */
  P.gravity = function (bodies, x, z) {
    let ax = 0, az = 0, near = null, alt = Infinity, rel = Infinity;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const dx = b.x - x, dz = b.z - z, r = Math.sqrt(dx * dx + dz * dz) || 1e-6;
      const rr = Math.max(r, b.R);
      const a = b.gm / (rr * rr);
      ax += (dx / r) * a; az += (dz / r) * a;
      const al = r - b.R, q = al / b.band;
      if (q < rel) { rel = q; near = b; alt = al; }
    }
    return { ax, az, near, alt };
  };

  /* ---------- asteroid fields ----------
   * Rocks are placed with a seeded random generator. Rocks near the race
   * plane are solid; rocks far above or below are only scenery.
   * `clear` is a list of polylines with widths that rocks must stay out of
   * (race lanes, the miners' corridor, the Needle gap). */
  P.makeRocks = function (fields, clear) {
    const out = [];
    const near = (x, z, pad) => {
      for (const c of clear) {
        const w = c.w + pad;
        for (let i = 0; i < c.pts.length - (c.closed ? 0 : 1); i++) {
          const a = c.pts[i], b = c.pts[(i + 1) % c.pts.length];
          const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
          const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / L2, 0, 1);
          const px = a.x + dx * t - x, pz = a.z + dz * t - z;
          if (px * px + pz * pz < w * w) return true;
        }
      }
      return false;
    };
    for (const f of fields) {
      const R = P.rng(f.seed);
      let made = 0, tries = 0;
      while (made < f.count && tries < f.count * 30) {
        tries++;
        let x, z;
        if (f.ring) {
          const a = (f.a0 + (f.a1 - f.a0) * R()) * Math.PI / 180;
          const r = f.r0 + (f.r1 - f.r0) * R();
          if (f.gap && r > f.gap[0] && r < f.gap[1]) continue;
          x = f.cx + Math.cos(a) * r; z = f.cz + Math.sin(a) * r;
        } else {
          const a = R() * Math.PI * 2, r = f.r * Math.sqrt(R());
          x = f.cx + Math.cos(a) * r; z = f.cz + Math.sin(a) * r;
        }
        const size = f.min + (f.max - f.min) * Math.pow(R(), 2.2);
        const solid = R() < f.solid;
        const y = solid ? (R() - 0.5) * 2 : (R() < 0.5 ? -1 : 1) * (size + 4 + R() * (f.spread || 40));
        if (solid && near(x, z, size + 2)) continue;
        out.push({ x, z, y, r: size, solid, rot: R() * 6.283, spin: (R() - 0.5) * 0.6, shape: Math.floor(R() * 3), kind: f.kind || 'rock' });
        made++;
      }
      if (f.fixed) for (const q of f.fixed) out.push(Object.assign({ y: 0, solid: true, rot: 0, spin: 0.2, shape: 0, kind: f.kind || 'rock' }, q));
    }
    return out;
  };
  P.makeGrid = function (rocks, cell) {
    const g = new Map();
    cell = cell || 40;
    for (const r of rocks) {
      if (!r.solid) continue;
      const k = Math.floor(r.x / cell) + ',' + Math.floor(r.z / cell);
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(r);
    }
    return { cell, g };
  };
  P.rocksNear = function (grid, x, z, out) {
    out.length = 0;
    const cx = Math.floor(x / grid.cell), cz = Math.floor(z / grid.cell);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const l = grid.g.get((cx + i) + ',' + (cz + j));
      if (l) for (const r of l) out.push(r);
    }
    return out;
  };

  /* ---------- the rocket ---------- */
  P.newShip = (x, z, h) => ({ x, z, vx: 0, vz: 0, h, w: 0, boostT: 0, boostTier: 0, charge: 0, chargeTier: 0, skim: null, bumpT: 0, fuel: Infinity, mass: 1, thrustOut: 0, retroOut: 0, speed: 0 });

  const _rocks = [];
  /* One physics step. `inp` = {thrust 0..1, retro 0..1, steer -1..1}.
   * Events (bumps, slingshots) are pushed onto `ev` if given. */
  P.stepShip = function (s, inp, world, prm, dt, ev) {
    // Turn the nose (rotation thrusters are cheap and don't use fuel).
    const wT = clamp(inp.steer || 0, -1, 1) * prm.turn;
    s.w += (wT - s.w) * Math.min(1, dt * 10);
    s.h = wrapA(s.h + s.w * dt);
    const cx = Math.cos(s.h), cz = Math.sin(s.h);

    const g = P.gravity(world.bodies, s.x, s.z);
    let ax = g.ax, az = g.az;
    let th = clamp(inp.thrust || 0, 0, 1), rt = clamp(inp.retro || 0, 0, 1);
    if (s.fuel <= 0) { th = 0; rt = 0; }
    s.thrustOut = th; s.retroOut = rt;
    // Economy mode (Around the Back): the engine alone can't push you past prm.eco.
    if (prm.eco && th > 0) th *= clamp((prm.eco - (s.vx * cx + s.vz * cz)) / 3, 0, 1);
    const m = s.mass || 1;
    if (th > 0) { ax += cx * prm.thrust * th / m; az += cz * prm.thrust * th / m; }
    if (rt > 0) { ax -= cx * prm.retro * rt / m; az -= cz * prm.retro * rt / m; }
    if (s.fuel !== Infinity) s.fuel = Math.max(0, s.fuel - dt * (th + rt * 0.6));
    if (s.boostT > 0) { ax += cx * prm.boostAcc / m; az += cz * prm.boostAcc / m; s.boostT -= dt; if (s.boostT <= 0) s.boostTier = 0; }
    s.vx += ax * dt; s.vz += az * dt;

    // Flight Assist: side thrusters push against sideways drift, up to a limit.
    if (prm.side > 0) {
      const nx = -cz, nz = cx, vl = s.vx * nx + s.vz * nz;
      const want = vl * prm.grip, a = Math.min(Math.abs(want), prm.side) * Math.sign(want);
      const dv = clamp(a * dt, -Math.abs(vl), Math.abs(vl));
      s.vx -= nx * dv; s.vz -= nz * dv;
    }
    // Flight computer speed limit: extra speed bleeds off gently, so
    // slingshots and boosts still feel fast.
    const sp = Math.hypot(s.vx, s.vz), cap = prm.eco && s.boostT <= 0 ? prm.eco : prm.vmax + (s.boostT > 0 ? prm.boostV : 0);
    if (sp > cap) { const ns = cap + (sp - cap) * Math.exp(-(prm.eco && s.boostT <= 0 ? prm.bleed : 1.5) * dt); s.vx *= ns / sp; s.vz *= ns / sp; }
    // Skim grip: inside a skim band the path (and the nose) curls round the body. Speed is unchanged.
    if (prm.skimGrip && g.near && g.alt < g.near.band && g.alt > -1) {
      const q = g.near, rx = s.x - q.x, rz = s.z - q.z, rr = Math.hypot(rx, rz) || 1, side = (rx * s.vz - rz * s.vx) / rr;
      const da = side / rr * prm.skimGrip * clamp((g.alt - 7) / 9, -1.5, 1) * dt, c = Math.cos(da), n = Math.sin(da), vx = s.vx;
      s.vx = vx * c - s.vz * n; s.vz = vx * n + s.vz * c; s.h = wrapA(s.h + da);
      // A cushion of force just above the ground, so a low pass slides instead of crashing.
      if (g.alt < 12) { const up = 90 * (1 - g.alt / 12) * dt; s.vx += rx / rr * up; s.vz += rz / rr * up; }
    }

    s.x += s.vx * dt; s.z += s.vz * dt;

    // Bumping a planet: shields bounce you off the clouds.
    for (let i = 0; i < world.bodies.length; i++) {
      const b = world.bodies[i];
      const dx = s.x - b.x, dz = s.z - b.z, r = Math.hypot(dx, dz), min = b.R + P.SHIP_R;
      if (r < min) {
        const nx = dx / r, nz = dz / r;
        s.x = b.x + nx * min; s.z = b.z + nz * min;
        const vn = s.vx * nx + s.vz * nz;
        if (vn < 0) {
          s.vx -= nx * vn * 1.45; s.vz -= nz * vn * 1.45; s.vx *= 0.82; s.vz *= 0.82;
          if (s.bumpT <= 0 && ev) ev.push({ type: 'bump', what: b.id, v: -vn });
          s.bumpT = 0.4;
        }
      }
    }
    // Bumping rocks, ice and barriers.
    if (world.grid) {
      const list = P.rocksNear(world.grid, s.x, s.z, _rocks);
      for (let i = 0; i < list.length; i++) {
        const k = list[i];
        if (k.off) continue;
        const dx = s.x - k.x, dz = s.z - k.z, r = Math.hypot(dx, dz) || 1e-6, min = k.r + P.SHIP_R;
        if (r < min) {
          const nx = dx / r, nz = dz / r;
          s.x = k.x + nx * min; s.z = k.z + nz * min;
          const vn = s.vx * nx + s.vz * nz;
          if (vn < 0) {
            s.vx -= nx * vn * 1.4; s.vz -= nz * vn * 1.4; s.vx *= 0.86; s.vz *= 0.86;
            if (s.bumpT <= 0 && ev) ev.push({ type: 'rock', what: k.kind, v: -vn });
            s.bumpT = 0.3;
          }
        }
      }
    }
    if (s.bumpT > 0) s.bumpT -= dt;

    // Skimming: flying inside a planet's skim band charges a slingshot.
    // Leaving the band fires it (blue, orange, then purple).
    const b = g.near;
    if (b && g.alt < b.band && g.alt > -1) {
      const close = 1 - clamp(g.alt / b.band, 0, 1);
      s.charge = Math.min(1, s.charge + dt * 0.36 * (prm.chargeMul || 1) * (0.3 + 0.7 * close) * clamp(sp / 55, 0.3, 1.3));
      s.skim = b.id;
      s.chargeTier = s.charge >= 1 ? 3 : s.charge >= 0.6 ? 2 : s.charge >= 0.28 ? 1 : 0;
    } else if (s.charge > 0) {
      if (s.chargeTier > 0) {
        s.boostT = Math.max(s.boostT, [0, 1.0, 1.7, 2.6][s.chargeTier]);
        s.boostTier = s.chargeTier;
        if (ev) ev.push({ type: 'slingshot', tier: s.chargeTier, what: s.skim });
      }
      s.charge = 0; s.chargeTier = 0; s.skim = null;
    }
    s.speed = Math.hypot(s.vx, s.vz);
    s.alt = g.alt; s.near = b ? b.id : null;
  };

  /* Where will I coast? Gravity only, nose held still. Used for the
   * prediction line (Navigation stat sets how far ahead it looks). */
  P.predict = function (s, world, prm, seconds, out) {
    out = out || [];
    out.length = 0;
    const c = { x: s.x, z: s.z, vx: s.vx, vz: s.vz, h: s.h, w: 0, boostT: 0, boostTier: 0, charge: 0, chargeTier: 0, bumpT: 0, fuel: Infinity, mass: s.mass, skim: null };
    const dt = 1 / 30, w2 = { bodies: world.bodies, grid: null };
    let hit = null;
    const ev = [];
    for (let t = 0; t < seconds; t += dt) {
      ev.length = 0;
      P.stepShip(c, { thrust: 0, retro: 0, steer: 0 }, w2, prm, dt, ev);
      out.push(c.x, c.z);
      if (ev.length && ev[0].type === 'bump') { hit = ev[0].what; break; }
    }
    return hit;
  };

  /* A rope between two objects: spring + damper, only pulls when taut. */
  P.tether = function (a, b, len, k, dt, mA, mB) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d <= len || d < 1e-6) return d;
    const nx = dx / d, nz = dz / d, ext = d - len;
    const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    const f = k * ext + 3 * rv;
    a.vx += nx * f / mA * dt; a.vz += nz * f / mA * dt;
    b.vx -= nx * f / mB * dt; b.vz -= nz * f / mB * dt;
    return d;
  };
  /* Something with no engine (a broken rocket, an ice hauler): gravity,
   * a little drag from leaking gas, and a soft bounce off planets. */
  P.stepDrifter = function (d, world, dt) {
    const g = P.gravity(world.bodies, d.x, d.z);
    d.vx += g.ax * dt * (d.gScale === undefined ? 1 : d.gScale); d.vz += g.az * dt * (d.gScale === undefined ? 1 : d.gScale);
    const k = Math.exp(-(d.drag === undefined ? 0.15 : d.drag) * dt); d.vx *= k; d.vz *= k;
    d.x += d.vx * dt; d.z += d.vz * dt;
    for (const b of world.bodies) {
      const dx = d.x - b.x, dz = d.z - b.z, r = Math.hypot(dx, dz), min = b.R + 2;
      if (r < min) { const nx = dx / r, nz = dz / r; d.x = b.x + nx * min; d.z = b.z + nz * min; const vn = d.vx * nx + d.vz * nz; if (vn < 0) { d.vx -= nx * vn * 1.3; d.vz -= nz * vn * 1.3; } }
    }
    d.alt = g.alt;
  };

  /* ---------- tracks ----------
   * A track is a closed smooth curve (centripetal Catmull-Rom) through
   * control points, resampled every 2 units. Points are [x, z] pairs or
   * arcs around a body: {around: 'ivo', alt: 30, a0: 10, a1: -190}. */
  P.expand = function (spec, bodyMap) {
    const out = [];
    for (const p of spec) {
      if (Array.isArray(p)) { out.push({ x: p[0], z: p[1] }); continue; }
      const b = bodyMap[p.around], r = b.R + p.alt;
      const n = p.n || Math.max(2, Math.round(Math.abs(p.a1 - p.a0) / 22));
      for (let i = 0; i <= n; i++) {
        const a = (p.a0 + ((p.a1 - p.a0) * i) / n) * Math.PI / 180;
        out.push({ x: b.x + r * Math.cos(a), z: b.z + r * Math.sin(a) });
      }
    }
    return out;
  };
  function catmull(p0, p1, p2, p3, t) {
    const d = (a, b) => Math.max(1e-4, Math.pow(Math.hypot(b.x - a.x, b.z - a.z), 0.5));
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    const tt = t1 + (t2 - t1) * t;
    const L = (a, b, ta, tb) => { const u = (tt - ta) / (tb - ta); return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u }; };
    const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
    const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
    return L(B1, B2, t1, t2);
  }
  P.buildTrack = function (def, bodies) {
    const bodyMap = {};
    bodies.forEach(b => (bodyMap[b.id] = b));
    const cp = P.expand(def.points, bodyMap);
    const n = cp.length, dense = [];
    for (let i = 0; i < n; i++) {
      const p0 = cp[(i - 1 + n) % n], p1 = cp[i], p2 = cp[(i + 1) % n], p3 = cp[(i + 2) % n];
      for (let k = 0; k < 30; k++) dense.push(catmull(p0, p1, p2, p3, k / 30));
    }
    dense.push(dense[0]);
    const cum = [0];
    for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].z - dense[i - 1].z));
    const total = cum[cum.length - 1], step = 2, N = Math.round(total / step), st = total / N;
    const X = new Float32Array(N), Z = new Float32Array(N);
    let j = 0;
    for (let i = 0; i < N; i++) {
      const s = i * st;
      while (cum[j + 1] < s) j++;
      const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
      X[i] = dense[j].x + (dense[j + 1].x - dense[j].x) * f;
      Z[i] = dense[j].z + (dense[j + 1].z - dense[j].z) * f;
    }
    const TX = new Float32Array(N), TZ = new Float32Array(N), K = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      const dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1;
      TX[i] = dx / l; TZ[i] = dz / l;
    }
    const w = 6;   // curvature over ±12 units, so it isn't noisy
    for (let i = 0; i < N; i++) {
      const a = (i - w + N) % N, b = (i + w) % N;
      const da = wrapA(Math.atan2(TZ[b], TX[b]) - Math.atan2(TZ[a], TX[a]));
      K[i] = da / (2 * w * st);
    }
    const tr = { id: def.id, x: X, z: Z, tx: TX, tz: TZ, k: K, n: N, L: total, step: st, half: def.half || 16 };
    // Gates, evenly spaced; gate 0 is the start/finish line.
    const ng = Math.max(4, Math.round(total / (def.gateEvery || 280)));
    tr.gates = [];
    for (let i = 0; i < ng; i++) {
      const s = (i * total) / ng, q = P.at(tr, s);
      tr.gates.push({ i, s, x: q.x, z: q.z, tx: q.tx, tz: q.tz, r: tr.half + 10 });
    }
    // Skim zones (where the lane runs through a planet's skim band).
    tr.skim = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const g = P.gravity(bodies, X[i], Z[i]);
      if (g.near && g.alt < g.near.band) tr.skim[i] = 1;
    }
    return tr;
  };
  P.idx = (tr, s) => { const i = Math.round(s / tr.step) % tr.n; return i < 0 ? i + tr.n : i; };
  /* Position and direction at arc length s (wraps around laps). */
  P.at = function (tr, s) {
    let u = (s / tr.step) % tr.n; if (u < 0) u += tr.n;
    const i = Math.floor(u), j = (i + 1) % tr.n, f = u - i;
    const tx = tr.tx[i] + (tr.tx[j] - tr.tx[i]) * f, tz = tr.tz[i] + (tr.tz[j] - tr.tz[i]) * f, l = Math.hypot(tx, tz) || 1;
    return { x: tr.x[i] + (tr.x[j] - tr.x[i]) * f, z: tr.z[i] + (tr.z[j] - tr.z[i]) * f, tx: tx / l, tz: tz / l, k: tr.k[i] };
  };
  /* Nearest lane sample to (x, z), searching around a hint index. */
  P.nearest = function (tr, x, z, hint, win) {
    let best = 0, bd = Infinity;
    const n = tr.n;
    if (hint === undefined || hint < 0) {
      for (let i = 0; i < n; i++) { const dx = tr.x[i] - x, dz = tr.z[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
    } else {
      for (let k = -win; k <= win; k++) { const i = (hint + k + n) % n, dx = tr.x[i] - x, dz = tr.z[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
    }
    return { i: best, d: Math.sqrt(bd) };
  };
  /* Did the segment p0 → p1 fly through gate g (forwards)? */
  P.crossGate = function (g, x0, z0, x1, z1) {
    const d0 = (x0 - g.x) * g.tx + (z0 - g.z) * g.tz, d1 = (x1 - g.x) * g.tx + (z1 - g.z) * g.tz;
    if (!(d0 < 0 && d1 >= 0)) return false;
    const f = d0 / (d0 - d1), cx = x0 + (x1 - x0) * f, cz = z0 + (z1 - z0) * f;
    const lat = Math.abs((cx - g.x) * -g.tz + (cz - g.z) * g.tx);
    return lat <= g.r;
  };

  /* ---------- assemble the whole system from world.js ---------- */
  const inRange = (s, a, b) => (a <= b ? s > a && s < b : s > a || s < b);
  function densify(pts, step) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let k = 0; k < n; k++) out.push({ x: a[0] + ((b[0] - a[0]) * k) / n, z: a[1] + ((b[1] - a[1]) * k) / n });
    }
    const l = pts[pts.length - 1]; out.push({ x: l[0], z: l[1] });
    return out;
  }
  P.trackPolyline = function (tr, every) {
    const out = [];
    for (let i = 0; i < tr.n; i += every) out.push({ x: tr.x[i], z: tr.z[i] });
    return out;
  };
  P.buildWorld = function (W) {
    const bodies = P.prepBodies(W.bodies);
    const tracks = {};
    for (const def of W.tracks) {
      const tr = P.buildTrack(def, bodies);
      tr.def = def;
      tr.shortcuts = (def.shortcuts || []).map(sc => {
        const s0 = P.nearest(tr, sc.from[0], sc.from[1]).i * tr.step, s1 = P.nearest(tr, sc.to[0], sc.to[1]).i * tr.step;
        const pts = densify(sc.points, 6);
        let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
        return Object.assign({}, sc, { s0, s1, pts, len, mainLen: ((s1 - s0) + tr.L) % tr.L });
      });
      for (const sc of tr.shortcuts) {
        tr.gates = tr.gates.filter(g => g.s === 0 || !inRange(g.s, sc.s0 - 1, sc.s1 + 30));
        const q = P.at(tr, sc.s1);
        tr.gates.push({ s: sc.s1, x: q.x, z: q.z, tx: q.tx, tz: q.tz, r: tr.half + 10, rejoin: sc.id });
      }
      tr.gates.sort((a, b) => a.s - b.s);
      tr.gates.forEach((g, i) => (g.i = i));
      tr.cells = [];
      for (const f of def.cells || []) {
        const s = f * tr.L, q = P.at(tr, s);
        for (const off of [-8, 0, 8]) tr.cells.push({ s, x: q.x - q.tz * off, z: q.z + q.tx * off });
      }
      tracks[def.id] = tr;
    }
    // Rocks: each field keeps its own lanes and shortcut paths clear.
    let rocks = [];
    for (const f of W.fields) {
      const clear = [];
      for (const id of f.clear || []) if (tracks[id]) clear.push({ pts: P.trackPolyline(tracks[id], 3), w: tracks[id].half + 6, closed: true });
      for (const id of f.clearShortcuts || []) for (const t in tracks) for (const sc of tracks[t].shortcuts) if (sc.id === id) clear.push({ pts: sc.pts, w: sc.w });
      for (const c of f.clearSpots || []) clear.push({ pts: [{ x: c[0], z: c[1] }, { x: c[0], z: c[1] }], w: c[2] });
      rocks = rocks.concat(P.makeRocks([f], clear).map(r => Object.assign(r, { field: f.id })));
    }
    // Gated shortcuts get a barrier of warning buoys across the entrance.
    for (const t in tracks) for (const sc of tracks[t].shortcuts) {
      if (!sc.gated) continue;
      // Put it where the corridor has clearly left the main lane.
      const tr = tracks[t];
      let k0 = 1;
      while (k0 < sc.pts.length - 2 && P.nearest(tr, sc.pts[k0].x, sc.pts[k0].z).d < tr.half + 22) k0++;
      sc.barrierAt = k0;
      const a = sc.pts[k0], b = sc.pts[k0 + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      for (let k = -4; k <= 4; k++) rocks.push({ x: a.x - (dz / l) * k * 4.2, z: a.z + (dx / l) * k * 4.2, y: 0, r: 2.1, solid: true, rot: 0, spin: 0, shape: 0, kind: 'barrier', group: sc.id });
    }
    return { bodies, tracks, rocks, grid: P.makeGrid(rocks, 40) };
  };

  /* ---------- rival AI ----------
   * Rivals follow the lane with a speed profile: fast on straights, slower
   * in tight turns, a boost through every skim band. A gentle "rubber band"
   * keeps the pack close to you so races stay exciting. */
  P.speedProfile = function (tr, opt) {
    const n = tr.n, v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const k = Math.max(Math.abs(tr.k[i]), 1e-5);
      v[i] = Math.min(opt.vTop, Math.sqrt(opt.aLat / k)) + (tr.skim[i] ? opt.skim : 0);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = n - 1; i >= 0; i--) { const j = (i + 1) % n; v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * opt.decel * tr.step)); }
      for (let i = 0; i < n; i++) { const j = (i - 1 + n) % n; v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * opt.accel * tr.step)); }
    }
    return v;
  };
  P.newAI = o => ({ s: o.s, v: 0, lane: o.lane, lane0: o.lane, phase: o.phase || 0, skill: o.skill || 1, x: 0, z: 0, h: 0, bank: 0, boost: 0, thrust: 1, done: false });
  P.aiStep = function (ai, tr, vprof, dt, k) {
    const i = P.idx(tr, ai.s);
    const target = vprof[i] * ai.skill * k.mul;
    const acc = target > ai.v ? (k.started ? 24 : 0) : 55;
    const prev = ai.v;
    ai.v += clamp(target - ai.v, -acc * dt, acc * dt);
    if (!k.started) ai.v = 0;
    ai.thrust = ai.v > prev - 0.01 ? 1 : 0.2;
    ai.boost = tr.skim[i] ? Math.min(1, ai.boost + dt * 3) : Math.max(0, ai.boost - dt * 1.5);
    ai.s += ai.v * dt;
    // Lane: wander a little, cut to the inside of turns.
    const kk = tr.k[i];
    const inside = Math.sign(kk) * Math.min(tr.half - 5, Math.abs(kk) * 1400);
    const want = clamp(ai.lane0 * 0.6 + Math.sin(k.t * 0.21 + ai.phase) * 4 + inside, -(tr.half - 4), tr.half - 4);
    ai.lane += (want - ai.lane) * Math.min(1, dt * 0.9);
    const p = P.at(tr, ai.s);
    const x = p.x - p.tz * ai.lane, z = p.z + p.tx * ai.lane;
    const dx = x - ai.x, dz = z - ai.z;
    if (dx * dx + dz * dz > 1e-4) ai.h = Math.atan2(dz, dx);
    else ai.h = Math.atan2(p.tz, p.tx);
    ai.bank += (clamp(kk * ai.v * 7, -0.9, 0.9) - ai.bank) * Math.min(1, dt * 4);
    ai.x = x; ai.z = z;
  };

  return P;
});
