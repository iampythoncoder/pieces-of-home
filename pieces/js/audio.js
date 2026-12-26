/* PIECES OF HOME — procedural audio.
 * Every sound, the rocket engine and both music tracks are synthesized live
 * with the Web Audio API. No audio files, so no sound licences to track.
 * Browsers only allow audio after a click or key press, so init() runs from
 * the first input. */
(function () {
  'use strict';
  const SG = window.SG = window.SG || {};
  const A = { ready: false, sfxVol: 0.8, musicVol: 0.5, muted: false };
  let ac, master, sfxBus, musicBus, comp, limit, noiseBuf, delay, delayFb, delayWet;
  let pad = null, calm = { on: false, chord: 0, timer: null, sparkle: null, mood: 'calm' };
  let race = { on: false, timer: null, step: 0, next: 0, level: 0 };
  let eng = null, skimNode = null;

  const LOUD = 1.9;      // overall level; the limiter after it catches the peaks
  let trim = 1;          // how much louder the sound being played should be (see TRIM)
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);

  A.init = function () {
    if (A.ready) { if (ac.state === 'suspended') ac.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try { ac = new Ctx(); } catch (e) { return; }
    comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    master = ac.createGain(); master.gain.value = A.muted ? 0 : LOUD;
    sfxBus = ac.createGain(); sfxBus.gain.value = A.sfxVol;
    musicBus = ac.createGain(); musicBus.gain.value = A.musicVol;
    delay = ac.createDelay(1.5); delay.delayTime.value = 0.357;
    delayFb = ac.createGain(); delayFb.gain.value = 0.35;
    delayWet = ac.createGain(); delayWet.gain.value = 0.3;
    const dlp = ac.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2800;
    delay.connect(dlp); dlp.connect(delayFb); delayFb.connect(delay); dlp.connect(delayWet); delayWet.connect(master);
    limit = ac.createDynamicsCompressor(); limit.threshold.value = -4; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.09;
    const out = ac.createGain(); out.gain.value = 0.8;
    sfxBus.connect(master); musicBus.connect(master); master.connect(comp); comp.connect(limit); limit.connect(out); out.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    A.ready = true;
  };
  A.setSfx = v => { A.sfxVol = v; if (A.ready) sfxBus.gain.setTargetAtTime(v, ac.currentTime, 0.05); };
  A.setMusic = v => { A.musicVol = v; if (A.ready) musicBus.gain.setTargetAtTime(v, ac.currentTime, 0.2); };
  A.setMuted = m => { A.muted = m; if (A.ready) master.gain.setTargetAtTime(m ? 0 : LOUD, ac.currentTime, 0.05); };
  A.pause = () => { if (A.ready) musicBus.gain.setTargetAtTime(A.musicVol * 0.3, ac.currentTime, 0.1); };
  A.resume = () => { if (A.ready) musicBus.gain.setTargetAtTime(A.musicVol, ac.currentTime, 0.1); };

  /* ---------- building blocks ---------- */
  function env(g, t, a, peak, dec, sus, rel, dur) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * sus), t + a + dec);
    if (dur !== undefined) g.gain.setValueAtTime(Math.max(0.0001, peak * sus), t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur !== undefined ? dur : a + dec) + rel);
  }
  function tone(freq, opt) {
    opt = opt || {};
    const t = opt.time !== undefined ? opt.time : ac.currentTime + (opt.at || 0);
    const o = ac.createOscillator(); o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opt.to) o.frequency.exponentialRampToValueAtTime(opt.to, t + (opt.glide || 0.2));
    if (opt.detune) o.detune.value = opt.detune;
    const g = ac.createGain();
    env(g, t, opt.a || 0.005, (opt.vol || 0.2) * (opt.bus ? 1 : trim), opt.d || 0.15, opt.s || 0.02, opt.r || 0.12, opt.dur);
    let node = o;
    if (opt.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opt.lp; if (opt.q) f.Q.value = opt.q; node.connect(f); node = f; }
    node.connect(g); g.connect(opt.bus || sfxBus);
    if (opt.echo) { const s = ac.createGain(); s.gain.value = opt.echo; g.connect(s); s.connect(delay); }
    o.start(t); o.stop(t + (opt.dur || (opt.a || 0.005) + (opt.d || 0.15)) + (opt.r || 0.12) + 0.05);
    return o;
  }
  function noise(opt) {
    opt = opt || {};
    const t = opt.time !== undefined ? opt.time : ac.currentTime + (opt.at || 0);
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = opt.filter || 'bandpass';
    f.frequency.setValueAtTime(opt.freq || 1000, t);
    if (opt.to) f.frequency.exponentialRampToValueAtTime(opt.to, t + (opt.glide || 0.3));
    f.Q.value = opt.q || 1;
    const g = ac.createGain();
    env(g, t, opt.a || 0.003, (opt.vol || 0.2) * (opt.bus ? 1 : trim), opt.d || 0.08, opt.s || 0.02, opt.r || 0.08, opt.dur);
    src.connect(f); f.connect(g); g.connect(opt.bus || sfxBus);
    src.start(t, Math.random() * 0.5); src.stop(t + (opt.dur || (opt.a || 0.003) + (opt.d || 0.08)) + (opt.r || 0.08) + 0.05);
  }

  /* ---------- sound effects ---------- */
  const chord = (notes, gap, opt) => notes.forEach((n, i) => tone(midi(n), Object.assign({ at: i * gap }, opt)));
  const fx = {
    boot() { tone(midi(38), { type: 'sawtooth', lp: 500, vol: 0.12, a: 0.5, d: 1.4, s: 0.4, r: 1.4, dur: 1.4 }); chord([62, 69, 74, 78, 81], 0.1, { type: 'triangle', vol: 0.06, a: 0.02, d: 1.2, echo: 0.45 }); noise({ filter: 'bandpass', freq: 300, to: 3000, glide: 1.2, q: 1, vol: 0.12, a: 0.4, d: 0.9 }); },
    whoosh() { noise({ filter: 'bandpass', freq: 300, to: 3000, glide: 0.7, q: 1.2, vol: 0.2, a: 0.15, d: 0.6 }); },
    count() { tone(660, { type: 'square', lp: 2400, vol: 0.09, d: 0.22 }); },
    go() { tone(1320, { type: 'square', lp: 3000, vol: 0.1, d: 0.5, s: 0.3, dur: 0.35 }); noise({ filter: 'bandpass', freq: 500, to: 2500, glide: 0.5, vol: 0.15, a: 0.02, d: 0.6 }); },
    boost() { noise({ filter: 'bandpass', freq: 400, to: 3500, glide: 0.4, q: 0.8, vol: 0.3, a: 0.01, d: 0.7 }); tone(110, { to: 330, glide: 0.35, type: 'sawtooth', lp: 1200, vol: 0.12, d: 0.5 }); },
    blocked() { tone(300, { type: 'triangle', vol: 0.06, d: 0.08 }); tone(150, { type: 'square', lp: 700, vol: 0.06, d: 0.08 }); },
    nudge() { noise({ filter: 'bandpass', freq: 1300, q: 1.4, vol: 0.12, d: 0.06 }); noise({ filter: 'lowpass', freq: 900, q: 1, vol: 0.22, d: 0.12 }); tone(160, { to: 90, glide: 0.1, vol: 0.15, d: 0.12 }); },
    cell() { chord([81, 88, 93], 0.045, { vol: 0.07, d: 0.3, echo: 0.4 }); },
    cellFull() { tone(midi(86), { vol: 0.04, d: 0.12 }); },
    lead() { chord([74, 79, 83, 86], 0.06, { type: 'triangle', vol: 0.06, d: 0.4, echo: 0.3 }); },
    sling1() { tone(330, { to: 990, glide: 0.25, type: 'triangle', vol: 0.12, d: 0.35 }); noise({ freq: 1500, to: 4000, q: 1, vol: 0.12, a: 0.01, d: 0.4 }); },
    sling2() { tone(330, { to: 1320, glide: 0.3, type: 'sawtooth', lp: 3000, vol: 0.1, d: 0.45 }); noise({ freq: 1200, to: 5000, q: 0.9, vol: 0.16, a: 0.01, d: 0.55 }); },
    sling3() { tone(220, { to: 1760, glide: 0.4, type: 'sawtooth', lp: 4000, vol: 0.13, d: 0.6 }); chord([74, 81, 86, 93], 0.05, { type: 'triangle', vol: 0.06, d: 0.5, echo: 0.5 }); noise({ freq: 800, to: 6000, q: 0.8, vol: 0.2, a: 0.01, d: 0.8 }); },
    bump() { noise({ filter: 'bandpass', freq: 1200, to: 400, glide: 0.2, q: 0.9, vol: 0.2, d: 0.18 }); noise({ filter: 'lowpass', freq: 500, to: 80, glide: 0.4, q: 0.7, vol: 0.45, d: 0.5 }); tone(95, { to: 45, glide: 0.35, type: 'square', lp: 400, vol: 0.16, d: 0.4 }); },
    rock() { noise({ filter: 'bandpass', freq: 900, q: 2, vol: 0.32, d: 0.15 }); tone(220, { to: 110, glide: 0.1, type: 'triangle', vol: 0.12, d: 0.15 }); },
    gate(p) { tone(midi(74 + Math.round((p || 0) * 12)), { type: 'triangle', vol: 0.06, d: 0.2, echo: 0.25 }); },
    lap() { chord([69, 74, 78], 0.08, { type: 'triangle', vol: 0.08, d: 0.4, echo: 0.3 }); },
    finalLap() { chord([69, 74, 78, 81, 86], 0.07, { type: 'square', lp: 2600, vol: 0.06, d: 0.45, echo: 0.3 }); },
    finish() { chord([62, 66, 69, 74], 0.1, { type: 'triangle', vol: 0.08, d: 0.8, echo: 0.4 }); },
    finishGood() { chord([62, 66, 69, 74, 78, 81, 86], 0.07, { type: 'triangle', vol: 0.08, d: 0.9, echo: 0.4 }); noise({ filter: 'highpass', freq: 5000, vol: 0.06, a: 0.2, d: 1.2 }); },
    spark(p) { tone(midi(74 + (p || 0) * 5), { type: 'triangle', vol: 0.09, d: 0.5, echo: 0.45 }); noise({ filter: 'highpass', freq: 5500, vol: 0.05, d: 0.25 }); },
    win() { chord([62, 66, 69, 74], 0.12, { type: 'square', lp: 2400, vol: 0.06, d: 0.6 }); chord([74, 78, 81, 86, 90], 0.1, { type: 'triangle', vol: 0.07, d: 1.2, echo: 0.45, at: 0 }); },
    medal() { chord([69, 76, 81, 88], 0.09, { type: 'triangle', vol: 0.08, d: 0.8, echo: 0.4 }); },
    lose() { chord([69, 65, 62], 0.14, { type: 'triangle', vol: 0.07, d: 0.5 }); },
    tow() { tone(400, { to: 800, glide: 0.3, type: 'triangle', vol: 0.06, d: 0.4 }); },
    warn() { tone(880, { type: 'square', lp: 2000, vol: 0.035, d: 0.07 }); tone(660, { at: 0.1, type: 'square', lp: 2000, vol: 0.035, d: 0.07 }); },
    mayday() { for (let i = 0; i < 3; i++) { tone(988, { at: i * 0.4, type: 'square', lp: 2000, vol: 0.06, d: 0.15 }); tone(740, { at: i * 0.4 + 0.18, type: 'square', lp: 2000, vol: 0.06, d: 0.15 }); } },
    clamp() { noise({ freq: 620, q: 9, vol: 0.28, d: 0.25 }); tone(196, { to: 98, glide: 0.3, type: 'square', lp: 900, vol: 0.12, d: 0.3 }); },
    saved() { chord([69, 74, 78, 81, 86], 0.08, { type: 'triangle', vol: 0.08, d: 0.7, echo: 0.4 }); },
    dock() { chord([69, 74, 78, 81], 0.07, { type: 'triangle', vol: 0.08, d: 0.6, echo: 0.4 }); noise({ freq: 1800, q: 4, vol: 0.06, d: 0.1 }); },
    xp() { tone(midi(86), { vol: 0.04, d: 0.12 }); tone(midi(93), { at: 0.06, vol: 0.035, d: 0.2, echo: 0.3 }); },
    levelUp() { chord([62, 66, 69, 74, 78, 81, 86], 0.06, { type: 'triangle', vol: 0.07, d: 0.45, echo: 0.35 }); noise({ filter: 'highpass', freq: 6000, vol: 0.04, a: 0.2, d: 0.6, at: 0.2 }); },
    choice() { tone(660, { vol: 0.05, d: 0.06, type: 'triangle' }); tone(990, { at: 0.05, vol: 0.04, d: 0.08 }); },
    ui() { tone(1350, { vol: 0.035, d: 0.03 }); },
    hover() { tone(2100, { vol: 0.012, d: 0.02 }); },
    blip() { tone(880 + Math.random() * 120, { vol: 0.018, d: 0.025, type: 'triangle' }); },
    /* Mend puzzles */
    burn() { noise({ filter: 'bandpass', freq: 1500, to: 2600, glide: 0.2, q: 0.8, vol: 0.07, a: 0.02, d: 0.24 }); noise({ filter: 'bandpass', freq: 260, to: 1400, glide: 0.18, q: 0.9, vol: 0.16, a: 0.01, d: 0.22 }); tone(70, { to: 120, glide: 0.15, type: 'sawtooth', lp: 500, vol: 0.06, d: 0.18 }); },
    knock(p) { const k = 1 + (p || 0) * 0.15; noise({ filter: 'bandpass', freq: 1500 * k, q: 1.6, vol: 0.2, d: 0.07 }); tone(420 * k, { to: 240 * k, glide: 0.06, type: 'triangle', vol: 0.09, d: 0.1 }); noise({ filter: 'lowpass', freq: 700 * k, q: 1.2, vol: 0.32, d: 0.16 }); tone(130 * k, { to: 62 * k, glide: 0.12, type: 'triangle', vol: 0.2, d: 0.16 }); },
    clunk() { noise({ filter: 'bandpass', freq: 1900, q: 3, vol: 0.14, d: 0.05 }); tone(520, { to: 380, glide: 0.05, type: 'triangle', vol: 0.05, d: 0.09 }); noise({ filter: 'bandpass', freq: 520, q: 3, vol: 0.22, d: 0.1 }); tone(98, { to: 70, glide: 0.08, type: 'square', lp: 500, vol: 0.08, d: 0.1 }); },
    fence() { tone(1180, { to: 760, glide: 0.18, type: 'sine', vol: 0.05, d: 0.25, echo: 0.3 }); noise({ filter: 'highpass', freq: 4200, vol: 0.05, d: 0.12 }); },
    weld(n) { const b = 69 + Math.min(4, n || 0) * 2; noise({ filter: 'highpass', freq: 3000, to: 9000, glide: 0.4, vol: 0.12, a: 0.01, d: 0.5 }); tone(midi(b - 24), { type: 'sawtooth', lp: 600, vol: 0.08, d: 0.35 }); chord([b, b + 5, b + 9, b + 12], 0.06, { type: 'triangle', vol: 0.075, d: 0.7, echo: 0.45, at: 0.12 }); },
    misfit() { tone(233, { type: 'square', lp: 1100, vol: 0.06, d: 0.16 }); tone(247, { type: 'square', lp: 1100, vol: 0.06, d: 0.16 }); tone(185, { at: 0.12, type: 'square', lp: 900, vol: 0.05, d: 0.2 }); },
    land(p) { tone(midi(74 + Math.round((p || 0) * 3)), { type: 'triangle', vol: 0.045, d: 0.18, echo: 0.3 }); noise({ filter: 'lowpass', freq: 600, vol: 0.12, d: 0.1 }); },
    lift() { tone(110, { to: 880, glide: 1.4, type: 'sawtooth', lp: 1800, vol: 0.07, a: 0.2, d: 1.4, s: 0.5, dur: 1.4 }); noise({ filter: 'bandpass', freq: 300, to: 5000, glide: 1.6, q: 0.8, vol: 0.12, a: 0.3, d: 1.6 }); chord([62, 69, 74, 78, 81, 86], 0.12, { type: 'triangle', vol: 0.06, d: 1.0, echo: 0.5, at: 0.3 }); },
    /* One bell note (p = midi). City Lights plays its tune one city at a time. */
    note(p) { const f = midi(p || 74); tone(f, { type: 'triangle', vol: 0.13, d: 0.9, echo: 0.5 }); tone(f * 2, { vol: 0.045, d: 0.6, echo: 0.4 }); tone(f * 3.01, { vol: 0.014, d: 0.22 }); },
    bass(p) { tone(midi(p || 38), { type: 'triangle', lp: 700, vol: 0.16, a: 0.03, d: 1.6, s: 0.3 }); },
    thunder() { noise({ filter: 'lowpass', freq: 420, to: 70, glide: 1.1, vol: 0.34, a: 0.03, d: 1.2 }); noise({ filter: 'lowpass', freq: 180, vol: 0.2, a: 0.25, d: 1.1, at: 0.15 }); },
    /* A soft, round blast for the action puzzles. n = how far into the chain it is. */
    blast(n) { tone(96 + Math.min(6, n || 0) * 5, { to: 34, glide: 0.35, vol: 0.34, a: 0.006, d: 0.7, r: 0.3 }); noise({ filter: 'lowpass', freq: 620, to: 90, glide: 0.5, q: 0.4, vol: 0.30, a: 0.008, d: 0.6, r: 0.3 }); noise({ filter: 'bandpass', freq: 900, to: 260, glide: 0.4, q: 0.5, vol: 0.34, a: 0.004, d: 0.4, r: 0.25 }); },
    impact() { noise({ filter: 'lowpass', freq: 700, to: 60, glide: 2.2, q: 0.4, vol: 0.5, a: 0.03, d: 2.8, r: 0.6 }); tone(88, { to: 28, glide: 1.4, vol: 0.5, a: 0.02, d: 2.6, r: 0.6 }); tone(176, { to: 70, glide: 1.0, type: 'triangle', vol: 0.16, a: 0.02, d: 1.4, r: 0.4 }); },
    shatter() { noise({ filter: 'lowpass', freq: 560, to: 50, glide: 2.6, q: 0.4, vol: 0.46, a: 0.05, d: 3, r: 0.8 }); tone(74, { to: 26, glide: 2, vol: 0.46, a: 0.03, d: 3, r: 0.8 }); tone(147, { to: 62, glide: 1.4, type: 'triangle', vol: 0.14, a: 0.03, d: 1.6, r: 0.5 }); },
    streak() { noise({ filter: 'bandpass', freq: 5000, to: 400, glide: 0.8, q: 1.4, vol: 0.2, a: 0.02, d: 0.9 }); },
  };
  /* Measured with tools/sound.html so that every sound sits where it should against the music. */
  const TRIM = { thunder: 2.4, note: 1.1, bass: 0.9, boot: 1.4, win: 0.85, lift: 1.05, weld: 1.05, levelUp: 1.4, saved: 1.2, finish: 1.5, medal: 1.2, dock: 1.35, finalLap: 1.25, sling3: 1.2, go: 0.65,
    bump: 1.5, boost: 1.3, sling1: 1.5, sling2: 1.4, clamp: 1.8, mayday: 1.8, streak: 1.3, whoosh: 2.6, lap: 1.25, misfit: 2.2,
    knock: 1.7, rock: 2.3, nudge: 2.4, clunk: 2.8, burn: 2.8, spark: 1.2, count: 1.3, lose: 1.3, gate: 1.8, land: 2.3, tow: 1.6, warn: 2.4,
    fence: 1.4, xp: 1.8, cellFull: 2.4, blocked: 2.5, choice: 1.7, ui: 2.2, blip: 2.2, hover: 2.6 };
  A.play = function (name, p) {
    if (!A.ready || A.muted) return;
    const f = fx[name];
    if (f) { trim = TRIM[name] || 1; try { f(p); } catch (e) { /* ignore audio hiccups */ } trim = 1; }
  };

  /* ---------- the rocket engine (continuous) ---------- */
  A.engine = function (on) {
    if (!A.ready) return;
    if (on && !eng) {
      const out = ac.createGain(); out.gain.value = 0.0001; out.connect(sfxBus);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 0.7; lp.connect(out);
      const o1 = ac.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 48;
      const o2 = ac.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 48.7; o2.detune.value = 9;
      const og = ac.createGain(); og.gain.value = 0.14; o1.connect(og); o2.connect(og); og.connect(lp);
      const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
      const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 500; nf.Q.value = 0.6;
      const ng = ac.createGain(); ng.gain.value = 0.5; n.connect(nf); nf.connect(ng); ng.connect(lp);
      o1.start(); o2.start(); n.start();
      eng = { out, lp, o1, o2, n, nf };
      const sk = ac.createOscillator(); sk.type = 'triangle'; sk.frequency.value = 300;
      const trem = ac.createOscillator(); trem.frequency.value = 9; const tg = ac.createGain(); tg.gain.value = 0;
      const sg = ac.createGain(); sg.gain.value = 0.0001; trem.connect(tg); tg.connect(sg.gain);
      sk.connect(sg); sg.connect(sfxBus); sk.start(); trem.start();
      skimNode = { sk, sg, tg, trem };
    } else if (!on && eng) {
      const e = eng, k = skimNode; eng = null; skimNode = null;
      const t = ac.currentTime;
      e.out.gain.setTargetAtTime(0.0001, t, 0.08); k.sg.gain.setTargetAtTime(0.0001, t, 0.05);
      setTimeout(() => { try { e.o1.stop(); e.o2.stop(); e.n.stop(); k.sk.stop(); k.trem.stop(); } catch (er) { /* already stopped */ } }, 400);
    }
  };
  A.engineSet = function (thrust, speed, boost) {
    if (!eng) return;
    const t = ac.currentTime;
    const f = 42 + speed * 0.5 + (boost ? 30 : 0);
    eng.o1.frequency.setTargetAtTime(f, t, 0.1); eng.o2.frequency.setTargetAtTime(f * 1.012, t, 0.1);
    eng.lp.frequency.setTargetAtTime(220 + thrust * 900 + (boost ? 1400 : 0) + speed * 3, t, 0.06);
    eng.nf.frequency.setTargetAtTime(400 + speed * 8 + (boost ? 1200 : 0), t, 0.1);
    eng.out.gain.setTargetAtTime(0.05 + thrust * 0.22 + (boost ? 0.18 : 0), t, 0.05);
  };
  A.skim = function (level) {
    if (!skimNode) return;
    const t = ac.currentTime;
    skimNode.sk.frequency.setTargetAtTime(260 + level * 700, t, 0.05);
    skimNode.sg.gain.setTargetAtTime(level > 0 ? 0.02 + level * 0.05 : 0.0001, t, 0.05);
    skimNode.tg.gain.setTargetAtTime(level > 0 ? 0.02 + level * 0.03 : 0, t, 0.05);
  };

  /* ---------- calm music (menus, dialogue) ----------
   * A slow pad through four chords in D dorian, with soft echoing pings. */
  /* Each level has its own chords, and each kind of scene its own layers (see A.setScene). */
  const SONGS = {
    1: { chords: [[50, 57, 60, 65, 64], [46, 53, 57, 62, 60], [48, 53, 57, 64, 67], [43, 50, 55, 58, 62]], pent: [62, 65, 67, 69, 72, 74, 77, 79, 81, 84] },
    2: { chords: [[45, 52, 59, 64, 67], [41, 48, 57, 60, 64], [48, 55, 59, 64, 71], [43, 50, 59, 62, 66]], pent: [64, 67, 69, 71, 74, 76, 79, 81, 83, 88] },
    3: { chords: [[40, 47, 55, 59, 64], [36, 48, 55, 60, 64], [43, 50, 55, 59, 62], [38, 50, 54, 57, 64]], pent: [64, 66, 67, 71, 74, 76, 79, 83, 86, 88] },
    4: { chords: [[38, 50, 57, 62, 66], [43, 50, 59, 62, 66], [40, 47, 55, 62, 66], [45, 52, 57, 61, 64]], pent: [62, 64, 66, 69, 71, 74, 76, 78, 81, 83] },
  };
  let song = SONGS[1], chords = song.chords, pent = song.pent, layer = 'menu', pulse = { timer: null, step: 0, next: 0 };
  /* o.level: 1-4; o.layer: 'menu' (pad and pings), 'puzzle' (adds a soft arpeggio and bass), 'boss' (quicker, with a low drum), 'film' (slow, deep). */
  A.setScene = function (o) {
    if (o.level && SONGS[o.level] && SONGS[o.level] !== song) { song = SONGS[o.level]; chords = song.chords; pent = song.pent; if (A.ready && pad && calm.on) setChord(calm.chord); }
    if (o.layer) layer = o.layer;
  };
  const ARP = [1, 3, 2, 4, 3, 1, 4, 2];
  function pulseStep(k, time) {
    const boss = layer === 'boss', film = layer === 'film', ch = chords[calm.chord % chords.length], s = k % 16;
    if (layer === 'menu') return;
    if (film) { if (s === 0) tone(midi(ch[0] - 12), { time, type: 'sine', vol: 0.12, a: 0.05, d: 1.8, bus: musicBus }); return; }
    if (s % 2 === 0) tone(midi(ch[ARP[(s / 2) % 8]] + 12), { time, type: 'triangle', lp: 2600, vol: boss ? 0.05 : 0.036, a: 0.006, d: 0.34, bus: musicBus, echo: 0.45 });
    if (s === 0 || s === 6 || (boss && s === 10)) tone(midi(ch[0] - (ch[0] > 44 ? 12 : 0)), { time, type: 'triangle', lp: 420, vol: boss ? 0.15 : 0.09, a: 0.01, d: 0.4, bus: musicBus });
    if (boss) {
      if (s % 8 === 0) tone(92, { time, to: 40, glide: 0.2, vol: 0.26, d: 0.3, bus: musicBus });
      if (s % 4 === 2) noise({ time, filter: 'highpass', freq: 6500, q: 0.7, vol: 0.022, d: 0.04, bus: musicBus });
    }
  }
  function pulseOn() {
    if (pulse.timer) return; pulse.next = ac.currentTime + 0.2;
    pulse.timer = setInterval(() => { const st = layer === 'boss' ? 0.135 : 0.18; if (pulse.next < ac.currentTime) pulse.next = ac.currentTime + 0.05; while (pulse.next < ac.currentTime + 0.15) { pulseStep(pulse.step++, pulse.next); pulse.next += st; } }, 30);
  }

  function makePad() {
    const filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 1500; filter.Q.value = 0.6;
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.05;
    const lfoGain = ac.createGain(); lfoGain.gain.value = 600;
    lfo.connect(lfoGain); lfoGain.connect(filter.frequency); lfo.start();
    const out = ac.createGain(); out.gain.value = 0.0001;
    filter.connect(out); out.connect(musicBus);
    const voices = [];
    for (let i = 0; i < 5; i++) for (const det of [-7, 6]) {
      const o = ac.createOscillator(); o.type = i === 0 ? 'sine' : 'triangle'; o.detune.value = det;
      const g = ac.createGain(); g.gain.value = i === 0 ? 0.075 : 0.05;
      o.connect(g); g.connect(filter); o.start();
      voices.push({ o, i });
    }
    return { filter, out, voices };
  }
  function setChord(idx) { const ch = chords[idx % chords.length]; const t = ac.currentTime; pad.voices.forEach(v => v.o.frequency.setTargetAtTime(midi(ch[v.i]), t, 1.2)); }
  function sparkle() {
    if (!calm.on) return;
    tone(midi(pent[Math.floor(Math.random() * pent.length)]), { type: 'sine', vol: 0.045, a: 0.02, d: 1.4, bus: musicBus, echo: 0.8 });
    calm.sparkle = setTimeout(sparkle, 1800 + Math.random() * 3200);
  }
  A.startMusic = function (mood) {
    if (!A.ready) return;
    calm.mood = mood || 'calm';
    if (!pad) pad = makePad();
    const t = ac.currentTime;
    pad.out.gain.cancelScheduledValues(t);
    pad.out.gain.setTargetAtTime(calm.mood === 'title' ? 0.85 : 0.65, t, 1.5);
    if (!calm.on) {
      calm.on = true; setChord(calm.chord);
      calm.timer = setInterval(() => { calm.chord++; setChord(calm.chord); }, 8000);
      sparkle();
    }
    pulseOn();
  };
  A.stopMusic = function () {
    if (!A.ready || !calm.on) return;
    clearInterval(pulse.timer); pulse.timer = null;
    calm.on = false; clearInterval(calm.timer); clearTimeout(calm.sparkle);
    pad.out.gain.setTargetAtTime(0.0001, ac.currentTime, 0.4);
  };

  /* ---------- race music ----------
   * A step sequencer at 126 BPM: kick, clap, hats, a bass line and an arp
   * over Dm - Bb - F - C. Level -1 (trials) drops the drums; level 2 (final
   * lap) doubles the hats and lifts the arp an octave. */
  const prog = [{ r: 38, t: [50, 53, 57, 62] }, { r: 34, t: [46, 50, 53, 58] }, { r: 41, t: [53, 57, 60, 65] }, { r: 36, t: [48, 52, 55, 60] }];
  const SPB = 60 / 126 / 4;
  const bassPat = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0];
  const arpPat = [0, 1, 2, 3, 2, 1, 0, 2, 1, 3, 2, 0, 3, 1, 2, 3];
  function schedStep(step, time) {
    const bar = Math.floor(step / 16) % 4, s = step % 16, ch = prog[bar], lv = race.level;
    const mb = musicBus;
    if (lv >= 0) {
      if (s % 4 === 0) { tone(130, { time, to: 42, glide: 0.18, vol: 0.42, d: 0.26, bus: mb }); }
      if (s === 4 || s === 12) noise({ time, filter: 'bandpass', freq: 1700, q: 0.9, vol: 0.16, d: 0.12, bus: mb });
    }
    if (s % 2 === 0 || lv >= 2) noise({ time, filter: 'highpass', freq: 7500, q: 0.7, vol: s % 4 === 2 ? 0.06 : 0.03, d: 0.04, bus: mb });
    if (bassPat[s]) tone(midi(ch.r + (s === 10 || s === 14 ? 12 : 0)), { time, type: 'sawtooth', lp: 520, q: 4, vol: lv < 0 ? 0.09 : 0.13, d: 0.16, s: 0.3, dur: SPB * 1.4, r: 0.05, bus: mb });
    const note = ch.t[arpPat[s]] + 12 + (lv >= 2 ? 12 : 0);
    tone(midi(note), { time, type: 'square', lp: lv >= 1 ? 3200 : 2200, vol: lv < 0 ? 0.022 : 0.03, d: 0.1, bus: mb, echo: 0.18 });
    if (lv >= 1 && s === 0) tone(midi(ch.t[0] + 24), { time, type: 'triangle', vol: 0.04, a: 0.05, d: 1.2, bus: mb, echo: 0.3 });
  }
  A.startRace = function (level) {
    if (!A.ready) return;
    A.stopRace();
    race.on = true; race.level = level || 0; race.step = 0; race.next = ac.currentTime + 0.1;
    race.timer = setInterval(() => {
      while (race.next < ac.currentTime + 0.15) { schedStep(race.step, race.next); race.step++; race.next += SPB; }
    }, 25);
  };
  A.raceIntensity = l => { if (race.on) race.level = Math.max(race.level < 0 ? -1 : 0, l); };
  A.stopRace = function () { if (race.timer) clearInterval(race.timer); race.on = false; race.timer = null; };

  /* ---------- the film score ----------
   * The opening is cut to this. It has its own channel with a big-hall echo, so a cue can be cut dead
   * (A.score.cut) for real silence, or faded when the player skips. The notes ride the music volume.
   * Kept soft on purpose: slow starts, no hiss or sharp cracks, and nothing much above 3 kHz. While it's on,
   * the ordinary sound effects are turned down to match. */
  let hall = null, sc = null, warm = null;
  const Q = A.score = {
    on() {
      if (!A.ready) return; A.stopMusic();
      if (!hall) {
        hall = ac.createConvolver(); const n = Math.floor(ac.sampleRate * 3.2), b = ac.createBuffer(2, n, ac.sampleRate);
        for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const k = i / n; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.45 * k); d[i] = lp * Math.pow(1 - k, 2.6); } }
        hall.buffer = b; const w = ac.createGain(); w.gain.value = 0.42; hall.connect(w); w.connect(musicBus);
        warm = ac.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 3000; warm.Q.value = 0.4; warm.connect(musicBus); warm.connect(hall);
      }
      Q.cut();   // after the filter above exists, so the first cues go through it too
      sfxBus.gain.setTargetAtTime(A.sfxVol * 0.30, ac.currentTime, 0.1);
    },
    /* Everything still ringing or yet to come stops now. secs: how quickly. */
    cut(secs) {
      if (!A.ready) return; const old = sc, t = ac.currentTime, k = secs || 0.03;
      if (old) { old.gain.cancelScheduledValues(t); old.gain.setTargetAtTime(0.0001, t, k); setTimeout(() => old.disconnect(), k * 6000 + 60); }
      sc = ac.createGain(); sc.gain.value = 0.68; sc.connect(warm || musicBus);
    },
    off() { if (!A.ready || !sc) return; Q.cut(0.35); sc = null; sfxBus.gain.setTargetAtTime(A.sfxVol, ac.currentTime, 0.3); },
    play(name, a, b) { if (!A.ready || A.muted || !sc) return; try { cues[name](a, b); } catch (e) { /* ignore audio hiccups */ } },
  };
  /* Low brass: stacked saws through a filter that opens and shuts, like a horn section leaning in. */
  function brass(n, at, dur, vol, bright) {
    const t = ac.currentTime + at, f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.Q.value = 0.5;
    f.frequency.setValueAtTime(160, t); f.frequency.exponentialRampToValueAtTime(bright || 700, t + dur * 0.35); f.frequency.exponentialRampToValueAtTime(190, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.5, dur * 0.25)); g.gain.linearRampToValueAtTime(vol * 0.6, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [k, d] of [[0, -11], [0, 9], [0, 2], [7, -5], [12, 6]]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n + k); o.detune.value = d; o.connect(f); o.start(t); o.stop(t + dur + 0.05); }
    f.connect(g); g.connect(sc);
  }
  /* A choir-like chord that swells and lets go. */
  function swell(notes, at, dur, vol, lp) {
    const t = ac.currentTime + at, f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(lp || 2200, t + dur * 0.6); f.frequency.linearRampToValueAtTime(700, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.12);
    for (const n of notes) for (const d of [-9, 0, 8]) { const o = ac.createOscillator(); o.type = d ? 'sawtooth' : 'triangle'; o.frequency.value = midi(n); o.detune.value = d; const v = ac.createGain(); v.gain.value = d ? 0.3 : 0.8; o.connect(v); v.connect(f); o.start(t); o.stop(t + dur * 1.15); }
    f.connect(g); g.connect(sc);
  }
  const N = o => noise(Object.assign({ bus: sc }, o)), B = (f, o) => tone(f, Object.assign({ bus: sc }, o));
  const boom = (at, v, len) => { len = len || 1; B(110, { at, to: 34, glide: 0.5 * len, vol: 0.42 * v, a: 0.02, d: 1.1 * len, r: 0.6 }); B(196, { at, to: 82, glide: 0.45, type: 'triangle', vol: 0.16 * v, a: 0.015, d: 0.6 * len, r: 0.3 }); N({ at, filter: 'lowpass', freq: 760, to: 90, glide: 1.0 * len, q: 0.4, vol: 0.34 * v, a: 0.03, d: 1.1 * len, r: 0.5 }); };
  const cues = {
    heart(v) { v = v || 1; for (const [at, k] of [[0, 1], [0.26, 0.6]]) { B(92, { at, to: 48, glide: 0.14, vol: 0.4 * v * k, a: 0.015, d: 0.2 }); B(200, { at, to: 120, glide: 0.09, type: 'triangle', vol: 0.12 * v * k, a: 0.012, d: 0.12 }); } },
    /* A breath of wind that rises for `secs` and lets go. */
    riser(secs, v) { v = v || 1; N({ filter: 'bandpass', freq: 160, to: 1150, glide: secs, q: 0.6, vol: 0.20 * v, a: secs * 0.88, d: 0.25, r: 0.5 }); B(73.4, { to: 146.8, glide: secs, type: 'triangle', vol: 0.09 * v, a: secs * 0.85, d: 0.25, r: 0.5 }); },
    pass(v) { v = v || 1; N({ filter: 'bandpass', freq: 850, to: 170, glide: 0.7, q: 0.6, vol: 0.30 * v, a: 0.18, d: 0.6, r: 0.3 }); },
    drop() { boom(0, 0.8, 1.4); },
    boom(v) { boom(0, 0.7 * (v || 1), 1); },
    /* Far-off thumps, felt more than heard. */
    hit(v) { v = v || 1; N({ filter: 'lowpass', freq: 520, to: 110, glide: 0.35, q: 0.4, vol: 0.30 * v, a: 0.012, d: 0.4, r: 0.3 }); B(104, { to: 46, glide: 0.25, vol: 0.24 * v, a: 0.012, d: 0.3, r: 0.2 }); },
    /* A mountain going over your head: one long, low swell. */
    over(secs) {
      N({ filter: 'lowpass', freq: 80, to: 420, glide: secs * 0.42, q: 0.5, vol: 0.46, a: secs * 0.42, d: secs * 0.5, r: 0.9 });
      B(36.7, { type: 'triangle', vol: 0.26, a: secs * 0.4, d: secs * 0.5, r: 0.9 }); B(73.6, { type: 'triangle', vol: 0.15, a: secs * 0.42, d: secs * 0.5, r: 0.9 }); swell([38, 45, 53], secs * 0.12, secs * 0.8, 0.06, 620);
    },
    braam(n, dur) { brass(n || 26, 0, dur || 2.6, 0.13, 620); brass((n || 26) + 12, 0.04, (dur || 2.6) * 0.9, 0.07, 900); },
    /* A low pulse under the action, slowly closing in. */
    drive(secs, k) { const st = 0.288, n = Math.floor(secs / st); for (let i = 0; i < n; i++) { const g = (k || 1) * (0.5 + 0.5 * i / n); B(midi([38, 38, 41, 38][i % 4]), { at: i * st, type: 'triangle', vol: 0.24 * g, a: 0.02, d: 0.2, r: 0.1 }); B(midi([50, 50, 53, 50][i % 4]), { at: i * st, type: 'triangle', vol: 0.09 * g, a: 0.02, d: 0.16, r: 0.1 }); if (i % 2 === 0) B(92, { at: i * st, to: 46, glide: 0.14, vol: 0.28 * g, a: 0.01, d: 0.22 }); } },
    /* Everybody leaves: four chords that keep climbing. */
    exodus(secs) {
      const ch = [[38, 50, 57, 62, 65], [34, 50, 58, 62, 65], [41, 53, 57, 65, 69], [36, 52, 60, 67, 72]], d = secs / 4;
      ch.forEach((c, i) => { swell(c.slice(1), i * d, d * 1.05, 0.085 + i * 0.016, 1800 + i * 700); B(midi(c[0]), { at: i * d, vol: 0.17, a: 0.12, d: d * 0.95, s: 0.3, r: 0.4 }); for (let j = 0; j < 8; j++) B(midi(c[1 + [0, 2, 3, 1, 2, 3, 1, 3][j]] + 12), { at: i * d + j * d / 8, type: 'triangle', vol: 0.05 + i * 0.012, a: 0.02, d: 0.6, r: 0.4 }); });
    },
    /* The title: one huge open chord. */
    title() { boom(0, 0.55, 1.6); swell([38, 50, 57, 62, 66, 69], 0, 4.8, 0.13, 1900); [74, 78, 81, 86].forEach((n, i) => B(midi(n), { at: 0.12 + i * 0.2, type: 'triangle', vol: 0.055, a: 0.02, d: 1.6, r: 0.9 })); },
    shard(i) { if (i % 2) return; B(midi([74, 78, 81, 83, 86, 90][((i || 0) / 2 | 0) % 6]), { type: 'triangle', vol: 0.07, a: 0.015, d: 0.6, r: 0.4 }); },
    air(secs) { N({ filter: 'bandpass', freq: 380, to: 240, glide: secs, q: 0.5, vol: 0.09, a: secs * 0.4, d: secs * 0.6, r: 0.5 }); },
    /* A crowd running up a metal ramp: soft, uneven footfalls and a low murmur of engines. */
    crowd(secs) {
      N({ filter: 'lowpass', freq: 190, to: 240, glide: secs, q: 0.5, vol: 0.20, a: 0.6, d: secs - 0.6, s: 0.6, r: 0.6 });
      for (let t = 0.05; t < secs - 0.1; t += 0.075 + Math.random() * 0.06) { const v = Math.min(1, t * 1.6) * Math.min(1, (secs - t) * 1.2) * (0.5 + 0.5 * Math.random()); N({ at: t, filter: 'bandpass', freq: 230 + Math.random() * 260, q: 1.1, vol: 0.17 * v, a: 0.012, d: 0.07, r: 0.05 }); }
    },
    /* The big door: a long hum down, and a soft, heavy close. */
    door(secs) { B(82, { to: 58, glide: secs, type: 'triangle', vol: 0.13, a: 0.3, d: secs - 0.3, s: 0.7, r: 0.12 }); N({ filter: 'lowpass', freq: 260, q: 0.5, vol: 0.13, a: 0.3, d: secs - 0.3, s: 0.7, r: 0.12 }); boom(secs, 0.6, 0.8); },
  };

  SG.Audio = A;
})();
