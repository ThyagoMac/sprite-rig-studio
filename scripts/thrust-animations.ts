/**
 * Base animations of the Thrust Girl sample (same set as Justice), with two extra secondary-motion bones:
 *   hair  (child of head, pivot at the crown)   - lags behind the body: offset/rotation 1-4 frames after the action
 *   sash  (child of pelvis, pivot at the belt knot) - swings after hip moves
 *
 * She is the team's rookie, so her idles are a little bouncier than Justice's (two small bounces per cycle).
 * Values are offsets from the setup pose (degrees, + = clockwise; translate in rig units, +y down).
 * Side view faces right: a limb swinging forward is negative; a hanging part (hair/sash) rotated + swings its tip BACK.
 * Events are never at exactly 0 s (one-shots would not fire them, see docs/ANIMATION_GUIDE.md).
 */
import type { CurveData, RigViewData } from "../packages/rig-core/src/core";
import { AnimBuilder, E, FPS } from "./sample-anim";

const EO: CurveData = "easeOut";
const EI: CurveData = "easeIn";
type Keys = [number, number, CurveData?][];

// ---------- FRONT / BACK ----------
function idleFrontBack(view: RigViewData) {
  // 1.6 s loop: two small bounces on the toes, breathing, arms and head on the beat, hair/sash 3-4 frames late.
  const bounce = (a: number, lag = 0): [number, number, number, CurveData?][] => [
    [0, 0, 0, E], [12 + lag, 0, a, E], [24 + lag, 0, 0, E], [36 + lag, 0, a, E], [48, 0, 0],
  ];
  return new AnimBuilder(view, 1.6)
    .move("pelvis", bounce(-2.5))
    .scale("torso", [[0, 1, 1, E], [24, 1.012, 1.025, E], [48, 1, 1]])
    .rot("torso", [[0, 0, E], [24, 1, E], [48, 0]])
    .rot("upper_arm_L", [[0, 0, E], [12, 4, E], [24, 1, E], [36, 4, E], [48, 0]])
    .rot("upper_arm_R", [[0, 0, E], [12, -4, E], [24, -1, E], [36, -4, E], [48, 0]])
    .rot("forearm_L", [[0, 0, E], [14, -6, E], [26, -2, E], [38, -6, E], [48, 0]])
    .rot("forearm_R", [[0, 0, E], [14, 6, E], [26, 2, E], [38, 6, E], [48, 0]])
    .rot("head", [[0, 0, E], [12, -2, E], [24, 1.5, E], [36, -2, E], [48, 0]])
    .move("hair", bounce(1.6, 3))
    .rot("hair", [[0, 0, E], [16, 1.2, E], [40, -1.2, E], [48, 0]])
    .move("sash", bounce(1.5, 3))
    .rot("sash", [[0, 0, E], [16, 2.5, E], [28, 0, E], [40, 2.5, E], [48, 0]])
    .done();
}

function jumpFront(view: RigViewData) {
  // 0.9 s: crouch -> takeoff -> air (arms up) -> land -> recover. Hair/sash drop on takeoff, float on the way down.
  return new AnimBuilder(view, 0.9)
    .move("pelvis", [[0, 0, 0, EO], [6, 0, 22, EO], [9, 0, -20, EO], [15, 0, -125, EI], [21, 0, 0, EO], [23, 0, 16, E], [27, 0, 0]])
    .rot("thigh_L", [[0, 0], [6, 12], [9, -2], [15, 10], [21, 0], [23, 10, E], [27, 0]])
    .rot("thigh_R", [[0, 0], [6, -12], [9, 2], [15, -10], [21, 0], [23, -10, E], [27, 0]])
    .rot("shin_L", [[0, 0], [6, -22], [9, 0], [15, -18], [21, 0], [23, -18, E], [27, 0]])
    .rot("shin_R", [[0, 0], [6, 22], [9, 0], [15, 18], [21, 0], [23, 18, E], [27, 0]])
    .rot("foot_L", [[0, 0], [6, 10], [9, 0], [15, 8], [21, 0], [23, 8, E], [27, 0]])
    .rot("foot_R", [[0, 0], [6, -10], [9, 0], [15, -8], [21, 0], [23, -8, E], [27, 0]])
    .rot("upper_arm_L", [[0, 0], [6, -15], [9, 60, EO], [15, 150, EI], [21, 40], [23, 10, E], [27, 0]])
    .rot("upper_arm_R", [[0, 0], [6, 15], [9, -60, EO], [15, -150, EI], [21, -40], [23, -10, E], [27, 0]])
    .rot("forearm_L", [[0, 0], [9, -10], [15, -15], [21, -5], [27, 0]])
    .rot("forearm_R", [[0, 0], [9, 10], [15, 15], [21, 5], [27, 0]])
    .rot("head", [[0, 0], [6, 2], [15, -5], [21, 0], [27, 0]])
    .move("hair", [[0, 0, 0], [6, 0, 1.5], [10, 0, 4, EO], [16, 0, -5, EI], [22, 0, -3, EO], [24, 0, 4, E], [27, 0, 0]])
    .rot("sash", [[0, 0], [10, 4], [16, -6], [22, 3], [24, -2, E], [27, 0]])
    .move("sash", [[0, 0, 0], [10, 0, 4, EO], [16, 0, -5, EI], [22, 0, -3, EO], [24, 0, 4, E], [27, 0, 0]])
    .event(9, "takeoff")
    .event(21, "land")
    .done();
}

function hurtFront(view: RigViewData) {
  // 0.5 s: knocked back, red flash on every slot, hair/sash whip and settle. Event one frame in (not at 0 s).
  const b = new AnimBuilder(view, 0.5)
    .move("pelvis", [[0, 0, 0, EO], [3, -14, 4, E], [15, 0, 0]])
    .rot("torso", [[0, 0, EO], [3, -7, E], [15, 0]])
    .rot("head", [[0, 0, EO], [3, -12, E], [9, 3, E], [15, 0]])
    .rot("upper_arm_L", [[0, 0, EO], [3, 35, E], [15, 0]])
    .rot("upper_arm_R", [[0, 0, EO], [3, -30, E], [15, 0]])
    .rot("forearm_L", [[0, 0, EO], [3, -20, E], [15, 0]])
    .rot("forearm_R", [[0, 0, EO], [3, 20, E], [15, 0]])
    .rot("hair", [[0, 0, EO], [4, -6, E], [8, 4, E], [12, -1.5, E], [15, 0]])
    .move("hair", [[0, 0, 0, EO], [4, 2, -2, E], [9, -1, 1, E], [15, 0, 0]])
    .rot("sash", [[0, 0, EO], [4, 9, E], [9, -5, E], [13, 2, E], [15, 0]])
    .event(1, "hurt");
  for (const s of view.slots) b.color(s.name, [[0, "ffffffff"], [2, "ff7070ff"], [6, "ff9090ff"], [10, "ffffffff"]]);
  return b.done();
}

// ---------- SIDE (facing right) ----------
function idleSide(view: RigViewData) {
  // 1.6 s fighting-ready bounce: slight forward lean, elbows bent, two bounces; hair trails a little behind.
  const bounce = (a: number, lag = 0): [number, number, number, CurveData?][] => [
    [0, 0, 0, E], [12 + lag, 0, a, E], [24 + lag, 0, 0, E], [36 + lag, 0, a, E], [48, 0, 0],
  ];
  const beat = (base: number, peak: number, lag = 0): Keys => [
    [0, base, E], [12 + lag, peak, E], [24 + lag, base, E], [36 + lag, peak, E], [48, base],
  ];
  return new AnimBuilder(view, 1.6)
    .move("pelvis", bounce(-2.5))
    .scale("torso", [[0, 1, 1, E], [24, 1.015, 1.025, E], [48, 1, 1]])
    .rot("torso", beat(2, 3))
    .rot("head", beat(-1.5, -2.5, 1))
    .rot("upper_arm_near", beat(0, -3, 1))
    .rot("upper_arm_far", beat(0, 3, 1))
    .rot("forearm_near", beat(0, -5, 2))
    .rot("forearm_far", beat(0, -5, 2))
    .rot("hair", beat(0, 2.5, 3))
    .move("hair", bounce(1.5, 3))
    .rot("sash", beat(0, 3, 4))
    .done();
}

function walkSide(view: RigViewData) {
  // 0.8 s loop (24 frames), keys every 2 frames from a procedural gait (same gait as Justice, a bit more bob).
  const T = 24;
  const step = 2;
  const frames = Array.from({ length: T / step + 1 }, (_, i) => i * step);
  const ph = (fr: number) => (fr / T) * Math.PI * 2;
  const leg = (phase: number) => {
    const thigh = -22 * Math.cos(phase); // negative = forward (facing right)
    const knee = 5 + 48 * Math.max(0, -Math.sin(phase - 0.35)); // bend backward while swinging
    const foot = -(thigh + knee) + (Math.sin(phase) > 0.7 ? -8 : 0);
    return { thigh, knee, foot };
  };
  const b = new AnimBuilder(view, T / FPS);
  const near = frames.map((fr) => leg(ph(fr)));
  const far = frames.map((fr) => leg(ph(fr) + Math.PI));
  b.rotLocal("thigh_near", frames.map((fr, i) => [fr, near[i]!.thigh]));
  b.rotLocal("shin_near", frames.map((fr, i) => [fr, near[i]!.knee]));
  b.rotLocal("foot_near", frames.map((fr, i) => [fr, near[i]!.foot]));
  b.rotLocal("thigh_far", frames.map((fr, i) => [fr, far[i]!.thigh]));
  b.rotLocal("shin_far", frames.map((fr, i) => [fr, far[i]!.knee]));
  b.rotLocal("foot_far", frames.map((fr, i) => [fr, far[i]!.foot]));
  b.rotLocal("upper_arm_near", frames.map((fr) => [fr, 16 * Math.cos(ph(fr))]));
  b.rotLocal("forearm_near", frames.map((fr) => [fr, -8 - 14 * Math.max(0, -Math.cos(ph(fr)))]));
  b.rotLocal("upper_arm_far", frames.map((fr) => [fr, -16 * Math.cos(ph(fr))]));
  b.rotLocal("forearm_far", frames.map((fr) => [fr, -8 - 14 * Math.max(0, Math.cos(ph(fr)))]));
  b.move("pelvis", frames.map((fr) => [fr, 0, -7 * Math.abs(Math.sin(ph(fr)))]));
  b.rot("torso", frames.map((fr) => [fr, 3 + 1 * Math.abs(Math.sin(ph(fr)))]));
  b.rot("head", frames.map((fr) => [fr, -2]));
  // Hair trails behind (+) and bobs twice per cycle, ~3 frames after the body; the sash follows the far thigh late.
  b.rot("hair", frames.map((fr) => [fr, 3 + 2.5 * Math.sin(2 * ph(fr) - 1.0)]));
  b.move("hair", frames.map((fr) => [fr, 0, 1.5 * Math.abs(Math.sin(ph(fr) - 0.6))]));
  b.rot("sash", frames.map((fr) => [fr, 10 * Math.cos(ph(fr) - 0.6)]));
  b.event(1, "footstep").event(13, "footstep");
  return b.done();
}

function punchSide(view: RigViewData) {
  // 0.6 s (18 frames): guard -> wind-up -> jab (event "hit") -> hold -> back to guard. Hair whips back after the jab.
  const g = { ua: -25, fa: -105 };
  return new AnimBuilder(view, 0.6)
    .rotLocal("upper_arm_near", [[0, g.ua, E], [4, 15, EI], [7, -88, EO], [10, -86, E], [18, g.ua]])
    .rotLocal("forearm_near", [[0, g.fa, E], [4, -120, EI], [7, -2, EO], [10, -4, E], [18, g.fa]])
    .rotLocal("hand_near", [[0, 0], [7, 0], [18, 0]])
    .rotLocal("upper_arm_far", [[0, -35, E], [4, -30, E], [7, -45, E], [18, -35]])
    .rotLocal("forearm_far", [[0, -100, E], [7, -110, E], [18, -100]])
    .rot("torso", [[0, 2, E], [4, -5, EI], [7, 9, EO], [10, 8, E], [18, 2]])
    .rot("head", [[0, -2, E], [4, 3, EI], [7, -6, E], [18, -2]])
    .move("pelvis", [[0, 0, 0, E], [4, -6, 2, EI], [7, 10, 2, EO], [10, 9, 2, E], [18, 0, 0]])
    .rot("hair", [[0, 0, E], [4, -3, E], [7, 1, EO], [10, 7, E], [14, -2, E], [18, 0]])
    .rot("sash", [[0, 0, E], [4, 3, E], [7, -5, EO], [11, 4, E], [18, 0]])
    .event(7, "hit")
    .done();
}

/** Justice's side setup rotations: the jump below was authored as absolute angles on her rig, applied here as offsets. */
const JUSTICE_SIDE_SETUP: Record<string, number> = {
  thigh_near: -16.7, shin_near: 1.1, foot_near: 15.6, thigh_far: 21.9, shin_far: -2.7, foot_far: -19.2, upper_arm_near: 12.9, upper_arm_far: -23.6,
};
function jumpSide(view: RigViewData) {
  const b = new AnimBuilder(view, 0.9);
  const abs = (bone: string, keys: Keys) => b.rot(bone, keys.map(([fr, v, c]) => [fr, v - JUSTICE_SIDE_SETUP[bone]!, c] as [number, number, CurveData?]));
  b.move("pelvis", [[0, 0, 0, EO], [6, 0, 24, EO], [9, 4, -20, EO], [15, 8, -125, EI], [21, 0, 0, EO], [23, 0, 18, E], [27, 0, 0]]);
  abs("thigh_near", [[0, -16.7], [6, -55], [9, -10], [15, -70], [21, -20], [23, -50, E], [27, -16.7]]);
  abs("shin_near", [[0, 1.1], [6, 75], [9, 5], [15, 95], [21, 10], [23, 70, E], [27, 1.1]]);
  abs("foot_near", [[0, 15.6], [6, -20], [9, 10], [15, -10], [21, 10], [23, -20, E], [27, 15.6]]);
  abs("thigh_far", [[0, 21.9], [6, -25], [9, 20], [15, -45], [21, 10], [23, -30, E], [27, 21.9]]);
  abs("shin_far", [[0, -2.7], [6, 70], [9, 5], [15, 90], [21, 10], [23, 65, E], [27, -2.7]]);
  abs("foot_far", [[0, -19.2], [6, -45], [9, -20], [15, -40], [21, -20], [23, -35, E], [27, -19.2]]);
  abs("upper_arm_near", [[0, 12.9], [6, 40], [9, -120, EO], [15, -160, EI], [21, -40], [23, 20, E], [27, 12.9]]);
  abs("upper_arm_far", [[0, -23.6], [6, 35], [9, -110, EO], [15, -150, EI], [21, -50], [23, 10, E], [27, -23.6]]);
  b.rot("torso", [[0, 0], [6, 14], [9, -2], [15, 4], [21, 8], [23, 14, E], [27, 0]]);
  b.rot("head", [[0, 0], [6, -10], [9, 0], [15, -2], [21, -4], [23, -10, E], [27, 0]]);
  b.move("hair", [[0, 0, 0], [6, 0, 2], [10, 0, 4, EO], [16, 0, -6, EI], [22, 0, -3, EO], [24, 0, 4, E], [27, 0, 0]]);
  b.rot("hair", [[0, 0], [6, 2], [10, 5], [16, -3], [22, -2], [24, 4, E], [27, 0]]);
  b.rot("sash", [[0, 0], [10, 6], [16, -8], [22, 4], [24, -3, E], [27, 0]]);
  b.event(9, "takeoff").event(21, "land");
  return b.done();
}

export function thrustAnimations(views: Record<string, RigViewData>) {
  views.front!.animations = { idle: idleFrontBack(views.front!), jump: jumpFront(views.front!), hurt: hurtFront(views.front!) };
  views.side!.animations = { idle: idleSide(views.side!), walk: walkSide(views.side!), punch: punchSide(views.side!), jump: jumpSide(views.side!) };
  views.back!.animations = { idle: idleFrontBack(views.back!) };
}
