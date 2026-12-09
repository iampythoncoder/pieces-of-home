/* PIECES OF HOME — character voices and animated portraits.
 *
 * Voices use the browser's built-in speech synthesis (Web Speech API), so
 * there are no audio files: each character is "cast" from the voices this
 * computer has, with their own pitch and speed. If speech isn't available,
 * lines still play with subtitles and timing.
 *
 * Portraits are drawn as SVG and animated with CSS: they blink, breathe,
 * and their mouths move while they talk. */
(function () {
  'use strict';
  const SG = window.SG = window.SG || {};
  const V = { enabled: true, volume: 1, speaking: false, cast: {}, ready: false };
  const synth = window.speechSynthesis || null;
  V.supported = !!(synth && window.SpeechSynthesisUtterance);
  // Who sounds like what. Natural (neural) voices come first in every list:
  //   Chrome: "Google US English", "Google UK English Female/Male"
  //   Edge on Windows: "Microsoft Aria/Jenny/Guy/Sonia/Ryan Online (Natural)"
  //   Safari / Mac with downloaded voices: "Ava (Premium)", "Zoe (Premium)", "Evan (Enhanced)"…
  // then the standard voices most computers have. Pitch stays close to 1:
  // pitch-shifting is what makes speech sound robotic.
  const PROFILES = {
    oduya: { want: ['Aria Online', 'Sonia Online', 'Google UK English Female', 'Zoe (Premium)', 'Ava (Premium)', 'Serena', 'Tessa', 'Karen', 'Samantha', 'Zira'], pitch: 0.98, rate: 0.96 },
    reyes: { want: ['Jenny Online', 'Libby Online', 'Google US English', 'Ava (Premium)', 'Allison', 'Moira', 'Samantha', 'Zira'], pitch: 1.0, rate: 1.0 },
    pip: { want: ['Ana Online', 'Emma Online', 'Google US English', 'Zoe (Premium)', 'Shelley (English (United States))', 'Flo (English (United States))', 'Samantha'], pitch: 1.18, rate: 1.04 },
    tomas: { want: ['Guy Online', 'Davis Online', 'Google UK English Male', 'Evan (Enhanced)', 'Grandpa (English (United States))', 'Daniel', 'David'], pitch: 0.92, rate: 0.92 },
    bram: { want: ['Davis Online', 'Guy Online', 'Google UK English Male', 'Nathan (Enhanced)', 'Rocko (English (United States))', 'Daniel', 'Mark'], pitch: 0.9, rate: 0.97 },
    marlo: { want: ['Natasha Online', 'Sonia Online', 'Google UK English Female', 'Karen', 'Tessa', 'Sandy (English (United States))'], pitch: 1.0, rate: 1.04 },
    rook: { want: ['Ryan Online', 'Andrew Online', 'Google UK English Male', 'Eddy (English (United States))', 'Reed (English (United States))', 'Daniel'], pitch: 1.0, rate: 1.0 },
    tamsin: { want: ['Libby Online', 'Maisie Online', 'Google UK English Female', 'Sandy (English (United Kingdom))', 'Moira', 'Zira'], pitch: 1.04, rate: 1.03 },
    juno: { want: ['Michelle Online', 'Emma Online', 'Google US English', 'Flo (English (United Kingdom))', 'Rishi', 'Samantha'], pitch: 1.06, rate: 1.07 },
    kessa: { want: ['Sonia Online', 'Natasha Online', 'Google UK English Female', 'Moira', 'Karen', 'Tessa', 'Zira'], pitch: 0.97, rate: 1.06 },
    sol: { want: ['Andrew Online', 'Christopher Online', 'Google US English', 'Nathan (Enhanced)', 'Reed (English (United States))', 'Alex', 'David'], pitch: 1.0, rate: 0.98 },
    ark: { want: ['Ryan Online', 'Christopher Online', 'Google UK English Male', 'Daniel', 'Reed (English (United Kingdom))', 'David', 'Alex'], pitch: 0.96, rate: 1.04 },
  };
  const SILLY = /Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Albert|Hysterical|Deranged|Pipe Organ|Junior|Ralph|Fred/i;
  const NATURAL = /Natural|Online|Neural|Premium|Enhanced|Google/i;
  function castVoices() {
    if (!V.supported) return;
    const all = synth.getVoices().filter(v => /^en/i.test(v.lang) && !SILLY.test(v.name));
    if (!all.length) return;
    const used = new Set();
    all.sort((a, b) => (NATURAL.test(a.name) ? 0 : 1) - (NATURAL.test(b.name) ? 0 : 1));
    for (const id in PROFILES) {
      const p = PROFILES[id];
      let pick = null;
      for (const w of p.want) { pick = all.find(v => v.name.indexOf(w) >= 0 && !used.has(v.name)) || null; if (pick) break; }
      if (!pick) for (const w of p.want) { pick = all.find(v => v.name.indexOf(w) >= 0) || null; if (pick) break; }
      if (!pick) pick = all.find(v => !used.has(v.name)) || all[0];
      used.add(pick.name);
      V.cast[id] = pick;
    }
    V.natural = Object.values(V.cast).filter(v => NATURAL.test(v.name)).length;
    V.ready = true;
  }
  if (V.supported) { castVoices(); synth.onvoiceschanged = castVoices; }

  /* ---------- recorded lines ----------
   * Drop real recordings in voices/ (see tools/voice-script.js and
   * docs/voice-script.md) and list them in voices/manifest.json. A recording
   * always wins over synthesized speech, and the 3D mouth follows its loudness. */
  V.recordings = {};
  V.key = (who, text) => { let h = 5381; const s = who + '|' + text; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return who + '-' + h.toString(36); };
  V.loadRecordings = function () {
    return fetch('voices/manifest.json').then(r => r.ok ? r.json() : {}).then(m => { V.recordings = m || {}; }).catch(() => {});
  };
  let actx = null, analyser = null, levelBuf = null, audioEl = null;
  V.level = function () {
    if (!analyser || !audioEl || audioEl.paused) return null;
    analyser.getByteTimeDomainData(levelBuf);
    let sum = 0; for (let i = 0; i < levelBuf.length; i++) { const v = (levelBuf[i] - 128) / 128; sum += v * v; }
    return Math.sqrt(sum / levelBuf.length);
  };
  function playRecording(file, token, cb, finish) {
    try {
      if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)(); analyser = actx.createAnalyser(); analyser.fftSize = 1024; levelBuf = new Uint8Array(analyser.fftSize); analyser.connect(actx.destination); }
      if (actx.state === 'suspended') actx.resume();
      audioEl = new Audio('voices/' + file); audioEl.crossOrigin = 'anonymous'; audioEl.volume = V.volume;
      actx.createMediaElementSource(audioEl).connect(analyser);
      // A recording can run longer than the text suggests (slow reading, silence at the start),
      // so the safety timer follows the file's real length once it is known.
      audioEl.onloadedmetadata = function () { if (current === token && isFinite(this.duration)) { clearTimeout(fallback); fallback = setTimeout(finish, this.duration * 1000 + 3000); } };
      audioEl.onplay = () => { if (current === token) { V.speaking = true; cb.start && cb.start(); } };
      audioEl.onended = finish; audioEl.onerror = finish;
      audioEl.play().catch(finish);
      return true;
    } catch (e) { return false; }
  }

  let current = null, fallback = 0;
  /* Speak a line. Calls cb.start(), cb.word(), cb.end() (end always fires, even without speech). */
  V.say = function (who, text, cb) {
    cb = cb || {};
    V.stop();
    const est = 900 + text.length * 62;
    const token = {}; current = token;
    const finish = () => { if (current !== token) return; current = null; V.speaking = false; clearTimeout(fallback); cb.end && cb.end(); };
    const rec = V.recordings[V.key(who, text)];
    if (rec && V.enabled && V.volume > 0 && playRecording(rec, token, cb, finish)) { fallback = setTimeout(finish, est * 2 + 4000); return; }
    if (!V.enabled || !V.supported || V.volume <= 0) {
      V.speaking = true; cb.start && cb.start();
      fallback = setTimeout(finish, Math.min(est, 6500));
      return;
    }
    if (!V.ready) castVoices();
    const p = PROFILES[who] || PROFILES.ark, v = V.cast[who];
    // One utterance per sentence: natural pauses, and no browser cut-offs on long lines.
    const parts = text.match(/[^.!?…]+[.!?…]+["”’)]*|[^.!?…]+$/g) || [text];
    let started = false;
    parts.forEach((part, k) => {
      const u = new SpeechSynthesisUtterance(part.trim());
      if (v) { u.voice = v; u.lang = v.lang; }
      u.pitch = p.pitch; u.rate = p.rate * (0.98 + Math.random() * 0.04); u.volume = V.volume;
      u.onstart = () => { if (current === token && !started) { started = true; V.speaking = true; cb.start && cb.start(); } };
      u.onboundary = () => { if (current === token && cb.word) cb.word(); };
      if (k === parts.length - 1) { u.onend = finish; u.onerror = finish; }
      try { synth.speak(u); } catch (e) { finish(); }
    });
    fallback = setTimeout(finish, est * 1.6 + 2500);
  };
  V.stop = function () {
    current = null; V.speaking = false; clearTimeout(fallback);
    if (audioEl) { try { audioEl.pause(); } catch (e) { /* ignore */ } audioEl = null; }
    if (V.supported) try { synth.cancel(); } catch (e) { /* ignore */ }
  };

  /* ---------- portraits ---------- */
  const LOOKS = {
    oduya: { skin: '#6b4430', hair: '#e6e1d8', style: 'bun', eyes: '#3a2414', top: '#2a3550', trim: '#ffd166', badge: true },
    reyes: { skin: '#c58b5e', hair: '#2a1a12', style: 'long', eyes: '#3a2414', top: '#1f4a3a', trim: '#7dffb2', glasses: true },
    pip: { skin: '#e8b98f', hair: '#ff6b5a', style: 'spiky', eyes: '#2a5a8a', top: '#c45a20', trim: '#ffd166', blush: true, kid: true },
    tomas: { skin: '#a8714e', hair: '#ece8de', style: 'cap', eyes: '#3a2414', top: '#4a5a2a', trim: '#c8e36b', beard: true },
    bram: { skin: '#f0c9a6', hair: '#7a5a3a', style: 'helmet', eyes: '#2a4a6a', top: '#33506a', trim: '#9fd3ff', beard: true },
    marlo: { skin: '#e2b48c', hair: '#151520', style: 'bob', eyes: '#4a2a3a', top: '#4a1f33', trim: '#ff6b9a', scar: false },
    rook: { skin: '#6b4430', hair: '#151520', style: 'short', eyes: '#2a1a12', top: '#3a3260', trim: '#b0a4ff' },
    tamsin: { skin: '#f0c9a6', hair: '#d0703a', style: 'cap', eyes: '#3a6a3a', top: '#5a3a1a', trim: '#ffa34d' },
    juno: { skin: '#8d5a3b', hair: '#3a2440', style: 'bun', eyes: '#2a1a12', top: '#6a5a3a', trim: '#f2c48d', apron: true },
    ark: { skin: '#d8a27a', hair: '#2a1a12', style: 'headset', eyes: '#2a1a12', top: '#283445', trim: '#f2c48d' },
    wren: { skin: '#9a6a4a', hair: '#1d1410', style: 'short', eyes: '#2a1a12', top: '#123844', trim: '#5ef0ff' },
    kessa: { skin: '#5a3624', hair: '#14100e', style: 'bun', eyes: '#2a1a12', top: '#5a3a1a', trim: '#ffb35e', badge: true },
    sol: { skin: '#c99a72', hair: '#2a2430', style: 'short', eyes: '#2a3a5a', top: '#1f3550', trim: '#9fd3ff', glasses: true },
  };
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(c * k))); return '#' + ((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0'); };
  function hairBack(L) {
    if (L.style === 'long') return `<path d="M30 58 Q30 22 60 20 Q90 22 90 58 L94 120 Q60 128 26 120 Z" fill="${L.hair}"/>`;
    if (L.style === 'bob') return `<path d="M32 60 Q30 24 60 22 Q90 24 88 60 L90 92 Q60 98 30 92 Z" fill="${L.hair}"/>`;
    if (L.style === 'bun') return `<circle cx="60" cy="18" r="13" fill="${L.hair}"/>`;
    return '';
  }
  function hairFront(L) {
    const h = L.hair, d = shade(L.hair, 0.8);
    switch (L.style) {
      case 'short': return `<path d="M33 54 Q32 26 60 25 Q88 26 87 54 Q84 40 72 36 Q60 42 44 38 Q36 44 33 54 Z" fill="${h}"/>`;
      case 'bun': return `<path d="M34 52 Q34 28 60 27 Q86 28 86 52 Q80 38 60 36 Q40 38 34 52 Z" fill="${h}"/>`;
      case 'long': return `<path d="M33 60 Q32 26 60 25 Q88 26 87 60 Q82 40 66 36 Q58 46 40 42 Q35 50 33 60 Z" fill="${h}"/>`;
      case 'spiky': return `<path d="M32 54 L30 30 L42 38 L44 18 L54 32 L60 14 L66 32 L76 18 L78 38 L90 30 L88 54 Q80 40 60 40 Q40 40 32 54 Z" fill="${h}"/>`;
      case 'bob': return `<path d="M32 58 Q31 26 60 25 Q89 26 88 58 Q86 44 76 38 L44 38 Q34 44 32 58 Z" fill="${h}"/><path d="M44 38 L76 38 L74 45 L46 45 Z" fill="${d}" opacity="0.5"/>`;
      case 'cap': return `<path d="M32 50 Q32 24 60 24 Q88 24 88 50 Z" fill="${L.trim}"/><path d="M60 46 L100 50 Q100 54 92 54 L60 52 Z" fill="${shade(L.trim, 0.75)}"/><rect x="32" y="46" width="56" height="5" fill="${shade(L.trim, 0.65)}"/>`;
      case 'helmet': return `<path d="M26 60 Q24 14 60 14 Q96 14 94 60 L90 62 Q88 26 60 24 Q32 26 30 62 Z" fill="#d8dee6"/><rect x="28" y="30" width="64" height="5" fill="${L.trim}" opacity="0.9"/><circle cx="60" cy="20" r="3" fill="#ff6b5a"/>`;
      case 'headset': return `<path d="M33 52 Q32 26 60 25 Q88 26 87 52 Q80 38 60 37 Q40 38 33 52 Z" fill="${h}"/><path d="M30 60 Q28 18 60 18 Q92 18 90 60" fill="none" stroke="#222831" stroke-width="5"/><rect x="24" y="54" width="10" height="16" rx="4" fill="#222831"/><rect x="86" y="54" width="10" height="16" rx="4" fill="#222831"/><path d="M30 68 Q34 84 48 86" fill="none" stroke="#222831" stroke-width="3"/><circle cx="50" cy="86" r="3.5" fill="#ff6b5a"/>`;
    }
    return '';
  }
  /* An animated portrait. size: px. */
  V.portrait = function (id, name) {
    const L = LOOKS[id] || LOOKS.ark, k = L.kid ? 0.92 : 1;
    const delay = (id.length * 0.7) % 4;
    return `<svg class="pt" data-who="${id}" viewBox="0 0 120 140" role="img" aria-label="${name || id}">
      <defs><radialGradient id="bg-${id}" cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="${shade(L.trim, 0.45)}"/><stop offset="1" stop-color="#070b14"/></radialGradient></defs>
      <rect width="120" height="140" fill="url(#bg-${id})"/>
      <g class="body-g">
        <path d="M14 140 Q16 104 60 100 Q104 104 106 140 Z" fill="${L.top}"/>
        <path d="M44 102 L60 118 L76 102" fill="none" stroke="${L.trim}" stroke-width="3"/>
        ${L.badge ? `<circle cx="84" cy="122" r="5" fill="${L.trim}"/><circle cx="84" cy="122" r="2" fill="${L.top}"/>` : ''}
        ${L.apron ? `<path d="M40 112 L80 112 L82 140 L38 140 Z" fill="#efe6d6" opacity="0.92"/>` : ''}
        <rect x="52" y="86" width="16" height="18" rx="6" fill="${shade(L.skin, 0.86)}"/>
      </g>
      <g class="head-g" style="animation-delay:-${delay}s">
        ${hairBack(L)}
        <ellipse cx="33" cy="64" rx="5" ry="7" fill="${shade(L.skin, 0.9)}"/><ellipse cx="87" cy="64" rx="5" ry="7" fill="${shade(L.skin, 0.9)}"/>
        <ellipse cx="60" cy="60" rx="${27 * k}" ry="${31 * k}" fill="${L.skin}"/>
        ${L.beard ? `<path d="M36 70 Q40 96 60 98 Q80 96 84 70 Q78 86 60 86 Q42 86 36 70 Z" fill="${L.hair}" opacity="0.95"/>` : ''}
        ${L.blush ? '<ellipse cx="44" cy="72" rx="5" ry="3" fill="#ff8a8a" opacity="0.45"/><ellipse cx="76" cy="72" rx="5" ry="3" fill="#ff8a8a" opacity="0.45"/>' : ''}
        <g class="eyes">
          <ellipse cx="48" cy="60" rx="6.5" ry="5.2" fill="#fff"/><ellipse cx="72" cy="60" rx="6.5" ry="5.2" fill="#fff"/>
          <circle class="iris" cx="48.6" cy="60.4" r="3.4" fill="${L.eyes}"/><circle class="iris" cx="72.6" cy="60.4" r="3.4" fill="${L.eyes}"/>
          <circle cx="49.6" cy="59.2" r="1.1" fill="#fff"/><circle cx="73.6" cy="59.2" r="1.1" fill="#fff"/>
          <g class="lids" style="animation-delay:-${delay * 1.3}s"><rect x="40" y="53" width="17" height="12" fill="${L.skin}"/><rect x="64" y="53" width="17" height="12" fill="${L.skin}"/></g>
        </g>
        <g class="brows"><path d="M41 51 Q48 47 55 50" stroke="${shade(L.hair === '#e6e1d8' || L.hair === '#ece8de' ? '#8a8378' : L.hair, 1)}" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M65 50 Q72 47 79 51" stroke="${shade(L.hair === '#e6e1d8' || L.hair === '#ece8de' ? '#8a8378' : L.hair, 1)}" stroke-width="2.6" fill="none" stroke-linecap="round"/></g>
        ${L.glasses ? '<g fill="none" stroke="#1a2a30" stroke-width="2"><circle cx="48" cy="60" r="8.5"/><circle cx="72" cy="60" r="8.5"/><path d="M56.5 60 L63.5 60"/></g>' : ''}
        <path d="M58 64 Q60 72 63 70" fill="none" stroke="${shade(L.skin, 0.72)}" stroke-width="2" stroke-linecap="round"/>
        <g class="mouth">
          <path class="m0" d="M50 79 Q60 84 70 79" fill="none" stroke="#5a2a22" stroke-width="2.4" stroke-linecap="round"/>
          <ellipse class="m1" cx="60" cy="80" rx="6.5" ry="3.2" fill="#4a1a18"/>
          <g class="m2"><ellipse cx="60" cy="80.5" rx="7.5" ry="5.8" fill="#4a1a18"/><ellipse cx="60" cy="83.5" rx="4.5" ry="2.2" fill="#d86a6a"/><rect x="54.5" y="75" width="11" height="2.4" rx="1" fill="#fff"/></g>
        </g>
        ${hairFront(L)}
      </g>
    </svg>`;
  };
  /* Move the mouth while a portrait is talking. */
  let mouthTimer = 0;
  V.animateMouth = function (root, on) {
    clearInterval(mouthTimer);
    const svg = root && root.querySelector('svg.pt'); if (!svg) return;
    svg.classList.toggle('talking', !!on);
    const set = n => { svg.classList.remove('mo0', 'mo1', 'mo2'); svg.classList.add('mo' + n); };
    if (!on) { set(0); return; }
    let last = 0;
    mouthTimer = setInterval(() => { let n = Math.random() < 0.18 ? 0 : Math.random() < 0.55 ? 1 : 2; if (n === last && n) n = 3 - n; last = n; set(n); }, 95);
  };
  V.word = function (root) { const svg = root && root.querySelector('svg.pt'); if (svg) { svg.classList.remove('mo0', 'mo1'); svg.classList.add('mo2'); } };
  SG.Voice = V;
})();
