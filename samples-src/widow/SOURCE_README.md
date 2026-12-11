# Viúva Ametista - cut-out (paper-doll) sprite sets: front, side, back

Fourth character for Sprite Rig Studio (id `widow`), made with the same pipeline, scale and naming as the Justice, Thrust Girl and
She-Wolf sets. Smooth cel-shaded HD 2D, same costume/colours/scale in all three views (assembled character = 2x of the 256 px in-game height).
See `turnaround.png` for the three assembled views side by side, and `views.json` for the machine-readable summary.

Design (Thyago's own character, built exactly from his character sheet): adult woman (21+), experienced, lean and agile. Black,
straight, very long hair. Glossy PURPLE catsuit/jumpsuit with a front zipper. Silver shoulder pads, silver bracers on the forearms,
silver belt with a round buckle. Purple boots with silver knee pads and silver ankle details. PURPLE mask covering nose and mouth
(eyes visible). Plain back, no emblem. Non-explicit. Powers (for the animations): shadow-walking, amethyst crystal blades.

| view | folder | parts | limb names |
|---|---|---|---|
| front | `front/` | 17 (incl. `hair`) | `_L` / `_R` = image side (L = picture-left = her RIGHT) |
| side (facing right, profile) | `side/` | 20 (incl. `hair`, `hair_mid`, `hair_tip`, `blade`) | `_near` (her RIGHT, closer to viewer) / `_far` (her LEFT, darker copy) |
| back | `back/` | 19 (incl. `hair`, `hair_mid`, `hair_tip`) | `_L` / `_R` = image side (L = picture-left = her LEFT) |

Same body part names in every view as Justice: head, neck, torso, pelvis, upper_arm, forearm, hand, thigh, shin, foot, plus:
- `hair` / `hair_mid` / `hair_tip` - the very long hair, a 3-bone chain in side and back (`hair` child of `head`, `hair_mid` of
  `hair`, `hair_tip` of `hair_mid`); front has only `hair` (the two locks beside the neck). The scalp hair stays on `head`.
  Each lower piece overlaps the one above by 20 px and is drawn under it, so small bends (up to ~10° per bone) never open a gap.
  Meant for secondary motion (lag/follow-through), not for posing.
- `blade` (side only) - an amethyst crystal blade, generated as separate art (`blade/reference/`), child of `hand_near`, pivot at
  the grip, point along the hand axis (it points forward when the arm thrusts). The game sample hides it in the setup pose
  (slot attachment null) and shows it in attacks.

To map the same anatomical limb across views: her right = front `_L` = back `_R` = side `_near`; her left = front `_R` = back `_L` = side `_far`.

Each view folder: `parts/` (2x), `parts_hires/` (~2.1x more), `parts.json`, `assembled_preview.png` (+ `_checker`, `_hires`), `contact_sheet.png`, `pose_test.png`, `reference/`.

parts.json fields: `pivot` = joint inside the part image; `assembled_position` = where that pivot sits in the assembled preview; `parent`; `z` (higher = in front);
`rest_rotation_deg` (limb axis from straight down, + = clockwise on screen); `setup_rotation_deg` (world rotation in the setup pose, 0 except the side far limbs).
Side-view far limbs are darker copies of the near art (`copy_of`).

How it was made: one full-body image per view was generated as an edit of the She-Wolf references (same pose, framing and scale),
resized to 864x1152 and registered onto the She-Wolf silhouettes (uniform scale ~1.002-1.005 + shift), so the She-Wolf joints fit;
the blade was generated on its own. Then sliced in Python.
- Hair = dark, unsaturated blobs (opened to drop the outlines, closed to keep the glossy highlights, grown back over its own outline).
- Areas hidden by the hair (front: chest sides; back: upper back; side: the back) and by the near arm / chin were inpainted from
  clean suit pixels.
- Only background connected to the image border is removed, plus enclosed pockets around the hands and armpits, so the silver
  pieces (close to the background grey) stay intact.

Tools: `tools/rigslice.py` (generic slicer/exporter/FK renderer), `tools/widow_common.py` (shared front/back geometry, hair),
`tools/front_view.py`, `tools/side_view.py`, `tools/back_view.py`, `tools/grid.py` / `tools/zoom.py` (measuring grids),
`tools/posecheck.py` (hi-res pose renders), `tools/turnaround.py` (turnaround + zip).
