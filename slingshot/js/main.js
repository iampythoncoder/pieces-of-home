/* SLINGSHOT — game flow: loading, menus, story, races, trials, HUD, saving.
 * Physics lives in physics.js, data in world.js and content.js, graphics in
 * scene.js and sound in audio.js. */
(function () {
  'use strict';
  const SG = window.SG, P = SG.Physics, Wd = SG.World, C = SG.Content, S = SG.Scene, A = SG.Audio, L = SG.Loading;
  const THREE_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', THREE_LOCAL = 'js/vendor/three.min.js';
  // Opened straight from disk (no internet at the semifinal): try a local copy first.
  const THREE_URLS = location.protocol === 'file:' ? [THREE_LOCAL, THREE_CDN] : [THREE_CDN, THREE_LOCAL];
  const $ = q => document.querySelector(q);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = P.clamp;
  const world = P.buildWorld(Wd);
  const wobj = { bodies: world.bodies, grid: world.grid };
  const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return s[(v - 20) % 10] || s[v] || s[0]; };
  const fmt = t => { if (!isFinite(t)) return '--:--.-'; t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ==========================================================
   * SAVE + SETTINGS
   * ========================================================== */
  const SAVE_KEY = 'slingshot.save.v1', SET_KEY = 'slingshot.settings.v1';
  const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  function freshSave() {
    return { started: false, chapter: 0, step: 0, stats: { engine: 1, handling: 1, nav: 1, comms: 1 }, xp: 0, level: 1, bg: null, flags: {}, cup: {}, best: {}, done: false, tips: {}, log: {}, notes: {}, quiz: {} };
  }
  let save = Object.assign(freshSave(), load(SAVE_KEY) || {});
  const persist = () => store(SAVE_KEY, save);
  const settings = Object.assign({ sfx: 0.8, music: 0.5, muted: false, assist: true, reduce: false, large: false, difficulty: 'normal', quality: 'high', tips: true, camFar: false, phys: false }, load(SET_KEY) || {});
  const saveSettings = () => store(SET_KEY, settings);
  function applySettings() {
    document.documentElement.classList.toggle('large', !!settings.large);
    document.documentElement.classList.toggle('reduce', !!settings.reduce);
    A.setSfx(settings.sfx); A.setMusic(settings.music); A.setMuted(settings.muted);
    if (S.ready()) S.setQuality(settings.quality);
  }

  /* ==========================================================
   * STATE
   * ========================================================== */
  const G = {
    scene: 'boot', t: 0, loaded: false, paused: false, skip: /[?&]skip/.test(location.search),
    race: null, trial: null, attract: null, dlg: null, cine: null,
    keys: {}, input: { thrust: 0, retro: 0, steer: 0 }, boostPress: false, actionPress: false, map: false,
    touch: { left: 0, right: 0, thrust: 0, retro: 0 }, pad: null, lastPadButtons: [], fails: {},
  };
  window.SLINGSHOT = { G, P, S, C, world, save: () => save };

  /* ==========================================================
   * SMALL UI HELPERS
   * ========================================================== */
  function toast(text, kind) {
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.innerHTML = text;
    $('#toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 2600);
    setTimeout(() => el.remove(), 3200);
  }
  let tipTimer = 0;
  function tip(key, force) {
    if (!settings.tips && !force) return;
    if (save.tips[key] && !force) return;
    save.tips[key] = true; persist();
    const el = $('#tip');
    el.innerHTML = `<b>Tip</b><span>${esc(C.tips[key])}</span><button aria-label="Close tip">×</button>`;
    el.classList.remove('hidden');
    el.querySelector('button').onclick = () => el.classList.add('hidden');
    clearTimeout(tipTimer); tipTimer = setTimeout(() => el.classList.add('hidden'), 9000);
  }
  function hint(text, label) {
    const el = $('#tip');
    el.innerHTML = `<b>${esc(label || 'Hint')}</b><span>${esc(text)}</span><button aria-label="Close hint">×</button>`;
    el.classList.remove('hidden');
    el.querySelector('button').onclick = () => el.classList.add('hidden');
    clearTimeout(tipTimer); tipTimer = setTimeout(() => el.classList.add('hidden'), 14000);
    A.play('ui');
  }
  const hideTip = () => $('#tip').classList.add('hidden');
  let radioTimer = 0;
  function radio(who, text, dur) {
    const p = C.people[who] || C.people.radio;
    const el = $('#radio');
    el.innerHTML = `<b style="color:${p.color}">${esc(p.name)}</b><span>${esc(text)}</span>`;
    el.classList.remove('hidden'); el.classList.remove('out'); void el.offsetWidth; el.classList.add('in');
    clearTimeout(radioTimer); radioTimer = setTimeout(() => el.classList.add('out'), (dur || 3.4) * 1000);
  }
  function chatter(key) { const l = C.chatter[key]; if (l) radio('radio', l[Math.floor(Math.random() * l.length)]); }
  let calloutTimer = 0;
  function callout(text, color, big) {
    const el = $('#callout');
    el.textContent = text; el.style.color = color || '';
    el.className = big ? 'big' : ''; void el.offsetWidth; el.classList.add('show');
    clearTimeout(calloutTimer); calloutTimer = setTimeout(() => el.classList.remove('show'), 1300);
  }
  function banner(text, sub, dur) {
    const el = $('#banner');
    el.innerHTML = `<b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), (dur || 1.2) * 1000);
  }
  function fade(on) { $('#fade').classList.toggle('on', !!on); }

  function avatar(id, size) {
    const p = C.people[id] || C.people.radio;
    return `<div class="avatar ${size || ''}" style="--skin:${p.skin};--hair:${p.hair};--accent:${p.color}"><div class="av-body"></div><div class="av-head"><div class="av-hair av-${p.style}"></div><div class="av-eyes"></div></div></div>`;
  }

  /* ---------- modals ---------- */
  let modalClose = null;
  function openModal(html, opt) {
    opt = opt || {};
    const layer = $('#modal-layer');
    layer.innerHTML = `<div class="modal ${opt.cls || ''}" role="dialog" aria-modal="true">${opt.noClose ? '' : '<button class="x" data-close aria-label="Close">×</button>'}${html}</div>`;
    layer.classList.remove('hidden');
    modalClose = opt.onClose || null;
    layer.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { A.play('ui'); closeModal(); });
    const f = layer.querySelector('[autofocus], .btn.go, button:not(.x)'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30);
    return layer.querySelector('.modal');
  }
  function closeModal(silent) {
    const layer = $('#modal-layer');
    if (layer.classList.contains('hidden')) return;
    layer.classList.add('hidden'); layer.innerHTML = '';
    const f = modalClose; modalClose = null;
    if (f && !silent) f();
  }
  const modalOpen = () => !$('#modal-layer').classList.contains('hidden');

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
      if (!window.THREE) {
        let err = null;
        for (const u of THREE_URLS) { try { await loadScript(u); err = null; break; } catch (e) { err = e; } }
        if (err || !window.THREE) throw err || new Error('three.js missing');
      }
      L.progress = 0.35;
      await fonts; L.progress = 0.42;
      L.status = 'Painting the clouds of Kessa'; await wait(30);
      S.makeCanvases(Wd); L.progress = 0.68;
      L.status = 'Scattering asteroids'; await wait(30);
      S.init($('#scene'), world, Wd);
      S.makeShips([{ color: C.people.sparrow.color }].concat(C.rivals.map(r => ({ color: r.color }))));
      setupAttract();
      S.frame(0.016, {}); S.warmup(); L.progress = 0.88;
      L.status = 'Fuelling six rockets'; await wait(30);
      applySettings(); L.progress = 1;
      L.status = 'Ready for the grid';
      const minT = G.skip ? 900 : 4300, el = performance.now() - t0;
      if (el < minT) await wait(minT - el);
      G.loaded = true; L.finish();
    } catch (e) {
      console.error(e);
      $('#skip-hint').classList.add('hidden');
      const box = $('#load-error');
      box.innerHTML = `<h2>The 3D engine didn't load</h2><p>Slingshot uses three.js, loaded from cdnjs.cloudflare.com (or js/vendor/three.min.js if you added a local copy). Check your internet connection. Some school networks block that site; a phone hotspot or home network usually works.</p><p>Then reload the page.</p><div style="margin-top:12px"><button class="btn go" onclick="location.reload()">Reload</button></div>`;
      box.classList.remove('hidden');
    }
  }
  function toPress() {
    G.scene = 'title';
    $('#loader').classList.add('hidden');
    $('#skip-hint').classList.add('hidden');
    $('#title-screen').classList.remove('hidden');
    $('#title-screen').classList.add('pre');
    $('#press-start').classList.remove('hidden');
  }
  function begin() {
    if ($('#press-start').classList.contains('hidden')) return;
    A.init(); applySettings();
    A.play('boot');
    A.startMusic('title');
    $('#press-start').classList.add('hidden');
    $('#title-screen').classList.remove('pre');
    buildTitleMenu();
  }

  /* ==========================================================
   * TITLE: attract mode (rivals racing the Kessa Slingshot)
   * ========================================================== */
  function setupAttract() {
    const tr = world.tracks.slingshot;
    const vp = P.speedProfile(tr, Object.assign({ accel: 24, decel: 55 }, tr.def.ai));
    const ais = C.rivals.map((r, i) => { const a = P.newAI({ s: 1400 - i * 26, lane: (i % 2 ? 6 : -6), phase: i * 1.7, skill: 0.97 - i * 0.012 }); a.v = 60; return a; });
    G.attract = { tr, vp, ais, t: 0, shot: 0, shotT: 0 };
    S.setTrack(tr, {});
    S.setTrial(null);
    S.snapCamera();
  }
  function stepAttract(dt) {
    const T = G.attract; if (!T) return;
    T.t += dt; T.shotT += dt;
    const sdt = dt * C.gameSpeed;
    let lead = 0;
    T.ais.forEach((a, i) => {
      P.aiStep(a, T.tr, T.vp, sdt, { mul: 1 + Math.sin(T.t * 0.2 + i) * 0.03, t: T.t, started: true });
      if (a.s > T.ais[lead].s) lead = i;
      S.shipState(i + 1, { x: a.x, z: a.z, h: a.h, bank: a.bank, thrust: a.thrust, boost: a.boost > 0.5 ? 3 : 0, t: T.t }, dt);
    });
    S.shipState(0, { visible: false });
    if (T.shotT > 7.5) { T.shotT = 0; T.shot = (T.shot + 1) % 3; S.snapCamera(); }
    const a = T.ais[lead];
    const wide = window.innerWidth > 900;
    if (T.shot === 0) S.camOrbit({ x: a.x, z: a.z, dist: 26, yaw: a.h + Math.PI + 0.5 + Math.sin(T.shotT * 0.2) * 0.3, pitch: 0.18, lookY: 1, fov: 55, ease: 6, vx: Math.cos(a.h) * a.v, vz: Math.sin(a.h) * a.v, snap: T.shotT === 0 }, dt);
    else if (T.shot === 1) S.camOrbit({ x: a.x, z: a.z, dist: 40, yaw: a.h + 1.9 - T.shotT * 0.12, pitch: 0.12, lookY: 2, fov: 46, ease: 8, vx: Math.cos(a.h) * a.v, vz: Math.sin(a.h) * a.v, snap: T.shotT === 0 }, dt);
    else S.camOrbit({ x: wide ? 120 : 0, z: 0, dist: 1100, yaw: 0.7 + T.t * 0.02, pitch: 0.28, lookY: 0, fov: 45, ease: 3, snap: T.shotT === 0 }, dt);
  }

  function buildTitleMenu() {
    const items = [];
    const can = save.started && !save.done;
    if (can) items.push(['continue', 'Continue', `${C.chapters[save.chapter].sub}: ${C.chapters[save.chapter].title}`, true]);
    items.push(['new', 'New game', save.done ? 'Race the Cup again' : 'Start your rookie season', !can]);
    items.push(['quick', 'Quick race', 'Jump straight onto any track']);
    items.push(['chapters', 'Levels', 'Jump to any of the four levels']);
    items.push(['howto', 'How to play', 'Controls and tricks']);
    items.push(['log', 'Flight log', `The real science (${Object.keys(save.notes || {}).length}/${Object.keys(C.notes).length} unlocked)`]);
    items.push(['options', 'Options', 'Sound, difficulty, Flight Assist']);
    items.push(['about', 'Behind the game', 'How it’s built, and credits']);
    $('#title-menu').innerHTML = items.map(([id, l, sub, pri]) => `<button data-act="${id}" class="${pri ? 'primary' : ''}">${esc(l)} <small>${esc(sub)}</small></button>`).join('');
    const f = $('#title-menu button'); if (f) f.focus({ preventScroll: true });
  }
  function titleAction(act) {
    A.play('ui');
    if (act === 'continue') startStory();
    else if (act === 'new') { if (save.started && !save.done) confirmNew(); else newGame(); }
    else if (act === 'quick') quickRaceModal();
    else if (act === 'chapters') chaptersModal();
    else if (act === 'howto') howToModal();
    else if (act === 'options') optionsModal();
    else if (act === 'about') aboutModal();
    else if (act === 'log') flightLogModal();
  }
  function confirmNew() {
    openModal(`<h2>Start a new season?</h2><p>Your current progress (${esc(C.chapters[save.chapter].sub)}, level ${save.level}) will be replaced.</p><div class="row"><button class="btn go" id="yes">Start over</button><button class="btn" data-close>Keep my save</button></div>`);
    $('#yes').onclick = () => { closeModal(true); newGame(); };
  }
  function newGame() { save = freshSave(); save.started = true; persist(); startStory(); }

  function hideTitle() {
    $('#title-screen').classList.add('hidden'); $('#ending').classList.add('hidden'); closeModal(true);
    $('#loader').classList.add('hidden'); $('#press-start').classList.add('hidden'); $('#skip-hint').classList.add('hidden');
    if (G.scene === 'boot') G.scene = 'title';
  }
  function toTitle() {
    endModes();
    G.scene = 'title'; G.paused = false;
    $('#hud').classList.add('hidden'); $('#dialogue').classList.add('hidden'); $('#ending').classList.add('hidden');
    $('#chapter-card').classList.add('hidden');
    hideTip(); closeModal(true);
    setupAttract();
    $('#title-screen').classList.remove('hidden', 'pre');
    buildTitleMenu();
    A.stopRace(); A.startMusic('title');
  }
  function endModes() {
    G.race = null; G.trial = null; G.dlg = null; G.cine = null;
    S.setTether(null); S.setPrediction(null);
    A.engine(false); A.skim(0);
  }

  /* ==========================================================
   * STORY RUNNER
   * ========================================================== */
  function startStory() {
    hideTitle();
    endModes();
    G.attract = null;
    save.started = true; persist();
    runStep();
  }
  function runStep() {
    const ch = C.chapters[save.chapter];
    if (!ch) { showEnding(); return; }
    const st = ch.steps[save.step];
    const next = () => { save.step++; persist(); runStep(); };
    if (!st) {
      const advance = () => { save.chapter++; save.step = 0; persist(); if (save.chapter >= C.chapters.length) { showEnding(); return; } runStep(); };
      if (save.chapter < C.chapters.length - 1) levelComplete(save.chapter, advance); else advance();
      return;
    }
    if (save.step === 0 && !G.cardShown) { G.cardShown = true; chapterCard(ch, () => runStep()); return; }
    G.cardShown = false;
    if (st.dlg) { storyBackdrop(); openDialogue(st.dlg, () => checkLevel(next)); }
    else if (st.pick) { storyBackdrop(); backgroundPicker(next); }
    else if (st.trial) startTrial(st.trial, { story: true, onDone: next });
    else if (st.race) startRace(st.race, { story: true, onDone: next });
    else if (st.ending) showEnding();
  }
  /* Four pips: done, current, still to come. Shown on level cards so judges always know where they are. */
  function levelStrip(cur, doneUpTo) {
    return `<div class="lvstrip" aria-label="Level ${cur + 1} of ${C.chapters.length}">${C.chapters.map((c, i) => `<span class="${i < doneUpTo ? 'done' : i === cur ? 'cur' : ''}"><i>${i < doneUpTo ? '✓' : i === C.chapters.length - 1 ? 'F' : i + 1}</i><em>${esc(c.title)}</em></span>`).join('<b></b>')}</div>`;
  }
  function chapterCard(ch, done) {
    storyBackdrop();
    const i = C.chapters.indexOf(ch);
    const el = $('#chapter-card');
    el.innerHTML = `<small>${esc(ch.sub)}</small><h2>${esc(ch.title)}</h2><p>${esc(ch.blurb)}</p><p class="lvskill">${esc(ch.skill || '')}</p>${levelStrip(i, i)}`;
    el.classList.remove('hidden'); el.classList.remove('out');
    A.play('whoosh');
    setTimeout(() => el.classList.add('out'), 3400);
    setTimeout(() => { el.classList.add('hidden'); done(); }, 4000);
  }
  function logLevel(o) { save.log = save.log || {}; save.log[save.chapter] = Object.assign(save.log[save.chapter] || {}, o); persist(); }
  function standings() {
    const ids = ['sparrow'].concat(C.rivals.map(r => r.id));
    return ids.map(id => ({ id, p: save.cup[id] || 0 })).sort((a, b) => b.p - a.p);
  }
  /* Between levels: what you did, where you stand, what's next. */
  function levelComplete(i, done) {
    storyBackdrop();
    const ch = C.chapters[i], nx = C.chapters[i + 1], lg = (save.log || {})[i] || {};
    const trial = lg.trial ? (lg.trial.skipped ? 'Skipped' : `${lg.trial.medal.toUpperCase()} · ${fmt(lg.trial.time)}`) : '—';
    const cup = standings(), pos = cup.findIndex(c => c.id === 'sparrow') + 1;
    A.play('medal');
    const m = openModal(`<p class="kicker">${esc(ch.sub)} complete</p><h2>${esc(ch.title)}</h2>
      ${levelStrip(i + 1, i + 1)}
      <div class="lvsum">
        <div><small>Puzzle trial</small><b>${esc(lg.trialName || '—')}</b><span>${esc(trial)}</span></div>
        <div><small>Race</small><b>${esc(lg.raceName || '—')}</b><span>${lg.place ? lg.place + ord(lg.place) + ' place' : '—'}</span></div>
        <div><small>Kessa Cup</small><b>${pos}${ord(pos)} overall</b><span>${save.cup.sparrow || 0} points</span></div>
        <div><small>Your pilot</small><b>Level ${save.level}</b><span>${save.xp} XP</span></div>
      </div>
      <div class="next-up"><small>Next · ${esc(nx.sub)}</small><b>${esc(nx.title)}</b><p>${esc(nx.blurb)}</p><p class="lvskill">${esc(nx.skill || '')}</p></div>
      <div class="row"><button class="btn go" id="lv-next">Start ${esc(nx.sub)}</button></div>`, { noClose: true, cls: 'wide' });
    m.querySelector('#lv-next').onclick = () => { A.play('ui'); closeModal(true); done(); };
  }
  /* Between races the camera drifts around Lantern Station with the rockets parked. */
  function storyBackdrop() {
    endModes();
    G.scene = 'story';
    $('#hud').classList.add('hidden');
    S.setTrial(null);
    S.setTrack(null);
    S.setPrediction(null); S.setTether(null);
    const st = Wd.station;
    G.cine = { kind: 'pits', t: 0 };
    for (let i = 0; i < 6; i++) S.shipState(i, { x: st.x - 40 + i * 14, z: st.z + 90, h: -Math.PI / 2, thrust: 0.1, t: i }, 0.016);
    S.clearTrails();
    S.snapCamera();
    A.engine(false); A.stopRace(); A.startMusic('calm');
  }
  function stepCine(dt) {
    const c = G.cine; if (!c) return;
    c.t += dt;
    const st = Wd.station;
    if (c.kind === 'pits') {
      for (let i = 0; i < 6; i++) S.shipState(i, { x: st.x - 35 + i * 14, z: st.z + 90, h: -Math.PI / 2, thrust: 0.12, t: c.t + i }, dt);
      S.camOrbit({ x: st.x - 10, z: st.z + 50, y: 0, dist: 150, yaw: 0.35 + Math.sin(c.t * 0.05) * 0.3, pitch: 0.1, lookY: 18, fov: 52, ease: 2 }, dt);
    } else if (c.kind === 'finish') {
      const R = G.race; const s = R ? R.ship : null;
      if (s) S.camOrbit({ x: s.x, z: s.z, dist: 30, yaw: c.t * 0.25 + s.h, pitch: 0.25, lookY: 1, fov: 50, ease: 3 }, dt);
    }
  }

  /* ---------- background (character creation) ---------- */
  function backgroundPicker(done) {
    const m = openModal(`<h2>How did you learn to fly?</h2><p class="dim">This sets your starting skill. You’ll earn more as you level up.</p>
      <div class="cards">${C.backgrounds.map(b => { const s = C.stats[b.stat]; return `<button class="card" data-bg="${b.id}"><span class="ic" style="color:${s.color}">${s.icon}</span><b>${esc(b.name)}</b><span>${esc(b.text)}</span><em style="color:${s.color}">+1 ${esc(s.name)}</em></button>`; }).join('')}</div>`, { noClose: true, cls: 'wide' });
    m.querySelectorAll('[data-bg]').forEach(b => b.onclick = () => {
      const bg = C.backgrounds.find(x => x.id === b.dataset.bg);
      save.bg = bg.id; save.stats[bg.stat] = Math.min(3, save.stats[bg.stat] + 1); persist();
      A.play('levelUp'); closeModal(true);
      toast(`<b>${esc(bg.name)}</b> · ${esc(C.stats[bg.stat].name)} rank ${save.stats[bg.stat]}`, 'gold');
      done();
    });
  }

  /* ==========================================================
   * DIALOGUE
   * ========================================================== */
  function openDialogue(id, done) {
    const lines = C.dialogues[id];
    G.dlg = { id, lines, i: 0, done, typing: false, shown: 0, acc: 0 };
    $('#dialogue').classList.remove('hidden');
    $('#hud').classList.add('talking'); hideTip();
    showLine();
  }
  function applySet(set) { if (set) for (const k in set) save.flags[k] = set[k]; persist(); }
  function reqOk(req) { if (!req) return true; for (const k in req) if ((save.stats[k] || 0) < req[k]) return false; return true; }
  function reqText(req) { return Object.keys(req).map(k => `${C.stats[k].name.toUpperCase()} ${req[k]}`).join(', '); }
  function showLine() {
    const D = G.dlg; const ln = D.lines[D.i];
    if (!ln) { endDialogue(); return; }
    applySet(ln.set);
    const p = C.people[ln.who] || C.people.radio;
    const el = $('#dialogue');
    el.querySelector('.portrait').innerHTML = avatar(ln.who);
    el.querySelector('.who').innerHTML = `<b style="color:${p.color}">${esc(p.name)}</b><small>${esc(p.role)}</small>`;
    el.querySelector('.text').textContent = '';
    el.querySelector('.choices').innerHTML = '';
    el.querySelector('.next').classList.add('hidden');
    D.full = ln.text; D.shown = 0; D.typing = true; D.acc = 0;
  }
  function stepDialogue(dt) {
    const D = G.dlg; if (!D || !D.typing) return;
    D.acc += dt * (settings.reduce ? 400 : 60);
    const n = Math.min(D.full.length, Math.floor(D.acc));
    if (n !== D.shown) { D.shown = n; $('#dialogue .text').textContent = D.full.slice(0, n); if (n % 3 === 0) A.play('blip'); }
    if (n >= D.full.length) finishTyping();
  }
  function finishTyping() {
    const D = G.dlg; D.typing = false;
    $('#dialogue .text').textContent = D.full;
    const ln = D.lines[D.i];
    if (ln.choices) {
      $('#dialogue .choices').innerHTML = ln.choices.map((c, k) => {
        const ok = reqOk(c.req);
        return `<button data-k="${k}" ${ok ? '' : 'disabled'}>${c.req ? `<span class="req ${ok ? 'ok' : ''}">${esc(reqText(c.req))}</span>` : ''}${esc(c.t)}${!ok ? '<em>Locked: level up this skill to open this option.</em>' : ''}</button>`;
      }).join('');
      $('#dialogue .choices').querySelectorAll('button').forEach(b => b.onclick = () => choose(+b.dataset.k));
      const f = $('#dialogue .choices button:not([disabled])'); if (f) f.focus({ preventScroll: true });
    } else $('#dialogue .next').classList.remove('hidden');
  }
  function goTo(id) { const D = G.dlg; const k = D.lines.findIndex(l => l.id === id); D.i = k >= 0 ? k : D.i + 1; showLine(); }
  function advanceDialogue() {
    const D = G.dlg; if (!D) return;
    if (D.typing) { finishTyping(); return; }
    const ln = D.lines[D.i];
    if (ln.choices) return;
    A.play('ui');
    if (ln.end) { endDialogue(); return; }
    if (ln.go) { goTo(ln.go); return; }
    D.i++; showLine();
  }
  function choose(k) {
    const D = G.dlg; const ln = D.lines[D.i]; const c = ln.choices[k];
    if (!c || !reqOk(c.req)) return;
    A.play('choice');
    applySet(c.set);
    if (c.xp) addXP(c.xp);
    if (c.go) goTo(c.go); else { D.i++; showLine(); }
  }
  function endDialogue() {
    const D = G.dlg; G.dlg = null;
    $('#dialogue').classList.add('hidden');
    $('#hud').classList.remove('talking');
    if (D && D.done) D.done();
  }

  /* ==========================================================
   * XP + LEVELS
   * ========================================================== */
  function addXP(n, why) {
    save.xp += n; persist();
    toast(`<b>+${n} XP</b>${why ? ' · ' + esc(why) : ''}`, 'xp');
    A.play('xp');
  }
  function checkLevel(done) {
    if (save.level < C.levels.length && save.xp >= C.levels[save.level]) {
      save.level++; persist();
      levelUpModal(() => checkLevel(done));
    } else done();
  }
  function levelUpModal(done) {
    A.play('levelUp');
    const m = openModal(`<p class="kicker">Level ${save.level}</p><h2>Level up! Pick a skill</h2><p class="dim">Each skill changes how you fly, and opens new choices in conversations.</p>
      <div class="cards">${C.statOrder.map(k => { const s = C.stats[k], r = save.stats[k], max = r >= 3; return `<button class="card" data-k="${k}" ${max ? 'disabled' : ''}><span class="ic" style="color:${s.color}">${s.icon}</span><b>${esc(s.name)} <small>${r} → ${max ? 'MAX' : r + 1}</small></b><span>${esc(max ? s.ranks[2] : s.ranks[r])}</span>${pips(r, s.color)}</button>`; }).join('')}</div>`, { noClose: true, cls: 'wide' });
    m.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
      const k = b.dataset.k; save.stats[k] = Math.min(3, save.stats[k] + 1); persist();
      A.play('choice'); closeModal(true);
      toast(`<b>${esc(C.stats[k].name)}</b> is now rank ${save.stats[k]}`, 'gold');
      done();
    });
    if (C.statOrder.every(k => save.stats[k] >= 3)) { closeModal(true); done(); }
  }
  const pips = (r, color) => `<span class="pips">${[1, 2, 3].map(i => `<i style="${i <= r ? `background:${color}` : ''}"></i>`).join('')}</span>`;

  /* ==========================================================
   * INPUT
   * ========================================================== */
  const KEY = {
    thrust: ['KeyW', 'ArrowUp'], retro: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    boost: ['Space', 'ShiftLeft', 'ShiftRight'], action: ['KeyE', 'Enter'],
  };
  const has = (list, code) => list.indexOf(code) >= 0;
  window.addEventListener('keydown', e => {
    if (G.scene === 'title' && !$('#press-start').classList.contains('hidden')) { begin(); e.preventDefault(); return; }
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const code = e.code;
    if (G.dlg && !modalOpen()) {
      if (code === 'Space' || code === 'Enter' || code === 'KeyE') { if (!(G.dlg && G.dlg.lines[G.dlg.i] && G.dlg.lines[G.dlg.i].choices && !G.dlg.typing)) { advanceDialogue(); e.preventDefault(); return; } }
      if (/^Digit[1-4]$/.test(code)) { const ln = G.dlg.lines[G.dlg.i]; if (ln && ln.choices && !G.dlg.typing) choose(+code.slice(5) - 1); return; }
    }
    if (code === 'Escape') {
      if (modalOpen()) { const x = $('#modal-layer [data-close]'); if (x) { closeModal(); e.preventDefault(); } return; }
      if (G.race || G.trial) { togglePause(); e.preventDefault(); }
      return;
    }
    if (code === 'KeyP' && (G.race || G.trial) && !modalOpen()) { togglePause(); return; }
    if (code === 'KeyM') { settings.muted = !settings.muted; saveSettings(); applySettings(); toast(settings.muted ? 'Sound off' : 'Sound on'); return; }
    if (modalOpen()) return;
    if (!G.keys[code]) {
      if (has(KEY.boost, code)) G.boostPress = true;
      if (has(KEY.action, code)) G.actionPress = true;
      if (code === 'Tab') { G.map = !G.map; }
      if (code === 'KeyR' && (G.race || G.trial) && !G.paused) { restartMode(); }
      if (code === 'KeyV') { settings.phys = !settings.phys; saveSettings(); toast(settings.phys ? 'Physics view on: <b style="color:#5ef0ff">velocity</b> and <b style="color:#ffa34d">gravity</b> arrows' : 'Physics view off'); if (!settings.phys) { S.setVectors(null); $('#phys').classList.add('hidden'); } }
      if (code === 'KeyC') { settings.camFar = !settings.camFar; saveSettings(); toast(settings.camFar ? 'Camera: far' : 'Camera: near'); }
    }
    G.keys[code] = true;
    if (code === 'Tab' || code === 'Space' || code.indexOf('Arrow') === 0) e.preventDefault();
  });
  window.addEventListener('keyup', e => { G.keys[e.code] = false; });
  window.addEventListener('blur', () => { G.keys = {}; });
  function readInput() {
    const k = G.keys, any = l => l.some(c => k[c]);
    let thrust = any(KEY.thrust) ? 1 : 0, retro = any(KEY.retro) ? 1 : 0;
    let steer = (any(KEY.right) ? 1 : 0) - (any(KEY.left) ? 1 : 0);
    thrust = Math.max(thrust, G.touch.thrust); retro = Math.max(retro, G.touch.retro);
    steer += G.touch.right - G.touch.left;
    // Gamepad.
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() || [] : []; } catch (e) { pads = []; }
    const gp = [...pads].find(p => p && p.connected);
    if (gp) {
      const ax = gp.axes[0] || 0;
      if (Math.abs(ax) > 0.15) steer = ax;
      const b = i => gp.buttons[i] ? gp.buttons[i].value || (gp.buttons[i].pressed ? 1 : 0) : 0;
      thrust = Math.max(thrust, b(7), b(0) > 0.5 && false ? 1 : 0, (gp.axes[1] || 0) < -0.5 ? 1 : 0);
      retro = Math.max(retro, b(6), (gp.axes[1] || 0) > 0.6 ? 1 : 0);
      const pressed = gp.buttons.map(x => x.pressed);
      const edge = i => pressed[i] && !G.lastPadButtons[i];
      if (edge(0) || edge(5)) G.boostPress = true;
      if (edge(2) || edge(1)) G.actionPress = true;
      if (edge(9) && (G.race || G.trial)) togglePause();
      if (edge(3)) G.map = !G.map;
      if (G.dlg && edge(0)) advanceDialogue();
      G.lastPadButtons = pressed;
    }
    G.input.thrust = thrust; G.input.retro = retro; G.input.steer = clamp(steer, -1, 1);
    if (G.autoDrive && G.race && G.race.t >= 0 && !G.race.finished) autopilotInput(G.race, G.input, G.autoDrive);
  }
  // Touch controls.
  document.querySelectorAll('#touch [data-t]').forEach(el => {
    const k = el.dataset.t;
    const on = e => { e.preventDefault(); el.classList.add('on'); if (k === 'boost') G.boostPress = true; else if (k === 'action') G.actionPress = true; else G.touch[k] = 1; };
    const off = e => { e.preventDefault(); el.classList.remove('on'); if (G.touch[k] !== undefined) G.touch[k] = 0; };
    el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
  });
  const isTouch = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  /* ==========================================================
   * RACES
   * ========================================================== */
  const statsNow = () => save.stats;
  function startRace(id, opt) {
    opt = opt || {};
    hideTitle(); endModes(); G.attract = null;
    const tr = world.tracks[id];
    const st = statsNow();
    const prm = P.params(st, settings.assist);
    const corridor = !!save.flags.corridor;
    S.setBarrier(corridor);
    const knowNeedle = !!save.flags.needle || st.nav >= 2;
    S.setTrack(tr, { corridorOpen: corridor, racingLine: st.nav >= 3, showShortcuts: knowNeedle || corridor });
    S.setTrial(null);
    const vprof = P.speedProfile(tr, Object.assign({ accel: 24, decel: 55 }, tr.def.ai));
    // Grid: two columns behind the line. You start 4th.
    const slots = [];
    for (let i = 0; i < 6; i++) slots.push({ s: -26 - Math.floor(i / 2) * 22, lane: i % 2 ? 7 : -7 });
    const playerSlot = 3;
    const order = [0, 1, 2, 4, 5];
    const diff = C.difficulty[settings.difficulty] || 1;
    const racers = [];
    const g0 = P.at(tr, slots[playerSlot].s);
    const sx = g0.x - g0.tz * slots[playerSlot].lane, sz = g0.z + g0.tx * slots[playerSlot].lane;
    const ship = P.newShip(sx, sz, Math.atan2(g0.tz, g0.tx));
    racers.push({ id: 'sparrow', name: 'Sparrow', color: C.people.sparrow.color, player: true, idx: 0, prog: slots[playerSlot].s, done: false, time: Infinity });
    C.rivals.forEach((r, i) => {
      const sl = slots[order[i]];
      const ai = P.newAI({ s: sl.s, lane: sl.lane, phase: i * 1.3 + 0.4, skill: r.skill * (C.pace[id] || 0.9) * diff });
      P.aiStep(ai, tr, vprof, 0, { mul: 1, t: 0, started: false });
      racers.push({ id: r.id, name: C.people[r.id].name.split(' ')[0], color: r.color, ai, rival: r, idx: i + 1, prog: sl.s, done: false, time: Infinity, dnf: false });
    });
    G.race = {
      id, tr, prm, st, vprof, ship, racers, opt, laps: tr.def.laps,
      t: -3.6, acc: 0, next: 0, lapsDone: -1, sU: slots[playerSlot].s, hint: P.nearest(tr, sx, sz).i,
      lapStart: 0, lapTimes: [], cells: st.comms >= 3 ? 2 : 0, cellT: tr.cells.map(() => 0), boostKind: 0,
      place: 4, prevPlace: 4, wrongT: 0, offT: 0, finished: false, finishT: 0, endT: 0, lastBeep: 4,
      counters: { purple: 0, bumps: 0, cells: 0 }, startPress: null, goodStart: false, ev: [], predBuf: [],
      event: tr.def.event ? { def: tr.def.event, state: 'wait' } : null, lastLeader: null, onSc: null,
    };
    S.setGate(0, false);
    tr.cells.forEach((c, i) => S.cellShow(i, true));
    S.clearTrails();
    S.snapCamera();
    G.scene = 'race'; G.paused = false; G.map = false;
    showHud('race');
    $('#laps').textContent = tr.def.laps;
    A.stopMusic(); A.startRace(id === 'grand' ? 1 : 0); A.engine(true);
    tip('thrust');
    radio('radio', `${tr.def.name}! ${tr.def.laps} laps. ${tr.def.blurb}`, 4.2);
  }

  function stepRace(dt) {
    const R = G.race;
    const tr = R.tr;
    const sdt = dt * C.gameSpeed;
    readInput();
    const inp = G.input;
    // Countdown.
    if (R.t < 0) {
      const before = R.t;
      R.t += dt;
      const n = Math.ceil(-R.t);
      if (n !== R.lastBeep && n >= 1 && n <= 3) { R.lastBeep = n; banner(String(n), null, 0.8); A.play('count'); }
      if (inp.thrust && R.startPress === null && R.t > -3.5) R.startPress = R.t;
      if (!inp.thrust) R.startPress = null;
      if (before < 0 && R.t >= 0) {
        banner('GO!', null, 0.9); A.play('go'); chatter('start');
        if (R.startPress !== null && R.startPress > -1.0) { R.ship.boostT = 1.3; R.boostKind = -1; callout('ROCKET START!', '#7ff4ff'); A.play('boost'); }
        tip('gates');
      }
      for (const r of R.racers) if (r.ai) P.aiStep(r.ai, tr, R.vprof, 0, { mul: 1, t: 0, started: false });
      updateShipsVisual(dt);
      return;
    }
    if (!R.finished) R.t += dt;
    else R.endT += dt;
    // Player physics in fixed steps.
    const s = R.ship;
    if (G.boostPress) {
      G.boostPress = false;
      if (R.finished) { /* nothing */ } else if (R.cells > 0 && s.boostT < 0.4) { R.cells--; s.boostT = 1.5; s.boostTier = 0; R.boostKind = -1; A.play('boost'); S.shake(0.4); }
      else if (R.cells === 0) A.play('blocked');
    }
    const pin = R.finished ? { thrust: 0.4, retro: 0, steer: 0 } : inp;
    if (R.tow) pin.thrust = inp.thrust;
    R.acc += sdt;
    let steps = 0;
    while (R.acc >= P.DT && steps < 40) {
      R.acc -= P.DT; steps++;
      const x0 = s.x, z0 = s.z;
      R.ev.length = 0;
      if (R.finished) autopilotInput(R, pin);
      P.stepShip(s, pin, wobj, R.prm, P.DT, R.ev);
      if (R.tow) stepTow(R, P.DT);
      for (const e of R.ev) raceEvent(R, e);
      if (!R.finished) checkGates(R, x0, z0);
    }
    if (s.boostT <= 0) R.boostKind = 0; else if (s.boostTier > 0) R.boostKind = s.boostTier;
    // Progress along the lane.
    const nr = P.nearest(tr, s.x, s.z, R.hint, 170);
    let ds = (nr.i - R.hint) * tr.step; if (ds > tr.L / 2) ds -= tr.L; if (ds < -tr.L / 2) ds += tr.L;
    R.sU += ds; R.hint = nr.i; R.laneD = nr.d;
    checkGateProgress(R);
    // Are we flying a shortcut?
    if (tr.shortcuts.length && !R.finished && R.laneD > tr.half + 4) {
      let on = null;
      for (const sc of tr.shortcuts) {
        for (let k = 0; k < sc.pts.length; k += 2) { const p = sc.pts[k]; if (Math.abs(p.x - s.x) < 30 && Math.abs(p.z - s.z) < 30 && Math.hypot(p.x - s.x, p.z - s.z) < sc.w + 8) { on = sc.id; break; } }
        if (on) break;
      }
      if (on && R.onSc !== on) { R.onSc = on; if (on === 'corridor') chatter('corridor'); }
    }
    const gateS = R.next === 0 ? tr.L : tr.gates[R.next].s;
    const cap = R.lapsDone * tr.L + gateS + 60;
    const player = R.racers[0];
    player.prog = R.finished ? 1e9 - R.finishT : Math.min(R.sU, cap);
    // Wrong way / missed gate / lost.
    const tdot = (s.vx * tr.tx[nr.i] + s.vz * tr.tz[nr.i]);
    if (!R.finished) {
      R.wrongT = tdot < -8 ? R.wrongT + dt : 0;
      const missed = R.sU > cap + 140;
      setWarn(R.wrongT > 1 ? 'WRONG WAY' : missed ? 'MISSED A GATE · FOLLOW THE ARROW' : '');
      if (R.wrongT > 1) tip('wrong');
      R.offT = nr.d > 430 ? R.offT + dt : 0;
      if (R.offT > 2.2) respawn(R);
    } else setWarn('');
    // Rivals.
    const t = R.t;
    for (const r of R.racers) {
      if (!r.ai) continue;
      const a = r.ai;
      if (r.dnf) continue;
      const gap = a.s - player.prog;
      let mul = 1 - clamp(gap / 520, -1, 1) * (gap > 0 ? 0.12 : 0.075);
      if (R.finished) mul = 1;
      mul *= 1 + r.rival.wobble * Math.sin(t * 0.37 + a.phase * 2);
      if (R.event && r.id === R.event.def.who && R.event.state === 'wait' && R.lapsDone <= 0) {
        // The rival who'll break down paces just ahead of you on lap one.
        const want = player.prog + 240;
        mul = clamp(1 + (want - a.s) / 300, 0.6, 1.25);
      }
      P.aiStep(a, tr, R.vprof, sdt, { mul, t, started: true });
      r.prog = r.done ? 1e9 - r.time : a.s;
      if (!r.done && a.s >= R.laps * tr.L) { r.done = true; r.time = R.t + R.endT; }
      // Bumping a rival.
      const dx = s.x - a.x, dz = s.z - a.z, d = Math.hypot(dx, dz);
      if (d < 3.6 && d > 0.01) {
        const nx = dx / d, nz = dz / d;
        s.x = a.x + nx * 3.6; s.z = a.z + nz * 3.6;
        const avx = Math.cos(a.h) * a.v, avz = Math.sin(a.h) * a.v;
        const rv = (s.vx - avx) * nx + (s.vz - avz) * nz;
        if (rv < 0) { s.vx -= nx * rv * 1.3; s.vz -= nz * rv * 1.3; if (s.bumpT <= 0) { A.play('nudge'); s.bumpT = 0.3; } }
      }
    }
    if (R.event) stepEvent(R, dt);
    // Boost cells.
    tr.cells.forEach((c, i) => {
      if (R.cellT[i] > 0) { R.cellT[i] -= dt; if (R.cellT[i] <= 0) S.cellShow(i, true); return; }
      if (Math.hypot(c.x - s.x, c.z - s.z) < 5) {
        R.cellT[i] = 6; S.cellShow(i, false);
        if (R.cells < 3) { R.cells++; R.counters.cells++; A.play('cell'); if (R.counters.cells === 1) tip('cells'); }
        else A.play('cellFull');
      }
    });
    // Positions.
    const sorted = R.racers.filter(r => !r.dnf).slice().sort((a, b) => b.prog - a.prog);
    R.place = sorted.indexOf(player) + 1;
    if (!R.finished && R.t > 3) {
      if (R.place === 1 && R.prevPlace !== 1) { chatter('lead'); A.play('lead'); }
      R.prevPlace = R.place;
    }
    if (R.finished && R.endT > 3.2 && !R.resultsShown) { R.resultsShown = true; raceResults(R); }
    // Skim tips.
    if (s.alt !== undefined && s.near && s.alt < 200 && !R.finished) tip('skim');
    updateShipsVisual(dt);
  }
  function autopilotInput(R, pin, race) {
    const s = R.ship, tr = R.tr;
    const q = P.at(tr, R.sU + 16 + s.speed * 0.5);
    const want = Math.atan2(q.z - s.z, q.x - s.x);
    const vel = s.speed > 3 ? Math.atan2(s.vz, s.vx) : s.h;
    const nose = want + clamp(P.wrapA(want - vel) * 1.1, -0.9, 0.9);
    pin.steer = clamp(P.wrapA(nose - s.h) * 3.2, -1, 1);
    if (race) {
      if (!R.autoVp) R.autoVp = P.speedProfile(tr, { aLat: 40, vTop: R.prm.vmax + 6, skim: 30, accel: R.prm.thrust * 0.8, decel: R.prm.retro * 1.4 });
      const vt = R.autoVp[P.idx(tr, R.sU + 10)] * (typeof race === 'number' ? race : 1);
      pin.thrust = s.speed < vt ? 1 : 0; pin.retro = s.speed > vt + 10 ? 1 : 0;
    } else { pin.thrust = s.speed < 45 ? 1 : 0; pin.retro = s.speed > 60 ? 1 : 0; }
  }
  function raceEvent(R, e) {
    if (e.type === 'slingshot') {
      const names = ['', 'BLUE', 'ORANGE', 'PURPLE'], cols = ['', '#6fb6ff', '#ffa030', '#d06bff'];
      callout(`${names[e.tier]} SLINGSHOT!`, cols[e.tier], e.tier === 3);
      A.play('sling' + e.tier); S.shake(0.3 + e.tier * 0.25);
      if (e.tier === 3) { R.counters.purple++; if (Math.random() < 0.5) chatter('purple'); }
      R.boostKind = e.tier;
    } else if (e.type === 'bump') {
      A.play('bump'); S.shake(1.2); R.counters.bumps++;
      if (R.counters.bumps === 1) chatter('bump');
    } else if (e.type === 'rock') { A.play('rock'); S.shake(0.7); R.counters.bumps++; }
  }
  function checkGates(R, x0, z0) {
    const s = R.ship, tr = R.tr, g = tr.gates[R.next];
    if (P.crossGate(g, x0, z0, s.x, s.z)) passGate(R);
  }
  /* Forgiving checkpoints: going past a gate along the track counts too, as
   * long as you're near the lane (so running a little wide never sends you back). */
  function checkGateProgress(R) {
    if (R.finished || R.wrongT > 0) return;
    const tr = R.tr;
    const target = R.next === 0 ? (R.lapsDone + 1) * tr.L : R.lapsDone * tr.L + tr.gates[R.next].s;
    if (R.sU >= target && R.laneD < tr.half + 45) passGate(R);
  }
  function passGate(R) {
    const tr = R.tr, g = tr.gates[R.next];
    R.lastGate = g;
    if (g.rejoin === 'needle' && R.onSc === 'needle') { chatter('needle'); if (R.opt.story) addXP(20, 'Threaded the Needle'); else toast('Threaded the Needle!', 'gold'); }
    if (g.rejoin) R.onSc = null;
    if (R.next === 0) {
      R.lapsDone++;
      if (R.lapsDone >= 1) {
        const lt = R.t - R.lapStart; R.lapTimes.push(lt);
        const key = R.id + '.lap';
        if (!save.best[key] || lt < save.best[key]) { save.best[key] = lt; persist(); }
      }
      R.lapStart = R.t;
      if (R.lapsDone >= R.laps) { finishRace(R); return; }
      if (R.lapsDone >= 1) {
        const final = R.lapsDone === R.laps - 1;
        banner(final ? 'FINAL LAP' : `LAP ${R.lapsDone + 1}`, R.lapTimes.length ? fmt(R.lapTimes[R.lapTimes.length - 1]) : null, 1.6);
        A.play(final ? 'finalLap' : 'lap');
        if (final) { chatter('final'); A.raceIntensity(2); } else chatter('lap2');
      }
    } else A.play('gate', R.next / tr.gates.length);
    R.next = (R.next + 1) % tr.gates.length;
    S.setGate(R.next, R.lapsDone === R.laps - 1);
  }
  function respawn(R) {
    const tr = R.tr, s = R.ship;
    const g = R.lastGate || tr.gates[(R.next - 1 + tr.gates.length) % tr.gates.length];
    const q = P.at(tr, g.s + 6);
    s.x = q.x; s.z = q.z; s.vx = q.tx * 25; s.vz = q.tz * 25; s.h = Math.atan2(q.tz, q.tx); s.w = 0; s.charge = 0;
    const nr = P.nearest(tr, s.x, s.z);
    let ds = (nr.i - R.hint) * tr.step; if (ds > tr.L / 2) ds -= tr.L; if (ds < -tr.L / 2) ds += tr.L;
    R.sU += ds; R.hint = nr.i; R.offT = 0;
    toast('A tow drone pulled you back to the track');
    A.play('tow'); S.snapCamera();
  }
  function setWarn(t) { const el = $('#warn'); if (el._t !== t) { el._t = t; el.textContent = t; el.classList.toggle('hidden', !t); if (t) A.play('warn'); } }
  function finishRace(R) {
    R.finished = true; R.finishT = R.t;
    const player = R.racers[0];
    player.done = true; player.time = R.t;
    const ahead = R.racers.filter(r => r.ai && r.done && !r.dnf && r.time <= R.t).length;
    R.finalPlace = ahead + 1;
    banner('FINISH!', `${R.finalPlace}${ord(R.finalPlace)} place`, 2.6);
    A.play(R.finalPlace <= 3 ? 'finishGood' : 'finish');
    A.raceIntensity(0);
    G.cine = { kind: 'finish', t: 0 };
    setWarn('');
    const key = R.id + '.race';
    if (!save.best[key] || R.t < save.best[key]) { save.best[key] = R.t; persist(); }
  }
  /* Rivals still racing: estimate when they'd cross the line. */
  function projectedTimes(R) {
    const tr = R.tr;
    return R.racers.map(r => {
      if (r.player) return { r, time: r.time };
      if (r.dnf) return { r, time: Infinity, dnf: true };
      if (r.done) return { r, time: r.time };
      const rem = R.laps * tr.L - r.ai.s;
      return { r, time: R.t + R.endT + rem / Math.max(30, r.ai.v || 50) };
    }).sort((a, b) => (a.time - b.time));
  }
  function raceResults(R) {
    const list = projectedTimes(R);
    const place = list.findIndex(x => x.r.player) + 1;
    const story = R.opt.story;
    let xp = 0;
    if (story) {
      xp = C.xp.place[place - 1] || 10;
      list.forEach((x, i) => { save.cup[x.r.id] = (save.cup[x.r.id] || 0) + (x.dnf ? 0 : (C.cupPoints[i] || 0)); });
      persist();
    }
    const rows = list.map((x, i) => `<tr class="${x.r.player ? 'me' : ''}"><td>${i + 1}${ord(i + 1)}</td><td><i class="dot" style="background:${x.r.color}"></i>${esc(x.r.name)}</td><td>${x.dnf ? 'Out (safe)' : (x.r.player || x.r.done ? '' : '~') + fmt(x.time)}</td><td>+${x.dnf ? 0 : (C.cupPoints[i] || 0)}</td></tr>`).join('');
    const best = R.lapTimes.length ? Math.min.apply(null, R.lapTimes) : NaN;
    const finalRace = R.id === 'grand' && story;
    const html = `<p class="kicker">${esc(R.tr.def.name)}</p><h2>${place}${ord(place)} place${place === 1 ? '!' : ''}</h2>
      <table class="results"><thead><tr><th></th><th>Pilot</th><th>Time</th><th>Cup</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="statline"><span>Best lap <b>${fmt(best)}</b></span><span>Purple slingshots <b>${R.counters.purple}</b></span><span>Boost cells <b>${R.counters.cells}</b></span><span>Bumps <b>${R.counters.bumps}</b></span></div>
      ${story ? `<p class="xpline">+${xp} XP</p>` : ''}
      ${story && place > 3 && !finalRace ? '<p class="warnline">Your Cup points still count, and the story carries on. Want a better place? Race again, and try a purple slingshot or a boost cell on the straights.</p>' : ''}
      <div class="row">${story ? '<button class="btn go" id="r-next">Continue</button>' : ''}<button class="btn" id="r-retry">Race again</button>${story ? '' : '<button class="btn" id="r-menu">Menu</button>'}</div>`;
    A.play(place === 1 ? 'win' : place <= 3 ? 'medal' : 'lose');
    const m = openModal(html, { noClose: true, cls: 'results-modal' });
    if (story && xp) { save.xp += xp; persist(); }
    const nx = m.querySelector('#r-next'), rt = m.querySelector('#r-retry'), mn = m.querySelector('#r-menu');
    if (nx) nx.onclick = () => {
      A.play('ui'); closeModal(true);
      save.flags[R.id + 'Place'] = place;
      if (R.id === 'grand') { save.flags.finalPlace = place; }
      logLevel({ raceName: R.tr.def.name, place });
      if (!save.notes.assist) { save.notes.assist = true; toast('<b>Flight log</b> · new note: Flight Assist', 'gold'); }
      persist();
      checkLevel(() => R.opt.onDone && R.opt.onDone());
    };
    rt.onclick = () => { A.play('ui'); closeModal(true); if (story && xp) { save.xp -= xp; list.forEach((x, i) => { save.cup[x.r.id] = Math.max(0, (save.cup[x.r.id] || 0) - (x.dnf ? 0 : (C.cupPoints[i] || 0))); }); persist(); } startRace(R.id, R.opt); };
    if (mn) mn.onclick = () => { A.play('ui'); toTitle(); };
  }

  /* ---------- final race: the mayday ---------- */
  function stepEvent(R, dt) {
    const E = R.event, tr = R.tr, s = R.ship;
    const rr = R.racers.find(r => r.id === E.def.who);
    if (E.state === 'wait') {
      if (R.lapsDone === 0 && R.sU > E.def.at * tr.L) {
        E.state = 'drift';
        rr.dnf = true;
        const a = rr.ai;
        const k = world.bodies.find(b => b.id === 'kessa');
        E.d = { x: a.x, z: a.z, vx: Math.cos(a.h) * a.v * 0.4, vz: Math.sin(a.h) * a.v * 0.4, drag: 0.9, gScale: 0.25, h: a.h, spin: 1.5 };
        E.kessa = k; E.t = 0; E.passS = R.sU;
        openRadioDialogue('mayday');
        A.play('mayday');
        tip('tow', true);
      }
      return;
    }
    if (E.state === 'drift' || E.state === 'tow') {
      E.t += dt;
      const d = E.d;
      const sdt = dt * C.gameSpeed;
      if (E.state === 'drift') {
        // Sinking slowly toward the clouds.
        const nn = Math.max(1, P.DT);
        for (let t = 0; t < sdt; t += nn) P.stepDrifter(d, wobj, Math.min(nn, sdt - t));
        d.h += d.spin * dt;
        const dist = Math.hypot(d.x - s.x, d.z - s.z);
        R.towable = dist < 22;
        setPrompt(R.towable ? (isTouch() ? 'Tap TOW to clamp onto Koro' : 'Press E to clamp onto Koro') : (dist < 200 ? 'Koro is drifting toward Kessa' : ''));
        if (R.towable && G.actionPress) { G.actionPress = false; E.state = 'tow'; R.tow = { d, len: 9, k: 9 * R.prm.tow, mB: 0.7 }; d.drag = 0.25; d.gScale = 1; A.play('clamp'); radio('koro', 'Whoa! You grabbed me! Pull me OUT, away from the planet!'); setPrompt('Pull Koro away from Kessa (out of the glowing band)'); }
        if (R.sU > E.passS + 650 && E.state === 'drift') { E.state = 'left'; save.flags.helpedKoro = false; persist(); setPrompt(''); radio('radio', 'Station drones are on their way to Koro. The race goes on!'); }
      } else {
        const alt = Math.hypot(d.x - E.kessa.x, d.z - E.kessa.z) - E.kessa.R;
        d.h = Math.atan2(s.z - d.z, s.x - d.x);
        if (alt > E.kessa.band + 95) {
          E.state = 'saved'; R.tow = null; S.setTether(null);
          save.flags.helpedKoro = true; persist();
          setPrompt('');
          A.play('saved'); addXP(C.xp.rescue, 'Rescued Koro');
          R.cells = 3; save.flags.needle = true; persist();
          const sc = tr.shortcuts.find(x => x.id === 'needle'); if (sc) S.shortcutVisible(tr, 'needle', true, true);
          openRadioDialogue('rescued');
        }
      }
      S.shipState(rr.idx, { x: d.x, z: d.z, h: d.h, bank: 0.3, thrust: 0, t: R.t, towing: E.state === 'tow' }, dt);
      if (E.state === 'tow') S.setTether(s.x, s.z, d.x, d.z);
    } else if (E.state === 'saved') {
      E.t += dt;
      const d = E.d;
      d.x += Math.cos(d.h) * 12 * dt; d.z += Math.sin(d.h) * 12 * dt;
      S.shipState(rr.idx, { x: d.x, z: d.z, h: d.h, thrust: 0.2, t: R.t, visible: E.t < 30 }, dt);
    } else if (E.state === 'left') {
      S.shipState(rr.idx, { visible: false }, dt);
    }
  }
  function stepTow(R, dt) {
    const T = R.tow; const d = T.d;
    P.stepDrifter(d, wobj, dt);
    P.tether(R.ship, d, T.len, T.k, dt, 1, T.mB);
  }
  /* Radio lines that play during a race without pausing it. */
  function openRadioDialogue(id) {
    const lines = C.dialogues[id];
    lines.forEach((ln, i) => setTimeout(() => { if (G.race) radio(ln.who, ln.text, 3.6); }, i * 3800));
  }
  function setPrompt(t) { const el = $('#prompt'); if (el._t !== t) { el._t = t; el.textContent = t; el.classList.toggle('hidden', !t); } $('#touch [data-t="action"]').classList.toggle('hidden', !(G.race && G.race.towable) && !(G.trial && G.trial.towable)); }

  /* ==========================================================
   * TRIALS (puzzle levels)
   * ========================================================== */
  function startTrial(id, opt) {
    opt = opt || {};
    hideTitle(); endModes(); G.attract = null;
    const def = Wd.trials[id];
    const st = statsNow();
    const prm = P.params(st, settings.assist);
    if (def.predict) prm.predict = Math.max(prm.predict, def.predict);
    S.setTrack(null);
    S.setBarrier(!!save.flags.corridor);
    S.setTrial(def);
    const ship = P.newShip(def.start.x, def.start.z, def.start.h);
    if (def.start.v) { ship.vx = Math.cos(def.start.h) * def.start.v; ship.vz = Math.sin(def.start.h) * def.start.v; }
    if (isFinite(def.fuel)) ship.fuel = def.fuel * prm.fuelMul;
    G.trial = { id, def, prm, st, ship, opt, t: 0, acc: 0, ev: [], ring: 0, hold: 0, ringState: (def.rings || []).map((r, i) => i === 0 ? 1 : 0), phase: 'fly', beacons: [0, 0, 0], beaconT: null, done: false, fail: null, bumps: 0, fuel0: ship.fuel, predBuf: [], tow: null };
    for (let i = 1; i < 6; i++) S.shipState(i, { visible: false }, 0.016);
    S.clearTrails(); S.snapCamera();
    G.scene = 'trial'; G.paused = false; G.map = false;
    showHud('trial');
    A.stopMusic(); A.startRace(-1); A.engine(true);
    G.trial.hinted = 0;
    $('#obj-steps').classList.add('hidden'); $('#obj-steps')._k = null;
    if (id === 'deadstop') { G.trial.school = { thrust: 0, turn: 0, coast: 0, brake: 0 }; renderSchool(); trialObjective(); tip('thrust', true); }
    else if (id === 'borrowed') { trialObjective(); tip('fuel', true); setTimeout(() => G.trial && tip('predict', true), 4000); }
    else if (id === 'clearance') { G.trial.phase = 'find'; trialObjective(); }
    S.trialState(trialVisual());
  }
  /* Level 1 teaches by doing: each control ticks off once you've used it. */
  const SCHOOL = [['thrust', 'Thrust', 'W / ↑', 'THRUST', 0.4], ['turn', 'Turn', 'A D / ← →', '◀ ▶', 0.4], ['coast', 'Let go and drift', '', '', 1.0], ['brake', 'Brake (or flip round and thrust)', 'S / ↓', 'BRAKE', 0.4]];
  function renderSchool() {
    const T = G.trial, el = $('#obj-steps');
    if (!T || !T.school) { el.classList.add('hidden'); return; }
    const key = SCHOOL.map(r => T.school[r[0]] >= r[4] ? 1 : 0).join('');
    if (el._k === key) return; el._k = key;
    el.classList.remove('hidden');
    el.innerHTML = SCHOOL.map(r => { const ok = T.school[r[0]] >= r[4]; const k = isTouch() ? r[3] : r[2]; return `<li class="${ok ? 'ok' : ''}"><i>${ok ? '✓' : ''}</i>${esc(r[1])}${k ? ` <kbd>${esc(k)}</kbd>` : ''}</li>`; }).join('');
    if (key !== '0000') A.play('xp');
  }
  function trialVisual() {
    const T = G.trial;
    return { rings: T.ringState, hold: T.hold / (T.def.hold || 1), beacons: T.beacons, showBeacons: T.phase === 'beacons', showHauler: T.id === 'clearance' && (T.phase === 'tow' || T.phase === 'find' || T.phase === 'talk'), hauler: T.hauler ? { x: T.hauler.x, z: T.hauler.z, h: T.hauler.h } : null };
  }
  function trialObjective() {
    const T = G.trial, d = T.def;
    let title = d.name, text = '';
    if (T.id === 'deadstop') text = `Stop inside ring ${Math.min(T.ring + 1, 3)} of 3. Speed must be under ${d.stopSpeed}.`;
    else if (T.id === 'borrowed') text = 'Reach the gold relay beacon on the far side of Kessa before time runs out.';
    else if (T.phase === 'find') text = 'Find Foreman Ama’s rig inside the Shoal (follow the arrow). Mind the ice.';
    else if (T.phase === 'tow') text = T.tow ? 'Tow the hauler back to Ama’s rig.' : 'Fly to the stuck ice hauler and clamp on (E).';
    else if (T.phase === 'beacons') text = `Fly through all three purple beacons within ${d.window} seconds.`;
    else if (T.phase === 'talk') text = 'Talk to Foreman Ama.';
    $('#obj-title').textContent = title; $('#obj-text').textContent = text;
  }
  function stepTrial(dt) {
    const T = G.trial, d = T.def, s = T.ship;
    const sdt = dt * C.gameSpeed;
    readInput();
    if (T.done || T.phase === 'talk') { updateShipsVisual(dt); return; }
    T.t += dt;
    if (G.boostPress) G.boostPress = false;
    T.acc += sdt;
    let steps = 0;
    while (T.acc >= P.DT && steps < 40) {
      T.acc -= P.DT; steps++;
      T.ev.length = 0;
      P.stepShip(s, G.input, wobj, T.prm, P.DT, T.ev);
      if (T.tow) { P.stepDrifter(T.hauler, wobj, P.DT); P.tether(s, T.hauler, T.tow.len, T.tow.k, P.DT, 1, T.tow.mB); }
      for (const e of T.ev) {
        if (e.type === 'bump') { A.play('bump'); S.shake(1); T.bumps++; }
        else if (e.type === 'rock') { A.play('rock'); S.shake(0.6); T.bumps++; }
        else if (e.type === 'slingshot') { const n = ['', 'BLUE', 'ORANGE', 'PURPLE'], c = ['', '#6fb6ff', '#ffa030', '#d06bff']; callout(`${n[e.tier]} SLINGSHOT!`, c[e.tier], e.tier === 3); A.play('sling' + e.tier); }
      }
    }
    if (T.id === 'deadstop') {
      const r = d.rings[T.ring];
      const sc = T.school;
      if (sc) {
        if (G.input.thrust) sc.thrust += dt;
        if (G.input.steer) sc.turn += dt;
        if (!G.input.thrust && !G.input.retro && s.speed > 4) sc.coast += dt;
        const fwd = s.vx * Math.cos(s.h) + s.vz * Math.sin(s.h);
        if (G.input.retro || (G.input.thrust && fwd < -1)) sc.brake += dt;
        renderSchool();
      }
      if (T.t > 3 && s.speed > 6 && !G.input.thrust) tip('coast');
      if (r) {
        const dist = Math.hypot(r.x - s.x, r.z - s.z);
        if (dist < 70 && s.speed > 12) tip('brake');
        if (dist < d.ringR - 1.5 && s.speed < d.stopSpeed) {
          T.hold += dt;
          if (T.hold >= d.hold) {
            T.ringState[T.ring] = 2; T.ring++; T.hold = 0; A.play('dock');
            if (T.ring < d.rings.length) { T.ringState[T.ring] = 1; callout('DOCKED!', '#7dffb2'); }
            trialObjective();
            if (T.ring >= d.rings.length) completeTrial();
          }
        } else T.hold = Math.max(0, T.hold - dt * 2);
      }
    } else if (T.id === 'borrowed') {
      const b = d.beacon;
      if (Math.hypot(b.x - s.x, b.z - s.z) < b.r) completeTrial();
      else if (T.t > d.time) failTrial('Out of time. Try diving closer to Kessa: skim the glowing band for a slingshot.');
      if (s.fuel <= 0 && !T.noFuelTold) { T.noFuelTold = true; toast('Out of fuel! Gravity is your only engine now.', 'warn'); }
      if (s.fuel <= 0 && s.speed < 4 && s.alt < 8) T.stuckT = (T.stuckT || 0) + dt; else T.stuckT = 0;
      if (T.stuckT > 1.5) failTrial('Stranded on the clouds of Kessa with no fuel. Come in at a shallower angle so gravity swings you round instead of pulling you down.');
      const away = Math.hypot(s.x, s.z);
      if (s.fuel <= 0 && away > 1500) failTrial('You drifted off into deep space. Aim closer to Kessa so its gravity can catch you.');
    } else if (T.id === 'clearance') stepClearance(T, dt);
    if (T.opt.story && !T.done) {
      const marks = [40, 75, 110];
      if (T.hinted < marks.length && T.t > marks[T.hinted]) {
        const H = C.hints[T.id] || [], k = Math.min(H.length - 1, T.hinted + (G.fails[T.id] || 0));
        if (T.hinted < 2) { if (H[k]) hint(H[k]); }
        else hint('Stuck? Press Esc to pause. You can skip this trial and come back to it later from Quick race.', 'Need a hand?');
        T.hinted++;
      }
    }
    S.trialState(trialVisual());
    updateShipsVisual(dt);
  }
  function stepClearance(T, dt) {
    const d = T.def, s = T.ship;
    if (T.phase === 'find') {
      if (Math.hypot(d.rig.x - s.x, d.rig.z - s.z) < d.rig.r + 24) {
        T.phase = 'talk'; trialObjective();
        s.vx *= 0.1; s.vz *= 0.1;
        A.play('dock');
        G.cine = null;
        openDialogue('ama', () => {
          if (save.flags.corridor) { completeTrial(); return; }
          if (save.flags.task === 'tow') { T.phase = 'tow'; T.hauler = { x: d.hauler.x, z: d.hauler.z, vx: 0, vz: 0, drag: 0.8, gScale: 0.5, h: 0 }; }
          else { T.phase = 'beacons'; T.beacons = [0, 0, 0]; T.beaconT = null; }
          trialObjective();
        });
      }
    } else if (T.phase === 'tow') {
      const h = T.hauler;
      if (!T.tow) {
        const dist = Math.hypot(h.x - s.x, h.z - s.z);
        T.towable = dist < 24;
        setPrompt(T.towable ? (isTouch() ? 'Tap TOW to clamp onto the hauler' : 'Press E to clamp onto the hauler') : '');
        if (T.towable && G.actionPress) { G.actionPress = false; T.tow = { len: 12, k: 10 * T.prm.tow, mB: d.hauler.mass }; h.drag = 0.6; A.play('clamp'); trialObjective(); setPrompt('Tow it to the rig. It’s heavy: thrust steady.'); }
      } else {
        h.h = Math.atan2(s.z - h.z, s.x - h.x);
        S.setTether(s.x, s.z, h.x, h.z);
        if (Math.hypot(d.rig.x - h.x, d.rig.z - h.z) < d.rig.r + 38) {
          T.tow = null; S.setTether(null); setPrompt(''); A.play('saved');
          T.phase = 'talk'; trialObjective();
          s.vx *= 0.2; s.vz *= 0.2;
          openDialogue('ama_done', () => completeTrial());
        }
      }
    } else if (T.phase === 'beacons') {
      d.beacons.forEach((b, i) => {
        if (!T.beacons[i] && Math.hypot(b.x - s.x, b.z - s.z) < 11) {
          T.beacons[i] = 1; A.play('gate', i / 3);
          if (T.beaconT === null) T.beaconT = T.t;
          const n = T.beacons.reduce((a, c) => a + c, 0);
          callout(`BEACON ${n}/3`, '#c59bff');
          if (n === 3) {
            T.phase = 'talk'; trialObjective(); A.play('saved');
            s.vx *= 0.3; s.vz *= 0.3;
            openDialogue('ama_done', () => completeTrial());
          }
        }
      });
      if (T.beaconT !== null && T.phase === 'beacons' && T.t - T.beaconT > d.window) {
        T.beacons = [0, 0, 0]; T.beaconT = null; A.play('lose'); toast('The beacons fell out of sync. Plan a quicker route and try again.', 'warn');
      }
    }
  }
  function failTrial(msg) {
    const T = G.trial; if (T.done) return;
    T.done = true; A.play('lose');
    const n = G.fails[T.id] = (G.fails[T.id] || 0) + 1;
    const H = C.hints[T.id] || [], h = H[Math.min(H.length - 1, n - 1)];
    const canSkip = T.opt.story && n >= 2;
    const m = openModal(`<p class="kicker">${esc(T.def.name)}</p><h2>Not quite</h2><p>${esc(msg)}</p>
      ${h ? `<div class="note hintnote"><b>Hint ${Math.min(n, H.length)} of ${H.length}</b><p>${esc(h)}</p></div>` : ''}
      <div class="row"><button class="btn go" id="t-retry">Try again</button>${canSkip ? '<button class="btn" id="t-skip">Skip this trial</button>' : ''}${T.opt.story ? '' : '<button class="btn" id="t-menu">Menu</button>'}</div>
      ${canSkip ? '<p class="dim small">Skipping keeps the story going with no medal or XP. Replay it any time from Quick race.</p>' : ''}`, { noClose: true });
    m.querySelector('#t-retry').onclick = () => { closeModal(true); startTrial(T.id, T.opt); };
    const sk = m.querySelector('#t-skip'); if (sk) sk.onclick = () => skipTrial(T);
    const mn = m.querySelector('#t-menu'); if (mn) mn.onclick = () => toTitle();
  }
  function skipTrial(T) {
    closeModal(true); G.paused = false; A.resume();
    T.done = true;
    if (T.id === 'clearance' && !save.flags.corridor) { delete save.flags.task; toast('The miners’ corridor stays shut, so you’ll race the long way round.', 'warn'); }
    logLevel({ trialName: T.def.name, trial: { skipped: true } });
    toast(`${esc(T.def.name)} skipped. Replay it any time from Quick race.`);
    if (T.opt.onDone) T.opt.onDone();
  }
  function completeTrial() {
    const T = G.trial; if (T.done) return;
    T.done = true;
    if (T.id === 'clearance') { save.flags.corridor = true; persist(); S.setBarrier(true); }
    const time = T.t;
    const md = T.def.medals;
    const medal = time <= md[0] ? 'gold' : time <= md[1] ? 'silver' : 'bronze';
    const xp = C.xp.trial + C.xp.medal[medal];
    const key = T.id + '.trial';
    if (!save.best[key] || time < save.best[key]) save.best[key] = time;
    save.xp += xp; persist();
    A.play('medal');
    setPrompt('');
    const noteId = { deadstop: 'newton', borrowed: 'oberth', clearance: 'rings' }[T.id];
    const note = C.notes[noteId];
    if (noteId) save.notes[noteId] = true;
    if (T.opt.story) logLevel({ trialName: T.def.name, trial: { medal, time } });
    persist();
    const how = T.id === 'clearance' ? ({ talk: 'You talked Ama round.', tow: 'You towed the hauler home.' }[save.flags.solvedBy || (save.flags.task === 'tow' ? 'tow' : '')] || 'You synced the relay beacons.') : '';
    const m = openModal(`<p class="kicker">Trial complete</p><h2>${esc(T.def.name)}</h2>
      <div class="medal ${medal}"><span>${medal.toUpperCase()}</span></div>
      <p class="center">Time <b>${fmt(time)}</b> · Gold under ${fmt(md[0])}${how ? '<br>' + esc(how) : ''}</p>
      <p class="xpline">+${xp} XP</p>
      ${note ? `<div class="note"><b>Flight note: ${esc(note.title)}</b><p>${esc(note.text)}</p>${quizHtml(noteId)}</div>` : ''}
      <div class="row">${T.opt.story ? '<button class="btn go" id="t-next">Continue</button>' : ''}<button class="btn ${T.opt.story ? '' : 'go'}" id="t-retry">Try for a better medal</button>${T.opt.story ? '' : '<button class="btn" id="t-menu">Menu</button>'}</div>`, { noClose: true });
    bindQuiz(m);
    const nx = m.querySelector('#t-next'), rt = m.querySelector('#t-retry'), mn = m.querySelector('#t-menu');
    if (nx) nx.onclick = () => { A.play('ui'); closeModal(true); checkLevel(() => T.opt.onDone && T.opt.onDone()); };
    rt.onclick = () => { A.play('ui'); closeModal(true); save.xp -= xp; persist(); if (T.id === 'clearance') { delete save.flags.task; delete save.flags.solvedBy; } startTrial(T.id, T.opt); };
    if (mn) mn.onclick = () => toTitle();
  }
  /* One-question science check under each flight note. First right answer: +10 XP. */
  function quizHtml(id) {
    const q = C.notes[id] && C.notes[id].q; if (!q) return '';
    return `<div class="quiz" data-q="${id}"><small>Quick check${save.quiz[id] ? '' : ' · +10 XP'}</small><p>${esc(q.ask)}</p><div class="qopts">${q.opts.map((o, k) => `<button class="btn" data-a="${k}">${esc(o)}</button>`).join('')}</div><p class="qwhy hidden"></p></div>`;
  }
  function bindQuiz(root) {
    root.querySelectorAll('.quiz').forEach(box => {
      const id = box.dataset.q, q = C.notes[id].q;
      box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
        const k = +b.dataset.a, right = k === q.a;
        box.querySelectorAll('[data-a]').forEach(x => { x.disabled = true; x.classList.toggle('right', +x.dataset.a === q.a); });
        if (!right) b.classList.add('wrong');
        const why = box.querySelector('.qwhy'); why.textContent = (right ? 'Correct! ' : 'Not quite. ') + q.why; why.classList.remove('hidden');
        if (right && !save.quiz[id]) { save.quiz[id] = true; addXP(10, 'science check'); } else A.play(right ? 'medal' : 'ui');
      });
    });
  }
  function restartMode() {
    if (modalOpen() || G.dlg) return;
    if (G.race) { const R = G.race; if (R.resultsShown) return; startRace(R.id, R.opt); }
    else if (G.trial) { const T = G.trial; if (T.done) return; if (T.id === 'clearance' && !save.flags.corridor) { delete save.flags.task; } startTrial(T.id, T.opt); }
  }

  /* ==========================================================
   * SHARED: ship visuals, prediction line, camera, HUD
   * ========================================================== */
  function updateShipsVisual(dt) {
    const M = G.race || G.trial; if (!M) return;
    const s = M.ship;
    const bk = G.race ? G.race.boostKind : (s.boostT > 0 ? s.boostTier : 0);
    S.shipState(0, { x: s.x, z: s.z, h: s.h, bank: (s.w / M.prm.turn) * 0.55, thrust: Math.max(s.thrustOut, s.boostT > 0 ? 1 : 0), retro: s.retroOut, boost: s.boostT > 0 ? (bk || -1) : 0, bump: Math.max(0, s.bumpT) * 2.5, steer: G.input.steer, t: G.t, towing: !!(M.tow), trail: G.map || !!(G.cine && G.cine.kind === 'finish') }, dt);
    if (G.race) {
      const R = G.race;
      for (const r of R.racers) {
        if (!r.ai || r.dnf) continue;
        const a = r.ai;
        S.shipState(r.idx, { x: a.x, z: a.z, h: a.h, bank: a.bank, thrust: a.thrust, boost: a.boost > 0.5 ? 3 : 0, t: G.t }, dt);
      }
    }
    // Prediction line (Navigation sets how far it looks).
    if (!(G.race && G.race.finished)) {
      const hit = P.predict(s, wobj, M.prm, M.prm.predict, M.predBuf);
      S.setPrediction(M.predBuf, !!hit);
    } else S.setPrediction(null);
    // Audio.
    A.engineSet(s.thrustOut + s.retroOut * 0.5, s.speed, s.boostT > 0);
    A.skim(s.charge || 0);
    // Camera.
    if (G.cine && G.cine.kind === 'finish') { G.cine.t += dt; stepCine(dt); }
    else if (M.phase === 'talk' && G.trial) S.camOrbit({ x: M.def.rig.x, z: M.def.rig.z, dist: 70, yaw: 2.2 + G.t * 0.05, pitch: 0.3, lookY: 8, fov: 50, ease: 2 }, dt);
    else S.camChase(0, dt, { speed: s.speed, vx: s.vx, vz: s.vz, boost: s.boostT > 0, map: G.map, reduce: settings.reduce, dist: settings.camFar ? 19 : 13 });
  }

  function showHud(mode) {
    $('#hud').classList.remove('hidden');
    $('#hud').dataset.mode = mode;
    $('#hud-pos').classList.toggle('hidden', mode !== 'race');
    $('#hud-obj').classList.toggle('hidden', mode !== 'trial');
    $('#touch').classList.toggle('hidden', !isTouch());
    setWarn(''); setPrompt('');
    $('#labels').innerHTML = '';
    G.labels = {};
    buildMinimap();
  }
  const hudCache = {};
  const setText = (id, v) => { if (hudCache[id] !== v) { hudCache[id] = v; const el = document.getElementById(id); if (el) el.textContent = v; } };
  function updateHud() {
    const M = G.race || G.trial; if (!M) return;
    const s = M.ship;
    setText('spd', (s.speed * 0.12).toFixed(1));
    const cap = M.prm.vmax + (s.boostT > 0 ? M.prm.boostV : 0);
    $('#spdbar').style.width = Math.min(100, (s.speed / (M.prm.vmax + M.prm.boostV)) * 100) + '%';
    $('#spdbar').classList.toggle('boost', s.boostT > 0);
    // Slingshot charge.
    const ch = $('#charge');
    if (s.charge > 0) {
      ch.classList.remove('hidden');
      $('#chargebar').style.width = (s.charge * 100) + '%';
      ch.dataset.tier = s.chargeTier;
      setText('chargelbl', ['CHARGING', 'BLUE', 'ORANGE', 'PURPLE'][s.chargeTier] + ' SLINGSHOT');
    } else ch.classList.add('hidden');
    if (G.race) {
      const R = G.race;
      setText('place', String(R.finished ? R.finalPlace : R.place)); setText('place-suf', ord(R.finished ? R.finalPlace : R.place));
      setText('lap', String(clamp(R.lapsDone + 1, 1, R.laps)));
      setText('rtime', fmt(Math.max(0, R.finished ? R.finishT : R.t)));
      const cells = $('#cells').children;
      for (let i = 0; i < 3; i++) cells[i].classList.toggle('on', i < R.cells);
      $('#cells').classList.remove('hidden');
    } else {
      const T = G.trial;
      $('#cells').classList.add('hidden');
      let timer = fmt(T.t);
      if (T.id === 'borrowed') timer = fmt(Math.max(0, T.def.time - T.t));
      if (T.id === 'clearance' && T.phase === 'beacons' && T.beaconT !== null) timer = fmt(Math.max(0, T.def.window - (T.t - T.beaconT)));
      setText('obj-time', timer);
      const fuelOn = isFinite(T.fuel0);
      $('#obj-fuel').classList.toggle('hidden', !fuelOn);
      if (fuelOn) $('#obj-fuelbar').style.width = (100 * s.fuel / T.fuel0) + '%';
      $('#obj-speed').classList.toggle('hidden', T.id !== 'deadstop');
      if (T.id === 'deadstop') { setText('obj-spd', (s.speed).toFixed(1)); $('#obj-speed').classList.toggle('ok', s.speed < T.def.stopSpeed); }
    }
    drawMinimap();
    updateArrow();
    updateLabels();
    updatePhysView(s);
  }
  /* Shows the simulation at work: the same numbers physics.js integrates 120 times a second. */
  function updatePhysView(s) {
    const el = $('#phys');
    if (!settings.phys) { if (!el.classList.contains('hidden')) { el.classList.add('hidden'); S.setVectors(null); } return; }
    const g = P.gravity(world.bodies, s.x, s.z), gm = Math.hypot(g.ax, g.az);
    S.setVectors({ x: s.x, z: s.z, vx: s.vx, vz: s.vz, gx: g.ax, gz: g.az });
    el.classList.remove('hidden');
    const near = g.near ? g.near.name : '—';
    el.innerHTML = `<b>Physics view</b><span><i class="c"></i>velocity ${s.speed.toFixed(1)} u/s</span><span><i class="o"></i>gravity ${gm.toFixed(2)} u/s² → ${esc(near)}</span><span>altitude ${Math.max(0, g.alt).toFixed(0)} · step 1/120 s</span>`;
  }
  /* Arrow toward the next objective when it's off screen. */
  function objectivePoint() {
    if (G.race) { const R = G.race; if (R.finished) return null; const g = R.tr.gates[R.next]; return { x: g.x, z: g.z, y: 0 }; }
    const T = G.trial; if (!T || T.done) return null;
    if (T.id === 'deadstop') { const r = T.def.rings[T.ring]; return r ? { x: r.x, z: r.z, y: 0 } : null; }
    if (T.id === 'borrowed') return { x: T.def.beacon.x, z: T.def.beacon.z, y: 0 };
    if (T.phase === 'find') return { x: T.def.rig.x, z: T.def.rig.z, y: 6 };
    if (T.phase === 'tow') return T.tow ? { x: T.def.rig.x, z: T.def.rig.z, y: 6 } : { x: T.hauler.x, z: T.hauler.z, y: 2 };
    if (T.phase === 'beacons') { const k = T.beacons.findIndex(b => !b); const b = T.def.beacons[k]; return b ? { x: b.x, z: b.z, y: 0 } : null; }
    return null;
  }
  function updateArrow() {
    const el = $('#arrow'), o = objectivePoint();
    if (!o || G.map) { el.classList.add('hidden'); return; }
    const p = S.project(o.x, o.y, o.z), W = window.innerWidth, H = window.innerHeight;
    const M = G.race || G.trial, s = M.ship, dist = Math.hypot(o.x - s.x, o.z - s.z);
    const inside = p.front && p.x > 40 && p.x < W - 40 && p.y > 60 && p.y < H - 60;
    if (inside && dist < 900) { el.classList.add('hidden'); return; }
    let dx = p.x - W / 2, dy = p.y - H / 2;
    if (!p.front) { dx = -dx; dy = -dy; if (Math.abs(dy) < 1) dy = 1; }
    const k = Math.min((W / 2 - 50) / Math.abs(dx || 1e-3), (H / 2 - 70) / Math.abs(dy || 1e-3));
    const ax = W / 2 + dx * k, ay = H / 2 + dy * k;
    el.style.transform = `translate(${ax}px, ${ay}px) rotate(${Math.atan2(dy, dx)}rad)`;
    el.querySelector('span').textContent = Math.round(dist * 0.12) + ' km';
    el.querySelector('span').style.transform = `rotate(${-Math.atan2(dy, dx)}rad)`;
    el.classList.remove('hidden');
  }
  function updateLabels() {
    const R = G.race; const box = $('#labels');
    if (!R || G.map) { box.innerHTML = ''; G.labels = {}; return; }
    const s = R.ship;
    for (const r of R.racers) {
      if (!r.ai) continue;
      let el = G.labels[r.id];
      if (!el) { el = document.createElement('div'); el.className = 'tag'; el.innerHTML = `<i style="background:${r.color}"></i>${esc(r.name)}`; box.appendChild(el); G.labels[r.id] = el; }
      const pos = r.dnf && R.event && R.event.d ? R.event.d : r.ai;
      const dist = Math.hypot(pos.x - s.x, pos.z - s.z);
      const p = S.project(pos.x, 4.5, pos.z);
      const vis = p.front && dist < 320 && dist > 6 && !(r.dnf && R.event.state === 'left');
      el.style.display = vis ? '' : 'none';
      if (vis) { el.style.transform = `translate(${p.x}px, ${p.y}px)`; el.style.opacity = String(clamp(1.3 - dist / 300, 0.25, 1)); }
    }
  }
  /* Minimap: the lane, planets, rivals, you. */
  let mm = null;
  function buildMinimap() {
    const cv = $('#minimap'), g = cv.getContext('2d');
    const M = G.race || G.trial;
    let xs = [], zs = [];
    if (G.race) { const tr = G.race.tr; for (let i = 0; i < tr.n; i += 8) { xs.push(tr.x[i]); zs.push(tr.z[i]); } }
    else { const d = G.trial.def; xs.push(d.start.x); zs.push(d.start.z); (d.rings || []).forEach(r => { xs.push(r.x); zs.push(r.z); }); if (d.beacon) { xs.push(d.beacon.x, 0); zs.push(d.beacon.z, 0); } if (d.rig) { xs.push(d.rig.x); zs.push(d.rig.z); (d.beacons || []).forEach(b => { xs.push(b.x); zs.push(b.z); }); xs.push(d.hauler.x); zs.push(d.hauler.z); } }
    const minX = Math.min.apply(null, xs) - 120, maxX = Math.max.apply(null, xs) + 120, minZ = Math.min.apply(null, zs) - 120, maxZ = Math.max.apply(null, zs) + 120;
    const size = cv.width, k = (size - 16) / Math.max(maxX - minX, maxZ - minZ);
    const ox = (size - (maxX - minX) * k) / 2 - minX * k, oz = (size - (maxZ - minZ) * k) / 2 - minZ * k;
    mm = { cv, g, k, ox, oz, size, M };
  }
  function drawMinimap() {
    if (!mm) return;
    const { g, k, ox, oz, size } = mm;
    const X = x => ox + x * k, Z = z => oz + z * k;
    g.clearRect(0, 0, size, size);
    g.fillStyle = 'rgba(4,8,16,0.72)'; g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 1, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 2, 0, 7); g.clip();
    // rings
    g.strokeStyle = 'rgba(240,220,180,0.10)'; g.lineWidth = (Wd.rings.r1 - Wd.rings.r0) * k;
    g.beginPath(); g.arc(X(0), Z(0), (Wd.rings.r0 + Wd.rings.r1) / 2 * k, 0, 7); g.stroke();
    for (const b of world.bodies) {
      g.fillStyle = b.kind === 'giant' ? '#b4835a' : b.kind === 'ice' ? '#a9cde6' : '#b05a40';
      g.beginPath(); g.arc(X(b.x), Z(b.z), Math.max(2, b.R * k), 0, 7); g.fill();
      g.strokeStyle = 'rgba(94,240,255,0.45)'; g.lineWidth = 1; g.beginPath(); g.arc(X(b.x), Z(b.z), (b.R + b.band) * k, 0, 7); g.stroke();
    }
    const nav = save.stats.nav;
    if (G.race) {
      const R = G.race, tr = R.tr;
      g.strokeStyle = tr.def.color; g.globalAlpha = 0.85; g.lineWidth = 2.5;
      g.beginPath(); for (let i = 0; i <= tr.n; i += 6) { const j = i % tr.n; i ? g.lineTo(X(tr.x[j]), Z(tr.z[j])) : g.moveTo(X(tr.x[j]), Z(tr.z[j])); } g.closePath(); g.stroke();
      g.globalAlpha = 1;
      for (const sc of tr.shortcuts) {
        const show = (sc.gated ? save.flags.corridor : (save.flags.needle || nav >= 2));
        if (!show) continue;
        g.strokeStyle = '#ff7ad9'; g.setLineDash([3, 3]); g.lineWidth = 1.5;
        g.beginPath(); sc.pts.forEach((p, i) => i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z))); g.stroke(); g.setLineDash([]);
      }
      if (nav >= 2) { g.fillStyle = '#ffc23d'; tr.cells.forEach((c, i) => { if (R.cellT[i] <= 0) g.fillRect(X(c.x) - 1, Z(c.z) - 1, 2.5, 2.5); }); }
      const ng = tr.gates[R.next]; g.fillStyle = '#fff'; g.beginPath(); g.arc(X(ng.x), Z(ng.z), 3, 0, 7); g.fill();
      for (const r of R.racers) {
        if (r.player) continue;
        let p = r.ai;
        if (r.dnf) { if (R.event && R.event.d && R.event.state !== 'left') p = R.event.d; else continue; }
        g.fillStyle = r.color; g.beginPath(); g.arc(X(p.x), Z(p.z), 3.2, 0, 7); g.fill();
      }
    } else {
      const T = G.trial, d = T.def;
      g.strokeStyle = '#5ef0ff';
      (d.rings || []).forEach((r, i) => { g.strokeStyle = T.ringState[i] === 2 ? '#7dffb2' : T.ringState[i] === 1 ? '#5ef0ff' : '#3a5a70'; g.beginPath(); g.arc(X(r.x), Z(r.z), Math.max(3, d.ringR * k), 0, 7); g.stroke(); });
      if (d.beacon) { g.fillStyle = '#ffd166'; g.beginPath(); g.arc(X(d.beacon.x), Z(d.beacon.z), 4, 0, 7); g.fill(); }
      if (d.rig) {
        g.fillStyle = '#cfe6ff'; world.rocks.forEach(r => { if (r.solid && r.kind === 'ice' && Math.abs(r.x - T.ship.x) < 500 && Math.abs(r.z - T.ship.z) < 500) g.fillRect(X(r.x), Z(r.z), 1, 1); });
        g.fillStyle = '#9fd3ff'; g.fillRect(X(d.rig.x) - 4, Z(d.rig.z) - 4, 8, 8);
        if (T.phase === 'tow' && T.hauler) { g.fillStyle = '#ffa34d'; g.fillRect(X(T.hauler.x) - 3, Z(T.hauler.z) - 3, 6, 6); }
        if (T.phase === 'beacons') d.beacons.forEach((b, i) => { g.fillStyle = T.beacons[i] ? '#7dffb2' : '#c59bff'; g.beginPath(); g.arc(X(b.x), Z(b.z), 3.5, 0, 7); g.fill(); });
      }
    }
    // You.
    const s = (G.race || G.trial).ship;
    g.save(); g.translate(X(s.x), Z(s.z)); g.rotate(s.h);
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(6, 0); g.lineTo(-4, 3.6); g.lineTo(-2, 0); g.lineTo(-4, -3.6); g.closePath(); g.fill();
    g.restore();
    g.restore();
  }

  /* ==========================================================
   * PAUSE + MENUS
   * ========================================================== */
  function togglePause(force) {
    if (G.dlg) return;
    if (G.paused && !force) { G.paused = false; closeModal(true); A.resume(); return; }
    if (G.paused) return;
    if (modalOpen()) return;
    G.paused = true; A.engine(false); A.skim(0); A.pause();
    const M = G.race || G.trial;
    const m = openModal(`<h2>Paused</h2><div class="menu-col">
      <button class="btn go" id="p-res">Resume</button>
      <button class="btn" id="p-restart">Restart ${G.race ? 'race' : 'trial'}</button>
      ${G.trial && G.trial.opt.story && (G.trial.t > 45 || (G.fails[G.trial.id] || 0) >= 1) ? '<button class="btn" id="p-skip">Skip this trial</button>' : ''}
      <button class="btn" id="p-how">How to play</button>
      <button class="btn" id="p-opt">Options</button>
      <button class="btn" id="p-quit">Quit to title</button></div>`, { onClose: () => { G.paused = false; A.resume(); A.engine(true); } });
    m.querySelector('#p-res').onclick = () => closeModal();
    const psk = m.querySelector('#p-skip'); if (psk) psk.onclick = () => skipTrial(G.trial);
    m.querySelector('#p-restart').onclick = () => { closeModal(true); G.paused = false; A.resume(); if (G.race) startRace(G.race.id, G.race.opt); else { if (G.trial.id === 'clearance' && !save.flags.corridor) delete save.flags.task; startTrial(G.trial.id, G.trial.opt); } };
    m.querySelector('#p-how').onclick = () => { closeModal(true); howToModal(() => { G.paused = false; togglePause(); }); };
    m.querySelector('#p-opt').onclick = () => { closeModal(true); optionsModal(() => { G.paused = false; togglePause(); }); };
    m.querySelector('#p-quit').onclick = () => { closeModal(true); G.paused = false; A.resume(); toTitle(); };
  }

  function howToModal(after) {
    openModal(`<h2>How to play</h2>
      <div class="how">
        <div><h3>Fly</h3>
        <p><kbd>W</kbd> / <kbd>↑</kbd> thrust · <kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd> turn · <kbd>S</kbd> / <kbd>↓</kbd> retro thrusters (brake)</p>
        <p><kbd>Space</kbd> or <kbd>Shift</kbd> burn a boost cell · <kbd>E</kbd> tow / interact · <kbd>Tab</kbd> big map · <kbd>C</kbd> camera · <kbd>V</kbd> physics view · <kbd>R</kbd> restart · <kbd>Esc</kbd> pause · <kbd>M</kbd> sound</p>
        <p class="dim">Gamepad: left stick turns, RT thrust, LT brake, A boost, X tow, Y map. Touch screens get on-screen buttons.</p></div>
        <div><h3>No brakes in space</h3><p>Let go of thrust and you keep drifting. To slow down, push the other way, or flip around and burn your main engine. Flight Assist cancels some sideways drift so you can corner.</p></div>
        <div><h3>Slingshots</h3><p>Every planet has a glowing <b class="c">skim band</b>. Fly inside it to charge a slingshot: blue, then orange, then <b class="p">purple</b>. Leave the band to fire it. Closer and longer = bigger boost. Too close and you bounce off the clouds.</p></div>
        <div><h3>Racing</h3><p>Fly through every gate in order (the bright one is next). Grab gold <b class="g">boost cells</b> and burn them on straights. Every place scores Cup points; the most points after the final wins the Cup. The dotted line shows where you’ll drift if you let go.</p></div>
        <div><h3>Puzzle trials</h3><p>Each level opens with a trial: a physics, logic or social puzzle. Solving it moves the story on. Every failed try gives you a hint, and after two you can skip it and come back later.</p></div>
        <div><h3>Skills</h3><p><b>Engine</b>: thrust and top speed. <b>Handling</b>: tighter turns. <b>Navigation</b>: a longer prediction line, shortcuts on the map. <b>Comms</b>: new conversation options and a head start. You pick one each level.</p></div>
      </div>`, { cls: 'wide', onClose: after });
  }
  function optionsModal(after) {
    const sl = (id, label, v) => `<label class="opt"><span>${label}</span><input type="range" id="${id}" min="0" max="1" step="0.05" value="${v}"></label>`;
    const tg = (id, label, v, sub) => `<label class="opt"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" id="${id}" ${v ? 'checked' : ''}></label>`;
    const m = openModal(`<h2>Options</h2><div class="opts">
      ${sl('o-sfx', 'Sound effects', settings.sfx)}${sl('o-music', 'Music', settings.music)}
      ${tg('o-mute', 'Mute everything', settings.muted)}
      <label class="opt"><span>Difficulty<small>How fast the rivals fly</small></span><select id="o-diff"><option value="relaxed">Relaxed</option><option value="normal">Normal</option><option value="pro">Pro</option></select></label>
      ${tg('o-assist', 'Flight Assist', settings.assist, 'Side thrusters cancel drift. Turn off for pure Newtonian flight (hard!)')}
      ${tg('o-tips', 'Show tips', settings.tips)}
      ${tg('o-far', 'Far camera', settings.camFar)}
      ${tg('o-phys', 'Physics view', settings.phys, 'Show velocity and gravity arrows (V)')}
      ${tg('o-reduce', 'Reduce motion', settings.reduce, 'No camera shake, instant text')}
      ${tg('o-large', 'Larger text', settings.large)}
      <label class="opt"><span>Graphics</span><select id="o-q"><option value="high">High</option><option value="low">Fast (older computers)</option></select></label>
      <div class="row"><button class="btn" id="o-tipsreset">Show all tips again</button><button class="btn" id="o-wipe">Erase save</button></div>
      </div>`, { onClose: after });
    m.querySelector('#o-diff').value = settings.difficulty; m.querySelector('#o-q').value = settings.quality;
    const bind = (id, key, f) => { const el = m.querySelector('#' + id); el.addEventListener('input', () => { settings[key] = f ? f(el) : el.value; saveSettings(); applySettings(); }); };
    bind('o-sfx', 'sfx', el => +el.value); bind('o-music', 'music', el => +el.value);
    bind('o-mute', 'muted', el => el.checked); bind('o-diff', 'difficulty'); bind('o-assist', 'assist', el => el.checked);
    bind('o-tips', 'tips', el => el.checked); bind('o-far', 'camFar', el => el.checked); bind('o-reduce', 'reduce', el => el.checked);
    bind('o-large', 'large', el => el.checked); bind('o-q', 'quality'); bind('o-phys', 'phys', el => el.checked);
    m.querySelector('#o-sfx').addEventListener('change', () => A.play('cell'));
    m.querySelector('#o-assist').addEventListener('change', () => { const M = G.race || G.trial; if (M) { const pr = M.prm.predict; M.prm = P.params(save.stats, settings.assist); M.prm.predict = Math.max(M.prm.predict, pr); } });
    m.querySelector('#o-tipsreset').onclick = () => { save.tips = {}; persist(); toast('Tips will show again'); };
    m.querySelector('#o-wipe').onclick = () => {
      const b = m.querySelector('#o-wipe');
      if (b.dataset.armed) { save = freshSave(); persist(); toast('Save erased'); b.textContent = 'Erase save'; delete b.dataset.armed; if (G.scene === 'title') buildTitleMenu(); }
      else { b.dataset.armed = '1'; b.textContent = 'Click again to erase everything'; setTimeout(() => { if (b.isConnected) { b.textContent = 'Erase save'; delete b.dataset.armed; } }, 4000); }
    };
  }
  function aboutModal() {
    openModal(`<h2>Behind the game</h2>
      <p>Slingshot is a racing RPG about real spaceflight. Everything you feel in the cockpit comes from Newton’s laws, simulated 120 times a second. Press <kbd>V</kbd> in a race to see the forces.</p>
      <h3>How it’s built</h3>
      <ul class="tech">
        <li><b>Physics engine</b> (physics.js): fixed 1/120 s time step, inverse-square gravity from three bodies, thrust, drag-free drift, collisions with planets and 1,500 asteroids found through a spatial grid.</li>
        <li><b>Tracks</b>: centripetal Catmull-Rom splines resampled every 2 units; gates spaced by arc length; shortcuts that open when you solve puzzles.</li>
        <li><b>Rivals</b>: each reads the track’s curvature to plan its speed, with a little rubber-banding so races stay close.</li>
        <li><b>Graphics</b> (three.js): every planet, ring and starfield is painted in code at load time; custom GLSL shaders for the sky, atmospheres and skim bands. No image files.</li>
        <li><b>Sound</b>: the engine, effects and music are synthesized live with the Web Audio API. No audio files.</li>
        <li><b>Testing</b>: an autopilot flies every race and solves every puzzle with the real physics to check they’re all beatable.</li>
      </ul>
      <p class="dim">The science behind each level is in the <b>Flight log</b> on the title screen.</p>
      <h3>What we bent for fun</h3><p class="dim">A speed limiter keeps races readable, Flight Assist cancels drift, rivals follow the lane instead of full physics, and the slingshot boost is a game version of gravity assists and the Oberth effect.</p>
      <h3>Credits</h3><p class="dim">Design, story, code, 3D models, textures, music and sound effects: original work, all generated in code. three.js r128 (MIT License). Fonts: Chakra Petch, IBM Plex Sans and IBM Plex Mono (SIL Open Font License).</p>`, { cls: 'wide' });
  }
  function flightLogModal() {
    const all = Object.keys(C.notes);
    const m = openModal(`<h2>Flight log</h2><p class="dim">Real science behind the game. Notes unlock as you play; each has a quick check.</p>
      ${all.map(id => { const n = C.notes[id]; return save.notes[id] ? `<div class="note"><b>${esc(n.title)}</b><p>${esc(n.text)}</p>${quizHtml(id)}</div>` : `<div class="note locked"><b>Locked note</b><p>Keep playing the story to unlock it.</p></div>`; }).join('')}`, { cls: 'wide' });
    bindQuiz(m);
  }
  function chaptersModal() {
    const m = openModal(`<h2>Levels</h2><p class="dim">Every level is open. Jumping ahead gives you a ready-made pilot if yours is behind.</p>
      <div class="chlist">${C.chapters.map((c, i) => `<button class="chap" data-i="${i}"><small>${esc(c.sub)} · ${esc(c.skill || '')}</small><b>${esc(c.title)}</b><span>${esc(c.blurb)}</span>${i < save.chapter || save.done ? '<em>Played</em>' : i === save.chapter && save.started ? '<em>Current</em>' : ''}</button>`).join('')}</div>`, { cls: 'wide' });
    m.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
      const i = +b.dataset.i;
      closeModal(true);
      const preset = C.presetStats[i];
      const total = o => C.statOrder.reduce((a, k) => a + o[k], 0);
      if (!save.started || total(save.stats) < total(preset)) { save.stats = Object.assign({}, preset); save.xp = Math.max(save.xp, C.presetXP[i]); save.level = Math.max(save.level, i + 1); }
      if (!save.bg) save.bg = 'hauler';
      save.started = true; save.done = false; save.chapter = i; save.step = 0;
      if (i >= 3 && !save.flags.corridor) save.flags.corridor = true;
      persist();
      startStory();
    });
  }
  function quickRaceModal() {
    const m = openModal(`<h2>Quick race</h2><p class="dim">Race any track with your current pilot (${C.statOrder.map(k => `${C.stats[k].name} ${save.stats[k]}`).join(' · ')}).</p>
      <div class="chlist">${Wd.tracks.map(t => `<button class="chap" data-id="${t.id}" style="--c:${t.color}"><small>${t.laps} laps${save.best[t.id + '.race'] ? ' · best ' + fmt(save.best[t.id + '.race']) : ''}</small><b>${esc(t.name)}</b><span>${esc(t.blurb)}</span></button>`).join('')}
      ${Object.values(Wd.trials).map(t => `<button class="chap trialbtn" data-trial="${t.id}"><small>Trial${save.best[t.id + '.trial'] ? ' · best ' + fmt(save.best[t.id + '.trial']) : ''}</small><b>${esc(t.name)}</b></button>`).join('')}</div>`, { cls: 'wide' });
    m.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { closeModal(true); startRace(b.dataset.id, { story: false }); });
    m.querySelectorAll('[data-trial]').forEach(b => b.onclick = () => { closeModal(true); if (b.dataset.trial === 'clearance') { delete save.flags.task; } startTrial(b.dataset.trial, { story: false }); });
  }

  /* ==========================================================
   * ENDING
   * ========================================================== */
  function showEnding() {
    endModes();
    G.scene = 'ending';
    $('#hud').classList.add('hidden');
    const won = save.flags.finalPlace === 1, helped = !!save.flags.helpedKoro;
    const E = C.endings[won ? (helped ? 'winHelp' : 'win') : (helped ? 'loseHelp' : 'lose')];
    save.done = true; save.notes.community = true; persist();
    storyBackdrop();
    A.stopMusic(); A.play(won ? 'win' : 'medal'); A.startMusic('title');
    const cup = Object.keys(save.cup).map(id => ({ id, p: save.cup[id] })).sort((a, b) => b.p - a.p);
    const nameOf = id => (C.people[id] || C.people.sparrow).name;
    const el = $('#ending');
    el.innerHTML = `<div class="end-wrap"><p class="kicker">The Kessa Cup · Final</p><h2>${esc(E.title)}</h2>
      ${E.lines.map((l, i) => `<p style="animation-delay:${0.4 + i * 0.9}s">${esc(l)}</p>`).join('')}
      <div class="end-cols" style="animation-delay:${0.6 + E.lines.length * 0.9}s">
        <div><h3>Cup standings</h3><ol>${cup.map(c => `<li class="${c.id === 'sparrow' ? 'me' : ''}">${esc(nameOf(c.id))}<b>${c.p}</b></li>`).join('')}</ol></div>
        <div><h3>Your pilot</h3><p>Level ${save.level} · ${save.xp} XP</p>${C.statOrder.map(k => `<p>${esc(C.stats[k].name)} ${pips(save.stats[k], C.stats[k].color)}</p>`).join('')}
        <p class="dim">${helped ? 'You turned back for Koro.' : 'You raced past Koro.'} ${save.flags.solvedBy === 'talk' ? 'You talked your way into the Shoal.' : save.flags.task === 'tow' ? 'You towed the miners’ hauler.' : 'You synced the miners’ beacons.'}</p></div>
      </div>
      <div class="row" style="animation-delay:${1 + E.lines.length * 0.9}s"><button class="btn go" id="e-title">Back to title</button><button class="btn" id="e-quick">Quick race</button></div></div>`;
    el.classList.remove('hidden');
    $('#e-title').onclick = () => { A.play('ui'); toTitle(); };
    $('#e-quick').onclick = () => { A.play('ui'); el.classList.add('hidden'); quickRaceModal(); };
  }

  /* ==========================================================
   * MAIN LOOP
   * ========================================================== */
  let last = performance.now();
  const perf = { t: 0, n: 0 };
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, raw); last = now;
    // Slow computer? Drop to Fast graphics once, mid-race, and say so.
    if ((G.race || G.trial) && !G.paused && !document.hidden && settings.quality === 'high' && raw < 0.5) {
      perf.t += raw; perf.n++;
      if (perf.t > 5) { const fps = perf.n / perf.t; perf.t = 0; perf.n = 0; if (fps < 28) { settings.quality = 'low'; saveSettings(); applySettings(); toast('Switched to Fast graphics to keep things smooth (Options to change)'); } }
    }
    step(dt);
  }
  function step(dt) {
    G.t += dt;
    if (G.scene === 'boot' || (!G.loaded) || !$('#loader').classList.contains('hidden')) {
      const done = L.draw(dt);
      if (done && !$('#loader').classList.contains('hidden')) toPress();
      if (!S.ready()) return;
    }
    if (!S.ready()) return;
    let skimId = null;
    if (G.race && !G.paused && !G.dlg) { if (!modalOpen() || G.race.resultsShown) stepRace(dt); skimId = G.race.ship.skim; updateHud(); }
    else if (G.trial && !G.paused) { if (!G.dlg && !modalOpen()) stepTrial(dt); else updateShipsVisual(dt); skimId = G.trial.ship.skim; updateHud(); }
    else if (G.race && (G.paused || G.dlg)) { /* frozen */ }
    else if (G.attract && G.scene === 'title') stepAttract(dt);
    else if (G.cine) stepCine(dt);
    if (G.dlg) stepDialogue(dt);
    G.boostPress = false; G.actionPress = false;
    S.frame(dt, { skim: skimId });
  }

  /* ---------- wiring ---------- */
  $('#press-start').addEventListener('click', begin);
  $('#loader').addEventListener('click', () => { if (G.loaded) { L.finish(); } });
  $('#title-menu').addEventListener('click', e => { const b = e.target.closest('button'); if (b) titleAction(b.dataset.act); });
  $('#title-menu').addEventListener('mouseover', e => { if (e.target.closest('button')) A.play('hover'); });
  $('#dialogue').addEventListener('click', e => { if (!e.target.closest('button')) advanceDialogue(); });
  $('#btn-pause').addEventListener('click', () => togglePause());
  $('#btn-map').addEventListener('click', () => { G.map = !G.map; });
  $('#btn-sound').addEventListener('click', () => { settings.muted = !settings.muted; saveSettings(); applySettings(); $('#btn-sound').classList.toggle('off', settings.muted); });
  window.addEventListener('resize', () => { S.resize(); L.resize(); if (G.race || G.trial) buildMinimap(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !G.noAutoPause && (G.race || G.trial) && !G.paused && !G.dlg) togglePause(true); });
  // Test hook for automated checks.
  window.SLINGSHOT.tick = (n, dt) => { for (let i = 0; i < n; i++) step(dt || 1 / 60); };
  window.SLINGSHOT.startRace = startRace; window.SLINGSHOT.startTrial = startTrial; window.SLINGSHOT.toTitle = toTitle; window.SLINGSHOT.startStory = startStory;
  boot();
})();
