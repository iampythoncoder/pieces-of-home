# Slingshot vs. the official TSA rating form

Source: *TSA High School Competitive Events Guide for the 2027 and 2028 National
TSA Conferences*, Video Game Design, pages 373–378 (this is the guide for the
2026–27 season). Theme 2026–27: *a deep space-themed RPG where the primary
method of progression is puzzle-solving rather than combat.*

Scores below are our honest estimates, not official ones. "Before" is build 1,
"Now" is build 2. Nobody outside the team has played it yet, so treat the
Overall Appeal number as a guess until you've watched three classmates play it cold.

## The whole form: 180 points

| Section | Points | Who earns it |
|---|---|---|
| Preliminary game design | 70 | The game itself |
| Video demonstration and documentation portfolio | 50 | You (video, PDF, hand-drawn storyboard, AI reflection) |
| Semifinal presentation and interview | 60 | You (only the top 12 get here) |
| Bonus: unique features or educational value | 10 | The game |
| Deductions | −5 each | Game under 3 minutes; video over 5 minutes; −20% for a rules violation |

The game alone is worth 80 of 180 points. The other 100 depend on what the team
makes and says. **Right now that 100 is at zero, because none of it exists yet.**
That is the biggest gap, and the files in this folder are there to close it.

## Go / No-Go (fail either one and the entry is not judged)

| Check | Status |
|---|---|
| Game is playable | ✅ Opens from a link, no download or login. Test in a private window on the hosting site. |
| PDF of the documentation portfolio is submitted | ❌ Not made yet. See `portfolio-draft.md`. |

## Preliminary game design (70)

Each line is scored 1–10, then multiplied.

| Criterion | ×  | Before | Now | Exemplary wording (9–10) | Evidence / what changed |
|---|---|---|---|---|---|
| Creativity and Artisanship | ×2 | 8 | 8–9 | "highly creative and well-crafted" | Gravity slingshots as the "drift boost", flip-and-burn braking, three puzzle types, four endings. **New:** Level 1 now opens facing the ringed gas giant and the station, not empty space. |
| Technical Skill | ×2 | 8 | 9 | "original, highly artistic, and shows evidence of programming skills" | Own physics engine (120 Hz, inverse-square gravity, spatial grid collisions), spline tracks, rival AI, shaders, synthesized audio, automated test pilot. **New:** Physics view (V) draws live velocity and gravity arrows; "Behind the game" now explains how it's built. |
| Storyline / Flow of the Game | ×1 | 6 | 9 | "well-organized and flows smoothly from one scene/level to the next" | **New:** levels are called Level 1–4 everywhere; every level card shows a 4-step progress strip and the puzzle type; a Level Complete screen sums up the trial, race, Cup standing and XP, then previews the next level. Losing a race no longer stops the story. |
| Overall Appeal | ×2 | 6 | 8 | "innovative and entertaining; design principles … make playing the game easy and enjoyable" | **New:** Level 1 flight-school checklist (thrust, turn, drift, brake) ticks off as you do each; hints get more specific each time you fail or stall; after two fails, or 45 s plus pause, you can skip a trial; auto-switch to Fast graphics on slow computers. |
| **Subtotal** | | **≈ 50/70** | **≈ 60/70** | | |

## Video demonstration and documentation portfolio (50)

All ×1. None of this exists yet; it is all team work.

| Criterion | Now | To reach 9–10 | Kit file |
|---|---|---|---|
| Video Game Demonstration | 0 | Under 5:00. Must include **a tutorial**, **at least one level played**, and **the code, scripts, files and engine**. Team ID only, no names. | `demo-video-script.md` |
| Portfolio Components | 0 | All six parts, **in this order**: title page; purpose/description/audience/how to play with control list (max 2 pages); hand-drawn storyboard; Student Copyright Checklist; permission letters (none needed); Resources and AI Reflection (max 4 pages) | `portfolio-draft.md` |
| Game Directions and Control Function | 0 | Directions that match the game exactly | `portfolio-draft.md` (controls table is taken from the game itself) |
| Storyboard | 0 | **Hand-drawn**, complete, neat, follows the game's flow | `storyboard-shotlist.md` |
| Resources and AI Reflection | 0 | Specific and honest about how AI was used and how it shaped decisions, plus ethics | `portfolio-draft.md`, section F |

## Semifinal presentation and interview (60)

| Criterion | × | What judges look for | Kit file |
|---|---|---|---|
| Presentation | ×2 | 5 minutes: overview, inspiration, design process, technology choices; confident | `semifinal-prep.md` |
| Organization | ×1 | Logical and concise | same |
| Team Participation | ×1 | **Both** presenters answer questions | same |
| Knowledge | ×1 | "thorough understanding of their project" | same: practise the code walkthrough |
| Articulation | ×1 | Design process explained clearly; leadership and teamwork shown | same |

**Device rule:** your own battery-powered laptop, and **no internet is provided**.
The game must run offline: see "Offline copy" in `semifinal-prep.md`.

## Bonus (10)

| Now | Why |
|---|---|
| 7–9 | Real Newtonian flight; gravity assists, the Oberth effect, Saturn's rings and spacecraft RCS taught in play. **New:** a Flight Log on the title screen collects the science notes, and each has a one-question quick check (+10 XP). The story is about remote communities waiting for supplies, a real-world issue. |

## Rules checklist

| Rule (guide wording, shortened) | Status |
|---|---|
| ESRB E for Everyone; no weapons or violence | ✅ Bumps bounce off shields; crashes become tow-drone rescues; nobody is hurt |
| Play time over 3 minutes, interactive | ✅ The levels alone take about 15–20 minutes |
| Judges must be able to play to the 3rd level | ✅ **New:** races never block progress; puzzles can be skipped after two tries; Levels menu jumps anywhere |
| Theme: puzzle-solving is the primary progression | ✅ **New:** only the puzzle trials gate the story. Say this out loud in the portfolio and presentation. |
| Core RPG elements: stats, levelling, branching dialogue | ✅ 4 skills × 3 ranks, 5 pilot levels, 15 dialogue scenes, skill-locked choices, 4 endings |
| Clear game instructions | ✅ How to play screen, in-context tips, Level 1 checklist, hints |
| Playable from all computers and browsers | ⚠️ Tested in Chromium only. **Test Chrome, Edge, Firefox, Safari and a school Chromebook.** Needs WebGL. |
| Original work of the team; licences documented | ⚠️ three.js (MIT) and the fonts (OFL) are credited. GenAI is permitted, but the AI Reflection must say what AI wrote. |
| Playable from the deadline to the end of Nationals | ⚠️ Host somewhere stable (itch.io or GitHub Pages) and don't touch it after the deadline |

## Do these next, most points first

1. **Make the portfolio PDF.** It's a Go/No-Go item, worth up to 50 points with the video.
2. **Draw the storyboard by hand.** It's required and scored.
3. **Record the demo video** (under 5:00, team ID only).
4. **Add an offline copy of three.js** so the game runs at the semifinal with no internet.
5. **Watch three people play it cold.** Note where they get stuck, then tune difficulty and hints.
6. **Learn the code well enough to explain it.** Knowledge, Articulation and the AI Reflection all depend on it.
