/* PIECES OF HOME — game flow: loading, title, level map, every puzzle type,
 * HUD, dialogue, XP and levelling, saving.
 * Rules live in boards.js and flight.js, data in puzzles.js and content.js,
 * graphics in scene.js and sound in audio.js. */
(function () {
  'use strict';
  const SG = window.SG, P = SG.Physics, B = SG.Boards, M = SG.Mend, MV = SG.MendView, F = SG.Flight, Wd = SG.World, C = SG.Content, S = SG.Scene, A = SG.Audio, L = SG.Loading, V = SG.Voice, H3 = SG.People, K = SG.Campaign;
  const THREE_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', THREE_LOCAL = 'js/vendor/three.min.js';
  const THREE_URLS = location.protocol === 'file:' ? [THREE_LOCAL, THREE_CDN] : [THREE_CDN, THREE_LOCAL];
  const $ = q => document.querySelector(q);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = P.clamp, hyp = Math.hypot;
  const fmt = t => { if (!isFinite(t)) return '--:--'; t = Math.max(0, t); const r = Math.round(t * 10) / 10, m = Math.floor(r / 60), s = r - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const PZ = Wd.puzzles;
  const pieceIndex = id => Wd.order.indexOf(id);

  /* ================= SAVE + SETTINGS ================= */
  const SAVE_KEY = 'pieces.save.v1', SET_KEY = 'pieces.settings.v1';
  const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  function freshSave() { return { started: false, level: 1, unlocked: 1, stats: { thrusters: 1, tractor: 1, scanner: 1, comms: 1 }, xp: 0, plevel: 1, bg: null, flags: {}, done: {}, notes: {}, quiz: {}, tips: {}, seen: {}, finished: false }; }
  let save = Object.assign(freshSave(), load(SAVE_KEY) || {});
  // A level opens once the boss before it is beaten (this also opens Level 4 for saves from before it existed).
  Wd.levels.forEach((l, i) => { if (i < Wd.levels.length - 1 && save.done[l.boss] && save.seen['l' + l.id + '_end']) save.unlocked = Math.max(save.unlocked, l.id + 1); });
  K.ensure(save);   // campaign state; old saves are migrated from what they had done
  const persist = () => { if (!tour) store(SAVE_KEY, save); };   // Highlights plays on a borrowed save
  let tour = null;
  const settings = Object.assign({ sfx: 0.8, music: 0.5, muted: false, assist: true, reduce: false, large: false, quality: 'high', tips: true, voices: true }, load(SET_KEY) || {});
  const saveSettings = () => store(SET_KEY, settings);
  function applySettings() {
    document.documentElement.classList.toggle('large', !!settings.large);
    document.documentElement.classList.toggle('reduce', !!settings.reduce);
    A.setSfx(settings.sfx); A.setMusic(settings.music); A.setMuted(settings.muted);
    V.enabled = settings.voices && !settings.muted; V.volume = Math.min(1, settings.sfx + 0.25); if (!V.enabled) V.stop();
    if (S.ready()) S.setQuality(settings.quality);
  }

  /* ================= STATE ================= */
  const G = {
    scene: 'boot', t: 0, loaded: false, paused: false, skip: /[?&]skip/.test(location.search),
    pz: null, dlg: null, keys: {}, input: { thrust: 0, retro: 0, steer: 0 }, act: false, far: false,
    touch: { left: 0, right: 0, thrust: 0, retro: 0 }, lastPad: [], labels: {}, mapLevel: 1, newPiece: -1,
  };
  window.PIECES = { G, save: () => save, settings };

  /* ================= SMALL UI HELPERS ================= */
  function toast(text, kind) {
    const el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.innerHTML = text;
    $('#toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 3000); setTimeout(() => el.remove(), 3600);
  }
  let tipTimer = 0;
  function showTipBox(label, text, ms) {
    const el = $('#tip');
    el.innerHTML = `<b>${esc(label)}</b><span>${esc(text)}</span><button aria-label="Close">×</button>`;
    el.classList.remove('hidden'); el.querySelector('button').onclick = () => el.classList.add('hidden');
    clearTimeout(tipTimer); tipTimer = setTimeout(() => el.classList.add('hidden'), ms || 10000);
  }
  function tip(key, force) { if ((!settings.tips && !force) || (save.tips[key] && !force)) return; save.tips[key] = true; persist(); showTipBox('Tip', C.tips[key], 11000); }
  const hideTip = () => $('#tip').classList.add('hidden');
  let calloutTimer = 0;
  function callout(text, color) {
    const el = $('#callout'); el.textContent = text; el.style.color = color || '';
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(calloutTimer); calloutTimer = setTimeout(() => el.classList.remove('show'), 1300);
  }
  function banner(text, sub, dur) {
    const el = $('#banner'); el.innerHTML = `<b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), (dur || 1.4) * 1000);
  }
  function setWarn(t) { const el = $('#warn'); if (el._t !== t) { el._t = t; el.textContent = t; el.classList.toggle('hidden', !t); } }
  function setPrompt(t) { const el = $('#prompt'); if (el._t !== t) { el._t = t; el.textContent = t; el.classList.toggle('hidden', !t); } }
  const avatar = id => V.portrait(id, (C.people[id] || C.people.ark).name);
  /* Show a speaker: the 3D character if WebGL allows, otherwise the drawn portrait. */
  function showPerson(el, id) {
    if (H3.ready && H3.mount(el)) { H3.show(id); return; }
    el.innerHTML = avatar(id);
  }
  /* Say a line out loud with a talking portrait in `root`. Music ducks while anyone talks. */
  function speak(root, who, text, onEnd) {
    H3.feel(SG.Feelings.of(text));
    V.say(who, text, {
      start: () => { V.animateMouth(root, true); H3.talking(true); A.setMusic(settings.music * 0.35); },
      word: () => { V.word(root); H3.word(); },
      end: () => { V.animateMouth(root, false); H3.talking(false); A.setMusic(settings.music); if (onEnd) onEnd(); },
    });
  }
  const stars = n => `<span class="st">${[1, 2, 3].map(i => i <= n ? '★' : '<i>★</i>').join('')}</span>`;
  const pips = (r, color) => `<span class="pips">${[1, 2, 3].map(i => `<i style="${i <= r ? `background:${color}` : ''}"></i>`).join('')}</span>`;
  let modalClose = null;
  function openModal(html, opt) {
    opt = opt || {};
    const layer = $('#modal-layer');
    layer.innerHTML = `<div class="modal ${opt.cls || ''}" role="dialog" aria-modal="true">${opt.noClose ? '' : '<button class="x" data-close aria-label="Close">×</button>'}${html}</div>`;
    layer.classList.remove('hidden');
    modalClose = opt.onClose || null;
    layer.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { A.play('ui'); closeModal(); });
    const f = layer.querySelector('[autofocus]') || layer.querySelector('.btn.go') || layer.querySelector('button:not(.x)'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30);
    return layer.querySelector('.modal');
  }
  function closeModal(silent) {
    const layer = $('#modal-layer'); if (layer.classList.contains('hidden')) return;
    layer.classList.add('hidden'); layer.innerHTML = '';
    const f = modalClose; modalClose = null; if (f && !silent) f();
  }
  const modalOpen = () => !$('#modal-layer').classList.contains('hidden');
  const isTouch = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  /* ================= LOADING ================= */
  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }); }
  async function boot() {
    L.init($('#loader')); applySettings(); requestAnimationFrame(frame);
    const t0 = performance.now();
    try {
      L.status = 'Waking the Ark'; L.progress = 0.05;
      const fonts = (document.fonts && document.fonts.load) ? Promise.race([Promise.all([document.fonts.load('400 16px Jost'), document.fonts.load('600 14px Jost')]), wait(2500)]).catch(() => {}) : Promise.resolve();
      if (!window.THREE) { let err = null; for (const u of THREE_URLS) { try { await loadScript(u); err = null; break; } catch (e) { err = e; } } if (err || !window.THREE) throw err || new Error('three.js missing'); }
      L.progress = 0.35; await fonts; L.progress = 0.45;
      L.status = 'Painting the oceans'; await wait(30);
      await S.makeCanvases(k => { L.progress = 0.45 + 0.25 * k; }); L.progress = 0.7;
      L.status = 'Cracking Earth into 32 pieces'; await wait(30);
      S.init($('#scene'), Wd); applySettings(); titleEarth(); S.arkStatus(K.status(save), true); H3.init(); V.loadRecordings();
      S.camOrbit({ x: 0, z: 0, dist: 520, yaw: 0.7, pitch: 0.32, snap: true }, 0.016); S.frame(0.016); S.warmup(); L.progress = 0.92;
      L.status = 'Charging the Loom'; await wait(30); S.earthNight(SG.Globe.night()); L.progress = 1; L.status = 'Ready';
      const minT = G.skip ? 900 : 4600, el = performance.now() - t0;
      if (el < minT) await wait(minT - el);
      G.loaded = true; L.finish();
    } catch (e) {
      console.error(e);
      $('#skip-hint').classList.add('hidden');
      const box = $('#load-error');
      box.innerHTML = `<h2>The 3D engine didn't load</h2><p>Pieces of Home uses three.js, loaded from cdnjs.cloudflare.com (or js/vendor/three.min.js if you added a local copy). Check your internet connection; some school networks block that site.</p><div style="margin-top:12px"><button class="btn go" onclick="location.reload()">Reload</button></div>`;
      box.classList.remove('hidden');
    }
  }
  function toPress() {
    { const p = SG.Globe.prepare(); if (p && p.then && settings.quality !== 'low') p.then(c => S.earthSharp(c)); }
    G.scene = 'title';
    $('#loader').classList.add('hidden'); $('#skip-hint').classList.add('hidden');
    $('#title-screen').classList.remove('hidden'); $('#title-screen').classList.add('pre');
    $('#press-start').classList.remove('hidden');
  }
  function begin() {
    if ($('#press-start').classList.contains('hidden')) return;
    A.init(); applySettings(); A.play('boot'); A.startMusic('title');
    $('#press-start').classList.add('hidden'); $('#title-screen').classList.remove('pre');
    buildTitleMenu();
  }

  /* ================= TITLE ================= */
  function buildTitleMenu() {
    const items = [];
    const can = save.started;
    if (can) items.push(['continue', 'Continue', `Level ${save.level}: ${Wd.levels[save.level - 1].title} · ${countHome()}/${Wd.pieceCount} pieces home`, true]);
    items.push(['new', 'New game', 'Start the Mender program', !can]);
    items.push(['tour', 'Highlights', 'Short on time? The best puzzle of each kind']);
    items.push(['levels', 'Levels', 'Jump to any of the four levels']);
    items.push(['howto', 'How to play', 'Controls for every kind of puzzle']);
    items.push(['notes', 'Field notes', `The real science (${Object.keys(save.notes).length}/${Object.keys(C.notes).length} unlocked)`]);
    items.push(['options', 'Options', 'Sound, motion, text size']);
    items.push(['about', 'Behind the game', 'How it’s built, and credits']);
    $('#title-menu').innerHTML = items.map(([id, l, sub, pri]) => `<button data-act="${id}" class="${pri ? 'primary' : ''}">${esc(l)} <small>${esc(sub)}</small></button>`).join('');
    const f = $('#title-menu button'); if (f) f.focus({ preventScroll: true });
    titleEarth();
  }
  /* Before a new game Earth is still whole (the intro breaks it); after that, your progress. */
  function titleEarth() { if (!S.ready()) return; if (save.started) refreshEarth(false); else { S.earthPieces(earthAll(1), false); S.earthCity(1, true); } }
  function titleAction(act) {
    A.play('ui');
    if (act === 'continue') toArk();
    else if (act === 'new') { if (save.started) confirmNew(); else newGame(); }
    else if (act === 'tour') tourModal();
    else if (act === 'levels') levelsModal();
    else if (act === 'howto') howToModal();
    else if (act === 'notes') notesModal();
    else if (act === 'options') optionsModal();
    else if (act === 'about') aboutModal();
  }
  function confirmNew() {
    openModal(`<h2>Start over?</h2><p>Your progress (${countHome()}/${Wd.pieceCount} pieces, pilot level ${save.plevel}) will be replaced.</p><div class="row"><button class="btn go" id="yes">Start over</button><button class="btn" data-close>Keep my save</button></div>`);
    $('#yes').onclick = () => { closeModal(true); newGame(); };
  }
  function hideTitle() { $('#title-screen').classList.add('hidden'); $('#ending').classList.add('hidden'); closeModal(true); }
  function toTitle() {
    endTour(); endPuzzle(); hideAll();
    G.scene = 'title'; G.paused = false; G.showEarth = false; A.setScene({ level: 1, layer: 'menu' }); S.skyMood(1);
    $('#title-screen').classList.remove('hidden', 'pre'); buildTitleMenu();
    A.stopRace(); A.engine(false); A.startMusic('title');
  }
  /* Every change of screen comes up from black, so scenes never just snap. */
  function dip() { const el = $('#fade'); if (!el) return; el.style.transition = 'none'; el.style.opacity = 1; void el.offsetWidth; el.style.transition = 'opacity .6s ease-out'; el.style.opacity = 0; }
  function hideAll() {
    blastDone(); dip(); clearTimeout(G.cardA); clearTimeout(G.cardB);
    if (G.ret) { G.ret = null; SG.Home.stop(); $('#skip-ret').classList.add('hidden'); pinLabel(null); }
    if (G.cut) {   // leaving in the middle of a cutscene: it must not carry on over the next screen
      const c = G.cut; G.cut = null; V.stop(); S.asteroid(null); SG.Impact.stop(); $('#letterbox').classList.add('hidden'); $('#dialogue').classList.remove('cine', 'sub');
      if (c.film) { if (c.film.stop) c.film.stop(X); S.clear(); }
    }
    ['#hud', '#map', '#ark', '#hangar', '#dialogue', '#ending', '#chapter-card', '#title-screen'].forEach(q => $(q).classList.add('hidden'));
    $('#ark').classList.remove('outside'); document.body.classList.remove('ark-looking', 'dragging');
    hideTip(); closeModal(true); setWarn(''); setPrompt('');
    pinLabel(null); if (S.ready()) { S.mapPins([]); S.earthFace(null); S.earthHighlight(-1); }
  }

  /* ================= STORY ================= */
  /* The opening starts from the title picture itself: no fade, and the menu is blown off the screen. */
  function blastOff() {
    const el = $('#title-screen'), on = G.scene === 'title'; hideAll(); G.scene = 'story'; S.clear(); S.ship({ visible: false });
    if (!on || settings.reduce) return; const d = $('#fade'); d.style.transition = 'none'; d.style.opacity = 0;
    el.classList.remove('hidden'); el.classList.add('launch'); el.inert = true; G.cardA = setTimeout(blastDone, 1000);
  }
  function blastDone() { const el = $('#title-screen'); if (el.classList.contains('launch')) { el.classList.remove('launch'); el.classList.add('hidden'); el.inert = false; } }
  function newGame() {
    save = freshSave(); K.ensure(save); save.started = true; persist();
    blastOff(); playCutscene('intro', () => startLevel(1));
  }
  function backgroundPicker(done) {
    const m = openModal(`<h2>What did you do before the impact?</h2><p class="dim">This sets your first skill. You’ll earn more as you level up.</p>
      <div class="cards">${C.backgrounds.map(b => { const s = C.stats[b.stat]; return `<button class="card" data-bg="${b.id}"><span class="ic" style="color:${s.color}">${s.icon}</span><b>${esc(b.name)}</b><span>${esc(b.text)}</span><em style="color:${s.color}">+1 ${esc(s.name)}</em></button>`; }).join('')}</div>`, { noClose: true, cls: 'wide' });
    m.querySelectorAll('[data-bg]').forEach(b => b.onclick = () => {
      const bg = C.backgrounds.find(x => x.id === b.dataset.bg);
      save.bg = bg.id; save.stats[bg.stat] = Math.min(3, save.stats[bg.stat] + 1); persist();
      A.play('levelUp'); closeModal(true);
      toast(`<b>${esc(bg.name)}</b> · ${esc(C.stats[bg.stat].name)} rank ${save.stats[bg.stat]}`, 'gold');
      done();
    });
  }
  function levelStrip(cur) {
    return `<div class="lvstrip">${Wd.levels.map((l, i) => { const st = i + 1 < cur ? 'done' : i + 1 === cur ? 'cur' : ''; return `<span class="${st}"><i>${st === 'done' ? '✓' : i + 1}</i><em>${esc(l.title)}</em></span>`; }).join('<b></b>')}</div>`;
  }
  /* Start a level: title card, a voiced briefing, then straight into its first puzzle. */
  function startLevel(n) {
    hideAll(); endPuzzle(); G.scene = 'story'; S.clear(); S.ship({ visible: false });
    save.level = Math.max(save.level, n); save.unlocked = Math.max(save.unlocked, n); persist(); refreshEarth(false);
    // The opening flies straight into the first puzzle, with no more talking.
    if (n === 1 && !isDone('gap')) { levelCard(n, () => startPuzzle('gap')); return; }
    levelCard(n, () => playCutscene('l' + n + '_start', () => {
      save.seen['l' + n + '_start'] = true; persist();
      if (K.pending(save, n)) { toArk(); return; }
      const id = nextPuzzle(n); if (id) startPuzzle(id); else toMap(n);
    }));
  }
  function levelCard(n, done) {
    const lv = Wd.levels[n - 1], el = $('#chapter-card');
    el.innerHTML = `<small>Level ${n}</small><h2 aria-label="${esc(lv.title)}">${[...lv.title].map((ch, i) => `<i aria-hidden="true" style="--i:${i}">${ch === ' ' ? '&nbsp;' : esc(ch)}</i>`).join('')}</h2><hr><p>${esc(lv.blurb)}</p><p class="lvskill">${lv.puzzles.length} puzzles${lv.bonus ? ' + 1 bonus' : ''} · ${esc(lv.where)}</p>${levelStrip(n)}`;
    el.classList.remove('hidden', 'out'); A.play('whoosh'); if (!settings.reduce) S.burst = Math.max(S.burst || 0, 0.3);
    G.cardA = setTimeout(() => el.classList.add('out'), 3300);
    G.cardB = setTimeout(() => { el.classList.add('hidden'); done(); }, 3900);
  }

  /* ================= HIGHLIGHTS =================
   * The best puzzle of each kind, back to back, with nothing to unlock. It runs on a borrowed save
   * (a pilot with a few skills), so your own progress is never touched. */
  const TOUR = { gap: 'Dive into the crack in Earth and find the matching gate', smash: 'One rock, a lot of fuel tanks, and a very big bang', lights: 'Draw one line of light across a dark planet', wind: 'Flip hurricanes to steer a river of dust', letgo: 'Swing a mountain, and let go at the right moment', iceland: 'Push, pull and weld an island back together', coreshard: 'Throw a shard of iron right round the Earth', mirror: 'Aim sunlight with mirrors to melt the ice', dynamo: 'Turn rings of molten iron to restart the core' };
  function tourModal() {
    const m = openModal(`<h2>Highlights</h2><p class="dim">Eight puzzles, eight different ideas. Start with the first, or pick any. Your own save isn’t touched.</p>
      <div class="chlist tour">${Wd.tour.map((id, i) => `<button class="chap" data-t="${i}"><span class="ic">${TYPE_ICON[PZ[id].type]}</span><b>${esc(PZ[id].name)}</b><span>${esc(TOUR[id])}</span></button>`).join('')}</div>`, { cls: 'wide' });
    m.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { A.play('ui'); closeModal(true); startTour(+b.dataset.t); });
    const f = m.querySelector('[data-t]'); if (f) f.focus({ preventScroll: true });
  }
  function startTour(i) {
    if (!tour) { tour = { save, won: 0, stars: 0 }; save = freshSave(); K.ensure(save); Object.assign(save, { started: true, unlocked: 4, flown: true, bg: 'docker', stats: { thrusters: 2, tractor: 2, scanner: 2, comms: 2 } }); }
    if (i === 0 && !G.trailer) { G.trailer = true; closeModal(true); blastOff(); playCutscene('trailer', () => startPuzzle(Wd.tour[0])); return; }   // a short version of the opening, once
    hideTitle(); startPuzzle(Wd.tour[i]);
  }
  function tourNext(id) {
    const i = Wd.tour.indexOf(id); if (i >= 0 && i < Wd.tour.length - 1) { startPuzzle(Wd.tour[i + 1]); return; }
    const won = Wd.tour.filter(k => save.done[k] && !save.done[k].skipped), got = won.reduce((a, k) => a + save.done[k].stars, 0);
    toTitle(); const m = openModal(`<h2>That’s the highlights</h2><p>You solved ${won.length} of ${Wd.tour.length}, with ${got} stars. There are ${Wd.order.length - Wd.tour.length} more puzzles in the full story, and a planet to put back together.</p><div class="row"><button class="btn go" id="tr-go">${save.started ? 'Continue the story' : 'Start the story'}</button><button class="btn" data-close>Title</button></div>`);
    m.querySelector('#tr-go').onclick = () => { closeModal(true); if (save.started) toArk(); else newGame(); };
  }
  function endTour() { if (!tour) return; save = tour.save; tour = null; if (S.ready()) refreshEarth(false); }

  /* ================= THE LEVEL MAP ================= */
  const TYPE_ICON = C.icons;
  const TYPE_NAME = { mend: 'Mending', flight: 'Flying', scan: 'Scanning', beacon: 'Gravity', slide: 'Sliding', relay: 'Signal', mirror: 'Light', fit: 'Jigsaw', talk: 'Conversation', dynamo: 'The core', lights: 'City lights', wind: 'Wind', gap: 'Flying', smash: 'Demolition' };
  function countHome() { return Object.keys(save.done).length; }
  function refreshEarth(animate) {
    const st = new Array(Wd.pieceCount).fill(0);
    for (const id in save.done) { const i = pieceIndex(id); if (i >= 0) st[i] = save.done[id].skipped ? 2 : 1; }
    S.earthPieces(st, animate); S.earthCity(save.done.dynamo ? 1 : 0, animate === false);   // the lights come back once people do
    S.magnet(!!save.done.dynamo && !G.pz, animate === false);
    if (S.arkStatus) S.arkStatus(K.status(save));
  }
  const isDone = id => !!save.done[id];
  /* The level's puzzles in the order this campaign plays them (the Ark's choices reorder them). */
  const lvList = level => K.order(save, level, Wd.levels[level - 1].puzzles);
  function unlockedIn(level, id) {
    const p = PZ[id], list = lvList(level);
    if (level > save.unlocked) return false;
    if (K.lockedWhy(save, id)) return false;
    if (p.bonus) return Object.keys(p.needs || {}).every(k => save.stats[k] >= p.needs[k]);
    const i = list.indexOf(id);
    if (p.boss) return list.filter(x => x !== id).every(isDone);
    return i === 0 || isDone(list[i - 1]);
  }
  function nextPuzzle(level) { return lvList(level).find(id => !isDone(id) && unlockedIn(level, id)) || null; }
  function toMap(level) {
    if (tour) { toTitle(); return; }
    endPuzzle(); hideAll();
    level = level || save.level; A.setScene({ level, layer: 'menu' }); S.skyMood(level); G.mapLevel = level; G.scene = 'map'; G.paused = false; G.showEarth = false;
    S.clear(); S.ship({ visible: false });
    A.stopRace(); A.engine(false); A.startMusic('calm');
    buildMap();
    $('#map').classList.remove('hidden'); scrollFresh();
    S.snapCamera();
    // A newly restored piece flies home while you watch.
    refreshEarth(true);
  }
  function buildMap() {
    const n = G.mapLevel, lv = Wd.levels[n - 1];
    $('#map-kicker').innerHTML = `Level ${n} · ${esc(lv.where)}` + (save.unlocked > 1 ? ' · ' + Wd.levels.slice(0, save.unlocked).map(l => `<button class="lvtab ${l.id === n ? 'on' : ''}" data-lv="${l.id}">${l.id}</button>`).join('') : '');
    $('#map-title').textContent = lv.title; $('#map-blurb').textContent = lv.blurb;
    const nxt = nextPuzzle(n);
    $('#map-list').innerHTML = lvList(n).concat(lv.bonus ? [lv.bonus] : []).map(id => {
      const p = PZ[id], ok = unlockedIn(n, id), d = save.done[id], why = K.lockedWhy(save, id), late = K.isDeferred(save, id);
      const need = p.needs ? Object.keys(p.needs).map(k => `${C.stats[k].name} ${p.needs[k]}`).join(', ') : '';
      const sub = !ok ? (why || (p.bonus ? `Bonus · needs ${need}` : p.boss ? `Finish the other ${['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][lv.puzzles.length - 1]} to unlock` : late ? 'Storm: opens after The Long Wind' : 'Locked')) : `${TYPE_NAME[p.type]}${p.boss ? ' · boss' : p.bonus ? ' · bonus' : ''}${late && !d ? ' · route reopened' : ''}${d && d.skipped ? ' · skipped' : ''}`;
      const fresh = G.freshHome === id;
      return `<li><button class="node ${p.boss ? 'boss' : ''} ${p.bonus ? 'bonus' : ''} ${id === nxt ? 'next' : ''} ${fresh ? 'fresh' : ''}" data-id="${id}" ${ok ? '' : 'disabled'}><span class="ic">${ok ? TYPE_ICON[p.type] : C.icons.lock}</span><span><b>${esc(p.name)}<span class="tag ${p.kind}">${esc(p.kind)}</span></b><small>${fresh ? 'Just came home' : esc(sub)}</small></span>${d ? stars(d.stars || 0) : ''}</button></li>`;
    }).join('');
    $('#map-list').querySelectorAll('[data-id]').forEach(b => b.onclick = () => { A.play('ui'); startPuzzle(b.dataset.id); });
    mapPins(n, nxt);
    const play = $('#m-play'); play.classList.toggle('hidden', !nxt); if (nxt) { play.textContent = `Play ${PZ[nxt].name}`; play.onclick = () => { A.play('ui'); startPuzzle(nxt); }; }
    $('#map-kicker').querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { A.play('ui'); G.mapLevel = +b.dataset.lv; buildMap(); });
    const lvXP = C.levels[save.plevel - 1] || 0, nx = C.levels[save.plevel] || lvXP + 1, frac = save.plevel >= C.levels.length ? 1 : (save.xp - lvXP) / (nx - lvXP);
    $('#pilot-card').innerHTML = `<b>Wren · pilot level ${save.plevel}</b><span class="dim">${save.xp} XP</span><div class="xpbar"><i style="width:${Math.round(clamp(frac, 0, 1) * 100)}%"></i></div><div class="skills">${C.statOrder.map(k => `<span>${esc(C.stats[k].name)} ${pips(save.stats[k], C.stats[k].color)}</span>`).join('')}</div>`;
    const home = countHome();
    $('#earth-count').textContent = home; $('#earth-bar').style.width = (home / Wd.pieceCount * 100) + '%';
    $('#map-strip').innerHTML = levelStrip(n);
    const f = $('#m-play:not(.hidden)') || $('#map-list .node:not(:disabled)'); if (f && !G.dlg) f.focus({ preventScroll: true });
    scrollFresh();
  }
  /* ================= THE ARK =================
   * The home base between missions: the ship's status, the three department heads, and the
   * council's decision. A choice is compared side by side, then committed: it's saved at once
   * and never rewritten (only New game resets it). */
  function toArk() {
    if (tour) { toTitle(); return; }
    endPuzzle(); hideAll();
    G.scene = 'ark'; G.paused = false; G.showEarth = false; A.setScene({ level: save.level, layer: 'menu' }); S.skyMood(save.level);
    S.clear(); S.ship({ visible: false });
    A.stopRace(); A.engine(false); A.startMusic('calm');
    buildArk(); arkLook(false);
    $('#ark').classList.remove('hidden');
    const f = $('#ark [data-commit]') || $('#ark-launch'); if (f) f.focus({ preventScroll: true });
  }
  /* "Look outside": hide the council panel and orbit the Ark itself (drag, arrows, wheel). */
  const arkView = { on: false, yaw: 0.5, pitch: 0.18, dist: 255, drag: null };
  function arkLook(on) {
    if (on && G.scene !== 'ark') return;
    arkView.on = !!on; arkView.drag = null;
    $('#ark').classList.toggle('outside', arkView.on);
    document.body.classList.toggle('ark-looking', arkView.on); document.body.classList.remove('dragging');
    if (arkView.on) {
      const st = K.status(save);
      $('#ark-outside-status').innerHTML = `Power <b>${esc(st.powerText)}</b> · Greenhouse <b>${esc(st.greenText)}</b> · Tracking <b>${esc(st.trackText)}</b>`;
      arkView.yaw = 0.5 + attract * 0.03; arkView.pitch = 0.18; arkView.dist = 255;
      $('#ark-back').focus({ preventScroll: true });
    } else if (G.scene === 'ark' && !$('#ark').classList.contains('hidden')) { const b = $('#ark-look'); if (b) b.focus({ preventScroll: true }); }
  }
  function shipSvg(st, up) {
    const lit = st.power * 2, eng = st.improvising.some(x => x.dept === 'eng'), agri = st.improvising.some(x => x.dept === 'agri');
    const win = [0, 1, 2, 3, 4, 5].map(i => `<rect class="win ${i < lit ? 'on' : ''} ${i < lit && eng ? 'flicker' : ''}" x="${112 + i * 22}" y="70" width="13" height="16" rx="3"/>`).join('');
    const gh = st.greenhouse, fill = gh ? 10 + gh * 9 : 0;
    const sprouts = gh ? [0, 1, 2, 3, 4].map(i => `<path class="sprout" d="M${150 + i * 16} 56 q-3 -${6 + gh * 2} 0 -${9 + gh * 3} q3 ${3 + gh} 0 ${9 + gh * 3}"/>`).join('') : '';
    const arcs = [1, 2, 3].map(i => `<path class="arc ${i <= st.tracking ? 'on' : ''}" d="M${54 - i * 9} ${62 - i * 10} a${i * 13} ${i * 13} 0 0 0 0 ${i * 26 + 4}"/>`).join('');
    return `<svg viewBox="0 0 320 130" class="shipsvg" role="img" aria-label="The Ark: power ${st.powerText}, greenhouse ${st.greenText}, tracking ${st.trackText}">
      <defs><clipPath id="dome"><path d="M136 58 a42 30 0 0 1 84 0 z"/></clipPath></defs>
      <path class="hull" d="M60 66 q10 -24 60 -24 h150 q30 0 34 28 q-4 28 -34 28 h-150 q-50 0 -60 -24z"/>
      <path class="dome ${agri ? 'lamp' : ''}" d="M136 58 a42 30 0 0 1 84 0 z"/>
      <rect class="beds ${up.greenhouse ? 'up' : ''}" clip-path="url(#dome)" x="130" y="${58 - fill}" width="96" height="${fill}"/>${sprouts}
      <g class="${up.power ? 'up' : ''}">${win}</g>
      <g class="dish ${up.tracking ? 'up' : ''}"><path class="mast" d="M64 66 h-10"/><circle cx="50" cy="66" r="5"/>${arcs}</g>
      <path class="engine" d="M304 56 l12 -6 v32 l-12 -6z"/>
    </svg>
    <ul class="ship-stats">
      <li class="${up.power ? 'up' : ''}"><i style="--c:#ffe28a"></i>Power <b>${esc(st.powerText)}</b></li>
      <li class="${up.greenhouse ? 'up' : ''}"><i style="--c:#9be36b"></i>Greenhouse <b>${esc(st.greenText)}</b></li>
      <li class="${up.tracking ? 'up' : ''}"><i style="--c:#9fd3ff"></i>Tracking <b>${esc(st.trackText)}</b></li>
    </ul>`;
  }
  function buildArk() {
    const camp = K.ensure(save), st = K.status(save), lvl = save.level, lv = Wd.levels[lvl - 1];
    if (S.arkStatus) S.arkStatus(st);
    // What changed since you last looked: those parts glow.
    const was = camp.shown || {}, up = {};
    ['power', 'greenhouse', 'tracking'].forEach(k => { up[k] = was[k] !== undefined && st[k] > was[k]; });
    const tUp = {}; for (const d in camp.trust) tUp[d] = was.trust && camp.trust[d] > was.trust[d];
    $('#ark-level').textContent = `Level ${lvl} · ${lv.title}`;
    $('#ark-ship').innerHTML = `<h3>Ship status</h3>${shipSvg(st, up)}${st.improvising.map(x => `<p class="improv" style="--c:${K.depts[x.dept].color}">${esc(K.depts[x.dept].name)} is improvising until ${esc(x.region)} comes home</p>`).join('')}`;
    $('#ark-crew').innerHTML = `<h3>Department heads</h3>` + K.crew.map(id => {
      const p = C.people[id], dp = K.deptOf[id], t = camp.trust[dp];
      return `<div class="crew-card ${tUp[dp] ? 'up' : ''}" style="--c:${p.color}"><div class="crew-pic">${avatar(id)}</div>
        <div class="crew-txt"><b>${esc(p.name)}</b><small>${esc(K.depts[dp].name)} · trust ${pips(t, p.color)}</small><p>${esc(K.mood(save, id))}</p></div>
        <button class="btn" data-talk="${id}">Talk</button></div>`;
    }).join('');
    const cid = K.pending(save, lvl), board = $('#ark-board');
    $('#ark').classList.toggle('deciding', !!cid);
    if (cid) {
      const ch = K.choices[cid], keys = Object.keys(ch.options), O = keys.map(k => Object.assign({ id: k }, ch.options[k]));
      // Two cards, one line for each thing that matters. Everything else is a question you can ask.
      board.innerHTML = `<div class="decide"><p class="kicker">Council decision</p><h3>${esc(ch.title)}</h3><p class="decide-why">${esc(ch.text)}</p>
        <div class="picks">${O.map(o => { const dp = K.depts[o.dept], p = C.people[dp.lead]; return `<div class="pick" style="--c:${dp.color}">
          <div class="pick-who">${avatar(dp.lead)}<div><b>${esc(p.name)}</b><small>${esc(dp.name)}</small></div></div>
          <h4>${esc(o.region)}</h4><p class="pick-say">“${esc(o.pitch)}”</p>
          <ul><li>${esc(o.gain)}</li><li>${esc(o.tool)}</li></ul>
          <button class="btn go" data-commit="${o.id}">${esc(o.label)}</button><button class="btn" data-talk="${dp.lead}">Ask ${esc(p.name.split(' ').pop() === 'Tomas' ? 'Tomas' : p.name.split(' ')[0])}</button></div>`; }).join('')}</div></div>`;
      board.querySelectorAll('[data-commit]').forEach(b => b.onclick = () => { A.play('ui'); confirmCommit(cid, b.dataset.commit); });
    } else {
      const nxt = nextPuzzle(lvl), p = nxt && PZ[nxt], v = nxt ? Object.assign({}, p, K.variant(save, nxt, p) || {}) : null;
      const c1 = camp.choices.c1, o1 = c1 && K.choices.c1.options[c1];
      board.innerHTML = `${o1 ? `<div class="decided" style="--c:${K.depts[o1.dept].color}"><small>Council decision</small><b>${esc(o1.label)}</b><span>${esc(o1.toolShort)} · ${esc(K.depts[o1.dept].name)} first${camp.legacy ? ' · carried over from your earlier log' : ''}</span></div>` : ''}
        ${nxt ? `<div class="next-mission"><p class="kicker">Next mission${K.isDeferred(save, nxt) ? ' · route reopened' : ''}</p><h3>${esc(p.name)}</h3><p>${esc(v.brief)}</p>
          ${v.intro ? `<div class="crew-say" style="--c:${(C.people[v.intro[0]] || {}).color}"><b>${esc((C.people[v.intro[0]] || {}).name || '')}</b><p>“${esc(v.intro[1])}”</p></div>` : ''}
          <button class="btn go" id="ark-launch">Launch: ${esc(p.name)}</button></div>`
        : `<div class="next-mission"><p class="kicker">Level ${lvl}</p><h3>${save.unlocked > lvl ? 'This level is done' : 'Pick a mission on the globe'}</h3><p class="dim">Open the globe map to replay puzzles or chase stars.</p></div>`}
        <div class="ark-log"><h4>Ship’s log</h4><ul>${camp.log.slice(-4).reverse().map(l => `<li>${esc(l.text)}</li>`).join('') || '<li class="dim">Nothing yet.</li>'}</ul></div>`;
      const go = $('#ark-launch'); if (go) go.onclick = () => { A.play('ui'); startPuzzle(nxt); };
    }
    $('#ark').querySelectorAll('[data-talk]').forEach(b => b.onclick = () => { A.play('ui'); arkTalk(b.dataset.talk); });
    camp.shown = { power: st.power, greenhouse: st.greenhouse, tracking: st.tracking, trust: Object.assign({}, camp.trust) };
    persist();
  }
  function arkTalk(who) {
    C.dialogues['ark_' + who] = K.talk(save, who);
    $('#ark').classList.add('talking');
    openDialogue('ark_' + who, () => { $('#ark').classList.remove('talking'); if (G.scene === 'ark') { const b = $(`#ark [data-talk="${who}"]`); if (b) b.focus({ preventScroll: true }); } });
  }
  function confirmCommit(cid, oid) {
    const ch = K.choices[cid], o = ch.options[oid], other = Object.keys(ch.options).find(k => k !== oid), ot = ch.options[other];
    const m = openModal(`<p class="kicker">Your choice</p><h2>${esc(o.label)}?</h2>
      <p>You’ll rescue ${esc(o.region)} now and ${esc(ot.region)} once the storm has passed. You can’t change this later.</p>
      <div class="row"><button class="btn go" id="c-yes">Go to ${esc(o.region)}</button><button class="btn" data-close>Go back</button></div>`);
    m.querySelector('#c-yes').onclick = () => {
      if (!K.commit(save, cid, oid)) { closeModal(true); buildArk(); return; }
      persist(); closeModal(true); A.play('choice');
      toast(`<b>${esc(o.label)}</b> · ${esc(K.depts[o.dept].name)} trust up · ${esc(ot.region)} waits for the storm`, 'gold');
      buildArk();
      const f = $('#ark-launch'); if (f) f.focus({ preventScroll: true });
    };
  }

  /* On short lists (phones) keep the piece that just came home in view. */
  function scrollFresh() {
    const fr = $('#map-list .node.fresh'); if (!fr) return;
    // The list scrolls by itself on desktop; on phones the whole sheet body scrolls.
    const ml = $('#map-list'), sc = ml.scrollHeight > ml.clientHeight + 1 ? ml : $('#map .map-scroll');
    if (sc && sc.scrollHeight > sc.clientHeight + 1) sc.scrollTop += fr.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8;
  }
  /* Pins on the globe for this level's puzzles. Pointing at a list entry turns the globe to
   * its pin and labels it; the piece that just came home is marked until you start another. */
  function mapPins(n, nxt) {
    const lv = Wd.levels[n - 1], ids = lvList(n).concat(lv.bonus ? [lv.bonus] : []);
    S.mapPins(ids.map(id => Object.assign(pinFor(id), { state: G.freshHome === id ? 'fresh' : isDone(id) ? 'done' : id === nxt ? 'next' : unlockedIn(n, id) ? 'open' : 'locked' })));
    if (G.freshHome && ids.includes(G.freshHome)) { S.pinFresh(G.freshHome); S.earthHighlight(pieceIndex(G.freshHome)); }
    const rest = G.freshHome && ids.includes(G.freshHome) ? G.freshHome : nxt;
    const show = id => {
      if (G.scene !== 'map') return; // a row leaving the screen as a puzzle starts must not re-label
      if (!id) { S.pinFocus(null); S.earthFace(null); pinLabel(null); G.mapPitch = null; return; }
      G.mapPitch = 0.3 + (pitchFor(id) - 0.3) * 0.7;
      const p = PZ[id], d = save.done[id];
      S.pinFocus(id); S.earthFace(id);
      pinLabel(p.name, id === G.freshHome ? 'Just came home' : d ? (d.skipped ? 'Patched' : 'Home ✓') : id === nxt ? 'Next' : unlockedIn(n, id) ? 'Open' : 'Locked', id);
    };
    show(rest);
    $('#map-list').querySelectorAll('[data-id]').forEach(b => {
      const id = b.dataset.id;
      // Hover previews are for a real mouse only: a tap on a phone shouldn't leave the label on
      // whichever row ends up under the finger.
      b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(id); }); b.addEventListener('focus', () => show(id));
      b.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') show(rest); });
    });
  }
  function briefModal(id) {
    const p = PZ[id], d = save.done[id];
    const skill = { aroundback: 'Better thrusters speed up and turn faster.', bendit: 'Scanner shows more of the preview line.', realrock: 'Scanner 2 reveals an extra clue on every rock.', heavy: 'Tractor 3 lets you clamp the shard and tow it.', miners: 'Comms 2 or Scanner 2 open shortcuts.', salvage: 'Comms 2 or Tractor 2 open shortcuts.', council: 'Comms 2 lets you ask everyone at once.', beacon: 'Comms 2 can get a confession sooner.', bedrock: 'Thrusters give more fuel; Tractor clamps at higher speed.' }[id];
    const m = openModal(`<p class="kicker">Level ${p.level} · ${esc(TYPE_NAME[p.type])}${p.boss ? ' · Boss' : ''}${p.bonus ? ' · Bonus' : ''}</p><h2>${esc(p.name)}</h2>
      <p>${esc(p.brief)}</p>
      <div class="brief-meta"><span>${esc(p.kind)} puzzle</span>${d ? `<span>Best: ${'★'.repeat(d.stars || 0) || 'skipped'}</span>` : ''}${p.fuel ? `<span>Fuel ${p.fuel}s</span>` : ''}${p.time ? `<span>Time limit ${p.time}s</span>` : ''}${p.hull ? `<span>Hull ${p.hull}</span>` : ''}</div>
      ${skill ? `<div class="skillnote"><b>Skill route:</b> ${esc(skill)}</div>` : ''}
      <div class="row"><button class="btn go" id="pz-go">${d ? 'Play again' : 'Start'}</button><button class="btn" data-close>Back</button></div>`);
    m.querySelector('#pz-go').onclick = () => { A.play('ui'); closeModal(true); startPuzzle(id); };
  }

  /* ================= PUZZLES: common ================= */
  /* Before a puzzle's first play (never on a retry) its short film runs: see films.js. */
  function startPuzzle(id, noFilm) {
    const film = SG.Films && SG.Films[id];
    // The first flying puzzle is preceded by a short, untimed lesson (then its film, then the flight).
    if (PZ[id].type === 'flight' && !PZ[id].school && !save.flown) {
      if (Wd.order.some(k => PZ[k].type === 'flight' && isDone(k))) save.flown = true;
      else { G.trainAfter = () => startPuzzle(id, noFilm); startPuzzle('flyschool'); return; }
    }
    // The first sliding puzzle comes after its lesson, where the computer plays a round first (not in Highlights: its island takes two moves).
    if (!tour && PZ[id].type === 'mend' && !PZ[id].training && !save.trained) {
      save.trained = true; persist();
      if (!Wd.order.some(k => PZ[k].type === 'mend' && isDone(k))) { startTraining(() => startPuzzle(id, noFilm)); return; }
    }
    // The crew explain the Loom just before the puzzle that wakes it.
    if (id === 'lights' && !tour && !save.seen.l1_start && !isDone(id)) { save.seen.l1_start = true; persist(); endPuzzle(); hideAll(); G.scene = 'story'; S.clear(); S.ship({ visible: false }); playCutscene('l1_start', () => startPuzzle(id, noFilm)); return; }
    if (film && !noFilm && !(G.pz && G.pz.id === id) && !save.seen['film_' + id]) { playFilm(id, () => startPuzzle(id, true)); return; }
    endPuzzle(); hideAll();
    if (G.freshHome !== id) G.freshHome = null;
    const def = Object.assign({}, PZ[id], K.variant(save, id, PZ[id]) || {});
    G.scene = 'puzzle'; G.paused = false; G.far = false; G.showEarth = false;
    A.setScene({ level: def.level, layer: def.boss ? 'boss' : 'puzzle' }); S.skyMood(def.level); S.shipPaint(paintNow().hex, paintNow().aurora);
    G.pz = { id, def, type: def.type, t: 0, moves: 0, mistakes: 0, hintIdx: 0, fails: G.pz && G.pz.id === id ? G.pz.fails : 0, launches: 0, done: false };
    $('#hud').classList.remove('hidden'); $('#hud').dataset.mode = def.type === 'flight' || def.type === 'scan' ? 'flight' : def.type === 'mend' ? 'slide' : def.type;
    $('#touch').classList.toggle('hidden', !isTouch());
    $('#obj-title').textContent = def.name; $('#obj-kind').textContent = `${def.kind} · ${TYPE_NAME[def.type]}`;
    $('#obj-aim').textContent = def.aim || ''; $('#obj-text').textContent = def.brief; $('#obj-text').classList.toggle('hidden', !!def.aim);
    setStats(''); $('#fuelbar').style.width = '100%'; $('#fuelrow').classList.remove('low');   // nothing left over from the last puzzle
    $('#obj-keys').innerHTML = keysLine(def); $('#hud-obj').classList.remove('see-through');
    $('#btn-map').classList.toggle('hidden', def.type !== 'flight' && def.type !== 'scan'); $('#btn-skip').classList.add('hidden');
    $('#clues').classList.add('hidden'); $('#clues').innerHTML = '';
    $('#hud-obj').classList.toggle('hidden', !!def.training);   // flight school: the coach panel replaces it
    $('#speedo').classList.add('hidden'); $('#board-bar').classList.add('hidden');
    ['#b-pull', '#b-rot', '#b-brace', '#b-launch'].forEach(q => $(q).classList.add('hidden'));
    $('#b-brace').classList.remove('pulse');
    $('#labels').innerHTML = ''; G.labels = {};
    const ot = $('#obj-target'); if (ot) ot.classList.add('hidden');
    $('#b-undo').classList.remove('pulse'); $('#b-rot').classList.remove('pull');
    $('#toasts').innerHTML = '';
    S.clear(); S.snapCamera(); S.magnet(false, true);
    ({ mend: startMend, flight: startFlight, scan: startFlight, beacon: startBeacon, slide: startSlide, relay: startRelay, mirror: startMirror, fit: startFit, talk: startTalk, dynamo: startDynamo, lights: startLights, wind: startWind, gap: startGap, smash: startSmash })[def.type](def);
    starLine();
    // A character tells you what to do. Flying puzzles wait until you touch a control.
    if (def.intro && def.type !== 'talk') { G.pz.waiting = def.type === 'flight' || def.type === 'scan'; briefing(def.intro[0], def.intro[1]); }
    // The rules of a new kind of board, once, when the briefing is out of the way.
    if (['slide', 'relay', 'mirror', 'beacon', 'fit'].includes(def.type)) { if (G.brief) G.tipAfterBrief = def.type; else tip(def.type); }
  }
  /* The controls for this puzzle, always visible under the goal. */
  function keysLine(def) {
    const k = (key, t) => `<span><kbd>${key}</kbd> ${t}</span>`;
    if (isTouch() || def.type === 'talk') return '';
    if (def.sling) return k('E', 'let go');
    if (def.type === 'flight' || def.type === 'scan') return k('↑', 'thrust') + k('← →', 'turn') + k('↓', 'brake') + (def.goal && (def.goal.kind === 'touch' || def.goal.kind === 'reach') ? '' : k('E', 'clamp / let go')) + k('Tab', 'zoom');
    if (def.type === 'dynamo') return k('↑ ↓', 'pick a ring') + k('← →', 'turn it') + k('Drag', 'a ring') + k('Z', 'undo') + k('H', 'hint');
    if (def.type === 'gap') return k('Mouse', 'steer') + k('Arrows', 'steer') + k('H', 'hint');
    if (def.type === 'smash') return k('Mouse / ↑ ↓', 'aim') + k('Click / Space', 'throw') + k('R', 'start over') + k('H', 'hint');
    if (def.type === 'lights') return k('Drag', 'from city to city') + k('← →', 'pick a cable') + k('Space', 'draw') + k('Z', 'undo') + k('H', 'hint');
    if (def.type === 'wind') return k('Click', 'a storm') + k('← →', 'pick') + k('Space', 'flip') + k('Z', 'undo') + k('H', 'hint');
    if (def.type === 'beacon') return k('Click', 'a pad') + k('Enter', 'launch') + k('H', 'hint');
    return (def.type === 'mend' || def.type === 'slide' ? k('Arrows', 'move') : k('Click', def.type === 'mirror' ? 'a mirror' : def.type === 'relay' ? 'a link' : 'a piece')) + ((def.type === 'mend' || def.type === 'slide') && !def.noPull ? k('E', 'push / pull') : '') + (def.id === 'hidden' ? k('C', 'scan') : '') + k('Z', 'undo') + k('R', 'restart') + k('H', 'hint');
  }
  function endPuzzle() {
    G.tipAfterBrief = null; endBriefing();
    if (!G.pz) return;
    G.pz = null; A.engine(false); A.skim(0); setWarn(''); setPrompt(''); MV.close(); $('#coach').classList.add('hidden');
    if (S.ready()) { S.setTether(null); S.setPrediction(null); S.setPath(null); }
    $('#arrow').classList.add('hidden');
  }
  function restartPuzzle() { const id = G.pz && G.pz.id; if (!id) return; const fails = G.pz.fails; startPuzzle(id); G.pz.fails = fails; }
  /* What earns the stars, shown under the objective. */
  function starLine() {
    const z = G.pz, d = z.def, s = d.stars || {};
    let t = '';
    if (s.time) t = `★★★ under ${s.time[0]}s · ★★ under ${s.time[1]}s`;
    else if (s.hull) t = '★★★ for no hull damage';
    else if (s.strikes) t = '★★★ for no wrong picks';
    else if (s.mistakes) t = '★★★ for no wrong answers';
    else if (s.launches) t = '★★★ on your first launch';
    else if (s.tries) t = '★★★ on your first throw';
    else if (z.type === 'gap') t = `★★★ with ${z.par} wrong gate or none`;
    else if (z.par !== undefined) t = `★★★ in ${z.star || z.par} ${z.unit || 'moves'} or fewer`;
    else if (d.type === 'fit') t = '★★★ with no wrong placements';
    $('#obj-stars').innerHTML = `<span class="g">${esc(t)}</span>`;
  }
  function earnedStars() {
    const z = G.pz, d = z.def, s = d.stars || {};
    if (s.time) return z.t <= s.time[0] ? 3 : z.t <= s.time[1] ? 2 : 1;
    if (s.hull) return clamp(z.T.hull, 1, 3);
    if (s.strikes) return clamp(3 - z.T.strikes, 1, 3);
    if (s.mistakes) return clamp(3 - z.mistakes, 1, 3);
    if (s.launches) return clamp(4 - z.launches, 1, 3);
    if (s.tries) return clamp(4 - z.fails - 1, 1, 3);
    if (d.type === 'fit') return z.mistakes === 0 ? 3 : z.mistakes <= 2 ? 2 : 1;
    if (z.par !== undefined) { const p = z.star || z.par; return z.moves <= p ? 3 : z.moves <= p + Math.max(2, Math.ceil(p * 0.5)) ? 2 : 1; }
    return 3;
  }
  function showHint() {
    const z = G.pz; if (!z) return;
    if (G.brief) { G.tipAfterBrief = null; endBriefing(); }   // the hint takes the briefing's place, not the space under it
    if (z.school) { showTipBox('Flying lesson', schoolStep()[2], 9000); return; }
    if (z.type === 'mend') { mendHint(); return; }
    if (z.type === 'slide') { slideHint(); return; }
    if (hook('hint')) return;
    const H = z.def.hints || []; if (!H.length) return;
    const k = Math.min(z.hintIdx, H.length - 1);
    showTipBox(`Hint ${k + 1} of ${H.length}`, H[k], 16000); A.play('ui');
    z.hintIdx++;
  }
  const canSkip = () => { const z = G.pz; return z && (!!z.def.training || z.fails >= 2 || z.t > 90 || (z.stucks || 0) >= 3 || z.hintIdx >= (z.def.hints || []).length); };
  /* Once skipping is allowed, offer it on screen (it used to hide in the pause menu). */
  function stepSkip() {
    const z = G.pz, b = $('#btn-skip'), on = !z.done && !z.winning && !z.def.training && canSkip();
    if (b.classList.contains('hidden') === !on) return;
    b.classList.toggle('hidden', !on);
    if (on && !z.skipTold) { z.skipTold = true; toast('Stuck? <b>SKIP</b> (top right) moves on. You can come back any time.'); }
  }
  function askSkip() {
    if (!G.pz || G.pz.done || modalOpen()) return;
    const m = openModal(`<h2>Skip ${esc(G.pz.def.name)}?</h2><p>The piece is patched in grey, with no stars or XP, and the story carries on. You can come back and solve it any time.</p><div class="row"><button class="btn go" data-close>Keep trying</button><button class="btn" id="sk-yes">Skip it</button></div>`);
    m.querySelector('#sk-yes').onclick = () => skipPuzzle();
  }
  function failPuzzle(msg) {
    const z = G.pz; if (!z || z.done) return;
    z.done = true; z.fails++; A.play('lose'); A.engine(false);
    const H = z.def.hints || [], h = H[Math.min(z.fails - 1, H.length - 1)];
    const m = openModal(`<p class="kicker">${esc(z.def.name)}</p><h2>Not quite</h2><p>${esc(msg)}</p>
      ${h ? `<div class="note hintnote"><b>Hint ${Math.min(z.fails, H.length)} of ${H.length}</b><p>${esc(h)}</p></div>` : ''}
      <div class="row"><button class="btn go" id="f-retry">Try again</button>${canSkip() ? '<button class="btn" id="f-skip">Skip this puzzle</button>' : ''}<button class="btn" id="f-map">${tour ? 'Title' : 'Map'}</button></div>
      ${canSkip() ? '<p class="dim small">Skipping patches the piece in grey and keeps the story going, with no stars or XP. You can come back any time.</p>' : ''}`, { noClose: true });
    z.hintIdx = Math.max(z.hintIdx, z.fails);
    m.querySelector('#f-retry').onclick = () => { closeModal(true); restartPuzzle(); };
    const sk = m.querySelector('#f-skip'); if (sk) sk.onclick = () => skipPuzzle();
    m.querySelector('#f-map').onclick = () => { closeModal(true); toMap(PZ[z.id].level); };
  }
  function skipPuzzle() {
    const z = G.pz; if (!z) return;
    closeModal(true); G.paused = false;
    if (z.def.training) { A.resume(); trainEnd(true); return; }   // lessons aren't pieces of Earth
    if (G.dlg) endDialogueSilently();
    if (!save.done[z.id]) { save.done[z.id] = { stars: 0, skipped: true }; K.recovered(save, z.id); persist(); }
    toast(`${esc(z.def.name)} skipped. The piece is patched in grey until you solve it.`);
    afterPuzzle(z.id, 'next');
  }
  function winPuzzle() {
    const z = G.pz; if (!z || z.done) return;
    if (z.def.school) { schoolWin(); return; }
    z.done = true; A.engine(false); A.skim(0); setPrompt(''); setWarn('');
    const st = earnedStars(), id = z.id, def = z.def, prev = save.done[id];
    const first = !prev || prev.skipped;
    const best = Math.max(st, prev && !prev.skipped ? prev.stars : 0);
    const xpBase = C.xp.stars[st], gain = first ? xpBase + (save.stats.comms >= 3 ? C.xp.comms3 : 0) : Math.max(0, xpBase - (prev ? C.xp.stars[prev.stars || 0] : 0));
    z.starsBefore = totalStars();
    save.done[id] = { stars: best }; save.xp += gain;
    const note = def.note && C.notes[def.note]; if (note) save.notes[def.note] = true;
    K.recovered(save, id);   // ship and crew changes: applied once, however often you replay
    z.react = first ? K.reaction(save, id) : null;
    persist();
    A.play(st === 3 ? 'win' : 'medal');
    // A first solve plays the return shot (the piece flying home) before the card.
    const card = () => { if (G.pz === z) showResults(z, st, first, gain, note); };
    if (first && pieceIndex(id) >= 0 && S.ready()) { banner('SOLVED!', def.name, 1.1); endBriefing(); hideTip(); $('#hud').classList.add('hidden'); $('#touch').classList.add('hidden'); z.beat = 0.0001; z.after = () => returnShot(id, card); }
    else if (first && pieceIndex(id) >= 0) returnShot(id, card);
    else { banner('SOLVED!', def.name, 1.4); setTimeout(card, 700); }
  }
  /* What came home: the place itself, not the puzzle's title. */
  const homeName = p => p.home || (p.type === 'mend' ? p.name : 'Another piece of Earth');
  function showResults(z, st, first, gain, note) {
    const id = z.id, def = z.def;
    const m = openModal(`<p class="kicker">${esc(def.kind)} puzzle solved</p><h2>${esc(def.name)}</h2>
        <div class="stars">${[1, 2, 3].map(i => `<i class="${i <= st ? 'on' : ''}">★</i>`).join('')}</div>
        <p class="res-line">${resultLine()}</p>
        <p class="piece-home"><span class="tot">★ ${totalStars()} of ${Wd.order.length * 3}</span>${first ? `${esc(homeName(def))} is home · ${countHome()} of ${Wd.pieceCount} pieces` : 'Earth already has this piece'}${gain ? ` · <b class="xpn" data-n="${gain}">+${gain} XP</b>` : ''}</p>
        ${paintNews(z.starsBefore)}
        ${z.react ? `<div class="crew-say" style="--c:${(C.people[z.react[0]] || {}).color}"><b>${esc((C.people[z.react[0]] || {}).name || '')}</b><p>“${esc(z.react[1])}”</p></div>` : ''}
        ${note ? `<div class="note"><b>Field note: ${esc(note.title)}</b><p>${esc(note.text)}</p>${quizHtml(def.note)}</div>` : ''}
        <div class="row"><button class="btn go" id="w-next">${tour ? (Wd.tour.indexOf(id) < Wd.tour.length - 1 ? 'Next highlight' : 'Finish') : PZ[id].boss ? 'Finish the level' : 'Next puzzle'}</button>${tour ? '' : '<button class="btn" id="w-ark">The Ark</button>'}<button class="btn" id="w-map">${tour ? 'Title' : 'Map'}</button>${st < 3 ? '<button class="btn" id="w-retry">Try for 3 stars</button>' : ''}</div>`, { noClose: true, cls: 'results-modal' });
    bindQuiz(m); cardSparks(m, st);
    // Behind the card: the globe, with the piece already home.
    MV.close(); S.clear(); S.ship({ visible: false }); G.showEarth = true; refreshEarth(false);
    m.querySelector('#w-next').onclick = () => { A.play('ui'); closeModal(true); G.showEarth = false; afterPuzzle(id, 'next'); };
    m.querySelector('#w-map').onclick = () => { A.play('ui'); closeModal(true); G.showEarth = false; if (tour) toTitle(); else afterPuzzle(id, 'map'); };
    if (m.querySelector('#w-ark')) m.querySelector('#w-ark').onclick = () => { A.play('ui'); closeModal(true); G.showEarth = false; afterPuzzle(id, 'ark'); };
    const r = m.querySelector('#w-retry'); if (r) r.onclick = () => { A.play('ui'); closeModal(true); G.showEarth = false; startPuzzle(id); };
    const f = m.querySelector('#w-next'); if (f) f.focus({ preventScroll: true });
  }

  /* Each star lands with a chime and a burst; the XP counts up. */
  function cardSparks(m, st) {
    m.querySelectorAll('.stars i.on').forEach((el, i) => setTimeout(() => {
      if (!el.isConnected) return; A.play('spark', i); if (settings.reduce) return;
      for (let k = 0; k < 12; k++) { const s = document.createElement('u'), a = k / 12 * 6.283 + i, d = 46 + (k * 37 % 30); s.className = 'spk'; s.style.setProperty('--x', Math.cos(a) * d + 'px'); s.style.setProperty('--y', Math.sin(a) * d + 'px'); el.appendChild(s); setTimeout(() => s.remove(), 900); }
    }, 260 + i * 240));
    const x = m.querySelector('.xpn'); if (!x || settings.reduce) return;
    const n = +x.dataset.n, t0 = performance.now();
    (function up() { if (!x.isConnected) return; const k = clamp((performance.now() - t0) / 900, 0, 1); x.textContent = `+${Math.round(n * k)} XP`; if (k < 1) requestAnimationFrame(up); })();
  }

  /* ================= THE HANGAR =================
   * Stars unlock paint for the tug: the reason to go back for three. Looks only, never a gameplay edge. */
  const PAINTS = [
    { id: 'ion', name: 'Ion blue', hex: 0x5ef0ff, need: 0 }, { id: 'sunrise', name: 'Sunrise', hex: 0xff9a3c, need: 6 },
    { id: 'meadow', name: 'Meadow', hex: 0x6dff8a, need: 12 }, { id: 'coral', name: 'Coral', hex: 0xff6f91, need: 20 },
    { id: 'violet', name: 'Deep violet', hex: 0xb48cff, need: 30 }, { id: 'gold', name: 'Mender gold', hex: 0xffd166, need: 44 },
    { id: 'aurora', name: 'Aurora', hex: 0x8affe0, need: 60, aurora: true },
  ];
  const totalStars = () => Wd.order.reduce((a, id) => a + ((save.done[id] && save.done[id].stars) || 0), 0);
  function paintNow() { const p = PAINTS.find(p => p.id === save.paint); return p && totalStars() >= p.need ? p : PAINTS[0]; }
  function paintNews(before) {
    const p = before === undefined ? null : PAINTS.filter(p => p.need > before && p.need <= totalStars()).pop();
    if (p) return `<div class="paint-new" style="--c:#${p.hex.toString(16).padStart(6, '0')}"><i></i><b>New tug paint: ${esc(p.name)}</b><span>Put it on in the hangar (from the Ark or the map).</span></div>`;
    const nx = PAINTS.find(p => p.need > totalStars()); return nx ? `<p class="paint-next">${nx.need - totalStars()} more ★ for new tug paint: ${esc(nx.name)}</p>` : '';
  }
  function toHangar() {
    const from = G.scene === 'map' ? 'map' : 'ark';
    hideAll(); G.scene = 'hangar'; S.clear(); S.snapCamera(); G.hangT = 0; G.hangFrom = from;
    buildHangar(); $('#hangar').classList.remove('hidden');
    const f = $('#hangar .paint.on'); if (f) f.focus({ preventScroll: true });
  }
  function buildHangar() {
    const n = totalStars(), cur = paintNow();
    S.shipPaint(cur.hex, cur.aurora);
    $('#hangar').innerHTML = `<div class="hangar-panel"><p class="kicker">The hangar</p><h2>Paint your tug</h2><p class="dim"><b class="gold">★ ${n}</b> of ${Wd.order.length * 3} stars. Earn more by replaying puzzles for three.</p>
      <div class="paints">${PAINTS.map(p => `<button class="paint ${p === cur ? 'on' : ''}" data-p="${p.id}" style="--c:#${p.hex.toString(16).padStart(6, '0')}" ${n >= p.need ? '' : 'disabled'}><i class="${p.aurora ? 'aur' : ''}"></i><b>${esc(p.name)}</b><small>${p === cur ? 'On your tug' : n >= p.need ? 'Choose' : `★ ${p.need}`}</small></button>`).join('')}</div>
      <div class="row"><button class="btn go" id="hg-back">${G.hangFrom === 'map' ? 'Back to the map' : 'Back to the Ark'}</button></div></div>`;
    $('#hangar').querySelectorAll('[data-p]').forEach(b => b.onclick = () => { save.paint = b.dataset.p; persist(); A.play('gate', 0.4); buildHangar(); const f = $('#hangar .paint.on'); if (f) f.focus({ preventScroll: true }); });
    $('#hg-back').onclick = () => { A.play('ui'); if (G.hangFrom === 'map') toMap(G.mapLevel); else toArk(); };
  }
  function stepHangar(dt) {
    G.hangT += dt; const t = G.hangT, a = 0.9, r = 235, x = Math.cos(a) * r, z = Math.sin(a) * r, wide = innerWidth > 900, yaw = 0.35 + t * 0.22;
    S.ship({ x, z, h: 0.4, thrust: 0.35 + 0.3 * Math.sin(t * 0.8), steer: Math.sin(t * 0.5) * 0.6, vx: 0, vz: 0, trail: false, marker: 0 }, dt);
    const off = wide ? 4.2 : 0;   // the tug sits in the free space beside the panel
    S.camOrbit({ x, z, y: wide ? 0.4 : -1, dist: wide ? 14 : 19, yaw, pitch: 0.24, fov: 42, ease: 5, lx: x - Math.sin(yaw) * off, lz: z + Math.cos(yaw) * off, lookY: wide ? 0.4 : -3.5 }, dt);
  }

  /* ================= THE RETURN SHOT =================
   * After a first solve: the globe turns so the recovered piece faces you, and that exact
   * piece flies home into its slot. Any key or click skips it; reduced motion cuts to the
   * landing. Then the results card, with the field note and quiz. */
  /* Camera pitch that looks straight at a place (its latitude, kept off the poles). */
  function pitchFor(id) { const p = SG.EarthMap && SG.EarthMap.placeOf(id, PZ[id]); return p ? clamp(p.lat * Math.PI / 180, -0.75, 0.95) : 0.25; }
  function pinFor(id) {
    const reg = SG.EarthMap && SG.EarthMap.placeOf(id, PZ[id]);
    return reg ? { id, lon: reg.lon, lat: reg.lat, piece: pieceIndex(id) } : { id, piece: pieceIndex(id) };
  }
  function returnShot(id, done) {
    const i = pieceIndex(id), reduce = settings.reduce;
    if (!S.ready()) { done(); return; }
    MV.close(); S.clear(); S.ship({ visible: false }); endBriefing(); hideTip(); setWarn('');
    $('#hud').classList.add('hidden'); $('#touch').classList.add('hidden');
    S.mapPins([Object.assign(pinFor(id), { state: 'fresh' })]); S.pinFresh(id); S.earthFace(id, true); S.earthHighlight(i);
    S.earthPieceSpeed(i, reduce ? 0.45 : 1.7); SG.Home.start(X, i, reduce);
    G.ret = { id, i, t: 0, done, landed: false, flying: false, reduce, pitch: pitchFor(id) };
    G.freshHome = id;
    S.snapCamera();
    pinLabel(homeName(PZ[id]), 'Coming home…', id);
    $('#skip-ret').classList.remove('hidden');
  }
  /* On a tall, narrow screen the vertical FOV leaves the globe wider than the view;
   * back the camera off so the whole planet (and the piece landing on it) stays in frame. */
  /* Phones in portrait get the mission sheet across the bottom: fit the repair globe and its
   * loose pieces into the space above it. Null when the panel sits at the side. */
  function mapFrame() {
    const el = $('#map .map-panel'); if (!el || $('#map').classList.contains('hidden')) return null;
    const r = el.getBoundingClientRect(), vh = innerHeight, vw = innerWidth;
    if (r.top < vh * 0.25) return null;
    const top = 4, bot = r.top - 4, rPix = 0.5 * Math.min(bot - top, vw);
    // Loose pieces float out to about R + 0.66R (scene.js updateEarth); fit that, not just the core.
    return { dist: 182 * (vh / 2) / (Math.tan(46 * Math.PI / 360) * rPix), vy: vh / 2 - (top + bot) / 2 };
  }
  function fitDist(d) { const a = innerWidth / Math.max(1, innerHeight); return a < 1 ? d * Math.min(2.2, Math.pow(a, -0.85)) : d; }
  function stepReturn(dt) {
    const r = G.ret; r.t += dt;
    const k = r.reduce ? 1 : Math.min(1, r.t / 2.6), e = k * k * (3 - 2 * k);
    // Pull in as the piece flies, a little closer still as it lands, then ease back to show the whole planet.
    const a = r.landed ? r.t - r.landT : 0, near = r.reduce ? 0 : 34 * Math.sin(Math.min(1, a / 1.7) * Math.PI);
    S.camOrbit({ x: 0, z: 0, dist: fitDist(430 - 100 * e - near), yaw: r.reduce ? 0.9 : 0.9 + 0.32 * (1 - e), pitch: r.pitch + (r.reduce ? 0 : 0.12 * (1 - e)), fov: 44, ease: 5 }, dt);
    SG.Home.step(dt);
    if (!r.flying && r.t >= (r.reduce ? 0.05 : 0.45)) { r.flying = true; refreshEarth(true); A.play('whoosh'); }
    if (r.flying && !r.landed && !S.earthPieceBusy(r.i)) {
      r.landed = true; r.landT = r.t; S.earthFlash(r.i); SG.Home.land(); A.play('dock');
      if (!r.reduce) S.shake(1.2);
      pinLabel(homeName(PZ[r.id]), `Home ✓ · ${countHome()} of ${Wd.pieceCount}`, r.id);
    }
    if (r.landed && r.t - r.landT >= (r.reduce ? 0.8 : 1.7)) endReturn();
  }
  function endReturn() {
    const r = G.ret; if (!r) return;
    G.ret = null; SG.Home.stop(); $('#skip-ret').classList.add('hidden');
    if (!r.landed) { refreshEarth(false); S.earthFlash(r.i); A.play('dock'); }
    S.earthFace(null); pinLabel(null);
    r.done();
  }
  /* A small label that follows a globe pin on screen. */
  function pinLabel(title, sub, id) {
    let el = $('#pin-label');
    if (!el) { el = document.createElement('div'); el.id = 'pin-label'; el.className = 'hidden'; document.body.appendChild(el); }
    G.labelPin = title ? id : null;
    if (!title) { el.classList.add('hidden'); return; }
    el.innerHTML = `<b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`; el.classList.remove('hidden');
  }
  function placePinLabel() {
    const el = $('#pin-label'); if (!el || !G.labelPin) return;
    const w = S.pinWorld(G.labelPin); if (!w) return;
    const p = S.project(w.x, w.y, w.z);
    // Near the right edge (phones), hang the label on the pin's left so it never runs off screen.
    const flip = p.x + 18 + el.offsetWidth > innerWidth - 8; el.classList.toggle('flip', flip);
    // A pin hidden behind the level panel (phones) gets no floating label over the list.
    const panel = G.scene === 'map' && !G.ret && document.querySelector('#map:not(.hidden) .map-panel'), pr = panel && panel.getBoundingClientRect();
    const covered = pr && p.x > pr.left && p.x < pr.right && p.y > pr.top && p.y < pr.bottom;
    el.style.transform = `translate(${Math.round(flip ? p.x - el.offsetWidth - 36 : p.x)}px, ${Math.round(p.y)}px)`; el.style.opacity = p.front && p.on && !covered ? '1' : '0';
  }
  function resultLine() {
    const z = G.pz, d = z.def, s = d.stars || {};
    if (s.time) return `Time ${fmt(z.t)} (★★★ under ${s.time[0]}s)`;
    if (s.hull) return `Hull left: ${z.T.hull} of ${d.hull}`;
    if (s.strikes) return z.T.strikes ? `${z.T.strikes} wrong pick${z.T.strikes > 1 ? 's' : ''}` : 'Right first time';
    if (s.mistakes) return z.mistakes ? `${z.mistakes} wrong answer${z.mistakes > 1 ? 's' : ''}` : 'No wrong answers';
    if (s.launches) return `${z.launches} launch${z.launches > 1 ? 'es' : ''}`;
    if (s.tries) return `${z.fails + 1} throw${z.fails ? 's' : ''}`;
    if (d.type === 'fit') return z.mistakes ? `${z.mistakes} wrong placement${z.mistakes > 1 ? 's' : ''}` : 'No wrong placements';
    if (z.type === 'gap') return `${z.moves ? `${z.moves} wrong gate${z.moves > 1 ? 's' : ''}` : 'Every gate first time'} · ${z.sparks} spark${z.sparks === 1 ? '' : 's'}`;
    if (z.par === 0) return z.moves ? `${z.moves} ${z.moves === 1 ? 'hit' : z.unit} (★★★ for none)` : `No ${z.unit}`;
    if (z.par !== undefined) return `${z.moves} ${z.unit || 'moves'} · ${z.type === 'flight' || ['beacon', 'dynamo', 'lights', 'wind', 'smash'].includes(z.type) ? '★★★ in' : 'best possible'} ${z.par}`;
    return '';
  }
  /* After a puzzle: level ups, then the map, or the end of the level. */
  function afterPuzzle(id, mode) {
    const p = PZ[id], lv = Wd.levels[p.level - 1];
    endPuzzle();
    if (tour) { tourNext(id); return; }
    if (id === 'lights' && !save.bg) { hideAll(); G.scene = 'story'; refreshEarth(false); backgroundPicker(() => afterPuzzle(id, mode)); return; }
    checkLevel(() => {
      if (p.boss && !save.seen['l' + lv.id + '_end']) {
        save.seen['l' + lv.id + '_end'] = true;
        if (lv.id < Wd.levels.length) { save.unlocked = Math.max(save.unlocked, lv.id + 1); save.level = Math.max(save.level, lv.id + 1); }
        persist();
        hideAll(); G.scene = 'story'; S.clear(); refreshEarth(true);
        playCutscene(lv.end, () => levelComplete(lv.id));
      } else if (save.finished && countHome() >= Wd.pieceCount && !save.seen.whole) showEnding();
      else if (mode === 'ark' || (mode === 'next' && K.pending(save, p.level))) toArk();
      else if (mode === 'next' && nextPuzzle(p.level)) startPuzzle(nextPuzzle(p.level));
      else toMap(p.level);
    });
  }
  function levelComplete(n) {
    const lv = Wd.levels[n - 1], ids = lv.all;
    const got = ids.reduce((a, id) => a + ((save.done[id] && save.done[id].stars) || 0), 0);
    const solved = ids.filter(id => save.done[id] && !save.done[id].skipped).length;
    if (n >= Wd.levels.length) { save.finished = true; persist(); showEnding(); return; }
    const nx = Wd.levels[n];
    const m = openModal(`<p class="kicker">Level ${n} complete</p><h2>${esc(lv.title)}</h2>${levelStrip(n + 1)}
      <div class="lvsum"><div><small>Puzzles solved</small><b>${solved} of ${ids.length}</b><span>${ids.length - solved ? (ids.length - solved) + ' left to try' : 'all of them'}</span></div>
      <div><small>Stars</small><b>${got} of ${ids.length * 3}</b><span>replay for more</span></div>
      <div><small>Earth</small><b>${countHome()}/${Wd.pieceCount}</b><span>pieces home</span></div>
      <div><small>Your pilot</small><b>Level ${save.plevel}</b><span>${save.xp} XP</span></div></div>
      <div class="next-up"><small>Next · Level ${n + 1}</small><b>${esc(nx.title)}</b><p>${esc(nx.blurb)}</p></div>
      <div class="row"><button class="btn go" id="lv-next">Start Level ${n + 1}</button><button class="btn" id="lv-stay">Stay on Level ${n}</button></div>`, { noClose: true, cls: 'wide' });
    m.querySelector('#lv-next').onclick = () => { A.play('ui'); closeModal(true); startLevel(n + 1); };
    m.querySelector('#lv-stay').onclick = () => { A.play('ui'); closeModal(true); toMap(n); };
  }
  /* Earth's last piece is home and its core is turning. If any piece is still missing, say which. */
  function showEnding() {
    hideAll(); G.scene = 'ending'; S.clear(); A.setScene({ level: 4, layer: 'menu' }); S.skyMood(4); refreshEarth(true);
    A.stopRace(); A.startMusic('title'); A.play('win');
    const total = totalStars(), max = Wd.order.length * 3, missing = Wd.order.filter(id => !save.done[id]), patched = Wd.order.filter(id => save.done[id] && save.done[id].skipped), whole = !missing.length;
    if (whole) { save.seen.whole = true; persist(); }
    const names = missing.map(id => PZ[id].name), list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    const el = $('#ending');
    el.innerHTML = `<div class="end-wrap"><p class="kicker">${whole ? 'Every piece is home' : 'The core is turning'}</p><h2>${whole ? 'Welcome home, Wren' : 'Earth is alive again'}</h2>
      <p style="animation-delay:.4s"><span class="big-earth">${countHome()}/${Wd.pieceCount}</span> pieces home.</p>
      <p style="animation-delay:1.1s">The iron is moving, so the magnetic field is back. It’s catching the solar wind before it reaches the air. Those green lights over the poles are the proof.</p>
      ${whole ? '<p style="animation-delay:1.8s">The Ark is coming down next week. Pip has asked for the window seat.</p>' : `<p style="animation-delay:1.8s">${missing.length === 1 ? 'One piece is' : missing.length + ' pieces are'} still out there: <b>${esc(list)}</b>. ${missing.length === 1 ? 'Bring it back' : 'Bring them back'} to make Earth whole.</p>`}
      <div class="end-cols" style="animation-delay:2.4s"><div><h3>Your pilot</h3><p>Level ${save.plevel} · ${save.xp} XP · ${total} of ${max} stars</p>${C.statOrder.map(k => `<p>${esc(C.stats[k].name)} ${pips(save.stats[k], C.stats[k].color)}</p>`).join('')}</div>
      <div><h3>Field notes</h3><p>${Object.keys(save.notes).length} of ${Object.keys(C.notes).length} unlocked</p><p class="dim">${patched.length ? `${patched.length} ${patched.length === 1 ? 'piece is' : 'pieces are'} patched in grey. Solve ${patched.length === 1 ? 'it' : 'them'} to bring the real one${patched.length === 1 ? '' : 's'} home.` : total === max ? 'Three stars on every puzzle. There’s nothing left to teach you.' : 'Replay any puzzle for three stars.'}</p></div></div>
      <div class="row" style="animation-delay:2.8s"><button class="btn go" id="e-map">${whole ? 'Back to the map' : 'Find the missing ' + (missing.length === 1 ? 'piece' : 'pieces')}</button><button class="btn" id="e-title">Title</button></div></div>`;
    el.classList.remove('hidden');
    $('#e-map').onclick = () => { A.play('ui'); toMap(whole ? 4 : PZ[missing[0]].level); };
    $('#e-title').onclick = () => { A.play('ui'); toTitle(); };
  }

  /* ================= XP + LEVELS ================= */
  function addXP(n, why) { save.xp += n; persist(); toast(`<b>+${n} XP</b>${why ? ' · ' + esc(why) : ''}`, 'xp'); A.play('xp'); }
  function checkLevel(done) {
    if (save.plevel < C.levels.length && save.xp >= C.levels[save.plevel]) { save.plevel++; persist(); levelUpModal(() => checkLevel(done)); }
    else done();
  }
  function levelUpModal(done) {
    A.play('levelUp');
    if (C.statOrder.every(k => save.stats[k] >= 3)) { done(); return; }
    const m = openModal(`<p class="kicker">Pilot level ${save.plevel}</p><h2>Level up! Pick a skill</h2><p class="dim">Each skill opens new ways to solve puzzles.</p>
      <div class="cards">${C.statOrder.map(k => { const s = C.stats[k], r = save.stats[k], max = r >= 3; return `<button class="card" data-k="${k}" ${max ? 'disabled' : ''}><span class="ic" style="color:${s.color}">${s.icon}</span><b>${esc(s.name)} <small>${r} → ${max ? 'MAX' : r + 1}</small></b><span>${esc(max ? s.ranks[2] : s.ranks[r])}</span>${pips(r, s.color)}</button>`; }).join('')}</div>`, { noClose: true, cls: 'wide' });
    m.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
      const k = b.dataset.k; save.stats[k] = Math.min(3, save.stats[k] + 1); persist();
      A.play('choice'); closeModal(true); toast(`<b>${esc(C.stats[k].name)}</b> is now rank ${save.stats[k]}`, 'gold'); done();
    });
  }

  /* ================= DIALOGUE ================= */
  function openDialogue(id, done, opt) {
    G.dlg = { id, lines: C.dialogues[id], i: 0, done, opt: opt || {}, typing: false, shown: 0, acc: 0, flags: {}, vis: [] };
    endBriefing(); $('#dialogue').classList.remove('hidden', 'brief', 'cine'); hideTip();
    showLine();
  }
  const reqOk = req => !req || Object.keys(req).every(k => (save.stats[k] || 0) >= req[k]);
  const reqText = req => Object.keys(req).map(k => `${C.stats[k].name.toUpperCase()} ${req[k]}`).join(', ');
  function showLine() {
    const D = G.dlg, ln = D.lines[D.i];
    if (!ln) { endDialogue(false); return; }
    if (ln.set) Object.assign(D.flags, ln.set);
    const who = C.people[ln.who] || C.people.ark, el = $('#dialogue');
    showPerson(el.querySelector('.portrait'), ln.who);
    el.querySelector('.who').innerHTML = `<b style="color:${who.color}">${esc(who.name)}</b><span>${esc(who.role)}</span>`;
    D.full = ln.text; D.shown = settings.reduce ? ln.text.length : 0; D.typing = !settings.reduce; D.acc = 0;
    el.querySelector('.text').textContent = settings.reduce ? ln.text : '';
    el.querySelector('.choices').innerHTML = ''; el.querySelector('.next').classList.add('hidden'); el.querySelector('.next').textContent = 'Space / click to continue';
    speak(el.querySelector('.portrait'), ln.who, ln.text);
    if (!D.typing) renderChoices();
  }
  function stepDialogue(dt) {
    const D = G.dlg; if (!D || !D.typing) return;
    D.acc += dt * 34; const n = Math.min(D.full.length, Math.floor(D.acc));
    if (n !== D.shown) { D.shown = n; $('#dialogue .text').textContent = D.full.slice(0, n); }
    if (n >= D.full.length) { D.typing = false; renderChoices(); }
  }
  function renderChoices() {
    const D = G.dlg, ln = D.lines[D.i], box = $('#dialogue .choices');
    if (!ln.choices) { $('#dialogue .next').classList.remove('hidden'); return; }
    D.vis = ln.choices.filter(c => !c.needs || [].concat(c.needs).every(f => D.flags[f]));
    box.innerHTML = D.vis.map((c, k) => { const ok = reqOk(c.req); return `<button data-k="${k}" ${ok ? '' : 'disabled'}><kbd>${k + 1}</kbd> ${esc(c.t)}${ok ? '' : `<em>NEEDS ${esc(reqText(c.req))}</em>`}</button>`; }).join('');
    box.querySelectorAll('[data-k]').forEach(b => b.onclick = e => { e.stopPropagation(); choose(+b.dataset.k); });
    const f = box.querySelector('button:not(:disabled)'); if (f) f.focus({ preventScroll: true });
  }
  function goTo(label) { const D = G.dlg, k = D.lines.findIndex(l => l.id === label); D.i = k >= 0 ? k : D.i + 1; showLine(); }
  function choose(k) {
    const D = G.dlg; if (!D || D.typing) return;
    const c = D.vis[k]; if (!c || !reqOk(c.req)) return;
    A.play('choice');
    if (c.mistake && G.pz && G.pz.type === 'talk') { G.pz.mistakes++; A.play('blocked'); }
    if (c.xp) { const key = 'xp:' + D.id + ':' + c.t.slice(0, 24); if (!save.flags[key]) { save.flags[key] = true; addXP(c.xp, 'good call'); } }
    if (c.set) Object.assign(D.flags, c.set);
    if (c.go) goTo(c.go); else { D.i++; showLine(); }
  }
  function advanceDialogue() {
    const D = G.dlg; if (!D) return;
    if (D.typing) { D.typing = false; D.shown = D.full.length; $('#dialogue .text').textContent = D.full; renderChoices(); return; }
    const ln = D.lines[D.i];
    if (ln.choices) return;
    if (ln.win) { endDialogue(true); return; }
    if (ln.end) { endDialogue(false); return; }
    if (ln.go) goTo(ln.go); else { D.i++; showLine(); }
  }
  function endDialogue(win) { const D = G.dlg; G.dlg = null; V.stop(); V.animateMouth($('#dialogue .portrait'), false); $('#dialogue').classList.add('hidden'); if (D && D.done) D.done(win); }

  /* ================= CUTSCENES ================= */
  const earthAll = v => new Array(Wd.pieceCount).fill(v);
  const MOON = Wd.bodies.find(b => b.id === 'moon'), PALLAS = Wd.bodies.find(b => b.id === 'pallas');
  const SHOTS = {
    earth: (t, dt) => S.camOrbit({ x: 0, z: 0, dist: 330, yaw: 0.8 + t * 0.05, pitch: 0.24, fov: 45, ease: 1.4 }, dt),
    hammer: (t, dt) => {
      const k = Math.min(1, t / 7), e = k * k, from = [1700, 420, -1500], to = [80, 20, -70];
      const p = from.map((a, i) => a + (to[i] - a) * e);
      S.asteroid({ x: p[0], y: p[1], z: p[2], dx: to[0] - from[0], dy: to[1] - from[1], dz: to[2] - from[2] });
      // First alongside the Hammer as it falls, with Earth growing ahead; then the wide view.
      if (t < 3.4) S.camOrbit({ x: p[0], z: p[2], y: p[1], lookY: p[1] - 8, lx: p[0] + (to[0] - from[0]) * 0.03, lz: p[2] + (to[2] - from[2]) * 0.03, dist: 150 - t * 8, yaw: Math.atan2(from[2] - to[2], from[0] - to[0]) + 0.75 - t * 0.05, pitch: 0.12, fov: 48, snap: true }, dt);
      else S.camOrbit({ x: 0, z: 0, dist: 520, yaw: 1.9, pitch: 0.16, fov: 52, ease: 1.2, lx: 220, lz: -260, snap: t - dt < 3.4 }, dt);
    },
    ark: (t, dt) => S.camOrbit({ x: Wd.ark.x, z: Wd.ark.z, y: 22, dist: 250 - t * 4, yaw: 0.5 + t * 0.06, pitch: 0.16, fov: 48, ease: 1.4, lookY: 22 }, dt),
    impact: (t, dt) => SG.Impact.shot(dt),
    broken: (t, dt) => SG.Impact.shot(dt),
    loom: (t, dt) => S.camOrbit({ x: 0, z: 0, dist: 240, yaw: 1.4 + t * 0.06, pitch: 0.36, fov: 48, ease: 1.2 }, dt),
    tug: (t, dt) => {
      const a = 0.9 + t * 0.16, r = 250, x = Math.cos(a) * r, z = Math.sin(a) * r;
      S.ship({ x, z, h: a + Math.PI / 2, thrust: 0.7, vx: -Math.sin(a) * 40, vz: Math.cos(a) * 40 }, dt);
      S.camOrbit({ x, z, dist: 46, yaw: a + 0.45, pitch: 0.2, fov: 50, ease: 3 }, dt);
    },
    lv1: (t, dt) => S.camOrbit({ x: 0, z: 0, dist: 380, yaw: 0.3 + t * 0.05, pitch: 0.3, fov: 46, ease: 1.2 }, dt),
    lv2: (t, dt) => S.camOrbit({ x: MOON.x, z: MOON.z, dist: 160, yaw: 0.02 + t * 0.05, pitch: 0.22, fov: 48, ease: 1.2 }, dt),
    lv4: (t, dt) => S.camOrbit({ x: 0, z: 0, dist: 300 - Math.min(t, 8) * 7, yaw: 2.4 + t * 0.05, pitch: 0.1, fov: 48, ease: 1.2 }, dt),
    alive: (t, dt) => S.camOrbit({ x: 0, z: 0, dist: 330 + Math.min(t, 7) * 9, yaw: 0.9 + t * 0.06, pitch: 0.62 - Math.min(t, 7) * 0.03, fov: 50, ease: 1.2 }, dt),
    lv3: (t, dt) => S.camOrbit({ x: PALLAS.x + 60, z: PALLAS.z - 60, dist: 240, yaw: 0.2 + t * 0.04, pitch: 0.2, fov: 50, ease: 1.2 }, dt),
  };
  /* A puzzle's film: { lines, shots, start(X), stop(X) } in films.js. lines may be a function of the save. */
  function playFilm(id, done) {
    const film = SG.Films && SG.Films[id]; if (!film) { done && done(); return; }
    endPuzzle(); hideAll(); S.clear(); S.snapCamera(); save.seen['film_' + id] = true; persist();
    if (film.start) film.start(X);
    playCutscene(id, done, film);
  }
  function playCutscene(id, done, film) {
    if (G.cut && G.cut.film && G.cut.film.stop) { G.cut.film.stop(X); G.cut = null; }
    if (!film && SG.Films && SG.Films[id]) { film = SG.Films[id]; endPuzzle(); S.clear(); S.snapCamera(); film.start(X); }   // the story scenes are staged in story.js
    const src = film ? film.lines : C.cutscenes[id], lines = typeof src === 'function' ? src(save) : src; if (!lines || !lines.length) { done && done(); return; }
    endBriefing(); hideTip(); G.scene = 'story';
    G.cut = { id, lines, i: -1, t: 0, T: 0, done, wait: 0, film };
    if (id === 'intro' || id === 'trailer') { S.earthPieces(earthAll(1), false); S.earthCity(1, true); }
    $('#letterbox').classList.remove('hidden'); $('#cine-skip').textContent = id === 'intro' || id === 'trailer' ? 'Esc: skip' : 'Click or Space: next line · Esc: skip';
    const el = $('#dialogue'); el.classList.add('cine'); el.classList.remove('brief', 'hidden');
    const lvl = film && PZ[id] ? PZ[id].level : +(/^l(\d)/.exec(id) || [0, 1])[1]; A.setScene({ level: lvl, layer: 'film' }); S.skyMood(lvl); S.shipPaint(paintNow().hex, paintNow().aurora);
    A.stopRace(); A.engine(false); A.startMusic('calm');
    nextCutLine();
  }
  function nextCutLine() {
    const c = G.cut; if (!c) return;
    c.i++; c.t = 0; c.wait = 0;
    if (c.i >= c.lines.length) { endCutscene(); return; }
    const ln = c.lines[c.i], who = C.people[ln.who] || C.people.ark, el = $('#dialogue');
    if (ln.shot === 'impact') SG.Impact.start(X, () => { S.earthPieces(earthAll(0), true, 3.2); S.earthCity(0); });
    else if (ln.shot === 'broken') SG.Impact.settle();
    else SG.Impact.stop();
    S.asteroid(null);
    if (ln.shot !== 'tug') S.ship({ visible: false });
    if (c.i === 0 || (c.lines[c.i - 1].shot !== ln.shot && ln.shot !== 'broken')) S.snapCamera();
    // A line with no text is a silent shot: it lasts `hold` seconds.
    el.classList.toggle('hidden', !ln.text); el.classList.toggle('sub', !!ln.sub); c.said = false;
    if (!ln.text) { V.stop(); c.wait = ln.hold || 2; return; }
    if (!ln.sub) showPerson(el.querySelector('.portrait'), ln.who);
    el.querySelector('.who').innerHTML = `<b style="color:${who.color}">${esc(who.name)}</b><span>${esc(who.role)}</span>`;
    el.querySelector('.text').textContent = ln.text;
    el.querySelector('.choices').innerHTML = '';
    el.querySelector('.next').classList.remove('hidden'); el.querySelector('.next').textContent = c.i < c.lines.length - 1 ? 'Click or Space' : 'Click or Space to continue';
    speak(el.querySelector('.portrait'), ln.who, ln.text, () => { if (G.cut !== c || c.lines[c.i] !== ln) return; if (ln.cut) c.said = true; else c.wait = Math.max(0.9, readTime(ln.text) - c.t); });
  }
  /* Seconds a line stays up at least. If a computer's speech fails, lines end at once: people still need to read them. */
  const readTime = text => 1.4 + text.split(/\s+/).length * 0.3;
  function stepCutscene(dt) {
    const c = G.cut, ln = c.lines[c.i]; if (!ln) return;
    c.t += dt; c.T += dt;
    // Shots get (seconds in this line, dt, X, c). c.T is the seconds since the film began.
    ((c.film && c.film.shots && c.film.shots[ln.shot]) || SHOTS[ln.shot] || SHOTS.earth)(c.t, dt, X, c);
    if (c.wait > 0) { c.wait -= dt; if (c.wait <= 0) nextCutLine(); }
    else if (ln.cut && c.t >= ln.cut && (c.said || c.t > ln.cut + 2.5)) nextCutLine();   // cut to the beat, but never over someone's words
  }
  function endCutscene() {
    const c = G.cut; G.cut = null; V.stop(); SG.Impact.stop();
    if (c && c.film) { if (c.film.stop) c.film.stop(X); S.clear(); S.snapCamera(); }
    $('#letterbox').classList.add('hidden'); const el = $('#dialogue'); el.classList.add('hidden'); el.classList.remove('cine', 'sub');
    S.asteroid(null); S.ship({ visible: false }); refreshEarth(false);
    if (c && c.done) c.done();
  }

  /* ================= PUZZLE BRIEFINGS ================= */
  function briefing(who, text) {
    const el = $('#dialogue'), p = C.people[who] || C.people.ark;
    el.classList.add('brief'); el.classList.remove('cine', 'hidden');
    showPerson(el.querySelector('.portrait'), who);
    el.querySelector('.who').innerHTML = `<b style="color:${p.color}">${esc(p.name)}</b><span>${esc(p.role)}</span>`;
    el.querySelector('.text').textContent = text; el.querySelector('.choices').innerHTML = '';
    const nx = el.querySelector('.next'); nx.classList.remove('hidden');
    nx.textContent = G.pz && G.pz.waiting ? startText(G.pz.def) : 'Click to close';
    G.brief = { t: 0, read: readTime(text) };
    speak(el.querySelector('.portrait'), who, text, () => { if (G.brief) G.brief.ended = true; });
  }
  function endBriefing(keepVoice) {
    if (!G.brief) return;
    G.brief = null; if (!keepVoice) V.stop();
    const el = $('#dialogue'); if (el.classList.contains('brief')) { el.classList.add('hidden'); el.classList.remove('brief'); }
    briefingClosed();
  }
  /* A tip that waited for the briefing to get out of the way. */
  function briefingClosed() { const k = G.tipAfterBrief; G.tipAfterBrief = null; if (k && G.pz && !G.pz.done) tip(k); }
  /* What starts a flying puzzle, by name. */
  function startText(def) {
    if (def.sling) return isTouch() ? 'Tap E to start the arm' : 'Press E to start the arm';
    return isTouch() ? 'Tap THRUST to start' : 'Press ↑ to start · ← → turn · ↓ brake';
  }
  function stepBriefing(dt) {
    const b = G.brief; if (!b) return;
    b.t += dt;
    // Tuck the briefing away a moment after it finishes. A flying puzzle's clock still waits for your first key.
    if (b.ended) { b.after = (b.after || 0) + dt; if (b.after > 1.6 && b.t > b.read) { const el = $('#dialogue'); el.classList.add('hidden'); el.classList.remove('brief'); G.brief = null; briefingClosed(); } }
  }

  /* ================= FIELD NOTES + QUIZZES ================= */
  function quizHtml(id) {
    const q = C.notes[id] && C.notes[id].q; if (!q) return '';
    return `<div class="quiz" data-q="${id}"><small>Quick check${save.quiz[id] ? '' : ' · +' + C.xp.quiz + ' XP'}</small><p>${esc(q.ask)}</p><div class="qopts">${q.opts.map((o, k) => `<button class="btn" data-a="${k}">${esc(o)}</button>`).join('')}</div><p class="qwhy hidden"></p></div>`;
  }
  function bindQuiz(root) {
    root.querySelectorAll('.quiz').forEach(box => {
      const id = box.dataset.q, q = C.notes[id].q;
      box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
        const right = +b.dataset.a === q.a;
        box.querySelectorAll('[data-a]').forEach(x => { x.disabled = true; x.classList.toggle('right', +x.dataset.a === q.a); });
        if (!right) b.classList.add('wrong');
        const why = box.querySelector('.qwhy'); why.textContent = (right ? 'Correct! ' : 'Not quite. ') + q.why; why.classList.remove('hidden');
        if (right && !save.quiz[id]) { save.quiz[id] = true; addXP(C.xp.quiz, 'science check'); } else A.play(right ? 'medal' : 'ui');
        const go = root.querySelector('.btn.go'); if (go) go.focus({ preventScroll: true });   // Enter carries on from here
      });
    });
  }
  function notesModal(after) {
    const ids = Object.keys(C.notes);
    const m = openModal(`<h2>Field notes</h2><p class="dim">The real science behind each puzzle. Solve puzzles to unlock them; each has a quick check.</p>
      ${ids.map(id => { const n = C.notes[id]; return save.notes[id] ? `<div class="note"><b>${esc(n.title)}</b><p>${esc(n.text)}</p>${quizHtml(id)}</div>` : '<div class="note locked"><b>Locked note</b><p>Solve more puzzles to unlock it.</p></div>'; }).join('')}`, { cls: 'wide', onClose: after });
    bindQuiz(m);
  }

  /* ================= BOARDS: shared ================= */
  function boardOpen(def, w, h, extraW) {
    const b = S.boardSet(def.at.x + (extraW || 0) * S.CELL / 2, def.at.z, w + (extraW || 0), h);
    G.pz.bw = w; G.pz.bh = h; G.pz.ew = extraW || 0; G.pz.cur = { x: 0, y: 0 };
    $('#board-bar').classList.remove('hidden'); $('#b-undo').classList.remove('hidden');
    A.stopMusic(); A.startMusic('calm');
    return b;
  }
  /* Cell (x, y) of the puzzle grid (the board may be wider for the jigsaw tray). */
  const cpos = (x, y) => S.cellPos(x, y);
  function stepBoard(dt) {
    const z = G.pz; readPadBoard();
    S.camBoard(z.def.at.x + z.ew * S.CELL / 2, z.def.at.z, z.bw + z.ew, z.bh, dt, settings.reduce, boardInsets().left || 0);
  }
  /* Both words always show, so nobody has to discover that the other one exists. */
  const modeText = pull => `<span class="seg${pull ? '' : ' on'}">PUSH</span><span class="seg${pull ? ' on' : ''}">PULL</span>${isTouch() ? '' : ' (E)'}`;
  function setStats(html) { $('#obj-stats').innerHTML = html; }

  /* ================= INPUT ================= */
  const KEY = { thrust: ['KeyW', 'ArrowUp'], retro: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'] };
  const DIRKEY = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
  function readInput() {
    const k = G.keys, any = l => l.some(c => k[c]);
    let thrust = any(KEY.thrust) ? 1 : 0, retro = any(KEY.retro) ? 1 : 0, steer = (any(KEY.right) ? 1 : 0) - (any(KEY.left) ? 1 : 0);
    thrust = Math.max(thrust, G.touch.thrust); retro = Math.max(retro, G.touch.retro); steer += G.touch.right - G.touch.left;
    const gp = pad();
    if (gp) {
      const ax = gp.axes[0] || 0; if (Math.abs(ax) > 0.15) steer = ax;
      const b = i => gp.buttons[i] ? gp.buttons[i].value || (gp.buttons[i].pressed ? 1 : 0) : 0;
      thrust = Math.max(thrust, b(7), (gp.axes[1] || 0) < -0.5 ? 1 : 0); retro = Math.max(retro, b(6), (gp.axes[1] || 0) > 0.6 ? 1 : 0);
      if (padEdge(gp, 0) || padEdge(gp, 2)) G.act = true;
      if (padEdge(gp, 9)) togglePause();
      G.lastPad = gp.buttons.map(x => x.pressed);
    }
    G.input.thrust = thrust; G.input.retro = retro; G.input.steer = clamp(steer, -1, 1);
  }
  function pad() { try { const l = navigator.getGamepads ? navigator.getGamepads() || [] : []; return [...l].find(p => p && p.connected) || null; } catch (e) { return null; } }
  const padEdge = (gp, i) => gp.buttons[i] && gp.buttons[i].pressed && !G.lastPad[i];
  function readPadBoard() {
    const gp = pad(); if (!gp) return;
    [12, 15, 13, 14].forEach((bi, d) => { if (padEdge(gp, bi)) boardDir(d); });
    if (padEdge(gp, 0)) boardAction(); if (padEdge(gp, 1)) boardUndo(); if (padEdge(gp, 9)) togglePause();
    G.lastPad = gp.buttons.map(x => x.pressed);
  }
  /* ---------- Mode hooks ----------
   * X.on[type] = { key(code, e), dir(d), action(), undo(), reset(), pointer(e), move(e) }: all optional.
   * Return true when handled, and the built-in behaviour below is skipped. */
  const hook = (name, ...a) => { const h = G.pz && X.on[G.pz.type]; return !!(h && h[name] && h[name](...a)); };
  function boardDir(d) {
    const z = G.pz; if (!z || G.paused || modalOpen() || G.dlg) return;
    if (hook('dir', d)) return;
    if (z.type === 'mend') mendMove(d);
    else if (z.type === 'slide') slideMove(d);
    else if (z.type === 'relay' || z.type === 'mirror' || z.type === 'fit') {
      const maxX = z.type === 'fit' ? z.P.w : z.bw, maxY = z.type === 'fit' ? z.P.h : z.bh;
      z.cur.x = clamp(z.cur.x + B.DX[d], 0, maxX - 1); z.cur.y = clamp(z.cur.y + B.DY[d], 0, maxY - 1);
      if (z.type === 'fit') fitHover(z.cur.x, z.cur.y); else S.boardCursor(z.cur.x, z.cur.y);
    } else if (z.type === 'beacon') { z.cur = (z.cur + (d === 1 || d === 2 ? 1 : z.def.pads.length - 1)) % z.def.pads.length; toast(`Pad ${z.cur + 1} selected (Space to toggle)`); }
  }
  function boardAction() {
    const z = G.pz; if (!z || G.paused || modalOpen() || G.dlg) return;
    if (hook('action')) return;
    if (demoOn()) { demoNext(); return; }
    if (z.type === 'mend') mendMode(z.mode === 'pull' ? 'push' : 'pull');
    else if (z.type === 'slide') { if (z.canPull) { z.pull = !z.pull; A.play('ui'); slideDraw(false); } }
    else if (z.type === 'relay') relayClick(z.cur.x, z.cur.y);
    else if (z.type === 'mirror') mirrorClick(z.cur.x, z.cur.y);
    else if (z.type === 'fit') { if (z.held === null) { const occ = B.fitOccupancy(z.P, z.fs, -1), k = occ[z.cur.y * z.P.w + z.cur.x]; if (k >= 0) fitPick(k); } else { fitHover(z.cur.x, z.cur.y); fitPlace(); } }
    else if (z.type === 'beacon') toggleBeacon(z.cur);
  }
  function boardUndo() {
    const z = G.pz; if (!z || z.done) return;
    if (hook('undo')) return;
    if (z.type === 'mend') mendUndo();
    else if (z.type === 'slide') slideUndo();
    else if (z.type === 'relay' && z.hist.length) { z.rot = z.hist.pop(); A.play('ui'); relayDraw(false); }
    else if (z.type === 'mirror' && z.hist.length) { z.ms = z.hist.pop(); A.play('ui'); mirrorDraw(false); }
    else if (z.type === 'fit' && z.hist.length) { z.fs.placed = JSON.parse(z.hist.pop()); z.held = null; A.play('ui'); fitDraw(false); }
  }
  /* ---------- menus by keyboard and gamepad ---------- */
  const shown = el => el && !el.classList.contains('hidden');
  /* The buttons in charge right now: the open dialog, a conversation's answers, or the screen. */
  function menuRoot() {
    if (modalOpen()) return $('#modal-layer .modal');
    if (G.dlg) return G.dlg.typing || !$('#dialogue .choices button') ? null : $('#dialogue .choices');
    if (G.cut || G.ret || (G.pz && !G.paused)) return null;
    return ['#ending', '#hangar', '#ark', '#map', '#title-screen'].map(q => $(q)).find(shown) || null;
  }
  const menuItems = root => [...root.querySelectorAll('button:not(:disabled), input, select')].filter(b => b.offsetParent !== null);
  function menuMove(d) {
    const root = menuRoot(); if (!root) return;
    const items = menuItems(root), cur = document.activeElement;
    if (!items.includes(cur)) { const f = items.find(b => b.classList.contains('go') || b.classList.contains('primary')) || items[0]; if (f) f.focus(); return; }
    const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2; let best = null, bs = Infinity;
    for (const b of items) {
      if (b === cur) continue;
      const r = b.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      const along = dx * B.DX[d] + dy * B.DY[d], off = Math.abs(dx * B.DY[d]) + Math.abs(dy * B.DX[d]);
      if (along > 4 && along + off * 2 < bs) { bs = along + off * 2; best = b; }
    }
    if (best) { best.focus(); A.play('hover'); } else root.scrollTop += B.DY[d] * 80;
  }
  /* Gamepad outside of play: d-pad or stick moves, A picks, B or Start goes back. */
  function padMenu() {
    const gp = pad(); if (!gp) return;
    if (G.pz && !G.paused && !modalOpen() && !G.dlg && !G.ret) { G.padDir = -1; return; }   // the puzzle reads it
    const edge = i => padEdge(gp, i), any = gp.buttons.some((_, i) => edge(i));
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0, sd = Math.abs(ax) > 0.6 ? (ax > 0 ? 1 : 3) : Math.abs(ay) > 0.6 ? (ay > 0 ? 2 : 0) : -1;
    let dir = sd !== G.padDir ? sd : -1; G.padDir = sd;
    [12, 15, 13, 14].forEach((b, d) => { if (edge(b)) dir = d; });
    const ok = edge(0), back = edge(1) || edge(9);
    G.lastPad = gp.buttons.map(x => x.pressed);
    if (G.scene === 'title' && shown($('#press-start'))) { if (any) begin(); return; }
    if (G.ret) { if (any) endReturn(); return; }
    if (G.cut && !modalOpen()) { if (ok) { V.stop(); nextCutLine(); } else if (back) endCutscene(); return; }
    if (dir >= 0) menuMove(dir);
    const root = menuRoot(), cur = document.activeElement;
    if (ok) { if (G.dlg && !root) advanceDialogue(); else if (root && menuItems(root).includes(cur)) cur.click(); else if (root) menuMove(2); }
    else if (back && modalOpen() && $('#modal-layer [data-close]')) closeModal();
    else if (back && arkView.on && G.scene === 'ark') arkLook(false);
  }
  window.addEventListener('keydown', e => {
    if (G.scene === 'title' && !$('#press-start').classList.contains('hidden')) { begin(); e.preventDefault(); return; }
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const code = e.code;
    if (G.ret) { if (!e.repeat) endReturn(); e.preventDefault(); return; }
    if (G.pz && G.pz.type === 'mend' && MV.inHomecoming()) { if (!e.repeat) MV.skipHome(); e.preventDefault(); return; }
    if (G.cut && !modalOpen()) {
      if (code === 'Escape') { endCutscene(); e.preventDefault(); return; }
      if (code === 'Space' || code === 'Enter' || code === 'KeyE') { V.stop(); nextCutLine(); e.preventDefault(); }
      return;
    }
    if (G.dlg && !modalOpen()) {
      if (code === 'Space' || code === 'Enter' || code === 'KeyE') { const ln = G.dlg.lines[G.dlg.i]; if (!(ln && ln.choices && !G.dlg.typing)) { advanceDialogue(); e.preventDefault(); return; } }
      if (/^Digit[1-6]$/.test(code)) { const ln = G.dlg.lines[G.dlg.i]; if (ln && ln.choices && !G.dlg.typing) choose(+code.slice(5) - 1); return; }
    }
    if (arkView.on && G.scene === 'ark' && !modalOpen() && !G.dlg) {
      if (code === 'Escape') { arkLook(false); e.preventDefault(); return; }
      const k = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[code];
      if (k) { arkView.yaw += k[0]; arkView.pitch = clamp(arkView.pitch + k[1], -0.9, 1.2); e.preventDefault(); return; }
    }
    if (code === 'Escape') {
      if (modalOpen()) { const x = $('#modal-layer [data-close]'); if (x) { closeModal(); e.preventDefault(); } return; }
      if (G.pz) { togglePause(); e.preventDefault(); }
      return;
    }
    if (code.indexOf('Arrow') === 0 && menuRoot()) { menuMove(DIRKEY[code]); e.preventDefault(); return; }
    if (code === 'KeyM') { settings.muted = !settings.muted; saveSettings(); applySettings(); toast(settings.muted ? 'Sound off' : 'Sound on'); return; }
    if (modalOpen() || G.dlg) return;
    const z = G.pz;
    if (z && !G.paused && !G.keys[code]) {
      if (hook('key', code, e)) { e.preventDefault(); return; }
      if (code === 'KeyP') { togglePause(); return; }
      if (code === 'KeyH') { showHint(); return; }
      if (code === 'KeyR') { if (z.type === 'flight' || z.type === 'scan' || z.type === 'beacon') restartPuzzle(); else boardReset(); return; }
      if (z.type === 'flight' || z.type === 'scan') {
        if (code === 'KeyE' || code === 'Space' || code === 'Enter') G.act = true;
        if (code === 'Tab') G.far = !G.far;
      } else if (z.type !== 'talk') {
        if (z.type === 'mend' && e.shiftKey && code in DIRKEY) { mendMove(DIRKEY[code], 'brake'); e.preventDefault(); }
        else if (code in DIRKEY && !(z.type === 'fit' && (code === 'KeyE'))) { boardDir(DIRKEY[code]); e.preventDefault(); }
        if (z.type === 'mend' && code === 'KeyB') mendMode(z.mode === 'brake' ? 'push' : 'brake');
        if (z.type === 'mend' && code === 'KeyC') mendBrace();
        if (code === 'Space' || code === 'Enter') { if (z.type === 'beacon' && code === 'Enter') launchBeacon(); else boardAction(); }
        if (code === 'KeyE' && (z.type === 'slide' || z.type === 'mend')) boardAction();
        if (code === 'KeyZ' || code === 'Backspace') boardUndo();
        if ((code === 'KeyQ' || code === 'KeyE') && z.type === 'fit') fitRotate();
        if (z.type === 'fit' && /^Digit[1-4]$/.test(code)) { const k = +code.slice(5) - 1; if (k < z.P.pieces.length) fitPick(k); }
        if (z.type === 'beacon' && /^Digit[1-6]$/.test(code)) toggleBeacon(+code.slice(5) - 1);
        if (z.type === 'beacon' && code === 'KeyL') launchBeacon();
      }
    }
    G.keys[code] = true;
    // Only while playing: on menus Tab, Space and the arrows belong to the buttons.
    if (z && !G.paused && (code === 'Tab' || code === 'Space' || code.indexOf('Arrow') === 0)) e.preventDefault();
  });
  window.addEventListener('keyup', e => { G.keys[e.code] = false; });
  window.addEventListener('blur', () => { G.keys = {}; });
  function boardReset() {
    const z = G.pz; if (!z || z.done) return;
    if (hook('reset')) return;
    if (z.type === 'mend') { mendReset(); return; }
    if (z.type === 'slide') { z.st = B.slideStart(z.P); z.vis = z.P.chunks.map((c, i) => ({ id: 'k' + i, cell: c, locked: false })); z.hist = []; z.moves = 0; z.anim = []; slideDraw(false); slideCheck(false); }
    else if (z.type === 'relay') { z.rot = B.relayStart(z.P); z.hist = []; z.moves = 0; relayDraw(false); }
    else if (z.type === 'mirror') { z.ms = B.mirrorStart(z.P); z.hist = []; z.moves = 0; mirrorDraw(false); }
    else if (z.type === 'fit') { z.fs = B.fitStart(z.P); z.held = null; z.hist = []; fitDraw(false); }
    else if (z.type === 'beacon') { z.on = z.on.map(() => false); beaconPreview(); }
    A.play('ui');
  }
  // Mouse and touch on the 3D view.
  for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, e => { if (G.pz) hook('release', e); });
  const canvasEl = $('#scene');
  function boardCellFromEvent(e) { const p = S.pick(e.clientX, e.clientY); return p ? S.cellAt(p.x, p.z) : null; }
  canvasEl.addEventListener('pointerdown', e => {
    if (G.ret) { endReturn(); return; }
    const z = G.pz; if (!z || G.paused || modalOpen() || G.dlg) return;
    if (z.type === 'mend' && MV.inHomecoming()) { MV.skipHome(); return; }
    if (hook('pointer', e)) return;
    if (z.type === 'beacon') { const p = S.pick(e.clientX, e.clientY); if (!p) return; let best = -1, bd = 30; z.def.pads.forEach((q, i) => { const d = hyp(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = i; } }); if (best >= 0) toggleBeacon(best); return; }
    const c = boardCellFromEvent(e); if (!c) return;
    if (e.button === 2 && z.type === 'fit') { fitRotate(); return; }
    if (z.type === 'relay') relayClick(c.x, c.y);
    else if (z.type === 'mirror') mirrorClick(c.x, c.y);
    else if (z.type === 'fit') fitClick(c.x, c.y);
    else if (z.type === 'mend') {
      const t = MV.tugCell(); if (!t) return;
      if (MV.inArrival()) { MV.skip(); return; }
      const dx = c.x - t[0], dy = c.y - t[1];
      if (dx === 0 && dy) mendMove(dy < 0 ? 0 : 2); else if (dy === 0 && dx) mendMove(dx > 0 ? 1 : 3);
    }
    else if (z.type === 'slide') {
      // Click a cell in line with your tug to slide that way.
      const sx = z.st.ship % z.P.w, sy = Math.floor(z.st.ship / z.P.w), dx = c.x - sx, dy = c.y - sy;
      if (dx === 0 && dy) slideMove(dy < 0 ? 0 : 2); else if (dy === 0 && dx) slideMove(dx > 0 ? 1 : 3);
    }
  });
  canvasEl.addEventListener('pointermove', e => {
    const z = G.pz; if (!z || hook('move', e)) return;
    if (z.type === 'mend') {
      // Point in line with the tug to preview that move (a click makes it).
      const t = MV.tugCell(), c = t && boardCellFromEvent(e); let d = -1;
      if (c) { const dx = c.x - t[0], dy = c.y - t[1]; if (dx === 0 && dy) d = dy < 0 ? 0 : 2; else if (dy === 0 && dx) d = dx > 0 ? 1 : 3; }
      MV.aim(d); return;
    }
    if (z.type !== 'fit' || z.held === null) return; const c = boardCellFromEvent(e); if (c) fitHover(c.x, c.y);
  });
  canvasEl.addEventListener('pointerleave', () => { const z = G.pz; if (z && z.type === 'mend') MV.aim(-1); });
  canvasEl.addEventListener('pointerdown', e => { if (!arkView.on || G.scene !== 'ark') return; arkView.drag = { x: e.clientX, y: e.clientY }; try { canvasEl.setPointerCapture(e.pointerId); } catch (_) {} document.body.classList.add('dragging'); });
  canvasEl.addEventListener('pointermove', e => {
    const d = arkView.drag; if (!d || !arkView.on) return;
    arkView.yaw += (e.clientX - d.x) * 0.006; arkView.pitch = clamp(arkView.pitch + (e.clientY - d.y) * 0.005, -0.9, 1.2);
    d.x = e.clientX; d.y = e.clientY;
  });
  const arkDragEnd = () => { arkView.drag = null; document.body.classList.remove('dragging'); };
  canvasEl.addEventListener('pointerup', arkDragEnd); canvasEl.addEventListener('pointercancel', arkDragEnd);
  canvasEl.addEventListener('wheel', e => { if (!arkView.on || G.scene !== 'ark') return; e.preventDefault(); arkView.dist = clamp(arkView.dist * Math.exp(e.deltaY * 0.0012), 110, 420); }, { passive: false });
  canvasEl.addEventListener('contextmenu', e => { if (G.pz && G.pz.type === 'fit') e.preventDefault(); });
  canvasEl.addEventListener('wheel', e => { if (G.pz && G.pz.type === 'fit' && G.pz.held !== null) { e.preventDefault(); fitRotate(); } }, { passive: false });
  document.querySelectorAll('#touch [data-t]').forEach(el => {
    const k = el.dataset.t;
    const on = e => { e.preventDefault(); el.classList.add('on'); if (k === 'action') G.act = true; else G.touch[k] = 1; };
    const off = e => { e.preventDefault(); el.classList.remove('on'); if (G.touch[k] !== undefined) G.touch[k] = 0; };
    el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
  });
  document.querySelectorAll('#touch [data-d]').forEach(el => el.addEventListener('pointerdown', e => { e.preventDefault(); boardDir(+el.dataset.d); }));
  $('#b-undo').onclick = () => boardUndo();
  $('#b-reset').onclick = () => boardReset();
  $('#b-hint').onclick = () => showHint();
  $('#b-pull').onclick = () => boardAction();
  $('#b-rot').onclick = () => { const z = G.pz; if (z && z.type === 'mend') mendMode(z.mode === 'brake' ? 'push' : 'brake'); else fitRotate(); };
  $('#b-launch').onclick = () => launchBeacon();
  $('#b-brace').onclick = () => mendBrace();

  /* ================= PAUSE + MENUS ================= */
  function togglePause(force) {
    if (G.dlg && (!G.pz || G.pz.type !== 'talk')) return;
    if (G.paused && !force) { G.paused = false; closeModal(true); A.resume(); return; }
    if (G.paused || modalOpen() || !G.pz) return;
    G.paused = true; A.engine(false); A.pause();
    const z = G.pz;
    const m = openModal(`<h2>Paused</h2><p class="dim">${esc(z.def.name)}</p><div class="menu-col">
      <button class="btn go" id="p-res">Resume</button>
      <button class="btn" id="p-hint">Show a hint</button>
      <button class="btn" id="p-restart">Restart puzzle</button>
      ${canSkip() ? '<button class="btn" id="p-skip">Skip this puzzle</button>' : ''}
      ${SG.Films && SG.Films[z.id] ? '<button class="btn" id="p-film">Watch the film again</button>' : ''}
      <button class="btn" id="p-how">How to play</button>
      <button class="btn" id="p-opt">Options</button>
      <button class="btn" id="p-map">${tour ? 'Back to the title' : 'Back to the map'}</button></div>
      ${canSkip() ? '' : '<p class="dim small">Stuck? After a couple of tries (or all the hints) you can skip a puzzle.</p>'}`, { onClose: () => { G.paused = false; A.resume(); if (G.pz && (G.pz.type === 'flight' || G.pz.type === 'scan')) A.engine(true); } });
    m.querySelector('#p-res').onclick = () => closeModal();
    m.querySelector('#p-hint').onclick = () => { closeModal(); showHint(); };
    m.querySelector('#p-restart').onclick = () => { closeModal(true); G.paused = false; A.resume(); restartPuzzle(); };
    const sk = m.querySelector('#p-skip'); if (sk) sk.onclick = () => skipPuzzle();
    const fm = m.querySelector('#p-film'); if (fm) fm.onclick = () => { const id = z.id; closeModal(true); G.paused = false; A.resume(); if (G.dlg) endDialogueSilently(); playFilm(id, () => startPuzzle(id, true)); };
    m.querySelector('#p-how').onclick = () => { closeModal(true); howToModal(() => { G.paused = false; togglePause(); }); };
    m.querySelector('#p-opt').onclick = () => { closeModal(true); optionsModal(() => { G.paused = false; togglePause(); }); };
    m.querySelector('#p-map').onclick = () => { closeModal(true); G.paused = false; A.resume(); if (G.dlg) endDialogueSilently(); toMap(PZ[z.id].level); };
  }
  function endDialogueSilently() { G.dlg = null; $('#dialogue').classList.add('hidden'); }
  function howToModal(after) {
    openModal(`<h2>How to play</h2>
      <p>Earth broke into 32 pieces. Every piece you bring home is a puzzle. Solve puzzles to earn stars and XP, level up your pilot, and pick skills that open new ways through.</p>
      <div class="how">
        <div><h3>Into the Crack and Break It Out</h3><p>Steer with the mouse, your finger or the arrow keys, and fly through the gate that matches the gold shape. To throw a rock, point where you want it to go and click. Or aim with <kbd>↑</kbd> <kbd>↓</kbd> and throw with <kbd>Space</kbd>.</p></div>
        <div><h3>City Lights and The Long Wind</h3><p>Drag from city to city to draw one line through every cable. Click a storm to flip its spin. Or use <kbd>←</kbd> <kbd>→</kbd> to choose and <kbd>Space</kbd> to do it.</p></div>
        <div><h3>Mending puzzles</h3><p>Arrow keys or WASD (or click a cell in line with your tug): you drift until something stops you. Hit a piece and it drifts on. Pieces weld when their coastlines line up. <kbd>E</kbd> switches the tractor between PUSH (cyan) and PULL (amber). Point at a direction to preview the move. <kbd>Z</kbd> undo · <kbd>R</kbd> reset · <kbd>H</kbd> hint from where you are.</p>${G.pz ? '' : '<button class="btn" id="how-train">Replay flight school</button>'}</div>
        <div><h3>Flying puzzles</h3><p><kbd>W</kbd>/<kbd>↑</kbd> thrust · <kbd>A</kbd><kbd>D</kbd>/<kbd>←</kbd><kbd>→</kbd> turn · <kbd>S</kbd>/<kbd>↓</kbd> retro thrusters · <kbd>E</kbd> clamp, let go or scan · <kbd>Tab</kbd> zoom out. No brakes in space: to stop, push the other way. The dotted line shows where you’ll drift.</p>${G.pz ? '' : '<button class="btn" id="how-fly">Replay flying lesson</button>'}</div>
        <div><h3>Sliding puzzles</h3><p>Arrow keys or WASD (or click a cell in line): your tug slides until something stops it, and a chunk you hit slides on. Get every chunk into a glowing clamp. <kbd>E</kbd> switches between PUSH and PULL. <kbd>Z</kbd> undo · <kbd>R</kbd> reset.</p></div>
        <div><h3>Signal and light puzzles</h3><p>Click a link to turn it, or a mirror to flip it (keyboard: arrows and <kbd>Space</kbd>). Fewer moves earn more stars.</p></div>
        <div><h3>Jigsaw</h3><p>Click a piece, turn it with <kbd>Q</kbd>/<kbd>E</kbd> or right-click, and click the map to place it. Land must sit on land and ocean on ocean.</p></div>
        <div><h3>Gravity puzzles</h3><p>Click pads to place gravity beacons, check the preview line, then Launch.</p></div>
        <div><h3>The core</h3><p>Turn rings of iron so current can flow from the middle to the lamps. Drag a ring, or pick one with <kbd>↑</kbd> <kbd>↓</kbd> and turn it with <kbd>←</kbd> <kbd>→</kbd>.</p></div>
        <div><h3>Conversations</h3><p>Talk to people, gather clues, then work out the answer. Mouse, or arrow keys and <kbd>Enter</kbd>. Wrong answers cost stars. Skills help, but you never need them.</p></div>
        <div><h3>Stuck?</h3><p><kbd>H</kbd> shows a hint. Every failed try shows the next one. After a couple of tries you can skip a puzzle and come back later. <kbd>Esc</kbd> pauses.</p></div>
      </div>`, { cls: 'wide', onClose: after });
    const tb = $('#how-train'); if (tb) tb.onclick = () => { A.play('ui'); closeModal(true); hideAll(); startTraining(null); };
    const fb = $('#how-fly'); if (fb) fb.onclick = () => { A.play('ui'); closeModal(true); G.trainAfter = null; startPuzzle('flyschool'); };
  }
  function optionsModal(after) {
    const sl = (id, label, v) => `<label class="opt"><span>${label}</span><input type="range" id="${id}" min="0" max="1" step="0.05" value="${v}"></label>`;
    const tg = (id, label, v, sub) => `<label class="opt"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" id="${id}" ${v ? 'checked' : ''}></label>`;
    const m = openModal(`<h2>Options</h2><div class="opts">
      ${sl('o-sfx', 'Sound effects', settings.sfx)}${sl('o-music', 'Music', settings.music)}
      ${tg('o-mute', 'Mute everything', settings.muted)}
      ${tg('o-voices', 'Character voices', settings.voices, 'Spoken lines, using your computer’s built-in voices')}
      ${tg('o-assist', 'Flight Assist', settings.assist, 'Side thrusters cancel sideways drift when you fly. Turn off for pure physics (hard!)')}
      ${tg('o-tips', 'Show tips', settings.tips)}
      ${tg('o-reduce', 'Reduce motion', settings.reduce, 'No camera shake, instant text')}
      ${tg('o-large', 'Larger text', settings.large)}
      <label class="opt"><span>Graphics</span><select id="o-q"><option value="high">High (adjusts to your computer)</option><option value="low">Fast (older computers)</option></select></label>
      <div class="row"><button class="btn" id="o-wipe">Erase save</button></div></div>`, { onClose: after });
    m.querySelector('#o-q').value = settings.quality;
    const bind = (id, key, f) => { const el = m.querySelector('#' + id); el.addEventListener('input', () => { settings[key] = f ? f(el) : el.value; saveSettings(); applySettings(); }); };
    bind('o-sfx', 'sfx', el => +el.value); bind('o-music', 'music', el => +el.value); bind('o-mute', 'muted', el => el.checked); bind('o-voices', 'voices', el => el.checked);
    bind('o-assist', 'assist', el => el.checked); bind('o-tips', 'tips', el => el.checked); bind('o-reduce', 'reduce', el => el.checked); bind('o-large', 'large', el => el.checked); bind('o-q', 'quality');
    m.querySelector('#o-wipe').onclick = () => {
      const b = m.querySelector('#o-wipe');
      if (b.dataset.armed) { save = freshSave(); K.ensure(save); persist(); refreshEarth(false); toast('Save erased'); b.textContent = 'Erase save'; delete b.dataset.armed; if (G.scene === 'title') buildTitleMenu(); }
      else { b.dataset.armed = '1'; b.textContent = 'Click again to erase everything'; setTimeout(() => { if (b.isConnected) { b.textContent = 'Erase save'; delete b.dataset.armed; } }, 4000); }
    };
  }
  function aboutModal() {
    openModal(`<h2>Behind the game</h2>
      <p>Pieces of Home is a deep-space puzzle RPG. Every force in the flying puzzles is real Newtonian physics, simulated 120 times a second.</p>
      <h3>How it’s built</h3>
      <ul class="tech">
        <li><b>Eight puzzle engines</b> (mend.js, boards.js, dynamo.js, globerules.js): lines of light, steering the wind, knocking and welding islands, zero-g sliding, signal relays, light beams, a continent jigsaw and the core’s turning rings. Each has a solver that finds the fewest moves, which sets the three-star target.</li>
        <li><b>Physics</b> (physics.js, flight.js): a fixed 1/120 s step, inverse-square gravity, tethers that pull only when taut, momentum-sharing collisions, slingshots and solar flares.</li>
        <li><b>The broken Earth</b> (scene.js): an icosphere split into 32 pieces with rocky edges, around a glowing core. Every texture is painted in code. No image files.</li>
        <li><b>Sound</b>: synthesized live with the Web Audio API. No audio files.</li>
        <li><b>Testing</b>: tools/verify.js solves every puzzle with the real rules: searches for the grid puzzles, an autopilot for the flying ones.</li>
      </ul>
      <h3>Credits</h3><p class="dim">Design, story, code, models, textures, music and sound: original work, generated in code. three.js r128 (MIT License). Font: Jost (SIL Open Font License).</p>`, { cls: 'wide' });
  }
  function levelsModal() {
    const m = openModal(`<h2>Levels</h2><p class="dim">Jump to any level. If your pilot is behind, you get a ready-made one with skills to match.</p>
      <div class="chlist">${Wd.levels.map((l, i) => `<button class="chap" data-i="${i}"><small>Level ${l.id} · ${l.puzzles.length} puzzles${l.bonus ? ' + bonus' : ''}</small><b>${esc(l.title)}</b><span>${esc(l.blurb)}</span></button>`).join('')}</div>`, { cls: 'wide' });
    m.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
      const i = +b.dataset.i, preset = C.preset[i], total = o => C.statOrder.reduce((a, k) => a + o[k], 0);
      closeModal(true);
      if (!save.started || total(save.stats) < total(preset)) { save.stats = Object.assign({}, preset); save.xp = Math.max(save.xp, C.presetXP[i]); while (save.plevel < C.levels.length && save.xp >= C.levels[save.plevel]) save.plevel++; }
      if (!save.bg) save.bg = 'docker';
      save.started = true; save.unlocked = Math.max(save.unlocked, i + 1); save.level = i + 1;
      for (let k = 1; k <= i + 1; k++) save.seen['l' + k + '_start'] = save.seen['l' + k + '_start'] || k < i + 1;
      persist(); hideTitle();
      startLevel(i + 1);
    });
  }

  /* ================= MAIN LOOP ================= */
  let last = performance.now();
  function frame(now) { requestAnimationFrame(frame); const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; if (!G.freeze) step(dt); }   // G.freeze: tests step time by hand
  let attract = 0;
  function step(dt) {
    G.t += dt;
    if (G.scene === 'boot' || !G.loaded || !$('#loader').classList.contains('hidden')) {
      const done = L.draw(dt);
      if (done && !$('#loader').classList.contains('hidden')) toPress();
      if (!S.ready()) return;
    }
    if (!S.ready()) return;
    padMenu();
    const z = G.pz;
    if (z && !G.paused && !G.ret) stepSkip();
    // The beat after a win: the solved board holds, light swells, and the cut to Earth happens inside the glow.
    if (z && z.beat && !G.paused) { z.beat += dt; const q = z.beat; S.burst = (settings.reduce ? 0.12 : 1) * (q < 0.5 ? 0.35 * Math.sin(q / 0.5 * Math.PI) : Math.pow(Math.min(1, (q - 0.5) / 0.6), 2)); if (q > 1.1) { const f = z.after; z.beat = 0; z.after = null; f(); } }
    else if (S.burst) S.burst = Math.max(0, S.burst - dt * 1.5);
    H3.level(V.level()); H3.frame(dt);
    if (G.flash > 0) { G.flash = Math.max(0, G.flash - dt * 0.8); $('#flash').style.opacity = (G.flash * 0.95).toFixed(3); }
    S.earthDim(z && z.type === 'mend' && !z.done && !G.ret ? 0.3 : 1);
    S.cine = !!(G.cut || G.ret || G.showEarth || (G.pz && (G.pz.fin || G.pz.winning || G.pz.beat))); S.calm = settings.reduce;   // films get the full camera look; puzzles stay crisp
    if (G.ret) { stepReturn(dt); S.frame(dt); placePinLabel(); return; }
    if (G.cut) { stepCutscene(dt); S.frame(dt); return; }
    if (G.brief) stepBriefing(dt);
    if (G.showEarth) { attract += dt; S.camOrbit({ x: 0, z: 0, dist: fitDist(320), yaw: 0.9 + attract * 0.04, pitch: 0.28, fov: 46, ease: 1.5 }, dt); if (G.dlg) stepDialogue(dt); S.frame(dt); return; }
    if (z && !G.paused) {
      if (z.type === 'flight' || z.type === 'scan') { if (!z.done && !modalOpen()) stepFlight(dt); }
      else if (z.type === 'beacon') { if (!z.done) stepBeacon(dt); }
      else if (z.type === 'mend') stepMend(dt);
      else if (z.type === 'slide') stepSlide(dt);
      else if (z.type === 'relay' || z.type === 'mirror' || z.type === 'fit') stepBoard(dt);
      else if (z.type === 'talk') stepTalk(dt);
      else if (z.type === 'dynamo') stepDynamo(dt);
      else if (z.type === 'lights') stepLights(dt);
      else if (z.type === 'wind') stepWind(dt);
      else if (z.type === 'gap') stepGap(dt);
      else if (z.type === 'smash') stepSmash(dt);
      if (!z.done) z.t = z.T ? z.T.t : (z.t + dt);
    } else if (!z) {
      attract += dt;
      const wide = innerWidth > 900;
      if (G.scene === 'hangar') stepHangar(dt);
      else if (G.scene === 'ark') {
        // The Ark, off to the right of the panel on wide screens (look past it, to its left).
        if (arkView.on) {
          // Looking outside: the player orbits; it drifts on its own while nobody's dragging.
          if (!arkView.drag) arkView.yaw += dt * 0.03;
          S.camOrbit({ x: Wd.ark.x, z: Wd.ark.z, y: 14, dist: arkView.dist, yaw: arkView.yaw, pitch: arkView.pitch, fov: 48, ease: 3, lookY: 14 }, dt);
        } else {
          // On wide screens the Ark sits in the free column right of the council panel, pulled back
          // until it fits (up to a point); on narrow ones it's a backdrop behind the panel.
          const yaw = 0.5 + attract * 0.03, W = innerWidth, aspect = W / Math.max(1, innerHeight), th = Math.tan(24 * Math.PI / 180) * aspect;
          let dist = 230, off = 0;
          if (wide) {
            const pw = Math.min(1060, W - 36) + 18, frac = Math.max(0.12, (W - pw) / W);
            dist = clamp(190 / (2 * th * frac), 230, 420);
            off = (((pw + W) / 2) / W * 2 - 1) * th * dist;
          }
          S.camOrbit({ x: Wd.ark.x, z: Wd.ark.z, y: 20, dist, yaw, pitch: 0.17, fov: 48, ease: 1.2, lookY: 20, lx: Wd.ark.x - Math.sin(yaw) * off, lz: Wd.ark.z + Math.cos(yaw) * off }, dt);
        }
      }
      else if (G.scene === 'map') {
        const mf = mapFrame(), yaw = 0.9 + attract * 0.03, pitch = G.mapPitch == null ? 0.3 : G.mapPitch;
        S.camOrbit(mf ? { x: 0, z: 0, dist: mf.dist, vy: mf.vy, yaw, pitch, fov: 46, ease: 1.5 } : { x: 0, z: 0, lx: wide ? -95 : 0, lz: wide ? 0 : 70, dist: fitDist(370), yaw, pitch, fov: 46, ease: 1.5 }, dt);
      }
      else S.camOrbit({ x: 0, z: 0, lx: wide ? -130 : 0, dist: 410, yaw: 0.6 + attract * 0.025, pitch: 0.22 + Math.sin(attract * 0.05) * 0.05, fov: 46, ease: 1.2 }, dt);
    }
    if (G.dlg) stepDialogue(dt);
    S.frame(dt);
    if (G.scene === 'map') placePinLabel();
  }

  /* ================= PARTS =================
   * Each puzzle type's code lives in its own play-*.js file and gets X: everything it may use from here. */
  const X = { get save() { return save; }, on: {}, $, DIRN: ['Up', 'Right', 'Down', 'Left'], playFilm, hook, SG, P, B, M, MV, F, Wd, C, S, A, L, V, H3, K, THREE_CDN, THREE_LOCAL, THREE_URLS, esc, clamp, hyp, fmt, wait, PZ, pieceIndex, SAVE_KEY, SET_KEY, load, store, freshSave, persist, settings, saveSettings, applySettings, G, toast, showTipBox, tip, hideTip, callout, banner, setWarn, setPrompt, avatar, showPerson, speak, stars, pips, openModal, closeModal, modalOpen, isTouch, loadScript, boot, toPress, begin, buildTitleMenu, titleEarth, titleAction, confirmNew, hideTitle, toTitle, hideAll, newGame, backgroundPicker, levelStrip, startLevel, levelCard, TYPE_ICON, TYPE_NAME, countHome, refreshEarth, isDone, lvList, unlockedIn, nextPuzzle, toMap, buildMap, toArk, arkView, arkLook, shipSvg, buildArk, arkTalk, confirmCommit, scrollFresh, mapPins, briefModal, startPuzzle, keysLine, endPuzzle, restartPuzzle, starLine, earnedStars, showHint, canSkip, stepSkip, askSkip, failPuzzle, skipPuzzle, winPuzzle, showResults, pitchFor, pinFor, returnShot, mapFrame, fitDist, stepReturn, endReturn, pinLabel, placePinLabel, resultLine, afterPuzzle, levelComplete, showEnding, addXP, checkLevel, levelUpModal, openDialogue, reqOk, reqText, showLine, stepDialogue, renderChoices, goTo, choose, advanceDialogue, endDialogue, earthAll, MOON, PALLAS, SHOTS, playCutscene, nextCutLine, readTime, stepCutscene, endCutscene, briefing, endBriefing, briefingClosed, startText, stepBriefing, quizHtml, bindQuiz, notesModal, boardOpen, cpos, stepBoard, modeText, setStats, KEY, DIRKEY, readInput, pad, padEdge, readPadBoard, boardDir, boardAction, boardUndo, shown, menuRoot, menuItems, menuMove, padMenu, boardReset, canvasEl, boardCellFromEvent, arkDragEnd, togglePause, endDialogueSilently, howToModal, optionsModal, aboutModal, levelsModal, frame, step, startFlight, schoolStep, schoolWin, stepFlight, label, startBeacon, beaconPreview, toggleBeacon, launchBeacon, stepBeacon, startMend, mendMode, mendBrace, mendMove, mendUndo, mendReset, mendHint, startTraining, demoOn, demoNext, trainEnd, boardInsets, stepMend, startSlide, slideDraw, slideMove, stepSlide, slideUndo, slideCheck, slideHint, startRelay, relayDraw, relayClick, startMirror, mirrorDraw, mirrorClick, startFit, fitDraw, fitPick, fitRotate, fitPlace, fitHover, fitClick, startTalk, stepTalk };
  const part = {}; for (const k of ['flight', 'mend', 'boards', 'talk', 'dynamo', 'lights', 'wind', 'gap', 'smash']) part[k] = SG.Play[k](X);
  // from play-flight.js
  function startFlight(...a) { return part.flight.startFlight(...a); }
  function schoolStep(...a) { return part.flight.schoolStep(...a); }
  function schoolWin(...a) { return part.flight.schoolWin(...a); }
  function stepFlight(...a) { return part.flight.stepFlight(...a); }
  function label(...a) { return part.flight.label(...a); }
  function startBeacon(...a) { return part.flight.startBeacon(...a); }
  function beaconPreview(...a) { return part.flight.beaconPreview(...a); }
  function toggleBeacon(...a) { return part.flight.toggleBeacon(...a); }
  function launchBeacon(...a) { return part.flight.launchBeacon(...a); }
  function stepBeacon(...a) { return part.flight.stepBeacon(...a); }
  // from play-mend.js
  function startMend(...a) { return part.mend.startMend(...a); }
  function mendMode(...a) { return part.mend.mendMode(...a); }
  function mendBrace(...a) { return part.mend.mendBrace(...a); }
  function mendMove(...a) { return part.mend.mendMove(...a); }
  function mendUndo(...a) { return part.mend.mendUndo(...a); }
  function mendReset(...a) { return part.mend.mendReset(...a); }
  function mendHint(...a) { return part.mend.mendHint(...a); }
  function startTraining(...a) { return part.mend.startTraining(...a); }
  function demoOn(...a) { return part.mend.demoOn(...a); }
  function demoNext(...a) { return part.mend.demoNext(...a); }
  function trainEnd(...a) { return part.mend.trainEnd(...a); }
  function boardInsets(...a) { return part.mend.boardInsets(...a); }
  function stepMend(...a) { return part.mend.stepMend(...a); }
  // from play-boards.js
  function startSlide(...a) { return part.boards.startSlide(...a); }
  function slideDraw(...a) { return part.boards.slideDraw(...a); }
  function slideMove(...a) { return part.boards.slideMove(...a); }
  function stepSlide(...a) { return part.boards.stepSlide(...a); }
  function slideUndo(...a) { return part.boards.slideUndo(...a); }
  function slideCheck(...a) { return part.boards.slideCheck(...a); }
  function slideHint(...a) { return part.boards.slideHint(...a); }
  function startRelay(...a) { return part.boards.startRelay(...a); }
  function relayDraw(...a) { return part.boards.relayDraw(...a); }
  function relayClick(...a) { return part.boards.relayClick(...a); }
  function startMirror(...a) { return part.boards.startMirror(...a); }
  function mirrorDraw(...a) { return part.boards.mirrorDraw(...a); }
  function mirrorClick(...a) { return part.boards.mirrorClick(...a); }
  function startFit(...a) { return part.boards.startFit(...a); }
  function fitDraw(...a) { return part.boards.fitDraw(...a); }
  function fitPick(...a) { return part.boards.fitPick(...a); }
  function fitRotate(...a) { return part.boards.fitRotate(...a); }
  function fitPlace(...a) { return part.boards.fitPlace(...a); }
  function fitHover(...a) { return part.boards.fitHover(...a); }
  function fitClick(...a) { return part.boards.fitClick(...a); }
  // from play-talk.js
  function startTalk(...a) { return part.talk.startTalk(...a); }
  function stepTalk(...a) { return part.talk.stepTalk(...a); }

  // from play-dynamo.js
  function startDynamo(...a) { return part.dynamo.startDynamo(...a); }
  function stepDynamo(...a) { return part.dynamo.stepDynamo(...a); }
  // from play-lights.js and play-wind.js
  function startLights(...a) { return part.lights.startLights(...a); }
  function stepLights(...a) { return part.lights.stepLights(...a); }
  function startWind(...a) { return part.wind.startWind(...a); }
  function stepWind(...a) { return part.wind.stepWind(...a); }
  // from play-gap.js and play-smash.js
  function startGap(...a) { return part.gap.startGap(...a); }
  function stepGap(...a) { return part.gap.stepGap(...a); }
  function startSmash(...a) { return part.smash.startSmash(...a); }
  function stepSmash(...a) { return part.smash.stepSmash(...a); }

  /* ---------- wiring ---------- */
  $('#press-start').addEventListener('click', begin);
  $('#loader').addEventListener('click', () => { if (G.loaded) L.finish(); });
  $('#title-menu').addEventListener('click', e => { const b = e.target.closest('button'); if (b) titleAction(b.dataset.act); });
  $('#title-menu').addEventListener('mouseover', e => { if (e.target.closest('button')) A.play('hover'); });
  $('#dialogue').addEventListener('click', e => {
    if (e.target.closest('button')) return;
    if (G.cut) { V.stop(); nextCutLine(); return; }
    if (G.brief) { endBriefing(); return; }
    advanceDialogue();
  });
  $('#btn-pause').addEventListener('click', () => togglePause());
  $('#btn-skip').addEventListener('click', () => { A.play('ui'); askSkip(); });
  $('#btn-map').addEventListener('click', () => { G.far = !G.far; });
  $('#btn-sound').addEventListener('click', () => { settings.muted = !settings.muted; saveSettings(); applySettings(); $('#btn-sound').classList.toggle('off', settings.muted); });
  $('#m-notes').onclick = () => { A.play('ui'); notesModal(); };
  $('#m-how').onclick = () => { A.play('ui'); howToModal(); };
  $('#m-opt').onclick = () => { A.play('ui'); optionsModal(); };
  $('#m-title').onclick = () => { A.play('ui'); toTitle(); };
  $('#m-ark').onclick = () => { A.play('ui'); toArk(); };
  $('#ark-look').onclick = () => { A.play('ui'); arkLook(true); };
  $('#ark-back').onclick = () => { A.play('ui'); arkLook(false); };
  $('#ark-map').onclick = () => { A.play('ui'); toMap(save.level); };
  $('#ark-hangar').onclick = $('#m-hangar').onclick = () => { A.play('ui'); toHangar(); };
  $('#ark-title').onclick = () => { A.play('ui'); toTitle(); };
  window.addEventListener('resize', () => { S.resize(); L.resize(); if (H3.ready) H3.resize(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !G.noAutoPause && G.pz && !G.paused && !G.dlg) togglePause(true); });
  // Test hooks for automated checks.
  Object.assign(window.PIECES, { X, startTour, toHangar, winPuzzle, playCutscene, nextCutLine, endCutscene, startLevel, tick: (n, dt) => { for (let i = 0; i < n; i++) step(dt || 1 / 60); }, startPuzzle: (id, film) => startPuzzle(id, !film), playFilm, toMap, toTitle, newGame, slideMove, mendMove, mendUndo, mendReset, relayClick, mirrorClick, fitClick, fitPick, fitRotate, fitPlace, fitHover, toggleBeacon, launchBeacon, choose, advanceDialogue, winPuzzle, endReturn, showHint, refreshEarth, startTraining, boardAction, mendHint, toArk, mendBrace, setToolTest: t => { G.toolTest = t || null; } });
  Object.defineProperty(window.PIECES, 'save', { get: () => save, configurable: true });   // tests read the live save
  boot();
})();
