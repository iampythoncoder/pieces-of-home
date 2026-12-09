# Slingshot: The Kessa Cup

A 3D rocket racing RPG for the browser. You are Sparrow, a rookie pilot from the
remote outpost of Brine, racing for the Kessa Cup. Whoever wins gets the system's
delivery contract, and for six years Halcyon Freight has served the rich stations
first. Your rocket obeys real physics: no brakes, and every planet pulls on you.
Skim a planet's clouds to charge a slingshot, solve trials to open new routes,
and level up your pilot between races.

## How to play

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Thrust | `W` / `↑` | RT (or stick up) | THRUST |
| Turn | `A` `D` / `←` `→` | Left stick | ◀ ▶ |
| Brake (retro thrusters) | `S` / `↓` | LT | BRAKE |
| Burn a boost cell | `Space` / `Shift` | A | BOOST |
| Tow / interact | `E` | X | TOW |
| Big map | `Tab` | Y | MAP button |
| Restart · pause · sound · camera | `R` · `Esc` · `M` · `C` | Start | buttons |
| Physics view (velocity and gravity arrows) | `V` | | |

- **No brakes in space.** Let go of thrust and you keep drifting. To slow down,
  push the other way, or flip round and burn your main engine (it's stronger).
- **Slingshots.** Every planet has a glowing skim band. Fly inside it to charge a
  slingshot (blue, orange, purple) and leave the band to fire it.
- **Gates.** Fly through every gate in order; the bright one is next. An arrow
  points to it when it's off screen. Every place scores Cup points; the most
  points after the final wins the Cup.
- **Puzzle trials move the story on.** A failed try gives a hint that gets more
  specific each time; after two tries you can skip and come back later.
- **Boost cells.** Gold diamonds on the track. Hold up to three.
- **The dotted line** shows where you'll drift if you let go. It bends near planets.

## Levels

| Level | Trial (puzzle, gates progress) | Race (scores Cup points) |
|---|---|---|
| 1. No Brakes | **Dead Stop**: stop dead inside three docking rings (inertia, flip-and-burn), with a flight-school checklist that ticks off each control | **Ivo Loop**, 3 laps around an ice moon |
| 2. Borrowed Speed | **Borrowed Speed**: reach a beacon behind Kessa with 2 seconds of fuel. Only a slingshot gets you there, unless you've upgraded your Engine enough to brute-force the long way | **Kessa Slingshot**, 3 laps diving round the gas giant |
| 3. The Shoal | **Clearance**: find the miners' rig in the ice, then open their corridor by talking (Comms 2), towing a hauler (Engine 2) or syncing three beacons against the clock | **Shoal Run**, 2 laps through ice and asteroids, with the corridor shortcut you opened |
| 4. The Grand Tour | | **Grand Tour**, 2 laps. A rival's engine dies near Kessa: tow him out of the gravity well or race on. Helping earns boost cells and the secret Needle shortcut |

Each level opens with a card showing where you are (Level 1 of 4), and ends
with a Level Complete summary that previews the next one. Every level can be
opened from **Levels** (judges get a ready-made pilot if they jump ahead), and
every track and trial is in **Quick race**. A full story playthrough takes
roughly 15 to 20 minutes.

## Theme checklist (2026–27 High School Video Game Design)

| Requirement | How Slingshot meets it |
|---|---|
| Deep space setting | The Kessa system: a ringed gas giant, two moons, an ice shoal and an asteroid field |
| Progression by puzzle-solving, not combat | Only the puzzle trials gate the story: each level opens with a physics, logic or social puzzle. Races score Cup points but never block you. No weapons, nothing is destroyed |
| Environmental, logic and social puzzles | Gravity, inertia and ice (environmental); fuel budgets, beacon routes against a clock (logic); persuading the foreman, rival conversations (social) |
| Character stats and leveling | Engine, Handling, Navigation, Comms (ranks 1–3); a starting background; XP from races, trials and choices; pick a skill each level |
| Stats change solutions | Engine: more thrust, a bigger tank (opens the long route in Borrowed Speed), towing the hauler. Handling: tighter turns, makes the Needle flyable. Navigation: longer prediction line, shortcuts on the map, a glowing racing line. Comms: unlocks dialogue options, persuades Ama, starts races with boost cells |
| Branching dialogue | 15 scenes; skill-locked options are shown greyed out so players see what levelling opens; choices set flags that change the ending |
| Survival | Limited fuel in trials, gravity wells that can strand you, a rival to rescue |
| Rated E | Bumps are shield bounces, crashes are tow-drone rescues, and every rival is safe at the end |
| Social and educational value | Real Newtonian flight, gravity assists, the Oberth effect and Saturn's rings explained in flight notes, collected in a Flight Log with a quick-check question each; a Physics view (V) shows the forces live; a story about remote communities and sportsmanship (four endings) |

## TSA kit

`docs/` holds everything for the parts of the rating form the game can't earn
on its own:

| File | For |
|---|---|
| `docs/TSA-scorecard.md` | Slingshot graded against the official 2027 & 2028 rating form, with what's left to do |
| `docs/portfolio-draft.md` | Draft of the documentation portfolio, in the required order, with the copyright list and AI-reflection facts |
| `docs/storyboard-shotlist.md` | The panels to hand-draw for the storyboard |
| `docs/demo-video-script.md` | A 4:30 demo video plan covering the three required parts |
| `docs/semifinal-prep.md` | Offline set-up, the 5-minute presentation, likely interview questions |

## Checking the game

```bash
node tools/verify.js
```

This flies every race with an autopilot using the game's real physics (with a
rookie pilot and with each chapter's ready-made pilot) and compares the times to
the rivals, proves both shortcuts can be flown, solves all three trials (and
checks that Borrowed Speed really needs a slingshot), and checks every dialogue
link. Run it after editing `js/world.js` or `js/content.js`.

`tools/map.html` is a level-designer's view of every track, gate, shortcut, boost
cell and rock. Open it through the same local server as the game.

## Running and hosting

Serve the folder with any static server (for example `python3 -m http.server`) and
open `index.html`. For judging, host it on GitHub Pages or itch.io so the link
opens without a login, and test it in a private window. The game needs internet
access for three.js (cdnjs.cloudflare.com) and the fonts. If a school network
blocks cdnjs, put `three.min.js` (r128) at `js/vendor/three.min.js`: the game
tries it when cdnjs fails, and tries it first when `index.html` is opened
straight from disk (for the offline semifinal). On slow computers the game
switches itself to Fast graphics. Add `?skip` to the URL for a shorter loading
screen while testing.

## Files

| File | What it does |
|---|---|
| `index.html` | Page shell and HUD markup |
| `css/style.css` | Interface styling, phone layout and reduced motion |
| `js/physics.js` | Newtonian flight, gravity, skim slingshots, collisions, tracks and rival AI (no graphics) |
| `js/world.js` | Planets, tracks, asteroid fields and trial layouts (data) |
| `js/content.js` | Characters, skills, chapters, dialogue, endings and tuning (data) |
| `js/scene.js` | The 3D scene: procedural planets, rings, rocks, rockets, race lane, effects, cameras |
| `js/loading.js` | The gravity-well loading screen |
| `js/audio.js` | Synthesized engine, sound effects and music (Web Audio API) |
| `js/main.js` | Game flow, controls, races, trials, HUD, dialogue, saving |
| `tools/verify.js`, `tools/autopilot.js` | Automated checks (Node.js) |
| `tools/map.html` | Track map viewer |

## Accessibility

Keyboard, gamepad and touch controls; Flight Assist (on by default); three
difficulty levels; free retries; reduce-motion and larger-text options; separate
sound and music volumes; colour plus text for every status.

## Credits and licences

- Design, story, code, 3D models, textures, music and sound effects: original
  work. Every texture and model is generated in code and every sound is
  synthesized in the browser, so the game uses no image, model or audio files.
- three.js r128, MIT License, loaded from cdnjs.
- Fonts: Chakra Petch, IBM Plex Sans and IBM Plex Mono, SIL Open Font License 1.1,
  loaded from Google Fonts.

## Sources for the educational content

- NASA / JPL: Voyager 2 gravity assists; Cassini's Grand Finale ring dives (2017).
- NASA, "Basics of Space Flight": trajectories, gravity assists, the Oberth effect.
- Apollo mission reports: retrograde burns to enter lunar orbit.
- Zipline: medical drone deliveries in Rwanda and Ghana.
