/* PIECES OF HOME — every spoken line in the game, in play order.
 * Shared by tools/voice-script.js and tools/make-voices.js. key() must match V.key in js/voice.js. */
'use strict';
const C = require('../js/content.js'), W = require('../js/puzzles.js'), K = require('../js/campaign.js');
const key = (who, text) => { let h = 5381; const s = who + '|' + text; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return who + '-' + h.toString(36); };
/* A save as it stands after each answer to the first campaign choice. */
const saveFor = c1 => { const s = { done: {}, stats: { thrusters: 1, tractor: 1, scanner: 1, comms: 1 }, seen: {}, flags: {} }; K.ensure(s); K.commit(s, 'c1', c1); return s; };
const lines = [], seen = new Set();
const add = (who, text, where) => { const k = key(who, text); if (seen.has(k)) return; seen.add(k); lines.push({ who, text, where, key: k }); };
for (const id in C.cutscenes) C.cutscenes[id].forEach(l => l.text && add(l.who, l.text, 'Cutscene: ' + id));
for (const id of W.order) { const p = W.puzzles[id]; if (p.intro) add(p.intro[0], p.intro[1], 'Puzzle intro: ' + p.name); for (const c1 of ['iceland', 'srilanka']) { const v = K.variant(saveFor(c1), id, p); if (v && v.intro) add(v.intro[0], v.intro[1], 'Puzzle intro: ' + p.name); } }
// Films run in the browser, so load films.js with a stand-in window. Lines that depend on the save are read for both choices.
try {
  const win = { SG: {} }; for (const f of ['films', 'story']) new Function('window', 'self', require('fs').readFileSync(require('path').join(__dirname, '../js/' + f + '.js'), 'utf8'))(win, win);
  for (const id in win.SG.Films) { if (C.cutscenes[id]) continue; const f = win.SG.Films[id]; for (const c1 of ['iceland', 'srilanka']) { const l = typeof f.lines === 'function' ? f.lines(saveFor(c1)) : f.lines; l.forEach(x => x.text && add(x.who, x.text, 'Film: ' + id)); } }
} catch (e) { console.warn('Film lines not read: ' + e.message); }
for (const id in C.dialogues) C.dialogues[id].forEach(l => { if (l.who && l.text) add(l.who, l.text, 'Conversation: ' + id); });
module.exports = { lines, key, people: C.people };
