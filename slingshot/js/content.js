/* SLINGSHOT — story, characters, skills, chapters and dialogue. Data only.
 *
 * Dialogue format: each scene is a list of lines. A line can have
 *   who    speaker id (see C.people)
 *   text   what they say
 *   id     a label other lines can jump to with `go`
 *   choices [{ t: text, req: {comms: 2}, xp, set: {flag: true}, go: id, note }]
 *   end    stop the scene here
 * Choices with `req` are locked (but still shown) if your stats are too low,
 * so players can see that skills open new ways through. */
(function (root, factory) {
  const C = factory();
  if (typeof module === 'object' && module.exports) module.exports = C;
  else { root.SG = root.SG || {}; root.SG.Content = C; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const C = {};

  C.gameSpeed = 1.2;    // the simulation runs 20% faster than real time

  C.people = {
    sparrow: { name: 'Sparrow', role: 'You · Brine Outpost', color: '#5ef0ff', skin: '#8d5a3b', hair: '#1d1410', style: 'short' },
    desta: { name: 'Desta Oro', role: 'Veteran racer', color: '#7dffb2', skin: '#5e3a26', hair: '#d9d4cc', style: 'bun' },
    lin: { name: 'Lin Vega', role: 'Champion · Halcyon Freight', color: '#ffd166', skin: '#e2b48c', hair: '#151520', style: 'long' },
    koro: { name: 'Koro', role: 'Rookie racer', color: '#ff6b5a', skin: '#c58b5e', hair: '#ff6b5a', style: 'spiky' },
    june: { name: 'June Ito', role: 'Engineer · flies Quark', color: '#c59bff', skin: '#f0c9a6', hair: '#3a2440', style: 'bob' },
    pell: { name: 'Pell', role: 'Ice miner’s kid', color: '#ffa34d', skin: '#a8714e', hair: '#5a3a1a', style: 'cap' },
    ama: { name: 'Foreman Ama', role: 'Shoal ice miners', color: '#9fd3ff', skin: '#6b4430', hair: '#888', style: 'helmet' },
    radio: { name: 'Radio Kessa', role: 'Race announcer', color: '#f2c48d', skin: '#d8a27a', hair: '#2a1a12', style: 'headset' },
  };

  /* The five rivals. skill scales their speed; wobble makes them uneven. */
  C.rivals = [
    { id: 'lin', ship: 'Halcyon One', color: '#ffd166', skill: 1.0, wobble: 0.01 },
    { id: 'desta', ship: 'The Moth', color: '#7dffb2', skill: 0.965, wobble: 0.01 },
    { id: 'june', ship: 'Quark', color: '#c59bff', skill: 0.955, wobble: 0.02 },
    { id: 'koro', ship: 'Red Comet', color: '#ff6b5a', skill: 0.95, wobble: 0.05 },
    { id: 'pell', ship: 'Snowplough', color: '#ffa34d', skill: 0.92, wobble: 0.03 },
  ];
  /* Rival pace per track, relative to the lane's comfortable speed.
   * Tuned with tools/verify.js against the autopilot's lap times so that
   * a new pilot can place in race 1 and the final needs your upgrades. */
  C.pace = { ivo: 0.86, slingshot: 0.95, shoal: 0.95, grand: 0.99 };
  C.difficulty = { relaxed: 0.93, normal: 1, pro: 1.06 };
  C.cupPoints = [10, 8, 6, 4, 2, 1];

  /* ---------- skills ---------- */
  C.stats = {
    engine: { name: 'Engine', icon: '▲', color: '#ff9a5a',
      ranks: ['Stock engine.', 'More thrust and top speed. Strong enough to tow heavy loads.', 'Racing engine. The fastest rocket on a straight.'] },
    handling: { name: 'Handling', icon: '◆', color: '#5ef0ff',
      ranks: ['Basic side thrusters.', 'Stronger side thrusters: tighter turns, less drift. The Needle becomes flyable.', 'Racing thrusters. You turn like a dart.'] },
    nav: { name: 'Navigation', icon: '◎', color: '#7dffb2',
      ranks: ['Prediction line shows 1.6 s ahead.', 'Prediction line shows 3 s ahead. Shortcuts and boost cells show on the minimap.', 'Prediction line shows 5 s ahead. The ideal racing line glows on the track.'] },
    comms: { name: 'Comms', icon: '✦', color: '#ffd166',
      ranks: ['Basic radio.', 'You can talk people round. Rivals share tips.', 'Crowd favourite: start every race with 2 boost cells.'] },
  };
  C.statOrder = ['engine', 'handling', 'nav', 'comms'];
  C.backgrounds = [
    { id: 'hauler', name: 'Hauler', stat: 'engine', text: 'You grew up flying ice freighters. Big engines, no fear.' },
    { id: 'dart', name: 'Dart', stat: 'handling', text: 'You learned on tiny skiffs, weaving between asteroids for fun.' },
    { id: 'navigator', name: 'Navigator', stat: 'nav', text: 'You read gravity maps like comic books.' },
    { id: 'talker', name: 'Talker', stat: 'comms', text: 'Everyone on Brine knows you. You can talk anyone into anything.' },
  ];
  C.levels = [0, 200, 450, 700, 1000];   // XP needed for levels 1..5
  C.xp = { trial: 100, medal: { gold: 60, silver: 35, bronze: 15 }, place: [150, 115, 85, 50, 30, 20], rescue: 80 };

  /* ---------- chapters ---------- */
  C.chapters = [
    { id: 'ch1', title: 'No Brakes', sub: 'Level 1', steps: [{ dlg: 'prologue' }, { pick: true }, { dlg: 'ch1_intro' }, { trial: 'deadstop' }, { dlg: 'ch1_race' }, { race: 'ivo' }, { dlg: 'ch1_after' }],
      blurb: 'Learn to fly with no brakes, then race three laps around the ice moon Ivo.',
      skill: 'Physics puzzle: inertia and stopping' },
    { id: 'ch2', title: 'Borrowed Speed', sub: 'Level 2', steps: [{ dlg: 'ch2_intro' }, { trial: 'borrowed' }, { dlg: 'ch2_race' }, { race: 'slingshot' }, { dlg: 'ch2_after' }],
      blurb: 'Use gravity as a free engine. Then race the Kessa Slingshot.',
      skill: 'Logic puzzle: a 2-second fuel budget' },
    { id: 'ch3', title: 'The Shoal', sub: 'Level 3', steps: [{ dlg: 'ch3_intro' }, { trial: 'clearance' }, { dlg: 'ch3_race' }, { race: 'shoal' }, { dlg: 'ch3_after' }],
      blurb: 'Talk, tow or puzzle your way past the ice miners. Then race the Shoal Run.',
      skill: 'Social puzzle: three ways to open the corridor' },
    { id: 'ch4', title: 'The Grand Tour', sub: 'Level 4 · Final', steps: [{ dlg: 'final_intro' }, { race: 'grand' }, { ending: true }],
      blurb: 'One last race for the Cup, and a choice when a rival needs help.',
      skill: 'Moral choice: win, or turn back for a rival' },
  ];
  /* A ready-made pilot for judges who jump straight to a chapter. */
  C.presetStats = [
    { engine: 1, handling: 1, nav: 1, comms: 1 },
    { engine: 2, handling: 1, nav: 1, comms: 1 },
    { engine: 2, handling: 2, nav: 1, comms: 2 },
    { engine: 2, handling: 2, nav: 2, comms: 2 },
  ];
  C.presetXP = [0, 220, 470, 720];

  /* ---------- tips (shown once each, in context) ---------- */
  C.tips = {
    thrust: 'Hold W or ↑ to fire your main engine. A and D (or ← →) turn the nose.',
    coast: 'Let go of thrust: you keep drifting. Nothing slows you down in space.',
    brake: 'To stop, push the other way: S or ↓ fires retro thrusters. Or flip around and burn your main engine. It’s stronger.',
    skim: 'Fly inside the glowing ring around a planet to charge a SLINGSHOT. Leave the ring to fire it. Closer = faster charge.',
    cells: 'Grab gold boost cells on the track. Press Space or Shift to burn one.',
    gates: 'Fly through every gate in order. The bright one is next.',
    predict: 'The dotted line shows where you’ll drift if you let go. It bends near planets.',
    fuel: 'Fuel is limited here. Turning is free; thrust is not.',
    map: 'Press Tab for the big map.',
    tow: 'Press E (or the Tow button) near Koro to clamp on, then pull him out of the gravity well.',
    wrong: 'Turn around! Follow the bright gate.',
  };

  /* ---------- puzzle hints (one more each time you fail or get stuck) ---------- */
  C.hints = {
    deadstop: [
      'To slow down, turn your nose away from the ring (A or D) and hold W. Your main engine brakes harder than S does.',
      'Come in slowly. The Speed number (top left) must be under 4 while you are inside the ring. It turns green when you are slow enough.',
      'Coast toward the ring at low speed, then tap S in short bursts until the number turns green. Hold still for a moment to dock.',
    ],
    borrowed: [
      'Burn your fuel early, aimed so the dotted line dives into Kessa’s glowing band. Gravity does the rest.',
      'Stay inside the glowing band as long as you can. Purple charge gives the biggest boost. You fire it by leaving the band.',
      'Turning is free; only thrust uses fuel. Swing round Kessa, leave the band facing the gold beacon, and coast in.',
    ],
    clearance: [
      'Follow the arrow to Ama’s rig. Ice chunks bounce you around, so slow down where the ice is thick.',
      'The beacon timer starts at your first beacon. Look at the map (Tab) and plan the shortest order before you start.',
      'Levelling up Comms or Engine opens easier ways to win Ama over. Every way works.',
    ],
  };

  /* ---------- flight notes (the real science, unlocked as you play) ---------- */
  C.notes = {
    newton: { title: 'No brakes in space', text: 'Newton’s first law: things keep moving unless a force changes that. In space there’s no air or road to slow you down, so spacecraft turn around and fire their engines to stop. Apollo did exactly this to slow into orbit around the Moon.',
      q: { ask: 'You are drifting toward a docking ring too fast. What slows you down?', opts: ['Letting go of the throttle', 'Pushing the other way with thrust', 'Friction with space'], a: 1, why: 'Space has no air and no road, so nothing slows you on its own. Only a force pushing the other way does (Newton’s first law).' } },
    oberth: { title: 'Borrowed speed', text: 'A planet standing still gives back the speed it lends you on the way in. Real gravity assists borrow a little momentum from a planet as it moves around the Sun: that’s how Voyager 2 reached Neptune. And firing your engine at the lowest, fastest point of a dive gives the most energy: the Oberth effect. Slingshot rolls both ideas into one boost.',
      q: { ask: 'Where does an engine burn give a spacecraft the most extra energy?', opts: ['Far from the planet, where it is quiet', 'At the lowest, fastest point of a dive', 'It is the same everywhere'], a: 1, why: 'That is the Oberth effect: a burn at high speed, deep in a gravity well, adds the most energy.' } },
    rings: { title: 'Racing through rings', text: 'Saturn’s rings are billions of ice chunks, from dust to house-sized, and in places only about ten metres thick. In 2017 the Cassini spacecraft dived through the gap between Saturn and its rings 22 times.',
      q: { ask: 'What are Saturn’s rings mostly made of?', opts: ['Solid sheets of rock', 'Billions of chunks of ice', 'Glowing gas'], a: 1, why: 'The rings are mostly water ice, from tiny grains to chunks the size of a house.' } },
    assist: { title: 'Flight Assist', text: 'Real spacecraft use small side thrusters (an RCS) for fine control. Slingshot’s Flight Assist uses them to cancel sideways drift, with a limited push. Turn it off in Options to fly with pure Newtonian physics.',
      q: { ask: 'How do real spacecraft make small steering pushes?', opts: ['With wings and a rudder', 'With small side thrusters (RCS)', 'By leaning'], a: 1, why: 'There is no air for wings in space. A reaction control system fires small jets to push and turn.' } },
    community: { title: 'The last mile', text: 'Around the world, remote communities often wait longest for deliveries. In Rwanda and Ghana, drones now fly blood and medicine to rural clinics in under an hour.',
      q: { ask: 'In Rwanda and Ghana, what flies blood and medicine to rural clinics?', opts: ['Delivery drones', 'Rockets', 'Hot-air balloons'], a: 0, why: 'Zipline’s drones drop medical supplies by parachute, cutting delivery times from hours to minutes.' } },
  };

  /* ---------- dialogue ---------- */
  C.dialogues = {
    prologue: [
      { who: 'radio', text: 'Gooood evening, Kessa! The Kessa Cup is BACK! Four races. One trophy. And the winner’s team gets the system’s delivery contract for a whole year!' },
      { who: 'radio', text: 'Six years running, that’s been Halcyon Freight. Halcyon serves the big rich stations first. The little outposts? They wait.' },
      { who: 'desta', text: 'So you’re the kid from Brine who entered in that old rocket.' },
      { who: 'desta', text: 'Brine waited forty days for medicine last winter. Win this, and the outpost co-op gets the contract. No pressure.' },
      { who: 'desta', text: 'Before you race anybody: how did you learn to fly?' },
    ],
    ch1_intro: [
      { who: 'desta', text: 'First lesson. Space has no brakes. No air, no road, nothing to slow you down.' },
      { who: 'desta', text: 'Let go of the throttle and you keep going. Forever. To stop, you push the other way.',
        choices: [
          { t: 'So I turn around and burn?', xp: 15, go: 'flip', set: { flipTip: true } },
          { t: 'Easy. Let’s go.', go: 'go' },
        ] },
      { id: 'flip', who: 'desta', text: 'Ha! Flip and burn. Your main engine is way stronger than the little retro thrusters. Real pilots do exactly that.' },
      { id: 'go', who: 'desta', text: 'Here’s the test: stop dead inside three docking rings. Speed under 4. Then we’ll talk racing.', end: true },
    ],
    ch1_race: [
      { who: 'koro', text: 'HEY! Brine kid! Hope your rocket has a cup holder, ’cause you’re gonna be drinking my exhaust!',
        choices: [
          { t: 'Your exhaust is just water vapour, Koro.', req: { comms: 2 }, xp: 25, go: 'nerd', set: { koroLikes: true } },
          { t: 'Good luck out there.', xp: 10, go: 'nice', set: { koroLikes: true } },
          { t: 'See you at the finish.', go: 'tough' },
        ] },
      { id: 'nerd', who: 'koro', text: '...That’s technically correct. Dang. Okay, you’re funny. You’re still going down.', go: 'radio' },
      { id: 'nice', who: 'koro', text: 'Oh. Uh. You too, I guess? This is weird. Stop being nice.', go: 'radio' },
      { id: 'tough', who: 'koro', text: 'You’ll see my tail lights!' },
      { id: 'radio', who: 'radio', text: 'Race one: the IVO LOOP! Three laps around the ice moon. Every place scores Cup points, and the most points after four races wins! Skim close to Ivo to charge a slingshot, grab gold cells for boosts. Pilots, to the grid!', end: true },
    ],
    ch1_after: [
      { who: 'lin', text: 'Not bad, Brine. You took that turn around Ivo like you meant it.',
        choices: [
          { t: 'Why do you fly for Halcyon?', xp: 20, go: 'why', set: { askedLin: true } },
          { t: 'I’m coming for your trophy.', go: 'trophy' },
        ] },
      { id: 'why', who: 'lin', text: 'Because they pay, and because I’m the best. Somebody has to be.', end: true },
      { id: 'trophy', who: 'lin', text: 'Good. It’s boring up here on my own.', end: true },
    ],
    ch2_intro: [
      { who: 'june', text: 'Hi! June. I build engines. And I have to tell you something nobody else will: you can’t out-engine Lin.' },
      { who: 'june', text: 'Her Halcyon rocket has way more thrust than yours. But gravity is free.',
        choices: [
          { t: 'How does a slingshot work?', xp: 25, go: 'how', set: { askedJune: true } },
          { t: 'So I dive inside the skim band and ride it round.', req: { nav: 2 }, xp: 25, go: 'nav' },
          { t: 'Just tell me where to fly.', go: 'where' },
        ] },
      { id: 'how', who: 'june', text: 'Fall toward a planet and it pulls you faster. Fire your engine at the lowest point and you climb out with more speed than you had. Space probes do it all the time.', go: 'test' },
      { id: 'nav', who: 'june', text: 'Exactly! You read gravity maps, huh? Watch your prediction line. When it bends around Kessa, you’re in.', go: 'test' },
      { id: 'where', who: 'june', text: 'Down. Toward the giant planet. Trust me.' },
      { id: 'test', who: 'june', text: 'Try it. Reach the relay beacon on the far side of Kessa. You only get a tiny bit of fuel. Kessa will do the rest.', end: true },
    ],
    ch2_race: [
      { who: 'pell', text: 'Um, hi. I’m Pell. My mum mines ice in the Shoal. Everyone says I’m too slow to race, but I like the view.' },
      { who: 'pell', text: 'Can I tell you a secret? On the slingshot, if you hug the clouds, the purple boost comes way faster.',
        choices: [
          { t: 'Thanks, Pell. Want to fly behind me and learn the line?', xp: 20, go: 'kind', set: { pellFriend: true } },
          { t: 'Got it.', go: 'radio' },
        ] },
      { id: 'kind', who: 'pell', text: 'Really? Nobody ever asks me. Okay!' },
      { id: 'radio', who: 'radio', text: 'Race two: the KESSA SLINGSHOT! The lane dives right around the giant planet. Stay in the glowing skim band, and don’t kiss the clouds!', end: true },
    ],
    ch2_after: [
      { who: 'lin', text: '...You beat my time through the slingshot. Who taught you that?',
        choices: [
          { t: 'Out on Brine, you learn to make every drop of fuel count.', xp: 25, go: 'brine', set: { linStory: true } },
          { t: 'Gravity did.', go: 'cute' },
        ] },
      { id: 'brine', who: 'lin', text: '...I grew up on Tessaly Rock. We waited too. I fly for Halcyon so my family never has to wait again.' },
      { who: 'lin', text: 'Don’t tell anyone I said that.', end: true },
      { id: 'cute', who: 'lin', text: 'Cute. See you in the Shoal.', end: true },
    ],
    ch3_intro: [
      { who: 'radio', text: 'Race three goes through the Shoal: the ice miners’ stretch of Kessa’s rings!' },
      { who: 'desta', text: 'Problem. The fast way through the Shoal is the miners’ corridor, and Foreman Ama keeps it shut.' },
      { who: 'desta', text: 'Fly into the Shoal and find her rig. Get that corridor open on race day, or you’re going the long way round. Mind the ice.', end: true },
    ],
    ama: [
      { who: 'ama', text: 'Racers. Always in a hurry. My corridor stays shut. My crews work in there.',
        choices: [
          { t: 'Brine waits weeks for supplies. If I win, your crews get deliveries first too.', req: { comms: 2 }, xp: 30, go: 'talk' },
          { t: 'Need anything heavy moved?', req: { engine: 2 }, xp: 10, go: 'tow' },
          { t: 'Then let me earn it.', go: 'beacons' },
        ] },
      { id: 'talk', who: 'ama', text: '...The co-op contract. My crews haven’t had fresh food in a month. Fine. The corridor’s open on race day.', set: { corridor: true, solvedBy: 'talk' }, end: true },
      { id: 'tow', who: 'ama', text: 'Matter of fact, an ice hauler’s stuck in the drift. Tow it back to my rig and the corridor’s yours.', set: { task: 'tow' }, end: true },
      { id: 'beacons', who: 'ama', text: 'Ha. Our three relay beacons keep falling out of sync. Fly through all three inside 45 seconds and they’ll lock together. Do that and we’ll talk.', set: { task: 'beacons' }, end: true },
    ],
    ama_done: [
      { who: 'ama', text: 'Huh. Not bad, racer. The corridor’s open on race day. Don’t scratch my ice.', set: { corridor: true }, end: true },
    ],
    ch3_race: [
      { who: 'koro', text: 'Hey, Sparrow. My engine’s been coughing all week. It’s probably nothing. Don’t tell anyone.',
        choices: [
          { t: 'Let me look. Your fuel valve’s sticking. Get it swapped before the final.', req: { engine: 2 }, xp: 25, go: 'fix', set: { warnedKoro: true } },
          { t: 'Get it checked, Koro. Seriously.', xp: 10, go: 'check', set: { warnedKoro: true } },
          { t: 'Not my problem.', go: 'radio' },
        ] },
      { id: 'fix', who: 'koro', text: 'Huh. You know engines. ...Thanks. I owe you one.', go: 'radio' },
      { id: 'check', who: 'koro', text: 'Yeah, yeah. After the race.' },
      { id: 'radio', who: 'radio', text: 'Race three: the SHOAL RUN! Around red Maru, through the ice and the Scatter asteroid field. Two laps!', end: true },
    ],
    ch3_after: [
      { who: 'desta', text: 'One race left, kid. The Grand Tour. Everything you’ve learned, all at once.' },
      { who: 'desta', text: 'And whatever happens out there, fly it the way you’d want Brine to see.', end: true },
    ],
    final_intro: [
      { who: 'radio', text: 'This is it, Kessa! The GRAND TOUR! Ivo, the Kessa slingshot and the Scatter, twice round. Winner takes the Cup and the contract!' },
      { who: 'lin', text: 'Whatever happens, Brine: good flying. I mean it.', end: true },
    ],
    mayday: [
      { who: 'koro', text: 'MAYDAY! MAYDAY! My engine’s dead! I’m falling toward Kessa!' },
      { who: 'radio', text: 'Koro’s in trouble near Kessa! Station drones are minutes away!', end: true },
    ],
    rescued: [
      { who: 'koro', text: 'You... came back for me? You’re LOSING the race!' },
      { who: 'koro', text: 'Here, take my boost cells. And Sparrow: cut through the Needle in the Scatter. It’s tight, but it’s fast. GO!', end: true },
    ],
  };

  /* ---------- endings ---------- */
  C.endings = {
    winHelp: { title: 'Champion of Kessa', lines: [
      'SPARROW WINS THE KESSA CUP! And turned back to save a rival on the way!',
      'The co-op takes the contract. The first cargo drone out of Lantern Station flies to Brine.',
      'The second flies to Tessaly Rock. Lin asked.' ] },
    win: { title: 'Champion of Kessa', lines: [
      'Sparrow wins the Kessa Cup! The co-op takes the delivery contract.',
      'Koro was picked up by station drones: safe, but shaken. At the party he doesn’t look at you.',
      'Brine gets its medicine on time this winter. Maybe next year you’ll fly it differently.' ] },
    loseHelp: { title: 'The Pilot Who Turned Back', lines: [
      'Lin wins the Cup. But the whole system watched the kid from Brine turn back for Koro.',
      'The next morning, Halcyon announces it will share its routes with the co-op. “Bad look otherwise,” Lin says, grinning.',
      'Brine gets its medicine on time this winter.' ] },
    lose: { title: 'Next Year', lines: [
      'Lin wins the Cup. Halcyon keeps the contract for another year.',
      'Koro was picked up by station drones, safe.',
      'You’ll be back. And Brine will be cheering.' ] },
  };

  /* ---------- race radio chatter ---------- */
  C.chatter = {
    start: ['And they’re OFF!', 'Engines lit! Here we go!'],
    lap2: ['Lap two! The pack is tight!'],
    final: ['FINAL LAP!'],
    purple: ['Purple slingshot! What a skim!', 'Look at that slingshot!'],
    lead: ['The kid from Brine takes the LEAD!', 'Sparrow moves into first!'],
    lostLead: ['Lin retakes the lead!'],
    bump: ['Ooh, a bump off the clouds there.'],
    needle: ['Through the NEEDLE! Unbelievable!'],
    corridor: ['Into the miners’ corridor!'],
  };

  return C;
});
