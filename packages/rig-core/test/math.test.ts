import { describe, expect, it } from "vitest";
import { apply, fromTRS, invert, multiply, rotationOf, scaleOf } from "../src/math";
import { attachmentLocalMatrix, computeWorld, setupPose } from "../src/skeleton";
import { makeView } from "./fixtures";

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe("affine math", () => {
  it("rotation is clockwise on screen (y down)", () => {
    const m = fromTRS(0, 0, 90, 1, 1);
    const p = apply(m, 1, 0); // +x rotated 90deg clockwise -> +y (down)
    close(p.x, 0);
    close(p.y, 1);
  });

  it("multiply applies the right matrix first", () => {
    const parent = fromTRS(100, 0, 90, 2, 2);
    const child = fromTRS(10, 0, 0, 1, 1);
    const p = apply(multiply(parent, child), 0, 0);
    close(p.x, 100);
    close(p.y, 20);
  });

  it("invert gives the inverse", () => {
    const m = fromTRS(12, -7, 33, 1.5, 0.75);
    const r = multiply(m, invert(m));
    close(r.a, 1);
    close(r.b, 0);
    close(r.c, 0);
    close(r.d, 1);
    close(r.tx, 0);
    close(r.ty, 0);
  });

  it("decomposes rotation and scale", () => {
    const m = fromTRS(0, 0, -30, 2, 3);
    close(rotationOf(m), -30);
    close(scaleOf(m).x, 2);
    close(scaleOf(m).y, 3);
  });
});

describe("bone hierarchy", () => {
  it("computes world transforms through parents", () => {
    const view = makeView();
    const world = computeWorld(view, setupPose(view));
    // root at (100,200); arm at +10 x, rotated 90 => its +y axis points to -x
    close(world[1]!.tx, 110);
    close(world[1]!.ty, 200);
    close(rotationOf(world[1]!), 90);
    // hand is 50 px along arm's local +y => world (110-50, 200)
    close(world[2]!.tx, 60);
    close(world[2]!.ty, 200);
  });

  it("throws when a child comes before its parent", () => {
    const view = makeView();
    view.skeleton.bones.reverse();
    view.skeleton.bones[0]!.parent = "arm";
    expect(() => computeWorld(view, setupPose(view))).toThrow();
  });

  it("places the attachment pivot on the bone origin", () => {
    const view = makeView();
    const att = view.skins.default.arm!.arm!;
    const p = apply(attachmentLocalMatrix(att), att.pivotX, att.pivotY);
    close(p.x, 0);
    close(p.y, 0);
  });
});
