/* PIECES OF HOME — voice recording helper.
 *   node tools/voice-script.js            writes docs/voice-script.md: every spoken line,
 *                                         grouped by character, with the file name to save it as
 *   node tools/voice-script.js manifest   scans voices/ and writes voices/manifest.json
 * Record each line (phone, Audacity…), save it as voices/<file name>.mp3 (or .m4a/.wav/.ogg),
 * then run the manifest command. The game plays recordings instead of computer voices,
 * and the 3D characters' mouths follow the real audio.
 * To make every line with an AI voice instead, see tools/make-voices.js. */
'use strict';
const fs = require('fs'), path = require('path');
const { lines, people } = require('./lines.js');
const root = path.join(__dirname, '..');

function writeManifest(quiet) {
  const dir = path.join(root, 'voices');
  fs.mkdirSync(dir, { recursive: true });
  const files = fs.readdirSync(dir).filter(f => /\.(mp3|m4a|wav|ogg)$/i.test(f)).sort();
  const m = {};
  // If a line has both a .wav and an .mp3, prefer the smaller compressed file.
  const rank = f => (/\.wav$/i.test(f) ? 1 : 0);
  for (const f of files) { const k = f.replace(/\.[^.]+$/, ''); if (!m[k] || rank(f) < rank(m[k])) m[k] = f; }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m, null, 1));
  const want = new Set(lines.map(l => l.key));
  const match = Object.keys(m).filter(k => want.has(k)).length;
  if (!quiet) console.log(`${files.length} recordings found, ${match} match current lines, ${want.size} lines in total.`);
  return { files: files.length, match, total: want.size };
}

if (require.main === module) {
  if (process.argv[2] === 'manifest') writeManifest();
  else {
    const by = {};
    for (const l of lines) (by[l.who] = by[l.who] || []).push(l);
    let md = '# Voice script\n\nRecord each line and save it in `voices/` with the file name shown (for example `voices/pip-1abc2de.m4a`). Then run `node tools/voice-script.js manifest`. Lines you haven\'t recorded yet still use the computer voice.\n\nIf a line\'s text changes, its file name changes too, so run `node tools/voice-script.js` again for the new name.\n\n' +
      '## Recording tips\n\n' +
      '- **One line per file.** A phone voice memo (.m4a) is fine. Rename it to the file name in the table.\n' +
      '- **Quiet room, phone about a hand\'s width from your mouth.** Recording inside a closet full of clothes, or under a blanket, kills echo.\n' +
      '- **Act it.** Say it like the character, a little bigger than feels natural. Leave half a second of silence at each end.\n' +
      '- **Split the cast.** One person can play two or three characters by changing their voice. Pip is 11, so a younger sibling is perfect.\n' +
      '- **Check it.** Run the game through a local server and open `tools/listen.html` to hear every line in order.\n' +
      '- **Credit yourselves.** List who voiced whom in the game credits and the portfolio.\n\n' +
      'To make every line with an AI voice instead, run `node tools/make-voices.js` (see the top of that file).\n';
    for (const who in by) {
      const p = people[who] || { name: who, role: '' };
      md += `\n## ${p.name} (${p.role})\n\n| File name | Where | Line |\n|---|---|---|\n`;
      for (const l of by[who]) md += `| \`${l.key}\` | ${l.where} | ${l.text.replace(/\|/g, '/')} |\n`;
    }
    fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(root, 'docs', 'voice-script.md'), md);
    console.log(`Wrote docs/voice-script.md: ${lines.length} lines for ${Object.keys(by).length} characters.`);
  }
}
module.exports = { writeManifest };
