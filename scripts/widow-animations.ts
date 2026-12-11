/**
 * Base animations of the Viúva Ametista sample (same set as Justice / Thrust Girl / She-Wolf). She is calm, cold and
 * calculating, the fastest of the team: the idles are almost still (a contrast with She-Wolf's heavy breathing) and the
 * attacks are short and snappy. Extra bones:
 *   hair -> hair_mid -> hair_tip (side/back; front has only `hair`) - her very long hair; clips without hair keys get
 *                                  procedural follow-through from examples/scripts/secondary-motion.ts, link by link
 *   blade (child of hand_near, side) - amethyst crystal blade; the slot is hidden in the setup pose and only shown
 *                                  (with a scale "pop") while she attacks
 * Values are offsets from the setup pose (degrees, + = clockwise; translate in rig units, +y down) unless written with
 * rotLocal (absolute local angle). Side view faces right: a limb swinging forward is negative, leaning forward is +.
 * Events are never at exactly 0 s (one-shots would not fire them, see docs/ANIMATION_GUIDE.md).
 */
import type { CurveData, RigViewData } from "../packages/rig-core/src/core";
import { AnimBuilder, E, f, FPS } from "./sample-anim";

const EO: CurveData = "easeOut";
const EI: CurveData = "easeIn";
type Keys = [number, number, CurveData?][];
const loop = (T: number, v0: number, ...mid: [number, number][]): Keys => [[0, v0, E], ...mid.map(([fr, v]) => [fr, v, E] as [number, number, CurveData]), [T, v0]];

// ---------- FRONT / BACK ----------
function idleFrontBack(view: RigViewData) {
  // 2.4 s, poised and still: one slow breath, a barely visible weight shift, the head does not move.
  const T = 72;
  return new AnimBuilder(view, T / FPS)
    .move("pelvis", [[0, 0, 0, E], [36, 1.2, 1, E], [T, 0, 0]])
    .scale("torso", [[0, 1, 1, E], [36, 1.006, 1.012, E], [T, 1, 1]])
    .rot("upper_arm_L", loop(T, 0, [36, 1.2]))
    .rot("upper_arm_R", loop(T, 0, [36, -1.2]))
    .rot("forearm_L", loop(T, 0, [40, 1]))
    .rot("forearm_R", loop(T, 0, [40, -1]))
    .rot("head", loop(T, 0, [36, -0.6]))
    .done();
}

function jumpFront(view: RigViewData) {
  // 0.75 s, light and quick: short crouch -> fast launch -> high, compact air pose -> soft landing.
  return new AnimBuilder(view, 0.75)
    .move("pelvis", [[0, 0, 0, EO], [5, 0, 18, EO], [7, 0, -24, EO], [12, 0, -145, EI], [17, 0, 0, EO], [19, 0, 14, E], [22, 0, 0]])
    .rot("thigh_L", [[0, 0], [5, 12], [7, -2], [12, 14], [17, 0], [19, 10, E], [22, 0]])
    .rot("thigh_R", [[0, 0], [5, -12], [7, 2], [12, -14], [17, 0], [19, -10, E], [22, 0]])
    .rot("shin_L", [[0, 0], [5, -22], [7, 0], [12, -30], [17, 0], [19, -18, E], [22, 0]])
    .rot("shin_R", [[0, 0], [5, 22], [7, 0], [12, 30], [17, 0], [19, 18, E], [22, 0]])
    .rot("foot_L", [[0, 0], [5, 10], [7, 0], [12, 12], [17, 0], [19, 8, E], [22, 0]])
    .rot("foot_R", [[0, 0], [5, -10], [7, 0], [12, -12], [17, 0], [19, -8, E], [22, 0]])
    .rot("upper_arm_L", [[0, 0], [5, -12], [7, 25, EO], [12, 40, EI], [17, 15], [19, 8, E], [22, 0]])
    .rot("upper_arm_R", [[0, 0], [5, 12], [7, -25, EO], [12, -40, EI], [17, -15], [19, -8, E], [22, 0]])
    .rot("forearm_L", [[0, 0], [7, 8], [12, 12], [17, 4], [22, 0]])
    .rot("forearm_R", [[0, 0], [7, -8], [12, -12], [17, -4], [22, 0]])
    .rot("head", [[0, 0], [5, 2], [12, -3], [17, 0], [22, 0]])
    .event(7, "takeoff")
    .event(17, "land")
    .done();
}

function hurtFront(view: RigViewData) {
  // 0.4 s: a short, controlled recoil and a red flash on every slot; she recovers fast.
  const b = new AnimBuilder(view, 0.4)
    .move("pelvis", [[0, 0, 0, EO], [3, -10, 3, E], [12, 0, 0]])
    .rot("torso", [[0, 0, EO], [3, -6, E], [12, 0]])
    .rot("head", [[0, 0, EO], [3, -10, E], [8, 2, E], [12, 0]])
    .rot("upper_arm_L", [[0, 0, EO], [3, 25, E], [12, 0]])
    .rot("upper_arm_R", [[0, 0, EO], [3, -22, E], [12, 0]])
    .rot("forearm_L", [[0, 0, EO], [3, 20, E], [12, 0]])
    .rot("forearm_R", [[0, 0, EO], [3, -20, E], [12, 0]])
    .event(1, "hurt");
  for (const s of view.slots) b.color(s.name, [[0, "ffffffff"], [2, "ff7070ff"], [5, "ff9090ff"], [9, "ffffffff"]]);
  return b.done();
}

// ---------- SIDE (facing right) ----------
// Setup (local) angles of the side legs/arms, used by the rotLocal keys below.
const S = { thighN: -17.4, shinN: 0.2, footN: 17.2, thighF: 25.8, shinF: -9, footF: -0.8, uaN: 11.7, faN: -1.6, hN: -7.4, uaF: -27, faF: -10.6 };

function idleSide(view: RigViewData) {
  // 2.4 s, poised: the stance never changes, only one slow breath; the hair settles on its own.
  const T = 72;
  return new AnimBuilder(view, T / FPS)
    .scale("torso", [[0, 1, 1, E], [36, 1.006, 1.012, E], [T, 1, 1]])
    .move("pelvis", [[0, 0, 0, E], [36, 0, 1, E], [T, 0, 0]])
    .rot("upper_arm_near", loop(T, 0, [36, -1.2]))
    .rot("upper_arm_far", loop(T, 0, [36, 1.2]))
    .rot("forearm_near", loop(T, 0, [40, -1]))
    .rot("head", loop(T, 0, [36, -0.5]))
    .done();
}

function walkSide(view: RigViewData) {
  // 0.8 s loop (24 frames): an upright, light, efficient gait with small arm swings.
  const T = 24;
  const step = 2;
  const frames = Array.from({ length: T / step + 1 }, (_, i) => i * step);
  const ph = (fr: number) => (fr / T) * Math.PI * 2;
  const leg = (phase: number) => {
    const thigh = -22 * Math.cos(phase);
    const knee = 5 + 46 * Math.max(0, -Math.sin(phase - 0.35));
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
  b.rotLocal("upper_arm_near", frames.map((fr) => [fr, 12 * Math.cos(ph(fr))]));
  b.rotLocal("forearm_near", frames.map((fr) => [fr, -6 - 12 * Math.max(0, -Math.cos(ph(fr)))]));
  b.rotLocal("upper_arm_far", frames.map((fr) => [fr, -12 * Math.cos(ph(fr))]));
  b.rotLocal("forearm_far", frames.map((fr) => [fr, -6 - 12 * Math.max(0, Math.cos(ph(fr)))]));
  b.move("pelvis", frames.map((fr) => [fr, 0, -5 * Math.abs(Math.sin(ph(fr)))]));
  b.rot("torso", frames.map((fr) => [fr, 2 + 0.8 * Math.abs(Math.sin(ph(fr)))]));
  b.rot("head", frames.map((fr) => [fr, -1.5]));
  b.event(1, "footstep").event(13, "footstep");
  return b.done();
}

function punchSide(view: RigViewData) {
  // Signature move, 0.45 s (14 frames): the amethyst blade forms in her near hand (frame 1, scale pop), a short
  // chamber, then a straight lunging thrust ("hit" on frame 5), a brief hold and back to her stance; the blade
  // dissolves at the end.
  return new AnimBuilder(view, f(14))
    .attach("blade", [[0, null], [1, "blade"], [12, "blade"], [13, null]])
    .scale("blade", [[0, 0.2, 0.2], [1, 0.2, 0.2, EO], [3, 1.12, 1.12, E], [4, 1, 1], [10, 1, 1, EI], [13, 0.3, 0.3], [14, 0.2, 0.2]])
    .rotLocal("upper_arm_near", [[0, S.uaN, E], [3, 32, EI], [5, -92, EO], [8, -90, E], [14, S.uaN]])
    .rotLocal("forearm_near", [[0, S.faN, E], [3, -105, EI], [5, -2, EO], [8, -4, E], [14, S.faN]])
    .rotLocal("hand_near", [[0, S.hN, E], [3, -20, EI], [5, -6, EO], [8, -6, E], [14, S.hN]])
    .rotLocal("upper_arm_far", [[0, S.uaF, E], [3, -40, E], [5, 22, EO], [8, 20, E], [14, S.uaF]])
    .rotLocal("forearm_far", [[0, S.faF, E], [5, -30, EO], [8, -28, E], [14, S.faF]])
    .rotLocal("thigh_near", [[0, S.thighN, E], [3, -14, EI], [5, -34, EO], [8, -33, E], [14, S.thighN]])
    .rotLocal("shin_near", [[0, S.shinN, E], [3, 6, EI], [5, 26, EO], [8, 25, E], [14, S.shinN]])
    .rotLocal("foot_near", [[0, S.footN, E], [5, 8, EO], [8, 8, E], [14, S.footN]])
    .rotLocal("thigh_far", [[0, S.thighF, E], [3, 22, EI], [5, 36, EO], [8, 35, E], [14, S.thighF]])
    .rotLocal("shin_far", [[0, S.shinF, E], [5, -4, EO], [8, -4, E], [14, S.shinF]])
    .rotLocal("foot_far", [[0, S.footF, E], [5, -14, EO], [8, -14, E], [14, S.footF]])
    .rot("torso", [[0, 0, E], [3, -4, EI], [5, 10, EO], [8, 9, E], [14, 0]])
    .rot("head", [[0, 0, E], [3, 2, EI], [5, -8, EO], [8, -7, E], [14, 0]])
    .move("pelvis", [[0, 0, 0, E], [3, -5, 1, EI], [5, 16, 6, EO], [8, 15, 6, E], [14, 0, 0]])
    .event(5, "hit")
    .done();
}

function jumpSide(view: RigViewData) {
  // 0.75 s: quick crouch, fast leap with the legs tucked, soft landing.
  return new AnimBuilder(view, 0.75)
    .move("pelvis", [[0, 0, 0, EO], [5, 0, 20, EO], [7, 4, -22, EO], [12, 8, -140, EI], [17, 0, 0, EO], [19, 0, 14, E], [22, 0, 0]])
    .rotLocal("thigh_near", [[0, S.thighN], [5, -50], [7, -10], [12, -75], [17, -20], [19, -45, E], [22, S.thighN]])
    .rotLocal("shin_near", [[0, S.shinN], [5, 70], [7, 5], [12, 100], [17, 10], [19, 65, E], [22, S.shinN]])
    .rotLocal("foot_near", [[0, S.footN], [5, -20], [7, 10], [12, -10], [17, 10], [19, -20, E], [22, S.footN]])
    .rotLocal("thigh_far", [[0, S.thighF], [5, -22], [7, 20], [12, -50], [17, 10], [19, -28, E], [22, S.thighF]])
    .rotLocal("shin_far", [[0, S.shinF], [5, 65], [7, 5], [12, 95], [17, 10], [19, 60, E], [22, S.shinF]])
    .rotLocal("foot_far", [[0, S.footF], [5, -40], [7, -20], [12, -40], [17, -20], [19, -32, E], [22, S.footF]])
    .rotLocal("upper_arm_near", [[0, S.uaN], [5, 35], [7, -60, EO], [12, -80, EI], [17, -30], [19, 18, E], [22, S.uaN]])
    .rotLocal("upper_arm_far", [[0, S.uaF], [5, 30], [7, -55, EO], [12, -75, EI], [17, -35], [19, 10, E], [22, S.uaF]])
    .rot("forearm_near", [[0, 0], [7, -15], [12, -35], [17, -10], [22, 0]])
    .rot("forearm_far", [[0, 0], [7, -15], [12, -35], [17, -10], [22, 0]])
    .rot("torso", [[0, 0], [5, 12], [7, -2], [12, 10], [17, 8], [19, 12, E], [22, 0]])
    .rot("head", [[0, 0], [5, -8], [7, 0], [12, -6], [17, -4], [19, -8, E], [22, 0]])
    .event(7, "takeoff")
    .event(17, "land")
    .done();
}

export function widowAnimations(views: Record<string, RigViewData>) {
  // The crystal blade only exists while she attacks: hidden in the setup pose, keyed on in `punch`.
  const blade = views.side!.slots.find((s) => s.name === "blade");
  if (!blade) throw new Error("widow side view has no blade slot");
  blade.attachment = null;
  views.front!.animations = { idle: idleFrontBack(views.front!), jump: jumpFront(views.front!), hurt: hurtFront(views.front!) };
  views.side!.animations = { idle: idleSide(views.side!), walk: walkSide(views.side!), punch: punchSide(views.side!), jump: jumpSide(views.side!) };
  views.back!.animations = { idle: idleFrontBack(views.back!) };
}
