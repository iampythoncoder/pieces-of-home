/* PIECES OF HOME — rules for the flying puzzles (flight, scan, beacon).
 * Built on physics.js. No graphics: main.js draws the state, and
 * tools/verify.js flies the same rules with an autopilot.
 *
 * Call F.make() once, then F.step() every physics tick with the player's
 * input. Events (clamp, deliver, hit, win, fail...) land in T.ev. */
(function (root, factory) {
  const F = factory(root.SG ? root.SG.Physics : require('./physics.js'));
  if (typeof module === 'object' && module.exports) module.exports = F;
  else { root.SG = root.SG || {}; root.SG.Flight = F; }
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const F = {};
  const hyp = Math.hypot;
  const R3 = (a, k) => a[Math.max(0, Math.min(2, (k || 1) - 1))];

  /* Skill ranks → numbers. */
  F.params = function (stats, assist) {
    const thr = stats.thrusters || 1, trc = stats.tractor || 1, scn = stats.scanner || 1;
    const prm = P.params({ engine: thr, handling: thr, nav: scn }, assist);
    prm.predict = R3([2.5, 4, 6], scn);
    prm.tow = R3([1, 1.5, 2], trc);
    prm.fuelMul = R3([1, 1.25, 1.5], thr);
    prm.clampV = R3([9, 12, 15], trc);
    prm.heavyClamp = trc >= 3;
    return prm;
  };
  F.bodiesFor = (W, ids) => P.prepBodies(W.bodies.filter(b => (ids || []).indexOf(b.id) >= 0));

  F.make = function (def, W, stats, opt) {
    opt = opt || {};
    const prm = F.params(stats, opt.assist !== false);
    const ship = P.newShip(def.start.x, def.start.z, def.start.h);
    if (def.start.v) { ship.vx = Math.cos(def.start.h) * def.start.v; ship.vz = Math.sin(def.start.h) * def.start.v; }
    ship.fuel = isFinite(def.fuel) ? def.fuel * prm.fuelMul : Infinity;
    const bodies = F.bodiesFor(W, def.bodies);
    const solids = (def.shelters || []).map(s => ({ x: s.x, z: s.z, r: s.r, solid: true, kind: 'shelter' }));
    const T = {
      def, prm, ship, bodies, phys: { bodies, grid: solids.length ? P.makeGrid(solids, 60) : null },
      frags: (def.frags || []).map(f => Object.assign({ vx: 0, vz: 0, drag: 0.1 }, f, { delivered: false, hold: 0 })),
      rocks: (def.rocks || []).map(r => Object.assign({ vx: 0, vz: 0, drag: 0.6 }, r, { scanned: false, wrong: false })),
      tow: null, t: 0, hull: def.hull || Infinity, hull0: def.hull || 0, hitCD: 0, expose: 0,
      strikes: 0, tries: 1, delivered: 0, dry: 0, released: null, relT: 0, won: false, failed: null, ev: [], bumps: 0,
    };
    if (def.towStart && T.frags[0]) T.tow = { frag: T.frags[0], len: 12, k: 10 * prm.tow };
    if (def.sling) { T.sling = def.sling; T.tow = { frag: T.frags[0], len: 0, k: 0, sling: true }; slingPose(T); }
    return T;
  };

  /* ---------- moving rock lanes (Rock Rhythm) ---------- */
  F.laneRocks = function (T, out) {
    out = out || []; out.length = 0;
    const d = T.def; if (!d.lanes) return out;
    const x0 = d.laneX[0], span = d.laneX[1] - d.laneX[0];
    d.lanes.forEach((L, li) => {
      const n = Math.ceil(span / L.gap);
      for (let k = 0; k < n; k++) {
        let x = (k * L.gap + L.v * T.t) % span; if (x < 0) x += span;
        out.push({ x: x0 + x, z: L.z + ((k * 7 + li * 3) % 5 - 2), r: 6 + ((k + li) % 3), lane: li, k });
      }
    });
    return out;
  };
  /* ---------- solar flares ---------- */
  F.flareState = function (T) {
    const f = T.def.flares; if (!f) return null;
    const C = f.calm + f.warn + f.burn, u = T.t % C;
    if (u < f.calm) return { phase: 'calm', left: f.calm + f.warn - u };
    if (u < f.calm + f.warn) return { phase: 'warn', left: f.calm + f.warn - u };
    return { phase: 'burn', left: C - u };
  };
  F.inShadow = function (T, x, z) {
    const f = T.def.flares; if (!f) return true;
    const dx = f.dir[0], dz = f.dir[1];
    for (const s of T.def.shelters || []) {
      const rx = x - s.x, rz = z - s.z, along = rx * dx + rz * dz, perp = Math.abs(rx * dz - rz * dx);
      if (along > 0 && along < 170 && perp < s.r * 0.92) return true;
    }
    return false;
  };

  function bounce(o, cx, cz, min, e) {
    const dx = o.x - cx, dz = o.z - cz, r = hyp(dx, dz) || 1e-6;
    if (r >= min) return false;
    const nx = dx / r, nz = dz / r;
    o.x = cx + nx * min; o.z = cz + nz * min;
    const vn = o.vx * nx + o.vz * nz;
    if (vn < 0) { o.vx -= nx * vn * (1 + e); o.vz -= nz * vn * (1 + e); }
    return true;
  }
  /* A tug bumping something heavy: momentum is shared by mass. */
  function collide(a, ma, b, mb, min, e) {
    const dx = b.x - a.x, dz = b.z - a.z, r = hyp(dx, dz) || 1e-6;
    if (r >= min) return 0;
    const nx = dx / r, nz = dz / r, push = (min - r);
    a.x -= nx * push * mb / (ma + mb); a.z -= nz * push * mb / (ma + mb);
    b.x += nx * push * ma / (ma + mb); b.z += nz * push * ma / (ma + mb);
    const vrel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (vrel <= 0) return 0;
    const j = (1 + e) * vrel / (1 / ma + 1 / mb);
    a.vx -= nx * j / ma; a.vz -= nz * j / ma; b.vx += nx * j / mb; b.vz += nz * j / mb;
    return vrel;
  }
  const _lane = [];
  /* Let Go Now: the Loom's sling arm swings your tug in a circle. */
  function slingPose(T) {
    const g = T.sling, s = T.ship, a = g.a0 + g.w * T.t;
    s.x = g.cx + Math.cos(a) * g.R; s.z = g.cz + Math.sin(a) * g.R;
    s.vx = -Math.sin(a) * g.R * g.w; s.vz = Math.cos(a) * g.R * g.w;
    s.h = Math.atan2(s.vz, s.vx); s.speed = g.R * Math.abs(g.w); s.thrustOut = 0; s.retroOut = 0;
    const f = T.tow && T.tow.sling ? T.tow.frag : null;
    if (f) { const r = g.R + 9; f.x = g.cx + Math.cos(a) * r; f.z = g.cz + Math.sin(a) * r; f.vx = -Math.sin(a) * r * g.w; f.vz = Math.cos(a) * r * g.w; }
  }

  /* One physics tick. inp = {thrust, retro, steer}; act = E was pressed. */
  F.step = function (T, inp, dt, act) {
    const d = T.def, s = T.ship, ev = T.ev;
    if (T.won || T.failed) return;
    T.t += dt;
    if (T.hitCD > 0) T.hitCD -= dt;
    const pev = [];
    if (T.sling) slingPose(T); else P.stepShip(s, inp, T.phys, T.prm, dt, pev);
    for (const e of pev) ev.push(e);

    // Fragments drift (or get towed).
    for (const f of T.frags) {
      if (f.delivered || (T.tow && T.tow.sling && T.tow.frag === f)) continue;
      P.stepDrifter(f, T.phys, dt);
      if (f.heavy && !(T.tow && T.tow.frag === f)) {
        const v = collide(s, 1, f, f.mass, f.r + P.SHIP_R + 0.6, 0.8);
        if (v > 1.5) { ev.push({ type: 'knock', v }); T.bumps++; }
      }
    }
    if (T.tow && !T.tow.sling) { const f = T.tow.frag; P.tether(s, f, T.tow.len, T.tow.k, dt, 1, f.mass); }
    for (const r of T.rocks) { P.stepDrifter(r, T.phys, dt); }

    // Lanes of moving rock.
    if (d.lanes) {
      F.laneRocks(T, _lane);
      for (const k of _lane) {
        if (bounce(s, k.x, k.z, k.r + P.SHIP_R, 0.6)) {
          s.vx += (d.lanes[k.lane].v) * 0.25;
          if (T.hitCD <= 0) { T.hull--; T.hitCD = 1.2; ev.push({ type: 'hit', why: 'rock' }); }
        }
        for (const f of T.frags) if (!f.delivered) bounce(f, k.x, k.z, k.r + f.r, 0.5);
      }
    }
    // Flares.
    if (d.flares) {
      const st = F.flareState(T);
      if (st.phase !== T.flarePhase) { ev.push({ type: 'flare', phase: st.phase }); T.flarePhase = st.phase; }
      if (st.phase === 'burn' && !F.inShadow(T, s.x, s.z)) {
        T.expose += dt;
        if (T.expose >= 1.0) { T.expose = 0; T.hull--; ev.push({ type: 'hit', why: 'flare' }); }
      } else T.expose = Math.max(0, T.expose - dt * 0.5);
    }

    // E: clamp, release, or scan.
    if (act) {
      if (T.tow) {
        T.released = T.tow.frag; T.relT = 0; T.tow = null;
        ev.push({ type: 'release' });
      } else if (d.type === 'scan') {
        let best = null, bd = 1e9;
        for (const r of T.rocks) { const dd = hyp(r.x - s.x, r.z - s.z); if (dd < r.r + 18 && dd < bd && !r.wrong) { best = r; bd = dd; } }
        if (!best) ev.push({ type: 'nothing' });
        else if (!best.scanned) { best.scanned = true; ev.push({ type: 'scan', id: best.id }); }
        else if (best.id === d.answer) { T.won = true; T.wonFrag = best; ev.push({ type: 'correct', id: best.id }); ev.push({ type: 'win' }); return; }
        else { best.wrong = true; T.strikes++; ev.push({ type: 'wrong', id: best.id }); }
      } else {
        let best = null, bd = 1e9;
        for (const f of T.frags) { if (f.delivered) continue; const dd = hyp(f.x - s.x, f.z - s.z); if (dd < f.r + 11 && dd < bd) { best = f; bd = dd; } }
        if (!best) ev.push({ type: 'nothing' });
        else if (best.heavy && !T.prm.heavyClamp) ev.push({ type: 'tooHeavy' });
        else {
          const rv = hyp(best.vx - s.vx, best.vz - s.vz);
          if (rv > T.prm.clampV) ev.push({ type: 'tooFast', v: rv });
          else { T.tow = { frag: best, len: 11, k: 10 * T.prm.tow }; T.released = null; ev.push({ type: 'clamp', id: best.id }); }
        }
      }
    }

    // Goals.
    const g = d.goal || {};
    if (g.kind === 'deliver') {
      const c = g.catcher;
      for (const f of T.frags) {
        if (f.delivered) continue;
        const dd = hyp(f.x - c.x, f.z - c.z), sp = hyp(f.vx, f.vz);
        if (dd < c.r && sp < 7) {
          f.hold += dt;
          if (f.hold >= 0.4) {
            f.hold = 0;
            if (g.order && g.order[T.delivered] !== f.id) {
              if (T.tow && T.tow.frag === f) T.tow = null;
              const nx = (f.x - c.x) / (dd || 1), nz = (f.z - c.z) / (dd || 1);
              f.vx = (nx || 1) * 14; f.vz = nz * 14; T.strikes++;
              ev.push({ type: 'order', id: f.id, need: g.order[T.delivered] });
            } else {
              f.delivered = true; T.delivered++;
              if (T.tow && T.tow.frag === f) T.tow = null;
              ev.push({ type: 'deliver', id: f.id });
              if (T.delivered >= T.frags.length) { T.won = true; ev.push({ type: 'win' }); return; }
            }
          }
        } else f.hold = Math.max(0, f.hold - dt);
      }
    } else if (g.kind === 'touch') {
      const f = T.frags[0];
      if (hyp(f.x - s.x, f.z - s.z) < (T.def.touchR || f.r + 8)) { T.won = true; ev.push({ type: 'clamp', id: f.id }); ev.push({ type: 'win' }); return; }
    } else if (g.kind === 'reach') {
      const f = T.frags[0], c = g.catcher;
      if (hyp(f.x - c.x, f.z - c.z) < c.r) { T.won = true; ev.push({ type: 'win' }); return; }
    } else if (g.kind === 'release') {
      const c = g.catcher;
      if (T.released) {
        T.relT += dt;
        const f = T.released;
        if (hyp(f.x - c.x, f.z - c.z) < c.r) { T.won = true; ev.push({ type: 'win' }); return; }
        if (T.relT > 10) { T.failed = 'missed'; ev.push({ type: 'fail', why: 'missed' }); return; }
      }
    }

    // Ways to fail.
    if (T.hull <= 0) { T.failed = 'hull'; ev.push({ type: 'fail', why: 'hull' }); return; }
    if (d.time && T.t > d.time && !(g.kind === 'release' && T.released)) { T.failed = 'time'; ev.push({ type: 'fail', why: 'time' }); return; }
    if (s.fuel <= 0 && g.kind !== 'release' && g.kind !== 'touch') { T.dry += dt; if (T.dry > 10) { T.failed = 'fuel'; ev.push({ type: 'fail', why: 'fuel' }); return; } }
    if (hyp(s.x - d.at.x, s.z - d.at.z) > 1100) { T.failed = 'lost'; ev.push({ type: 'fail', why: 'lost' }); return; }
  };

  /* Where would this fragment drift? (for the "let go now" line and the heavy shard) */
  F.predictFrag = function (T, f, seconds, out, asIfReleased) {
    out = out || []; out.length = 0;
    const c = { x: f.x, z: f.z, vx: f.vx, vz: f.vz, drag: f.drag, gScale: 1 };
    if (asIfReleased) { /* a towed piece keeps its own velocity when you let go */ }
    const dt = 1 / 30, w = { bodies: T.bodies };
    for (let t = 0; t < seconds; t += dt) { P.stepDrifter(c, w, dt); out.push(c.x, c.z); }
    return out;
  };

  /* ---------- Bend It: launch a piece past gravity beacons ---------- */
  F.beaconRun = function (def, W, pads, dt, keep) {
    dt = dt || 1 / 60;
    const bodies = F.bodiesFor(W, def.bodies).concat(pads.map(i => ({ id: 'b' + i, x: def.pads[i].x, z: def.pads[i].z, R: 5, gm: def.beaconGM, band: 0 })));
    const f = { x: def.launch.x, z: def.launch.z, vx: def.launch.vx, vz: def.launch.vz, drag: 0 };
    const path = [], w = { bodies };
    let hit = null;
    for (let t = 0; t < def.time; t += dt) {
      P.stepDrifter(f, w, dt);
      if (keep !== false) path.push(f.x, f.z);
      if (hyp(f.x - def.catcher.x, f.z - def.catcher.z) < def.catcher.r) return { ok: true, path, t };
      for (const b of bodies) if (hyp(f.x - b.x, f.z - b.z) < b.R + 3) { hit = b.id; break; }
      if (hit) return { ok: false, path, t, hit };
      if (hyp(f.x - def.at.x, f.z - def.at.z) > 900) break;
    }
    return { ok: false, path, t: def.time, hit: 'space' };
  };
  return F;
});
