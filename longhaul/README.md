# Long Haul

A 3D deep-space courier RPG for the browser. A solar flare has knocked out the cargo
drones that keep a dozen remote outposts alive. You are Sparrow, the only pilot on
shift. Gravity bends every route, so you deliver water, medicine and parts by bending
your path around the gas giant Kessa and slingshotting off its moons.

## How to play

- **Aim:** click and drag anywhere. The arrow is your push; a longer drag pushes harder.
- **Read the line:** the dotted line shows exactly where you will fly. It turns green
  when it reaches the target's ring. A ghost ring shows where a moving target will be.
- **Launch:** press Launch or `Space`.
- **Wait:** on later flights, let moons swing into place before launching (a launch window).
- **Correct:** mid-flight, press `C` to pause and fire a small course-correction burn.
- **Fine control:** `←` `→` aim, `↑` `↓` push (hold `Shift` for finer), `[` `]` wait.
- `H` hint, `U` use hint, `R` retry, `F` fast forward, `V` reset view, `M` sound,
  `Esc` menu. Right-drag or two fingers rotate the view; scroll or pinch to zoom.
- Retries and hints are always free.

## Theme checklist (2026–27 High School Video Game Design)

| Requirement | How Long Haul meets it |
|---|---|
| Deep space setting | The Kessa system, a gas giant with moons and outposts, 41 light-years from Earth |
| Progression by puzzle-solving | Every delivery is a physics puzzle: aim, timing, gravity assists, hazards, limited fuel |
| Environmental, logic and social puzzles | Gravity and hazards (environmental), fuel budgets and launch windows (logic), conversations that reveal launch windows and safe lanes (social) |
| Character stats | Navigation, Engineering and Comms, ranks 1–3 |
| Leveling | XP from stars, missions and conversations; a skill pick after missions 1 and 2 |
| Stats change solutions | Navigation lengthens your prediction line (7 s → 11 s → 16 s); Engineering adds fuel and hull armour and unlocks hands-on options; Comms unlocks insider tips (a marked launch window, a safe lane through debris) and at rank 3 an extra correction |
| Branching dialogue | Choices change cargo weight (and so fuel), reveal routes, earn XP and change the ending |
| Survival | Limited fuel per flight, a hull that hazards wear down, limited course corrections |
| No combat, rated E | No weapons, no violence; a crash is a gentle tow back to the dock |

## Missions

1. **First Light**: deliver a beacon pack to Buoy 7, then water to the orbiting Ivo Farm.
2. **Borrowed Speed**: carry medicine to Brine Clinic. Your fuel can't reach it directly,
   so you must wait for a launch window and slingshot past the moon Maru.
3. **The Long Haul**: pick up a relay core at Desta's rig, then launch from the moving
   rig through the debris field to the relay. Your final choice sets how the restored
   drones are scheduled.

Each delivery has three stars: delivered, fuel under target, and a gold cargo pod.
All missions can be opened from the Missions menu, so judges can reach every level.

## Checking the flights

```bash
node tools/verify.js
```

For every delivery this replays the stored hint route, re-solves the best robust route
(par) with the real physics, checks the fuel budget, confirms each bonus pod can be
collected, confirms the Brine Clinic flight is impossible without the Maru slingshot,
and checks every dialogue link. Run it after editing `js/content.js`.
Add `--quick` to skip the slow solver passes.

## Running and hosting

Serve the folder with any static server (for example `python3 -m http.server`) and
open it in a browser. For judging, host it on GitHub Pages or itch.io so the link opens
without a login, and test it in a private window. The game needs internet access for
three.js (cdnjs.cloudflare.com) and the fonts; if a school network blocks cdnjs, copy
`three.min.js` (r128) into the project and change `THREE_URL` in `js/main.js`.

## Files

| File | What it does |
|---|---|
| `index.html` | Page shell and HUD markup |
| `css/style.css` | All interface styling, small screens and reduced motion |
| `js/physics.js` | Newtonian gravity, flight simulation and the route solver (no graphics) |
| `js/content.js` | Missions, characters, dialogue, skills and tuning (data only) |
| `js/scene.js` | The 3D scene: procedural planet, rings, moons, stations, ship, effects |
| `js/loading.js` | The gravity-well loading screen |
| `js/audio.js` | Synthesized music and sound effects (Web Audio API) |
| `js/main.js` | Game flow, flight control, dialogue, UI, saving |
| `tools/verify.js` | Automated flight and dialogue checker (Node.js) |

## Accessibility

Full keyboard play, sliders for precise aim, a reduce-motion option, larger text,
separate sound and music volumes, colour plus text for every status, and free hints.

## Credits and licences

- Design, story, code, textures, models and sound: original work. All textures and
  models are generated in code and all sound is synthesized in the browser. No image or
  audio files are used.
- three.js r128 (MIT License), loaded from cdnjs.
- Fonts: Chakra Petch, IBM Plex Sans and IBM Plex Mono, SIL Open Font License 1.1,
  loaded from Google Fonts.

## Sources for the educational content

- NASA / JPL: Voyager and Cassini trajectories and gravity assists.
- NASA, "Basics of Space Flight": trajectories, launch windows, course corrections.
- Zipline: medical drone deliveries in Rwanda and Ghana.
