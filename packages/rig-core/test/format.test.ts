import { describe, expect, it } from "vitest";
import { packAtlas, makeAtlasData, usedRegionNames } from "../src/atlas";
import { parseExport, serializeExport } from "../src/exchange";
import { parseCharacter, validateCharacter } from "../src/schema";
import { makeCharacter } from "./fixtures";

describe("format validation", () => {
  it("accepts a valid character", () => {
    const r = validateCharacter(makeCharacter());
    expect(r.ok).toBe(true);
  });

  it("rejects wrong version and bad types", () => {
    const c = makeCharacter() as unknown as Record<string, unknown>;
    expect(validateCharacter({ ...c, formatVersion: 2 }).ok).toBe(false);
    const bad = makeCharacter();
    (bad.views.front!.skeleton.bones[0] as unknown as Record<string, unknown>).x = "10";
    const r = validateCharacter(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join()).toContain("bones[0].x");
  });

  it("rejects semantic errors", () => {
    const c = makeCharacter();
    c.views.front!.slots[0]!.bone = "nope";
    c.views.front!.skeleton.bones[2]!.parent = "ghost";
    c.views.front!.animations.wave!.bones!.arm!.rotate!.reverse();
    c.defaultView = "side";
    const r = validateCharacter(c);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      const all = r.errors.join("\n");
      expect(all).toContain('unknown bone "nope"');
      expect(all).toContain('unknown parent bone "ghost"');
      expect(all).toContain("keys must be sorted");
      expect(all).toContain("view \"side\" does not exist");
    }
    expect(() => parseCharacter(c)).toThrow(/Invalid rig file/);
  });
});

describe("atlas packing", () => {
  it("packs without overlaps and inside bounds", () => {
    const items = Array.from({ length: 30 }, (_, i) => ({ name: `p${i}`, w: 10 + ((i * 37) % 90), h: 8 + ((i * 53) % 120) }));
    const pack = packAtlas(items, { padding: 2 });
    const rects = Object.values(pack.regions);
    expect(rects.length).toBe(30);
    for (const r of rects) {
      expect(r.x + r.w).toBeLessThanOrEqual(pack.width);
      expect(r.y + r.h).toBeLessThanOrEqual(pack.height);
    }
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]!;
        const b = rects[j]!;
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
  });
});

describe("export -> import round trip", () => {
  it("preserves the character and the atlas", () => {
    const character = makeCharacter();
    const names = usedRegionNames(character);
    expect(names).toEqual(["front/arm", "front/hand"]);
    const atlas = makeAtlasData(packAtlas([{ name: "front/arm", w: 20, h: 60 }, { name: "front/hand", w: 12, h: 14 }]));
    const files = serializeExport(character, atlas);
    const back = parseExport(files["character.rig.json"]!, files["atlas.json"]!);
    expect(back.character).toEqual(character);
    expect(back.atlas).toEqual(atlas);
    // second round trip is stable
    const again = serializeExport(back.character, back.atlas);
    expect(again).toEqual(files);
  });

  it("fails when the atlas misses a region", () => {
    const character = makeCharacter();
    const atlas = makeAtlasData(packAtlas([{ name: "front/arm", w: 20, h: 60 }]));
    const files = serializeExport(character, atlas);
    expect(() => parseExport(files["character.rig.json"]!, files["atlas.json"]!)).toThrow(/front\/hand/);
  });
});
