# Spinward

A deep-space puzzle RPG for the browser. You are Wren, a rescue engineer who docks with
Halcyon Station after an emergency. The station's evacuation system only computed escape
routes for a "Standard Crew Profile", so four people were left behind. You turn the
station's rings to build routes that work for each of them.

## How to play

- **Turn the rings.** Drag a ring, click it, or press `1`–`3` to pick one and `Q` / `E`
  (or the arrow keys) to turn it. Each turn uses one unit of life-support reserve.
- **Line up doorways.** A doorway connects when it lines up with a door on the next ring.
  Connected doors become bridges: gold for ladders, green for ramps.
- **Gravity.** The station spins to make gravity. The outer deck is 1 g, the middle deck
  0.72 g, the inner deck 0.45 g and the hub is weightless.
- **Everyone moves differently.** Each crew card shows which routes work for that person.
  Ask them in dialogue, or send them and watch where they stop.
- **Power.** Reactor power flows out of the hub through conduits that line up.
- **Send crew** with the button on their card or `Space`. `H` gives a hint, `R` resets
  the stage, `M` mutes, `Esc` opens the menu. Hints and resets are free.

## Theme checklist (2026–27 High School Video Game Design)

| Requirement | How Spinward meets it |
|---|---|
| Deep space setting | A research station orbiting the gas giant Veyra, 9.4 light-years from Earth |
| Progression by puzzle-solving | Every stage is a ring-alignment puzzle (environmental), a routing puzzle with constraints (logic), or a conversation that unlocks information (social) |
| Character stats | Engineering, Comms and Perception, ranks 1–2 |
| Leveling | XP from stages, par bonuses and conversations; a skill pick after chapters 1 and 2 |
| Branching dialogue | Choices change flags, XP and puzzle solutions; stat-locked options are shown greyed out |
| Stats change solutions | Comms 2 lets you sign to Hana (skips the alert-strip requirement); Perception 2 reveals hidden conduits; Engineering 2 adds reserve and lets you patch the beacon to emergency power |
| Survival | Life-support reserve: every ring turn costs reserve, and running out resets the stage |
| No combat, rated E | No weapons, no violence, nobody is hurt |

## Levels

Three chapters, five puzzle stages, plus prologue, cutscenes and an ending:

1. **First Spin** (Docking Wheel): reach Imani, then find her a route with ramps.
2. **The Greenhouse** (Garden Wheel): restore the greenhouse spin and signal Hana, then
   route her the long way round without cutting power to the seed vault.
3. **Storm over Veyra** (Observatory Wheel): evacuate Teo and Dr. Penn in the right order,
   keep the medbay powered, then launch the rescue beacon.

All chapters can be opened from the Chapters menu, so judges can reach every level.
Jumping ahead sets the player to the right level with skill points to spend.

## Checking the levels

```bash
node tools/verify.js
```

This runs the real solver on every stage for three different stat builds, prints the
minimum number of turns (par) for each, and checks that every dialogue link resolves.
It exits with an error if any level becomes unsolvable, so run it after editing
`js/content.js`.

## Running and hosting

Open `index.html` in a browser, or serve the folder with any static server
(for example `python3 -m http.server`). For judging, host it somewhere that opens without
a login, such as GitHub Pages or itch.io. Test the link in a private window.

## Files

| File | What it does |
|---|---|
| `index.html` | Page shell and HUD markup |
| `css/style.css` | All interface styling, including small screens and reduced motion |
| `js/logic.js` | Pure puzzle logic: rotation, power flow, pathfinding, the solver |
| `js/content.js` | Crew, chapters, puzzles and all dialogue (data only) |
| `js/render.js` | Canvas drawing: starfield, gas giant, station, crew, effects, loading screen |
| `js/audio.js` | Synthesized music and sound effects (Web Audio API) |
| `js/main.js` | Game flow, input, dialogue engine, UI, saving |
| `tools/verify.js` | Automated level and dialogue checker (Node.js) |

## Accessibility

Keyboard play for everything, on-screen ring buttons, a reduce-motion-and-flashes option,
larger text, separate sound and music volumes, no timers, and status shown by shape as
well as colour (blinking dot for unpowered systems, check marks for objectives).

## Credits and licences

- Design, story, code, art and sound: original work. All art is drawn in code and all
  sound is synthesized in the browser. No image files, audio files or third-party code
  libraries are used.
- Fonts: Chakra Petch, IBM Plex Sans and IBM Plex Mono, used under the SIL Open Font
  License 1.1 and loaded from Google Fonts. If they fail to load, system fonts are used.

## Sources for the educational content

- European Space Agency: the 2022 astronaut selection and the Fly! feasibility study with
  John McFall (esa.int).
- AstroAccess: zero-gravity flights with disabled ambassadors (astroaccess.org).
- NASA: artificial gravity and rotating habitat studies (nasa.gov).
