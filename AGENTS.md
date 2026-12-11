# Instructions for AI agents

This repository is **Sprite Rig Studio**: a 2D sprite-rigging/animation editor + runtime (`packages/rig-core`), a CLI (`packages/rig-cli`)
and a Vite + TS demo game.

* To create, validate, apply scripts to or **render/inspect animations**, use the CLI and read **[docs/CLI.md](docs/CLI.md)** first
  (`pnpm rig info | validate | render | apply`). Recommended loop: info → write script → apply → render → look at the contact sheet → fix.
* **Before creating or fixing an animation, read [docs/ANIMATION_GUIDE.md](docs/ANIMATION_GUIDE.md)** (views/limb naming,
  timing, joint and scale limits, how to fix without recreating, QA checklist).
* The file format (`character.rig.json`, atlas, project file) is specified in **[docs/FORMAT.md](docs/FORMAT.md)**.
  Conventions: degrees, clockwise-positive, +y down; animation values are offsets from the setup pose.
* A working example: `examples/scripts/spin-kick.ts`.
* Commands: `pnpm install`, `pnpm test`, `pnpm build`, `pnpm dev` (editor), `pnpm dev:game`, `pnpm sample` (regenerates the Justice, Thrust Girl, She-Wolf, Viúva Ametista and UltraPrincess
  samples with `scripts/build-sample.ts`, then `scripts/apply-examples.ts` re-applies the example scripts).
* Code, comments, identifiers and CLI output are in English. The user-facing README is in Portuguese (pt-BR).
* Do not hand-edit the generated sample files (`apps/*/public/**`); change `scripts/build-sample.ts` (Justice base clips), `scripts/thrust-animations.ts` (Thrust base clips), `scripts/shewolf-animations.ts` (She-Wolf base clips), `scripts/widow-animations.ts` (Viúva Ametista base clips), `scripts/princess-animations.ts` (UltraPrincess base clips),
  `examples/scripts/` + `scripts/apply-examples.ts`, and run `pnpm sample`.
