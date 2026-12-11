# Sprite Rig Studio CLI — guide for AI agents

> Animator-level rules (views and limb naming, timing, joint/scale limits, fixing existing animations, QA checklist):
> **[ANIMATION_GUIDE.md](ANIMATION_GUIDE.md)**. Read it before creating or fixing an animation.

Create, validate and **look at** animations without opening the editor. Everything runs in Node (no browser),
a typical render takes 1–2 seconds.

Run from the repository root (`pnpm install` once). Relative paths are relative to **your current directory**.

```
pnpm rig info     <path> [--json]
pnpm rig validate <path> [--json] [--strict]
pnpm rig render   <path> <animation|setup> [--view side] [--out file] [--format gif,png-sheet,frames]
                  [--fps 12] [--scale 1] [--bones] [--onion] [--pose <seconds>] [--cols 6]
                  [--onion-count 2] [--onion-step 1] [--bg "#1b1f2a"] [--no-label] [--include-end] [--json]
pnpm rig apply    <path> <script.ts|.js> [--out path] [--dry-run]
```

`<path>` can be:

| input | what it is |
|---|---|
| `character.rig.json` | game export; `atlas.json` + `atlas.png` must sit next to it (or wherever its `atlas` field points) |
| `*.zip` | export bundle made by the editor (`Ctrl+E`) or by `apply --out x.zip` |
| `*.srproj.json` | editor project (images embedded). `apply` can edit it in place |
| a folder | the first `*.rig.json` inside |

Exit code is `0` on success and `1` on any error, so you can chain commands in scripts and CI.

## Recommended loop

1. **Discover**: `pnpm rig info <path>` – bone names (tree), slots, draw order, existing animations with durations/events.
   Bone names are what scripts refer to. Look at the setup rotations: in a side view limbs rest at non-zero angles.
2. **Write a script** (see "Scripts"). Keep it short: one `poses()` table + events.
3. **Apply**: `pnpm rig apply <path> my-anim.ts --dry-run` (prints what would change), then without `--dry-run`.
   Failures are explicit (unknown bone with "did you mean", key beyond duration, ...). Nothing is written if the result is invalid.
4. **Render**: `pnpm rig render <path> my_anim --view side --scale 0.5` → `my_anim_side.gif` + `my_anim_side.sheet.png`.
5. **Inspect the contact sheet** (it is a PNG: open/view it). Check: limbs attached at joints, feet on the ground line,
   weight shift, timing of the event frame (marked `* hit` under the frame), loop continuity (first vs last frame).
   Use `--onion` to see motion arcs, `--bones` to see the skeleton, `--pose 0.4 --scale 1` for one big frame.
6. **Fix numbers and re-run apply** (scripts using `{ overwrite: true }` are idempotent). Repeat until it reads well.
7. `pnpm rig validate <path>` at the end (apply already validates).

Tip: iterate on a copy (`apply … --out /tmp/test.zip`, then render `/tmp/test.zip`), and only apply to the real file at the end.

## `info`

Human readable by default; `--json` for structured output (views → bones, slots, animations).

## `validate`

Runs the zod schema + semantic checks of `rig-core` plus atlas/image coverage. Every problem has a JSON path:

```
ERROR   views.side.animations.walk.bones.thigh_near.rotate[3]: time 0.9 > duration 0.8 (extend the animation duration or move the key)
ERROR   views.side.animations.walk.bones.thigh_nera: unknown bone "thigh_nera" (did you mean "thigh_near"?)
ERROR   views.side.slots[0].bone: unknown bone "missing_bone" (available: root, pelvis, ...)
WARNING views.side.animations.x.drawOrder[0].order: 3 slot(s) missing from the order ...
```

`--json` prints `{ ok, file, kind, errors: [{path,message}], warnings: [...] }`. `--strict` also fails on warnings.
Checked: formatVersion, types, bone order (parents first) and existence, slots → bones, attachments in skins,
timeline targets, key times sorted and `<= duration`, bezier x in [0,1], drawOrder/event validity, atlas regions.

## `render`

Deterministic headless renderer using `rig-core`'s math (same bone transforms, attachment matrices, draw order,
slot color/alpha as the PixiJS runtime and the editor). One fixed camera for all frames (so the character does not jitter),
ground line at `y = 0`, vertical axis at `x = 0`.

* Frames: `round(duration * fps)` frames spread evenly over `[0, duration)` (the end pose equals the start pose in loops;
  add `--include-end` for one-shots that end in a different pose). Default `--fps 12`.
* `--format` (comma separated): `gif` (animated, looping), `png-sheet` (labeled contact sheet: frame number, time,
  event names), `frames` (one PNG per frame in `<stem>_frames/`). Default: `gif,png-sheet`.
* `--out <stem>`: `<stem>.gif`, `<stem>.sheet.png`, `<stem>_frames/`. Default stem: `<animation>_<view>` in the current directory.
* `--pose <t>`: one PNG at time `t` seconds (`<stem>_t<t>.png`). Use animation `setup` for the setup pose.
* `--bones` bone overlay, `--onion` onion skin (red = previous frames, green = next), `--cols` sheet columns (default 6),
  `--scale` pixels per world unit (the Justice sample is ~512 units tall, so `0.5` gives ~300 px frames and keeps images small).
* `--json` prints sizes, frame times and events.

## `apply` and the scripting API

A script is a `.ts` or `.js` module with a default export `(rig) => void | Promise<void>`. The result is validated and
written back in the **same format** as the input (rig.json / zip / project); `--out` writes elsewhere
(`.zip` or `.rig.json`; a `.srproj.json` can only be written from a `.srproj.json` input). `--dry-run` only prints the changes.

```ts
import type { RigScript } from "../../packages/rig-cli/src/api";   // types only; path relative to your script

export default ((rig) => {
  rig.use("side");                                          // target view (default: the character's default view)
  rig.addAnimation("wave", { duration: 1, overwrite: true });
  rig.poses("wave", {                                       // { time: { bone: rotation | {rotate,x,y,scale,curve} } }
    0:   { upper_arm_near: 0 },
    0.5: { upper_arm_near: -120, forearm_near: { rotate: -30, curve: "easeOut" } },
    1:   { upper_arm_near: 0 },
  });
  rig.addEvent("wave", 0.5, "hit");
}) satisfies RigScript;
```

### Conventions (important)

* Degrees, **positive = clockwise on screen**, +x right, +y down. In a side view facing right, a limb swinging **forward** has a **negative** rotation.
* `key()` / `pose()` values are **offsets from the setup pose** (rotate/translate are added, scale is multiplied). Pass `{ absolute: true }`
  to `pose()/poses()` to give absolute local rotations/positions instead (often easier to think in: "thigh at −90° = pointing forward").
* Times are seconds (use `{ unit: "frames" }` or `rig.f(frame)` for frames of `rig.fps`).
* A bone's visual axis is local +Y (down). Rotating a bone rotates its children with it.
* Keys are replaced when the same time already has one. A pose only changes the bones it names; other bones keep interpolating.
* `curve` applies to the segment that **starts** at the key: `"linear"|"stepped"|"easeIn"|"easeOut"|"easeInOut"|[x1,y1,x2,y2]`.
* Mirroring a side view with `_near/_far` bones only swaps phases; `_L/_R` pairs are mirrored left↔right (rotation and x negated).

### API (`packages/rig-cli/src/api.ts`)

`rig` is a `RigApi` = a `ViewApi` bound to the current view + extras. All methods throw clear errors (unknown bone/animation, key beyond duration).

| area | members |
|---|---|
| views | `rig.viewNames`, `rig.use(view)`, `rig.view(name)` → independent `ViewApi`, `rig.getView(name?)` raw view data, `rig.character` raw data, `rig.fps`, `rig.setFps(n)`, `rig.f(frame)` |
| discovery | `listBones()`, `bone(name)`, `setupRotation(bone)`, `listSlots()`, `slot(name)`, `listAnimations()`, `hasAnimation(name)`, `animation(name)`, `boneWorld(bone, {animation, time}?)` → `{x,y,rotation}` in skeleton space (feet at `y ≈ 0`) |
| animations | `addAnimation(name, {duration, overwrite?})`, `removeAnimation(name)`, `renameAnimation(a,b)`, `setDuration(name, s)`, `duplicateAnimation(from, to, {overwrite?})`, `mirrorAnimation(from, to, {mode?, pairs?, overwrite?})`, `retime(name, factor)`, `closeLoop(name)`, `clearTimeline(name, bone?, prop?)` |
| keys | `key(anim, bone, "rotate", time, deg, curve?)`, `key(anim, bone, "translate", time, {x,y}\|[x,y], curve?)`, `key(anim, bone, "scale", time, n\|{x,y}, curve?)` |
| slots | `keySlot(anim, slot, "attachment", time, name\|null)`, `keySlot(anim, slot, "color", time, "rrggbb[aa]", curve?)`, `keySlot(anim, slot, "alpha", time, 0..1, curve?)`, `keyDrawOrder(anim, time, orderBackToFront)` |
| events | `addEvent(anim, time, name, {int?, float?, string?})` |
| poses | `pose(anim, time, spec, opts?)`, `poses(anim, table, opts?)`, `restPose(anim, time, bones?)`, `plantBone(anim, {bone, root?, axes?, every?})` |

`PoseSpec` = `{ [bone]: number | { rotate?, x?, y?, scale?: number|[x,y], curve? } }`;
`PoseOptions` = `{ absolute?: boolean, unit?: "seconds"|"frames", curve?: Curve }`.

`plantBone(anim, { bone: "foot_far", root: "pelvis", axes: "xy" })` writes pelvis translate keys (every frame) so the given bone
stays where it is in the setup pose – the quickest way to keep a supporting foot on the ground during kicks, punches and crouches.
Call it **after** the poses. Check results with `rig.boneWorld("foot_far", { animation: "x", time: 0.4 })`.

Raw data is always available (`rig.data`, `rig.character`); the file is validated after the script runs, so mistakes are reported with JSON paths.

### Worked example

`examples/scripts/spin-kick.ts` builds a 0.8 s side-view `spin_kick` (stance → wind-up → body turn → extended kick with a `hit`
event at 0.4 s → follow-through → landing). `pnpm sample` applies it to the Justice, Thrust Girl, She-Wolf, Viúva Ametista and UltraPrincess sample files.

```bash
pnpm rig apply apps/demo-game/public/justice/character.rig.json examples/scripts/spin-kick.ts
pnpm rig render apps/demo-game/public/justice/character.rig.json spin_kick --view side --scale 0.5 --fps 15 --onion
pnpm rig render apps/demo-game/public/thrust/character.rig.json spin_kick --view side --scale 0.5 --fps 15
```

`examples/scripts/secondary-motion.ts` is a generic example of procedural keys: it samples `boneWorld()` of a parent
bone over time and writes lagged `rotate` keys on hanging bones (`hair`, `sash`, Viúva Ametista's `hair_mid` / `hair_tip` chain and
UltraPrincess's `braid` chain, link by link) every 2 frames.

`examples/scripts/energy-states.ts` is an example of **slot colour timelines** (`keySlot(anim, slot, "color", t, "rrggbb")`):
UltraPrincess's `orb` and `eyes` slots hold white glow art tinted by the slot colour (blue = charged in the setup pose, red =
drained, pink = continuous drain), and the script colours the side-catalog clips that do not key them yet (`hurt` flashes red,
`ko` / `down_idle` / ... stay red, `crawl` / `all_fours` pulse pink).

## Troubleshooting

* `Animation "x" not found in view "front"` – animations belong to a view; pass `--view side` (default view is used otherwise).
* `Rendering needs the atlas image` – keep `atlas.json` and `atlas.png` next to the `.rig.json`, or use the zip / project.
* A limb detaches in the contact sheet – the bone is rotating about the wrong joint or a child was keyed with an absolute value
  while the file expects an offset (or vice versa). Compare with `--bones`, and check `setupRotation(bone)`.
* Feet float or sink – use `plantBone`, or compare `rig.boneWorld(foot).y` with the setup value.
* Loop pops – make the last pose equal the first (`closeLoop`) or key both explicitly, and render with `--onion` to compare.
