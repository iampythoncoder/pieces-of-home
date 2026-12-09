/* LONG HAUL — procedural audio.
 * Every sound and the music are synthesized live with the Web Audio API.
 * No audio files, so there are no third-party sound licenses to track.
 * Browsers only allow audio after the player clicks or presses a key, so
 * init() is called from the first input event. */
(function () {
  'use strict';
  const LH = window.LH = window.LH || {};
  const A = { ready: false, sfxVol: 0.8, musicVol: 0.55, muted: false };
  let ac, master, sfxBus, musicBus, comp, noiseBuf, delay, delayFb, delayWet;
  let pad = null, music = { on: false, mood: 'calm', chord: 0, timer: null, sparkleTimer: null, storm: null };

  const midi = n => 440 * Math.pow(2, (n - 69) / 12);

  A.init = function () {
    if (A.ready) { if (ac.state === 'suspended') ac.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try { ac = new Ctx(); } catch (e) { return; }
    comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3.5; comp.attack.value = 0.01; comp.release.value = 0.25;
    master = ac.createGain(); master.gain.value = A.muted ? 0 : 0.9;
    sfxBus = ac.createGain(); sfxBus.gain.value = A.sfxVol;
    musicBus = ac.createGain(); musicBus.gain.value = A.musicVol;
    // A shared echo for sparkles and chimes.
    delay = ac.createDelay(1.5); delay.delayTime.value = 0.38;
    delayFb = ac.createGain(); delayFb.gain.value = 0.38;
    delayWet = ac.createGain(); delayWet.gain.value = 0.35;
    const dlp = ac.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2600;
    delay.connect(dlp); dlp.connect(delayFb); delayFb.connect(delay); dlp.connect(delayWet); delayWet.connect(master);
    sfxBus.connect(master); musicBus.connect(master); master.connect(comp); comp.connect(ac.destination);
    // One second of white noise, reused by every noisy sound.
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    A.ready = true;
  };

  A.setSfx = v => { A.sfxVol = v; if (A.ready) sfxBus.gain.setTargetAtTime(v, ac.currentTime, 0.05); };
  A.setMusic = v => { A.musicVol = v; if (A.ready) musicBus.gain.setTargetAtTime(v, ac.currentTime, 0.2); };
  A.setMuted = m => { A.muted = m; if (A.ready) master.gain.setTargetAtTime(m ? 0 : 0.9, ac.currentTime, 0.05); };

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
    const t = ac.currentTime + (opt.at || 0);
    const o = ac.createOscillator(); o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opt.to) o.frequency.exponentialRampToValueAtTime(opt.to, t + (opt.glide || 0.2));
    if (opt.detune) o.detune.value = opt.detune;
    const g = ac.createGain();
    env(g, t, opt.a || 0.005, opt.vol || 0.2, opt.d || 0.15, opt.s || 0.0001, opt.r || 0.08, opt.dur);
    let node = o;
    if (opt.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opt.lp; node.connect(f); node = f; }
    node.connect(g); g.connect(opt.bus || sfxBus);
    if (opt.echo) { const s = ac.createGain(); s.gain.value = opt.echo; g.connect(s); s.connect(delay); }
    o.start(t); o.stop(t + (opt.dur || (opt.a || 0.005) + (opt.d || 0.15)) + (opt.r || 0.08) + 0.05);
    return o;
  }
  function noise(opt) {
    opt = opt || {};
    const t = ac.currentTime + (opt.at || 0);
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = opt.filter || 'bandpass';
    f.frequency.setValueAtTime(opt.freq || 1000, t);
    if (opt.to) f.frequency.exponentialRampToValueAtTime(opt.to, t + (opt.glide || 0.3));
    f.Q.value = opt.q || 1;
    const g = ac.createGain();
    env(g, t, opt.a || 0.003, opt.vol || 0.2, opt.d || 0.08, opt.s || 0.0001, opt.r || 0.05, opt.dur);
    src.connect(f); f.connect(g); g.connect(opt.bus || sfxBus);
    src.start(t, Math.random() * 0.5); src.stop(t + (opt.dur || (opt.a || 0.003) + (opt.d || 0.08)) + (opt.r || 0.05) + 0.05);
  }

  /* ---------- sound effects ---------- */
  const fx = {
    thrust() { noise({ filter: 'lowpass', freq: 900, to: 200, glide: 0.6, q: 0.8, vol: 0.35, a: 0.01, d: 0.7 }); tone(70, { to: 45, glide: 0.5, type: 'sawtooth', lp: 300, vol: 0.18, d: 0.6 }); },
    launch() { noise({ filter: 'bandpass', freq: 400, to: 2400, glide: 0.8, q: 0.7, vol: 0.28, a: 0.02, d: 0.9 }); tone(55, { to: 110, glide: 0.7, type: 'sawtooth', lp: 400, vol: 0.2, a: 0.02, d: 0.9 }); },
    dock() { [69, 74, 78, 81, 86].forEach((n, i) => tone(midi(n), { at: i * 0.07, type: 'triangle', vol: 0.08, d: 0.7, echo: 0.4 })); noise({ freq: 1800, q: 4, vol: 0.06, d: 0.1 }); },
    crash() { noise({ filter: 'lowpass', freq: 600, to: 80, glide: 0.6, q: 0.6, vol: 0.5, a: 0.005, d: 0.9 }); tone(90, { to: 40, glide: 0.5, type: 'square', lp: 400, vol: 0.2, d: 0.6 }); },
    alarm() { tone(880, { type: 'square', lp: 2000, vol: 0.04, d: 0.07 }); tone(660, { at: 0.1, type: 'square', lp: 2000, vol: 0.04, d: 0.07 }); },
    pod() { [81, 88, 93].forEach((n, i) => tone(midi(n), { at: i * 0.05, vol: 0.06, d: 0.35, echo: 0.5 })); },
    whoosh() { noise({ filter: 'bandpass', freq: 300, to: 3000, glide: 0.7, q: 1.2, vol: 0.22, a: 0.15, d: 0.6 }); },
    tick() { tone(1700, { vol: 0.015, d: 0.02 }); },
    onTarget() { tone(midi(79), { vol: 0.05, d: 0.18 }); tone(midi(86), { at: 0.07, vol: 0.05, d: 0.3, echo: 0.3 }); },
    turn() { noise({ freq: 2200, q: 3, vol: 0.16, d: 0.035 }); tone(130, { to: 62, glide: 0.11, vol: 0.32, d: 0.13 }); },
    settle() { tone(82, { to: 55, glide: 0.18, vol: 0.18, d: 0.2 }); noise({ freq: 500, q: 2, vol: 0.05, d: 0.08 }); },
    align() { tone(988, { vol: 0.07, d: 0.25, echo: 0.4 }); tone(1480, { at: 0.06, vol: 0.05, d: 0.3, echo: 0.4 }); },
    powerOn() { tone(320, { to: 960, glide: 0.18, type: 'triangle', vol: 0.09, d: 0.22 }); tone(1318, { at: 0.12, vol: 0.06, d: 0.4, echo: 0.5 }); },
    powerOff() { tone(700, { to: 180, glide: 0.25, type: 'triangle', vol: 0.08, d: 0.28 }); },
    step() { tone(1900 + Math.random() * 300, { vol: 0.018, d: 0.03 }); },
    send() { [62, 69, 74].forEach((n, i) => tone(midi(n), { at: i * 0.05, type: 'triangle', vol: 0.06, d: 0.18 })); },
    arrive() { [74, 77, 81, 86].forEach((n, i) => tone(midi(n), { at: i * 0.07, type: 'triangle', vol: 0.08, d: 0.5, echo: 0.35 })); },
    blocked() { tone(140, { type: 'square', lp: 700, vol: 0.09, d: 0.09 }); tone(118, { at: 0.13, type: 'square', lp: 700, vol: 0.09, d: 0.12 }); },
    ui() { tone(1350, { vol: 0.035, d: 0.03 }); },
    hover() { tone(2100, { vol: 0.012, d: 0.02 }); },
    blip() { tone(880 + Math.random() * 120, { vol: 0.02, d: 0.025, type: 'triangle' }); },
    choice() { tone(660, { vol: 0.05, d: 0.06, type: 'triangle' }); tone(990, { at: 0.05, vol: 0.04, d: 0.08 }); },
    hint() { tone(midi(81), { vol: 0.05, d: 0.2, echo: 0.4 }); tone(midi(86), { at: 0.1, vol: 0.05, d: 0.3, echo: 0.4 }); },
    xp() { tone(midi(86), { vol: 0.04, d: 0.12 }); tone(midi(93), { at: 0.06, vol: 0.035, d: 0.2, echo: 0.3 }); },
    levelUp() { [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => tone(midi(n), { at: i * 0.06, type: 'triangle', vol: 0.07, d: 0.45, echo: 0.35 })); noise({ filter: 'highpass', freq: 6000, vol: 0.04, a: 0.2, d: 0.6, at: 0.2 }); },
    clamp() { noise({ freq: 620, q: 9, vol: 0.3, d: 0.25 }); tone(196, { to: 98, glide: 0.3, type: 'square', lp: 900, vol: 0.12, d: 0.3 }); tone(1240, { at: 0.02, vol: 0.05, d: 0.6, echo: 0.3 }); },
    unseal() { noise({ filter: 'highpass', freq: 3000, vol: 0.08, a: 0.01, d: 0.4 }); tone(523, { at: 0.1, type: 'triangle', vol: 0.06, d: 0.3 }); tone(784, { at: 0.2, type: 'triangle', vol: 0.06, d: 0.4, echo: 0.3 }); },
    spinUp() { tone(48, { to: 190, glide: 2.2, type: 'sawtooth', lp: 600, vol: 0.1, a: 0.3, d: 2.4, s: 0.6, r: 0.8, dur: 2.2 }); },
    water() { noise({ filter: 'lowpass', freq: 3800, to: 260, glide: 1.1, q: 0.7, vol: 0.32, a: 0.02, d: 1.2 }); for (let i = 0; i < 9; i++) tone(1200 + Math.random() * 1800, { at: 0.2 + Math.random() * 1.2, vol: 0.025, d: 0.06 }); },
    lightsOn() { tone(midi(79), { vol: 0.04, d: 0.25, echo: 0.3 }); },
    thunder() { noise({ filter: 'lowpass', freq: 180, q: 0.5, vol: 0.5, a: 0.05, d: 2.6, at: 0.3 + Math.random() * 0.6 }); noise({ filter: 'lowpass', freq: 600, q: 0.5, vol: 0.12, a: 0.005, d: 0.4 }); },
    reveal() { [69, 76, 81].forEach((n, i) => tone(midi(n), { at: i * 0.09, vol: 0.05, d: 0.4, echo: 0.4 })); },
    launch() {
      noise({ filter: 'bandpass', freq: 300, to: 4000, glide: 2.0, q: 0.8, vol: 0.2, a: 0.4, d: 2.2 });
      tone(36, { to: 72, glide: 2, type: 'sawtooth', lp: 400, vol: 0.18, a: 0.3, d: 2.5, s: 0.5, r: 1.2, dur: 2.3 });
      [50, 57, 62, 66, 69, 74].forEach((n, i) => tone(midi(n), { at: 1.6 + i * 0.08, type: 'triangle', vol: 0.07, a: 0.05, d: 2.4, echo: 0.4 }));
    },
    boot() {
      tone(midi(38), { type: 'sawtooth', lp: 500, vol: 0.12, a: 0.6, d: 1.5, s: 0.4, r: 1.5, dur: 1.6 });
      [62, 69, 74, 76, 81].forEach((n, i) => tone(midi(n), { at: 0.15 + i * 0.12, type: 'triangle', vol: 0.06, a: 0.02, d: 1.4, echo: 0.45 }));
    },
    complete() { [62, 66, 69, 74].forEach((n, i) => tone(midi(n), { at: i * 0.11, type: 'triangle', vol: 0.08, a: 0.01, d: 0.9, echo: 0.4 })); tone(midi(50), { type: 'sine', vol: 0.12, a: 0.05, d: 1.4 }); },
  };

  A.play = function (name) {
    if (!A.ready || A.muted) return;
    const f = fx[name];
    if (f) { try { f(); } catch (e) { /* ignore audio hiccups */ } }
  };

  /* ---------- generative music ----------
   * A slow pad cycles through four chords in D dorian. Every few seconds a
   * soft "ping" from the D minor pentatonic scale echoes through the delay. */
  const chords = [
    [50, 57, 60, 65, 64], // Dm9
    [46, 53, 57, 62, 60], // Bbmaj9
    [48, 53, 57, 64, 67], // F/C add9
    [43, 50, 55, 58, 62], // Gm9
  ];
  const stormChords = [[50, 57, 60, 65, 63], [46, 53, 58, 61, 65], [44, 51, 56, 60, 63], [45, 52, 57, 61, 64]];
  const pent = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84];

  function makePad() {
    const filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 900; filter.Q.value = 0.6;
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.05;
    const lfoGain = ac.createGain(); lfoGain.gain.value = 380;
    lfo.connect(lfoGain); lfoGain.connect(filter.frequency); lfo.start();
    const out = ac.createGain(); out.gain.value = 0.0001;
    filter.connect(out); out.connect(musicBus);
    const voices = [];
    for (let i = 0; i < 5; i++) {
      for (const det of [-7, 6]) {
        const o = ac.createOscillator(); o.type = i === 0 ? 'sine' : 'triangle'; o.detune.value = det;
        const g = ac.createGain(); g.gain.value = i === 0 ? 0.11 : 0.045;
        o.connect(g); g.connect(filter); o.start();
        voices.push({ o, i });
      }
    }
    return { filter, out, voices, lfo };
  }

  function setChord(idx) {
    const set = music.mood === 'storm' ? stormChords : chords;
    const ch = set[idx % set.length];
    const t = ac.currentTime;
    pad.voices.forEach(v => v.o.frequency.setTargetAtTime(midi(ch[v.i]), t, 1.2));
  }

  function sparkle() {
    if (!music.on) return;
    const n = pent[Math.floor(Math.random() * pent.length)];
    tone(midi(n), { type: 'sine', vol: 0.035, a: 0.02, d: 1.2, bus: musicBus, echo: 0.8 });
    music.sparkleTimer = setTimeout(sparkle, 1800 + Math.random() * 3200);
  }

  A.startMusic = function (mood) {
    if (!A.ready) return;
    music.mood = mood || 'calm';
    if (!pad) pad = makePad();
    const t = ac.currentTime;
    pad.out.gain.cancelScheduledValues(t);
    pad.out.gain.setTargetAtTime(music.mood === 'title' ? 0.85 : 0.7, t, 1.5);
    if (!music.on) {
      music.on = true;
      setChord(music.chord);
      music.timer = setInterval(() => { music.chord++; setChord(music.chord); }, 8000);
      sparkle();
    } else setChord(music.chord);
    // Storm: add a filtered rumble bed.
    if (music.mood === 'storm' && !music.storm) {
      const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 140;
      const g = ac.createGain(); g.gain.value = 0.0001; g.gain.setTargetAtTime(0.11, t, 2);
      src.connect(f); f.connect(g); g.connect(musicBus); src.start();
      music.storm = { src, g };
    } else if (music.mood !== 'storm' && music.storm) {
      music.storm.g.gain.setTargetAtTime(0.0001, t, 1);
      const s = music.storm; setTimeout(() => { try { s.src.stop(); } catch (e) {} }, 4000);
      music.storm = null;
    }
  };

  LH.Audio = A;
})();
