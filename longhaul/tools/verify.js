#!/usr/bin/env node
/* LONG HAUL flight checker.  Run:  node tools/verify.js
 * For every leg it: replays the stored hint route and checks it docks,
 * re-solves for the best robust route (par), checks the fuel budget, checks
 * that each bonus pod can be collected, and confirms the slingshot leg really
 * needs the slingshot. It also checks every dialogue link. Exit code 1 = broken. */
'use strict';
const path = require('path');
const P = require(path.join(__dirname, '..', 'js', 'physics.js'));
const C = require(path.join(__dirname, '..', 'js', 'content.js'));

let fails = 0;
const fail = m => { fails++; console.log('  FAIL ' + m); };
const ROB = { robust: { n: 10, da: 0.017, dp: 0.1, dw: 0.1, min: 0.5 }, timeCost: 0.08 };
const quick = process.argv.includes('--quick');

console.log('\nLONG HAUL flight check\n');
for (const m of C.missions) {
  for (const leg of m.legs) {
    const sys = leg.system;
    const legDef = { target: leg.target, hazards: leg.hazards, pods: leg.pods };
    const start = w => P.dockedState(sys, leg.from, w);
    const maxT = leg.maxT || 24;
    const line = [`${leg.id} ${leg.name.padEnd(14)}`];

    // 1. Stored hint route.
    const r = P.simulate(sys, legDef, P.burn(start(leg.ref.wait), leg.ref.angle, leg.ref.power), { maxT, recordEvery: 1000 });
    if (r.end !== 'dock') fail(`${leg.id}: hint route ends in "${r.end}"`);
    line.push(`hint ${r.end} in ${(r.t - leg.ref.wait).toFixed(1)}s, hull -${r.hull.toFixed(0)}`);

    // 2. Fuel budget versus par, for the weakest build and the heavy-cargo choice.
    const minFuel = leg.fuel - (leg.id === '2a' ? 0.8 : 0);
    if (leg.par > minFuel) fail(`${leg.id}: par ${leg.par} exceeds smallest fuel budget ${minFuel}`);
    line.push(`par ${leg.par} / fuel ${leg.fuel}${leg.id === '2a' ? ' (5.7 with filter)' : ''}`);

    if (!quick) {
      // 3. Re-solve for par.
      const b = P.search(sys, legDef, start, Object.assign({ pMax: 14, fuel: minFuel, samples: 2000, refine: 100, keep: 8, seed: 5, maxT, waitMax: leg.waitMax }, ROB));
      if (!b || !b.ok) fail(`${leg.id}: solver found no route within ${minFuel} fuel`);
      else {
        line.push(`solver ${b.power.toFixed(2)}`);
        if (b.power < leg.par - 0.6) console.log(`  note ${leg.id}: solver found a cheaper robust route (${b.power.toFixed(2)}); consider lowering par`);
      }
      // 4. Bonus pod reachable.
      for (const pod of leg.pods || []) {
        const pl = Object.assign({}, legDef, { needPods: [pod.id] });
        const pb = P.search(sys, pl, start, { pMax: 14, fuel: leg.fuel, samples: 2000, refine: 100, keep: 8, seed: 3, maxT, waitMax: leg.waitMax, wantPods: [pod.id] });
        if (!pb || !pb.ok) fail(`${leg.id}: bonus pod ${pod.id} cannot be collected within fuel`);
        else line.push(`pod ok (${pb.power.toFixed(2)})`);
      }
      // 5. The slingshot leg must be impossible without Maru.
      if (leg.id === '2a') {
        const noMaru = JSON.parse(JSON.stringify(sys)); noMaru.bodies.maru.gm = 0; delete noMaru._grav;
        const d = P.search(noMaru, legDef, w => P.dockedState(noMaru, leg.from, w), { pMax: 14, fuel: leg.fuel, samples: 2500, refine: 100, keep: 8, seed: 5, maxT, waitMax: leg.waitMax });
        if (d && d.ok) fail(`2a: reachable without the Maru slingshot (${d.power.toFixed(2)})`);
        else line.push('needs slingshot ✓');
      }
    }
    console.log('  ' + line.join(' | '));
  }
}

console.log('\nDialogue check');
for (const [id, nodes] of Object.entries(C.dialogues)) {
  const keys = Object.keys(nodes), seen = new Set();
  const walk = k => {
    if (seen.has(k)) return;
    if (!nodes[k]) { fail(`dialogue ${id}: missing node "${k}"`); return; }
    seen.add(k);
    const n = nodes[k];
    if (n.next) walk(n.next);
    (n.choices || []).forEach(c => walk(c.next));
    (n.branch || []).forEach(c => walk(c.next));
    if (n.who && !C.speakers[n.who]) fail(`dialogue ${id}: unknown speaker ${n.who}`);
  };
  walk(keys[0]);
  const orphan = keys.filter(k => !seen.has(k));
  if (orphan.length) fail(`dialogue ${id}: unreachable nodes ${orphan.join(', ')}`);
}
for (const m of C.missions) {
  if (!C.dialogues[m.intro]) fail(`${m.id}: intro dialogue missing`);
  for (const l of m.legs) if (l.after && !C.dialogues[l.after]) fail(`${l.id}: after-flight dialogue missing`);
}
console.log(fails ? `\n${fails} problem(s) found.` : '\nAll flights possible within budget. All dialogue links resolve.');
process.exit(fails ? 1 : 0);
