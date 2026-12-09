/* SPINWARD — game flow, input, UI and the main loop. */
(function () {
  'use strict';
  const SW = window.SW;
  const Lg = SW.Logic, C = SW.Content, R = SW.Render, A = SW.Audio;
  const $ = s => document.querySelector(s);
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const crewDefs = {};
  for (const id in C.crew) crewDefs[id] = C.crew[id].rules;
  const SHORT = { wren: 'Wren', imani: 'Imani', hana: 'Hana', teo: 'Teo', penn: 'Dr. Penn' };
  const RING_NAMES = ['Outer', 'Middle', 'Inner', 'Core'];
  const STAT_INFO = {
    eng: { name: 'Engineering', abbr: 'ENG', short: '+4 reserve every stage', long: '+4 life-support reserve on every stage. Opens a chance to patch systems straight into emergency power.' },
    comms: { name: 'Comms', abbr: 'COM', short: 'New dialogue options', long: 'Unlocks new dialogue, including talking with crew in sign language. Some conversations remove whole steps from a puzzle.' },
    per: { name: 'Perception', abbr: 'PER', short: 'See hidden conduits', long: 'See hidden power conduits before they light up, so you can plan shorter solutions.' },
  };
  const MAX_STAT = 2;

  /* ---------- save data and settings (browser storage may be unavailable) ---------- */
  const store = {
    get(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const freshSave = () => ({ stats: { eng: 1, comms: 1, per: 1 }, xp: 0, level: 1, points: 0, chapter: 0, done: [false, false, false], totals: { turns: 0, par: 0, hints: 0, asks: 0, askChances: 0 }, started: false });
  let save = Object.assign(freshSave(), store.get('spinward.save') || {});
  const prefersReduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const settings = Object.assign({ sfx: 0.8, music: 0.55, reduce: prefersReduce, large: false, muted: false }, store.get('spinward.settings') || {});
  const persist = () => store.set('spinward.save', save);
  const persistSettings = () => store.set('spinward.settings', settings);
  function applySettings() {
    document.documentElement.classList.toggle('reduce', !!settings.reduce);
    document.documentElement.classList.toggle('large', !!settings.large);
    A.setSfx(settings.sfx); A.setMusic(settings.music); A.setMuted(settings.muted);
    $('#btn-sound').classList.toggle('off', !!settings.muted);
  }

  /* ---------- game state ---------- */
  const G = {
    scene: 'loading', t: 0, last: 0, toff: 0,
    ch: null, chIdx: 0, stage: null, stageIdx: 0,
    st: null, power: null, crew: {}, team: [], known: {}, flags: {},
    vis: [], target: [], vel: [], settling: [],
    reserve: 0, reserveMax: 0, par: 0, turns: 0, hints: 0, chTurns: 0, chPar: 0, chHints: 0,
    busy: 0, dlg: false, modal: false, cinematic: false, stageDone: false,
    movers: [], moving: new Set(), selected: 0, hover: -1, drag: null,
    hint: null, previewId: null, fail: null, shake: null, pulse: {},
    revealedHidden: false, discovered: new Set(), connCount: 0,
    water: null, lights: [], lightWave: null, beam: null, flash: 0, nextLightning: 0,
    tipsShown: new Set(), snapshot: null, deco: null, endT: 0,
  };

  /* ---------- helpers ---------- */
  const stageGoalFor = id => G.stage && G.stage.goals.find(g => g.type === 'at' && g.crew === id);
  const goalMet = g => (g.type === 'launched' ? !!G.flags.launched : Lg.goalMet(G.st, G.power, G.crew, !!G.flags.launched, g, { flags: G.flags }));
  const targetNode = g => (g.target === 'hub' ? Lg.hubNode(G.st) : Lg.crewNode(G.st, G.crew[g.target.crew]));
  const solveCtx = () => ({ crewDefs, flags: G.flags, followers: G.stage && G.stage.followers });
  const canAct = () => G.scene === 'play' && !G.dlg && !G.modal && G.busy === 0 && !G.stageDone && !G.cinematic && $('#chapter-card').classList.contains('hidden');
  function speedOf(id, g) { const s = C.crew[id].speed; return g <= 0.001 ? s.zero : g < 0.6 ? s.light : s.heavy; }
  function polyLen(pts) { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return l || 0.001; }
  function pointAlong(pts, d) {
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      if (d <= l || i === pts.length - 1) { const q = l ? clamp(d / l, 0, 1) : 1; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * q, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * q }; }
      d -= l;
    }
    return pts[pts.length - 1];
  }
  const easeOutBack = p => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
  const easeInOut = p => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);

  function hubOccupants(extra) {
    const list = [];
    if (G.chIdx >= 1 || G.scene === 'ending') list.push('wren');
    for (const id of G.team) if (!list.includes(id)) list.push(id);
    for (const id in G.crew) if (G.crew[id].k === 'hub' && !list.includes(id)) list.push(id);
    for (const id of extra || []) if (!list.includes(id)) list.push(id);
    return list;
  }
  function hubPos(id, extra) { const occ = hubOccupants(extra); const i = occ.indexOf(id); return R.hubSlot(i < 0 ? occ.length : i, Math.max(occ.length, i + 1)); }
  function crewXY(id) {
    const m = G.movers.find(x => x.id === id);
    if (m && m.pos) return m.pos;
    const pos = G.crew[id];
    if (!pos || pos.k === 'hub') return hubPos(id);
    return R.polar(R.crewRadius(pos.k), R.ang(pos.s + G.vis[pos.k] + R.CREW_OFF));
  }
  function consumerXY(id) {
    for (let k = 0; k < G.st.rings.length; k++) {
      const c = G.st.rings[k].consumers.find(x => x.id === id);
      if (c) { const r = R.L.rings[k]; return R.polar(r.inner + r.band * 0.44, R.ang(c.s + G.vis[k])); }
    }
    return null;
  }

  /* ---------- toasts and tips ---------- */
  function toast(msg, cls, html) {
    const box = $('#toasts');
    const t = document.createElement('div');
    t.className = 'toast ' + (cls || '');
    if (html) t.innerHTML = msg; else t.textContent = msg;
    box.appendChild(t);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, cls === 'xp' ? 2300 : 3800);
  }
  function toastCrew(id, line) { toast(`<b style="color:${C.crew[id].color}">${esc(SHORT[id])}:</b> ${esc(line)}`, '', true); }
  let tipTimer = null;
  function showTip(key) {
    if (G.tipsShown.has(key) || !C.tips[key]) return;
    G.tipsShown.add(key);
    const el = $('#tip');
    el.innerHTML = `<b>Tip</b>${esc(C.tips[key])}<button aria-label="Close tip">×</button>`;
    el.classList.remove('hidden');
    el.querySelector('button').onclick = () => el.classList.add('hidden');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => el.classList.add('hidden'), 11000);
  }
  const hideTip = () => $('#tip').classList.add('hidden');

  /* ==========================================================
   * LOADING
   * ========================================================== */
  const LS = {
    rings: [{ angle: 0.6, speed: 2.1 }, { angle: 2.4, speed: -2.8 }, { angle: 4.1, speed: 3.6 }],
    done: [false, false, false], minT: [1.35, 2.35, 3.3], elapsed: 0, progress: 0,
    status: 'Contacting station', log: [], beam: 0, wave: 0, hub: 0, expand: 0, phase: 'spin', bgAlpha: 0, skip: false,
  };
  const LOG = [
    [0.25, 'HALCYON STATION  ·  RESEARCH WHEEL, ORBIT OF VEYRA', 'dim'],
    [0.7, 'EMERGENCY LOCKDOWN ............. ACTIVE'],
    [1.15, 'EVACUATION ..................... COMPLETE'],
    [1.6, '  STANDARD CREW PROFILE ........ 41 / 41 EVACUATED'],
    [2.1, '  OTHER CREW ABOARD ............ 3'],
    [2.55, '  PILOT T. MARQUEZ ............. DECLINED EVACUATION'],
    [3.0, '  ROUTES COMPUTED FOR THEM ..... 0', 'red'],
    [3.6, 'RESCUE ENGINEER WREN ........... DOCKING AT HUB'],
  ];

  async function runLoadTasks() {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    try {
      if (document.fonts && document.fonts.load) {
        await Promise.race([
          Promise.all([document.fonts.load('600 16px "Chakra Petch"'), document.fonts.load('500 14px "IBM Plex Sans"'), document.fonts.load('500 12px "IBM Plex Mono"')]),
          wait(2500),
        ]);
      }
    } catch (e) { /* fonts are optional */ }
    R.buildStars(); LS.done[0] = true; LS.status = 'Spin couplings answering';
    await wait(40);
    R.buildPlanet(); LS.done[1] = true; LS.status = 'Gas giant telemetry received';
    await wait(40);
    // Prove every chapter's first puzzle is solvable before we let anyone play.
    for (const ch of C.chapters) {
      const st = Lg.makeStation(ch.station);
      Lg.solve(st, ch.crewStart, ch.stages[0], { crewDefs, flags: {}, followers: ch.stages[0].followers });
    }
    LS.done[2] = true; LS.status = 'Route solver online';
  }

  function updateLoading(dt) {
    const sp = LS.skip ? 3 : 1;
    LS.elapsed += dt * sp;
    const e = LS.elapsed;
    LS.rings.forEach((r, i) => {
      if (r.locking) {
        r.lp = Math.min(1, r.lp + (dt * sp) / 0.75);
        r.angle = r.a0 + (r.a1 - r.a0) * easeOutBack(r.lp);
        if (r.lp >= 1) { r.locking = false; r.locked = true; r.lockT = G.t; r.angle = r.a1; }
        return;
      }
      if (r.locked) return;
      r.angle += r.speed * dt * (1 + 0.3 * Math.sin(G.t * 0.7 + i));
      if (LS.done[i] && e >= LS.minT[i]) {
        const dir = Math.sign(r.speed);
        r.locking = true; r.lp = 0; r.a0 = r.angle;
        r.a1 = dir > 0 ? Math.ceil((r.angle + 0.8) / TAU) * TAU : Math.floor((r.angle - 0.8) / TAU) * TAU;
      }
    });
    const lockedN = LS.rings.filter(r => r.locked).length;
    const goal = (LS.done.filter(Boolean).length + lockedN) / 6;
    LS.progress += (goal - LS.progress) * Math.min(1, dt * 5);
    if (LS.phase === 'spin' && lockedN === 3) { LS.phase = 'beam'; LS.phaseT = e; LS.status = 'All rings aligned'; }
    if (LS.phase === 'beam') {
      const q = e - LS.phaseT;
      LS.beam = clamp(q / 0.45, 0, 1);
      LS.hub = clamp((q - 0.4) / 0.35, 0, 1);
      LS.wave = clamp((q - 0.5) / 1.3, 0, 1.2);
      LS.expand = clamp((q - 0.75) / 1.3, 0, 1);
      LS.bgAlpha = easeInOut(clamp((q - 0.6) / 1.5, 0, 1));
      if (q > 2.2) { LS.phase = 'ready'; showPressStart(); }
    }
    LS.log = LOG.filter(l => e >= l[0]).map(l => {
      const n = Math.floor((e - l[0]) * 70);
      return { text: l[1].slice(0, n), red: l[2] === 'red' && n > l[1].length, dim: l[2] === 'dim' };
    });
  }

  function showPressStart() {
    $('#skip-hint').classList.add('hidden');
    $('#title-screen').classList.remove('hidden');
    $('#title-screen').classList.add('pre');
    $('#press-start').classList.remove('hidden');
  }

  function begin() {
    if (G.scene !== 'loading' || LS.phase !== 'ready') return;
    A.init(); applySettings();
    A.play('boot'); A.startMusic('title');
    $('#press-start').classList.add('hidden');
    $('#title-screen').classList.remove('pre');
    G.scene = 'title';
    buildTitleMenu();
    const first = $('#title-menu button'); if (first) first.focus({ preventScroll: true });
  }

  /* ==========================================================
   * TITLE
   * ========================================================== */
  function makeDeco() {
    const st = Lg.makeStation(C.chapters[2].station);
    st.rings.forEach(r => r.consumers.forEach(c => { c.hidden = false; }));
    G.deco = { st, vis: [0.35, 2.6, 5.15], speeds: [0.07, -0.11, 0.17] };
  }
  function decoLayout() {
    const wide = R.W > 900;
    R.layout(3, { cx: wide ? R.W * 0.67 : R.W / 2, cy: R.H * (wide ? 0.52 : 0.56), top: 0, bottom: 0, wFrac: wide ? 0.3 : 0.44, scale: wide ? 1 : 0.92 });
  }
  function drawDeco(t, dt, alpha) {
    if (!G.deco) makeDeco();
    const D = G.deco;
    decoLayout();
    D.vis = D.vis.map((v, k) => v + D.speeds[k] * dt);
    const target = D.vis.map(v => Math.round(v));
    D.st.rings.forEach((r, k) => { r.rot = Lg.mod(target[k], 8); });
    const power = Lg.computePower(D.st);
    const wide = R.W > 900;
    R.drawStation({ st: D.st, power, vis: D.vis, target, labels: false, alpha: alpha * (wide ? 1 : 0.4), revealedHidden: true, selected: -1, hover: -1, crewDraw: [] }, t);
  }

  function buildTitleMenu() {
    const items = [];
    const finished = save.done[2];
    if (save.started && !finished) items.push(['continue', 'Continue', `Chapter ${save.chapter + 1}`, true]);
    items.push(['new', 'New game', finished ? 'Play the rescue again' : 'Start from the beginning', !save.started || finished]);
    items.push(['chapters', 'Chapters', 'Jump to any chapter']);
    items.push(['howto', 'How to play', 'Controls and rules']);
    items.push(['options', 'Options', 'Sound, motion, text size']);
    items.push(['about', 'Behind the game', 'Science, ideas and credits']);
    $('#title-menu').innerHTML = items.map(([id, label, sub, primary]) => `<button data-act="${id}" class="${primary ? 'primary' : ''}">${esc(label)} <small>${esc(sub)}</small></button>`).join('');
  }

  function titleAction(act) {
    A.play('ui');
    if (act === 'continue') enterGame(save.chapter);
    else if (act === 'new') { save = freshSave(); persist(); enterGame(0); }
    else if (act === 'chapters') chaptersModal();
    else if (act === 'howto') howToModal();
    else if (act === 'options') optionsModal();
    else if (act === 'about') aboutModal();
  }

  function enterGame(i) {
    closeModal();
    $('#title-screen').classList.add('hidden');
    $('#ending').classList.add('hidden');
    G.scene = 'play';
    startChapter(i);
  }

  /* ==========================================================
   * CHAPTERS AND STAGES
   * ========================================================== */
  function ensureLevelFor(i) {
    const min = i + 1;
    if (save.level < min) {
      save.points += min - save.level;
      save.level = min;
      save.xp = Math.max(save.xp, C.levels[min - 1]);
      persist();
    }
  }

  function startChapter(i) {
    const ch = C.chapters[i];
    G.ch = ch; G.chIdx = i; save.chapter = i; save.started = true;
    ensureLevelFor(i);
    persist();
    G.st = Lg.makeStation(ch.station);
    G.crew = JSON.parse(JSON.stringify(ch.crewStart));
    G.team = ch.team.slice();
    G.known = {};
    for (const id in G.crew) G.known[id] = !!C.crew[id].known;
    for (const id of G.team) G.known[id] = true;
    G.flags = {};
    G.revealedHidden = save.stats.per >= 2;
    G.discovered = new Set();
    G.vis = G.st.rings.map(r => r.rot); G.target = G.vis.slice(); G.vel = G.vis.map(() => 0); G.settling = G.vis.map(() => false);
    G.lights = G.st.rings.map(() => []); G.lightWave = null; G.beam = null; G.flash = 0; G.pulse = {};
    G.movers = []; G.moving = new Set(); G.busy = 0; G.stageDone = false; G.cinematic = false; G.hint = null; G.fail = null;
    G.chTurns = 0; G.chPar = 0; G.chHints = 0; G.selected = 0; G.stage = null;
    G.power = Lg.computePower(G.st);
    G.connCount = Lg.connections(G.st).filter(c => c.aligned && !c.sealed).length;
    initWater();
    G.nextLightning = G.t + 2;
    hideTip();
    $('#hud').classList.remove('hidden');
    $('#launch-btn').classList.add('hidden');
    $('#chapter-tag').innerHTML = `Chapter ${ch.num} · <b>${esc(ch.title)}</b>`;
    $('#objectives').innerHTML = `<h2><span>Objectives</span></h2><ul><li><span class="box"></span><span>Listen to the station</span></li></ul>`;
    renderReserve(true); renderPlayer(); renderRingPad(); $('#crew-bar').innerHTML = '';
    if (A.ready) A.startMusic(ch.storm ? 'storm' : 'calm');
    const go = () => chapterCard(ch, () => runDialogue(ch.intro, () => startStage(0)));
    if (save.points > 0 && Object.values(save.stats).some(v => v < MAX_STAT)) levelUpFlow(go, true); else go();
  }

  function startStage(idx) {
    G.stageIdx = idx; G.stage = G.ch.stages[idx];
    G.stageDone = false; G.turns = 0; G.hints = 0; G.hint = null;
    const r = Lg.solve(G.st, G.crew, G.stage, solveCtx());
    G.par = r ? r.cost : 0;
    G.reserveMax = G.par + 6 + 4 * (save.stats.eng - 1);
    G.reserve = G.reserveMax;
    G.snapshot = snapshot();
    G.power = Lg.computePower(G.st);
    renderCrew(); renderObjectives(); renderReserve(); renderRingPad(); updateLaunch();
    const first = { '1a': 'drag', '1b': 'rules', '2a': 'ability', '3': 'order' }[G.stage.id];
    if (first) setTimeout(() => showTip(first), 400);
    if (G.stage.id === '2a' && G.revealedHidden) setTimeout(() => showTip('hiddenSeen'), 6000);
    checkStage();
  }

  function snapshot() {
    return { rots: G.st.rings.map(r => r.rot), jam: G.st.rings.map(r => r.jammed), crew: JSON.parse(JSON.stringify(G.crew)) };
  }

  function resetStage(silentToast) {
    if (!G.stage || G.stageDone || G.busy || G.dlg || G.cinematic || G.scene !== 'play') return;
    const s = G.snapshot;
    G.st.rings.forEach((r, k) => {
      let d = Lg.mod(s.rots[k] - r.rot, 8); if (d > 4) d -= 8;
      G.target[k] += d; r.rot = s.rots[k]; r.jammed = s.jam[k]; if (d) G.settling[k] = true;
    });
    G.crew = JSON.parse(JSON.stringify(s.crew));
    G.reserve = G.reserveMax; G.turns = 0; G.hint = null;
    A.play('turn');
    onStateChanged(true);
    renderReserve();
    if (!silentToast) toast('Deck reset to the start of this stage. Reserve refilled.');
  }

  /* ---------- turning rings ---------- */
  function turnRing(k, dir, fromDrag) {
    if (!canAct() || k < 0 || k >= G.st.rings.length) return false;
    const ring = G.st.rings[k];
    if (ring.jammed) {
      G.shake = { k, t0: G.t }; A.play('blocked');
      toast('That ring is clamped. Imani can release it.', 'warn'); showTip('ability'); highlightCard('imani');
      return false;
    }
    if (G.reserve <= 0) { reserveEmpty(); return false; }
    ring.rot = Lg.mod(ring.rot + dir, 8);
    G.target[k] += dir; G.settling[k] = true;
    G.reserve--; G.turns++; save.totals.turns++;
    A.play('turn');
    if (G.stage && G.stage.id === '1a') showTip('bridge');
    onStateChanged();
    renderReserve();
    if (G.reserve === 0 && !G.stageDone) {
      setTimeout(() => {
        if (G.stageDone || G.reserve > 0 || G.scene !== 'play') return;
        const r = Lg.solve(G.st, G.crew, G.stage, solveCtx(), { limit: 60000 });
        if (!r || r.cost > 0) reserveEmpty();
      }, 700);
    }
    return true;
  }

  function reserveEmpty() {
    if (G.modal) return;
    A.play('blocked');
    openModal(`<h2>Reserve empty</h2><p class="sub">Life support needs a moment to recover.</p>
      <p>Every turn draws on the reserve. The deck will reset to where this stage began, with a full reserve.</p>
      <p><strong>Tip:</strong> watch the route preview by hovering a crew card, or press <strong>H</strong> for a hint. Neither costs anything.</p>
      <div class="row"><button class="btn go" data-act="reset">Reset the deck</button></div>`,
    { reset: () => { closeModal(); resetStage(true); } });
  }

  function select(k) {
    G.selected = clamp(k, 0, G.st.rings.length - 1);
    renderRingPad();
  }

  /* ---------- state changes: power, alignment, objectives ---------- */
  function onStateChanged(silent) {
    const prev = G.power ? G.power.on : {};
    G.power = Lg.computePower(G.st);
    if (!silent) {
      for (const id in G.power.on) {
        if (prev[id] === undefined || G.power.on[id] === prev[id]) continue;
        const p = consumerXY(id);
        if (G.power.on[id]) { A.play('powerOn'); G.pulse[id] = G.t; if (p) R.spark(p.x, p.y, '#5ef0ff', 16, 90); }
        else A.play('powerOff');
      }
      const cc = Lg.connections(G.st).filter(c => c.aligned && !c.sealed).length;
      if (cc > G.connCount) setTimeout(() => A.play('align'), 120);
      G.connCount = cc;
      G.st.rings.forEach((r, k) => r.conduits.forEach(c => {
        if (!c.hidden || !G.power.live[k][Lg.absOf(r, c.s)]) return;
        const key = k + ':' + c.s;
        if (!G.discovered.has(key)) { G.discovered.add(key); if (!G.revealedHidden) setTimeout(() => showTip('hidden'), 500); }
      }));
      checkGravity();
    } else {
      G.connCount = Lg.connections(G.st).filter(c => c.aligned && !c.sealed).length;
    }
    G.hint = null;
    renderObjectives(); renderRingPad(); refreshCrew(); updateLaunch();
    if (G.stage && G.stage.id === '1a') {
      const g = stageGoalFor('wren');
      if (g && Lg.findPath(G.st, G.power, Lg.crewNode(G.st, G.crew.wren), targetNode(g), crewDefs.wren)) showTip('send');
    }
    checkStage();
  }

  function checkGravity() {
    G.st.rings.forEach((r, k) => {
      if (!r.despun) return;
      if (Lg.gravityOf(G.st, G.power, k) > 0 && !G.flags.gravityRestored) {
        G.flags.gravityRestored = true;
        G.lightWave = { t0: G.t, k, lit: {} };
        A.play('spinUp');
        setTimeout(() => A.play('water'), 650);
        toast('Spin motor online. Gravity is coming back to the greenhouse.', 'good');
      }
    });
  }

  function checkStage() {
    if (!G.stage || G.stageDone) return;
    if (G.stage.goals.every(goalMet)) completeStage();
  }

  /* ---------- sending crew ---------- */
  function sendCrew(id) {
    if (!canAct()) return;
    const goal = stageGoalFor(id);
    if (!goal || goalMet(goal)) return;
    const bad = Lg.constraintsOk(G.st, G.power, G.crew, G.stage);
    if (bad) { A.play('blocked'); toast(`Hold on: ${bad.label.charAt(0).toLowerCase() + bad.label.slice(1)}.`, 'warn'); return; }
    const from = Lg.crewNode(G.st, G.crew[id]);
    const to = targetNode(goal);
    const path = Lg.findPath(G.st, G.power, from, to, crewDefs[id]);
    if (!path) { failMove(id, Lg.diagnose(G.st, G.power, from, to, crewDefs[id])); return; }
    hideTip();
    A.play('send');
    G.busy++;
    const followers = (G.stage.followers || []).filter(f => G.crew[f] && Lg.crewNode(G.st, G.crew[f]) === from);
    startMove(id, path, { extra: [id], onDone: () => { G.busy--; arrive(id, to); } });
    followers.forEach(f => startMove(f, path, { delay: 0.35, extra: [id, f], onDone: () => { G.crew[f] = Lg.posFromNode(G.st, to); refreshCrew(); } }));
  }

  function sendFirst() {
    const pending = (G.stage ? G.stage.goals : []).filter(g => g.type === 'at' && !goalMet(g)).map(g => g.crew);
    if (!pending.length) { if (!$('#launch-btn').classList.contains('hidden')) launch(); return; }
    sendCrew(pending.includes(G.previewId) ? G.previewId : pending[0]);
  }

  function startMove(id, path, opts) {
    opts = opts || {};
    const hubP = hubPos(id, opts.extra || [id]);
    const segs = [];
    for (let i = 1; i < path.length; i++) {
      const pts = R.pathPoints(G.st, G.vis, [path[i - 1], path[i]], hubP);
      const k = Lg.ringOfNode(G.st, path[i]);
      const g = k === 'hub' ? 0 : Lg.gravityOf(G.st, G.power, k);
      segs.push({ pts, len: polyLen(pts), sp: speedOf(id, g) });
    }
    return pushMover({ id, segs, delay: opts.delay || 0, hold: opts.hold || 0, onArrive: opts.onArrive, onDone: opts.onDone, pos: R.nodeXY(G.st, G.vis, path[0], hubP) });
  }
  function pushMover(m) { m.si = 0; m.d = 0; m.face = 0; G.movers.push(m); G.moving.add(m.id); return m; }

  function updateMovers(dt) {
    for (const m of G.movers.slice()) {
      if (m.delay > 0) { m.delay -= dt; continue; }
      if (m.si < m.segs.length) {
        m.d += R.L.R * 0.9 * m.segs[m.si].sp * dt;
        while (m.si < m.segs.length && m.d >= m.segs[m.si].len) { m.d -= m.segs[m.si].len; m.si++; A.play('step'); }
        if (m.si < m.segs.length) {
          const p = pointAlong(m.segs[m.si].pts, m.d);
          if (m.pos) m.face = clamp((p.x - m.pos.x) * 0.6, -1, 1);
          m.pos = p;
        } else if (m.segs.length) { const last = m.segs[m.segs.length - 1]; m.pos = last.pts[last.pts.length - 1]; }
        continue;
      }
      if (!m.arrived) { m.arrived = true; if (m.onArrive) m.onArrive(); }
      if (m.hold > 0) { m.hold -= dt; continue; }
      G.movers.splice(G.movers.indexOf(m), 1);
      if (!G.movers.some(o => o.id === m.id)) G.moving.delete(m.id);
      if (m.onDone) m.onDone();
    }
  }

  function arrive(id, toNode) {
    G.crew[id] = Lg.posFromNode(G.st, toNode);
    const p = crewXY(id);
    R.spark(p.x, p.y, C.crew[id].color, 20, 80);
    A.play('arrive');
    toastCrew(id, C.arrivals[id]);
    refreshCrew(); renderObjectives(); updateLaunch();
    checkStage();
  }

  function failMove(id, dg) {
    const from = Lg.crewNode(G.st, G.crew[id]);
    const msgs = C.blocked[id] || {};
    const msg = msgs[dg.reason] || msgs.noroute || 'No route yet.';
    const mark = node => {
      const p = R.nodeXY(G.st, G.vis, node, hubPos(id, [id]));
      G.fail = { x: p.x, y: p.y, t0: G.t };
      A.play('blocked');
      toastCrew(id, msg);
      if (dg.reason !== 'noroute' && !G.known[id]) {
        G.known[id] = true; refreshCrew();
        setTimeout(() => toast(`Learned: ${SHORT[id]}'s needs are now on their card.`, 'good'), 900);
      }
      if (G.stage.id === '2b') showTip('longway');
    };
    const markNode = dg.blockedAt !== undefined ? dg.blockedAt : dg.stuck;
    const p2 = dg.stuck !== from ? Lg.findPath(G.st, G.power, from, dg.stuck, crewDefs[id]) : null;
    if (!p2 || p2.length < 2) { mark(markNode); return; }
    G.busy++;
    startMove(id, p2, {
      hold: 0.8, onArrive: () => mark(markNode),
      onDone: () => startMove(id, p2.slice().reverse(), { onDone: () => { G.busy--; } }),
    });
  }

  /* ---------- abilities ---------- */
  function useAbility(id) {
    if (!canAct()) return;
    if (id === 'imani') {
      const u = (G.stage.unjam || []).find(x => x.by === 'imani' && G.st.rings[x.ring].jammed);
      if (!u) return;
      hideTip();
      G.busy++; A.play('send');
      const start = hubPos('imani'), r = R.L.rings[u.ring];
      const clampPt = R.polar(r.inner + r.band * 0.5, R.ang(1));
      const out = [start, R.polar(R.L.hub * 0.95, R.ang(0.6)), clampPt];
      pushMover({
        id: 'imani', segs: [{ pts: out, len: polyLen(out), sp: C.crew.imani.speed.zero }], delay: 0, hold: 0.25,
        onArrive: () => {
          G.st.rings[u.ring].jammed = false;
          A.play('clamp');
          for (let i = 0; i < 4; i++) { const p = R.polar(r.mid, R.ang(i * 2 + 1)); R.spark(p.x, p.y, '#ffd166', 14, 90); }
          toastCrew('imani', 'Clamp released. That ring is all yours.');
        },
        onDone: () => {
          const back = out.slice().reverse();
          pushMover({ id: 'imani', segs: [{ pts: back, len: polyLen(back), sp: C.crew.imani.speed.zero }], onDone: () => { G.busy--; onStateChanged(); setTimeout(() => showTip('power'), 300); } });
        },
      });
    } else if (id === 'hana') {
      if (G.revealedHidden) return;
      G.revealedHidden = true;
      A.play('reveal');
      G.st.rings.forEach((r, k) => r.conduits.forEach(c => {
        if (!c.hidden) return;
        const p = R.polar(R.L.rings[k].mid, R.ang(c.s + G.vis[k]));
        R.spark(p.x, p.y, '#5ef0ff', 14, 60);
      }));
      toastCrew('hana', '[signs] Two hidden conduits. I marked them for you.');
      refreshCrew();
    }
  }

  /* ---------- launch (chapter 3) ---------- */
  function updateLaunch() {
    const btn = $('#launch-btn');
    const has = G.stage && G.stage.goals.some(g => g.type === 'launched');
    if (!has || G.stageDone || G.flags.launched || G.cinematic) { btn.classList.add('hidden'); return; }
    const ready = G.stage.goals.filter(g => g.type !== 'launched').every(goalMet);
    btn.classList.toggle('hidden', !ready);
  }
  function launch() {
    if (!canAct()) return;
    if (!G.stage.goals.filter(g => g.type !== 'launched').every(goalMet)) return;
    const bad = Lg.constraintsOk(G.st, G.power, G.crew, G.stage);
    if (bad) { toast(`Hold on: ${bad.label.toLowerCase()}.`, 'warn'); return; }
    G.cinematic = true; hideTip();
    $('#launch-btn').classList.add('hidden');
    const p = consumerXY('beacon');
    G.beam = { t0: G.t };
    A.play('launch');
    G.flash = settings.reduce ? 0.06 : 0.3;
    if (p) R.spark(p.x, p.y, '#ffd166', 40, 160);
    setTimeout(() => { G.flags.launched = true; G.cinematic = false; renderObjectives(); checkStage(); }, 3300);
  }

  /* ---------- hints ---------- */
  function giveHint() {
    if (!canAct()) return;
    const r = Lg.solve(G.st, G.crew, G.stage, solveCtx());
    G.hints++; save.totals.hints++;
    A.play('hint');
    if (!r || !r.actions.length) { toast('No route from here. Reset the deck and try again.', 'warn'); return; }
    const a = r.actions[0];
    if (a.type === 'turn') {
      G.hint = { type: 'turn', ring: a.ring, dir: a.dir };
      select(a.ring);
      toast(`Hint: turn the ${RING_NAMES[a.ring].toLowerCase()} ring ${a.dir > 0 ? 'clockwise (E)' : 'counter-clockwise (Q)'}. ${r.cost} turn${r.cost === 1 ? '' : 's'} to go.`);
    } else if (a.type === 'send') { highlightCard(a.crew); toast(`Hint: the route is open. Send ${SHORT[a.crew]} now.`); }
    else if (a.type === 'unjam') { highlightCard('imani'); toast("Hint: use Imani's ability to release the clamp."); }
    else if (a.type === 'launch') { toast('Hint: everything is ready. Launch the beacon!'); }
  }
  function highlightCard(id) {
    const c = document.querySelector(`.card[data-id="${id}"]`);
    if (!c) return;
    c.classList.remove('hilite'); void c.offsetWidth; c.classList.add('hilite');
  }

  /* ---------- completing stages and chapters ---------- */
  function completeStage() {
    G.stageDone = true; G.hint = null; hideTip();
    G.chTurns += G.turns; G.chPar += G.par; G.chHints += G.hints;
    save.totals.par += G.par;
    updateLaunch();
    setTimeout(() => {
      A.play('complete');
      awardXP(50, 'Stage complete');
      if (G.turns <= G.par) setTimeout(() => awardXP(20, `At or under par (${G.turns}/${G.par} turns)`), 500);
      persist();
      setTimeout(() => runDialogue(G.stage.complete, () => {
        if (G.stageIdx + 1 < G.ch.stages.length) startStage(G.stageIdx + 1); else completeChapter();
      }), 900);
    }, 500);
  }

  function completeChapter() {
    awardXP(30, 'Chapter complete');
    save.done[G.chIdx] = true;
    save.chapter = Math.min(C.chapters.length - 1, G.chIdx + 1);
    persist();
    const notes = [
      'Imani is safe at the hub, and she knows every bolt of this station. Next: the Garden Wheel.',
      'Hana and the seed vault are safe. Teo is still out at the observatory. Next: the Observatory Wheel.',
      'Everyone aboard Halcyon is safe at the hub, and the rescue ship is on its way.',
    ];
    const last = G.chIdx === C.chapters.length - 1;
    openModal(`<h2>Chapter ${G.ch.num} complete</h2><p class="sub">${esc(G.ch.title)} · ${esc(G.ch.place)}</p>
      <div class="sumgrid">
        <div><small>Turns</small><b>${G.chTurns}</b></div><div><small>Par</small><b>${G.chPar}</b></div>
        <div><small>Hints</small><b>${G.chHints}</b></div><div><small>Level</small><b>${save.level}</b></div>
      </div>
      <p>${esc(notes[G.chIdx])}</p>
      <div class="row"><button class="btn go" data-act="next">${last ? 'See the ending' : 'Continue'}</button></div>`,
    { next: () => { closeModal(); if (last) showEnding(); else levelUpFlow(() => startChapter(G.chIdx + 1)); } });
  }

  function awardXP(n, why) {
    save.xp += n;
    toast(`+${n} XP · ${why}`, 'xp');
    A.play('xp');
    while (save.level < C.levels.length && save.xp >= C.levels[save.level]) {
      save.level++; save.points++;
      A.play('levelUp');
      toast(`Level ${save.level}! You'll choose a new skill at the end of this chapter.`, 'good');
    }
    renderPlayer(); persist();
  }

  function levelUpFlow(cb, jumping) {
    const canSpend = Object.values(save.stats).some(v => v < MAX_STAT);
    if (save.points <= 0 || !canSpend) { cb(); return; }
    const btns = Object.keys(STAT_INFO).map(k => {
      const s = STAT_INFO[k], v = save.stats[k], full = v >= MAX_STAT;
      return `<button data-act="pick" data-stat="${k}" ${full ? 'disabled' : ''}><b>${s.name}</b><em>Rank ${v} → ${full ? 'max' : v + 1}</em><span>${esc(s.long)}</span></button>`;
    }).join('');
    openModal(`<h2>Level ${save.level}</h2>
      <p class="sub">${jumping ? 'You are starting this chapter with the experience Wren would have earned. ' : ''}Choose a skill. Each one changes how you can solve the puzzles ahead. ${save.points > 1 ? `(${save.points} picks left)` : ''}</p>
      <div class="statpick">${btns}</div>`,
    { pick: b => { const k = b.dataset.stat; if (save.stats[k] >= MAX_STAT) return; save.stats[k]++; save.points--; persist(); A.play('levelUp'); renderPlayer(); closeModal(); toast(`${STAT_INFO[k].name} is now rank ${save.stats[k]}.`, 'good'); levelUpFlow(cb, jumping); } });
  }

  /* ---------- chapter card ---------- */
  function chapterCard(ch, cb) {
    const el = $('#chapter-card');
    el.innerHTML = `<div class="cc"><div class="num">Chapter ${ch.num}</div><h2>${esc(ch.title)}</h2><div class="place">${esc(ch.place)}</div><p>${esc(ch.blurb)}</p></div>`;
    el.classList.remove('hidden', 'out');
    A.play('reveal');
    let done = false;
    const finish = () => { if (done) return; done = true; el.classList.add('out'); setTimeout(() => { el.classList.add('hidden'); cb(); }, 500); };
    el.onclick = finish; G.cardFinish = finish;
    setTimeout(finish, 3400);
  }

  /* ==========================================================
   * DIALOGUE
   * ========================================================== */
  const D = { nodes: null, done: null, typing: false, full: '', shown: 0, cb: null, advance: null, who: 'cairn', choices: null, node: null };
  const dlgEl = () => $('#dialogue');

  function runDialogue(id, done) {
    const nodes = C.dialogues[id];
    if (!nodes) { if (done) done(); return; }
    G.dlg = true; D.nodes = nodes; D.done = done;
    hideTip();
    dlgEl().classList.remove('hidden');
    $('#hud').classList.add('talking');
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
    if (!n.text && n.choices) { setSpeaker('wren', n, true); $('.dlg-text').textContent = ''; showChoices(n); return; }
    setSpeaker(n.who, n);
    typeText(n.text, () => { if (n.choices) showChoices(n); else D.advance = () => (n.next ? playNode(n.next) : endDialogue()); });
  }

  function setSpeaker(who, n, reply) {
    const sp = C.speakers[who] || C.speakers.narrator;
    D.who = who;
    const el = dlgEl();
    el.classList.toggle('narrator', who === 'narrator');
    const tags = [];
    if (reply) tags.push('your reply');
    if (n.signing) tags.push('signing');
    if (n.radio) tags.push('radio');
    if (n.typed) tags.push('text panel');
    $('.dlg-name').innerHTML = sp.name ? `<span style="color:${sp.color}">${esc(sp.name)}</span> <small>${esc(sp.sub)}</small>${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}` : '';
    const tx = $('.dlg-text');
    tx.className = 'dlg-text' + (n.typed ? ' typed' : '') + (who === 'narrator' ? ' narr' : '') + (who === 'cairn' ? ' ai' : '');
    $('.dlg-choices').innerHTML = '';
    $('.dlg-next').style.visibility = 'hidden';
  }

  function typeText(text, cb) {
    D.full = text; D.shown = 0; D.typing = true; D.cb = cb; D.advance = null; D.blip = 0;
    $('.dlg-text').textContent = '';
  }

  function updateDialogue(dt) {
    if (!G.dlg) return;
    const cv = $('#portrait');
    if (!dlgEl().classList.contains('narrator')) {
      const dpr = R.dpr || 1, size = 104;
      if (cv.width !== Math.round(size * dpr)) { cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr); }
      const c2 = cv.getContext('2d'); c2.setTransform(dpr, 0, 0, dpr, 0, 0);
      R.drawPortrait(c2, size, D.who, G.t);
    }
    if (D.typing) {
      const prev = Math.floor(D.shown);
      D.shown += dt * (settings.reduce ? 200 : 62);
      const n = Math.min(D.full.length, Math.floor(D.shown));
      if (n !== prev) { $('.dlg-text').textContent = D.full.slice(0, n); D.blip += n - prev; if (D.blip >= 5) { D.blip = 0; A.play('blip'); } }
      if (n >= D.full.length) { D.typing = false; const cb = D.cb; D.cb = null; cb(); if (D.advance) $('.dlg-next').style.visibility = 'visible'; }
    }
  }

  function dlgAdvance() {
    if (!G.dlg) return;
    if (D.typing) { D.shown = D.full.length; return; }
    if (D.advance) { const f = D.advance; D.advance = null; A.play('ui'); f(); }
  }

  function showChoices(n) {
    D.choices = n.choices;
    $('.dlg-next').style.visibility = 'hidden';
    const box = $('.dlg-choices');
    box.innerHTML = n.choices.map((c, i) => {
      const ok = !c.req || save.stats[c.req.stat] >= c.req.min;
      const req = c.req ? `<span class="req ${ok ? 'ok' : 'no'}">${STAT_INFO[c.req.stat].abbr} ${c.req.min}</span>` : '';
      return `<button data-i="${i}" ${ok ? '' : 'disabled'} title="${ok ? '' : `Needs ${STAT_INFO[c.req.stat].name} ${c.req.min}`}"><kbd>${i + 1}</kbd><span>${esc(c.text)}</span>${req}</button>`;
    }).join('');
    const firstOk = box.querySelector('button:not([disabled])');
    if (firstOk) firstOk.focus({ preventScroll: true });
  }

  function pickChoice(i) {
    const n = D.node;
    if (!n || !n.choices || !D.choices) return;
    const c = n.choices[i];
    if (!c) return;
    if (c.req && save.stats[c.req.stat] < c.req.min) { A.play('blocked'); return; }
    D.choices = null;
    A.play('choice');
    $('.dlg-choices').innerHTML = '';
    if (n.choices.some(x => x.ask)) save.totals.askChances++;
    if (c.ask) save.totals.asks++;
    if (c.xp) awardXP(c.xp, c.ask ? 'You asked first' : 'Good call');
    if (c.set) Object.assign(G.flags, c.set);
    if (c.do) runActions(c.do);
    persist();
    playNode(c.next);
  }

  function endDialogue() {
    dlgEl().classList.add('hidden');
    $('#hud').classList.remove('talking');
    G.dlg = false;
    const d = D.done; D.done = null;
    if (G.scene === 'play') { renderObjectives(); refreshCrew(); renderRingPad(); updateLaunch(); }
    if (d) d();
  }

  function runActions(list) {
    for (const a of list) {
      if (a.reveal) { G.known[a.reveal] = true; refreshCrew(); toast(`${SHORT[a.reveal]}'s needs are now on their card.`, 'good'); }
      if (a.flag) G.flags[a.flag] = true;
      if (a.bypass) { G.st.bypass[a.bypass] = true; G.pulse[a.bypass] = G.t; A.play('powerOn'); onStateChanged(true); }
      if (a.event === 'unseal') {
        G.st.rings.forEach((r, k) => r.sealed.forEach(s => { const p = R.polar(R.L.rings[k].inner, R.ang(s + G.vis[k])); R.spark(p.x, p.y, '#7dffb2', 16, 70); }));
        G.st.rings.forEach(r => { r.sealed = []; });
        A.play('unseal'); onStateChanged(true);
      }
      if (a.event === 'revealBeacon') {
        G.st.rings.forEach(r => r.consumers.forEach(c => { if (c.id === 'beacon') c.hidden = false; }));
        G.pulse.beacon = G.t; A.play('reveal');
        const p = consumerXY('beacon'); if (p) R.spark(p.x, p.y, '#ffd166', 24, 90);
      }
      if (a.event === 'revealHidden') { if (!G.revealedHidden) { G.revealedHidden = true; A.play('reveal'); } refreshCrew(); }
    }
  }

  /* ==========================================================
   * HUD RENDERING
   * ========================================================== */
  function renderObjectives() {
    if (!G.stage || !G.power) return;
    const items = G.stage.goals.map(g => {
      const label = g.orFlag && G.flags[g.orFlag] && g.flagLabel ? g.flagLabel : g.label;
      const done = goalMet(g);
      return `<li class="${done ? 'done' : ''}"><span class="box">${done ? '✓' : ''}</span><span>${esc(label)}</span></li>`;
    });
    const rules = (G.stage.constraints || []).map(c => {
      const exempt = c.unlessAt && G.crew[c.unlessAt] && G.crew[c.unlessAt].k === 'hub';
      const ok = exempt || G.power.on[c.id];
      return `<li class="rule ${ok ? '' : 'broken'}"><span class="box">${ok ? '●' : '!'}</span><span>${esc(c.label)}${exempt ? ' (no longer needed)' : ok ? '' : ' (off now)'}</span></li>`;
    });
    $('#objectives').innerHTML = `<h2><span>Objectives</span><span>Stage ${G.stageIdx + 1} of ${G.ch.stages.length}</span></h2><ul>${items.join('')}${rules.join('')}</ul>
      <div class="par"><span>Turns ${G.turns}</span><span>Par ${G.par}</span></div>`;
  }

  function renderReserve(blank) {
    const n = blank ? 0 : G.reserveMax, left = blank ? 0 : G.reserve;
    const cells = n <= 40 ? Array.from({ length: n }, (_, i) => `<i class="${i >= left ? 'used' : ''}"></i>`).join('') : '';
    const cls = !blank && left === 0 ? 'empty' : left <= 3 ? 'low' : '';
    $('#reserve').innerHTML = `<div class="lbl"><span><span class="long">Life-support reserve</span><span class="short">Reserve</span></span><b>${left}/${n}</b></div><div class="cells ${cls}">${cells}</div>`;
  }

  function renderPlayer() {
    const lv = save.level, cur = C.levels[lv - 1] || 0, next = C.levels[lv] || cur + 200;
    const pct = clamp((save.xp - cur) / (next - cur), 0, 1) * 100;
    const stat = k => `<span class="stat ${save.stats[k] > 1 ? 'up' : ''}" title="${STAT_INFO[k].name}: ${STAT_INFO[k].short}">${STAT_INFO[k].abbr} <b>${save.stats[k]}</b></span>`;
    $('#player').innerHTML = `<div class="lbl"><span><span class="long">Wren · level ${lv}</span><span class="short">Level ${lv}</span></span><b>${save.xp} XP</b></div><div class="xpbar"><i style="width:${pct}%"></i></div><div class="stats">${stat('eng')}${stat('comms')}${stat('per')}</div>`;
  }

  function renderRingPad() {
    if (!G.st || !G.power) return;
    const rows = G.st.rings.map((r, k) => {
      const g = Lg.gravityOf(G.st, G.power, k);
      return `<button class="rp-ring ${G.selected === k ? 'sel' : ''} ${r.jammed ? 'jam' : ''}" data-k="${k}" aria-pressed="${G.selected === k}"><span>${k + 1} · ${RING_NAMES[k]}</span><small>${r.jammed ? 'clamped' : g.toFixed(2) + ' g'}</small></button>`;
    }).join('');
    $('#ring-pad').innerHTML = `<div class="rp-title">Rings</div>${rows}<div class="rp-row"><button class="rp-turn" data-dir="-1" aria-label="Turn the selected ring counter-clockwise (Q)">⟲</button><button class="rp-turn" data-dir="1" aria-label="Turn the selected ring clockwise (E)">⟳</button></div>`;
  }

  function crewCardIds() {
    const ids = Object.keys(G.crew);
    for (const id of G.team) if (!ids.includes(id)) ids.push(id);
    return ids;
  }

  function renderCrew() {
    const bar = $('#crew-bar');
    const ids = crewCardIds();
    bar.innerHTML = ids.map(id => `<div class="card" data-id="${id}"><canvas width="88" height="88" aria-hidden="true"></canvas><div><div class="nm">${esc(C.crew[id].name)}</div><div class="rl">${esc(C.crew[id].role)}</div></div><div class="status"></div><ul class="rules"></ul><div class="acts"></div></div>`).join('');
    ids.forEach(id => {
      const card = bar.querySelector(`.card[data-id="${id}"]`);
      const cv = card.querySelector('canvas');
      const dpr = R.dpr || 1;
      cv.width = Math.round(44 * dpr); cv.height = Math.round(44 * dpr);
      const c2 = cv.getContext('2d'); c2.setTransform(dpr, 0, 0, dpr, 0, 0);
      R.drawPortrait(c2, 44, id, 0.3);
      card.addEventListener('mouseenter', () => { G.previewId = id; });
      card.addEventListener('mouseleave', () => { if (G.previewId === id) G.previewId = null; });
      card.addEventListener('focusin', () => { G.previewId = id; });
      card.addEventListener('focusout', () => { if (G.previewId === id) G.previewId = null; });
    });
    refreshCrew();
  }

  function rulesHTML(id) {
    const d = C.crew[id];
    if (!G.known[id]) return '<li class="unknown"><i>?</i><span>Needs unknown. Ask them, or watch what happens.</span></li>';
    const r = d.rules, out = [];
    out.push(`<li><i>⇵</i><span>${r.climbG >= C.ANY ? 'Ladders: any gravity' : `Ladders: only below ${r.climbG} g`}</span></li>`);
    if (r.maxG < C.ANY) out.push(`<li><i>◎</i><span>Max gravity: ${r.maxG} g</span></li>`);
    out.push(`<li><i>✦</i><span>${d.speed.zero >= 2 ? 'Zero g: fastest aboard' : d.speed.zero < 0.9 ? 'Zero g: slow, still learning' : 'Zero g: comfortable'}</span></li>`);
    if (d.notes[0]) out.push(`<li><i>·</i><span>${esc(d.notes[0])}</span></li>`);
    return out.join('');
  }

  function refreshCrew() {
    if (!G.stage) return;
    document.querySelectorAll('#crew-bar .card').forEach(card => {
      const id = card.dataset.id;
      const pos = G.crew[id];
      const st = card.querySelector('.status');
      if (!pos || pos.k === 'hub') {
        st.textContent = G.crew[id] ? 'Safe at the hub' : 'At the hub with you';
        st.className = 'status safe';
      } else {
        const g = Lg.gravityOf(G.st, G.power, pos.k);
        const follow = (G.stage.followers || []).includes(id);
        st.textContent = follow ? `Escorting · ${G.st.rings[pos.k].name}` : `${G.st.rings[pos.k].name} · ${g <= 0.001 ? '0 g' : g.toFixed(2) + ' g'}`;
        st.className = 'status';
      }
      card.querySelector('.rules').innerHTML = rulesHTML(id);
      const acts = [];
      const goal = stageGoalFor(id);
      if (goal && !goalMet(goal)) acts.push(`<button class="btn go" data-send="${id}">Send ${esc(SHORT[id])}</button>`);
      if (id === 'imani' && (G.stage.unjam || []).some(u => G.st.rings[u.ring].jammed)) acts.push(`<button class="btn ab" data-ability="imani">${esc(C.crew.imani.ability.label)}</button>`);
      if (id === 'hana' && G.team.includes('hana') && !G.revealedHidden && G.st.rings.some(r => r.conduits.some(c => c.hidden))) acts.push(`<button class="btn ab" data-ability="hana">${esc(C.crew.hana.ability.label)}</button>`);
      card.querySelector('.acts').innerHTML = acts.join('');
      card.querySelector('.acts').style.display = acts.length ? '' : 'none';
    });
  }

  /* ==========================================================
   * MODALS
   * ========================================================== */
  let modalHandlers = {}, modalEsc = null;
  function openModal(html, handlers, esc_) {
    G.modal = true;
    modalHandlers = handlers || {}; modalEsc = esc_ || null;
    const layer = $('#modal-layer'), m = layer.querySelector('.modal');
    m.innerHTML = html;
    layer.classList.remove('hidden');
    const f = m.querySelector('button:not([disabled]), input');
    if (f) f.focus({ preventScroll: true });
  }
  function closeModal() { $('#modal-layer').classList.add('hidden'); G.modal = false; modalEsc = null; }
  $('#modal-layer').addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (b && modalHandlers[b.dataset.act]) { A.play('ui'); modalHandlers[b.dataset.act](b); return; }
    if (e.target.id === 'modal-layer' && modalEsc) modalEsc();
  });

  const backTo = () => { closeModal(); if (G.scene === 'play' && G.stage) pauseMenu(); };

  function howToModal() {
    openModal(`<h2>How to play</h2><p class="sub">Halcyon's rings are out of line. Turn them so every person aboard has a route that works for them.</p>
      <div class="howto">
        <div><b>Turn the rings</b><span>Drag a ring, click it, or pick one with 1–3 and turn it with Q and E. Each turn uses one unit of life-support reserve.</span></div>
        <div><b>Line up doorways</b><span>A doorway connects when it lines up with a door on the next ring. Connected doors become bridges: gold ladders and green ramps.</span></div>
        <div><b>Gravity</b><span>The station spins to make gravity. The outer deck feels like Earth (1 g). Decks nearer the hub are lighter, and the hub is weightless.</span></div>
        <div><b>Everyone moves differently</b><span>Each crew card shows which routes work for that person. If you don't know yet, ask them, or watch what happens when you send them.</span></div>
        <div><b>Power</b><span>Reactor power flows out of the hub through conduits that line up. A system glows when power reaches it.</span></div>
        <div><b>Skills</b><span>Level up to raise Engineering, Comms or Perception. Each one opens different ways to solve the puzzles.</span></div>
      </div>
      <h3>Keys</h3>
      <div class="keys"><kbd>Drag</kbd> turn a ring · <kbd>1</kbd>–<kbd>3</kbd> pick a ring · <kbd>Q</kbd> <kbd>E</kbd> or <kbd>←</kbd> <kbd>→</kbd> turn it · <kbd>Space</kbd> send crew · <kbd>H</kbd> hint · <kbd>R</kbd> reset stage · <kbd>M</kbd> sound · <kbd>Esc</kbd> menu</div>
      <p>Hovering a crew card previews their route. Hints and resets are free. Finish at or under par for bonus XP.</p>
      <div class="row"><button class="btn" data-act="back">Back</button></div>`, { back: backTo }, backTo);
  }

  function optionsModal() {
    openModal(`<h2>Options</h2><p class="sub">Saved in this browser.</p>
      <div class="opt"><label for="o-sfx">Sound effects</label><input id="o-sfx" type="range" min="0" max="1" step="0.05" value="${settings.sfx}"></div>
      <div class="opt"><label for="o-music">Music</label><input id="o-music" type="range" min="0" max="1" step="0.05" value="${settings.music}"></div>
      <div class="opt"><label for="o-mute">Mute everything<small>Shortcut: M</small></label><input id="o-mute" type="checkbox" ${settings.muted ? 'checked' : ''}></div>
      <div class="opt"><label for="o-reduce">Reduce motion and flashes<small>Softer lightning, no screen flashes, faster text</small></label><input id="o-reduce" type="checkbox" ${settings.reduce ? 'checked' : ''}></div>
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
      <h3>The science</h3>
      <p><strong>Spin gravity.</strong> A spinning station pushes everything outward, and that push feels like gravity. It grows with distance from the centre (a = ω²r). In Spinward the outer deck is 1 g, the middle deck 0.72 g, the inner deck 0.45 g and the hub is weightless. The game calculates those numbers from the size of each ring. Real designs dock ships at the hub for the same reason: it barely moves.</p>
      <p><strong>Alarms everyone can notice.</strong> Real buildings pair sirens with flashing strobe lights so Deaf and hard-of-hearing people get the warning too. Halcyon's alarm was sound only.</p>
      <h3>The idea</h3>
      <p>The social model of disability says barriers come from how places are designed, not from people's bodies. A ladder in full gravity is a barrier for Imani. In zero g she is the fastest person aboard. In Spinward you never change the people. You change the station.</p>
      <p>Spaceflight is starting to think this way too. In 2022 the European Space Agency selected John McFall, a Paralympic sprinter who uses a prosthetic leg, for a study on flying astronauts with physical disabilities. Since 2021 the nonprofit AstroAccess has flown disabled people on zero-gravity flights to show how spacecraft can be designed for everyone.</p>
      <h3>Credits and licences</h3>
      <ul>
        <li>Design, story, code, art and sound: original work. All art is drawn in code and all sound is synthesized live in the browser. The game uses no image files, audio files or third-party code libraries.</li>
        <li>Fonts: Chakra Petch, IBM Plex Sans and IBM Plex Mono, used under the SIL Open Font License 1.1 and served by Google Fonts.</li>
      </ul>
      <h3>Sources</h3>
      <ul>
        <li>European Space Agency: the 2022 astronaut selection and the Fly! feasibility study (esa.int).</li>
        <li>AstroAccess: zero-gravity flights with disabled ambassadors (astroaccess.org).</li>
        <li>NASA: artificial gravity and rotating space habitat studies (nasa.gov).</li>
      </ul>
      <div class="row"><button class="btn" data-act="back">Back</button></div>`, { back: () => { closeModal(); if (G.scene === 'play' && G.stage) pauseMenu(); } }, backTo);
  }

  function chaptersModal() {
    const btns = C.chapters.map((ch, i) => `<button data-act="go" data-i="${i}"><span class="n">${ch.num}</span><b>${esc(ch.title)}</b><span>${esc(ch.place)} · ${esc(ch.blurb)}${save.done[i] ? ' · Completed' : ''}</span></button>`).join('');
    openModal(`<h2>Chapters</h2><p class="sub">Every chapter is unlocked. Jumping ahead starts you at the right level, with skill points to spend.</p>
      <div class="chgrid">${btns}</div><div class="row"><button class="btn" data-act="back">Back</button></div>`,
    { go: b => enterGame(+b.dataset.i), back: backTo }, backTo);
  }

  function pauseMenu() {
    if (G.scene !== 'play') return;
    openModal(`<h2>Paused</h2><p class="sub">Chapter ${G.ch.num} · ${esc(G.ch.title)}</p>
      <div class="row" style="flex-direction:column">
        <button class="btn go" data-act="resume">Resume</button>
        <button class="btn" data-act="restart">Restart this stage</button>
        <button class="btn" data-act="howto">How to play</button>
        <button class="btn" data-act="options">Options</button>
        <button class="btn" data-act="chapters">Chapters</button>
        <button class="btn" data-act="quit">Quit to title</button>
      </div>`,
    {
      resume: closeModal,
      restart: () => { closeModal(); resetStage(); },
      howto: howToModal, options: optionsModal, chapters: chaptersModal,
      quit: () => { closeModal(); toTitle(); },
    }, closeModal);
  }

  function toTitle() {
    G.scene = 'title'; G.stage = null; G.dlg = false;
    $('#dialogue').classList.add('hidden'); $('#hud').classList.remove('talking');
    $('#hud').classList.add('hidden'); $('#ending').classList.add('hidden'); $('#chapter-card').classList.add('hidden');
    $('#title-screen').classList.remove('hidden', 'pre');
    buildTitleMenu();
    if (A.ready) A.startMusic('title');
  }

  /* ==========================================================
   * ENDING
   * ========================================================== */
  function showEnding() {
    G.scene = 'ending'; G.endT = G.t; G.beam = null;
    G.team = ['imani', 'hana', 'teo', 'penn']; G.crew = {};
    $('#hud').classList.add('hidden');
    if (A.ready) A.startMusic('title');
    const t = save.totals;
    const asks = t.askChances ? `<p>You asked people what they needed <strong>${t.asks}</strong> time${t.asks === 1 ? '' : 's'}, out of ${t.askChances} chance${t.askChances === 1 ? '' : 's'}.</p>` : '';
    $('#ending').innerHTML = `<div class="ew"><div class="kicker">Rescue complete</div>
      <h2>Every person aboard had a route. The station just had to be turned.</h2>
      <p>Imani, Hana, Teo and Dr. Penn are aboard the Kestrel. CAIRN now computes a route for every person on Halcyon, and every alarm flashes as well as sounds.</p>
      ${asks}
      <div class="sumgrid" style="margin-top:14px">
        <div><small>Level</small><b>${save.level}</b></div><div><small>Total XP</small><b>${save.xp}</b></div>
        <div><small>Ring turns</small><b>${t.turns}</b></div><div><small>Hints</small><b>${t.hints}</b></div>
      </div>
      <div class="row"><button class="btn go" data-end="about">Behind the game</button><button class="btn" data-end="chapters">Chapters</button><button class="btn" data-end="title">Title screen</button></div></div>`;
    $('#ending').classList.remove('hidden');
  }
  $('#ending').addEventListener('click', e => {
    const b = e.target.closest('[data-end]'); if (!b) return;
    A.play('ui');
    if (b.dataset.end === 'about') aboutModal();
    else if (b.dataset.end === 'chapters') chaptersModal();
    else toTitle();
  });

  function drawShip(t) {
    const ctx = R.ctx(), L = R.L;
    const q = easeInOut(clamp((t - G.endT) / 7, 0, 1));
    const sx = R.W + 120, sy = L.cy - L.R * 0.9;
    const x = sx + (L.cx - sx) * q, y = sy + (L.cy - sy) * q;
    const s = Math.max(14, L.R * 0.09) * (1 - q * 0.35);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(L.cy - sy, L.cx - sx));
    const g = ctx.createRadialGradient(-s * 1.2, 0, 0, -s * 1.2, 0, s * 1.6);
    g.addColorStop(0, `rgba(255,200,120,${0.8 * (1 - q * 0.8)})`); g.addColorStop(1, 'rgba(255,160,80,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(-s * 1.2, 0, s * 1.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d9e2ee'; ctx.beginPath(); ctx.moveTo(s * 1.3, 0); ctx.lineTo(-s, -s * 0.55); ctx.lineTo(-s * 0.6, 0); ctx.lineTo(-s, s * 0.55); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.fillRect(-s * 0.2, -s * 0.12, s * 0.7, s * 0.24);
    ctx.restore();
  }

  /* ==========================================================
   * EFFECTS: water, grow lights, storm
   * ========================================================== */
  function initWater() {
    const k = G.st.rings.findIndex(r => r.greenhouseSectors);
    if (k < 0) { G.water = null; return; }
    const secs = G.st.rings[k].greenhouseSectors;
    const s0 = Math.min(...secs) - 0.45, s1 = Math.max(...secs) + 0.45;
    const drops = [];
    for (let i = 0; i < 80; i++) drops.push({ s: s0 + Math.random() * (s1 - s0), r: 0.1 + Math.random() * 0.75, vs: (Math.random() - 0.5) * 0.12, vr: (Math.random() - 0.5) * 0.12, size: 1 + Math.random() * 1.9 });
    G.water = { k, s0, s1, drops };
  }
  function updateWater(dt) {
    const Wt = G.water;
    if (!Wt || !G.power) return;
    const g = Lg.gravityOf(G.st, G.power, Wt.k);
    for (let i = Wt.drops.length - 1; i >= 0; i--) {
      const d = Wt.drops[i];
      if (g <= 0.001) {
        d.vs = clamp((d.vs + (Math.random() - 0.5) * 0.25 * dt) * 0.997, -0.16, 0.16);
        d.vr = clamp((d.vr + (Math.random() - 0.5) * 0.25 * dt) * 0.997, -0.16, 0.16);
      } else { d.vr += 2.6 * g * dt; d.vs *= 0.96; }
      d.s += d.vs * dt; d.r += d.vr * dt;
      if (d.s < Wt.s0) { d.s = Wt.s0; d.vs = Math.abs(d.vs); }
      if (d.s > Wt.s1) { d.s = Wt.s1; d.vs = -Math.abs(d.vs); }
      if (d.r < 0.06) { d.r = 0.06; d.vr = Math.abs(d.vr); }
      if (d.r > 0.92) {
        if (g > 0.001) {
          const ring = R.L.rings[Wt.k];
          const p = R.polar(ring.inner + ring.band * 0.95, R.ang(d.s + G.vis[Wt.k]));
          if (Math.random() < 0.6) R.spark(p.x, p.y, '#9fdcff', 3, 40);
          Wt.drops.splice(i, 1); continue;
        }
        d.r = 0.92; d.vr = -Math.abs(d.vr);
      }
    }
  }
  function updateLights() {
    const lw = G.lightWave;
    if (!lw) return;
    const ring = G.st.rings[lw.k];
    const motorOn = ring.motor && G.power.on[ring.motor];
    ring.greenhouseSectors.forEach((s, i) => {
      const v = clamp((G.t - lw.t0 - 0.9 - i * 0.3) / 0.35, 0, 1);
      if (v >= 1 && !lw.lit[s]) { lw.lit[s] = true; A.play('lightsOn'); }
      G.lights[lw.k][s] = v * (motorOn ? 1 : 0.25);
    });
  }
  function updateStorm(dt) {
    G.flash = Math.max(0, G.flash - dt * 0.5);
    if (!G.ch || !G.ch.storm || G.scene !== 'play') return;
    if (G.t > G.nextLightning) {
      R.lightning(G.t);
      if (!settings.reduce) G.flash = Math.max(G.flash, 0.06);
      A.play('thunder');
      G.nextLightning = G.t + 3 + Math.random() * 5;
    }
  }

  function updateRings(dt) {
    if (!G.st) return;
    const steps = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / steps;
    for (let k = 0; k < G.vis.length; k++) {
      if (G.drag && G.drag.k === k) continue;
      for (let i = 0; i < steps; i++) { G.vel[k] += ((G.target[k] - G.vis[k]) * 170 - G.vel[k] * 17) * h; G.vis[k] += G.vel[k] * h; }
      if (Math.abs(G.vis[k] - G.target[k]) < 0.004 && Math.abs(G.vel[k]) < 0.03) {
        G.vis[k] = G.target[k]; G.vel[k] = 0;
        if (G.settling[k]) { G.settling[k] = false; A.play('settle'); }
      }
    }
  }

  /* ==========================================================
   * DRAWING
   * ========================================================== */
  function setLayout() {
    if (!G.st) return;
    const narrow = R.W < 860;
    if (G.scene === 'ending') {
      const wide = R.W > 900;
      R.layout(G.st.rings.length, { cx: wide ? R.W * 0.7 : R.W / 2, cy: R.H * 0.5, top: 0, bottom: 0, wFrac: wide ? 0.27 : 0.4 });
      return;
    }
    const top = narrow ? Math.max(120, ($('#hud-left').offsetHeight || 100) + 26) : 56;
    const bar = $('#crew-bar').offsetHeight || 120;
    const pad = $('#ring-pad');
    let bottom = Math.max(150, bar + 22);
    if (narrow) {
      const tt = (top - 8) + 'px';
      if (document.documentElement.style.getPropertyValue('--toast-top') !== tt) document.documentElement.style.setProperty('--toast-top', tt);
      const want = (bar + 14) + 'px';
      if (pad.style.bottom !== want) pad.style.bottom = want;
      bottom = bar + pad.offsetHeight + 30;
    } else if (pad.style.bottom) pad.style.bottom = '';
    R.layout(G.st.rings.length, { top, bottom });
  }

  function computePreview() {
    const id = G.previewId;
    if (!id || G.moving.size || !G.stage || G.stageDone || G.dlg) return null;
    const goal = stageGoalFor(id);
    if (!goal || goalMet(goal)) return null;
    if (G.vis.some((v, k) => Math.abs(v - G.target[k]) > 0.05)) return null;
    const from = Lg.crewNode(G.st, G.crew[id]), to = targetNode(goal);
    const path = Lg.findPath(G.st, G.power, from, to, crewDefs[id]);
    if (path) return { pts: R.pathPoints(G.st, G.vis, path, hubPos(id, [id])), color: C.crew[id].color };
    const dg = Lg.diagnose(G.st, G.power, from, to, crewDefs[id]);
    const p2 = Lg.findPath(G.st, G.power, from, dg.stuck, crewDefs[id]);
    if (p2 && p2.length > 1) return { pts: R.pathPoints(G.st, G.vis, p2, hubPos(id, [id])), color: '#ff6b6b' };
    return null;
  }

  function buildView(t) {
    const L = R.L;
    const size = clamp(L.rings[0].band * 0.17, 7, 13);
    const crewDraw = [];
    const occ = hubOccupants();
    occ.forEach((id, i) => {
      if (G.moving.has(id)) return;
      const p = R.hubSlot(i, occ.length);
      crewDraw.push({ def: C.crew[id], x: p.x, y: p.y + Math.sin(t * 2 + i) * 1.6, size: size * 0.85, opts: {} });
    });
    const byNode = {};
    for (const id in G.crew) {
      const pos = G.crew[id];
      if (pos.k === 'hub' || G.moving.has(id)) continue;
      const n = Lg.crewNode(G.st, pos);
      (byNode[n] = byNode[n] || []).push(id);
    }
    for (const n in byNode) byNode[n].forEach((id, j) => {
      const pos = G.crew[id], g = Lg.gravityOf(G.st, G.power, pos.k);
      const bob = Math.sin(t * 2.2 + j * 1.3 + pos.s) * (g <= 0.001 ? 2.6 : g < 0.6 ? 1.2 : 0.35);
      const p = R.polar(R.crewRadius(pos.k), R.ang(pos.s + G.vis[pos.k] + R.CREW_OFF - j * 0.24));
      crewDraw.push({ def: C.crew[id], x: p.x, y: p.y + bob, size, opts: { glow: G.previewId === id } });
    });
    for (const m of G.movers) if (m.pos && m.delay <= 0) crewDraw.push({ def: C.crew[m.id], x: m.pos.x, y: m.pos.y, size, opts: { glow: true, face: m.face } });
    return {
      st: G.st, power: G.power, vis: G.vis, target: G.target, selected: G.scene === 'play' ? G.selected : -1, hover: G.hover,
      shake: G.shake, revealedHidden: G.revealedHidden, discovered: G.discovered, hint: G.hint,
      preview: computePreview(), crewDraw, fail: G.fail, pulse: G.pulse, water: G.water, lights: G.lights,
      beam: G.beam && G.scene === 'play' ? { t0: G.beam.t0, from: consumerXY('beacon') } : null,
      labels: G.scene === 'play',
    };
  }

  function draw(dt) {
    const t = G.t;
    if (G.scene === 'loading') {
      R.drawBackground(t, { alpha: LS.bgAlpha });
      if (LS.bgAlpha > 0) drawDeco(t, dt, LS.bgAlpha);
      R.drawLoading(LS, t);
      return;
    }
    if (G.scene === 'title') { R.drawBackground(t, {}); drawDeco(t, dt, 1); R.drawParticles(dt); return; }
    R.drawBackground(t, { storm: G.ch && G.ch.storm, reduce: settings.reduce, flash: settings.reduce ? 0 : G.flash });
    setLayout();
    R.drawStation(buildView(t), t);
    if (G.scene === 'ending') drawShip(t);
    R.drawParticles(dt);
  }

  function step(dt, rawDt) {
    // The loading timeline follows real time so slow machines don't crawl;
    // physics uses a capped step so nothing tunnels after a hiccup.
    if (G.scene === 'loading') updateLoading(Math.min(0.3, rawDt));
    if (G.scene === 'play' || G.scene === 'ending') { updateRings(dt); updateMovers(dt); updateWater(dt); updateLights(); updateStorm(dt); }
    updateDialogue(dt);
  }

  function frame(now) {
    const t = now / 1000 + G.toff;
    const rawDt = G.last ? t - G.last : 0.016;
    const dt = Math.min(0.05, rawDt);
    G.last = t; G.t = t;
    try { step(dt, rawDt); draw(dt); } catch (err) { console.error(err); }
    requestAnimationFrame(frame);
  }

  /* ==========================================================
   * INPUT
   * ========================================================== */
  const cvs = $('#game');
  function localXY(e) { return { x: e.clientX, y: e.clientY }; }

  cvs.addEventListener('pointerdown', e => {
    if (G.scene === 'loading') return;
    if (G.scene !== 'play' || !canAct() || !G.st) return;
    const { x, y } = localXY(e);
    const k = R.ringAt(x, y);
    if (k < 0) return;
    select(k);
    if (G.st.rings[k].jammed) { turnRing(k, 1); return; }
    const a = R.angleAt(x, y);
    G.drag = { k, prevA: a, accum: 0, baseTarget: G.target[k], baseVis: G.vis[k], moved: false, btn: e.button, shift: e.shiftKey };
    cvs.setPointerCapture(e.pointerId);
    cvs.classList.add('grabbing');
  });
  cvs.addEventListener('pointermove', e => {
    const { x, y } = localXY(e);
    R.mouse.x = (x / Math.max(1, R.W) - 0.5) * 2; R.mouse.y = (y / Math.max(1, R.H) - 0.5) * 2;
    if (G.scene !== 'play' || !G.st) return;
    if (G.drag) {
      const d = G.drag, a = R.angleAt(x, y);
      let da = a - d.prevA; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU;
      d.prevA = a; d.accum += da;
      if (Math.abs(d.accum) > 0.07) d.moved = true;
      const steps = d.accum / (Math.PI / 4);
      G.vis[d.k] = d.baseVis + steps;
      if (d.moved) {
        const want = d.baseTarget + (steps > 0 ? Math.floor(steps + 0.42) : Math.ceil(steps - 0.42));
        while (G.target[d.k] < want) { if (!turnRing(d.k, 1, true)) break; }
        while (G.target[d.k] > want) { if (!turnRing(d.k, -1, true)) break; }
      }
      return;
    }
    const k = canAct() ? R.ringAt(x, y) : -1;
    if (k !== G.hover) { G.hover = k; cvs.classList.toggle('grab', k >= 0); }
  });
  const endDrag = e => {
    const d = G.drag;
    if (!d) return;
    G.drag = null; cvs.classList.remove('grabbing');
    try { cvs.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
    if (!d.moved && e.type === 'pointerup') turnRing(d.k, d.btn === 2 || d.shift ? -1 : 1);
  };
  cvs.addEventListener('pointerup', endDrag);
  cvs.addEventListener('pointercancel', endDrag);
  cvs.addEventListener('contextmenu', e => e.preventDefault());
  cvs.addEventListener('pointerleave', () => { if (!G.drag) { G.hover = -1; cvs.classList.remove('grab'); } });

  // Loading: any input speeds it up, then starts the game.
  window.addEventListener('pointerdown', e => {
    if (G.scene !== 'loading') return;
    if (LS.phase === 'ready') begin(); else LS.skip = true;
  }, true);

  window.addEventListener('keydown', e => {
    if (G.scene === 'loading') { if (LS.phase === 'ready') begin(); else LS.skip = true; return; }
    if (!$('#chapter-card').classList.contains('hidden')) { if (G.cardFinish) G.cardFinish(); return; }
    if (G.modal) { if (e.key === 'Escape' && modalEsc) modalEsc(); return; }
    if (G.dlg) {
      if (e.key === ' ' || e.key === 'Enter') {
        if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.dlg-choices')) return;
        e.preventDefault(); dlgAdvance();
      } else if (/^[1-4]$/.test(e.key)) pickChoice(+e.key - 1);
      return;
    }
    if (G.scene !== 'play') return;
    const k = e.key.toLowerCase();
    const onButton = document.activeElement && document.activeElement.tagName === 'BUTTON';
    if (k === 'escape') pauseMenu();
    else if (k === 'h') giveHint();
    else if (k === 'r') resetStage();
    else if (k === 'm') toggleMute();
    else if (k === 'l') launch();
    else if (k === 'q' || e.key === 'ArrowLeft') { e.preventDefault(); turnRing(G.selected, -1); }
    else if (k === 'e' || e.key === 'ArrowRight') { e.preventDefault(); turnRing(G.selected, 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); select(G.selected - 1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); select(G.selected + 1); }
    else if (/^[1-4]$/.test(e.key)) select(+e.key - 1);
    else if ((k === ' ' || k === 'enter') && !onButton) { e.preventDefault(); sendFirst(); }
  });

  function toggleMute() { settings.muted = !settings.muted; applySettings(); persistSettings(); toast(settings.muted ? 'Sound off' : 'Sound on'); }

  $('#title-menu').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) titleAction(b.dataset.act); });
  $('#title-menu').addEventListener('mouseover', e => { if (e.target.closest('button')) A.play('hover'); });
  $('#press-start').addEventListener('click', begin);
  $('#dialogue').addEventListener('click', e => {
    const b = e.target.closest('.dlg-choices button');
    if (b) { pickChoice(+b.dataset.i); return; }
    dlgAdvance();
  });
  $('#crew-bar').addEventListener('click', e => {
    const s = e.target.closest('[data-send]'); if (s) { sendCrew(s.dataset.send); return; }
    const a = e.target.closest('[data-ability]'); if (a) useAbility(a.dataset.ability);
  });
  $('#ring-pad').addEventListener('click', e => {
    const r = e.target.closest('[data-k]'); if (r) { A.play('ui'); select(+r.dataset.k); return; }
    const t = e.target.closest('[data-dir]'); if (t) turnRing(G.selected, +t.dataset.dir);
  });
  $('#btn-hint').onclick = giveHint;
  $('#btn-reset').onclick = () => resetStage();
  $('#btn-sound').onclick = toggleMute;
  $('#btn-menu').onclick = () => { A.play('ui'); pauseMenu(); };
  $('#launch-btn').onclick = launch;
  window.addEventListener('resize', () => { R.resize(); });

  /* ---------- boot ---------- */
  R.init(cvs);
  applySettings();
  makeDeco();
  runLoadTasks();
  requestAnimationFrame(frame);

  // Expose a tiny debug handle for testing in the console.
  // tick(s) fast-forwards the simulation by s seconds (used by automated tests).
  window.SPINWARD = {
    G, LS, save: () => save, startChapter: i => enterGame(i),
    tick(seconds) { const n = Math.round(seconds * 60); for (let i = 0; i < n; i++) { G.t += 1 / 60; G.toff += 1 / 60; step(1 / 60, 1 / 60); } G.last = G.t; draw(0); },
    act: { turnRing, sendCrew, useAbility, giveHint, launch, pickChoice, dlgAdvance, resetStage, begin },
  };
})();
