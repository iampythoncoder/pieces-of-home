/* PIECES OF HOME — a stylized map of the real Earth, painted in code.
 * Hand-drawn coastline outlines (longitude, latitude), simplified. Shared by the
 * loading screen, the 3D globe and every puzzle piece, so the Japan you mend on
 * the board is the Japan that slots back into the planet.
 *
 *   SG.EarthMap.paint(w, h)                     whole world, equirectangular canvas
 *   SG.EarthMap.paintBox(lon0, lat0, lon1, lat1, w, h)   one area, zoomed in
 *   SG.EarthMap.regions[id]                     puzzle regions: centre and size
 * Coastlines get finer, natural-looking wiggles the further you zoom in. */
(function () {
  'use strict';
  const SG = window.SG = window.SG || {};

  /* ---------- outlines: [lon, lat], roughly clockwise ---------- */
  const LAND = {
    northAmerica: [[-168, 65.6], [-163, 69.8], [-156.8, 71.3], [-150, 70.5], [-145, 70], [-140, 69.6], [-133, 69.5], [-128, 70.2], [-123, 69.5], [-115, 68.6], [-108, 68.1], [-101, 67.8], [-96, 68.5], [-94, 71.5], [-90, 68.6], [-85, 69.6], [-81.5, 66.5], [-86.5, 64.2], [-90.5, 63], [-94.2, 59.5], [-92.6, 57], [-88.5, 56.2], [-82.5, 55], [-80.2, 51.5], [-79, 54.8], [-77, 60], [-78, 62.4], [-73, 62.2], [-69.5, 61], [-65, 60.2], [-62, 57.5], [-60, 55.5], [-57.3, 53.2], [-55.8, 52.2], [-59.5, 50.3], [-64.5, 49.4], [-64.6, 48.6], [-65.5, 47.5], [-64.6, 46.8], [-61.5, 45.5], [-63.5, 44.6], [-65.7, 43.6], [-67, 44.8], [-70.2, 43.7], [-70.5, 41.8], [-72, 41.2], [-74, 40.5], [-74.2, 39.5], [-75.5, 38.5], [-76, 36.9], [-75.5, 35.2], [-77.5, 34.4], [-79.1, 33.3], [-81, 32], [-81.4, 30.5], [-80.6, 28.4], [-80.1, 26.5], [-80.3, 25.3], [-81.1, 25.1], [-81.8, 26.5], [-82.7, 28], [-83.6, 29.9], [-85.4, 29.7], [-87.5, 30.3], [-88.6, 30.3], [-89.4, 29], [-91, 29.3], [-93.8, 29.7], [-94.8, 29.3], [-97.3, 27.6], [-97.2, 25.9], [-97.7, 22.5], [-96.1, 19.2], [-94.5, 18.2], [-91.8, 18.6], [-90.4, 19.9], [-89.6, 21.3], [-86.9, 21.4], [-87.6, 19.4], [-88.2, 17.4], [-88.3, 15.8], [-84, 15.9], [-83.3, 15], [-83.6, 12], [-83.7, 10.9], [-81.6, 9.1], [-79.5, 9.6], [-77.4, 8.7], [-78.2, 7.6], [-79.2, 8.9], [-80.4, 7.3], [-81.6, 8], [-83, 8.3], [-85.7, 10], [-85.8, 11.3], [-87.3, 12.9], [-88.5, 13.2], [-91.5, 14], [-94, 16.1], [-96.5, 15.7], [-99.9, 16.8], [-102, 17.9], [-105.3, 19.8], [-105.2, 21.5], [-106.4, 23.2], [-108.9, 25.5], [-110.9, 27.9], [-112.7, 30.9], [-114.7, 31.7], [-113.3, 29], [-111.6, 26.5], [-110.3, 24.2], [-109.4, 23.1], [-110.3, 23.5], [-112.2, 24.9], [-114.2, 27.3], [-114.9, 28], [-116, 30.4], [-117.1, 32.5], [-118.4, 33.9], [-120.6, 34.6], [-122.5, 37.7], [-124.4, 40.4], [-124.4, 43], [-124, 46.2], [-124.7, 48.4], [-123.2, 49.1], [-125.5, 50.3], [-127.8, 51], [-130, 54.3], [-133, 56.6], [-136, 58.2], [-140, 59.8], [-146, 60.6], [-150, 59.4], [-151.6, 59.2], [-154, 57.6], [-158, 56.4], [-162, 55], [-164.9, 54.5], [-161, 56], [-157, 58.7], [-162, 59.9], [-165, 60.6], [-164.5, 63], [-161, 64.4], [-166, 64.6]],
    baffin: [[-90, 72.7], [-85, 73.6], [-78, 72.8], [-71, 70.5], [-67, 69], [-62, 66.5], [-64, 64.7], [-66, 63.2], [-68.5, 62.6], [-72, 63.8], [-75, 64.4], [-78, 64.6], [-80, 67], [-84, 69.5], [-88, 70.5]],
    victoria: [[-118, 73], [-112, 73.2], [-104, 73], [-101, 70], [-105, 68.6], [-112, 68.8], [-118, 70.5]],
    banks: [[-125, 74], [-120, 74.5], [-117, 72.5], [-121, 71.5], [-125, 72]],
    ellesmere: [[-90, 76.5], [-80, 76.3], [-74, 79], [-62, 82], [-70, 83], [-85, 82.5], [-92, 80.5], [-95, 77.5]],
    devon: [[-92, 76], [-80, 76.7], [-80, 74.5], [-92, 74.5]],
    somerset: [[-102, 74], [-95, 74], [-93, 72], [-100, 71]],
    greenland: [[-73, 78.2], [-67, 80], [-60, 82], [-45, 83], [-30, 83.5], [-20, 82], [-12, 81.5], [-18, 77], [-18.5, 74.5], [-22, 71], [-25, 69], [-32, 68], [-37, 65.5], [-40, 64.5], [-43, 60], [-48, 61], [-51, 64], [-53.5, 67], [-54, 70], [-56, 73], [-61, 76], [-68, 77]],
    iceland: [[-24.3, 65.6], [-22.4, 66.4], [-21, 65.9], [-19.3, 66.1], [-17.6, 66.1], [-16.1, 66.5], [-14.6, 66.2], [-14.5, 65.7], [-13.6, 65.1], [-14.5, 64.6], [-15.9, 64.2], [-17.9, 63.5], [-20.3, 63.5], [-21.9, 63.8], [-22.7, 63.9], [-21.8, 64.4], [-22.1, 64.9], [-23.9, 64.9], [-22.8, 65.4]],
    newfoundland: [[-59.3, 47.6], [-57.8, 49.5], [-56, 51.6], [-55.4, 51.4], [-53.6, 49.4], [-52.6, 47.6], [-53.6, 46.7], [-56, 47.6]],
    cuba: [[-84.9, 21.9], [-83.2, 22.9], [-82.4, 23.2], [-81, 23.1], [-79.6, 22.7], [-77.6, 21.9], [-75.7, 21.2], [-74.2, 20.3], [-74.9, 19.9], [-77.7, 19.85], [-77.2, 20.6], [-78.6, 21.6], [-80.5, 21.8], [-81.6, 22.2], [-82.1, 22.1], [-83.4, 22.2], [-84.4, 21.8]],
    hispaniola: [[-74.5, 18.4], [-72.8, 19.9], [-70, 19.7], [-68.4, 18.6], [-70, 18.2], [-71.4, 17.6], [-72.8, 18.1]],
    jamaica: [[-78.3, 18.4], [-76.3, 18.2], [-76.8, 17.9], [-78.3, 18.2]],
    puertoRico: [[-67.2, 18.5], [-65.6, 18.4], [-65.8, 18], [-67.2, 18]],
    southAmerica: [[-77.4, 8.6], [-75.5, 10.5], [-74.2, 11.2], [-72, 12.4], [-71.3, 11], [-70.2, 11.6], [-68, 10.5], [-64, 10.6], [-61.5, 10.4], [-60.8, 8.6], [-58.5, 6.8], [-55, 5.9], [-52, 5], [-51, 4], [-50, 1.8], [-50, 0], [-48.5, -1.2], [-44, -2.5], [-41, -2.9], [-38.5, -3.7], [-35.2, -5.5], [-34.8, -7.2], [-35.3, -9.5], [-38.5, -13], [-39, -17.7], [-40.8, -21.5], [-43.2, -23], [-48.5, -26], [-48.7, -28.5], [-51, -31], [-53.4, -33.7], [-55, -34.9], [-56.2, -34.9], [-58.4, -34.6], [-57.5, -36], [-57.6, -38.2], [-62, -38.9], [-62.2, -40.6], [-65, -41], [-63.6, -42.6], [-65, -45], [-67.5, -46.4], [-66.5, -47.8], [-68.9, -50.3], [-68.3, -52.3], [-66.5, -54.5], [-67.3, -55.9], [-70, -55], [-73, -53.5], [-75, -50], [-75.5, -47], [-74, -44], [-73.7, -41.5], [-73.5, -38], [-71.6, -33], [-71.5, -30], [-70.4, -23.6], [-70.3, -18.5], [-71.4, -17.3], [-75.2, -15.4], [-76.4, -13], [-77.1, -12], [-79, -8.4], [-81.3, -5.2], [-80.3, -3.4], [-80, -2.7], [-80.9, -1], [-80.1, 0.8], [-78.8, 1.8], [-77.4, 4], [-77.3, 6.6], [-77.9, 7.2]],
    africa: [[-5.4, 35.9], [-2, 35.1], [-0.6, 35.7], [3, 36.8], [6, 37], [9, 37.2], [10.2, 36.8], [11.1, 37], [10.5, 35.5], [10.8, 34.7], [10.3, 33.6], [11.5, 33.1], [13.2, 32.9], [15.2, 32.3], [18.5, 30.3], [20, 32.1], [22, 32.9], [24, 32.1], [25.2, 31.6], [29.9, 31.2], [31.8, 31.5], [32.3, 31.3], [34.2, 31.3], [34.9, 29.5], [34.4, 28], [34.3, 27.8], [32.6, 29.9], [32.7, 28.5], [33.8, 27.2], [35.5, 23.9], [37.2, 21], [37.2, 19.6], [38.5, 18], [39.5, 15.5], [41.7, 13.6], [43.1, 11.6], [44.5, 10.4], [47.5, 11.1], [51.3, 11.8], [51.1, 10.4], [50.5, 8], [48.5, 5], [46, 2], [45.3, 2], [42.5, -0.4], [39.7, -4.1], [39.3, -6.8], [40.2, -10.3], [40.5, -14.5], [39.1, -16.9], [34.8, -19.8], [35.4, -22], [35.5, -24], [32.6, -25.9], [31, -29.9], [28.5, -32.5], [27.9, -33], [25.6, -34], [20, -34.8], [18.5, -34.4], [17.9, -32.7], [16.5, -28.6], [15.2, -26.6], [14.5, -22.9], [13.2, -20], [11.8, -17.3], [12.3, -13.5], [13.2, -8.8], [12.3, -6], [9.3, -0.7], [9.5, 2.5], [9.7, 4], [6, 4.3], [3.4, 6.4], [1.2, 6.1], [-0.2, 5.5], [-2, 4.8], [-4, 5.2], [-7.5, 4.4], [-9.5, 5.6], [-11.5, 6.9], [-13.2, 8.5], [-14.6, 10.5], [-15.8, 11.8], [-16.8, 13.5], [-17.5, 14.7], [-16.5, 16.5], [-16, 18.1], [-16.5, 19.7], [-17, 20.8], [-16, 23.7], [-14.5, 26.1], [-12.9, 27.9], [-10, 29.3], [-9.6, 30.4], [-9.8, 31.5], [-7.6, 33.6], [-6.8, 34], [-6, 35.5], [-5.8, 35.8]],
    madagascar: [[49.3, -12], [50.2, -15.2], [49.9, -16.5], [49.4, -18.2], [48.5, -20.5], [47.6, -23.3], [47.1, -24.9], [45.2, -25.6], [44, -25], [43.6, -23.4], [44.3, -21], [44.4, -19.5], [44, -17.5], [46.3, -15.7], [47.6, -14.5], [48.5, -13.4]],
    eurasia: [[-5.6, 36], [-6.3, 36.8], [-7.4, 37.2], [-8.9, 37], [-8.8, 38.5], [-9.5, 38.8], [-8.9, 40.5], [-8.7, 42], [-9.3, 43], [-8, 43.7], [-5.8, 43.6], [-3.8, 43.5], [-1.8, 43.4], [-1.2, 44.6], [-1.5, 46.2], [-2.2, 47.1], [-4.8, 48.4], [-3, 48.8], [-1.6, 48.7], [-1.6, 49.7], [0.2, 49.5], [1.6, 50.2], [1.9, 51], [3.5, 51.4], [4.6, 52.5], [4.8, 53.1], [6.5, 53.5], [8.6, 53.9], [8.1, 55.5], [8.6, 57.1], [10.6, 57.7], [10.3, 56.3], [10.9, 55.6], [10, 54.8], [11, 54], [13, 54.4], [14.2, 53.9], [16, 54.5], [18.5, 54.8], [21, 55.3], [21.1, 56], [21, 57.2], [24, 57], [23.5, 59], [28, 59.5], [30.2, 59.9], [26, 60.4], [22.9, 59.9], [21.4, 61.2], [21.6, 63.2], [25.4, 65], [24.2, 65.8], [22.2, 65.6], [21.2, 64.2], [19, 63.3], [17.4, 62.3], [17.3, 60.7], [18.9, 60], [18.6, 59.4], [16.6, 57.3], [16.5, 56.2], [14.2, 55.4], [12.9, 55.6], [11.9, 57.7], [11.2, 58.9], [10.5, 59.3], [8, 58.1], [5.6, 58.9], [5, 60.5], [5.1, 62], [7.7, 63.1], [10, 64], [12.5, 65.9], [14, 67.6], [16, 68.7], [18.8, 69.7], [23.6, 70.6], [25.8, 71.1], [28.5, 70.9], [31, 70.3], [33.1, 69.3], [36, 69.1], [41, 67.7], [41.3, 66.5], [38, 64.8], [40.5, 64.5], [44, 66.2], [43.4, 68.6], [46, 67.7], [53.5, 68.3], [54, 68.9], [58, 68.8], [60.5, 69.8], [66.5, 70.5], [68.5, 73], [70, 73.4], [72, 72.5], [73, 71], [75, 72.8], [78.5, 72.4], [80.5, 73.6], [87, 74], [95, 76], [104.3, 77.7], [110, 76.6], [113.5, 73.4], [126, 73.4], [131, 71.6], [139, 71.5], [150, 71.3], [159, 70.8], [170, 70], [178, 69.5], [185, 67.5], [190.3, 66.1], [186.8, 64.4], [182, 65], [178, 64.5], [179, 62.5], [174, 61.8], [170, 60], [164, 59.9], [163, 57.8], [162, 56], [160, 54], [156.7, 51], [156, 52.5], [156, 57.5], [160, 61.4], [155, 59.3], [151, 59.5], [143.3, 59.3], [140.5, 56], [137, 54.4], [141.4, 53.3], [140.5, 50], [140.5, 48], [138, 46], [135.2, 43.7], [131.9, 43.1], [129.4, 42.4], [129.7, 40.8], [128.4, 38.6], [129.4, 36.3], [129.1, 35.1], [126.5, 34.4], [126.4, 36.5], [126.6, 37.5], [125, 38.6], [124.4, 39.8], [121.6, 39], [121.2, 40.8], [119.8, 39.9], [117.7, 38.9], [118.9, 37.4], [120.5, 37.8], [122.6, 37.4], [120.3, 36], [119.4, 35], [120.8, 32.6], [121.9, 31], [121.9, 30], [121.5, 28.5], [119.6, 26], [118, 24.5], [114.2, 22.3], [111, 21.5], [110.2, 20.3], [108.6, 21.6], [106.7, 20.6], [105.8, 19], [107, 16.5], [108.2, 16.1], [109.3, 13], [109.2, 11.4], [107, 10.4], [105, 8.6], [104.8, 10.3], [103, 10.8], [102.3, 12.2], [100.9, 12.7], [100.5, 13.5], [99.2, 10.5], [100.4, 7.2], [101.3, 6.9], [103.4, 4.3], [104.2, 1.4], [103, 1.6], [101.3, 2.9], [100.4, 5.4], [98.3, 8], [98.6, 10.3], [97.6, 16.5], [94.5, 16], [94.2, 18.8], [92.2, 21], [91.8, 22.3], [90.5, 22], [88.5, 21.6], [86.9, 20.8], [85, 19.4], [82.3, 16.6], [80.3, 15.5], [80.3, 13], [79.8, 10.3], [78.2, 8.9], [77.5, 8.1], [76.3, 9.9], [75, 12.9], [73.8, 15.6], [72.8, 19], [72.6, 21.2], [72.6, 22.3], [70, 21], [69.1, 22.4], [68.5, 23.6], [67, 24.8], [64.7, 25.2], [61.6, 25.2], [57.8, 25.7], [56.3, 27.2], [54, 26.7], [51.5, 27.9], [50.2, 30], [48.5, 30], [48, 29.4], [48.8, 27.6], [50.2, 26], [51.5, 25.8], [51.2, 24.6], [54.5, 24.2], [56, 25.5], [56.4, 26.3], [56.6, 24.3], [58.5, 23.6], [59.8, 22.4], [58.6, 20.5], [57.8, 19], [56, 17.9], [54, 16.9], [52.2, 15.6], [49, 14.5], [45, 12.8], [43.4, 12.6], [42.7, 15], [42.5, 16.9], [41, 19.5], [39.2, 21.5], [38.5, 23.6], [37.2, 25], [35.5, 27.9], [35, 29.5], [34.2, 31.3], [34.9, 32.5], [35.5, 33.9], [35.9, 35.5], [36.2, 36.6], [34.6, 36.8], [32.5, 36.1], [30.6, 36.8], [28, 36.6], [27.3, 37.9], [26.7, 39.5], [26.2, 40.1], [26, 40.6], [24, 40.9], [22.9, 40.6], [23.9, 39.4], [22.9, 37.9], [24, 37.8], [23.2, 36.5], [22.5, 36.4], [21.7, 36.8], [21.1, 37.8], [21.1, 38.4], [20.2, 39.6], [19.4, 40.4], [19.4, 41.9], [18.5, 42.4], [16.4, 43.5], [15, 44.5], [13.7, 45.6], [12.3, 45.4], [12.4, 44.4], [13.6, 43.6], [14.6, 42.2], [16.1, 41.9], [17.3, 40.9], [18.5, 40.1], [17.2, 40.5], [16.6, 39.9], [17.1, 39], [16.5, 38.5], [15.7, 37.95], [15.8, 38.6], [16.2, 39.3], [15.6, 40], [14.3, 40.8], [12.5, 41.7], [11.1, 42.4], [10.5, 43.5], [9.8, 44.1], [8.9, 44.4], [7.5, 43.8], [6, 43.1], [4.7, 43.4], [3.1, 43.1], [3.2, 41.9], [0.9, 41], [-0.3, 39.5], [0.2, 38.8], [-0.7, 37.6], [-2.1, 36.7], [-4.4, 36.7]],
    greatBritain: [[-5.7, 50.1], [-4.2, 50.4], [-1.3, 50.8], [1.4, 51.2], [1.7, 52.7], [0.3, 53.5], [-0.1, 54.1], [-1.2, 54.6], [-1.6, 55.6], [-2, 55.8], [-2.6, 56.3], [-1.8, 57.5], [-3.3, 57.7], [-4, 57.6], [-3.1, 58.6], [-5, 58.6], [-5.4, 57.9], [-5.8, 57], [-5.6, 56.3], [-5.7, 55.3], [-4.9, 55], [-5.1, 54.8], [-3.2, 54.9], [-3.4, 54.4], [-3, 53.8], [-3, 53.4], [-4.5, 53.3], [-4.8, 52.8], [-4.1, 52.4], [-5.2, 51.9], [-4, 51.6], [-3, 51.5], [-4.2, 51.2], [-5.2, 50.6]],
    ireland: [[-6, 52.2], [-6.2, 53.3], [-6, 54], [-5.5, 54.6], [-6.2, 55.2], [-7.3, 55.3], [-8.2, 55.1], [-8.6, 54.3], [-10, 54.2], [-9.9, 53.4], [-9.1, 53.2], [-9.9, 52.8], [-10.4, 52.1], [-10.2, 51.6], [-9.8, 51.4], [-8.3, 51.8], [-7, 52.1]],
    sicily: [[12.4, 38.1], [15.6, 38.3], [15.1, 36.7], [12.5, 37.6]],
    sardinia: [[8.2, 41], [9.8, 41], [9.6, 39.1], [8.4, 38.9]],
    corsica: [[8.6, 43], [9.5, 43], [9.4, 41.4], [8.7, 41.6]],
    crete: [[23.5, 35.6], [26.3, 35.3], [26, 35], [23.6, 35.2]],
    cyprus: [[32.27, 35.08], [32.38, 35.18], [32.6, 35.17], [32.8, 35.17], [32.93, 35.39], [33.1, 35.36], [33.33, 35.34], [33.6, 35.36], [33.9, 35.41], [34.1, 35.48], [34.4, 35.6], [34.59, 35.69], [34.38, 35.52], [34.05, 35.36], [33.95, 35.17], [34.08, 34.97], [33.88, 34.96], [33.64, 34.9], [33.45, 34.73], [33.04, 34.65], [32.95, 34.56], [32.75, 34.65], [32.42, 34.75], [32.31, 34.92]],
    svalbard: [[11, 78.5], [17, 80.5], [27, 80.2], [24, 77.2], [16, 76.5]],
    novayaZemlya: [[52, 71.5], [57, 70.7], [60, 74], [69, 77], [65, 77], [55, 74.5]],
    sakhalin: [[142, 54.3], [143.3, 53], [143.2, 49.5], [144.6, 48.9], [143.6, 46.1], [142, 46], [142.2, 50], [141.7, 52]],
    hokkaido: [[141.6, 45.5], [143.5, 44.2], [145.3, 44.3], [145.8, 43.4], [143.3, 41.9], [141, 42.3], [140, 41.4], [139.8, 42.2], [140.4, 43.3], [141.4, 43.8]],
    honshu: [[140.9, 41.5], [141.5, 40.5], [142, 39.5], [141.5, 38.3], [141, 38.3], [140.9, 36.9], [140.8, 35.7], [139.8, 34.9], [139.2, 35.2], [138.8, 34.6], [137.2, 34.6], [136.8, 34.3], [136.9, 33.6], [135.8, 33.4], [135.1, 34.3], [135.4, 34.6], [134, 34.6], [132.5, 34.3], [131, 33.95], [131.5, 34.7], [132.8, 35.5], [134.5, 35.6], [136, 35.6], [136.1, 35.7], [136.8, 37.3], [137, 36.8], [138.2, 37.1], [139, 37.9], [139.9, 39.6], [140, 39.7], [140, 40.6], [140.3, 41.2]],
    kyushu: [[130.9, 33.9], [131.6, 33.2], [131.5, 32], [131.1, 31.4], [130.7, 31], [130.2, 31.3], [130.2, 32.1], [129.8, 32.7], [129.9, 33.4], [130.4, 33.6]],
    shikoku: [[134.6, 34.2], [134.7, 33.8], [134.2, 33.2], [133, 32.7], [132.5, 33.2], [132.8, 33.85], [133.6, 34.3]],
    taiwan: [[121.5, 25.3], [122, 24.8], [121.6, 23.5], [120.9, 22], [120.3, 22.6], [120.1, 23.3], [120.6, 24.6], [121.1, 25.1]],
    hainan: [[108.7, 19.2], [110.7, 20.1], [111, 19.6], [109.5, 18.2]],
    luzon: [[120.6, 18.5], [122.2, 18.5], [122.4, 17], [121.6, 15.8], [122, 14], [124, 13], [123.9, 12.6], [123.3, 13.7], [121.8, 13.9], [120.6, 14.2], [120, 15.7], [120.4, 16.5]],
    visayas: [[122, 11.8], [125.3, 12.3], [125.7, 11], [125, 9.9], [123, 9.1], [122.3, 10.4]],
    mindanao: [[123, 8.6], [125.4, 9.8], [126.6, 7.3], [126, 6.3], [125.2, 5.6], [124, 6.3], [122, 6.9], [122.2, 7.9]],
    borneo: [[117, 7], [118.5, 5], [119.2, 5.4], [118, 4.4], [117.7, 2], [118.9, 1], [117.6, 0], [116.8, -1.3], [116.3, -3.6], [114.5, -3.6], [112, -3.4], [110.2, -2.9], [110, -1.3], [109.3, 0], [109, 1.6], [109.7, 2], [110.3, 1.6], [111.5, 2.4], [113, 3.1], [114, 4.4], [115, 5], [115.7, 5.6], [116.5, 6.8]],
    sumatra: [[95.3, 5.6], [97.5, 5.2], [98.7, 3.8], [100.4, 2.2], [101.4, 1.7], [103.3, 0.5], [104.4, -1.3], [106, -3], [105.9, -5.8], [104.5, -5.8], [102.3, -4], [101, -2.5], [100.3, -0.9], [99, 0.5], [98.3, 2], [97, 3.6], [95.5, 4.9]],
    java: [[105.2, -6.8], [106.8, -6.1], [108.5, -6.4], [110.4, -6.9], [112.7, -7.2], [114.4, -7.8], [114.4, -8.6], [112, -8.3], [110, -8.1], [108, -7.8], [106.4, -7.4]],
    sulawesi: [[120.8, 1.3], [124.9, 1.5], [125, 1], [123, 0.5], [121.4, 0.5], [120.6, -0.9], [123.3, -0.9], [122.9, -1.3], [121.6, -1.8], [122.6, -4.4], [122, -5.5], [120.5, -5.6], [120.4, -2.9], [119.4, -3.5], [119.4, -5.1], [118.8, -2.6], [119.8, 0], [120.1, 0.8]],
    newGuinea: [[131, -1.3], [132.3, -0.4], [134.1, -0.9], [135.4, -3.3], [137.9, -1.5], [140.7, -2.6], [144.5, -3.9], [145.8, -5.3], [147.5, -6], [147.9, -6.7], [147.2, -8], [147.2, -9.5], [150, -10.4], [150.7, -10.6], [149, -9.9], [146, -8], [144, -7.8], [142.5, -9.2], [141, -9.1], [138.6, -8.4], [137.8, -5.3], [134.7, -4.1], [133.6, -4.1], [132, -2.9], [131.2, -2.3]],
    sriLanka: [[80, 9.8], [80.9, 9.1], [81.2, 8.6], [81.9, 7.3], [81.7, 6.4], [80.6, 5.9], [80, 6.2], [79.85, 6.9], [79.8, 8.1], [79.9, 9.2]],
    australia: [[114.1, -21.8], [116.7, -20.6], [118.6, -20.3], [121, -19.6], [122.2, -18], [123.6, -16.3], [125.4, -14.4], [127.8, -14.3], [128.1, -15.5], [129.6, -14.9], [130.1, -13], [130.8, -12.4], [132.6, -11.5], [135.9, -12.1], [136.9, -12.3], [135.4, -14.8], [137.8, -16.6], [140.6, -17.5], [141.5, -15], [141.6, -12.7], [142.5, -10.7], [143.5, -14], [145.4, -14.9], [145.8, -16.9], [146.3, -19], [146.8, -19.3], [149.2, -21.1], [150.6, -22.6], [153.1, -25.2], [153.4, -27.5], [153.6, -28.6], [152.9, -31.4], [151.8, -32.9], [151.3, -33.9], [150.2, -35.7], [150, -37.5], [147.9, -37.9], [146.4, -39.1], [144.9, -37.9], [143.5, -38.8], [140.9, -38.1], [139.7, -37.2], [139.5, -35.9], [138.5, -34.9], [137.9, -34], [137.5, -35.1], [137.8, -33], [136, -35], [135.7, -34.9], [134.3, -32.8], [131.2, -31.5], [126, -32.3], [123.5, -33.9], [121.9, -33.9], [118, -35], [115.1, -34.4], [115.7, -32.5], [115.8, -32], [115, -29.5], [114.6, -28.8], [113.5, -26], [113.4, -24.5], [113.7, -22.6]],
    tasmania: [[144.7, -40.7], [148.3, -40.9], [148.3, -42.2], [147.9, -43.2], [146.9, -43.6], [145.3, -42.2], [144.6, -41.1]],
    nzNorth: [[172.7, -34.4], [174.3, -35.6], [175.8, -37], [178.5, -37.7], [177.9, -39.1], [176.9, -39.7], [175.2, -41.6], [174.6, -41.3], [173.8, -39.3], [174.6, -38], [174.2, -36.4], [173, -35.2]],
    nzSouth: [[172.7, -40.5], [174.3, -41.3], [173.8, -42.4], [172.8, -43.6], [171.2, -44.4], [170.7, -45.9], [169, -46.6], [166.5, -46], [166.8, -45.2], [168.3, -44], [170.5, -42.9], [171.4, -41.8], [172.1, -40.8]],
    antarctica: [[-180, -78], [-160, -78], [-150, -76.5], [-140, -75], [-130, -74], [-120, -73.8], [-110, -74], [-100, -73.3], [-90, -73], [-80, -73], [-75, -71], [-68, -67], [-63, -64.5], [-57, -63.3], [-58, -64.5], [-61, -66.5], [-62, -70], [-61, -74.5], [-60, -77], [-50, -78], [-40, -77.8], [-35, -76], [-28, -75], [-20, -73.5], [-12, -71.5], [0, -70.2], [10, -70], [20, -70], [30, -69.5], [40, -68.7], [50, -67], [60, -67.3], [70, -68.5], [75, -69.5], [80, -67.5], [90, -66.5], [100, -66], [110, -66], [120, -66.5], [130, -66], [140, -66.5], [150, -68.5], [160, -70], [167, -72], [170, -75], [175, -78], [180, -78], [180, -90], [-180, -90]],
  };
  const LAKES = {
    blackSea: [[29.1, 41.2], [28, 41.6], [27.9, 43.2], [28.7, 44.2], [29.7, 45.3], [30.7, 46.5], [32, 46.4], [33, 45.4], [33.6, 44.5], [35.2, 44.8], [36.6, 45.4], [37.5, 44.7], [38.9, 44.2], [39.7, 43.6], [41.6, 42.2], [41.6, 41.6], [40, 41], [37.9, 41.1], [35.9, 41.7], [35.1, 42], [33, 41.9], [31.5, 41.3]],
    caspian: [[47.4, 44.6], [49.2, 46.4], [51, 47], [51.9, 47.1], [53.1, 46.9], [53.2, 45.3], [51.3, 44.5], [52.7, 42.6], [54, 40.9], [53, 40], [53.9, 37.3], [51.5, 36.7], [49.4, 37.5], [49, 39.2], [49.9, 40.4], [48.7, 41.8], [47.5, 43]],
    greatLakes: [[-92, 46.8], [-88, 48.6], [-84.6, 46.5], [-82.4, 45.2], [-81.7, 43.5], [-79.2, 43.2], [-76.2, 43.6], [-79, 42.4], [-83.4, 41.7], [-82.5, 43], [-84.4, 45.6], [-86.5, 41.7], [-87.8, 42.2], [-87.5, 45]],
    victoria: [[31.8, -0.5], [34, 0.2], [34.4, -1.2], [32.8, -2.6], [31.6, -1.7]],
  };
  // Where the land is dry, cold or green: soft patches painted over the land.
  const DESERTS = [[-2, 23, 22, 9], [14, 24, 18, 9], [28, 24, 9, 8], [46, 23, 10, 7], [56, 30, 8, 5], [64, 31, 8, 4], [83, 39, 8, 3], [104, 42, 11, 4], [130, -25, 13, 7], [20, -24, 6, 5], [-112, 34, 6, 4], [-69.8, -23, 1.6, 6], [-66, -44, 4, 4]];
  const FORESTS = [[-62, -5, 14, 8], [22, 0, 10, 6], [104, 3, 12, 8], [-75, 50, 30, 8], [90, 58, 45, 8], [30, 58, 20, 6], [-90, 40, 10, 6], [115, 30, 10, 6], [80, 22, 8, 6], [-50, -22, 8, 6], [145, -4, 6, 4], [-20.6, 64.1, 2.4, 0.55], [-17.6, 65.75, 2.0, 0.45], [-14.8, 65.1, 0.9, 0.6]];
  const RANGES = [
    [[66, 36], [72, 36.5], [77, 35], [81, 31], [86, 28], [92, 27.8], [96, 28.5]],
    [[-78, 6], [-76.5, 2], [-78.5, -3], [-76, -10], [-71, -15.5], [-68.5, -22], [-69.5, -30], [-70.3, -37], [-71.5, -44], [-73, -50]],
    [[-150, 63], [-140, 61.5], [-130, 58], [-123, 52], [-116, 47], [-111, 42], [-106, 37], [-106, 32]],
    [[5.5, 44.5], [7, 46], [9.5, 46.5], [12.5, 47], [15, 47]],
    [[59, 50], [59.5, 55], [60, 60], [62, 64], [65, 67]],
    [[42, 41.5], [46, 42.5], [49, 41]],
    [[35, 37.5], [40, 38.5], [44, 38.8], [48, 37], [53, 36], [58, 35]],
    [[-6, 31], [-3, 32.5], [2, 34], [8, 35.5]],
    [[36.5, 0], [37, -3.5], [35.5, -7]],
    [[143, -16], [147, -21], [150, -27], [149, -33], [146.5, -37]],
    // Smaller ranges, so the puzzle islands have hills of their own.
    [[5.5, 58.5], [7.5, 61], [9, 62.5], [12.5, 64.5], [14.5, 66.5], [16.5, 68], [19, 69.3]],   // Scandinavian mountains
    [[-84.5, 34.5], [-82, 36], [-80, 37.5], [-78, 39.5], [-76, 41.5], [-73.5, 43.5], [-71, 45]],   // Appalachians
    [[37.5, 14.5], [38.5, 11.5], [39.5, 9], [38.5, 7], [37, 6]],   // Ethiopian highlands
    [[27.5, -29], [29.3, -29.8], [30, -28.5], [31, -26.5]],   // Drakensberg
    [[78, 34], [83, 33], [89, 32.5], [95, 32], [100, 33.5]],   // Tibet
    [[135.5, 35.4], [137.6, 36.2], [138.6, 36.4], [139.6, 37.3], [140.4, 38.8], [140.9, 40.4]],   // Japan Alps and the north
    [[130.6, 32.6], [131.2, 33.1]],   // Kyushu
    [[132.8, 33.4], [134, 33.8]],   // Shikoku
    [[142.4, 43.4], [143.2, 43.6]],   // Hokkaido
    [[-21, 64.5], [-19.3, 64.7], [-17.2, 64.7], [-16.2, 65.2]],   // Iceland's highlands
    [[-4.8, 57.2], [-3.6, 56.9], [-2.3, 54.4], [-2, 53.4], [-3.8, 52.4]],   // Scottish Highlands, Pennines, Wales
    [[48.7, -13.5], [47.4, -17.5], [46.8, -20.5], [46.5, -23]],   // Madagascar's central highlands
    [[80.6, 7.3], [80.8, 6.9]],   // Sri Lanka's hill country
    [[-77, 20], [-76, 20.1]],   // Sierra Maestra, Cuba
    [[145.8, -41.6], [146.3, -42.1], [146.6, -42.8]],   // Tasmania
    [[168, -45], [170.2, -43.6], [172, -42.4], [173.4, -41.8]],   // Southern Alps
    [[32.8, 34.92], [33.2, 34.95]],   // Troodos, Cyprus
  ];
  // How wide each range is, in degrees (same order as RANGES): the Andes are broad, Troodos is small.
  const RANGE_W = [3.2, 2.4, 3.0, 1.6, 1.4, 1.4, 2.0, 1.8, 1.6, 1.8, 1.4, 1.6, 2.4, 1.0, 4.5, 0.9, 0.5, 0.5, 0.6, 0.9, 0.9, 1.2, 0.45, 0.35, 0.5, 0.8, 0.3];

  /* Puzzle regions: centre (lon, lat) and how many degrees of latitude one
   * board cell covers. Longitude is stretched for latitude so cells are square. */
  const REGIONS = {
    iceland: { name: 'Iceland', lon: -18.9, lat: 64.95, cell: 3.0 },
    srilanka: { name: 'Sri Lanka', lon: 80.75, lat: 7.85, cell: 2.5 },
    britain: { name: 'Great Britain', lon: -3.0, lat: 54.6, cell: 3.0 },
    madagascar: { name: 'Madagascar', lon: 46.8, lat: -19.0, cell: 4.4 },
    cuba: { name: 'Cuba', lon: -79.4, lat: 21.5, cell: 1.6 },
    japan: { name: 'Japan', lon: 137.6, lat: 37.5, cell: 3.2 },
    hidden: { name: 'Tasmania', lon: 146.4, lat: -42.1, cell: 1.5 },
    training: { name: 'Cyprus', lon: 33.45, lat: 35.12, cell: 1.25 },
  };

  /* ---------- painting ---------- */
  function hash(a, b) { let h = (Math.round(a * 1000) * 374761393 + Math.round(b * 1000) * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  /* Midpoint displacement: deterministic coastal wiggles, deeper when zoomed in. */
  function wiggle(poly, depth) {
    if (depth <= 0) return poly;
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      out.push(a);
      const seg = subdivide(a, b, depth);
      for (const p of seg) out.push(p);
    }
    return out;
  }
  function subdivide(a, b, depth) {
    if (depth <= 0) return [];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 0.02) return [];
    const h = hash(a[0] + b[0], a[1] + b[1]) - 0.5, off = h * len * 0.32;
    const m = [(a[0] + b[0]) / 2 - dy / len * off, (a[1] + b[1]) / 2 + dx / len * off];
    return subdivide(a, m, depth - 1).concat([m], subdivide(m, b, depth - 1));
  }
  // Outlines are wiggled once per detail level, and their bounding boxes kept, so painting a
  // small region doesn't redo every coastline on Earth.
  const wigCache = new Map(), bbCache = new Map();
  function wiggled(poly, d) { let m = wigCache.get(poly); if (!m) wigCache.set(poly, m = []); return m[d] || (m[d] = wiggle(poly, d)); }
  /* A mountain range is a line, not a loop. */
  const lineCache = new Map();
  function wiggledLine(line, d) {
    let m = lineCache.get(line); if (!m) lineCache.set(line, m = []);
    if (m[d]) return m[d];
    const out = [];
    for (let i = 0; i < line.length - 1; i++) { out.push(line[i]); for (const p of subdivide(line[i], line[i + 1], d)) out.push(p); }
    out.push(line[line.length - 1]);
    return (m[d] = out);
  }
  function bbox(poly) {
    let b = bbCache.get(poly);
    if (!b) { b = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of poly) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); } bbCache.set(poly, b); }
    return b;
  }
  function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  const sat = x => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smooth = (a, b, x) => { const k = sat((x - a) / (b - a)); return k * k * (3 - 2 * k); };

  /* ---------- 3D value noise, sampled on the sphere ----------
   * Terrain and clouds are a function of where a point is on the globe, so there is
   * no seam at the date line, no pinching at the poles, and a puzzle region painted
   * close up has exactly the hills the globe shows. */
  const PERM = new Uint8Array(512), VAL = new Float32Array(256);
  (function () {
    let a = 0x51f15e;
    const R = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const p = [];
    for (let i = 0; i < 256; i++) { p.push(i); VAL[i] = R(); }
    for (let i = 255; i > 0; i--) { const j = (R() * (i + 1)) | 0, t = p[i]; p[i] = p[j]; p[j] = t; }
    for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  })();
  function noise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const X = xi & 255, Y = yi & 255, Z = zi & 255;
    const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z, B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
    const a0 = VAL[PERM[AA]], b0 = VAL[PERM[BA]], c0 = VAL[PERM[AB]], d0 = VAL[PERM[BB]];
    const a1 = VAL[PERM[AA + 1]], b1 = VAL[PERM[BA + 1]], c1 = VAL[PERM[AB + 1]], d1 = VAL[PERM[BB + 1]];
    const x00 = a0 + (b0 - a0) * u, x10 = c0 + (d0 - c0) * u, x01 = a1 + (b1 - a1) * u, x11 = c1 + (d1 - c1) * u;
    const y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
    return y0 + (y1 - y0) * w;
  }
  function fbm3(x, y, z, oct, gain) {
    let s = 0, a = 1, n = 0; gain = gain || 0.5;
    for (let o = 0; o < oct; o++) { s += a * noise3(x, y, z); n += a; a *= gain; x = x * 2.03 + 17.1; y = y * 2.03 + 3.7; z = z * 2.03 + 9.2; }
    return s / n;
  }
  /* Ridged noise: sharp crests, for mountain ranges. */
  function ridge3(x, y, z, oct) {
    let s = 0, a = 1, n = 0;
    for (let o = 0; o < oct; o++) { const v = 1 - Math.abs(2 * noise3(x, y, z) - 1); s += a * v * v; n += a; a *= 0.5; x = x * 2.07 + 5.3; y = y * 2.07 + 11.9; z = z * 2.07 + 1.7; }
    return s / n;
  }
  const BASE = 1 / (14 * Math.PI / 180);   // the broadest hills are about 14° across

  /* Paint the box lon0..lon1 × lat0..lat1 (lat1 north) into a w×h canvas.
   * A generator: it yields now and then so a caller can spread the work over frames.
   * opt.extras also returns c.relief (height, grey) and c.rough (shiny sea, matte land). */
  function* paintSteps(lon0, lat0, lon1, lat1, w, h, opt) {
    opt = opt || {};
    const c = mk(w, h), g = c.getContext('2d', { willReadFrequently: true });
    const sx = w / (lon1 - lon0), sy = h / (lat1 - lat0);
    const X = lon => (lon - lon0) * sx, Y = lat => (lat1 - lat) * sy;
    const pxPerDeg = Math.max(sx, sy);
    const depth = Math.max(1, Math.min(6, Math.round(Math.log2(pxPerDeg / 1.2))));
    const whole = (lon1 - lon0) >= 359;
    const wrapShifts = (lon1 - lon0) >= 300 ? [-360, 0, 360] : [0, -360, 360];
    const path = (ctx, poly, d) => {
      const bb = bbox(poly);
      if (bb[3] < lat0 - 5 || bb[1] > lat1 + 5) return;
      let p = null;
      for (const s of wrapShifts) {
        // Skip copies that can't touch the view.
        if (bb[2] + s < lon0 - 5 || bb[0] + s > lon1 + 5) continue;
        p = p || wiggled(poly, d);
        ctx.moveTo(X(p[0][0] + s), Y(p[0][1]));
        for (let i = 1; i < p.length; i++) ctx.lineTo(X(p[i][0] + s), Y(p[i][1]));
        ctx.closePath();
      }
    };
    const landPath = ctx => { ctx.beginPath(); for (const k in LAND) path(ctx, LAND[k], depth); };
    const latAt = y => lat1 - y / sy;
    const nz = noiseTile();

    // Ocean: deep blue, a little lighter and greener toward the tropics, with a faint swell.
    const sea = g.createLinearGradient(0, 0, 0, h);
    for (let k = 0; k <= 8; k++) {
      const lat = lat1 - (lat1 - lat0) * k / 8, t = Math.cos(lat * Math.PI / 180);
      sea.addColorStop(k / 8, `rgb(${Math.round(10 + t * 12)},${Math.round(36 + t * 38)},${Math.round(84 + t * 40)})`);
    }
    g.fillStyle = sea; g.fillRect(0, 0, w, h);
    g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.22;
    const seaTile = Math.max(1, Math.min(4, pxPerDeg / 4));
    g.fillStyle = g.createPattern(nz, 'repeat'); g.scale(seaTile, seaTile); g.fillRect(0, 0, w / seaTile + 1, h / seaTile + 1); g.restore();
    // Shallow shelves: a blurred halo of the coastline, wide and pale, then narrow and bright.
    const blur = Math.max(2, Math.min(28, pxPerDeg * 0.9));
    g.save(); g.filter = `blur(${blur * 1.8}px)`; g.fillStyle = 'rgba(40,110,150,0.45)'; landPath(g); g.fill(); g.restore();
    g.save(); g.filter = `blur(${blur}px)`; g.fillStyle = 'rgba(64,150,178,0.5)'; landPath(g); g.fill(); g.restore();
    g.save(); g.filter = `blur(${blur * 0.35}px)`; g.fillStyle = 'rgba(96,190,196,0.45)'; landPath(g); g.fill(); g.restore();
    yield;

    // Land, then biome patches painted only onto land.
    const land = mk(w, h), lg = land.getContext('2d');
    const base = lg.createLinearGradient(0, 0, 0, h);
    for (let k = 0; k <= 8; k++) {
      const lat = latAt(h * k / 8), a = Math.abs(lat);
      const col = a > 62 ? [122, 124, 100] : a > 50 ? [58, 98, 58] : a > 35 ? [84, 122, 66] : a > 23 ? [136, 140, 88] : [56, 118, 54];
      base.addColorStop(k / 8, `rgb(${col.join(',')})`);
    }
    lg.fillStyle = base; lg.fillRect(0, 0, w, h);
    const blob = (lon, lat, rx, ry, col, a) => {
      for (const s of wrapShifts) {
        const x = X(lon + s), y = Y(lat), r = Math.max(rx * sx, 1);
        if (x + r < 0 || x - r > w) continue;
        lg.save(); lg.translate(x, y); lg.scale(1, (ry * sy) / r);
        const gr = lg.createRadialGradient(0, 0, 0, 0, 0, r);
        gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(0.6, `rgba(${col},${a * 0.7})`); gr.addColorStop(1, `rgba(${col},0)`);
        lg.fillStyle = gr; lg.fillRect(-r, -r, r * 2, r * 2); lg.restore();
      }
    };
    for (const [lon, lat, rx, ry] of FORESTS) blob(lon, lat, rx, ry, '28,86,42', 0.75);
    for (const [lon, lat, rx, ry] of DESERTS) blob(lon, lat, rx, ry, '214,184,124', 0.95);
    // Mountains come from the relief pass below: shape, bare rock and snow.
    const rangeCopies = (r, rw) => {   // the wrap shifts of range r that can touch the view
      const bb = bbox(r), mar = rw * 1.6 + 1;
      if (bb[3] < lat0 - mar || bb[1] > lat1 + mar) return [];
      return wrapShifts.filter(s => !(bb[2] + s < lon0 - mar || bb[0] + s > lon1 + mar));
    };
    // Fine texture so land doesn't look flat at any zoom.
    lg.save(); lg.globalCompositeOperation = 'overlay'; lg.globalAlpha = 0.4;
    const tileScale = Math.max(0.5, Math.min(3, pxPerDeg / 6));
    lg.fillStyle = lg.createPattern(nz, 'repeat'); lg.scale(tileScale, tileScale); lg.fillRect(0, 0, w / tileScale + 1, h / tileScale + 1); lg.restore();
    // Cut the land layer to the coastline and lay it down.
    lg.globalCompositeOperation = 'destination-in'; landPath(lg); lg.fill();
    g.drawImage(land, 0, 0);
    // Ice: Greenland, Antarctica, high Arctic.
    g.save(); g.fillStyle = 'rgba(236,243,248,0.96)';
    g.beginPath(); for (const k of ['greenland', 'antarctica', 'ellesmere', 'svalbard', 'devon']) path(g, LAND[k], depth); g.fill();
    g.restore();
    // Lakes and inland seas.
    g.save(); g.fillStyle = 'rgb(24,72,116)'; g.beginPath(); for (const k in LAKES) path(g, LAKES[k], depth); g.fill(); g.restore();
    // A thin pale beach line.
    g.save(); g.strokeStyle = 'rgba(230,222,180,0.3)'; g.lineWidth = Math.max(0.6, Math.min(2.5, pxPerDeg * 0.08)); landPath(g); g.stroke(); g.restore();
    // Sea ice near the poles.
    if (lat1 > 70) { const gr = g.createLinearGradient(0, Y(90), 0, Y(70)); gr.addColorStop(0, 'rgba(235,244,250,0.9)'); gr.addColorStop(1, 'rgba(235,244,250,0)'); g.fillStyle = gr; g.fillRect(0, Y(90), w, Y(70) - Y(90)); }
    yield;

    /* ---- Relief: hills everywhere, ridged mountains along the ranges, lit from the north-west. ---- */
    const mc = mk(w, h), mg = mc.getContext('2d', { willReadFrequently: true });
    mg.fillStyle = '#fff'; landPath(mg); mg.fill();
    mg.globalCompositeOperation = 'destination-out'; mg.beginPath(); for (const k in LAKES) path(mg, LAKES[k], depth); mg.fill();
    const rc = mk(w, h), rg = rc.getContext('2d', { willReadFrequently: true });
    rg.strokeStyle = '#fff'; rg.lineCap = 'round'; rg.lineJoin = 'round';
    RANGES.forEach((r, ri) => {
      const rw = RANGE_W[ri] || 2;
      for (const s of rangeCopies(r, rw)) {
        rg.filter = `blur(${Math.max(1, rw * 0.42 * pxPerDeg)}px)`; rg.lineWidth = Math.max(2, rw * pxPerDeg);
        rg.beginPath(); wiggledLine(r, Math.min(depth, 3)).forEach((q, i) => (i ? rg.lineTo(X(q[0] + s), Y(q[1])) : rg.moveTo(X(q[0] + s), Y(q[1])))); rg.stroke();
      }
    });
    const img = g.getImageData(0, 0, w, h), d = img.data, md = mg.getImageData(0, 0, w, h).data, rd = rg.getImageData(0, 0, w, h).data;
    yield;
    const H = new Float32Array(w * h), TONE = new Float32Array(w * h);
    const oct = Math.max(3, Math.min(8, Math.floor(Math.log2(pxPerDeg * 14 / 3)) + 1));
    const cosL = new Float32Array(w), sinL = new Float32Array(w);
    for (let x = 0; x < w; x++) { const lon = (lon0 + (x + 0.5) / sx) * Math.PI / 180; cosL[x] = Math.cos(lon); sinL[x] = Math.sin(lon); }
    const cosLat = new Float32Array(h);
    for (let y = 0; y < h; y++) {
      const lat = latAt(y + 0.5) * Math.PI / 180, cl = Math.cos(lat), sl = Math.sin(lat); cosLat[y] = cl;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!md[i * 4 + 3]) continue;
        const px = cl * cosL[x] * BASE, py = sl * BASE, pz = cl * sinL[x] * BASE;
        const n = fbm3(px + 3.1, py + 7.7, pz + 1.3, oct, 0.5);
        const mt = rd[i * 4 + 3] / 255;
        let e = 0.3 * n;
        // Fade the mountains in from nothing, so there is no step in height (which would shade as a line).
        if (mt > 0.002) { const r = ridge3(px * 2.2 + 5.1, py * 2.2 + 2.9, pz * 2.2 + 8.3, oct - 1); e += mt * smooth(0, 0.25, mt) * (0.1 + 0.62 * r); }
        H[i] = e; TONE[i] = n;
      }
      if ((y & 15) === 15) yield;
    }
    // Shade: the slope toward the light brightens, away from it darkens.
    const LX = -0.62, LY = 0.62, GAIN = 1.7, degX = 1 / sx, degY = 1 / sy;
    const relief = opt.extras ? mk(w, h) : null, rough = opt.extras ? mk(w, h) : null;
    const rImg = relief ? relief.getContext('2d').createImageData(w, h) : null, oImg = rough ? rough.getContext('2d').createImageData(w, h) : null;
    for (let y = 0; y < h; y++) {
      const cl = Math.max(0.05, cosLat[y]);
      for (let x = 0; x < w; x++) {
        const i = y * w + x, k = i * 4, m = md[k + 3] / 255;
        if (rImg) { const hv = Math.round(sat(H[i] * 1.6) * 255); rImg.data[k] = rImg.data[k + 1] = rImg.data[k + 2] = hv; rImg.data[k + 3] = 255; }
        if (oImg) { const icy = d[k] > 200 && d[k + 1] > 205 ? 1 : 0, ro = Math.round(78 + (238 - 78) * m - icy * 50); oImg.data[k] = oImg.data[k + 1] = oImg.data[k + 2] = ro; oImg.data[k + 3] = 255; }
        if (!m) continue;
        const hc = H[i];
        const xl = x > 0 ? i - 1 : whole ? i + w - 1 : i, xr = x < w - 1 ? i + 1 : whole ? i - w + 1 : i;
        const hl = md[xl * 4 + 3] ? H[xl] : hc, hr = md[xr * 4 + 3] ? H[xr] : hc;
        const hu = y > 0 && md[(i - w) * 4 + 3] ? H[i - w] : hc, hd = y < h - 1 && md[(i + w) * 4 + 3] ? H[i + w] : hc;
        const gx = (hr - hl) / (2 * degX * cl), gy = (hu - hd) / (2 * degY);
        let s = 1 + (-gx * LX - gy * LY) * GAIN;
        s = s < 0.52 ? 0.52 : s > 1.5 ? 1.5 : s;
        const tone = 0.9 + 0.2 * TONE[i];
        let r = d[k] * s * tone, gg = d[k + 1] * s * tone, b = d[k + 2] * s * tone;
        // Snow on the high peaks; bare rock just below.
        const mt = rd[k + 3] / 255;
        const rock = Math.min(0.75, mt * 0.3 + smooth(0.26, 0.48, hc) * mt * 0.5), snow = smooth(0.5, 0.68, hc) * mt;
        r += (128 * s - r) * rock; gg += (116 * s - gg) * rock; b += (100 * s - b) * rock;
        r += (244 * Math.min(1.1, s) - r) * snow; gg += (246 * Math.min(1.1, s) - gg) * snow; b += (250 * Math.min(1.1, s) - b) * snow;
        // Blend at the coast, where the pixel is only partly land.
        d[k] = d[k] + (r - d[k]) * m; d[k + 1] = d[k + 1] + (gg - d[k + 1]) * m; d[k + 2] = d[k + 2] + (b - d[k + 2]) * m;
      }
      if ((y & 31) === 31) yield;
    }
    g.putImageData(img, 0, 0);
    if (relief) { relief.getContext('2d').putImageData(rImg, 0, 0); rough.getContext('2d').putImageData(oImg, 0, 0); c.relief = relief; c.rough = rough; }
    return c;
  }
  const run = it => { let r; while (!(r = it.next()).done); return r.value; };
  function paintBox(lon0, lat0, lon1, lat1, w, h, opt) { return run(paintSteps(lon0, lat0, lon1, lat1, w, h, opt)); }

  let nzTile = null;
  function noiseTile() {
    if (nzTile) return nzTile;
    const N = 128, c = mk(N, N), g = c.getContext('2d'), img = g.createImageData(N, N);
    const v = (x, y, s) => hash(((x % s) + s) % s + s * 7, ((y % s) + s) % s + s * 13);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let n = 0, a = 0.5;
      for (const s of [8, 16, 32, 64]) {
        const fx = x * s / N, fy = y * s / N, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        const sm = t => t * t * (3 - 2 * t), u = sm(tx), w2 = sm(ty);
        const val = (v(ix, iy, s) * (1 - u) + v(ix + 1, iy, s) * u) * (1 - w2) + (v(ix, iy + 1, s) * (1 - u) + v(ix + 1, iy + 1, s) * u) * w2;
        n += val * a; a *= 0.5;
      }
      const k = (y * N + x) * 4, b = Math.round(n * 1.4 * 255 - 50);
      img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.max(0, Math.min(255, b)); img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return (nzTile = c);
  }

  /* Clouds for the globe: grey = cover (for an alpha map). Streaky bands, thick at the
   * equator and the stormy mid-latitudes, thin over the subtropical deserts. */
  function* cloudSteps(w, h) {
    const c = mk(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    const cosL = new Float32Array(w), sinL = new Float32Array(w);
    for (let x = 0; x < w; x++) { const a = ((x + 0.5) / w * 360 - 180) * Math.PI / 180; cosL[x] = Math.cos(a); sinL[x] = Math.sin(a); }
    for (let y = 0; y < h; y++) {
      const lat = (90 - (y + 0.5) / h * 180) * Math.PI / 180, cl = Math.cos(lat), sl = Math.sin(lat), A = Math.abs(lat) / (Math.PI / 2);
      const band = 0.07 * Math.exp(-Math.pow(A / 0.1, 2)) - 0.09 * Math.exp(-Math.pow((A - 0.28) / 0.1, 2)) + 0.07 * Math.exp(-Math.pow((A - 0.62) / 0.12, 2)) - 0.12 * smooth(0.85, 1, A);
      for (let x = 0; x < w; x++) {
        const px = cl * cosL[x], pz = cl * sinL[x];
        const wv = noise3(px * 2 + 4, sl * 2 + 8, pz * 2 + 1) - 0.5, w2 = noise3(px * 7 + 14, sl * 7 + 3, pz * 7 + 9) - 0.5;
        const n = fbm3(px * 2.8 + wv * 1.4 + w2 * 0.35 + 20, sl * 5.0 + 3 + w2 * 0.5, pz * 2.8 - wv * 1.4 + w2 * 0.35, 8, 0.58);
        const v = Math.pow(smooth(0.5, 0.70, n + band), 1.1) * 255, k = (y * w + x) * 4;
        d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255;
      }
      if ((y & 15) === 15) yield;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  /* The box (lon/lat) that one puzzle region covers, for a cols×rows region. */
  function regionBox(id, cols, rows) {
    const r = REGIONS[id]; if (!r) return null;
    const k = Math.cos(r.lat * Math.PI / 180);
    const hh = r.cell * rows, ww = r.cell * cols / Math.max(0.2, k);
    return { lon0: r.lon - ww / 2, lon1: r.lon + ww / 2, lat0: r.lat - hh / 2, lat1: r.lat + hh / 2 };
  }

  /* Where on Earth the pieces without a map of their own belong (puzzle id → lon, lat).
   * Spread out at mid-latitudes, so every pin can be turned to face the camera. */
  const PLACES = {
    council: { name: 'Lake Chad', lon: 18, lat: 12 }, aroundback: { name: 'Great Plains', lon: -100, lat: 40 }, bendit: { name: 'Amazon', lon: -62, lat: -8 },
    mirror: { name: 'Carpathians', lon: 25, lat: 47 }, letgo: { name: 'Hawaii', lon: -155, lat: 20 }, pushpull: { name: 'Mongolia', lon: 102, lat: 47 },
    miners: { name: 'Uluru', lon: 131, lat: -25 }, ocean: { name: 'South Atlantic', lon: -22, lat: -30 }, tractortest: { name: 'Tibet', lon: 88, lat: 32 },
    rhythm: { name: 'Patagonia', lon: -69, lat: -44 }, salvage: { name: 'Kalahari', lon: 22, lat: -24 }, beacon: { name: 'South Pacific', lon: -140, lat: -30 },
    heavy: { name: 'Urals', lon: 60, lat: 58 }, flare: { name: 'Hudson Bay', lon: -88, lat: 58 }, bigrelay: { name: 'Kamchatka', lon: 160, lat: 55 },
    shell: { name: 'Indian Ocean', lon: 88, lat: -28 }, twinsuns: { name: 'Greenland', lon: -42, lat: 70 },
  };
  SG.EarthMap = {
    places: PLACES,
    /* A puzzle's place on Earth: its map region, or its entry in PLACES. */
    placeOf: (id, def) => (def && def.map && REGIONS[def.map]) || PLACES[id] || null,
    paint: (w, h, opt) => paintBox(-180, -90, 180, 90, w || 2048, h || 1024, opt),
    /* The same, as a generator: run it a slice at a time; its return value is the canvas. */
    paintSteps: (w, h, opt) => paintSteps(-180, -90, 180, 90, w || 2048, h || 1024, opt),
    cloudSteps: (w, h) => cloudSteps(w || 1024, h || 512),
    paintBox,
    regions: REGIONS,
    regionBox,
    noise3, fbm3,
    /* A canvas for a whole puzzle region, ppc pixels per board cell. */
    paintRegion(id, cols, rows, ppc) {
      const b = regionBox(id, cols, rows); if (!b) return null;
      return paintBox(b.lon0, b.lat0, b.lon1, b.lat1, cols * (ppc || 128), rows * (ppc || 128));
    },
  };
})();
