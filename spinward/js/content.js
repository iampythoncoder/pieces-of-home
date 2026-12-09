/* SPINWARD — story, crew, levels and dialogue (data only).
 * Every level here is checked by tools/verify.js with the real solver, so
 * any edit that makes a puzzle impossible is caught before it ships. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.SW = root.SW || {}; root.SW.Content = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ANY = 9; // "no limit" for gravity rules

  /* ---------- Crew ----------
   * rules.climbG : highest gravity at which they can climb a ladder
   * rules.maxG   : highest gravity they can be in at all
   * speed        : movement speed in heavy (>=0.6 g), light, and zero gravity */
  const crew = {
    wren: {
      name: 'Wren', role: 'Rescue engineer (you)', initial: 'W', color: '#ffd166', visor: '#2b2d42',
      rules: { climbG: ANY, maxG: ANY }, speed: { heavy: 1, light: 1.1, zero: 0.7 },
      notes: ['New to zero g: bumps into things'], known: true,
    },
    imani: {
      name: 'Imani Okafor', role: 'Chief engineer', initial: 'I', color: '#ff8a5b', visor: '#3a1f14',
      rules: { climbG: 0.6, maxG: ANY }, speed: { heavy: 1, light: 1.5, zero: 2.6 },
      notes: ['Wheelchair user', 'Fastest person aboard in zero g'],
      ability: { label: 'Release clamp', verb: 'Floats up the spine to free a jammed ring' },
    },
    hana: {
      name: 'Dr. Hana Sato', role: 'Botanist', initial: 'H', color: '#7ee0a1', visor: '#12321f',
      rules: { climbG: ANY, maxG: ANY }, speed: { heavy: 1, light: 1.15, zero: 1.2 },
      notes: ['Deaf: needs visual alerts, signs in ASL', 'Reads conduit indicator lights'], known: true,
      ability: { label: 'Read the lights', verb: 'Reveals hidden conduits' },
    },
    teo: {
      name: 'Teo Marquez', role: 'Pilot', initial: 'T', color: '#6cc6ff', visor: '#0d2a3d',
      rules: { climbG: ANY, maxG: ANY }, speed: { heavy: 1.1, light: 1.2, zero: 1.4 },
      notes: ['Stayed behind to help', 'Learned to sign from Hana'], known: true,
    },
    penn: {
      name: 'Dr. Arthur Penn', role: 'Astrophysicist, 74', initial: 'A', color: '#c8a8ff', visor: '#2a1d42',
      rules: { climbG: 0.6, maxG: 0.8 }, speed: { heavy: 0.7, light: 0.85, zero: 1.0 },
      notes: ['Heart condition: no high gravity', 'Has opinions about ladders'],
    },
  };

  /* Messages a crew member gives when a route doesn't work for them. */
  const blocked = {
    wren: { noroute: 'No open route from here yet.', climb: 'Too steep, even for me.', gravity: 'Too heavy in there.' },
    imani: { noroute: 'No open door from here. Turn something.', climb: 'That ladder is in heavy gravity. Find me a ramp, or get me somewhere lighter.', gravity: '' },
    hana: { noroute: '[signs] No way through from here. Try the long way round?', climb: '', gravity: '' },
    teo: { noroute: "Door's not lined up on my end!", climb: '', gravity: '' },
    penn: { noroute: "I don't see a way out of here yet.", climb: 'A ladder, in that gravity? My cardiologist would never forgive you.', gravity: 'The outer deck is a full g. My heart says no, politely.' },
  };

  const arrivals = {
    wren: 'Made it to the outer deck. Hi, Imani.',
    imani: 'Told you. Fastest person on the station.',
    hana: '[signs] Solid floor. Thank you.',
    teo: 'Made it! Now light that beacon.',
    penn: 'Zero g. My heart thanks you. My dignity is still deciding.',
  };

  /* ---------- Chapters ----------
   * Ring 0 is the outer ring. Sector 0 is 12 o'clock, counting clockwise.
   * inner: ports on a ring's inner edge {sector: 'ladder' | 'ramp'}
   * outer: doors on a ring's outer edge that accept those ports
   * walls: bulkhead between sector b and b+1
   * conduits: radial power conduits; consumers: things that need power */
  const chapters = [
    {
      id: 'ch1', num: 1, title: 'First Spin', place: 'Docking Wheel',
      blurb: 'Chief Engineer Imani Okafor is stranded on the outer deck.',
      station: {
        hub: { hatches: [0], outlets: [] },
        rings: [
          { name: 'Outer deck', inner: { 3: 'ladder', 5: 'ramp' }, sealed: [5], walls: [1, 5], rot: 1,
            rooms: [{ s: 4, label: 'Engineering' }, { s: 0, label: 'Cargo' }] },
          { name: 'Middle deck', inner: { 0: 'ladder', 4: 'ramp' }, sealed: [4], outer: [2, 6], walls: [6], rot: 3,
            rooms: [{ s: 2, label: 'Crew quarters' }] },
          { name: 'Inner deck', inner: { 0: 'ladder' }, outer: [4], rot: 1,
            rooms: [{ s: 4, label: 'Galley' }] },
        ],
      },
      crewStart: { wren: { k: 'hub' }, imani: { k: 0, s: 4 } },
      team: [],
      intro: 'prologue',
      stages: [
        {
          id: '1a',
          goals: [{ type: 'at', crew: 'wren', target: { crew: 'imani' }, label: 'Line up a route to Imani, then send Wren' }],
          tips: ['drag', 'bridge', 'send'],
          complete: 'ch1_meet',
        },
        {
          id: '1b',
          goals: [{ type: 'at', crew: 'imani', target: 'hub', label: 'Get Imani to the hub dock' }],
          followers: ['wren'],
          tips: ['rules'],
          complete: 'ch1_done',
        },
      ],
    },
    {
      id: 'ch2', num: 2, title: 'The Greenhouse', place: 'Garden Wheel',
      blurb: 'Dr. Hana Sato never heard the evacuation alarm.',
      station: {
        hub: { hatches: [2, 6], outlets: [1, 4, 6] },
        rings: [
          { name: 'Outer deck', inner: { 0: 'ramp', 2: 'ramp' }, walls: [3, 7], rot: 0,
            rooms: [{ s: 1, label: 'Water tanks' }, { s: 5, label: 'Storage' }] },
          { name: 'Greenhouse', inner: { 0: 'ladder' }, outer: [4, 6], walls: [1, 5], rot: 5, despun: true, motor: 'motor',
            consumers: [
              { id: 'motor', s: 2, kind: 'motor', label: 'Spin motor' },
              { id: 'alert', s: 5, kind: 'alert', label: 'Visual alert' },
              { id: 'vault', s: 7, kind: 'vault', label: 'Seed vault' },
            ],
            rooms: [{ s: 3, label: 'Greenhouse' }], greenhouse: [2, 3, 4, 5] },
          { name: 'Inner deck', inner: { 0: 'ramp' }, outer: [1], rot: 4, jammed: true,
            conduits: [0, 3, 5, { s: 6, hidden: true }] },
        ],
      },
      crewStart: { hana: { k: 1, s: 3 } },
      team: ['imani'],
      intro: 'ch2_intro',
      stages: [
        {
          id: '2a',
          goals: [
            { type: 'free', ring: 2, label: "Use Imani's ability to release the inner clamp" },
            { type: 'powered', id: 'motor', label: 'Power the greenhouse spin motor' },
            { type: 'powered', id: 'alert', orFlag: 'hanaSigned', label: 'Power the visual alert strip', flagLabel: 'Signal Hana (you can sign to her)' },
            { type: 'powered', id: 'vault', label: 'Keep the seed vault powered' },
          ],
          unjam: [{ ring: 2, by: 'imani' }],
          tips: ['power', 'hidden'],
          complete: 'ch2_hana',
        },
        {
          id: '2b',
          goals: [{ type: 'at', crew: 'hana', target: 'hub', label: 'Get Hana to the hub' }],
          constraints: [{ type: 'keepPowered', id: 'vault', label: 'Seed vault must stay powered' }],
          tips: ['longway'],
          complete: 'ch2_done',
        },
      ],
    },
    {
      id: 'ch3', num: 3, title: 'Storm over Veyra', place: 'Observatory Wheel',
      blurb: 'The beacon is dark, and two people still need a way out.',
      storm: true,
      station: {
        hub: { hatches: [2, 5], outlets: [0, 1, 6] },
        rings: [
          { name: 'Outer deck', inner: { 3: 'ramp', 4: 'ramp' }, walls: [0, 4], rot: 5,
            consumers: [{ id: 'beacon', s: 0, kind: 'beacon', label: 'Rescue beacon', hidden: true }],
            rooms: [{ s: 3, label: 'Observatory' }] },
          { name: 'Middle deck', inner: { 1: 'ramp', 2: 'ladder' }, outer: [0, 5], walls: [3], rot: 2,
            conduits: [5, { s: 7, hidden: true }],
            consumers: [{ id: 'medbay', s: 4, kind: 'medbay', label: 'Medbay' }],
            rooms: [{ s: 5, label: 'Medbay' }] },
          { name: 'Inner deck', inner: { 0: 'ladder', 7: 'ramp' }, outer: [4, 7], walls: [0], rot: 5,
            conduits: [1, { s: 3, hidden: true }, 7] },
        ],
      },
      crewStart: { teo: { k: 0, s: 4 }, penn: { k: 1, s: 4 } },
      team: ['imani', 'hana'],
      intro: 'ch3_intro',
      stages: [
        {
          id: '3',
          goals: [
            { type: 'at', crew: 'penn', target: 'hub', label: 'Get Dr. Penn to the hub' },
            { type: 'at', crew: 'teo', target: 'hub', label: 'Get Teo to the hub' },
            { type: 'powered', id: 'beacon', label: 'Power the rescue beacon' },
            { type: 'launched', label: 'Launch the beacon' },
          ],
          constraints: [{ type: 'keepPowered', id: 'medbay', unlessAt: 'penn', label: 'Medbay must stay powered until Dr. Penn is clear' }],
          tips: ['order'],
          complete: 'ending',
        },
      ],
    },
  ];

  /* ---------- Dialogue ----------
   * A node: {who, text, next} or {who, text, choices:[...]} or {branch:[...]}.
   * choice: {text, next, xp, ask (counts as asking first), req:{stat,min}, set:{flag:true}, do:[...]}
   * do actions: {reveal: crewId}, {event: name}, {flag: name}, {bypass: consumerId} */
  const dialogues = {
    prologue: {
      a: { who: 'cairn', text: 'Docking complete. Welcome aboard Halcyon Station, Rescue Engineer Wren.', next: 'b' },
      b: { who: 'cairn', text: 'Evacuation status: complete. Forty-one of forty-one Standard Crew Profile personnel departed by escape pod.', next: 'c' },
      c: { who: 'wren', choices: [
        { text: 'Then who sent the distress call?', next: 'd' },
        { text: 'Is anyone still aboard?', next: 'd' },
      ] },
      d: { who: 'cairn', text: 'Personnel outside the Standard Crew Profile remain aboard: three. Pilot Marquez also declined evacuation.', next: 'e' },
      e: { who: 'cairn', text: 'No evacuation routes were computed for them.', next: 'f' },
      f: { who: 'wren', choices: [
        { text: 'Why not?', next: 'g' },
        { text: "What's the Standard Crew Profile?", next: 'g' },
      ] },
      g: { who: 'cairn', text: 'The profile can climb a ladder at one g and hear a siren. Routes are computed for the profile.', next: 'h' },
      h: { who: 'imani', radio: true, text: '...hello? Whoever just docked: this is Chief Engineer Okafor, outer deck. I could use a hand. Or a ramp.', next: 'i' },
      i: { who: 'cairn', text: 'The lockdown left the rings out of alignment. You may turn them from the hub terminal. Each turn draws on life-support reserve.' },
    },

    ch1_meet: {
      a: { who: 'imani', text: "Well. An actual rescuer. I'm Imani, chief engineer. I keep this place spinning. Usually.", next: 'b' },
      b: { who: 'imani', text: "Micrometeors hit us. CAIRN sealed the decks and opened its 'standard' routes: ladders and a siren. I watched the pods launch from that window.", next: 'c' },
      c: { who: 'wren', choices: [
        { text: "Let's go. Can you climb back the way I came?", next: 'assume' },
        { text: 'How do we get you to the dock? What works for you?', next: 'ask', xp: 10, ask: true },
      ] },
      assume: { who: 'imani', text: 'Up a ladder? In a full g? Not in this chair, and not today.', next: 'assume2' },
      assume2: { who: 'wren', choices: [{ text: "You're right. What do you need?", next: 'ask', xp: 5, ask: true }] },
      ask: { who: 'imani', text: 'Ramps on the heavy decks. Somewhere lighter than about 0.6 g, I can pull myself up any ladder.', next: 'ask2', do: [{ reveal: 'imani' }] },
      ask2: { who: 'imani', text: "And the hub is zero g. Up there, I'm the fastest person on this station.", next: 'ask3' },
      ask3: { who: 'imani', text: 'There are service ramps on the outer and middle decks. CAIRN sealed them. Give me a second...', next: 'ask4', do: [{ event: 'unseal' }] },
      ask4: { who: 'imani', text: "...there. Unsealed. Line them up and I'll handle the rest." },
    },

    ch1_done: {
      a: { who: 'cairn', text: 'Personnel Okafor has reached the dock. Updating evacuation records.', next: 'b' },
      b: { who: 'imani', text: "Don't update anything yet. There are still people this station forgot." },
    },

    ch2_intro: {
      a: { who: 'imani', text: 'Next wheel is the garden. Dr. Hana Sato is in the greenhouse.', next: 'b' },
      b: { who: 'imani', text: "The lockdown cut the greenhouse spin motor. That whole ring is floating. Water, soil, seedlings, everything.", next: 'c' },
      c: { who: 'imani', text: "And Hana is Deaf. CAIRN's evacuation alarm was a siren. She never got the warning.", next: 'd' },
      d: { who: 'wren', choices: [
        { text: 'So the alarm only worked for people who can hear it.', next: 'alert' },
        { text: 'I know some sign language. If she can see me through the glass, I can talk to her.', next: 'sign', req: { stat: 'comms', min: 2 }, xp: 15, set: { hanaSigned: true } },
      ] },
      alert: { who: 'imani', text: 'Exactly. Power the visual alert strip and she will see the signal.', next: 'e' },
      sign: { who: 'imani', text: "Then we don't need the alert strip, just her attention. Nice.", next: 'e' },
      e: { who: 'imani', text: 'The seed vault is on the same circuit. Four thousand species from Earth. Keep it powered.', next: 'f' },
      f: { who: 'imani', text: 'And the inner ring is clamped. I can float up the spine and free it. Zero g is my element.', next: 'g' },
      g: { who: 'cairn', text: 'Reactor outlets are fixed in the hub. Power travels outward only through conduits that line up.' },
    },

    ch2_hana: {
      a: { branch: [{ if: 'hanaSigned', next: 'signed' }, { next: 'strip' }] },
      strip: { who: 'narrator', text: 'The alert strip floods the greenhouse with pulsing amber light. A figure looks up from between the seedlings.', next: 'strip2' },
      strip2: { who: 'hana', text: 'I SEE THE ALERT. WHO IS THIS?', typed: true, next: 'q' },
      signed: { who: 'narrator', text: 'You catch Hana\'s eye through the greenhouse glass and sign: hello.', next: 'signed2' },
      signed2: { who: 'hana', signing: true, text: 'You sign? Okay. Okay. Who are you?', next: 'q' },
      q: { who: 'wren', choices: [
        { text: 'Are you hurt? What do you need?', next: 'need', xp: 10, ask: true },
        { text: 'Follow the evacuation route.', next: 'route' },
        { text: "(signing) I'm Wren. I came back for you.", next: 'back', req: { stat: 'comms', min: 2 }, xp: 15, ask: true },
      ] },
      need: { who: 'hana', text: 'Not hurt. Angry. Get me to the spine, and keep the seed vault powered while you do it.', next: 'lights' },
      route: { who: 'hana', text: "CAIRN's route? A siren and a ladder. I'll follow YOUR route, if you build one.", next: 'lights' },
      back: { who: 'hana', signing: true, text: 'Nobody came back for me when the siren went. Thank you. Let\'s go.', next: 'lights' },
      lights: { who: 'hana', text: 'One more thing. Every conduit on this station has an indicator light. I read them all the time. Nobody else bothers.', do: [{ flag: 'hanaLights' }] },
    },

    ch2_done: {
      a: { who: 'hana', signing: true, text: 'The vault is holding. Four thousand species, still cold.', next: 'b' },
      b: { who: 'imani', text: 'Welcome to the spine, doctor.', next: 'c' },
      c: { who: 'cairn', text: 'Updating records. Non-standard personnel remaining aboard: one.', next: 'd' },
      d: { who: 'hana', signing: true, text: "And Teo. He's Standard Profile, so CAIRN doesn't count him. He stayed behind for us.", next: 'e' },
      e: { who: 'imani', text: "He's at the observatory, trying to fix the beacon." },
    },

    ch3_intro: {
      a: { who: 'cairn', text: 'Warning: electrical storm on Veyra. Long-range communications offline.', next: 'b' },
      b: { who: 'imani', text: "That's the beacon down. Without it, the rescue ship has no idea where we are.", next: 'c' },
      c: { who: 'narrator', text: 'Through the observatory glass, Teo Marquez waves both arms, then starts signing.', next: 'd' },
      d: { who: 'hana', signing: true, text: 'He learned on night shifts. I taught him.', next: 'e' },
      e: { who: 'wren', choices: [
        { text: 'I can read him myself.', next: 'teoDirect', req: { stat: 'comms', min: 2 }, xp: 15 },
        { text: 'Hana, what is he saying?', next: 'teoRelay', xp: 5, ask: true },
      ] },
      teoDirect: { who: 'teo', signing: true, text: 'Hey, rescuer! The beacon coupling is on the outer deck, past the bulkhead. It needs reactor power.', next: 'f', do: [{ event: 'revealBeacon' }] },
      teoRelay: { who: 'hana', signing: true, text: 'He says the beacon coupling is on the outer deck, past the bulkhead. It needs reactor power.', next: 'f', do: [{ event: 'revealBeacon' }] },
      f: { who: 'teo', signing: true, text: "And Arthur's in the medbay. Keep his power on until he's clear.", next: 'g' },
      g: { who: 'penn', radio: true, text: 'Arthur Penn, medbay intercom. Seventy-four years old, and my heart files a complaint above about 0.8 g.', next: 'h' },
      h: { who: 'wren', choices: [
        { text: "Hang on. We'll move fast.", next: 'fast' },
        { text: 'What kind of route works for you?', next: 'pennAsk', xp: 10, ask: true },
      ] },
      fast: { who: 'penn', radio: true, text: 'Fast is fine. Heavy is not. You will see what I mean.', next: 'i' },
      pennAsk: { who: 'penn', radio: true, text: 'Keep me off the outer deck. That is a full g. And no ladders in the heavy rings. Below 0.6 g, I can manage.', next: 'i', do: [{ reveal: 'penn' }] },
      i: { branch: [{ ifStat: ['per', 2], next: 'perSees' }, { next: 'lightsQ' }] },
      perSees: { who: 'hana', signing: true, text: 'You already spotted the hidden conduits? Good eyes. Most people never look.', next: 'eng', do: [{ event: 'revealHidden' }] },
      lightsQ: { who: 'hana', signing: true, text: "Want me to read the conduit lights? Some of them don't show on your display.", next: 'lightsC' },
      lightsC: { who: 'wren', choices: [
        { text: 'Yes. What do you see?', next: 'lightsYes', xp: 10, ask: true },
        { text: "I'll manage.", next: 'eng' },
      ] },
      lightsYes: { who: 'hana', signing: true, text: 'Two hidden conduits. I marked them for you.', next: 'eng', do: [{ event: 'revealHidden' }] },
      eng: { branch: [{ ifStat: ['eng', 2], next: 'engQ' }, { next: 'end' }] },
      engQ: { who: 'imani', text: 'You have the hands for it. Want to patch the beacon into the emergency cell? Then it powers itself.', next: 'engC' },
      engC: { who: 'wren', choices: [
        { text: 'Do it. Patch the beacon.', next: 'engYes', xp: 15 },
        { text: "Let's route reactor power instead.", next: 'end' },
      ] },
      engYes: { who: 'imani', text: 'Clean patch. The beacon has its own power now. Just get everyone to the hub.', next: 'end', do: [{ bypass: 'beacon' }] },
      end: { who: 'cairn', text: 'Medbay life support is on reactor power. Interruption is not recommended while Dr. Penn is inside.' },
    },

    ending: {
      a: { who: 'kestrel', radio: true, text: 'Halcyon, this is rescue ship Kestrel. We have your beacon. Counting... five people aboard?', next: 'b' },
      b: { who: 'imani', text: 'Five. Every single one.', next: 'c' },
      c: { who: 'cairn', text: 'All personnel accounted for. Shall I file this incident under the Standard Crew Profile?', next: 'd' },
      d: { who: 'wren', choices: [
        { text: 'Delete the Standard Crew Profile.', next: 'del' },
        { text: 'Rewrite it: ask every person what they need.', next: 'rew', ask: true },
      ] },
      del: { who: 'cairn', text: 'Profile deleted. New rule: compute a route for every person aboard.', next: 'e' },
      rew: { who: 'cairn', text: 'Profile rewritten. New rule: ask first. Then compute a route for every person aboard.', next: 'e' },
      e: { who: 'hana', signing: true, text: 'And make the alarms flash.', next: 'f' },
      f: { who: 'cairn', text: 'Visual alerts added to every deck.', next: 'g' },
      g: { who: 'penn', text: 'Not bad for a station that thought ladders were universal.' },
    },
  };

  const speakers = {
    cairn: { name: 'CAIRN', sub: 'Station AI', color: '#9fb4c7' },
    narrator: { name: '', sub: '', color: '#9fb4c7' },
    wren: { name: 'Wren', sub: 'You', color: crew.wren.color },
    imani: { name: 'Imani Okafor', sub: 'Chief engineer', color: crew.imani.color },
    hana: { name: 'Dr. Hana Sato', sub: 'Botanist', color: crew.hana.color },
    teo: { name: 'Teo Marquez', sub: 'Pilot', color: crew.teo.color },
    penn: { name: 'Dr. Arthur Penn', sub: 'Astrophysicist', color: crew.penn.color },
    kestrel: { name: 'Kestrel', sub: 'Rescue ship', color: '#ffd166' },
  };

  /* Tutorial and context tips, shown once each. */
  const tips = {
    drag: 'Drag a ring to turn it. You can also click a ring, or press 1–3 to pick one and Q / E to turn it. Each turn uses 1 unit of reserve.',
    bridge: 'Doorways connect when they line up across the gap between rings. A bright bridge means they are connected.',
    send: "Route open! Press Send on Wren's card, or press Space.",
    rules: "Imani's card shows which routes work for her. Ladders in heavy gravity won't.",
    power: 'Glowing lines are live power. A system lights up when live power reaches it from the hub.',
    hidden: 'A hidden conduit just lit up. Higher Perception, or a friend who reads the indicator lights, reveals these ahead of time.',
    hiddenSeen: 'Perception: you can see a hidden conduit (dashed outline).',
    longway: "Hana's section of the greenhouse has no hatch inward. Maybe the long way round, through the outer deck?",
    order: 'Order matters. Who needs the medbay powered, and who can go first?',
    ability: "Imani's card has an ability button. Use it to release the clamp.",
  };

  /* Level-up thresholds (total XP needed to reach level index+1). */
  // Tuned so every player is level 2 after chapter 1 and level 3 after
  // chapter 2, however many bonus XP they earn: build choices stay real.
  const levels = [0, 120, 250, 400, 560, 750];

  return { crew, blocked, arrivals, chapters, dialogues, speakers, tips, levels, ANY };
});
