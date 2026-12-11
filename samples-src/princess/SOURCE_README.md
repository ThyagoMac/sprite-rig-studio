# UltraPrincess - cut-out (paper-doll) sprite sets: front, side, back

Fifth character for Sprite Rig Studio (id `princess`), made with the same pipeline, scale and naming as the Justice, Thrust Girl,
She-Wolf and Viúva Ametista sets. Smooth cel-shaded HD 2D, same costume/colours/scale in all three views (assembled character = 2x
of the 256 px in-game height). See `turnaround.png` for the three assembled views side by side, and `views.json` for the
machine-readable summary.

Design (Thyago's own character, built exactly from his character sheet): adult (21+) alien light-goddess (a "Luminis"), regal and
proud. Continuous SILVER skin with a chrome sheen over the whole body, drawn as a smooth, featureless chrome bodysuit surface
(tasteful, non-explicit). Short BLACK hair slicked back with a SINGLE BRAID hanging down her back (no bun). RED tribal V-shaped
stripes on the shoulders and chest, markings on the hips and thighs, red stripes on the back too (canon). Round crystal ORB on the
chest (her energy meter). Long RED gloves and RED thigh-high boots. No cape, no mask. Her eyes glow the same colour as the orb.

Energy states: orb + eyes BLUE = charged (default), RED = weak/drained, PINK = continuous drain (weak but alive).

| view | folder | parts | limb names |
|---|---|---|---|
| front | `front/` | 18 (incl. `eyes`, `orb`) | `_L` / `_R` = image side (L = picture-left = her RIGHT) |
| side (facing right, profile) | `side/` | 23 (incl. `braid`, `braid_mid`, `braid_tip`, `eyes`, `orb`, `beam`, `flare`) | `_near` (her RIGHT, closer to viewer) / `_far` (her LEFT, darker copy) |
| back | `back/` | 19 (incl. `braid`, `braid_mid`, `braid_tip`) | `_L` / `_R` = image side (L = picture-left = her LEFT) |

Same body part names in every view as Justice: head, neck, torso, pelvis, upper_arm, forearm, hand, thigh, shin, foot, plus:
- `braid` / `braid_mid` / `braid_tip` - her single braid, a 3-bone chain in side and back (`braid` child of `head`, pivot where it
  leaves the slicked-back hair). Each lower piece overlaps the one above by 20 px and is drawn under it. From the front the braid
  is hidden behind her, so the front has no braid part. Meant for secondary motion.
- `eyes` (front + side, child of `head`) and `orb` (front + side, child of `torso`) - the glowing parts, re-drawn as WHITE/GREY
  glow (luminance of the original glow) so the slot colour tints them: blue in the setup pose, red / pink for the other energy
  states. The parts cover the original blue glow completely, so a red tint never shows blue underneath. The contact sheets and
  previews here show them untinted (white).
- `flare` + `beam` (side only) - a star-like muzzle flare and a light beam (separate generated art in `fx/reference/`, alpha
  from brightness), both children of `hand_near` with the pivot at the flare centre just past the fingertips; the beam runs
  along the hand axis (it points forward when the arm is raised). They are two parts so the beam can be stretched along its
  length (bone scale Y, ~2x when fired) without stretching the flare; the beam art itself is kept shorter than the legs because
  the rig's ground line is the lowest part. The game sample hides both in the setup pose and shows them in the side `punch`.

To map the same anatomical limb across views: her right = front `_L` = back `_R` = side `_near`; her left = front `_R` = back `_L` = side `_far`.

Each view folder: `parts/` (2x), `parts_hires/` (~2.1x more), `parts.json`, `assembled_preview.png` (+ `_checker`, `_hires`), `contact_sheet.png`, `pose_test.png`, `reference/`.

How it was made: one full-body image per view was generated as an edit of the She-Wolf references (same pose, framing and scale),
resized to 864x1152 and registered onto the She-Wolf silhouettes (`tools/register.py`: uniform scale 1.000-1.005 + shift, IoU
0.95-0.99), so the She-Wolf joints fit; the beam was generated on its own on black (`tools/fx_prep.py`). Then sliced in Python.
- Braid = dark, unsaturated blobs below the skull (side: behind the neck), cut into three overlapping links.
- Eyes / orb = saturated bright blue pixels, slightly grown and feathered, converted to grey.
- Areas hidden by the braid (back: the spine strip; side: the back of the neck) and by the near arm / chin were inpainted.
- Only background connected to the image border is removed, plus enclosed pockets around the hands and armpits, so the silver
  skin (close to the background grey) stays intact.

Tools: `tools/rigslice.py` (generic slicer/exporter/FK renderer), `tools/princess_common.py` (shared front/back geometry, braid,
glow parts), `tools/front_view.py`, `tools/side_view.py`, `tools/back_view.py`, `tools/register.py`, `tools/fx_prep.py`,
`tools/grid.py` / `tools/zoom.py` (measuring grids), `tools/posecheck.py`, `tools/turnaround.py` (turnaround + zip).
