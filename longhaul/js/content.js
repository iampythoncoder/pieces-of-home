/* LONG HAUL — story, characters, missions and dialogue (data only).
 * Every flight here is checked by tools/verify.js with the real physics, so an
 * edit that makes a delivery impossible is caught before it ships. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.LH = root.LH || {}; root.LH.Content = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- the Kessa system ----------
   * Units are arbitrary "megametres"; GM values set how strongly each body
   * pulls. Phases are each body's starting angle (radians) for that flight. */
  const giant = { name: 'Kessa', kind: 'giant', fixed: { x: 0, z: 0 }, radius: 5, gm: 600 };
  const depot = { name: 'Lantern Depot', kind: 'depot', fixed: { x: -14, z: 0 }, station: true };
  const ivo = ph => ({ name: 'Ivo', kind: 'ice', orbit: { r: 72, phase: ph, dir: 1 }, radius: 1.6, gm: 25 });
  const maru = ph => ({ name: 'Maru', kind: 'rock', orbit: { r: 22, phase: ph, dir: 1 }, radius: 2.2, gm: 220 });
  const rings = { id: 'rings', name: 'Ice rings', type: 'belt', around: 'giant', r0: 6.2, r1: 9.5, dps: 60 };
  const debris = { id: 'debris', name: 'Debris field', type: 'field', x: 43, z: 31, r: 8, dps: 45, corridor: { x: 43, z: 31, a: 1.45, w: 3.0 } };
  const sys = bodies => ({ bounds: 95, bodies: Object.assign({ giant, depot }, bodies) });

  /* ---------- missions ----------
   * Each leg is one flight puzzle. World time restarts at 0 for each leg.
   * fuel     : speed change you can spend (before Engineering bonuses)
   * waitMax  : how long you may wait at the dock for a better launch window
   * fixes    : mid-flight course corrections allowed
   * par/ref  : best robust route found by tools/verify.js (ref = the hint) */
  const missions = [
    {
      id: 'm1', num: 1, title: 'First Light', blurb: 'The drones are down. Somebody has to fly the routes by hand.',
      intro: 'm1_intro',
      legs: [
        {
          id: '1a', name: 'Buoy 7', cargo: 'Navigation beacon pack',
          system: sys({ ivo: ivo(2.5), buoy: { name: 'Buoy 7', kind: 'buoy', fixed: { x: -22, z: -20 }, station: true, capture: 2.2 } }),
          from: 'depot', target: 'buoy', fuel: 12, waitMax: 0, fixes: 0, hazards: [rings],
          pods: [{ id: 'p1a', x: -24.5, z: -11.5, r: 1.2 }],
          par: 6.86, ref: { angle: 3.8039, power: 6.86, wait: 0 },
          tips: ['aim', 'line', 'launch'],
          after: 'm1_buoy',
        },
        {
          id: '1b', name: 'Ivo Farm', cargo: 'Water, 4 tonnes',
          system: sys({ ivo: ivo(3.0), farm: { name: 'Ivo Farm', kind: 'farm', orbit: { r: 26, phase: 1.2, dir: 1 }, station: true, capture: 2.0 } }),
          from: 'depot', target: 'farm', fuel: 12, waitMax: 0, fixes: 0, hazards: [rings],
          pods: [{ id: 'p1b', x: -23.2, z: 11.5, r: 1.2 }],
          par: 6.52, ref: { angle: 2.4688, power: 6.52, wait: 0 },
          tips: ['moving', 'ghost'],
          after: 'm1_farm',
        },
      ],
    },
    {
      id: 'm2', num: 2, title: 'Borrowed Speed', blurb: 'Brine Clinic is too far for your fuel. Maru can lend you the difference.',
      intro: 'm2_intro',
      legs: [
        {
          id: '2a', name: 'Brine Clinic', cargo: 'Medicine',
          system: sys({ ivo: ivo(0.8), maru: maru(1.2), brine: { name: 'Brine Clinic', kind: 'clinic', orbit: { r: 52, phase: 2.4, dir: 1 }, station: true, capture: 2.4 } }),
          from: 'depot', target: 'brine', fuel: 6.5, waitMax: 12, fixes: 1, maxT: 22, hazards: [rings],
          pods: [{ id: 'p2a', x: -36, z: 6.8, r: 1.2 }],
          par: 3.55, ref: { angle: 2.5710, power: 3.55, wait: 5.05 }, window: 5.05,
          tips: ['wait', 'sling', 'fix'],
          after: 'm2_brine',
        },
      ],
    },
    {
      id: 'm3', num: 3, title: 'The Long Haul', blurb: 'One relay core. One rig. One way to bring the drones back.',
      intro: 'm3_intro',
      legs: [
        {
          id: '3a', name: "Desta's Rig", cargo: 'Empty hold (pickup)',
          system: sys({ ivo: ivo(4.2), maru: maru(4.0), rig: { name: "Desta's Rig", kind: 'rig', orbit: { r: 40, phase: 0.3, dir: 1 }, station: true, capture: 2.2 } }),
          from: 'depot', target: 'rig', fuel: 10, waitMax: 10, fixes: 1, hazards: [rings],
          pods: [{ id: 'p3a', x: -26, z: 22, r: 1.2 }],
          par: 8.07, ref: { angle: 2.3583, power: 8.07, wait: 8.61 },
          tips: ['rings'],
          after: 'm3_rig',
        },
        {
          id: '3b', name: 'The Relay', cargo: 'Relay core',
          system: sys({ ivo: ivo(1.4), maru: maru(4.0), rig: { name: "Desta's Rig", kind: 'rig', orbit: { r: 40, phase: 0.3, dir: 1 }, station: true, capture: 2.2 }, relay: { name: 'Kessa Relay', kind: 'relay', fixed: { x: 46, z: 50 }, station: true, capture: 2.4 } }),
          from: 'rig', target: 'relay', fuel: 8, waitMax: 6, fixes: 1, hazards: [rings, debris],
          pods: [{ id: 'p3b', x: 44.5, z: 31.5, r: 1.2 }],
          par: 3.18, ref: { angle: 0.3652, power: 3.18, wait: 0 },
          tips: ['moving_start', 'debris'],
          after: 'ending',
        },
      ],
    },
  ];

  /* ---------- people ---------- */
  const speakers = {
    oma: { name: 'Oma Teller', sub: 'Dispatcher, Lantern Depot', color: '#ffb35c', glyph: 'O' },
    you: { name: 'Sparrow', sub: 'You', color: '#7fe3ff', glyph: 'S' },
    ruth: { name: 'Ruth Abara', sub: 'Farmer, Ivo Farm', color: '#9be27a', glyph: 'R' },
    kofi: { name: 'Dr. Kofi Mensah', sub: 'Brine Clinic', color: '#ff8fa3', glyph: 'K' },
    lin: { name: 'Lin Qiao', sub: 'Relay engineer', color: '#b9a4ff', glyph: 'L' },
    desta: { name: 'Desta Haile', sub: 'Miner', color: '#ffd166', glyph: 'D' },
    narrator: { name: '', sub: '', color: '#9fb4c7' },
  };

  /* ---------- dialogue ----------
   * node: {who, text, next} | {who, text, choices:[...]} | {branch:[...]}
   * choice: {text, next, xp, ask, req:{stat,min}, set:{flag:true}, do:[...]}
   * do: {flag}, {fuel: n} (bonus for the next flight), {reveal: 'corridor'|'window'} */
  const dialogues = {
    m1_intro: {
      a: { who: 'oma', radio: true, text: "Morning, Sparrow. Bad news first: the solar flare fried every cargo drone in the Kessa system.", next: 'b' },
      b: { who: 'oma', radio: true, text: 'Twelve outposts live on those drones. Water, medicine, parts. Until the relay is fixed, the routes get flown by hand. Yours.', next: 'c' },
      c: { who: 'you', choices: [
        { text: "I've only flown the simulator.", next: 'sim' },
        { text: 'Who needs supplies most?', next: 'most', xp: 10, ask: true },
      ] },
      sim: { who: 'oma', radio: true, text: 'Then you know the trick. You never fly straight out here. Kessa pulls on everything.', next: 'd' },
      most: { who: 'oma', radio: true, text: "Everyone, honestly. The far outposts most of all. The drones always reached them last. Start close, though. Kessa pulls on everything.", next: 'd' },
      d: { who: 'oma', radio: true, text: 'First job: carry a beacon pack to Buoy 7 so the other pilots can navigate. Drag to aim. The dotted line is your future. Make it touch the ring.' },
    },
    m1_buoy: {
      a: { who: 'oma', radio: true, text: 'Buoy 7 is blinking again. Nice flying.', next: 'b' },
      b: { who: 'oma', radio: true, text: 'Next, Ivo Farm needs water. The farm is orbiting, so aim for where it will be, not where it is. Watch the ghost.' },
    },
    m1_farm: {
      a: { who: 'ruth', text: "Sparrow, is it? Four tonnes of water. Bless you. The hydroponics were two days from dry.", next: 'b' },
      b: { who: 'ruth', text: 'Did they send seed stock too? No? Of course not. The manifest never asks.', next: 'c' },
      c: { who: 'you', choices: [
        { text: 'The manifest only said water. Sorry.', next: 'manifest' },
        { text: 'What would help the most next time?', next: 'ask', xp: 10, ask: true },
        { text: "I'll find room for seed on a later run.", next: 'promise', set: { promise: true } },
      ] },
      manifest: { who: 'ruth', text: "It's not your fault. It's just that nobody asks what a farm needs. They count what a farm used.", next: 'end' },
      ask: { who: 'ruth', text: "Seed. Water keeps us alive this month. Seed keeps us alive next year. Tell dispatch that, would you?", next: 'end', do: [{ flag: 'seedNote' }] },
      promise: { who: 'ruth', text: "I'll hold you to that, pilot.", next: 'end' },
      end: { who: 'oma', radio: true, text: 'Good work, Sparrow. Come home. Tomorrow gets harder.' },
    },
    m2_intro: {
      a: { who: 'kofi', radio: true, text: 'Lantern Depot, this is Brine Clinic. We are out of antibiotics. I have four patients who need them this week.', next: 'b' },
      b: { who: 'oma', radio: true, text: "Brine is way out past Maru. Burning straight there takes more fuel than your tanks hold.", next: 'c' },
      c: { who: 'oma', radio: true, text: "So borrow some. Fly close behind Maru while it's moving and its gravity will fling you faster. Real probes do it all the time.", next: 'd' },
      d: { who: 'kofi', radio: true, text: 'One more thing, if you can manage it. Our water filter cracked. The spare is heavy.', next: 'e' },
      e: { who: 'you', choices: [
        { text: 'Medicine only. I need every drop of fuel.', next: 'light' },
        { text: "I'll bring both. I'll fly tighter.", next: 'heavy', set: { filter: true }, do: [{ fuel: -0.8 }], xp: 10 },
        { text: '(Engineering 2) Strip the spare cargo racks, then bring both.', next: 'strip', req: { stat: 'eng', min: 2 }, set: { filter: true }, xp: 10 },
      ] },
      light: { who: 'kofi', radio: true, text: 'Understood. The medicine matters most.', next: 'f' },
      heavy: { who: 'oma', radio: true, text: 'Heavier ship, less fuel to spare. You will have to nail the launch window.', next: 'f' },
      strip: { who: 'oma', radio: true, text: 'Ha. Racks are off, filter is on, and you lost no fuel. Show-off.', next: 'f' },
      f: { branch: [{ ifStat: ['comms', 2], next: 'lin' }, { next: 'g' }] },
      lin: { who: 'lin', radio: true, text: "Sparrow, it's Lin at the relay. I've run Maru's orbit. Your best window opens about five seconds after you start waiting. I marked it on your timer.", next: 'g', do: [{ reveal: 'window' }] },
      g: { who: 'oma', radio: true, text: 'Use the wait control to let Maru swing into place. You also get one course correction mid-flight. Spend it wisely.' },
    },
    m2_brine: {
      a: { branch: [{ if: 'filter', next: 'both' }, { next: 'meds' }] },
      both: { who: 'kofi', text: 'Medicine AND the filter? Sparrow, you just saved this clinic twice.', next: 'c' },
      meds: { who: 'kofi', text: 'The antibiotics. Thank you. The filter can wait for the drones.', next: 'c' },
      c: { who: 'kofi', text: 'Out here we wait weeks for anything. The drones always do the near stations first. We are always last on the list.', next: 'd' },
      d: { who: 'you', choices: [
        { text: 'That schedule should change.', next: 'change', set: { fairness: true } },
        { text: 'Why are the far stations last?', next: 'why', xp: 10, ask: true },
      ] },
      change: { who: 'kofi', text: 'If you ever get a say in it, remember us.' },
      why: { who: 'kofi', text: "Because it's cheapest. Close stations take less fuel, so the numbers always favour them. Nobody meant to forget us. The math did.", do: [{ flag: 'whyLast' }] },
    },
    m3_intro: {
      a: { who: 'lin', radio: true, text: 'Big one, Sparrow. I can bring the drone network back, but I need a new relay core.', next: 'b' },
      b: { who: 'lin', radio: true, text: "Desta has one at her mining rig. Pick it up, then bring it to me at the relay. Mind Kessa's rings. They will shred your hull.", next: 'c' },
      c: { who: 'desta', radio: true, text: "The core's crated and waiting. Fair warning: the way from my rig to the relay goes straight through the old debris field.", next: 'd' },
      d: { who: 'you', choices: [
        { text: "I'll find a way around.", next: 'around' },
        { text: '(Comms 2) You fly out there. Is there a safe lane?', next: 'lane', req: { stat: 'comms', min: 2 }, xp: 15, ask: true },
        { text: 'Any advice for the debris?', next: 'advice', xp: 10, ask: true },
      ] },
      around: { who: 'desta', radio: true, text: 'Going around costs fuel. Your call.', next: 'e' },
      advice: { who: 'desta', radio: true, text: "There's a lane my crew cleared years ago. Hard to see unless you know it. Ask me properly when you get here.", next: 'e' },
      lane: { who: 'desta', radio: true, text: 'There is. My crew cleared it years back. Sending you the coordinates. It will show on your display.', next: 'e', do: [{ reveal: 'corridor' }] },
      e: { branch: [{ ifStat: ['eng', 2], next: 'cell' }, { next: 'f' }] },
      cell: { who: 'desta', radio: true, text: "You look like you can handle a wrench. I'll leave a spare fuel cell with the core. Wire it in yourself.", next: 'f', do: [{ flag: 'spareCell' }] },
      f: { who: 'oma', radio: true, text: 'Last run of the crisis, Sparrow. Bring it home.' },
    },
    m3_rig: {
      a: { who: 'desta', text: 'Right on time. Core is loaded. Careful, it is worth more than both our ships.', next: 'b' },
      b: { branch: [{ if: 'corridorKnown', next: 'known' }, { next: 'q' }] },
      q: { who: 'you', choices: [
        { text: 'About that safe lane through the debris?', next: 'lane', xp: 10, ask: true },
        { text: "I'll manage. Thanks, Desta.", next: 'bye' },
      ] },
      lane: { who: 'desta', text: 'Since you asked properly. The lane is on your display now. Stay inside it and the rocks will not touch you.', next: 'cellq', do: [{ reveal: 'corridor' }] },
      known: { who: 'desta', text: 'You have the lane. Stay inside it.', next: 'cellq' },
      bye: { who: 'desta', text: 'Suit yourself.', next: 'cellq' },
      cellq: { branch: [{ if: 'spareCell', next: 'cell' }, { next: 'end' }] },
      cell: { who: 'narrator', text: 'You wire in the spare fuel cell. Your tanks read fuller than they have all week.', next: 'end', do: [{ fuel: 1.5 }] },
      end: { who: 'desta', text: "You're launching from a moving rig, remember. You start out already flying." },
    },
    ending: {
      a: { who: 'lin', text: 'Core installed. Powering up the relay now.', next: 'b' },
      b: { who: 'narrator', text: 'Across the Kessa system, dozens of cargo drones blink awake and wait for orders.', next: 'c' },
      c: { who: 'lin', text: 'They will follow whatever schedule I give them. You flew every route by hand. You choose.', next: 'd' },
      d: { who: 'you', choices: [
        { text: 'Nearest stations first. Most deliveries, least fuel.', next: 'near', set: { ending: 'near' } },
        { text: 'Whoever needs it most goes first. Ask each station.', next: 'need', set: { ending: 'need' }, ask: true },
        { text: 'A fair rotation. The far stations stop being last.', next: 'fair', set: { ending: 'fair' } },
      ] },
      near: { who: 'lin', text: 'Efficient. More cargo moves every day. Brine will still wait the longest, but it will not wait forever.', next: 'z' },
      need: { who: 'lin', text: 'Then every station gets asked what it needs, not just counted. Ruth will finally get her seed.', next: 'z' },
      fair: { who: 'lin', text: "A rotation. It costs more fuel, and nobody is last forever. Dr. Mensah will like that.", next: 'z' },
      z: { who: 'oma', radio: true, text: 'Sparrow. Come home. You earned it.' },
    },
  };

  /* Tips shown once each, tied to the moment they are useful. */
  const tips = {
    aim: 'Click and drag anywhere to aim. The arrow shows your push. A longer drag means a harder push.',
    line: 'The dotted line shows exactly where you will fly. Gravity bends it toward Kessa. Make it touch the green ring.',
    launch: 'When the line turns green, press Launch (or Space). Missed? Press R to try again. Retries are free.',
    moving: 'Ivo Farm is moving along its orbit. The faint ghost shows where it will be when your path gets closest.',
    ghost: 'Use the arrow keys or the sliders for fine aim. Small changes matter a lot out here.',
    wait: 'Maru moves. Use Wait to let it swing into a better spot before you launch. Real missions call this a launch window.',
    sling: 'Fly just behind a moving moon and its gravity throws you forward. That is a gravity assist.',
    fix: 'Mid-flight, press Correct (C) to pause and fire a small correction burn.',
    rings: "Kessa's ice rings scrape your hull. Your hull bar shows the damage. Fly around them, or through them fast.",
    moving_start: "You are launching from a moving rig, so you start out already flying. Even with no push, your line curves.",
    debris: 'The debris field damages your hull every second you spend in it. A cleared lane runs through it, if someone tells you where.',
    nav: 'Your prediction line only reaches as far as your Navigation skill. Launch, then correct once more of the path appears.',
  };

  /* Skills. Each one changes what you can do, not just a number. */
  const stats = {
    nav: { name: 'Navigation', abbr: 'NAV', ranks: ['7 s of predicted path', '11 s of predicted path', '16 s of path, plus arrival time'], long: 'See further into the future. Your dotted prediction line gets longer, so you can plan slingshots without guessing.' },
    eng: { name: 'Engineering', abbr: 'ENG', ranks: ['Standard tanks', '+20% fuel, -30% hull damage', '+40% fuel, -55% hull damage'], long: 'Bigger tanks and tougher plating. Also unlocks hands-on options, like stripping cargo racks or wiring in spare fuel cells.' },
    comms: { name: 'Comms', abbr: 'COM', ranks: ['Basic radio', 'New dialogue: insider routes and launch windows', '+1 course correction on every flight'], long: 'Ask the right people the right questions. Locals share launch windows and safe lanes that never show on your charts.' },
  };
  const navHorizon = [7, 11, 16];
  const fuelMul = [1, 1.2, 1.4];
  const hazardMul = [1, 0.7, 0.45];

  /* XP needed to reach each level (index = level - 1). Tuned so every player
   * is level 2 after mission 1 and level 3 after mission 2. */
  const levels = [0, 120, 250, 450, 650];
  const xp = { star: 20, mission: 100 };

  return { missions, speakers, dialogues, tips, stats, navHorizon, fuelMul, hazardMul, levels, xp };
});
