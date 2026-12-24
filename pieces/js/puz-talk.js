/* PIECES OF HOME — puzzle data. Merged into SG.World.puzzles by puzzles.js.
 * Conversation puzzles: facts, evidence and rules. The spoken lines are in content.js, the
 * screens in play-talk.js. `rules` (not a puzzle, so it's hidden from the merge) decides what
 * counts as right; the game and tools/verify.js both use it:
 *   init(opt) → state · moves(state) → every answer you could give · play(state, move) → { ok, line }
 *   ok: true (right), false (wrong: costs patience and a star), null (a fair thought, no cost) */
(function (root, factory) {
  const D = factory();
  if (typeof module === 'object' && module.exports) module.exports = D;
  else { root.SG = root.SG || {}; (root.SG.PuzzleData = root.SG.PuzzleData || {}).talk = D; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const RAD = Math.PI / 180;

  /* ================= THE COUNCIL =================
   * Eight places, four needs. Outlines are [lon, lat]; plates that touch share corners. */
  const council = {
    needs: {
      tomas: { fact: 'soil', card: 'Deep, rich soil to farm' },
      pip: { fact: 'river', card: 'A big freshwater river' },
      reyes: { fact: 'touch', card: 'Shares an edge with a blue piece' },
      oduya: { fact: 'flat', card: 'Flat, dry ground for shuttles' },
    },
    restored: [
      { name: 'Iceland', at: [-19, 65], poly: [[-26, 62], [-27, 67], [-19, 69], [-11, 67], [-12, 62]] },
      { name: 'Britain', at: [-5, 57], poly: [[-12, 49], [-12, 60], [-3, 62], [5, 60], [6, 53], [2, 50]] },
      { name: 'East Africa', at: [43, -14], poly: [[29, -3], [34, 4], [42, 4], [50, 11], [54, 6], [52, -10], [53, -27], [42, -28], [33, -16], [29, -8]] },
    ],
    regions: {
      sahara: { name: 'Sahara', at: [2, 24], poly: [[27, 16], [27, 22], [29, 32], [12, 33], [-8, 30], [-15, 22], [-15, 17], [10, 15]], soil: 0, river: 0, flat: 1,
        text: { soil: 'Sand, gravel and bare rock', river: 'None. It hardly ever rains', flat: 'Huge open plains' } },
      nile: { name: 'Nile', at: [31, 23], poly: [[29, -3], [34, 4], [33, 12], [37, 20], [35, 31], [29, 32], [27, 22], [27, 8], [26, 1]], soil: 1, river: 1, flat: 1,
        text: { soil: 'Dark, deep mud laid down by floods', river: 'The Nile, longest in Africa', flat: 'Flat along the river' } },
      ethiopia: { name: 'Ethiopia', at: [41, 10], poly: [[34, 4], [33, 12], [37, 17], [43, 13], [50, 11], [42, 4]], soil: 1, river: 1, flat: 0,
        text: { soil: 'Rich and dark, from old volcanoes', river: 'The Blue Nile starts here', flat: 'Steep mountains, deep gorges' } },
      congo: { name: 'Congo', at: [19, -2], poly: [[29, -8], [29, -3], [26, 1], [24, 7], [16, 6], [10, 3], [11, -6], [18, -10]], soil: 0, river: 1, flat: 1,
        text: { soil: 'Thin. Rain has washed the goodness out', river: 'The Congo, deepest in the world', flat: 'A wide, low basin' } },
      denmark: { name: 'Denmark', at: [17, 55], poly: [[5, 60], [6, 53], [13, 51], [23, 53], [23, 58], [13, 61]], soil: 1, river: 0, flat: 1,
        text: { soil: 'Good farmland left by the ice age', river: 'Only small streams', flat: 'Low and flat' } },
      andes: { name: 'Andes', at: [-72, -14], poly: [[-81, -3], [-78, 8], [-70, 9], [-71, -6], [-63, -18], [-65, -36], [-72, -36], [-72, -19], [-79, -10]], soil: 1, river: 1, flat: 0,
        text: { soil: 'Good, on steps cut by farmers', river: 'The Amazon starts here', flat: 'Peaks nearly 7 km high' } },
      mississippi: { name: 'Mississippi', at: [-91, 38], poly: [[-98, 29], [-98, 45], [-90, 47], [-82, 40], [-87, 29]], soil: 1, river: 1, flat: 1,
        text: { soil: 'Deep, dark prairie soil', river: 'The Mississippi, wide and slow', flat: 'Flat for hundreds of kilometres' } },
      pacific: { name: 'Pacific floor', at: [-117, -18], poly: [[-131, -6], [-104, -6], [-103, -32], [-131, -32]], soil: 0, river: 0, flat: 0,
        text: { soil: 'Cold mud under the sea', river: 'None. Salt water everywhere', flat: 'No dry ground: it’s 4 km down' } },
    },
    answer: 'nile',
  };
  /* Two plates touch when they share an edge (two corners or more) on the map. */
  const share = (a, b) => a.filter(p => b.some(q => p[0] === q[0] && p[1] === q[1])).length >= 2;
  council.touches = r => council.restored.some(s => share(council.regions[r].poly, s.poly));
  council.breaks = (r, who) => who === 'reyes' ? !council.touches(r) : !council.regions[r][council.needs[who].fact];
  council.left = st => Object.keys(council.regions).filter(r => !st.out[r]);
  council.init = () => ({ out: {}, said: {}, n: 0 });
  council.moves = st => council.left(st).flatMap(r => Object.keys(council.needs).map(who => ({ r, who })));
  council.play = (st, m) => {
    const k = m.r + '_' + m.who;
    if (st.said[k]) return { ok: null, line: 'said' };
    if (council.breaks(m.r, m.who)) { st.out[m.r] = m.who; return { ok: true, line: 'x_' + k }; }
    st.said[k] = true; st.n++;
    return { ok: false, line: `no_${m.who}_${st.n % 2 + 1}` };
  };
  council.done = st => council.left(st).length === 1;

  /* ================= MOON MINERS =================
   * Round 1: a crater floor stays dark if the Sun never climbs above its rim.
   * lat: degrees from the equator. ratio: depth ÷ width (0.2 is typical of real craters). */
  const miners = {
    craters: {
      a: { name: 'Equator', sub: 'deep', lat: 0, ratio: 0.33 },
      b: { name: 'Halfway up', sub: 'deep', lat: 45, ratio: 0.22 },
      c: { name: 'Near the pole', sub: 'wide, shallow', lat: 80, ratio: 0.06 },
      d: { name: 'Near the pole', sub: 'deep', lat: 86, ratio: 0.22 },
      e: { name: 'Far north', sub: 'deep', lat: 62, ratio: 0.18 },
    },
    order: ['c', 'a', 'd', 'e', 'b'],
    /* Day 0 is sunrise, day 7 noon, day 14 sunset, then two weeks of night. (A lunar day is 29.5 days; 28 keeps the dial simple.) */
    sun: (lat, day) => Math.asin(Math.cos(lat * RAD) * Math.cos((day / 14 * 180 - 90) * RAD)) / RAD,
    lit: (c, day) => { const e = miners.sun(c.lat, day); return e > 0 && Math.tan(e * RAD) > 2 * c.ratio; },
    everLit: c => { for (let d = 0; d <= 28; d += 0.1) if (miners.lit(c, d)) return true; return false; },
    temp: (c, day) => miners.lit(c, day) ? Math.round(-60 + 180 * Math.sin(miners.sun(c.lat, day) * RAD)) : miners.everLit(c) ? -170 : -230,
    iceMax: -160,
    /* Round 2: the Moon is 384,400 km away; radio covers 299,792 km a second. */
    oneWay: 384400 / 299792,
    dial: { min: 0, max: 10, lo: 1.1, hi: 1.5 },
    /* Round 3: what each thing does to a crater in 100 million years (1 = wiped away). */
    forces: {
      sunlight: { name: 'Sunlight', icon: '☀', wear: 0 },
      rain: { name: 'Rain and rivers', icon: '☂', wear: 0.75 },
      gravity: { name: 'Stronger gravity', icon: '⇩', wear: 0 },
      wind: { name: 'Wind', icon: '≋', wear: 0.45 },
      magnet: { name: 'Magnetic field', icon: '⊕', wear: 0 },
      plates: { name: 'Moving plates', icon: '⇄', wear: 0.9 },
    },
    init: o => ({ round: 1, last: 3, free: o && o.free ? 'rain' : null }),   // free: Bram gives you one of the three
    moves: st => st.round === 1 ? miners.order.slice() : st.round === 2 ? Array.from({ length: 101 }, (_, i) => i / 10)
      : (ks => ks.flatMap((a, i) => ks.slice(i + 1).flatMap((b, j) => ks.slice(i + j + 2).map(c => [a, b, c]))))(Object.keys(miners.forces)).filter(m => !st.free || m.includes(st.free)),
    play: (st, m) => {
      let ok, line;
      if (st.round === 1) { const c = miners.craters[m]; ok = !miners.everLit(c); line = ok ? 'r1yes' : c.lat > 75 ? 'r1shallow' : 'r1no'; }
      else if (st.round === 2) { const d = miners.dial; ok = m >= d.lo && m <= d.hi; line = ok ? 'r2yes' : m >= 2.3 && m <= 2.9 ? 'r2echo' : m < 0.3 ? 'r2zero' : m < d.lo ? 'r2fast' : 'r2slow'; }
      else { ok = m.length === 3 && m.every(k => miners.forces[k].wear > 0); line = ok ? 'r3yes' : 'r3no'; }
      if (ok) st.round = st.round >= st.last ? 9 : st.round + 1;
      return { ok, line };
    },
    done: st => st.round === 9,
  };

  /* ================= SALVAGE CLAIM =================
   * g: weight. ml: size, measured in water. mag: 0 none, 1 weak, 2 pulls, 3 pulls hard. */
  const salvage = {
    samples: {
      shard: { name: 'Shard chip', g: 270, ml: 100, mag: 0, lens: 'Pale crystals: granite', look: 'granite' },
      black: { name: 'Black rock', g: 640, ml: 200, mag: 2, lens: 'Fine dark grains: basalt', look: 'basalt' },
      cubes: { name: 'Shiny rock', g: 375, ml: 50, mag: 0, lens: 'Tiny cubes: lead ore', look: 'lead' },
      speck: { name: 'Speckled rock', g: 350, ml: 100, mag: 1, lens: 'Round beads: stony meteorite', look: 'beads' },
      dull: { name: 'Dull lump', g: 390, ml: 50, mag: 3, lens: 'Criss-cross metal bands', look: 'iron' },
      white: { name: 'White rock', g: 90, ml: 100, mag: 0, lens: 'Trapped bubbles: ice', look: 'ice' },
    },
    cols: { g: 'Weight', ml: 'Size', dens: 'Each mL weighs', mag: 'Magnet', lens: 'Under the lens' },
    magText: ['No pull', 'Weak pull', 'Pulls', 'Pulls hard'],
    density: s => Math.round(s.g / s.ml * 10) / 10,
    /* Marlo's four doubts, and the test results that settle each one. */
    asks: [
      { id: 'q1', short: 'Prove the shard isn’t full of iron', ok: (r, c) => r === 'shard' && (c === 'dens' || c === 'mag' || c === 'lens') },
      { id: 'q2', short: 'Point to the rock that IS iron', ok: r => r === 'dull', free: true },
      { id: 'q3', short: 'Prove it isn’t just lead', ok: (r, c) => r === 'dull' && (c === 'mag' || c === 'lens') },
      { id: 'q4', short: 'Prove it isn’t magnetic basalt', ok: (r, c) => r === 'dull' && (c === 'dens' || c === 'lens') },
    ],
    init: o => ({ asks: [0, 1, 2, 3].filter(i => !(o && o.law && i === 0)), at: 0, used: {} }),
    ask: st => salvage.asks[st.asks[st.at]],
    moves: () => Object.keys(salvage.samples).flatMap(r => Object.keys(salvage.cols).map(c => ({ r, c }))),
    play: (st, m) => {
      const q = salvage.ask(st), k = m.r + '_' + m.c;
      if (st.used[k]) return { ok: null, line: 'used' };
      if (q.ok(m.r, m.c)) { if (!q.free) st.used[k] = true; st.at++; return { ok: true, line: q.id + 'yes' }; }
      let line = q.id + 'no';
      if (q.id === 'q2') line = m.r === 'shard' ? 'q2shard' : m.r === 'cubes' ? 'q2lead' : m.r === 'black' ? 'q2black' : 'q2no';
      else if (m.c === 'g' && m.r === (q.id === 'q1' ? 'shard' : 'dull')) line = 'weight';
      return { ok: false, line };
    },
    done: st => st.at >= st.asks.length,
  };

  /* ================= WHO CUT THE BEACON? =================
   * Cards are what people said (who) and what the ship recorded (room). */
  const beacon = {
    cards: {
      rook: { who: 'rook', head: 'Rook says', text: 'I was asleep in our cabin all night.' },
      tamsin: { who: 'tamsin', head: 'Tamsin says', text: 'I was in the engine room all night, restarting the pump by hand.' },
      juno1: { who: 'juno', head: 'Juno says', text: 'I was in the galley baking bread all night.' },
      juno2: { who: 'juno', head: 'Juno says', text: 'Rook’s snoring in our cabin kept me awake for hours.' },
      hatch: { room: 'hatch', head: 'Beacon log', text: 'Switched off by hand at 02:40, at the hatch beside the galley.' },
      pump: { room: 'engine', head: 'Engine log', text: 'Pump restarted by hand at 02:31, 02:38 and 02:47.' },
      walk: { room: 'walk', head: 'Deck plan', text: 'Engine room to the hatch: a 5-minute walk each way.' },
      air: { room: 'cabin', head: 'Cabin air log', text: 'One person breathing, 23:00 to 05:00. Never two.' },
      oven: { room: 'galley', head: 'Oven log', text: 'Switched off at 20:15. Stone cold all night.' },
    },
    rooms: { engine: 'Engine room', walk: 'Long corridor', cabin: 'Cabin', galley: 'Galley', hatch: 'Beacon hatch' },
    /* 'agree' clears someone; 'clash' puts a hole in a story. Juno's story needs two holes. */
    agree: { 'air+rook': 'rook', 'pump+tamsin': 'tamsin' },
    clash: { 'juno1+juno2': 'juno', 'juno1+oven': 'juno', 'air+juno2': 'juno' },
    /* Fair thoughts that don't settle anything: a nudge, no cost. */
    fair: { 'agree:juno2+rook': 'f_snore', 'agree:pump+walk': 'f_walk', 'agree:tamsin+walk': 'f_walk', 'agree:air+juno1': 'f_air', 'agree:hatch+juno1': 'f_near', 'clash:hatch+juno1': 'f_near', 'agree:hatch+walk': 'f_walk' },
    key: (a, b) => [a, b].sort().join('+'),
    init: o => ({ clear: {}, holes: o && o.hole ? ['bread'] : [], said: {} }),
    moves: () => { const ks = Object.keys(beacon.cards); return ks.flatMap((a, i) => ks.slice(i + 1).flatMap(b => [{ a, b, kind: 'agree' }, { a, b, kind: 'clash' }])); },
    play: (st, m) => {
      const k = beacon.key(m.a, m.b), id = m.kind + ':' + k;
      if (st.said[id]) return { ok: null, line: 'said' };
      st.said[id] = true;
      if (beacon.fair[id]) return { ok: null, line: beacon.fair[id] };
      const who = beacon[m.kind][k];
      if (!who) return { ok: false, line: m.kind === 'clash' ? 'noclash' : 'noagree' };
      if (m.kind === 'agree') st.clear[who] = true; else st.holes.push(k);
      return { ok: true, who, line: (m.kind === 'agree' ? 'ok_' : 'x_') + k.replace('+', '_') };
    },
    done: st => !!(st.clear.rook && st.clear.tamsin && st.holes.length >= 2),
  };

  const D = {
    council: {
      name: 'The Council', home: 'The Nile', type: 'talk', kind: 'Social', at: { x: 430, z: -290 }, scene: 'council',
      brief: 'Four people, four needs, eight places. Find the one region everyone can accept.',
      intro: ['oduya', 'The council can’t agree which region to restore next. Ask each of us what we need, then cross places off until one is left.'], aim: 'Find the region everyone can accept',
      stars: { mistakes: true }, note: 'dart',
      hints: ['Ask all four people first. Then pick a place on the map and read its card.',
        'Each place fails somebody. Thin soil fails Tomas, small streams fail Pip, steep ground fails Oduya.',
        'Dr Reyes needs a shared edge. Look for places whose border doesn’t run along anything blue: the Americas, the Pacific and the Sahara.'],
    },
    miners: {
      name: 'Moon Miners', type: 'talk', kind: 'Social', at: { x: 1460, z: -760 }, scene: 'miners',
      brief: 'Ice miners hauled in a piece of Earth. Pass Bram’s three Moon tests to win it back.',
      intro: ['bram', 'So you’re the tug pilot. Want that rock back? Show me you know the Moon.'], aim: 'Pass Bram’s tests to win the piece',
      stars: { mistakes: true }, note: 'moonice',
      hints: ['Slide the Sun through the whole month and watch each crater floor. Ice needs one that never warms up.',
        'A shallow crater can’t hide its floor, even near the pole.'],
      hints2: ['Send a ping and stop the clock when it comes back. The ping goes there AND back.', 'She hears it when it arrives, not when the echo returns. So halve your time.'],
      hints3: ['Try one thing at a time and watch the crater. Some do nothing at all.', 'Wind, rain and moving plates each wear the crater down. The Moon has none of them.'],
    },
    salvage: {
      name: 'Salvage Claim', type: 'talk', kind: 'Social', at: { x: -1700, z: 1250 }, scene: 'salvage',
      brief: 'Marlo has claimed a shard of Earth because she thinks it’s iron. Test the rocks and make her a better offer.',
      intro: ['marlo', 'Magpie Salvage. That shard is ours. Give me one good reason to hand it over.'], aim: 'Find Marlo something better than the shard',
      stars: { mistakes: true }, note: 'treaty',
      hints: ['Marlo wants iron. Weigh a rock AND drop it in the water: the notebook works out how heavy each mL is.',
        'Iron is about 7.8 g for each mL, and a magnet pulls it hard. One rock does both.',
        'Lead is heavy but not magnetic. Magnetic basalt is magnetic but light for its size. Answer each doubt with the test that rock fails.'],
    },
    beacon: {
      name: 'Who Cut the Beacon?', type: 'talk', kind: 'Logic', at: { x: -1760, z: 1180 }, scene: 'beacon',
      brief: 'Someone on the salvage ship switched off a guide beacon. Test every story against the ship’s logs.',
      intro: ['ark', 'Someone switched off our guide beacon. Hear the crew, check the ship’s logs, and find the story that doesn’t hold up.'], aim: 'Find whose story doesn’t hold up',
      stars: { mistakes: true }, note: 'evidence',
      hints: ['Ask all three people and search all five rooms. Then link two cards at a time.',
        'A log can back someone up. Which log shows Tamsin was busy? Which one shows Rook was in bed?',
        'Juno says two things. Could one person do both in the same night? And what do the oven and the cabin air say?'],
    },
  };
  Object.defineProperty(D, 'rules', { value: { patience: 4, council, miners, salvage, beacon } });
  return D;
});
