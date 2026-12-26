# Pieces of Home

A deep-space puzzle RPG for the browser. An asteroid has cracked Earth into 32
pieces, and everyone is safe on the Ark space stations. You are Wren, a tug
pilot with a clamp, a tractor beam and a scanner. Every piece of Earth is stuck
in a puzzle: solve it and the Loom pulls the piece home.

## Short on time?

Choose **Highlights** on the title screen. It plays seven puzzles, each a different kind, with nothing to
unlock: City Lights, The Long Wind, Let Go Now, Iceland, Heart of Iron, Mirror Melt and The Dynamo. It never
touches your own save.

## How to play

Pressing **New game** goes straight into the opening film (`js/opening.js`, about a minute; `Esc` skips
it): the camera is torn away from the title picture, the asteroid arrives, everyone gets out, and Earth
breaks. Highlights plays a shorter cut without words. The film has its own music, written in code to match
each shot (`A.score` in `js/audio.js`), and with reduced motion on it has no shake and only faint flashes.

At the start of every level, and every puzzle,
a character explains what to do. The goal is always shown at the top left.

| Puzzle | Controls |
|---|---|
| Into the Crack | Move the mouse (or drag, or hold the arrow keys) to steer through the matching gate |
| Break It Out | Point and click to throw, or `↑` `↓` to aim and `Space` to throw · `R` start over |
| City lights | Drag from city to city to draw one line through every cable, or `←` `→` to pick a cable and `Space` to draw it · `Z` undo · `R` reset |
| Wind | Click a storm to flip its spin, or `←` `→` to pick and `Space` to flip · `Z` undo · `R` reset |
| Mending | Arrow keys or WASD, or click a cell in line with your tug: drift, knock pieces, weld matching coastlines · `E` push/pull, `B` brake and `C` brace or scan (when you have them) · `Z` undo · `R` reset |
| Flying | `W`/`↑` thrust · `A` `D` / `←` `→` turn · `S`/`↓` retro thrusters · `E` clamp or let go · `Tab` zoom out. Heavy Lift is billiards: turn to aim, hold thrust for power, let go to shoot |
| Sliding | Arrow keys or WASD, or click a cell in line with your tug · `E` push/pull · `Z` undo · `R` reset |
| Signal, light | Click a link or mirror (keyboard: arrows + `Space`) |
| Jigsaw | Click a piece · `Q`/`E` or right-click to turn · click the map to place |
| Gravity | Click pads (or `1`–`6`) to place beacons · `Enter` launches |
| The core | `↑` `↓` pick a ring, `←` `→` turn it, or drag a ring · `Z` undo · `R` reset |
| Conversation | Mouse (some things can be dragged), or arrow keys + `Enter` |
| Everywhere | `H` hint · `Esc` pause · `M` sound · SKIP appears (top right) after 90 seconds, three dead ends or a couple of failed tries |
| Menus | Mouse, `Tab`, arrow keys + `Enter`/`Space`, or a gamepad (d-pad, A, B) |

New players watch the computer play a four-move round (every step explained, push and pull both
shown), then play the same round themselves before their first island. There's an untimed flying lesson
before the first flight. A flight never starts until you press a key, and a mistake sends you back to
the last checkpoint, not the start. If a move on an island board leaves no way to finish, the game takes
it back by itself. Sliding boards warn you when a position can no longer be won.
Many puzzles also have an optional bonus or gold goal.

A short film plays before every puzzle the first time (watch it again from the pause menu), and each level
opens and closes with a longer scene (`js/story.js`). The picture goes through a film-style camera
(`js/cinema.js`): glow, light streaks, sun shafts, motion blur, colour grades and grain. Fire and smoke
are real volumes and the sparks are moved by the graphics card (`js/gpufx.js`), metal and rock use PBR
textures painted in code (`js/props.js`), and Earth's air scatters light the way real air does (`js/scene.js`). It watches the frame rate and lowers
its own quality on slower computers; Options > Graphics > Fast turns it off. Stars
unlock paint for the tug in the hangar, reached from the Ark or the map; it only changes the look.

## Levels (judges score the first three)

| Level | Puzzles (+ bonus) | Types |
|---|---|---|
| 1. Low Orbit | Into the Crack, Break It Out, City Lights, Iceland or Sri Lanka (you choose), The Long Wind, the other island, Madagascar, The Council, **Japan** (boss) + Tasmania (Scanner 2) | flying, demolition, drawing lines, wind, mending, conversation |
| 2. The Moon | Around the Back, Bend It, Mirror Melt, Let Go Now, Great Britain, Push and Pull, Moon Miners, **Ocean Floor** (boss) + Tractor Test (Tractor 2) | slingshot, gravity beacons, light, sling timing, mending, magnets, conversation |
| 3. The Belt | Rock Rhythm, Salvage Claim, Who Cut the Beacon?, Heavy Lift, Solar Flare, Big Relay, **Shell Lock** (boss) + Twin Suns (Thrusters 2) | timing, social, deduction, momentum, survival, signal |
| 4. The Core | Cuba, Hawaii, New Zealand, Heart of Iron, **The Dynamo** (finale) | mending, gravity beacons, turning rings |

Level 4 finishes the story. The last islands go back, the shards of the core are thrown into place,
and restarting the core brings back Earth's magnetic field. The ending changes if any bonus pieces
are still missing.

Each puzzle has its own idea, and most come from real science:

- **The two openers:** a flight down the crack in Earth, over the lava, through gates shaped like real
  places (Into the Crack), and one rock thrown into a cloud of fuel tanks to set off a chain reaction
  (Break It Out). You can't fail either one.
- **The living globe:** draw one line that uses every cable once, which is Euler's bridge problem (City
  Lights), and flip the spin of storms to steer Saharan dust to the Amazon (The Long Wind).
- **Mending:** a geyser you ride in your own tug (Iceland), a stepping stone that stops you in
  the right place (Sri Lanka), one of two crew tools (Madagascar), tides (Great Britain), a warm current (Cuba),
  earthquakes (Japan), a hidden piece to scan for (Tasmania), a
  volcanic hot spot (Hawaii), and a geyser and quakes together (New Zealand).
- **Flying:** slingshots through speed gates (Around the Back), bending a launch with gravity (Bend
  It), letting go at the right moment (Let Go Now), rocks that move to a beat (Rock Rhythm), bank
  shots with a heavy shard (Heavy Lift), hiding in shadows from a flare (Solar Flare), and throwing iron
  shards right round Earth (Heart of Iron).
- **Boards:** ice that melts in sunlight (Mirror Melt), magnetic poles (Push and Pull), a spreading
  ocean ridge (Ocean Floor), a coupled train (Tractor Test), a signal that fades (Big Relay), a
  vault with locks in order (Shell Lock), and a prism (Twin Suns).
- **Conversations:** cross places off a map (The Council), run three Moon experiments (Moon Miners),
  test rocks for density and magnetism (Salvage Claim), and link evidence (Who Cut the Beacon?).
- **The finale:** turn rings of liquid iron until a current runs from the solid heart to every lamp
  (The Dynamo). Later stages link rings together, so turning one moves another.

## Theme checklist (2026–27)

| Requirement | How Pieces of Home meets it |
|---|---|
| Deep space setting | Earth's orbit, the Moon, the asteroid belt and Earth's open core |
| Progression by puzzle-solving, not combat | Every one of the 32 pieces is a puzzle. Your tug has no weapons. |
| Environmental, logic and social puzzles | Wind and storms, gravity, inertia and flares; mending, sliding, signal and light logic; four conversation puzzles, including a deduction |
| Stats, levelling, branching dialogue | Four skills × three ranks, pilot levels from XP, skill-locked dialogue choices, three ways through several puzzles |
| Stats change solutions | Your first island choice decides the tool you get for Madagascar; everyone can PUSH and PULL, and Tractor 2 lets PULL move welded pieces; Tractor 3 tows the heavy shard; Scanner 2 reveals a hidden island; Comms 2 opens dialogue shortcuts; Thrusters 2 adds a brake in mending puzzles |
| Survival | Hull damage, moving rocks and solar-flare radiation |
| Rated E | No violence; the asteroid was seen coming and everyone was evacuated |
| Educational value | 32 Field Notes (Newton's laws, Euler's bridges, Saharan dust, Pangaea, meteorites, DART, Apollo 13, the Oberth effect, tectonic plates, the core and the magnetic field…), each with a quick-check question |

## Checking the game

```bash
node tools/verify.js
```

Solves every grid puzzle by search (and confirms the star targets), flies every
flying puzzle with an autopilot using the real physics, checks that each
puzzle's special idea is really needed, and plays every conversation to make
sure a starting pilot can win and random clicking can't.

## Character voices

Every line can be voiced three ways; the game uses the best one it finds for each line.

1. **AI voices, one command.** `node tools/make-voices.js --setup` once (installs the free,
   open-source Kokoro voice model, about 400 MB, into `.tts/`), then `node tools/make-voices.js`.
   Or use ElevenLabs: `ELEVENLABS_API_KEY=… node tools/make-voices.js --engine elevenlabs`.
   `--dry` shows the casting first. Files go in `voices/`.
2. **Your own recordings.** `docs/voice-script.md` lists every line and its file name. Save the
   recordings in `voices/` and run `node tools/voice-script.js manifest`. Recordings are never
   overwritten by the AI tool.
3. **The browser's computer voice**, for any line without a file.

Open `tools/listen.html` (through the local server) to hear every line. `tools/people.html` shows the
crew (their faces change with what they're saying; `js/feelings.js` picks the expression), and
`tools/sound.html` measures how loud every sound is, including the whole opening film.

## Running and hosting

Run `python3 tools/serve.py` (it never lets the browser keep old files) and open
http://localhost:8645, or use any static server. For judging, host it on itch.io or GitHub Pages and test
it in a private window. It needs internet for three.js (cdnjs) and the fonts;
for offline use, put three.js r128 at `js/vendor/three.min.js`.

## Credits and licences

- Design, story, code, 3D models, textures, music, sound effects and character
  art: original work, generated in code (no image, model or audio files).
- Character voices: spoken by the player's own browser (Web Speech API
  speech synthesis), using the voices installed on their computer. No
  recordings are shipped. Voices can be turned off in Options.
- three.js r128, MIT License. Font: Jost, SIL Open Font License 1.1.
- Science sources: NASA (DART, Apollo 13, LCROSS, the Deep Space Network,
  Cassini), USGS (plate tectonics), the 1967 Outer Space Treaty.
