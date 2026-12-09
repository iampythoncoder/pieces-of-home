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
  W.pieceCount = 28;      // Earth's crust is broken into this many pieces; Levels 1–3 hold 24

  /* ---------------- LEVELS ---------------- */
  W.levels = [
    { id: 1, title: 'Low Orbit', where: 'Earth', blurb: 'Islands first. Knock the pieces together until their coastlines meet, and the Loom welds them home.',
      start: 'l1_start', end: 'l1_end', boss: 'japan', bonus: 'hidden',
      puzzles: ['iceland', 'srilanka', 'madagascar', 'britain', 'council', 'cuba', 'japan'] },
    { id: 2, title: 'The Moon', where: 'the Moon', blurb: 'Pieces flung as far as the Moon. Gravity, light and magnets are your tools now.',
      start: 'l2_start', end: 'l2_end', boss: 'ocean', bonus: 'tractortest',
      puzzles: ['aroundback', 'bendit', 'mirror', 'letgo', 'pushpull', 'miners', 'ocean'] },
    { id: 3, title: 'The Belt', where: 'the asteroid belt', blurb: 'The biggest pieces, the most danger, and a salvage crew that got there first.',
      start: 'l3_start', end: 'l3_end', boss: 'shell', bonus: 'twinsuns',
      puzzles: ['rhythm', 'salvage', 'beacon', 'heavy', 'flare', 'bigrelay', 'shell'] },
  ];

  /* ---------------- PUZZLES ----------------
   * Common fields: name, type, kind (environmental / logic / social / spatial),
   * brief (what to do, one line), hints (each failed try or stall shows the next),
   * note (field note unlocked), skill (how a skill opens another way). */
  W.puzzles = {
    /* ===== LEVEL 1: LOW ORBIT — islands =====
     * MEND puzzles (mend.js). grid: the board; region: the finished island,
     * same letters. map: the region id in earthmap.js that paints the pieces.
     * hints: ideas in words; after those, H shows the solver's next move. */
    iceland: {
      name: 'Iceland', type: 'mend', kind: 'Spatial', map: 'iceland', at: { x: -150, z: 250 },
      brief: 'Iceland is in two pieces. Knock one into the other so their coastlines meet, and the Loom welds them.',
      intro: ["reyes", "Iceland, in two pieces! The arrow keys fire your engine. There's no friction out here, so you slide until something stops you. Knock one piece into the other so the coastlines meet, and the Loom welds them together."], aim: 'Weld Iceland’s two pieces together',
      grid: ['S......', '.......', '...A.B#', '#......'], region: ['AB'],
      note: 'newton',
      hints: ['Your tug slides until it hits something. Whatever it hits slides on, the way you were going.', 'Line up with the pieces first. The faint markers show where each slide would stop.'],
    },
    srilanka: {
      name: 'Sri Lanka', type: 'mend', kind: 'Logic', map: 'srilanka', at: { x: -60, z: 260 },
      brief: 'Knock a piece into a loose partner and the partner flies off. Brace one piece first, then knock the other into it.',
      intro: ["reyes", "Sri Lanka. Here's the catch: knock a piece into a loose partner and the partner just flies away, like Newton's cradle. The piece you aim at has to be braced against something."], aim: 'Knock one piece into a braced partner',
      grid: ['...A.', '.....', '.S...', '...B.', '.....', '..#..'], region: ['A', 'B'],
      note: 'momentum',
      hints: ['Knocking the top piece down into the bottom one just sends the bottom one flying.', 'The top piece is already braced against the fence. Knock the bottom piece up into it, from below.'],
    },
    madagascar: {
      name: 'Madagascar', type: 'mend', kind: 'Spatial', map: 'madagascar', at: { x: 40, z: 255 },
      brief: 'The shared run. There’s no way through with stock thrusters: the crew tool you earned opens one.',
      intro: ["pip", "Madagascar! It broke away from Africa more than a hundred and fifty million years ago. Once two pieces weld, they slide together as one big piece. Use that!"], aim: 'Weld all three pieces of Madagascar',
      /* The campaign's shared puzzle (choice c1). Stock thrusters can't solve it. Iceland's brake
       * and Sri Lanka's brace each open a different 8-move route (tools/verify.js checks both):
       *   brake  ↑ → ↓ ← →brake ↑ ↑ ↑   chain all three up a column against the top fence
       *   brace  brace A, → ↓ ↓ → ↓ ← ↑  hold the cape; ram the welded pair up into it */
      grid: ['.......', 'S.A....', '.......', '.BB....', '.......', '#C.....', '.......'], region: ['.A', 'BB', 'C.'],
      braceTarget: 'A', shared: 'c1',
      /* Tractor 2's pull solves this board in 5 with no crew tool, so the storm jams it here. */
      noPull: 'Storm static near Madagascar: your tractor can’t lock on. Push only.',
      note: 'pangaea',
      hints: ['Welded pieces slide as one. Find a way to build the island against something that can’t move.'],
      byTool: {
        brake: {
          intro: ['kessa', 'Madagascar, and the storm’s still close. I calibrated your thrusters from the archive: one brake burn. Press B, then an arrow, and you stop after exactly one cell. Use it to park somewhere no wall would stop you.'],
          brief: 'Kessa’s calibration gives you a brake burn: B, then an arrow, stops you after one cell.',
          aim: 'Weld Madagascar. Use the brake to park where nothing would stop you',
          hints: ['A piece against the top fence can’t be knocked any further. Line all three up in one column under it.', 'You need to sit directly under the bottom piece, and nothing stops you there. Slide along the bottom row, then brake one cell into that column.'],
        },
        brace: {
          intro: ['tomas', 'Madagascar. The Plough is flying with you. Press C and she braces the north cape: it won’t budge, and anything you knock into it stops dead against it. Brace before you knock anything near it.'],
          brief: 'The Plough can brace the north cape (C): anything knocked into it stops dead.',
          aim: 'Weld Madagascar. Brace the north cape, then knock the rest into it',
          hints: ['Brace the north cape first (C). Unbraced, anything you knock into it just sends it flying.', 'Weld the two bottom pieces against the bottom fence first, then ram that pair straight up into the braced cape.'],
        },
      },
    },
    britain: {
      name: 'Great Britain', type: 'mend', kind: 'Logic', map: 'britain', at: { x: 140, z: 250 },
      brief: 'Three pieces in a column. The middle one has to slide in sideways, between the other two.',
      intro: ["reyes", "Great Britain, in three pieces, from Scotland down to England. The middle piece goes in last: it has to slide in sideways, between the other two. Line them up first."], aim: 'Slide the middle piece in sideways',
      grid: ['#.....', '...BA.', '.....C', '.....S', '......', '......', '......'], region: ['A', 'B', 'C'],
      note: 'doggerland',
      hints: ['Welding happens when everything stops. A piece that slides into a gap can weld to both sides at once.', 'Get the top piece and the bottom piece into the same column, with a one-cell gap between them.'],
    },
    council: {
      name: 'The Council', type: 'talk', kind: 'Social', at: { x: 430, z: -290 }, scene: 'council',
      brief: 'The Ark council can’t agree which region to restore next. Find the one choice everyone can accept.',
      intro: ["oduya", "The council can't agree which region to restore next. Ask each of them what they need, then propose the one region that works for everyone."], aim: "Find the region everyone can accept",
      stars: { mistakes: true }, note: 'dart',
      hints: ['Ask each council member what they need before you propose anything.',
        'Each person rules out one region. Only one region survives all three.',
        'The Nile plate grows food, has a river, and touches pieces already in place.'],
    },
    cuba: {
      name: 'Cuba', type: 'mend', kind: 'Spatial', map: 'cuba', at: { x: -110, z: 265 },
      brief: 'Cuba is long and thin, in four pieces. Build the top row against the fence, then bring in the last piece.',
      intro: ["oduya", "Cuba, in four pieces. It's long and thin, so think about which pieces to weld first. And if a move goes wrong, Z undoes it."], aim: 'Weld all four pieces of Cuba',
      grid: ['....B..C', '#.AA#...', '........', '....DD..', '........', '.....S..', '........'], region: ['AABC', '..DD'],
      note: 'chicxulub',
      hints: ['Build the top row first, up against the top fence where it can’t fly away.', 'The long bottom piece goes in last: knock it up into the finished top row.'],
    },
    japan: {
      name: 'Japan', type: 'mend', kind: 'Logic', boss: true, map: 'japan', at: { x: 0, z: 270 },
      brief: 'Boss puzzle: four islands in a staircase. Start in the middle and work outward.',
      intro: ["reyes", "Boss puzzle: Japan, four pieces in a long staircase. Start in the middle. Weld the two halves of the main island first, then add the north, then the south."], aim: 'Weld all four pieces of Japan',
      grid: ['..AA.#..', '..BB....', '........', '.CC#..S.', '........', '........', '...D....', '....#...'], region: ['..AA', '.BB.', 'CC..', 'D...'],
      note: 'ringoffire',
      hints: ['The two middle pieces start touching, but in the wrong place. Knock the lower one up through the line so it welds to the upper one.', 'The small south-west piece goes in last, knocked up from below.'],
    },
    hidden: {
      name: 'Tasmania', type: 'mend', kind: 'Logic', bonus: true, needs: { scanner: 2 }, map: 'hidden', at: { x: 110, z: 265 },
      brief: 'Your scanner found a piece nobody else could see: Tasmania, in four parts. Build two halves, then join them.',
      intro: ["reyes", "Your scanner found a piece nobody else could see. It's Tasmania, in four parts. Build the left half and the right half, then knock one into the other."], aim: 'Weld all four pieces of Tasmania',
      grid: ['...#...', '......B', '....A..', '.......', '...SC..', '......D'], region: ['AB', 'CD'],
      note: 'layers',
      hints: ['Build two halves, top-to-bottom pairs, then knock one half into the other.', 'The right half is easiest: its bottom piece is already against the fence.'],
    },

    /* ===== LEVEL 2: THE MOON ===== */
    aroundback: {
      name: 'Around the Back', type: 'flight', kind: 'Environmental', at: { x: 1500, z: -700 }, bodies: ['moon'],
      brief: 'A piece is drifting behind the Moon. You have one short burn of fuel and not much time.',
      intro: ["oduya", "A piece is behind the Moon and you've barely any fuel. Dive close, through the glowing band, to charge a slingshot. When it fires, point at the piece."], aim: "Reach the piece behind the Moon in time",
      start: { x: 1170, z: -640, h: 0 }, fuel: 1.2, time: 15.5, touchR: 26,
      frags: [{ id: 'a', x: 1759, z: -841, mass: 1, r: 6, kind: 'crust', drag: 3 }],
      goal: { kind: 'touch' },
      stars: { time: [13.5, 14.8] }, note: 'assist',
      hints: ['Going wide around the Moon takes too long. Dive close instead, through the glowing skim band.',
        'The slingshot boost pushes wherever your nose points, and turning is free. Once it fires, point at the piece.',
        'Burn for about a second toward the top edge of the Moon, coast through the band, then turn toward the piece.'],
    },
    bendit: {
      name: 'Bend It', type: 'beacon', kind: 'Logic', at: { x: 1500, z: -700 }, bodies: ['moon'],
      brief: 'A mass driver will fire a piece past the Moon. Place up to two gravity beacons so its path bends into the catcher.',
      intro: ["reyes", "Click the pads to place up to two gravity beacons. They bend the piece's path. When the purple line runs into the catcher, press Launch."], aim: "Bend the launch into the catcher",
      launch: { x: 1290, z: -890, vx: 24, vz: 7 }, maxBeacons: 2, beaconGM: 9000,
      pads: [{ x: 1390, z: -900 }, { x: 1610, z: -890 }, { x: 1650, z: -720 }, { x: 1420, z: -560 }, { x: 1560, z: -560 }, { x: 1700, z: -600 }],
      catcher: { x: 1643, z: -654, r: 20 }, time: 26,
      stars: { launches: true }, note: 'gravity',
      hints: ['Every beacon pulls the piece toward it. Closer means a much stronger pull.',
        'Watch the preview line before you launch. The Moon pulls too.',
        'The catcher is to the south-east. You need a pull that way after the piece passes the Moon.'],
    },
    mirror: {
      name: 'Mirror Melt', type: 'mirror', kind: 'Logic', at: { x: 1250, z: -480 },
      brief: 'A piece is frozen inside lunar ice. Flip the mirrors so sunlight hits the ice, without shining into the crew window.',
      intro: ["bram", "That piece is frozen in our ice. Flip the mirrors to aim sunlight at it, and keep it out of my crew's window!"], aim: "Melt the ice. Miss the window.",
      grid: ['....\\..', 'E.../.#', '.......', '.#.....', '.\\..\\.*', '.......', '.I..#..'],
      emit: 'R', note: 'reflection',
      hints: ['Click a mirror to flip it. Follow the beam from the sun collector on the left.',
        'A beam moving right that hits \\ turns down.',
        'You need three flips: send the beam down, then left, then down onto the ice.'],
    },
    letgo: {
      name: 'Let Go Now', type: 'flight', kind: 'Environmental', at: { x: 1550, z: -760 }, bodies: ['moon'],
      brief: 'The Loom’s sling arm is swinging your tug round and round. Let go at exactly the right moment to throw the piece into the catcher by the Moon.',
      intro: ["ark", "The sling arm is swinging you round. Watch the green line. When it points into the catcher, press E to let go."], aim: "Let go (E) when the green line hits the catcher",
      start: { x: 1334, z: -760, h: PI / 2 }, time: 60,
      sling: { cx: 1300, cz: -760, R: 34, w: 0.45, a0: 2.86 },
      frags: [{ id: 'a', x: 1343, z: -760, mass: 1, r: 5, kind: 'crust', drag: 0 }],
      goal: { kind: 'release', catcher: { x: 1483, z: -624, r: 28 } },
      stars: { tries: true }, note: 'release',
      hints: ['Press E to let go. The green line shows where the piece would fly if you let go right now.',
        'Watch the green line sweep round. Let go the moment it runs into the catcher ring.',
        'The Moon bends the path. Let go a fraction before the line looks perfect.'],
    },
    pushpull: {
      name: 'Push and Pull', type: 'slide', kind: 'Logic', magnet: true, at: { x: 1240, z: -900 },
      brief: 'These chunks are iron-rich. Your tractor can pull them toward you as well as knock them away.',
      intro: ["reyes", "These chunks are full of iron, so your tractor can pull them too. Press E to switch between push and pull."], aim: "Lock both iron chunks in (E switches push/pull)",
      grid: ['...x..#', 'o#.....', '...#.o.', '#..##..', '....Sx.', '.......', '..#....'],
      note: 'magnet',
      hints: ['Press E (or the PULL button) to switch to pull, then choose a direction: the first chunk in line slides toward you.',
        'One chunk is stuck in a corner. Pull it out before you try to knock it.',
        'Lock the right-hand chunk into the near clamp first.'],
    },
    miners: {
      name: 'Moon Miners', type: 'talk', kind: 'Social', at: { x: 1460, z: -760 }, scene: 'miners',
      brief: 'Lunar ice miners hauled in a piece of Earth and want something for it. Win it back.',
      intro: ["bram", "So you're the tug pilot. Want that rock back? Convince me."], aim: "Win the piece back from Bram",
      stars: { mistakes: true }, note: 'moonice',
      hints: ['Bram respects people who know the Moon. Take his test if you can’t talk your way past him.',
        'Water ice survives in craters that never see sunlight.',
        'Radio signals travel at the speed of light: the Moon is about 1.3 light-seconds from Earth.'],
    },
    ocean: {
      name: 'Ocean Floor', type: 'slide', kind: 'Logic', boss: true, at: { x: 1300, z: -620 },
      brief: 'Three plates of Atlantic seafloor. Lock all three into the Loom: they get in each other’s way.',
      intro: ["reyes", "Boss puzzle: three plates of Atlantic seafloor. Once a plate locks in, it becomes a wall. So the order matters."], aim: "Lock all three seafloor plates",
      grid: ['#..S..#.', '...o#.##', '.oxx...x', '#..#.#..', '....#.o.', '....#...', '#.....#.'],
      note: 'seafloor',
      hints: ['A locked clamp becomes a buoy. Use the first plate you lock as a new wall.',
        'The two clamps side by side can both be filled from the left.',
        'Start by knocking the top plate straight down.'],
    },
    tractortest: {
      name: 'Tractor Test', type: 'slide', kind: 'Logic', bonus: true, needs: { tractor: 2 }, at: { x: 1700, z: -460 },
      brief: 'Only a strong tractor can work this tangle. Pull and knock both chunks into place.',
      intro: ["reyes", "A tangle only a strong tractor can work. Pull, knock, and lock both chunks."], aim: "Lock both chunks (pull with E)",
      grid: ['xo..#..', '.......', '..#.#.S', '.#..#..', '...o...', 'x......', '..##..#'],
      hints: ['The top chunk is right beside its clamp, but you can’t knock it left from where it is.', 'Pull it out first, then knock it back in.', 'Line yourself up with a buoy before you pull.'],
    },

    /* ===== LEVEL 3: THE BELT ===== */
    rhythm: {
      name: 'Rock Rhythm', type: 'flight', kind: 'Environmental', at: { x: -1500, z: 1120 }, bodies: [], camYaw: -PI / 2,
      brief: 'Lanes of tumbling rock lie between you and the piece. Time your crossings, grab it, and bring it back.',
      intro: ["oduya", "Lanes of tumbling rock lie between you and the piece. Wait in the calm gaps, cross when it's clear, then bring the piece back here."], aim: "Fetch the piece and bring it back without crashing",
      start: { x: -1500, z: 1330, h: -PI / 2 }, hull: 3,
      frags: [{ id: 'a', x: -1500, z: 900, mass: 1, r: 5, kind: 'crust', drag: 0.5 }],
      lanes: [{ z: 1240, v: 16, gap: 84 }, { z: 1160, v: -20, gap: 96 }, { z: 1080, v: 18, gap: 88 }, { z: 1000, v: -14, gap: 84 }],
      laneX: [-1720, -1280],
      goal: { kind: 'deliver', catcher: { x: -1500, z: 1330, r: 18 } },
      stars: { hull: true }, note: 'belt',
      hints: ['Stop in the calm gaps between lanes, and wait for an opening.',
        'Cross straight across a lane, not along it: you spend less time in the danger.',
        'Towing makes you slower. Leave bigger gaps on the way back.'],
    },
    salvage: {
      name: 'Salvage Claim', type: 'talk', kind: 'Social', at: { x: -1700, z: 1250 }, scene: 'salvage',
      brief: 'Magpie Salvage has claimed the biggest shard to mine it. Get it back without a fight.',
      intro: ["marlo", "Magpie Salvage. That shard is ours. Give me one good reason to hand it over."], aim: "Get the shard back, no fighting",
      stars: { mistakes: true }, note: 'treaty',
      hints: ['Marlo only cares about profit. What does she actually want from the shard?',
        'She wants iron. Is a piece of Earth’s crust really full of iron?',
        'Offer her the dark, magnetic asteroid with the melted skin: that’s solid iron-nickel.'],
    },
    beacon: {
      name: 'Who Cut the Beacon?', type: 'talk', kind: 'Logic', at: { x: -1760, z: 1180 }, scene: 'beacon',
      brief: 'Someone on the salvage ship switched off a guide beacon, stranding the Ark’s drones. Find out who, using evidence.',
      intro: ["ark", "Someone switched off our guide beacon. Talk to the crew, check the logs, and find out who isn't telling the truth."], aim: "Find who switched off the beacon",
      stars: { mistakes: true }, note: 'evidence',
      hints: ['Hear every alibi, and check both ship logs before you accuse anyone.',
        'Two people back up each other’s story. Does that story make sense?',
        'If Juno was in the galley all night, how did Juno hear Rook snoring in their cabin?'],
    },
    heavy: {
      name: 'Heavy Lift', type: 'flight', kind: 'Environmental', at: { x: -1880, z: 1340 }, bodies: ['pallas'],
      brief: 'A core shard four times heavier than your tug. Too heavy to tow, so knock it into the catcher, billiard-style.',
      intro: ["reyes", "This core shard is four times heavier than your tug. You can't tow it, so bump it into the catcher, like billiards. The orange line shows where it's heading."], aim: "Bump the shard into the catcher",
      start: { x: -1700, z: 1190, h: PI * 0.75 }, fuel: 18, time: 60,
      frags: [{ id: 'a', x: -1760, z: 1250, mass: 4, r: 7, kind: 'core', drag: 0.02, heavy: true }],
      goal: { kind: 'reach', catcher: { x: -1990, z: 1300, r: 28 } },
      stars: { time: [28, 42] }, note: 'momentum2',
      hints: ['Fly into the shard to bump it. It moves the way you hit it: from its centre, through the point of contact.',
        'The shard is heavy, so each bump only nudges it. Watch its path line and correct it with small bumps.',
        'Pallas’ gravity curves the shard’s path. Aim a little wide of the catcher, on the side away from Pallas.'],
    },
    flare: {
      name: 'Solar Flare', type: 'flight', kind: 'Environmental', at: { x: -1300, z: 1720 }, bodies: [], camYaw: 0,
      brief: 'The Sun is throwing flares. Tow the piece to the catcher, and shelter in the shadows of big rocks when a flare hits.',
      intro: ["oduya", "Solar flares! Clamp the piece and tow it east. When the warning sounds, hide in the dark shadow behind a rock."], aim: "Tow the piece east. Hide from flares.",
      start: { x: -1560, z: 1760, h: 0 }, hull: 3,
      frags: [{ id: 'a', x: -1530, z: 1760, mass: 1, r: 5, kind: 'crust', drag: 0.3 }],
      shelters: [{ x: -1450, z: 1720, r: 20 }, { x: -1330, z: 1712, r: 22 }, { x: -1210, z: 1724, r: 20 }, { x: -1090, z: 1716, r: 21 }],
      flares: { calm: 11, warn: 3, burn: 4.5, dir: [0, 1] },
      goal: { kind: 'deliver', catcher: { x: -1020, z: 1770, r: 18 } },
      stars: { hull: true }, note: 'flare',
      hints: ['When the warning sounds, get into a dark shadow strip behind a rock and wait.',
        'The shadows fall south of each rock, away from the Sun.',
        'Move one rock at a time. Leave each shelter right after a flare ends.'],
    },
    bigrelay: {
      name: 'Big Relay', type: 'relay', kind: 'Logic', at: { x: -1560, z: 1460 },
      brief: 'The belt’s relay grid is scrambled. Get the signal to all three dishes. Bolted links (darker) can’t turn.',
      intro: ["ark", "The belt relay is scrambled. Turn the links until all three dishes light up. The dark links are bolted down."], aim: "Light up all three dishes",
      grid: ['L||T|L', 'A|L#|L', '||LL||', 'T#LtRL', '|L|TRL', '||#L|R'],
      rot: ['221331', '000023', '321021', '102001', '110303', '130300'],
      par: 11, note: 'light',
      hints: ['Start from the Ark and follow the bolted links: they show you part of the route.',
        'Every dish is on the right side. The bolted three-way in the middle splits the signal.',
        'Turn the links next to each dish so they point inward.'],
    },
    shell: {
      name: 'Shell Lock', type: 'slide', kind: 'Logic', boss: true, magnet: true, at: { x: -1900, z: 1500 },
      brief: 'Three plates of Earth’s shell are caught near Pallas. Lock them all into the Loom, using knock and pull.',
      intro: ["reyes", "The last boss of the belt: three plates of Earth's shell. Knock them and pull them into the Loom."], aim: "Lock all three shell plates",
      grid: ['.......x', '.x..ox.#', '.#.o..#.', '.......#', '##...#..', '..#o....', '..S..#..', '...##...'],
      note: 'plates',
      hints: ['Lock the easy plate first: one is right beside its clamp.',
        'Pull a plate toward you to move it into a new row or column.',
        'The plate near the bottom needs to be pulled up before it can be knocked anywhere useful.'],
    },
    twinsuns: {
      name: 'Twin Suns', type: 'mirror', kind: 'Logic', bonus: true, needs: { thrusters: 2 }, at: { x: -1240, z: 1460 },
      brief: 'Two sun collectors, two frozen pieces, one crew window. Only a nimble tug can reach this mirror field.',
      intro: ["reyes", "Two suns, two frozen pieces, one crew window. Each beam needs its own path."], aim: "Melt both blocks of ice",
      grid: ['......I#', 'E..../..', './....\\.', '.../....', '...#..*.', 'E\\......', '..I..\\..'],
      emit: 'RR',
      hints: ['Each beam needs its own route. Beams can cross without trouble.', 'The lower beam has to climb the left side.', 'Four flips solve it.'],
    },
  };
  // Flight school: a short, scripted Mend board before Level 1 (not one of the 28 pieces).
  // Drift into a rock, knock a piece to the fence, line up, then pull the other piece in
  // so it welds. Best (and only sensible) route: Up, Right, Up, Right, pull Down.
  W.puzzles.training = {
    name: 'Flight School', type: 'mend', kind: 'Training', map: 'training', at: { x: -150, z: 250 }, training: true, magnet: true,
    brief: 'Four moves to learn: drift, knock, pull and weld.', aim: 'Weld Cyprus back together',
    grid: ['#....#', '..B...', '......', '......', 'S...A.'], region: ['AB'],
    hints: [],
    coach: [
      { d: 0, kind: 'push', title: 'Drift', text: 'There’s no friction out here. One burn and your tug drifts until something stops it. Drift up to the rock.', nudge: 'That way is open space. The rock is above you.' },
      { d: 1, kind: 'push', title: 'Knock', text: 'Hit a piece and you stop dead, while the piece drifts on until the fence stops it. Knock the piece to the far side.', nudge: 'The piece is to your right, in this row.' },
      { d: 0, kind: 'push', title: 'Line up', text: 'Now get above the second piece. Drift to the top edge first.', nudge: 'Head for the top edge.' },
      { d: 1, kind: 'push', title: 'Line up', text: 'Drift along the top. The rock in the corner will stop you right above the second piece.', nudge: 'Drift along the top edge toward the rock.' },
      { d: 2, kind: 'pull', title: 'Pull and weld', text: 'Switch the tractor to PULL (E, or the PUSH button), then aim down. The piece drifts up to you, and when two pieces touch with their coastlines lined up, the Loom welds them.', nudge: 'A push would just send you down. Switch to PULL first (E).' },
    ],
  };
  W.puzzles.training.id = 'training'; W.puzzles.training.level = 1; W.puzzles.training.order = -1;
  // Fill in the level number and order on each puzzle.
  W.levels.forEach(L => {
    L.puzzles.concat([L.bonus]).forEach((id, i) => { const p = W.puzzles[id]; p.id = id; p.level = L.id; p.order = i; });
  });
  W.order = W.levels.flatMap(L => L.puzzles.concat([L.bonus]));
  return W;
});
