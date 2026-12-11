# She-Wolf - cut-out (paper-doll) sprite sets: front, side, back

Third character for Sprite Rig Studio, made with the same pipeline, scale and naming as the Justice and Thrust Girl sets.
Smooth cel-shaded HD 2D, same costume/colours/scale in all three views (assembled character = 512 px tall incl. the ears = 2x of the 256 px in-game height).
See `turnaround.png` for the three assembled views side by side, and `views.json` for the machine-readable summary.

Design (Thyago's own character, built exactly from his character sheet): adult, athletic and muscular woman. Tight glossy
YELLOW bodysuit, a YELLOW hood/mask that covers the whole head (no hair), a RED band across the eyes with solid glowing WHITE
lenses, and two pointed RED blade "ears" on the sides of the hood, swept out/back like blades (from behind the hood is plain
yellow, only the blades are red). Mouth and chin exposed. Stylized silver-white bird/wings emblem with a red outline on the chest
(front only, the back is plain yellow). Long RED gloves and RED thigh-high heeled boots, both with a thin white trim at the top.
Short dark claws at the glove fingertips. Non-explicit.

| view | folder | parts | limb names |
|---|---|---|---|
| front | `front/` | 20 (incl. `ear_L/R`, `claws_L/R`) | `_L` / `_R` = image side (L = picture-left = her RIGHT) |
| side (facing right, profile) | `side/` | 20 (incl. `ear_near/far`, `claws_near/far`) | `_near` (her RIGHT, closer to viewer) / `_far` (her LEFT, darker copy) |
| back | `back/` | 20 (incl. `ear_L/R`, `claws_L/R`) | `_L` / `_R` = image side (L = picture-left = her LEFT) |

Same body part names in every view as Justice: head, neck, torso, pelvis, upper_arm, forearm, hand, thigh, shin, foot, plus:
- `ear_*` - the red blade ears, children of `head`, pivot at the blade root on the side of the hood. Small secondary motion
  (a few degrees) reads well. Front/back: drawn above the head. Side: `ear_near` (the blade swept back from the eye band) above
  the head; `ear_far` is a darker copy behind the head (in profile the far blade is hidden, only its tip peeks out).
- `claws_*` - the short fingertip claws, cut from the art, children of the hands, pivot at the claw roots. Hide the slot
  (attachment null) to retract them, or scale the bone for a "pop" when they extend.

To map the same anatomical limb across views: her right = front `_L` = back `_R` = side `_near`; her left = front `_R` = back `_L` = side `_far`.

Each view folder: `parts/` (2x), `parts_hires/` (~2.1x more), `parts.json`, `assembled_preview.png` (+ `_checker`, `_hires`), `contact_sheet.png`, `pose_test.png`, `reference/`.

parts.json fields: `pivot` = joint inside the part image; `assembled_position` = where that pivot sits in the assembled preview; `parent`; `z` (higher = in front);
`rest_rotation_deg` (limb axis from straight down, + = clockwise on screen); `setup_rotation_deg` (world rotation in the setup pose, 0 except the side far limbs).
Side-view far limbs are darker copies of the near art (`copy_of`).

How it was made: v1 (an earlier grey/crimson redesign) was replaced by this version. The three v1 images were re-generated as
edits that keep the exact pose and framing but follow the character sheet (yellow suit/hood, red eye band with white lenses, red
blade ears), resized to 864x1152 and registered onto the v1 silhouettes with an affine ECC fit (sub-1% scale correction), so the
joints, pivots and animations of v1 still fit. Then sliced in Python.
- Blade ears are selected by colour (red + their dark outline) inside a box per side; the head keeps the hood inside its dome
  ellipse, so the blade roots stay covered when the ears move. Side: the hood under the swept-back blade was inpainted.
- Claws are cut from the art: dark, unsaturated pixels below the knuckles that stick out of the red glove (2 per hand are
  separable; the others overlap the fingers and stay on the hand part).
- Only background connected to the image border is removed, plus enclosed pockets around the hands (between thumb and fingers).
- Areas hidden by the near arm (side torso) and the chin (collar) were inpainted from clean neighbouring pixels.

Tools: `tools/rigslice.py` (generic slicer/exporter/FK renderer), `tools/shewolf_common.py` (shared front/back geometry, ear/claw cutting),
`tools/front_view.py`, `tools/side_view.py`, `tools/back_view.py`, `tools/grid.py` / `tools/zoom.py` (measuring grids),
`tools/posecheck.py` (hi-res pose renders), `tools/turnaround.py` (turnaround + zip).
