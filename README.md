# 🏗️ Smash Yard — Build, Drop & Wreck

[![Bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ASEP9929/makefun-physics-sandbox-20261129-01/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ASEP9929/makefun-physics-sandbox-20261129-01/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

An original physics sandbox game for the
[Best Physics Sandbox Game bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
— build towers, cars and bridges from wooden parts, then knock them down.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). No build step, no network requests — every script, style and sound
is a file under `game/` or synthesized in code.

- **Build mode** — pick a part from the toolbar (`1`–`8`), click the yard to
  place it frozen in the air. `R` / `Q` rotate in 15° steps, right-click or
  `Del` deletes, drag is not needed — parts sit exactly where you put them.
- **Play mode** (`Space` or the Play button) — gravity takes over. Drag any
  part with the mouse to fling it around.
- **Goal** — knock all 3 golden stars off their perch (+100 each) and build a
  tower up to the dashed star line for height points. Swing in the wrecking
  ball (button or `6` + click) to smash what you built.
- **Parts** — Block, Plank, Crate, Steel Ball, Wheel, Wrecking Ball, Spring
  (click two parts to link them), Peg (a fixed anchor to hang things from).
- **Extras** — Demo yard button builds a tower + wheel car, synthesized
  WebAudio thuds/pops/chimes (no audio files), dust and star-burst particles.

## The physics

A from-scratch 2D rigid-body engine in `game/js/physics.js`: circles and
oriented boxes, gravity, SAT collision (circle–circle, circle–box, box–box),
impulse resolution with friction and restitution, positional correction,
distance springs and a mouse spring — no vendored engine. Source is split by
job: `physics.js` (engine), `parts.js` (palette + spawning), `level.js`
(yard, targets, scoring, demo scenes), `render.js` (materials, particles),
`audio.js` (synth sounds), `ui.js` (toolbar + input), `main.js` (loop + modes).

## Screenshots

Four real renders of the game running in Chromium, in `screenshots/`:

1. `01-collapse.jpg` (cover) — the wrecking ball smashing the demo tower
2. `02-flight.jpg` — balls mid-flight over the wheel car
3. `03-build.jpg` — build mode: frozen tower, ghost preview, toolbar
4. `04-result.jpg` — two stars knocked down, score 200

## Hand-in

`main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` to
`/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with
`buildDossier` from `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
