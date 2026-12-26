/* PIECES OF HOME — the world and every puzzle. Data only.
 * Edit here, then run `node tools/verify.js`: it solves every puzzle with the
 * real rules and physics and fails if one becomes impossible.
 *
 * Puzzle types
 *   mend     slide, knock and weld pieces of Earth back together (mend.js)
 *   flight   fly your tug: clamp a piece, tow it, deliver it (physics.js)
 *   scan     fly to rocks, scan them, clamp the one that is really Earth's
 *   beacon   place gravity beacons, then launch a piece around the Moon
 *   slide    zero-g sliding grid (boards.js)
 *   relay    rotate satellite links (boards.js)
 *   mirror   flip mirrors to aim sunlight (boards.js)
 *   fit      continent jigsaw (boards.js)
 *   dynamo   turn rings of iron to carry current out of the core (dynamo.js)
 *   lights   draw one line through every cable on a dark globe (globerules.js)
 *   wind     spin storms to steer dust and rain across an ocean (globerules.js)
 *   gap      fly down the crack in Earth, through gates shaped like real places (play-gap.js)
 *   smash    fling rocks at fuel tanks and let the blasts free the piece (smash.js)
 *   talk     a conversation you have to solve (content.js)
 *
 * Coordinates: x right, z down on the map, in the same units as physics.js. */
(function (root, factory) {
  const W = factory();
  if (typeof module === 'object' && module.exports) module.exports = W;
  else { root.SG = root.SG || {}; root.SG.World = W; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const W = {};
  const PI = Math.PI;

  /* g = surface gravity; band = skim band (fly inside it to charge a slingshot). */
  W.bodies = [
    { id: 'earth', name: 'Earth', x: 0, z: 0, R: 110, g: 7, band: 0, kind: 'earth' },
    { id: 'moon', name: 'the Moon', x: 1500, z: -700, R: 42, g: 7, band: 26, kind: 'moon' },
    { id: 'pallas', name: 'Pallas', x: -1900, z: 1500, R: 50, g: 5, band: 22, kind: 'asteroid' },
  ];
  W.ark = { x: 430, z: -290 };
  W.pieceCount = 32;      // Earth's crust is broken into this many pieces: one for every puzzle

  /* ---------------- LEVELS ---------------- */
  W.levels = [
    { id: 1, title: 'Low Orbit', where: 'Earth', blurb: 'Dive into the crack, blow a few things up, and bring the first islands home.',
      start: 'l1_start', end: 'l1_end', boss: 'japan', bonus: 'hidden',
      puzzles: ['gap', 'smash', 'lights', 'iceland', 'wind', 'srilanka', 'madagascar', 'council', 'japan'] },
    { id: 2, title: 'The Moon', where: 'the Moon', blurb: 'Pieces flung as far as the Moon. Gravity, light and magnets are your tools now.',
      start: 'l2_start', end: 'l2_end', boss: 'ocean', bonus: 'tractortest',
      puzzles: ['aroundback', 'bendit', 'mirror', 'letgo', 'britain', 'pushpull', 'miners', 'ocean'] },
    { id: 3, title: 'The Belt', where: 'the asteroid belt', blurb: 'The biggest pieces, the most danger, and a salvage crew that got there first.',
      start: 'l3_start', end: 'l3_end', boss: 'shell', bonus: 'twinsuns',
      puzzles: ['rhythm', 'salvage', 'beacon', 'heavy', 'flare', 'bigrelay', 'shell'] },
    { id: 4, title: 'The Core', where: 'the heart of Earth', blurb: 'The last islands, the shards of the core, and the engine that keeps a whole planet alive.',
      start: 'l4_start', end: 'l4_end', boss: 'dynamo', bonus: null,
      puzzles: ['cuba', 'hawaii', 'newzealand', 'coreshard', 'dynamo'] },
  ];
  /* Every puzzle in a level, its bonus last (Level 4 has none). */
  W.levels.forEach(L => { L.all = L.puzzles.concat(L.bonus ? [L.bonus] : []); });

  /* ---------------- PUZZLES ----------------
   * Common fields: name, type, kind (environmental / logic / social / spatial),
   * brief (what to do, one line), hints (each failed try or stall shows the next),
   * note (field note unlocked), skill (how a skill opens another way). */
  // The puzzles themselves: puz-mend.js, puz-flight.js, puz-boards.js, puz-talk.js, puz-core.js, puz-globe.js and puz-action.js.
  const part = k => (typeof module === 'object' && module.exports ? require('./puz-' + k + '.js') : self.SG.PuzzleData[k]);
  W.puzzles = Object.assign({}, part('mend'), part('flight'), part('boards'), part('talk'), part('core'), part('globe'), part('action'));
  W.puzzles.flyschool.id = 'flyschool'; W.puzzles.flyschool.level = 2; W.puzzles.flyschool.order = -1;
  W.puzzles.training.id = 'training'; W.puzzles.training.level = 1; W.puzzles.training.order = -1;
  // Fill in the level number and order on each puzzle.
  W.levels.forEach(L => {
    L.all.forEach((id, i) => { const p = W.puzzles[id]; p.id = id; p.level = L.id; p.order = i; });
  });
  W.order = W.levels.flatMap(L => L.all);
  /* Highlights, from the title screen: one of the best of each kind, for anyone with ten minutes. */
  W.tour = ['gap', 'smash', 'lights', 'wind', 'letgo', 'iceland', 'coreshard', 'dynamo'];
  return W;
});
