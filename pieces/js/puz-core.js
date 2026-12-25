/* PIECES OF HOME — the finale's data (rules in dynamo.js, drawing and input in play-dynamo.js).
 * A stage: ports (slots where current leaves the core), rings (inside out; each a list of
 * [inner slot, outer slot] channels), rot (starting turns), lamps (slots to light), drag. */
(function (root, factory) {
  const D = factory();
  if (typeof module === 'object' && module.exports) module.exports = D;
  else { root.SG = root.SG || {}; (root.SG.PuzzleData = root.SG.PuzzleData || {}).core = D; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return {
    dynamo: {
      name: 'The Dynamo', type: 'dynamo', kind: 'Logic', boss: true, at: { x: -900, z: -900 }, home: 'The heart of the world',
      brief: 'Turn the rings of iron so the current runs from the core, through every ring, to the lamps outside.',
      intro: ["reyes", "This is it, Wren. Earth's outer core: rings of liquid iron, moving around a solid heart. Turn the rings until the channels line up, and the current can flow all the way out. Get it moving, and Earth has its magnetic field back."], aim: 'Carry the current out to every lamp',
      stages: [
        { title: "The inner rings", say: "Two rings, one lamp.", ports: [0], rings: [[[5, 7]], [[5, 2]]], rot: [3, 0], lamps: [7], drag: false },
        { title: "Linked rings", say: "These rings touch. Turn one, and it drags the next ring out the other way.", ports: [0], rings: [[[2, 1], [5, 0]], [[3, 2], [5, 6]], [[2, 7], [6, 6]]], rot: [2, 1, 6], lamps: [6], drag: true },
        { title: "The whole core", say: "Two currents, two lamps, four rings. This restarts the world.", ports: [0, 4], rings: [[[4, 3], [0, 2], [5, 6]], [[7, 2], [6, 3]], [[6, 4], [7, 0], [1, 2]], [[5, 0], [1, 4]]], rot: [5, 3, 2, 1], lamps: [3, 7], drag: true },
      ],
      extra: 4, note: 'geodynamo',
      hints: ['Start in the middle. Turn the inner ring until a channel begins where the current comes out of the core.', 'A ring drags the next one out, never the one inside it. So finish the inner rings first and work outwards.'],
    },
  };
});
