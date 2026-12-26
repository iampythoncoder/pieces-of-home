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
  // Line icons, one stroke weight, drawn to sit beside the type.
  const svg = d => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const I = C.icons = {
    mend: svg('M4 5h6v4a2 2 0 1 0 4 0V5h6v14H4z'),
    flight: svg('M12 3l7 17-7-4-7 4z'),
    scan: svg('M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14M12 2v5M12 17v5M2 12h5M17 12h5'),
    beacon: svg('M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14'),
    slide: svg('M3 8h16M15 4l4 4-4 4M21 16H5M9 12l-4 4 4 4'),
    relay: svg('M3 18h6V6h6v12h6'),
    mirror: svg('M5 19L19 5M3 9h7M10 9V3M14 21v-6h7'),
    fit: svg('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM15 15h5v5h-5z'),
    gap: svg('M3 4l5 8-5 8M21 4l-5 8 5 8M12 7l3 8-3-2-3 2z'),
    smash: svg('M12 3v4M12 17v4M3 12h4M17 12h4M5.600 5.600l2.900 2.900M15.500 15.500l2.900 2.900M5.600 18.400l2.900-2.900M15.500 8.500l2.900-2.900M12 10.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3'),
    lights: svg('M4 17l6-9 5 5 5-8M4 17h.01M10 8h.01M15 13h.01M20 5h.01M3 21h18'),
    wind: svg('M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7a2 2 0 1 1-2 2'),
    dynamo: svg('M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5M12 5.500a6.500 6.500 0 1 0 6.500 6.500M12 2a10 10 0 1 1-10 10'),
    talk: svg('M4 5h16v11H11l-5 4v-4H4z'),
    lock: svg('M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3'),
    thrusters: svg('M12 3l5 9H7zM9 15v5M12 15v6M15 15v5'),
    tractor: svg('M5 4v8a7 7 0 0 0 14 0V4h-4v8a3 3 0 0 1-6 0V4zM5 8h4M15 8h4'),
    scanner: svg('M4 18a8 8 0 0 1 16 0M8 18a4 4 0 0 1 8 0M12 18V6')
  };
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
    thrusters: { name: 'Thrusters', icon: I.thrusters, color: '#ff9a5a',
      ranks: ['Stock thrusters.', 'More thrust and sharper turns. Adds a brake in mending puzzles, and opens the Twin Suns mirror field.', 'Racing thrusters: the most thrust and the tightest turns.'] },
    tractor: { name: 'Tractor', icon: I.tractor, color: '#5ef0ff',
      ranks: ['Basic clamp.', 'Stronger clamp and tow. Your PULL can move welded pieces too, and you can fix a salvage ship.', 'Heavy tractor: clamp and tow even the heaviest core shards.'] },
    scanner: { name: 'Scanner', icon: I.scanner, color: '#7dffb2',
      ranks: ['Short prediction line.', 'Longer prediction line, extra scan clues, and you can spot hidden shards. Prove what a rock is in conversations.', 'Full prediction: you see a launched piece’s whole path.'] },
    comms: { name: 'Comms', icon: I.talk, color: '#ffd166',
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
    { thrusters: 3, tractor: 3, scanner: 3, comms: 2 },
  ];
  C.presetXP = [0, 470, 940, 1420];

  /* ---------- tips (shown once, in context) ---------- */
  C.tips = {
    flight: 'W or ↑ fires your engine. A and D turn. S fires the small retro thrusters. Nothing slows you down in space.',
    clamp: 'Get close to a piece and move at about its speed, then press E to clamp on. Press E again to let go.',
    slide: 'New rules here: no welding. Knock every chunk into a glowing clamp. A chunk locks when it slides over an open clamp that fits it, and then it blocks the way like a wall. Z undoes, H gives a hint.',
    mend: 'Arrow keys or WASD: your tug slides until something stops it, and knocks whatever it hits. Pieces weld when they touch in their real places. Z undoes, R starts over, H gives a hint.',
    brake: 'Your thrusters have a brake. Press B, then an arrow (or Shift and an arrow), to stop after just one square. The button shows how many you have. You may not need them.',
    pull: 'Your tractor can also PULL. Press E (or the PUSH / PULL button), then pick a direction: the first piece in line slides toward you instead of away.',
    relay: 'The signal starts at the Ark dish on the left. Click a link to turn it, and join up a path to every dish. Lit links carry the signal. (Keyboard: arrows to move, Space to turn.)',
    mirror: 'Click a mirror to flip it. (Keyboard: arrows to move, Space to flip.)',
    fit: 'Click a piece to pick it up. Q and E (or right-click) turn it. Click the map to place it, and click a placed piece to lift it again.',
    beacon: 'Click the round pads to place gravity beacons. The line previews the path. Press Launch when you’re ready.',
    scan: 'Fly next to a rock and press E to scan it. Once you’ve decided, press E again beside it to clamp it.',
    talk: 'Talk to people, collect clues, then work out the answer. Use the mouse, or the arrow keys and Enter. H gives a hint.',
  };

  /* ---------- field notes: the real science, one per puzzle ---------- */
  C.notes = {
    mapsize: { title: 'Maps tell fibs', text: 'You can’t flatten a ball without stretching it. On many flat maps Greenland looks about as big as Africa. Really, Africa is about fourteen times bigger. A globe is the only map that gets every shape and size right.',
      q: { ask: 'On many flat maps Greenland looks as big as Africa. How much bigger is Africa really?', opts: ['About twice', 'About 5 times', 'About 14 times'], a: 2, why: 'Africa covers about 30 million square kilometres and Greenland about 2 million. Flat maps stretch land near the poles.' } },
    domino: { title: 'Small push, big bang', text: 'A falling domino can knock over one that’s one and a half times its size. A scientist once lined up thirteen like that. The first was smaller than a fingernail, and the last would come up past your knee. That’s a chain reaction: the first push only sets free energy that’s already stored.',
      q: { ask: 'Where does the energy in a line of falling dominoes mostly come from?', opts: ['Your finger', 'Standing each one up beforehand', 'The table'], a: 1, why: 'Lifting each domino upright stores energy in it. Your tap only starts the first one falling, and each sets free the next.' } },
    euler: { title: 'The seven bridges', text: 'In 1736 people in the city of Königsberg wondered if they could cross all seven of its bridges once each. Leonhard Euler proved they couldn’t: too many places had an odd number of bridges. His idea started graph theory, which now plans power grids, delivery routes and the internet.',
      q: { ask: 'You want to draw a shape without lifting your pen or repeating a line. How many corners can have an odd number of lines?', opts: ['Any number', 'None or two', 'Exactly one'], a: 1, why: 'Every time you pass through a corner you use two lines. Only the start and the end can have one left over.' } },
    dustwind: { title: 'The desert that feeds a forest', text: 'Every year the wind carries millions of tonnes of dust from the Sahara across the Atlantic. Some of it lands on the Amazon. It holds phosphorus, which plants need, and which heavy rain keeps washing out of the soil there.',
      q: { ask: 'What does Saharan dust bring to the Amazon rainforest?', opts: ['Water', 'Seeds', 'Phosphorus, a plant food'], a: 2, why: 'Rain washes phosphorus out of the Amazon’s soil. Dust from an old, dry lake bed in the Sahara helps replace it.' } },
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
    hotspot: { title: 'Islands on a conveyor belt', text: 'Hawaii sits over a hot spot: a place where hot rock rises from deep below. The hot spot hardly moves, but the Pacific plate slides over it a few centimetres a year. So it builds one volcano after another, in a long line.',
      q: { ask: 'Which Hawaiian islands are the oldest?', opts: ['The ones furthest from the hot spot', 'The ones right above it', 'They’re all the same age'], a: 0, why: 'Each island forms over the hot spot, then the plate carries it away.' } },
    alpine: { title: 'A country on two plates', text: 'New Zealand sits across the edge of the Pacific and Australian plates. Along its Alpine Fault they slide past each other. The fault stays stuck for a few hundred years, then jumps several metres in one big earthquake.',
      q: { ask: 'Why do big earthquakes happen along a stuck fault?', opts: ['Strain builds up, then lets go all at once', 'The rock gets too cold', 'The Moon pulls it open'], a: 0, why: 'The plates keep moving even while the fault is stuck, so the strain has to go somewhere.' } },
    ironcore: { title: 'A ball of solid iron', text: 'Earth’s inner core is a ball of mostly iron and nickel, about 2,400 km across. It’s roughly as hot as the surface of the Sun. It stays solid because the weight of the whole planet is squeezing it.',
      q: { ask: 'The inner core is hot enough to melt iron. Why is it solid?', opts: ['The huge pressure keeps it solid', 'It’s colder than the crust', 'It’s made of rock, not iron'], a: 0, why: 'Under that much pressure, iron needs to be even hotter before it can melt.' } },
    geodynamo: { title: 'The planet’s generator', text: 'Around the solid inner core is an outer core of liquid iron. As it churns, and Earth spins, it makes electric currents, and those make Earth’s magnetic field. The field steers away much of the solar wind, and guides some of it to the poles, where it lights up as an aurora.',
      q: { ask: 'What makes Earth’s magnetic field?', opts: ['Moving liquid iron in the outer core', 'A giant bar magnet at the North Pole', 'The Moon’s gravity'], a: 0, why: 'Moving metal that carries electricity can work like a generator. That’s called a dynamo.' } },
  };

  /* ---------- cutscenes: voiced, with a camera shot per line ----------
   * shots are staged in story.js, and the opening's in opening.js. */
  C.cutscenes = {
    // `cut` is how long a line's picture lasts, to the beat; `sub` shows the words as a plain subtitle.
    intro: [
      { shot: 'launch', hold: 4.1 },
      { who: 'oduya', shot: 'over', cut: 6.6, sub: true, text: 'Two years ago, we saw it coming.' },
      { who: 'oduya', shot: 'strike', cut: 4.3, sub: true, text: 'We threw everything we had at it.' },
      { who: 'oduya', shot: 'strike', cut: 2.9, sub: true, text: 'It didn’t even slow down.' },
      { who: 'oduya', shot: 'board', cut: 5.0, sub: true, text: 'So we got everybody off.' },
      { who: 'oduya', shot: 'bay', cut: 4.3, sub: true, text: 'Eight billion people. Not one left behind.' },
      { shot: 'exodus', hold: 6.3 },
      { shot: 'rush', hold: 1.05 }, { shot: 'near', hold: 1.0 }, { shot: 'sky', hold: 1.65 }, { shot: 'hush', hold: 0.7 },
      { shot: 'impact', hold: 9 },
      { shot: 'title', hold: 6.6 },
      { who: 'reyes', shot: 'loom', text: 'Thirty-two giant pieces. But the core is still warm, and that glowing net around it is the Loom. Bring a piece close, and the Loom pulls it home.' },
      { who: 'pip', shot: 'tug', text: 'And that’s your tug, Wren! No weapons. Just a clamp, a tractor beam and a scanner.' },
      { who: 'oduya', shot: 'go', text: 'Every piece out there is stuck in a puzzle. Bring our planet back, Wren.' },
    ],
    // The same opening without a word, for Highlights.
    trailer: [
      { shot: 'launch', hold: 4.1 }, { shot: 'over', hold: 5.4 }, { shot: 'board', hold: 3.8 }, { shot: 'rush', hold: 1.05 }, { shot: 'near', hold: 1.0 }, { shot: 'sky', hold: 1.65 }, { shot: 'hush', hold: 0.7 },
      { shot: 'impact', hold: 9 }, { shot: 'title', hold: 6.6 },
    ],
    l1_start: [
      { who: 'reyes', shot: 'dead', text: 'Two pieces home already! But the Loom is working half asleep. It can’t call the islands in until it remembers what Earth looked like. So let’s wake it up.' },
    ],
    l1_end: [
      { who: 'pip', shot: 'home', text: 'Look! Japan, Iceland, Madagascar, they’re all back where they belong!' },
      { who: 'reyes', shot: 'fling', text: 'Low orbit is clear. But the impact threw other pieces all the way out to the Moon.' },
      { who: 'oduya', shot: 'lv2', text: 'Then that’s where you’re going next.' },
    ],
    l2_start: [
      { who: 'reyes', shot: 'rise', text: 'Level two: the Moon. Out here, gravity, sunlight and magnets are your tools.' },
      { who: 'oduya', shot: 'miners', text: 'And watch out for the lunar ice miners. They don’t take orders from the Ark.' },
    ],
    l2_end: [
      { who: 'bram', shot: 'hail', text: 'Tug pilot! Your Earth is starting to look like a planet again.' },
      { who: 'reyes', shot: 'fling', text: 'The biggest pieces flew farthest: all the way out to the asteroid belt.' },
      { who: 'oduya', shot: 'tagged', text: 'And a salvage crew is already out there, tagging them.' },
    ],
    l3_start: [
      { who: 'oduya', shot: 'belt', text: 'Level three: the asteroid belt. Falling rock, solar flares, and the biggest pieces of all.' },
      { who: 'marlo', shot: 'mag', text: 'This is Magpie Salvage. Anything with our tag on it is ours, tug pilot. Keep your distance.' },
      { who: 'reyes', shot: 'ignore', text: 'Ignore her, Wren. For now.' },
    ],
    l3_end: [
      { who: 'reyes', shot: 'whole', text: 'So many pieces home. Earth’s shell is almost whole.' },
      { who: 'reyes', shot: 'quiet', text: 'But the core has gone quiet. Without it, Earth has no magnetic field, and the Sun will blow the new air away.' },
      { who: 'oduya', shot: 'heart', text: 'So the last job is the hardest one. We restart the heart of the world.' },
      { who: 'pip', shot: 'pip', text: 'You can do it, Wren. I know you can.' },
    ],
    l4_start: [
      { who: 'oduya', shot: 'lv4', text: 'Level four: the Core. This is the last one, Wren.' },
      { who: 'reyes', shot: 'shards', text: 'The last islands are still missing, and the shards of the core itself. Then we go to the middle, and start it turning.' },
      { who: 'kessa', shot: 'check', text: 'Every engineer I have checked your tug last night. Twice. Bring it back with some paint on it.' },
    ],
    l4_end: [
      { who: 'reyes', shot: 'alive', text: 'It’s turning. The iron is moving! Wren, look at the poles!' },
      { who: 'pip', shot: 'alive', text: 'There are lights! Green ones! Is it supposed to do that?' },
      { who: 'reyes', shot: 'alive', text: 'Yes. That’s an aurora. It’s what a planet looks like when it can look after itself.' },
      { who: 'marlo', shot: 'tagoff', text: 'Magpie Salvage here. For the record, we’re taking our tag off it. It was never ours.' },
      { who: 'oduya', shot: 'homeward', text: 'Two years ago I told everyone on this ship that we’d go home. I wasn’t sure it was true. Thank you, Wren.' },
      { who: 'pip', shot: 'descent', text: 'So who’s going to be first out of the door? Because I’m small. I could just squeeze past.' },
    ],
  };

  /* ---------- story scenes and conversation puzzles ---------- */
  C.dialogues = {
    /* The four conversation puzzles. Here an `id` starts a group of lines and the group runs to the
     * next id; play-talk.js plays groups as things happen (rules in puz-talk.js).
     * choices: ways to open the talk. perk = what a skill earns you (help, never needed);
     *          stay = come back to the choices afterwards. */
    /* ===== THE COUNCIL ===== */
    council: [
      { id: 'intro', who: 'oduya', text: 'Thanks for coming, Wren. The Loom can pull in one more region today. We have eight to choose from, and four opinions.' },
      { who: 'pip', text: 'Five! I have two.' },
      { id: 'open', who: 'oduya', text: 'How do you want to run this meeting?',
        choices: [
          { t: 'Before anyone argues: tell me the one thing each of you needs.', req: { comms: 2 }, xp: 20, perk: 'all', go: 'o_all' },
          { t: 'One at a time. I’m listening.', go: 'o_listen' },
          { t: 'Whoever shouts loudest wins?', go: 'o_joke' },
        ] },
      { id: 'o_all', who: 'tomas', text: 'Straight to it. I like that. Soil I can farm.' },
      { who: 'pip', text: 'A big river!' },
      { who: 'reyes', text: 'An edge that touches something we’ve restored.' },
      { who: 'oduya', text: 'And flat ground to land on. Well, that saved an hour.' },
      { id: 'o_listen', who: 'oduya', text: 'Good. Ask each of us what we need. Then cross places off until one is left.' },
      { id: 'o_joke', who: 'pip', text: 'I WIN!' },
      { who: 'oduya', text: 'Inside voice, Pip. Wren, ask each of us what we need. Then cross places off until one is left.' },
      { id: 'need_tomas', who: 'tomas', text: 'Deep, rich soil. Thin soil gives you one harvest and one sad farmer.' },
      { id: 'need_pip', who: 'pip', text: 'A big river. A proper one, with fresh water. Streams don’t count. I’ve tried.' },
      { id: 'need_reyes', who: 'reyes', text: 'It has to share an edge with a piece we’ve restored. Those are blue on the map. Anything else just drifts off.' },
      { id: 'need_oduya', who: 'oduya', text: 'Flat, dry ground. I have forty shuttles to land, and none of them bounce.' },
      { id: 'ready', who: 'oduya', text: 'That’s everyone. Pick a place on the map, read its card, then tell us whose need it fails.' },
      { id: 'x_sahara_tomas', who: 'tomas', text: 'Sand, sand, gravel, sand. Beautiful, but I can’t plant a bean in it.' },
      { id: 'x_sahara_pip', who: 'pip', text: 'No river at all? Then where do the fish live? Cross it off.' },
      { id: 'x_sahara_reyes', who: 'reyes', text: 'Right. It doesn’t touch a single blue piece. The Loom would lose it.' },
      { id: 'x_pacific_tomas', who: 'tomas', text: 'Four kilometres down, in salt water? My tractor says no.' },
      { id: 'x_pacific_pip', who: 'pip', text: 'It’s ALL water and none of it is a river. Rude.' },
      { id: 'x_pacific_reyes', who: 'reyes', text: 'Correct. It’s an ocean away from anything we’ve restored.' },
      { id: 'x_pacific_oduya', who: 'oduya', text: 'Shuttles don’t swim. Cross it off.' },
      { id: 'x_andes_reyes', who: 'reyes', text: 'Yes. No blue neighbours, so the Loom can’t hold it yet.' },
      { id: 'x_andes_oduya', who: 'oduya', text: 'Land a shuttle on a mountain top? Once, maybe. Not forty times.' },
      { id: 'x_mississippi_reyes', who: 'reyes', text: 'Well spotted. Everything’s right about it except where it is. Its turn will come.' },
      { id: 'x_congo_tomas', who: 'tomas', text: 'All that green fools people. The forest feeds itself, but the soil is thin. Good eye.' },
      { id: 'x_denmark_pip', who: 'pip', text: 'Only streams? I looked at it for ages and I didn’t even notice! Cross it off.' },
      { id: 'x_ethiopia_oduya', who: 'oduya', text: 'Lovely soil, lovely river, and nowhere flat to put a shuttle down. Agreed.' },
      { id: 'no_tomas_1', who: 'tomas', text: 'Hold on. I’d farm that tomorrow. Read the soil line again.' },
      { id: 'no_tomas_2', who: 'tomas', text: 'No, no. That soil is fine by me.' },
      { id: 'no_pip_1', who: 'pip', text: 'But it HAS a big river! Look!' },
      { id: 'no_pip_2', who: 'pip', text: 'Nuh-uh. I could totally swim there.' },
      { id: 'no_reyes_1', who: 'reyes', text: 'Look at the edges again. That one does touch a blue piece.' },
      { id: 'no_reyes_2', who: 'reyes', text: 'Not my problem, that one. Follow its border and you’ll find something blue.' },
      { id: 'no_oduya_1', who: 'oduya', text: 'I could land there all day. Check the ground again.' },
      { id: 'no_oduya_2', who: 'oduya', text: 'That ground is flat enough for me, pilot.' },
      { id: 'said', who: 'oduya', text: 'We’ve been over that one. Try another reason.' },
      { id: 'last', who: 'oduya', text: 'One place left standing. Say the word, Wren.' },
      { id: 'win', who: 'tomas', text: 'The Nile. River mud, black and deep. My grandmother would cry.' },
      { who: 'pip', text: 'The longest river in Africa! I call first swim!' },
      { who: 'reyes', text: 'And it shares an edge with East Africa. The Loom will hold it.' },
      { who: 'oduya', text: 'Nobody’s shouting. I hardly know this council. Send the drones!', win: true },
      { id: 'out', who: 'oduya', text: 'We’re going in circles. Ten-minute break, everyone. Then we start fresh.' },
    ],

    /* ===== MOON MINERS ===== */
    miners: [
      { id: 'intro', who: 'bram', text: 'So the Ark sent a tug. That rock in my hangar? Hauled it in myself. Fair salvage.' },
      { id: 'open', who: 'bram', text: 'You want it back? Give me a reason.',
        choices: [
          { t: 'When Earth has oceans again, the Ark will send the first clean water to your crews.', req: { comms: 2 }, xp: 30, perk: 'free', stay: true, go: 'deal' },
          { t: 'Scan it with me. It’s full of seashell fossils: Earth crust. Moon rock is what you sell, not this.', req: { scanner: 2 }, xp: 30, perk: 'warm', stay: true, go: 'scan' },
          { t: 'Test me. Ask me anything about the Moon.', go: 'test' },
          { t: 'That’s ours. Hand it over.', go: 'rude' },
        ] },
      { id: 'deal', who: 'bram', text: '...First clean water, for my crews. You mean that? All right. I’ll give you a head start on the last test.' },
      { id: 'scan', who: 'bram', text: 'Fossils? Huh. That’s a clam. My daughter would love that. You’ve earned some patience.' },
      { id: 'test', who: 'bram', text: 'Ha! I like you already. We do this the miner’s way: no guessing, you find out.' },
      { id: 'rude', who: 'bram', text: 'It was floating in MY sky, tug pilot. Tell you what: prove you know the Moon, and we’ll talk.' },
      { id: 'q1', who: 'bram', text: 'Test one. My crews dig water ice. Five craters. Which one do I drill? You can move the Sun.' },
      { id: 'r1no', who: 'bram', text: 'Drill there and you’ll get dust. The Sun reached that floor. Run the whole month and watch.' },
      { id: 'r1shallow', who: 'bram', text: 'Right area, wrong hole. It’s too shallow to hide from the Sun. Watch it at noon.' },
      { id: 'r1yes', who: 'bram', text: 'That’s the one! The Sun never gets over the rim, so the ice has been sitting there for billions of years.' },
      { id: 'q2', who: 'bram', text: 'Test two. My sister’s on the Ark, back near Earth. When I radio her, how long until she hears me?' },
      { id: 'r2echo', who: 'bram', text: 'Careful! That’s there AND back. She doesn’t wait for the echo.' },
      { id: 'r2zero', who: 'bram', text: 'Instantly? Nothing’s instant, pilot. Not even light. Time it.' },
      { id: 'r2fast', who: 'bram', text: 'Quicker than light? If you can do that, I’ll buy your tug. Time it again.' },
      { id: 'r2slow', who: 'bram', text: 'She’d have hung up by then. Send a ping and time it.' },
      { id: 'r2yes', who: 'bram', text: 'About one and a third seconds. Just long enough for her to think I’ve forgotten her birthday.' },
      { id: 'q3', who: 'bram', text: 'Last one. The same rocks hit the Moon and Earth. So why is my Moon covered in craters, and Earth isn’t? Find the three scrubbers.' },
      { id: 'r3no', who: 'bram', text: 'One of those wouldn’t scrub a teacup. Run them one at a time and look at the crater.' },
      { id: 'r3yes', who: 'bram', text: 'Wind, water, moving plates. Earth tidies up. The Moon keeps everything, like my mother.' },
      { id: 'win', who: 'bram', text: 'You know your Moon, Wren. Take your rock. And tell the Ark we want the first glass of Earth water.', win: true },
      { id: 'out', who: 'bram', text: 'Stop, stop. My helmet’s fogging up. Have a cocoa, clear your head, and we’ll go again.' },
    ],

    /* ===== SALVAGE CLAIM ===== */
    salvage: [
      { id: 'intro', who: 'marlo', text: 'Marlo Vance, Magpie Salvage. That big shard is ours. It’s packed with iron, and iron pays my crew.' },
      { id: 'open', who: 'marlo', text: 'So unless you’ve got something better, push off.',
        choices: [
          { t: 'Nobody can own a piece of a world. Not since the 1967 Outer Space Treaty.', req: { comms: 2 }, xp: 30, perk: 'law', stay: true, go: 'law' },
          { t: 'Your coolant line is leaking. I’ll tow your ship to the Ark docks for repairs, in exchange for the shard.', req: { tractor: 2 }, xp: 30, perk: 'tow', stay: true, go: 'tow' },
          { t: 'You want iron? Let me find you some.', go: 'find' },
          { t: 'I’ll report you!', go: 'threat' },
        ] },
      { id: 'law', who: 'marlo', text: '...You read the treaty. Fine, I can’t own it. But my crew still needs paying. So find me iron.' },
      { id: 'tow', who: 'marlo', text: 'You noticed that? We’ve been limping for a week. All right, I’ll go easier on you.' },
      { id: 'find', who: 'marlo', text: 'Now you’re talking my language. The rock samples are on the bench. Don’t lick them. Rook did.' },
      { id: 'threat', who: 'marlo', text: 'Report me to who? Earth? Cute. The rock samples are on the bench. Impress me instead.' },
      { id: 'q1', who: 'marlo', text: 'Why would I give up a shard that’s full of iron? Show me it isn’t.' },
      { id: 'q1yes', who: 'marlo', text: 'That’s... just granite. I dragged a giant kitchen worktop across the belt?' },
      { id: 'q1no', who: 'marlo', text: 'What’s that got to do with my shard? Test the shard chip.' },
      { id: 'q2', who: 'marlo', text: 'So which of these rocks IS iron? Point to it.' },
      { id: 'q2yes', who: 'marlo', text: 'That ugly thing? Really? Convince me.' },
      { id: 'q2no', who: 'marlo', text: 'That one? Compare its numbers with iron and try again.' },
      { id: 'q2shard', who: 'marlo', text: 'You just want that one back. Nice try.' },
      { id: 'q2lead', who: 'marlo', text: 'Ooh, shiny. That’s what Tamsin said, and it wouldn’t even stick to a magnet.' },
      { id: 'q2black', who: 'marlo', text: 'It’s the heaviest, sure. It’s also the biggest. How heavy is each mL?' },
      { id: 'q3', who: 'marlo', text: 'Last month I paid for “iron” and got lead. Lead’s heavy too. How do I know this isn’t lead?' },
      { id: 'q3yes', who: 'marlo', text: 'Lead can’t do that. Go on, I’m listening.' },
      { id: 'q3no', who: 'marlo', text: 'Lead could pass that. Show me something lead can’t do.' },
      { id: 'q4', who: 'marlo', text: 'Half the black rocks out here are magnetic basalt, and worth nothing. How do I know this isn’t one?' },
      { id: 'q4yes', who: 'marlo', text: 'No basalt does that. That’s iron. Real iron.' },
      { id: 'q4no', who: 'marlo', text: 'Basalt could pass that too. What can’t basalt do?' },
      { id: 'weight', who: 'marlo', text: 'Weight on its own? A big enough pillow weighs that much. How heavy for its size?' },
      { id: 'used', who: 'marlo', text: 'You showed me that already. Got anything else?' },
      { id: 'win', who: 'marlo', text: 'Iron-nickel, solid through. A better haul than your worktop. You’ve got a deal.' },
      { who: 'marlo', text: 'Take your shard. And Wren? Keep an eye on your beacons out here.', win: true },
      { id: 'out', who: 'marlo', text: 'You’re guessing, and I don’t trade on guesses. Take a breath and set the bench up again.' },
    ],

    /* ===== WHO CUT THE BEACON? ===== */
    beacon: [
      { id: 'intro', who: 'ark', text: 'Wren, our guide beacon just went dark. Eleven drones are drifting blind. Someone aboard Marlo’s ship switched it off by hand.' },
      { id: 'open', who: 'marlo', text: 'My crew? Never. ...Fine. Look around. But I want proof, not finger-pointing.',
        choices: [
          { t: 'I’m not here to blame anyone. I just want the drones safe.', go: 'o_kind' },
          { t: 'Nobody leaves until I’ve checked the oven.', go: 'o_joke' },
          { t: 'The logs will tell me.', go: 'o_cool' },
        ] },
      { id: 'o_kind', who: 'marlo', text: 'Huh. That’s decent of you. Ask the crew, search the rooms, and link up what you find.' },
      { id: 'o_joke', who: 'marlo', text: 'The oven? You’re odd. I like it. Ask the crew, search the rooms, and link up what you find.' },
      { id: 'o_cool', who: 'marlo', text: 'Logs don’t get nervous, I’ll give you that. Ask the crew, search the rooms, and link up what you find.' },
      { id: 'say_rook', who: 'rook', text: 'Me? I was asleep in our cabin all night. I share with Juno. I sleep like a brick.' },
      { id: 'say_tamsin', who: 'tamsin', text: 'I was in the engine room all night, restarting that rotten pump by hand. I smelled of coolant. I still do.' },
      { id: 'say_juno', who: 'juno', text: 'I was in the galley all night, baking bread! Oh, and Rook’s snoring in our cabin kept me awake for hours.' },
      { id: 'log_hatch', who: 'ark', text: 'Beacon log. Switched off by hand at 02:40, at the hatch beside the galley.' },
      { id: 'log_engine', who: 'ark', text: 'Engine log. Pump restarted by hand at 02:31, 02:38 and 02:47.' },
      { id: 'log_walk', who: 'ark', text: 'Deck plan. From the engine room to the hatch is a five-minute walk each way.' },
      { id: 'log_cabin', who: 'ark', text: 'Cabin air log. One person breathing, from 23:00 to 05:00. Never two.' },
      { id: 'log_galley', who: 'ark', text: 'Oven log. Switched off at 20:15. Stone cold all night.' },
      { id: 'worried', who: 'juno', text: 'Worried? No! It’s just... there isn’t any bread. There never was. Forget I said that.' },
      { id: 'ready', who: 'marlo', text: 'That’s everything. Now link two cards. Clear the honest ones, and find the story with holes in it.' },
      { id: 'ok_air_rook', who: 'rook', text: 'One person breathing. That’s me! Best alibi I’ve ever slept through.' },
      { id: 'ok_pump_tamsin', who: 'tamsin', text: 'Ten minutes there and back, and never more than nine between restarts. Thank you, horrible pump.' },
      { id: 'x_juno1_juno2', who: 'marlo', text: 'Baking in the galley AND kept awake in the cabin? Nobody’s in two places at once, Juno.' },
      { id: 'x_juno1_oven', who: 'marlo', text: 'Baking bread in a stone-cold oven? That’s a hole you could fly a tug through.' },
      { id: 'x_air_juno2', who: 'marlo', text: 'Only one person was in that cabin. So how did you hear the snoring, Juno?' },
      { id: 'one', who: 'marlo', text: 'One hole could be a slip of the tongue. Find me another.' },
      { id: 'noclash', who: 'marlo', text: 'Both of those can be true. That’s not a clash.' },
      { id: 'noagree', who: 'marlo', text: 'One doesn’t prove the other. Keep looking.' },
      { id: 'said', who: 'marlo', text: 'You tried that link already.' },
      { id: 'f_snore', who: 'marlo', text: 'Juno backs up Rook, sure. But can we trust Juno? Find me a log, not a mate.' },
      { id: 'f_walk', who: 'tamsin', text: 'Ten minutes, there and back. True! So did I ever have ten minutes free?' },
      { id: 'f_air', who: 'marlo', text: 'So Juno wasn’t in the cabin. Fair. Then what’s all this about snoring?' },
      { id: 'f_near', who: 'marlo', text: 'Close to the hatch, yes. But being close isn’t proof. Test the story itself.' },
      { id: 'win', who: 'juno', text: '...Okay. Okay! It was me. I thought if the drones couldn’t find the shard, we’d keep it and everyone would get paid.' },
      { who: 'juno', text: 'I’m sorry. I’ve switched it back on. And I’ll bake you some real bread.' },
      { who: 'marlo', text: 'Juno... we’ll talk. Wren: you were fair to my crew. You’ve got my respect.', win: true },
      { id: 'out', who: 'marlo', text: 'That’s a lot of wrong guesses about my crew. Clear the board and start again, carefully.' },
    ],
  };
  return C;
});
