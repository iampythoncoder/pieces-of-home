/* SLINGSHOT — the Kessa system: planets, tracks, asteroid fields, trials.
 * Pure data. Coordinates are in the race plane (x right, z "down" on the
 * map). Edit here, then run `node tools/verify.js` and open tools/map.html. */
(function (root, factory) {
  const W = factory();
  if (typeof module === 'object' && module.exports) module.exports = W;
  else { root.SG = root.SG || {}; root.SG.World = W; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const W = {};

  /* g = surface gravity (units/s²); band = skim band height above the surface. */
  W.bodies = [
    { id: 'kessa', name: 'Kessa', x: 0, z: 0, R: 220, g: 14, band: 46, kind: 'giant' },
    { id: 'ivo', name: 'Ivo', x: 1500, z: -520, R: 58, g: 10, band: 30, kind: 'ice' },
    { id: 'maru', name: 'Maru', x: -900, z: -300, R: 80, g: 11, band: 34, kind: 'rock' },
  ];
  W.rings = { r0: 300, r1: 560, gap: [412, 432] };
  W.station = { x: 1000, z: 0 };

  /* ---------- race tracks ----------
   * points: control points of the lane's centre line. laps, gateEvery,
   * cells (boost-cell rows, as fractions of a lap), shortcuts (gate-free
   * stretches with an alternative path). */
  W.tracks = [
    {
      id: 'ivo', name: 'Ivo Loop', laps: 3, color: '#5ef0ff', gateEvery: 300,
      blurb: 'Three laps around the ice moon Ivo. Learn to drift, brake and skim.',
      points: [
        [960, 152], [1220, 160], [1440, 120], [1584, 0], [1600, -300],
        { around: 'ivo', alt: 30, a0: 18, a1: -168 },
        [1360, -330], [1180, -200], [960, -176], [800, -120], [748, 0], [800, 112],
      ],
      cells: [0.16, 0.5, 0.8],
      ai: { aLat: 34, vTop: 74, skim: 10 },
    },
    {
      id: 'slingshot', name: 'Kessa Slingshot', laps: 3, color: '#ffb35e', gateEvery: 320,
      blurb: 'Dive over the rings and swing around the giant planet Kessa.',
      points: [
        [940, -250], [700, -282], [430, -284],
        { around: 'kessa', alt: 30, a0: -82, a1: -278 },
        [430, 284], [700, 282], [940, 250], [1120, 175], [1190, 0], [1120, -175],
      ],
      cells: [0.1, 0.48, 0.78],
      ai: { aLat: 34, vTop: 76, skim: 14 },
    },
    {
      id: 'shoal', name: 'Shoal Run', laps: 2, color: '#9fd3ff', gateEvery: 320,
      blurb: 'Around red Maru, through the miners’ ice shoal and the Scatter.',
      points: [
        [1160, 120], [1140, -220], [860, -470], [320, -630], [-250, -640], [-620, -560],
        { around: 'maru', alt: 32, a0: -78, a1: -240 },
        [-800, -40],
        { around: 'kessa', alt: 520, a0: 168, a1: 64, n: 6 },
        [600, 700], [810, 830], [1010, 770], [1130, 560], [1170, 330],
      ],
      shortcuts: [
        { id: 'corridor', name: 'Miners’ corridor', from: [-800, -40], to: [330, 660], w: 13, gated: true,
          points: [[-800, -40], [-640, 150], [-420, 330], [-150, 450], [100, 540], [330, 660]] },
      ],
      cells: [0.06, 0.42, 0.74],
      ai: { aLat: 34, vTop: 78, skim: 12 },
    },
    {
      id: 'grand', name: 'Grand Tour', laps: 2, color: '#ffd166', gateEvery: 340,
      blurb: 'The final: Ivo, the Kessa slingshot and the Scatter, twice.',
      points: [
        [1140, -60], [1340, -150], [1560, -250],
        { around: 'ivo', alt: 32, a0: 14, a1: -112 },
        [1290, -575], [1020, -440], [720, -300], [430, -284],
        { around: 'kessa', alt: 30, a0: -82, a1: -278 },
        [440, 300], [640, 470], [760, 640], [900, 760], [1080, 700], [1180, 480], [1180, 180],
      ],
      shortcuts: [
        { id: 'needle', name: 'The Needle', from: [700, 557], to: [1180, 420], w: 5,
          points: [[700, 557], [800, 588], [900, 584], [990, 560], [1100, 500], [1180, 420]] },
      ],
      cells: [0.08, 0.36, 0.62, 0.86],
      ai: { aLat: 34, vTop: 78, skim: 14 },
      event: { type: 'mayday', who: 'koro', at: 0.42 },
    },
  ];

  /* ---------- asteroid and ice fields ---------- */
  W.fields = [
    { id: 'scatter', cx: 950, cz: 740, r: 290, count: 380, min: 2.6, max: 12, solid: 0.6, seed: 7, kind: 'rock', clear: ['shoal', 'grand'], clearShortcuts: ['needle'] },
    { id: 'needlecluster', cx: 950, cz: 590, r: 125, count: 170, min: 3, max: 8.5, solid: 0.94, seed: 5, kind: 'rock', clear: ['shoal', 'grand'], clearShortcuts: ['needle'] },
    { id: 'shoalice', ring: true, cx: 0, cz: 0, r0: 300, r1: 560, a0: 70, a1: 170, gap: [412, 432], count: 760, min: 1.6, max: 6.5, solid: 0.6, spread: 9, seed: 11, kind: 'ice', clear: ['slingshot', 'grand'], clearShortcuts: ['corridor'],
      clearSpots: [[-250, 350, 34], [130, 350, 16], [-380, 160, 12], [60, 330, 12], [-60, 540, 12]] },
  ];

  /* ---------- trials (puzzle levels) ---------- */
  W.trials = {
    deadstop: {
      id: 'deadstop', name: 'Dead Stop', start: { x: 1270, z: 300, h: Math.PI },
      // You start facing Kessa; ring 2 sits beside Lantern Station.
      rings: [{ x: 1060, z: 300 }, { x: 1090, z: 10 }, { x: 1370, z: 140 }], ringR: 14, stopSpeed: 4, hold: 0.6,
      medals: [46, 70], fuel: Infinity,
    },
    borrowed: {
      id: 'borrowed', name: 'Borrowed Speed', start: { x: 900, z: 260, h: -Math.PI * 0.72, v: 26 },
      beacon: { x: -730, z: -40, r: 22 }, fuel: 2, time: 36, medals: [24, 29], predict: 4,
    },
    clearance: {
      id: 'clearance', name: 'Clearance', start: { x: 120, z: 720, h: -Math.PI * 0.62 },
      rig: { x: -250, z: 350, r: 18 },
      hauler: { x: 130, z: 350, mass: 2.6 },
      beacons: [{ x: -380, z: 160 }, { x: 60, z: 330 }, { x: -60, z: 540 }], window: 45,
      medals: [70, 110],
    },
  };

  W.trackById = id => W.tracks.find(t => t.id === id);
  return W;
});
