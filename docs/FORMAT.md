# Sprite Rig format — `formatVersion: 1`

An exported character is a folder (or zip) with three files:

| file | content |
|---|---|
| `character.rig.json` | skeleton(s), slots, skins, animations (`CharacterData`) |
| `atlas.json` | texture atlas regions (`AtlasData`) |
| `atlas.png` | packed images |

The TypeScript types live in `packages/rig-core/src/types.ts` and the validator (zod + semantic checks)
in `packages/rig-core/src/schema.ts` (`validateCharacter`, `parseCharacter`, `validateAtlas`).

## Conventions

* Units: pixels. Origin top-left, **+x right, +y down** (same as the screen / PixiJS).
* Rotations in **degrees**, **positive = clockwise** on screen.
* A bone's visual axis points along its **local +Y** (down) when its rotation is 0; `length` is measured along it.
* Skeleton origin `(0,0)` is the character's **ground point** (between the feet). Place the container there in the game.
* Animation values are **relative to the setup pose**: rotate/translate are **added**, scale is **multiplied**.
* Times are in **seconds** (the editor snaps keys to frames of `fps`, but the runtime is time based).
* Colors are `"rrggbbaa"` hex strings (`"ffffffff"` = untinted, opaque).

## `character.rig.json`

```jsonc
{
  "formatVersion": 1,
  "name": "Justice",
  "fps": 30,                       // editor frame rate (informative for the runtime)
  "atlas": "atlas.json",           // relative to this file
  "defaultView": "side",
  "views": {
    "front": RigView,
    "side":  RigView,
    "back":  RigView
  }
}
```

### Views (front / side / back)

A character has **one complete rig per view** (`views.<name>`). Each view has its own skeleton, slots,
skins and animations, because the bone layout of a profile is genuinely different from a front view
(e.g. `upper_arm_near/far` instead of `upper_arm_L/R`, different joint positions and draw order).
Animations therefore belong to a view: `views.side.animations.walk`. At runtime switch with
`rig.setView("front")`; if the new view has an animation with the same name it keeps playing.

Skins (below) are for **costume/variation swaps inside one view** (same skeleton, different images).

### RigView

```jsonc
{
  "skeleton": {
    "bones": [   // parents MUST come before children
      { "name": "root",   "parent": null,   "x": 0, "y": 0, "rotation": 0, "scaleX": 1, "scaleY": 1, "length": 0 },
      { "name": "pelvis", "parent": "root", "x": 0, "y": -258.6, "rotation": 0, "scaleX": 1, "scaleY": 1, "length": 28.6 }
    ]
  },
  "slots": [     // array order = draw order (index 0 drawn first = furthest back)
    { "name": "torso", "bone": "torso", "attachment": "torso", "color": "ffffffff" }
  ],
  "skins": {
    "default": {                 // required
      "torso": {                 // slot name
        "torso": {               // attachment name (what slot.attachment refers to)
          "type": "region",
          "path": "side/torso",  // region name in atlas.json
          "x": 0, "y": 0,        // where the pivot sits, in bone space
          "rotation": 0, "scaleX": 1, "scaleY": 1,
          "width": 81, "height": 154,     // drawn size (texture is stretched to it)
          "pivotX": 37.7, "pivotY": 139.2 // pivot inside the image, image pixels
        }
      }
    },
    "armored": { "torso": { "torso": { "...": "same shape, overrides default" } } }
  },
  "animations": { "walk": Animation }
}
```

Bone world transform: `world = parentWorld * T(x,y) * R(rotation) * S(scaleX,scaleY)`.
Attachment world transform: `boneWorld * T(x,y) * R(rotation) * S(scaleX,scaleY) * T(-pivotX,-pivotY)`,
mapping image pixels `(0..width, 0..height)`.
Lookup of an attachment: active skin first, then `default`.

### Animation

```jsonc
{
  "duration": 0.8,
  "bones": {
    "thigh_near": {
      "rotate":    [ { "time": 0, "value": -5.3 }, { "time": 0.0667, "value": -2.1, "curve": "easeInOut" } ],
      "translate": [ { "time": 0, "x": 0, "y": 0 } ],
      "scale":     [ { "time": 0, "x": 1, "y": 1 } ]
    }
  },
  "slots": {
    "head": {
      "attachment": [ { "time": 0.25, "name": "head_blink" }, { "time": 0.3, "name": "head" } ],
      "color":      [ { "time": 0, "color": "ffffffff" }, { "time": 0.1, "color": "ff7070ff" } ]
    }
  },
  "drawOrder": [ { "time": 0.2, "order": ["...all slot names back to front..."] } ],
  "events":    [ { "time": 0.2333, "name": "hit", "int": 10, "float": 1.5, "string": "optional" } ]
}
```

* Keys of a timeline must be sorted by `time`.
* `curve` belongs to the key where a segment **starts**: `"linear"` (default, may be omitted), `"stepped"`,
  `"easeIn"`, `"easeOut"`, `"easeInOut"`, or a CSS-like cubic bezier `[x1, y1, x2, y2]`.
* Before the first key / after the last key a timeline holds the first/last value.
* `attachment` keys and `drawOrder` keys are always stepped. `null` hides the slot.
* Events fire when playback crosses their time (`RigInstance.onEvent`).

## `atlas.json`

```json
{
  "formatVersion": 1,
  "image": "atlas.png",
  "width": 1024,
  "height": 512,
  "regions": { "side/torso": { "x": 2, "y": 2, "w": 81, "h": 154 } }
}
```

Regions are not rotated/trimmed (simple shelf packer with 2 px padding, power-of-two size).

## Editor project file (`*.srproj.json`)

Not used by the game. Same `character` object plus every source image embedded as a data URL:

```json
{ "kind": "sprite-rig-studio-project", "formatVersion": 1, "character": { }, "images": { "side/torso": "data:image/png;base64,..." } }
```

## Versioning

`formatVersion` is bumped on breaking changes. Loaders reject unknown versions (`RigFormatError`).
New optional fields may be added without a bump.
