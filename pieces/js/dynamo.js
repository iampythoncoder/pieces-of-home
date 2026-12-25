/* PIECES OF HOME — DYNAMO: the finale. Rules and solver, no graphics.
 * The same code runs in the game and in tools/verify.js.
 *
 * Rings of liquid iron turn around Earth's core. Each ring carries copper-bright channels: current
 * comes in at the inner end of a channel (slot a), runs round the ring and leaves at the outer end (slot b).
 *   1. TURN    Turn a ring one notch either way. There are 8 slots; slot 0 is north, counting clockwise.
 *   2. DRAG    When def.drag is set, a turning ring drags the next ring OUT one notch the other way.
 *              Nothing ever drags inward, so working from the inside out always gets there.
 *   3. FLOW    Current leaves the core at each port. It crosses a ring only where a channel's inner end meets it.
 *   4. WIN     Every lamp outside the last ring is lit.
 * A stage: { ports: [slots], rings: [[[a, b], ...], ...], rot: [start turns], lamps: [slots], drag } */
(function (root, factory) {
  const D = factory();
  if (typeof module === 'object' && module.exports) module.exports = D;
  else { root.SG = root.SG || {}; root.SG.Dynamo = D; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D = {}, N = D.SLOTS = 8, mod = x => ((x % N) + N) % N;
  D.mod = mod;
  /* The way round a channel takes: signed notches from its inner end to its outer end. */
  D.sweep = w => { const d = mod(w[1] - w[0]); return d > N / 2 ? d - N : d; };
  D.start = s => s.rot.map(mod);
  D.turn = function (s, rot, i, dir) {
    const r = rot.slice(); r[i] = mod(r[i] + dir);
    if (s.drag && i + 1 < r.length) r[i + 1] = mod(r[i + 1] - dir);
    return r;
  };
  /* Where the current gets to from each port: { port, path: [{ ring, wire, from, to }], out: slot or null, at: slot where it stands }. */
  D.flow = (s, rot) => s.ports.map(port => {
    let at = port; const path = [];
    for (let i = 0; i < s.rings.length; i++) {
      const k = s.rings[i].findIndex(w => mod(w[0] + rot[i]) === at);
      if (k < 0) return { port, path, out: null, at };
      const to = mod(s.rings[i][k][1] + rot[i]); path.push({ ring: i, wire: k, from: at, to }); at = to;
    }
    return { port, path, out: at, at };
  });
  D.lit = (s, rot) => { const f = D.flow(s, rot); return s.lamps.map(l => f.some(q => q.out === l)); };
  D.won = (s, rot) => D.lit(s, rot).every(Boolean);
  const key = r => r.reduce((k, v) => k * N + v, 0);
  /* How far every position is from a win: a backwards search over all of them (at most 8^4). */
  D.table = function (s) {
    const n = s.rings.length, total = Math.pow(N, n), dist = new Int16Array(total).fill(-1); let q = [];
    for (let k = 0; k < total; k++) { const r = []; let v = k; for (let i = 0; i < n; i++) { r.unshift(v % N); v = Math.floor(v / N); } if (D.won(s, r)) { dist[k] = 0; q.push(r); } }
    while (q.length) { const nx = []; for (const r of q) for (let i = 0; i < n; i++) for (const d of [1, -1]) { const p = D.turn(s, r, i, d), k = key(p); if (dist[k] < 0) { dist[k] = dist[key(r)] + 1; nx.push(p); } } q = nx; }
    return dist;
  };
  D.left = (s, rot, table) => (table || D.table(s))[key(rot)];
  /* The next turn on a shortest route, working from the inside out: { ring, dir, left } or null. */
  D.hint = function (s, rot, table) {
    const t = table || D.table(s), now = t[key(rot)]; if (now <= 0) return null;
    for (let i = 0; i < rot.length; i++) for (const dir of [1, -1]) if (t[key(D.turn(s, rot, i, dir))] === now - 1) return { ring: i, dir, left: now };
    return null;
  };
  D.par = def => def.stages.reduce((a, s) => a + D.left(s, D.start(s)), 0);
  return D;
});
