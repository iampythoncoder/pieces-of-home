/* PIECES OF HOME — story, characters, skills, science notes and dialogue. Data only.
 *
 * Dialogue: each scene is a list of lines.
 *   who      speaker id (C.people)     text     what they say
 *   id       label for `go`            go       jump to a label
 *   set      flags to set              end      stop the scene here
 *   win      (talk puzzles) solving this line wins the puzzle
 *   choices  [{ t, go, req: {comms: 2}, needs: ['flag'], xp, set, mistake }]
 *            req   = skill needed: shown greyed out until you have it
 *            needs = evidence flags: hidden until you've found it
 *            mistake = a wrong answer (costs a star in talk puzzles) */
(function (root, factory) {
  const C = factory();
  if (typeof module === 'object' && module.exports) module.exports = C;
  else { root.SG = root.SG || {}; root.SG.Content = C; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const C = {};
  C.gameSpeed = 1;

  C.people = {
    wren: { name: 'Wren', role: 'You · tug pilot', color: '#5ef0ff', skin: '#9a6a4a', hair: '#1d1410', style: 'short' },
    oduya: { name: 'Captain Oduya', role: 'Commander of the Ark', color: '#ffd166', skin: '#5e3a26', hair: '#d9d4cc', style: 'bun' },
    reyes: { name: 'Dr Reyes', role: 'Geologist', color: '#7dffb2', skin: '#c58b5e', hair: '#2a1a12', style: 'long' },
    pip: { name: 'Pip', role: 'Age 11 · evacuee', color: '#ff9a5a', skin: '#e2b48c', hair: '#ff6b5a', style: 'spiky' },
    kessa: { name: 'Kessa Ilunga', role: 'Chief Engineer', color: '#ffb35e', skin: '#5a3624', hair: '#14100e', style: 'bun' },
    sol: { name: 'Sol Amari', role: 'Navigator', color: '#9fd3ff', skin: '#c99a72', hair: '#2a2430', style: 'short' },
    tomas: { name: 'Elder Tomas', role: 'Agriculture · farm co-op', color: '#c8e36b', skin: '#a8714e', hair: '#e9e4da', style: 'cap' },
    bram: { name: 'Bram', role: 'Lunar ice miners', color: '#9fd3ff', skin: '#f0c9a6', hair: '#7a5a3a', style: 'helmet' },
    marlo: { name: 'Marlo Vance', role: 'Captain · Magpie Salvage', color: '#ff6b9a', skin: '#e2b48c', hair: '#151520', style: 'bob' },
    rook: { name: 'Rook', role: 'Magpie pilot', color: '#b0a4ff', skin: '#6b4430', hair: '#151520', style: 'short' },
    tamsin: { name: 'Tamsin', role: 'Magpie engineer', color: '#ffa34d', skin: '#f0c9a6', hair: '#d0703a', style: 'cap' },
    juno: { name: 'Juno', role: 'Magpie cook', color: '#f2c48d', skin: '#8d5a3b', hair: '#3a2440', style: 'bun' },
    ark: { name: 'Ark Control', role: 'Radio', color: '#f2c48d', skin: '#d8a27a', hair: '#2a1a12', style: 'headset' },
  };

  /* ---------- skills ---------- */
  C.stats = {
    thrusters: { name: 'Thrusters', icon: '▲', color: '#ff9a5a',
      ranks: ['Stock thrusters.', 'More thrust, 25% more fuel, sharper turns. Opens the Twin Suns mirror field.', 'Racing thrusters: 50% more fuel and the tightest turns.'] },
    tractor: { name: 'Tractor', icon: '◆', color: '#5ef0ff',
      ranks: ['Basic clamp.', 'Stronger clamp and tow. You can PULL chunks in every sliding puzzle, and fix a salvage ship.', 'Heavy tractor: clamp and tow even the heaviest core shards.'] },
    scanner: { name: 'Scanner', icon: '◎', color: '#7dffb2',
      ranks: ['Short prediction line.', 'Longer prediction line, extra scan clues, and you can spot hidden shards. Prove what a rock is in conversations.', 'Full prediction: you see a launched piece’s whole path.'] },
    comms: { name: 'Comms', icon: '✦', color: '#ffd166',
      ranks: ['Basic radio.', 'Talk people round: new choices in conversations.', 'Trusted voice: +15 XP for every puzzle you finish.'] },
  };
  C.statOrder = ['thrusters', 'tractor', 'scanner', 'comms'];
  C.backgrounds = [
    { id: 'racer', name: 'Racer', stat: 'thrusters', text: 'You raced skiffs around the Ark rings for fun. Fast hands.' },
    { id: 'docker', name: 'Dock worker', stat: 'tractor', text: 'You caught cargo crates on the Ark docks all day.' },
    { id: 'geologist', name: 'Geology student', stat: 'scanner', text: 'You studied rocks. Now rocks are all that’s left of home.' },
    { id: 'radio', name: 'Radio host', stat: 'comms', text: 'You ran the Ark’s kids’ radio show. Everyone knows your voice.' },
  ];
  C.levels = [0, 120, 300, 520, 780, 1080, 1420, 1800];   // XP for pilot levels 1..8
  C.xp = { stars: [0, 40, 55, 70], quiz: 10, comms3: 15 };
  /* A ready-made pilot for judges who jump straight to a level. */
  C.preset = [
    { thrusters: 1, tractor: 1, scanner: 1, comms: 1 },
    { thrusters: 2, tractor: 1, scanner: 2, comms: 2 },
    { thrusters: 2, tractor: 2, scanner: 3, comms: 2 },
  ];
  C.presetXP = [0, 470, 940];

  /* ---------- tips (shown once, in context) ---------- */
  C.tips = {
    flight: 'W or ↑ fires your engine. A and D turn. S fires the small retro thrusters. Nothing slows you down in space.',
    clamp: 'Get close to a piece and move at about its speed, then press E to clamp on. Press E again to let go.',
    slide: 'Arrow keys or WASD: your tug slides until something stops it. Z undoes a move, R starts over.',
    mend: 'Arrow keys or WASD: your tug slides until something stops it, and knocks whatever it hits. Pieces weld when they touch in their real places. Z undoes, R starts over, H gives a hint.',
    pull: 'This tractor can pull. Press E (or PULL) to switch, then pick a direction: the first chunk in line slides toward you.',
    relay: 'Click a link to turn it. Lit links carry the signal. (Keyboard: arrows to move, Space to turn.)',
    mirror: 'Click a mirror to flip it. (Keyboard: arrows to move, Space to flip.)',
    fit: 'Click a piece to pick it up. Q and E (or right-click) turn it. Click the map to place it, and click a placed piece to lift it again.',
    beacon: 'Click the round pads to place up to two gravity beacons. The line previews the path. Press Launch when you’re ready.',
    scan: 'Fly next to a rock and press E to scan it. Once you’ve decided, press E again beside it to clamp it.',
    talk: 'Choose with the mouse or keys 1–4. Greyed-out choices need a higher skill.',
  };

  /* ---------- field notes: the real science, one per puzzle ---------- */
  C.notes = {
    newton: { title: 'No brakes in space', text: 'Newton’s first law: a moving thing keeps moving unless a force changes that. Space has no air or road to slow you, so spacecraft turn round and fire their engines to stop.',
      q: { ask: 'You’re drifting toward a piece too fast. What slows you down?', opts: ['Letting go of the throttle', 'Thrust pushing the other way', 'Friction with space'], a: 1, why: 'Nothing in space slows you on its own. Only a force pushing the other way does.' } },
    momentum: { title: 'Passing momentum on', text: 'When a moving object hits an equal one head-on, it can stop dead and hand all its momentum to the other. That’s why Newton’s cradle works, and why your tug stops while the chunk slides on.',
      q: { ask: 'A moving chunk hits a resting chunk of the same mass head-on. What can happen?', opts: ['Both stop', 'The first stops and the second moves on', 'Both bounce backward'], a: 1, why: 'Momentum is conserved: it passes from one to the other.' } },
    pangaea: { title: 'The world was a jigsaw once', text: 'In 1912 Alfred Wegener noticed that Africa and South America fit together like puzzle pieces, and the same fossils turn up on both coasts. About 200 million years ago all the continents were joined in one supercontinent: Pangaea.',
      q: { ask: 'Why do Africa and South America’s coastlines fit together?', opts: ['Pure coincidence', 'They were once joined, then drifted apart', 'An asteroid split them'], a: 1, why: 'Continental drift: the plates under them slowly pulled apart, opening the Atlantic.' } },
    meteorite: { title: 'Real or rock?', text: 'Meteorites are usually iron-nickel metal or stony chondrites full of tiny round grains, and falling through air melts a dark glassy “fusion crust” onto them. Earth’s crust is lighter rock like granite and basalt, and only Earth has fossils.',
      q: { ask: 'Which clue points to a meteorite?', opts: ['Seashell fossils', 'Iron-nickel metal with a melted skin', 'Light grey granite'], a: 1, why: 'Iron-nickel and a fusion crust are classic meteorite signs.' } },
    doggerland: { title: 'When Britain wasn’t an island', text: 'Until about 8,000 years ago, Britain was joined to the rest of Europe by a low, green land that scientists call Doggerland. People hunted and fished there. As the ice age ended, melting ice raised the sea, and Doggerland slowly drowned under what is now the North Sea. Fishing boats still drag up its stone tools and mammoth bones.',
      q: { ask: 'Why is Britain an island today?', opts: ['Rising seas after the ice age flooded the land joining it to Europe', 'An earthquake split it off', 'It was always an island'], a: 0, why: 'Melting ice sheets raised the sea by over 100 metres and drowned Doggerland.' } },
    chicxulub: { title: 'The crater next to Cuba', text: 'Sixty-six million years ago an asteroid about 10 km wide hit the sea just west of Cuba, off Mexico’s Yucatán coast. It left the Chicxulub crater, about 180 km across, and its dust darkened the sky for years. About three out of four kinds of living things died out, including every dinosaur that couldn’t fly. Birds are the dinosaurs that made it.',
      q: { ask: 'What wiped out the dinosaurs that couldn’t fly?', opts: ['An asteroid impact near Mexico, 66 million years ago', 'An ice age', 'Volcanoes on the Moon'], a: 0, why: 'The Chicxulub impact changed the climate so fast that about three-quarters of species died out.' } },
    ringoffire: { title: 'The Ring of Fire', text: 'Japan sits where four tectonic plates meet. All around the Pacific Ocean, plates grind together and dive under each other in a 40,000 km horseshoe called the Ring of Fire. About three-quarters of the world’s volcanoes and most of its big earthquakes are along it. Japan alone has over 100 active volcanoes, and Mount Fuji is one of them.',
      q: { ask: 'Why does Japan have so many earthquakes?', opts: ['It sits where several tectonic plates meet', 'Its mountains are too heavy', 'The Moon pulls on it'], a: 0, why: 'Plates grinding past and sliding under each other at Japan release huge amounts of energy.' } },
    dsn: { title: 'Always in touch', text: 'NASA’s Deep Space Network has giant dishes in California, Spain and Australia, about a third of the way round the world from each other. As Earth spins, at least one can always see a spacecraft.',
      q: { ask: 'Why are the Deep Space Network’s dishes spread around the world?', opts: ['So one always faces the spacecraft as Earth turns', 'To share the cost', 'Because of the weather'], a: 0, why: 'Earth’s rotation would hide a spacecraft from any single dish for half of every day.' } },
    dart: { title: 'Nudging an asteroid', text: 'In 2022 NASA’s DART spacecraft crashed into the small asteroid Dimorphos on purpose. It shortened Dimorphos’s orbit by 32 minutes: the first time people ever changed how a natural object moves through space.',
      q: { ask: 'What did NASA’s DART mission do in 2022?', opts: ['Landed on Mars', 'Changed an asteroid’s orbit by crashing into it', 'Brought back Moon rock'], a: 1, why: 'DART proved we can nudge an asteroid, given enough warning.' } },
    layers: { title: 'Earth in layers', text: 'Earth has a thin rocky crust (5 to 70 km thick), a hot rocky mantle about 2,900 km deep, a liquid iron outer core and a solid inner core. If Earth were an apple, the crust would be thinner than the skin.',
      q: { ask: 'Which layer of Earth is the thinnest?', opts: ['The crust', 'The mantle', 'The core'], a: 0, why: 'The crust is only a few dozen kilometres thick, on a planet over 12,000 km across.' } },
    assist: { title: 'Around the back', text: 'When an oxygen tank failed on Apollo 13 in 1970, the crew couldn’t land. They swung around the far side of the Moon and let its gravity curve their path back toward Earth, using as little fuel as possible.',
      q: { ask: 'How did Apollo 13 get home?', opts: ['Its gravity swung them round the Moon and back', 'They landed to refuel', 'A rescue ship towed them'], a: 0, why: 'A “free return” path uses the Moon’s gravity to turn the spacecraft round.' } },
    gravity: { title: 'Every mass pulls', text: 'Everything with mass pulls on everything else. The pull grows fast as you get closer: twice as close means four times the pull. That’s the inverse-square law, and it’s exactly what your beacons use.',
      q: { ask: 'If you get twice as close to a moon, how much stronger is its pull?', opts: ['Twice as strong', 'Four times as strong', 'The same'], a: 1, why: 'Gravity follows the inverse-square law: 1 ÷ (½)² = 4.' } },
    reflection: { title: 'Mirrors on the Moon', text: 'Light bounces off a mirror at the same angle it hits. Apollo astronauts left mirrors on the Moon, and scientists still bounce lasers off them to measure the distance to within millimetres. The Moon drifts about 3.8 cm farther away every year.',
      q: { ask: 'What do scientists do with the mirrors Apollo left on the Moon?', opts: ['Bounce lasers off them to measure the Moon’s distance', 'Signal to aliens', 'Heat up the Moon'], a: 0, why: 'Timing the laser’s round trip gives the distance.' } },
    release: { title: 'Let go and it keeps going', text: 'The moment you let go of something in space, it keeps the speed and direction it had at that instant. Gravity then bends its path. Sling a piece round in a circle and the moment you release it decides where it goes.',
      q: { ask: 'You let go of a piece you were swinging round. Which way does it go?', opts: ['Straight toward the centre', 'In the direction it was moving at that instant', 'It stops'], a: 1, why: 'With nothing holding it, it moves off along its velocity: a tangent to the circle.' } },
    magnet: { title: 'Iron and magnets', text: 'Iron-nickel rock is magnetic, so a strong magnet can pull it. Deep inside Earth, swirling liquid iron in the outer core makes Earth’s own magnetic field, which shields us from the solar wind.',
      q: { ask: 'What makes Earth’s magnetic field?', opts: ['Moving liquid iron in the outer core', 'The Moon', 'The ozone layer'], a: 0, why: 'The flowing iron acts like a giant dynamo.' } },
    moonice: { title: 'Ice on the Moon', text: 'Some craters near the Moon’s poles never see sunlight and stay colder than −200 °C. In 2009 NASA’s LCROSS mission crashed into one and found water ice in the plume. Future Moon bases may drink it.',
      q: { ask: 'Why can water ice last in some Moon craters?', opts: ['They never see sunlight, so they stay extremely cold', 'It rains on the Moon', 'The Moon is wet everywhere'], a: 0, why: 'In permanent shadow, ice can survive for billions of years.' } },
    seafloor: { title: 'New ocean floor', text: 'Down the middle of the Atlantic runs a mountain range, the Mid-Atlantic Ridge. Magma rises there and makes new seafloor, pushing the plates apart about 2.5 cm a year. No ocean floor is older than about 200 million years.',
      q: { ask: 'Where does new ocean floor form?', opts: ['At mid-ocean ridges where magma rises', 'On beaches', 'At the poles'], a: 0, why: 'Seafloor spreading builds new crust at the ridges.' } },
    belt: { title: 'The belt is mostly empty', text: 'Films show the asteroid belt as a crowded rock storm, but real asteroids are usually hundreds of thousands of kilometres apart. Spacecraft cross it without dodging anything. Your lanes here are the impact’s fresh debris.',
      q: { ask: 'Do spacecraft have to dodge rocks in the real asteroid belt?', opts: ['No, the rocks are very far apart', 'Yes, all the time', 'They fly over it'], a: 0, why: 'All the belt’s asteroids together weigh less than our Moon, spread over a huge space.' } },
    treaty: { title: 'Who owns space?', text: 'The Outer Space Treaty of 1967, signed by over 100 countries, says no nation can claim the Moon or any other world. Space is “the province of all mankind.”',
      q: { ask: 'Under the 1967 Outer Space Treaty, can a country claim the Moon?', opts: ['No', 'Yes, if it lands first', 'Only after a vote'], a: 0, why: 'The treaty forbids claiming any world as national territory.' } },
    evidence: { title: 'Test the story', text: 'Scientists and detectives work the same way: they test every claim against the evidence. When two statements can’t both be true, at least one of them is wrong.',
      q: { ask: 'What’s the best way to test someone’s claim?', opts: ['Check it against the evidence', 'Believe the most confident person', 'Take a vote'], a: 0, why: 'Evidence decides, not confidence.' } },
    momentum2: { title: 'Heavy things are stubborn', text: 'Momentum is mass times velocity. Bump something four times heavier than you and you change its speed only a quarter as much as you change your own. Heavy things are hard to start, and hard to stop.',
      q: { ask: 'Your small tug bumps a shard four times heavier. Whose speed changes more?', opts: ['The tug’s', 'The shard’s', 'Both the same'], a: 0, why: 'Same push on both, but the lighter one changes speed more.' } },
    flare: { title: 'Solar storms', text: 'Solar flares fling out radiation and fast particles. On Earth, the atmosphere and magnetic field protect us. Astronauts on the space station move into its most shielded modules until a big storm passes.',
      q: { ask: 'What do astronauts on the space station do during a big solar storm?', opts: ['Shelter in the best-shielded part of the station', 'Go outside to watch', 'Nothing'], a: 0, why: 'Shielding and staying put keep their radiation dose low.' } },
    light: { title: 'The speed of light', text: 'Radio travels at the speed of light: 300,000 km every second. A call reaches the Moon in about 1.3 seconds, but Mars is between 3 and 22 minutes away, so rovers there have to drive themselves.',
      q: { ask: 'How long does a radio message take to reach Mars?', opts: ['Instantly', 'Between about 3 and 22 minutes', 'A week'], a: 1, why: 'It depends where Mars and Earth are in their orbits.' } },
    plates: { title: 'A cracked shell', text: 'Earth’s outer shell is already broken into about 15 big tectonic plates. They drift a few centimetres a year, about as fast as your fingernails grow, and where they meet we get earthquakes and volcanoes.',
      q: { ask: 'How fast do tectonic plates move?', opts: ['About as fast as fingernails grow', 'About a metre a day', 'They don’t move'], a: 0, why: 'A few centimetres a year adds up to whole oceans over millions of years.' } },
  };

  /* ---------- cutscenes: voiced, with a camera shot per line ----------
   * shot names are handled in main.js (earth, hammer, ark, impact, loom, tug, lv1, lv2, lv3). */
  C.cutscenes = {
    intro: [
      { who: 'oduya', shot: 'earth', text: 'This is Earth. Our home. Two years ago, our telescopes spotted something heading straight for it.' },
      { who: 'oduya', shot: 'hammer', text: 'An asteroid. We called it Hammer. We tried to nudge it off course, the way NASA’s DART mission did. It wasn’t enough.' },
      { who: 'oduya', shot: 'ark', text: 'So we built the Ark, a ring of space stations, and we evacuated. Every single person made it up here in time.' },
      { who: 'reyes', shot: 'impact', text: 'Then Hammer hit. Earth cracked into twenty-eight giant pieces.' },
      { who: 'reyes', shot: 'loom', text: 'But the core is still warm. That glowing net around it is the Loom. Bring a piece close, and the Loom pulls it home, like a jigsaw piece clicking into place.' },
      { who: 'pip', shot: 'tug', text: 'And that’s your tug, Wren! No weapons. Just a clamp, a tractor beam and a scanner.' },
      { who: 'oduya', shot: 'tug', text: 'Every piece out there is stuck in a puzzle. Solve each one and it flies home. Bring our planet back, Wren.' },
      { who: 'pip', shot: 'earth', text: 'Wait! Before you go: what did you do before all this?' },
    ],
    l1_start: [
      { who: 'oduya', shot: 'lv1', text: 'Level one: Low Orbit. The islands broke off first. Six of them are drifting close to Earth, and one more is hidden.' },
      { who: 'reyes', shot: 'lv1', text: 'Each island is broken into pieces. Knock them together until their coastlines match, and the Loom welds them back into one. I’ll explain the tricks as you go.' },
      { who: 'pip', shot: 'lv1', text: 'Stuck? Press H for a hint! And three stars means you did it perfectly.' },
    ],
    l1_end: [
      { who: 'pip', shot: 'earth', text: 'Look! Japan, Cuba, Iceland, they’re all back where they belong!' },
      { who: 'reyes', shot: 'earth', text: 'Low orbit is clear. But the impact threw other pieces all the way out to the Moon.' },
      { who: 'oduya', shot: 'lv2', text: 'Then that’s where you’re going next.' },
    ],
    l2_start: [
      { who: 'reyes', shot: 'lv2', text: 'Level two: the Moon. Out here, gravity, sunlight and magnets are your tools.' },
      { who: 'oduya', shot: 'lv2', text: 'And watch out for the lunar ice miners. They don’t take orders from the Ark.' },
    ],
    l2_end: [
      { who: 'bram', shot: 'lv2', text: 'Tug pilot! Your Earth is starting to look like a planet again.' },
      { who: 'reyes', shot: 'earth', text: 'The biggest pieces flew farthest: all the way out to the asteroid belt.' },
      { who: 'oduya', shot: 'lv3', text: 'And a salvage crew is already out there, tagging them.' },
    ],
    l3_start: [
      { who: 'oduya', shot: 'lv3', text: 'Level three: the asteroid belt. Falling rock, solar flares, and the biggest pieces of all.' },
      { who: 'marlo', shot: 'lv3', text: 'This is Magpie Salvage. Anything with our tag on it is ours, tug pilot. Keep your distance.' },
      { who: 'reyes', shot: 'lv3', text: 'Ignore her, Wren. For now.' },
    ],
    l3_end: [
      { who: 'reyes', shot: 'earth', text: 'Twenty-four pieces home. Earth’s shell is almost whole.' },
      { who: 'reyes', shot: 'loom', text: 'But the core has gone quiet. Without it, Earth has no magnetic field, and the Sun will blow the new air away.' },
      { who: 'oduya', shot: 'earth', text: 'So the last job is the hardest one. We restart the heart of the world.' },
      { who: 'pip', shot: 'earth', text: 'You can do it, Wren. I know you can.' },
    ],
  };

  /* ---------- story scenes and conversation puzzles ---------- */
  C.dialogues = {
    /* ===== THE COUNCIL (logic + social) ===== */
    council: [
      { who: 'oduya', text: 'Thanks for coming, Wren. The Loom can take one new region at a time, and this council can’t agree which.' },
      { who: 'tomas', text: 'People are hungry. It has to be farmland.' },
      { who: 'pip', text: 'Somewhere with a river! You can’t swim in a field.' },
      { who: 'reyes', text: 'And I keep telling everyone: physics decides this, not votes.' },
      { id: 'menu', who: 'oduya', text: 'Four candidates: the Nile plate, the Andes plate, the Sahara plate and the Pacific seafloor. What do you want to do?',
        choices: [
          { t: 'Before anyone argues: tell me the one thing each of you needs.', req: { comms: 2 }, xp: 20, go: 'all' },
          { t: 'Ask Elder Tomas what he needs.', go: 'tomas' },
          { t: 'Ask Dr Reyes what the Loom needs.', go: 'reyes' },
          { t: 'Ask Pip what the kids want.', go: 'pip' },
          { t: 'Propose a region…', go: 'propose' },
        ] },
      { id: 'all', who: 'tomas', text: 'Food. Somewhere we can grow crops. Not desert, not ocean.' },
      { who: 'reyes', text: 'The Loom can only hold a plate that touches pieces already in place. The Andes don’t touch anything we’ve restored, yet.' },
      { who: 'pip', text: 'A river. A real one, with fresh water.', go: 'menu' },
      { id: 'tomas', who: 'tomas', text: 'Food, Wren. We can’t farm sand, and we can’t farm salt water. So not the Sahara, and not the Pacific.', go: 'menu' },
      { id: 'reyes', who: 'reyes', text: 'The Loom can only hold a plate that touches pieces already in place. The Nile, Sahara and Pacific plates all touch what you’ve restored. The Andes don’t, not yet.', go: 'menu' },
      { id: 'pip', who: 'pip', text: 'A river! The Nile and the Andes both have big rivers. The Pacific is just salt water, and the Sahara’s all sand.', go: 'menu' },
      { id: 'propose', who: 'oduya', text: 'Which region do you propose?',
        choices: [
          { t: 'The Nile plate.', go: 'nile' },
          { t: 'The Andes plate.', go: 'andes', mistake: true },
          { t: 'The Sahara plate.', go: 'sahara', mistake: true },
          { t: 'The Pacific seafloor.', go: 'pacific', mistake: true },
          { t: 'Not yet. Let me ask around.', go: 'menu' },
        ] },
      { id: 'andes', who: 'reyes', text: 'The Andes? The Loom can’t hold it there. It wouldn’t touch anything we’ve restored, and it would drift right off.', go: 'menu' },
      { id: 'sahara', who: 'tomas', text: 'The Sahara is beautiful, but nothing grows in it. People need food first.', go: 'menu' },
      { id: 'pacific', who: 'pip', text: 'The ocean? You can’t drink salt water. And you can’t farm it, Tomas says.', go: 'menu' },
      { id: 'nile', who: 'tomas', text: 'The Nile. Rich soil along the river. Yes. We can farm that.' },
      { who: 'pip', text: 'A river! YES!' },
      { who: 'reyes', text: 'And it touches the pieces we have, so the Loom can hold it. Good thinking, Wren.' },
      { who: 'oduya', text: 'Then it’s agreed. Send the drones.', win: true },
    ],

    /* ===== MOON MINERS (social, three routes) ===== */
    miners: [
      { who: 'bram', text: 'So the Ark sent a tug. That rock in my hangar? Hauled it in myself. Fair salvage.' },
      { id: 'menu', who: 'bram', text: 'You want it back, you’ll have to give me a reason.',
        choices: [
          { t: 'When Earth has oceans again, the Ark will send the first clean water to your crews.', req: { comms: 2 }, xp: 30, go: 'deal' },
          { t: 'Scan it with me. It’s full of seashell fossils: Earth crust. Moon rock is what you sell, not this.', req: { scanner: 2 }, xp: 30, go: 'scan' },
          { t: '“Test me. Ask me anything about the Moon.”', go: 'q1' },
          { t: 'That’s stolen. Hand it over.', mistake: true, go: 'rude' },
        ] },
      { id: 'rude', who: 'bram', text: 'Stolen? It was floating in MY sky. Try again, tug pilot.', go: 'menu' },
      { id: 'deal', who: 'bram', text: '...Clean water first, for my crews. Fine. You’ve got yourself a deal.', go: 'give' },
      { id: 'scan', who: 'bram', text: 'Fossils? Huh. Seashells don’t sell up here. Take it.', go: 'give' },
      { id: 'q1', who: 'bram', text: 'Ha! All right. Question one. My crews mine water ice. Where on the Moon do we find it?',
        choices: [
          { t: 'On the sunny side, where it’s warm.', mistake: true, go: 'q1no' },
          { t: 'In deep craters near the poles that never see sunlight.', go: 'q2' },
          { t: 'Nowhere. The Moon is bone dry.', mistake: true, go: 'q1no' },
        ] },
      { id: 'q1no', who: 'bram', text: 'Wrong. Sunlight would boil it straight off into space. Think colder.', go: 'q1' },
      { id: 'q2', who: 'bram', text: 'Right. Question two. I radio my sister on the Ark, back near Earth. How long until she hears me?',
        choices: [
          { t: 'About 1.3 seconds.', go: 'q3' },
          { t: 'About 8 minutes.', mistake: true, go: 'q2no' },
          { t: 'Instantly.', mistake: true, go: 'q2no' },
        ] },
      { id: 'q2no', who: 'bram', text: 'Nope. Radio is light, and light from the Moon takes a bit over a second to reach Earth. Eight minutes is sunlight.', go: 'q2' },
      { id: 'q3', who: 'bram', text: 'Last one. Why is the Moon covered in craters, but Earth isn’t?',
        choices: [
          { t: 'Earth’s wind, water and moving plates wear craters away.', go: 'pass' },
          { t: 'Earth was never hit by anything.', mistake: true, go: 'q3no' },
          { t: 'Earth’s craters are hidden underground.', mistake: true, go: 'q3no' },
        ] },
      { id: 'q3no', who: 'bram', text: 'Ha! Earth gets hit plenty. That’s why we’re all up here, isn’t it? What erases the scars?', go: 'q3' },
      { id: 'pass', who: 'bram', text: 'Not bad. You know your Moon.', go: 'give' },
      { id: 'give', who: 'bram', text: 'Take your rock. And tell the Ark we want the first glass of Earth water.', win: true },
    ],

    /* ===== SALVAGE CLAIM (social, three routes) ===== */
    salvage: [
      { who: 'marlo', text: 'Marlo Vance, Magpie Salvage. That big shard is ours. We tagged it first. Salvage law.' },
      { who: 'marlo', text: 'It’s worth a fortune in iron. So unless you’ve got something better, push off.' },
      { id: 'menu', who: 'marlo', text: 'Well?',
        choices: [
          { t: 'Nobody can own a piece of a world. Not since the 1967 Outer Space Treaty.', req: { comms: 2 }, xp: 30, go: 'law' },
          { t: 'Your coolant line is leaking. I’ll tow your ship to the Ark docks for repairs, in exchange for the shard.', req: { tractor: 2 }, xp: 30, go: 'tow' },
          { t: 'Ask what she wants it for.', go: 'iron' },
          { t: 'Threaten to report her.', mistake: true, go: 'threat' },
        ] },
      { id: 'threat', who: 'marlo', text: 'Report me to who? Earth? Ha. Try again.', go: 'menu' },
      { id: 'law', who: 'marlo', text: '...You read the treaty. Fine. I’m a salvager, not a pirate. It’s yours.', go: 'done' },
      { id: 'tow', who: 'marlo', text: 'You noticed that? We’ve been limping for a week. ...Deal.', go: 'done' },
      { id: 'iron', who: 'marlo', text: 'Iron, kid. Iron sells. A shard that big must be packed with it.',
        choices: [
          { t: 'That shard is Earth’s crust: granite and basalt. There’s hardly any iron in it.', go: 'offer' },
          { t: 'Good point. Never mind.', go: 'menu' },
        ] },
      { id: 'offer', who: 'marlo', text: '...Then where am I supposed to find iron out here?',
        choices: [
          { t: 'The light grey asteroid with stripes of old seabed.', mistake: true, go: 'offerno' },
          { t: 'The dark, heavy asteroid with a melted, glassy skin. It’s magnetic.', go: 'offeryes' },
          { t: 'The icy one that sparkles.', mistake: true, go: 'offerno' },
        ] },
      { id: 'offerno', who: 'marlo', text: 'Scanned it. Rock and ice. You’re wasting my time.', go: 'offer' },
      { id: 'offeryes', who: 'marlo', text: 'Iron-nickel. Solid through. That’s a better haul than your crust any day.', go: 'done' },
      { id: 'done', who: 'marlo', text: 'Take your shard. And Wren? Keep an eye on your beacons out here.', win: true },
    ],

    /* ===== WHO CUT THE BEACON? (logic: find the contradiction) ===== */
    beacon: [
      { who: 'ark', text: 'Wren, the guide beacon at the belt relay just went dark. Eleven drones are drifting blind. Someone switched it off by hand.' },
      { who: 'marlo', text: 'My crew? Never. ...Fine. Ask them yourself. Rook, Tamsin, Juno: answer the pilot.' },
      { id: 'menu', who: 'marlo', text: 'Who do you want to talk to?',
        choices: [
          { t: 'Rook, the pilot.', go: 'rook' },
          { t: 'Tamsin, the engineer.', go: 'tamsin' },
          { t: 'Juno, the cook.', go: 'juno' },
          { t: 'Check the beacon log.', go: 'log' },
          { t: 'Check the engine room log.', go: 'elog' },
          { t: 'I know who did it.', needs: ['heardRook', 'heardTamsin', 'heardJuno'], go: 'accuse' },
        ] },
      { id: 'rook', who: 'rook', text: 'Me? I was asleep in my bunk all night. Ask Juno, we share a cabin.', set: { heardRook: true }, go: 'menu' },
      { id: 'tamsin', who: 'tamsin', text: 'I was in the engine room all night, fighting that coolant leak. Never left. Check the engine log if you don’t believe me.', set: { heardTamsin: true }, go: 'menu' },
      { id: 'juno', who: 'juno', text: 'I was in the galley all night, baking bread for the crew. Didn’t hear a thing. Though Rook was snoring like a drill again, kept me up for hours.', set: { heardJuno: true },
        choices: [
          { t: 'You sound worried, Juno. Is something wrong?', req: { comms: 2 }, xp: 25, go: 'confess' },
          { t: 'Thanks, Juno.', go: 'menu' },
        ] },
      { id: 'log', who: 'ark', text: 'Beacon log: switched off by hand at 02:40, from the hatch beside the galley.', go: 'menu' },
      { id: 'elog', who: 'ark', text: 'Engine room log: coolant pump restarted by hand at 02:31, 02:38 and 02:47. The engine room is at the far end of the ship from that hatch.', go: 'menu' },
      { id: 'accuse', who: 'marlo', text: 'Well? Who switched it off?',
        choices: [
          { t: 'Rook.', mistake: true, go: 'rookno' },
          { t: 'Tamsin.', mistake: true, go: 'tamno' },
          { t: 'Juno.', go: 'why' },
          { t: 'Not yet. I need to look again.', go: 'menu' },
        ] },
      { id: 'rookno', who: 'rook', text: 'I was ASLEEP! Even Juno says so.', go: 'menu' },
      { id: 'tamno', who: 'tamsin', text: 'Look at the engine log. I was restarting that pump at 02:38 and 02:47, at the other end of the ship.', go: 'menu' },
      { id: 'why', who: 'marlo', text: 'Juno? Why Juno?',
        choices: [
          { t: 'Juno says they were in the galley all night, but also that Rook’s snoring in their cabin kept them up. Both can’t be true.', go: 'confess' },
          { t: 'Cooks are always suspicious.', mistake: true, go: 'whyno' },
          { t: 'Juno looks nervous.', mistake: true, go: 'whyno' },
        ] },
      { id: 'whyno', who: 'marlo', text: 'That’s not evidence, that’s a guess. Give me a real reason.', go: 'why' },
      { id: 'confess', who: 'juno', text: '...Okay. Okay! It was me. I thought if the drones couldn’t find the shard, Marlo could keep it, and we’d all get paid.' },
      { who: 'juno', text: 'I’m sorry. I’ll switch it back on right now.' },
      { who: 'marlo', text: 'Juno... we talked about this. Wren: the beacon’s back, and you’ve got my respect.', win: true },
    ],
  };
  return C;
});
