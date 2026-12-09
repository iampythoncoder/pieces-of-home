/* LONG HAUL — game flow, flight control, UI and the main loop. */
(function () {
  'use strict';
  const LH = window.LH;
  const P = LH.Physics, C = LH.Content, A = LH.Audio, L = LH.Loading, S = LH.Scene;
  const $ = s => document.querySelector(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r2 = v => Math.round(v * 100) / 100;
  const deg = a => ((a * 180 / Math.PI) % 360 + 360) % 360;
  const THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  const MAX_PUSH = 14;
  const MAX_STAT = 3;

  /* ---------- save data and settings (storage may be unavailable) ---------- */
  const store = {
    get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const freshSave = () => ({ stats: { nav: 1, eng: 1, comms: 1 }, xp: 0, level: 1, points: 0, mission: 0, done: [false, false, false], best: {}, totals: { flights: 0, crashes: 0, stars: 0, hints: 0, asks: 0, askChances: 0 }, started: false });
  let save = Object.assign(freshSave(), store.get('longhaul.save') || {});
  const prefersReduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const settings = Object.assign({ sfx: 0.8, music: 0.55, reduce: prefersReduce, large: false, muted: false }, store.get('longhaul.settings') || {});
  const persist = () => store.set('longhaul.save', save);
  const persistSettings = () => store.set('longhaul.settings', settings);
  function applySettings() {
    document.documentElement.classList.toggle('reduce', !!settings.reduce);
    document.documentElement.classList.toggle('large', !!settings.large);
    A.setSfx(settings.sfx); A.setMusic(settings.music); A.setMuted(settings.muted);
    $('#btn-sound').classList.toggle('off', !!settings.muted);
  }

  /* ---------- state ---------- */
  const G = {
    scene: 'loading', t: 0, last: 0, toff: 0, loaded: false, skip: false,
    mi: 0, li: 0, mission: null, leg: null, legDef: null, sys: null,
    phase: 'idle', worldT: 0, aim: { angle: 0, power: 0 },
    fuel: 0, fuelMax: 0, fuelUsed: 0, hull: 100, fixes: 0, fixesMax: 0, horizon: 7, hazardMul: 1,
    pred: null, predDirty: true, hintAim: null, flight: null, fixState: null, trail: [], podsGot: {},
    flags: {}, pendingFuel: 0, attempts: 0, ff: false, wasOnTarget: false, legDone: false,
    dlg: false, modal: false, tipsShown: new Set(), labels: {}, close: {}, lastAlarm: 0, aims: 0,
    title: null, endT: 0, insets: { top: 0, bottom: 0 },
  };
  const canAct = () => G.scene === 'play' && !G.dlg && !G.modal && $('#mission-card').classList.contains('hidden');
  const name = id => (G.sys && G.sys.bodies[id] ? G.sys.bodies[id].name : id);

  /* ---------- toasts and tips ---------- */
  function toast(msg, cls, html) {
    const box = $('#toasts'), t = document.createElement('div');
    t.className = 'toast ' + (cls || '');
    if (html) t.innerHTML = msg; else t.textContent = msg;
    box.appendChild(t);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, cls === 'xp' ? 2300 : 4200);
  }
  let tipTimer = null;
  function showTip(key) {
    if (G.tipsShown.has(key) || !C.tips[key]) return;
    G.tipsShown.add(key);
    const el = $('#tip');
    el.innerHTML = `<b>Tip</b>${esc(C.tips[key])}<button aria-label="Close tip">×</button>`;
    el.classList.remove('hidden');
    el.querySelector('button').onclick = () => el.classList.add('hidden');
    clearTimeout(tipTimer); tipTimer = setTimeout(() => el.classList.add('hidden'), 12000);
  }
  const hideTip = () => $('#tip').classList.add('hidden');

  /* ==========================================================
   * LOADING
   * ========================================================== */
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src));
      document.head.appendChild(s);
    });
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));

  async function boot() {
    L.init($('#loader'));
    applySettings();
    requestAnimationFrame(frame);
    const t0 = performance.now();
    try {
      L.status = 'Loading the 3D engine'; L.progress = 0.05;
      const fonts = (document.fonts && document.fonts.load)
        ? Promise.race([Promise.all([document.fonts.load('700 16px "Chakra Petch"'), document.fonts.load('500 14px "IBM Plex Sans"'), document.fonts.load('500 12px "IBM Plex Mono"')]), wait(2500)]).catch(() => {})
        : Promise.resolve();
      if (!window.THREE) await loadScript(THREE_URL);
      L.progress = 0.35;
      await fonts; L.progress = 0.42;
      L.status = 'Mixing the clouds of Kessa'; await wait(40);
      S.makeCanvases(); L.progress = 0.7;
      L.status = 'Charting moons and stations'; await wait(40);
      S.init($('#scene'));
      setupTitleScene();
      S.frame({ t: 0, dt: 0.016 }); S.warmup(); L.progress = 0.86;
      L.status = 'Verifying flight plans'; await wait(40);
      verifyRefs(); L.progress = 1;
      L.status = 'Route plotted';
      const minT = G.skip ? 1200 : 4300, el = performance.now() - t0;
      if (el < minT) await wait(minT - el);
      G.loaded = true; L.finish();
    } catch (e) {
      console.error(e);
      $('#skip-hint').classList.add('hidden');
      const box = $('#load-error');
      box.innerHTML = `<h2>The 3D engine didn't load</h2><p>Long Haul uses three.js, loaded from cdnjs.cloudflare.com. Check your internet connection. Some school networks block that site, so a phone hotspot or home network may work.</p><p>Then reload the page.</p><div style="margin-top:12px"><button class="btn go" onclick="location.reload()">Reload</button></div>`;
      box.classList.remove('hidden');
    }
  }

  /* Replay every stored hint route so a bad edit is caught at load. */
  function verifyRefs() {
    for (const m of C.missions) for (const leg of m.legs) {
      const r = P.simulate(leg.system, { target: leg.target, hazards: leg.hazards, pods: leg.pods }, P.burn(P.dockedState(leg.system, leg.from, leg.ref.wait), leg.ref.angle, leg.ref.power), { maxT: 30, recordEvery: 1000 });
      if (r.end !== 'dock') console.warn('Flight plan check failed for leg', leg.id, r.end);
    }
  }

  function toTitlePre() {
    G.scene = 'title';
    $('#loader').classList.add('hidden');
    $('#skip-hint').classList.add('hidden');
    $('#title-screen').classList.remove('hidden');
    $('#title-screen').classList.add('pre');
    $('#press-start').classList.remove('hidden');
    S.setCamera({ dist: 26, pitch: 0.35, snap: true });
  }

  function begin() {
    if (!$('#press-start') || $('#press-start').classList.contains('hidden')) return;
    A.init(); applySettings();
    A.play('launch'); setTimeout(() => A.play('dock'), 500);
    A.startMusic('title');
    $('#press-start').classList.add('hidden');
    $('#title-screen').classList.remove('pre');
    buildTitleMenu();
    const f = $('#title-menu button'); if (f) f.focus({ preventScroll: true });
  }

  /* ==========================================================
   * TITLE (attract mode)
   * ========================================================== */
  function setupTitleScene() {
    const leg = C.missions[1].legs[0];
    S.setLeg(Object.assign({}, leg), {});
    const st = P.burn(P.dockedState(leg.system, leg.from, leg.ref.wait), leg.ref.angle, leg.ref.power);
    const res = P.simulate(leg.system, { target: '__none' }, st, { maxT: 40, recordEvery: 1 });
    G.title = { leg, points: res.points, i: 0, acc: 0, trail: [] };
    G.sys = leg.system;
  }

  function stepTitle(dt) {
    const T = G.title;
    if (!T) return;
    T.acc += dt;
    while (T.acc >= P.DT) { T.acc -= P.DT; T.i++; if (T.i % 2 === 0) T.trail.push(T.points[T.i]); }
    if (T.i >= T.points.length - 1) { T.i = 0; T.trail = []; }
    const p = T.points[T.i], q = T.points[Math.max(0, T.i - 1)];
    S.setShip(p.x, p.z, Math.atan2(p.z - q.z, p.x - q.x), {});
    if (T.i < 30) S.shipThrust(1);
    S.setTrail(T.trail.slice(-400));
    S.setAim(0, 0, 0, 0, false);
    const yaw = 0.4 + G.t * 0.025;
    const wide = window.innerWidth > 900;
    const k = wide ? 16 : 0;
    S.setCamera({ focus: { x: -Math.cos(yaw) * k, z: Math.sin(yaw) * k }, dist: wide ? 78 : 96, yaw, pitch: 0.5 });
    G.worldT = p.t;
  }

  function buildTitleMenu() {
    const items = [];
    const finished = save.done[2];
    if (save.started && !finished) items.push(['continue', 'Continue', `Mission ${save.mission + 1}`, true]);
    items.push(['new', 'New game', finished ? 'Fly the crisis again' : 'Start your first shift', !save.started || finished]);
    items.push(['missions', 'Missions', 'Jump to any mission']);
    items.push(['howto', 'How to play', 'Aiming, gravity and skills']);
    items.push(['options', 'Options', 'Sound, motion, text size']);
    items.push(['about', 'Behind the game', 'The real science and credits']);
    $('#title-menu').innerHTML = items.map(([id, l, sub, pri]) => `<button data-act="${id}" class="${pri ? 'primary' : ''}">${esc(l)} <small>${esc(sub)}</small></button>`).join('');
  }
  function titleAction(act) {
    A.play('ui');
    if (act === 'continue') enterGame(save.mission);
    else if (act === 'new') { save = freshSave(); persist(); G.flags = {}; enterGame(0); }
    else if (act === 'missions') missionsModal();
    else if (act === 'howto') howToModal();
    else if (act === 'options') optionsModal();
    else if (act === 'about') aboutModal();
  }
  function enterGame(i) {
    closeModal();
    $('#title-screen').classList.add('hidden'); $('#ending').classList.add('hidden');
    $('#loader').classList.add('hidden'); $('#press-start').classList.add('hidden'); $('#skip-hint').classList.add('hidden');
    G.scene = 'play'; G.title = null;
    if (i === 0) G.flags = {};
    startMission(i);
  }

  /* ==========================================================
   * MISSIONS AND LEGS
   * ========================================================== */
  function ensureLevelFor(i) {
    const min = i + 1;
    if (save.level < min) { save.points += min - save.level; save.level = min; save.xp = Math.max(save.xp, C.levels[min - 1]); persist(); }
  }
  const canSpend = () => Object.values(save.stats).some(v => v < MAX_STAT);

  function startMission(i) {
    G.mi = i; G.mission = C.missions[i];
    save.mission = i; save.started = true; ensureLevelFor(i); persist();
    $('#result').classList.add('hidden');
    $('#hud').classList.remove('hidden');
    setupLeg(0);
    G.phase = 'idle';
    renderAll();
    if (A.ready) A.startMusic('calm');
    const go = () => missionCard(G.mission, () => runDialogue(G.mission.intro, () => startLeg(0)));
    if (save.points > 0 && canSpend()) levelUpFlow(go, true); else go();
  }

  function setupLeg(j) {
    G.li = j; G.leg = G.mission.legs[j]; G.sys = G.leg.system;
    G.legDef = { target: G.leg.target, hazards: G.leg.hazards || [], pods: G.leg.pods || [] };
    S.setLeg(Object.assign({}, G.leg), { corridor: !!G.flags.corridorKnown });
    G.worldT = 0;
    const s = P.dockedState(G.sys, G.leg.from, 0);
    const tp = P.posAt(G.sys, G.leg.target, 0);
    G.aim = { angle: Math.atan2(tp.z - s.z, tp.x - s.x), power: 0 };
    planCamera(true);
  }

  function startLeg(j) {
    setupLeg(j);
    const st = save.stats;
    G.horizon = C.navHorizon[st.nav - 1];
    G.hazardMul = C.hazardMul[st.eng - 1];
    G.fuelMax = r2(G.leg.fuel * C.fuelMul[st.eng - 1] + G.pendingFuel);
    G.pendingFuel = 0;
    G.fixesMax = G.leg.fixes + (st.comms >= 3 ? 1 : 0);
    G.attempts = 0; G.legDone = false;
    resetFlight();
    G.leg.tips.slice(0, 1).forEach(k => setTimeout(() => showTip(k), 500));
    if (G.leg.window && G.flags.windowKnown) setTimeout(() => toast('Lin marked the launch window on your Wait slider.', 'good'), 900);
    if (G.legDef.hazards.some(h => h.corridor) && G.flags.corridorKnown) setTimeout(() => toast("Desta's safe lane is shown in green.", 'good'), 900);
    if (G.horizon < 9 && G.leg.waitMax) setTimeout(() => showTip('nav'), 14000);
  }

  function resetFlight() {
    G.fuel = G.fuelMax; G.fuelUsed = 0; G.hull = 100; G.fixes = G.fixesMax;
    G.podsGot = {}; S.resetPods(); G.flight = null; G.fixState = null; G.trail = []; S.clearTrail();
    G.worldT = 0; G.phase = 'plan'; G.hintAim = null; S.clearHint(); G.ff = false; G.wasOnTarget = false; G.close = {};
    $('#result').classList.add('hidden');
    G.predDirty = true;
    planCamera(false);
    renderAll();
  }

  function planCamera(snap) {
    if (!G.sys) return;
    const s = G.phase === 'fix' && G.fixState ? G.fixState : P.dockedState(G.sys, G.leg.from, G.worldT);
    const tp = P.posAt(G.sys, G.leg.target, G.worldT);
    const sep = Math.hypot(tp.x - s.x, tp.z - s.z);
    const fx = (s.x + tp.x) / 2, fz = (s.z + tp.z) / 2;
    const portrait = window.innerHeight > window.innerWidth;
    // Zoom so both ends of the route fit in the space between the HUD panels.
    const H = window.innerHeight, free = Math.max(200, H - G.insets.top - G.insets.bottom);
    const room = clamp((0.8 * H) / free, 0.9, 2.0);
    const dist = clamp(sep * 1.35 + 28, 44, 135) * room * (portrait ? 1.3 : 1);
    S.setCamera({ focus: { x: fx, z: fz }, dist, yaw: 0.1, pitch: 1.13, snap });
  }

  function startState() {
    if (G.phase === 'fix' && G.fixState) return G.fixState;
    return P.dockedState(G.sys, G.leg.from, G.worldT);
  }
  function legDefNow() { return Object.assign({}, G.legDef, { pods: G.legDef.pods.filter(p => !G.podsGot[p.id]) }); }
  const maxPush = () => Math.min(MAX_PUSH, r2(G.fuel));

  /* ---------- prediction ---------- */
  function updatePrediction() {
    if (!G.predDirty || !G.sys || (G.phase !== 'plan' && G.phase !== 'fix')) return;
    G.predDirty = false;
    const s0 = startState();
    const s = P.burn(s0, G.aim.angle, Math.min(G.aim.power, G.fuel));
    const res = P.simulate(G.sys, legDefNow(), s, { maxT: G.horizon, recordEvery: 2, hazardMul: G.hazardMul, hull0: 100 - G.hull });
    G.pred = res;
    S.setPrediction(res, { closest: true, targetStatic: !!G.sys.bodies[G.leg.target].fixed, step: 1 });
    S.setAim(s0.x, s0.z, G.aim.angle, G.aim.power, true, res.end === 'dock' ? 0x7dffb2 : 0xffd166);
    updateStatus();
    renderGauges();
  }

  function updateStatus() {
    const r = G.pred, pill = $('#status-pill');
    if (!r || (G.phase !== 'plan' && G.phase !== 'fix')) { pill.classList.add('hidden'); return; }
    let cls = 'info', text = '', small = '';
    const t0 = startState().t;
    if (G.aim.power < 0.01 && G.phase === 'plan') { text = 'Drag to aim'; small = 'the dotted line shows your future path'; }
    else if (r.end === 'dock') { cls = 'go'; text = 'On target'; small = save.stats.nav >= 3 ? `arrives in ${(r.t - t0).toFixed(1)} s` : 'press Launch'; }
    else if (r.end === 'crash') { cls = 'bad'; text = 'Collision course'; small = name(r.endBody); }
    else if (r.end === 'hull') { cls = 'warn'; text = 'Hull would fail'; small = 'too long in a hazard'; }
    else if (r.end === 'lost') { cls = 'warn'; text = 'Lost to deep space'; }
    else {
      text = isFinite(r.best.d) ? `Closest pass ${r.best.d.toFixed(1)}` : 'Adjust your aim';
      small = `path runs past your ${G.horizon} s Navigation range`;
      if (G.aims > 25) showTip('nav');
    }
    if (G.phase === 'fix') small = (small ? small + ' · ' : '') + 'course correction';
    pill.className = cls; pill.innerHTML = `${esc(text)}${small ? `<small>${esc(small)}</small>` : ''}`;
    if (r.end === 'dock' && !G.wasOnTarget) { A.play('onTarget'); if (G.leg.id === '1a') showTip('launch'); }
    G.wasOnTarget = r.end === 'dock';
    const lb = $('#btn-launch'); if (lb) lb.classList.toggle('ready', r.end === 'dock');
  }

  /* ---------- launching and flying ---------- */
  function launch() {
    if (!canAct() || (G.phase !== 'plan' && G.phase !== 'fix')) return;
    const p = Math.min(G.aim.power, G.fuel);
    if (G.phase === 'fix' && p < 0.01) { cancelFix(); return; }
    const s0 = startState(), s = P.burn(s0, G.aim.angle, p);
    G.fuel = r2(G.fuel - p); G.fuelUsed += p;
    if (G.phase === 'plan') {
      G.attempts++; save.totals.flights++; persist();
      A.play('launch'); G.trail = [{ x: s0.x, z: s0.z }];
    } else { G.fixes--; A.play('thrust'); }
    S.shipThrust(1); S.clearHint(); G.hintAim = null;
    computeFlight(s);
    G.phase = 'flight';
    S.clearPrediction(); S.setAim(0, 0, 0, 0, false); hideTip();
    $('#status-pill').classList.add('hidden');
    if (G.li === 0 && G.mi === 1) setTimeout(() => showTip('fix'), 1500);
    renderAll();
  }

  function computeFlight(s) {
    const res = P.simulate(G.sys, legDefNow(), s, { maxT: 40, recordEvery: 1, hazardMul: G.hazardMul, hull0: 100 - G.hull });
    G.flight = { res, points: res.points, i: 0, acc: 0, start: s };
  }

  function stepFlight(dt) {
    const f = G.flight;
    if (!f || G.phase !== 'flight') return;
    f.acc += dt * (G.ff ? 3 : 1);
    let steps = Math.floor(f.acc / P.DT);
    f.acc -= steps * P.DT;
    while (steps-- > 0 && f.i < f.points.length - 1) {
      f.i++;
      const p = f.points[f.i];
      if (f.i % 2 === 0) G.trail.push(p);
      for (const pod of G.legDef.pods) {
        if (G.podsGot[pod.id] || f.res.got[pod.id] === undefined || p.t < f.res.got[pod.id]) continue;
        G.podsGot[pod.id] = true; S.collectPod(pod.id); A.play('pod');
        toast('Cargo pod recovered: bonus star!', 'good'); renderObjectives();
      }
      const hullNow = 100 - p.hull;
      if (hullNow < G.hull - 0.01) {
        G.hull = hullNow;
        if (G.t - G.lastAlarm > 0.6) { G.lastAlarm = G.t; A.play('alarm'); }
      }
      // A whoosh when you swing close past a moon.
      for (const id of Object.keys(G.sys.bodies)) {
        const b = G.sys.bodies[id];
        if (!b.gm || id === 'giant' || b.station) continue;
        const bp = P.posAt(G.sys, id, p.t), d = Math.hypot(bp.x - p.x, bp.z - p.z);
        if (d < b.radius + 3.5 && !G.close[id]) { G.close[id] = true; A.play('whoosh'); if (G.mi === 1) toast(`Slingshot past ${b.name}!`, 'good'); }
      }
    }
    const p = f.points[f.i], q = f.points[Math.max(0, f.i - 2)];
    G.worldT = p.t;
    S.setShip(p.x, p.z, Math.atan2(p.z - q.z, p.x - q.x), {});
    S.setTrail(G.trail);
    S.setCamera({ focus: { x: p.x * 0.6, z: p.z * 0.6 }, dist: 52, pitch: 0.95 });
    renderGauges();
    if (f.i >= f.points.length - 1) endFlight(f.res);
  }

  function endFlight(res) {
    G.phase = 'result';
    G.flight = null;
    if (res.end === 'dock') win(); else lose(res);
  }

  function win() {
    A.play('dock');
    const leg = G.leg;
    const fuelStar = G.fuelUsed <= leg.par * 1.2 + 0.35;
    const podStar = G.legDef.pods.every(p => G.podsGot[p.id]);
    const stars = 1 + (fuelStar ? 1 : 0) + (podStar ? 1 : 0);
    const prev = save.best[leg.id] || 0;
    if (stars > prev) { awardXP((stars - prev) * C.xp.star, `${stars - prev} new star${stars - prev > 1 ? 's' : ''}`); save.totals.stars += stars - prev; save.best[leg.id] = stars; persist(); }
    const box = $('#result');
    box.className = 'win';
    box.innerHTML = `<h2>Delivered</h2><p>${esc(leg.cargo)} to ${esc(leg.name)} · fuel used ${G.fuelUsed.toFixed(2)}</p>
      <div class="stars">
        <div class="star on"><i>★</i><span>Delivered</span></div>
        <div class="star ${fuelStar ? 'on' : ''}"><i>★</i><span>Fuel under ${(leg.par * 1.2 + 0.35).toFixed(1)}</span></div>
        <div class="star ${podStar ? 'on' : ''}"><i>★</i><span>Cargo pod</span></div>
      </div>
      <div class="row">${stars < 3 ? '<button class="btn ghost" data-res="retry">Fly again for stars (R)</button>' : ''}<button class="btn go" data-res="next">Continue (Enter)</button></div>`;
    box.classList.remove('hidden');
    G.legDone = true;
    renderAll();
    const btn = box.querySelector('[data-res="next"]'); if (btn) btn.focus({ preventScroll: true });
  }

  function lose(res) {
    save.totals.crashes++; persist();
    const why = {
      crash: [`You hit ${name(res.endBody)}`, 'Nobody is hurt. Tow drones bring the Sparrow back to the dock for another try.'],
      hull: ['Hull failure', `Too long inside the ${G.legDef.hazards.find(h => h.id) ? 'hazard' : 'danger zone'}. Your plating gave out before the cargo did.`],
      lost: ['Lost to deep space', 'You flew past the edge of the system. A tug is hauling you back.'],
      timeout: ['Out of time', 'The flight took too long. Try a faster route.'],
    }[res.end] || ['Missed', 'Try again.'];
    A.play(res.end === 'crash' || res.end === 'hull' ? 'crash' : 'blocked');
    const box = $('#result');
    box.className = 'lose';
    box.innerHTML = `<h2>${esc(why[0])}</h2><p>${esc(why[1])}</p>
      <div class="row"><button class="btn ghost" data-res="hint">Show hint (H)</button><button class="btn go" data-res="retry">Try again (R)</button></div>`;
    box.classList.remove('hidden');
    renderAll();
    const btn = box.querySelector('[data-res="retry"]'); if (btn) btn.focus({ preventScroll: true });
  }

  function continueAfterLeg() {
    $('#result').classList.add('hidden');
    G.phase = 'idle'; renderAll();
    runDialogue(G.leg.after, () => {
      if (G.li + 1 < G.mission.legs.length) startLeg(G.li + 1); else completeMission();
    });
  }

  /* ---------- course corrections ---------- */
  function startFix() {
    if (G.phase !== 'flight' || !G.flight) return;
    if (G.fixes <= 0) { toast('No course corrections left on this flight.', 'warn'); return; }
    if (G.fuel < 0.05) { toast('Out of fuel.', 'warn'); return; }
    const f = G.flight, p = f.points[f.i], q = f.i > 0 ? f.points[f.i - 1] : null;
    const v = q ? { x: (p.x - q.x) / P.DT, z: (p.z - q.z) / P.DT } : { x: f.start.vx, z: f.start.vz };
    G.fixState = { x: p.x, z: p.z, vx: v.x, vz: v.z, t: p.t };
    G.phase = 'fix';
    G.aim = { angle: Math.atan2(v.z, v.x), power: 0 };
    G.predDirty = true;
    A.play('ui');
    toast('Paused. Drag to aim a correction burn, then press Burn.');
    renderAll();
  }
  function cancelFix() {
    if (G.phase !== 'fix') return;
    G.phase = 'flight'; G.fixState = null;
    S.clearPrediction(); S.setAim(0, 0, 0, 0, false); S.clearHint(); G.hintAim = null;
    $('#status-pill').classList.add('hidden');
    renderAll();
  }

  /* ---------- hints ---------- */
  function giveHint() {
    if (!canAct()) return;
    if (G.phase === 'result' && !G.legDone) { resetFlight(); }
    if (G.phase === 'flight') { startFix(); if (G.phase !== 'fix') return; }
    if (G.phase !== 'plan' && G.phase !== 'fix') return;
    save.totals.hints++; persist();
    A.play('hint');
    if (G.phase === 'plan') {
      const r = G.leg.ref;
      G.hintAim = { angle: r.angle, power: r.power, wait: r.wait };
      const res = P.simulate(G.sys, G.legDef, P.burn(P.dockedState(G.sys, G.leg.from, r.wait), r.angle, r.power), { maxT: 30, recordEvery: 2, hazardMul: G.hazardMul });
      S.setHint(res);
      toast(`Hint: ${G.leg.waitMax ? `wait ${r.wait.toFixed(1)} s, then ` : ''}aim ${deg(r.angle).toFixed(1)}° with a push of ${r.power.toFixed(2)}. The pale dots show that route. Press U to use it.`);
    } else {
      const s0 = G.fixState;
      const b = P.search(G.sys, legDefNow(), () => s0, { pMax: MAX_PUSH, fuel: G.fuel, samples: 260, refine: 50, keep: 4, seed: save.totals.hints, maxT: 30, hazardMul: G.hazardMul });
      if (b && b.ok) {
        G.hintAim = { angle: b.angle, power: b.power, wait: 0 };
        S.setHint(P.simulate(G.sys, legDefNow(), P.burn(s0, b.angle, b.power), { maxT: 30, recordEvery: 2, hazardMul: G.hazardMul, hull0: 100 - G.hull }));
        toast(`Hint: correct toward ${deg(b.angle).toFixed(1)}° with a push of ${b.power.toFixed(2)}. Press U to use it.`);
      } else toast('No correction from here can reach the target. Retry (R) and take a hint before launch.', 'warn');
    }
    renderControls();
  }
  function useHint() {
    const h = G.hintAim; if (!h || (G.phase !== 'plan' && G.phase !== 'fix')) return;
    G.aim = { angle: h.angle, power: Math.min(h.power, G.fuel) };
    if (G.phase === 'plan') G.worldT = h.wait;
    G.predDirty = true; A.play('ui'); syncControls();
  }

  /* ---------- XP, missions, levels ---------- */
  function awardXP(n, why) {
    save.xp += n;
    toast(`+${n} XP · ${why}`, 'xp'); A.play('xp');
    while (save.level < C.levels.length && save.xp >= C.levels[save.level]) {
      save.level++; save.points++; A.play('levelUp');
      toast(G.mi < C.missions.length - 1 ? `Level ${save.level}! Pick a new skill when this mission ends.` : `Level ${save.level}!`, 'good');
    }
    renderPlayer(); persist();
  }

  function completeMission() {
    awardXP(C.xp.mission, 'Mission complete');
    save.done[G.mi] = true;
    const last = G.mi === C.missions.length - 1;
    save.mission = Math.min(C.missions.length - 1, G.mi + 1);
    persist();
    const notes = [
      'Buoy 7 is guiding pilots again, and Ivo Farm has water for the month.',
      'Brine Clinic has its medicine. You flew a real gravity assist to get there.',
      'The relay is online and the drones are flying again.',
    ];
    const legs = G.mission.legs.map(l => `${l.name}: ${'★'.repeat(save.best[l.id] || 0)}${'☆'.repeat(3 - (save.best[l.id] || 0))}`).join(' · ');
    openModal(`<h2>Mission ${G.mission.num} complete</h2><p class="sub">${esc(G.mission.title)}</p>
      <div class="sumgrid"><div><small>Level</small><b>${save.level}</b></div><div><small>XP</small><b>${save.xp}</b></div><div><small>Stars</small><b>${save.totals.stars}</b></div><div><small>Flights</small><b>${save.totals.flights}</b></div></div>
      <p>${esc(notes[G.mi])}</p><p style="font-family:var(--mono);font-size:13px;color:var(--pod)">${esc(legs)}</p>
      <div class="row"><button class="btn go" data-act="next">${last ? 'See the ending' : 'Next mission'}</button></div>`,
    { next: () => { closeModal(); if (last) showEnding(); else levelUpFlow(() => startMission(G.mi + 1)); } });
  }

  function levelUpFlow(cb, jumping) {
    if (save.points <= 0 || !canSpend()) { cb(); return; }
    const btns = Object.keys(C.stats).map(k => {
      const s = C.stats[k], v = save.stats[k], full = v >= MAX_STAT;
      return `<button data-act="pick" data-stat="${k}" ${full ? 'disabled' : ''}><b>${s.name}</b><em>Rank ${v} → ${full ? 'max' : v + 1}: ${esc(full ? s.ranks[v - 1] : s.ranks[v])}</em><span>${esc(s.long)}</span></button>`;
    }).join('');
    openModal(`<h2>Level ${save.level}</h2><p class="sub">${jumping ? 'You are starting with the experience Sparrow would have earned. ' : ''}Choose a skill. Each one changes how you can fly the missions ahead.${save.points > 1 ? ` (${save.points} picks left)` : ''}</p><div class="statpick">${btns}</div>`,
    { pick: b => { const k = b.dataset.stat; if (save.stats[k] >= MAX_STAT) return; save.stats[k]++; save.points--; persist(); A.play('levelUp'); renderPlayer(); closeModal(); toast(`${C.stats[k].name} is now rank ${save.stats[k]}.`, 'good'); levelUpFlow(cb, jumping); } });
  }

  function missionCard(m, cb) {
    const el = $('#mission-card');
    el.innerHTML = `<div class="cc"><div class="num">Mission ${m.num}</div><h2>${esc(m.title)}</h2><p>${esc(m.blurb)}</p></div>`;
    el.classList.remove('hidden', 'out');
    A.play('whoosh');
    let done = false;
    const finish = () => { if (done) return; done = true; el.classList.add('out'); setTimeout(() => { el.classList.add('hidden'); cb(); }, 500); };
    el.onclick = finish; G.cardFinish = finish;
    setTimeout(finish, 3200);
  }

  /* ==========================================================
   * DIALOGUE
   * ========================================================== */
  const D = { nodes: null, done: null, typing: false, full: '', shown: 0, cb: null, advance: null, node: null, choices: null, blip: 0 };
  function runDialogue(id, done) {
    const nodes = C.dialogues[id];
    if (!nodes) { if (done) done(); return; }
    G.dlg = true; D.nodes = nodes; D.done = done;
    hideTip();
    $('#dialogue').classList.remove('hidden');
    $('#controls').style.visibility = 'hidden';
    playNode(Object.keys(nodes)[0]);
  }
  function playNode(key) {
    const n = D.nodes[key];
    if (!n) { endDialogue(); return; }
    if (n.branch) {
      for (const b of n.branch) {
        if (b.if && !G.flags[b.if]) continue;
        if (b.ifStat && save.stats[b.ifStat[0]] < b.ifStat[1]) continue;
        playNode(b.next); return;
      }
      endDialogue(); return;
    }
    if (n.do) runActions(n.do);
    D.node = n;
    if (!n.text && n.choices) { setSpeaker('you', n, true); $('.dlg-text').textContent = ''; showChoices(n); return; }
    setSpeaker(n.who, n);
    D.full = n.text; D.shown = 0; D.typing = true; D.advance = null; D.blip = 0;
    D.cb = () => { if (n.choices) showChoices(n); else D.advance = () => (n.next ? playNode(n.next) : endDialogue()); };
    $('.dlg-text').textContent = '';
  }
  function setSpeaker(who, n, reply) {
    const sp = C.speakers[who] || C.speakers.narrator;
    const el = $('#dialogue');
    el.classList.toggle('narrator', who === 'narrator');
    el.classList.toggle('radio', !!n.radio);
    const av = el.querySelector('.avatar');
    av.style.setProperty('--c', sp.color);
    av.querySelector('span').textContent = sp.glyph || '';
    const tags = [];
    if (reply) tags.push('your reply');
    if (n.radio) tags.push('radio');
    $('.dlg-name').innerHTML = sp.name ? `<span style="color:${sp.color}">${esc(sp.name)}</span> <small>${esc(sp.sub)}</small>${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}` : '';
    $('.dlg-text').className = 'dlg-text' + (who === 'narrator' ? ' narr' : '');
    $('.dlg-choices').innerHTML = '';
    $('.dlg-next').style.visibility = 'hidden';
  }
  function updateDialogue(dt) {
    if (!G.dlg || !D.typing) return;
    const prev = Math.floor(D.shown);
    D.shown += dt * (settings.reduce ? 200 : 64);
    const n = Math.min(D.full.length, Math.floor(D.shown));
    if (n !== prev) { $('.dlg-text').textContent = D.full.slice(0, n); D.blip += n - prev; if (D.blip >= 5) { D.blip = 0; A.play('blip'); } }
    if (n >= D.full.length) { D.typing = false; const cb = D.cb; D.cb = null; cb(); if (D.advance) $('.dlg-next').style.visibility = 'visible'; }
  }
  function dlgAdvance() {
    if (!G.dlg) return;
    if (D.typing) { D.shown = D.full.length; return; }
    if (D.advance) { const f = D.advance; D.advance = null; A.play('ui'); f(); }
  }
  function showChoices(n) {
    D.choices = n.choices;
    const box = $('.dlg-choices');
    box.innerHTML = n.choices.map((c, i) => {
      const ok = !c.req || save.stats[c.req.stat] >= c.req.min;
      const req = c.req ? `<span class="req ${ok ? 'ok' : 'no'}">${C.stats[c.req.stat].abbr} ${c.req.min}</span>` : '';
      const text = c.text.replace(/^\([^)]*\)\s*/, '');
      return `<button data-i="${i}" ${ok ? '' : 'disabled'} title="${ok ? '' : `Needs ${C.stats[c.req.stat].name} ${c.req.min}`}"><kbd>${i + 1}</kbd><span>${esc(text)}</span>${req}</button>`;
    }).join('');
    const f = box.querySelector('button:not([disabled])'); if (f) f.focus({ preventScroll: true });
  }
  function pickChoice(i) {
    const n = D.node;
    if (!n || !n.choices || !D.choices) return;
    const c = n.choices[i];
    if (!c) return;
    if (c.req && save.stats[c.req.stat] < c.req.min) { A.play('blocked'); return; }
    D.choices = null; A.play('choice'); $('.dlg-choices').innerHTML = '';
    if (n.choices.some(x => x.ask)) save.totals.askChances++;
    if (c.ask) save.totals.asks++;
    if (c.xp) awardXP(c.xp, c.ask ? 'You asked' : 'Good call');
    if (c.set) Object.assign(G.flags, c.set);
    if (c.do) runActions(c.do);
    persist();
    playNode(c.next);
  }
  function endDialogue() {
    $('#dialogue').classList.add('hidden');
    $('#controls').style.visibility = '';
    G.dlg = false;
    const d = D.done; D.done = null;
    renderAll();
    if (d) d();
  }
  function runActions(list) {
    for (const a of list) {
      if (a.flag) G.flags[a.flag] = true;
      if (a.fuel) { G.pendingFuel += a.fuel; toast(a.fuel > 0 ? `+${a.fuel} fuel for your next flight` : `${a.fuel} fuel: heavier cargo on the next flight`, a.fuel > 0 ? 'good' : 'warn'); }
      if (a.reveal === 'window') { G.flags.windowKnown = true; A.play('reveal'); }
      if (a.reveal === 'corridor') { G.flags.corridorKnown = true; S.setCorridor(true); A.play('reveal'); toast("Desta's safe lane through the debris is on your display.", 'good'); }
    }
  }

  /* ==========================================================
   * HUD
   * ========================================================== */
  function renderAll() { renderObjectives(); renderGauges(); renderPlayer(); renderControls(); }

  function renderObjectives() {
    if (!G.leg) return;
    const leg = G.leg;
    $('#mission-tag').innerHTML = `Mission ${G.mission.num} · <b>${esc(G.mission.title)}</b>`;
    const fuelT = leg.par * 1.2 + 0.35;
    const podDone = G.legDef.pods.every(p => G.podsGot[p.id]);
    $('#objectives').innerHTML = `<h2><span>Delivery ${G.li + 1} of ${G.mission.legs.length}</span><span>${G.attempts ? 'Try ' + G.attempts : ''}</span></h2>
      <div class="cargo">${esc(leg.cargo)} → ${esc(leg.name)}</div>
      <ul>
        <li class="main ${G.legDone ? 'done' : ''}"><span class="box">${G.legDone ? '✓' : ''}</span><span>Reach the green ring at ${esc(leg.name)}</span></li>
        <li class="${G.fuelUsed <= fuelT && G.legDone ? 'done' : ''}"><span class="box">★</span><span>Use less than ${fuelT.toFixed(1)} fuel</span></li>
        <li class="${podDone ? 'done' : ''}"><span class="box">★</span><span>Pick up the gold cargo pod</span></li>
      </ul>`;
  }

  function renderGauges() {
    if (!G.leg) return;
    const planning = G.phase === 'plan' || G.phase === 'fix';
    const cost = planning ? Math.min(G.aim.power, G.fuel) : 0;
    const fm = G.fuelMax || 1;
    const fw = clamp((G.fuel - cost) / fm, 0, 1) * 100, cw = clamp(cost / fm, 0, 1) * 100;
    const hc = G.hull > 60 ? '' : G.hull > 30 ? 'mid' : 'low';
    const fixes = Array.from({ length: G.fixesMax }, (_, i) => `<i class="${i >= G.fixes ? 'used' : ''}"></i>`).join('');
    $('#gauges').innerHTML = `
      <div class="g-row"><div class="lbl"><span>Fuel</span><b>${G.fuel.toFixed(2)}${cost > 0.005 ? ` <span class="costnum">−${cost.toFixed(2)}</span>` : ''}</b></div>
        <div class="bar"><i class="fuel" style="width:${fw}%"></i><i class="cost" style="left:${fw}%;width:${cw}%"></i></div></div>
      <div class="g-row"><div class="lbl"><span>Hull</span><b>${Math.round(G.hull)}%</b></div><div class="bar"><i class="hull ${hc}" style="width:${G.hull}%"></i></div></div>
      <div class="g-row"><div class="lbl"><span><span class="long">Course corrections</span><span class="short">Fixes</span></span><b>${G.fixes}</b></div><div class="fixes">${fixes || '<em>None on this flight</em>'}</div></div>`;
  }

  function renderPlayer() {
    const lv = save.level, cur = C.levels[lv - 1] || 0, next = C.levels[lv] || cur + 200;
    const pct = clamp((save.xp - cur) / (next - cur), 0, 1) * 100;
    const st = k => `<span class="stat ${save.stats[k] > 1 ? 'up' : ''}" title="${C.stats[k].name}: ${esc(C.stats[k].ranks[save.stats[k] - 1])}">${C.stats[k].abbr} <b>${save.stats[k]}</b></span>`;
    $('#player').innerHTML = `<div class="lbl"><span><span class="long">Sparrow · level ${lv}</span><span class="short">Level ${lv}</span></span><b>${save.xp} XP</b></div><div class="xpbar"><i style="width:${pct}%"></i></div><div class="stats">${st('nav')}${st('eng')}${st('comms')}</div>`;
  }

  function renderControls() {
    const el = $('#controls');
    if (!G.leg || G.phase === 'idle' || G.phase === 'result') { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    if (G.phase === 'plan' || G.phase === 'fix') {
      const fix = G.phase === 'fix';
      const waitRow = !fix && G.leg.waitMax ? `<div class="ctl-row"><label for="c-wait">Wait</label><div class="slider-wrap"><input id="c-wait" type="range" min="0" max="${G.leg.waitMax}" step="0.05" value="${G.worldT}">${G.flags.windowKnown && G.leg.window ? `<span class="mark" style="left:${(G.leg.window / G.leg.waitMax) * 100}%"></span>` : ''}</div><output id="o-wait"></output></div>` : '';
      el.innerHTML = `
        ${fix ? '<div class="ctl-row"><span class="flight-info">Course correction: the ship is paused. Aim a small burn from where you are.</span></div>' : ''}
        <div class="ctl-row"><label for="c-ang">Aim</label><input id="c-ang" type="range" min="0" max="359.9" step="0.1"><output id="o-ang"></output></div>
        <div class="ctl-row"><label for="c-pow">Push</label><input id="c-pow" type="range" min="0" max="${maxPush()}" step="0.01"><output id="o-pow"></output></div>
        ${waitRow}
        <div class="ctl-actions">
          <button class="btn ghost" data-c="hint">Hint (H)</button>
          ${G.hintAim ? '<button class="btn ghost" data-c="use">Use hint (U)</button>' : ''}
          ${fix ? '<button class="btn ghost" data-c="cancel">Cancel (Esc)</button>' : ''}
          <button id="btn-launch" class="btn launch ${G.pred && G.pred.end === 'dock' ? 'ready' : ''}" data-c="launch">${fix ? 'Burn' : 'Launch'} (Space)</button>
        </div>`;
      const ang = el.querySelector('#c-ang'), pow = el.querySelector('#c-pow'), wt = el.querySelector('#c-wait');
      ang.oninput = () => { G.aim.angle = (+ang.value) * Math.PI / 180; G.predDirty = true; G.aims++; syncControls(true); };
      pow.oninput = () => { G.aim.power = +pow.value; G.predDirty = true; G.aims++; syncControls(true); };
      if (wt) wt.oninput = () => { G.worldT = +wt.value; G.predDirty = true; syncControls(true); if (G.leg.id === '2a') showTip('sling'); };
      syncControls();
    } else if (G.phase === 'flight') {
      el.innerHTML = `<div class="ctl-row"><span class="flight-info" id="flight-info"></span>
        <div class="ctl-actions">
          <button class="btn ${G.fixes > 0 ? 'go' : 'ghost'}" data-c="fix" ${G.fixes > 0 ? '' : 'disabled'}>Correct (C) · ${G.fixes}</button>
          <button class="btn ghost" data-c="ff">${G.ff ? 'Normal speed (F)' : 'Fast forward (F)'}</button>
          <button class="btn ghost" data-c="retry">Retry (R)</button>
        </div></div>`;
    }
  }

  function syncControls(fromSlider) {
    const ang = $('#c-ang'), pow = $('#c-pow'), wt = $('#c-wait');
    if (!ang) return;
    if (!fromSlider) { ang.value = deg(G.aim.angle).toFixed(1); pow.max = maxPush(); pow.value = G.aim.power; if (wt) wt.value = G.worldT; }
    $('#o-ang').textContent = deg(G.aim.angle).toFixed(1) + '°';
    $('#o-pow').textContent = Math.min(G.aim.power, G.fuel).toFixed(2);
    if (wt) $('#o-wait').textContent = G.worldT.toFixed(1) + ' s';
    renderGauges();
  }

  /* Labels floating over stations and moons. */
  function updateLabels() {
    const box = $('#labels');
    if (G.scene !== 'play' || !G.sys || !S.ready()) { box.innerHTML = ''; G.labels = {}; return; }
    const ids = S.bodyIds();
    for (const id of ids) {
      const info = S.bodyInfo(id), b = G.sys.bodies[id];
      if (!b) continue;
      let el = G.labels[id];
      if (!el) { el = document.createElement('div'); el.className = 'lbl3d'; box.appendChild(el); G.labels[id] = el; }
      const target = G.leg && id === G.leg.target, home = G.leg && id === G.leg.from;
      el.className = 'lbl3d' + (target ? ' target' : home ? ' home' : '');
      const sub = target ? 'deliver here' : home ? 'you launch from here' : b.station ? 'station' : id === 'giant' ? 'gas giant' : 'moon';
      const html = `${esc(info.name)}<small>${sub}</small>`;
      if (el._h !== html) { el.innerHTML = html; el._h = html; }
      const lift = (b.radius || 1.2) + 1.6;
      const p = S.bodyScreen(id, lift);
      if (!p || !p.visible) { el.style.display = 'none'; continue; }
      el.style.display = ''; el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    }
    for (const id of Object.keys(G.labels)) if (!ids.includes(id)) { G.labels[id].remove(); delete G.labels[id]; }
  }

  /* ==========================================================
   * MODALS
   * ========================================================== */
  let modalHandlers = {}, modalEsc = null;
  function openModal(html, handlers, escFn) {
    G.modal = true; modalHandlers = handlers || {}; modalEsc = escFn || null;
    const m = $('#modal-layer .modal'); m.innerHTML = html;
    $('#modal-layer').classList.remove('hidden');
    const f = m.querySelector('button:not([disabled]), input'); if (f) f.focus({ preventScroll: true });
  }
  function closeModal() { $('#modal-layer').classList.add('hidden'); G.modal = false; modalEsc = null; }
  $('#modal-layer').addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b && modalHandlers[b.dataset.act]) { A.play('ui'); modalHandlers[b.dataset.act](b); return; }
    if (e.target.id === 'modal-layer' && modalEsc) modalEsc();
  });
  const backTo = () => { closeModal(); if (G.scene === 'play' && G.leg) pauseMenu(); };

  function howToModal() {
    openModal(`<h2>How to play</h2><p class="sub">You fly cargo between stations around the gas giant Kessa. Gravity bends every path, so you never fly in a straight line.</p>
      <div class="howto">
        <div><b>Aim and launch</b><span>Click and drag anywhere to aim. Longer drags push harder. The dotted line shows exactly where you will fly. When it turns green, press Launch.</span></div>
        <div><b>Gravity bends your path</b><span>Kessa and its moons pull on your ship. Use that pull: a near miss behind a moving moon flings you faster. That's a gravity assist.</span></div>
        <div><b>Launch windows</b><span>Moons and stations keep moving. On some flights you can Wait at the dock until things line up.</span></div>
        <div><b>Course corrections</b><span>Mid-flight, press C to pause and fire a small burn. You only get a few, and they cost fuel.</span></div>
        <div><b>Hazards</b><span>Kessa's ice rings and the debris field wear down your hull. Fly around them, or find a safe lane.</span></div>
        <div><b>Skills</b><span>Navigation shows more of your future path. Engineering means more fuel and a tougher hull. Comms unlocks insider tips in conversations.</span></div>
      </div>
      <h3>Keys</h3>
      <div class="keys"><kbd>Drag</kbd> aim · <kbd>←</kbd><kbd>→</kbd> or <kbd>A</kbd><kbd>D</kbd> fine aim (hold Shift for finer) · <kbd>↑</kbd><kbd>↓</kbd> or <kbd>W</kbd><kbd>S</kbd> push · <kbd>[</kbd><kbd>]</kbd> wait · <kbd>Space</kbd> launch · <kbd>C</kbd> correct · <kbd>F</kbd> fast forward · <kbd>H</kbd> hint · <kbd>U</kbd> use hint · <kbd>R</kbd> retry · <kbd>V</kbd> reset view · <kbd>M</kbd> sound · <kbd>Esc</kbd> menu</div>
      <p>Right-drag (or two fingers) rotates the view. Scroll or pinch to zoom. Retries and hints are always free.</p>
      <div class="row"><button class="btn" data-act="back">Back</button></div>`, { back: backTo }, backTo);
  }

  function optionsModal() {
    openModal(`<h2>Options</h2><p class="sub">Saved in this browser.</p>
      <div class="opt"><label for="o-sfx">Sound effects</label><input id="o-sfx" type="range" min="0" max="1" step="0.05" value="${settings.sfx}"></div>
      <div class="opt"><label for="o-music">Music</label><input id="o-music" type="range" min="0" max="1" step="0.05" value="${settings.music}"></div>
      <div class="opt"><label for="o-mute">Mute everything<small>Shortcut: M</small></label><input id="o-mute" type="checkbox" ${settings.muted ? 'checked' : ''}></div>
      <div class="opt"><label for="o-reduce">Reduce motion<small>Calmer camera, faster text, fewer animations</small></label><input id="o-reduce" type="checkbox" ${settings.reduce ? 'checked' : ''}></div>
      <div class="opt"><label for="o-large">Larger text</label><input id="o-large" type="checkbox" ${settings.large ? 'checked' : ''}></div>
      <div class="row"><button class="btn" data-act="back">Done</button></div>`, { back: backTo }, backTo);
    const m = $('#modal-layer');
    m.querySelector('#o-sfx').oninput = e => { settings.sfx = +e.target.value; applySettings(); persistSettings(); A.play('ui'); };
    m.querySelector('#o-music').oninput = e => { settings.music = +e.target.value; applySettings(); persistSettings(); };
    m.querySelector('#o-mute').onchange = e => { settings.muted = e.target.checked; applySettings(); persistSettings(); };
    m.querySelector('#o-reduce').onchange = e => { settings.reduce = e.target.checked; applySettings(); persistSettings(); };
    m.querySelector('#o-large').onchange = e => { settings.large = e.target.checked; applySettings(); persistSettings(); };
  }

  function aboutModal() {
    openModal(`<h2>Behind the game</h2>
      <h3>The real science</h3>
      <p><strong>Gravity is Newton's law.</strong> Every body pulls your ship with a force that weakens with the square of the distance. The game runs the same calculation 60 times a second, and the dotted prediction line uses exactly the same math, so what you see is what you fly.</p>
      <p><strong>Gravity assists.</strong> Flying close behind a moving moon steals a little of its momentum and flings you faster. NASA's Voyager 2 used Jupiter, Saturn, Uranus and Neptune this way, and Cassini swung past Venus twice, then Earth and Jupiter, to reach Saturn. In mission 2, the slingshot is the only way to reach Brine Clinic on your fuel.</p>
      <p><strong>Launch windows.</strong> Planets and moons move, so the best moment to launch comes and goes. Real missions wait for these windows, sometimes for years.</p>
      <p><strong>Course corrections.</strong> Real probes fire small trajectory correction burns mid-flight, just like your Correct button.</p>
      <h3>The idea</h3>
      <p>Remote communities on Earth face the same problem as Kessa's outposts: the farther away you live, the harder it is to get supplies, and the easier it is to end up last on the list. Medical delivery drones now carry blood and medicine to remote clinics in places like Rwanda and Ghana. Long Haul asks who gets served first, and what it costs to make sure nobody is always last.</p>
      <h3>Credits and licences</h3>
      <ul>
        <li>Design, story, code, textures, models and sound: original work. Every texture and model is generated in code and every sound is synthesized in the browser. The game uses no image or audio files.</li>
        <li>3D rendering: three.js r128 by the three.js authors, MIT License, loaded from cdnjs.</li>
        <li>Fonts: Chakra Petch, IBM Plex Sans and IBM Plex Mono, used under the SIL Open Font License 1.1 and served by Google Fonts.</li>
      </ul>
      <h3>Sources</h3>
      <ul>
        <li>NASA / JPL: Voyager and Cassini mission trajectories and gravity assists (nasa.gov, jpl.nasa.gov).</li>
        <li>NASA: "Basics of Space Flight", chapters on trajectories and launch windows (science.nasa.gov).</li>
        <li>Zipline: medical drone delivery in Rwanda and Ghana (flyzipline.com).</li>
      </ul>
      <div class="row"><button class="btn" data-act="back">Back</button></div>`, { back: backTo }, backTo);
  }

  function missionsModal() {
    const btns = C.missions.map((m, i) => `<button data-act="go" data-i="${i}"><span class="n">${m.num}</span><b>${esc(m.title)}</b><span>${esc(m.blurb)} ${m.legs.length} deliver${m.legs.length > 1 ? 'ies' : 'y'}.${save.done[i] ? ' Completed.' : ''}</span></button>`).join('');
    openModal(`<h2>Missions</h2><p class="sub">Every mission is unlocked. Jumping ahead gives you the level Sparrow would have reached, with skill points to spend.</p><div class="chgrid">${btns}</div><div class="row"><button class="btn" data-act="back">Back</button></div>`,
      { go: b => enterGame(+b.dataset.i), back: backTo }, backTo);
  }

  function pauseMenu() {
    if (G.scene !== 'play') return;
    openModal(`<h2>Paused</h2><p class="sub">Mission ${G.mission.num} · ${esc(G.mission.title)}</p>
      <div class="row" style="flex-direction:column">
        <button class="btn go" data-act="resume">Resume</button>
        <button class="btn" data-act="retry">Restart this flight</button>
        <button class="btn" data-act="howto">How to play</button>
        <button class="btn" data-act="options">Options</button>
        <button class="btn" data-act="missions">Missions</button>
        <button class="btn" data-act="quit">Quit to title</button>
      </div>`,
    { resume: closeModal, retry: () => { closeModal(); if (G.leg && !G.dlg) resetFlight(); }, howto: howToModal, options: optionsModal, missions: missionsModal, quit: () => { closeModal(); toTitle(); } }, closeModal);
  }

  function toTitle() {
    G.scene = 'title'; G.dlg = false; G.phase = 'idle';
    ['#dialogue', '#hud', '#ending', '#mission-card', '#result'].forEach(s => $(s).classList.add('hidden'));
    $('#controls').style.visibility = '';
    $('#labels').innerHTML = ''; G.labels = {};
    $('#title-screen').classList.remove('hidden', 'pre');
    setupTitleScene(); buildTitleMenu();
    if (A.ready) A.startMusic('title');
  }

  /* ==========================================================
   * ENDING
   * ========================================================== */
  function showEnding() {
    G.scene = 'ending'; G.endT = 0; G.phase = 'idle';
    $('#hud').classList.add('hidden'); $('#labels').innerHTML = ''; G.labels = {};
    const leg = C.missions[2].legs[1];
    S.setLeg(Object.assign({}, leg), { corridor: !!G.flags.corridorKnown });
    S.clearPrediction(); S.setAim(0, 0, 0, 0, false); S.clearTrail();
    S.setShip(46, 50, 0, {});
    const sys = leg.system;
    const targets = [{ x: -22, z: -20 }, P.posAt(C.missions[0].legs[1].system, 'farm', 4), P.posAt(C.missions[1].legs[0].system, 'brine', 4), P.posAt(sys, 'rig', 4), { x: 46, z: 50 }];
    S.launchDrones(targets);
    S.setCamera({ focus: { x: 18, z: 10 }, dist: 125, yaw: 0.6, pitch: 0.85 });
    G.sys = sys;
    if (A.ready) A.startMusic('title');
    const f = G.flags, t = save.totals;
    const choice = {
      near: 'You set the drones to serve the nearest stations first. More cargo moves every day, and the far outposts still wait the longest.',
      need: 'You set the drones to ask every station what it needs. Ruth gets her seed. Brine gets its filter. Nobody is just a number on a manifest.',
      fair: 'You set the drones on a fair rotation. It burns more fuel, and the far outposts are never last again.',
    }[f.ending || 'fair'];
    const extras = [];
    if (f.filter) extras.push('Brine Clinic got its water filter because you flew heavy.');
    if (f.seedNote || f.promise) extras.push('Ruth Abara is finally getting seed stock.');
    if (f.whyLast) extras.push('You learned why the far stations were always last: the cheapest schedule quietly left them behind.');
    const asks = t.askChances ? `<p>You asked people what they needed <strong>${t.asks}</strong> time${t.asks === 1 ? '' : 's'}, out of ${t.askChances} chance${t.askChances === 1 ? '' : 's'}.</p>` : '';
    $('#ending').innerHTML = `<div class="ew"><div class="kicker">Drone network restored</div>
      <h2>Every route was a lifeline. You flew them all.</h2>
      <p>${esc(choice)}</p>${extras.length ? `<p>${esc(extras.join(' '))}</p>` : ''}${asks}
      <div class="sumgrid"><div><small>Level</small><b>${save.level}</b></div><div><small>Stars</small><b>${t.stars}/15</b></div><div><small>Flights</small><b>${t.flights}</b></div><div><small>Hints</small><b>${t.hints}</b></div></div>
      <div class="row"><button class="btn go" data-end="about">Behind the game</button><button class="btn" data-end="missions">Missions</button><button class="btn" data-end="title">Title screen</button></div></div>`;
    $('#ending').classList.remove('hidden');
  }
  $('#ending').addEventListener('click', e => {
    const b = e.target.closest('[data-end]'); if (!b) return;
    A.play('ui');
    if (b.dataset.end === 'about') aboutModal();
    else if (b.dataset.end === 'missions') missionsModal();
    else toTitle();
  });

  /* ==========================================================
   * MAIN LOOP
   * ========================================================== */
  function step(dt) {
    // Keep the camera centred in the space the HUD leaves free.
    const ctl = $('#controls');
    const playing = G.scene === 'play';
    const ctlShown = playing && !ctl.classList.contains('hidden') && ctl.style.visibility !== 'hidden';
    const bottom = ctlShown ? ctl.offsetHeight + 24 : playing ? 40 : 0;
    const narrow = window.innerWidth < 860;
    const hl = $('#hud-left');
    const top = !playing ? 0 : narrow ? hl.offsetTop + hl.offsetHeight + 10 : 56;
    G.insets = { top, bottom };
    S.setInsets(top, bottom);
    // Tips sit just above the control panel; on phones the status pill sits under the HUD.
    if (playing) {
      const tb = (ctlShown ? ctl.offsetHeight + 26 : 30) + 'px', tip = $('#tip');
      if (tip.style.bottom !== tb) tip.style.bottom = tb;
      const pill = $('#status-pill'), pt = narrow ? top + 'px' : '';
      if (pill.style.top !== pt) { pill.style.top = pt; pill.style.bottom = narrow ? 'auto' : ''; }
    }
    if (G.scene === 'title') stepTitle(dt);
    if (G.scene === 'play') {
      if (G.phase === 'plan' || G.phase === 'fix') {
        updatePrediction();
        const s = startState();
        const heading = G.phase === 'fix' ? Math.atan2(s.vz, s.vx) : G.aim.angle;
        S.setShip(s.x, s.z, G.aim.power > 0.01 ? G.aim.angle : heading, {});
        if (G.phase === 'plan') planCamera(false);
        else S.setCamera({ focus: { x: s.x * 0.6, z: s.z * 0.6 }, dist: 56, pitch: 1.0 });
      } else if (G.phase === 'flight') {
        stepFlight(dt);
        const fi = $('#flight-info');
        if (fi && G.flight) { const p = G.flight.points[G.flight.i], q = G.flight.points[Math.max(0, G.flight.i - 1)]; fi.textContent = `t ${p.t.toFixed(1)} s · speed ${(Math.hypot(p.x - q.x, p.z - q.z) / P.DT).toFixed(1)}${G.ff ? ' · ×3' : ''}`; }
      }
    }
    if (G.scene === 'ending') G.endT += dt;
  }

  function frame(now) {
    const t = now / 1000 + G.toff;
    const raw = G.last ? t - G.last : 0.016;
    const dt = Math.min(0.05, raw);
    G.last = t; G.t = t;
    try {
      if (G.scene === 'loading') {
        const done = L.draw(Math.min(0.1, raw) * (G.skip ? 2.5 : 1));
        if (G.loaded && done) toTitlePre();
      } else {
        step(dt);
        S.frame({ t: G.worldT, dt, droneT: G.endT, hideTarget: G.scene !== 'play' });
        updateLabels();
      }
      updateDialogue(dt);
    } catch (err) { console.error(err); }
    requestAnimationFrame(frame);
  }

  /* ==========================================================
   * INPUT
   * ========================================================== */
  const cvs = $('#scene');
  const pointers = new Map();
  let aiming = false, orbiting = false, pinch0 = 0;
  function setAimFromPointer(e) {
    const p = S.pick(e.clientX, e.clientY);
    if (!p) return;
    const s = startState();
    const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz);
    G.aim = { angle: Math.atan2(dz, dx), power: r2(clamp((d - 1.2) * 0.42, 0, maxPush())) };
    G.predDirty = true; G.aims++;
    if (G.aims === 3 && G.leg && G.leg.id === '1a') showTip('line');
    if (G.aims === 40 && G.leg && G.leg.id === '1b') showTip('ghost');
    syncControls();
  }
  cvs.addEventListener('pointerdown', e => {
    if (G.scene === 'loading') return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cvs.setPointerCapture(e.pointerId);
    if (pointers.size === 2) { aiming = false; orbiting = true; const [a, b] = [...pointers.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); return; }
    if (e.button === 2 || e.button === 1) { orbiting = true; return; }
    if (canAct() && (G.phase === 'plan' || G.phase === 'fix')) { aiming = true; cvs.classList.add('aiming'); setAimFromPointer(e); hideTip(); }
  });
  cvs.addEventListener('pointermove', e => {
    const prev = pointers.get(e.pointerId);
    if (prev) {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0) S.userZoom(pinch0 / d); pinch0 = d;
        S.userOrbit(dx * 0.0025, dy * 0.002);
      } else if (orbiting) S.userOrbit(dx * 0.005, dy * 0.004);
      else if (aiming) setAimFromPointer(e);
    }
  });
  const up = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch0 = 0;
    if (pointers.size === 0) { aiming = false; orbiting = false; cvs.classList.remove('aiming'); }
  };
  cvs.addEventListener('pointerup', up); cvs.addEventListener('pointercancel', up);
  cvs.addEventListener('contextmenu', e => e.preventDefault());
  cvs.addEventListener('wheel', e => { e.preventDefault(); S.userZoom(e.deltaY > 0 ? 1.08 : 0.93); }, { passive: false });

  window.addEventListener('pointerdown', e => {
    if (G.scene === 'loading') { G.skip = true; return; }
    if (G.scene === 'title' && !$('#press-start').classList.contains('hidden')) begin();
  }, true);

  window.addEventListener('keydown', e => {
    if (G.scene === 'loading') { G.skip = true; return; }
    if (G.scene === 'title' && !$('#press-start').classList.contains('hidden')) { begin(); return; }
    if (!$('#mission-card').classList.contains('hidden')) { if (G.cardFinish) G.cardFinish(); return; }
    if (G.modal) { if (e.key === 'Escape' && modalEsc) modalEsc(); return; }
    if (G.dlg) {
      if (e.key === ' ' || e.key === 'Enter') {
        if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.dlg-choices')) return;
        e.preventDefault(); dlgAdvance();
      } else if (/^[1-4]$/.test(e.key)) pickChoice(+e.key - 1);
      return;
    }
    if (G.scene !== 'play') return;
    const k = e.key.toLowerCase(), fine = e.shiftKey;
    const onBtn = document.activeElement && (document.activeElement.tagName === 'BUTTON' || document.activeElement.tagName === 'INPUT');
    if (G.phase === 'result') {
      if (k === 'r') { e.preventDefault(); resetFlight(); }
      else if (k === 'h') giveHint();
      else if ((k === 'enter' || k === ' ') && G.legDone && !onBtn) { e.preventDefault(); continueAfterLeg(); }
      else if (k === 'escape') pauseMenu();
      return;
    }
    if (k === 'escape') { if (G.phase === 'fix') cancelFix(); else pauseMenu(); return; }
    if (k === 'm') { toggleMute(); return; }
    if (k === 'v') { S.resetView(); return; }
    if (k === 'h') { giveHint(); return; }
    if (k === 'r') { resetFlight(); return; }
    if (G.phase === 'plan' || G.phase === 'fix') {
      const da = (fine ? 0.1 : 1) * Math.PI / 180, dp = fine ? 0.02 : 0.1;
      if (k === 'arrowleft' || k === 'a') { e.preventDefault(); G.aim.angle -= da; }
      else if (k === 'arrowright' || k === 'd') { e.preventDefault(); G.aim.angle += da; }
      else if (k === 'arrowup' || k === 'w') { e.preventDefault(); G.aim.power = r2(clamp(G.aim.power + dp, 0, maxPush())); }
      else if (k === 'arrowdown' || k === 's') { e.preventDefault(); G.aim.power = r2(clamp(G.aim.power - dp, 0, maxPush())); }
      else if ((k === '[' || k === ']') && G.phase === 'plan' && G.leg.waitMax) { G.worldT = clamp(G.worldT + (k === ']' ? 0.25 : -0.25), 0, G.leg.waitMax); }
      else if (k === 'u') { useHint(); return; }
      else if ((k === ' ' || k === 'enter') && !onBtn) { e.preventDefault(); launch(); return; }
      else return;
      G.predDirty = true; G.aims++; syncControls();
    } else if (G.phase === 'flight') {
      if (k === 'c') startFix();
      else if (k === 'f') { G.ff = !G.ff; renderControls(); }
    }
  });
  function toggleMute() { settings.muted = !settings.muted; applySettings(); persistSettings(); toast(settings.muted ? 'Sound off' : 'Sound on'); }

  $('#title-menu').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) titleAction(b.dataset.act); });
  $('#title-menu').addEventListener('mouseover', e => { if (e.target.closest('button')) A.play('hover'); });
  $('#press-start').addEventListener('click', begin);
  $('#dialogue').addEventListener('click', e => { const b = e.target.closest('.dlg-choices button'); if (b) { pickChoice(+b.dataset.i); return; } dlgAdvance(); });
  $('#controls').addEventListener('click', e => {
    const b = e.target.closest('[data-c]'); if (!b) return;
    const c = b.dataset.c;
    if (c === 'launch') launch(); else if (c === 'hint') giveHint(); else if (c === 'use') useHint();
    else if (c === 'cancel') cancelFix(); else if (c === 'fix') startFix();
    else if (c === 'ff') { G.ff = !G.ff; renderControls(); } else if (c === 'retry') resetFlight();
  });
  $('#result').addEventListener('click', e => {
    const b = e.target.closest('[data-res]'); if (!b) return;
    A.play('ui');
    if (b.dataset.res === 'next') continueAfterLeg();
    else if (b.dataset.res === 'retry') resetFlight();
    else if (b.dataset.res === 'hint') giveHint();
  });
  $('#btn-hint').onclick = giveHint;
  $('#btn-retry').onclick = () => { if (G.scene === 'play' && !G.dlg && G.leg) resetFlight(); };
  $('#btn-sound').onclick = toggleMute;
  $('#btn-menu').onclick = () => { A.play('ui'); pauseMenu(); };
  window.addEventListener('resize', () => { S.resize(); L.resize(); });

  boot();

  // tick(s) fast-forwards the simulation for automated tests.
  window.LONGHAUL = {
    G, save: () => save,
    tick(seconds) { const n = Math.round(seconds * 60); for (let i = 0; i < n; i++) { G.t += 1 / 60; G.toff += 1 / 60; if (G.scene === 'loading') L.draw(1 / 60); else step(1 / 60); updateDialogue(1 / 60); } G.last = G.t; if (G.loaded && G.scene === 'loading' && L.done && L.t - L.finishT > 1.6) toTitlePre(); },
    act: { begin, enterGame, launch, startFix, cancelFix, giveHint, useHint, resetFlight, pickChoice, dlgAdvance, continueAfterLeg, setAim: (a, p, w) => { G.aim = { angle: a, power: p }; if (w !== undefined) G.worldT = w; G.predDirty = true; syncControls(); } },
  };
})();
