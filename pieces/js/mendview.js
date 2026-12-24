/* PIECES OF HOME — MEND board graphics.
 * The Loom grid, asteroid rock, the pieces of Earth as thick slabs painted with
 * the real map (earthmap.js), glowing broken edges, welding, dust and sparks, and
 * the arrival and homecoming animations. Rules live in mend.js, flow in main.js.
 *
 * Every piece is drawn in "region space": region cell (0, 0) sits at the piece's
 * origin, so a piece is placed by its translation (tx, ty) alone, exactly like
 * the rules. Broken edges are jagged with jitter that depends only on where the
 * edge is in the region, so two neighbours' edges interlock perfectly. */
(function () {
  'use strict';
  const SG = window.SG, MV = {};
  let T = null, K = null, S = null, V = null, shared = null;
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
  const out3 = t => 1 - Math.pow(1 - t, 3);
  const inOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const outBack = t => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const SLAB_BOT = 0.6, DEPTH = 4.2, BEV = 0.35, TOP = SLAB_BOT + DEPTH + 2 * BEV;
  const TUG_Y = 3.4, TUG_SCALE = 2.0;
  const CYAN = 0x5ef0ff, AMBER = 0xffb347, PLOUGH = 0xc8e36b;
  const VENT = 0xff8a3c, TIDE = 0x4fb4ff, WARM = 0x35e0c0, QUAKE = 0xff6a4a, GHOST = 0xb49aff;
  /* Each place's colours: the fence, the sea under the grid, and what floats around the board. */
  const THEMES = {
    training: { line: 0x5ef0ff, sea: 0x0b3a5a, isle: 'palm' },
    iceland: { line: 0x7fe6ff, sea: 0x0d3d58, isle: 'ice' },
    srilanka: { line: 0x5ff0d0, sea: 0x0b4a50, isle: 'palm' },
    madagascar: { line: 0x9af0a0, sea: 0x0c4a44, isle: 'baobab' },
    britain: { line: 0x8fc8ff, sea: 0x12344f, isle: 'light' },
    cuba: { line: 0x4ff0e0, sea: 0x075260, isle: 'palm' },
    japan: { line: 0xffa0b8, sea: 0x1c2a58, isle: 'blossom' },
    hidden: { line: 0xc0a8ff, sea: 0x241f55, isle: 'gum' },
  };
  let crewModel = null;   // the co-op's tug, built once and reused

  /* ---------- shared resources, made once ---------- */
  function strataCanvases() {
    const w = 512, h = 128, c = K.mk(w, h), g = c.getContext('2d'), e = K.mk(w, h), ge = e.getContext('2d');
    // Top of the canvas is the surface: soil, then layered rock, then hot rock at the bottom.
    const bands = [[0, '#2f2a1e'], [0.07, '#5d4a35'], [0.17, '#8b7457'], [0.29, '#6a5b49'], [0.38, '#a08a69'], [0.5, '#6f6455'], [0.6, '#575049'], [0.7, '#433c38'], [0.8, '#3b2a22'], [0.88, '#6a2408'], [0.95, '#3a0c02']];
    bands.forEach(([y0, col], i) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 * h + Math.sin(x * 0.021 + i * 1.7) * 3 + Math.sin(x * 0.057 + i) * 1.5);
      g.lineTo(w, h); g.closePath(); g.fill();
    });
    for (let i = 0; i < 2600; i++) { const x = Math.random() * w, y = Math.random() * h * 0.86, a = Math.random() * 0.18; g.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,240,210,${a * 0.6})`; g.fillRect(x, y, 1 + Math.random() * 3, 1); }
    // Emissive: magma at the bottom, with brighter veins reaching up.
    ge.fillStyle = '#000'; ge.fillRect(0, 0, w, h);
    const grd = ge.createLinearGradient(0, h * 0.8, 0, h); grd.addColorStop(0, 'rgba(255,90,10,0)'); grd.addColorStop(0.5, 'rgba(255,100,20,0.55)'); grd.addColorStop(1, 'rgba(255,170,60,1)');
    ge.fillStyle = grd; ge.fillRect(0, h * 0.8, w, h * 0.2);
    ge.strokeStyle = 'rgba(255,120,30,0.8)'; ge.lineWidth = 1.5;
    for (let i = 0; i < 26; i++) { let x = Math.random() * w, y = h; ge.beginPath(); ge.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 14; y -= 4 + Math.random() * 6; ge.lineTo(x, y); } ge.stroke(); }
    return { c, e };
  }
  function makeShared() {
    if (shared) return shared;
    const st = strataCanvases();
    const tx = (c, srgb) => { const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; t.wrapS = T.RepeatWrapping; t.anisotropy = 4; return t; };
    const sideMat = new T.MeshStandardMaterial({ map: tx(st.c, true), emissiveMap: tx(st.e, true), emissive: 0xffffff, emissiveIntensity: 1.25, roughness: 0.95, metalness: 0 });
    // Fence curtain gradient.
    const fc = K.mk(4, 64), fg = fc.getContext('2d'), gr = fg.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
    fg.fillStyle = gr; fg.fillRect(0, 0, 4, 64);
    shared = {
      sideMat, fenceTex: new T.CanvasTexture(fc),
      pylonGeo: new T.CylinderGeometry(0.45, 0.8, 4.5, 6), pylonMat: K.metal(0xb9c6d6, 0.35),
      ringGeo: new T.RingGeometry(0.86, 1, 64),
      chevGeo: (() => { const s = new T.Shape(); s.moveTo(0, 0.55); s.lineTo(0.5, -0.1); s.lineTo(0.22, -0.1); s.lineTo(0, 0.2); s.lineTo(-0.22, -0.1); s.lineTo(-0.5, -0.1); s.lineTo(0, 0.55); const g = new T.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g; })(),
      glowGeo: new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      stoneMat: new T.MeshStandardMaterial({ color: 0xa8743a, roughness: 0.95, flatShading: true }),
      basaltMat: new T.MeshStandardMaterial({ color: 0x1c181c, emissive: 0x2a0c02, roughness: 0.95, flatShading: true }),
      ghostSide: new T.MeshBasicMaterial({ color: GHOST, transparent: true, opacity: 0.07, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }),
      chipGeo: new T.TetrahedronGeometry(1, 0), chipMat: new T.MeshStandardMaterial({ color: 0x8a745a, roughness: 1, flatShading: true }),
      isle: isleMats(),
      footTex: (() => { const c = K.mk(64, 64), g = c.getContext('2d'); g.fillStyle = 'rgba(255,255,255,0.16)'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); if (g.roundRect) g.roundRect(5, 5, 54, 54, 9); else g.rect(5, 5, 54, 54); g.fill(); g.stroke(); return new T.CanvasTexture(c); })(),
    };
    return shared;
  }

  /* ---------- little floating islands beside the board, one kind per place ---------- */
  function isleMats() {
    const m = (color, o) => new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.9, flatShading: true }, o || {}));
    return { rock: m(0x6b5a4a), grass: m(0x356b2c), sand: m(0xb58a48), trunk: m(0x6a4a2c), leaf: m(0x2a7a34, { side: T.DoubleSide }), snow: m(0xa8c4d4), ice: m(0x5fb4dc, { roughness: 0.25, emissive: 0x123848 }),
      white: m(0xf4f0e8), red: m(0xd8483c), lamp: new T.MeshBasicMaterial({ color: 0xffe9a0, toneMapped: false }), pink: m(0xe87aa0, { emissive: 0x401824 }), gum: m(0x4a7a4a), pale: m(0xb0a084), dark: m(0x30404a) };
  }
  function buildIsle(kind, n) {
    const Mt = shared.isle, g = new T.Group(), r = i => { const v = Math.sin((n * 7.1 + i) * 12.9898) * 43758.5453; return v - Math.floor(v); };
    const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); g.add(m); return m; };
    add(new T.ConeGeometry(4.4, 5.5, 8), Mt.rock, 0, -2.9, 0, Math.PI, r(1) * 3, 0);
    add(new T.CylinderGeometry(4.6, 4.4, 0.7, 10), kind === 'ice' ? Mt.snow : kind === 'palm' ? Mt.sand : Mt.grass, 0, 0, 0, 0, r(2), 0);
    const tree = (x, z, h) => {
      if (kind === 'palm') {
        add(new T.CylinderGeometry(0.22, 0.38, h, 6), Mt.trunk, x + 0.3, h / 2, z, 0, 0, -0.12);
        for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + r(3), l = add(new T.ConeGeometry(0.55, 3, 3), Mt.leaf, x + 0.65 + Math.cos(a) * 1.3, h - 0.15, z + Math.sin(a) * 1.3); l.scale.z = 0.25; l.rotation.order = 'YXZ'; l.rotation.set(0, -a, -Math.PI / 2 - 0.35); }
      } else if (kind === 'baobab') {
        add(new T.CylinderGeometry(0.6, 1.0, h, 9), Mt.trunk, x, h / 2, z);
        for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; add(new T.CylinderGeometry(0.09, 0.2, 1.5, 5), Mt.trunk, x + Math.cos(a) * 0.65, h + 0.45, z + Math.sin(a) * 0.65, Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8); const b = add(new T.IcosahedronGeometry(0.62, 0), Mt.leaf, x + Math.cos(a) * 1.2, h + 1.0, z + Math.sin(a) * 1.2); b.scale.y = 0.5; }
      } else if (kind === 'blossom') {
        add(new T.CylinderGeometry(0.2, 0.35, h * 0.6, 6), Mt.dark, x, h * 0.3, z, 0.1, 0, 0.15);
        for (let i = 0; i < 5; i++) add(new T.IcosahedronGeometry(1 + r(i) * 0.5, 0), Mt.pink, x + (r(i + 9) - 0.5) * 2, h * 0.6 + 0.6 + r(i + 5), z + (r(i + 3) - 0.5) * 2);
      } else {
        add(new T.CylinderGeometry(0.16, 0.28, h, 6), Mt.pale, x, h / 2, z, 0, 0, 0.08);
        for (let i = 0; i < 4; i++) { const b = add(new T.IcosahedronGeometry(0.9 + r(i) * 0.4, 0), Mt.gum, x + (r(i + 9) - 0.5) * 2, h + (r(i + 5) - 0.3) * 1.2, z + (r(i + 3) - 0.5) * 2); b.scale.y = 0.65; }
      }
    };
    if (kind === 'ice') {
      for (let i = 0; i < 5; i++) { const h = 2.4 + r(i) * 3.6, a = i * 1.35; add(new T.CylinderGeometry(0.12, 0.85, h, 5), Mt.ice, Math.cos(a) * 1.9 * (i ? 1 : 0), h / 2, Math.sin(a) * 1.9 * (i ? 1 : 0), (r(i + 4) - 0.5) * 0.4, a, (r(i + 6) - 0.5) * 0.4); }
    } else if (kind === 'light' && n % 2 === 0) {
      for (let i = 0; i < 4; i++) add(new T.CylinderGeometry(1.0 - i * 0.12, 1.12 - i * 0.12, 1.5, 12), i % 2 ? Mt.red : Mt.white, 0, 1.1 + i * 1.5, 0);
      add(new T.CylinderGeometry(0.5, 0.5, 0.9, 8), Mt.lamp, 0, 7.2, 0); add(new T.ConeGeometry(0.85, 0.9, 8), Mt.red, 0, 8.1, 0);
      const beam = new T.Mesh(new T.ConeGeometry(1.7, 13, 12, 1, true).translate(0, -6.5, 0).rotateZ(Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.13, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
      beam.position.y = 7.2; g.add(beam); g.userData.beam = beam;
    } else if (kind === 'light') {
      for (let i = 0; i < 4; i++) { const b = add(new T.IcosahedronGeometry(0.7 + r(i) * 0.7, 0), Mt.leaf, (r(i + 3) - 0.5) * 5, 0.7, (r(i + 7) - 0.5) * 5); b.scale.y = 0.7; }
    } else if (kind === 'blossom' && n % 2 === 0) {   // a snow-capped volcano
      add(new T.ConeGeometry(3.7, 5, 12), Mt.dark, 0, 2.7, 0); add(new T.ConeGeometry(1.35, 1.85, 12), Mt.snow, 0, 4.36, 0);
    } else { tree(-0.8, 0.3, 4.4 + r(4) * 1.4); if (kind !== 'baobab') tree(1.7, -1.1, 3 + r(5)); }
    return g;
  }

  /* ---------- a painted row: current, tide or quake ----------
   * vP.x runs along the row in cells, vP.y across it 0..1. Chevrons travel the way things will move. */
  const ROW_VS = 'varying vec2 vP; uniform float uW; void main(){ vP = vec2(uv.x*uW, 1.0-uv.y); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  const ROW_FS = `
    uniform float uMode, uTime, uDir, uLevel, uSurge, uW, uShow; uniform vec3 uCol; varying vec2 vP;
    float h1(float x){ return fract(sin(x*127.1)*43758.5453); }
    void main(){
      float mid = abs(vP.y - 0.5), x = uDir > 0.0 ? vP.x : uW - vP.x;
      float edge = smoothstep(0.5, 0.40, mid);
      float speed = uMode < 0.5 ? 0.9 : 0.25 + uLevel * 0.9;
      float c = fract((x + (0.5 - mid) * -0.75 - uTime * speed) * 0.5);
      float chev = smoothstep(0.0, 0.05, c) * smoothstep(0.20, 0.13, c) * smoothstep(0.42, 0.30, mid);
      float a = 0.0; vec3 col = uCol;
      if (uMode < 0.5) {            // current: long warm streaks
        float s = 0.0; for (int i = 0; i < 4; i++) { float fi = float(i), y0 = 0.16 + fi*0.225; float q = fract((x - uTime*(1.3+h1(fi)))*0.23 + h1(fi+4.0)); s += exp(-pow((vP.y-y0-0.03*sin(x*2.0+fi))*26.0,2.0)) * smoothstep(0.0,0.7,q)*smoothstep(1.0,0.86,q); }
        a = 0.24 + s * 0.55 + chev * 0.6;
      } else if (uMode < 1.5) {     // tide: a sheet of water with foam along its edges
        float w = sin(x*3.0 + uTime*1.6)*0.02 + sin(x*7.0 - uTime*2.1)*0.012;
        float foam = exp(-pow((mid - 0.455 + w)*42.0, 2.0));
        a = 0.17 + uLevel*0.16 + foam*(0.35 + uLevel*0.4) + chev*(0.28 + uLevel*0.55);
        col = mix(uCol, vec3(0.9,0.97,1.0), foam*0.7);
      } else {                      // quake: cracks that glow as the pressure builds
        float n = sin(vP.x*2.3)*0.12 + sin(vP.x*5.9+1.3)*0.07 + (h1(floor(vP.x*3.0))-0.5)*0.10;
        float cr = exp(-abs(vP.y-0.5-n)*22.0) + 0.6*exp(-abs(vP.y-0.5+n*1.7+0.1*sin(vP.x*3.7))*30.0);
        float beat = 0.6 + 0.4*sin(uTime*(3.0 + uLevel*8.0));
        a = 0.08 + uLevel*0.12*beat + cr*(0.35 + uLevel*0.8*beat) + chev*(0.22 + uLevel*0.5);
        col = mix(uCol, vec3(1.0,0.85,0.5), clamp(cr*0.6,0.0,1.0));
      }
      float su = uSurge < 0.0 ? 0.0 : exp(-pow((x - uSurge*(uW+2.0) + 1.0)*1.3, 2.0));
      gl_FragColor = vec4(col*(1.0 + su*2.0), clamp((a + su*0.9)*edge*uShow, 0.0, 0.95));
    }`;
  function rowMesh(y, mode, color) {
    const C = V.C, m = new T.Mesh(new T.PlaneGeometry(V.w * C, C * 0.98).rotateX(-Math.PI / 2), new T.ShaderMaterial({
      uniforms: { uMode: { value: mode }, uTime: { value: 0 }, uDir: { value: 1 }, uLevel: { value: 0 }, uSurge: { value: -1 }, uW: { value: V.w }, uShow: { value: 1 }, uCol: { value: new T.Color(color) } },
      vertexShader: ROW_VS, fragmentShader: ROW_FS, transparent: true, depthWrite: false, toneMapped: false }));
    m.position.set(V.cx, 0.16, V.oz + y * C); m.renderOrder = 0; V.root.add(m);
    return m;
  }

  /* ---------- life: rivers, city lights and green ----------
   * Broken pieces look faded and dry. When two weld, colour spreads out from the seam. */
  function lifeCanvas(map, P) {
    const N = 16, w = P.regionW * N, h = P.regionH * N, sm = K.mk(w, h), sg = sm.getContext('2d', { willReadFrequently: true });
    sg.drawImage(map, 0, 0, w, h);
    const d = sg.getImageData(0, 0, w, h).data, land = new Uint8Array(w * h), dist = new Int16Array(w * h).fill(-1), q = [];
    for (let i = 0; i < w * h; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; land[i] = g > b * 1.1 || r > b * 0.94 ? 1 : 0; if (!land[i]) { dist[i] = 0; q.push(i); } }
    const nb = i => { const x = i % w, y = (i / w) | 0, o = []; if (x) o.push(i - 1); if (x < w - 1) o.push(i + 1); if (y) o.push(i - w); if (y < h - 1) o.push(i + w); return o; };
    for (let k = 0; k < q.length; k++) for (const j of nb(q[k])) if (dist[j] < 0) { dist[j] = dist[q[k]] + 1; q.push(j); }
    const Z = 6, c = K.mk(w * Z, h * Z), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w * Z, h * Z);
    const rnd = i => { const v = Math.sin(i * 78.233 + w * 3.7) * 43758.5453; return v - Math.floor(v); };
    // The land itself (blue channel), softened.
    g.globalCompositeOperation = 'lighter'; g.filter = `blur(${Z * 0.7}px)`; g.fillStyle = '#00f'; for (let i = 0; i < w * h; i++) if (land[i]) g.fillRect((i % w) * Z, ((i / w) | 0) * Z, Z, Z); g.filter = 'none';
    // Rivers (green): from high ground down to the coast.
    const hi = []; for (let i = 0; i < w * h; i++) if (dist[i] >= 3) hi.push(i);
    g.strokeStyle = '#0f0'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let n = 0, made = 0; n < 60 && made < P.pieces.length * 2 + 2 && hi.length; n++) {
      let i = hi[Math.floor(rnd(n + 1) * hi.length)]; const pts = [[i % w, (i / w) | 0]];
      for (let k = 0; k < 40 && dist[i] > 0; k++) { const lo = nb(i).filter(j => dist[j] >= 0 && dist[j] <= dist[i]); if (!lo.length) break; const dn = lo.filter(j => dist[j] < dist[i]); i = (dn.length && rnd(n * 9 + k) < 0.75 ? dn : lo)[Math.floor(rnd(n * 31 + k) * (dn.length && rnd(n * 9 + k) < 0.75 ? dn : lo).length)]; pts.push([i % w, (i / w) | 0]); }
      if (dist[i] > 0 || pts.length < 4) continue; made++;
      pts.forEach((p, k) => { if (!k) return; g.lineWidth = 1 + 2.2 * k / pts.length; g.beginPath(); g.moveTo((pts[k - 1][0] + 0.5) * Z, (pts[k - 1][1] + 0.5) * Z); g.lineTo((p[0] + 0.5) * Z, (p[1] + 0.5) * Z); g.stroke(); });
    }
    // City lights (red): little clusters, mostly near the coast.
    for (let n = 0, made = 0; n < 900 && made < w * h / 26; n++) {
      const i = Math.floor(rnd(n * 3 + 7) * w * h); if (!land[i] || (dist[i] > 3 && rnd(n + 400) < 0.7)) continue; made++;
      const x = (i % w + rnd(n + 11)) * Z, y = (((i / w) | 0) + rnd(n + 12)) * Z, r = 2 + rnd(n + 13) * 5, gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,0,0,1)'); gr.addColorStop(0.35, 'rgba(255,0,0,0.5)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return c;
  }
  function capMaterial(mapTex, lifeTex, P) {
    const m = new T.MeshStandardMaterial({ map: mapTex, color: mapTex ? 0xffffff : 0x6a8f5a, roughness: 0.78, metalness: 0.02, emissive: 0x000000 });
    if (!mapTex || !lifeTex) return m;
    const U = m.userData.life = { uLife: { value: lifeTex }, uReg: { value: new T.Vector2(P.regionW, P.regionH) }, uSeam: { value: new T.Vector2() }, uFront: { value: -1 }, uLights: { value: 1 } };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.fragmentShader = 'uniform sampler2D uLife; uniform vec2 uReg, uSeam; uniform float uFront, uLights;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 lf = texture2D(uLife, vUv).rgb; float lfD = length(vec2(vUv.x, 1.0 - vUv.y) * uReg - uSeam), lfK = smoothstep(uFront, uFront - 0.45, lfD);
          { vec3 c0 = diffuseColor.rgb; float gr = dot(c0, vec3(0.3, 0.55, 0.15));
            vec3 dry = mix(vec3(gr) * mix(vec3(0.72, 0.86, 1.05), vec3(1.25, 1.0, 0.72), lf.b), c0, 0.42) * 0.85;
            vec3 live = c0 * mix(vec3(0.95, 1.15, 1.3), vec3(0.9, 1.32, 0.78), lf.b); live = mix(live, vec3(0.10, 0.42, 0.85), lf.g * 0.85);
            diffuseColor.rgb = mix(dry, live, lfK); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(1.0, 0.66, 0.26) * lf.r * lfK * uLights + vec3(0.7, 1.0, 0.6) * exp(-pow((lfD - uFront + 0.2) * 7.0, 2.0)) * 0.8 * step(0.0, uFront);`);
    };
    m.customProgramCacheKey = () => 'mend-life';
    return m;
  }

  /* ---------- the Loom grid (one shader) ---------- */
  const GRID_VS = 'varying vec2 vQ; uniform vec2 uOrigin; uniform float uCell; void main(){ vec4 wp = modelMatrix*vec4(position,1.0); vQ = (wp.xz - uOrigin)/uCell + 0.5; gl_Position = projectionMatrix*viewMatrix*wp; }';
  const GRID_FS = `
    uniform vec2 uSize; uniform float uTime, uReveal, uOpen, uGlow; uniform vec3 uCol, uSea; uniform vec4 uRip[4];
    varying vec2 vQ;
    void main(){
      vec2 q = vQ;
      float inside = step(0.0, q.x) * step(q.x, uSize.x) * step(0.0, q.y) * step(q.y, uSize.y);
      vec2 d = abs(q - floor(q + 0.5));
      // Interior lines stay faint (they're only for counting cells); the fence carries the glow.
      float line = smoothstep(0.035, 0.0, min(d.x, d.y)) * inside;
      float dots = smoothstep(0.11, 0.0, length(d)) * inside;
      float e = min(min(q.x, uSize.x - q.x), min(q.y, uSize.y - q.y));
      float fence = exp(-abs(e) * 7.0) * (1.0 - uOpen * 0.6);
      float halo = exp(-max(-e, 0.0) * 1.6) * (1.0 - inside) * 0.18;
      float scan = exp(-pow(q.y - mod(uTime * 1.6, uSize.y + 8.0) + 4.0, 2.0) * 1.2) * inside * 0.05;
      vec2 c = uSize * 0.5; float rad = length(q - c);
      float rv = uReveal * (length(uSize) * 0.5 + 3.0);
      float mask = smoothstep(rv, rv - 1.8, rad);
      float front = exp(-pow((rad - rv) * 1.6, 2.0)) * step(uReveal, 0.995) * step(0.001, uReveal);
      float rip = 0.0;
      for (int i = 0; i < 4; i++) { vec4 r = uRip[i]; float age = uTime - r.z; if (age > 0.0 && age < 1.4) { float dist = length(q - r.xy); rip += exp(-pow((dist - age * 7.0) * 1.8, 2.0)) * (1.0 - age / 1.4) * r.w * (inside + fence); } }
      float glow = (line * 0.12 + dots * 0.22 + fence * 1.1 + halo + scan + rip * 0.6) * mask * uGlow + front * 1.2;
      float fill = inside * 0.93 * mask;
      vec3 base = vec3(0.008, 0.02, 0.045) + vec3(0.0, 0.03, 0.06) * smoothstep(length(uSize) * 0.6, 0.0, rad);
      // The sea under the grid: slow swell and faint depth lines, like a chart.
      float n = sin(q.x*1.5 + uTime*0.30 + sin(q.y*1.3 + uTime*0.21)*1.4) + sin(q.y*1.8 - uTime*0.26 + sin(q.x*1.1 - uTime*0.17)*1.6);
      float dl = smoothstep(0.10, 0.02, abs(fract(n*0.8) - 0.5));
      base += uSea * (0.62 + 0.20*n + 0.30*dl);
      gl_FragColor = vec4(base * fill + uCol * glow, clamp(fill + glow, 0.0, 1.0));
    }`;
  /* ---------- glowing edges and weld seams ---------- */
  const RIM_VS = 'attribute float aAlong; attribute float aSide; varying float vAlong; varying float vSide; void main(){ vAlong = aAlong; vSide = aSide; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  const RIM_FS = `
    uniform float uMode, uProg, uHeat, uTime, uAlpha, uWill, uNear; varying float vAlong; varying float vSide;
    void main(){
      float edge = 1.0 - abs(vSide); edge *= edge;
      if (uMode < 0.5) {
        // A broken edge: a low ember. One that the previewed move would weld: a soft white-cyan
        // glint running along it.
        float pulse = 0.78 + 0.22 * sin(uTime * 2.0 + vAlong * 7.0);
        float run = exp(-pow(fract(vAlong - uTime * 0.7) - 0.5, 2.0) * 30.0);
        vec3 col = mix(vec3(1.0, 0.42, 0.12) * pulse, vec3(0.30, 1.0, 0.72) * (0.75 + 0.45 * run), uNear);
        col = mix(col, vec3(0.85, 1.0, 0.95) * (0.8 + 0.7 * run), uWill);
        gl_FragColor = vec4(col * (0.7 + edge), edge * uAlpha * (0.55 + uNear * 0.6 + uWill * 1.1));
      } else {
        float done = step(vAlong, uProg);
        float tip = exp(-pow((vAlong - uProg) * 12.0, 2.0)) * step(uProg, 0.999);
        vec3 col = mix(vec3(0.42, 0.80, 0.45), vec3(1.0, 0.93, 0.75), uHeat);
        float a = (done * (0.42 + 0.58 * uHeat) + tip * 1.6) * edge * uAlpha;
        gl_FragColor = vec4(col * (1.0 + uHeat * 2.0 + tip * 3.0), a);
      }
    }`;
  /* ---------- particles ---------- */
  const PT_VS = 'attribute float aSize; attribute float aAlpha; attribute vec3 aColor; varying float vA; varying vec3 vC; uniform float uScale; void main(){ vA = aAlpha; vC = aColor; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = aSize * uScale / max(1.0, -mv.z); gl_Position = projectionMatrix*mv; }';
  const PT_FS = 'varying float vA; varying vec3 vC; void main(){ vec2 p = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(p)); a *= a; gl_FragColor = vec4(vC * a * vA, a * vA); }';
  const NP = 1200;
  function makeParticles() {
    const geo = new T.BufferGeometry();
    const pos = new Float32Array(NP * 3), col = new Float32Array(NP * 3), size = new Float32Array(NP), alpha = new Float32Array(NP);
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('aColor', new T.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new T.BufferAttribute(size, 1)); geo.setAttribute('aAlpha', new T.BufferAttribute(alpha, 1));
    const mat = new T.ShaderMaterial({ uniforms: { uScale: { value: 500 } }, vertexShader: PT_VS, fragmentShader: PT_FS, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    const obj = new T.Points(geo, mat); obj.frustumCulled = false;
    const p = { obj, geo, pos, col, size, alpha, n: 0, list: [] };
    for (let i = 0; i < NP; i++) p.list.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s: 1, r: 1, g: 1, b: 1, drag: 2, grow: 0 });
    return p;
  }
  let pNext = 0;
  function emit(x, y, z, vx, vy, vz, life, s, color, drag, grow) {
    const P = V && V.parts; if (!P) return;
    const q = P.list[pNext]; pNext = (pNext + 1) % NP;
    const c = typeof color === 'number' ? new T.Color(color) : color;
    Object.assign(q, { on: true, x, y, z, vx, vy, vz, life, max: life, s, r: c.r, g: c.g, b: c.b, drag: drag === undefined ? 2 : drag, grow: grow || 0 });
  }
  function puff(x, y, z, n, color, spd, size, life, up) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = spd * (0.4 + Math.random() * 0.8);
      emit(x, y, z, Math.cos(a) * s, (up || 0.3) * s * Math.random(), Math.sin(a) * s, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), color, 2.4, 1.2);
    }
  }
  function sparks(x, y, z, n, color, spd, dir) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = spd * (0.5 + Math.random());
      let vx = Math.cos(a) * s, vz = Math.sin(a) * s; if (dir) { vx += dir[0] * spd * 0.8; vz += dir[1] * spd * 0.8; }
      emit(x, y, z, vx, (Math.random() * 0.8 + 0.2) * s, vz, 0.35 + Math.random() * 0.5, 0.7 + Math.random() * 0.8, color, 1.4);
    }
  }
  function updateParticles(dt) {
    const P = V.parts; let k = 0;
    for (let i = 0; i < NP; i++) {
      const q = P.list[i];
      if (q.on) {
        q.life -= dt; if (q.life <= 0) q.on = false;
        const f = Math.exp(-q.drag * dt); q.vx *= f; q.vy *= f; q.vz *= f;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.s += q.grow * dt;
      }
      const a = q.on ? q.life / q.max : 0;
      P.pos[k * 3] = q.x; P.pos[k * 3 + 1] = q.y; P.pos[k * 3 + 2] = q.z;
      P.col[k * 3] = q.r; P.col[k * 3 + 1] = q.g; P.col[k * 3 + 2] = q.b;
      P.size[k] = q.on ? q.s : 0; P.alpha[k] = a * a; k++;
    }
    for (const n of ['position', 'aColor', 'aSize', 'aAlpha']) P.geo.attributes[n].needsUpdate = true;
    const cam = K.camera, ps = K.renderer.getPixelRatio();
    P.obj.material.uniforms.uScale.value = K.size().H * ps / (2 * Math.tan(cam.fov * Math.PI / 360));
  }

  /* ---------- piece geometry ---------- */
  function jhash(a, b) { let h = (a * 374761393 + b * 668265263 + 977) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 * 2 - 1; }
  const SUB = 8, AMP = 0.085;
  /* Points along one lattice edge, jagged. Depends only on position, so both
   * pieces that share an edge get exactly the same crack. Excludes the end point. */
  function edgePoints(ax, ay, bx, by) {
    const out = [[ax, ay]], horiz = ay === by;
    for (let k = 1; k < SUB; k++) {
      const t = k / SUB, px = ax + (bx - ax) * t, py = ay + (by - ay) * t, taper = Math.sin(Math.PI * t);
      const n = jhash(Math.round(px * SUB * 2), Math.round(py * SUB * 2)) * 0.65 + Math.sin(px * 7.3 + py * 5.1) * 0.35;
      const o = n * AMP * taper;
      out.push(horiz ? [px, py + o] : [px + o, py]);
    }
    return out;
  }
  /* Boundary loop of a piece: lattice edges in order, each with the region
   * piece on its far side (-1 = the coast of the region). */
  function boundary(P, k) {
    const cells = new Set(P.pieces[k].cells.map(c => c[0] + ',' + c[1]));
    const owner = {}; P.pieces.forEach((p, i) => p.cells.forEach(c => { owner[c[0] + ',' + c[1]] = i; }));
    const edges = [];
    for (const [x, y] of P.pieces[k].cells) {
      const sides = [[x, y, x + 1, y, x, y - 1], [x + 1, y, x + 1, y + 1, x + 1, y], [x + 1, y + 1, x, y + 1, x, y + 1], [x, y + 1, x, y, x - 1, y]];
      for (const [ax, ay, bx, by, nx, ny] of sides) {
        const key = nx + ',' + ny; if (cells.has(key)) continue;
        edges.push({ ax, ay, bx, by, nb: owner[key] === undefined ? -1 : owner[key], used: false });
      }
    }
    const from = new Map(); edges.forEach(e => { const kk = e.ax + ',' + e.ay; if (!from.has(kk)) from.set(kk, []); from.get(kk).push(e); });
    const loops = [];
    for (const e0 of edges) {
      if (e0.used) continue;
      const loop = []; let e = e0;
      while (e && !e.used) { e.used = true; loop.push(e); const nx = from.get(e.bx + ',' + e.by) || []; e = nx.find(q => !q.used); }
      loops.push(loop);
    }
    loops.sort((a, b) => b.length - a.length);
    return loops[0];
  }
  function pieceGeometry(P, k, C) {
    const loop = boundary(P, k), pts = [];
    for (const e of loop) for (const p of edgePoints(e.ax, e.ay, e.bx, e.by)) pts.push(p);
    const shape = new T.Shape(pts.map(([x, y]) => new T.Vector2((x - 0.5) * C, -(y - 0.5) * C)));
    const rW = P.regionW, rH = P.regionH, V2 = T.Vector2;
    const uvGen = {
      generateTopUV(g, v, a, b, c) { return [a, b, c].map(i => new V2((v[i * 3] / C + 0.5) / rW, 1 - (-v[i * 3 + 1] / C + 0.5) / rH)); },
      generateSideWallUV(g, v, a, b, c, d) {
        return [a, b, c, d].map(i => new V2((v[i * 3] - v[i * 3 + 1]) / (C * 3), clamp01((v[i * 3 + 2] + BEV) / (DEPTH + 2 * BEV))));
      },
    };
    const geo = new T.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelThickness: BEV, bevelSize: 0.32, bevelOffset: -0.32, bevelSegments: 1, curveSegments: 1, UVGenerator: uvGen });
    geo.rotateX(-Math.PI / 2); geo.translate(0, SLAB_BOT + BEV, 0);
    // Runs of the loop that face one neighbour: those are the broken edges.
    let start = 0; while (start < loop.length && loop[start].nb === loop[(start + loop.length - 1) % loop.length].nb) start++;
    if (start >= loop.length) start = 0;
    const runs = [];
    for (let i = 0; i < loop.length; i++) {
      const e = loop[(start + i) % loop.length];
      let r = runs[runs.length - 1];
      if (!r || r.nb !== e.nb) { r = { nb: e.nb, pts: [] }; runs.push(r); }
      for (const p of edgePoints(e.ax, e.ay, e.bx, e.by)) r.pts.push(p);
      r.end = [e.bx, e.by];
    }
    runs.forEach(r => r.pts.push(r.end));
    return { geo, runs };
  }
  function ribbon(lines, C, width) {
    const pos = [], along = [], side = [], idx = [];
    for (const pts of lines) {
      const P3 = pts.map(([x, y]) => [(x - 0.5) * C, (y - 0.5) * C]);
      let total = 0; const L = [0]; for (let i = 1; i < P3.length; i++) { total += Math.hypot(P3[i][0] - P3[i - 1][0], P3[i][1] - P3[i - 1][1]); L.push(total); }
      const base = pos.length / 3;
      P3.forEach((p, i) => {
        const a = P3[Math.max(0, i - 1)], b = P3[Math.min(P3.length - 1, i + 1)];
        let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        for (const s of [-1, 1]) { pos.push(p[0] - tz * width * 0.5 * s, TOP + 0.08, p[1] + tx * width * 0.5 * s); along.push(L[i] / (total || 1)); side.push(s); }
        if (i) { const q = base + i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); }
      });
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aAlong', new T.Float32BufferAttribute(along, 1)); g.setAttribute('aSide', new T.Float32BufferAttribute(side, 1));
    g.setIndex(idx);
    return g;
  }
  function rimMaterial() {
    return new T.ShaderMaterial({ uniforms: { uMode: { value: 0 }, uProg: { value: 1 }, uHeat: { value: 0 }, uTime: { value: 0 }, uAlpha: { value: 0.75 }, uWill: { value: 0 }, uNear: { value: 0 } }, vertexShader: RIM_VS, fragmentShader: RIM_FS, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide });
  }

  /* ---------- open a board ---------- */
  MV.open = function (def, P, st, opt) {
    S = SG.Scene; K = S.kit(); T = K.T; makeShared();
    MV.close();
    opt = opt || {};
    const b = S.boardSet(def.at.x, def.at.z, P.w, P.h, { bare: true }), C = b.C;
    const root = new T.Group(); K.boardGroup.add(root);
    const th = THEMES[def.map] || THEMES.training;
    document.body.classList.add('mending');
    V = { def, P, C, w: P.w, h: P.h, ox: b.ox, oz: b.oz, cx: b.cx, cz: b.cz, root, reduce: !!opt.reduce, t: 0,
      pieces: [], rocks: [], rings: [], flashes: [], markers: [], segs: [], seg: null, after: null, rip: 0, arrive: null, home: null, hintDir: -1,
      tug: { x: 0, y: 0, h: -Math.PI / 2, thrust: 0, retro: 0, bump: 0, lift: 0 }, gid: [], welded: {}, camShake: 0, th, kind: 'push', stones: [], vents: [], isles: [], lanes: [], chips: [], fly: [], hold: 0, live: {}, shock: 0 };
    // The Loom grid.
    const gw = (P.w + 3) * C, gh = (P.h + 3) * C;
    V.gridMat = new T.ShaderMaterial({
      uniforms: { uOrigin: { value: new T.Vector2(b.ox, b.oz) }, uCell: { value: C }, uSize: { value: new T.Vector2(P.w, P.h) }, uTime: { value: 0 }, uReveal: { value: 1 }, uOpen: { value: P.open ? 1 : 0 }, uGlow: { value: 1 }, uCol: { value: new T.Color(th.line) }, uSea: { value: new T.Color(th.sea) }, uRip: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, 0, -9, 0)) } },
      vertexShader: GRID_VS, fragmentShader: GRID_FS, transparent: true, depthWrite: false, toneMapped: false,
    });
    const grid = new T.Mesh(new T.PlaneGeometry(gw, gh).rotateX(-Math.PI / 2), V.gridMat); grid.position.set(b.cx, 0, b.cz); grid.renderOrder = -1; root.add(grid);
    // Fence: pylons with glowing tips, and a faint light curtain along the edge.
    V.fence = new T.Group(); root.add(V.fence);
    if (!P.open) {
      const ex0 = b.ox - C / 2, ez0 = b.oz - C / 2, ex1 = ex0 + P.w * C, ez1 = ez0 + P.h * C, posts = [];
      for (let x = 0; x <= P.w; x += 2) { posts.push([ex0 + x * C, ez0], [ex0 + x * C, ez1]); }
      for (let y = 2; y < P.h; y += 2) { posts.push([ex0, ez0 + y * C], [ex1, ez0 + y * C]); }
      if (P.w % 2) posts.push([ex1, ez0], [ex1, ez1]);
      for (const [x, z] of posts) {
        const py = new T.Mesh(shared.pylonGeo, shared.pylonMat); py.position.set(x, 2.25, z); V.fence.add(py);
        const tip = K.glowSprite(th.line, 5); tip.position.set(x, 4.9, z); V.fence.add(tip);
      }
      const curtain = new T.MeshBasicMaterial({ map: shared.fenceTex, color: th.line, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false });
      V.curtain = curtain;
      [[ex0, ez0, ex1, ez0], [ex1, ez0, ex1, ez1], [ex1, ez1, ex0, ez1], [ex0, ez1, ex0, ez0]].forEach(([x0, z0, x1, z1]) => {
        const len = Math.hypot(x1 - x0, z1 - z0), m = new T.Mesh(new T.PlaneGeometry(len, 5), curtain);
        m.position.set((x0 + x1) / 2, 2.5, (z0 + z1) / 2); m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); V.fence.add(m);
      });
    }
    // Asteroid rock.
    const rockMat = K.fragMat('rock');
    for (let i = 0; i < P.w * P.h; i++) if (P.rock[i]) {
      const x = i % P.w, y = Math.floor(i / P.w), m = new T.Mesh(K.rockGeometry(31 + i * 7, 1), rockMat), p = cell(x, y);
      m.scale.setScalar(C * 0.43); m.position.set(p.x, 3.2, p.z); root.add(m);
      V.rocks.push({ m, x, y, spin: (Math.random() - 0.5) * 0.6, jolt: 0, jd: 0, s: C * 0.43, delay: Math.random() * 0.4 });
    }
    dressBoard(th);
    // The pieces.
    const map = SG.EarthMap && SG.EarthMap.paintRegion(def.map, P.regionW, P.regionH, 128);
    const mapTex = map ? new T.CanvasTexture(map) : null; if (mapTex) { mapTex.encoding = T.sRGBEncoding; mapTex.anisotropy = 8; }
    const lifeTex = map ? new T.CanvasTexture(lifeCanvas(map, P)) : null;
    V.mapTex = mapTex; V.mapCanvas = map; V.lifeTex = lifeTex;
    P.pieces.forEach((pc, k) => {
      const { geo, runs } = pieceGeometry(P, k, C);
      const cap = capMaterial(mapTex, lifeTex, P), ghost = !!((P.ghost >> k) & 1);
      const g = new T.Group(), mesh = new T.Mesh(geo, [cap, shared.sideMat]); g.add(mesh);
      // The Loom's hold: a soft glow under each cell.
      for (const [rx, ry] of pc.cells) { const gl = new T.Mesh(shared.glowGeo, new T.MeshBasicMaterial({ map: K.tex.glow, color: CYAN, transparent: true, opacity: 0.32, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); gl.scale.setScalar(C * 1.5); gl.position.set(rx * C, 0.1, ry * C); g.add(gl); }
      const rims = {};
      runs.filter(r => r.nb >= 0).forEach(r => {
        if (!rims[r.nb]) rims[r.nb] = [];
        rims[r.nb].push(r.pts);
      });
      for (const nb in rims) { const m = new T.Mesh(ribbon(rims[nb], C, 1.5), rimMaterial()); m.renderOrder = 2; g.add(m); rims[nb] = m; }
      // A ghost (Tasmania): a faint outline you can fly through until it's scanned.
      let ghostCap = null, outline = null;
      if (ghost) {
        ghostCap = new T.MeshBasicMaterial({ map: mapTex, color: 0x9a86ff, transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false });
        const pts = []; for (const e of boundary(P, k)) for (const [x, y] of edgePoints(e.ax, e.ay, e.bx, e.by)) pts.push(new T.Vector3((x - 0.5) * C, TOP + 0.15, (y - 0.5) * C)); pts.push(pts[0].clone());
        outline = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineDashedMaterial({ color: GHOST, dashSize: 1.3, gapSize: 0.8, transparent: true, opacity: 0.9, toneMapped: false })); outline.computeLineDistances(); g.add(outline);
      }
      root.add(g);
      V.pieces.push({ mesh, ghostCap, outline, solid: !ghost, front: -1, frontT: 9, sq: 0, sqd: 0, mv: 0, id: pc.id, k, g, cap, rims, x: 0, y: 0, lift: 0, recoil: 0, rd: 0, glow: 0, glowCol: new T.Color(0xffffff), red: 0, arr: null });
    });
    V.parts = makeParticles(); root.add(V.parts.obj);
    // Landing markers, one per direction, and the hint arrow.
    for (let d = 0; d < 4; d++) {
      const m = new T.Mesh(shared.chevGeo, new T.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
      m.scale.setScalar(C * 0.42); m.rotation.y = -d * Math.PI / 2; m.visible = false; root.add(m); V.markers.push({ m, on: false, x: 0, y: 0 });
    }
    V.hintArrow = new T.Mesh(shared.chevGeo, new T.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
    V.hintArrow.scale.setScalar(C * 0.6); V.hintArrow.visible = false; root.add(V.hintArrow);
    // The tug's mode, always visible: cyan arrows pointing out for PUSH, amber ones pointing in for PULL.
    V.modeRing = new T.Mesh(shared.ringGeo, new T.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
    V.modeRing.rotation.x = -Math.PI / 2; root.add(V.modeRing);
    V.modeArrows = [0, 1, 2, 3].map(() => { const m = new T.Mesh(shared.chevGeo, V.modeRing.material); m.scale.setScalar(C * 0.17); root.add(m); return m; });
    // Chips of rock that fly off hard knocks (one draw call).
    V.chipMesh = new T.InstancedMesh(shared.chipGeo, shared.chipMat, 60); V.chipMesh.frustumCulled = false; root.add(V.chipMesh);
    for (let i = 0; i < 60; i++) V.chips.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, r: 0, life: 0 });
    // Move preview: a dotted path and a ghost to the real stop, footprints for pieces that
    // would be knocked or pulled. Cyan = push, amber = pull.
    const pv = V.pvObj = { dots: [], foot: [], marks: [] };
    for (let i = 0; i < 48; i++) { const s = K.glowSprite(CYAN, C * 0.34); s.visible = false; root.add(s); pv.dots.push(s); }
    pv.head = K.glowSprite(CYAN, C * 0.55); pv.head.visible = false; root.add(pv.head);
    pv.footMat = new T.MeshBasicMaterial({ map: shared.footTex, color: CYAN, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    for (let i = 0; i < 36; i++) { const m = new T.Mesh(shared.glowGeo, pv.footMat); m.scale.setScalar(C * 0.92); m.visible = false; root.add(m); pv.foot.push(m); }
    for (let d = 0; d < 4; d++) { const m = new T.Mesh(shared.chevGeo, new T.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide })); m.scale.setScalar(C * 0.42); m.visible = false; root.add(m); pv.marks.push(m); }
    // A crew tug that can brace one fragment (opt.brace = ['A']): it waits above the board,
    // tagged fragment ringed below it, and docks on the fragment when you brace it.
    if (opt.brace && opt.brace.length && SG.ShipModel) {
      if (!crewModel) { crewModel = SG.ShipModel.build(T, { color: PLOUGH }); crewModel.g.rotation.order = 'YXZ'; }
      const k = P.letters.indexOf(opt.brace[0]);
      if (k >= 0) {
        const tag = new T.Mesh(shared.ringGeo, new T.MeshBasicMaterial({ color: PLOUGH, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
        tag.rotation.x = -Math.PI / 2; root.add(tag);
        const beams = [];
        for (let i = 0; i < 4; i++) { const b = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 1, 6, 1, true), new T.MeshBasicMaterial({ color: PLOUGH, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); root.add(b); beams.push(b); }
        root.add(crewModel.g); crewModel.g.visible = true;
        V.crew = { k, id: opt.brace[0], g: crewModel.g, model: crewModel, tag, beams, x: 0, z: 0, y: 60, h: Math.PI / 2, flash: 0, hint: 0, on: false, init: false };
      }
    }
    K.boardLight.intensity = 0.85;
    MV.sync(st, true);
    return V;
  };
  /* What makes each place its own: floating islands, a name plate, and whatever its rule needs. */
  function dressBoard(th) {
    const { P, C, root, def } = V;
    [[-1.45, -1.55], [P.w + 0.35, -1.65], [P.w + 0.7, P.h * 0.62], [-1.75, P.h * 0.75]].forEach(([x, y], i) => {
      const g = buildIsle(th.isle, i), p = cell(x, y); g.position.set(p.x, -3, p.z); g.scale.setScalar(C * (i < 2 ? 0.1 : 0.085)); g.rotation.y = i * 1.3; root.add(g);
      V.isles.push({ g, y: i < 2 ? -1 : -4, s: g.scale.x, i });
    });
    const R = SG.EarthMap && SG.EarthMap.regions[def.map];
    if (R) {
      const c = K.mk(1024, 128), g = c.getContext('2d'), col = '#' + new T.Color(th.line).getHexString(), deg = (v, a, b) => `${Math.abs(Math.round(v))}°${v >= 0 ? a : b}`;
      g.fillStyle = col; g.font = '700 74px Chakra Petch, Rajdhani, system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText(R.name.toUpperCase(), 8, 66); const tw = g.measureText(R.name.toUpperCase()).width;
      g.globalAlpha = 0.7; g.font = '500 40px ui-monospace, monospace'; g.fillText(`${deg(R.lat, 'N', 'S')}  ${deg(R.lon, 'E', 'W')}`, 8 + tw + 36, 70);
      const tex = new T.CanvasTexture(c); tex.anisotropy = 8; V.plateTex = tex;
      const pw = C * 5.2, m = new T.Mesh(new T.PlaneGeometry(pw, pw / 8).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
      m.position.set(V.ox - C / 2 + pw / 2, 0.1, V.oz + (P.h - 0.5) * C + C * 0.42); root.add(m); V.plate = m;
    }
    // Vents: a ring of dark rock round a glowing crack, with steam blowing the way it pushes.
    for (let i = 0; i < P.w * P.h; i++) if (P.pad[i] >= 0) {
      const x = i % P.w, y = Math.floor(i / P.w), d = P.pad[i], p = cell(x, y), g = new T.Group(); g.position.set(p.x, 0, p.z);
      for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, m = new T.Mesh(new T.IcosahedronGeometry(C * (0.05 + (k % 3) * 0.014), 0), shared.basaltMat); m.position.set(Math.cos(a) * C * 0.4, 0.15, Math.sin(a) * C * 0.4); m.scale.y = 0.45; g.add(m); }
      const glow = new T.Mesh(shared.glowGeo, new T.MeshBasicMaterial({ map: K.tex.glow, color: VENT, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); glow.scale.setScalar(C * 1.25); glow.position.y = 0.2; g.add(glow);
      const hole = new T.Mesh(new T.CircleGeometry(C * 0.36, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x5a1802, toneMapped: false })); hole.position.y = 0.18; g.add(hole);
      const lip = new T.Mesh(shared.ringGeo, new T.MeshBasicMaterial({ color: 0xff7a28, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false })); lip.rotation.x = -Math.PI / 2; lip.position.y = 0.3; lip.scale.setScalar(C * 0.37); g.add(lip);
      const arrows = [0, 1].map(k => { const m = new T.Mesh(shared.chevGeo, new T.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: T.DoubleSide })); m.scale.setScalar(C * 0.42); m.rotation.y = -d * Math.PI / 2; m.renderOrder = 1; g.add(m); return m; });
      root.add(g); V.vents.push({ g, glow, arrows, x, y, d, hot: 0 });
    }
    // Loose stones glow underneath, like everything else that can move.
    P.stones.forEach((c, i) => {
      const g = new T.Group(), m = new T.Mesh(K.rockGeometry(90 + i * 5, 1), shared.stoneMat); m.scale.set(C * 0.33, C * 0.22, C * 0.33); m.position.y = 2.3; g.add(m);
      const gl = new T.Mesh(shared.glowGeo, new T.MeshBasicMaterial({ map: K.tex.glow, color: 0xffd08a, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); gl.scale.setScalar(C * 1.35); gl.position.y = 0.12; g.add(gl);
      root.add(g); V.stones.push({ g, m, x: 0, y: 0, tx: 0, ty: 0, roll: 0, rd: 1, recoil: 0 });
    });
    (def.lanes || []).forEach(l => { const m = rowMesh(l.row, 0, WARM); m.material.uniforms.uDir.value = l.dir === 1 ? 1 : -1; V.lanes.push(m); });
    if (P.shift) {
      const tide = P.shift.kind === 'tide', col = tide ? TIDE : QUAKE;
      const m = rowMesh(0, tide ? 1 : 2, col); m.visible = false;
      const arrow = new T.Mesh(shared.chevGeo, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: T.DoubleSide })); arrow.scale.setScalar(C * 0.42); root.add(arrow);
      const pips = [0, 1, 2, 3].map(() => { const q = new T.Mesh(shared.glowGeo, new T.MeshBasicMaterial({ map: K.tex.glow, color: col, transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); q.scale.setScalar(C * 0.42); root.add(q); return q; });
      V.shiftRow = { m, arrow, pips, next: null, level: 0, surge: -1, row: -1 };
    }
  }
  MV.close = function () {
    document.body.classList.remove('mending');
    for (const q of ['mend-idea', 'mend-bonus']) { const e = document.getElementById(q); if (e) e.remove(); }
    if (!V) return;
    if (V.crew) V.root.remove(V.crew.g);   // the crew tug is reused: keep its geometry
    if (V.root.parent) V.root.parent.remove(V.root);
    V.root.traverse(o => { if (o.geometry && o.geometry !== shared.pylonGeo && o.geometry !== shared.ringGeo && o.geometry !== shared.chevGeo && o.geometry !== shared.glowGeo && o.geometry !== shared.chipGeo && !o.isSprite) o.geometry.dispose(); });
    const keep = new Set([shared.sideMat, shared.pylonMat, shared.stoneMat, shared.basaltMat, shared.ghostSide, shared.chipMat, K.fragMat('rock')].concat(Object.values(shared.isle)));
    V.root.traverse(o => { if (o.material) for (const m of [].concat(o.material)) if (!keep.has(m)) m.dispose(); });
    for (const pc of V.pieces) { pc.cap.dispose(); if (pc.ghostCap) pc.ghostCap.dispose(); }
    for (const t of [V.mapTex, V.lifeTex, V.plateTex]) if (t) t.dispose();
    if (K && K.boardLight) K.boardLight.intensity = 0;
    V = null;
  };
  MV.isOpen = () => !!V && !!V.root.parent;
  const cell = (x, y) => ({ x: V.ox + x * V.C, z: V.oz + y * V.C });
  MV.cell = cell;

  /* Snap everything to a rules state (after undo, reset, or when a move ends). */
  MV.sync = function (st, snap) {
    const P = V.P, G = SG.Mend.groups(P, st);
    V.st = st; V.gid = G.gid;
    V.pieces.forEach(pc => { pc.tx = st.tx[pc.k]; pc.ty = st.ty[pc.k]; if (snap) { pc.x = pc.tx; pc.y = pc.ty; } });
    V.stones.forEach((q, i) => { const c = st.sn[i]; q.tx = c % P.w; q.ty = Math.floor(c / P.w); if (snap) { q.x = q.tx; q.y = q.ty; } });
    V.pieces.forEach(pc => {
      const sol = SG.Mend.solid(P, st, pc.k);
      if (pc.ghostCap) { pc.solid = sol; pc.mesh.material = sol ? [pc.cap, shared.sideMat] : [pc.ghostCap, shared.ghostSide]; pc.outline.visible = !sol; }
      const alive = G.list[G.gid[pc.k]].length > 1;
      if (!alive) { pc.front = -1; pc.alive = false; } else if (!pc.alive && !V.after0) { pc.alive = true; pc.front = 9; }
    });
    if (V.shiftRow) V.shiftRow.next = SG.Mend.next(P, st);
    V.tug.cx = st.tug % P.w; V.tug.cy = Math.floor(st.tug / P.w);
    if (snap) { V.tug.x = V.tug.cx; V.tug.y = V.tug.cy; }
    // Which pairs are welded now.
    const now = {};
    for (const [i, j] of P.pairs) if (SG.Mend.joined(P, st, i, j)) now[i + ':' + j] = true;
    V.welded = now;
    for (const [i, j] of P.pairs) {
      const w = !!now[i + ':' + j], a = V.pieces[i].rims[j], b = V.pieces[j].rims[i];
      const real = V.pieces[i].solid && V.pieces[j].solid;
      if (a) { a.visible = V.pieces[i].solid; if (!real) a.material.uniforms.uNear.value = 0; a.material.uniforms.uMode.value = w ? 1 : 0; if (w && snap) { a.material.uniforms.uProg.value = 1; a.material.uniforms.uHeat.value = 0; } }
      if (b) b.visible = !w && V.pieces[j].solid;
    }
  };

  /* ---------- playing a move ---------- */
  MV.busy = () => !!V && (!!V.seg || V.segs.length > 0);
  MV.play = function (res, cb) {
    V.segs = res.anim.map(a => Object.assign({}, a));
    V.after = { res, cb }; V.seg = null;
    MV.markers(null); MV.hint(-1); MV.preview(null);
    V.wound = false; nextSeg();
  };
  function segPath(a) { return [a.from].concat(a.way || [], [a.to]); }
  function nextSeg() {
    const a = V.segs.shift();
    if (!a) { V.seg = null; finishMove(); return; }
    const spd = a.body === 'tug' ? 24 : 19;
    a.wind = 0;
    a.dur = a.body === 'shift' ? (V.reduce ? 0.3 : 0.62) : a.body === 'scan' ? (V.reduce ? 0.25 : 0.7) : a.drift ? 0.16 + a.steps / 7 : a.body === 'beam' ? 0.18 : a.body === 'brace' ? (V.reduce ? 0.15 : 0.75) : a.steps > 0 ? 0.05 + a.steps / spd : 0.05;
    if (a.body === 'brace' && V.crew) { V.crew.on = true; SG.Audio.play('tow'); }
    a.t = 0; a.path = segPath(a);
    V.seg = a;
    if (a.body === 'tug' || a.body === 'beam') V.tug.h = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][a.dir];
    if (a.body === 'tug' && a.steps > 0 && !a.drift) { SG.Audio.play('burn'); if (!V.wound && !V.reduce) { a.wind = 0.085; V.wound = true; } }
    if (a.drift) SG.Audio.play('whoosh');
    if (a.body === 'shift') startShift(a);
    if (a.body === 'scan') startScan(a);
    if (a.body === 'beam') SG.Audio.play('tow');
  }
  function pathAt(path, f) {
    if (path.length === 2) return [path[0][0] + (path[1][0] - path[0][0]) * f, path[0][1] + (path[1][1] - path[0][1]) * f];
    let total = 0; const L = []; for (let i = 1; i < path.length; i++) { const l = Math.abs(path[i][0] - path[i - 1][0]) + Math.abs(path[i][1] - path[i - 1][1]); L.push(l); total += l; }
    let d = f * total;
    for (let i = 0; i < L.length; i++) { if (d <= L[i] || i === L.length - 1) { const k = L[i] ? d / L[i] : 1; return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k]; } d -= L[i]; }
    return path[path.length - 1];
  }
  function startShift(a) {
    const R = V.shiftRow; if (!R) return;
    R.surge = 0; R.hitRow = a.row; R.m.material.uniforms.uDir.value = a.dir === 1 ? 1 : -1;
    if (a.kind === 'tide') SG.Audio.play('whoosh');
    else { SG.Audio.play('bump'); SG.Audio.play('rock'); S.shake(1.6); V.shock = 1; for (let x = 0; x < V.w; x++) { const w = cell(x, a.row); puff(w.x, 0.6, w.z, 4, 0xc8a080, 8, 2.8, 0.8, 0.6); } }
  }
  function startScan(a) {
    SG.Audio.play('lead');
    const p = cell(a.from[0], a.from[1]), mat = new T.MeshBasicMaterial({ color: GHOST, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, side: T.DoubleSide });
    const bars = [[V.w * V.C, V.C * 0.94, V.cx, p.z], [V.C * 0.94, V.h * V.C, p.x, V.cz]].map(([w, h, x, z]) => { const m = new T.Mesh(shared.glowGeo, mat); m.scale.set(w, 1, h); m.position.set(x, TOP + 0.5, z); m.userData = { w, h, x, z, px: p.x, pz: p.z }; V.root.add(m); return m; });
    V.scan = { bars, mat, t: 0, dur: a.dur }; ring(p.x, 1, p.z, 1, V.C * 3, GHOST, 0.7);
  }
  function stepSeg(dt) {
    const a = V.seg; if (!a) return;
    if (V.hold > 0) { V.hold -= dt; return; }   // a held beat on hard knocks
    if (a.wind > 0) {   // lean back before the burn
      a.wind -= dt; const k = Math.sin(clamp01(a.wind / 0.085) * Math.PI) * 0.13;
      V.tug.x = a.from[0] - DX[segDir(a)] * k; V.tug.y = a.from[1] - DY[segDir(a)] * k; V.tug.thrust = 1; return;
    }
    a.t += dt;
    const f = clamp01(a.t / a.dur), e = f < 0.12 ? (f * f) / 0.24 : (f - 0.06) / 0.94;   // a quick burn, then coasting
    const p = pathAt(a.path, clamp01(a.drift || a.body === 'shift' ? inOut(f) : e));
    if (a.way && a.way.length && V.vents.length) ventCheck(a, p);
    if (a.drift) driftFx(a, p);
    if (a.body === 'shift') {
      const k = V.reduce ? f : a.kind === 'tide' ? inOut(f) : clamp01(f * 1.5) + Math.sin(f * 40) * 0.05 * (1 - f);
      for (const m of a.movers) place(m, m.from[0] + (m.to[0] - m.from[0]) * k, m.from[1] + (m.to[1] - m.from[1]) * k);
      if (V.shiftRow) V.shiftRow.surge = f;
      if (a.kind === 'tide' && Math.random() < 0.9) { const x = (a.dir === 1 ? f : 1 - f) * V.w - 0.5, w = cell(x, a.row + (Math.random() - 0.5) * 0.9); emit(w.x, 1, w.z, DX[a.dir] * 9, 4 + Math.random() * 5, 0, 0.6, 1.9, 0xcdefff, 2); }
    }
    else if (a.body === 'stone') { place(a, p[0], p[1]); V.stones[a.stone].roll = a.steps ? 1 : 0; V.stones[a.stone].rd = a.dir; if (a.steps && Math.random() < 0.6) { const w = cell(p[0], p[1]); emit(w.x, 1, w.z, 0, 1, 0, 0.5, 1.3, 0xe8c890, 2); } }
    else if (a.body === 'tug' && a.drift) { V.tug.x = p[0]; V.tug.y = p[1]; V.tug.thrust = 0; }
    else if (a.body === 'tug') { V.tug.x = p[0]; V.tug.y = p[1]; V.tug.thrust = a.steps > 0 ? (f < 0.35 ? 1 : 0.35) : 0; if (a.steps > 0 && Math.random() < 0.6) trailFrom('tug', a); }
    else if (a.body === 'group') { for (const id of a.pieces) { const pc = byId(id); pc.x = p[0]; pc.y = p[1]; pc.mv = a.steps > 0 ? 1 : 0; pc.sqd = segDir(a); } if (a.steps > 0 && !a.drift && Math.random() < 0.8) trailFrom('group', a); }
    else if (a.body === 'beam') beamFx(a, f);
    if (f >= 1) { impact(a); nextSeg(); }
  }
  /* The first direction a segment sets off in (a vent may turn it later). */
  function segDir(a) { const q = a.path ? a.path[1] : a.to, dx = Math.sign(q[0] - a.from[0]), dy = Math.sign(q[1] - a.from[1]); return dx > 0 ? 1 : dx < 0 ? 3 : dy > 0 ? 2 : dy < 0 ? 0 : a.dir; }
  function place(m, x, y) { if (m.body === 'tug') { V.tug.x = x; V.tug.y = y; } else if (m.body === 'stone') { const q = V.stones[m.stone]; q.x = x; q.y = y; } else for (const id of m.pieces) { const pc = byId(id); pc.x = x; pc.y = y; } }
  /* Something crossing a vent: the geyser goes off under it. */
  function ventCheck(a, p) {
    const w = a.way[a.vent || 0]; if (!w || Math.abs(p[0] - w[0]) + Math.abs(p[1] - w[1]) > 0.6) return;
    a.vent = (a.vent || 0) + 1;
    const cs = a.body === 'group' ? groupCells({ pieces: a.pieces, to: w }).cells : [w];
    for (const v of V.vents) if (cs.some(c => c[0] === v.x && c[1] === v.y)) {
      v.hot = 1; const c = cell(v.x, v.y); SG.Audio.play('boost'); S.shake(0.7); if (a.body === 'tug') V.tug.h = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][v.d];
      ring(c.x, 0.5, c.z, 1, V.C * 1.7, VENT, 0.6); for (let i = 0; i < 34; i++) emit(c.x + (Math.random() - 0.5) * 4, 1, c.z + (Math.random() - 0.5) * 4, DX[v.d] * (14 + Math.random() * 26), 6 + Math.random() * 16, DY[v.d] * (14 + Math.random() * 26), 0.9, 2.8, Math.random() < 0.3 ? 0xffb070 : 0xdff4ff, 2.2, 2.5);
      ripple(v.x, v.y, 1.2);
    }
  }
  function driftFx(a, p) { if (Math.random() < 0.7) { const w = cell(p[0] + (Math.random() - 0.5), p[1] + (Math.random() - 0.5)); emit(w.x, 0.8, w.z, -DX[a.dir] * 4, 1.5, -DY[a.dir] * 4, 0.7, 1.8, 0x8ff5e0, 1.5); } }
  /* Rock chips: a few on every hard knock. */
  function chips(x, y, z, n, dx, dz) {
    if (V.reduce) return;
    for (const c of V.chips) { if (!n) break; if (c.on) continue; n--; const a = Math.random() * 6.283, s = 4 + Math.random() * 9; Object.assign(c, { on: true, x, y, z, vx: Math.cos(a) * s - dx * 6, vy: 4 + Math.random() * 10, vz: Math.sin(a) * s - dz * 6, s: 0.25 + Math.random() * 0.5, r: Math.random() * 6, life: 1 + Math.random() * 0.6 }); }
  }
  let chipM = null;
  function stepChips(dt) {
    if (!chipM) chipM = { m: new T.Matrix4(), q: new T.Quaternion(), e: new T.Euler(), v: new T.Vector3(), s: new T.Vector3() };
    let any = false;
    V.chips.forEach((c, i) => {
      if (c.on) { any = true; c.life -= dt; if (c.life <= 0) c.on = false; const f = Math.exp(-dt * 1.5); c.vx *= f; c.vz *= f; c.vy = c.vy * f - dt * 6; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.r += dt * 7; }
      chipM.e.set(c.r, c.r * 0.7, i); chipM.q.setFromEuler(chipM.e); chipM.v.set(c.x, c.y, c.z); chipM.s.setScalar(c.on ? c.s * Math.min(1, c.life * 2) : 0.0001);
      V.chipMesh.setMatrixAt(i, chipM.m.compose(chipM.v, chipM.q, chipM.s));
    });
    V.chipMesh.visible = any; V.chipMesh.instanceMatrix.needsUpdate = true;
  }
  const byId = id => V.pieces.find(p => p.id === id);
  function groupCells(a) {
    const set = new Set(), cells = [];
    for (const id of a.pieces) { const pc = byId(id); for (const [rx, ry] of V.P.pieces[pc.k].cells) { const x = a.to[0] + rx, y = a.to[1] + ry; set.add(x + ',' + y); cells.push([x, y]); } }
    return { set, cells };
  }
  function trailFrom(kind, a) {
    const back = [-DX[a.dir], -DY[a.dir]];
    if (kind === 'tug') {
      const w = cell(V.tug.x, V.tug.y);
      emit(w.x + back[0] * V.C * 0.45, TUG_Y, w.z + back[1] * V.C * 0.45, back[0] * 14 + (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 2, back[1] * 14 + (Math.random() - 0.5) * 4, 0.35, 1.6, Math.random() < 0.5 ? 0x9fe9ff : 0xffb060, 3, 2);
    } else {
      const pc = byId(a.pieces[Math.floor(Math.random() * a.pieces.length)]), cs = V.P.pieces[pc.k].cells, c0 = cs[Math.floor(Math.random() * cs.length)];
      const w = cell(pc.x + c0[0] + (Math.random() - 0.5), pc.y + c0[1] + (Math.random() - 0.5));
      emit(w.x, SLAB_BOT + Math.random(), w.z, back[0] * 4, -1, back[1] * 4, 0.7, 0.9, Math.random() < 0.7 ? 0xff7a2a : 0xffd08a, 1.2);
    }
  }
  function beamFx(a, f) {
    const t = cell(a.from[0], a.from[1]), p = cell(a.to[0], a.to[1]), n = 3;
    for (let i = 0; i < n; i++) { const k = Math.random(); emit(t.x + (p.x - t.x) * k, TUG_Y, t.z + (p.z - t.z) * k, 0, 0, 0, 0.25, 1.4, 0xffc36b, 0); }
  }
  /* Something stopped: dust, a shake, a sound, and the thing it hit jolts. */
  function impact(a) {
    if (a.body === 'brace') { heldFx(1.2); SG.Audio.play('clunk'); S.shake(0.3); return; }
    if (a.hit === 'brake') {
      // The brake burn: retros fire and the tug stops dead after one cell.
      const w = cell(a.to[0], a.to[1]); V.tug.retro = 1; V.tug.thrust = 0;
      ring(w.x, 0.6, w.z, 1, V.C * 1.3, AMBER, 0.7); flash(w.x, TUG_Y, w.z, V.C * 1.4, AMBER, 0.4);
      puff(w.x + DX[a.dir] * V.C * 0.4, TUG_Y, w.z + DY[a.dir] * V.C * 0.4, 8, 0xffd08a, 8, 1.8, 0.5, 0);
      SG.Audio.play('clunk', 1); return;
    }
    if (a.body === 'scan') {
      for (const id of a.pieces) {
        const pc = byId(id); pc.solid = true; pc.mesh.material = [pc.cap, shared.sideMat]; pc.outline.visible = false; pc.glow = 1.4; pc.glowCol.setHex(0xcbb8ff); pc.sq = 0.8;
        for (const [rx, ry] of V.P.pieces[pc.k].cells) { const w = cell(pc.x + rx, pc.y + ry); flash(w.x, TOP + 1, w.z, V.C * 2.4, 0xd8c8ff, 0.6); sparks(w.x, TOP, w.z, 18, 0xd8c8ff, 9); ring(w.x, 0.6, w.z, 1, V.C * 1.6, GHOST, 0.7); }
      }
      SG.Audio.play('saved'); return;
    }
    if (a.body === 'shift') { if (V.shiftRow) V.shiftRow.surge = -1; for (const m of a.movers) if (m.body === 'group') for (const id of m.pieces) { const pc = byId(id); pc.sq = 0.5; pc.sqd = a.dir; } return; }
    if (a.drift) { if (a.body === 'group') for (const id of a.pieces) { byId(id).sq = 0.45; byId(id).sqd = a.dir; } SG.Audio.play('clunk'); return; }
    if (a.body === 'stone') {
      const w = cell(a.to[0] + DX[a.dir] * 0.5, a.to[1] + DY[a.dir] * 0.5); V.stones[a.stone].recoil = 1; V.stones[a.stone].rd = a.dir;
      if (a.hit === 'edge') { sparks(w.x, 2, w.z, 8, V.th.line, 8, [-DX[a.dir], -DY[a.dir]]); ripple(a.to[0], a.to[1], 0.7); SG.Audio.play('fence'); } else puff(w.x, 2, w.z, 8, 0xe8c890, 7, 2.4, 0.7, 0.3);
      SG.Audio.play('rock'); S.shake(0.5); return;
    }
    if (a.hit === null) { if (a.body === 'tug') { V.tug.retro = 1; V.tug.thrust = 0; } return; }
    const d = a.dir, C = V.C;
    let pts;
    if (a.body === 'tug') pts = [[a.to[0], a.to[1]]];
    else if (a.body === 'group') { if (a.steps > 0 && !V.reduce) V.hold = 0.035; const { set, cells } = groupCells(a); pts = cells.filter(([x, y]) => !set.has((x + DX[d]) + ',' + (y + DY[d]))); }
    else return;
    const big = a.body === 'group';
    pts.forEach(([x, y]) => {
      const w = cell(x + DX[d] * 0.5, y + DY[d] * 0.5);
      if (big && a.steps > 0) chips(w.x, 2.5, w.z, 5, DX[d], DY[d]);
      if (a.hit === 'edge') { sparks(w.x, big ? TOP - 1 : TUG_Y, w.z, big ? 10 : 6, CYAN, 9, [-DX[d], -DY[d]]); ripple(x + DX[d] * 0.5, y + DY[d] * 0.5, big ? 1 : 0.6); }
      else puff(w.x, big ? (SLAB_BOT + TOP) / 2 : TUG_Y, w.z, big ? 10 : 6, a.hit === 'rock' ? 0x8a8070 : 0xb8a890, 7, big ? 3.2 : 2.2, 0.8, 0.25);
    });
    if (a.body === 'tug') { V.tug.retro = 1; V.tug.thrust = 0; V.tug.bump = a.hit === 'piece' ? 1 : 0.5; if (a.hit === 'piece') V.tug.clampT = 0.22; }
    if (a.hit === 'rock') { const x = pts[0][0] + DX[d], y = pts[0][1] + DY[d], r = V.rocks.find(q => q.x === x && q.y === y); if (r) { r.jolt = 1; r.jd = d; } }
    if (a.hit === 'brace') heldFx(big ? 1 : 0.5);   // it hit the braced fragment, which doesn't budge
    if (a.body === 'group') for (const id of a.pieces) { const pc = byId(id); pc.recoil = 0.16; pc.rd = d; pc.sq = a.steps > 0 ? 1 : 0.5; pc.sqd = d; pc.mv = 0; }
    // The body this one hit gets a jolt too.
    if (a.hit === 'piece' && V.segs[0] && V.segs[0].body === 'group') for (const id of V.segs[0].pieces) { const pc = byId(id); pc.recoil = 0.12; pc.rd = d; pc.sq = 0.8; pc.sqd = d; }
    const A = SG.Audio;
    if (a.hit === 'edge') { A.play(big ? 'knock' : 'clunk'); A.play('fence'); }
    else if (a.hit === 'rock') A.play(big ? 'knock' : 'clunk');
    else A.play(big ? 'knock' : 'clunk', big ? 0 : 1);
    S.shake(big ? 0.9 + Math.min(1.5, a.steps * 0.15) : 0.35);
  }
  /* The braced fragment takes a hit and holds: the crew tug's beams flare, a ring bursts from it. */
  function heldFx(s) {
    const cr = V.crew; if (!cr) return;
    cr.flash = Math.max(cr.flash, s);
    const pc = V.pieces[cr.k], c0 = V.P.pieces[cr.k].cells[0], w = cell(pc.tx + c0[0], pc.ty + c0[1]);
    ring(w.x, TOP + 0.4, w.z, 1.5, V.C * 1.8 * s + 2, PLOUGH, 0.8);
    flash(w.x, TOP + 1.2, w.z, V.C * 1.6 * s + 2, PLOUGH, 0.45);
    sparks(w.x, TOP + 0.6, w.z, Math.round(10 * s), PLOUGH, 8);
    pc.glow = Math.max(pc.glow, 0.7 * s); pc.glowCol.setHex(PLOUGH);
  }
  /* Point at the brace (the hint's next move is BRACE). */
  MV.braceHint = function (on) { if (V && V.crew) V.crew.hint = on ? 1 : 0; };
  MV.braced = () => !!(V && V.crew && V.crew.on);
  function stepCrew(dt, clk) {
    const cr = V.crew, pc = V.pieces[cr.k], c0 = V.P.pieces[cr.k].cells[0];
    cr.on = !!(V.st && (V.st.br & 1)) || !!(V.seg && V.seg.body === 'brace');
    const w = cell(pc.x + c0[0], pc.y + c0[1]);
    // Waiting: high above and behind the tagged fragment. Braced: docked right over it.
    const tx = w.x + (cr.on ? 0 : -V.C * 0.6), tz = w.z + (cr.on ? -V.C * 0.15 : -V.C * 1.1), ty = cr.on ? TOP + 3.0 : TOP + 9 + Math.sin(clk * 1.3) * 0.6;
    if (!cr.init) { cr.x = tx; cr.z = tz - 20; cr.y = ty + 30; cr.init = true; }
    const hide = !!V.home, k = 1 - Math.exp(-dt * (cr.on ? 7 : 3));
    cr.x += (tx - cr.x) * k; cr.z += (tz - cr.z) * k; cr.y += (ty - cr.y) * k;
    const moving = Math.hypot(tx - cr.x, tz - cr.z) + Math.abs(ty - cr.y) > 1.5;
    cr.g.visible = !hide && !V.arrive;
    cr.g.position.set(cr.x, cr.y + Math.sin(clk * 2.1) * 0.12, cr.z);
    cr.g.rotation.set(0, Math.PI / 2, 0);   // nose toward the top of the board
    cr.g.scale.setScalar(TUG_SCALE * 0.82);
    cr.flash = Math.max(0, cr.flash - dt * 1.8); cr.hint = Math.max(0, cr.hint - dt * 0.12);
    cr.model.update(dt, { thrust: moving ? 0.6 : 0.12, retro: 0, bump: cr.flash > 0.6 ? 1 : 0, clamp: cr.on ? 1 : 0, pull: cr.on });
    // The tag ring under the fragment: dashed glow while waiting, solid and bright when held.
    const fw = cell(pc.x + c0[0], pc.y + c0[1]);
    cr.tag.visible = !hide && !V.arrive;
    cr.tag.position.set(fw.x, TOP + 0.3, fw.z);
    const pulse = 0.5 + 0.5 * Math.sin(clk * (cr.hint > 0 ? 8 : 3));
    cr.tag.scale.setScalar(V.C * (cr.on ? 0.62 : 0.55 + pulse * 0.06 + cr.hint * 0.12));
    cr.tag.material.opacity = cr.on ? 0.55 + cr.flash * 0.45 : 0.25 + pulse * 0.25 + cr.hint * 0.4;
    // Holding beams from the crew tug to the fragment's corners.
    const corners = [[-0.42, -0.42], [0.42, -0.42], [0.42, 0.42], [-0.42, 0.42]];
    cr.beams.forEach((b, i) => {
      const cx = fw.x + corners[i][0] * V.C, cz = fw.z + corners[i][1] * V.C, cy = TOP + 0.2, sx = cr.x, sy = cr.y - 0.4, sz = cr.z;
      const dx = cx - sx, dy = cy - sy, dz = cz - sz, len = Math.hypot(dx, dy, dz) || 1;
      b.position.set((cx + sx) / 2, (cy + sy) / 2, (cz + sz) / 2); b.scale.set(1 + cr.flash * 1.5, len, 1 + cr.flash * 1.5);
      b.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx / len, dy / len, dz / len));
      b.material.opacity = cr.on && !hide ? 0.35 + cr.flash * 0.6 + 0.08 * Math.sin(clk * 9 + i) : 0;
      b.visible = cr.on && !hide;
    });
  }
  function ripple(x, y, s) { const r = V.gridMat.uniforms.uRip.value[V.rip++ % 4]; r.set(x + 0.5, y + 0.5, V.t, s); }
  function ring(x, y, z, r0, r1, color, dur, opacity) {
    const m = new T.Mesh(shared.ringGeo, new T.MeshBasicMaterial({ color, transparent: true, opacity: opacity || 1, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); V.root.add(m);
    V.rings.push({ m, t: 0, r0, r1, dur, o: opacity || 1 });
  }
  function flash(x, y, z, size, color, dur) { const s = K.glowSprite(color, size); s.position.set(x, y, z); V.root.add(s); V.flashes.push({ s, t: 0, dur, size }); }
  /* The move has stopped: weld, or flash red where pieces touch in the wrong place. */
  function finishMove() {
    const { res, cb } = V.after || {}; V.after = null;
    if (!res) return;
    V.after0 = true; MV.sync(res.st); V.after0 = false;
    let n = 0;
    for (const [a, b] of res.welds) {
      const i = V.P.letters.indexOf(a), j = V.P.letters.indexOf(b), lo = Math.min(i, j), hi = Math.max(i, j);
      const rim = V.pieces[lo].rims[hi]; if (!rim) continue;
      rim.material.uniforms.uProg.value = 0; rim.material.uniforms.uHeat.value = 1; rim.weldT = 0; rim.delay = n * 0.12;
      // Sparks along the seam, a shockwave, a chime.
      const pos = rim.geometry.attributes.position, pc = V.pieces[lo], o = pc.g.position;
      let sx = 0, sz = 0;
      for (let q = 0; q < pos.count; q += 2) { sx += pos.getX(q); sz += pos.getZ(q); if (q % 6 === 0) sparks(o.x + pos.getX(q), TOP + 0.5, o.z + pos.getZ(q), 2, Math.random() < 0.5 ? 0xffd08a : 0xffffff, 7); }
      const cxw = o.x + sx / (pos.count / 2), czw = o.z + sz / (pos.count / 2);
      ring(cxw, TOP + 0.3, czw, 2, V.C * 1.9, 0xbff6ff, 0.6, 0.55); ring(cxw, 0.4, czw, 2, V.C * 3, 0x9dffb0, 0.9, 0.35);
      // Life spreads from the seam over every piece of the welded group that was still dry.
      const seam = [(cxw - V.ox) / V.C - pc.tx + 0.5, (czw - V.oz) / V.C - pc.ty + 0.5];
      V.pieces.forEach(q => { if (V.gid[q.k] === V.gid[lo] && !q.alive) { q.alive = true; q.front = 0; q.frontT = -0.25 - n * 0.12; if (q.cap.userData.life) q.cap.userData.life.uSeam.value.set(seam[0], seam[1]); } });
      flash(cxw, TOP + 1, czw, V.C * 2.2, 0xffe2b0, 0.5);
      for (const k of [lo, hi]) { V.pieces[k].glow = 0.6; V.pieces[k].glowCol.setHex(0xfff1d0); }
      n++;
    }
    if (n) { SG.Audio.play('weld', countWelds()); S.shake(0.6); }
    if (res.misfits && res.misfits.length) {
      for (const pair of res.misfits) for (const side of pair) for (const id of side) { const pc = byId(id); pc.red = 1; }
      SG.Audio.play('misfit');
    }
    if (cb) cb(res);
  }
  function countWelds() { return Object.keys(V.welded).length; }
  /* Jump to the end of the move at once (before undo, or a buffered move). */
  MV.finish = function () { let guard = 50; while (V && (V.seg || V.segs.length) && guard--) { if (!V.seg) nextSeg(); else { V.seg.t = V.seg.dur; stepSeg(0); } } };

  /* ---------- markers and hints ---------- */
  /* list: [{d, x, y}] cells where the tug would stop for each direction. */
  MV.markers = function (list) {
    V.markers.forEach(m => { m.on = false; });
    (list || []).forEach(q => { const m = V.markers[q.d]; m.on = true; m.x = q.x; m.y = q.y; });
  };
  MV.hint = function (d) { V.hintDir = d; V.hintT = 0; };
  /* Move preview. list: [{d, kind, anim, welds}] — what each direction would do from here
   * (M.move results). Shown for the pointed-at or hinted direction; otherwise it cycles
   * slowly through the directions once you've been still for a moment. */
  MV.preview = function (list, kind) {
    if (!V) return;
    V.pv = list ? { list, kind: kind || 'push', cur: -1, t: 0, idle: 0 } : null; if (list) V.kind = kind || 'push';
    setWill(null);
  };
  /* The direction the pointer is aiming at (-1 = none). */
  MV.aim = function (d) { if (V) V.aimDir = d; };
  /* Pixels of screen covered by HUD at the top and bottom (see boardFrame). */
  MV.insets = function (ins) { if (V) V.ins = ins; };
  /* A refused move: the tug jolts toward d and puffs its retros. */
  MV.nudge = function (d) { if (!V) return; V.tug.bump = 1; V.tug.retro = 1; V.tug.h = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][d]; };
  MV._state = () => V;   // for tests
  function setWill(welds, k) {
    V.pieces.forEach(pc => { for (const nb in pc.rims) pc.rims[nb].material.uniforms.uWill.value = 0; });
    if (!welds) return;
    for (const [a, b] of welds) {
      const A = byId(a), B = byId(b); if (!A || !B) continue;
      if (A.rims[B.k]) A.rims[B.k].material.uniforms.uWill.value = k; if (B.rims[A.k]) B.rims[A.k].material.uniforms.uWill.value = k;
    }
  }
  /* Where piece cells of a group would be with its anchor at (x, y). */
  function footCells(ids, x, y) { const out = []; for (const id of ids) { const pc = byId(id); for (const [rx, ry] of V.P.pieces[pc.k].cells) out.push([x + rx, y + ry]); } return out; }
  function stepPreview(dt) {
    const O = V.pvObj, pv = V.pv, show = pv && !V.seg && !V.arrive && !V.home;
    let di = 0, fi = 0;
    O.head.visible = false; O.marks.forEach(m => { m.visible = false; });
    if (show) {
      const pull = pv.kind === 'pull', col = pull ? AMBER : CYAN;
      O.footMat.color.setHex(col); O.head.material.color.setHex(col);
      // Pull: an amber chevron where each pulled piece would stop, pointing back at the tug.
      if (pull) for (const e of pv.list) {
        const g = e.anim.find(a => a.body === 'group' && a.steps > 0); if (!g) continue;
        const cs = footCells(g.pieces, g.to[0], g.to[1]); let best = cs[0], bv = -1e9;
        for (const c of cs) { const v = c[0] * DX[g.dir] + c[1] * DY[g.dir]; if (v > bv) { bv = v; best = c; } }
        const m = O.marks[e.d], p = cell(best[0], best[1]); m.visible = V.hintDir !== e.d; m.position.set(p.x, 0.4, p.z);   // the hint arrow would cross it
        m.rotation.y = -g.dir * Math.PI / 2;
        m.material.opacity = 0.34 + Math.sin(V.t * 4 + e.d) * 0.07; m.material.color.setHex(AMBER);
      }
      // Which direction to play out.
      const fd = V.aimDir >= 0 ? V.aimDir : V.hintDir;
      let e = null;
      if (fd >= 0) e = pv.list.find(q => q.d === fd) || null;
      else if (pv.list.length) {
        pv.idle += dt;
        const per = V.reduce ? 2.6 : 2.1;
        if (pv.idle > 1.2) e = pv.list[Math.floor((pv.idle - 1.2) / per) % pv.list.length];
      }
      if (!e) { if (pv.cur !== -1) { pv.cur = -1; setWill(null); } }
      else {
        if (pv.cur !== e.d) { pv.cur = e.d; pv.t = 0; }
        pv.t += dt;
        // The timeline: each part of the move in turn, then a hold at the end.
        const segs = e.anim.filter(a => a.steps > 0 || a.body === 'beam'), at = {};   // at: where each body has got to
        let total = 0; const starts = segs.map(a => { const st = total; total += V.reduce ? 0 : a.body === 'beam' ? 0.22 : a.body === 'shift' ? 0.4 : Math.max(0.18, a.steps * 0.07); return st; });
        const period = total + 1.0, tau = V.reduce ? total : pv.t % period, fade = V.reduce ? 1 : Math.min(1, pv.t * 5);
        segs.forEach((a, i) => {
          const dur = V.reduce ? 0 : a.body === 'beam' ? 0.22 : a.body === 'shift' ? 0.4 : Math.max(0.18, a.steps * 0.07), f = dur ? clamp01((tau - starts[i]) / dur) : 1;
          const path = segPath(a);
          if (a.body === 'tug' || a.body === 'beam') {
            // Dots every half cell along the path.
            let L = 0; for (let j = 1; j < path.length; j++) L += Math.abs(path[j][0] - path[j - 1][0]) + Math.abs(path[j][1] - path[j - 1][1]);
            const n = Math.max(1, Math.round(L * 2));
            for (let j = 1; j <= n && di < O.dots.length; j++) {
              const q = pathAt(path, j / n), w = cell(q[0], q[1]), s = O.dots[di++];
              s.visible = true; s.position.set(w.x, a.body === 'beam' ? TUG_Y : 0.5, w.z); s.material.color.setHex(col);
              s.material.opacity = (0.22 + (j / n <= f ? 0.3 : 0)) * fade;
            }
            if (a.body === 'tug' && f > 0 && f < 1 && !V.reduce) { const q = pathAt(path, f), w = cell(q[0], q[1]); O.head.visible = true; O.head.position.set(w.x, TUG_Y * 0.6, w.z); O.head.material.opacity = 0.75 * fade; }
          } else if (a.body === 'group') {
            const q = f <= 0 ? null : pathAt(path, f);
            if (q) for (const id of a.pieces) at[id] = [id, q[0], q[1]];
          } else if (a.body === 'stone' && f > 0) { const q = pathAt(path, f); at['s' + a.stone] = [null, q[0], q[1]]; }
          else if (a.body === 'shift' && f > 0) for (const m of a.movers) {
            const x = m.from[0] + (m.to[0] - m.from[0]) * f, y = m.from[1] + (m.to[1] - m.from[1]) * f;
            if (m.body === 'stone') at['s' + m.stone] = [null, x, y]; else for (const id of m.pieces) at[id] = [id, x, y];
          }
        });
        for (const k in at) { const [id, x0, y0] = at[k]; for (const [x, y] of id ? footCells([id], x0, y0) : [[x0, y0]]) { if (fi >= O.foot.length) break; const m = O.foot[fi++], w = cell(x, y); m.visible = true; m.position.set(w.x, TOP + 0.25, w.z); } }
        O.footMat.opacity = (0.42 + 0.12 * Math.sin(V.t * 5)) * fade;
        // The edges this move would weld: faint while it plays, full once the ghost arrives.
        setWill(e.welds, (tau >= total ? 1 : 0.35) * fade);
      }
    }
    for (; di < O.dots.length; di++) O.dots[di].visible = false;
    for (; fi < O.foot.length; fi++) O.foot[fi].visible = false;
  }

  /* ---------- the arrival ---------- */
  MV.arrival = function (cb) {
    const dur = V.reduce ? 0.9 : 3.0;
    V.arrive = { t: 0, dur, cb };
    V.gridMat.uniforms.uReveal.value = 0;
    V.pieces.forEach((pc, k) => {
      const a = Math.random() * Math.PI * 2, r = V.C * (6 + Math.random() * 3);
      pc.arr = { dx: Math.cos(a) * r, dz: Math.sin(a) * r - V.C * 2, dy: V.C * (3 + Math.random() * 3), t0: (V.reduce ? 0.1 : 0.55) + k * (V.reduce ? 0.05 : 0.2), dur: V.reduce ? 0.5 : 1.15, ax: new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: 2 + Math.random() * 3, landed: false };
    });
    V.rocks.forEach(r => { r.m.scale.setScalar(0.001); });
    V.tug.arr = { t0: V.reduce ? 0.2 : 1.5, dur: V.reduce ? 0.6 : 1.3 };
    SG.Audio.play('whoosh');
  };
  MV.inArrival = () => !!(V && V.arrive);
  MV.skip = function () { if (V && V.arrive) V.arrive.t = V.arrive.dur; };
  function stepArrival(dt) {
    const A = V.arrive; A.t += dt;
    const t = A.t;
    V.gridMat.uniforms.uReveal.value = clamp01((t - 0.05) / (V.reduce ? 0.4 : 1.0));
    V.rocks.forEach(r => { const k = clamp01((t - 0.3 - r.delay) / 0.6); r.m.scale.setScalar(Math.max(0.001, r.s * outBack(k))); });
    V.pieces.forEach((pc, i) => {
      const q = pc.arr; if (!q) return;
      const k = clamp01((t - q.t0) / q.dur);
      if (k >= 1 && !q.landed) {
        q.landed = true; const w = cell(pc.x, pc.y);
        for (const [rx, ry] of V.P.pieces[pc.k].cells) { const c = cell(pc.x + rx, pc.y + ry); puff(c.x, SLAB_BOT, c.z, 5, 0x9fd8ff, 6, 2.4, 0.7, 0.1); }
        ring(w.x, 0.3, w.z, 1, V.C * 1.8, CYAN, 0.6, 0.8); pc.glow = 0.8; pc.glowCol.setHex(0x9fe9ff);
        SG.Audio.play('land', i); S.shake(0.25);
      }
    });
    if (t >= A.dur) {
      V.arrive = null;
      V.pieces.forEach(pc => { pc.arr = null; });
      V.rocks.forEach(r => r.m.scale.setScalar(r.s));
      V.gridMat.uniforms.uReveal.value = 1;
      V.tug.arr = null; V.tug.x = V.tug.cx; V.tug.y = V.tug.cy;
      if (A.cb) A.cb();
    }
  }

  /* ---------- the homecoming ---------- */
  MV.homecoming = function (target, cb) {
    const P = V.P, C = V.C;
    // Collect every piece into one pivot at the region's centre.
    const p0 = V.pieces[0], c = cell(p0.tx + (P.regionW - 1) / 2, p0.ty + (P.regionH - 1) / 2);
    const pivot = new T.Group(); pivot.position.set(c.x, 0, c.z); V.root.add(pivot);
    V.pieces.forEach(pc => { pc.g.scale.set(1, 1, 1); pc.sq = pc.mv = 0; pc.g.position.set(cell(pc.tx, pc.ty).x, 0, cell(pc.tx, pc.ty).z); pivot.attach(pc.g); pc.glow = 0; });
    // The Loom beam.
    const beamMat = new T.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float uT, uA; varying vec2 vUv; void main(){ float bands = 0.6 + 0.4*sin(vUv.y*40.0 - uT*12.0); float edge = pow(sin(vUv.x*3.14159), 2.0); float fade = pow(1.0 - vUv.y, 1.5); gl_FragColor = vec4(vec3(0.45,0.92,1.0)*bands*edge*fade*uA*1.6, edge*fade*uA); }',
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false,
    });
    const r = Math.max(P.regionW, P.regionH) * C * 0.62;
    const beam = new T.Mesh(new T.CylinderGeometry(r, r * 1.1, 260, 40, 1, true), beamMat); beam.geometry.translate(0, 130, 0); beam.position.set(c.x, 0, c.z); V.root.add(beam);
    V.home = { t: V.reduce ? -0.5 : -1.7, party: 0, boom: 0, dur: V.reduce ? 1.5 : 2.35, pivot, beam, beamMat, c, target, cb, from: null };
    // Every seam flares, and the broken-edge glow goes out.
    V.pieces.forEach(pc => { for (const nb in pc.rims) { const m = pc.rims[nb]; if (m.visible) { m.material.uniforms.uMode.value = 1; m.material.uniforms.uProg.value = 1; m.material.uniforms.uHeat.value = 1; } } });
    V.pieces.forEach(pc => { pc.alive = true; pc.front = Math.max(pc.front, 9); });
    MV.markers(null); MV.hint(-1); MV.preview(null);
    SG.Audio.play('finishGood');
    ring(c.x, 0.5, c.z, 2, C * 6, V.th.line, 1.4); ring(c.x, TOP + 1, c.z, 1, C * 3.4, 0xffffff, 0.8); ripple(p0.tx + (P.regionW - 1) / 2, p0.ty + (P.regionH - 1) / 2, 2);
  };
  MV.inHomecoming = () => !!(V && V.home);
  MV.skipHome = function () { if (V && V.home) V.home.t = V.home.dur; };
  function stepHome(dt) {
    const Hm = V.home; Hm.t += dt;
    const t = Hm.t, R = V.reduce, C = V.C;
    if (t < 0) {   // the finished island: every light on, sparks overhead, the tug flies a lap of honour
      Hm.party += dt; Hm.boom -= dt;
      const glow = Math.sin(clamp01(Hm.party / 0.5) * Math.PI / 2);
      V.pieces.forEach(pc => { const l = pc.cap.userData.life; if (l) l.uLights.value = 1 + glow * 1.4; pc.cap.emissive.setRGB(0.05 * glow, 0.09 * glow, 0.08 * glow); });
      const k = clamp01(Hm.party / 0.45), hop = R ? 0 : Math.sin(k * Math.PI) * 2.2; Hm.pivot.position.y = hop; Hm.pivot.scale.set(1 + 0.05 * Math.sin(k * Math.PI * 2), 1, 1 + 0.05 * Math.sin(k * Math.PI * 2));
      if (!R && Hm.boom <= 0) {
        Hm.boom = 0.2; const a = Math.random() * 6.283, r = C * (1 + Math.random() * 1.8), x = Hm.c.x + Math.cos(a) * r, z = Hm.c.z + Math.sin(a) * r, y = 13 + Math.random() * 9, col = [0xffd166, 0x9dffb0, 0x8fe3ff, 0xffa8c8][Math.floor(Math.random() * 4)];
        for (let i = 0; i < 42; i++) { const u = Math.random() * 6.283, v = Math.acos(Math.random() * 2 - 1), sp = 15 + Math.random() * 5; emit(x, y, z, Math.sin(v) * Math.cos(u) * sp, Math.cos(v) * sp, Math.sin(v) * Math.sin(u) * sp, 0.95, 1.5, i % 5 ? col : 0xffffff, 2.6); }
        flash(x, y, z, C * 1.4, col, 0.3); SG.Audio.play('land', Math.random());
      }
      Hm.lap = Hm.party * 3.6;
      return;
    }
    if (!Hm.lifted) { Hm.lifted = true; SG.Audio.play('lift'); }
    const lift = R ? clamp01(t / 0.6) : clamp01((t - 0.25) / 1.0), fly = R ? clamp01((t - 0.7) / 0.7) : clamp01((t - 1.4) / 0.85);
    Hm.beamMat.uniforms.uT.value = t; Hm.beamMat.uniforms.uA.value = clamp01(t / 0.4) * (1 - fly);
    const pv = Hm.pivot;
    if (fly <= 0) {
      const e = inOut(lift);
      pv.position.y = e * C * 2.6; pv.rotation.y = Math.sin(t * 1.3) * 0.08 * e; pv.rotation.x = -0.25 * e;
      pv.scale.setScalar(1 + 0.12 * e);
      if (Math.random() < 0.9) { const a = Math.random() * Math.PI * 2, rr = Math.random() * C * 1.6; emit(Hm.c.x + Math.cos(a) * rr, Math.random() * 6, Hm.c.z + Math.sin(a) * rr, 0, 18 + Math.random() * 18, 0, 1.4, 1.6, Math.random() < 0.6 ? 0x9fe9ff : 0xffffff, 0.4); }
      V.pieces.forEach(pc => { pc.cap.emissive.setRGB(0.25 * e, 0.45 * e, 0.55 * e); });
    } else {
      if (!Hm.from) { Hm.from = pv.position.clone(); SG.Audio.play('streak'); flash(pv.position.x, pv.position.y, pv.position.z, C * 6, 0xbff6ff, 0.5); }
      const e = fly * fly * (3 - 2 * fly), tg = Hm.target;
      pv.position.set(Hm.from.x + (tg.x - Hm.from.x) * e, Hm.from.y + (tg.y - Hm.from.y) * e, Hm.from.z + (tg.z - Hm.from.z) * e);
      pv.scale.setScalar(Math.max(0.02, 1.12 * (1 - e * 0.95)));
      pv.rotation.x = -0.25 - e * 0.9;
      for (let i = 0; i < 4; i++) emit(pv.position.x + (Math.random() - 0.5) * 3, pv.position.y + (Math.random() - 0.5) * 3, pv.position.z + (Math.random() - 0.5) * 3, 0, 0, 0, 0.6, 4 * (1 - e) + 1.5, i % 2 ? 0x9fe9ff : 0xffffff, 0, -2);
    }
    if (t >= Hm.dur) { const cb = Hm.cb; V.home = null; if (cb) cb(); }
  }

  /* ---------- camera ---------- */
  function boardFrame() {
    const { W, H } = K.size(), aspect = W / Math.max(1, H), C = V.C;
    const fov = 46, tn = Math.tan(fov * Math.PI / 360);
    const bw = (V.w + 1.7) * C, bh = (V.h + 1.9) * C;
    // Screen space taken by panels above and controls below (tall screens): fit the board in
    // what's left, and centre it there by sliding the whole camera rig along its up vector.
    const ins = V.ins || { top: 0, bottom: 0 }, free = Math.max(0.35, (H - ins.top - ins.bottom) / Math.max(1, H));
    // A panel down the left (wide screens): fit the board in the width to its right, centred there.
    const left = ins.left || 0, freeW = Math.max(0.45, (W - left) / Math.max(1, W));
    const dist = Math.max(bh / (2 * tn * free) * 0.92, bw / (2 * tn * aspect * freeW) * (left ? 1.1 : 1.02)) + C * 1.2;
    const pitch = 0.93, perPx = 2 * dist * tn / Math.max(1, H), side = left ? -left / 2 * perPx : aspect > 1.25 ? -C * 0.35 : 0;
    const sh = (ins.top - ins.bottom) / 2 * perPx, uy = Math.cos(pitch) * sh, uz = -Math.sin(pitch) * sh;
    return { px: V.cx + side, py: Math.sin(pitch) * dist + uy, pz: V.cz + Math.cos(pitch) * dist + uz, lx: V.cx + side, ly: uy, lz: V.cz + C * 0.3 + uz, fov };
  }
  function camera(dt) {
    const f = boardFrame(), reduce = V.reduce;
    if (V.arrive) {
      const k = inOut(clamp01(V.arrive.t / (V.arrive.dur * 0.85)));
      const far = { px: V.cx + 260, py: 210, pz: V.cz + 340, lx: V.cx - 40, lz: V.cz - 120 };
      S.camLook({ px: far.px + (f.px - far.px) * k, py: far.py + (f.py - far.py) * k, pz: far.pz + (f.pz - far.pz) * k, lx: far.lx + (f.lx - far.lx) * k, ly: 0, lz: far.lz + (f.lz - far.lz) * k, fov: f.fov, snap: true, reduce: true }, dt);
      return;
    }
    if (V.home) {
      const Hm = V.home, k = inOut(clamp01(Hm.t / 1.6)), pv = Hm.pivot.position;
      const close = V.reduce ? 0 : 0.2 * inOut(clamp01(Hm.party / 0.8)) * (1 - k), back = 1 + k * 0.35 - close;
      S.camLook({ px: f.px + (f.px - V.cx) * (back - 1), py: f.py * back, pz: f.pz + (f.pz - V.cz) * (back - 1), lx: f.lx + (pv.x - f.lx) * (0.6 * k + close * 1.6), ly: f.ly + pv.y * 0.7 * k, lz: V.cz + (pv.z - V.cz) * (0.6 * k + close * 2.4), fov: f.fov, ease: 2.2, reduce }, dt);
      return;
    }
    const sway = reduce ? 0 : 1;
    S.camLook({ px: f.px + Math.sin(V.t * 0.21) * 2.5 * sway, py: f.py + Math.sin(V.t * 0.17) * 1.5 * sway, pz: f.pz, lx: f.lx, ly: f.ly, lz: f.lz, fov: f.fov, ease: 2.5, reduce }, dt);
  }
  MV.snapCamera = function () { const f = boardFrame(); S.camLook(Object.assign({ snap: true, reduce: true }, f), 0.016); };

  /* ---------- per frame ---------- */
  MV.update = function (dt) {
    if (!V || !V.root.parent) return;
    V.t += dt;
    const u = V.gridMat.uniforms; u.uTime.value = V.t;
    // (callbacks fired from these can close the board, so check V after each)
    if (V.arrive) stepArrival(dt);
    if (!V) return;
    if (V.seg) stepSeg(dt);
    if (!V) return;
    if (V.home) stepHome(dt);
    if (!V || !V.root.parent) return;
    const C = V.C, clk = V.t;
    if (!V.seg && !V.home) {   // glide to the rules state (after undo or reset)
      const k = Math.min(1, dt * 12);
      V.pieces.forEach(pc => { pc.x += (pc.tx - pc.x) * k; pc.y += (pc.ty - pc.y) * k; pc.mv = 0; });
      V.stones.forEach(q => { q.x += (q.tx - q.x) * k; q.y += (q.ty - q.y) * k; q.roll = 0; });
      if (!V.arrive) { V.tug.x += (V.tug.cx - V.tug.x) * k; V.tug.y += (V.tug.cy - V.tug.y) * k; }
    }
    // Pieces: settle, bob together with their group, recoil after a hit.
    V.pieces.forEach((pc, i) => {
      const lead = V.gid[i] === undefined ? i : V.gid[i];
      if (V.home) return;
      pc.recoil *= Math.exp(-dt * 6);
      const rec = pc.recoil * Math.sin(clk * 40) * C * 0.25;
      // Squash on a knock, a little stretch while sliding: about the middle of the whole welded group.
      pc.sq *= Math.exp(-dt * 7); if (pc.sq < 0.002) pc.sq = 0;
      const wob = V.reduce ? 0 : pc.sq * 0.15 * Math.cos((1 - pc.sq) * 9) - pc.mv * 0.035, hz = pc.sqd % 2 === 1, s1 = 1 - wob, s2 = 1 + wob * 0.55, mid = groupMid(i);
      pc.g.scale.set(hz ? s1 : s2, 1 + wob * 0.8, hz ? s2 : s1);
      const ox = (1 - pc.g.scale.x) * mid[0] * C, oz = (1 - pc.g.scale.z) * mid[1] * C;
      const w = cell(pc.x + DX[pc.rd] * rec / C, pc.y + DY[pc.rd] * rec / C);
      let y = Math.sin(clk * 1.4 + lead * 1.7) * 0.22;
      const q = pc.arr;
      if (q) {
        const k = clamp01((V.arrive.t - q.t0) / q.dur), e = out3(k);
        pc.g.position.set(w.x + q.dx * (1 - e), y + q.dy * (1 - e), w.z + q.dz * (1 - e));
        pc.g.quaternion.setFromAxisAngle(q.ax, q.spin * (1 - e));
        pc.g.visible = k > 0;
      } else { pc.g.position.set(w.x + ox, y, w.z + oz); pc.g.quaternion.set(0, 0, 0, 1); pc.g.visible = true; }
      // Glow: white for a weld, red for a misfit.
      pc.glow = Math.max(0, pc.glow - dt * 1.6); pc.red = Math.max(0, pc.red - dt * 1.4);
      const r = pc.red > 0 ? (Math.sin(clk * 30) > 0 ? pc.red : pc.red * 0.3) : 0;
      const hb = V.crew && V.crew.on && V.gid[i] === V.gid[V.crew.k] ? 0.06 + 0.03 * Math.sin(clk * 3) : 0;
      pc.cap.emissive.setRGB(pc.glowCol.r * pc.glow * 0.6 + r * 0.9 + hb * 0.5, pc.glowCol.g * pc.glow * 0.6 + r * 0.05 + hb, pc.glowCol.b * pc.glow * 0.6 + r * 0.02 + hb * 0.2);
    });
    // Life: colour spreading from each seam.
    V.pieces.forEach(pc => {
      const l = pc.cap.userData.life;
      if (pc.alive && pc.front < 9) { pc.frontT += dt; pc.front = V.reduce ? 9 : pc.frontT < 0 ? -1 : pc.frontT * 3.1; if (pc.frontT > 0 && pc.frontT < 1 && Math.random() < 0.35) { const cs = V.P.pieces[pc.k].cells, c0 = cs[Math.floor(Math.random() * cs.length)], q = cell(pc.x + c0[0] + Math.random() - 0.5, pc.y + c0[1] + Math.random() - 0.5); emit(q.x, TOP + 0.5, q.z, 0, 4, 0, 0.8, 1.1, 0xa8ffb0, 1); } }
      if (l) l.uFront.value = pc.front;
      if (pc.outline && pc.outline.visible) { pc.outline.material.opacity = 0.65 + 0.3 * Math.sin(clk * 2.4); pc.ghostCap.opacity = 0.16 + 0.06 * Math.sin(clk * 1.7); }
    });
    // Coastlines that line up glow green, brighter the closer they are.
    for (const [i, j] of V.P.pairs) {
      const a = V.pieces[i], b = V.pieces[j], dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y), lined = a.solid && b.solid && !V.arrive && !V.home && Math.min(dx, dy) < 0.12;
      const near = lined ? 1 - Math.min(0.75, (Math.max(dx, dy) - 1) * 0.16) : 0;
      for (const m of [a.rims[j], b.rims[i]]) if (m) { const u = m.material.uniforms.uNear; u.value += (near - u.value) * Math.min(1, dt * 9); }
    }
    stepDressing(dt, clk);
    // Seams and broken edges.
    V.pieces.forEach(pc => {
      for (const nb in pc.rims) {
        const m = pc.rims[nb], un = m.material.uniforms; un.uTime.value = clk;
        if (un.uMode.value > 0.5 && m.weldT !== undefined && m.weldT < 3) {
          m.weldT += dt; const t = Math.max(0, m.weldT - (m.delay || 0));
          un.uProg.value = clamp01(t / 0.45); un.uHeat.value = clamp01(1 - (t - 0.35) / 1.4);
          if (t > 0 && t < 0.45 && Math.random() < 0.7) {
            // Sparks at the zip's tip.
            const pos = m.geometry.attributes.position, n = pos.count / 2, q = Math.min(n - 1, Math.floor(un.uProg.value * n)) * 2, o = pc.g.position;
            sparks(o.x + pos.getX(q), TOP + 0.4, o.z + pos.getZ(q), 1, 0xffffff, 6);
          }
        } else if (V.home) { un.uHeat.value = 0.6 + 0.4 * Math.sin(clk * 6); }
      }
    });
    // Rock.
    V.rocks.forEach(r => {
      r.m.rotation.y += r.spin * dt; r.m.rotation.x += r.spin * 0.4 * dt;
      r.jolt *= Math.exp(-dt * 7);
      const p = cell(r.x, r.y), j = r.jolt * Math.sin(clk * 45) * 0.6;
      r.m.position.set(p.x + DX[r.jd] * j, 3.2 + Math.sin(clk + r.x) * 0.2, p.z + DY[r.jd] * j);
    });
    // The tug.
    const tg = V.tug;
    let tx = tg.x, ty = tg.y, ty3 = TUG_Y, th = tg.h, thrust = tg.thrust;
    if (V.arrive && tg.arr) {
      const k = clamp01((V.arrive.t - tg.arr.t0) / tg.arr.dur), e = out3(k);
      tx = tg.cx; ty = tg.cy + (1 - e) * 10; ty3 = TUG_Y + (1 - e) * 26; th = -Math.PI / 2; thrust = k < 0.75 ? 1 : 0.2;
      if (k <= 0) ty3 = -999;
      if (k > 0.75 && k < 1) tg.retro = 1;
    }
    if (V.home) {
      ty3 = TUG_Y + Math.sin(clk * 2) * 0.5; thrust = 0.15;
      if (V.home.lap && !V.reduce) { const r = Math.max(V.P.regionW, V.P.regionH) / 2 + 1, L = V.home, a = L.lap - Math.PI / 2, m = clamp01(L.party / 0.4) * (1 - clamp01(L.t / 0.5)), hx = (L.c.x - V.ox) / V.C, hy = (L.c.z - V.oz) / V.C; tx += (hx + Math.cos(a) * r - tx) * m; ty += (hy + Math.sin(a) * r - ty) * m; ty3 = TUG_Y + 6 * m; if (m > 0.3) th = a + Math.PI / 2; thrust = 0.3 + m * 0.7; }
    }
    tg.retro = Math.max(0, tg.retro - dt * 3); tg.bump = Math.max(0, tg.bump - dt * 3); tg.clampT = Math.max(0, (tg.clampT || 0) - dt);
    if (!V.seg) tg.thrust = Math.max(0, tg.thrust - dt * 4);
    const w = cell(tx, ty);
    S.ship({ x: w.x, z: w.z, h: th, thrust, retro: tg.retro, bump: tg.bump, clamp: tg.clampT > 0 ? 1 : 0, pull: !!(V.seg && V.seg.body === 'beam'), y: ty3, scale: TUG_SCALE, trail: false, marker: 0, visible: ty3 > -100 }, dt);
    // The mode ring.
    {
      const pull = V.kind === 'pull', brake = V.kind === 'brake', on = !V.arrive && !V.home && !V.seg, col = pull || brake ? AMBER : CYAN;
      V.modeRing.visible = on; V.modeRing.position.set(w.x, 0.4, w.z); V.modeRing.scale.setScalar(C * 0.5); V.modeRing.material.color.setHex(col); V.modeRing.material.opacity = 0.75;
      V.modeArrows.forEach((m, d) => { const k = V.reduce ? 0.5 : (clk * 0.9) % 1, r = (pull ? 0.76 - k * 0.14 : 0.6 + k * 0.14) * C; m.visible = on; m.position.set(w.x + DX[d] * r, 0.45, w.z + DY[d] * r); m.rotation.y = -(pull ? (d + 2) % 4 : d) * Math.PI / 2; });
    }
    // Landing markers and the hint arrow.
    V.markers.forEach((m, d) => {
      const show = m.on && !V.seg && !V.arrive && !V.home;
      m.m.visible = show;
      if (show) {
        const p = cell(m.x, m.y), hint = V.hintDir === d;
        m.m.position.set(p.x, 0.35, p.z);
        m.m.material.color.setHex(hint ? 0xffd166 : CYAN);
        m.m.material.opacity = (hint ? 0.75 : 0.28) + Math.sin(clk * 4 + d) * 0.08;
      }
    });
    const ha = V.hintArrow;
    ha.visible = V.hintDir >= 0 && !V.seg && !V.arrive && !V.home;
    if (ha.visible) {
      const d = V.hintDir, p = cell(tg.cx + DX[d] * 0.95, tg.cy + DY[d] * 0.95), bob = (Math.sin(clk * 6) * 0.5 + 0.5) * 2.2;
      ha.position.set(p.x + DX[d] * bob, TUG_Y + 2.5, p.z + DY[d] * bob); ha.rotation.y = -d * Math.PI / 2;
    }
    stepPreview(dt);
    if (V.crew) stepCrew(dt, clk);
    // Rings and flashes.
    V.rings = V.rings.filter(r => { r.t += dt; const k = clamp01(r.t / r.dur); r.m.scale.setScalar(r.r0 + (r.r1 - r.r0) * out3(k)); r.m.material.opacity = r.o * (1 - k) * (1 - k); if (k >= 1) { V.root.remove(r.m); r.m.material.dispose(); return false; } return true; });
    V.flashes = V.flashes.filter(f => { f.t += dt; const k = clamp01(f.t / f.dur); f.s.material.opacity = (1 - k); f.s.scale.setScalar(f.size * (0.6 + k * 0.8)); if (k >= 1) { V.root.remove(f.s); return false; } return true; });
    if (V.curtain) V.curtain.opacity = 0.16 + 0.05 * Math.sin(clk * 1.5);
    updateParticles(dt);
    camera(dt);
  };
  /* The middle of the welded group piece i belongs to, in cells from the group's origin. */
  function groupMid(i) {
    let x = 0, y = 0, n = 0; const g = V.gid[i];
    V.P.pieces.forEach((p, k) => { if (V.gid[k] === g) for (const c of p.cells) { x += c[0]; y += c[1]; n++; } });
    return [x / n, y / n];
  }
  /* Islands, vents, stones, the painted rows, chips and the scan. */
  function stepDressing(dt, clk) {
    const C = V.C, calm = V.reduce, show = V.arrive ? clamp01((V.arrive.t - 0.7) / 0.8) : 1;
    V.isles.forEach(o => { o.g.position.y = o.y + Math.sin(clk * 0.7 + o.i * 2) * 0.5 - (1 - show) * 30; if (o.g.userData.beam) o.g.userData.beam.rotation.y = clk * (calm ? 0.3 : 0.9); });
    if (V.plate) V.plate.material.opacity = 0.75 * show;
    V.vents.forEach(v => {
      v.hot = Math.max(0, v.hot - dt * 1.3); v.g.scale.setScalar(Math.max(0.001, show));
      v.glow.material.opacity = 0.6 + 0.2 * Math.sin(clk * 3) + v.hot; v.glow.scale.setScalar(C * (1.25 + v.hot * 0.8));
      v.arrows.forEach((m, k) => { const f = calm ? 0.5 + k * 0.3 : (clk * 0.7 + k * 0.5) % 1; m.position.set(DX[v.d] * C * (f * 0.7 - 0.25), 0.5, DY[v.d] * C * (f * 0.7 - 0.25)); m.material.opacity = Math.sin(f * Math.PI) * 0.95; });
      if (show >= 1 && Math.random() < (calm ? 0.2 : 0.75)) { const c = cell(v.x, v.y); emit(c.x + (Math.random() - 0.5) * 3, 0.8, c.z + (Math.random() - 0.5) * 3, DX[v.d] * 17, 5 + Math.random() * 5, DY[v.d] * 17, 1.2, 2.6, 0xc8e4f4, 1.5, 4); }
    });
    V.stones.forEach((q, i) => {
      q.recoil *= Math.exp(-dt * 7); const j = q.recoil * Math.sin(clk * 45) * 0.6, p = cell(q.x, q.y);
      q.g.position.set(p.x + DX[q.rd] * j, Math.sin(clk * 1.5 + i) * 0.2, p.z + DY[q.rd] * j); q.g.scale.setScalar(Math.max(0.001, show));
      if (q.roll && !calm) { q.m.rotation.z -= DX[q.rd] * dt * 11; q.m.rotation.x += DY[q.rd] * dt * 11; }
    });
    V.lanes.forEach(m => { m.material.uniforms.uTime.value = calm ? 0 : clk; m.material.uniforms.uShow.value = show * (V.home ? 0.3 : 1); });
    V.shock = Math.max(0, V.shock - dt * 1.5);
    const R = V.shiftRow;
    if (R) {
      const n = R.next, u = R.m.material.uniforms, live = !!n && !V.home, busy = V.seg && V.seg.body === 'shift';
      if (n && !busy && R.surge < 0) { R.row = n.row; u.uDir.value = n.dir === 1 ? 1 : -1; }
      if (busy) R.row = R.hitRow;
      R.m.visible = (live || busy) && R.row >= 0;
      if (R.row >= 0) R.m.position.z = V.oz + R.row * C;
      const want = !n ? 0 : n.left === 1 ? 1 : 0.25; R.level += (want - R.level) * Math.min(1, dt * 5);
      u.uLevel.value = R.level; u.uTime.value = calm ? 1 : clk; u.uSurge.value = R.surge; u.uShow.value = show;
      const right = n && n.dir === 1, ax = right ? V.w + 0.02 : -1.02, px = right ? -1.02 : V.w + 0.02, on = live && show >= 1 && !busy;
      R.arrow.visible = on; R.pips.forEach(p => { p.visible = false; });
      if (on) {
        const p = cell(ax, n.row), b = (n.left === 1 && !calm ? Math.sin(clk * 8) * 0.12 : 0) * C;
        R.arrow.position.set(p.x + (right ? 1 : -1) * b, 1, p.z); R.arrow.rotation.y = -n.dir * Math.PI / 2; R.arrow.scale.setScalar(C * (n.left === 1 ? 0.5 : 0.36)); R.arrow.material.opacity = n.left === 1 ? 1 : 0.55;
        // Lamps count up to the shift: the last one lit means "on your next move".
        for (let i = 0; i < n.every; i++) { const q = R.pips[i], c = cell(px, n.row), lit = i < n.every - n.left + 1; q.visible = true; q.position.set(c.x, 1, c.z + (i - (n.every - 1) / 2) * C * 0.36); q.material.opacity = lit ? 1 : 0.22; q.scale.setScalar(C * (lit ? 0.55 : 0.4)); }
        // Rumbling: whatever sits in the row trembles when it's about to go.
        if (n.left === 1 && !calm && !V.seg) V.pieces.forEach(pc => { if (V.P.pieces[pc.k].cells.some(c => Math.round(pc.y) + c[1] === n.row)) { if (n.kind === 'quake') { pc.g.position.x += Math.sin(clk * 50 + pc.k) * 0.13; if (Math.random() < 0.1) { const c = cell(pc.x + V.P.pieces[pc.k].cells[0][0], n.row); emit(c.x + (Math.random() - 0.5) * C, 0.6, c.z + (Math.random() - 0.5) * C, 0, 5, 0, 0.6, 1.3, 0xffb080, 2); } } else pc.g.position.y += Math.sin(clk * 3 + pc.k) * 0.35; } });
      }
    }
    stepChips(dt);
    if (V.scan) {
      const q = V.scan; q.t += dt; const k = clamp01(q.t / (q.dur + 0.25)), e = out3(clamp01(k * 1.6));
      q.bars.forEach((m, i) => { const d = m.userData; m.scale.set(i ? d.w : Math.max(0.01, d.w * e), 1, i ? Math.max(0.01, d.h * e) : d.h); m.position.x = i ? d.x : d.px + (d.x - d.px) * e; m.position.z = i ? d.pz + (d.z - d.pz) * e : d.z; });
      q.mat.opacity = 0.42 * (1 - k * k); if (k >= 1) { q.bars.forEach(m => V.root.remove(m)); q.mat.dispose(); V.scan = null; }
    }
  }
  /* Point at the scan (the hint's next move is SCAN): the ghosts it would find flash. */
  MV.scanHint = function () { if (V) V.pieces.forEach(pc => { if (!pc.solid) flash(cell(pc.x + V.P.pieces[pc.k].cells[0][0], 0).x, TOP + 2, cell(0, pc.y + V.P.pieces[pc.k].cells[0][1]).z, V.C * 2.5, GHOST, 1.2); }); };
  /* Where the tug is now, in cells (for clicks). */
  MV.tugCell = () => (V ? [V.tug.cx, V.tug.cy] : null);
  /* A small picture of the finished region with the piece outlines, for the HUD. */
  MV.blueprint = function (def, P, px) {
    const c = document.createElement('canvas'), ppc = px || 34;
    c.width = P.regionW * ppc; c.height = P.regionH * ppc;
    const g = c.getContext('2d');
    const map = SG.EarthMap && SG.EarthMap.paintRegion(def.map, P.regionW, P.regionH, ppc);
    P.pieces.forEach(pc => {
      g.save(); g.beginPath(); pc.cells.forEach(([x, y]) => g.rect(x * ppc, y * ppc, ppc, ppc)); g.clip();
      if (map) g.drawImage(map, 0, 0); else { g.fillStyle = '#3a5'; g.fillRect(0, 0, c.width, c.height); }
      g.restore();
    });
    g.strokeStyle = 'rgba(255,150,60,0.95)'; g.lineWidth = 2;
    const own = {}; P.pieces.forEach((pc, i) => pc.cells.forEach(([x, y]) => { own[x + ',' + y] = i; }));
    P.pieces.forEach((pc, i) => pc.cells.forEach(([x, y]) => {
      [[1, 0], [0, 1]].forEach(([dx, dy]) => { const o = own[(x + dx) + ',' + (y + dy)]; if (o !== undefined && o !== i) { g.beginPath(); if (dx) { g.moveTo((x + 1) * ppc, y * ppc); g.lineTo((x + 1) * ppc, (y + 1) * ppc); } else { g.moveTo(x * ppc, (y + 1) * ppc); g.lineTo((x + 1) * ppc, (y + 1) * ppc); } g.stroke(); } });
    }));
    return c;
  };
  SG.MendView = MV;
})();
