import { describe, expect, it } from "vitest";
import { animationKeyTimes, applyAnimation, eventsInRange, findKeyIndex } from "../src/animation";
import { applyCurve, cubicBezier } from "../src/curves";
import { resetPose, setupPose } from "../src/skeleton";
import { makeView } from "./fixtures";

describe("curves", () => {
  it("linear / stepped", () => {
    expect(applyCurve("linear", 0.3)).toBeCloseTo(0.3);
    expect(applyCurve(undefined, 0.3)).toBeCloseTo(0.3);
    expect(applyCurve("stepped", 0.99)).toBe(0);
    expect(applyCurve("stepped", 1)).toBe(1);
  });
  it("bezier endpoints and symmetry", () => {
    expect(cubicBezier(0, 0.42, 0, 0.58, 1)).toBe(0);
    expect(cubicBezier(1, 0.42, 0, 0.58, 1)).toBe(1);
    expect(cubicBezier(0.5, 0.42, 0, 0.58, 1)).toBeCloseTo(0.5, 5);
    expect(applyCurve("easeIn", 0.25)).toBeLessThan(0.25);
    expect(applyCurve("easeOut", 0.25)).toBeGreaterThan(0.25);
    // a linear bezier is the identity
    expect(cubicBezier(0.37, 1 / 3, 1 / 3, 2 / 3, 2 / 3)).toBeCloseTo(0.37, 4);
  });
});

describe("sampling", () => {
  it("findKeyIndex", () => {
    const keys = [{ time: 0 }, { time: 0.5 }, { time: 1 }];
    expect(findKeyIndex(keys, -1)).toBe(-1);
    expect(findKeyIndex(keys, 0)).toBe(0);
    expect(findKeyIndex(keys, 0.7)).toBe(1);
    expect(findKeyIndex(keys, 5)).toBe(2);
  });

  it("applies relative bone timelines with curves", () => {
    const view = makeView();
    const anim = view.animations.wave!;
    const pose = setupPose(view);
    applyAnimation(view, anim, 0.25, pose);
    expect(pose.bones[1]!.rotation).toBeCloseTo(90 + 20); // linear half way 0->40, added to setup 90
    expect(pose.bones[1]!.x).toBeCloseTo(10 + 2.5);
    expect(pose.bones[1]!.y).toBeCloseTo(-5);
    expect(pose.bones[2]!.scaleX).toBeCloseTo(1.25); // multiplied with setup scale
    expect(pose.bones[2]!.scaleY).toBeCloseTo(0.875);

    resetPose(view, pose);
    applyAnimation(view, anim, 0.9, pose); // stepped segment holds 40
    expect(pose.bones[1]!.rotation).toBeCloseTo(130);
    resetPose(view, pose);
    applyAnimation(view, anim, 1.0, pose);
    expect(pose.bones[1]!.rotation).toBeCloseTo(90);
  });

  it("holds the first/last key outside the key range", () => {
    const view = makeView();
    const anim = view.animations.wave!;
    anim.bones!.arm!.rotate = [{ time: 0.4, value: 10 }];
    const pose = setupPose(view);
    applyAnimation(view, anim, 0.1, pose);
    expect(pose.bones[1]!.rotation).toBeCloseTo(100);
  });

  it("applies slot attachment, color and draw order", () => {
    const view = makeView();
    const anim = view.animations.wave!;
    const pose = setupPose(view);
    applyAnimation(view, anim, 0.1, pose);
    expect(pose.slots[1]!.attachment).toBe("hand"); // before first key = setup
    expect(pose.drawOrder).toEqual([0, 1]);
    resetPose(view, pose);
    applyAnimation(view, anim, 0.5, pose);
    expect(pose.slots[1]!.attachment).toBeNull();
    expect(pose.slots[1]!.color.g).toBeCloseTo(0.5);
    expect(pose.slots[1]!.color.a).toBeCloseTo(0.5);
    expect(pose.drawOrder).toEqual([1, 0]);
  });

  it("mixes with alpha", () => {
    const view = makeView();
    const pose = setupPose(view);
    applyAnimation(view, view.animations.wave!, 0.5, pose, 0.5);
    expect(pose.bones[1]!.rotation).toBeCloseTo(90 + 20);
  });

  it("collects events in a time range, including loop wrap", () => {
    const anim = makeView().animations.wave!;
    expect(eventsInRange(anim, 0, 0.5).map((e) => e.name)).toEqual(["hit"]);
    expect(eventsInRange(anim, 0.8, 0.35).map((e) => e.name)).toEqual(["hit", "end"]);
    expect(animationKeyTimes(anim)).toEqual([0, 0.25, 0.3, 0.5, 0.75, 0.9, 1]);
  });
});
