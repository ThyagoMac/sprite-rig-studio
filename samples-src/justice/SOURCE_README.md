# Justice - cut-out (paper-doll) sprite sets: front, side, back

Smooth cel-shaded HD 2D, same costume/colours/scale in all three views (assembled character = 512 px tall = 2x of the 256 px in-game height).
See `turnaround.png` for the three assembled views side by side, and `views.json` for the machine-readable summary.

| view | folder | parts | limb names |
|---|---|---|---|
| front | `front/` | 17 (incl. `hair_back`) | `_L` / `_R` = image side (L = picture-left = her RIGHT) |
| side (facing right, profile) | `side/` | 16 | `_near` (her RIGHT, closer to viewer) / `_far` (her LEFT, darker copy) |
| back | `back/` | 16 | `_L` / `_R` = image side (L = picture-left = her LEFT) |

Same body part names in every view: head, neck, torso, pelvis, upper_arm, forearm, hand, thigh, shin, foot (+ hair_back in front).
To map the same anatomical limb across views: her right = front `_L` = back `_R` = side `_near`; her left = front `_R` = back `_L` = side `_far`.

Each view folder: `parts/` (2x), `parts_hires/` (~2.1x more), `parts.json`, `assembled_preview.png` (+ `_checker`, `_hires`), `contact_sheet.png`, `pose_test.png`, `reference/`.

parts.json fields: `pivot` = joint inside the part image; `assembled_position` = where that pivot sits in the assembled preview; `parent`; `z` (higher = in front); `rest_rotation_deg` (limb axis from straight down, + = clockwise on screen); `setup_rotation_deg` (side/back: world rotation in the setup pose, 0 when absent - front has none, i.e. all 0). Side-view far limbs are darker copies of the near art (`copy_of`).

Tools: `tools/rigslice.py` (generic slicer/exporter/FK renderer), `tools/side_view.py`, `tools/back_view.py`; front scripts in `front/tools/`.
