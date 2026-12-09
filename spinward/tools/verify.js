#!/usr/bin/env node
/* SPINWARD level checker.  Run:  node tools/verify.js
 * For every chapter and every stat build, it plays each stage with the real
 * solver and reports the minimum number of turns (par). It also checks that
 * every dialogue link points somewhere. Exit code 1 means something broke. */
'use strict';
const path = require('path');
const L = require(path.join(__dirname, '..', 'js', 'logic.js'));
const C = require(path.join(__dirname, '..', 'js', 'content.js'));

let failures = 0;
const fail = msg => { failures++; console.log('  FAIL  ' + msg); };
const crewDefs = {};
for (const id of Object.keys(C.crew)) crewDefs[id] = C.crew[id].rules;
const fmt = a => a.type === 'turn' ? `R${a.ring + 1}${a.dir > 0 ? '+' : '-'}` : a.type + (a.crew ? ':' + a.crew : '');

function applyActions(st, crew, actions) {
  for (const a of actions) {
    if (a.type === 'turn') st.rings[a.ring].rot = L.mod(st.rings[a.ring].rot + a.dir, L.S);
    else if (a.type === 'unjam') st.rings[a.ring].jammed = false;
  }
}

const builds = [
  { name: 'base build        ', flags: {}, bypass: false },
  { name: 'Comms 2 (signs)   ', flags: { hanaSigned: true }, bypass: false },
  { name: 'Engineering 2     ', flags: {}, bypass: true },
];

console.log('\nSPINWARD level check\n');
for (const ch of C.chapters) {
  console.log(`Chapter ${ch.num}: ${ch.title}`);
  for (const b of builds) {
    const st = L.makeStation(ch.station);
    if (b.bypass && ch.id === 'ch3') st.bypass.beacon = true;
    let crew = JSON.parse(JSON.stringify(ch.crewStart));
    const p0 = L.computePower(st);
    const line = [];
    for (const stage of ch.stages) {
      if (stage.id === '1b') st.rings.forEach(r => { r.sealed = []; });
      const ctx = { crewDefs, flags: b.flags, followers: stage.followers };
      // Before the stage: the player's current crew must not already be done.
      const r = L.solve(st, crew, stage, ctx);
      if (!r) { fail(`${ch.id} stage ${stage.id} (${b.name.trim()}) is UNSOLVABLE`); break; }
      if (r.cost === 0 && stage.id !== '1b') fail(`${ch.id} stage ${stage.id} is already solved at start`);
      line.push(`${stage.id}: par ${r.cost} [${r.actions.map(fmt).join(' ')}]`);
      // Replay the solution, including crew moves, to get the next stage's start.
      for (const a of r.actions) {
        if (a.type === 'send') {
          const g = stage.goals.find(x => x.type === 'at' && x.crew === a.crew);
          const to = g.target === 'hub' ? L.hubNode(st) : L.crewNode(st, crew[g.target.crew]);
          const from = L.crewNode(st, crew[a.crew]);
          for (const id of Object.keys(crew)) if (id !== a.crew && (stage.followers || []).includes(id) && L.crewNode(st, crew[id]) === from) crew[id] = L.posFromNode(st, to);
          crew[a.crew] = L.posFromNode(st, to);
        } else applyActions(st, crew, [a]);
      }
      if (stage.id === '1a') crew = { imani: crew.imani, wren: crew.wren };
    }
    console.log(`  ${b.name} ${line.join('  |  ')}`);
    if (Object.values(p0.on).length) console.log(`  ${' '.repeat(18)} power at start: ${JSON.stringify(p0.on)}`);
  }
  console.log('');
}

// Dialogue integrity: every link resolves, every node is reachable.
console.log('Dialogue check');
for (const [id, nodes] of Object.entries(C.dialogues)) {
  const keys = Object.keys(nodes);
  const seen = new Set();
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
for (const ch of C.chapters) {
  if (ch.intro && !C.dialogues[ch.intro]) fail(`${ch.id}: intro dialogue missing`);
  for (const s of ch.stages) if (s.complete && !C.dialogues[s.complete]) fail(`${ch.id}/${s.id}: completion dialogue missing`);
}
console.log(failures ? `\n${failures} problem(s) found.` : '\nAll levels solvable. All dialogue links resolve.');
process.exit(failures ? 1 : 0);
