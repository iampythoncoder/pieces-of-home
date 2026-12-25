/* PIECES OF HOME — data for the puzzles played on a whole globe (rules in globerules.js).
 * lights: stages of cities and cables; one line has to use every cable once. [a, b, 1] runs one way, a to b.
 * wind: stages of storms [lon, lat, starting spin], streams (from a source to the land that needs it) and
 * calms, where the wind drops whatever it's carrying. view: where the camera looks. */
(function (root, factory) {
  const D = factory();
  if (typeof module === 'object' && module.exports) module.exports = D;
  else { root.SG = root.SG || {}; (root.SG.PuzzleData = root.SG.PuzzleData || {}).globe = D; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return {
    lights: {
      name: 'City Lights', type: 'lights', kind: 'Logic', at: { x: 2500, y: -4000, z: 2500 }, home: 'The Nile Valley',
      brief: 'Draw one line of light that uses every cable once.', aim: 'Draw one line that uses every cable once',
      intro: ['reyes', 'This is the Loom’s memory of Earth at night. Wake it up, and it can call the real pieces home. Draw one line of light through every cable. Don’t use any cable twice.'],
      stages: [
        { title: 'Australia', say: 'Start at any city and drag along the cables.', view: { lon: 134, lat: -25, dist: 212 },
          cities: { perth: [115.9, -32, 'Perth'], darwin: [130.8, -12.5, 'Darwin'], cairns: [145.8, -16.9, 'Cairns'], sydney: [151.2, -33.9, 'Sydney'], adelaide: [138.6, -34.9, 'Adelaide'] },
          wires: [['perth', 'darwin'], ['darwin', 'cairns'], ['cairns', 'sydney'], ['sydney', 'adelaide'], ['adelaide', 'perth'], ['adelaide', 'cairns']] },
        { title: 'Africa', say: 'More cities now. Where you start matters.', view: { lon: 14, lat: 5, dist: 246 },
          cities: { casablanca: [-7.6, 33.6, 'Casablanca'], cairo: [31.2, 30, 'Cairo'], dakar: [-17.4, 14.7, 'Dakar'], lagos: [3.4, 6.5, 'Lagos'], khartoum: [32.5, 15.6, 'Khartoum'], nairobi: [36.8, -1.3, 'Nairobi'], kinshasa: [15.3, -4.3, 'Kinshasa'], joburg: [28, -26.2, 'Johannesburg'] },
          wires: [['casablanca', 'cairo'], ['casablanca', 'dakar'], ['dakar', 'lagos'], ['lagos', 'casablanca'], ['lagos', 'khartoum'], ['khartoum', 'cairo'], ['khartoum', 'nairobi'], ['khartoum', 'kinshasa'], ['kinshasa', 'lagos'], ['kinshasa', 'joburg'], ['joburg', 'nairobi']] },
        { title: 'Asia', say: 'Cables with moving arrows only run one way.', view: { lon: 92, lat: 28, dist: 268 },
          cities: { istanbul: [29, 41, 'Istanbul'], moscow: [37.6, 55.7, 'Moscow'], dubai: [55.3, 25.2, 'Dubai'], delhi: [77.2, 28.6, 'Delhi'], mumbai: [72.9, 19, 'Mumbai'], bangkok: [100.5, 13.8, 'Bangkok'], singapore: [103.8, 1.3, 'Singapore'], hongkong: [114.2, 22.3, 'Hong Kong'], beijing: [116.4, 39.9, 'Beijing'], tokyo: [139.7, 35.7, 'Tokyo'] },
          wires: [['istanbul', 'moscow'], ['istanbul', 'dubai'], ['moscow', 'delhi', 1], ['dubai', 'mumbai'], ['mumbai', 'delhi'], ['delhi', 'bangkok'], ['delhi', 'beijing'], ['bangkok', 'singapore'], ['singapore', 'hongkong', 1], ['hongkong', 'beijing'], ['beijing', 'tokyo'], ['tokyo', 'hongkong'], ['hongkong', 'bangkok'], ['moscow', 'beijing']] },
      ],
      extra: 4, note: 'euler',
      hints: ['Count the cables at each city. If a city has an odd number, your line has to start or end there.', 'Went wrong? Drag back the way you came, or press Z, to take a cable back.'],
    },
    wind: {
      name: 'The Long Wind', type: 'wind', kind: 'Environmental', at: { x: -2500, y: -4000, z: 2500 }, home: 'The Sahara',
      brief: 'Storms steer the wind. Tap a storm to make it spin the other way.', aim: 'Tap storms to steer the dust to the Amazon',
      intro: ['reyes', 'Here’s a true story, Wren. Every year, wind carries dust from the Sahara right across the Atlantic, and it feeds the Amazon rainforest. But these storms are in the way. Tap one to flip its spin, and bend the wind.'],
      stages: [
        { title: 'Across the Atlantic', say: 'Two storms. Tap one and watch the dust.', view: { lon: -27, lat: 5, dist: 252 },
          storms: [[-25, 6, -1], [-5, 11, -1]], streams: [{ from: [8, 18], to: [-58, -4], r: 8, kind: 'dust', name: 'Amazon' }], walls: [] },
        { title: 'The doldrums', say: 'The dark patch is dead calm. Dust that drifts in there falls into the sea.', view: { lon: -27, lat: 8, dist: 252 },
          storms: [[-27, 19, -1], [-16, -5, -1], [-54, 8, 1], [-11, 27, -1]], streams: [{ from: [8, 18], to: [-60, -5], r: 7.5, kind: 'dust', name: 'Amazon' }], walls: [[-32, 6, 7]] },
        { title: 'Dust and rain', say: 'Two streams. The rain has to reach Morocco, and the dust still has to reach the Amazon.', view: { lon: -28, lat: 13, dist: 260 },
          storms: [[-28, 39, -1], [-13, -9, -1], [-45, 22, -1], [-15, 20, 1], [-54, 7, 1]], streams: [{ from: [8, 18], to: [-60, -6], r: 7.5, kind: 'dust', name: 'Amazon' }, { from: [-64, 30], to: [-6, 34], r: 7, kind: 'rain', name: 'Morocco' }], walls: [[-34, 12, 6]] },
      ],
      extra: 3, note: 'dustwind',
      hints: ['Follow the stream to the first storm it meets. Which way does that storm push it?', 'Two storms side by side that spin opposite ways squeeze the wind into a fast jet between them.'],
    },
  };
});
