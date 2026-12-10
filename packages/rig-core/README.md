# @sprite-rig/rig-core

Pure TypeScript runtime for Sprite Rig Studio characters.

* `@sprite-rig/rig-core/core` – format types, validation (`parseCharacter`, `validateCharacter`), 2D affine math,
  bone world transforms, animation sampling (linear / stepped / ease / bezier), atlas packer, parts.json importer.
  No PixiJS import: safe in Node, tools and tests.
* `@sprite-rig/rig-core` – everything above plus the PixiJS v8 renderer: `loadCharacter(url)` and `RigInstance`.

See `docs/FORMAT.md` at the repository root for the file format.
