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
  const fmt = t => { if (!isFinite(t)) return '--:--'; t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const PZ = Wd.puzzles;
  const pieceIndex = id => Wd.order.indexOf(id);

  /* ================= SAVE + SETTINGS ================= */
  const SAVE_KEY = 'pieces.save.v1', SET_KEY = 'pieces.settings.v1';
  const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  function freshSave() { return { started: false, level: 1, unlocked: 1, stats: { thrusters: 1, tractor: 1, scanner: 1, comms: 1 }, xp: 0, plevel: 1, bg: null, flags: {}, done: {}, notes: {}, quiz: {}, tips: {}, seen: {}, finished: false }; }
  let save = Object.assign(freshSave(), load(SAVE_KEY) || {});
  K.ensure(save);   // campaign state; old saves are migrated from what they had done
  const persist = () => store(SAVE_KEY, save);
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
    const f = layer.querySelector('[autofocus], .btn.go, button:not(.x)'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30);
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
      const fonts = (document.fonts && document.fonts.load) ? Promise.race([Promise.all([document.fonts.load('700 16px "Chakra Petch"'), document.fonts.load('500 14px "IBM Plex Sans"'), document.fonts.load('500 12px "IBM Plex Mono"')]), wait(2500)]).catch(() => {}) : Promise.resolve();
      if (!window.THREE) { let err = null; for (const u of THREE_URLS) { try { await loadScript(u); err = null; break; } catch (e) { err = e; } } if (err || !window.THREE) throw err || new Error('three.js missing'); }
      L.progress = 0.35; await fonts; L.progress = 0.45;
      L.status = 'Painting the oceans'; await wait(30);
      await S.makeCanvases(k => { L.progress = 0.45 + 0.25 * k; }); L.progress = 0.7;
      L.status = 'Cracking Earth into 28 pieces'; await wait(30);
      S.init($('#scene'), Wd); applySettings(); refreshEarth(false); S.arkStatus(K.status(save), true); H3.init(); V.loadRecordings();
      S.camOrbit({ x: 0, z: 0, dist: 520, yaw: 0.7, pitch: 0.32, snap: true }, 0.016); S.frame(0.016); S.warmup(); L.progress = 0.92;
      L.status = 'Charging the Loom'; await wait(30); L.progress = 1; L.status = 'Ready';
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
    if (can) items.push(['continue', 'Continue', `Level ${save.level}: ${Wd.levels[save.level - 1].title} · ${countHome()}/28 pieces home`, true]);
    items.push(['new', 'New game', 'Start the Mender program', !can]);
    items.push(['levels', 'Levels', 'Jump to any of the three levels']);
    items.push(['howto', 'How to play', 'Controls for every kind of puzzle']);
    items.push(['notes', 'Field notes', `The real science (${Object.keys(save.notes).length}/${Object.keys(C.notes).length} unlocked)`]);
    items.push(['options', 'Options', 'Sound, motion, text size']);
    items.push(['about', 'Behind the game', 'How it’s built, and credits']);
    $('#title-menu').innerHTML = items.map(([id, l, sub, pri]) => `<button data-act="${id}" class="${pri ? 'primary' : ''}">${esc(l)} <small>${esc(sub)}</small></button>`).join('');
    const f = $('#title-menu button'); if (f) f.focus({ preventScroll: true });
  }
  function titleAction(act) {
    A.play('ui');
    if (act === 'continue') toArk();
    else if (act === 'new') { if (save.started) confirmNew(); else newGame(); }
    else if (act === 'levels') levelsModal();
    else if (act === 'howto') howToModal();
    else if (act === 'notes') notesModal();
    else if (act === 'options') optionsModal();
    else if (act === 'about') aboutModal();
  }
  function confirmNew() {
    openModal(`<h2>Start over?</h2><p>Your progress (${countHome()}/28 pieces, pilot level ${save.plevel}) will be replaced.</p><div class="row"><button class="btn go" id="yes">Start over</button><button class="btn" data-close>Keep my save</button></div>`);
    $('#yes').onclick = () => { closeModal(true); newGame(); };
  }
  function hideTitle() { $('#title-screen').classList.add('hidden'); $('#ending').classList.add('hidden'); closeModal(true); }
  function toTitle() {
    endPuzzle(); hideAll();
    G.scene = 'title'; G.paused = false; G.showEarth = false;
    $('#title-screen').classList.remove('hidden', 'pre'); buildTitleMenu();
    A.stopRace(); A.engine(false); A.startMusic('title');
  }
  function hideAll() {
    ['#hud', '#map', '#ark', '#dialogue', '#ending', '#chapter-card', '#title-screen'].forEach(q => $(q).classList.add('hidden'));
    $('#ark').classList.remove('outside'); document.body.classList.remove('ark-looking', 'dragging');
    hideTip(); closeModal(true); setWarn(''); setPrompt('');
    pinLabel(null); if (S.ready()) { S.mapPins([]); S.earthFace(null); S.earthHighlight(-1); }
  }

  /* ================= STORY ================= */
  function newGame() {
    save = freshSave(); K.ensure(save); save.started = true; persist();
    hideAll(); G.scene = 'story'; S.clear(); S.ship({ visible: false }); A.startMusic('calm');
    playCutscene('intro', () => backgroundPicker(() => startTraining(() => startLevel(1))));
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
    return `<div class="lvstrip">${Wd.levels.map((l, i) => { const st = i + 1 < cur ? 'done' : i + 1 === cur ? 'cur' : ''; return `<span class="${st}"><i>${st === 'done' ? '✓' : i + 1}</i><em>${esc(l.title)}</em></span>`; }).join('<b></b>')}<b></b><span><i>4</i><em>The Core</em></span></div>`;
  }
  /* Start a level: title card, a voiced briefing, then straight into its first puzzle. */
  function startLevel(n) {
    hideAll(); endPuzzle(); G.scene = 'story'; S.clear(); S.ship({ visible: false });
    save.level = Math.max(save.level, n); save.unlocked = Math.max(save.unlocked, n); persist();
    levelCard(n, () => playCutscene('l' + n + '_start', () => {
      save.seen['l' + n + '_start'] = true; persist();
      if (K.pending(save, n)) { toArk(); return; }
      const id = nextPuzzle(n); if (id) startPuzzle(id); else toMap(n);
    }));
  }
  function levelCard(n, done) {
    const lv = Wd.levels[n - 1], el = $('#chapter-card');
    el.innerHTML = `<small>Level ${n}</small><h2>${esc(lv.title)}</h2><p>${esc(lv.blurb)}</p><p class="lvskill">${lv.puzzles.length} puzzles + 1 bonus · ${esc(lv.where)}</p>${levelStrip(n)}`;
    el.classList.remove('hidden', 'out'); A.play('whoosh');
    setTimeout(() => el.classList.add('out'), 3300);
    setTimeout(() => { el.classList.add('hidden'); done(); }, 3900);
  }

  /* ================= THE LEVEL MAP ================= */
  const TYPE_ICON = { mend: '◈', flight: '➤', scan: '◎', beacon: '✺', slide: '⇄', relay: '⌁', mirror: '◩', fit: '▦', talk: '✦' };
  const TYPE_NAME = { mend: 'Mending', flight: 'Flying', scan: 'Scanning', beacon: 'Gravity', slide: 'Sliding', relay: 'Signal', mirror: 'Light', fit: 'Jigsaw', talk: 'Conversation' };
  function countHome() { return Object.keys(save.done).length; }
  function refreshEarth(animate) {
    const st = new Array(Wd.pieceCount).fill(0);
    for (const id in save.done) { const i = pieceIndex(id); if (i >= 0) st[i] = save.done[id].skipped ? 2 : 1; }
    S.earthPieces(st, animate);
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
    endPuzzle(); hideAll();
    level = level || save.level; G.mapLevel = level; G.scene = 'map'; G.paused = false; G.showEarth = false;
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
    $('#map-list').innerHTML = lvList(n).concat([lv.bonus]).map(id => {
      const p = PZ[id], ok = unlockedIn(n, id), d = save.done[id], why = K.lockedWhy(save, id), late = K.isDeferred(save, id);
      const need = p.needs ? Object.keys(p.needs).map(k => `${C.stats[k].name} ${p.needs[k]}`).join(', ') : '';
      const sub = !ok ? (why || (p.bonus ? `Bonus · needs ${need}` : p.boss ? 'Finish the other six to unlock' : late ? 'Storm: reopens after Madagascar' : 'Locked')) : `${TYPE_NAME[p.type]}${p.boss ? ' · boss' : p.bonus ? ' · bonus' : ''}${late && !d ? ' · route reopened' : ''}${d && d.skipped ? ' · skipped' : ''}`;
      const fresh = G.freshHome === id;
      return `<li><button class="node ${p.boss ? 'boss' : ''} ${p.bonus ? 'bonus' : ''} ${id === nxt ? 'next' : ''} ${fresh ? 'fresh' : ''}" data-id="${id}" ${ok ? '' : 'disabled'}><span class="ic">${ok ? TYPE_ICON[p.type] : '🔒'}</span><span><b>${esc(p.name)}<span class="tag ${p.kind}">${esc(p.kind)}</span></b><small>${fresh ? 'Just came home' : esc(sub)}</small></span>${d ? stars(d.stars || 0) : ''}</button></li>`;
    }).join('');
    $('#map-list').querySelectorAll('[data-id]').forEach(b => b.onclick = () => { A.play('ui'); startPuzzle(b.dataset.id); });
    mapPins(n, nxt);
    const play = $('#m-play'); play.classList.toggle('hidden', !nxt); if (nxt) { play.textContent = `▶ Play next: ${PZ[nxt].name}`; play.onclick = () => { A.play('ui'); startPuzzle(nxt); }; }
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
    endPuzzle(); hideAll();
    G.scene = 'ark'; G.paused = false; G.showEarth = false;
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
    if (cid) {
      const ch = K.choices[cid], keys = Object.keys(ch.options), O = keys.map(k => Object.assign({ id: k }, ch.options[k]));
      const row = (label, f) => `<div class="cmp-row"><span class="cmp-label">${label}</span>${O.map(o => `<div class="cmp-cell">${f(o)}</div>`).join('')}</div>`;
      const lead = o => { const p = C.people[K.depts[o.dept].lead]; return `<b style="color:${p.color}">${esc(K.depts[o.dept].name)}</b> · ${esc(p.name)}`; };
      const quote = q => `<q><b style="color:${C.people[q[0]].color}">${esc(C.people[q[0]].name)}:</b> ${esc(q[1])}</q>`;
      board.innerHTML = `<div class="decide"><p class="kicker">Council decision</p><h3>${esc(ch.title)}</h3>
        <div class="decide-by">${avatar(ch.who)}<p>${esc(ch.text)}</p></div>
        <div class="compare" role="table" aria-label="Compare the two recoveries">
          <div class="cmp-row cmp-head"><span class="cmp-label"></span>${O.map(o => `<div class="cmp-cell"><h4 style="--c:${K.depts[o.dept].color}">${esc(o.label)}</h4></div>`).join('')}</div>
          ${row('Recovers', o => esc(o.cargo))}
          ${row('Crew', lead)}
          ${row('In Madagascar', o => `<span class="tool">${esc(o.toolShort)}</span> ${esc(o.tool)}`)}
          ${row('On the Ark', o => esc(o.ship))}
          ${row('Who waits', o => esc(o.waits))}
          ${row('They say', o => quote(o.pitch))}
          ${row('The cost', o => quote(o.cost))}
          <div class="cmp-row cmp-foot"><span class="cmp-label"></span>${O.map(o => `<div class="cmp-cell"><button class="btn go" data-commit="${o.id}">Commit: ${esc(o.label)}</button></div>`).join('')}</div>
        </div>
        <p class="dim small">Both regions come home either way: the other route reopens after Madagascar. Your choice is saved the moment you commit, and only New game resets it.</p></div>`;
      board.querySelectorAll('[data-commit]').forEach(b => b.onclick = () => { A.play('ui'); confirmCommit(cid, b.dataset.commit); });
    } else {
      const nxt = nextPuzzle(lvl), p = nxt && PZ[nxt], v = nxt ? Object.assign({}, p, K.variant(save, nxt, p) || {}) : null;
      const c1 = camp.choices.c1, o1 = c1 && K.choices.c1.options[c1];
      board.innerHTML = `${o1 ? `<div class="decided" style="--c:${K.depts[o1.dept].color}"><small>Council decision</small><b>${esc(o1.label)}</b><span>${esc(o1.toolShort)} · ${esc(K.depts[o1.dept].name)} first${camp.legacy ? ' · carried over from your earlier log' : ''}</span></div>` : ''}
        ${nxt ? `<div class="next-mission"><p class="kicker">Next mission${K.isDeferred(save, nxt) ? ' · route reopened' : ''}</p><h3>${esc(p.name)}</h3><p>${esc(v.brief)}</p>
          ${v.intro ? `<div class="crew-say" style="--c:${(C.people[v.intro[0]] || {}).color}"><b>${esc((C.people[v.intro[0]] || {}).name || '')}</b><p>“${esc(v.intro[1])}”</p></div>` : ''}
          <button class="btn go" id="ark-launch">Launch: ${esc(p.name)} ▸</button></div>`
        : `<div class="next-mission"><p class="kicker">Level ${lvl}</p><h3>${save.unlocked > lvl ? 'This level is done' : 'Pick a mission on the globe'}</h3><p class="dim">Open the globe map to replay puzzles or chase stars.</p></div>`}
        <div class="ark-log"><h4>Ship’s log</h4><ul>${camp.log.slice(-4).reverse().map(l => `<li>${esc(l.text)}</li>`).join('') || '<li class="dim">Nothing yet.</li>'}</ul></div>`;
      const go = $('#ark-launch'); if (go) go.onclick = () => { A.play('ui'); startPuzzle(nxt); };
    }
    $('#ark-crew').querySelectorAll('[data-talk]').forEach(b => b.onclick = () => { A.play('ui'); arkTalk(b.dataset.talk); });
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
    const m = openModal(`<p class="kicker">Commit</p><h2>${esc(o.label)}?</h2>
      <p>${esc(o.region)} first, with ${esc(K.depts[o.dept].name)}. You’ll take <b>${esc(o.toolShort)}</b> into Madagascar.</p>
      <p>${esc(ot.region)} waits: its route reopens after Madagascar, and ${esc(K.depts[ot.dept].name)} improvises until then.</p>
      <p class="dim small">This is saved now. Undo, reset or restarting a puzzle never changes it; only New game does.</p>
      <div class="row"><button class="btn go" id="c-yes">Commit</button><button class="btn" data-close>Back to compare</button></div>`);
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
    const lv = Wd.levels[n - 1], ids = lvList(n).concat([lv.bonus]);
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
    const skill = { aroundback: 'Thrusters give more fuel for the burn.', bendit: 'Scanner shows more of the preview line.', realrock: 'Scanner 2 reveals an extra clue on every rock.', heavy: 'Tractor 3 lets you clamp the shard and tow it.', miners: 'Comms 2 or Scanner 2 open shortcuts.', salvage: 'Comms 2 or Tractor 2 open shortcuts.', council: 'Comms 2 lets you ask everyone at once.', beacon: 'Comms 2 can get a confession sooner.', slidelock: 'Tractor 2 adds PULL to every sliding puzzle.', ocean: 'Tractor 2 adds PULL to every sliding puzzle.', bedrock: 'Thrusters give more fuel; Tractor clamps at higher speed.' }[id];
    const m = openModal(`<p class="kicker">Level ${p.level} · ${esc(TYPE_NAME[p.type])}${p.boss ? ' · Boss' : ''}${p.bonus ? ' · Bonus' : ''}</p><h2>${esc(p.name)}</h2>
      <p>${esc(p.brief)}</p>
      <div class="brief-meta"><span>${esc(p.kind)} puzzle</span>${d ? `<span>Best: ${'★'.repeat(d.stars || 0) || 'skipped'}</span>` : ''}${p.fuel ? `<span>Fuel ${p.fuel}s</span>` : ''}${p.time ? `<span>Time limit ${p.time}s</span>` : ''}${p.hull ? `<span>Hull ${p.hull}</span>` : ''}</div>
      ${skill ? `<div class="skillnote"><b>Skill route:</b> ${esc(skill)}</div>` : ''}
      <div class="row"><button class="btn go" id="pz-go">${d ? 'Play again' : 'Start'}</button><button class="btn" data-close>Back</button></div>`);
    m.querySelector('#pz-go').onclick = () => { A.play('ui'); closeModal(true); startPuzzle(id); };
  }

  /* ================= PUZZLES: common ================= */
  function startPuzzle(id) {
    endPuzzle(); hideAll();
    if (G.freshHome !== id) G.freshHome = null;
    const def = Object.assign({}, PZ[id], K.variant(save, id, PZ[id]) || {});
    G.scene = 'puzzle'; G.paused = false; G.far = false; G.showEarth = false;
    G.pz = { id, def, type: def.type, t: 0, moves: 0, mistakes: 0, hintIdx: 0, fails: G.pz && G.pz.id === id ? G.pz.fails : 0, launches: 0, done: false };
    $('#hud').classList.remove('hidden'); $('#hud').dataset.mode = def.type === 'flight' || def.type === 'scan' ? 'flight' : def.type === 'mend' ? 'slide' : def.type;
    $('#touch').classList.toggle('hidden', !isTouch());
    $('#obj-title').textContent = def.name; $('#obj-kind').textContent = `${def.kind} · ${TYPE_NAME[def.type]}`;
    $('#obj-aim').textContent = def.aim || ''; $('#obj-text').textContent = def.brief; $('#obj-text').classList.toggle('hidden', !!def.aim);
    $('#obj-steps').classList.add('hidden'); $('#clues').classList.add('hidden'); $('#clues').innerHTML = '';
    $('#hud-obj').classList.toggle('hidden', !!def.training);   // flight school: the coach panel replaces it
    $('#speedo').classList.add('hidden'); $('#board-bar').classList.add('hidden');
    ['#b-pull', '#b-rot', '#b-brace', '#b-launch'].forEach(q => $(q).classList.add('hidden'));
    $('#b-brace').classList.remove('pulse');
    $('#labels').innerHTML = ''; G.labels = {};
    const ot = $('#obj-target'); if (ot) ot.classList.add('hidden');
    $('#b-undo').classList.remove('pulse'); $('#b-rot').classList.remove('pull');
    S.clear(); S.snapCamera();
    ({ mend: startMend, flight: startFlight, scan: startFlight, beacon: startBeacon, slide: startSlide, relay: startRelay, mirror: startMirror, fit: startFit, talk: startTalk })[def.type](def);
    starLine();
    // A character tells you what to do. Flying puzzles wait until you touch a control.
    if (def.intro && def.type !== 'talk') { G.pz.waiting = def.type === 'flight' || def.type === 'scan'; briefing(def.intro[0], def.intro[1]); }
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
    else if (z.par !== undefined) t = `★★★ in ${z.par} ${z.unit || 'moves'} or fewer`;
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
    if (z.par !== undefined) return z.moves <= z.par ? 3 : z.moves <= z.par + Math.max(2, Math.ceil(z.par * 0.5)) ? 2 : 1;
    return 3;
  }
  function showHint() {
    const z = G.pz; if (!z) return;
    if (G.brief) { G.tipAfterBrief = null; endBriefing(); }   // the hint takes the briefing's place, not the space under it
    if (z.type === 'mend') { mendHint(); return; }
    const H = z.def.hints || []; if (!H.length) return;
    const k = Math.min(z.hintIdx, H.length - 1);
    showTipBox(`Hint ${k + 1} of ${H.length}`, H[k], 16000); A.play('ui');
    z.hintIdx++;
  }
  const canSkip = () => { const z = G.pz; return z && (z.fails >= 2 || z.t > 90 || z.hintIdx >= (z.def.hints || []).length); };
  function failPuzzle(msg) {
    const z = G.pz; if (!z || z.done) return;
    z.done = true; z.fails++; A.play('lose'); A.engine(false);
    const H = z.def.hints || [], h = H[Math.min(z.fails - 1, H.length - 1)];
    const m = openModal(`<p class="kicker">${esc(z.def.name)}</p><h2>Not quite</h2><p>${esc(msg)}</p>
      ${h ? `<div class="note hintnote"><b>Hint ${Math.min(z.fails, H.length)} of ${H.length}</b><p>${esc(h)}</p></div>` : ''}
      <div class="row"><button class="btn go" id="f-retry">Try again</button>${canSkip() ? '<button class="btn" id="f-skip">Skip this puzzle</button>' : ''}<button class="btn" id="f-map">Map</button></div>
      ${canSkip() ? '<p class="dim small">Skipping patches the piece in grey and keeps the story going, with no stars or XP. You can come back any time.</p>' : ''}`, { noClose: true });
    z.hintIdx = Math.max(z.hintIdx, z.fails);
    m.querySelector('#f-retry').onclick = () => { closeModal(true); restartPuzzle(); };
    const sk = m.querySelector('#f-skip'); if (sk) sk.onclick = () => skipPuzzle();
    m.querySelector('#f-map').onclick = () => { closeModal(true); toMap(PZ[z.id].level); };
  }
  function skipPuzzle() {
    const z = G.pz; if (!z) return;
    closeModal(true); G.paused = false;
    if (!save.done[z.id]) { save.done[z.id] = { stars: 0, skipped: true }; K.recovered(save, z.id); persist(); }
    toast(`${esc(z.def.name)} skipped. The piece is patched in grey until you solve it.`);
    afterPuzzle(z.id, 'next');
  }
  function winPuzzle() {
    const z = G.pz; if (!z || z.done) return;
    z.done = true; A.engine(false); A.skim(0); setPrompt(''); setWarn('');
    const st = earnedStars(), id = z.id, def = z.def, prev = save.done[id];
    const first = !prev || prev.skipped;
    const best = Math.max(st, prev && !prev.skipped ? prev.stars : 0);
    const xpBase = C.xp.stars[st], gain = first ? xpBase + (save.stats.comms >= 3 ? C.xp.comms3 : 0) : Math.max(0, xpBase - (prev ? C.xp.stars[prev.stars || 0] : 0));
    save.done[id] = { stars: best }; save.xp += gain;
    const note = def.note && C.notes[def.note]; if (note) save.notes[def.note] = true;
    K.recovered(save, id);   // ship and crew changes: applied once, however often you replay
    z.react = first ? K.reaction(save, id) : null;
    persist();
    A.play(st === 3 ? 'win' : 'medal');
    // A first solve plays the return shot (the piece flying home) before the card.
    const card = () => { if (G.pz === z) showResults(z, st, first, gain, note); };
    if (first && pieceIndex(id) >= 0) returnShot(id, card);
    else { banner('SOLVED!', def.name, 1.4); setTimeout(card, 700); }
  }
  function showResults(z, st, first, gain, note) {
    const id = z.id, def = z.def;
    const m = openModal(`<p class="kicker">${esc(def.kind)} puzzle solved</p><h2>${esc(def.name)}</h2>
        <div class="stars">${[1, 2, 3].map(i => `<i class="${i <= st ? 'on' : ''}">★</i>`).join('')}</div>
        <p class="res-line">${resultLine()}</p>
        <p class="piece-home">${first ? `${esc(def.name)} is home · ${countHome()} of 28 pieces` : 'Earth already has this piece'}${gain ? ` · +${gain} XP` : ''}</p>
        ${z.react ? `<div class="crew-say" style="--c:${(C.people[z.react[0]] || {}).color}"><b>${esc((C.people[z.react[0]] || {}).name || '')}</b><p>“${esc(z.react[1])}”</p></div>` : ''}
        ${note ? `<div class="note"><b>Field note: ${esc(note.title)}</b><p>${esc(note.text)}</p>${quizHtml(def.note)}</div>` : ''}
        <div class="row"><button class="btn go" id="w-next">${PZ[id].boss ? 'Finish the level ▸' : 'Next puzzle ▸'}</button><button class="btn" id="w-ark">The Ark</button><button class="btn" id="w-map">Map</button>${st < 3 ? '<button class="btn" id="w-retry">Try for 3 stars</button>' : ''}</div>`, { noClose: true, cls: 'results-modal' });
    bindQuiz(m);
    // Behind the card: the globe, with the piece already home.
    MV.close(); S.clear(); S.ship({ visible: false }); G.showEarth = true; refreshEarth(false);
    m.querySelector('#w-next').onclick = () => { A.play('ui'); closeModal(true); G.showEarth = false; afterPuzzle(id, 'next'); };
    m.querySelector('#w-map').onclick = () => { A.play('ui'); closeModal(true); G.showEarth = false; afterPuzzle(id, 'map'); };
    m.querySelector('#w-ark').onclick = () => { A.play('ui'); closeModal(true); G.showEarth = false; afterPuzzle(id, 'ark'); };
    const r = m.querySelector('#w-retry'); if (r) r.onclick = () => { A.play('ui'); closeModal(true); G.showEarth = false; startPuzzle(id); };
    const f = m.querySelector('#w-next'); if (f) f.focus({ preventScroll: true });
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
    S.earthPieceSpeed(i, reduce ? 0.45 : 1.5);
    G.ret = { id, i, t: 0, done, landed: false, flying: false, reduce, pitch: pitchFor(id) };
    G.freshHome = id;
    S.snapCamera();
    pinLabel(PZ[id].name, 'Coming home…', id);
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
    S.camOrbit({ x: 0, z: 0, dist: fitDist(400 - 70 * e), yaw: 0.9, pitch: r.pitch, fov: 44, ease: 3 }, dt);
    if (!r.flying && r.t >= (r.reduce ? 0.05 : 0.45)) { r.flying = true; refreshEarth(true); A.play('whoosh'); }
    if (r.flying && !r.landed && !S.earthPieceBusy(r.i)) {
      r.landed = true; r.landT = r.t; S.earthFlash(r.i); A.play('dock');
      if (!r.reduce) S.shake(1.2);
      pinLabel(PZ[r.id].name, `Home ✓ · ${countHome()} of 28`, r.id);
    }
    if (r.landed && r.t - r.landT >= (r.reduce ? 0.6 : 1.2)) endReturn();
  }
  function endReturn() {
    const r = G.ret; if (!r) return;
    G.ret = null; $('#skip-ret').classList.add('hidden');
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
    if (z.par !== undefined) return `${z.moves} ${z.unit || 'moves'} · best possible ${z.par}`;
    return '';
  }
  /* After a puzzle: level ups, then the map, or the end of the level. */
  function afterPuzzle(id, mode) {
    const p = PZ[id], lv = Wd.levels[p.level - 1];
    endPuzzle();
    checkLevel(() => {
      if (p.boss && !save.seen['l' + lv.id + '_end']) {
        save.seen['l' + lv.id + '_end'] = true;
        if (lv.id < 3) { save.unlocked = Math.max(save.unlocked, lv.id + 1); save.level = Math.max(save.level, lv.id + 1); }
        persist();
        hideAll(); G.scene = 'story'; S.clear(); refreshEarth(true);
        playCutscene(lv.end, () => levelComplete(lv.id));
      } else if (mode === 'ark' || (mode === 'next' && K.pending(save, p.level))) toArk();
      else if (mode === 'next' && nextPuzzle(p.level)) startPuzzle(nextPuzzle(p.level));
      else toMap(p.level);
    });
  }
  function levelComplete(n) {
    const lv = Wd.levels[n - 1], ids = lv.puzzles.concat([lv.bonus]);
    const got = ids.reduce((a, id) => a + ((save.done[id] && save.done[id].stars) || 0), 0);
    const solved = ids.filter(id => save.done[id] && !save.done[id].skipped).length;
    if (n >= 3) { save.finished = true; persist(); showEnding(); return; }
    const nx = Wd.levels[n];
    const m = openModal(`<p class="kicker">Level ${n} complete</p><h2>${esc(lv.title)}</h2>${levelStrip(n + 1)}
      <div class="lvsum"><div><small>Puzzles solved</small><b>${solved} of ${ids.length}</b><span>${ids.length - solved ? (ids.length - solved) + ' left to try' : 'all of them'}</span></div>
      <div><small>Stars</small><b>${got} of ${ids.length * 3}</b><span>replay for more</span></div>
      <div><small>Earth</small><b>${countHome()}/28</b><span>pieces home</span></div>
      <div><small>Your pilot</small><b>Level ${save.plevel}</b><span>${save.xp} XP</span></div></div>
      <div class="next-up"><small>Next · Level ${n + 1}</small><b>${esc(nx.title)}</b><p>${esc(nx.blurb)}</p></div>
      <div class="row"><button class="btn go" id="lv-next">Start Level ${n + 1}</button><button class="btn" id="lv-stay">Stay on Level ${n}</button></div>`, { noClose: true, cls: 'wide' });
    m.querySelector('#lv-next').onclick = () => { A.play('ui'); closeModal(true); startLevel(n + 1); };
    m.querySelector('#lv-stay').onclick = () => { A.play('ui'); closeModal(true); toMap(n); };
  }
  function showEnding() {
    hideAll(); G.scene = 'ending'; S.clear(); refreshEarth(true);
    A.stopRace(); A.startMusic('title'); A.play('win');
    const total = Wd.order.reduce((a, id) => a + ((save.done[id] && save.done[id].stars) || 0), 0);
    const el = $('#ending');
    el.innerHTML = `<div class="end-wrap"><p class="kicker">End of Level 3</p><h2>Earth is almost whole</h2>
      <p style="animation-delay:.4s"><span class="big-earth">${countHome()}/28</span> pieces home.</p>
      <p style="animation-delay:1.1s">The shell is back together, but the core has gone quiet. Without it, Earth has no magnetic field to keep its new air.</p>
      <p style="animation-delay:1.8s"><b>Level 4: The Core</b> is the final level: restart the heart of the world.</p>
      <div class="end-cols" style="animation-delay:2.4s"><div><h3>Your pilot</h3><p>Level ${save.plevel} · ${save.xp} XP · ${total} of 72 stars</p>${C.statOrder.map(k => `<p>${esc(C.stats[k].name)} ${pips(save.stats[k], C.stats[k].color)}</p>`).join('')}</div>
      <div><h3>Field notes</h3><p>${Object.keys(save.notes).length} of ${Object.keys(C.notes).length} unlocked</p><p class="dim">Replay puzzles for three stars, find the bonus pieces, and answer every quick check.</p></div></div>
      <div class="row" style="animation-delay:2.8s"><button class="btn go" id="e-map">Back to the map</button><button class="btn" id="e-title">Title</button></div></div>`;
    el.classList.remove('hidden');
    $('#e-map').onclick = () => { A.play('ui'); toMap(3); };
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
    el.querySelector('.choices').innerHTML = ''; el.querySelector('.next').classList.add('hidden'); el.querySelector('.next').textContent = 'Space / click to continue ▸';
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
      S.camOrbit({ x: 0, z: 0, dist: 520, yaw: 1.9, pitch: 0.16, fov: 52, ease: 1.2, lx: 220, lz: -260 }, dt);
    },
    ark: (t, dt) => S.camOrbit({ x: Wd.ark.x, z: Wd.ark.z, y: 22, dist: 250 - t * 4, yaw: 0.5 + t * 0.06, pitch: 0.16, fov: 48, ease: 1.4, lookY: 22 }, dt),
    impact: (t, dt) => S.camOrbit({ x: 0, z: 0, dist: 360 + t * 6, yaw: 0.6 + t * 0.03, pitch: 0.2, fov: 50, ease: 2 }, dt),
    loom: (t, dt) => S.camOrbit({ x: 0, z: 0, dist: 240, yaw: 1.4 + t * 0.06, pitch: 0.36, fov: 48, ease: 1.2 }, dt),
    tug: (t, dt) => {
      const a = 0.9 + t * 0.16, r = 250, x = Math.cos(a) * r, z = Math.sin(a) * r;
      S.ship({ x, z, h: a + Math.PI / 2, thrust: 0.7, vx: -Math.sin(a) * 40, vz: Math.cos(a) * 40 }, dt);
      S.camOrbit({ x, z, dist: 46, yaw: a + 0.45, pitch: 0.2, fov: 50, ease: 3 }, dt);
    },
    lv1: (t, dt) => S.camOrbit({ x: 0, z: 0, dist: 380, yaw: 0.3 + t * 0.05, pitch: 0.3, fov: 46, ease: 1.2 }, dt),
    lv2: (t, dt) => S.camOrbit({ x: MOON.x, z: MOON.z, dist: 160, yaw: 2.2 + t * 0.05, pitch: 0.22, fov: 48, ease: 1.2 }, dt),
    lv3: (t, dt) => S.camOrbit({ x: PALLAS.x + 60, z: PALLAS.z - 60, dist: 240, yaw: 0.9 + t * 0.04, pitch: 0.2, fov: 50, ease: 1.2 }, dt),
  };
  function playCutscene(id, done) {
    const lines = C.cutscenes[id]; if (!lines) { done && done(); return; }
    endBriefing(); hideTip(); G.scene = 'story';
    G.cut = { id, lines, i: -1, t: 0, done, wait: 0 };
    if (id === 'intro') S.earthPieces(earthAll(1), false);
    $('#letterbox').classList.remove('hidden');
    const el = $('#dialogue'); el.classList.add('cine'); el.classList.remove('brief', 'hidden');
    A.startMusic('calm');
    nextCutLine();
  }
  function nextCutLine() {
    const c = G.cut; if (!c) return;
    c.i++; c.t = 0; c.wait = 0;
    if (c.i >= c.lines.length) { endCutscene(); return; }
    const ln = c.lines[c.i], who = C.people[ln.who] || C.people.ark, el = $('#dialogue');
    if (ln.shot === 'impact') { S.asteroid(null); S.earthPieces(earthAll(0), true); S.shake(10); G.flash = 1; A.play('mayday'); A.play('bump'); }
    if (ln.shot !== 'hammer') S.asteroid(null);
    if (ln.shot !== 'tug') S.ship({ visible: false });
    if (c.i === 0 || c.lines[c.i - 1].shot !== ln.shot) S.snapCamera();
    showPerson(el.querySelector('.portrait'), ln.who);
    el.querySelector('.who').innerHTML = `<b style="color:${who.color}">${esc(who.name)}</b><span>${esc(who.role)}</span>`;
    el.querySelector('.text').textContent = ln.text;
    el.querySelector('.choices').innerHTML = '';
    el.querySelector('.next').classList.remove('hidden'); el.querySelector('.next').textContent = c.i < c.lines.length - 1 ? 'Click or Space ▸' : 'Click or Space to continue ▸';
    speak(el.querySelector('.portrait'), ln.who, ln.text, () => { if (G.cut === c && c.lines[c.i] === ln) c.wait = 0.9; });
  }
  function stepCutscene(dt) {
    const c = G.cut, ln = c.lines[c.i]; if (!ln) return;
    c.t += dt;
    (SHOTS[ln.shot] || SHOTS.earth)(c.t, dt);
    if (c.wait > 0) { c.wait -= dt; if (c.wait <= 0) nextCutLine(); }
  }
  function endCutscene() {
    const c = G.cut; G.cut = null; V.stop();
    $('#letterbox').classList.add('hidden'); const el = $('#dialogue'); el.classList.add('hidden'); el.classList.remove('cine');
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
    nx.textContent = G.pz && G.pz.waiting ? 'Use any flight control to start ▸' : 'Click to close';
    G.brief = { t: 0 };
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
  function stepBriefing(dt) {
    const b = G.brief; if (!b) return;
    b.t += dt;
    // Board puzzles: tuck the briefing away a moment after it finishes. Flying puzzles start themselves.
    if (b.ended) { b.after = (b.after || 0) + dt; if (b.after > 1.6) { if (G.pz && G.pz.waiting) { G.pz.waiting = false; } const el = $('#dialogue'); el.classList.add('hidden'); el.classList.remove('brief'); G.brief = null; briefingClosed(); } }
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
      });
    });
  }
  function notesModal(after) {
    const ids = Object.keys(C.notes);
    const m = openModal(`<h2>Field notes</h2><p class="dim">The real science behind each puzzle. Solve puzzles to unlock them; each has a quick check.</p>
      ${ids.map(id => { const n = C.notes[id]; return save.notes[id] ? `<div class="note"><b>${esc(n.title)}</b><p>${esc(n.text)}</p>${quizHtml(id)}</div>` : '<div class="note locked"><b>Locked note</b><p>Solve more puzzles to unlock it.</p></div>'; }).join('')}`, { cls: 'wide', onClose: after });
    bindQuiz(m);
  }

  /* ================= FLIGHT + SCAN ================= */
  const NAMES = { crust: 'Piece of Earth', mantle: 'Mantle rock', core: 'Core shard' };
  function startFlight(def) {
    const z = G.pz;
    z.T = F.make(def, Wd, save.stats, { assist: settings.assist });
    // Face the camera toward the nearest planet so it fills the background.
    const body = Wd.bodies.find(b => b.id === (def.bodies || [])[0]) || Wd.bodies.find(b => b.id === (def.level === 3 ? 'pallas' : 'earth'));
    z.camYaw = def.camYaw !== undefined ? def.camYaw : Math.atan2(body.z - def.at.z, body.x - def.at.x);
    z.pred = []; z.path = []; z.lane = []; z.dt = 0;
    S.flightSet(def);
    $('#speedo').classList.remove('hidden');
    $('#fuelrow').classList.toggle('hidden', !isFinite(z.T.ship.fuel));
    $('#hullpips').innerHTML = z.T.hull0 ? '<i></i>'.repeat(z.T.hull0) : '';
    A.stopMusic(); A.startRace(-1); A.engine(true);
    if (def.school) { z.school = { thrust: 0, turn: 0, coast: 0, brake: 0, clamp: 0, deliver: 0 }; renderSchool(); }
    if (def.type === 'scan') { $('#clues').classList.remove('hidden'); $('#clues').innerHTML = `<div class="clue rule"><b>What to look for</b>${esc(def.rule)}</div>`; }
    if (def.flares) banner('SOLAR FLARES', 'Shelter in the shadows', 2.2);
  }
  const SCHOOL = [['thrust', 'Thrust', 'W / ↑', 0.4], ['turn', 'Turn', 'A D / ← →', 0.4], ['coast', 'Let go and drift', '', 1], ['brake', 'Brake (S, or flip round and thrust)', 'S / ↓', 0.4], ['clamp', 'Clamp the piece', 'E', 0.5], ['deliver', 'Stop it in the catcher', '', 0.5]];
  function renderSchool() {
    const z = G.pz, el = $('#obj-steps'); if (!z || !z.school) return;
    const key = SCHOOL.map(r => z.school[r[0]] >= r[3] ? 1 : 0).join('');
    if (el._k === key) return; el._k = key; el.classList.remove('hidden');
    el.innerHTML = SCHOOL.map(r => { const ok = z.school[r[0]] >= r[3]; return `<li class="${ok ? 'ok' : ''}"><i>${ok ? '✓' : ''}</i>${esc(r[1])}${r[2] ? ` <kbd>${esc(isTouch() ? '' : r[2])}</kbd>` : ''}</li>`; }).join('');
    if (key.indexOf('1') >= 0) A.play('xp');
  }
  function stepFlight(dt) {
    const z = G.pz, T = z.T, s = T.ship, def = z.def;
    readInput();
    if (z.waiting) {
      // Hold still until you touch a control (or the briefing ends).
      if (G.input.thrust || G.input.retro || G.input.steer || G.act) { z.waiting = false; endBriefing(true); }
      else { G.act = false; S.ship({ x: s.x, z: s.z, h: s.h, vx: 0, vz: 0, towing: !!T.tow, scale: 1.8 }, dt); S.flightUpdate({ frags: T.frags, rocks: T.rocks, lanes: def.lanes ? F.laneRocks(T, z.lane) : null, ship: s }, dt);
        const cx0 = def.sling ? def.sling.cx + 60 : s.x, cz0 = def.sling ? def.sling.cz + 40 : s.z;
        S.camFollow(cx0, cz0, 0, 0, dt, { far: G.far, reduce: settings.reduce, height: def.sling ? 150 : def.lanes ? 80 : def.flares ? 74 : 42, yaw: z.camYaw }); updateFlightLabels(T); return; }
    }
    let act = G.act; G.act = false;
    z.acc = (z.acc || 0) + dt;
    let n = 0;
    while (z.acc >= P.DT && n < 30 && !T.won && !T.failed) {
      z.acc -= P.DT; n++;
      T.ev.length = 0;
      F.step(T, G.input, P.DT, act); act = false;
      for (const e of T.ev) flightEvent(e);
    }
    z.t = T.t;
    if (z.school) {
      const sc = z.school;
      if (G.input.thrust) sc.thrust += dt; if (G.input.steer) sc.turn += dt;
      if (!G.input.thrust && !G.input.retro && s.speed > 4) sc.coast += dt;
      if (G.input.retro || (G.input.thrust && (s.vx * Math.cos(s.h) + s.vz * Math.sin(s.h)) < -1)) sc.brake += dt;
      renderSchool();
    }
    if (T.won) { winPuzzle(); return; }
    if (T.failed) { failPuzzle(failText(T.failed)); return; }
    // Draw.
    const towing = !!T.tow;
    S.ship({ x: s.x, z: s.z, h: s.h, vx: s.vx, vz: s.vz, thrust: s.thrustOut, retro: s.retroOut, steer: G.input.steer, boost: s.boostT > 0 ? s.boostTier : 0, bump: s.bumpT > 0 ? 1 : 0, towing, scale: 1.8 }, dt);
    S.flightUpdate({ frags: T.frags, rocks: T.rocks, lanes: def.lanes ? F.laneRocks(T, z.lane) : null, flare: F.flareState(T), ship: s }, dt);
    if (towing && !T.tow.sling) S.setTether(s.x, s.z, T.tow.frag.x, T.tow.frag.z); else S.setTether(null);
    if (!def.sling) { P.predict(s, T.phys, T.prm, T.prm.predict, z.pred); S.setPrediction(z.pred); } else S.setPrediction(null);
    // Where would the piece go? (letting go, or a heavy shard drifting)
    if (def.sling && T.tow) { F.predictFrag(T, T.tow.frag, 9, z.path); S.setPath(z.path, 0x7dffb2, 2); }
    else if (T.released && def.goal.kind === 'release') { S.setPath(null); }
    else if (def.frags && def.frags[0] && def.frags[0].heavy && !T.tow) { F.predictFrag(T, T.frags[0], 12 + T.prm.predict * 4, z.path); S.setPath(z.path, 0xffb35e, 3); }
    else S.setPath(null);
    A.engineSet(s.thrustOut + s.retroOut * 0.5, s.speed, s.boostT > 0); A.skim(s.charge || 0);
    const cx = def.sling ? def.sling.cx + 60 : s.x, cz = def.sling ? def.sling.cz + 40 : s.z;
    S.camFollow(cx, cz, def.sling ? 0 : s.vx, def.sling ? 0 : s.vz, dt, { far: G.far, reduce: settings.reduce, height: def.sling ? 150 : def.lanes ? 80 : def.flares ? 74 : 42, yaw: z.camYaw });
    // HUD
    $('#spd').textContent = (s.speed * 0.1).toFixed(1);
    if (isFinite(s.fuel)) { const f0 = def.fuel * T.prm.fuelMul; $('#fuelbar').style.width = (100 * s.fuel / f0) + '%'; $('#fuelrow').classList.toggle('low', s.fuel < f0 * 0.25); }
    if (T.hull0) $('#hullpips').innerHTML = Array.from({ length: T.hull0 }, (_, i) => `<i class="${i < T.hull ? '' : 'off'}"></i>`).join('');
    const bits = [`Time <b>${fmt(T.t)}</b>${def.time ? ` / ${def.time}s` : ''}`];
    if (def.goal && def.goal.order) bits.push(`Delivered <b>${T.delivered}/${T.frags.length}</b>`);
    if (def.type === 'scan') bits.push(`Scanned <b>${T.rocks.filter(r => r.scanned).length}/3</b>`);
    const fl = F.flareState(T); if (fl) bits.push(fl.phase === 'burn' ? `<b style="color:#ff9a5a">FLARE ${fl.left.toFixed(1)}s</b>` : fl.phase === 'warn' ? `<b style="color:#ffd166">Flare in ${fl.left.toFixed(1)}s</b>` : `Next flare <b>${fl.left.toFixed(0)}s</b>`);
    if (fl && fl.phase !== 'calm' && !F.inShadow(T, s.x, s.z)) setWarn(fl.phase === 'burn' ? 'GET INTO A SHADOW!' : 'Flare coming: find a shadow'); else if (fl) setWarn('');
    $('#obj-stats').innerHTML = bits.join('<span> · </span>');
    flightPrompt(T);
    updateFlightLabels(T);
  }
  function flightPrompt(T) {
    const s = T.ship, def = T.def;
    if (def.sling) { setPrompt(T.tow ? (isTouch() ? 'Tap E to let go' : 'Press E to let go') : ''); return; }
    if (def.type === 'scan') {
      const r = T.rocks.find(r => !r.wrong && hyp(r.x - s.x, r.z - s.z) < r.r + 18);
      setPrompt(r ? (r.scanned ? 'Press E to clamp this rock (your answer)' : 'Press E to scan') : ''); return;
    }
    if (!T.tow) {
      const f = T.frags.find(f => !f.delivered && hyp(f.x - s.x, f.z - s.z) < f.r + 11);
      if (f && f.heavy && !T.prm.heavyClamp) setPrompt('Too heavy to clamp: bump it instead');
      else if (f) { const rv = hyp(f.vx - s.vx, f.vz - s.vz); setPrompt(rv > T.prm.clampV ? 'Too fast to clamp: slow down' : 'Press E to clamp'); }
      else setPrompt('');
    } else setPrompt(def.goal.kind === 'deliver' ? 'Bring it into the catcher ring and stop' : '');
  }
  function failText(why) {
    return { time: 'Out of time.', fuel: 'Out of fuel. Your tug is drifting.', hull: 'Hull too damaged. The Ark’s drones towed you home safely.', lost: 'You drifted too far out. The Ark pulled you back.', missed: 'The piece flew past the catcher.' }[why] || 'Try again.';
  }
  function flightEvent(e) {
    const z = G.pz, T = z.T;
    switch (e.type) {
      case 'clamp': A.play('clamp'); callout('CLAMPED', '#5ef0ff'); if (z.school) z.school.clamp = 1; tip('clamp'); break;
      case 'tooFast': A.play('blocked'); toast('Too fast to clamp. Match its speed first.', 'warn'); break;
      case 'tooHeavy': A.play('blocked'); toast('Too heavy for your clamp (Tractor 3 could). Bump it instead.', 'warn'); break;
      case 'release': A.play('tow'); if (T.def.goal.kind === 'release') callout('LET GO!', '#7dffb2'); break;
      case 'deliver': A.play('saved'); callout('LOCKED IN!', '#7dffb2'); if (z.school) z.school.deliver = 1; break;
      case 'order': A.play('blocked'); toast('The crust needs its bedrock first! Bring the glowing orange mantle piece.', 'warn'); break;
      case 'bump': case 'rock': A.play('bump'); S.shake(0.8); break;
      case 'knock': A.play('nudge'); S.shake(0.5); break;
      case 'hit': A.play('warn'); S.shake(1.4); callout(e.why === 'flare' ? 'RADIATION!' : 'HULL HIT', '#ff6b5a'); break;
      case 'flare': if (e.phase === 'warn') { banner('FLARE INCOMING', 'Get into a shadow', 2); A.play('warn'); } else if (e.phase === 'burn') A.play('mayday'); else if (e.phase === 'calm') callout('ALL CLEAR', '#7dffb2'); break;
      case 'slingshot': { const n = ['', 'BLUE', 'ORANGE', 'PURPLE'], c = ['', '#6fb6ff', '#ffa030', '#d06bff']; callout(`${n[e.tier]} SLINGSHOT!`, c[e.tier]); A.play('sling' + e.tier); break; }
      case 'scan': {
        A.play('gate'); const r = T.rocks.find(x => x.id === e.id), k = T.rocks.indexOf(r);
        const extra = save.stats.scanner >= 2 ? `<em>Scanner 2: ${esc(r.extra)}</em>` : '';
        const el = document.createElement('div'); el.className = 'clue'; el.dataset.id = r.id; el.innerHTML = `<b>Rock ${'ABC'[k]}</b>${esc(r.clue)}${extra}`;
        $('#clues').appendChild(el); callout('SCANNED', '#7dffb2'); break;
      }
      case 'wrong': {
        A.play('lose'); const el = $(`#clues .clue[data-id="${e.id}"]`); if (el) el.classList.add('wrong');
        const r = T.rocks.find(x => x.id === e.id);
        toast(r.kind === 'iron' ? 'That one’s an iron meteorite: dense metal with a melted skin.' : 'That one’s a chondrite meteorite: older than any rock on Earth.', 'warn'); break;
      }
      case 'correct': A.play('saved'); callout('THAT’S EARTH!', '#7dffb2'); break;
    }
  }
  function objectivePoint(T) {
    const s = T.ship, def = T.def, g = def.goal || {};
    if (def.type === 'scan') { const r = T.rocks.find(r => !r.scanned) || T.rocks.find(r => r.id === def.answer && false); return r ? { x: r.x, z: r.z } : null; }
    if (def.sling) return g.catcher;
    if (g.kind === 'reach') return g.catcher;
    if (T.tow && g.catcher) return g.catcher;
    const order = g.order || [];
    const f = T.frags.find(f => !f.delivered && (!order.length || f.id === order[T.delivered])) || T.frags.find(f => !f.delivered);
    return f ? { x: f.x, z: f.z } : null;
  }
  function label(key, x, z, text, cls) {
    let el = G.labels[key];
    if (!el) { el = document.createElement('div'); el.className = 'lbl'; $('#labels').appendChild(el); G.labels[key] = el; }
    const p = S.project(x, 8, z);
    el.style.display = p.on && p.front ? '' : 'none'; el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    if (el._t !== text) { el._t = text; el.textContent = text; } el.className = 'lbl ' + (cls || '');
  }
  function updateFlightLabels(T) {
    const def = T.def, g = def.goal || {};
    T.frags.forEach((f, i) => { if (!f.delivered && !(T.tow && T.tow.frag === f && def.sling)) label('f' + i, f.x, f.z, (g.order ? (g.order.indexOf(f.id) + 1) + '. ' : '') + (NAMES[f.kind] || 'Piece'), T.tow && T.tow.frag === f ? 'go' : ''); else if (G.labels['f' + i]) G.labels['f' + i].style.display = 'none'; });
    T.rocks.forEach((r, i) => label('r' + i, r.x, r.z, `Rock ${'ABC'[i]}${r.wrong ? ' ✗' : r.scanned ? ' ✓' : ''}`, r.scanned ? 'go' : ''));
    const c = g.catcher; if (c) label('c', c.x, c.z, 'Loom catcher', 'gold');
    // Arrow to the objective when it's off screen.
    const o = objectivePoint(T), ar = $('#arrow');
    if (!o) { ar.classList.add('hidden'); return; }
    const p = S.project(o.x, 0, o.z);
    if (p.on && p.front) { ar.classList.add('hidden'); return; }
    const W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2;
    let dx = p.x - cx, dy = p.y - cy; if (!p.front) { dx = -dx; dy = -dy; }
    const a = Math.atan2(dy, dx), r = Math.min(W, H) * 0.42;
    ar.classList.remove('hidden'); ar.style.left = (cx + Math.cos(a) * r) + 'px'; ar.style.top = (cy + Math.sin(a) * r) + 'px'; ar.style.transform = `rotate(${a}rad)`;
    ar.querySelector('span').textContent = Math.round(hyp(o.x - T.ship.x, o.z - T.ship.z)) + 'm';
  }

  /* ================= BEACON (Bend It) ================= */
  function startBeacon(def) {
    const z = G.pz;
    z.on = def.pads.map(() => false); z.flying = null; z.launches = 0; z.cur = 0;
    S.flightSet(def);
    $('#board-bar').classList.remove('hidden'); $('#b-launch').classList.remove('hidden'); $('#b-undo').classList.add('hidden');
    A.stopMusic(); A.startMusic('calm');
    beaconPreview();
  }
  function beaconPreview() {
    const z = G.pz, d = z.def, pads = z.on.map((v, i) => v ? i : -1).filter(i => i >= 0);
    const r = F.beaconRun(d, Wd, pads, 1 / 30);
    const secs = [2.5, 5, 99][save.stats.scanner - 1];
    z.preview = r.path.slice(0, Math.floor(secs * 30) * 2);
    $('#obj-stats').innerHTML = `Beacons <b>${pads.length}/${d.maxBeacons}</b><span> · </span>Launches <b>${z.launches}</b>`;
  }
  function toggleBeacon(i) {
    const z = G.pz; if (z.flying) return;
    const n = z.on.filter(Boolean).length;
    if (!z.on[i] && n >= z.def.maxBeacons) { A.play('blocked'); toast(`Only ${z.def.maxBeacons} beacons. Remove one first.`); return; }
    z.on[i] = !z.on[i]; A.play(z.on[i] ? 'cell' : 'ui'); beaconPreview();
  }
  function launchBeacon() {
    const z = G.pz; if (z.flying) return;
    const pads = z.on.map((v, i) => v ? i : -1).filter(i => i >= 0);
    z.flying = { r: F.beaconRun(z.def, Wd, pads, 1 / 60), t: 0 }; z.launches++; A.play('boost');
    beaconPreview();
  }
  function stepBeacon(dt) {
    const z = G.pz, d = z.def;
    S.camFollow(d.at.x + 60, d.at.z + 90, 0, 0, dt, { height: 205, yaw: -Math.PI / 2, reduce: true });
    let pos = null;
    if (z.flying) {
      const F2 = z.flying; F2.t += dt * 1.6;
      const k = Math.min(F2.r.path.length / 2 - 1, Math.floor(F2.t * 60));
      pos = { x: F2.r.path[k * 2], z: F2.r.path[k * 2 + 1] };
      S.setPath(F2.r.path.slice(0, (k + 1) * 2), 0xffd166, 2);
      if (k >= F2.r.path.length / 2 - 1) {
        if (F2.r.ok) { z.flying = null; winPuzzle(); return; }
        z.flying = null; A.play('lose'); toast(F2.r.hit === 'space' ? 'It sailed past the catcher. Try other beacons.' : 'It hit something. Try other beacons.', 'warn');
        z.fails++; if (z.fails >= 1 && z.hintIdx < z.fails) showHint();
      }
    } else S.setPath(z.preview, 0xc59bff, 2);
    S.flightUpdate({ beacons: z.on, launched: pos || { x: d.launch.x, z: d.launch.z } }, dt);
    d.pads.forEach((p, i) => label('p' + i, p.x, p.z, `Pad ${i + 1}`, z.on[i] ? 'go' : ''));
    label('c', d.catcher.x, d.catcher.z, 'Loom catcher', 'gold');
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
    S.camBoard(z.def.at.x + z.ew * S.CELL / 2, z.def.at.z, z.bw + z.ew, z.bh, dt, settings.reduce);
  }
  function setStats(html) { $('#obj-stats').innerHTML = html; }

  /* ---------- MEND: slide, knock and weld (rules in mend.js, graphics in mendview.js) ---------- */
  function mendOpt() { const z = G.pz; return { pull: z.canPull, pullGroups: save.stats.tractor >= 3, brakes: z.brakes, brace: z.brace }; }
  const braceName = z => z.def.braceName || 'the north cape';
  function startMend(def) {
    const z = G.pz, Pz = M.parse(def);
    z.P = Pz; z.st = M.start(Pz); z.hist = []; z.queue = null; z.mode = 'push'; z.stuck = false; z.hinted = 0;
    z.canPull = !!def.magnet || save.stats.tractor >= 2;
    z.pullJam = z.canPull && !!def.noPull; if (z.pullJam) z.canPull = false;   // shared choice boards: the crew tool must matter
    // Brakes: Thrusters 2 gives one; the crew can lend more, or a brace (the campaign's tools).
    const tools = def.training ? { brakes: 0, brace: [] } : K.mendTools(save, z.id, def);
    z.brakes = (save.stats.thrusters >= 2 && !def.training ? 1 : 0) + tools.brakes;
    z.brace = tools.brace; z.braceBy = tools.braceBy;
    if (G.toolTest) { z.brakes = G.toolTest.brakes; z.brace = G.toolTest.brace; }   // tests: play a board without its tool
    if (def.training) z.train = { idle: 0, shown: false, wrong: 0, step: -1 };
    const sol = M.solve(Pz, mendOpt()); z.par = sol ? sol.moves : 99; z.unit = 'moves';
    z.bw = Pz.w; z.bh = Pz.h; z.ew = 0;
    $('#board-bar').classList.remove('hidden'); $('#b-undo').classList.remove('hidden');
    $('#b-pull').classList.toggle('hidden', !z.canPull); $('#b-rot').classList.toggle('hidden', !z.brakes); $('#b-brace').classList.toggle('hidden', !z.brace.length);
    A.stopMusic(); A.startMusic('calm');
    MV.open(def, Pz, z.st, { reduce: settings.reduce, brace: z.brace });
    mendTarget(def, Pz);
    mendStats();
    MV.arrival(() => { if (G.pz === z) { mendMarkers(); if (z.pullJam) toast(esc(def.noPull), 'warn'); if (z.train) coachShow(); else if (G.brief) G.tipAfterBrief = 'mend'; else tip('mend'); } });
    if (z.train) coachShow();
  }
  /* The finished region, small, in the objective panel: what you're building. */
  function mendTarget(def, Pz) {
    let el = $('#obj-target');
    if (!el) { el = document.createElement('div'); el.id = 'obj-target'; $('#obj-stats').before(el); }
    el.innerHTML = '<small>Target</small>'; el.appendChild(MV.blueprint(def, Pz, Pz.regionW > 3 || Pz.regionH > 3 ? 22 : 30));
    el.classList.remove('hidden');
  }
  function mendStats() {
    const z = G.pz, n = z.P.pieces.length, g = M.groups(z.P, z.st).list.length;
    setStats(`Moves <b>${z.moves}</b><span> · </span>Best possible <b>${z.par}</b><span> · </span>Welds <b>${n - g}/${n - 1}</b>${z.canPull ? `<span> · </span>Tractor <b>${z.mode === 'pull' ? 'PULL' : 'PUSH'}</b>` : z.pullJam ? `<span> · </span>Tractor <b>JAMMED</b>` : ''}`);
    $('#b-pull').textContent = z.mode === 'pull' ? 'PULL ⇠' : 'PUSH ⇢'; $('#b-pull').classList.toggle('pull', z.mode === 'pull');
    if (z.brakes) { const left = z.brakes - z.st.brakes, b = $('#b-rot'); b.textContent = `BRAKE ×${left}`; b.title = 'Brake (B or Shift + arrow): your next move goes just one cell'; b.disabled = left <= 0; b.classList.toggle('pull', z.mode === 'brake'); }
    if (z.brace && z.brace.length) { const on = !!(z.st.br & 1), b = $('#b-brace'); b.textContent = on ? 'BRACED ✓' : 'BRACE (C)'; b.title = `The Plough braces ${braceName(z)}: it won’t budge, and anything knocked into it stops dead`; b.disabled = on; b.classList.toggle('held', on); }
  }
  function mendMode(m) {
    const z = G.pz; if (!z || z.done) return;
    if (m === 'pull' && !z.canPull) { if (z.pullJam) { toast(esc(z.def.noPull), 'warn'); A.play('blocked'); } return; }
    if (m === 'brake' && (!z.brakes || z.st.brakes >= z.brakes)) return;
    z.mode = m; A.play('ui'); mendStats(); mendMarkers();
    if (z.train) coachShow();
  }
  const kindOf = z => (z.mode === 'brake' ? 'brake' : z.mode === 'pull' ? 'pull' : 'push');
  /* Faint markers where the tug would stop for each arrow. */
  function mendMarkers() {
    const z = G.pz; if (!z || z.type !== 'mend' || z.done || z.winning) return;
    const list = [], prev = [], opt = mendOpt(), kind = kindOf(z);
    for (let d = 0; d < 4; d++) {
      const r = M.move(z.P, z.st, d, kind, opt), a = r.anim && r.anim[0];
      if (r.ok && a && a.body === 'tug' && a.steps > 0) list.push({ d, x: a.to[0], y: a.to[1] });
      if (r.ok) prev.push({ d, kind, anim: r.anim, welds: r.welds });
    }
    MV.markers(list); MV.preview(prev, kind);
  }
  function mendBrace() {
    const z = G.pz; if (!z || z.type !== 'mend' || !z.brace || !z.brace.length) return;
    if (z.st.br & 1) { toast(`${braceName(z)[0].toUpperCase() + braceName(z).slice(1)} is already braced. Undo (Z) to release it.`); A.play('blocked'); return; }
    mendMove(0, 'brace');
  }
  function mendMove(d, kind) {
    const z = G.pz; if (!z || z.type !== 'mend' || z.done || z.winning || G.paused) return;
    if (MV.inArrival()) { MV.skip(); return; }
    if (MV.inHomecoming()) return;
    kind = kind || kindOf(z);
    if (kind === 'brace') MV.braceHint(false);
    if (MV.busy()) { z.queue = [d, kind]; return; }
    if (z.train && !coachAllows(d, kind)) return;
    const r = M.move(z.P, z.st, d, kind, mendOpt());
    if (!r.ok) {
      if (r.tooHeavy) toast('Too heavy: your tractor can only pull single pieces until Tractor 3.', 'warn');
      else if (r.lost) { callout('LOST IN SPACE', '#ff9a6a'); toast('That would knock a piece off the edge into deep space. Move refused.', 'warn'); }
      A.play('blocked'); S.shake(0.25); return;
    }
    z.hist.push({ st: M.copy(z.st), moves: z.moves });
    z.moves++; if (kind !== 'push') z.mode = 'push';
    z.idle = 0; z.recover = null; $('#b-hint').classList.remove('pulse'); $('#b-reset').classList.remove('pulse'); $('#b-brace').classList.remove('pulse');
    z.st = r.st; MV.hint(-1); hideTip();
    mendStats();
    MV.play(r, () => mendSettled(r));
  }
  function mendSettled(r) {
    const z = G.pz; if (!z || z.type !== 'mend' || z.done) return;
    mendStats();
    const held = r.anim.some(a => a.hit === 'brace' && a.body === 'group' && a.steps > 0), braced = r.anim.some(a => a.body === 'brace'), braked = r.anim.some(a => a.hit === 'brake');
    if (held && r.welds.length) callout('HELD · WELDED!', '#d8f28a');
    else if (held) callout('HELD!', '#d8f28a');
    else if (r.welds.length) callout(r.welds.length > 1 ? 'DOUBLE WELD!' : 'WELDED!', '#bff6ff');
    else if (r.misfits.length) callout('NOT A MATCH', '#ff8a6a');
    else if (braced) callout('BRACED', '#d8f28a');
    else if (braked) callout('BRAKE BURN', '#ffc36b');
    // Teach the brace where it matters: knocking the tagged fragment while it's loose sends it off.
    if (z.brace && z.brace.length && !(z.st.br & 1) && !z.braceNudged && r.anim.some(a => a.body === 'group' && a.steps > 0 && a.pieces.includes(z.brace[0]))) {
      z.braceNudged = true;
      showTipBox('Loose fragment', `Unbraced, ${braceName(z)} flies off when anything knocks it. Undo (Z), brace it first (C), then knock pieces into it.`, 14000);
    }
    if (M.won(z.P, z.st)) { if (z.train) trainWin(); else mendWin(); return; }
    if (z.train) coachShow();
    // Stuck? Check a win is still possible from here.
    const s = M.solve(z.P, mendOpt(), z.st, 250000);
    z.stuck = !s;
    setWarn(z.stuck ? 'Dead end: no way to finish from here. Undo (Z), or H shows how far back.' : '');
    $('#b-undo').classList.toggle('pulse', z.stuck);
    mendMarkers();
    if (z.queue) { const q = z.queue; z.queue = null; mendMove(q[0], q[1]); }
  }
  function mendWin() {
    const z = G.pz; z.winning = true; z.queue = null; setWarn(''); MV.markers(null);
    setTimeout(() => {
      if (G.pz !== z) return;
      const tgt = { x: z.def.at.x * 0.25, y: 34, z: 96 };   // up and away, toward Earth
      MV.homecoming(tgt, () => { if (G.pz === z) { z.winning = false; winPuzzle(); } });
    }, settings.reduce ? 200 : 650);
  }
  function mendJumped() {
    const z = G.pz; z.queue = null;
    z.stuck = !M.won(z.P, z.st) && !M.solve(z.P, mendOpt(), z.st, 250000);
    setWarn(z.stuck ? 'Dead end: no way to finish from here. Undo (Z), or H shows how far back.' : '');
    $('#b-undo').classList.toggle('pulse', z.stuck);
    MV.sync(z.st, false); MV.hint(-1); mendStats(); mendMarkers();
  }
  function mendUndo() {
    const z = G.pz; if (!z || z.done || z.winning || MV.inArrival() || MV.inHomecoming()) return;
    if (MV.busy()) MV.finish();
    if (z.winning || !z.hist.length) return;
    const h = z.hist.pop(); z.st = h.st; z.moves = h.moves; z.idle = 0;
    A.play('ui'); mendJumped(); mendRecoverStep(); if (z.train) coachShow();
  }
  function mendReset() {
    const z = G.pz; if (!z || z.done || z.winning || MV.inHomecoming()) return;
    if (MV.inArrival()) { MV.skip(); return; }
    if (MV.busy()) MV.finish();
    if (z.winning) return;
    z.st = M.start(z.P); z.hist = []; z.moves = 0; z.mode = 'push'; z.idle = 0; z.recover = null;
    A.play('ui'); mendJumped(); $('#b-reset').classList.remove('pulse'); if (z.train) coachShow();
  }
  /* Hints start from where you are now. If a finish is still possible: the next move on a
   * shortest route, what it does, and how many moves are left. If not: how many moves to
   * undo to get back on a route, then which way to go. The puzzle's idea comes along once. */
  const DIRN = ['Up', 'Right', 'Down', 'Left'];
  function moveWords(d, kind) { return kind === 'brace' ? `Brace ${braceName(G.pz)} (C)` : DIRN[d] + (kind === 'pull' ? ' (pull)' : kind === 'brake' ? ' (brake)' : ''); }
  function moveEffect(z, d, kind) {
    if (kind === 'brace') return 'The Plough holds it still: anything you knock into it stops dead against it.';
    const r = M.move(z.P, z.st, d, kind, mendOpt());
    if (r.welds && r.welds.length) return r.welds.length > 1 ? 'That welds three pieces at once.' : 'That welds two pieces.';
    const g = r.anim.find(a => a.body === 'group' && a.steps > 0);
    if (g) return kind === 'pull' ? 'That pulls a piece into line.' : 'That knocks a piece into position for later.';
    return 'That lines your tug up for the next knock.';
  }
  function mendHint() {
    const z = G.pz, H = z.def.hints || [];
    if (z && z.train) { coachReveal(); A.play('ui'); return; }
    if (!z || z.done || z.winning || MV.inArrival() || MV.inHomecoming()) return;
    if (MV.busy()) MV.finish();
    z.idle = 0; $('#b-hint').classList.remove('pulse');
    const opt = mendOpt(), idea = z.hintIdx < H.length ? H[z.hintIdx] : '';
    z.hinted++; z.hintIdx++; A.play('ui');
    const s = z.stuck ? null : M.solve(z.P, opt, z.st, 400000);
    if (s && s.path.length) {
      const [d, kind] = s.path[0];
      if (kind !== kindOf(z) && kind !== 'brace') z.mode = kind;
      z.recover = null; mendStats(); mendMarkers();
      if (kind === 'brace') { MV.hint(-1); MV.braceHint(true); $('#b-brace').classList.add('pulse'); } else MV.hint(d);
      showTipBox(`Next move: ${moveWords(d, kind)}`, `${moveEffect(z, d, kind)} ${s.moves} move${s.moves > 1 ? 's' : ''} to finish from here.${idea ? ' Idea: ' + idea : ''}`, 14000);
      return;
    }
    // A dead end: walk back through your moves to the latest one you can still finish from.
    let back = 0, r = null;
    for (let i = z.hist.length - 1; i >= 0; i--) { back++; r = M.solve(z.P, opt, z.hist[i].st, 300000); if (r) break; }
    if (!r) { showTipBox('Dead end', 'Start over (R): no earlier position can still finish.', 10000); $('#b-reset').classList.add('pulse'); return; }
    const [d, kind] = r.path[0];
    z.recover = { left: back, d, kind };
    $('#b-undo').classList.add('pulse');
    showTipBox('Dead end: undo first', `No way to finish from here. Undo ${back} move${back > 1 ? 's' : ''} (Z${back > 1 ? ' ×' + back : ''}), then go ${moveWords(d, kind)}. From there it’s ${r.moves} move${r.moves > 1 ? 's' : ''} to finish.`, 16000);
  }
  /* After an undo that a dead-end hint asked for: count down, then show the way on. */
  function mendRecoverStep() {
    const z = G.pz, q = z && z.recover; if (!q) return;
    q.left--;
    if (q.left > 0) { $('#b-undo').classList.add('pulse'); showTipBox('Dead end: undo first', `Undo ${q.left} more (Z), then go ${moveWords(q.d, q.kind)}.`, 12000); return; }
    z.recover = null; $('#b-undo').classList.remove('pulse');
    if (q.kind !== kindOf(z) && q.kind !== 'brace') z.mode = q.kind;
    mendStats(); mendMarkers();
    if (q.kind === 'brace') { MV.hint(-1); MV.braceHint(true); $('#b-brace').classList.add('pulse'); } else MV.hint(q.d);
    showTipBox(`Back on track: ${moveWords(q.d, q.kind)}`, `${moveEffect(z, q.d, q.kind)} The arrow on the board shows the way.`, 10000);
  }
  /* ---------- FLIGHT SCHOOL: a short scripted board before Level 1 ----------
   * The coach says what to achieve, not which key: the arrow and the key appear after 7 s
   * without a move, or on H. A move that doesn't fit the lesson is refused with a nudge,
   * so the board can't get into a mess. */
  const KEYN = ['↑', '→', '↓', '←'];
  function startTraining(done) { G.trainAfter = done || null; startPuzzle('training'); }
  function coachStep() { const z = G.pz; return z && z.def.coach ? z.def.coach[Math.min(z.moves, z.def.coach.length - 1)] : null; }
  function coachShow(extra) {
    const z = G.pz, c = coachStep(); if (!z || !c) return;
    if (z.train.step !== z.moves) { z.train.step = z.moves; z.train.idle = 0; z.train.shown = false; z.train.wrong = 0; MV.hint(-1); }
    const n = z.def.coach.length, pullOn = c.kind === 'pull' && z.mode === 'pull';
    const text = pullOn ? 'PULL is on: the tractor glows amber. Now aim down at the piece below you.' : c.text;
    const el = $('#coach');
    el.innerHTML = `<div class="coach-top"><small>Flight school · ${z.moves + 1} of ${n}</small><button class="linkish" id="coach-skip">Skip training</button></div>
      <div class="dots">${z.def.coach.map((_, i) => `<i class="${i < z.moves ? 'done' : i === z.moves ? 'cur' : ''}"></i>`).join('')}</div>
      <b>${esc(c.title)}</b><p>${esc(text)}</p>${extra ? `<p class="coach-x">${esc(extra)}</p>` : ''}${z.train.shown ? `<p class="coach-key">${coachKeys(c, z)}</p>` : '<p class="coach-dim">Stuck? Press H.</p>'}`;
    el.classList.remove('hidden');
    el.querySelector('#coach-skip').onclick = () => { A.play('ui'); trainEnd(false); };
  }
  function coachKeys(c, z) {
    const k = `<kbd>${KEYN[c.d]}</kbd>`;
    return c.kind === 'pull' && z.mode !== 'pull' ? `Press <kbd>E</kbd> for PULL, then ${k}` : `Press ${k}`;
  }
  function coachReveal() {
    const z = G.pz, c = coachStep(); if (!z || !c) return;
    z.train.shown = true; MV.hint(c.d); coachShow();
  }
  function coachAllows(d, kind) {
    const z = G.pz, c = coachStep(); if (!c) return true;
    if (d === c.d && kind === c.kind) return true;
    // Not this lesson's move: the tug jolts, the coach explains, and after two tries shows the key.
    z.train.wrong++; z.train.idle = 0;
    A.play('blocked'); MV.nudge(d); if (!settings.reduce) S.shake(0.2);
    const why = c.kind === 'pull' && d === c.d ? c.nudge : c.kind === 'pull' && kind === 'pull' ? 'Aim the tractor down, at the piece below you.' : c.nudge;
    if (z.train.wrong >= 2) { z.train.shown = true; MV.hint(c.d); }
    coachShow(why);
    return false;
  }
  function trainWin() {
    const z = G.pz; z.winning = true; z.done = true; MV.markers(null); MV.preview(null); setWarn('');
    $('#coach').classList.add('hidden'); A.play('medal');
    setTimeout(() => {
      if (G.pz !== z) return;
      save.trained = true; persist();
      const m = openModal(`<p class="kicker">Flight school complete</p><h2>You’re ready, Wren</h2>
        <ul class="learned"><li><b>Drift</b> You slide until something stops you.</li><li><b>Knock</b> Hit a piece: you stop, it drifts on.</li><li><b>Pull</b> <kbd>E</kbd> switches the tractor to pull a piece to you. Flight school lends you a magnet; out in the field, pulling comes with Tractor rank 2.</li><li><b>Weld</b> Pieces whose coastlines line up join for good.</li></ul>
        <p class="dim"><kbd>Z</kbd> undo · <kbd>R</kbd> reset · <kbd>H</kbd> hint, any time.</p>
        <div class="row"><button class="btn go" id="t-go">${G.trainAfter ? 'Start Level 1 ▸' : 'Done'}</button></div>`, { noClose: true });
      const b = m.querySelector('#t-go'); b.focus({ preventScroll: true });
      b.onclick = () => { A.play('ui'); closeModal(true); trainEnd(true); };
    }, settings.reduce ? 300 : 1300);
  }
  function trainEnd(done) {
    if (done) { save.trained = true; persist(); }
    const after = G.trainAfter; G.trainAfter = null;
    endPuzzle(); hideAll();
    if (after) after(); else if (save.started) toMap(save.level); else toTitle();
  }
  /* On tall screens, how much of the top and bottom the HUD covers (for the board camera). */
  function boardInsets() {
    const vis = el => el && !el.classList.contains('hidden') && el.offsetParent !== null;
    if (innerWidth / Math.max(1, innerHeight) >= 1.1) {
      // Wide screens: the objective panel sits at the top left. Keep the board clear of it.
      let left = 0;
      for (const q of ['#hud-obj', '#coach']) { const el = $(q); if (vis(el)) { const r = el.getBoundingClientRect(); if (r.width && r.left < innerWidth / 3) left = Math.max(left, r.right + 8); } }
      return { top: 0, bottom: 0, left: Math.min(left, innerWidth * 0.42) };
    }
    let top = 0, bottom = 0;
    for (const q of ['#hud-obj', '#coach']) { const el = $(q); if (vis(el)) { const r = el.getBoundingClientRect(); if (r.height && r.top < innerHeight / 2) top = Math.max(top, r.bottom + 6); } }
    for (const q of ['#board-bar', '#touch .dpad']) { const el = $(q); if (vis(el)) { const r = el.getBoundingClientRect(); if (r.height) bottom = Math.max(bottom, innerHeight - r.top + 6); } }
    return { top, bottom };
  }
  function stepMend(dt) {
    readPadBoard(); MV.insets(boardInsets()); MV.update(dt);
    // Still for a long while? Nudge the Hint button (no text, no spoilers).
    const z = G.pz;
    if (z.train && !z.done && !z.winning && !MV.inArrival() && !MV.busy() && !modalOpen()) { z.train.idle += dt; if (z.train.idle > 7 && !z.train.shown) coachReveal(); }
    if (!z.train && !z.done && !z.winning && !MV.inArrival() && !modalOpen()) { z.idle = (z.idle || 0) + dt; if (z.idle > 40 && !z.idleNudged) { z.idleNudged = true; $('#b-hint').classList.add('pulse'); } }
  }

  /* ---------- SLIDE ---------- */
  function startSlide(def) {
    const z = G.pz, Pz = B.slideParse(def);
    z.P = Pz; z.st = B.slideStart(Pz); z.hist = []; z.anim = []; z.pull = false;
    z.canPull = !!def.magnet || save.stats.tractor >= 2;
    const sol = B.slideSolve(Pz, z.canPull); z.par = sol ? sol.moves : 99; z.unit = 'moves';
    z.vis = Pz.chunks.map((c, i) => ({ id: 'k' + i, cell: c, locked: false }));
    boardOpen(def, Pz.w, Pz.h);
    if (z.canPull) $('#b-pull').classList.remove('hidden');
    z.face = 0; slideDraw(true);
  }
  function slideEntities() {
    const z = G.pz, Pz = z.P, list = [];
    for (let i = 0; i < Pz.w * Pz.h; i++) {
      const x = i % Pz.w, y = Math.floor(i / Pz.w), p = cpos(x, y);
      if (Pz.wall[i]) list.push({ id: 'w' + i, kind: 'buoy', x: p.x, z: p.z });
      if (Pz.sock[i] >= 0) list.push({ id: 's' + i, kind: 'socket', x: p.x, z: p.z, filled: !!((z.st.locked >> Pz.sock[i]) & 1) });
    }
    z.vis.forEach((v, k) => { const p = cpos(v.cell % Pz.w, Math.floor(v.cell / Pz.w)); list.push({ id: v.id, kind: 'chunk', x: p.x, z: p.z, seed: 21 + k * 5, y: v.locked ? -1.5 : 0 }); });
    return list;
  }
  function slideDraw(snap) {
    const z = G.pz, Pz = z.P;
    S.boardEntities(slideEntities(), snap);
    const sp = cpos(z.shipCell === undefined ? z.st.ship % Pz.w : z.shipCell % Pz.w, Math.floor((z.shipCell === undefined ? z.st.ship : z.shipCell) / Pz.w));
    z.shipTarget = sp; if (snap || !z.shipPos) z.shipPos = { x: sp.x, z: sp.z };
    $('#b-pull').textContent = z.pull ? 'PULL ⇠' : 'PUSH ⇢'; $('#b-pull').classList.toggle('pull', z.pull);
    setStats(`Moves <b>${z.moves}</b><span> · </span>Best possible <b>${z.par}</b><span> · </span>Locked <b>${countBits(z.st.locked)}/${Pz.sockets.length}</b>${z.canPull ? `<span> · </span>Tractor <b>${z.pull ? 'PULL' : 'PUSH'}</b>` : ''}`);
  }
  const countBits = m => { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; };
  function slideMove(d) {
    const z = G.pz; if (z.anim.length || z.done) return;
    const r = B.slideMove(z.P, z.st, d, z.pull);
    z.face = d;
    if (!r.ok) { A.play('blocked'); S.shake(0.3); return; }
    z.hist.push({ st: B.slideCopy(z.st), vis: z.vis.map(v => Object.assign({}, v)), moves: z.moves });
    z.moves++;
    // Play the steps one after another: the tug, then each chunk it knocks.
    const aligned = z.vis.filter(v => !v.locked);
    z.anim = r.anim.map(a => ({ a, v: a.who === 'ship' ? null : aligned[a.who] }));
    z.st = r.st;
    z.animT = 0; A.play(z.pull ? 'tow' : 'boost');
  }
  function stepSlide(dt) {
    const z = G.pz, Pz = z.P;
    stepBoard(dt);
    if (z.anim.length) {
      z.animT -= dt;
      if (z.animT <= 0) {
        const { a, v } = z.anim.shift();
        const cells = Math.abs(a.to % Pz.w - a.from % Pz.w) + Math.abs(Math.floor(a.to / Pz.w) - Math.floor(a.from / Pz.w));
        if (a.who === 'ship') z.shipCell = a.to;
        else if (v) { v.cell = a.to; if (a.lock >= 0) { v.locked = true; A.play('dock'); } else A.play('nudge'); }
        z.animT = 0.06 + cells * 0.045;
        slideDraw(false);
        if (!z.anim.length) { z.shipCell = undefined; setTimeout(() => { if (G.pz === z && B.slideWon(Pz, z.st)) winPuzzle(); }, 350); }
      }
    }
    const k = Math.min(1, dt * 14);
    z.shipPos.x += (z.shipTarget.x - z.shipPos.x) * k; z.shipPos.z += (z.shipTarget.z - z.shipPos.z) * k;
    const moving = hyp(z.shipTarget.x - z.shipPos.x, z.shipTarget.z - z.shipPos.z) > 0.5;
    S.ship({ x: z.shipPos.x, z: z.shipPos.z, h: [-Math.PI / 2, 0, Math.PI / 2, Math.PI][z.face], thrust: moving ? 1 : 0.1, scale: 1.9, y: 4, trail: false }, dt);
  }
  function slideUndo() { const z = G.pz; if (z.anim.length || !z.hist.length) return; const h = z.hist.pop(); z.st = h.st; z.vis = h.vis; z.moves = h.moves; A.play('ui'); slideDraw(false); }

  /* ---------- RELAY ---------- */
  function startRelay(def) {
    const z = G.pz, Pz = B.relayParse(def);
    z.P = Pz; z.rot = B.relayStart(Pz); z.hist = []; z.par = def.par; z.unit = 'turns';
    boardOpen(def, Pz.w, Pz.h); relayDraw(true);
  }
  function relayDraw(snap) {
    const z = G.pz, Pz = z.P, on = B.relayPowered(Pz, z.rot), list = [];
    Pz.cells.forEach((c, i) => {
      const x = i % Pz.w, y = Math.floor(i / Pz.w), p = cpos(x, y);
      if (c.c === 'A') list.push({ id: 'c' + i, kind: 'src', x: p.x, z: p.z });
      else if (c.c === 'R') list.push({ id: 'c' + i, kind: 'dish', x: p.x, z: p.z, on: !!on[i] });
      else if (c.c === '#') list.push({ id: 'c' + i, kind: 'rock', x: p.x, z: p.z, seed: i });
      else if (c.base) list.push({ id: 'c' + i, kind: 'pipe', mask: c.base, fixed: !c.turn, x: p.x, z: p.z, rot: -z.rot[i] * Math.PI / 2, on: !!on[i] });
    });
    S.boardEntities(list, snap);
    const lit = Pz.dishes.filter(i => on[i]).length;
    setStats(`Turns <b>${z.moves}</b><span> · </span>Best possible <b>${z.par}</b><span> · </span>Dishes <b>${lit}/${Pz.dishes.length}</b>`);
    return lit === Pz.dishes.length;
  }
  function relayClick(x, y) {
    const z = G.pz, Pz = z.P; if (z.done || x < 0 || y < 0 || x >= Pz.w || y >= Pz.h) return;
    const i = y * Pz.w + x, c = Pz.cells[i];
    if (!c.turn) { if (c.base) { A.play('blocked'); toast('That link is bolted down.'); } return; }
    z.hist.push(z.rot.slice()); z.rot[i]++; z.moves++; A.play('cell');
    if (relayDraw(false)) { A.play('saved'); setTimeout(() => G.pz === z && winPuzzle(), 500); }
  }

  /* ---------- MIRROR ---------- */
  function startMirror(def) {
    const z = G.pz, Pz = B.mirrorParse(def);
    z.P = Pz; z.ms = B.mirrorStart(Pz); z.hist = []; z.unit = 'flips';
    const sol = B.mirrorSolve(Pz); z.par = sol ? sol.clicks : 9;
    boardOpen(def, Pz.w, Pz.h); mirrorDraw(true);
  }
  function mirrorDraw(snap) {
    const z = G.pz, Pz = z.P, tr = B.mirrorTrace(Pz, z.ms), list = [], mi = new Map(Pz.mirrors.map((i, k) => [i, k]));
    for (let i = 0; i < Pz.w * Pz.h; i++) {
      const x = i % Pz.w, y = Math.floor(i / Pz.w), p = cpos(x, y), ch = Pz.g[y][x];
      if (ch === 'E') list.push({ id: 'c' + i, kind: 'emitter', x: p.x, z: p.z });
      else if (ch === '#') list.push({ id: 'c' + i, kind: 'rock', x: p.x, z: p.z, seed: i + 3 });
      else if (ch === 'I') list.push({ id: 'c' + i, kind: 'ice', x: p.x, z: p.z, hit: tr.hit.has(i) });
      else if (ch === '*') list.push({ id: 'c' + i, kind: 'window', x: p.x, z: p.z, hit: tr.bad.has(i) });
      else if (mi.has(i)) list.push({ id: 'c' + i, kind: 'mirror', x: p.x, z: p.z, rot: z.ms[mi.get(i)] ? -Math.PI / 4 : Math.PI / 4 });
      else if (ch === 'F' || ch === 'B') list.push({ id: 'c' + i, kind: 'mirror', fixed: true, x: p.x, z: p.z, rot: ch === 'B' ? -Math.PI / 4 : Math.PI / 4 });
    }
    S.boardEntities(list, snap);
    const lines = tr.paths.map(path => path.map((c, k) => {
      if (c >= 0) { const p = cpos(c % Pz.w, Math.floor(c / Pz.w)); return [p.x, p.z]; }
      const d = -1 - c, prev = path[k - 1], pp = cpos(prev % Pz.w + B.DX[d] * 0.8, Math.floor(prev / Pz.w) + B.DY[d] * 0.8); return [pp.x, pp.z];
    }));
    S.setBeams(lines, tr.bad.size ? 0xff6b5a : 0xffd166);
    const won = tr.bad.size === 0 && Pz.ice.every(i => tr.hit.has(i));
    setStats(`Flips <b>${z.moves}</b><span> · </span>Best possible <b>${z.par}</b><span> · </span>Ice melted <b>${Pz.ice.filter(i => tr.hit.has(i)).length}/${Pz.ice.length}</b>${tr.bad.size ? '<span> · </span><b style="color:#ff6b5a">Crew window hit!</b>' : ''}`);
    return won;
  }
  function mirrorClick(x, y) {
    const z = G.pz, Pz = z.P; if (z.done) return;
    const k = Pz.mirrors.indexOf(y * Pz.w + x);
    if (k < 0) { if (x >= 0 && y >= 0 && x < Pz.w && y < Pz.h && 'FB'.includes(Pz.g[y][x])) { A.play('blocked'); toast('That mirror is fixed in place.'); } return; }
    z.hist.push(z.ms.slice()); z.ms[k] = 1 - z.ms[k]; z.moves++; A.play('cell');
    if (mirrorDraw(false)) { A.play('saved'); setTimeout(() => G.pz === z && winPuzzle(), 700); }
  }

  /* ---------- FIT (jigsaw) ---------- */
  function startFit(def) {
    const z = G.pz, Pz = B.fitParse(def);
    z.P = Pz; z.fs = B.fitStart(Pz); z.rots = (def.start || Pz.pieces.map(() => 0)).slice(); z.held = null; z.ghost = null; z.hist = [];
    boardOpen(def, Pz.w, Math.max(Pz.h, 6), 9);
    z.trayX = Pz.w + 1;
    $('#b-rot').classList.remove('hidden');
    fitDraw(true);
  }
  function traySlot(k) { const z = G.pz; return { x: z.trayX + (k % 2) * 4.5, y: Math.floor(k / 2) * 3.2 }; }
  function fitDraw(snap) {
    const z = G.pz, Pz = z.P, list = [];
    for (let y = 0; y < Pz.h; y++) for (let x = 0; x < Pz.w; x++) { const t = Pz.g[y][x]; if (t !== '.') { const p = cpos(x, y); list.push({ id: 'g' + x + '_' + y, kind: 'cell', t, x: p.x, z: p.z }); } }
    Pz.pieces.forEach((pc, k) => {
      const placed = z.fs.placed[k], held = z.held === k;
      const r = placed ? placed.r : z.rots[k], cells = B.fitRotate(pc, r);
      let ax, ay, yy = 0.6;
      if (placed) { ax = placed.x; ay = placed.y; }
      else if (held && z.ghost) { ax = z.ghost.x; ay = z.ghost.y; yy = 3.5; }
      else { const s = traySlot(k); ax = s.x; ay = s.y; yy = held ? 3 : 0.6; }
      const p = cpos(ax, ay);
      list.push({ id: 'p' + k, kind: 'piece', cells, x: p.x, z: p.z, y: yy, sel: held });
    });
    S.boardEntities(list, snap);
    const done = z.fs.placed.filter(Boolean).length;
    setStats(`Pieces placed <b>${done}/${Pz.pieces.length}</b><span> · </span>Wrong placements <b>${z.mistakes}</b>`);
  }
  function fitPick(k) { const z = G.pz; if (z.done) return; if (z.fs.placed[k]) { z.hist.push(JSON.stringify(z.fs.placed)); z.rots[k] = z.fs.placed[k].r; z.fs.placed[k] = null; } z.held = k; A.play('ui'); fitDraw(false); }
  function fitRotate() { const z = G.pz; if (z.held === null) { toast('Pick up a piece first.'); return; } z.rots[z.held] = (z.rots[z.held] + 1) % 4; A.play('choice'); fitDraw(false); }
  function fitPlace() {
    const z = G.pz; if (z.held === null || !z.ghost) return;
    const k = z.held, why = B.fitCheck(z.P, z.fs, k, z.ghost.x, z.ghost.y, z.rots[k]);
    if (why === 'coast') { z.mistakes++; A.play('blocked'); S.shake(0.4); toast('The coastline doesn’t match: land must sit on land, ocean on ocean.', 'warn'); fitDraw(false); return; }
    if (why) { A.play('blocked'); return; }
    z.hist.push(JSON.stringify(z.fs.placed));
    z.fs.placed[k] = { x: z.ghost.x, y: z.ghost.y, r: z.rots[k] }; z.held = null; A.play('dock');
    fitDraw(false);
    if (B.fitWon(z.P, z.fs)) { A.play('saved'); setTimeout(() => G.pz === z && winPuzzle(), 600); }
  }
  function fitHover(x, y) {
    const z = G.pz; if (z.held === null) return;
    const cells = B.fitRotate(z.P.pieces[z.held], z.rots[z.held]);
    const w = Math.max(...cells.map(c => c.x)) + 1, h = Math.max(...cells.map(c => c.y)) + 1;
    const gx = x - Math.floor((w - 1) / 2), gy = y - Math.floor((h - 1) / 2);
    if (x < 0 || y < 0 || x >= z.P.w + 1 || y >= z.P.h + 1) { if (z.ghost) { z.ghost = null; fitDraw(false); } return; }
    if (!z.ghost || z.ghost.x !== gx || z.ghost.y !== gy) { z.ghost = { x: gx, y: gy }; fitDraw(false); }
  }
  function fitClick(x, y) {
    const z = G.pz, Pz = z.P;
    // Clicked a tray piece?
    for (let k = 0; k < Pz.pieces.length; k++) {
      if (z.fs.placed[k]) continue;
      const s = traySlot(k), cells = B.fitRotate(Pz.pieces[k], z.rots[k]);
      if (cells.some(c => Math.round(s.x + c.x) === x && Math.round(s.y + c.y) === y) || (x >= s.x - 0.5 && x <= s.x + 3.5 && y >= s.y - 0.5 && y <= s.y + 2.5)) { if (z.held === k) { fitRotate(); } else { z.held = k; z.ghost = null; A.play('ui'); fitDraw(false); } return; }
    }
    if (z.held !== null) { fitHover(x, y); fitPlace(); return; }
    // Clicked a placed piece? Lift it.
    const occ = B.fitOccupancy(Pz, z.fs, -1);
    if (x >= 0 && y >= 0 && x < Pz.w && y < Pz.h && occ[y * Pz.w + x] >= 0) fitPick(occ[y * Pz.w + x]);
  }

  /* ---------- TALK ---------- */
  function startTalk(def) {
    const z = G.pz;
    $('#hud-obj').classList.remove('hidden'); setStats('Wrong answers <b>0</b>');
    A.stopMusic(); A.startMusic('calm');
    z.orbit = 0;
    openDialogue(def.scene, win => { if (G.pz !== z) return; if (win) winPuzzle(); else toMap(def.level); });
  }
  function stepTalk(dt) {
    const z = G.pz, d = z.def; z.orbit += dt;
    S.camOrbit({ x: d.at.x, z: d.at.z, dist: 160, yaw: 0.6 + z.orbit * 0.04, pitch: 0.35, fov: 48, ease: 2 }, dt);
    setStats(`Wrong answers <b>${z.mistakes}</b>`);
  }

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
  function boardDir(d) {
    const z = G.pz; if (!z || G.paused || modalOpen() || G.dlg) return;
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
    if (z.type === 'mend') mendMode(z.mode === 'pull' ? 'push' : 'pull');
    else if (z.type === 'slide') { if (z.canPull) { z.pull = !z.pull; A.play('ui'); slideDraw(false); } }
    else if (z.type === 'relay') relayClick(z.cur.x, z.cur.y);
    else if (z.type === 'mirror') mirrorClick(z.cur.x, z.cur.y);
    else if (z.type === 'fit') { if (z.held === null) { const occ = B.fitOccupancy(z.P, z.fs, -1), k = occ[z.cur.y * z.P.w + z.cur.x]; if (k >= 0) fitPick(k); } else { fitHover(z.cur.x, z.cur.y); fitPlace(); } }
    else if (z.type === 'beacon') toggleBeacon(z.cur);
  }
  function boardUndo() {
    const z = G.pz; if (!z || z.done) return;
    if (z.type === 'mend') mendUndo();
    else if (z.type === 'slide') slideUndo();
    else if (z.type === 'relay' && z.hist.length) { z.rot = z.hist.pop(); A.play('ui'); relayDraw(false); }
    else if (z.type === 'mirror' && z.hist.length) { z.ms = z.hist.pop(); A.play('ui'); mirrorDraw(false); }
    else if (z.type === 'fit' && z.hist.length) { z.fs.placed = JSON.parse(z.hist.pop()); z.held = null; A.play('ui'); fitDraw(false); }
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
    if (code === 'KeyM') { settings.muted = !settings.muted; saveSettings(); applySettings(); toast(settings.muted ? 'Sound off' : 'Sound on'); return; }
    if (modalOpen() || G.dlg) return;
    const z = G.pz;
    if (z && !G.paused && !G.keys[code]) {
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
    if (code === 'Tab' || code === 'Space' || code.indexOf('Arrow') === 0) e.preventDefault();
  });
  window.addEventListener('keyup', e => { G.keys[e.code] = false; });
  window.addEventListener('blur', () => { G.keys = {}; });
  function boardReset() {
    const z = G.pz; if (!z || z.done) return;
    if (z.type === 'mend') { mendReset(); return; }
    if (z.type === 'slide') { z.st = B.slideStart(z.P); z.vis = z.P.chunks.map((c, i) => ({ id: 'k' + i, cell: c, locked: false })); z.hist = []; z.moves = 0; z.anim = []; slideDraw(false); }
    else if (z.type === 'relay') { z.rot = B.relayStart(z.P); z.hist = []; z.moves = 0; relayDraw(false); }
    else if (z.type === 'mirror') { z.ms = B.mirrorStart(z.P); z.hist = []; z.moves = 0; mirrorDraw(false); }
    else if (z.type === 'fit') { z.fs = B.fitStart(z.P); z.held = null; z.hist = []; fitDraw(false); }
    else if (z.type === 'beacon') { z.on = z.on.map(() => false); beaconPreview(); }
    A.play('ui');
  }
  // Mouse and touch on the 3D view.
  const canvasEl = $('#scene');
  function boardCellFromEvent(e) { const p = S.pick(e.clientX, e.clientY); return p ? S.cellAt(p.x, p.z) : null; }
  canvasEl.addEventListener('pointerdown', e => {
    if (G.ret) { endReturn(); return; }
    const z = G.pz; if (!z || G.paused || modalOpen() || G.dlg) return;
    if (z.type === 'mend' && MV.inHomecoming()) { MV.skipHome(); return; }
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
    const z = G.pz; if (!z) return;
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
      <button class="btn" id="p-how">How to play</button>
      <button class="btn" id="p-opt">Options</button>
      <button class="btn" id="p-map">Back to the map</button></div>
      ${canSkip() ? '' : '<p class="dim small">Stuck? After a couple of tries (or all the hints) you can skip a puzzle.</p>'}`, { onClose: () => { G.paused = false; A.resume(); if (G.pz && (G.pz.type === 'flight' || G.pz.type === 'scan')) A.engine(true); } });
    m.querySelector('#p-res').onclick = () => closeModal();
    m.querySelector('#p-hint').onclick = () => { closeModal(); showHint(); };
    m.querySelector('#p-restart').onclick = () => { closeModal(true); G.paused = false; A.resume(); restartPuzzle(); };
    const sk = m.querySelector('#p-skip'); if (sk) sk.onclick = () => skipPuzzle();
    m.querySelector('#p-how').onclick = () => { closeModal(true); howToModal(() => { G.paused = false; togglePause(); }); };
    m.querySelector('#p-opt').onclick = () => { closeModal(true); optionsModal(() => { G.paused = false; togglePause(); }); };
    m.querySelector('#p-map').onclick = () => { closeModal(true); G.paused = false; A.resume(); if (G.dlg) endDialogueSilently(); toMap(PZ[z.id].level); };
  }
  function endDialogueSilently() { G.dlg = null; $('#dialogue').classList.add('hidden'); }
  function howToModal(after) {
    openModal(`<h2>How to play</h2>
      <p>Earth broke into 28 pieces. Every piece you bring home is a puzzle. Solve puzzles to earn stars and XP, level up your pilot, and pick skills that open new ways through.</p>
      <div class="how">
        <div><h3>◈ Mending puzzles</h3><p>Arrow keys or WASD (or click a cell in line with your tug): you drift until something stops you. Hit a piece and it drifts on. Pieces weld when their coastlines line up. <kbd>E</kbd> switches the tractor between PUSH (cyan) and PULL (amber). Point at a direction to preview the move. <kbd>Z</kbd> undo · <kbd>R</kbd> reset · <kbd>H</kbd> hint from where you are.</p>${G.pz ? '' : '<button class="btn" id="how-train">Replay flight school</button>'}</div>
        <div><h3>➤ Flying puzzles</h3><p><kbd>W</kbd>/<kbd>↑</kbd> thrust · <kbd>A</kbd><kbd>D</kbd>/<kbd>←</kbd><kbd>→</kbd> turn · <kbd>S</kbd>/<kbd>↓</kbd> retro thrusters · <kbd>E</kbd> clamp, let go or scan · <kbd>Tab</kbd> zoom out. No brakes in space: to stop, push the other way. The dotted line shows where you’ll drift.</p></div>
        <div><h3>⇄ Sliding puzzles</h3><p>Arrow keys or WASD (or click a cell in line): your tug slides until something stops it, and a chunk you hit slides on. Get every chunk into a glowing clamp. <kbd>E</kbd> switches the tractor to PULL when you have one. <kbd>Z</kbd> undo · <kbd>R</kbd> reset.</p></div>
        <div><h3>⌁ Signal and ◩ light puzzles</h3><p>Click a link to turn it, or a mirror to flip it (keyboard: arrows and <kbd>Space</kbd>). Fewer moves earn more stars.</p></div>
        <div><h3>▦ Jigsaw</h3><p>Click a piece, turn it with <kbd>Q</kbd>/<kbd>E</kbd> or right-click, and click the map to place it. Land must sit on land and ocean on ocean.</p></div>
        <div><h3>✺ Gravity puzzles</h3><p>Click pads to place up to two gravity beacons, check the preview line, then Launch.</p></div>
        <div><h3>✦ Conversations</h3><p>Pick answers with the mouse or keys <kbd>1</kbd>–<kbd>4</kbd>. Greyed-out answers need a higher skill. Wrong answers cost stars, never the game.</p></div>
        <div><h3>Stuck?</h3><p><kbd>H</kbd> shows a hint. Every failed try shows the next one. After a couple of tries you can skip a puzzle and come back later. <kbd>Esc</kbd> pauses.</p></div>
      </div>`, { cls: 'wide', onClose: after });
    const tb = $('#how-train'); if (tb) tb.onclick = () => { A.play('ui'); closeModal(true); hideAll(); startTraining(null); };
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
      <label class="opt"><span>Graphics</span><select id="o-q"><option value="high">High</option><option value="low">Fast (older computers)</option></select></label>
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
        <li><b>Four puzzle engines</b> (boards.js): zero-g sliding with momentum transfer, signal relays, light beams and a continent jigsaw. Each has a solver that finds the fewest moves, which sets the three-star target.</li>
        <li><b>Physics</b> (physics.js, flight.js): a fixed 1/120 s step, inverse-square gravity, tethers that pull only when taut, momentum-sharing collisions, slingshots and solar flares.</li>
        <li><b>The broken Earth</b> (scene.js): an icosphere split into 28 pieces with rocky edges, around a glowing core. Every texture is painted in code. No image files.</li>
        <li><b>Sound</b>: synthesized live with the Web Audio API. No audio files.</li>
        <li><b>Testing</b>: tools/verify.js solves every puzzle with the real rules: searches for the grid puzzles, an autopilot for the flying ones.</li>
      </ul>
      <h3>Credits</h3><p class="dim">Design, story, code, models, textures, music and sound: original work, generated in code. three.js r128 (MIT License). Fonts: Chakra Petch, IBM Plex Sans and IBM Plex Mono (SIL Open Font License).</p>`, { cls: 'wide' });
  }
  function levelsModal() {
    const m = openModal(`<h2>Levels</h2><p class="dim">Jump to any level. If your pilot is behind, you get a ready-made one with skills to match.</p>
      <div class="chlist">${Wd.levels.map((l, i) => `<button class="chap" data-i="${i}"><small>Level ${l.id} · ${l.puzzles.length} puzzles + bonus</small><b>${esc(l.title)}</b><span>${esc(l.blurb)}</span></button>`).join('')}</div>`, { cls: 'wide' });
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
    const z = G.pz;
    H3.level(V.level()); H3.frame(dt);
    if (G.flash > 0) { G.flash = Math.max(0, G.flash - dt * 0.8); $('#flash').style.opacity = (G.flash * 0.95).toFixed(3); }
    S.earthDim(z && z.type === 'mend' && !z.done && !G.ret ? 0.3 : 1);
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
      if (!z.done) z.t = z.T ? z.T.t : (z.t + dt);
    } else if (!z) {
      attract += dt;
      const wide = innerWidth > 900;
      if (G.scene === 'ark') {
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

  /* ---------- wiring ---------- */
  $('#press-start').addEventListener('click', begin);
  $('#loader').addEventListener('click', () => { if (G.loaded) L.finish(); });
  $('#title-menu').addEventListener('click', e => { const b = e.target.closest('button'); if (b) titleAction(b.dataset.act); });
  $('#title-menu').addEventListener('mouseover', e => { if (e.target.closest('button')) A.play('hover'); });
  $('#dialogue').addEventListener('click', e => {
    if (e.target.closest('button')) return;
    if (G.cut) { V.stop(); nextCutLine(); return; }
    if (G.brief) { if (G.pz && G.pz.waiting) G.pz.waiting = false; endBriefing(); return; }
    advanceDialogue();
  });
  $('#btn-pause').addEventListener('click', () => togglePause());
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
  $('#ark-title').onclick = () => { A.play('ui'); toTitle(); };
  window.addEventListener('resize', () => { S.resize(); L.resize(); if (H3.ready) H3.resize(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !G.noAutoPause && G.pz && !G.paused && !G.dlg) togglePause(true); });
  // Test hooks for automated checks.
  Object.assign(window.PIECES, { playCutscene, nextCutLine, endCutscene, startLevel, tick: (n, dt) => { for (let i = 0; i < n; i++) step(dt || 1 / 60); }, startPuzzle, toMap, toTitle, newGame, slideMove, mendMove, mendUndo, mendReset, relayClick, mirrorClick, fitClick, fitPick, fitRotate, fitPlace, fitHover, toggleBeacon, launchBeacon, choose, advanceDialogue, winPuzzle, endReturn, showHint, refreshEarth, startTraining, boardAction, mendHint, toArk, mendBrace, setToolTest: t => { G.toolTest = t || null; } });
  Object.defineProperty(window.PIECES, 'save', { get: () => save, configurable: true });   // tests read the live save
  boot();
})();
