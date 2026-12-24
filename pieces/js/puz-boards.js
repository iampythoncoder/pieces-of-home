/* PIECES OF HOME — puzzle data. Merged into SG.World.puzzles by puzzles.js.
 * Sliding, signal and mirror boards (rules in boards.js). */
(function (root, factory) {
  const D = factory();
  if (typeof module === 'object' && module.exports) module.exports = D;
  else { root.SG = root.SG || {}; (root.SG.PuzzleData = root.SG.PuzzleData || {}).boards = D; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PI = Math.PI;
  return {
    /* One new rule per board. scene = how play-boards.js dresses it. */
    mirror: {
      name: 'Mirror Melt', type: 'mirror', kind: 'Logic', scene: 'ice', melt: true, at: { x: 1250, z: -480 },
      brief: 'A piece is frozen in lunar ice. Sunlight turns ice straight to vapour, and then the beam shines on through the gap. Keep it out of the crew window.',
      intro: ['bram', 'Sunlight melts our ice for good, and then it shines right through the gap. Flip the mirrors to free that piece, but keep the beam off my crew’s window!'], aim: 'Melt through to the frozen piece',
      grid: ['.......', '..#...*', 'E.../..', '.i../i/', '.I.....', './..../', '......#'],
      emit: 'R', note: 'reflection',
      hints: ['Point at a mirror to see where the light would go. Click to flip it.',
        'Melted ice is gone for good, so the beam carries on through the place where it was.',
        'The beam can reach the frozen piece from below. Send it round the right side and along the bottom.'],
    },
    pushpull: {
      name: 'Push and Pull', type: 'slide', kind: 'Logic', scene: 'magnet', magnet: true, at: { x: 1240, z: -900 },
      brief: 'Two magnetic chunks, north (N) and south (S). Opposite poles lock together. A clamp with the same pole pushes a chunk away, like a wall.',
      intro: ['reyes', 'These chunks are magnets. Opposites attract: N locks into S, and S into N. Matching poles push each other away, so a wrong clamp stops a chunk like a wall.'], aim: 'Lock N into S, and S into N',
      grid: ['...##S.', 's....N.', '.......', '.....n#', '.....Z.', '.......', '..#....'],
      note: 'magnet',
      hints: ['Press E (or the PULL button) to pull. Try pulling the N chunk up: the N clamp won’t let it in.',
        'Your tug can fly over a free clamp, and stop on one too. Knock the N chunk down into the S clamp.',
        'The S chunk is in the same row as the N clamp. Get to the right of that clamp and pull.'],
    },
    ocean: {
      name: 'Ocean Floor', home: 'The Atlantic floor', type: 'slide', kind: 'Logic', scene: 'ocean', boss: true, ridge: 4, at: { x: 1300, z: -620 },
      stages: ['The ridge is quiet', 'The ridge is waking', 'The ridge is splitting', 'New ocean floor'],
      brief: 'Three plates of Atlantic seafloor. Each time one locks, lava rises along the ridge and pushes every loose plate one square away from it.',
      intro: ['reyes', 'Boss puzzle: the ocean floor! Every time a plate locks, the ridge makes new seafloor and shoves the loose plates one square outward. The arrows show where they’ll go.'], aim: 'Lock all three seafloor plates',
      grid: ['....Sxo.', '..##..x.', '........', '#..#....', '...oo..x', '........', '.....#..'],
      note: 'seafloor',
      hints: ['One plate is right beside its clamp, in your row. Pull it in and watch what the ridge does.',
        'The ridge can do the last push for you: a plate one square from a clamp, on the outward side, will be shoved in.',
        'Before you lock the first plate, pull the one below you up to the top. Then the ridge has it lined up.'],
    },
    tractortest: {
      name: 'Tractor Test', type: 'slide', kind: 'Logic', scene: 'yard', bonus: true, train: true, needs: { tractor: 2 }, at: { x: 1700, z: -460 },
      brief: 'Iron chunks that touch stick together, like paperclips hanging from a magnet. Pull one and its neighbours in the line come too.',
      intro: ['reyes', 'Ever hung a chain of paperclips from a magnet? Same trick here. Pull one iron chunk, and any chunk touching it in that line comes along.'], aim: 'Lock all three iron chunks',
      grid: ['o.x..S.', '....#..', 'oo..x.#', '.....##', '.......', '.......', '...x.#.'],
      hints: ['Drop down to the row with two chunks touching, switch to pull with E, and pull left.',
        'The top chunk is in line with its clamp. Pull it in from the right.',
        'A locked clamp is a wall. Stop against the top one and you’ll be right above the last chunk.'],
    },
    bigrelay: {
      name: 'Big Relay', type: 'relay', kind: 'Logic', scene: 'relay', at: { x: -1560, z: 1460 }, power: 4,
      brief: 'Radio fades with distance: the signal can cross 4 links, then it needs a booster. Reach all three dishes. Two links are broken, so go round them.',
      intro: ['ark', 'The signal fades: it can cross four links, then it needs a booster to make it strong again. Two links are burnt out, so go round them and light all three dishes.'], aim: 'Light up all three dishes',
      grid: ['TiLLTxR', 'LTTTB|T', 'A|#|TT|', 'LLxRTLT', 'TTT#|TL', '|LLBT|R'],
      rot: ['0233220', '1031121', '2212021', '0103031', '3332002', '1103000'],
      par: 7, note: 'light',
      hints: ['Point at a link to see what turning it would do. The dots on a lit link show how many more links the signal can cross.',
        'Boosters fill the signal back up to 4. Reach the top one first.',
        'The burnt-out link beside the top right dish can’t carry anything. Come up from below instead.'],
    },
    shell: {
      name: 'Shell Lock', type: 'slide', kind: 'Logic', scene: 'vault', boss: true, magnet: true, at: { x: -1900, z: 1500 },
      stages: ['First lock', 'Second lock', 'Last lock', 'The vault opens'],
      brief: 'Three plates of Earth’s shell, and a vault that opens one clamp at a time: 1, then 2, then 3. A clamp that’s shut blocks the way like a wall.',
      intro: ['reyes', 'The last boss of the belt: a vault with three locks. Only one clamp is open at a time, 1, then 2, then 3. The shut ones are walls, so use them while you can.'], aim: 'Fill the clamps in order: 1, 2, 3',
      grid: ['....o..2', '........', 'o.......', '...##...', '...##...', '........', '...S....', '3....1.o'],
      note: 'plates',
      hints: ['Clamp 1 is open, on the bottom row. Get to its left and pull the plate in from the other side.',
        'A shut clamp stops you. Slide left into clamp 3 and you’ll line up with the top row.',
        'Knock the top plate right into clamp 2. The last plate is straight above clamp 3.'],
    },
    twinsuns: {
      name: 'Twin Suns', type: 'mirror', kind: 'Logic', scene: 'prism', bonus: true, needs: { thrusters: 2 }, at: { x: -1240, z: 1460 },
      brief: 'White light is every colour at once. The prism splits it into red, green and blue. Coloured glass lets through only its own colour. Sunlight is weak this far out, so light all four at once.',
      intro: ['reyes', 'White light is all the colours mixed together, and that prism splits it: red, green and blue. Each colour of glass needs its own light. Get all four pieces lit at once!'], aim: 'Light all four pieces at once',
      grid: ['/...../.', 'b.*....I', 'E......\\', '..\\...P\\', 'r.....\\.', 'E......\\', '..g.#...'],
      emit: 'RR',
      hints: ['Two beams, four frozen pieces: one beam has to go through the prism.',
        'Going into the prism, red turns left, green goes straight on and blue turns right.',
        'The upper sun can reach the clear ice by itself. Send the lower sun up into the right side of the prism.'],
    },
  };
});
