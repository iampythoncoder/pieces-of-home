/* PIECES OF HOME — make every spoken line with an AI voice, in one command.
 *
 *   node tools/make-voices.js --dry      who gets which voice, how many lines and characters
 *   node tools/make-voices.js --setup    one time: install Kokoro, a free open-source voice model
 *                                        (Apache 2.0) that runs on this computer. No account.
 *                                        Downloads about 400 MB into .tts/ (not part of the game).
 *   node tools/make-voices.js            make every line that has no recording yet, with Kokoro
 *
 *   ELEVENLABS_API_KEY=your-key node tools/make-voices.js --engine elevenlabs
 *                                        the same with ElevenLabs (an account is needed, and
 *                                        its terms say 18+; the free plan's 10,000 credits a
 *                                        month cover the whole script once, and anything
 *                                        published must credit "elevenlabs.io")
 * Options
 *   --only pip,bram      just these characters
 *   --voice pip=af_sky   try a different voice for a character (repeatable)
 *   --redo               remake lines this tool made before (your own recordings are never touched)
 *   --limit 5            stop after 5 lines, for a quick test
 *   --model eleven_flash_v2_5   ElevenLabs model (default eleven_multilingual_v2)
 *
 * Files go in voices/ as voices/<who>-<code>.mp3 and voices/manifest.json is rebuilt, so the game
 * plays them and the 3D mouths follow the audio. Lines that already have a file are skipped, so
 * after you edit a line, run this again and only that line is made. voices/ai-voices.json lists
 * every AI-made line and its voice, for the Resources and AI Reflection. Needs ffmpeg for mp3
 * (brew install ffmpeg); without it Kokoro lines are saved as .wav. Listen to everything at
 * tools/listen.html. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn, spawnSync } = require('child_process');
const { lines, people } = require('./lines.js');
const { writeManifest } = require('./voice-script.js');

const ROOT = path.join(__dirname, '..');
const VOICES = path.join(ROOT, 'voices');
const TTS = path.join(ROOT, '.tts');
const VENV_PY = path.join(TTS, 'venv', 'bin', 'python');
const MODELS = path.join(TTS, 'models');
const KOKORO_FILES = {
  full: { name: 'kokoro-v1.0.onnx', size: 325532387 },
  small: { name: 'kokoro-v1.0.int8.onnx', size: 92361271 },
  voices: { name: 'voices-v1.0.bin', size: 28214398 },
};
const KOKORO_URL = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/';
const KOKORO_PIP = 'kokoro-onnx==0.6.1';

/* Casting. Kokoro voice names: a = American, b = British, f = female, m = male.
 * pitch shifts the voice up a little (1 = unchanged); radio adds a cockpit-radio filter. */
const CAST = {
  kokoro: {
    oduya: { voice: 'bf_emma', speed: 0.94 },
    reyes: { voice: 'af_heart', speed: 1.0 },
    pip: { voice: 'af_bella', speed: 1.05, pitch: 1.07 },
    tomas: { voice: 'bm_george', speed: 0.9 },
    bram: { voice: 'am_fenrir', speed: 0.95 },
    marlo: { voice: 'bf_isabella', speed: 1.02 },
    rook: { voice: 'am_puck', speed: 1.0 },
    tamsin: { voice: 'af_kore', speed: 1.03 },
    juno: { voice: 'af_sarah', speed: 1.06 },
    ark: { voice: 'am_michael', speed: 1.02, radio: true },
  },
  // ElevenLabs: the first of these names found in your account's voice list is used.
  elevenlabs: {
    oduya: { want: ['Alice', 'Charlotte', 'Matilda'], stability: 0.5 },
    reyes: { want: ['Sarah', 'Matilda', 'Laura'], stability: 0.45 },
    pip: { want: ['Laura', 'Jessica', 'Lily'], stability: 0.35, style: 0.5 },
    tomas: { want: ['Bill', 'George', 'Daniel'], stability: 0.5 },
    bram: { want: ['Callum', 'Brian', 'Roger'], stability: 0.4 },
    marlo: { want: ['Charlotte', 'River', 'Alice'], stability: 0.4 },
    rook: { want: ['Liam', 'Will', 'Charlie'], stability: 0.4 },
    tamsin: { want: ['Lily', 'Alice', 'Charlotte'], stability: 0.45 },
    juno: { want: ['Jessica', 'River', 'Laura'], stability: 0.35 },
    ark: { want: ['Daniel', 'George', 'Eric'], stability: 0.6, radio: true },
  },
};
// How the voices should say words they might get wrong. Only changes the audio, not the subtitles.
const SAY = [];

/* ---------- arguments ---------- */
const argv = process.argv.slice(2);
const opt = { engine: 'kokoro', only: null, redo: false, limit: Infinity, dry: false, setup: false, small: false, model: 'eleven_multilingual_v2', voice: {} };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i], v = () => argv[++i];
  if (a === '--engine') opt.engine = v();
  else if (a === '--only') opt.only = new Set(v().split(','));
  else if (a === '--redo') opt.redo = true;
  else if (a === '--limit') opt.limit = +v();
  else if (a === '--dry') opt.dry = true;
  else if (a === '--setup') opt.setup = true;
  else if (a === '--small') opt.small = true;
  else if (a === '--model') opt.model = v();
  else if (a === '--voice') { const [w, n] = v().split('='); opt.voice[w] = n; }
  else { console.error('Unknown option ' + a + '. See the top of tools/make-voices.js.'); process.exit(1); }
}
if (!CAST[opt.engine]) { console.error('Engine must be kokoro or elevenlabs.'); process.exit(1); }

const has = cmd => spawnSync('which', [cmd]).status === 0;
const FFMPEG = has('ffmpeg');
const mb = n => (n / 1048576).toFixed(0) + ' MB';
const recordPath = path.join(VOICES, 'ai-voices.json');
const record = fs.existsSync(recordPath) ? JSON.parse(fs.readFileSync(recordPath, 'utf8')) : {};
const saveRecord = () => fs.writeFileSync(recordPath, JSON.stringify(record, null, 1));
const existing = () => { const m = {}; if (fs.existsSync(VOICES)) for (const f of fs.readdirSync(VOICES)) if (/\.(mp3|m4a|wav|ogg)$/i.test(f)) m[f.replace(/\.[^.]+$/, '')] = f; return m; };
const sayText = t => SAY.reduce((s, [a, b]) => s.split(a).join(b), t);

/* ---------- one-time setup for Kokoro ---------- */
function findPython() {
  for (const p of ['python3.13', 'python3.12', 'python3.11', 'python3.10', 'python3']) {
    const r = spawnSync(p, ['-c', 'import sys;print(sys.version_info[0]*100+sys.version_info[1])'], { encoding: 'utf8' });
    const v = +String(r.stdout).trim();
    if (r.status === 0 && v >= 310 && v <= 313) return p;
  }
  return null;
}
function run(cmd, args) { const r = spawnSync(cmd, args, { stdio: 'inherit' }); if (r.status !== 0) throw new Error(cmd + ' ' + args.join(' ') + ' failed'); }
function setup() {
  fs.mkdirSync(MODELS, { recursive: true });
  if (!fs.existsSync(VENV_PY)) {
    const py = findPython();
    if (!py) throw new Error('Kokoro needs Python 3.10 to 3.13. Install one from python.org and try again.');
    console.log('Making a private Python environment in .tts/venv …');
    run(py, ['-m', 'venv', path.join(TTS, 'venv')]);
  }
  console.log('Installing ' + KOKORO_PIP + ' (about 45 MB) …');
  run(VENV_PY, ['-m', 'pip', 'install', '--disable-pip-version-check', '-q', KOKORO_PIP]);
  for (const f of [opt.small ? KOKORO_FILES.small : KOKORO_FILES.full, KOKORO_FILES.voices]) {
    const dest = path.join(MODELS, f.name);
    if (fs.existsSync(dest) && fs.statSync(dest).size === f.size) { console.log(f.name + ' already downloaded.'); continue; }
    console.log(`Downloading ${f.name} (${mb(f.size)}) …`);
    run('curl', ['-L', '--fail', '--progress-bar', '-o', dest + '.part', KOKORO_URL + f.name]);
    if (fs.statSync(dest + '.part').size !== f.size) throw new Error(f.name + ' did not download completely. Run --setup again.');
    fs.renameSync(dest + '.part', dest);
  }
  console.log('Kokoro is ready. Now run: node tools/make-voices.js');
}
function kokoroModel() {
  for (const f of [KOKORO_FILES.full, KOKORO_FILES.small]) { const p = path.join(MODELS, f.name); if (fs.existsSync(p)) return p; }
  return null;
}

/* ---------- clean-up and mp3 ---------- */
function finish(src, sr, who, c, k) {
  if (!FFMPEG) { const ext = path.extname(src); fs.copyFileSync(src, path.join(VOICES, k + ext)); return k + ext; }
  const af = [];
  if (c.pitch && c.pitch !== 1) af.push(`asetrate=${Math.round(sr * c.pitch)}`, `aresample=${sr}`, `atempo=${(1 / c.pitch).toFixed(4)}`);
  // trim silence at both ends
  af.push('silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.04', 'areverse',
    'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.08', 'areverse');
  if (c.radio) af.push('highpass=f=320', 'lowpass=f=3300', 'acompressor=threshold=0.12:ratio=4:attack=4:release=80');
  af.push('loudnorm=I=-16:TP=-1.5:LRA=11', 'adelay=delays=70:all=1', 'apad=pad_dur=0.25');
  const out = path.join(VOICES, k + '.mp3');
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-af', af.join(','), '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', out], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('ffmpeg failed on ' + k + ': ' + r.stderr);
  for (const ext of ['.wav', '.m4a', '.ogg']) { const old = path.join(VOICES, k + ext); if (record[k] && fs.existsSync(old)) fs.unlinkSync(old); }
  return k + '.mp3';
}

/* ---------- engines ---------- */
async function kokoro(todo, tmp) {
  const model = kokoroModel();
  if (!fs.existsSync(VENV_PY) || !model || !fs.existsSync(path.join(MODELS, KOKORO_FILES.voices.name)))
    throw new Error('Kokoro is not installed yet. Run: node tools/make-voices.js --setup');
  const jobs = todo.map(l => {
    const c = l.cast;
    return { key: l.key, text: sayText(l.text), voice: c.voice, speed: c.speed || 1, lang: c.voice[0] === 'b' ? 'en-gb' : 'en-us', out: path.join(tmp, l.key + '.wav') };
  });
  const jobsFile = path.join(tmp, 'jobs.json');
  fs.writeFileSync(jobsFile, JSON.stringify(jobs));
  const byKey = Object.fromEntries(todo.map(l => [l.key, l]));
  let n = 0;
  await new Promise((resolve, reject) => {
    const p = spawn(VENV_PY, ['-I', path.join(__dirname, 'tts', 'kokoro_batch.py'), model, path.join(MODELS, KOKORO_FILES.voices.name), jobsFile], { stdio: ['ignore', 'pipe', 'inherit'] });
    let buf = '';
    p.stdout.on('data', d => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const s = buf.slice(0, i); buf = buf.slice(i + 1);
        let msg; try { msg = JSON.parse(s); } catch (e) { continue; }
        const l = byKey[msg.key];
        try {
          const file = finish(path.join(tmp, l.key + '.wav'), msg.sr, l.who, l.cast, l.key);
          record[l.key] = { who: l.who, engine: 'kokoro', voice: l.cast.voice, file, text: l.text };
          saveRecord();
          console.log(`[${++n}/${todo.length}] ${l.who.padEnd(6)} ${String(msg.seconds).padStart(5)}s  ${l.text.slice(0, 60)}`);
        } catch (e) { p.kill(); reject(e); }
      }
    });
    p.on('error', reject);
    p.on('close', code => code === 0 ? resolve() : reject(new Error('Kokoro stopped (exit ' + code + ').')));
  });
}

async function elevenlabs(todo, tmp) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error('Set ELEVENLABS_API_KEY first (ElevenLabs → Developers → API keys).');
  const H = { 'xi-api-key': apiKey };
  const vr = await fetch('https://api.elevenlabs.io/v1/voices', { headers: H });
  if (!vr.ok) throw new Error('ElevenLabs refused the API key (' + vr.status + ').');
  const list = (await vr.json()).voices || [];
  const used = new Set(), ids = {};
  for (const who of new Set(todo.map(l => l.who))) {
    const c = todo.find(l => l.who === who).cast;
    const want = c.voice ? [c.voice] : c.want;
    let v = null;
    for (const w of want) { v = list.find(x => (x.voice_id === w || x.name.toLowerCase().startsWith(w.toLowerCase())) && !used.has(x.voice_id)); if (v) break; }
    if (!v) v = list.find(x => !used.has(x.voice_id)) || list[0];
    if (!v) throw new Error('No voices in this ElevenLabs account.');
    used.add(v.voice_id); ids[who] = v;
    console.log(`${who.padEnd(6)} → ${v.name}`);
  }
  let n = 0, fails = 0;
  for (const l of todo) {
    const v = ids[l.who], c = l.cast;
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.voice_id}?output_format=mp3_44100_128`, {
      method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text: sayText(l.text), model_id: opt.model, voice_settings: { stability: c.stability ?? 0.45, similarity_boost: 0.8, style: c.style ?? 0.3, use_speaker_boost: true } }),
    });
    if (!r.ok) {
      const body = await r.text();
      if (/quota|credits/i.test(body)) throw new Error('Out of ElevenLabs credits. Lines made so far are kept; run again next month or with --only.');
      console.error(`ElevenLabs error ${r.status} on ${l.key}: ${body.slice(0, 200)}`);
      if (++fails >= 3) throw new Error('Stopping after 3 errors.');
      continue;
    }
    fails = 0;
    const src = path.join(tmp, l.key + '.src.mp3');
    fs.writeFileSync(src, Buffer.from(await r.arrayBuffer()));
    const file = finish(src, 44100, l.who, c, l.key);
    record[l.key] = { who: l.who, engine: 'elevenlabs', model: opt.model, voice: v.name, file, text: l.text };
    saveRecord();
    console.log(`[${++n}/${todo.length}] ${l.who.padEnd(6)} ${l.text.slice(0, 60)}`);
  }
}

/* ---------- main ---------- */
async function main() {
  if (opt.setup) return setup();
  fs.mkdirSync(VOICES, { recursive: true });
  const cast = who => {
    const base = CAST[opt.engine][who];
    if (!base) throw new Error('No voice cast for "' + who + '". Add one to CAST in tools/make-voices.js.');
    const c = { ...base };
    if (opt.voice[who]) { c.voice = opt.voice[who]; c.want = [opt.voice[who]]; }
    return c;
  };
  const have = existing();
  const all = lines.filter(l => !opt.only || opt.only.has(l.who)).map(l => ({ ...l, cast: cast(l.who) }));
  const todo = all.filter(l => !have[l.key] || (opt.redo && record[l.key])).slice(0, opt.limit);

  // AI-made files for lines that no longer exist in the game (the text was edited)
  const current = new Set(lines.map(l => l.key));
  const stale = Object.keys(record).filter(k => !current.has(k));

  const chars = todo.reduce((s, l) => s + l.text.length, 0);
  if (opt.dry) {
    const by = {};
    for (const l of all) { const b = by[l.who] = by[l.who] || { lines: 0, todo: 0, chars: 0, cast: l.cast }; b.lines++; if (todo.includes(l)) { b.todo++; b.chars += l.text.length; } }
    console.log(`Engine: ${opt.engine}\n`);
    for (const who in by) {
      const b = by[who], c = b.cast, name = (people[who] || {}).name || who;
      const voice = opt.engine === 'kokoro' ? c.voice + (c.pitch ? ' (pitched up)' : '') + (c.radio ? ' (radio)' : '') : c.want.join(' / ') + (c.radio ? ' (radio)' : '');
      console.log(`${name.padEnd(14)} ${voice.padEnd(28)} ${String(b.todo).padStart(3)} of ${String(b.lines).padStart(3)} lines to make  ${b.chars} characters`);
    }
    console.log(`\n${todo.length} lines to make, ${chars} characters.`);
    if (opt.engine === 'elevenlabs') console.log(`ElevenLabs cost: about ${Math.ceil(chars * (/flash|turbo/.test(opt.model) ? 0.5 : 1))} credits with ${opt.model} (free plan: 10,000 a month).`);
    if (stale.length) console.log(`${stale.length} AI-made files belong to lines that changed; they will be removed.`);
    if (!FFMPEG) console.log('ffmpeg not found: files will be saved without clean-up or compression.');
    return;
  }

  for (const k of stale) { const f = record[k].file; if (f && fs.existsSync(path.join(VOICES, f))) fs.unlinkSync(path.join(VOICES, f)); delete record[k]; }
  if (stale.length) { saveRecord(); console.log(`Removed ${stale.length} AI-made files for lines that changed.`); }

  if (!todo.length) console.log('Every line already has a voice file. Use --redo to remake the AI-made ones.');
  else {
    console.log(`Making ${todo.length} lines (${chars} characters) with ${opt.engine}…`);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pieces-voices-'));
    try { await (opt.engine === 'kokoro' ? kokoro : elevenlabs)(todo, tmp); }
    finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  }
  const m = writeManifest(true);
  console.log(`Done. ${m.match} of ${m.total} lines now have a voice file. Reload the game to hear them.`);
}
main().catch(e => { console.error('\n' + e.message); process.exit(1); });
