# Pieces of Home

A deep-space puzzle RPG for the browser. An asteroid has cracked Earth into 28
pieces, and everyone is safe on the Ark space stations. You are Wren, a tug
pilot with a clamp, a tractor beam and a scanner. Every piece of Earth is stuck
in a puzzle: solve it and the Loom pulls the piece home.

## How to play

A voiced intro tells the story. At the start of every level, and every puzzle,
a character explains what to do. The goal is always shown at the top left.

| Puzzle | Controls |
|---|---|
| Flying (➤) | `W`/`↑` thrust · `A` `D` / `←` `→` turn · `S`/`↓` retro thrusters · `E` clamp, let go or scan · `Tab` zoom out |
| Sliding (⇄) | Arrow keys or WASD, or click a cell in line with your tug · `E` push/pull (when you have a tractor) · `Z` undo · `R` reset |
| Signal (⌁), light (◩) | Click a link or mirror (keyboard: arrows + `Space`) |
| Jigsaw (▦) | Click a piece · `Q`/`E` or right-click to turn · click the map to place |
| Gravity (✺) | Click pads to place beacons · Launch |
| Conversation (✦) | Mouse or keys `1`–`4` |
| Everywhere | `H` hint · `Esc` pause (restart, skip after a couple of tries) · `M` sound |

## Levels (judges score the first three)

| Level | Puzzles (+ bonus) | Types |
|---|---|---|
| 1. Low Orbit | Clamp On, Slide Lock, Turn to Fit, Real or Rock?, Dish Relay, The Council, **Bedrock First** (boss) + Hidden Shard (Scanner 2) | flying, sliding, jigsaw, scanning, signal, conversation |
| 2. The Moon | Around the Back, Bend It, Mirror Melt, Let Go Now, Push and Pull, Moon Miners, **Ocean Floor** (boss) + Tractor Test (Tractor 2) | slingshot, gravity beacons, light, sling timing, magnets, conversation |
| 3. The Belt | Rock Rhythm, Salvage Claim, Who Cut the Beacon?, Heavy Lift, Solar Flare, Big Relay, **Shell Lock** (boss) + Twin Suns (Thrusters 2) | timing, social, deduction, momentum, survival, signal |

Level 4 (The Core) is the finale, still to come.

## Theme checklist (2026–27)

| Requirement | How Pieces of Home meets it |
|---|---|
| Deep space setting | Earth's orbit, the Moon and the asteroid belt |
| Progression by puzzle-solving, not combat | Every one of the 24 pieces is a puzzle. Your tug has no weapons. |
| Environmental, logic and social puzzles | Gravity, inertia and flares; sliding, signal, light and jigsaw logic; four conversation puzzles, including a deduction |
| Stats, levelling, branching dialogue | Four skills × three ranks, pilot levels from XP, skill-locked dialogue choices, three ways through several puzzles |
| Stats change solutions | Tractor 2 adds PULL to every sliding puzzle; Tractor 3 tows the heavy shard; Scanner 2 reveals clues and a hidden shard; Comms 2 opens dialogue shortcuts; Thrusters adds fuel |
| Survival | Fuel, hull and solar-flare radiation |
| Rated E | No violence; the asteroid was seen coming and everyone was evacuated |
| Educational value | 21 Field Notes (Newton's laws, Pangaea, meteorites, DART, Apollo 13, the Oberth effect, tectonic plates…), each with a quick-check question |

## Checking the game

```bash
node tools/verify.js
```

Solves every grid puzzle by search (and confirms the star targets), flies every
flying puzzle with an autopilot using the real physics, checks that the
slingshot is really needed in Around the Back, and walks every conversation to
make sure a starting pilot can win.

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

Open `tools/listen.html` (through the local server) to hear every line.

## Running and hosting

Serve the folder with any static server (for example `python3 -m http.server`)
and open `index.html`. For judging, host it on itch.io or GitHub Pages and test
it in a private window. It needs internet for three.js (cdnjs) and the fonts;
for offline use, put three.js r128 at `js/vendor/three.min.js`.

## Credits and licences

- Design, story, code, 3D models, textures, music, sound effects and character
  art: original work, generated in code (no image, model or audio files).
- Character voices: spoken by the player's own browser (Web Speech API
  speech synthesis), using the voices installed on their computer. No
  recordings are shipped. Voices can be turned off in Options.
- three.js r128, MIT License. Fonts: Chakra Petch, IBM Plex Sans and IBM Plex
  Mono, SIL Open Font License 1.1.
- Science sources: NASA (DART, Apollo 13, LCROSS, the Deep Space Network,
  Cassini), USGS (plate tectonics), the 1967 Outer Space Treaty.
