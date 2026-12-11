# Thrust Girl - cut-out (paper-doll) sprite sets: front, side, back

Second character for Sprite Rig Studio, made with the same pipeline, scale and naming as the Justice set.
Smooth cel-shaded HD 2D, same costume/colours/scale in all three views (assembled character = 512 px tall = 2x of the 256 px in-game height).
See `turnaround.png` for the three assembled views side by side, and `views.json` for the machine-readable summary.

Design (from her character sheet): adult rookie heroine, dark brown long wavy hair, white domino mask, glossy white long-sleeve
high-neck leotard (high-cut legs), red-ring emblem with a solid gold centre on the chest (front only, the back is plain),
sheer white tights, wide gold belt with a gold sash on her LEFT hip, white full-finger gloves, white mid-calf heeled boots.

| view | folder | parts | limb names |
|---|---|---|---|
| front | `front/` | 18 (incl. `hair`, `sash`) | `_L` / `_R` = image side (L = picture-left = her RIGHT) |
| side (facing right, profile) | `side/` | 18 (incl. `hair`, `sash`) | `_near` (her RIGHT, closer to viewer) / `_far` (her LEFT, darker copy) |
| back | `back/` | 18 (incl. `hair`, `sash`) | `_L` / `_R` = image side (L = picture-left = her LEFT) |

Same body part names in every view as Justice: head, neck, torso, pelvis, upper_arm, forearm, hand, thigh, shin, foot,
plus two secondary-motion parts:
- `hair` - the long hanging hair, child of `head`, pivot at the crown. Sway it a few degrees for follow-through.
- `sash` - the gold sash on her left hip, child of `pelvis`, pivot at the belt knot. Front: image right. Back: image left.
  Side: far hip, a squashed, darkened copy of the front sash that sits behind the far leg (it only peeks out when she moves).

To map the same anatomical limb across views: her right = front `_L` = back `_R` = side `_near`; her left = front `_R` = back `_L` = side `_far`.

Each view folder: `parts/` (2x), `parts_hires/` (~2.1x more), `parts.json`, `assembled_preview.png` (+ `_checker`, `_hires`), `contact_sheet.png`, `pose_test.png`, `reference/`.

parts.json fields: `pivot` = joint inside the part image; `assembled_position` = where that pivot sits in the assembled preview; `parent`; `z` (higher = in front);
`rest_rotation_deg` (limb axis from straight down, + = clockwise on screen); `setup_rotation_deg` (world rotation in the setup pose, 0 except the side far limbs).
Side-view far limbs are darker copies of the near art (`copy_of`).

How it was made: one full-body image per view was generated (using the Justice references for pose/scale), then sliced in Python.
- The generator kept drawing a window in the middle of the emblem, so `tools/emblem_fix.py` repaints the emblem centre as a solid gold disc (front and side).
- Areas hidden by the hair (shoulders, upper back, collar) and by the sash knot were mirrored from the other side when visible, otherwise inpainted.
- The thigh and hip hidden by the sash are mirrored copies of the other leg (front `thigh_R`, back `thigh_L`).
- The side reference was edited to remove a sash that the generator had put on the near hip (`side/reference/thrust_reference_side_with_sash_unused.jpg` is the unused original).

Tools: `tools/rigslice.py` (generic slicer/exporter/FK renderer), `tools/front_view.py`, `tools/side_view.py`, `tools/back_view.py`,
`tools/emblem_fix.py`, `tools/posecheck.py` (hi-res pose renders), `tools/turnaround.py` (turnaround + zip).
