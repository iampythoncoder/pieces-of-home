/* PIECES OF HOME — conversation puzzles: The Council, Moon Miners, Salvage Claim, Who Cut the Beacon?
 * Rules and facts are in puz-talk.js, spoken lines in content.js. Each puzzle is a board you work on
 * (`BOARDS` below) beside whoever is talking. Everything lives in one #talk element, made on start and
 * removed on end. Time comes only from stepTalk(dt), so pausing really pauses.
 * Loaded before main.js, which calls this once with X, its shared helpers (see the end of main.js). */
(function () {
  'use strict';
  const SG = window.SG; SG.Play = SG.Play || {};
  SG.Play.talk = function (X) {
  const { $, G, S, A, V, H3, C, esc, clamp } = X;
  const R = SG.PuzzleData.talk.rules;
  const still = {};            // id → picture of the 3D character, kept for the whole session
  let T = null;                // the running conversation, or null
  let lastFail = null;         // { id, s } of a talk that just failed: the retry skips the introduction and keeps what you found out
  const svg = (w, h, body, cls) => `<svg class="${cls || ''}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${body}</svg>`;
  const first = id => id === 'oduya' ? 'Captain Oduya' : id === 'reyes' ? 'Dr Reyes' : id === 'tomas' ? 'Tomas' : C.people[id].name.split(' ')[0];

  /* ================= FRAME ================= */
  function startTalk(def) {
    close();
    const z = G.pz, B = BOARDS[def.scene], root = document.createElement('div');
    root.id = 'talk'; root.className = 'tk-' + def.scene; root.setAttribute('role', 'group'); root.setAttribute('aria-label', def.name);
    root.innerHTML = `<header class="tk-top"><div class="tk-goal"><b>${esc(def.name)}</b><span>${esc(def.aim)}</span></div>
        <div class="tk-pat" role="img"></div><button class="btn tk-hint" data-act="hint" data-f="hint">Hint</button></header>
      <div class="tk-main"><section class="tk-say"><div class="tk-face"></div><div class="tk-words"><div class="tk-who"></div><p class="tk-text" aria-live="polite"></p><div class="tk-opts"></div><button class="tk-next hidden" data-act="next">Next</button></div></section>
      <section class="tk-board"></section></div>`;
    $('#ui').insertBefore(root, $('#hud'));
    T = { z, def, B, root, board: root.querySelector('.tk-board'), queue: [], then: null, line: null, shown: 0, full: '', timers: [], orbit: 0, patience: R.patience, max: R.patience, perks: {}, capT: 0.3, choices: null, s: {} };
    root.addEventListener('click', onClick);
    root.addEventListener('keyup', e => { if (e.code === 'Space') e.preventDefault(); });   // Space is handled on key down
    root.addEventListener('pointerdown', onDown);
    A.stopMusic(); A.startMusic('calm');
    const retry = lastFail && lastFail.id === z.id ? lastFail.s : null; lastFail = null;
    B.start(T.s, retry || {}); draw(); patience();
    if (retry) opening(); else say('intro', opening);
  }
  function close() {
    if (!T) return;
    const t = T; T = null; t.root.remove(); endDrag();
    V.stop(); if (H3.ready) H3.talking(false); A.setMusic(X.settings.music);
  }
  // Leaving by the map, a skip or a restart never calls us: notice it here.
  S.onFrame(() => { if (T && G.pz !== T.z) close(); });

  const later = (sec, f) => T.timers.push({ t: sec, f });
  function stepTalk(dt) {
    const z = G.pz, d = z.def;
    if (T) T.orbit += dt;
    const o = T ? T.orbit : 0;
    S.camOrbit({ x: d.at.x, z: d.at.z, dist: 160, yaw: 0.6 + o * 0.04, pitch: 0.35, fov: 48, ease: 2 }, dt);
    if (!T || T.z !== z || z.done) return;
    X.readPadBoard(); if (!T || G.paused) return;
    // Type out the line.
    if (T.shown < T.full.length) {
      T.shown = Math.min(T.full.length, T.shown + dt * 48);
      T.root.querySelector('.tk-text').textContent = T.full.slice(0, Math.floor(T.shown));
      if (T.shown >= T.full.length) lineDone();
    }
    const due = []; T.timers = T.timers.filter(k => { k.t -= dt; if (k.t <= 0) { due.push(k); return false; } return true; });
    for (const k of due) { if (!T || T.z !== z) return; k.f(); }
    if (!T) return;
    if (T.B.step) T.B.step(dt, T.s);
    if ((T.capT -= dt) <= 0) { T.capT = 0.12; capture(); }
  }

  /* Photograph each character once with the live 3D portrait, for the small pictures. */
  function capture() {
    const id = (T.B.cast || []).find(k => !still[k]); if (!id) { T.capT = 1e9; return; }
    if (!H3.ready) return;
    const box = T.root.querySelector('.tk-face'), cv = box.querySelector('canvas'); if (!cv || !cv.width) return;
    try {
      H3.feel('calm'); H3.show(id); H3.frame(0.001);
      const c = document.createElement('canvas'), k = Math.min(cv.width / 5, cv.height / 5.4); c.width = 200; c.height = 216;
      c.getContext('2d').drawImage(cv, (cv.width - k * 5) / 2, (cv.height - k * 5.4) / 2, k * 5, k * 5.4, 0, 0, 200, 216);
      still[id] = c.toDataURL('image/png');
    } catch (e) { still[id] = ''; }
    H3.show(T.line ? T.line.who : id);
    if (T.line && SG.Feelings) H3.feel(SG.Feelings.of(T.line.text || ''));   // back to how the speaker feels
    T.root.querySelectorAll(`[data-face="${id}"]`).forEach(el => { el.innerHTML = faceIn(id); });
  }
  const faceIn = id => still[id] ? `<img src="${still[id]}" alt="">` : X.avatar(id);
  const face = (id, cls) => `<span class="tk-pic ${cls || ''}" data-face="${id}" style="--c:${C.people[id].color}">${faceIn(id)}</span>`;
  /* A quick reaction on someone's picture (and on the big portrait if they're talking). */
  function react(id, mood) {
    const els = [...T.root.querySelectorAll(`[data-face="${id}"]`)]; if (T.line && T.line.who === id) els.push(T.root.querySelector('.tk-face'));
    for (const el of els) {
      el.classList.remove('yes', 'no', 'hm'); void el.offsetWidth; el.classList.add(mood);
      const old = el.querySelector('.tk-badge'); if (old) old.remove();
      const b = document.createElement('i'); b.className = 'tk-badge'; b.textContent = { yes: '✓', no: '✗', hm: '?' }[mood]; el.appendChild(b);
      later(1.8, () => { b.remove(); el.classList.remove(mood); });
    }
  }

  /* ================= TALKING ================= */
  function group(id) {
    const all = C.dialogues[T.def.scene], i = all.findIndex(l => l.id === id); if (i < 0) return [];
    let j = i + 1; while (j < all.length && !all[j].id) j++;
    return all.slice(i, j);
  }
  /* Play a group of lines. With `then`, the board waits until the player has read them all.
   * A single line without `then` is a remark: play goes straight on. */
  function say(id, then) {
    T.queue = group(id); T.then = then || null; T.choices = null;
    T.root.querySelector('.tk-opts').innerHTML = '';
    nextLine();
  }
  function nextLine() {
    const ln = T.queue.shift();
    if (!ln) { const f = T.then; T.then = null; lock(); if (f) f(); return; }
    T.line = ln; T.full = ln.text; T.shown = X.settings.reduce ? ln.text.length : 0;
    const p = C.people[ln.who], box = T.root.querySelector('.tk-face');
    X.showPerson(box, ln.who); box.style.setProperty('--c', p.color);
    T.root.querySelector('.tk-who').innerHTML = `<b style="color:${p.color}">${esc(p.name)}</b><span>${esc(p.role)}</span>`;
    T.root.querySelector('.tk-text').textContent = T.shown ? ln.text : '';
    T.root.querySelectorAll('.tk-pic').forEach(e => e.classList.toggle('talks', e.dataset.face === ln.who));
    X.speak(box, ln.who, ln.text);
    lock(); if (T.shown) lineDone();
  }
  const waiting = () => !!(T && (T.queue.length || T.then));
  function lock() {
    T.root.classList.toggle('locked', waiting() || !!T.choices);
    T.root.querySelector('.tk-next').classList.toggle('hidden', !waiting());
  }
  function lineDone() {
    const ln = T.line; if (!ln.choices || T.queue.length) return;
    T.choices = ln.choices.filter(c => !T.s['used_' + c.go]); T.choices.sort((a, b) => X.reqOk(b.req) - X.reqOk(a.req));   // locked ones last
    T.root.querySelector('.tk-opts').innerHTML = T.choices.map((c, k) => {
      const ok = X.reqOk(c.req), skill = c.req ? Object.keys(c.req)[0] : null;
      return `<button data-act="choose" data-v="${k}" data-f="opt${k}" ${ok ? '' : 'disabled'}><kbd>${k + 1}</kbd><span>${skill ? `<em>${esc(ok ? C.stats[skill].name : 'Needs ' + X.reqText(c.req))}</em>` : ''}${esc(c.t)}</span></button>`;
    }).join('');
    lock();
  }
  function advance() {
    if (!T) return;
    if (T.shown < T.full.length) { T.shown = T.full.length; T.root.querySelector('.tk-text').textContent = T.full; lineDone(); return; }
    if (waiting()) { V.stop(); A.play('ui'); nextLine(); }
  }
  /* The first choice: how Wren opens the talk. Skills add extra, helpful ways in. */
  function opening() { say('open'); }
  function pay(c) {   // skill XP, once per save
    const key = 'xp:' + T.def.scene + ':' + c.t.slice(0, 24);
    if (c.xp && !X.save.flags[key]) { X.save.flags[key] = true; X.addXP(c.xp, 'good call'); }
  }
  function choose(k) {
    const c = T.choices && T.choices[k]; if (!c || !X.reqOk(c.req)) return;
    A.play('choice'); T.s['used_' + c.go] = true; pay(c);
    if (c.perk) { T.perks[c.perk] = true; if (T.B.perk) T.B.perk(c.perk, T.s); }
    say(c.go, c.stay ? opening : () => T.B.begin(T.s));
  }

  /* ================= PATIENCE, MISTAKES, ENDINGS ================= */
  function patience() {
    const el = T.root.querySelector('.tk-pat'), n = Math.max(0, T.patience);
    el.setAttribute('aria-label', `Patience: ${n} of ${T.max}`);
    el.innerHTML = `<small>Patience</small>${Array.from({ length: T.max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}`;
    el.classList.toggle('low', n === 1);
  }
  const warm = () => { T.patience++; T.max++; patience(); };   // a skill that earns goodwill
  function wrong(line) {
    T.z.mistakes++; T.patience--; A.play('blocked'); patience();
    if (T.patience > 0) {
      say(line); react(T.line.who, 'no');
      if (T.patience === 1) X.toast('One more wrong answer ends this talk. Take your time: looking around is free.', 'warn');
      return;
    }
    say(line, () => say('out', () => { lastFail = { id: T.z.id, s: T.s }; X.failPuzzle('Too many wrong answers, so everyone needs a break. You keep everything you’ve found out.'); }));
    react(T.line.who, 'no');
  }
  function win() { say('win', () => { close(); X.winPuzzle(); }); }
  function hints(list) { if (T.z.def.hints !== list) { T.z.def.hints = list; T.z.hintIdx = 0; } }

  /* ================= INPUT ================= */
  const SEL = '[data-f]:not(:disabled):not([aria-disabled="true"])';
  function items() {
    const scope = T.choices ? T.root.querySelector('.tk-opts') : T.root;
    return [...scope.querySelectorAll(SEL)].filter(e => e.offsetParent !== null || e.getClientRects().length);
  }
  function focusOn(f) { const e = T && T.root.querySelector(`[data-f="${f}"]`); if (e) e.focus({ preventScroll: true }); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); }
  function nav(d) {
    if (waiting()) return;
    const all = items(), cur = document.activeElement;
    if (!all.includes(cur)) { const f = all.find(e => !e.closest('.tk-top')) || all[0]; if (f) { f.focus({ preventScroll: true }); f.scrollIntoView({ block: 'nearest' }); } return; }
    if (cur.dataset.slide && (d === 1 || d === 3)) { T.B.slide(cur.dataset.slide, d === 1 ? 1 : -1, T.s); return; }
    const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2, DX = [0, 1, 0, -1][d], DY = [-1, 0, 1, 0][d];
    let best = null, bs = Infinity;
    for (const e of all) {
      if (e === cur) continue;
      const r = e.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      const along = dx * DX + dy * DY, off = Math.abs(dx * DY) + Math.abs(dy * DX);
      if (along > 4 && along + off * 2 < bs) { bs = along + off * 2; best = e; }
    }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); A.play('hover'); }
  }
  function press() {
    if (!T) return;
    if (waiting() || (T.shown < T.full.length && T.line.choices)) { advance(); return; }
    const e = document.activeElement;
    if (e && T.root.contains(e) && e.dataset.f && items().includes(e)) e.click(); else nav(2);
  }
  X.on.talk = {
    key(code, e) {
      if (!T) return false;
      if (code === 'Enter' || code === 'Space' || code === 'KeyE') { if (!e.repeat) press(); return true; }
      if (code === 'Tab') { const all = items(), i = all.indexOf(document.activeElement); if (!waiting() && all.length) focusOn(all[(i + (e.shiftKey ? all.length - 1 + (i < 0 ? 1 : 0) : 1)) % all.length].dataset.f); return true; }
      if (/^Digit[1-9]$/.test(code) && T.choices) { choose(+code.slice(5) - 1); return true; }
      if (code in X.DIRKEY) { nav(X.DIRKEY[code]); return true; }
      return false;
    },
    dir(d) { if (T) nav(d); return true; },
    action() { press(); return true; },
    undo() { return true; },
    reset() { return true; },
  };
  function onClick(e) {
    if (!T || G.paused) return;
    const b = e.target.closest('[data-act]');
    if (b && b.dataset.act === 'hint') { X.showHint(); return; }
    if (waiting() || (T.shown < T.full.length && T.line.choices)) { advance(); return; }
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    if (b.dataset.act === 'choose') { choose(+b.dataset.v); return; }
    if (T.choices || T.justDragged) return;
    T.B.act(b.dataset.act, b.dataset.v, T.s);
  }
  /* Dragging: [data-slide] is a slider; [data-drag] can be dropped on a [data-drop]. A plain click does the same job. */
  let drag = null;
  function onDown(e) {
    if (!T || waiting() || T.choices || G.paused || e.button) return;
    T.justDragged = false;
    const s = e.target.closest('[data-slide]'), d = e.target.closest('[data-drag]');
    if (s) { drag = { slide: s.dataset.slide, rect: s.querySelector('.tk-track').getBoundingClientRect() }; slideTo(e); s.focus({ preventScroll: true }); e.preventDefault(); }
    else if (d && d.getAttribute('aria-disabled') !== 'true') drag = { v: d.dataset.drag, el: d, x: e.clientX, y: e.clientY, ghost: null };
    else return;
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', endDrag);
  }
  const slideTo = e => T.B.slideTo(drag.slide, clamp((e.clientX - drag.rect.left) / drag.rect.width, 0, 1), T.s);
  function onMove(e) {
    if (!drag || !T) return endDrag();
    if (drag.slide) { slideTo(e); return; }
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return;
      const r = drag.el.getBoundingClientRect(), g = drag.ghost = drag.el.cloneNode(true);
      g.className += ' tk-ghost'; g.removeAttribute('data-f'); g.style.width = r.width + 'px'; g.style.height = r.height + 'px'; T.root.appendChild(g);
      drag.dx = r.left - drag.x; drag.dy = r.top - drag.y; T.root.classList.add('dragging');
    }
    drag.ghost.style.transform = `translate(${e.clientX + drag.dx}px, ${e.clientY + drag.dy}px)`;
    const over = dropAt(e); T.root.querySelectorAll('.over').forEach(x => x.classList.remove('over')); if (over) over.classList.add('over');
  }
  const dropAt = e => { const el = document.elementFromPoint(e.clientX, e.clientY), t = el && el.closest('[data-drop]'); return t && t !== drag.el ? t : null; };
  function onUp(e) {
    const d = drag, t = d && d.ghost && T ? dropAt(e) : null, moved = d && d.ghost; endDrag();
    if (moved && T) { T.justDragged = true; setTimeout(() => { if (T) T.justDragged = false; }, 0); if (t) T.B.drop(d.v, t.dataset.drop, T.s); }
  }
  function endDrag() {
    if (drag && drag.ghost) drag.ghost.remove(); drag = null;
    window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', endDrag);
    if (T) { T.root.classList.remove('dragging'); T.root.querySelectorAll('.over').forEach(x => x.classList.remove('over')); }
  }
  /* Redraw the board, keeping keyboard focus and scroll where they were. */
  function draw(focus) {
    const a = document.activeElement, f = focus || (a && T.root.contains(a) && a.dataset.f), top = T.board.scrollTop;
    T.board.innerHTML = T.B.html(T.s);
    if (T.B.after) T.B.after(T.s, T.board);
    T.board.scrollTop = top; if (f) focusOn(f);
  }
  const slider = (id, label, k, text) => `<div class="tk-slider" data-slide="${id}" data-f="${id}" role="slider" tabindex="0" aria-label="${esc(label)}" aria-valuetext="${esc(text)}"><div class="tk-track"><i style="left:${(k * 100).toFixed(2)}%"></i></div></div>`;
  const setSlider = (id, k, text) => { const e = T.board.querySelector(`[data-slide="${id}"]`); if (e) { e.querySelector('i').style.left = (k * 100).toFixed(2) + '%'; e.setAttribute('aria-valuetext', text); } };

  /* ================= 1. THE COUNCIL: a map, four needs, cross places off ================= */
  const MAP = { lon0: -135, lon1: 62, lat0: -38, lat1: 70 };
  const mx = lon => (lon - MAP.lon0) / (MAP.lon1 - MAP.lon0) * 100, my = lat => (MAP.lat1 - lat) / (MAP.lat1 - MAP.lat0) * 100;
  const earth = () => { try { return S.kit().canv.earth; } catch (e) { return null; } };
  function patch(cv, lon0, lat0, lon1, lat1) {
    const src = earth(), g = cv && cv.getContext('2d'); if (!src || !g) return;
    const k = src.width / 360; g.imageSmoothingQuality = 'high';
    g.drawImage(src, (lon0 + 180) * k, (90 - lat1) * k, (lon1 - lon0) * k, (lat1 - lat0) * k, 0, 0, cv.width, cv.height);
  }
  const council = {
    cast: ['tomas', 'pip', 'reyes', 'oduya'],
    start(s, old) { s.st = R.council.init(); s.need = old.need || {}; s.pick = null; },
    perk(p, s) { if (p === 'all') this.cast.forEach(k => { s.need[k] = true; }); },
    begin(s) { draw(); if (this.heard(s)) say('ready'); },
    heard: s => council.cast.every(k => s.need[k]),
    html(s) {
      const W = R.council, left = W.left(s.st), all = this.heard(s), end = W.done(s.st), r = s.pick && W.regions[s.pick], out = s.pick && s.st.out[s.pick];
      const pts = p => p.map(q => `${(mx(q[0]) * 10).toFixed(1)},${(my(q[1]) * 5.48).toFixed(1)}`).join(' ');
      const pin = (cls, at, inner) => `<${cls === 'home' ? 'span' : 'button'} class="tk-pin ${cls}" style="left:${mx(at[0]).toFixed(2)}%;top:${my(at[1]).toFixed(2)}%" ${inner}`;
      const map = `<div class="tk-map"><canvas width="1200" height="658"></canvas>${svg(1000, 548,
        W.restored.map(p => `<polygon class="home" points="${pts(p.poly)}"/>`).join('') +
        Object.keys(W.regions).map(k => `<polygon class="reg ${s.st.out[k] ? 'out' : ''} ${s.pick === k ? 'on' : ''}" data-act="pick" data-v="${k}" points="${pts(W.regions[k].poly)}"/>`).join(''))}
        ${W.restored.map(p => pin('home', p.at, `>${esc(p.name)}</span>`)).join('')}
        ${Object.keys(W.regions).map(k => pin(`reg ${s.st.out[k] ? 'out' : ''} ${s.pick === k ? 'on' : ''}`, W.regions[k].at, `data-act="pick" data-v="${k}" data-f="r_${k}" aria-label="${esc(W.regions[k].name)}${s.st.out[k] ? ', crossed off' : ''}${W.touches(k) ? ', borders a blue piece' : ', borders nothing blue'}">${s.st.out[k] ? '✗ ' : ''}${esc(W.regions[k].name)}</button>`)).join('')}
        <span class="tk-key"><i></i>Already restored</span><span class="tk-left">${left.length} left</span></div>`;
      const row = (icon, name, t) => `<li><b>${icon} ${name}</b><span>${esc(t)}</span></li>`;
      const card = r ? `<div class="tk-card"><canvas width="560" height="150"></canvas><h3>${esc(r.name)}</h3><ul>${row('▦', 'Soil', r.text.soil)}${row('≈', 'Rivers', r.text.river)}${row('▬', 'Ground', r.text.flat)}${row('⬡', 'Edges', 'Look at the map')}</ul>
        ${out ? `<p class="tk-verdict">Crossed off: fails ${esc(first(out))}’s need</p>` : end ? `<button class="btn go" data-act="propose" data-f="propose">Propose the ${esc(r.name)}</button>` : `<p class="dim">${all ? 'Whose need does it fail? Tap that person below.' : 'First, ask all four people what they need.'}</p>`}</div>`
        : `<div class="tk-card empty"><p>${all ? 'Pick a place on the map to read its card.' : 'Start by asking each person below what they need.'}</p></div>`;
      const can = r && !out && all && !end;
      const people = this.cast.map(k => `<button class="tk-member ${s.need[k] ? 'known' : ''} ${can ? 'can' : ''}" data-act="member" data-v="${k}" data-f="m_${k}" style="--c:${C.people[k].color}">${face(k)}<span class="tk-need"><b>${esc(first(k))}</b>${s.need[k] ? `<span>${esc(W.needs[k].card)}</span>` : '<span class="ask">Ask what they need</span>'}</span>${can ? `<em>✗ ${esc(r.name)} fails this</em>` : ''}<span class="tk-ruled">${Object.keys(s.st.out).filter(q => s.st.out[q] === k).map(q => `<i>${esc(W.regions[q].name)}</i>`).join('')}</span></button>`).join('');
      return `<div class="tk-row">${map}${card}</div><div class="tk-people">${people}</div>`;
    },
    after(s, el) {
      patch(el.querySelector('.tk-map canvas'), MAP.lon0, MAP.lat0, MAP.lon1, MAP.lat1);
      if (s.pick) { const [lo, la] = R.council.regions[s.pick].at, cv = el.querySelector('.tk-card canvas'); patch(cv, lo - 14, la - 3.75, lo + 14, la + 3.75); }
    },
    act(a, v, s) {
      const W = R.council;
      if (a === 'pick') { s.pick = v; A.play('ui'); draw(); return; }
      if (a === 'propose') { A.play('saved'); this.cast.forEach((k, i) => later(0.25 * i, () => react(k, 'yes'))); win(); return; }
      if (a !== 'member') return;
      if (!s.need[v]) {
        s.need[v] = true; A.play('choice'); draw();
        if (this.heard(s)) say('need_' + v, () => say('ready')); else say('need_' + v);
        react(v, 'yes'); return;
      }
      if (!this.heard(s)) { say('need_' + v); return; }
      if (W.done(s.st)) return;
      if (!s.pick || s.st.out[s.pick]) { say('need_' + v); X.toast('Pick a place that isn’t crossed off, then say whose need it fails.'); return; }
      const res = W.play(s.st, { r: s.pick, who: v });
      if (res.ok === null) { say(res.line); return; }
      if (!res.ok) { wrong(res.line); return; }
      A.play('cell');
      if (W.done(s.st)) { s.pick = W.left(s.st)[0]; draw(); say(res.line, () => { say('last'); focusOn('propose'); }); }
      else { draw(); say(res.line); }
      react(v, 'yes');
    },
  };

  /* ================= 2. MOON MINERS: three small experiments ================= */
  const miners = {
    cast: ['bram'],
    start(s, old) { s.day = 0.4; s.top = {}; s.ans = 0; s.best = old.best || []; s.watch = null; s.shape = 0; s.pick = []; s.tried = old.tried || {}; s.phase = 0; },
    perk(p, s) { if (p === 'warm') warm(); if (p === 'free') s.pick = ['rain']; },
    begin(s) { s.st = R.miners.init({ free: T.perks.free }); s.phase = 1; for (const k of R.miners.order) s.top[k] = -999; this.swept(s, s.day); draw(); say('q1'); },
    swept(s, d) { for (const k of R.miners.order) s.top[k] = Math.max(s.top[k], R.miners.temp(R.miners.craters[k], d)); },
    dots(s) { const n = s.st ? s.st.last : 3; return `<div class="tk-steps">${Array.from({ length: n }, (_, i) => `<i class="${s.phase > i + 1 ? 'done' : s.phase === i + 1 ? 'on' : ''}">${i + 1}</i>`).join('')}<span>${['Bram’s hangar', 'Find the ice', 'Call home', 'The scrubbers'][s.phase]}</span></div>`; },
    html(s) {
      if (!s.phase) return `<div class="tk-wait">${this.dots(s)}${svg(400, 220, this.rock(), 'tk-rock')}<p class="dim">One piece of Earth, parked in a hangar on the Moon.</p></div>`;
      return `<div class="tk-lab">${this.dots(s)}${s.phase === 1 ? this.iceHtml(s) : s.phase === 2 ? this.pingHtml(s) : this.wearHtml(s)}</div>`;
    },
    rock: () => `<defs><linearGradient id="tkg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fae6a"/><stop offset=".22" stop-color="#4a7f56"/><stop offset=".24" stop-color="#9b7b56"/><stop offset=".6" stop-color="#6d4f38"/><stop offset="1" stop-color="#e0672a"/></linearGradient></defs><path d="M20 206h360" stroke="#5a6b80" stroke-width="3"/><path d="M92 62l64-24 78 10 66-14 28 52-18 58-46 50-70 6-68-14-40-62z" fill="url(#tkg)" stroke="#d8e6f2" stroke-opacity=".35"/><path d="M60 206l40-50M340 206l-34-44" stroke="#9fd3ff" stroke-width="5"/>`,
    /* --- 1: craters and the Sun --- */
    crater(k, day) {
      // Side view, true angles: the shadow line leaves the rim at the Sun's height.
      const c = R.miners.craters[k], cx = 90, r = 62, y0 = 78, dep = c.ratio * 2 * r, e = R.miners.sun(c.lat, day), t = Math.tan(Math.max(0, e) * Math.PI / 180);
      const y = x => dep * (1 - Math.pow((x - cx) / r, 2)), left = clamp(7.35 - day, 0, 0.7) / 0.7;   // morning: Sun on the left
      let floor = '', L = null, Rr = null;
      for (let i = 0; i <= 40; i++) { const x = cx - r + i / 40 * 2 * r; floor += `L${x.toFixed(1)} ${(y0 + y(x)).toFixed(1)}`; }
      const ground = `M0 ${y0}L${cx - r} ${y0}${floor}L180 ${y0}V130H0Z`;
      const shade = dir => {
        const top = [], bot = []; let end = dir > 0 ? cx - r : cx + r;
        for (let i = 0; i <= 40; i++) { const u = i / 40 * 2 * r, x = dir > 0 ? cx - r + u : cx + r - u, ray = u * t; if (y(x) >= ray - 0.01) { end = x; top.push(`${x.toFixed(1)} ${(y0 + ray).toFixed(1)}`); bot.push(`${x.toFixed(1)} ${(y0 + y(x)).toFixed(1)}`); } else if (i > 0) break; }
        return { d: top.length > 1 ? 'M' + top.concat(bot.slice().reverse()).join('L') + 'Z' : '', floor: 'M' + bot.join('L') };
      };
      const night = e <= 0, sun = (dir, op) => { if (night || op <= 0) return ''; const a = e * Math.PI / 180, d = 74, sx = cx - dir * Math.cos(a) * d, sy = y0 - 4 - Math.sin(a) * d * 0.9; return `<g opacity="${op.toFixed(2)}"><circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="8" fill="#ffe08a"/><path d="M${sx.toFixed(1)} ${sy.toFixed(1)}L${(cx - dir * r * 0.2 + dir * 14).toFixed(1)} ${(y0 + Math.min(dep, 14)).toFixed(1)}" stroke="#ffe08a" stroke-opacity=".35" stroke-width="2" stroke-dasharray="4 4"/></g>`; };
      if (!night) { L = shade(1); Rr = shade(-1); }
      return `<rect width="180" height="130" fill="#050811"/>${sun(1, left)}${sun(-1, 1 - left)}<path d="${ground}" fill="${night ? '#1c222c' : '#74777d'}"/>${night ? '' : `<path d="M0 ${y0}L${cx - r} ${y0}${floor}L180 ${y0}" fill="none" stroke="#fff0c0" stroke-width="5"/>${[[L, left], [Rr, 1 - left]].map(q => `<g opacity="${q[1].toFixed(2)}"><path d="${q[0].d}" fill="#27457a" opacity=".55"/><path d="${q[0].floor}" fill="none" stroke="#0d1526" stroke-width="6"/></g>`).join('')}`}`;
    },
    dayText: d => d < 14 ? (d < 6.5 ? 'Morning' : d <= 7.5 ? 'Noon' : 'Afternoon') : 'Night',
    ices(s, k) { const t = R.miners.temp(R.miners.craters[k], s.day), m = s.top[k]; const show = x => x > R.miners.iceMax ? `<b class="hot">${x > 0 ? '+' : '−'}${Math.abs(x)} °C</b>` : '<b class="cold">below −160 °C</b>'; return `Now ${show(t)}<br>Warmest ${show(m)}`; },
    /* Where the craters are, and how sunlight reaches them. */
    globe: () => svg(330, 190, `<circle cx="120" cy="96" r="84" fill="#8b8e95"/><path d="M120 12a84 84 0 0 0 0 168a60 84 0 0 1 0-168" fill="#3a3f4a"/><path d="M36 96H204" stroke="#fff" stroke-opacity=".35" stroke-dasharray="4 5"/>${[40, 78, 116, 152].map(y => `<path d="M322 ${y}H236m9-6l-9 6 9 6" fill="none" stroke="#ffe08a" stroke-width="2.5"/>`).join('')}<text x="284" y="22">Sunlight</text>${R.miners.order.map(k => { const c = R.miners.craters[k], a = c.lat * Math.PI / 180, x = 120 + Math.cos(a) * 84, y = 96 - Math.sin(a) * 84; return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="${c.ratio > 0.1 ? '#5ef0ff' : '#ffb35e'}" stroke="#04080f" stroke-width="1.5"/>`; }).join('')}<text x="120" y="112">Equator</text><text x="96" y="34">Pole</text>`),
    iceHtml(s) {
      return `<h3>Which crater floor stays cold enough for ice?</h3><p class="tk-rule">Ice only lasts below <b class="cold">−160 °C</b>. Move the Sun through a whole Moon month and watch each floor.</p>
        <div class="tk-craters">${R.miners.order.map(k => { const c = R.miners.craters[k]; return `<div class="tk-crater"><b>${esc(c.name)}</b><small>${esc(c.sub)}</small><div data-pic="${k}">${svg(180, 130, this.crater(k, s.day))}</div><p data-temp="${k}">${this.ices(s, k)}</p><button class="btn" data-act="drill" data-v="${k}" data-f="d_${k}" aria-label="Drill here: ${esc(c.name)}, ${esc(c.sub)}">Drill here</button></div>`; }).join('')}</div>
        <div class="tk-sky"><div class="tk-globe">${this.globe()}<small>The five craters on the Moon</small></div><div class="tk-sunbar"><span data-day>Day ${Math.floor(s.day) + 1} · ${this.dayText(s.day)}</span>${slider('sun', 'Move the Sun', s.day / 28, 'Day ' + (Math.floor(s.day) + 1))}<p class="dim">Drag the Sun, or use ← and →. In each picture, yellow ground is lit and dark ground is in shadow.</p></div></div>`;
    },
    setDay(s, d) {
      const from = s.day, to = clamp(d, 0, 28), n = Math.max(1, Math.ceil(Math.abs(to - from) / 0.25));
      for (let i = 1; i <= n; i++) this.swept(s, from + (to - from) * i / n);   // a fast drag still passes noon
      s.day = to;
      for (const k of R.miners.order) { T.board.querySelector(`[data-pic="${k}"]`).innerHTML = svg(180, 130, this.crater(k, to)); T.board.querySelector(`[data-temp="${k}"]`).innerHTML = this.ices(s, k); }
      const txt = `Day ${Math.min(28, Math.floor(to) + 1)} · ${this.dayText(to)}`; T.board.querySelector('[data-day]').textContent = txt; setSlider('sun', to / 28, txt);
    },
    /* --- 2: time a radio ping --- */
    pingHtml(s) {
      const w = s.watch, d = R.miners.dial;
      return `<h3>How long until Bram’s sister hears him?</h3><p class="tk-rule">Send a ping. It flies to the Ark, bounces off, and comes back. Stop the clock when the echo lands.</p>
        <div class="tk-radio">${svg(600, 170, `<circle cx="70" cy="90" r="34" fill="#a7a9ad"/><circle cx="58" cy="80" r="7" fill="#85878d"/><circle cx="82" cy="100" r="9" fill="#85878d"/><circle cx="76" cy="72" r="4" fill="#85878d"/><path d="M104 90H496" stroke="#4a5a70" stroke-dasharray="3 9" stroke-width="2"/><circle cx="548" cy="96" r="46" fill="#2b6cb0"/><path d="M520 74q16-16 34-10l10 16-20 12-14 22-16-14zM566 110l18-8 2 16-14 12z" fill="#5fae6a"/><path d="M478 74h22v32h-22zM468 86h42" stroke="#ffd166" stroke-width="4" fill="#24304f"/><text x="70" y="150">Bram, on the Moon</text><text x="500" y="164">The Ark, near Earth</text><text x="300" y="116" class="far">384,400 km</text><g data-ping opacity="0"><circle r="16" fill="#5ef0ff" opacity=".25"/><circle r="6" fill="#dffcff"/></g>`)}</div>
        <div class="tk-clock"><button class="btn go big" data-act="ping" data-f="ping">${w ? 'STOP' : 'Send ping'}</button><output data-clock>${(w ? w.t : s.best.length ? s.best[s.best.length - 1] : 0).toFixed(2)} s</output><div class="tk-laps" data-laps>${s.best.length ? 'Your times: ' + s.best.slice(-4).map(t => t.toFixed(2) + ' s').join(' · ') : 'No times yet. Ping as often as you like.'}</div></div>
        <div class="tk-answer"><label>She hears him after</label><button class="btn" data-act="dial" data-v="-1" data-f="dn" aria-label="Less">−</button>${slider('ans', 'Your answer in seconds', (s.ans - d.min) / (d.max - d.min), s.ans.toFixed(1) + ' seconds')}<button class="btn" data-act="dial" data-v="1" data-f="up" aria-label="More">+</button><output data-ans>${s.ans.toFixed(1)} s</output><button class="btn go" data-act="tell" data-f="tell">Tell Bram</button></div>`;
    },
    setAns(s, v) { s.ans = Math.round(clamp(v, 0, 10) * 10) / 10; T.board.querySelector('[data-ans]').textContent = s.ans.toFixed(1) + ' s'; setSlider('ans', s.ans / 10, s.ans.toFixed(1) + ' seconds'); },
    /* --- 3: what scrubs a crater away --- */
    profile(k) {   // k: how much of the crater is left, 1..0
      let d = 'M0 90'; for (let i = 0; i <= 60; i++) { const x = i / 60 * 400, u = (x - 200) / 100, bowl = Math.abs(u) < 1 ? 52 * (1 - u * u) : 0, rim = 13 * Math.exp(-Math.pow((Math.abs(u) - 1.06) / 0.16, 2)); d += `L${x.toFixed(1)} ${(90 + (bowl - rim) * k).toFixed(1)}`; } return d + 'V170H0Z';
    },
    wearHtml(s) {
      const F = R.miners.forces, on = s.run;
      return `<h3>What scrubs Earth’s craters away?</h3><p class="tk-rule">Run one thing at a time for 100 million years and watch the crater. Then choose the three that wear it down.</p>
        <div class="tk-dirt">${svg(400, 170, `<rect width="400" height="170" fill="#0b1626"/><path d="M0 90H400" stroke="#5a6b80" stroke-dasharray="3 6"/><path data-prof d="${this.profile(1 - s.shape)}" fill="#8a6a4a" stroke="#c9a77c" stroke-width="2" vector-effect="non-scaling-stroke"/>`).replace('<svg', '<svg preserveAspectRatio="none"')}<span data-age>${on ? '' : 'A fresh crater, 5 km wide'}</span></div>
        <div class="tk-forces">${Object.keys(F).map(k => `<div class="tk-force ${s.pick.includes(k) ? 'on' : ''} ${on && on.k === k ? 'run' : ''}"><b><i>${F[k].icon}</i>${esc(F[k].name)}</b><small>${s.tried[k] ? F[k].wear ? 'Wears it down' : 'No change' : 'Not tried'}</small><button class="btn" data-act="run" data-v="${k}" data-f="t_${k}" aria-label="Run ${esc(F[k].name)}">Run</button><button class="btn star" data-act="force" data-v="${k}" data-f="p_${k}" aria-pressed="${s.pick.includes(k)}" aria-label="Choose ${esc(F[k].name)}">${s.st.free === k ? '★ From Bram' : s.pick.includes(k) ? '★ Chosen' : 'Choose'}</button></div>`).join('')}</div>
        <button class="btn go" data-act="scrub" data-f="scrub" ${s.pick.length === 3 ? '' : 'disabled'}>${s.pick.length === 3 ? 'Those three' : `Choose three (${s.pick.length} of 3)`}</button>`;
    },
    step(dt, s) {
      if (s.phase === 2 && s.watch) {
        s.watch.t += dt; const one = R.miners.oneWay, t = s.watch.t, g = T.board.querySelector('[data-ping]');
        const k = t < one ? t / one : t < one * 2 ? 2 - t / one : -1;
        if (g) { g.setAttribute('opacity', k >= 0 ? 1 : 0); if (k >= 0) g.setAttribute('transform', `translate(${(104 + k * 374).toFixed(1)} 90)`); }
        T.board.querySelector('[data-clock]').textContent = t.toFixed(2) + ' s';
        if (!s.watch.far && t >= one) { s.watch.far = true; A.play('gate', 0.3); }
        if (!s.watch.back && t >= one * 2) { s.watch.back = true; A.play('dock'); T.board.querySelector('.tk-radio').classList.add('back'); }
        if (t > 9) { s.watch = null; draw(); X.toast('The echo came back a while ago. Press STOP as soon as it lands.'); }
      }
      if (s.phase === 3 && s.run) {
        const q = s.run; q.t += dt; const k = clamp(q.t / 2, 0, 1); s.shape = R.miners.forces[q.k].wear * k;
        T.board.querySelector('[data-prof]').setAttribute('d', this.profile(1 - s.shape)); T.board.querySelector('[data-age]').textContent = `${R.miners.forces[q.k].name}: ${Math.round(k * 100)} million years`;
        if (k >= 1 && !q.end) { q.end = true; s.tried[q.k] = true; A.play(s.shape ? 'cell' : 'ui'); T.board.querySelector('[data-age]').textContent = s.shape ? `${R.miners.forces[q.k].name}: the crater is wearing away` : `${R.miners.forces[q.k].name}: hardly any change`; }
        if (q.t > 3.2) { s.run = null; s.shape = 0; draw(); }
      }
    },
    slide(id, d, s) { if (id === 'sun') this.setDay(s, s.day + d * 0.5); else this.setAns(s, s.ans + d * 0.1); A.play('hover'); },
    slideTo(id, k, s) { if (id === 'sun') this.setDay(s, k * 28); else this.setAns(s, k * 10); },
    answer(s, m) {
      const was = s.st.round, res = R.miners.play(s.st, m);
      if (!res.ok) { wrong(res.line); return; }
      A.play('saved'); s.watch = null; s.run = null;
      say(res.line, () => {
        if (R.miners.done(s.st)) { s.phase = 4; win(); return; }
        s.phase = was + 1; hints(T.def['hints' + s.phase]); draw(); T.board.scrollTop = 0; say('q' + s.phase);
      });
      react('bram', 'yes');
    },
    act(a, v, s) {
      if (a === 'drill') this.answer(s, v);
      else if (a === 'dial') { this.setAns(s, s.ans + v * 0.1); A.play('hover'); }
      else if (a === 'tell') this.answer(s, s.ans);
      else if (a === 'ping') {
        if (!s.watch) { s.watch = { t: 0 }; A.play('gate', 0.8); draw(); return; }
        const t = s.watch.t, early = !s.watch.back; s.watch = null; A.play('ui');
        if (early) X.toast('Stopped before the echo got back. Send another ping.'); else s.best.push(t);
        draw();
      }
      else if (a === 'run') { s.run = { k: v, t: 0 }; s.shape = 0; A.play('burn'); draw(); }
      else if (a === 'force') { if (v === s.st.free) { X.toast('Bram gave you that one: rain and rivers.'); return; } const i = s.pick.indexOf(v); if (i >= 0) s.pick.splice(i, 1); else if (s.pick.length < 3) s.pick.push(v); else { X.toast('Three is enough. Tap a chosen one to swap it.'); return; } A.play('ui'); draw(); }
      else if (a === 'scrub') this.answer(s, s.pick.slice());
    },
  };

  /* ================= 3. SALVAGE CLAIM: a test bench and a notebook ================= */
  const ROCK = {
    granite: ['#c9b8a8', '<circle cx="22" cy="24" r="3" fill="#8a7a70"/><circle cx="38" cy="32" r="4" fill="#efe6dc"/><circle cx="30" cy="42" r="3" fill="#5c5350"/>'], basalt: ['#33363d', '<path d="M18 30l14-8M28 44l16-6" stroke="#4b505a" stroke-width="2"/>'],
    lead: ['#b9c4d2', '<path d="M18 20h12v12H18zM32 28h13v13H32zM22 36h9v9h-9z" fill="#e8eff7" stroke="#8593a5"/>'], beads: ['#8a7a66', '<circle cx="22" cy="26" r="4" fill="#b7a78f"/><circle cx="36" cy="24" r="3" fill="#b7a78f"/><circle cx="32" cy="38" r="5" fill="#b7a78f"/><circle cx="44" cy="36" r="3" fill="#b7a78f"/>'],
    iron: ['#6f625a', '<path d="M20 26q10-8 22-2" stroke="#8f8078" stroke-width="3" fill="none"/>'], ice: ['#dcefff', '<path d="M22 22l8 20M36 20l-4 24" stroke="#fff" stroke-width="2"/>'],
  };
  const LENS = {
    granite: '<rect width="80" height="80" fill="#cdbfb2"/><path d="M0 20l24-20 20 24-18 22zM44 24L80 8v36l-22 8zM26 46l32 6-8 28H14z" fill="#efe6dc"/><path d="M58 52l22-8v30l-30 6zM0 24l26 22L10 70 0 66z" fill="#8f7f78"/><circle cx="46" cy="44" r="6" fill="#3d3836"/>',
    basalt: '<rect width="80" height="80" fill="#26292f"/>' + Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 37) % 80}" cy="${(i * 53) % 80}" r="1.6" fill="${i % 3 ? '#454b55' : '#6d7480'}"/>`).join(''),
    lead: '<rect width="80" height="80" fill="#8d9aab"/><path d="M4 6h26v26H4zM36 14h30v30H36zM10 42h22v22H10zM42 52h20v20H42z" fill="#dbe6f2" stroke="#5f6d80" stroke-width="2"/>',
    beads: '<rect width="80" height="80" fill="#6b5d4c"/>' + [[16, 18, 10], [44, 14, 7], [64, 34, 12], [30, 44, 13], [54, 62, 9], [12, 66, 8]].map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="${q[2]}" fill="#b9a88e" stroke="#4a3f33" stroke-width="2"/>`).join(''),
    iron: '<rect width="80" height="80" fill="#8b9097"/>' + [-40, -20, 0, 20, 40, 60].map(k => `<path d="M${k} 0l60 80M${k + 60} 0l-60 80" stroke="${k % 40 ? '#d5dae0' : '#5c6168'}" stroke-width="5"/>`).join('') + '<path d="M0 26h80M0 58h80" stroke="#c4c9cf" stroke-width="4"/>',
    ice: '<rect width="80" height="80" fill="#bfe0f7"/>' + [[18, 20, 6], [40, 34, 9], [62, 18, 4], [26, 58, 5], [58, 60, 8]].map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="${q[2]}" fill="none" stroke="#fff" stroke-width="2.5"/>`).join(''),
  };
  const salvage = {
    cast: ['marlo'],
    start(s, old) { s.seen = old.seen || {}; s.hold = 'shard'; s.last = {}; s.st = null; },
    perk(p) { if (p === 'tow') warm(); },
    begin(s) { s.free = true; draw('s_shard'); },
    rock: k => { const [c, d] = ROCK[R.salvage.samples[k].look]; return svg(60, 60, `<path d="M12 24l12-12 18 2 10 16-6 16-18 6-14-8z" fill="${c}" stroke="#dfe9f5" stroke-opacity=".5" stroke-width="1.5"/>${d}`); },
    val(k, c) { const m = R.salvage.samples[k]; return c === 'g' ? m.g + ' g' : c === 'ml' ? m.ml + ' mL' : c === 'dens' ? R.salvage.density(m).toFixed(1) + ' g' : c === 'mag' ? R.salvage.magText[m.mag] : m.lens; },
    know: (s, k, c) => c === 'dens' ? s.seen[k + 'g'] && s.seen[k + 'ml'] : s.seen[k + c],
    html(s) {
      const Q = R.salvage, L = s.last, m = k => Q.samples[k], on = c => L.c === c ? 'live' : '', q = s.st && !Q.done(s.st) && Q.ask(s.st), nm = L.k ? m(L.k).name : '';
      const tool = (c, name, pic, out) => `<button class="tk-tool ${on(c)}" data-act="test" data-v="${c}" data-drop="${c}" data-f="t_${c}" aria-label="${esc(name)}: test ${esc(m(s.hold).name)}"><b>${name}</b>${pic}<span>${L.c === c ? esc(out) : 'Drop a rock here'}</span></button>`;
      const g = L.c === 'g' ? m(L.k).g : 0, ml = L.c === 'ml' ? m(L.k).ml : 0, mag = L.c === 'mag' ? m(L.k).mag : 0, put = c => L.c === c ? `<g transform="translate(${c === 'g' ? '30 14' : c === 'ml' ? '30 40' : '26 44'}) scale(.66)" class="put ${c === 'mag' ? 'm' + mag : ''}">${this.rock(L.k).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>` : '';
      const lift = ml * 0.16;
      const tools = tool('g', 'Scale', svg(100, 100, `${put('g')}<path d="M18 54h64l-6 8H24z" fill="#8fa3b8"/><rect x="26" y="62" width="48" height="26" rx="4" fill="#24304a"/><text x="50" y="80">${g ? g + ' g' : '0 g'}</text>`), `${nm}: ${g} g`)
        + tool('ml', 'Water jar', svg(100, 100, `<rect x="24" y="${(62 - lift).toFixed(1)}" width="52" height="${(28 + lift).toFixed(1)}" fill="#3a8fd6" opacity=".7"/>${put('ml')}<path d="M24 10v80h52V10" fill="none" stroke="#cfe3f5" stroke-width="3"/><path d="M66 62h10M66 46h10M66 30h10" stroke="#cfe3f5" stroke-width="2"/>`), `${nm}: pushes up ${ml} mL`)
        + tool('mag', 'Magnet', svg(100, 100, `<path d="M28 8v18a22 22 0 0 0 44 0V8H60v18a10 10 0 0 1-20 0V8z" fill="#e0483c"/><path d="M28 8h12v8H28zM60 8h12v8H60z" fill="#e9eef4"/>${put('mag')}`), `${nm}: ${Q.magText[mag].toLowerCase()}`)
        + tool('lens', 'Lens', svg(100, 100, `<defs><clipPath id="tklc"><circle cx="46" cy="44" r="34"/></clipPath></defs><g clip-path="url(#tklc)"><rect width="100" height="100" fill="#101a2c"/>${L.c === 'lens' ? `<g transform="translate(6 4)">${LENS[m(L.k).look]}</g>` : ''}</g><circle cx="46" cy="44" r="34" fill="none" stroke="#d8b26a" stroke-width="5"/><path d="M70 68l20 22" stroke="#8a6a3a" stroke-width="9" stroke-linecap="round"/>`), L.c === 'lens' ? m(L.k).lens : '');
      const cell = (k, c) => { const kn = this.know(s, k, c), used = s.st && s.st.used[k + '_' + c]; return `<td><button class="${kn ? 'kn' : ''} ${used ? 'used' : ''}" ${kn && q ? `data-act="show" data-v="${k}_${c}" data-f="c_${k}_${c}"` : 'tabindex="-1" aria-disabled="true"'} aria-label="${esc(m(k).name)}, ${esc(Q.cols[c])}: ${kn ? esc(this.val(k, c)) : 'not tested'}">${kn ? esc(this.val(k, c)) : c === 'dens' ? '÷' : '·'}</button></td>`; };
      const n = s.st ? s.st.asks.length : 4, at = s.st ? s.st.at : 0;
      return `<div class="tk-bench"><div class="tk-shelf">${Object.keys(Q.samples).map(k => `<button class="tk-sample ${s.hold === k ? 'on' : ''}" data-act="hold" data-v="${k}" data-drag="${k}" data-f="s_${k}" aria-pressed="${s.hold === k}">${this.rock(k)}<span>${esc(m(k).name)}</span></button>`).join('')}</div>
        <div class="tk-tools">${tools}</div>
        <div class="tk-deal"><div class="tk-meter"><i style="width:${(at / n * 100).toFixed(0)}%"></i></div><b>${q ? `Doubt ${at + 1} of ${n}: ${esc(q.short)}` : s.st ? 'Deal!' : 'Test the rocks, then make your case'}</b>${q ? '<span>Tap the notebook result that settles it</span>' : s.free && !s.st ? '<button class="btn go" data-act="case" data-f="case">Make your case</button>' : ''}</div>
        <div class="tk-note ${q ? 'ask' : ''}"><table><thead><tr><th>Notebook</th>${Object.keys(Q.cols).map(c => `<th>${esc(Q.cols[c])}</th>`).join('')}</tr></thead><tbody>${Object.keys(Q.samples).map(k => `<tr class="${s.hold === k ? 'on' : ''}"><th>${esc(m(k).name)}</th>${Object.keys(Q.cols).map(c => cell(k, c)).join('')}</tr>`).join('')}</tbody></table><p>For each mL: <b>iron 7.8 g</b> · most rock about 3 g · ice 0.9 g</p></div></div>`;
    },
    test(s, k, c) {
      if (!s.free) return;
      s.hold = k; s.last = { k, c }; const had = this.know(s, k, 'dens'); s.seen[k + c] = true;
      A.play(c === 'g' ? 'clunk' : c === 'ml' ? 'fence' : c === 'mag' ? (R.salvage.samples[k].mag ? 'clamp' : 'knock') : 'gate', 0.4);
      draw();
      if (!had && this.know(s, k, 'dens') && !s.told) { s.told = true; X.toast(`Weight ÷ size: each mL of the ${esc(R.salvage.samples[k].name.toLowerCase())} weighs <b>${this.val(k, 'dens')}</b>. Now you can compare rocks fairly.`); }
    },
    drop(k, c, s) { this.test(s, k, c); },
    act(a, v, s) {
      const Q = R.salvage;
      if (a === 'hold') { s.hold = v; A.play('ui'); draw(); }
      else if (a === 'test') this.test(s, s.hold, v);
      else if (a === 'case') { s.st = Q.init({ law: T.perks.law }); A.play('choice'); draw(); T.board.querySelector('.tk-deal').scrollIntoView({ block: 'nearest' }); if (innerWidth <= 900) T.board.scrollTop = 1e5; say(Q.ask(s.st).id); }
      else if (a === 'show') {
        const [r, c] = v.split('_'), res = Q.play(s.st, { r, c });
        if (res.ok === null) { say(res.line); return; }
        if (!res.ok) { wrong(res.line); return; }
        A.play('cell'); draw();
        say(res.line, () => { if (Q.done(s.st)) win(); else say(Q.ask(s.st).id); });
        react('marlo', 'yes');
      }
    },
  };

  /* ================= 4. WHO CUT THE BEACON?: people, rooms and string ================= */
  const beacon = {
    cast: ['rook', 'tamsin', 'juno', 'marlo'],
    order: ['rook', 'tamsin', 'juno1', 'juno2', 'air', 'pump', 'oven', 'hatch', 'walk'],
    start(s, old) { s.have = old.have || {}; s.sel = []; s.strings = []; s.st = R.beacon.init(); s.fresh = {}; },
    begin(s) { s.free = true; draw(); if (this.all(s)) say('ready'); },
    all: s => beacon.order.every(k => s.have[k]),
    html(s) {
      const Q = R.beacon, st = s.st, full = this.all(s);
      const stamp = { rook: st.clear.rook, tamsin: st.clear.tamsin, juno: st.holes.length };
      const person = k => `<button class="tk-crew" data-act="ask" data-v="${k}" data-f="a_${k}" style="--c:${C.people[k].color}">${face(k)}<b>${esc(first(k))}</b><small>${esc(C.people[k].role.replace('Magpie ', ''))}</small>${k === 'juno' ? (stamp.juno ? `<em class="bad">${stamp.juno} of 2 holes</em>` : s.have.juno1 ? '<em>Needs proof</em>' : '<em>Ask</em>') : stamp[k] ? '<em class="ok">Cleared</em>' : s.have[k] ? '<em>Needs proof</em>' : '<em>Ask</em>'}</button>`;
      const ICON = { engine: '⚙', walk: '⇆', cabin: '☾', galley: '♨', hatch: '✺' };
      const got = r => Object.keys(Q.cards).some(c => Q.cards[c].room === r && s.have[c]);
      const deck = `<div class="tk-deck"><div class="tk-ship">${Object.keys(Q.rooms).map(r => `<button class="tk-room ${r} ${got(r) ? 'got' : ''}" data-act="room" data-v="${r}" data-f="room_${r}"><i>${ICON[r]}</i><b>${esc(Q.rooms[r])}</b><small>${got(r) ? 'Searched' : 'Search'}</small></button>`).join('')}</div></div>`;
      const cards = this.order.map(k => { const c = Q.cards[k], on = s.sel.includes(k); if (!s.have[k]) return '<div class="tk-ev empty">?</div>'; return `<button class="tk-ev ${c.who ? 'who' : 'log'} ${on ? 'on' : ''} ${s.fresh[k] ? 'fresh' : ''}" data-act="card" data-v="${k}" data-drag="${k}" data-drop="${k}" data-f="e_${k}" data-ev="${k}" aria-pressed="${on}" ${c.who ? `style="--c:${C.people[c.who].color}"` : ''}><b>${esc(c.head)}</b><span>${esc(c.text)}</span></button>`; }).join('');
      s.fresh = {};
      const two = s.sel.length === 2, worry = s.have.juno1 && !s.used_worried && X.reqOk({ comms: 2 });
      return `<div class="tk-scene">${['rook', 'tamsin', 'juno'].map(person).join('')}${deck}</div>
        <div class="tk-cork"><svg class="tk-strings"></svg>${cards}</div>
        <div class="tk-link">${two ? `<button class="btn no" data-act="link" data-v="clash" data-f="clash">✗ These can’t both be true</button><button class="btn yes" data-act="link" data-v="agree" data-f="agree">✓ One proves the other</button><button class="btn" data-act="unpin" data-f="unpin">Cancel</button>`
          : `<span>${!s.free ? '' : full ? s.sel.length ? 'Now pick a second card.' : 'Pick two cards to link. Clear the honest people, then find two holes in the story that’s left.' : s.sel.length ? 'Now pick a second card.' : `Found ${Object.keys(s.have).length} of 9 cards. Ask the crew and search the rooms.`}</span>`}${worry && !two ? '<button class="btn" data-act="worry" data-f="worry"><small>COMMS</small> You sound worried, Juno. Is something wrong?</button>' : ''}</div>`;
    },
    after(s) { this.string(s); },
    string(s) {
      const el = T.board.querySelector('.tk-strings'), box = el.getBoundingClientRect(); s.w = T.board.clientWidth;
      const at = k => { const r = T.board.querySelector(`[data-ev="${k}"]`).getBoundingClientRect(); return [r.left + r.width / 2 - box.left, r.top + 9 - box.top]; };
      el.innerHTML = s.strings.map(q => { const a = at(q.a), b = at(q.b); return `<path class="${q.kind}" d="M${a[0]} ${a[1]}Q${(a[0] + b[0]) / 2 + (Math.abs(a[0] - b[0]) < 30 ? (a[0] < box.width / 2 ? -1 : 1) * box.width * 0.32 : 0)} ${Math.max(a[1], b[1]) + 14} ${b[0]} ${b[1]}"/><circle class="${q.kind}" cx="${a[0]}" cy="${a[1]}" r="5"/><circle class="${q.kind}" cx="${b[0]}" cy="${b[1]}" r="5"/>`; }).join('');
    },
    step(dt, s) { if (T.board.clientWidth !== s.w) this.string(s); },
    find(s, ks, line) {
      const fresh = ks.some(k => !s.have[k]); ks.forEach(k => { if (!s.have[k]) { s.have[k] = true; s.fresh[k] = true; } });
      if (fresh) A.play('cell'); draw();
      if (fresh && this.all(s)) say(line, () => say('ready')); else say(line);
    },
    pin(s, k) {
      const i = s.sel.indexOf(k); if (i >= 0) s.sel.splice(i, 1); else { if (s.sel.length === 2) s.sel.shift(); s.sel.push(k); }
      A.play('ui'); draw(s.sel.length === 2 && document.activeElement && document.activeElement.dataset.f ? 'clash' : null);
    },
    drop(a, b, s) { s.sel = [a, b]; A.play('ui'); draw(); },
    act(a, v, s) {
      const Q = R.beacon;
      if (a === 'ask') this.find(s, v === 'juno' ? ['juno1', 'juno2'] : [v], 'say_' + v);
      else if (a === 'room') this.find(s, Object.keys(Q.cards).filter(c => Q.cards[c].room === v), 'log_' + v);
      else if (a === 'card') this.pin(s, v);
      else if (a === 'unpin') { s.sel = []; A.play('ui'); draw(); }
      else if (a === 'worry') { s.used_worried = true; pay({ xp: 25, t: 'You sound worried, Juno. Is something wrong?' }); s.st.holes.push('bread'); A.play('choice'); draw(); say('worried', () => this.check(s)); react('juno', 'hm'); }
      else if (a === 'link') {
        const [p, q] = s.sel, res = Q.play(s.st, { a: p, b: q, kind: v }); s.sel = [];
        if (!res.ok) { draw(); if (res.ok === null) { say(res.line); react(T.line.who, 'hm'); } else wrong(res.line); return; }
        s.strings.push({ a: p, b: q, kind: v }); A.play(v === 'agree' ? 'cell' : 'knock'); draw();
        const one = v === 'clash' && s.st.holes.length === 1;
        say(res.line, () => { if (one) say('one', () => this.check(s)); else this.check(s); });
        react(res.who, v === 'agree' ? 'yes' : 'no');
      }
    },
    check(s) { if (R.beacon.done(s.st)) { A.play('saved'); win(); } },
  };

  const BOARDS = { council, miners, salvage, beacon };
  return { startTalk, stepTalk };
  };
})();
