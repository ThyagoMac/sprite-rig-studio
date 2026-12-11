# Animation guide — rules for creating, fixing and using animations

For AI agents and animators. [CLI.md](CLI.md) covers **how** to run the CLI and the scripting API;
this guide covers **what makes an animation good**: naming, timing, limits of the cut-out art, fixing,
and the QA checklist. The format itself is in [FORMAT.md](FORMAT.md).

Rule of thumb: **never call an animation done without looking at a rendered contact sheet**
(`pnpm rig render <path> <anim> --view <view> --scale 0.5`). Numbers alone do not show detached limbs.

## 1. Views and naming

* A character has **one full rig per view** (`front`, `side`, `back`). Animations belong to a view
  (`views.side.animations.walk`); the same name may exist in several views with different keys.
* **Skins** are costume/variation swaps **inside one view** (same skeleton, other images). Never use a skin for a view.
* Check the real names before writing a script: `pnpm rig info <path>`. All samples (Justice, Thrust Girl, She-Wolf, Viúva Ametista, UltraPrincess): 30 fps, default view `side`.

### Limb suffixes (all samples)

| view | suffix | meaning |
|---|---|---|
| `front` | `_L` / `_R` | **image side**: `_L` = left of the image = the character's **right** |
| `back` | `_L` / `_R` | **image side**: `_L` = left of the image = the character's **left** |
| `side` | `_near` / `_far` | faces **right** (+x); `_near` = closest to the viewer = her **right**, `_far` = her **left** |

So her right arm is `front: upper_arm_L`, `back: upper_arm_R`, `side: upper_arm_near`. When you copy a move between
views, translate the suffixes with this table, otherwise the wrong arm/leg moves.

`mirrorAnimation(from, to)` flips `_L/_R` pairs left↔right (negates rotation and x) and, in a side view, only swaps
`_near/_far` phases.

### Bone trees of the Justice sample (setup local rotation in degrees)

```
FRONT (18 bones)                 SIDE (17 bones, default view)     BACK (17 bones)
root                             root                              root
└ pelvis                         └ pelvis                          └ pelvis
  ├ torso                          ├ torso                           ├ torso
  │ ├ neck                         │ ├ upper_arm_far   -23.6         │ ├ upper_arm_L    7.4
  │ │ └ head                       │ │ └ forearm_far   -17.6         │ │ └ forearm_L    6.8
  │ │   └ hair_back                │ │   └ hand_far      9.6         │ │   └ hand_L   -12.1
  │ ├ upper_arm_L    7.4           │ ├ neck                          │ ├ upper_arm_R   -7.4
  │ │ └ forearm_L    6.8           │ │ └ head                        │ │ └ forearm_R   -6.8
  │ │   └ hand_L   -12.1           │ └ upper_arm_near  12.9          │ │   └ hand_R    12.1
  │ └ upper_arm_R   -7.4           │   └ forearm_near  -2.3          │ └ neck
  │   └ forearm_R   -6.8           │     └ hand_near    -0.7         │   └ head
  │     └ hand_R    12.1           ├ thigh_far         21.9          ├ thigh_L        5.3
  ├ thigh_L          5.3           │ └ shin_far        -2.7          │ └ shin_L       0.8
  │ └ shin_L         0.8           │   └ foot_far     -19.2          │   └ foot_L    -6.1
  │   └ foot_L      -6.1           └ thigh_near       -16.7          └ thigh_R       -5.3
  └ thigh_R         -5.3             └ shin_near        1.1            └ shin_R      -0.8
    └ shin_R        -0.8               └ foot_near    15.6               └ foot_R      6.1
      └ foot_R       6.1
```

### Bone trees of the Thrust Girl sample

Same limb names and suffix rules as Justice, plus two hanging bones in **every** view: `hair` (child of `head`, pivot at
the crown/back of the head) and `sash` (child of `pelvis`, pivot at the belt knot on **her left** hip: image right in
`front`, image left in `back`, behind the legs in `side`). Setup local rotations:

```
FRONT / BACK (19 bones)           SIDE (19 bones, default view)
root                              root
└ pelvis                          └ pelvis
  ├ torso                           ├ torso
  │ ├ upper_arm_L   11.7            │ ├ upper_arm_far  -30
  │ │ └ forearm_L    0.7            │ │ └ forearm_far   -7.2
  │ │   └ hand_L   -13.1            │ │   └ hand_far     7.8
  │ ├ upper_arm_R  -11.7            │ ├ neck
  │ │ └ forearm_R   -0.7            │ │ └ head
  │ │   └ hand_R    13.1            │ │   └ hair
  │ └ neck                          │ └ upper_arm_near  16.7
  │   └ head                        │   └ forearm_near  -6.4
  │     └ hair                      │     └ hand_near   -6.6
  ├ thigh_L          6.2            ├ sash
  │ └ shin_L        -0.1            ├ thigh_far        23
  │   └ foot_L      -6.1            │ └ shin_far        -2.9
  ├ thigh_R         -6.2            │   └ foot_far      -1.7
  │ └ shin_R         0.1            └ thigh_near      -19.6
  │   └ foot_R       6.1              └ shin_near        4
  └ sash                                └ foot_near     15.6
```

* `hair` and `sash` are **secondary motion only**: small rotations (hair ±10°, sash ±18°) that lag the body by
  2–4 frames and swing opposite to sudden moves. Keep both looping seamlessly in loops.
* Clips without hair/sash keys get them from `examples/scripts/secondary-motion.ts` (parent rotation delayed by
  ~0.1 s, partly pulled back to vertical, plus a push from the pivot's sideways acceleration). Hand keys always win:
  key `hair`/`sash` yourself and the script leaves that clip alone.
* Because the bone names are shared, Justice scripts (`spin-kick.ts`, `side-catalog.ts`) run unchanged on Thrust Girl.

### Bone trees of the She-Wolf sample

Same limb names and suffix rules as Justice, no hair/sash. Extra bones in **every** view:

* `ear_L` / `ear_R` (side: `ear_near` / `ear_far`): the two red blade "ears" on the sides of her yellow hood, children
  of `head`, pivot at the blade root. In front/back both draw above the head; in side `ear_near` (the blade swept back
  from the eye band) draws above the head and `ear_far` (a darker copy, mostly hidden) behind it.
* `claws_L` / `claws_R` (side: `claws_near` / `claws_far`), children of the hands, pivot at the claw roots (fingertips),
  drawn above the hand. Hide the slot attachment to **retract** them (`hurt` does this), scale the bone ~1.3 for a
  short "pop" when they strike (`punch`, `jump`).

```
FRONT / BACK (21 bones)           SIDE (21 bones, default view)
root                              root
└ pelvis                          └ pelvis
  ├ torso                           ├ torso
  │ ├ upper_arm_L   10.5            │ ├ upper_arm_far  -27
  │ │ └ forearm_L    3.4            │ │ └ forearm_far  -10.6
  │ │   └ hand_L   -13.9            │ │   └ hand_far    18.7
  │ │     └ claws_L    0            │ │     └ claws_far  -2.8
  │ ├ upper_arm_R  -10.5            │ ├ neck
  │ │ └ forearm_R   -3.4            │ │ └ head
  │ │   └ hand_R    13.9            │ │   ├ ear_far
  │ │     └ claws_R    0            │ │   └ ear_near
  │ └ neck                          │ └ upper_arm_near  11.7
  │   └ head                        │   └ forearm_near  -1.6
  │     ├ ear_L                     │     └ hand_near   -7.4
  │     └ ear_R                     │       └ claws_near -2.7
  ├ thigh_L          6.9            ├ thigh_far        25.8
  │ └ shin_L        -1              │ └ shin_far        -9
  │   └ foot_L      -5.9            │   └ foot_far      -0.8
  └ thigh_R         -6.9            └ thigh_near      -17.4
    └ shin_R         1                └ shin_near        0.2
      └ foot_R       5.9                └ foot_near     17.2
```

* Ears are stiff: small rotations only (±10° hand keys, ±7° procedural). `secondary-motion.ts` treats them as
  "hanging" bones with no gravity and a negative swing (the tip points up), so clips without ear keys still get a
  short lag. Key `ear_*` yourself and the script leaves that clip alone.
* Her stance is lower and wider than Justice's: when a Justice clip (side catalog) blends into her idle, expect a
  bigger pose change in the mix.

### Bone trees of the Viúva Ametista sample (`widow`)

Same limb names and suffix rules as Justice, no sash/ears/claws. Extra bones:

* `hair` (child of `head`): her very long black hair. In front it is one piece (the two locks over the shoulders,
  drawn above the torso and below neck/head); in side and back it is a **chain** `hair` → `hair_mid` → `hair_tip`,
  each link drawn under the one above it (and overlapping it by ~20 px, so bending does not open gaps).
* `blade` (side only, child of `hand_near`): the amethyst crystal blade, pivot at the grip. Its slot attachment is
  **`null` in the setup pose**; key it to `"blade"` while she attacks (base `punch` shows it on frame 1 with a scale
  pop and hides it again at the end). Justice clips never show it.
* `secondary-motion.ts` handles the chain link by link (`hair`, then `hair_mid`, then `hair_tip`, each with a bit more
  lag and gravity), so every clip without hand keys gets follow-through. Hand keys on a link win for that link only.
* Her idles are almost still (calm, cold, calculating); keep new clips short and snappy (she is the fastest).

```
FRONT (18 bones)                  SIDE (21 bones, default view)       BACK (20 bones)
root                              root                                root
└ pelvis                          └ pelvis                            └ pelvis
  ├ torso                           ├ torso                             ├ torso
  │ ├ upper_arm_L   10.5            │ ├ upper_arm_far  -27              │ ├ upper_arm_L / _R  ±10.5
  │ │ └ forearm_L    3.4            │ │ └ forearm_far  -10.6            │ │ └ forearm   ±3.4
  │ │   └ hand_L   -13.9            │ │   └ hand_far    18.7            │ │   └ hand   ∓13.9
  │ ├ upper_arm_R  -10.5            │ ├ neck                            │ └ neck
  │ │ └ forearm_R   -3.4            │ │ └ head                          │   └ head
  │ │   └ hand_R    13.9            │ │   └ hair                        │     └ hair
  │ └ neck                          │ │     └ hair_mid                  │       └ hair_mid
  │   └ head                        │ │       └ hair_tip                │         └ hair_tip
  │     └ hair                      │ └ upper_arm_near  11.7            ├ thigh_L / _R  ±6.9
  ├ thigh_L          6.9            │   └ forearm_near  -1.6            │ └ shin  ∓1
  │ └ shin_L        -1              │     └ hand_near   -7.4            │   └ foot  ∓5.9
  │   └ foot_L      -5.9            │       └ blade     -2.7
  └ thigh_R         -6.9            ├ thigh_far        25.8
    └ shin_R         1              │ └ shin_far        -9
      └ foot_R       5.9            │   └ foot_far      -0.8
                                    └ thigh_near      -17.4
                                      └ shin_near        0.2
                                        └ foot_near     17.2
```

### Bone trees of the UltraPrincess sample (`princess`)

Same limb names and suffix rules as Justice, no hair/sash/ears/claws. Extra bones:

* `braid` (child of `head`) → `braid_mid` → `braid_tip` (side and back): her single braid, each link drawn under the one above
  and overlapping it by ~20 px. From the front it hangs out of sight, so the front has no braid. `secondary-motion.ts` handles
  the chain link by link (a little more lag and gravity per link); hand keys on a link win for that link only.
* `eyes` (child of `head`) and `orb` (child of `torso`), front and side: **white glow art tinted by the slot colour**. The setup
  colour is the charged blue `5cd0ff`; key the slot colour for the other energy states: red `ff4848` = weak/drained, pink
  `ff80d8` = continuous drain (weak but alive). Never key these two with `ffffffff` (that would show the raw white art): a red
  flash on every slot (`hurt`) keys them separately. `examples/scripts/energy-states.ts` colours the side-catalog clips.
* `flare` + `beam` (side only, children of `hand_near`, pivot at the flare centre past the fingertips): her light beam. Both
  slots are **`null` in the setup pose**; key them to `"flare"` / `"beam"` to fire. The beam art runs along the bone (+y) and is
  short (it must not reach below the feet, because the rig's ground line is the lowest part); scale the `beam` bone ~2.2 on Y for
  the full ray. The flare is a separate part so it never stretches. Put the `hit` event on the frame where the beam peaks.
* She **hovers** in her idles (pelvis ~18 units up, toes pointed): clips that blend from/to her idle get a small vertical move.

```
FRONT (19 bones)                  SIDE (23 bones, default view)       BACK (20 bones)
root                              root                                root
└ pelvis                          └ pelvis                            └ pelvis
  ├ torso                           ├ torso                             ├ torso
  │ ├ upper_arm_L   10.5            │ ├ upper_arm_far  -27              │ ├ upper_arm_L / _R  ±10.5
  │ │ └ forearm_L    3.4            │ │ └ forearm_far  -10.6            │ │ └ forearm   ±3.4
  │ │   └ hand_L   -13.9            │ │   └ hand_far    18.7            │ │   └ hand   ∓13.9
  │ ├ upper_arm_R  -10.5            │ ├ orb                             │ └ neck
  │ │ └ forearm_R   -3.4            │ ├ neck                            │   └ head
  │ │   └ hand_R    13.9            │ │ └ head                          │     └ braid
  │ ├ orb                           │ │   ├ braid                       │       └ braid_mid
  │ └ neck                          │ │   │ └ braid_mid                 │         └ braid_tip
  │   └ head                        │ │   │   └ braid_tip               ├ thigh_L / _R  ±6.9
  │     └ eyes                      │ │   └ eyes                        │ └ shin  ∓1
  ├ thigh_L          6.9            │ └ upper_arm_near  11.7            │   └ foot  ∓5.9
  │ └ shin_L        -1              │   └ forearm_near  -1.6
  │   └ foot_L      -5.9            │     └ hand_near   -7.4
  └ thigh_R         -6.9            │       ├ beam      -2.7
    └ shin_R         1              │       └ flare     -2.7
      └ foot_R       5.9            ├ thigh_far        25.8
                                    │ └ shin_far        -9
                                    │   └ foot_far      -0.8
                                    └ thigh_near      -17.4
                                      └ shin_near        0.2
                                        └ foot_near     17.2
```

* Side and back limbs have **non-zero setup rotations**: the setup pose is a mid-stride / A-pose, not "straight".
  Use `{ absolute: true }` in `pose()/poses()` to think in absolute local angles ("thigh at −90° = pointing forward").
  `key()` always writes offsets from setup.
* Convention: degrees, **+ = clockwise on screen**, +y down. Side view faces right, so a limb swinging **forward**
  gets a **negative** rotation.
* **Safe to rotate** (designed joints): `upper_arm_*`, `forearm_*`, `hand_*`, `thigh_*`, `shin_*`, `foot_*`, `head`,
  `neck`, `torso` within the limits in section 3.
* **Use carefully**: `pelvis` — it is the parent of torso and both legs, so rotating it tilts the whole body and lifts
  the feet (verified: ±20° lifts one foot well off the ground). Translate `pelvis` for body bob / weight shift.
* **Leave `root` alone** unless the move intentionally travels (root motion). The game moves the character container.

## 2. Timing and animation principles

Work in **poses**, not per-bone curves: one `poses()` table with a pose per story beat, then refine.

1. **Anticipation** — a small move opposite to the action (wind-up, crouch). Makes the action readable.
2. **Action / impact** — the fastest part. Use `easeOut` into the impact (fast start, stop hard) or `easeIn` out of the
   anticipation (slow start, accelerate).
3. **Hold** — keep the impact pose for 2–3 frames (≈0.07–0.1 s) with a second key of the same pose, so the hit reads.
4. **Follow-through / overlap** — extremities (hands, feet, hair, head) arrive 1–3 frames after the body.
5. **Recovery** — return to the stance/idle pose; usually slower than the action.

Curves (`curve` belongs to the segment **starting** at the key): `easeInOut` = neutral pose-to-pose; `easeIn` =
accelerate (falling, wind-up release); `easeOut` = decelerate (arriving at impact/landing); `stepped` = sudden swap
(attachment changes, blinks); linear = mechanical motion. Avoid `linear` for organic motion.

### Typical durations (30 fps editor frames)

| animation | duration | keys (poses) | loop | notes |
|---|---|---|---|---|
| idle | 1.5–3 s (sample 2 s) | 3 (start, mid, end) | yes | tiny: torso scale ≤ 1.03, pelvis bob 1–2 units, arms ±3° |
| walk | 0.6–1.0 s per cycle (sample 0.8 s) | 8–13 (sample every 2 frames) | yes | contact → down → passing → up, twice per cycle |
| run | 0.5–0.7 s per cycle | 6–8 | yes | bigger arm swing, more forward lean (torso +5..10°) |
| jump | 0.8–1.0 s (sample 0.9 s) | 6–7 | no | crouch → takeoff → apex → land → absorb → recover |
| punch | 0.4–0.6 s (sample 0.6 s) | 4–5 | no | guard → wind-up → hit → hold → guard |
| kick / spin kick | 0.6–0.9 s (sample 0.8 s) | 6–7 | no | stance → chamber → impact → follow-through → land → stance |
| hurt | 0.3–0.5 s (sample 0.5 s) | 3–4 | no | snap back in 2–3 frames (`easeOut`), slow recover |
| death / KO | 0.8–1.5 s | 4–6 | no | ends in a lying pose; do **not** return to setup |
| cast | 0.8–1.5 s | 4–6 | no | anticipation, release (event `cast`), recover |

The sample animations are placeholder quality; use them as timing references, not as style references.

### Loops

* First pose must equal the last pose. Use `closeLoop(name)` (copies the first key of every timeline to `duration`),
  or key the start pose again at `duration` (as `spin-kick.ts` does with its `stance` constant).
* Also match the **velocity**: the curve into the last key and out of the first key should feel continuous. Check with
  `--onion` at the loop boundary and in the GIF.
* Loops must not drift: no net `pelvis`/`root` translation over the cycle.

### Events

Events are how the game reacts (damage, sound, particles). Use lowercase `snake_case`, stable names:

| event | place it |
|---|---|
| `hit` | on the impact frame of an attack (the pose where the fist/foot is fully extended) |
| `whoosh` | on the fast swing just before `hit` |
| `footstep` | when a foot touches the ground in walk/run (sample walk: 0 s and 0.4 s) |
| `takeoff` / `land` | the frame the feet leave / touch the ground in a jump |
| `hurt` | at the start of the hurt reaction (sample: 0 s) |
| `cast` | at the release frame of a spell |

Optional payload: `{ int, float, string }` (e.g. `hit` with `{ int: 12 }` for damage).
Caveat: an event at **exactly 0 s** is not fired when playback starts (events fire when time crosses them,
`t > last && t <= now`). In a **loop** it fires when the loop wraps; in a **one-shot** (e.g. front `hurt`, `hurt@0`)
it never fires. If the game must react to the start, place the event slightly after 0 (e.g. one frame, 0.033 s).

### fps

`fps` (30 in the sample) is the editor frame grid; the runtime is time-based in seconds. Script times are seconds
(`rig.f(frame)` converts). Render contact sheets at 12–15 fps; use `--pose <t>` at 1.0 scale for a close look.

## 3. Limits so the cut-out art does not break

The parts are rigid images overlapping at the joints. Large rotations expose the joint caps, gaps or overlaps.
The ranges below were checked by rendering single-bone poses of the Justice sample (`--pose 0.5`, absolute local angles).

### Rotation ranges (absolute local angle; setup value in brackets)

| joint | view | verified OK | avoid / broken |
|---|---|---|---|
| shoulder `upper_arm_near` | side | forward −120 … back +120 (setup +12.9) | beyond −150 / +150 the raised arm crosses the head/hair and the shoulder shows a small bulge (known art limitation) |
| shoulder `upper_arm_far` | side | −120 … +120 (setup −23.6) | −150 is usable but the arm overlaps the hair |
| shoulder `upper_arm_L/R` | front, back | outward up to +150…180 (image-left arm; setup ±7.4) | inward across the body |
| elbow `forearm_near` | side | −150 … 0 (bends forward; setup −2.3) | **+30 and beyond: hyperextended backwards** |
| elbow `forearm_L` | front | −120 … 0 (folds inward; setup +6.8) | **+15 and beyond: bends outward** |
| hip `thigh_near` | side | −110 (high kick) … +60 (back) (setup −16.7) | more extreme than −110 was not tested |
| knee `shin_near` | side | 0 … +120 (bends backward; setup +1.1) | **−30: bends forward (wrong way)**; +150: boot crosses the thigh, the boot top sticks out |
| knee `shin_L` | front | about −15 … +15 | sideways bend looks broken (knee bends in depth, which 2D front art cannot show) |
| ankle `foot_near` | side | −45 … +45 (setup +15.6) | larger not tested |
| `torso` | side | −25 … +25 | ±40 is an extreme lean (still attached, but heavy) |
| `head` / `neck` | side, front | −25 … +25 | ±40 reads as a broken neck |

Rules of thumb:
* Signs above are for the **image-left** limb in front/back (`_L`) and for the **near** limb in side. The opposite limb
  (`_R`, `_far`) mirrors: outward/forward for it is the **opposite sign** (e.g. front jump: `upper_arm_L` +145,
  `upper_arm_R` −145 for both arms up).
* Hinge joints (elbow, knee) bend in **one** direction only. Side: elbow forward = negative forearm, knee backward =
  positive shin.
* Front/back: limbs mostly move **outward/upward**; sideways knee bends are not possible in 2D front art.

### Scale, translation, ground

* **Scale** is for subtle breathing only: idle uses torso 1.012–1.025. Keep head/torso scale within 0.95–1.05.
  * Verified: head 1.10 is visibly too big, head 0.80 too small; torso x 0.85 is a noticeable narrowing.
  * Exception: `spin_kick` squashes torso x to **0.55** and head to **0.80** on purpose to fake a body turn
    (no turn art exists). Only use that for a fake spin.
* **Pelvis scale** scales the legs: `pelvis` scaleY 1.10 moved the ankle bones ~23 units down (verified). Don't scale `pelvis`.
* **Ground**: the ankle bones are not at `y = 0` in setup (side: `foot_far` y ≈ −55, `foot_near` y ≈ −50). Compare with
  the **setup** value: `rig.boneWorld("foot_far", { animation, time })` vs `rig.boneWorld("foot_far")`. The ground line
  drawn by `render` is `y = 0`.
* **Planted feet**: after writing poses, call `plantBone(anim, { bone: "foot_far", root: "pelvis", axes: "xy" })`
  for the supporting foot (spin_kick keeps `foot_far` exactly at its setup position, verified). Use it for kicks,
  punches, crouches. Do **not** use it for walk/run/jump where the feet must move.
* **Pelvis vs root**: body bob and weight shift go on `pelvis` (translate). `root` stays at setup = no root motion.
  The sample walk is in place; the demo game moves the container.
* **Pelvis rotation** tilts legs too (verified ±20° lifts a foot). Prefer `torso` rotation for leaning.

## 4. Fixing an existing animation without recreating it

1. **Inspect**
   * `pnpm rig info <path>` — duration, animated bones, events of each animation in each view.
   * `pnpm rig render <path> <anim> --view <view> --onion --scale 0.5` — motion arcs (red = previous, green = next).
   * `pnpm rig render <path> <anim> --view <view> --bones --pose <t>` — skeleton vs art: is a part rotating around
     the wrong joint?
2. **Diagnose** (symptom → likely cause → fix)

| symptom | likely cause | fix |
|---|---|---|
| pop / jump between two frames | a key with a very different value, or `stepped` curve by mistake | move/replace the key, use `easeInOut` |
| loop pops at the end | last pose ≠ first pose | `closeLoop(name)` or re-key the start pose at `duration` |
| feet float or sink | pelvis translate/rotate, leg rotations | `plantBone`; or compare `boneWorld(foot)` with setup |
| limb detached from joint | wrong pivot in the art/setup, or absolute vs offset confusion | check `--bones`; check `{ absolute: true }` |
| stiff / robotic motion | few keys, `linear` curves, all parts move together | add overlap (delay extremities 1–3 frames), use ease curves |
| wrong arm/leg moves | `_L/_R` vs `_near/_far` mix-up between views | see the suffix table in section 1 |
| elbow/knee bends backwards | hinge rotated the wrong way | flip sign; see limits in section 3 |
| too fast / too slow | duration | `retime(name, factor)` (2 = twice as slow, also scales events) |
| event at wrong time | event not on the impact frame | re-add the event at the right time (events are not moved by `closeLoop`) |

3. **Targeted edits** in an apply script (never rewrite the whole animation if one bone is wrong):
   * replace one key: `rig.key(anim, bone, "rotate", time, value, curve)` — same time = replaced.
   * replace one pose: `rig.pose(anim, time, { bone: value })` — only the named bones change.
   * remove a bone's motion: `rig.clearTimeline(anim, bone)` or `rig.clearTimeline(anim, bone, "rotate")`.
   * try a variant safely: `rig.duplicateAnimation("walk", "walk_v2")`, edit `walk_v2`, compare, then swap names.
   * change speed: `rig.retime(anim, factor)`; change length: `rig.setDuration(anim, s)` (keys must stay ≤ duration).
   * return to setup at the end of a one-shot: `rig.restPose(anim, duration)`.
4. **Re-render and compare**: render before/after with the same options (`--out before`, `--out after`) and look at
   both contact sheets. Iterate on a copy: `apply … --out /tmp/test.zip`.

## 5. Naming, file workflow and game use

### Animation names

* lowercase `snake_case`: `idle`, `walk`, `run`, `jump`, `punch`, `kick`, `spin_kick`, `hurt`, `ko`, `cast`.
* Same action = same name in every view (`idle` exists in front/side/back), so `setView()` keeps it playing.

### Where edits live

* Sample animations are **generated**: `scripts/build-sample.ts` builds every sample (`samples-src/<id>` →
  `apps/demo-game/public/<id>/` + `apps/editor/public/samples/<id>.srproj.json`; base clips in `build-sample.ts`
  for Justice, `scripts/thrust-animations.ts` for Thrust Girl, `scripts/shewolf-animations.ts` for She-Wolf, `scripts/widow-animations.ts` for Viúva Ametista and `scripts/princess-animations.ts` for UltraPrincess), then `scripts/apply-examples.ts` re-applies the
  example scripts: `spin-kick.ts` + `side-catalog.ts` to all of them, and on Thrust Girl, She-Wolf, Viúva Ametista and UltraPrincess also `secondary-motion.ts` (UltraPrincess also `energy-states.ts`) and
  `events-after-first-frame.ts`.
* **Never hand-edit `apps/*/public/**`**: `pnpm sample` overwrites them. Put new/fixed animations in a script in
  `examples/scripts/` (use `{ overwrite: true }` so it is idempotent) and add it to `scripts/apply-examples.ts`,
  or edit `scripts/build-sample.ts` / `scripts/thrust-animations.ts` / `scripts/shewolf-animations.ts` / `scripts/widow-animations.ts` / `scripts/princess-animations.ts` for the base animations.
* Workflow: write script → `pnpm rig apply <copy> script.ts --dry-run` → apply → render → review → `pnpm sample`
  → `pnpm rig validate` → `pnpm test` → `pnpm build`.

### How the game consumes it

* Export bundle (editor `Ctrl+E`, or `apply --out x.zip`): `character.rig.json` + `atlas.json` + `atlas.png`.
  The demo game reads `apps/demo-game/public/justice/`, `apps/demo-game/public/thrust/`, `apps/demo-game/public/shewolf/`, `apps/demo-game/public/widow/` and `apps/demo-game/public/princess/` (keys 1/2/3/4/5 switch).
* Runtime (`rig-core`, PixiJS):

```ts
const character = await loadCharacter("./justice/character.rig.json");
const hero = character.create({ view: "side" });
app.stage.addChild(hero.container);          // container origin = ground point between the feet
hero.play("walk", true, 0.1);               // name, loop, mix seconds (cross-fade)
hero.onEvent((e, anim) => { if (e.name === "hit") { /* damage */ } });
hero.onComplete((anim) => hero.play("idle", true, 0.1));
hero.setView("front");                      // keeps playing an animation with the same name if it exists
ticker: hero.update(dtSeconds);
```

* Loops (`idle`, `walk`) are a **game** decision (`play(name, true)`), not stored in the file — but the animation must
  still be seamless. One-shots end on their last pose and fire `onComplete`.

## 6. QA checklist (before calling an animation done)

* [ ] `pnpm rig validate <path>` is clean (no errors; no warnings with `--strict`).
* [ ] Contact sheet reviewed frame by frame (`--scale 0.5`, `--include-end` for one-shots): joints attached, no gaps.
* [ ] Onion skin (`--onion`) shows smooth arcs, no pops.
* [ ] Loop: first and last frame identical, no drift (`closeLoop`); GIF loops without a jump.
* [ ] Feet: supporting foot stays on the ground (compare `boneWorld(foot)` with setup); no sliding in stance phases.
* [ ] Joint limits respected (section 3): hinges bend one way, no extreme torso/head/pelvis rotations, no big scale.
* [ ] Correct limb moves (suffix table in section 1), correct facing direction (side faces right).
* [ ] Silhouette readable at game scale: render with `--scale 0.5` (≈256 px tall, the in-game height) and check the
      action reads from the outline.
* [ ] Events on the right frames (marked `* name` under the frame) and named with the standard names.
* [ ] Timing matches the table in section 2 (anticipation, impact + hold, recovery).
* [ ] Works in the demo game (`pnpm dev:game`): plays, transitions back to idle, events logged.
* [ ] Changes live in `examples/scripts/` / `scripts/build-sample.ts`, regenerated with `pnpm sample`; `pnpm test`
      and `pnpm build` pass.
