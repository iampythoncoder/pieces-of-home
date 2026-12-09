# Documentation portfolio: draft

The guide wants one multi-page PDF with these parts **in this order**. This is a
starting draft: rewrite it in your own words before you submit, and check every
detail against the game you actually submit.

---

## A. Title page (1 page)

- Video Game Design
- *Slingshot: The Kessa Cup*
- Conference city and state, and year (from your registration)
- Team ID number (**no names or school**: judging is anonymous)

---

## B. Purpose, description, audience and how to play (max 2 pages)

### Purpose

Slingshot teaches how spaceflight really works by making you race with it. In
space there are no brakes and no road, so you steer with inertia and gravity.
Players learn Newton's first law, gravity assists and the Oberth effect by
using them to win. The story is about Brine, a remote outpost that waits weeks
for medicine because deliveries go to rich stations first. It asks players to
think about who gets served last, and whether winning matters more than helping
a rival.

### Description

You are Sparrow, a rookie pilot from Brine, racing for the Kessa Cup. Whoever
wins gets the system's delivery contract. The game has four levels. Each of the
first three opens with a **puzzle trial**, and solving it moves the story on:

| Level | Puzzle trial (gates progress) | Puzzle type | Race |
|---|---|---|---|
| 1. No Brakes | Dead Stop: stop dead inside three docking rings | Environmental / physics | Ivo Loop |
| 2. Borrowed Speed | Reach a beacon behind a gas giant with 2 seconds of fuel | Logic / physics | Kessa Slingshot |
| 3. The Shoal | Get the ice miners to open their corridor: talk (Comms 2), tow their hauler (Engine 2) or sync three beacons | Social / logic | Shoal Run |
| 4. Final | A rival's engine fails: rescue him or race on | Moral choice | Grand Tour |

**RPG systems.** You choose a background (your first skill point). Trials, races,
dialogue choices and science quick-checks earn XP. Each pilot level lets you
raise one of four skills:

- **Engine:** more thrust; opens the brute-force route in Level 2 and the towing option in Level 3.
- **Handling:** tighter turns; makes the secret Needle shortcut flyable.
- **Navigation:** a longer prediction line; shortcuts shown on the map.
- **Comms:** unlocks dialogue choices, such as talking Ama round, and gives boost cells at the start.

Locked dialogue choices are shown greyed out, so players can see what levelling
up would open. Choices set story flags that lead to one of four endings.

**No combat.** Bumps bounce off shields, crashes end with a tow-drone rescue, and
every racer is safe at the end. Rated E.

**Accessibility.** Hints get more specific after each failed attempt. A trial can
be skipped after two tries. There are three difficulty levels, Flight Assist,
reduced motion, larger text, and keyboard, gamepad and touch controls.

### Target audience

Ages 10 and up, especially players who like racing games and are curious about
space. No space-science knowledge is needed: the game teaches it in play, and a
Flight Log collects what you've learned.

### How to play

1. **Thrust** pushes you forward. **Let go and you keep drifting**: nothing slows you down in space.
2. **To slow down**, push the other way: use the retro thrusters, or turn round and fire your main engine (stronger).
3. **The dotted line** shows where you'll drift if you let go. It bends near planets because gravity pulls on you.
4. **Slingshots:** every planet has a glowing skim band. Fly inside it to charge a boost (blue, then orange, then purple), and leave the band to fire it.
5. **Races:** fly through the gates in order (the bright one is next). An arrow points to it when it's off screen. Gold diamonds are boost cells. Every place scores Cup points.
6. **Trials:** read the objective panel at the top left. If you fail, you get a hint.

### Control functions

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Thrust | W or ↑ | RT, or left stick up | THRUST |
| Turn | A / D or ← / → | Left stick | ◀ ▶ |
| Brake (retro thrusters) | S or ↓ | LT | BRAKE |
| Burn a boost cell | Space or Shift | A | BOOST |
| Tow / interact | E | X | TOW |
| Big map | Tab | Y | MAP |
| Physics view (velocity and gravity arrows) | V | | |
| Camera near / far | C | | |
| Restart | R | | |
| Pause | Esc or P | Start | II |
| Sound on / off | M | | ♪ |
| Dialogue: next / pick a choice | Space or click / 1–4 or click | A | Tap |

---

## C. Storyboard (hand-drawn, as many pages as needed)

The guide says **hand-drawn**. Draw it yourselves, scan it, and put it here. See
`storyboard-shotlist.md` for the panels to include.

---

## D. Student Copyright Checklist (1 page)

Use the official form from the *2027 & 2028 Forms Appendix*. Things to list:

| Item | Source | Licence |
|---|---|---|
| three.js r128 (3D library) | threejs.org, loaded from cdnjs | MIT License |
| Chakra Petch font | Google Fonts | SIL Open Font License 1.1 |
| IBM Plex Sans and IBM Plex Mono fonts | Google Fonts | SIL Open Font License 1.1 |
| Planets, rockets, textures, music, sound effects | Generated in code by the game | Original (no image, model or audio files) |
| Science facts in the Flight Log | NASA/JPL (Voyager, Cassini, Basics of Space Flight), Apollo mission reports, Zipline | Facts only, in our own words |

## E. Permission letters

None needed: MIT and OFL licences allow this use. Say so, and keep the licence
texts in case a judge asks.

---

## F. Resources and AI Reflection (official form, max 4 pages)

GenAI is **permitted** in this event, but this form is scored on being
**specific and honest**. Base it on these facts, and add your own:

- **What AI did.** The game's code (physics, graphics, audio, story text and
  tests) was written with Claude, an AI model, in a chat in which the team
  described the design and asked for changes.
- **What the team decided.** Say which choices were yours, for example:
  - choosing a Mario Kart–style rocket racer over the earlier concepts (Spinward, Long Haul);
  - rejecting Spinward as "too complicated, not complex enough";
  - asking for 3D and a loading screen that hooks judges;
  - grading the game against the official rubric;
  - any changes you make yourselves from now on.
- **How you checked the AI's work.** For example: you played it, the automated
  test pilot (`tools/verify.js`) flies every race and puzzle, and you
  cross-checked the science against NASA sources.
- **Where AI fell short.** Problems it hit, and how they were found and fixed.
  For example:
  - **Gate bug:** a race gate that was easy to miss kept sending players back.
  - **Results bug:** rival finish times were recorded wrong.
  - **Theme risk:** losing a race blocked the story, which made racing the main
    progression instead of puzzles.
  - **What a judge can't see:** the AI can't play-test with real hands; human feel and difficulty came from people.
- **Ethics.**
  - Be honest about how much the AI did.
  - Make sure the team understands and can explain the code.
  - Use AI as a tool that the team directs and checks.
  - The game contains no copyrighted material.

Be accurate: judges will ask about the code in the interview.
