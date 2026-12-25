# Pieces of Home

Our entry for TSA High School Video Game Design, 2026–27 (theme: deep space).

An asteroid has cracked Earth into pieces, and everyone is safe on the Ark.
You fly a small tug through Earth's orbit, the Moon and the asteroid belt,
solving a puzzle for every piece so the Loom can pull it home. No combat:
you progress by thinking.

The game is in [`pieces/`](pieces/). Its README covers controls, levels, the
theme checklist, voices and credits.

## Run it

It's plain HTML and JavaScript with three.js, so there is no build step.

```bash
cd pieces
python3 tools/serve.py
```

Then open http://localhost:8645. Short on time? Choose **Highlights** on the
title screen for the best puzzle of each kind. It needs an internet connection for three.js
and the fonts.

To check every puzzle can be solved:

```bash
cd pieces
node tools/verify.js
```

## What else is in here

These are earlier concepts we built and tried before settling on Pieces of
Home. Each one runs the same way (serve its folder and open `index.html`).

| Folder | Concept |
|---|---|
| [`slingshot/`](slingshot/) | Slingshot: The Kessa Cup, a physics rocket-racing RPG. Its `docs/` has our TSA scorecard and portfolio notes. |
| [`longhaul/`](longhaul/) | Long Haul, a deep-space courier RPG built around gravity assists. |
| [`spinward/`](spinward/) | Spinward, a station puzzle RPG where you turn rings to build escape routes. |

## Credits

Code, models, textures, music and sound are generated in code; there are no
image, model or audio files. three.js r128 is MIT licensed. The fonts (Jost
in Pieces of Home; Chakra Petch, IBM Plex Sans and IBM Plex Mono in the earlier
concepts) are under the SIL Open Font License 1.1.
Much of the code was written with Claude, an AI model, directed and checked by
the team.
