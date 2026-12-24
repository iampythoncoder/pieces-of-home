/* PIECES OF HOME — rules for the flying puzzles and Bend It.
 * Built on physics.js. No graphics: play-flight.js draws the state, and
 * tools/verify.js flies the same rules with an autopilot.
 *
 * Call F.make() once, then F.step() every physics tick with the player's
 * input. Events (clamp, deliver, gate, retry, win...) land in T.ev.
 *
 * Every flight is built from two or three beats. A mistake never ends the
 * puzzle: F.retry() puts you back at the last checkpoint (T.cp) after a short
 * pause (T.down) and says why (T.why). */
(function (root, factory) {
  const F = factory(root.SG ? root.SG.Physics : require('./physics.js'));
  if (typeof module === 'object' && module.exports) module.exports = F;
  else { root.SG = root.SG || {}; root.SG.Flight = F; }
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const F = {};
  const hyp = Math.hypot, clamp = P.clamp;
  const R3 = (a, k) => a[Math.max(0, Math.min(2, (k || 1) - 1))];

  /* Skill ranks → numbers. */
  F.params = function (stats, assist, extra) {
    const thr = stats.thrusters || 1, trc = stats.tractor || 1, scn = stats.scanner || 1;
    const prm = P.params({ engine: thr, handling: thr, nav: scn }, assist);
    prm.predict = R3([2.5, 4, 6], scn);
    prm.tow = R3([1, 1.5, 2], trc);
    prm.fuelMul = R3([1, 1.25, 1.5], thr);
    prm.clampV = R3([12, 15, 18], trc);
    prm.reach = R3([0, 6, 12], trc);        // Around the Back: how far the clamp grabs
    prm.heavyClamp = trc >= 3;
    prm.guide = R3([1, 1.6, 9], scn);       // length of the aim guides
    return Object.assign(prm, extra || {});
  };
  /* Real bodies by name, plus any gravity buoys that belong to the puzzle. */
  F.bodiesFor = (W, ids, extra) => P.prepBodies(W.bodies.filter(b => (ids || []).indexOf(b.id) >= 0).concat(extra || []));

  F.make = function (def, W, stats, opt) {
    opt = opt || {};
    const prm = F.params(stats, opt.assist !== false, def.prm);
    const ship = P.newShip(def.start.x, def.start.z, def.start.h);
    if (def.start.v) { ship.vx = Math.cos(def.start.h) * def.start.v; ship.vz = Math.sin(def.start.h) * def.start.v; }
    ship.fuel = isFinite(def.fuel) ? def.fuel * prm.fuelMul : Infinity;
    const bodies = F.bodiesFor(W, def.bodies, def.buoys);
    const shel = (def.shelters || []).map(s => ({ x: s.x, z: s.z, x0: s.x, r: s.r, move: s.move || 0, period: s.period || 10, solid: true, kind: 'shelter' }));
    const T = {
      def, prm, ship, bodies, shel, phys: { bodies, grid: shel.length ? P.makeGrid(shel, 80) : null },
      frags: (def.frags || []).map(f => Object.assign({ vx: 0, vz: 0, drag: 0.1 }, f, { delivered: false, hold: 0 })),
      rocks: (def.rocks || []).map(r => Object.assign({ vx: 0, vz: 0, drag: 0.6 }, r, { scanned: false, wrong: false })),
      tow: null, t: 0, hull: def.hull || Infinity, hull0: def.hull || 0, hitCD: 0, hits: 0,
      strikes: 0, delivered: 0, won: false, failed: null, ev: [],
      leg: 0, retries: 0, down: 0, why: null, wait: false, cp: null, slings: 0, moonTier: 0, gold: false,
    };
    if (def.stages) { T.stage = 0; T.tries = 0; T.missed = 0; }
    if (def.sling) { T.arm = { a: 0, cx: def.sling.cx, cz: def.sling.cz, R: def.sling.R }; slingStage(T, 0); }
    if (def.cue) cueStage(T, 0);
    if (def.lanes) T.beat = 0;
    if (def.flares) { T.flT = 0; T.flN = 0; T.passed = []; }
    save(T);
    return T;
  };

  /* ---------- checkpoints ---------- */
  function save(T) {
    T.cp = { ship: Object.assign({}, T.ship), frags: T.frags.map(f => Object.assign({}, f)), tow: T.tow ? { i: T.frags.indexOf(T.tow.frag), len: T.tow.len, k: T.tow.k } : null, leg: T.leg, slings: T.slings };
  }
  function parked(T) { const s = T.cp.ship; s.vx = s.vz = s.w = s.speed = 0; s.bumpT = 0; for (const f of T.cp.frags) f.vx = f.vz = 0; }
  F.retry = function (T, why) {
    if (T.down > 0 || T.won) return;
    T.retries++; T.down = 1.5; T.why = why; T.ev.push({ type: 'retry', why });
  };
  function restore(T) {
    const c = T.cp;
    Object.assign(T.ship, c.ship); c.frags.forEach((f, i) => Object.assign(T.frags[i], f));
    T.tow = c.tow ? { frag: T.frags[c.tow.i], len: c.tow.len, k: c.tow.k } : null;
    T.leg = c.leg; T.slings = c.slings; T.hull = T.hull0 || Infinity; T.hitCD = 0;
    if (T.def.flares) { T.flT = 0; T.passed = []; }
    T.wait = T.ship.speed > 20;   // back in at full speed: hold still until you touch a control
    T.ev.push({ type: 'respawn' });
  }
  const checkpoint = (T, leg, still) => { T.leg = leg; T.hull = T.hull0 || Infinity; save(T); if (still) parked(T); T.ev.push({ type: 'checkpoint', leg }); };

  /* ---------- Rock Rhythm: rows of rock that step on the beat ---------- */
  F.beatLen = T => (T.leg >= T.def.beat.fastLeg ? T.def.beat.fast : T.def.beat.slow);
  const stepEase = b => { const n = Math.floor(b), f = clamp((b - n) / 0.34, 0, 1); return n + f * f * (3 - 2 * f); };
  /* Rocks of row L at beat b: a repeating pattern, one cell further along each beat. */
  F.laneRocks = function (T, out, beat) {
    out = out || []; out.length = 0;
    const d = T.def; if (!d.lanes) return out;
    const b = stepEase(beat === undefined ? T.beat : beat), C = d.cell;
    d.lanes.forEach((L, li) => {
      const n = L.pat.length, off = L.dir * b + (L.at || 0);
      const k0 = Math.floor((-d.laneW / C - off)), k1 = Math.ceil(d.laneW / C - off);
      for (let k = k0; k <= k1; k++) {
        if (L.pat[((k % n) + n) % n] !== 'X') continue;
        const x = (k + off) * C; if (Math.abs(x) > d.laneW) continue;
        out.push({ x: d.at.x + x, z: L.z, r: L.r || 8, lane: li, k });
      }
    });
    return out;
  };
  const _probe = [];
  /* Is row li clear at x (offset from the middle) from beat b0 to b1? */
  F.laneOpen = function (T, li, x, b0, b1, pad) {
    for (let b = b0; b <= b1 + 1e-6; b += 0.1) { F.laneRocks(T, _probe, b); for (const k of _probe) if (k.lane === li && Math.abs(k.x - T.def.at.x - x) < k.r + (pad || 4)) return false; }
    return true;
  };
  /* The rows between the tug and its next stop, nearest first. */
  F.rowsAhead = function (T) {
    const d = T.def, z = T.ship.z, home = T.leg >= d.beat.fastLeg, stops = d.pads.map(p => p.z);
    const to = home ? Math.min(...stops.concat(d.goal.catcher.z).filter(q => q > z + 12)) : Math.max(...stops.concat(T.frags[0].z).filter(q => q < z - 12));
    return d.lanes.map((L, i) => i).filter(i => (d.lanes[i].z - z) * (d.lanes[i].z - to) < 0).sort((a, b) => Math.abs(d.lanes[a].z - z) - Math.abs(d.lanes[b].z - z));
  };
  /* Lamps: if you set off straight across right now, would you get through? Checks a quick
   * crossing and a slower one, from the tug's own thrust and what it's towing. */
  F.goNow = function (T, x) {
    const rows = F.rowsAhead(T), a = T.prm.thrust / (1 + (T.tow ? T.tow.frag.mass : 0)), L = F.beatLen(T);
    const at = (d, k) => { const acc = a * k, vm = 34, d1 = vm * vm / (2 * acc); return d <= 0 ? 0 : d < d1 ? Math.sqrt(2 * d / acc) : vm / acc + (d - d1) / vm; };
    return rows.length > 0 && rows.every(i => { const d = Math.abs(T.def.lanes[i].z - T.ship.z); return F.laneOpen(T, i, x === undefined ? T.ship.x - T.def.at.x : x, T.beat + (0.1 + at(d - 10, 1)) / L, T.beat + (0.35 + at(d + 10, T.tow ? 0.65 : 0.8)) / L, 2.5); });
  };

  /* ---------- Solar Flare: calm, warning, then a wave sweeping away from the Sun ---------- */
  F.waves = T => (T.leg >= T.def.flares.doubleLeg ? 2 : 1);
  F.flareState = function (T) {
    const f = T.def.flares; if (!f) return null;
    const n = F.waves(T), burn = f.sweep + (n - 1) * f.gap, u = T.flT;
    if (u < f.calm) return { phase: 'calm', left: f.calm + f.warn - u, k: 0, fronts: [], n };
    if (u < f.calm + f.warn) return { phase: 'warn', left: f.calm + f.warn - u, k: (u - f.calm) / f.warn, fronts: [], n };
    const b = u - f.calm - f.warn, fronts = [];
    for (let i = 0; i < n; i++) { const q = (b - i * f.gap) / f.sweep; if (q >= 0 && q <= 1) fronts[i] = f.z0 + (f.z1 - f.z0) * q; }
    return { phase: 'burn', left: burn - b, k: b / burn, fronts, n };
  };
  F.shadowAt = function (T, x, z) {
    const L = T.shel || [], len = (T.def.flares || {}).shadow || 170;
    for (let i = 0; i < L.length; i++) { const s = L[i], dz = z - s.z; if (dz > 0 && dz < len && Math.abs(x - s.x) < s.r * 0.92) return i; }
    return -1;
  };
  F.inShadow = (T, x, z) => F.shadowAt(T, x, z) >= 0;

  /* ---------- collisions ---------- */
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
  /* A flat iron slab (a cushion): bounce off the segment (x1,z1)-(x2,z2). */
  function cushion(o, r, w, e) {
    const dx = w.x2 - w.x1, dz = w.z2 - w.z1, L2 = dx * dx + dz * dz, u = clamp(((o.x - w.x1) * dx + (o.z - w.z1) * dz) / L2, 0, 1);
    return bounce(o, w.x1 + dx * u, w.z1 + dz * u, r + 2, e);
  }

  /* ---------- Let Go Now: the Loom's sling arm ---------- */
  function slingStage(T, i) {
    T.stage = i; T.st = T.def.stages[i]; T.fly = null; T.arm.a = i ? T.arm.a : T.st.a0;
    T.tow = { frag: T.frags[i], len: 0, k: 0, sling: true }; slingPose(T);
  }
  F.catcherAt = function (T, t) {
    const st = T.st || T.def.goal, c = st.catcher; if (!c) return null;
    if (!c.move) return c;
    const q = Math.sin((t === undefined ? T.t : t) * 2 * Math.PI / c.period);
    return { x: c.x + c.move[0] * q, z: c.z + c.move[1] * q, r: c.r };
  };
  function slingPose(T) {
    const g = T.arm, w = T.st.w, s = T.ship, a = g.a;
    s.x = g.cx + Math.cos(a) * g.R; s.z = g.cz + Math.sin(a) * g.R;
    s.vx = -Math.sin(a) * g.R * w; s.vz = Math.cos(a) * g.R * w;
    s.h = Math.atan2(s.vz, s.vx); s.speed = g.R * Math.abs(w); s.thrustOut = 0; s.retroOut = 0;
    const f = T.tow && T.tow.sling ? T.tow.frag : null;
    if (f) { const r = g.R + 9; f.x = g.cx + Math.cos(a) * r; f.z = g.cz + Math.sin(a) * r; f.vx = -Math.sin(a) * r * w; f.vz = Math.cos(a) * r * w; }
  }
  /* What happens to a piece let go at (x, z, vx, vz) at time t0? */
  F.slingRun = function (T, f, t0, out) {
    const c = { x: f.x, z: f.z, vx: f.vx, vz: f.vz, drag: 0 }, w = { bodies: T.bodies }, dt = 1 / 60;
    if (out) out.length = 0;
    for (let t = 0; t < 9; t += dt) {
      P.stepDrifter(c, w, dt); if (out) out.push(c.x, c.z);
      const g = F.catcherAt(T, t0 + t), d = hyp(c.x - g.x, c.z - g.z);
      if (d < g.r) return { ok: true, t };
      for (const b of T.bodies) if (hyp(c.x - b.x, c.z - b.z) < b.R + 4) return { ok: false, hit: b.id, t };
    }
    return { ok: false, t: 9 };
  };
  function stepSling(T, dt, act) {
    const st = T.st; T.arm.a += st.w * dt; slingPose(T);
    if (T.pause > 0) {
      T.pause -= dt;
      if (T.pause <= 0) { if (T.next >= T.def.stages.length) win(T); else { slingStage(T, T.next); T.ev.push({ type: 'stage', i: T.next }); } }
      return;
    }
    if (act && T.tow) { T.fly = T.tow.frag; T.fly.drag = 0; T.relT = 0; T.near = 1e9; T.tow = null; T.tries++; T.ev.push({ type: 'release' }); return; }
    const f = T.fly; if (!f) return;
    P.stepDrifter(f, T.phys, dt); T.relT += dt;
    const c = F.catcherAt(T), d = hyp(f.x - c.x, f.z - c.z);
    T.near = Math.min(T.near, d);
    let why = null;
    if (d < c.r) {
      f.delivered = true; T.delivered++; T.fly = null; T.pause = 1.3; T.next = T.stage + 1; T.clean = (T.clean || 0) + (T.missed ? 0 : 1); T.missed = 0;
      T.ev.push({ type: 'deliver', id: f.id }); return;
    }
    for (const b of T.bodies) if (hyp(f.x - b.x, f.z - b.z) < b.R + 4) why = 'moon';
    if (!why && (T.relT > 9 || hyp(f.x - T.arm.cx, f.z - T.arm.cz) > T.def.far)) why = 'missed';
    if (why) { T.missed++; T.retries++; T.why = why; T.fly = null; T.tow = { frag: f, len: 0, k: 0, sling: true }; slingPose(T); T.ev.push({ type: 'miss', why, near: T.near - c.r }); }
  }

  /* ---------- Heavy Lift: billiards with a core shard ---------- */
  const CUE = { back: 30, turn: 1.25, v0: 62, v1: 120, e: 0.8, bank: 0.92 };
  function cueStage(T, i) {
    T.stage = i; T.st = T.def.stages[i];
    const st = T.st; T.bodies = P.prepBodies(st.buoys || []); T.phys = { bodies: T.bodies, grid: null };
    T.cue = { mode: 'aim', a: st.aim, pow: 0, last: 0.5, held: 0, armed: false };
    cuePlace(T);
  }
  function cuePlace(T) {
    const f = T.frags[0], st = T.st, q = T.cue, s = T.ship;
    f.x = st.shard.x; f.z = st.shard.z; f.vx = f.vz = 0; T.tow = null;
    q.mode = 'aim'; q.pow = 0; q.armed = false; q.t = 0; q.hits = 0; s.vx = s.vz = 0; s.speed = 0; s.thrustOut = 0; s.retroOut = 0;
    cuePose(T);
  }
  function cuePose(T) {
    const s = T.ship, q = T.cue, f = T.frags[0], r = CUE.back + q.pow * 12;
    s.x = f.x - Math.cos(q.a) * r; s.z = f.z - Math.sin(q.a) * r; s.h = q.a; s.w = 0;
  }
  F.cueSpeed = pow => { const v = CUE.v0 + (CUE.v1 - CUE.v0) * pow; return (1 + CUE.e) * v / (1 + 4); };
  /* Move the shard one tick on the table: gravity buoys, slabs and boulders. Returns 'bank' on a bounce. */
  function rollShard(T, f, dt) {
    P.stepDrifter(f, T.phys, dt);
    let hit = null; const st = T.st;
    for (const w of st.slabs || []) if (cushion(f, f.r, w, CUE.bank)) hit = 'bank';
    for (const k of st.boulders || []) if (bounce(f, k.x, k.z, k.r + f.r, 0.8)) hit = 'rock';
    return hit;
  }
  /* Where would the shard roll? Used by the aim guide and by verify.js. */
  F.cueRun = function (T, a, pow, out) {
    const f = { x: T.st.shard.x, z: T.st.shard.z, vx: Math.cos(a) * F.cueSpeed(pow), vz: Math.sin(a) * F.cueSpeed(pow), r: T.frags[0].r, drag: T.frags[0].drag }, c = T.st.catcher, dt = 1 / 120;
    let banks = 0, last = -1; if (out) out.length = 0;
    for (let t = 0, i = 0; t < T.def.roll; t += dt, i++) {
      const h = rollShard(T, f, dt); if (h) { if (t - last > 0.15) banks++; last = t; }
      if (out && i % 4 === 0) out.push(f.x, f.z);
      if (hyp(f.x - c.x, f.z - c.z) < c.r) return { ok: true, t, banks };
      if (offTable(T, f)) break;
    }
    return { ok: false, banks };
  };
  const offTable = (T, f) => hyp(f.x - T.st.mid.x, f.z - T.st.mid.z) > T.st.mid.r;
  function stepCue(T, inp, dt, act) {
    const q = T.cue, s = T.ship, f = T.frags[0], c = T.st.catcher;
    if (T.pause > 0) {
      T.pause -= dt; rollShardSoft(T, f, c, dt); s.x += s.vx * dt; s.z += s.vz * dt; s.vx *= 1 - dt; s.vz *= 1 - dt;
      if (T.pause <= 0) { if (T.next >= T.def.stages.length) win(T); else { cueStage(T, T.next); T.ev.push({ type: 'stage', i: T.next }); } }
      return;
    }
    if (q.mode === 'tow') { stepTow(T, inp, dt, act); if (hyp(f.x - c.x, f.z - c.z) < c.r) potted(T); else if (offTable(T, s) && hyp(s.x - T.st.mid.x, s.z - T.st.mid.z) > T.st.mid.r + 80) { F.retry(T, 'lost'); } return; }
    if (q.mode === 'aim') {
      if (act) {
        if (T.prm.heavyClamp) { q.mode = 'tow'; s.x = f.x - Math.cos(q.a) * 12; s.z = f.z - Math.sin(q.a) * 12; T.tow = { frag: f, len: 12, k: 10 * T.prm.tow }; T.tries++; T.ev.push({ type: 'clamp', id: f.id }); return; }
        T.ev.push({ type: 'tooHeavy' });
      }
      // Turning starts slow (fine aim) and speeds up while you hold the key.
      const st = clamp(inp.steer || 0, -1, 1);
      q.held = st ? q.held + dt : 0; q.a = P.wrapA(q.a + st * CUE.turn * clamp(0.16 + q.held * 0.9, 0.16, 1) * dt);
      if (!inp.thrust) q.armed = true;
      if (q.armed && inp.thrust > 0.3) { q.pow = Math.min(1, q.pow + dt / 1.5); if (!q.on) { q.on = true; T.ev.push({ type: 'charge' }); } }
      else if (q.on) { q.on = false; if (inp.retro > 0.3) q.pow = 0; else { q.last = q.pow; q.mode = 'dash'; q.t = 0; T.tries++; const v = CUE.v0 + (CUE.v1 - CUE.v0) * q.pow; s.vx = Math.cos(q.a) * v; s.vz = Math.sin(q.a) * v; s.speed = v; T.ev.push({ type: 'dash', pow: q.pow }); } }
      if (inp.retro > 0.3 && q.on) { q.on = false; q.pow = 0; q.armed = false; T.ev.push({ type: 'cancel' }); }
      s.thrustOut = q.pow * 0.5;
      if (q.mode === 'aim') cuePose(T);
      return;
    }
    q.t += dt;
    if (q.mode === 'dash') {
      s.thrustOut = 1; s.x += s.vx * dt; s.z += s.vz * dt;
      const v = collide(s, 1, f, f.mass, f.r + P.SHIP_R + 1.4, CUE.e);
      if (v) { q.mode = 'roll'; q.t = 0; q.last2 = -1; T.ev.push({ type: 'knock', v }); }
      return;
    }
    // Rolling: the tug drifts back while the shard goes where you sent it.
    s.thrustOut = 0; s.x += s.vx * dt; s.z += s.vz * dt; const k = Math.exp(-1.6 * dt); s.vx *= k; s.vz *= k; s.speed = hyp(s.vx, s.vz);
    const h = rollShard(T, f, dt); if (h) { if (q.t - q.last2 > 0.15) { q.hits++; T.ev.push({ type: 'bank', what: h }); } q.last2 = q.t; }
    if (hyp(f.x - c.x, f.z - c.z) < c.r) { potted(T); return; }
    if (q.t > T.def.roll || offTable(T, f)) { T.retries++; T.missed++; T.why = q.hits ? 'offbank' : 'missed'; T.ev.push({ type: 'miss', why: T.why }); cuePlace(T); }
  }
  function potted(T) { T.pause = 1.5; T.next = T.stage + 1; T.delivered++; T.missed = 0; T.tow = null; T.cue.mode = 'in'; T.ev.push({ type: 'deliver', id: 'a' }); }
  function rollShardSoft(T, f, c, dt) { const k = Math.min(1, dt * 3); f.vx *= 1 - k; f.vz *= 1 - k; f.x += (c.x - f.x) * k + f.vx * dt; f.z += (c.z - f.z) * k + f.vz * dt; }

  function win(T) { T.won = true; T.ev.push({ type: 'win' }); }
  /* Free flight with something on the tether. */
  function stepTow(T, inp, dt, act) {
    const pev = [], s = T.ship; P.stepShip(s, inp, T.phys, T.prm, dt, pev); for (const e of pev) T.ev.push(e);
    for (const f of T.frags) { if (f.delivered) continue; if (T.cue) rollShard(T, f, dt); else P.stepDrifter(f, T.phys, dt); }
    if (T.tow) P.tether(s, T.tow.frag, T.tow.len, T.tow.k, dt, 1, T.tow.frag.mass);
    if (T.cue) { for (const w of T.st.slabs || []) cushion(s, 3, w, 0.4); for (const k of T.st.boulders || []) bounce(s, k.x, k.z, k.r + 3, 0.4); }
  }

  const _lane = [];
  /* One physics tick. inp = {thrust, retro, steer}; act = E was pressed. */
  F.step = function (T, inp, dt, act) {
    const d = T.def, s = T.ship, ev = T.ev;
    if (T.won || T.failed) return;
    if (T.down > 0) { T.down -= dt; if (T.down <= 0) restore(T); return; }
    if (T.wait) { if (inp.thrust || inp.retro || inp.steer || act) T.wait = false; else return; }
    T.t += dt;
    if (T.hitCD > 0) T.hitCD -= dt;
    if (d.sling) { stepSling(T, dt, act); return; }
    if (d.cue) { stepCue(T, inp, dt, act); return; }
    const px = s.x, pz = s.z;
    for (const k of T.shel) if (k.move) k.x = k.x0 + k.move * Math.sin(T.t * 2 * Math.PI / k.period);
    stepTow(T, inp, dt, act);
    for (const e of ev) if (e.type === 'slingshot') { T.slings++; if (e.what === 'moon' && !T.leg) T.moonTier = e.tier; }
    for (const r of T.rocks) P.stepDrifter(r, T.phys, dt);

    // Canyon walls: soft sides to the flying space.
    if (d.box) for (const o of T.tow ? [s, T.tow.frag] : [s]) {
      const b = d.box, x0 = d.at.x - b.w, x1 = d.at.x + b.w;
      if (o.x < x0) { o.x = x0; o.vx = Math.abs(o.vx) * 0.4; } else if (o.x > x1) { o.x = x1; o.vx = -Math.abs(o.vx) * 0.4; }
      if (o.z < b.z0) { o.z = b.z0; o.vz = Math.abs(o.vz) * 0.4; } else if (o.z > b.z1) { o.z = b.z1; o.vz = -Math.abs(o.vz) * 0.4; }
    }
    if (d.lanes) stepLanes(T, dt);
    if (T.down > 0) return;
    if (d.flares) stepFlares(T, dt);
    if (T.down > 0) return;
    if (d.gates) { stepGates(T, px, pz); if (T.down > 0 || T.won) return; }

    // E: clamp, release, or scan.
    if (act && !d.gates) pressE(T);
    if (T.won) return;

    const g = d.goal || {};
    if (g.kind === 'deliver') {
      const c = g.catcher;
      for (const f of T.frags) {
        if (f.delivered) continue;
        const dd = hyp(f.x - c.x, f.z - c.z), sp = hyp(f.vx, f.vz);
        if (dd < c.r && sp < 9 && (!d.lanes || T.leg >= d.beat.fastLeg)) {
          f.hold += dt;
          if (f.hold >= 0.4) { f.delivered = true; T.delivered++; if (T.tow && T.tow.frag === f) T.tow = null; ev.push({ type: 'deliver', id: f.id }); if (T.delivered >= T.frags.length) { win(T); return; } }
        } else f.hold = Math.max(0, f.hold - dt);
      }
    }
    const z = d.zone; if (hyp(s.x - (z || d.at).x, s.z - (z || d.at).z) > (z ? z.r : 1100)) F.retry(T, 'lost');
  };

  function pressE(T) {
    const d = T.def, s = T.ship, ev = T.ev;
    if (T.tow) { T.tow = null; ev.push({ type: 'release' }); return; }
    if (d.type === 'scan') {
      let best = null, bd = 1e9;
      for (const r of T.rocks) { const dd = hyp(r.x - s.x, r.z - s.z); if (dd < r.r + 18 && dd < bd && !r.wrong) { best = r; bd = dd; } }
      if (!best) ev.push({ type: 'nothing' });
      else if (!best.scanned) { best.scanned = true; ev.push({ type: 'scan', id: best.id }); }
      else if (best.id === d.answer) { ev.push({ type: 'correct', id: best.id }); win(T); }
      else { best.wrong = true; T.strikes++; ev.push({ type: 'wrong', id: best.id }); }
      return;
    }
    let best = null, bd = 1e9;
    for (const f of T.frags) { if (f.delivered) continue; const dd = hyp(f.x - s.x, f.z - s.z); if (dd < f.r + 13 && dd < bd) { best = f; bd = dd; } }
    if (!best) { ev.push({ type: 'nothing' }); return; }
    const rv = hyp(best.vx - s.vx, best.vz - s.vz);
    if (rv > T.prm.clampV) { ev.push({ type: 'tooFast', v: rv }); return; }
    T.tow = { frag: best, len: 11, k: 10 * T.prm.tow }; ev.push({ type: 'clamp', id: best.id });
    if (d.lanes) checkpoint(T, d.beat.fastLeg, true); else if (d.flares) checkpoint(T, 1, true);
  }

  function stepLanes(T, dt) {
    const d = T.def, s = T.ship, was = Math.floor(T.beat);
    T.beat += dt / F.beatLen(T);
    if (Math.floor(T.beat) !== was) T.ev.push({ type: 'beat', n: Math.floor(T.beat) });
    F.laneRocks(T, _lane);
    for (const k of _lane) {
      const dd = hyp(s.x - k.x, s.z - k.z) - k.r - P.SHIP_R;
      if (dd < 0) {
        bounce(s, k.x, k.z, k.r + P.SHIP_R, 0.6);
        if (T.hitCD <= 0) {
          T.hull--; T.hits++; T.hitCD = 1.4; s.bumpT = 0.6;
          s.vx *= 0.3; s.vz = (s.z >= k.z ? 1 : -1) * 16;   // knocked back out of the row, not across it
          T.ev.push({ type: 'hit', why: 'rock' });
          if (T.hull <= 0) { F.retry(T, 'hull'); return; }
        }
      } else if (dd < 4 && s.speed > 14 && T.hitCD <= 0 && !(T.nearCD > T.t)) { T.nearCD = T.t + 1; T.ev.push({ type: 'near', x: k.x, z: k.z }); }
      for (const f of T.frags) if (!f.delivered) bounce(f, k.x, k.z, k.r + f.r, 0.3);
    }
    // The lamp pads catch you: let go of thrust over one and it slows you down.
    if (!s.thrustOut && d.pads.concat({ z: d.start.z }).some(p => Math.abs(s.z - p.z) < 16)) { const k = Math.exp(-2.6 * dt); for (const o of T.tow ? [s, T.tow.frag] : [s]) { o.vx *= k; o.vz *= k; } }
    // Calm strips are checkpoints, once each way.
    const home = !!T.tow;
    d.pads.forEach((p, i) => { const leg = home ? d.beat.fastLeg + d.pads.length - i : i + 1; if (leg > T.leg && (home || T.leg < d.beat.fastLeg) && Math.abs(s.z - p.z) < 9) checkpoint(T, leg, true); });
  }

  function stepFlares(T, dt) {
    const d = T.def, f = d.flares, s = T.ship;
    if (T.leg < 1) return;   // the Sun stays quiet until you have the piece
    const before = F.flareState(T).phase; T.flT += dt;
    if (T.flT >= f.calm + f.warn + f.sweep + (F.waves(T) - 1) * f.gap) { T.flT = 0; T.passed = []; T.flN++; }
    const st = F.flareState(T);
    if (st.phase !== before) T.ev.push({ type: 'flare', phase: st.phase, n: st.n });
    const sh = F.shadowAt(T, s.x, s.z);
    st.fronts.forEach((z, i) => {
      if (T.passed[i] || z < s.z) return;
      T.passed[i] = true;
      if (sh >= 0) T.ev.push({ type: 'safe' });
      else { T.hull--; T.hits++; s.bumpT = 0.6; T.ev.push({ type: 'hit', why: 'flare' }); if (T.hull <= 0) F.retry(T, 'flare'); }
    });
    if (T.down <= 0 && sh >= 0 && sh + 2 > T.leg && T.tow && s.speed < 14 && st.phase !== 'burn') { T.leg = sh + 2; const keep = T.hull; save(T); parked(T); T.hull = keep; T.ev.push({ type: 'checkpoint', leg: T.leg }); }
  }

  /* Around the Back: speed gates that only open for a slingshot, then a chase. */
  function stepGates(T, px, pz) {
    const d = T.def, s = T.ship, g = d.gates[T.leg], f = T.frags[0];
    if (g) {
      if (P.crossGate(g, px, pz, s.x, s.z)) {
        if (s.speed < g.need) { T.ev.push({ type: 'slow', v: s.speed, need: g.need }); F.retry(T, 'slow'); return; }
        T.leg++;
        if (T.leg >= d.gates.length) { const r = d.run; f.x = r.x; f.z = r.z; f.vx = r.v; f.vz = 0; f.drag = 0; T.chase = true; }
        save(T); T.ev.push({ type: 'gate', i: T.leg - 1, v: s.speed });
      } else if (hyp(s.x - g.zone.x, s.z - g.zone.z) > g.zone.r) F.retry(T, T.slings > T.cp.slings ? 'wide' : 'noskim');
      return;
    }
    const dd = hyp(f.x - s.x, f.z - s.z);
    if (dd < d.touchR + T.prm.reach) { T.gold = T.moonTier >= 3; T.ev.push({ type: 'clamp', id: f.id }); win(T); return; }
    // Slower than the piece for too long: it's gone.
    T.lag = s.speed < d.run.v + 2 && s.boostT <= 0 ? (T.lag || 0) + P.DT : 0;
    if (dd > d.escape || T.lag > 2.5) { T.lag = 0; F.retry(T, 'away'); }
  }

  /* Coasting path of a fragment (gravity only). */
  F.predictFrag = function (T, f, seconds, out) {
    out = out || []; out.length = 0;
    const c = { x: f.x, z: f.z, vx: f.vx, vz: f.vz, drag: f.drag }, dt = 1 / 30, w = { bodies: T.bodies };
    for (let t = 0; t < seconds; t += dt) { P.stepDrifter(c, w, dt); out.push(c.x, c.z); }
    return out;
  };

  /* ---------- Bend It: launch a piece past gravity beacons ----------
   * def is one stage. It wins by picking up every chip and then reaching the catcher. */
  F.beaconStage = (def, i) => Object.assign({}, def, def.stages ? def.stages[i] : {});
  F.beaconRun = function (def, W, pads, dt, keep) {
    dt = dt || 1 / 60;
    const bodies = F.bodiesFor(W, def.bodies).concat(pads.map(i => ({ id: 'b' + i, x: def.pads[i].x, z: def.pads[i].z, R: 5, gm: def.beaconGM, band: 0 })));
    const f = { x: def.launch.x, z: def.launch.z, vx: def.launch.vx, vz: def.launch.vz, drag: 0 };
    const path = [], w = { bodies }, chips = def.chips || [], got = chips.map(() => -1);
    const end = (ok, t, hit) => ({ ok, path, t, hit, got, missed: got.filter(x => x < 0).length });
    for (let t = 0; t < def.time; t += dt) {
      P.stepDrifter(f, w, dt);
      if (keep !== false) path.push(f.x, f.z);
      chips.forEach((c, i) => { if (got[i] < 0 && hyp(f.x - c.x, f.z - c.z) < def.chipR) got[i] = t; });
      if (hyp(f.x - def.catcher.x, f.z - def.catcher.z) < def.catcher.r) { const all = got.every(x => x >= 0); return end(all, t, all ? null : 'chips'); }
      for (const b of bodies) if (hyp(f.x - b.x, f.z - b.z) < b.R + 3) return end(false, t, b.id);
      if (hyp(f.x - def.at.x, f.z - def.at.z) > 900) break;
    }
    return end(false, def.time, 'space');
  };
  return F;
});
