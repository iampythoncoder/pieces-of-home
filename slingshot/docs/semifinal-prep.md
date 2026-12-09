# Semifinal: presentation and interview (60 points)

**Format:** 15 minutes in total: a 5-minute presentation, then a 10-minute
interview. At most two team members attend. You present on **your own
battery-powered device**, and **no power or internet is provided**.

## Offline copy (do this well before the conference)

1. Put three.js r128 in the project as `js/vendor/three.min.js`. It's the same
   file the game loads from
   `https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js`
   (MIT License).
2. Open `index.html` straight from the laptop's disk. When opened from disk, the
   game looks for `js/vendor/three.min.js` before trying the internet.
3. Turn Wi-Fi off and test the whole demo. The fonts fall back to system fonts
   offline, which is fine.
4. Charge the laptop, set it to not sleep, turn the volume up, and bring a
   backup on a USB stick.

## 5-minute presentation (Presentation ×2, so rehearse it)

The 9–10 wording asks for an overview, inspiration, design process and
technology choices, presented confidently in a clear, logical structure. Split it
evenly between the two of you (Team Participation).

| Time | Speaker | Content |
|---|---|---|
| 0:00–0:40 | A | Hook: the theme, and "what if a racing game obeyed real physics?" Show the title. |
| 0:40–1:30 | A | Inspiration and iteration: three concepts (Spinward, Long Haul, Slingshot), and why you chose Slingshot. Show the hand-drawn storyboard flow map. |
| 1:30–3:00 | B | Live demo: Level 1 flight school, a slingshot with Physics view on, Ama's three-way choice, the Level Complete screen. |
| 3:00–4:15 | B | Technology: HTML5/JavaScript, three.js, own physics at 120 Hz, procedural art, synthesized sound, automated test pilot. |
| 4:15–5:00 | A | Educational and social value: the Flight Log, the remote-communities story, four endings. Close. |

## Likely questions (know these cold)

**Knowledge** is scored on "a thorough understanding of their project". Open
each file and be ready to explain it.

| Question | Where the answer is |
|---|---|
| How does gravity work in your game? | `js/physics.js`, `P.gravity`: each body pulls with acceleration gm/r², and the pulls are added together. |
| Why does the game step physics 120 times a second? | `P.DT = 1/120`: a fixed time step keeps flight identical on fast and slow computers. |
| How does the slingshot boost work? | `stepShip`: time in the skim band builds charge; leaving the band fires a boost tier. |
| Is that real physics? | Partly. Gravity assists borrow momentum from a moving planet, and the Oberth effect rewards burning deep in a well. The game blends both into one boost ("What we bent for fun" in Behind the game). |
| How do the rivals drive? | `speedProfile` reads the track's curvature to set a safe speed; `aiStep` follows the lane, with rubber-banding to keep races close. |
| How are the tracks made? | `buildTrack`: Catmull-Rom splines through control points in `js/world.js`, resampled every 2 units. |
| Where is the RPG part? | `js/content.js`: stats, XP levels, and dialogue choices with `req` (skill locks) and `set` (story flags). The endings read those flags. |
| How do stats change puzzle solutions? | Level 2: Engine 3's bigger tank makes a second route possible. Level 3: Comms 2 (talk), Engine 2 (tow) or beacons (any pilot). |
| Where do the graphics and sound come from? | `js/scene.js` paints planet textures on canvases at load time and uses GLSL shaders; `js/audio.js` synthesizes everything. There are no asset files. |
| How did you test it? | `node tools/verify.js`: an autopilot flies every race and solves every puzzle with the real physics. Also playtesting with classmates (do this!). |
| How did you use AI? | Be honest and specific, matching your AI Reflection. Then show something you changed or understood yourselves. |
| What would you add next? | For example: online ghost races, more puzzle trials, a track editor. |

## Organization and Articulation tips

- Answer in two parts: what it does, then how it works. Point at the screen.
- Hand off: "B wrote up the physics, so B will take that one."
- Name your teamwork and leadership skills: how you split work, your work log, and decisions you made together.
