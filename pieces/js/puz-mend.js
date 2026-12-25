/* PIECES OF HOME — puzzle data. Merged into SG.World.puzzles by puzzles.js.
 * MEND (rules in mend.js). grid: the board; region: the finished island,
 * same letters. map: the region id in earthmap.js that paints the pieces.
 * lanes, shift: moving rows (see mend.js). idea: [name, rule] for the goal panel. goal: an optional
 * extra goal (kinds in M.BONUS). introBy: the intro when that crew member gives it (campaign choice).
 * hints: ideas in words; after those, H shows the solver's next move. */
(function (root, factory) {
  const D = factory();
  if (typeof module === 'object' && module.exports) module.exports = D;
  else { root.SG = root.SG || {}; (root.SG.PuzzleData = root.SG.PuzzleData || {}).mend = D; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PI = Math.PI;
  return {
    /* VENT. Your tug can ride it first, then you send a piece over it. */
    iceland: {
      name: 'Iceland', type: 'mend', kind: 'Spatial', map: 'iceland', at: { x: -150, z: 250 },
      brief: 'Iceland is in two pieces, and there’s a geyser on the board. Anything that slides over it gets blown the way it points.',
      intro: ["reyes", "Iceland, in two pieces, and look: a geyser came along with it! The word geyser even comes from Iceland. Anything that slides over the vent gets blown the way it points. See if you can use that."], aim: 'Send one piece over the geyser and up beside the other',
      introBy: { kessa: 'Iceland is in two pieces, and a geyser is still blowing between them. Anything that slides over the vent gets blown the way it points. Use it.' },
      grid: ['....B.', '..S...', '......', '.A.^..'], region: ['AB'],
      idea: ['Geyser', 'Anything that slides over it is blown the way it points. Your tug too.'],
      goal: { kind: 'ride', text: 'Ride the geyser in your own tug' },
      note: 'newton',
      hints: ['The left piece is in the same row as the geyser. Send it to the right and the geyser does the rest.', 'You can push it from the left, or pull it from the right.'],
    },
    /* STONES. The stone catches the piece you knock, then takes the hit and slides away. */
    srilanka: {
      name: 'Sri Lanka', type: 'mend', kind: 'Logic', map: 'srilanka', at: { x: -60, z: 260 },
      brief: 'A stepping stone is floating here too. It slides when it’s hit, but it can stop a piece in just the right place.',
      intro: ["reyes", "Sri Lanka. A chain of sandbanks and low islands almost joins it to India, like stepping stones. One of those stones is floating here. It slides when you hit it, but it can also stop a piece in just the right place."], aim: 'Use the stepping stone to stop a piece in the right place',
      introBy: { tomas: 'Go gently with Sri Lanka, please. See that loose stepping stone? If a piece slides into it, the piece stops and the stone takes the knock. That could be handy.' },
      grid: ['.....', '.....', '..S..', '.....', '.oAB.'], region: ['A', 'B'],
      idea: ['Stepping stone', 'It slides when hit, like a piece, but never welds. A piece that hits it stops.'],
      goal: { kind: 'noundo', text: 'Finish with no undo, reset or hint' },
      note: 'momentum',
      hints: ['The top half has to end up above the bottom half. You’re already in line to pull it up.', 'Now knock the bottom half to the left. The stone will stop it right underneath.'],
    },
    madagascar: {
      name: 'Madagascar', type: 'mend', kind: 'Spatial', map: 'madagascar', at: { x: 40, z: 255 },
      brief: 'Three pieces, and a crew tool to help. Your tug alone can’t do this one.',
      intro: ["pip", "Madagascar! It broke away from Africa more than a hundred and fifty million years ago. Once two pieces weld, they slide together as one big piece. Use that!"], aim: 'Weld all three pieces of Madagascar',
      /* The campaign's shared puzzle (choice c1). Stock thrusters can't solve it. Iceland's brake
       * and Sri Lanka's brace each open a different route (tools/verify.js checks both):
       *   brake  →brake ↑ → ↓ ↓          park above the cape, then knock everything down
       *   brace  brace A, → ↓ → ↓ ← ↑    hold the cape; ram the welded pair up into it
       * Kept gentle on purpose: it's only the third puzzle, and the first with a tool. */
      grid: ['#..#...', 'S.A....', '#......', '.BB....', '.......', '.C...#.', '.#.....'], region: ['.A', 'BB', 'C.'],
      braceTarget: 'A', shared: 'c1',
      /* Pulling would solve this board with no crew tool, so the storm jams it here. */
      noPull: 'Storm static: PULL doesn’t work here. Push only, plus your new crew tool.',
      note: 'pangaea', goal: { kind: 'noundo', text: 'Finish with no undo, reset or hint' },
      idea: { brake: ['Brake', 'Press B, then an arrow: your tug stops after one square. The button shows how many you have.'], brace: ['Brace', 'Press C: the Plough holds the top piece still. Whatever hits it stops dead.'] },
      hints: ['Welded pieces slide as one. Find a way to build the island against something that can’t move.'],
      byTool: {
        brake: {
          intro: ['kessa', 'Madagascar. I’ve added a brake to your tug. Press B, then an arrow, and you stop after exactly one square. Use it to park somewhere no wall would stop you.'],
          brief: 'New tool: the brake. Press B, then an arrow, to stop after one square.',
          aim: 'Weld Madagascar. Use the brake to park where nothing would stop you',
          hints: ['The bottom piece sits on a rock, so it can’t be knocked down any further. Knock the others down onto it.', 'You need to be right above the top piece. Brake one square to the right, drift up, then drift right: the rock on the top edge stops you there.'],
        },
        brace: {
          intro: ['tomas', 'Madagascar. Our tug, the Plough, is flying with you. Press C and she holds the top piece still. Anything you knock into it stops dead against it. So hold it first, then start knocking.'],
          brief: 'New tool: the brace. Press C and the Plough holds the top piece still.',
          aim: 'Weld Madagascar. Brace the top piece (C), then knock the rest into it',
          hints: ['Brace the top piece first (C). Unbraced, anything you knock into it just sends it flying.', 'Weld the two bottom pieces against the bottom fence first, then ram that pair straight up into the braced piece.'],
        },
      },
    },
    /* TIDE. In on one beat, out on the next: it carries the top piece over, then brings the pair home. */
    britain: {
      name: 'Great Britain', type: 'mend', kind: 'Logic', map: 'britain', at: { x: 140, z: 250 },
      brief: 'Three pieces, stacked top to bottom. Every second move the tide shifts everything in the blue row one square: in, then out.',
      intro: ["reyes", "Great Britain, from Scotland down to England. It has some of the biggest tides in the world, and it’s the Moon that pulls them. One is running through this board. Every second move it shifts the whole blue row one square. First in, then out. Let it help you."], aim: 'Weld Great Britain. Let the tide move pieces for you',
      grid: ['..S...', '......', '......', 'A.....', '...B..', '..#.C.'], region: ['A', 'B', 'C'],
      shift: { kind: 'tide', row: 3, dirs: [1, 3], every: 2 },
      idea: ['Tide', 'Everything in the blue row moves one square on every second move: in, then out.'],
      goal: { kind: 'shiftWeld', text: 'Let the tide make the last weld' },
      note: 'doggerland',
      hints: ['The tide is about to carry the top piece one square to the right. Pull the middle piece underneath it.', 'Push the welded pair right. It stops one square too far, and then the tide goes out.'],
    },
    /* CURRENT. Knock pieces up in the right order and the current docks them. */
    cuba: {
      name: 'Cuba', type: 'mend', kind: 'Spatial', map: 'cuba', at: { x: -110, z: 265 },
      brief: 'A warm current runs along the top row. Anything that stops in it is carried to the right. Send the pieces up in the right order.',
      intro: ["oduya", "Cuba, in four pieces. The warm current that feeds the Gulf Stream runs right past its north coast. Knock a piece up into it, and it will carry that piece along for you. Just mind the order you send them in."], aim: 'Send the pieces up into the current, in the right order',
      grid: ['.......', '.B....C', 'AA.....', '.....DD', '.......', '...S...'], region: ['AABC', '..DD'],
      lanes: [{ row: 0, dir: 1 }],
      idea: ['Warm current', 'Anything that stops in the top row drifts right until something is in the way.'],
      goal: { kind: 'double', text: 'Finish with two welds in one move' },
      note: 'chicxulub',
      hints: ['Start on the right. Knock the long bottom piece up, twice: it sends the corner piece ahead of it.', 'Then go left and send the others up, the small one first. The current carries each of them home.'],
    },
    /* QUAKE, the boss: three stages, and the shaking row changes with every weld. */
    japan: {
      name: 'Japan', type: 'mend', kind: 'Logic', boss: true, map: 'japan', at: { x: 0, z: 270 },
      brief: 'Boss puzzle in three stages. Each weld wakes the ground: the glowing row jolts one square on every second move. The lamps count down to it.',
      intro: ["reyes", "Boss puzzle: Japan. Four of Earth's plates meet here, so expect the ground to move. It's quiet now, but every weld wakes it up. Watch the glowing row. The lamps show when it's about to jolt, and which way."], aim: 'Weld all four pieces of Japan, and time the quakes',
      grid: ['.AA....', '.......', 'BB.....', '.CC....', 'S......', '....#..', '#D.....'], region: ['..AA', '.BB.', 'CC..', 'D...'],
      shift: { kind: 'quake', stages: [null, { row: 5, dirs: [1], every: 2 }, { row: 0, dirs: [1], every: 2 }] },
      idea: ['Quake', 'It’s quiet for now. The first weld wakes the ground.'],
      stageText: ['Stage 1 of 3 · All quiet. The first weld will wake the ground.', 'Stage 2 of 3 · A low row is shaking. Keep going!', 'Stage 3 of 3 · The top row is shaking now. Use it!'],
      goal: { kind: 'rideShift', text: 'Ride a quake: be in the row when it jolts' },
      note: 'ringoffire',
      hints: ['Pull straight up first, then push straight up. That makes two pairs, and wakes the ground.', 'The top pair needs to be one square further right. The quake will do that. Get under the bottom pair and knock it up just as the row jolts.'],
    },
    /* SCAN. Fly through the ghost to get past it, then make it solid so it can stop the others. */
    hidden: {
      name: 'Tasmania', type: 'mend', kind: 'Logic', bonus: true, goal: { kind: 'double', text: 'Finish with two welds in one move' }, needs: { scanner: 2 }, map: 'hidden', at: { x: 110, z: 265 },
      brief: 'One piece of Tasmania is only an outline. You can fly straight through it, until you scan it (C) from its row or column and make it solid.',
      intro: ["reyes", "Tasmania! It gets left off maps so often that people make jokes about it. One of its pieces is only an outline, so you can fly right through it. Press C to scan along your row and column, and it turns solid. Pick your moment."], aim: 'Weld Tasmania. Scan (C) makes the outline solid',
      grid: ['.....B', '....#.', '....#.', '....A.', '....cS', '.....D'], region: ['AB', 'CD'],
      idea: ['Hidden piece', 'You fly through the outline. Scan (C) from its row or column to make it solid.'],
      note: 'layers',
      hints: ['Pull the far piece down first. Then fly left, straight through the outline, before you scan it.', 'With the outline solid it holds the others up. Go round the top and knock the right-hand side down.'],
    },
    /* ---- Level 4: the last two islands. Hawaii: a CURRENT that is really a moving plate. ---- */
    hawaii: {
      name: 'Hawaii', type: 'mend', kind: 'Spatial', map: 'hawaii', at: { x: -120, z: 260 },
      brief: 'The hot spot blows things to the right. The bottom row is a moving plate: anything that stops on it is carried left.',
      intro: ["reyes", "Hawaii. These islands were built one at a time, by a hot spot deep under the ocean floor, while the plate above it kept sliding along. Look at the bottom row. That's the plate, and it carries off anything that stops on it. The hot spot is still blowing, too."], aim: 'Weld all four pieces of Hawaii. Use the hot spot, then the moving plate',
      grid: ['.......', '..>.D..', '....D..', '.ACB...', '..SB...', '.......'], region: ['AB..', '.BCD', '...D'],
      lanes: [{ row: 5, dir: 3 }],
      idea: ['Hot spot and moving plate', 'The hot spot blows things the way it points. Anything that stops in the bottom row is carried left.'],
      goal: { kind: 'noundo', text: 'Finish with no undo, reset or hint' },
      note: 'hotspot',
      hints: ['Push straight up, twice. The small piece goes over the hot spot, and gets blown across to the tall one.', 'Now go round the top, and knock that pair down onto the moving plate. It will carry them into place.'],
    },
    /* New Zealand: a VENT and two QUAKES. The last island. */
    newzealand: {
      name: 'New Zealand', type: 'mend', kind: 'Logic', map: 'newzealand', at: { x: 80, z: 262 },
      brief: 'Four pieces, one geyser, and ground that shakes after each weld. The lamps count down to each jolt.',
      intro: ["reyes", "New Zealand: the last islands on the list. Two plates grind past each other right underneath, so there are quakes here, and geysers too. Everything you've learned is on this one board, Wren. Take your time."], aim: 'Weld New Zealand. Use the geyser, and time the quakes',
      grid: ['..A....', '.D.....', '.BB^...', '...C...', 'S..C...', '.......', '.......'], region: ['.A.', '.BB', '.C.', 'DC.'],
      shift: { kind: 'quake', stages: [null, { row: 3, dirs: [1], every: 2 }, { row: 4, dirs: [1], every: 2 }] },
      idea: ['Geyser and quakes', 'The geyser blows things the way it points. After each weld, a glowing row jolts on every second move.'],
      stageText: ['Stage 1 of 3 · All quiet. The first weld will wake the ground.', 'Stage 2 of 3 · A row is shaking. Watch the lamps.', 'Stage 3 of 3 · One more weld, and every island is home.'],
      goal: { kind: 'rideShift', text: 'Ride a quake: be in the row when it jolts' },
      note: 'alpine',
      hints: ['You’re in line with the tall piece on your right. PULL it toward you.', 'Fly right, into that pair, and the geyser lifts it up to the top piece. Last of all, get underneath the small piece and pull it down.'],
    },
    // Flight school: a short, scripted Mend board before Level 1 (not one of the 30 pieces).
    // The computer plays it first (`watch` before each move, `after` once it lands), then the
    // player repeats the same four moves (`text`). PUSH and PULL are both needed:
    // Left (push), Down, Left, then PULL Up. It's the only four-move answer, and it can't be done without PULL.
    training: {
      name: 'Flight School', type: 'mend', kind: 'Training', map: 'training', at: { x: -150, z: 250 }, training: true,
      brief: 'Watch four moves, then do them yourself: push, drift, line up and pull.', aim: 'Weld Cyprus back together',
      grid: ['...A.S', '......', '......', '.B....', '......'], region: ['AB'],
      hints: [],
      coach: [
        { d: 3, kind: 'push', title: 'Push',
          watch: 'Your tractor has two modes, PUSH and PULL. It starts on PUSH. Watch: I’ll fly left into this piece.',
          after: 'I stopped, and the piece slid away from me until it hit the fence. That’s a push.',
          text: 'Push the top piece away: fly left, into it.', nudge: 'The piece is to your left.' },
        { d: 2, kind: 'push', title: 'Drift',
          watch: 'Nothing is in the way below me. So if I go down, I’ll slide the whole way.',
          after: 'There’s no friction in space. You keep going until something stops you.',
          text: 'Now slide down to the bottom fence.', nudge: 'Go down, to the bottom fence.' },
        { d: 3, kind: 'push', title: 'Line up',
          watch: 'I want to bring that top piece down here. First I need to be in the same column.',
          after: 'Now the piece is straight above me. If I pushed, it would only go further away.',
          text: 'Get into the same column as the top piece.', nudge: 'The column you want is on the far left.' },
        { d: 0, kind: 'pull', title: 'Pull',
          watch: 'So I switch to PULL with E, and aim up at the piece. My tug stays still and the piece comes to me.',
          after: 'It slid toward me and stopped beside the other piece. Their coastlines line up, so they weld together. Done!',
          text: 'Switch to PULL, then aim up at the piece. It will come to you.', on: 'PULL is on: the tractor glows amber. Now aim up, at the piece.',
          nudge: 'Aim up: the piece is straight above you.', needPull: 'Right direction, but that’s a push. Switch to PULL first (E).' },
      ],
    },
  };
});
