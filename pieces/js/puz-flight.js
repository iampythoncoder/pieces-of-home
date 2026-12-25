/* PIECES OF HOME — puzzle data. Merged into SG.World.puzzles by puzzles.js.
 * Flying puzzles, Bend It and the flying lesson. Rules: flight.js; look: play-flight.js.
 * Each one is built from beats: a safe start, a twist, a finish. Slips go back to a checkpoint. */
(function (root, factory) {
  const D = factory();
  if (typeof module === 'object' && module.exports) module.exports = D;
  else { root.SG = root.SG || {}; (root.SG.PuzzleData = root.SG.PuzzleData || {}).flight = D; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PI = Math.PI;
  return {
    /* Engine alone: 4.2 km/s. The gates need 6 and 8.8, so only slingshots open them. */
    aroundback: {
      name: 'Around the Back', type: 'flight', kind: 'Environmental', at: { x: 1500, z: -700 }, bodies: ['moon'],
      brief: 'A piece is falling away behind the Moon, too fast for your engine. Slingshot round the Moon to open the speed gates and catch it.',
      intro: ["oduya", "That piece is falling away faster than your engine can go. So steal some speed. Fly into the glowing ring round the Moon, let it swing you behind, then steer out through the gate."], aim: "Slingshot through the speed gates",
      start: { x: 1262, z: -767, h: 0, v: 36 },
      prm: { eco: 42, bleed: 0.22, skimGrip: 1, chargeMul: 1.4, side: 38 },
      buoys: [{ id: 'buoy', name: 'gravity buoy', x: 1580, z: -300, R: 12, g: 10, band: 42, kind: 'buoy' }],
      gates: [
        { x: 1532, z: -535, tx: 0.05, tz: 0.9987, r: 58, need: 60, zone: { x: 1480, z: -650, r: 285 } },
        { x: 1738, z: -238, tx: 0.995, tz: 0.0999, r: 68, need: 88, zone: { x: 1600, z: -360, r: 280 } },
      ],
      frags: [{ id: 'a', x: 1852, z: -226, mass: 1, r: 6, kind: 'crust', drag: 0 }],
      run: { x: 1852, z: -226, v: 45 }, touchR: 24, escape: 330,
      goal: { kind: 'touch' },
      stars: { time: [26, 40] }, gold: 'Hold on round the Moon for a PURPLE slingshot', note: 'assist',
      hints: ['Your engine alone is too slow for the gate. Fly into the glowing ring round the Moon first.',
        'The ring swings you round by itself. The arches light up as you charge: blue, orange, purple.',
        'When at least one arch is lit, steer out of the ring toward the gate. The boost pushes wherever your nose points.'],
    },
    /* Stage 1 needs one beacon; stage 2 needs two. */
    bendit: {
      name: 'Bend It', type: 'beacon', kind: 'Logic', at: { x: 1500, z: -700 }, bodies: ['moon'],
      brief: 'Place gravity beacons to bend the launch. It must pick up every loose chip and end in the catcher.',
      intro: ["reyes", "Click a pad to place a gravity beacon. It pulls the piece's path toward it. Bend the line through the gold chip and into the catcher, then press Launch."], aim: "Bend the path through the chips, into the catcher",
      launch: { x: 1290, z: -890, vx: 24, vz: 7 }, maxBeacons: 1, beaconGM: 9000, chipR: 13, time: 26,
      pads: [{ x: 1390, z: -900 }, { x: 1610, z: -890 }, { x: 1650, z: -720 }], chips: [{ x: 1595, z: -776 }], catcher: { x: 1665, z: -557, r: 20 },
      stages: [
        { title: 'One beacon' },
        { title: 'Two beacons', launch: { x: 1290, z: -560, vx: 25, vz: -8.632 }, maxBeacons: 2, time: 24,
          pads: [{ x: 1463, z: -528 }, { x: 1688, z: -705 }, { x: 1410, z: -595 }, { x: 1711, z: -822 }, { x: 1534, z: -622 }, { x: 1594, z: -688 }],
          chips: [{ x: 1484, z: -632 }, { x: 1652, z: -687 }], catcher: { x: 1786, z: -707, r: 20 } },
      ],
      gold: 'Both stages on the first launch', note: 'gravity',
      hints: ['Every beacon pulls the piece toward it. Closer means a much stronger pull.',
        'Try one pad at a time and watch how the line moves. The Moon pulls too.',
        'Look at the chip the line misses. Put a beacon on the side you want the line to bend toward.'],
    },
    /* Level 4: a shard of the core, thrown round Earth itself. One, two, then three beacons. */
    coreshard: {
      name: 'Heart of Iron', type: 'beacon', kind: 'Logic', at: { x: 0, z: 0 }, bodies: ['earth'], home: 'The heart of iron',
      brief: 'Throw each shard of the core right round Earth. Place beacons to steer it through the chips and into the catcher.',
      intro: ["reyes", "These are pieces of the core itself. Solid iron, and far too heavy to tow. So we'll throw them. Earth's gravity will swing them round, and your beacons do the steering. One beacon first, then two, then three."], aim: 'Swing each shard round Earth, through the chips, into the catcher',
      launch: { x: -430, z: -132, vx: 36.7, vz: -10.62 }, maxBeacons: 1, beaconGM: 42000, chipR: 24, time: 34, shard: 'core', big: 2.1,
      pads: [{ x: -286, z: 206 }, { x: -269, z: 81 }, { x: 129, z: -197 }, { x: -360, z: -7 }], chips: [{ x: 146, z: -147 }], catcher: { x: -51, z: 329, r: 34 },
      view: { x: -95, z: 0, yaw: -PI / 2, h: 710 }, tall: { x: 0, z: 0, yaw: 0, h: 1720 },
      stages: [
        { title: 'One beacon' },
        { title: 'Two beacons', say: 'Two beacons and two chips. Plan the first half of the swing, then the second.', launch: { x: -430, z: 186, vx: 38.53, vz: 9.88 }, maxBeacons: 2,
          pads: [{ x: 57, z: -300 }, { x: -251, z: 1 }, { x: 397, z: -35 }, { x: -134, z: 277 }, { x: 260, z: 149 }, { x: -204, z: -141 }], chips: [{ x: 47, z: 220 }, { x: 203, z: -41 }], catcher: { x: -23, z: -330, r: 34 } },
        { title: 'Three beacons', say: 'The biggest shard. Three beacons, three chips.', launch: { x: -430, z: 165, vx: 39.58, vz: 9.82 }, maxBeacons: 3,
          pads: [{ x: -201, z: -142 }, { x: 96, z: -242 }, { x: 320, z: 170 }, { x: -224, z: 158 }, { x: -55, z: -305 }, { x: 14, z: 239 }], chips: [{ x: -87, z: 225 }, { x: 234, z: 206 }, { x: 269, z: -66 }], catcher: { x: 114, z: -330, r: 34 } },
      ],
      par: 5, gold: 'All three shards on the first launch', note: 'ironcore',
      hints: ['Earth does most of the work. Put a beacon near where the line comes closest to Earth, on the side you want it to bend toward.',
        'Fix the first miss first. Everything after a beacon changes when you move it, so work along the line from the launcher.',
        'If the line misses by a lot, move a beacon that’s early on the path. If it only just misses, move one near the end.'],
      solve: [[2], [1, 4], [1, 2, 4]],
    },
    /* Three throws. w = how fast the arm turns (radians a second; minus = the other way). */
    letgo: {
      name: 'Let Go Now', type: 'flight', kind: 'Environmental', at: { x: 1550, z: -760 }, bodies: ['moon'],
      brief: 'The Loom’s sling arm swings your tug round and round. Let go at the right moment to throw each piece into its catcher.',
      intro: ["ark", "The sling arm is swinging you round. The line shows where the piece would fly. When it turns gold, press E to let go."], aim: "Press E when the line turns gold",
      start: { x: 1334, z: -760, h: PI / 2 }, far: 420,
      sling: { cx: 1300, cz: -760, R: 34 },
      stages: [
        { title: 'Straight throw', w: 0.7, a0: 2.4, catcher: { x: 1300, z: -640, r: 28 } },
        { title: 'Over the Moon', w: 0.64, catcher: { x: 1516, z: -796, r: 32 } },
        { title: 'Moving target', w: -0.95, catcher: { x: 1300, z: -890, r: 30, move: [45, 0], period: 9 } },
      ],
      frags: [{ id: 'a', x: 1343, z: -760, mass: 1, r: 5, kind: 'crust', drag: 0 }, { id: 'b', x: 1343, z: -760, mass: 1, r: 5, kind: 'crust', drag: 0 }, { id: 'c', x: 1343, z: -760, mass: 1, r: 5, kind: 'crust', drag: 0 }],
      goal: { kind: 'release' },
      gold: 'Three throws, three catches', note: 'release',
      hints: ['Watch the line sweep round. The moment it touches the catcher it turns gold: let go.',
        'You let go a moment after you decide to. Get ready when the line is almost there.',
        'The Moon bends the throw. Trust the line, not a straight guess.'],
    },
    /* Rows of rock step one cell on every beat. pat: X = rock, . = gap. */
    rhythm: {
      name: 'Rock Rhythm', type: 'flight', kind: 'Environmental', at: { x: -3300, z: 1500 }, bodies: [], camYaw: -PI / 2,
      brief: 'In this canyon the rocks step to a beat. Listen, cross on the gaps, grab the piece and bring it home as the beat speeds up.',
      intro: ["oduya", "Hear that beat? The rocks step on it. Stop at the lamps, wait for green, then fly straight across. Grab the piece and bring it back."], aim: "Cross on green. Fetch the piece and bring it back.",
      start: { x: -3300, z: 1640, h: -PI / 2 }, hull: 3,
      frags: [{ id: 'a', x: -3300, z: 1326, mass: 0.5, r: 5, kind: 'crust', drag: 3 }],
      prm: { eco: 36, bleed: 3, retro: 36 }, cell: 26, laneW: 104, box: { w: 74, z0: 1285, z1: 1668 },
      beat: { slow: 1.0, fast: 0.82, fastLeg: 3 },
      lanes: [
        { z: 1582, dir: 1, pat: 'XX...', at: 0 },
        { z: 1478, dir: -1, pat: 'X....', at: 0 }, { z: 1446, dir: 1, pat: 'X....', at: 0 },
        { z: 1372, dir: 1, pat: 'XX...', at: 2 },
      ],
      pads: [{ z: 1530 }, { z: 1409 }],
      goal: { kind: 'deliver', catcher: { x: -3300, z: 1640, r: 20 } },
      gold: 'No hits, home in under 55 s', goldTime: 55, note: 'belt',
      hints: ['Stop at a lamp and wait. The lamps ahead turn green when there’s time to cross.',
        'Fly straight across the rows, not along them. You spend less time in the way.',
        'Towing makes you slower to start and stop. Go right as the lamps turn green.'],
    },
    /* Billiards. shard = cue ball spot, slabs = flat iron cushions, boulders = round rocks. */
    heavy: {
      name: 'Heavy Lift', home: 'A piece of Earth’s core', type: 'flight', kind: 'Environmental', at: { x: -3600, z: 2600 }, bodies: [], camYaw: -PI / 2, cue: true, roll: 11,
      brief: 'A core shard four times heavier than your tug. Too heavy to tow, so shoot it into the catcher like a billiard ball.',
      intro: ["reyes", "This shard is four times heavier than your tug, so play billiards. Turn to aim, hold thrust to build power, and let go to shoot. The line shows where it will roll."], aim: "Knock the shard into the catcher",
      start: { x: -3600, z: 2660, h: -PI / 2 },
      frags: [{ id: 'a', x: -3600, z: 2640, mass: 4, r: 7, kind: 'core', drag: 0.02, heavy: true }],
      stages: [
        { title: 'Straight shot', aim: -PI / 2 + 0.55, shard: { x: -3600, z: 2650 }, catcher: { x: -3600, z: 2525, r: 20 }, slabs: [], boulders: [], mid: { x: -3600, z: 2590, r: 150 } },
        { title: 'Bank shot', aim: -PI / 2, shard: { x: -3660, z: 2650 }, catcher: { x: -3540, z: 2650, r: 20 }, slabs: [{ x1: -3680, z1: 2545, x2: -3520, z2: 2545 }], boulders: [{ x: -3600, z: 2648, r: 24 }], mid: { x: -3600, z: 2610, r: 165 } },
        { title: 'Bank and bend', aim: -PI / 2, shard: { x: -3672, z: 2655 }, catcher: { x: -3534, z: 2611, r: 20 }, slabs: [{ x1: -3690, z1: 2530, x2: -3570, z2: 2530 }], boulders: [{ x: -3604, z: 2623, r: 24 }], buoys: [{ id: 'pull', x: -3506, z: 2645, R: 5, g: 83, band: 0 }], mid: { x: -3600, z: 2595, r: 175 } },
      ],
      goal: { kind: 'reach' },
      gold: 'Three shots, three hits', note: 'momentum2',
      hints: ['The shard goes the way your tug points. Tap ← or → for small changes.',
        'A slab bounces the shard like a mirror bounces light: it leaves at the same angle it came in.',
        'Missed by a little? Your aim is kept. Move it a tiny bit and shoot again.'],
    },
    /* The Sun is to the north, so shadows fall south. Waves sweep from z0 to z1. */
    flare: {
      name: 'Solar Flare', type: 'flight', kind: 'Environmental', at: { x: -3000, z: 3600 }, bodies: [], camYaw: -0.42,
      brief: 'The Sun is throwing flares. Tow the piece from shadow to shadow, and let each wave wash over the rock you hide behind.',
      intro: ["oduya", "Solar flares! Clamp the piece, then tow it from rock to rock. When the Sun flashes, stop in the dark shadow behind a rock until the wave has passed."], aim: "Tow the piece from shadow to shadow",
      start: { x: -3320, z: 3622, h: 0 }, hull: 3,
      frags: [{ id: 'a', x: -3280, z: 3622, mass: 1, r: 5, kind: 'crust', drag: 0.6 }],
      shelters: [{ x: -3190, z: 3575, r: 28 }, { x: -3065, z: 3572, r: 25 }, { x: -2935, z: 3572, r: 24, move: 22, period: 14 }, { x: -2800, z: 3574, r: 23 }],
      flares: { calm: 9, warn: 3.5, sweep: 2.8, gap: 2.2, z0: 3330, z1: 3830, shadow: 150, doubleLeg: 4 },
      goal: { kind: 'deliver', catcher: { x: -2680, z: 3625, r: 20 } },
      gold: 'No hits, done in under 82 s', goldTime: 82, note: 'flare',
      hints: ['When the Sun flashes, get into the dark strip behind a rock and stop there.',
        'The shadows fall straight away from the Sun. Stay behind the middle of the rock.',
        'Move one rock at a time. Set off right after a wave has passed.'],
    },
    // Flying lesson: no clock, no fuel, nothing to crash into. Shown before the first flying puzzle.
    flyschool: {
      name: 'Flying Lesson', type: 'flight', kind: 'Training', at: { x: 1375, z: -850 }, bodies: [], camYaw: 0.93, training: true, school: true,
      brief: 'Learn to fly: thrust, turn, brake, clamp and deliver.', aim: 'Bring the piece to the Loom catcher',
      start: { x: 1330, z: -930, h: 0.93 }, zone: { x: 1375, z: -850, r: 138 },
      frags: [{ id: 'a', x: 1395, z: -842, mass: 1, r: 6, kind: 'crust', drag: 3 }],
      goal: { kind: 'deliver', catcher: { x: 1327, z: -791, r: 24 } }, hints: [],
    },
  };
});
