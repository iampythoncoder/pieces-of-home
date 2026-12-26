/* PIECES OF HOME — data for the two action puzzles that open the game.
 * gap (play-gap.js): fly the tug down the crack in Earth and pick the gate shaped like the piece in the beam.
 *   rows: [the right shape, the others, { turn: quarter turns, flip: a mirror image among the gates }]; shapes from earthmap.js.
 * smash (rules in smash.js): x runs right, y runs up. */
(function (root, factory) {
  const D = factory();
  if (typeof module === 'object' && module.exports) module.exports = D;
  else { root.SG = root.SG || {}; (root.SG.PuzzleData = root.SG.PuzzleData || {}).action = D; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return {
    gap: {
      name: 'Into the Crack', type: 'gap', kind: 'Spatial', at: { x: -2500, y: -4000, z: -2500 }, home: 'Australia',
      brief: 'Steer through the gate that’s the same shape as your piece.', aim: 'Fly through the matching shape',
      intro: ['oduya', 'You’re going right down the crack, Wren! The Loom has opened gates in there, and only the one shaped like your piece will let you through. Steer!'],
      rows: [
        ['australia', ['africa']],
        ['africa', ['southAmerica']],
        ['southAmerica', ['australia', 'greenland']],
        ['greenland', ['africa', 'madagascar']],
        ['africa', ['southAmerica', 'australia'], { turn: 1 }],
        ['australia', ['australia', 'africa'], { flip: 1 }],
      ],
      extra: 1, note: 'mapsize',
      hints: ['Look at the gold shape. Then look for the gate with the same bumps and corners.', 'The gates can be turned round. Pick one corner of your piece and find that corner.'],
    },
    smash: {
      name: 'Break It Out', type: 'smash', kind: 'Environmental', at: { x: 2500, y: -4000, z: -2500 }, home: 'Borneo',
      brief: 'Point, click, throw. Hit a fuel tank and let the blasts do the rest.', aim: 'Blow the rock off the trapped piece',
      intro: ['kessa', 'There’s a piece of Earth stuck inside all that rock, and it’s parked in a cloud of old fuel tanks. You see where I’m going with this. Point, click, and stand clear.'],
      stages: [
        { title: 'One spark', say: 'Point at a fuel tank and click.', gun: [-46, 0], piece: [20, 0, 8],
          tanks: [[2, 0], [13, 16], [13, -16], [32, 11], [32, -11]], rocks: [[-14, 14, 2.6], [-20, -15, 3.4], [-4, 24, 2.2], [40, 24, 3], [-6, -22, 2.8], [46, -20, 2.4]] },
        { title: 'Follow the fuse', say: 'Iron stops a blast. Which line of tanks reaches the piece?', gun: [-50, 0], piece: [30, 8, 8],
          walls: [[10, -7, 10, 32], [-14, 3, 2, 3]], tanks: [[-22, 13], [-9, 21], [3, 13], [-24, -13], [-10, -20], [5, -21], [20, -17], [35, -13], [46, -1], [46, 16], [33, 25]], rocks: [[-34, 24, 3], [-36, -24, 2.4], [22, 28, 2.4], [-4, 31, 3.2], [54, -24, 3.4]] },
        { title: 'The long way round', say: 'The little moon bends your throw. Use it.', gun: [-52, -8], piece: [34, 2, 9],
          moons: [[-20, 4, 6, 26000]], walls: [[2, -16, 2, 14], [-34, 22, -4, 22]], tanks: [[-6, 15], [8, 24], [23, 27], [39, 27], [51, 17], [55, 1], [49, -14], [35, -22], [19, -20], [15, -5]], rocks: [[-40, -26, 3.4], [-14, -24, 2.8], [6, -29, 2.6], [58, 30, 3]] },
      ],
      extra: 1, note: 'domino',
      hints: ['A tank’s blast reaches about as far as the next tank in its line. Find the line that ends at the piece.', 'You have as many rocks as you like, so try something.'],
    },
  };
});
