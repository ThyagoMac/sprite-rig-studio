import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rigFromPartsJson, type PartsJson } from "../src/partsJson";
import { attachmentLocalMatrix, computeWorld, setupPose } from "../src/skeleton";
import { apply, multiply, rotationOf } from "../src/math";
import { validateCharacter } from "../src/schema";

const sample = (view: string) =>
  JSON.parse(readFileSync(join(__dirname, "../../../samples-src/justice", view, "parts.json"), "utf8")) as PartsJson;

describe("parts.json import", () => {
  for (const viewName of ["front", "side", "back"]) {
    it(`reproduces the assembled pose of the ${viewName} view`, () => {
      const json = sample(viewName);
      const view = rigFromPartsJson(json, { pathPrefix: viewName });
      expect(validateCharacter({ formatVersion: 1, name: "t", fps: 30, atlas: "a", defaultView: "v", views: { v: view } }).ok).toBe(true);
      const world = computeWorld(view, setupPose(view));
      const root = world[0]!;
      for (const p of json.parts) {
        const bi = view.skeleton.bones.findIndex((b) => b.name === p.name);
        // relative positions between joints are preserved
        const w = world[bi]!;
        const rel = { x: w.tx - root.tx, y: w.ty - root.ty };
        const ref = json.parts.find((q) => q.parent === null)!;
        const rb = world[view.skeleton.bones.findIndex((b) => b.name === ref.name)]!;
        expect(w.tx - rb.tx).toBeCloseTo(p.assembled_position[0] - ref.assembled_position[0], 2);
        expect(w.ty - rb.ty).toBeCloseTo(p.assembled_position[1] - ref.assembled_position[1], 2);
        expect(rel.y).toBeLessThanOrEqual(0.01); // everything is above the ground origin
        // image is drawn with its setup rotation, pivot on the joint
        const att = view.skins.default[p.name]![p.name]!;
        const m = multiply(w, attachmentLocalMatrix(att));
        expect(rotationOf(m)).toBeCloseTo(p.setup_rotation_deg ?? 0, 2);
        const pv = apply(m, p.pivot[0], p.pivot[1]);
        expect(pv.x).toBeCloseTo(w.tx, 3);
        expect(pv.y).toBeCloseTo(w.ty, 3);
      }
      // draw order follows z
      const z = view.slots.map((s) => json.parts.find((p) => p.name === s.name)!.z);
      expect([...z].sort((a, b) => a - b)).toEqual(z);
    });
  }
});
