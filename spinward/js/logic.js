/* SPINWARD — puzzle logic.
 * Pure functions only (no drawing, no DOM), so the same file runs in the
 * browser and in Node for automated level checks (see tools/verify.js).
 *
 * The station is a stack of concentric rings around a fixed hub.
 *   - Ring 0 is the outermost ring. Higher index = closer to the hub.
 *   - Every ring is split into 8 sectors (45 degrees each). Sector 0 is at
 *     12 o'clock and sectors count clockwise.
 *   - A ring's features are stored in LOCAL sectors. Turning the ring by
 *     `rot` steps moves local sector s to absolute sector (s + rot) mod 8.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.SW = root.SW || {}; root.SW.Logic = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const S = 8;
  const mod = (a, n) => ((a % n) + n) % n;

  /* Ring geometry as fractions of the outer radius. The renderer draws
   * exactly these radii, and gravity is computed from them, so what you see
   * is what the physics says: felt gravity on a spinning station = w^2 * r. */
  function ringGeometry(n) {
    // Gravity depends only on each ring's floor (outer) radius, and with this
    // layout those radii don't depend on `gap`, so the gap is free to tune
    // for readability without changing the physics.
    const hub = 0.17, gap = 0.062;
    const t = (1 - hub - gap * n) / n;
    const rings = [];
    let outer = 1;
    for (let k = 0; k < n; k++) {
      const inner = outer - t;
      rings.push({ outer, inner, mid: (outer + inner) / 2 });
      outer = inner - gap;
    }
    return { hub, gap, t, rings };
  }

  /* Build a runtime station from a level definition (deep copy). */
  function makeStation(def) {
    const geo = ringGeometry(def.rings.length);
    return {
      rings: def.rings.map((r, k) => ({
        id: r.id || ('ring' + k),
        name: r.name || ('Ring ' + (k + 1)),
        rot: mod(r.rot || 0, S),
        jammed: !!r.jammed,
        despun: !!r.despun,
        motor: r.motor || null,
        inner: Object.assign({}, r.inner || {}),
        sealed: (r.sealed || []).slice(),
        outer: (r.outer || []).slice(),
        walls: (r.walls || []).slice(),
        conduits: (r.conduits || []).map(c => (typeof c === 'number' ? { s: c, hidden: false } : { s: c.s, hidden: !!c.hidden })),
        consumers: (r.consumers || []).map(c => Object.assign({ hidden: false }, c)),
        rooms: (r.rooms || []).map(x => Object.assign({}, x)),
        greenhouseSectors: r.greenhouse ? r.greenhouse.slice() : null,
        baseG: geo.rings[k].outer,
      })),
      hub: { hatches: (def.hub.hatches || []).slice(), outlets: (def.hub.outlets || []).slice() },
      bypass: {},
    };
  }

  function cloneStation(st) {
    return {
      rings: st.rings.map(r => Object.assign({}, r, {
        inner: Object.assign({}, r.inner), sealed: r.sealed.slice(), outer: r.outer.slice(), walls: r.walls.slice(),
        conduits: r.conduits.map(c => Object.assign({}, c)), consumers: r.consumers.map(c => Object.assign({}, c)),
        rooms: r.rooms.map(x => Object.assign({}, x)),
      })),
      hub: { hatches: st.hub.hatches.slice(), outlets: st.hub.outlets.slice() },
      bypass: Object.assign({}, st.bypass),
    };
  }

  const absOf = (ring, local) => mod(local + ring.rot, S);
  const localOf = (ring, abs) => mod(abs - ring.rot, S);

  /* ---------- Power ----------
   * The reactor lives in the hub and feeds power out of fixed outlets.
   * Power travels outward through radial conduits. Power "arrives" at a ring
   * at absolute sector a when the ring inside it carries a live conduit at a
   * (or, for the innermost ring, when a hub outlet sits at a).
   * A consumer is powered when power arrives at its sector. */
  function computePower(st) {
    const K = st.rings.length;
    const arrive = st.rings.map(() => new Array(S).fill(false));
    const live = st.rings.map(() => new Array(S).fill(false));
    for (const a of st.hub.outlets) arrive[K - 1][a] = true;
    for (let k = K - 1; k >= 0; k--) {
      const r = st.rings[k];
      for (const c of r.conduits) {
        const a = absOf(r, c.s);
        if (arrive[k][a]) { live[k][a] = true; if (k > 0) arrive[k - 1][a] = true; }
      }
    }
    const on = {};
    st.rings.forEach((r, k) => r.consumers.forEach(c => { on[c.id] = arrive[k][absOf(r, c.s)] || !!st.bypass[c.id]; }));
    return { arrive, live, on };
  }

  function gravityOf(st, power, k) {
    if (k === 'hub') return 0;
    const r = st.rings[k];
    if (r.despun && !(r.motor && power.on[r.motor])) return 0;
    return r.baseG;
  }

  /* ---------- Movement graph ----------
   * Node ids: ring k, absolute sector a -> k*8 + a. The hub is node K*8. */
  const nodeId = (k, a) => k * S + a;
  const hubNode = st => st.rings.length * S;
  const ringOfNode = (st, n) => (n === hubNode(st) ? 'hub' : Math.floor(n / S));
  const sectorOfNode = n => n % S;

  function buildGraph(st) {
    const K = st.rings.length, H = K * S;
    const adj = Array.from({ length: H + 1 }, () => []);
    const add = (u, v, meta) => { adj[u].push(Object.assign({ to: v }, meta)); adj[v].push(Object.assign({ to: u }, meta)); };
    st.rings.forEach((r, k) => {
      const wallAbs = new Set(r.walls.map(b => mod(b + r.rot, S)));
      for (let a = 0; a < S; a++) if (!wallAbs.has(a)) add(nodeId(k, a), nodeId(k, mod(a + 1, S)), { kind: 'walk' });
    });
    for (let k = 0; k < K; k++) {
      const r = st.rings[k];
      for (const key of Object.keys(r.inner)) {
        const ls = +key;
        if (r.sealed.includes(ls)) continue;
        const a = absOf(r, ls), kind = r.inner[key];
        if (k < K - 1) {
          const r2 = st.rings[k + 1];
          if (r2.outer.includes(localOf(r2, a))) add(nodeId(k, a), nodeId(k + 1, a), { kind, climbFrom: k });
        } else if (st.hub.hatches.includes(a)) {
          add(nodeId(k, a), H, { kind, climbFrom: k });
        }
      }
    }
    return adj;
  }

  /* Which aligned connections exist right now (for drawing bridges). */
  function connections(st) {
    const out = [];
    const K = st.rings.length;
    for (let k = 0; k < K; k++) {
      const r = st.rings[k];
      for (const key of Object.keys(r.inner)) {
        const ls = +key, a = absOf(r, ls);
        const sealed = r.sealed.includes(ls);
        const aligned = k < K - 1 ? st.rings[k + 1].outer.includes(localOf(st.rings[k + 1], a)) : st.hub.hatches.includes(a);
        out.push({ k, a, kind: r.inner[key], sealed, aligned });
      }
    }
    return out;
  }

  /* Can traveller T use this edge into node `to`? Returns null if yes,
   * otherwise the reason ('gravity' or 'climb'). */
  function blockReason(st, power, edge, to, T) {
    if (!T) return null;
    const k = ringOfNode(st, to);
    if (k !== 'hub' && gravityOf(st, power, k) > T.maxG + 1e-9) return 'gravity';
    if (edge.kind === 'ladder' && gravityOf(st, power, edge.climbFrom) > T.climbG + 1e-9) return 'climb';
    return null;
  }

  function bfs(st, power, from, T, adj) {
    adj = adj || buildGraph(st);
    const prev = new Map([[from, -1]]);
    const q = [from];
    for (let i = 0; i < q.length; i++) {
      const u = q[i];
      for (const e of adj[u]) {
        if (prev.has(e.to)) continue;
        if (blockReason(st, power, e, e.to, T)) continue;
        prev.set(e.to, u);
        q.push(e.to);
      }
    }
    return prev;
  }

  function pathFromPrev(prev, target) {
    if (!prev.has(target)) return null;
    const path = [];
    for (let v = target; v !== -1; v = prev.get(v)) path.unshift(v);
    return path;
  }

  function findPath(st, power, from, target, T) {
    return pathFromPrev(bfs(st, power, from, T), target);
  }

  /* When a traveller can't get through, explain why and where they stop. */
  function diagnose(st, power, from, target, T) {
    const adj = buildGraph(st);
    const geo = pathFromPrev(bfs(st, power, from, null, adj), target);
    const reach = bfs(st, power, from, T, adj);
    if (geo) {
      for (let i = 1; i < geo.length; i++) {
        const u = geo[i - 1], v = geo[i];
        const e = adj[u].find(x => x.to === v);
        const why = blockReason(st, power, e, v, T);
        if (why) {
          // Walk back to the last node on this path the traveller can reach.
          let stuck = u;
          for (let j = i - 1; j >= 0; j--) if (reach.has(geo[j])) { stuck = geo[j]; break; }
          return { reason: why, stuck, blockedAt: v, edge: e };
        }
      }
    }
    // No geometric route: stop at the reachable node closest to the target.
    const tk = ringOfNode(st, target);
    let best = from, bestScore = Infinity;
    for (const n of reach.keys()) {
      const k = ringOfNode(st, n);
      let score;
      if (tk === 'hub') score = k === 'hub' ? -1 : (st.rings.length - 1 - k) * 10;
      else {
        const kk = k === 'hub' ? st.rings.length : k;
        const da = Math.min(mod(sectorOfNode(n) - sectorOfNode(target), S), mod(sectorOfNode(target) - sectorOfNode(n), S));
        score = Math.abs(kk - tk) * 10 + da;
      }
      if (score < bestScore) { bestScore = score; best = n; }
    }
    return { reason: 'noroute', stuck: best };
  }

  /* ---------- Crew positions ----------
   * A crew member is either in the hub ({k:'hub'}) or inside a ring at a
   * LOCAL sector ({k, s}); they turn with their ring. */
  function crewNode(st, pos) {
    if (pos.k === 'hub') return hubNode(st);
    return nodeId(pos.k, absOf(st.rings[pos.k], pos.s));
  }
  function posFromNode(st, n) {
    const k = ringOfNode(st, n);
    if (k === 'hub') return { k: 'hub' };
    return { k, s: localOf(st.rings[k], sectorOfNode(n)) };
  }

  /* ---------- Goals and the solver ----------
   * goal types:
   *   {type:'powered', id, orFlag?}   consumer powered (or a flag is set)
   *   {type:'at', crew, target}       target: 'hub' or {crew: otherId}
   *   {type:'launched'}               the final launch action happened
   * constraint types (checked before any send or launch):
   *   {type:'keepPowered', id, unlessAt?: crewId}
   */
  function targetNode(st, crewPos, goal) {
    if (goal.target === 'hub') return hubNode(st);
    return crewNode(st, crewPos[goal.target.crew]);
  }

  function goalMet(st, power, crewPos, launched, goal, ctx) {
    if (goal.type === 'powered') return !!power.on[goal.id] || !!(goal.orFlag && ctx.flags && ctx.flags[goal.orFlag]);
    if (goal.type === 'at') return crewNode(st, crewPos[goal.crew]) === targetNode(st, crewPos, goal);
    if (goal.type === 'launched') return !!launched;
    if (goal.type === 'free') return !st.rings[goal.ring].jammed;
    return false;
  }

  function constraintsOk(st, power, crewPos, stage) {
    for (const c of stage.constraints || []) {
      if (c.type === 'keepPowered') {
        if (c.unlessAt && crewPos[c.unlessAt] && crewPos[c.unlessAt].k === 'hub') continue;
        if (!power.on[c.id]) return c;
      }
    }
    return null;
  }

  function allGoalsMet(st, power, crewPos, launched, stage, ctx) {
    return stage.goals.every(g => goalMet(st, power, crewPos, launched, g, ctx));
  }

  /* 0-1 breadth-first search over station states.
   * Turning a ring one step costs 1. Sending a crew member along an open
   * route, releasing a jammed ring, or launching costs 0.
   * Returns {cost, actions} for the cheapest way to finish, or null. */
  function solve(st0, crew0, stage, ctx, opts) {
    opts = opts || {};
    const crewDefs = ctx.crewDefs;
    const st = cloneStation(st0);
    const K = st.rings.length;
    const atGoals = stage.goals.filter(g => g.type === 'at');
    const hasLaunch = stage.goals.some(g => g.type === 'launched');
    const crewIds = Object.keys(crew0);

    const keyOf = s => s.rots.join('') + '|' + s.jam.map(j => (j ? 1 : 0)).join('') + '|' +
      crewIds.map(id => (s.crew[id].k === 'hub' ? 'H' : s.crew[id].k + ':' + s.crew[id].s)).join(',') + '|' + (s.launched ? 1 : 0);
    const apply = s => { s.rots.forEach((r, i) => { st.rings[i].rot = r; st.rings[i].jammed = s.jam[i]; }); };

    const start = { rots: st.rings.map(r => r.rot), jam: st.rings.map(r => r.jammed), crew: JSON.parse(JSON.stringify(crew0)), launched: false };
    const dist = new Map();
    const parent = new Map();
    const deque = [start];
    let head = 0;
    dist.set(keyOf(start), 0);
    parent.set(keyOf(start), null);
    const limit = opts.limit || 300000;
    let expanded = 0;

    // Simple deque: zero-cost moves go to the front via a separate stack.
    const front = [];
    const pop = () => (front.length ? front.pop() : (head < deque.length ? deque[head++] : null));

    while (true) {
      const s = pop();
      if (!s) break;
      const sk = keyOf(s);
      const d = dist.get(sk);
      if (s._d !== undefined && s._d > d) continue;
      if (++expanded > limit) return null;
      apply(s);
      const power = computePower(st);
      if (allGoalsMet(st, power, s.crew, s.launched, stage, ctx)) {
        const actions = [];
        for (let k = sk; parent.get(k); k = parent.get(k).from) actions.unshift(parent.get(k).action);
        return { cost: d, actions };
      }
      const push = (ns, action, cost) => {
        const nk = keyOf(ns);
        const nd = d + cost;
        if (dist.has(nk) && dist.get(nk) <= nd) return;
        dist.set(nk, nd);
        parent.set(nk, { from: sk, action });
        ns._d = nd;
        if (cost === 0) front.push(ns); else deque.push(ns);
      };
      const blocked = constraintsOk(st, power, s.crew, stage);
      // Zero-cost: release a jammed ring (if the stage allows an ability to do it).
      if (stage.unjam) for (const u of stage.unjam) {
        if (s.jam[u.ring]) { const ns = { rots: s.rots.slice(), jam: s.jam.slice(), crew: s.crew, launched: s.launched }; ns.jam[u.ring] = false; push(ns, { type: 'unjam', ring: u.ring, by: u.by }, 0); }
      }
      // Zero-cost: send crew along an open route.
      if (!blocked) for (const g of atGoals) {
        if (goalMet(st, power, s.crew, s.launched, g, ctx)) continue;
        const from = crewNode(st, s.crew[g.crew]);
        const to = targetNode(st, s.crew, g);
        const path = findPath(st, power, from, to, crewDefs[g.crew]);
        if (path) {
          const crew = Object.assign({}, s.crew);
          crew[g.crew] = posFromNode(st, to);
          // Followers (an escort) travel with the crew member.
          for (const id of crewIds) if (id !== g.crew && crewNode(st, s.crew[id]) === from && (ctx.followers || []).includes(id)) crew[id] = posFromNode(st, to);
          push({ rots: s.rots.slice(), jam: s.jam, crew, launched: s.launched }, { type: 'send', crew: g.crew }, 0);
        }
      }
      // Zero-cost: launch.
      if (hasLaunch && !s.launched && !blocked) {
        const others = stage.goals.filter(g => g.type !== 'launched');
        if (others.every(g => goalMet(st, power, s.crew, s.launched, g, ctx))) push({ rots: s.rots, jam: s.jam, crew: s.crew, launched: true }, { type: 'launch' }, 0);
      }
      // Cost 1: turn any free ring one step either way.
      for (let i = 0; i < K; i++) {
        if (s.jam[i]) continue;
        for (const dir of [1, -1]) {
          const rots = s.rots.slice();
          rots[i] = mod(rots[i] + dir, S);
          push({ rots, jam: s.jam, crew: s.crew, launched: s.launched }, { type: 'turn', ring: i, dir }, 1);
        }
      }
    }
    return null;
  }

  return {
    S, mod, ringGeometry, makeStation, cloneStation, absOf, localOf,
    computePower, gravityOf, buildGraph, connections, blockReason,
    findPath, diagnose, nodeId, hubNode, ringOfNode, sectorOfNode,
    crewNode, posFromNode, goalMet, constraintsOk, allGoalsMet, solve,
  };
});
