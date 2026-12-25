/* PIECES OF HOME — the finale: drawing, input and sound for The Dynamo.
 * Rules in dynamo.js, data in puz-core.js. Loaded before main.js, which calls this once with X.
 *
 * Seen from above Earth's north pole, with the planet cut open: a solid inner core, and rings of
 * iron turning round it. Slot 0 is the top of the screen; slots count clockwise. */
(function () {
  'use strict';
  const SG = window.SG; SG.Play = SG.Play || {};
  SG.Play.dynamo = function (X) {
  const { $, G, S, A, D = SG.Dynamo, clamp, toast, showTipBox, winPuzzle, boardInsets, endBriefing, isTouch } = X;
  const PI = Math.PI, TAU = PI * 2, STEP = TAU / 8;
  const calm = () => !!X.settings.reduce;
  const io = p => p * p * (3 - 2 * p), out = p => 1 - Math.pow(1 - p, 3);
  const RC = 15, R0 = 21, W = 13.5, GAP = 2.6, TOP = 3.2;               // core, first ring, ring width, gap, ring top
  const inner = i => R0 + i * (W + GAP), outer = i => inner(i) + W;
  const at = (slot, r, y) => new T.Vector3(Math.sin(slot * STEP) * r, y || 0, -Math.cos(slot * STEP) * r);
  const LIVE = [0xffc45a, 0x5ee6ff];                                     // one colour per current
  const NAMES = ['inner', 'second', 'third', 'outer'];
  let K = null, T = null, st = null, hooked = false;

  const lin = c => new T.Color(c).convertSRGBToLinear();
  const glowMat = (c, o) => new T.MeshBasicMaterial({ color: lin(c), transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false });
  const add = (geo, mat, x, y, z, parent) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); (parent || st.stage).add(m); return m; };
  function spr(c, size, x, y, z, o, parent) { const s = K.glowSprite(c, size); s.position.set(x, y, z); s.material.opacity = o; (parent || st.stage).add(s); return s; }

  /* Molten iron: slow, bright cells. Used for the core and the glow under the rings. */
  const LAVA = `uniform float uT, uK, uR; varying vec3 vP; varying vec3 vN; varying vec3 vV;
    float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
    float fb(vec3 p){ return n(p)*0.55 + n(p*2.1+3.0)*0.28 + n(p*4.3+7.0)*0.17; }`;
  const LAVA_VS = 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
  const coreMat = () => new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0.35 }, uR: { value: RC } }, vertexShader: LAVA_VS,
    fragmentShader: LAVA + 'void main(){ float a = fb(vP * 0.22 + vec3(0.0, uT * 0.12, 0.0)), b = fb(vP * 0.4 - vec3(uT * 0.09)); float c = smoothstep(0.34, 0.72, a * 0.6 + b * 0.4 + uK * 0.12); vec3 col = mix(vec3(0.5, 0.05, 0.005), mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.86, 0.5), c), c); float rim = pow(1.0 - max(dot(vN, vV), 0.0), 2.0); gl_FragColor = vec4(col * (0.5 + uK * 1.1) + vec3(1.0, 0.45, 0.12) * rim * (0.35 + uK), 1.0); }' });
  const seaMat = r => new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0.3 }, uR: { value: r } }, vertexShader: LAVA_VS, transparent: true, depthWrite: false,
    fragmentShader: LAVA + 'void main(){ float d = length(vP.xz) / uR, sw = uT * 0.05; float a = atan(vP.z, vP.x) + sw / (0.3 + d); vec3 q = vec3(cos(a) * d, sin(a) * d, 0.3) * 6.0; float f = fb(q + vec3(0.0, 0.0, uT * 0.05)), v = smoothstep(0.5, 0.68, fb(q * 1.8 + 5.0)); vec3 col = vec3(0.42, 0.075, 0.012) * f + vec3(1.0, 0.32, 0.05) * v * f * 0.8; float al = smoothstep(1.0, 0.72, d); gl_FragColor = vec4(col * (0.55 + uK * 0.9), al); }' });

  /* Heat showing through cracks in the iron. It brightens as the current gets further out. */
  const crackMat = seed => new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 }, uR: { value: seed } }, vertexShader: LAVA_VS, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
    fragmentShader: LAVA + 'void main(){ vec3 p = vec3(vP.x, uR * 9.0, vP.z) * 0.085; p += 0.35 * vec3(n(p * 3.0), 0.0, n(p * 3.0 + 7.0)); float a = abs(n(p * 2.2) - 0.5), b = abs(n(p * 5.0 + 4.0) - 0.5); float c = (1.0 - smoothstep(0.0, 0.05, a)) + 0.45 * (1.0 - smoothstep(0.0, 0.05, b)), g = 1.0 - smoothstep(0.0, 0.26, a); float flow = 0.55 + 0.45 * n(p * 2.0 + vec3(0.0, uT * 0.5, 0.0)); vec3 col = vec3(1.0, 0.27, 0.04) * (c * 0.8 + g * 0.22) + vec3(1.0, 0.75, 0.35) * c * c * 0.35 * uK; gl_FragColor = vec4(col * flow * (0.34 + 0.95 * uK), 1.0); }' });

  const ready = f => a => { K = K || S.kit(); T = K.T; return f(a); };
  SG.DynamoMats = { crack: ready(crackMat), core: ready(coreMat) };   // the film before this puzzle uses the same rings and core (films.js)

  /* A channel's path across its ring, in ring space: in, round, out. */
  function channel(i, w) {
    const ri = inner(i), ro = outer(i), rm = (ri + ro) / 2, sw = D.sweep(w), pts = [], y = TOP + 0.15, n = Math.max(2, Math.abs(sw) * 7);
    if (!sw) for (let k = 0; k <= 6; k++) pts.push(at(w[0], ri + W * k / 6, y));
    else {
      for (const k of [0, 0.35, 0.7]) pts.push(at(w[0], ri + (rm - ri) * k, y));
      const e = Math.sign(sw) * 0.1; for (let k = 0; k <= n; k++) pts.push(at(w[0] + e + (sw - e * 2) * k / n, rm, y));
      for (const k of [0.3, 0.65, 1]) pts.push(at(w[1], rm + (ro - rm) * k, y));
    }
    return new T.CatmullRomCurve3(pts, false, 'centripetal');
  }
  function annulus(ri, ro, h) {
    const s = new T.Shape(); s.absarc(0, 0, ro, 0, TAU, false); const o = new T.Path(); o.absarc(0, 0, ri, 0, TAU, true); s.holes.push(o);
    return new T.ExtrudeGeometry(s, { depth: h - 0.8, bevelEnabled: true, bevelSize: 0.4, bevelThickness: 0.4, bevelSegments: 2, curveSegments: 72 }).rotateX(-PI / 2);
  }

  /* ================= STAGES ================= */
  function startDynamo(def) {
    close(); K = K || S.kit(); T = K.T; if (!hooked) { hooked = true; S.onFrame(frame); listen(); }
    const z = G.pz;
    Object.assign(z, { base: def, stage: 0, moves: 0, par: def.stages.reduce((a, s) => a + D.left(s, D.start(s)), 0) + (def.extra || 0), unit: 'turns', cur: 0, hist: [], fin: null });
    st = { z, g: new T.Group(), stage: null, t: 0, size: 0 }; st.g.position.set(def.at.x, 0, def.at.z); K.scene.add(st.g);
    K.boardLight.intensity = 0.55;
    document.body.classList.add('boarding'); $('#board-bar').classList.remove('hidden'); $('#b-undo').classList.remove('hidden');
    buttons(true); A.stopMusic(); A.startMusic('calm');
    build(0);
  }
  function build(i) {
    const z = st.z, s = z.base.stages[i], n = s.rings.length, R = outer(n - 1);
    if (st.stage) { st.g.remove(st.stage); dispose(st.stage); }
    st.stage = new T.Group(); st.g.add(st.stage);
    Object.assign(z, { stage: i, s, rot: D.start(s), hist: [], from: z.moves, table: D.table(s), cur: Math.min(z.cur, n - 1), pause: 0 });
    st.R = R; st.live = 0; st.grow = calm() ? 1 : 0;
    st.sea = add(new T.CircleGeometry(R + 34, 64).rotateX(-PI / 2), seaMat(R + 34), 0, -5, 0); st.core = add(new T.SphereGeometry(RC, 48, 32), coreMat());
    st.halo = spr(0xff7a2a, 90, 0, 4, 0, 0.5); st.halo.renderOrder = -1;
    // Where current leaves the core.
    const gold = new T.MeshStandardMaterial({ color: 0xd8a24a, metalness: 0.9, roughness: 0.3, emissive: 0x3a1c04 });
    st.ports = s.ports.map((p, k) => { const g = new T.Group(); g.rotation.y = -p * STEP; st.stage.add(g); const c = add(new T.CylinderGeometry(1.5, 2.6, R0 - RC + 3, 16).rotateX(-PI / 2), gold, 0, TOP - 0.6, -(R0 + RC - 3) / 2, g); c.castShadow = false; return spr(LIVE[k], 13, 0, TOP + 1.4, -R0 + 0.8, 1, g); });
    // The rings and their channels.
    const irons = [0x080504, 0x050404, 0x090604, 0x040506], groove = new T.MeshStandardMaterial({ color: 0x120d0a, roughness: 0.9, metalness: 0.2 });
    st.rings = s.rings.map((wires, k) => {
      const g = new T.Group(); st.stage.add(g);
      const iron = new T.MeshStandardMaterial({ color: irons[k % 4], metalness: 0.15, roughness: 0.92, envMap: K.env(), envMapIntensity: 0.08, emissive: 0x000000 }), crack = crackMat(k + 1);
      add(annulus(inner(k) + 0.2, outer(k) - 0.2, TOP), iron, 0, 0, 0, g); add(new T.RingGeometry(inner(k) + 0.7, outer(k) - 0.7, 96, 1).rotateX(-PI / 2), crack, 0, TOP + 0.03, 0, g).renderOrder = 1;
      const edge = add(new T.TorusGeometry(outer(k) - 0.5, 0.32, 8, 96).rotateX(PI / 2), glowMat(0xffffff, 0), 0, TOP + 0.1, 0, g), edge2 = add(new T.TorusGeometry(inner(k) + 0.5, 0.32, 8, 96).rotateX(PI / 2), glowMat(0xffffff, 0), 0, TOP + 0.1, 0, g);
      // A small notch at every slot, so each turn has something to click into.
      for (let q = 0; q < 8; q++) { const p = at(q + 0.5, outer(k) - 1.6, TOP + 0.05); const m = add(new T.CylinderGeometry(0.5, 0.5, 0.3, 10), groove, p.x, p.y, p.z, g); m.rotation.y = q; }
      const ch = wires.map(w => {
        const curve = channel(k, w), len = Math.max(12, Math.abs(D.sweep(w)) * 18);
        const bed = add(new T.TubeGeometry(curve, len, 1.75, 8), groove, 0, (TOP + 0.15) * 0.8, 0, g), tube = add(new T.TubeGeometry(curve, len, 0.95, 10), new T.MeshBasicMaterial({ color: lin(0x8a4a22), toneMapped: false }), 0, 0.35, 0, g);
        bed.scale.y = 0.2;   // a shallow trough, with the copper lying in it
        const ends = [w[0], w[1]].map((q, e) => { const p = at(q, e ? outer(k) - 0.4 : inner(k) + 0.4, TOP + 0.5); return add(new T.SphereGeometry(1.5, 14, 10), tube.material, p.x, p.y, p.z, g); });
        const beads = [0, 1, 2].map(() => { const b = spr(0xffffff, 7, 0, 0, 0, 0, g); b.visible = false; return b; });
        return { curve, tube, bed, ends, beads, on: 0, want: -1, off: lin(0x8a4a22) };
      });
      return { g, iron, crack, edge, edge2, ch, ang: -z.rot[k] * STEP, from: 0, to: -z.rot[k] * STEP, p: 1, hint: 0 };
    });
    // Little cogs between rings that drag each other: they show why the next one moves.
    st.cogs = []; if (s.drag) for (let k = 0; k + 1 < n; k++) for (let q = 0; q < 4; q++) {
      const p = at(q * 2 + 1.5, outer(k) + GAP / 2, TOP - 0.2), g = new T.Group(); g.position.copy(p); st.stage.add(g);
      add(new T.CylinderGeometry(1.7, 1.7, 1.1, 16), gold, 0, 0.3, 0, g); for (let c = 0; c < 8; c++) { const m = add(new T.BoxGeometry(0.7, 1, 0.9), gold, Math.cos(c * STEP) * 1.9, 0.3, Math.sin(c * STEP) * 1.9, g); m.rotation.y = -c * STEP; }
      st.cogs.push({ g, k });
    }
    // The lamps outside.
    const post = new T.MeshStandardMaterial({ color: 0x8a94a3, metalness: 0.6, roughness: 0.4 });
    st.lamps = s.lamps.map(l => {
      const g = new T.Group(); g.rotation.y = -l * STEP; st.stage.add(g);
      add(new T.CylinderGeometry(0.9, 0.9, 6, 10).rotateX(PI / 2), post, 0, TOP - 0.4, -(R + 3.4), g); add(new T.CylinderGeometry(4.2, 5, 2.6, 24), post, 0, 1.4, -(R + 10), g);
      const bulb = add(new T.SphereGeometry(3.3, 24, 16), new T.MeshBasicMaterial({ color: lin(0x3a4656), toneMapped: false }), 0, 4.6, -(R + 10), g);
      const ring = add(new T.RingGeometry(6.2, 7, 48).rotateX(-PI / 2), glowMat(0xffffff, 0.6), 0, 0.4, -(R + 10), g);
      return { g, bulb, ring, glow: spr(0xffe2a0, 46, 0, 6, -(R + 10), 0, g), on: 0 };
    });
    // Where a current is stuck.
    st.stuck = s.ports.map((p, k) => spr(LIVE[k], 10, 0, TOP + 1.2, 0, 0));
    st.sel = [1, -1].map(dir => { const g = new T.Group(); st.stage.add(g); const sh = new T.Shape(); sh.moveTo(2.6, 0); sh.lineTo(-1.6, 2.4); sh.lineTo(-0.6, 0); sh.lineTo(-1.6, -2.4); sh.lineTo(2.6, 0); const m = add(new T.ShapeGeometry(sh).rotateX(-PI / 2), glowMat(0xffffff, 0.9), 0, TOP + 1.6, 0, g); m.material.depthTest = false; m.renderOrder = 6; return { g, m, dir }; });
    // The dark mantle around it all, cut open.
    add(new T.RingGeometry(R + 18, R + 19, 96).rotateX(-PI / 2), glowMat(0xff8a3a, 0.35), 0, -3, 0);
    st.flow = null; read();
    if (i) { X.banner(s.title, `Stage ${i + 1} of ${z.base.stages.length}`, 1.8); toast(s.say); A.play('whoosh'); S.shake(1.2); }
    stats();
  }
  function dispose(g) { const seen = new Set(); g.traverse(o => { if (o.geometry && !o.isSprite && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); } for (const m of [].concat(o.material || [])) if (!seen.has(m)) { seen.add(m); m.dispose(); } }); }
  function close() {
    if (!st) return; const s = st; st = null;
    K.scene.remove(s.g); dispose(s.g); K.boardLight.intensity = 0; document.body.classList.remove('boarding', 'core-on'); buttons(false); X.canvasEl.style.cursor = '';
  }

  /* ================= PLAY ================= */
  const moving = k => st.rings[k].p < 1;
  /* Recalculate the current. While a ring turns, nothing gets past it. */
  function read() {
    const z = st.z, f = D.flow(z.s, z.rot); let cut = z.s.rings.length; st.rings.forEach((r, i) => { if (r.p < 1) cut = Math.min(cut, i); });
    const lit = new Map(), end = [];
    f.forEach((q, port) => { q.path.forEach(p => { if (p.ring < cut) lit.set(p.ring + ':' + p.wire, port); }); const upto = Math.min(cut, q.path.length), slot = upto ? q.path[upto - 1].to : q.port; end.push({ slot, r: upto < z.s.rings.length ? inner(upto) - GAP / 2 : st.R + 1.5, done: upto === z.s.rings.length && z.s.lamps.includes(slot), n: upto }); });
    const lamps = z.s.lamps.map(l => { const k = cut < z.s.rings.length ? -1 : f.findIndex(q => q.out === l); return k; });
    const was = st.flow; st.flow = { lit, end, lamps };
    st.rings.forEach((r, i) => r.ch.forEach((c, w) => { c.want = lit.has(i + ':' + w) ? lit.get(i + ':' + w) : -1; }));
    if (was && cut === z.s.rings.length) {
      const deep = end.reduce((a, e) => a + e.n, 0); if (deep > (st.deep || 0)) A.play('gate', Math.min(1, deep / 8)); st.deep = deep;
      lamps.forEach((l, i) => { if (l >= 0 && !st.lamps[i].lit) { st.lamps[i].lit = true; A.play('spark', i + 1); } else if (l < 0) st.lamps[i].lit = false; });
      if (lamps.every(l => l >= 0) && !z.pause && !z.fin) solved();
    }
  }
  function stats() {
    const z = st.z, n = z.base.stages.length;
    $('#obj-stats').innerHTML = `<span class="bd-chips">${z.base.stages.map((_, i) => `<i class="${i < z.stage ? 'on' : i === z.stage ? 'now' : ''}"></i>`).join('')}</span><span class="bd-stage">Stage ${z.stage + 1} of ${n} · ${z.s.lamps.length === 1 ? 'one lamp' : 'two lamps'}</span><span class="bd-row">Turns <b>${z.moves}</b></span>`;
  }
  const busy = () => !st || st.z.done || st.z.fin || st.z.pause > 0 || G.paused;
  function pick(k, quiet) { const z = st.z; k = clamp(k, 0, z.s.rings.length - 1); if (k !== z.cur && !quiet) A.play('hover'); z.cur = k; }
  function turn(k, dir) {
    if (busy()) return false; const z = st.z; endBriefing();
    if (st.rings.some(r => r.p < 0.55)) return false;   // let the last turn mostly finish first
    pick(k, true); z.hist.push(z.rot.slice()); z.rot = D.turn(z.s, z.rot, k, dir); z.moves++;
    spin(k, dir); if (z.s.drag && k + 1 < z.rot.length) spin(k + 1, -dir);
    st.rings.forEach(r => { r.hint = 0; }); A.play('clunk'); A.play('knock', k); S.shake(0.5); read(); stats(); return true;
  }
  function spin(k, dir) { const r = st.rings[k]; r.from = r.ang; r.to -= dir * STEP; r.p = 0; }
  function undo() { if (busy() || !st.z.hist.length) return; const z = st.z, was = z.rot; z.rot = z.hist.pop(); z.moves = Math.max(z.from, z.moves - 1); settle(was); A.play('ui'); }
  function reset() { if (busy()) return; const z = st.z, was = z.rot; z.rot = D.start(z.s); z.hist = []; z.moves = z.from; settle(was); A.play('ui'); }
  /* Ease every ring to z.rot by the short way round. */
  function settle(was) { st.z.rot.forEach((v, k) => { let d = D.mod(v - was[k]); if (d > 4) d -= 8; if (d) spin(k, d); }); read(); stats(); }
  function hint() {
    if (busy()) return; const z = st.z, H = z.base.hints; z.hintIdx++;
    if (z.hintIdx <= H.length) { showTipBox(`Hint ${z.hintIdx} of ${H.length}`, H[z.hintIdx - 1], 14000); A.play('ui'); return; }
    const h = D.hint(z.s, z.rot, z.table); if (!h) return;
    const nm = h.ring === z.s.rings.length - 1 ? 'outer' : NAMES[h.ring]; pick(h.ring, true); st.rings.forEach(r => { r.hint = 0; }); st.rings[h.ring].hint = 1; st.rings[h.ring].hdir = h.dir;
    showTipBox('Next turn', `Turn the ${nm} ring ${h.dir > 0 ? 'clockwise (→)' : 'anticlockwise (←)'}. ${h.left === 1 ? 'That finishes this stage.' : `${h.left} turns to go from here.`}`, 12000); A.play('ui');
  }
  function solved() {
    const z = st.z; A.play('saved'); S.shake(calm() ? 0 : 3); st.burst = 0;
    if (z.stage + 1 < z.base.stages.length) z.pause = calm() ? 1 : 1.9;
    else finale();
  }

  /* The magnetic field wakes up: loops of light grow out of the core and close over the poles. */
  function finale() {
    const z = st.z, g = new T.Group(); st.g.add(g); st.loops = [];
    for (let shell = 0; shell < 3; shell++) for (let i = 0; i < 12; i++) {
      const L = [70, 112, 165][shell], a = (i + shell * 0.5 + 0.21) / 12 * TAU, pts = [];
      for (let k = 0; k <= 40; k++) { const th = 0.16 + (PI - 0.32) * k / 40, r = L * Math.sin(th) * Math.sin(th); pts.push(new T.Vector3(Math.cos(a) * r * Math.sin(th), r * Math.cos(th) * 1.15 + 6, Math.sin(a) * r * Math.sin(th))); }
      const geo = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, 0.55 + shell * 0.15, 6), m = new T.Mesh(geo, glowMat([0x7dffb2, 0x5ee6ff, 0xb98cff][shell], 0.75)); geo.setDrawRange(0, 0); m.frustumCulled = false; g.add(m); st.loops.push({ m, n: geo.index.count, d: shell * 0.55 + (i % 3) * 0.08 });
    }
    z.fin = { t: 0, dur: calm() ? 2.6 : 5.6 }; document.body.classList.add('core-on'); $('#board-bar').classList.add('hidden'); X.hideTip(); X.banner('The core is turning', 'Earth has its magnetic field back', 3.4);
    A.play('lift'); setTimeout(() => { if (G.pz === z) A.play('finishGood'); }, 900); G.flash = calm() ? 0.15 : 0.4;
  }
  const skipFinale = () => { const f = st && st.z.fin; if (!f) return false; if (f.t > 0.8) f.t = f.dur; return true; };

  function frame(dt, clock) {
    if (!st) return; const z = st.z;
    if (G.pz !== z || G.ret || G.showEarth || G.cut || G.scene !== 'puzzle') { close(); return; }
    if (G.paused) dt = 0;
    const t = st.t += dt, k = 1 - Math.exp(-dt * 9), n = z.s.rings.length; let was = false;
    // Rings turn with a little overshoot, like something heavy catching on a tooth.
    st.rings.forEach((r, i) => {
      if (r.p < 1) { r.p = Math.min(1, r.p + dt / (calm() ? 0.16 : 0.34)); const e = r.p, q = calm() ? e : 1 + 2.2 * Math.pow(e - 1, 3) + 1.2 * Math.pow(e - 1, 2); r.ang = r.from + (r.to - r.from) * q; if (r.p >= 1) { r.ang = r.to; was = true; } }
      r.g.rotation.y = r.ang + (z.fin ? -(i % 2 ? -1 : 1) * Math.pow(z.fin.t, 2) * 0.22 : 0);
      const on = z.cur === i && !z.fin && !z.pause && (st.mouse || z.kb || r.hint), h = r.hint ? 0.6 + 0.4 * Math.sin(t * 6) : 0;
      for (const e of [r.edge, r.edge2]) { e.material.opacity += ((on ? 0.75 : 0) + h - e.material.opacity) * k; e.material.color.copy(r.hint ? lin(0xffd166) : lin(0xffffff)); }
      r.iron.emissive.setScalar(on ? 0.035 : 0); r.crack.uniforms.uT.value = t; r.crack.uniforms.uK.value += ((r.ch.some(c => c.want >= 0) ? 0.75 : 0.12) * (z.fin ? 1.5 : 1) + (on ? 0.12 : 0) - r.crack.uniforms.uK.value) * Math.min(1, dt * 3);
      r.ch.forEach(c => {
        c.on += ((c.want >= 0 ? 1 : 0) - c.on) * k; const col = lin(LIVE[Math.max(0, c.want >= 0 ? c.want : c.last || 0)]); if (c.want >= 0) c.last = c.want;
        c.tube.material.color.copy(c.off).lerp(col, c.on).multiplyScalar(1 + c.on * 0.5);
        c.beads.forEach((b, j) => { b.visible = c.on > 0.3; if (!b.visible) return; b.position.copy(c.curve.getPoint((t * (calm() ? 0.4 : 0.85) + j / 3) % 1)); b.position.y += 0.9; b.material.opacity = 0.9 * c.on; });
      });
    });
    st.cogs.forEach(c => { c.g.rotation.y = (st.rings[c.k + 1].ang - st.rings[c.k].ang) * 2.4; });
    if (was) read(); if (!st || !st.flow) return;
    const f = st.flow, litN = f.lamps.filter(l => l >= 0).length, power = z.fin ? 1 : litN / z.s.lamps.length * 0.6 + f.lit.size / (n * z.s.ports.length) * 0.3;
    st.live += (power - st.live) * Math.min(1, dt * 2.5);
    st.core.material.uniforms.uT.value = st.sea.material.uniforms.uT.value = calm() ? t * 0.3 : t; st.core.material.uniforms.uK.value = 0.25 + st.live * 0.9; st.sea.material.uniforms.uK.value = 0.2 + st.live;
    st.halo.material.opacity = 0.35 + 0.35 * st.live + 0.05 * Math.sin(t * 2); st.core.rotation.y = t * 0.1;
    st.lamps.forEach((l, i) => {
      l.on += ((f.lamps[i] >= 0 ? 1 : 0) - l.on) * k; l.bulb.material.color.copy(lin(0x3a4656)).lerp(lin(0xfff0c8), l.on); l.glow.material.opacity = l.on * 0.95; l.glow.scale.setScalar(46 + 6 * Math.sin(t * 5 + i));
      l.ring.material.color.copy(l.on > 0.5 ? lin(0x7dffb2) : lin(0xffffff)); l.ring.material.opacity = l.on > 0.5 ? 0.9 : 0.35 + 0.35 * Math.sin(t * 3);
    });
    st.stuck.forEach((s, i) => { const e = f.end[i], p = at(e.slot, e.r, TOP + 1.4); s.position.copy(p); s.material.opacity = e.done || z.fin ? 0 : 0.75 + 0.25 * Math.sin(t * 9 + i); s.scale.setScalar(12 + 5 * Math.sin(t * 9 + i)); });
    // Two arrows on the chosen ring say which way each key turns it.
    const r = st.rings[z.cur], sh = !z.fin && !z.pause && (z.kb || st.mouse || r.hint) && !(G.brief && !z.kb);
    st.sel.forEach(q => { const rm = outer(z.cur) - 2.2, a = (st.aim === undefined ? 0 : st.aim) + q.dir * (5.2 / rm) + q.dir * 0.03 * Math.sin(t * 4), on = r.hint ? r.hdir === q.dir : true; q.g.visible = sh && on; q.m.position.set(Math.sin(a) * rm, TOP + 1.8, -Math.cos(a) * rm); q.m.rotation.y = -a + (q.dir > 0 ? 0 : PI); q.m.material.color.copy(lin(r.hint ? 0xffd166 : 0xffffff)); });
    if (z.pause > 0 && dt) { z.pause -= dt; if (z.pause <= 0) { z.pause = 0; build(z.stage + 1); return; } }
    if (z.fin && dt && !z.done) {
      const q = z.fin; q.t += dt; st.loops.forEach((l, i) => { const p = out(clamp((q.t - 0.5 - l.d) / 1.7, 0, 1)); l.m.geometry.setDrawRange(0, Math.floor(l.n * p / 3) * 3); l.m.material.opacity = 0.5 + 0.25 * Math.sin(t * 2.4 + i); }); st.halo.scale.setScalar(90 + 120 * io(clamp(q.t / 2.5, 0, 1)));
      if (q.t >= q.dur) winPuzzle();
    }
  }
  /* Called every frame by main.js while the puzzle is open. */
  function stepDynamo(dt) {
    X.readPadBoard(); if (!st) return; const z = st.z, d = z.base.at, want = (st.R + 19) * 2 / S.CELL;
    if (z.fin) { const k = io(clamp(z.fin.t / 3.6, 0, 1)), tall = Math.max(1, 1.25 * innerHeight / innerWidth); S.camLook({ px: d.x, py: (190 + 30 * k) * tall - 70 * k, pz: d.z + (120 + 210 * k) * tall, lx: d.x, ly: 6, lz: d.z, fov: 50, ease: calm() ? 6 : 1.6, reduce: calm() }, dt); return; }
    st.size += (want - st.size) * (st.size ? Math.min(1, dt * 2.5) : 1);
    // A long lens from far away, so the rings stay round even though they sit to one side of the panel.
    const ins = boardInsets(), H = innerHeight, WW = innerWidth, l = ins.left || 0, top = ins.top || 0, bot = ins.bottom || 0, fov = 22, tan = Math.tan(fov * PI / 360), need = st.size * S.CELL;
    const px = Math.min((WW - l) * 0.96, (H - top - bot) * 1.06), dist = need / (2 * tan) * H / Math.max(120, px), per = 2 * dist * tan / H, ox = l / 2 * per, oz = (bot - top) / 2 * per / 0.9;
    S.camLook({ px: d.x - ox, py: dist * 0.9, pz: d.z + oz + dist * 0.436, lx: d.x - ox, ly: 0, lz: d.z + oz, fov, ease: 4, reduce: calm() }, dt);
  }

  /* ================= INPUT ================= */
  const local = e => { const p = S.pick(e.clientX, e.clientY); if (!p || !st) return null; const x = p.x - st.g.position.x, z = p.z - st.g.position.z, r = Math.hypot(x, z); let k = -1; for (let i = 0; i < st.z.s.rings.length; i++) if (r >= inner(i) - GAP / 2 && r < outer(i) + GAP / 2) k = i; return { k, a: Math.atan2(x, -z) }; };
  let drag = null;
  function listen() {
    window.addEventListener('pointerup', () => { const d = drag; drag = null; if (!d || !st || d.turned) return; if (Math.abs(d.sum) < 0.12) turn(d.k, d.right ? -1 : 1); });
    X.canvasEl.addEventListener('contextmenu', e => { if (G.pz && G.pz.type === 'dynamo') e.preventDefault(); });
  }
  X.on.dynamo = {
    dir(d) { if (busy()) { skipFinale(); return true; } const z = st.z; z.kb = true; st.aim = undefined; if (d === 0) pick(z.cur + 1); else if (d === 2) pick(z.cur - 1); else turn(z.cur, d === 1 ? 1 : -1); return true; },
    action() { if (busy()) { skipFinale(); return true; } st.z.kb = true; turn(st.z.cur, 1); return true; },
    undo() { undo(); return true; }, reset() { reset(); return true; }, hint() { hint(); return true; },
    pointer(e) { if (skipFinale()) return true; const p = local(e); if (p && p.k >= 0 && !busy()) { pick(p.k); st.mouse = true; st.aim = p.a; drag = { k: p.k, a: p.a, sum: 0, turned: 0, right: e.button === 2 || e.shiftKey }; } return true; },
    move(e) {
      const p = local(e); if (!p) return true;
      if (drag) { let d = p.a - drag.a; d = Math.atan2(Math.sin(d), Math.cos(d)); drag.a = p.a; drag.sum += d; const w = Math.round(drag.sum / STEP * 0.95); if (w !== drag.turned && turn(drag.k, Math.sign(w - drag.turned))) drag.turned += Math.sign(w - drag.turned); return true; }
      st.mouse = p.k >= 0 && e.pointerType !== 'touch'; if (p.k >= 0 && !busy()) { pick(p.k); st.aim = p.a; } X.canvasEl.style.cursor = p.k >= 0 && !busy() ? 'grab' : ''; return true;
    },
  };
  /* Two buttons in the bar for touch and mouse: turn the chosen ring either way. */
  function buttons(on) {
    const bar = $('#board-bar'); let a = $('#b-ccw'), b = $('#b-cw');
    if (!a && on) { const mk = (id, txt, title, dir) => { const e = document.createElement('button'); e.className = 'btn'; e.id = id; e.textContent = txt; e.title = title; e.onclick = () => { if (st) { st.z.kb = true; turn(st.z.cur, dir); } }; bar.insertBefore(e, bar.firstChild); return e; }; b = mk('b-cw', 'Turn right', 'Turn the ring clockwise (→)', 1); a = mk('b-ccw', 'Turn left', 'Turn the ring anticlockwise (←)', -1); }
    if (a) { a.classList.toggle('hidden', !on); b.classList.toggle('hidden', !on); }
  }
  /* For tests: play the shortest route. */
  X.dynamoSolve = () => { if (!st || st.z.pause || st.z.fin) return null; const h = D.hint(st.z.s, st.z.rot, st.z.table); return h && turn(h.ring, h.dir) ? h : null; };
  return { startDynamo, stepDynamo };
  };
})();
