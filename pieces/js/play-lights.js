/* PIECES OF HOME — City Lights: drawing, input and sound. Rules in globerules.js, data in puz-globe.js,
 * the globe itself in globe.js. Loaded before main.js, which calls this once with X. */
(function () {
  'use strict';
  const SG = window.SG; SG.Play = SG.Play || {};
  SG.Play.lights = function (X) {
  const { $, G, S, A, clamp, toast, showTipBox, winPuzzle, endBriefing, isTouch } = X, L = SG.GlobeRules.L;
  /* Each city plays the next note of a tune, so a finished line is a finished melody. */
  const TUNES = [[62, 66, 69, 71, 69, 73, 74], [62, 69, 66, 71, 69, 74, 73, 69, 71, 76, 73, 74], [62, 66, 69, 74, 73, 69, 71, 74, 78, 76, 74, 71, 76, 73, 74]], BASS = [38, 43, 45, 38];
  const note = i => { const q = TUNES[Math.min(st.z.stage, TUNES.length - 1)]; A.play('note', q[Math.min(i, q.length - 1)]); if (i % 4 === 0) A.play('bass', BASS[(i / 4 | 0) % 4]); };
  const PI = Math.PI, calm = () => !!X.settings.reduce, out = p => 1 - Math.pow(1 - clamp(p, 0, 1), 3), io = p => { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); };
  let st = null, hooked = false;

  /* A cable: dark glass until the line runs along it, then gold with light racing through. */
  const CABLE = { v: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }',
    f: `uniform float uT, uP, uRev, uOne, uPick, uDead, uLen; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float x = mix(vUv.x, 1.0 - vUv.x, uRev), on = step(x, uP) * step(0.0001, uP), rim = 0.45 + 0.55 * abs(dot(vN, vV));
        float ar = smoothstep(0.55, 0.95, fract(vUv.x * uLen - uT * 1.1)) * uOne;
        vec3 off = mix(vec3(0.24, 0.48, 0.74), vec3(0.80, 0.97, 1.0), max(ar, uPick * (0.6 + 0.4 * sin(uT * 7.0)))) * (0.75 + ar + uPick) * rim; off += vec3(0.42, 0.86, 1.0) * pow(0.5 + 0.5 * sin(vUv.x * uLen * 2.0 - uT * 1.7 * (uOne > 0.5 ? 1.0 : sign(sin(uLen * 9.0)))), 22.0) * 0.9 * (1.0 - uOne);
        float beat = pow(0.5 + 0.5 * sin(vUv.x * uLen * 3.0 * (uRev > 0.5 ? 1.0 : -1.0) * -1.0 - uT * 6.0), 6.0), head = exp(-abs(x - uP) * 26.0) * step(uP, 0.999);
        vec3 gold = mix(vec3(1.0, 0.56, 0.14), vec3(1.0, 0.93, 0.72), beat * 0.8 + head) * (0.95 + beat * 0.6 + head * 2.0);
        gl_FragColor = vec4(mix(off, gold, on), 1.0); }` };

  function startLights(def) {
    close(); if (!hooked) { hooked = true; S.onFrame(frame); listen(); }
    const z = G.pz, g = SG.Globe.make(X, def.at);
    Object.assign(z, { stage: 0, moves: 0, unit: 'cables', par: def.stages.reduce((a, s) => a + s.wires.length, 0) + def.extra, fin: null, sel: 0, line: L.start() });
    st = { z, g, T: g.T, t: 0, lit: [], wires: [], nodes: {}, bursts: [], old: [] };
    g.U.uNight.value = 0; g.U.uClouds.value = 0.75;
    document.body.classList.add('boarding', 'globing'); $('#board-bar').classList.remove('hidden'); $('#b-undo').classList.remove('hidden');
    A.startMusic('calm'); build(0);
  }
  function build(i) {
    const z = st.z, s = z.def.stages[i], g = st.g, T = st.T;
    st.old = st.old.concat(st.wires.map(w => w.m)); Object.assign(z, { stage: i, s, line: L.start(), sel: 0, pause: 0, from: z.moves });
    st.wires = []; st.nodes = {}; $('#labels').innerHTML = '';
    s.wires.forEach((w, k) => {
      const a = g.dir(s.cities[w[0]][0], s.cities[w[0]][1]), b = g.dir(s.cities[w[1]][0], s.cities[w[1]][1]), ang = a.angleTo(b), pts = [];
      for (let q = 0; q <= 32; q++) { const f = q / 32, p = a.clone().multiplyScalar(Math.sin((1 - f) * ang)).addScaledVector(b, Math.sin(f * ang)).normalize(); pts.push(p.multiplyScalar(SG.Globe.R * (1.006 + Math.sin(f * PI) * Math.min(0.09, ang * 0.11)))); }
      const geo = g.keep(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, 0.42, 8)), mat = g.keep(new T.ShaderMaterial({ uniforms: { uT: g.U.uT, uP: { value: 0 }, uRev: { value: 0 }, uOne: { value: w[2] ? 1 : 0 }, uPick: { value: 0 }, uDead: { value: 0 }, uLen: { value: Math.max(3, Math.round(ang * 14)) } }, vertexShader: CABLE.v, fragmentShader: CABLE.f }));
      const m = new T.Mesh(geo, mat); g.root.add(m); st.wires.push({ m, u: mat.uniforms, w, pts, p: 0, on: false });
    });
    for (const id in s.cities) {
      const c = s.cities[id], d = g.dir(c[0], c[1]), n = { id, d, on: 0, lit: false, name: c[2] };
      n.dot = g.sprite(0xbfe4ff, 7); n.dot.position.copy(g.pos(d, 1.012)); n.halo = g.sprite(0xffb45a, 26); n.halo.position.copy(g.pos(d, 1.02)); n.halo.material.opacity = 0;
      n.ring = new T.Mesh(g.keep(new T.RingGeometry(1.9, 2.3, 40)), g.keep(new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false, side: T.DoubleSide }))); n.ring.position.copy(g.pos(d, 1.008)); n.ring.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), d); g.root.add(n.ring);
      const el = document.createElement('span'); el.className = 'city'; el.textContent = c[2]; $('#labels').appendChild(el); n.el = el; st.nodes[id] = n;
    }
    // Open wide, then swoop down to the first continent; between continents, sweep round the globe.
    const v = s.view, L0 = v.lon + 118; g.sunAt(L0, 12); st.sun = L0;
    if (!i) { g.look({ lon: v.lon - (calm() ? 0 : 75), lat: calm() ? v.lat : 8, dist: calm() ? v.dist : 520, snap: true, ease: 1 }); st.swoop = calm() ? 0 : 0.01; }
    else { X.banner(s.title, `${i + 1} of ${z.def.stages.length}`, 1.8); toast(s.say); A.play('whoosh'); }
    g.look({ lon: v.lon, lat: v.lat, dist: v.dist, ease: i ? 1.5 : 1.25 }); stats();
  }
  function close() { if (!st) return; const s = st; st = null; s.g.close(); document.body.classList.remove('boarding', 'globing', 'core-on'); $('#labels').innerHTML = ''; X.canvasEl.style.cursor = ''; }
  function stats() {
    const z = st.z, n = z.def.stages.length, left = z.s.wires.length - z.line.used.length;
    $('#obj-stats').innerHTML = `<span class="bd-chips">${z.def.stages.map((_, i) => `<i class="${i < z.stage ? 'on' : i === z.stage ? 'now' : ''}"></i>`).join('')}</span><span class="bd-stage">${z.s.title} · ${left ? left + (left === 1 ? ' cable' : ' cables') + ' still dark' : 'all lit'}</span>`;
  }

  /* ================= PLAY ================= */
  const busy = () => !st || st.z.done || st.z.fin || st.z.pause > 0 || G.paused;
  const cities = () => Object.keys(st.z.s.cities);
  function lightCity(id, big) {
    const n = st.nodes[id]; if (n.lit) { n.pop = 1; return; } n.lit = true; n.pop = 1;
    const slot = st.lit.length; if (slot < 24) { st.lit.push({ d: n.d, r: 0, to: big ? 0.3 : 0.22 }); }
  }
  function begin(id) { const z = st.z; endBriefing(); z.line = { path: [id], used: [] }; lightCity(id); note(0); z.sel = 0; st.told = false; stats(); }
  /* Take the line to a neighbouring city, if there's a cable that allows it. */
  function go(id, wire) {
    const z = st.z, at = L.at(z.line), ms = L.moves(z.s, z.line).filter(m => m.to === id && (wire === undefined || m.wire === wire)); if (!ms.length) return false;
    const m = ms[0], w = st.wires[m.wire]; z.line = L.draw(z.line, m); z.moves++; z.sel = 0;
    w.u.uRev.value = w.w[0] === at ? 0 : 1; w.on = true; w.p = 0; const nth = z.line.used.length; setTimeout(() => { if (st && st.z === z && st.nodes[id]) { lightCity(id); burst(id, 14); note(nth); } }, calm() ? 0 : 230);
    stats(); if (L.won(z.s, z.line)) solved(); else if (!L.moves(z.s, z.line).length) { z.stucks = (z.stucks || 0) + 1; A.play('blocked'); const n = z.s.wires.length - z.line.used.length; toast(`No cables left here, and ${n} still dark. Press <b>Z</b> or drag back to undo.`); $('#b-undo').classList.add('pulse'); }
    return true;
  }
  function undo() {
    if (busy() || !st.z.line.path.length) return; const z = st.z, q = z.line; $('#b-undo').classList.remove('pulse');
    if (!q.used.length) { z.line = L.start(); A.play('ui'); stats(); return; }
    st.wires[q.used[q.used.length - 1]].on = false; z.line = { path: q.path.slice(0, -1), used: q.used.slice(0, -1) }; z.sel = 0; A.play('ui'); stats();
  }
  function reset() { if (busy()) return; const z = st.z; st.wires.forEach(w => { w.on = false; }); z.line = L.start(); z.sel = 0; z.moves = z.from; $('#b-undo').classList.remove('pulse'); A.play('ui'); stats(); }
  function hint() {
    if (busy()) return; const z = st.z, H = z.def.hints; z.hintIdx++; A.play('ui');
    if (z.hintIdx <= H.length) { showTipBox(`Hint ${z.hintIdx} of ${H.length}`, H[z.hintIdx - 1], 14000); return; }
    const h = L.hint(z.s, z.line), nm = id => z.s.cities[id][2];
    if (h.start) { showTipBox('Next step', `${h.restart ? 'Press R to clear the line, then start' : 'Start'} at ${nm(h.start)}.`, 12000); st.nodes[h.start].pop = 1.6; st.show = { id: h.start, t: 5 }; }
    else if (h.back) showTipBox('Next step', `This line can’t be finished from here. Take back ${h.back} cable${h.back > 1 ? 's' : ''} (Z).`, 12000);
    else { showTipBox('Next step', `Draw the line to ${nm(h.to)}.`, 12000); st.show = { wire: h.wire, id: h.to, t: 5 }; }
  }
  function burst(id, n) {
    if (calm() || !st) return; const T = st.T, d = st.nodes[id] ? st.nodes[id].d : id, a = new T.Vector3(0, 1, 0).cross(d).normalize(), b = d.clone().cross(a);
    for (let i = 0; i < n; i++) { const s = st.g.sprite(i % 3 ? 0xffc36b : 0xffffff, 2 + Math.random() * 2.4), q = Math.random() * PI * 2, v = 7 + Math.random() * 15; s.position.copy(st.g.pos(d, 1.02)); st.bursts.push({ s, v: a.clone().multiplyScalar(Math.cos(q) * v).addScaledVector(b, Math.sin(q) * v).addScaledVector(d, 6 + Math.random() * 14), d, t: 0, life: 0.7 + Math.random() * 0.6 }); }
  }
  function solved() {
    const z = st.z; $('#b-undo').classList.remove('pulse'); st.tune = { t: -0.55, i: 0, path: z.line.path.slice() }; st.wave = 0.001; st.lit.forEach(l => { l.to = Math.max(l.to, 0.42); });
    if (!calm()) setTimeout(() => { if (st && st.z === z) { S.shake(1); cities().forEach(c => burst(c, 10)); } }, 350);
    if (z.stage + 1 < z.def.stages.length) z.pause = calm() ? 1.6 : 3; else { z.fin = { t: 0, dur: calm() ? 4 : 8.6 }; }
  }
  function finale() {
    document.body.classList.add('core-on'); $('#board-bar').classList.add('hidden'); $('#labels').innerHTML = ''; X.hideTip(); X.banner('The Loom remembers', 'Every city, right where it was', 4);
    st.g.look({ lon: st.g.cam.lon - 58, lat: 24, dist: 390, ease: calm() ? 9 : 0.55, full: true }); A.play('lift'); setTimeout(() => A.play('finishGood'), 1500);
  }
  const skipFinale = () => { const f = st && st.z.fin; if (!f) return false; if (f.t > 1.4) f.t = f.dur; return true; };

  function frame(dt) {
    if (!st) return; const z = st.z; if (G.pz !== z || G.ret || G.showEarth || G.cut || G.scene !== 'puzzle') { close(); return; }
    if (G.paused) dt = 0; const t = st.t += dt, g = st.g, U = g.U, k = 1 - Math.exp(-dt * 8), at = L.at(z.line), can = busy() ? [] : at ? L.moves(z.s, z.line) : [];
    st.lit.forEach((l, i) => { l.r += (l.to - l.r) * (1 - Math.exp(-dt * 1.5)); U.uLit.value[i].set(l.d.x, l.d.y, l.d.z, l.r); });
    if (z.fin) { U.uAll.value = io((z.fin.t - 1) / 3.2); st.sun = undefined; const c = g.cam; g.sunAt(c.lon + 128 - 62 * io((z.fin.t - 2.4) / 4.4), 14); }
    const pick = z.kb && can.length ? can[z.sel % can.length].wire : st.over !== undefined && can.some(m => m.wire === st.over) ? st.over : -1;
    if (st.show && (st.show.t -= dt) <= 0) st.show = null;
    st.wires.forEach((w, i) => { w.p += ((w.on ? 1 : 0) - w.p) * (w.on ? 1 - Math.exp(-dt * (calm() ? 30 : 7)) : 1 - Math.exp(-dt * 14)); if (w.on && w.p > 0.995) w.p = 1; if (!w.on && w.p < 0.01) w.p = 0; w.u.uP.value = w.p; w.u.uPick.value += ((i === pick || st.show && st.show.wire === i ? 1 : 0) - w.u.uPick.value) * k; });
    cities().forEach((id, i) => {
      const n = st.nodes[id]; if (!n) return; const next = can.some(m => m.to === id), here = id === at, hot = here || !at && (z.kb ? z.sel % cities().length === i : st.near === id) || st.show && st.show.id === id;
      n.on += ((n.lit ? 1 : 0) - n.on) * k; n.pop = Math.max(0, (n.pop || 0) - dt * 1.6);
      n.halo.material.opacity = n.on * (0.4 + 0.1 * Math.sin(t * 3 + i)) + (n.pop || 0) * 0.5; n.halo.scale.setScalar(20 + (n.pop || 0) * 26); n.dot.scale.setScalar(5.5 + (hot ? 2.6 + Math.sin(t * 6) * 1.2 : 0) + (n.pop || 0) * 4);
      const q = hot ? 1.45 + 0.18 * Math.sin(t * 6) : next || !at && !busy() ? 1.1 + 0.14 * Math.sin(t * 3 + i) : 0.8; n.ring.scale.setScalar(n.ring.scale.x + (q - n.ring.scale.x) * k); n.ring.material.color.setHex(here ? 0xffd166 : 0xffffff); n.ring.material.opacity = here || hot ? 1 : next || !at ? 0.75 : 0.22;
      const p = g.screen(n.d, 1.02); n.el.style.transform = `translate(${Math.round(p.x + 21)}px, ${Math.round(p.y - 9)}px)`; n.el.style.opacity = !p.front || z.fin ? 0 : here || next ? 1 : 0.62;
    });
    st.bursts = st.bursts.filter(b => { b.t += dt; b.s.position.addScaledVector(b.v, dt); b.v.multiplyScalar(Math.exp(-dt * 1.8)).addScaledVector(b.d, -dt * 16); b.s.material.opacity = 1 - b.t / b.life; if (b.t < b.life) return true; g.root.remove(b.s); return false; });
    // The whole tune again, quickly, running along the line you drew.
    if (st.tune && dt) { const q = st.tune; q.t += dt; while (q.i < q.path.length && q.t >= q.i * 0.13) { note(q.i); if (st.nodes[q.path[q.i]]) { st.nodes[q.path[q.i]].pop = 1.5; burst(q.path[q.i], 6); } q.i++; } if (q.i >= q.path.length) { st.tune = null; A.play('saved'); } }
    if (z.fin && !z.fin.out && z.fin.t > (st.tune ? 9 : 2.2)) { z.fin.out = true; finale(); }
    if (z.pause > 0 && dt) { z.pause -= dt; if (z.pause <= 0) { z.pause = 0; build(z.stage + 1); } }
    if (z.fin && dt && !z.done) { z.fin.t += dt; if (z.fin.t >= z.fin.dur) winPuzzle(); }
  }
  function stepLights(dt) { X.readPadBoard(); if (st) st.g.step(dt); }

  /* ================= INPUT ================= */
  const nearest = e => { let b = null, bd = isTouch() ? 46 : 34; for (const id of cities()) { const p = st.g.screen(st.nodes[id].d, 1.01); if (!p.front) continue; const d = Math.hypot(p.x - e.clientX, p.y - e.clientY); if (d < bd) { bd = d; b = id; } } return b; };
  let drag = false, last = null;
  function listen() { window.addEventListener('pointerup', () => { drag = false; last = null; }); }
  function touch(id, click) {
    const z = st.z, at = L.at(z.line), path = z.line.path;
    if (!at) { begin(id); return; } if (id === at) return;
    if (path.length > 1 && path[path.length - 2] === id && (!click || !L.moves(z.s, z.line).some(m => m.to === id))) { undo(); return; }
    if (go(id)) return;
    if (!z.line.used.length) { begin(id); return; }   // changed their mind about where to start
    if (click) { A.play('blocked'); const w = z.s.wires.findIndex((q, i) => q[2] && q[0] === id && q[1] === at && !z.line.used.includes(i)); toast(w >= 0 ? 'That cable only runs the other way.' : z.s.wires.some(q => q.includes(id) && q.includes(at)) ? 'That cable is already lit. Each one works once.' : `No cable from ${z.s.cities[at][2]} to ${z.s.cities[id][2]}.`); }
  }
  X.on.lights = {
    dir(d) {
      if (busy()) { skipFinale(); return true; } const z = st.z; z.kb = true; endBriefing(); if (d === 2) { undo(); return true; } if (d === 0) return X.on.lights.action();
      const n = L.at(z.line) ? L.moves(z.s, z.line).length : cities().length; if (n) { z.sel = (z.sel + (d === 1 ? 1 : n - 1)) % n; A.play('hover'); } return true;
    },
    action() { if (busy()) { skipFinale(); return true; } const z = st.z; z.kb = true; if (!L.at(z.line)) begin(cities()[z.sel % cities().length]); else { const m = L.moves(z.s, z.line); if (m.length) { const q = m[z.sel % m.length]; go(q.to, q.wire); } } return true; },
    undo() { undo(); return true; }, reset() { reset(); return true; }, hint() { hint(); return true; },
    pointer(e) { if (skipFinale()) return true; if (busy()) return true; st.z.kb = false; const id = nearest(e); drag = true; last = id; if (id) touch(id, true); return true; },
    move(e) {
      if (!st) return true; if (busy()) { st.near = null; return true; } const id = nearest(e); st.near = id; const at = L.at(st.z.line); st.over = undefined;
      if (id && at) { const m = L.moves(st.z.s, st.z.line).find(q => q.to === id); if (m) st.over = m.wire; }
      X.canvasEl.style.cursor = id ? 'pointer' : ''; if (drag && id && id !== last) { last = id; touch(id, false); } else if (drag && !id) last = null; return true;
    },
  };
  /* For tests: draw the next cable on a winning line. */
  X.lightsSolve = () => { if (busy()) return null; const z = st.z, h = L.hint(z.s, z.line); if (h.start) begin(h.start); else if (h.back) undo(); else go(h.to, h.wire); return h; };
  X.lightsState = () => st && { stage: st.z.stage, path: st.z.line.path, fin: st.z.fin, screen: Object.keys(st.nodes).reduce((o, id) => { const p = st.g.screen(st.nodes[id].d, 1.01); o[id] = [Math.round(p.x), Math.round(p.y), p.front]; return o; }, {}) };
  return { startLights, stepLights };
  };
})();
