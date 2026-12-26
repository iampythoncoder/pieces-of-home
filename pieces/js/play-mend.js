/* PIECES OF HOME — mending puzzles and flight school (rules in mend.js, graphics in mendview.js).
 * Loaded before main.js, which calls this once with X, its shared helpers (see the end of main.js).
 * X.save is the current save. X.on[type] can take over input for a puzzle type: see "Mode hooks" in main.js. */
(function () {
  'use strict';
  const SG = window.SG; SG.Play = SG.Play || {};
  SG.Play.mend = function (X) {
  const { $, G, B, M, MV, C, S, A, K, esc, persist, settings, toast, showTipBox, tip, hideTip, callout, setWarn, openModal, closeModal, modalOpen, isTouch, toTitle, hideAll, toMap, startPuzzle, endPuzzle, winPuzzle, readTime, modeText, setStats, readPadBoard, shown, step, SCHOOL } = X;

  /* ---------- MEND: slide, knock and weld (rules in mend.js, graphics in mendview.js) ---------- */
  function mendOpt() { const z = G.pz; return { pull: z.canPull, pullGroups: X.save.stats.tractor >= 2, brakes: z.brakes, brace: z.brace }; }
  const braceName = z => z.def.braceName || 'the top piece';
  function startMend(def) {
    const z = G.pz, Pz = M.parse(def);
    z.scan = !!Pz.ghost; z.goalN = def.goal ? M.GOALS[def.goal.kind].init : 0; z.goalLog = []; z.clean = true; z.known = {}; z.solver = null;
    z.P = Pz; z.st = M.start(Pz); z.hist = []; z.queue = null; z.mode = 'push'; z.stuck = false; z.hinted = 0;
    z.pullJam = !!def.noPull; z.canPull = !z.pullJam;   // shared choice boards: the crew tool must matter
    // Brakes: Thrusters 2 gives one; the crew can lend more, or a brace (the campaign's tools).
    const tools = def.training ? { brakes: 0, brace: [] } : K.mendTools(X.save, z.id, def);
    z.brakes = (X.save.stats.thrusters >= 2 && !def.training ? 1 : 0) + tools.brakes;
    z.brace = tools.brace; z.braceBy = tools.braceBy;
    if (G.toolTest) { z.brakes = G.toolTest.brakes; z.brace = G.toolTest.brace; }   // tests: play a board without its tool
    if (def.training) z.train = { idle: 0, shown: false, wrong: 0, step: -1, demo: { phase: 'say', t: 0 } };
    const sol = M.solve(Pz, mendOpt()); z.par = sol ? sol.moves : 99; z.unit = 'moves';
    // Three stars never get harder because you upgraded: the target is the best a starting tug could do.
    z.star = z.par;
    if (!def.training && !def.shared && (z.brakes || X.save.stats.tractor >= 2 || z.brace.length)) { const b = M.solve(Pz, { pull: z.canPull, pullGroups: false, brakes: 0, brace: [] }); if (b) z.star = Math.max(z.par, b.moves); }
    z.bw = Pz.w; z.bh = Pz.h; z.ew = 0;
    $('#board-bar').classList.remove('hidden'); $('#b-undo').classList.remove('hidden');
    $('#b-pull').classList.toggle('hidden', !z.canPull); $('#b-rot').classList.toggle('hidden', !z.brakes); $('#b-brace').classList.toggle('hidden', !z.brace.length && !z.scan);
    A.stopMusic(); A.startMusic('calm');
    MV.open(def, Pz, z.st, { reduce: settings.reduce, brace: z.brace });
    mendTarget(def, Pz); mendPanel();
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
  /* The place's own rule, with a live countdown, and the optional goal: our lines in the goal panel. */
  function mendPanel() {
    const z = G.pz, d = z.def; if (d.training) return;
    let el = $('#mend-idea');
    if (!el) { el = document.createElement('div'); el.id = 'mend-idea'; $('#obj-stats').before(el); }
    let idea = d.idea; if (idea && !Array.isArray(idea)) idea = z.brace.length ? idea.brace : idea.brake;
    const won = M.won(z.P, z.st), n = won ? null : M.next(z.P, z.st);
    let live = '', cls = z.P.shift ? z.P.shift.kind : z.P.flow ? 'warm' : z.scan ? 'ghost' : z.P.stones.length ? 'stone' : z.P.pad.some(v => v >= 0) ? 'vent' : 'tool';
    if (n) {
      const way = n.kind === 'tide' ? (n.dir === z.def.shift.dirs[0] ? 'Tide coming in' : 'Tide going out') : 'Next jolt', arrow = n.dir === 1 ? '→' : '←';
      live = `<div class="mi-live ${n.left === 1 ? 'now' : ''}"><span class="lamps">${Array.from({ length: n.every }, (_, i) => `<i class="${i < n.every - n.left + 1 ? 'on' : ''}"></i>`).join('')}</span><span>${way} <b>${arrow}</b> ${n.left === 1 ? 'on your <b>next move</b>' : `in <b>${n.left}</b> moves`}</span></div>`;
    }
    const st = d.stageText ? won ? 'All welded. The ground has settled.' : d.stageText[Math.min(M.welds(z.P, z.st), d.stageText.length - 1)] : '';
    el.className = cls;
    el.innerHTML = idea ? `<b>${esc(idea[0])}</b><span>${esc(st || idea[1])}</span>${live}` : live;
    let g = $('#mend-bonus');
    if (d.goal) {
      if (!g) { g = document.createElement('div'); g.id = 'mend-bonus'; $('#obj-stars').after(g); }
      const had = !!(X.save.flags && X.save.flags.mendGoals && X.save.flags.mendGoals[z.id]);
      g.className = had ? 'had' : ''; g.innerHTML = `<i>${had ? '★' : '☆'}</i> Bonus: ${esc(d.goal.text)}${had ? ' <b>Done</b>' : ''}`;
    } else if (g) g.remove();
  }
  function mendStats() {
    const z = G.pz, n = z.P.pieces.length, g = M.groups(z.P, z.st).list.length;
    setStats(`Moves <b>${z.moves}</b><span> · </span>Best <b>${z.par}</b><span> · </span>Welds <b>${n - g}/${n - 1}</b>${z.pullJam ? `<span> · </span>Tractor <b>JAMMED</b>` : ''}`);
    $('#b-pull').innerHTML = modeText(z.mode === 'pull'); $('#b-pull').classList.toggle('pull', z.mode === 'pull');
    if (z.brakes) { const left = z.brakes - z.st.brakes, b = $('#b-rot'); b.textContent = `BRAKE ×${left}`; b.title = 'Brake (B or Shift + arrow): your next move goes just one cell'; b.disabled = left <= 0; b.classList.toggle('pull', z.mode === 'brake'); }
    if (z.scan) { const b = $('#b-brace'), left = z.P.pieces.some((p, k) => !M.solid(z.P, z.st, k)); b.textContent = left ? 'SCAN (C)' : 'SCANNED ✓'; b.title = 'Scan your row and column (C): outlines there turn solid. It counts as a move.'; b.disabled = !left; b.classList.toggle('held', !left); }
    if (z.brace && z.brace.length) { const on = !!(z.st.br & 1), b = $('#b-brace'); b.textContent = on ? 'BRACED ✓' : 'BRACE (C)'; b.title = `The Plough braces ${braceName(z)}: it won’t budge, and anything knocked into it stops dead`; b.disabled = on; b.classList.toggle('held', on); }
  }
  function mendMode(m) {
    const z = G.pz; if (!z || z.done || demoOn()) return;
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
    const z = G.pz;
    if (z && z.type === 'mend' && z.scan) { if (z.P.pieces.some((p, k) => !M.solid(z.P, z.st, k))) mendMove(0, 'scan'); return; }
    if (!z || z.type !== 'mend' || !z.brace || !z.brace.length) return;
    if (z.st.br & 1) { toast(`${braceName(z)[0].toUpperCase() + braceName(z).slice(1)} is already braced. Undo (Z) to release it.`); A.play('blocked'); return; }
    mendMove(0, 'brace');
  }
  function mendMove(d, kind) {
    const z = G.pz; if (!z || z.type !== 'mend' || z.done || z.winning || G.paused) return;
    if (MV.inArrival()) { MV.skip(); return; }
    if (MV.inHomecoming()) return;
    if (demoOn() && !z.train.auto) { demoShow('Just watch for now. Your turn is next.'); return; }
    kind = kind || kindOf(z);
    if (kind === 'brace') MV.braceHint(false);
    if (MV.busy()) { z.queue = [d, kind]; return; }
    if (z.train && !z.train.demo && !coachAllows(d, kind)) return;
    const r = M.move(z.P, z.st, d, kind, mendOpt());
    if (!r.ok) {
      if (kind === 'scan') toast(r.scan === 'blocked' ? 'Something is sitting on the outline, so it can’t turn solid. Move that first.' : 'Nothing to find from here. Get into the same row or column as the outline, then scan.', 'warn');
      else if (r.tooHeavy) toast('Too heavy: your tractor can only pull single pieces until Tractor 2.', 'warn');
      else if (r.lost) { callout('LOST IN SPACE', '#ff9a6a'); toast('That would knock a piece off the edge into deep space. Move refused.', 'warn'); }
      A.play('blocked'); S.shake(0.25); return;
    }
    z.hist.push({ st: M.copy(z.st), moves: z.moves, goalN: z.goalN });
    if (z.def.goal) z.goalN = M.GOALS[z.def.goal.kind].step(z.goalN, kind, r);
    z.moves++; if (kind !== 'push') z.mode = 'push';
    z.idle = 0; z.recover = null; $('#b-hint').classList.remove('pulse'); $('#b-reset').classList.remove('pulse'); $('#b-brace').classList.remove('pulse');
    z.st = r.st; MV.hint(-1); hideTip();
    mendStats();
    MV.play(r, () => mendSettled(r));
  }
  function mendSettled(r) {
    const z = G.pz; if (!z || z.type !== 'mend' || z.done) return;
    mendStats(); if (!z.train) mendPanel();
    const shifted = r.anim.find(a => a.body === 'shift'), scanned = r.anim.some(a => a.body === 'scan'), rode = r.anim.some(a => a.way && a.way.length), drifted = r.anim.some(a => a.drift && a.body === 'group');
    const caught = r.anim.some(a => a.body === 'group' && a.into === 'stone');
    const held = r.anim.some(a => a.hit === 'brace' && a.body === 'group' && a.steps > 0), braced = r.anim.some(a => a.body === 'brace'), braked = r.anim.some(a => a.hit === 'brake');
    if (held && r.welds.length) callout('HELD · WELDED!', '#d8f28a');
    else if (held) callout('HELD!', '#d8f28a');
    else if (r.shiftWelds.length) callout(shifted.kind === 'tide' ? 'THE TIDE WELDED IT!' : 'THE QUAKE WELDED IT!', shifted.kind === 'tide' ? '#9fd8ff' : '#ffb59a');
    else if (r.welds.length && caught) callout('CAUGHT · WELDED!', '#ffe0a8');
    else if (r.welds.length) callout(r.welds.length > 1 ? 'DOUBLE WELD!' : 'WELDED!', '#bff6ff');
    else if (r.misfits.length) callout('NOT A MATCH', '#ff8a6a');
    else if (braced) callout('BRACED', '#d8f28a');
    else if (braked) callout('BRAKE BURN', '#ffc36b');
    else if (scanned) callout('FOUND IT!', '#d8c8ff');
    else if (rode) callout('WHOOSH!', '#ffc27a');
    else if (drifted) callout('CARRIED ALONG', '#8ff5e0');
    if (z.def.stageText && r.welds.length && !M.won(z.P, z.st) && M.welds(z.P, z.st) === r.welds.length) toast('The ground is waking up. Watch the glowing row and its lamps.', 'warn');
    // Teach the brace where it matters: knocking the tagged fragment while it's loose sends it off.
    if (z.brace && z.brace.length && !(z.st.br & 1) && !z.braceNudged && r.anim.some(a => a.body === 'group' && a.steps > 0 && a.pieces.includes(z.brace[0]))) {
      z.braceNudged = true;
      showTipBox('Loose fragment', `Unbraced, ${braceName(z)} flies off when anything knocks it. Undo (Z), brace it first (C), then knock pieces into it.`, 14000);
    }
    if (demoOn()) { z.train.demo.phase = 'after'; z.train.demo.t = 0; demoShow(); return; }
    if (M.won(z.P, z.st)) { if (z.train) trainWin(); else mendWin(); return; }
    if (z.train) coachShow();
    // Stuck? Check a win is still possible from here.
    mendCheck(true);
    if (z.moves === 2 && !z.def.shared) { if (z.brakes) tip('brake'); else if (z.canPull) tip('pull'); }
    mendMarkers();
    if (z.queue) { const q = z.queue; z.queue = null; mendMove(q[0], q[1]); }
  }
  function mendWin() {
    const z = G.pz, goal = z.def.goal; z.winning = true; z.queue = null; z.solver = null; setWarn(''); MV.markers(null); MV.preview(null);
    if (goal && (goal.kind === 'noundo' ? z.clean : M.GOALS[goal.kind].done(z.goalN))) {
      const f = X.save.flags = X.save.flags || {}, first = !(f.mendGoals && f.mendGoals[z.id]);
      f.mendGoals = Object.assign({}, f.mendGoals, { [z.id]: true }); mendPanel();   // winPuzzle saves it
      if (first) toast(`<b>Bonus goal!</b> ${esc(goal.text)}`, 'gold');
    }
    setTimeout(() => {
      if (G.pz !== z) return;
      callout(`${z.def.name.toUpperCase()} IS WHOLE!`, '#c8ffb8');
      const tgt = { x: z.def.at.x * 0.25, y: 34, z: 96 };   // up and away, toward Earth
      MV.homecoming(tgt, () => { if (G.pz === z) { z.winning = false; winPuzzle(); } });
    }, settings.reduce ? 200 : 900);
  }
  function mendJumped() {
    const z = G.pz; z.queue = null;
    mendCheck(false); if (!z.train) mendPanel();
    MV.sync(z.st, false); MV.hint(-1); mendStats(); mendMarkers();
  }
  function mendUndo() {
    const z = G.pz; if (!z || z.done || z.winning || demoOn() || MV.inArrival() || MV.inHomecoming()) return;
    if (MV.busy()) MV.finish();
    if (z.winning || !z.hist.length) return;
    const h = z.hist.pop(); z.st = h.st; z.moves = h.moves; z.goalN = h.goalN; z.idle = 0; z.clean = false;
    A.play('ui'); mendJumped(); mendRecoverStep(); if (z.train) coachShow();
  }
  function mendReset() {
    const z = G.pz; if (!z || z.done || z.winning || MV.inHomecoming()) return;
    if (MV.inArrival()) { MV.skip(); return; }
    if (demoOn()) return;
    if (MV.busy()) MV.finish();
    if (z.winning) return;
    if (z.moves) z.clean = false;
    z.st = M.start(z.P); z.hist = []; z.moves = 0; z.mode = 'push'; z.idle = 0; z.recover = null; z.goalN = z.def.goal ? M.GOALS[z.def.goal.kind].init : 0;
    A.play('ui'); mendJumped(); $('#b-reset').classList.remove('pulse'); if (z.train) coachShow();
  }
  /* Hints start from where you are now. If a finish is still possible: the next move on a
   * shortest route, what it does, and how many moves are left. If not: how many moves to
   * undo to get back on a route, then which way to go. The puzzle's idea comes along once. */
  const DIRN = X.DIRN;
  function moveWords(d, kind) { return kind === 'scan' ? 'Scan (C)' : kind === 'brace' ? `Brace ${braceName(G.pz)} (C)` : DIRN[d] + (kind === 'pull' ? ' (pull)' : kind === 'brake' ? ' (brake)' : ''); }
  function moveEffect(z, d, kind) {
    if (kind === 'brace') return 'The Plough holds it still: anything you knock into it stops dead against it.';
    if (kind === 'scan') return 'That makes the outline solid, so it can stop things and weld.';
    const r = M.move(z.P, z.st, d, kind, mendOpt());
    if (r.shiftWelds && r.shiftWelds.length) return `The ${z.P.shift.kind} will finish the job and weld it.`;
    if (r.welds && r.welds.length) return r.welds.length > 1 ? 'That welds three pieces at once.' : 'That welds two pieces.';
    const g = r.anim.find(a => a.body === 'group' && a.steps > 0);
    if (g) return kind === 'pull' ? 'That pulls a piece into line.' : 'That knocks a piece into position for later.';
    return 'That lines your tug up for the next knock.';
  }
  /* With PULL a position can be winnable in 60 moves: to a player that's a dead end too. */
  const farthest = z => z.par * 2 + 4, stKey = st => M.key(st);
  /* Is there still a way to finish? Big boards take a while to rule out, so the search runs a few
   * milliseconds a frame (stepCheck) and remembers every answer. */
  function mendCheck(count) {
    const z = G.pz, k = stKey(z.st); z.solver = null; z.stuck = false;
    if (M.won(z.P, z.st)) { showStuck(false); return; }
    if (k in z.known) { showStuck(dead(z.known[k]), count); return; }
    z.solver = { q: M.search(z.P, mendOpt(), z.st, 250000, farthest(z)), k, count }; showStuck(false); stepCheck(4);
  }
  function stepCheck(ms) {
    const z = G.pz, s = z && z.solver; if (!s || !s.q.run(ms)) return;
    z.solver = null; showStuck(dead(keep(z, s.k, s.q)), s.count);
  }
  function showStuck(on, count) {
    const z = G.pz; z.stuck = on; if (on && count) z.stucks = (z.stucks || 0) + 1;
    // Nobody gets stuck: a move that leaves no way to finish is taken back by itself, after a moment to see why.
    z.back = on && z.hist.length && !z.train && !z.recover ? 1.5 : 0;
    setWarn(on ? (z.back ? 'Dead end! Taking that move back…' : 'Dead end: no way to finish from here. Start over (R).') : '');
  }
  /* Known answers: a route, null (a dead end) or 'unsure' (the search gave up on size). */
  const dead = r => r === null, keep = (z, k, q) => (z.known[k] = q.result || (q.capped ? 'unsure' : null));
  /* A hint's search. It gets a moment now; if it needs longer it goes on over the next frames
   * (stepHint) and this returns undefined, so the game never freezes. */
  function mendSolve(st) {
    const z = G.pz, k = stKey(st); if (k in z.known) return z.known[k];
    const q = z.solver && z.solver.k === k ? z.solver.q : z.pend && z.pend.k === k ? z.pend.q : M.search(z.P, mendOpt(), st, 250000, farthest(z));
    if (!q.run(60)) { z.pend = { q, k, at: stKey(z.st) }; return undefined; }
    z.pend = null; return keep(z, k, q);
  }
  function stepHint() {
    const z = G.pz, w = z && z.pend; if (!w) return;
    if (z.done || z.winning || w.at !== stKey(z.st)) { z.pend = null; return; }
    if (w.q.run(9)) { z.pend = null; keep(z, w.k, w.q); mendHint(true); }
  }
  function pointAt(d, kind) {
    if (kind !== 'brace' && kind !== 'scan') { MV.hint(d); return; }
    MV.hint(-1); if (kind === 'brace') MV.braceHint(true); else MV.scanHint();
    $('#b-brace').classList.add('pulse');
  }
  function mendHint(again) {
    const z = G.pz, H = z.def.hints || [];
    if (demoOn()) return;
    if (z && z.train) { coachReveal(); A.play('ui'); return; }
    if (!z || z.done || z.winning || MV.inArrival() || MV.inHomecoming()) return;
    if (MV.busy()) MV.finish();
    if (!z || z.done || z.winning) return;
    z.clean = false; z.idle = 0; $('#b-hint').classList.remove('pulse');
    if (G.brief) X.endBriefing();   // the hint shows where the briefing sits
    if (again !== true) { z.idea = z.hintIdx < H.length ? H[z.hintIdx] : ''; z.hinted++; z.hintIdx++; A.play('ui'); }
    const idea = z.idea, near = z.par + 3, wait = () => showTipBox('Working it out', 'One moment…', 6000);
    const s = z.stuck ? null : mendSolve(z.st);
    if (s === undefined) { wait(); return; }
    if (s && s.path && s.path.length) {
      const [d, kind] = s.path[0];
      if (kind !== kindOf(z) && kind !== 'brace' && kind !== 'scan') z.mode = kind;
      z.recover = null; mendStats(); mendMarkers();
      pointAt(d, kind);
      showTipBox(`Next move: ${moveWords(d, kind)}`, `${moveEffect(z, d, kind)} ${s.moves} move${s.moves > 1 ? 's' : ''} to finish from here.${s.moves > near && z.moves ? ` Or start over (R): it can be done in ${z.par}.` : ''}${idea ? ' Idea: ' + idea : ''}`, 14000);
      return;
    }
    // A dead end: walk back through your moves to the latest one you can still finish from.
    // (Skipping ones that only have a long way round: more undos beat a 12-move detour.)
    let back = 0, r = null;
    for (let i = z.hist.length - 1; i >= 0; i--) {
      const q = mendSolve(z.hist[i].st); if (q === undefined) { wait(); return; }
      if (q && q.path && q.moves <= near) { r = q; back = z.hist.length - i; break; }
    }
    if (!r) { showTipBox('Dead end', 'Start over (R).', 10000); $('#b-reset').classList.add('pulse'); return; }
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
    if (q.kind !== kindOf(z) && q.kind !== 'brace' && q.kind !== 'scan') z.mode = q.kind;
    mendStats(); mendMarkers();
    pointAt(q.d, q.kind);
    showTipBox(`Back on track: ${moveWords(q.d, q.kind)}`, `${moveEffect(z, q.d, q.kind)} The arrow on the board shows the way.`, 10000);
  }
  /* ---------- FLIGHT SCHOOL: a short scripted board before Level 1 ----------
   * The first step names its key. After that the coach says what to achieve, and the arrow and
   * the key appear after a few seconds without a move, or on H. A move that doesn't fit the lesson is refused with a nudge,
   * so the board can't get into a mess. */
  const KEYN = ['↑', '→', '↓', '←'];
  function startTraining(done) { G.trainAfter = done || null; startPuzzle('training'); }
  function coachStep() { const z = G.pz; return z && z.def.coach ? z.def.coach[Math.min(z.moves, z.def.coach.length - 1)] : null; }
  function coachShow(extra) {
    if (demoOn()) { demoShow(extra); return; }
    const z = G.pz, c = coachStep(); if (!z || !c) return;
    if (z.train.step !== z.moves) { z.train.step = z.moves; z.train.idle = 0; z.train.shown = z.moves === 0 || c.kind === 'pull'; z.train.wrong = 0; MV.hint(z.train.shown ? c.d : -1); }
    const n = z.def.coach.length, pullOn = c.kind === 'pull' && z.mode === 'pull';
    const text = pullOn ? c.on : c.text;
    const el = $('#coach');
    el.innerHTML = `<div class="coach-top"><small>Your turn · ${z.moves + 1} of ${n}</small><button class="linkish" id="coach-skip">Skip training</button></div>
      <div class="dots">${z.def.coach.map((_, i) => `<i class="${i < z.moves ? 'done' : i === z.moves ? 'cur' : ''}"></i>`).join('')}</div>
      <b>${esc(c.title)}</b><p>${esc(text)}</p>${extra ? `<p class="coach-x">${esc(extra)}</p>` : ''}${z.train.shown ? `<p class="coach-key">${coachKeys(c, z)}</p>` : '<p class="coach-dim">Stuck? Press H.</p>'}`;
    el.classList.remove('hidden');
    el.querySelector('#coach-skip').onclick = () => { A.play('ui'); trainEnd(false); };
  }
  function coachKeys(c, z) {
    const k = `<kbd>${KEYN[c.d]}</kbd>`;
    return c.kind === 'pull' && z.mode !== 'pull' ? `${isTouch() ? 'Tap the PUSH / PULL button' : 'Press <kbd>E</kbd>'} for PULL, then ${k}` : `Press ${k}`;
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
    const why = d === c.d && c.kind === 'push' ? 'Right direction, but you’re on PULL. Switch back to PUSH first (E).' : d === c.d ? c.needPull : c.nudge;
    if (z.train.wrong >= 2) { z.train.shown = true; MV.hint(c.d); }
    coachShow(why);
    return false;
  }
  /* ---------- the computer plays first ----------
   * Same board as the player's turn. Each step says what's about to happen, does it, then says
   * what just happened. It moves on by itself after a reading pause; Next (or Space) goes faster. */
  const demoOn = () => !!(G.pz && G.pz.train && G.pz.train.demo);
  function demoText() {
    const z = G.pz, q = z.train.demo, C2 = z.def.coach;
    if (q.phase === 'end') return { title: 'Now you try', text: 'Same board, same four moves. PUSH knocks a piece away from you. PULL brings it toward you. You can switch any time.' };
    const c = C2[Math.max(0, q.phase === 'say' ? z.moves : z.moves - 1)];
    return { c, title: c.title, text: q.phase === 'say' ? c.watch : c.after };
  }
  function demoShow(extra) {
    const z = G.pz, q = z.train.demo, n = z.def.coach.length, { c, title, text } = demoText(), el = $('#coach'), end = q.phase === 'end';
    if (q.phase === 'say') {
      if (z.mode !== c.kind) { z.mode = c.kind; mendStats(); if (c.kind === 'pull') A.play('ui'); }
      if (!MV.inArrival()) { mendMarkers(); MV.hint(c.d); }
    }
    const at = q.phase === 'say' ? z.moves : z.moves - 1;
    el.innerHTML = `<div class="coach-top"><small>${end ? 'Flight school' : `Watch the computer · ${at + 1} of ${n}`}</small><button class="linkish" id="coach-skip">Skip training</button></div>
      <div class="dots">${z.def.coach.map((_, i) => `<i class="${end || i < at ? 'done' : i === at ? 'cur' : ''}"></i>`).join('')}</div>
      <b>${esc(title)}</b><p>${esc(text)}</p>${extra ? `<p class="coach-x">${esc(extra)}</p>` : ''}
      ${q.phase === 'say' ? `<p class="coach-key">Keys: ${c.kind === 'pull' ? '<kbd>E</kbd> (PULL), then ' : ''}<kbd>${KEYN[c.d]}</kbd></p>` : ''}
      <div class="coach-row">${end ? '<button class="btn go" id="coach-next">My turn</button><button class="btn" id="coach-again">Watch again</button>' : `<button class="btn" id="coach-next">Next</button>${isTouch() ? '' : '<small>or Space</small>'}`}</div>`;
    el.classList.remove('hidden');
    el.querySelector('#coach-skip').onclick = () => { A.play('ui'); trainEnd(false); };
    el.querySelector('#coach-next').onclick = e => { e.currentTarget.blur(); demoNext(); };
    const again = el.querySelector('#coach-again'); if (again) again.onclick = () => demoRestart({ phase: 'say', t: 0 });
  }
  function demoRestart(next) {
    const z = G.pz;
    z.st = M.start(z.P); z.hist = []; z.moves = 0; z.mode = 'push'; z.idle = 0; z.train.step = -1; z.train.demo = next;
    A.play('ui'); mendJumped(); coachShow();
  }
  function demoNext() {
    const z = G.pz, q = z.train.demo;
    if (MV.inArrival()) { MV.skip(); return; }
    if (MV.busy()) { MV.finish(); return; }
    if (q.phase === 'end') { demoRestart(null); return; }
    if (q.phase === 'say') {
      const c = coachStep(); q.phase = 'move'; MV.hint(-1);
      z.train.auto = true; mendMove(c.d, c.kind); z.train.auto = false;
    } else if (q.phase === 'after') {
      q.phase = M.won(z.P, z.st) ? 'end' : 'say'; q.t = 0; demoShow();
    }
  }
  function stepDemo(dt) {
    const q = G.pz.train.demo; if (MV.inArrival() || MV.busy() || modalOpen() || (q.phase !== 'say' && q.phase !== 'after')) return;
    q.t += dt; if (q.t > readTime(demoText().text) + 0.3) demoNext();
  }
  function trainWin() {
    const z = G.pz; z.winning = true; z.done = true; MV.markers(null); MV.preview(null); setWarn('');
    $('#coach').classList.add('hidden'); A.play('medal');
    setTimeout(() => {
      if (G.pz !== z) return;
      X.save.trained = true; (X.save.tips = X.save.tips || {}).pull = true; persist();
      const m = openModal(`<p class="kicker">Flight school complete</p><h2>You’re ready, Wren</h2>
        <ul class="learned"><li><b>Drift</b> You slide until something stops you.</li><li><b>Push</b> Hit a piece: you stop, it drifts away.</li><li><b>Pull</b> Press <kbd>E</kbd>, then aim at a piece: it drifts to you.</li><li><b>Weld</b> When two pieces stop with their coastlines lined up, they join.</li></ul>
        <p class="dim"><kbd>Z</kbd> undo · <kbd>R</kbd> reset · <kbd>H</kbd> hint, any time.</p>
        <div class="row"><button class="btn go" id="t-go">${G.trainAfter ? 'On to the first island' : 'Done'}</button></div>`, { noClose: true });
      const b = m.querySelector('#t-go'); b.focus({ preventScroll: true });
      b.onclick = () => { A.play('ui'); closeModal(true); trainEnd(true); };
    }, settings.reduce ? 300 : 1300);
  }
  function trainEnd(done) {
    if (G.pz && G.pz.def.school) { X.save.flown = true; persist(); }
    else if (done) { X.save.trained = true; persist(); }
    const after = G.trainAfter; G.trainAfter = null;
    endPuzzle(); hideAll();
    if (after) after(); else if (X.save.started) toMap(X.save.level); else toTitle();
  }
  /* On tall screens, how much of the top and bottom the HUD covers (for the board camera). */
  function boardInsets() {
    const vis = el => el && !el.classList.contains('hidden') && el.offsetParent !== null;
    if (innerWidth / Math.max(1, innerHeight) >= 1.1) {
      // Wide screens: the objective panel sits at the top left. Keep the board clear of it.
      let left = 0;
      for (const q of ['#hud-obj', '#coach']) { const el = $(q); if (vis(el)) { const r = el.getBoundingClientRect(); if (r.width && r.left < innerWidth / 3) left = Math.max(left, r.right + 8); } }
      return { top: 0, bottom: vis($('#board-bar')) ? 46 : 0, left: Math.min(left, innerWidth * 0.42) };
    }
    let top = 0, bottom = 0;
    for (const q of ['#hud-obj', '#coach']) { const el = $(q); if (vis(el)) { const r = el.getBoundingClientRect(); if (r.height && r.top < innerHeight / 2) top = Math.max(top, r.bottom + 6); } }
    for (const q of ['#board-bar', '#touch .dpad']) { const el = $(q); if (vis(el)) { const r = el.getBoundingClientRect(); if (r.height) bottom = Math.max(bottom, innerHeight - r.top + 6); } }
    return { top, bottom };
  }
  function stepMend(dt) {
    readPadBoard(); MV.insets(boardInsets()); MV.update(dt); stepCheck(3); stepHint();
    const z = G.pz;
    if (z.back && !z.done && !z.winning && !MV.busy() && !modalOpen() && !G.paused) { z.back -= dt; if (z.back <= 0) { z.back = 0; mendUndo(); A.play('whoosh'); } }
    // Still for a long while? Nudge the Hint button (no text, no spoilers).
    if (demoOn()) { stepDemo(dt); return; }
    if (z.train && !z.done && !z.winning && !MV.inArrival() && !MV.busy() && !modalOpen()) { z.train.idle += dt; if (z.train.idle > 5 && !z.train.shown) coachReveal(); }
    if (!z.train && !z.done && !z.winning && !MV.inArrival() && !modalOpen()) { z.idle = (z.idle || 0) + dt; if (z.idle > 40 && !z.idleNudged) { z.idleNudged = true; $('#b-hint').classList.add('pulse'); } }
  }

  return { startMend, mendMode, mendBrace, mendMove, mendUndo, mendReset, mendHint, startTraining, demoOn, demoNext, trainEnd, boardInsets, stepMend };
  };
})();
