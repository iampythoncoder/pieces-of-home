# Demo video script (target 4:30, hard limit 5:00)

Required by the guide: **a tutorial for how to play**, **the game played for at
least one level**, and **the code, scripts, files and game engine used**. The
video may show **no identifying information except your team ID**: no faces,
names, school or usernames in the browser or editor. Over 5:00 loses 5 points,
and timing runs from the first image or sound to the last.

Record at 1080p with the game's sound on and a voiceover. Use a clean browser
profile with no bookmarks bar.

| Time | Section | Show | Say (roughly) |
|---|---|---|---|
| 0:00–0:15 | Hook | Loading screen, then the title with rockets racing | "Slingshot: a rocket racing RPG where gravity is your engine. Team [ID]." |
| 0:15–1:05 | **Tutorial** | How to play screen, then Level 1's Dead Stop. Tick off the checklist: thrust, turn, drift, brake. Then flip and burn into ring 1. | Controls; "no brakes in space"; the dotted line; flip and burn. |
| 1:05–2:35 | **Play one full level** | Rest of Level 1: dock rings 2–3, medal, flight note, quick check, the Koro dialogue (show a locked choice), Ivo Loop race (a slingshot, a boost cell, the finish), Level Complete screen | Puzzles gate progress; skills unlock choices; Cup points. Speed up long stretches 2× with an on-screen label. |
| 2:35–3:10 | Depth | Quick cuts: level-up skill pick; Borrowed Speed with Physics view on (V); Ama's three choices; Koro mayday and tow | Stats change solutions; social puzzle; moral choice and four endings. |
| 3:10–4:20 | **Code, files, engine** | Editor with the project tree. Walk through: `physics.js` gravity + `stepShip` (fixed 1/120 s step); `world.js` track and trial data; `content.js` dialogue with `req: { comms: 2 }`; `scene.js` shaders and canvas textures; `audio.js` synthesis; run `node tools/verify.js` in a terminal and show "All checks passed." | Engine: HTML5 + JavaScript, three.js r128 for 3D, Web Audio API for sound, no game engine like Unity. Explain one function in your own words. |
| 4:20–4:30 | Close | Flight log screen, then an ending screen | "Real science, real choices, no combat." |

Tips:
- Rehearse the Level 1 run so it's clean. Press R to restart a messy attempt.
- Add the Physics view (V) in the code section to connect what's on screen to `physics.js`.
- Check the final length before uploading, and upload somewhere that doesn't need a login (YouTube unlisted works).
