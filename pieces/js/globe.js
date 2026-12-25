/* PIECES OF HOME — a close-up Earth, for the puzzles played on the whole globe (City Lights, The Long Wind).
 *   const g = SG.Globe.make(X, at)     builds one at a spot far from everything else
 *   g.dir(lon, lat)                    unit vector (same space as globerules.js); g.pos(d, h) = point h radii out
 *   g.look({ lon, lat, dist, ease })   glide the camera round to a place; g.step(dt) once a frame
 *   g.pick(e)                          the unit vector under the pointer, or null; g.screen(d) = pixels
 *   g.U                                shader uniforms: sun, city lights, dry and green land, clouds
 *   g.close()                          throws everything away
 * SG.Globe.prepare() paints a sharper map in the background, so the first puzzle doesn't wait for it. */
(function () {
  'use strict';
  const SG = window.SG, G = SG.Globe = {}, R = G.R = 100, PI = Math.PI, RAD = PI / 180;
  const rules = SG.GlobeRules;
  let hi = null, busy = null, lights = null;

  /* ---------- textures ---------- */
  G.prepare = function () {
    if (hi || busy || !SG.EarthMap) return busy;
    const it = SG.EarthMap.paintSteps(4096, 2048);
    busy = new Promise(done => {
      const go = () => { const t0 = performance.now(); let r; do r = it.next(); while (!r.done && performance.now() - t0 < 7); if (r.done) { hi = r.value; busy = null; done(hi); } else setTimeout(go, 9); };
      setTimeout(go, 60);
    });
    return busy;
  };
  /* The world's big cities, for the night lights: lon, lat, size. */
  const CITY = [-74, 40.7, 9, -87.6, 41.9, 7, -118.2, 34, 8, -122.3, 37.8, 6, -95.4, 29.8, 6, -96.8, 32.8, 6, -84.4, 33.7, 5, -80.2, 25.8, 5, -77, 38.9, 6, -71, 42.3, 5, -79.4, 43.7, 6, -73.6, 45.5, 4, -123, 49.2, 4, -104.9, 39.7, 4, -112, 33.4, 4, -90, 30, 3, -93.2, 45, 4, -122.3, 47.6, 4, -99.1, 19.4, 9, -103.3, 20.7, 4, -100.3, 25.7, 4, -90.5, 14.6, 3, -82.4, 23.1, 3, -69.9, 18.5, 3, -79.5, 9, 3,
    -74, 4.7, 6, -66.9, 10.5, 4, -78.5, -0.2, 3, -77, -12, 6, -68.1, -16.5, 3, -70.7, -33.4, 5, -58.4, -34.6, 8, -56.2, -34.9, 3, -46.6, -23.5, 9, -43.2, -22.9, 7, -47.9, -15.8, 4, -38.5, -12.9, 4, -34.9, -8, 4, -38.5, -3.7, 4, -60, -3.1, 3, -51.2, -30, 4, -64.2, -31.4, 3, -57.6, -25.3, 3,
    -0.1, 51.5, 8, 2.3, 48.9, 8, -3.7, 40.4, 6, 2.2, 41.4, 5, -9.1, 38.7, 4, 4.9, 52.4, 6, 4.4, 50.8, 5, 7, 51.4, 7, 13.4, 52.5, 5, 10, 53.5, 4, 11.6, 48.1, 5, 9.2, 45.5, 6, 12.5, 41.9, 5, 14.3, 40.8, 4, 16.4, 48.2, 4, 19, 47.5, 4, 21, 52.2, 4, 18, 59.3, 4, 10.7, 59.9, 3, 12.6, 55.7, 4, 25, 60.2, 3, 30.3, 59.9, 5, 37.6, 55.8, 9, 30.5, 50.4, 5, 26.1, 44.4, 4, 23.7, 38, 4, 29, 41, 8, 32.9, 39.9, 4, -2.2, 53.5, 5, -6.3, 53.3, 3, 44, 56.3, 3, 49.1, 55.8, 3, 60.6, 56.8, 3, 82.9, 55, 3,
    31.2, 30, 8, 30, 31.2, 5, 32.6, 25.7, 3, 32.9, 24.1, 2, 31.5, 28, 3, 32.5, 15.6, 5, -7.6, 33.6, 5, 3, 36.7, 4, 10.2, 36.8, 3, 13.2, 32.9, 3, -17.4, 14.7, 4, -8, 12.6, 3, 3.4, 6.5, 8, -0.2, 5.6, 5, -4, 5.3, 4, 7.5, 9, 4, 8.5, 12, 4, 38.7, 9, 5, 36.8, -1.3, 5, 32.6, 0.3, 4, 39.3, -6.8, 4, 15.3, -4.3, 6, 13.2, -8.8, 4, 28, -26.2, 8, 18.4, -33.9, 5, 31, -29.9, 4, 32.6, -25.9, 3, 31, -17.8, 3, 28.3, -15.4, 3, 47.5, -18.9, 3,
    34.8, 32.1, 5, 36.3, 33.5, 3, 44.4, 33.3, 5, 51.4, 35.7, 7, 46.7, 24.7, 5, 39.2, 21.5, 4, 55.3, 25.2, 6, 48, 29.4, 4, 67, 24.9, 7, 74.3, 31.5, 6, 69.2, 34.5, 3, 69.2, 41.3, 4, 76.9, 43.2, 3, 77.2, 28.6, 9, 72.9, 19, 9, 88.4, 22.6, 8, 80.3, 13.1, 6, 77.6, 13, 6, 78.5, 17.4, 6, 72.6, 23, 5, 90.4, 23.8, 8, 85.3, 27.7, 3, 79.9, 6.9, 3, 80.9, 26.8, 4, 75.8, 26.9, 4,
    96.2, 16.8, 5, 100.5, 13.8, 7, 105.8, 21, 5, 106.7, 10.8, 7, 101.7, 3.1, 6, 103.8, 1.3, 7, 106.8, -6.2, 9, 112.7, -7.3, 5, 98.7, 3.6, 3, 121, 14.6, 8, 114.2, 22.3, 8, 113.3, 23.1, 9, 118.1, 24.5, 5, 121.5, 25, 6, 121.5, 31.2, 9, 118.8, 32, 6, 114.3, 30.6, 6, 106.5, 29.6, 6, 104, 30.7, 6, 108.9, 34.3, 5, 113.6, 34.8, 6, 116.4, 39.9, 9, 117.2, 39.1, 6, 120.4, 36, 5, 123.4, 41.8, 5, 126.6, 45.8, 4, 126.9, 37.6, 9, 129, 35.2, 5, 139.7, 35.7, 10, 135.5, 34.7, 8, 136.9, 35.2, 6, 130.4, 33.6, 5, 141.3, 43, 4, 131.9, 43.1, 3, 104.3, 52.3, 2, 87.6, 43.8, 3,
    115.9, -32, 5, 130.8, -12.5, 3, 138.6, -34.9, 5, 145, -37.8, 7, 151.2, -33.9, 8, 153, -27.5, 6, 149.1, -35.3, 3, 145.8, -16.9, 4, 146.8, -19.3, 3, 133.9, -23.7, 2, 174.8, -36.9, 4, 174.8, -41.3, 3, 147.2, -9.4, 3];
  function nightCanvas() {
    if (lights) return lights;
    const w = 4096, h = 2048, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    let seed = 11; const rnd = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; }, gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 1.1;
    const X = lon => (lon + 180) / 360 * w, Y = lat => (90 - lat) / 180 * h; g.globalCompositeOperation = 'lighter';
    const spot = (x, y, r, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.3, `rgba(255,255,255,${a * 0.4})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    const n = CITY.length / 3, P = i => [CITY[i * 3], CITY[i * 3 + 1], CITY[i * 3 + 2]];
    for (let i = 0; i < n; i++) {
      const [lon, lat, s] = P(i), k = 1 / Math.max(0.3, Math.cos(lat * RAD)); spot(X(lon), Y(lat), 5 + s * 2.2, 0.75);
      for (let j = 0; j < s * s * 6 + 30; j++) { const d = s * 0.34 + 0.4, x = X(lon + gauss() * d * k), y = Y(lat + gauss() * d), a = 0.2 + rnd() * 0.6; g.fillStyle = `rgba(255,255,255,${a})`; const q = rnd() < 0.12 ? 2 : 1; g.fillRect(x, y, q, q); }
      // Roads and towns strung out toward the nearest neighbours.
      const near = []; for (let j = 0; j < n; j++) if (j !== i) { const b = P(j), d = Math.hypot((b[0] - lon) / k, b[1] - lat); if (d < 13) near.push([d, b]); }
      near.sort((a, b) => a[0] - b[0]).slice(0, 3).forEach(([d, b]) => { const bend = gauss() * 0.6; for (let t = 0.04; t < 1; t += 0.05 / d) { const o = Math.sin(t * PI) * bend, x = X(lon + (b[0] - lon) * t + o + gauss() * 0.09), y = Y(lat + (b[1] - lat) * t + o * 0.6 + gauss() * 0.09); g.fillStyle = `rgba(255,255,255,${0.12 + rnd() * 0.35 * rnd()})`; g.fillRect(x, y, 1, 1); if (rnd() < 0.02) spot(x, y, 4, 0.4); } });
    }
    // Nothing shines out at sea.
    const e = SG.Scene.kit().canv.earth, m = document.createElement('canvas'); m.width = 2048; m.height = 1024; const mg = m.getContext('2d'); mg.drawImage(e, 0, 0, 2048, 1024);
    const im = mg.getImageData(0, 0, 2048, 1024), d = im.data; for (let i = 0; i < d.length; i += 4) { const sea = d[i + 2] > d[i] + 14 && d[i + 2] > d[i + 1] - 6; d[i] = d[i + 1] = d[i + 2] = sea ? 0 : 255; }
    mg.putImageData(im, 0, 0); g.globalCompositeOperation = 'multiply'; g.imageSmoothingEnabled = true; g.filter = 'blur(1.5px)'; g.drawImage(m, 0, 0, w, h); g.filter = 'none';
    return (lights = c);
  }

  G.night = nightCanvas;

  const FRAG = `
    uniform sampler2D uMap, uLights, uCloud; uniform vec3 uSun, uEye; uniform float uT, uAll, uClouds, uNight; uniform vec4 uLit[24]; uniform vec4 uDry[3]; uniform float uGreen[3];
    varying vec2 vUv; varying vec3 vP;
    void main(){
      vec3 n = normalize(vP), v = normalize(uEye - vP); vec3 t = texture2D(uMap, vUv).rgb, base = pow(t, vec3(2.1));
      float sea = smoothstep(0.02, 0.10, t.b - t.r), lum = dot(base, vec3(0.3, 0.5, 0.2)), wave = 0.0;
      for (int i = 0; i < 3; i++) { float a = acos(clamp(dot(n, uDry[i].xyz), -1.0, 1.0)), r = uDry[i].w; if (r <= 0.0) continue;
        float m = smoothstep(r * 1.5, r * 0.75, a) * (1.0 - sea), g = smoothstep(0.0, 0.25, uGreen[i] * 1.3 - a / r * 0.75);
        base = mix(base, mix(vec3(0.62, 0.40, 0.20) * (0.35 + lum * 1.5), vec3(0.035, 0.30, 0.055) * (0.55 + lum * 3.6), g), m * 0.85);
        wave += m * exp(-pow((uGreen[i] * 1.3 - a / r * 0.75 - 0.12) * 9.0, 2.0)) * step(0.01, uGreen[i]) * step(uGreen[i], 0.995); }
      float nl = dot(n, uSun), day = smoothstep(-0.16, 0.22, nl);
      float cl = texture2D(uCloud, vUv + vec2(uT * 0.0006, 0.0)).r * uClouds, sh = texture2D(uCloud, vUv + vec2(uT * 0.0006 + 0.0022, 0.0016)).r * uClouds;
      vec3 dayC = base * (0.05 + 1.5 * max(nl, 0.0)) * (1.0 - sh * 0.5); vec3 hv = normalize(uSun + v); dayC += sea * vec3(1.0, 0.86, 0.62) * (pow(max(dot(n, hv), 0.0), 90.0) * 0.55 + pow(max(dot(n, hv), 0.0), 14.0) * 0.07) * step(0.0, nl);
      dayC = mix(dayC, vec3(0.96, 0.98, 1.0) * (0.08 + 1.0 * max(nl, 0.0)), cl * 0.9);
      // Night is lit by the Moon, over the viewer's left shoulder: blue land, a sheen on the sea, silver cloud, and a faint line round every coast.
      vec3 e0 = normalize(uEye), mr = normalize(cross(vec3(0.0, 1.0, 0.0), e0)), md = normalize(e0 * 0.62 - mr * 0.62 + vec3(0.0, 0.55, 0.0)); float ml = pow(max(dot(n, md), 0.0), 1.4);
      float lum2 = dot(pow(texture2D(uMap, vUv + vec2(0.0011, -0.0011)).rgb, vec3(2.1)), vec3(0.3, 0.5, 0.2)), relief = clamp(1.0 + (lum - lum2) * 9.0, 0.45, 1.8) * (1.0 - sea) + sea;
      vec3 nightC = base * vec3(0.10, 0.19, 0.36) * (0.18 + 1.25 * ml) * relief + vec3(0.0010, 0.0030, 0.0090) + (1.0 - sea) * vec3(0.0050, 0.0110, 0.0200) * (0.3 + 1.2 * ml);
      float mh = max(dot(n, normalize(md + v)), 0.0); nightC += sea * vec3(0.30, 0.48, 0.80) * (pow(mh, 220.0) * 0.16 + pow(mh, 26.0) * 0.030) * (1.0 - cl);
      nightC = mix(nightC * (1.0 - sh * 0.35), vec3(0.060, 0.088, 0.135) * (0.10 + 1.15 * ml), cl * 0.72);
      nightC += vec3(0.05, 0.22, 0.42) * 4.0 * sea * (1.0 - sea) * (0.07 + 0.10 * ml);
      float lit = uAll, ring = 0.0;
      for (int i = 0; i < 24; i++) { float r = uLit[i].w; if (r <= 0.0) continue; float a = acos(clamp(dot(n, uLit[i].xyz), -1.0, 1.0)); lit = max(lit, smoothstep(r, r * 0.45, a)); float k = (a - r) * 34.0; ring += exp(-k * k) * smoothstep(0.24, 0.05, r); }
      float l = texture2D(uLights, vUv).r; l = l * (0.86 + 0.14 * sin(uT * 3.0 + n.x * 90.0 + n.y * 130.0));
      vec3 gold = mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.86, 0.58), clamp(l * 1.2, 0.0, 1.0));
      nightC += gold * l * (0.045 + lit * 2.3) + vec3(1.0, 0.62, 0.25) * ring * (0.05 + 0.10 * (1.0 - sea));
      nightC += vec3(1.0, 0.55, 0.2) * lit * (1.0 - sea) * 0.018;
      vec3 c = mix(nightC, dayC, day * (1.0 - uNight)); c += vec3(0.95, 0.38, 0.12) * exp(-pow((nl + 0.02) * 11.0, 2.0)) * 0.10 * (1.0 - uNight);
      c += vec3(0.45, 1.0, 0.45) * wave * 0.5;
      float f = pow(1.0 - max(dot(n, v), 0.0), 3.2); c = mix(c, mix(vec3(0.05, 0.16, 0.42), vec3(0.42, 0.70, 1.0), day), f * (0.35 + 0.5 * day));
      c = c / (1.0 + max(max(c.r, c.g), c.b) * 0.22); gl_FragColor = vec4(pow(max(c, 0.0), vec3(0.4545)), 1.0);
    }`;
  const VERT = 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const AIR = 'uniform vec3 uSun, uEye; varying vec3 vP; void main(){ vec3 n = normalize(vP), v = normalize(uEye - vP); float d = -dot(n, v), s = smoothstep(-0.45, 0.5, dot(n, uSun)); float a = pow(clamp(d * 2.6, 0.0, 1.0), 2.6); gl_FragColor = vec4(mix(vec3(0.05, 0.14, 0.42), vec3(0.32, 0.62, 1.0), s) * a * (0.62 + 0.75 * s), 1.0); }';

  G.make = function (X, at) {
    const S = X.S, K = S.kit(), T = K.T, g = {}, root = g.root = new T.Group(); root.position.set(at.x, at.y, at.z); K.scene.add(root);
    const own = [], keep = o => { own.push(o); return o; }, v3 = d => new T.Vector3(d[0], d[1], d[2]);
    const tx = (c, srgb) => { const t = keep(new T.CanvasTexture(c)); t.wrapS = T.RepeatWrapping; t.anisotropy = 8; return t; };
    g.T = T; g.K = K; g.keep = keep; g.v3 = v3; g.dir = (lon, lat) => v3(rules.dir(lon, lat)); g.pos = (d, h) => d.clone().multiplyScalar(R * (h || 1));
    const U = g.U = { uMap: { value: hi ? tx(hi) : tx(K.canv.earth) }, uLights: { value: tx(nightCanvas()) }, uCloud: { value: K.tex.cloud || K.tex.dot }, uSun: { value: new T.Vector3(1, 0.3, 0) }, uEye: { value: new T.Vector3(0, 0, 300) }, uT: { value: 0 }, uAll: { value: 0 }, uClouds: { value: 0 }, uNight: { value: 0 },
      uLit: { value: Array.from({ length: 24 }, () => new T.Vector4()) }, uDry: { value: [0, 1, 2].map(() => new T.Vector4()) }, uGreen: { value: [0, 0, 0] } };
    if (!hi) { G.prepare(); if (busy) busy.then(c => { if (root.parent) U.uMap.value = tx(c); }); }
    const ball = keep(new T.SphereGeometry(R, 160, 100, -PI)), mat = keep(new T.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG })); root.add(new T.Mesh(ball, mat));
    const air = new T.Mesh(keep(new T.SphereGeometry(R * 1.10, 96, 64)), keep(new T.ShaderMaterial({ uniforms: { uSun: U.uSun, uEye: U.uEye }, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: AIR, side: T.BackSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false }))); root.add(air);

    /* ---------- camera ---------- */
    const cam = g.cam = { lon: 0, lat: 0, dist: 300, to: null, set: false, fov: 38 };
    g.look = o => { cam.to = Object.assign({}, cam.to, o); if (o.snap || !cam.set) { cam.lon = o.lon; cam.lat = o.lat; cam.dist = o.dist; cam.set = true; } };
    const near = (a, b) => { let d = b - a; while (d > 180) d -= 360; while (d < -180) d += 360; return d; };
    const right = new T.Vector3(), up = new T.Vector3(), eye = new T.Vector3(), o = new T.Vector3();
    g.step = function (dt) {
      const q = cam.to; if (q) { const e = 1 - Math.exp(-dt * (q.ease || 2)); cam.lon += near(cam.lon, q.lon) * e; cam.lat += (q.lat - cam.lat) * e; cam.dist += (q.dist - cam.dist) * e; }
      U.uT.value += dt;
      const ins = q && q.full ? { left: 0, top: 0, bottom: 0 } : X.boardInsets(), H = innerHeight, W = innerWidth, l = ins.left || 0, top = ins.top || 0, bot = ins.bottom || 0;
      // Keep the globe inside the part of the screen the panels leave free.
      const free = Math.min((W - l) / H * 1.02, (H - top - bot) / H), dist = R + (cam.dist - R) * Math.max(1, 1 / Math.max(0.3, free));
      eye.copy(g.dir(cam.lon, cam.lat)); right.set(0, 1, 0).cross(eye).normalize(); up.copy(eye).cross(right);
      const per = 2 * dist * Math.tan(cam.fov * PI / 360) / H; o.copy(right).multiplyScalar(-l / 2 * per * 0.8).addScaledVector(up, (top - bot) / 2 * per * 0.8);
      const p = eye.clone().multiplyScalar(dist).add(o); U.uEye.value.copy(p);
      S.camLook({ px: at.x + p.x, py: at.y + p.y, pz: at.z + p.z, lx: at.x + o.x, ly: at.y + o.y, lz: at.z + o.z, fov: cam.fov, snap: true, reduce: X.settings.reduce }, dt);
    };
    /* Sunlight from a compass bearing round the point the camera faces: side (degrees) and lift. */
    g.sunAt = (lon, lat) => U.uSun.value.copy(g.dir(lon, lat));
    const rc = new T.Raycaster(), ball2 = new T.Sphere(new T.Vector3(at.x, at.y, at.z), R), hit = new T.Vector3(), m2 = new T.Vector2();
    g.pick = e => { m2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); rc.setFromCamera(m2, K.camera); return rc.ray.intersectSphere(ball2, hit) ? hit.clone().sub(root.position).normalize() : null; };
    const sp = new T.Vector3();
    g.screen = (d, h) => { sp.copy(d).multiplyScalar(R * (h || 1)); const front = sp.dot(U.uEye.value) - R * R * 0.98 > 0; sp.add(root.position).project(K.camera); return { x: (sp.x + 1) / 2 * innerWidth, y: (1 - sp.y) / 2 * innerHeight, front }; };
    g.sprite = (color, size) => { const s = K.glowSprite(color, size); keep(s.material); root.add(s); return s; };
    /* A flat disc laid on the globe round a point: position and uv (-1..1) for shaders. */
    g.disc = (d, deg, h, seg) => {
      const n = seg || 40, a = new T.Vector3(0, 1, 0).cross(d).normalize(), b = d.clone().cross(a), pos = [], uv = [], ix = [];
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const u = i / n * 2 - 1, v = j / n * 2 - 1, r = Math.hypot(u, v), t = r * deg * RAD, q = d.clone().multiplyScalar(Math.cos(t)); if (r) q.addScaledVector(a, u / r * Math.sin(t)).addScaledVector(b, v / r * Math.sin(t)); q.multiplyScalar(R * h); pos.push(q.x, q.y, q.z); uv.push(u, v); if (i < n && j < n) { const k = i * (n + 1) + j; ix.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); } }
      const G2 = keep(new T.BufferGeometry()); G2.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); G2.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); G2.setIndex(ix); return G2;
    };
    g.close = () => { K.scene.remove(root); own.forEach(x => x.dispose()); own.length = 0; };
    return g;
  };
})();
