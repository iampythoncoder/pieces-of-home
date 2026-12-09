/* PIECES OF HOME — every spoken line in the game, in play order.
 * Shared by tools/voice-script.js and tools/make-voices.js. key() must match V.key in js/voice.js. */
'use strict';
const C = require('../js/content.js'), W = require('../js/puzzles.js');
const key = (who, text) => { let h = 5381; const s = who + '|' + text; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return who + '-' + h.toString(36); };
const lines = [], seen = new Set();
const add = (who, text, where) => { const k = key(who, text); if (seen.has(k)) return; seen.add(k); lines.push({ who, text, where, key: k }); };
for (const id in C.cutscenes) C.cutscenes[id].forEach(l => add(l.who, l.text, 'Cutscene: ' + id));
for (const id of W.order) { const p = W.puzzles[id]; if (p.intro) add(p.intro[0], p.intro[1], 'Puzzle intro: ' + p.name); }
for (const id in C.dialogues) C.dialogues[id].forEach(l => { if (l.who && l.text) add(l.who, l.text, 'Conversation: ' + id); });
module.exports = { lines, key, people: C.people };
