/**
 * Base animations of the She-Wolf sample (same set as Justice / Thrust Girl). She is a feral fighter: low, wide,
 * shoulders-forward stances, claws always ready. Extra bones:
 *   ear_*    (children of head)  - flick/twitch on the beat; clips without ear keys get procedural follow-through
 *                                   from examples/scripts/secondary-motion.ts
 *   claws_*  (children of hands) - short fingertip claws; the slot attachment is hidden to retract them and the bone
 *                                   is scaled for a "pop" when they extend
 * Values are offsets from the setup pose (degrees, + = clockwise; translate in rig units, +y down) unless written with
 * rotLocal (absolute local angle). Side view faces right: a limb swinging forward is negative, leaning forward is +.
 * Events are never at exactly 0 s (one-shots would not fire them, see docs/ANIMATION_GUIDE.md).
 */
import type { CurveData, RigViewData } from "../packages/rig-core/src/core";
import { AnimBuilder, E, FPS } from "./sample-anim";

const EO: CurveData = "easeOut";
const EI: CurveData = "easeIn";
type Keys = [number, number, CurveData?][];
const loop = (T: number, v0: number, ...mid: [number, number][]): Keys => [[0, v0, E], ...mid.map(([fr, v]) => [fr, v, E] as [number, number, CurveData]), [T, v0]];

// ---------- FRONT / BACK ----------
function idleFrontBack(view: RigViewData) {
  // 1.4 s feral crouch: wide low stance, forearms up with the claws out, heavy breathing (two pumps), ears twitch off-beat.
  const T = 42;
  return new AnimBuilder(view, T / FPS)
    .move("pelvis", [[0, 0, 18, E], [10, 0, 22, E], [21, 0, 17, E], [31, 0, 23, E], [T, 0, 18]])
    .scale("torso", [[0, 1.02, 0.98, E], [10, 1.035, 1.0, E], [21, 1.02, 0.98, E], [31, 1.035, 1.0, E], [T, 1.02, 0.98]])
    .rot("thigh_L", loop(T, 24, [10, 26], [31, 26.5]))
    .rot("thigh_R", loop(T, -24, [10, -26], [31, -26.5]))
    .rot("shin_L", loop(T, -44, [10, -48], [31, -49]))
    .rot("shin_R", loop(T, 44, [10, 48], [31, 49]))
    .rot("foot_L", loop(T, 20, [10, 22], [31, 22.5]))
    .rot("foot_R", loop(T, -20, [10, -22], [31, -22.5]))
    .rot("upper_arm_L", loop(T, 30, [12, 34], [24, 29], [33, 35]))
    .rot("upper_arm_R", loop(T, -30, [12, -34], [24, -29], [33, -35]))
    .rot("forearm_L", loop(T, 92, [13, 84], [25, 94], [34, 82]))
    .rot("forearm_R", loop(T, -92, [13, -84], [25, -94], [34, -82]))
    .rot("hand_L", loop(T, 30, [14, 20], [35, 18]))
    .rot("hand_R", loop(T, -30, [14, -20], [35, -18]))
    .rot("head", loop(T, 0, [11, -2], [22, 1.5], [32, -2]))
    .move("head", [[0, 0, 3, E], [21, 0, 4, E], [T, 0, 3]])
    .rot("ear_L", [[0, 0], [16, 0, EO], [18, -9, E], [22, 0], [36, 0, EO], [37, -5, E], [40, 0], [T, 0]])
    .rot("ear_R", [[0, 0], [6, 0, EO], [8, 9, E], [12, 0], [26, 0, EO], [28, 6, E], [32, 0], [T, 0]])
    .done();
}

function jumpFront(view: RigViewData) {
  // 0.9 s pounce straight up: deep crouch -> launch with claws raised -> land in her crouch -> recover.
  return new AnimBuilder(view, 0.9)
    .move("pelvis", [[0, 0, 0, EO], [6, 0, 30, EO], [9, 0, -24, EO], [15, 0, -135, EI], [21, 0, 0, EO], [23, 0, 24, E], [27, 0, 0]])
    .rot("thigh_L", [[0, 0], [6, 30], [9, -2], [15, 14], [21, 0], [23, 26, E], [27, 0]])
    .rot("thigh_R", [[0, 0], [6, -30], [9, 2], [15, -14], [21, 0], [23, -26, E], [27, 0]])
    .rot("shin_L", [[0, 0], [6, -56], [9, 0], [15, -26], [21, 0], [23, -48, E], [27, 0]])
    .rot("shin_R", [[0, 0], [6, 56], [9, 0], [15, 26], [21, 0], [23, 48, E], [27, 0]])
    .rot("foot_L", [[0, 0], [6, 26], [9, 0], [15, 10], [21, 0], [23, 22, E], [27, 0]])
    .rot("foot_R", [[0, 0], [6, -26], [9, 0], [15, -10], [21, 0], [23, -22, E], [27, 0]])
    .rot("upper_arm_L", [[0, 0], [6, 20], [9, 70, EO], [15, 140, EI], [21, 45], [23, 25, E], [27, 0]])
    .rot("upper_arm_R", [[0, 0], [6, -20], [9, -70, EO], [15, -140, EI], [21, -45], [23, -25, E], [27, 0]])
    .rot("forearm_L", [[0, 0], [6, -30], [9, -25], [15, -40], [21, -50], [23, -40, E], [27, 0]])
    .rot("forearm_R", [[0, 0], [6, 30], [9, 25], [15, 40], [21, 50], [23, 40, E], [27, 0]])
    .rot("head", [[0, 0], [6, 3], [15, -5], [21, 0], [27, 0]])
    .rot("ear_L", [[0, 0], [6, 4], [10, -10, EO], [16, 6, EI], [22, -4], [25, 2, E], [27, 0]])
    .rot("ear_R", [[0, 0], [6, -4], [10, 10, EO], [16, -6, EI], [22, 4], [25, -2, E], [27, 0]])
    .scale("claws_L", [[0, 1, 1], [8, 1, 1, EO], [10, 1.25, 1.35, E], [14, 1, 1], [27, 1, 1]])
    .scale("claws_R", [[0, 1, 1], [8, 1, 1, EO], [10, 1.25, 1.35, E], [14, 1, 1], [27, 1, 1]])
    .event(9, "takeoff")
    .event(21, "land")
    .done();
}

function hurtFront(view: RigViewData) {
  // 0.5 s: knocked back, red flash, ears pinned back, claws retract for a moment. Event one frame in (not at 0 s).
  const b = new AnimBuilder(view, 0.5)
    .move("pelvis", [[0, 0, 0, EO], [3, -14, 6, E], [15, 0, 0]])
    .rot("torso", [[0, 0, EO], [3, -8, E], [15, 0]])
    .rot("head", [[0, 0, EO], [3, -14, E], [9, 3, E], [15, 0]])
    .rot("upper_arm_L", [[0, 0, EO], [3, 40, E], [15, 0]])
    .rot("upper_arm_R", [[0, 0, EO], [3, -32, E], [15, 0]])
    .rot("forearm_L", [[0, 0, EO], [3, -30, E], [15, 0]])
    .rot("forearm_R", [[0, 0, EO], [3, 25, E], [15, 0]])
    .rot("ear_L", [[0, 0, EO], [3, -16, E], [10, -10, E], [15, 0]])
    .rot("ear_R", [[0, 0, EO], [3, 16, E], [10, 10, E], [15, 0]])
    .attach("claws_L", [[0, "claws_L"], [2, null], [11, "claws_L"]])
    .attach("claws_R", [[0, "claws_R"], [2, null], [11, "claws_R"]])
    .event(1, "hurt");
  for (const s of view.slots) b.color(s.name, [[0, "ffffffff"], [2, "ff7070ff"], [6, "ff9090ff"], [10, "ffffffff"]]);
  return b.done();
}

// ---------- SIDE (facing right) ----------
// Feral side stance (absolute local angles): low and wide, torso pitched forward, claws up in front.
const STANCE = {
  thigh_near: -45, shin_near: 55, foot_near: -8, thigh_far: 20, shin_far: 32, foot_far: -30,
  upper_arm_near: -38, forearm_near: -82, hand_near: -12, upper_arm_far: -62, forearm_far: -66, hand_far: -10,
};
function idleSide(view: RigViewData) {
  // 1.4 s: crouched stance, heavy breathing, claws flex, a quick ear twitch.
  const T = 42;
  const b = new AnimBuilder(view, T / FPS);
  const s = STANCE;
  b.move("pelvis", [[0, -8, 26, E], [10, -8, 30, E], [21, -8, 25, E], [31, -8, 31, E], [T, -8, 26]]);
  b.rot("torso", loop(T, 22, [10, 25], [21, 22], [31, 25.5]));
  b.scale("torso", [[0, 1, 1, E], [10, 1.012, 1.02, E], [21, 1, 1, E], [31, 1.012, 1.02, E], [T, 1, 1]]);
  b.rot("head", loop(T, -21, [11, -24], [22, -20], [32, -24]));
  b.rotLocal("thigh_near", loop(T, s.thigh_near, [10, s.thigh_near - 2], [31, s.thigh_near - 2]));
  b.rotLocal("shin_near", loop(T, s.shin_near, [10, s.shin_near + 3], [31, s.shin_near + 3]));
  b.rotLocal("foot_near", loop(T, s.foot_near, [10, s.foot_near - 1], [31, s.foot_near - 1]));
  b.rotLocal("thigh_far", loop(T, s.thigh_far, [10, s.thigh_far - 2], [31, s.thigh_far - 2]));
  b.rotLocal("shin_far", loop(T, s.shin_far, [10, s.shin_far + 4], [31, s.shin_far + 4]));
  b.rotLocal("foot_far", loop(T, s.foot_far, [10, s.foot_far - 2], [31, s.foot_far - 2]));
  b.rotLocal("upper_arm_near", loop(T, s.upper_arm_near, [12, s.upper_arm_near - 5], [24, s.upper_arm_near + 1], [33, s.upper_arm_near - 6]));
  b.rotLocal("forearm_near", loop(T, s.forearm_near, [13, s.forearm_near + 6], [25, s.forearm_near - 2], [34, s.forearm_near + 7]));
  b.rotLocal("hand_near", loop(T, s.hand_near, [14, s.hand_near - 10], [35, s.hand_near - 12]));
  b.rotLocal("upper_arm_far", loop(T, s.upper_arm_far, [12, s.upper_arm_far - 4], [33, s.upper_arm_far - 5]));
  b.rotLocal("forearm_far", loop(T, s.forearm_far, [13, s.forearm_far + 5], [34, s.forearm_far + 6]));
  b.rotLocal("hand_far", loop(T, s.hand_far, [14, s.hand_far - 8], [35, s.hand_far - 10]));
  b.rot("ear_near", [[0, 0], [24, 0, EO], [26, -8, E], [30, 0], [T, 0]]);
  b.rot("ear_far", [[0, 0], [25, 0, EO], [27, -7, E], [31, 0], [T, 0]]);
  return b.done();
}

function walkSide(view: RigViewData) {
  // 0.8 s prowl (24 frames): the Justice gait, lower and leaning forward, arms bent with the claws in front.
  const T = 24;
  const step = 2;
  const frames = Array.from({ length: T / step + 1 }, (_, i) => i * step);
  const ph = (fr: number) => (fr / T) * Math.PI * 2;
  const leg = (phase: number) => {
    const thigh = -12 - 24 * Math.cos(phase);
    const knee = 18 + 46 * Math.max(0, -Math.sin(phase - 0.35));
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
  b.rotLocal("upper_arm_near", frames.map((fr) => [fr, -22 + 14 * Math.cos(ph(fr))]));
  b.rotLocal("forearm_near", frames.map((fr) => [fr, -55 - 12 * Math.max(0, -Math.cos(ph(fr)))]));
  b.rotLocal("upper_arm_far", frames.map((fr) => [fr, -22 - 14 * Math.cos(ph(fr))]));
  b.rotLocal("forearm_far", frames.map((fr) => [fr, -55 - 12 * Math.max(0, Math.cos(ph(fr)))]));
  b.move("pelvis", frames.map((fr) => [fr, 0, 12 - 7 * Math.abs(Math.sin(ph(fr)))]));
  b.rot("torso", frames.map((fr) => [fr, 10 + 1.5 * Math.abs(Math.sin(ph(fr)))]));
  b.rot("head", frames.map((fr) => [fr, -9]));
  b.event(1, "footstep").event(13, "footstep");
  return b.done();
}

function punchSide(view: RigViewData) {
  // 0.6 s claw swipe: raise the near arm high and back -> slash down and across (claws pop, "hit") -> follow-through
  // low -> back to guard. The body lunges with the swipe.
  const g = { ua: -38, fa: -82 };
  return new AnimBuilder(view, 0.6)
    .rotLocal("upper_arm_near", [[0, g.ua, E], [4, -150, EI], [7, -70, EO], [10, -10, E], [18, g.ua]])
    .rotLocal("forearm_near", [[0, g.fa, E], [4, -40, EI], [7, -15, EO], [10, -20, E], [18, g.fa]])
    .rotLocal("hand_near", [[0, -12, E], [4, 25, EI], [7, -25, EO], [10, -35, E], [18, -12]])
    .rotLocal("upper_arm_far", [[0, -62, E], [4, -45, E], [7, -20, E], [18, -62]])
    .rotLocal("forearm_far", [[0, -66, E], [7, -90, E], [18, -66]])
    .rot("torso", [[0, 10, E], [4, -2, EI], [7, 24, EO], [10, 26, E], [18, 10]])
    .rot("head", [[0, -9, E], [4, -2, EI], [7, -18, E], [18, -9]])
    .move("pelvis", [[0, 0, 12, E], [4, -8, 10, EI], [7, 16, 18, EO], [10, 14, 20, E], [18, 0, 12]])
    .scale("claws_near", [[0, 1, 1], [5, 1, 1, EO], [7, 1.3, 1.4, E], [11, 1, 1], [18, 1, 1]])
    .rot("ear_near", [[0, 0, E], [4, 6, E], [7, -10, EO], [11, 3, E], [18, 0]])
    .rot("ear_far", [[0, 0, E], [4, 5, E], [7, -8, EO], [11, 2, E], [18, 0]])
    .event(7, "hit")
    .done();
}

/** Justice's side setup rotations: the jump below was authored as absolute angles on her rig, applied here as offsets. */
const JUSTICE_SIDE_SETUP: Record<string, number> = {
  thigh_near: -16.7, shin_near: 1.1, foot_near: 15.6, thigh_far: 21.9, shin_far: -2.7, foot_far: -19.2, upper_arm_near: 12.9, upper_arm_far: -23.6,
};
function jumpSide(view: RigViewData) {
  // 0.9 s forward pounce (Justice's jump timing): deeper crouch, claws forward at the apex, ears flatten in the air.
  const b = new AnimBuilder(view, 0.9);
  const abs = (bone: string, keys: Keys) => b.rot(bone, keys.map(([fr, v, c]) => [fr, v - JUSTICE_SIDE_SETUP[bone]!, c] as [number, number, CurveData?]));
  b.move("pelvis", [[0, 0, 0, EO], [6, -4, 32, EO], [9, 8, -20, EO], [15, 18, -120, EI], [21, 6, 0, EO], [23, 2, 24, E], [27, 0, 0]]);
  abs("thigh_near", [[0, -16.7], [6, -60], [9, -10], [15, -75], [21, -20], [23, -55, E], [27, -16.7]]);
  abs("shin_near", [[0, 1.1], [6, 80], [9, 5], [15, 100], [21, 10], [23, 75, E], [27, 1.1]]);
  abs("foot_near", [[0, 15.6], [6, -20], [9, 10], [15, -10], [21, 10], [23, -20, E], [27, 15.6]]);
  abs("thigh_far", [[0, 21.9], [6, -25], [9, 30], [15, -40], [21, 10], [23, -30, E], [27, 21.9]]);
  abs("shin_far", [[0, -2.7], [6, 75], [9, 5], [15, 95], [21, 10], [23, 70, E], [27, -2.7]]);
  abs("foot_far", [[0, -19.2], [6, -45], [9, -20], [15, -40], [21, -20], [23, -35, E], [27, -19.2]]);
  abs("upper_arm_near", [[0, 12.9], [6, 45], [9, -100, EO], [15, -95, EI], [21, -40], [23, 20, E], [27, 12.9]]);
  abs("upper_arm_far", [[0, -23.6], [6, 40], [9, -90, EO], [15, -85, EI], [21, -50], [23, 10, E], [27, -23.6]]);
  b.rot("forearm_near", [[0, 0], [9, -10], [15, -30], [21, -20], [27, 0]]);
  b.rot("forearm_far", [[0, 0], [9, -10], [15, -30], [21, -20], [27, 0]]);
  b.rot("torso", [[0, 0], [6, 20], [9, 6], [15, 14], [21, 12], [23, 20, E], [27, 0]]);
  b.rot("head", [[0, 0], [6, -14], [9, -4], [15, -10], [21, -6], [23, -14, E], [27, 0]]);
  b.rot("ear_near", [[0, 0], [6, 3], [10, 12, EO], [16, 8, EI], [22, -5], [24, 3, E], [27, 0]]);
  b.rot("ear_far", [[0, 0], [6, 3], [10, 10, EO], [16, 7, EI], [22, -4], [24, 2, E], [27, 0]]);
  b.scale("claws_near", [[0, 1, 1], [12, 1, 1, EO], [15, 1.25, 1.35, E], [19, 1, 1], [27, 1, 1]]);
  b.scale("claws_far", [[0, 1, 1], [12, 1, 1, EO], [15, 1.25, 1.35, E], [19, 1, 1], [27, 1, 1]]);
  b.event(9, "takeoff").event(21, "land");
  return b.done();
}

export function shewolfAnimations(views: Record<string, RigViewData>) {
  views.front!.animations = { idle: idleFrontBack(views.front!), jump: jumpFront(views.front!), hurt: hurtFront(views.front!) };
  views.side!.animations = { idle: idleSide(views.side!), walk: walkSide(views.side!), punch: punchSide(views.side!), jump: jumpSide(views.side!) };
  views.back!.animations = { idle: idleFrontBack(views.back!) };
}
