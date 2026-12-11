/**
 * Base animations of the UltraPrincess sample (same set as Justice / Thrust Girl / She-Wolf / Viúva Ametista). She is a
 * haughty alien light-goddess: upright, chin up, minimal effort, and she HOVERS (her idles float a little above the
 * ground with the toes pointed). Extra bones / slots:
 *   braid -> braid_mid -> braid_tip (side/back) - her single braid; clips without braid keys get procedural follow-through
 *                                  from examples/scripts/secondary-motion.ts, link by link
 *   eyes, orb (front/side)        - white glow art tinted by the slot colour = her energy meter:
 *                                  BLUE = charged (setup), RED = weak/drained, PINK = continuous drain (weak but alive).
 *                                  `hurt` flashes the orb/eyes red, `drained_idle` holds them pink and pulsing;
 *                                  examples/scripts/energy-states.ts colours the side-catalog clips (hurt, ko, ...)
 *   flare, beam (children of hand_near, side) - muzzle flare + light beam; both hidden in the setup pose and fired in
 *                                  `punch` (the beam bone is scaled along its length, +y, so the beam shoots out of the
 *                                  fist; the flare is a separate part so it never stretches)
 * Values are offsets from the setup pose (degrees, + = clockwise; translate in rig units, +y down) unless written with
 * rotLocal (absolute local angle). Side view faces right: a limb swinging forward is negative, leaning forward is +,
 * chin up is -. Events are never at exactly 0 s (one-shots would not fire them, see docs/ANIMATION_GUIDE.md).
 */
import type { CurveData, RigViewData } from "../packages/rig-core/src/core";
import { AnimBuilder, E, f, FPS } from "./sample-anim";

const EO: CurveData = "easeOut";
const EI: CurveData = "easeIn";
type Keys = [number, number, CurveData?][];
const loop = (T: number, v0: number, ...mid: [number, number][]): Keys => [[0, v0, E], ...mid.map(([fr, v]) => [fr, v, E] as [number, number, CurveData]), [T, v0]];

/** Energy colours of the orb and the eyes (slot tints; the art is white). */
export const ENERGY = { charged: "5cd0ffff", drained: "ff4848ff", drain: "ff80d8ff", drainDim: "c0589fff", flash: "d8f4ffff" };
const GLOW = ["orb", "eyes"];
const HOVER = -18; // her idles float this far above the ground

// ---------- FRONT / BACK ----------
function idleFrontBack(view: RigViewData) {
  // 2.4 s hover: floats above the ground with a slow bob, legs together and toes pointed, arms relaxed, chin up.
  const T = 72;
  return new AnimBuilder(view, T / FPS)
    .move("pelvis", [[0, 0, HOVER, E], [36, 0, HOVER - 5, E], [T, 0, HOVER]])
    .scale("torso", [[0, 1, 1, E], [36, 1.004, 1.008, E], [T, 1, 1]])
    .rot("thigh_L", loop(T, -2, [36, -2.5]))
    .rot("thigh_R", loop(T, 2, [36, 2.5]))
    .rot("foot_L", loop(T, -4, [36, -5]))
    .rot("foot_R", loop(T, 4, [36, 5]))
    .rot("upper_arm_L", loop(T, 2, [36, 3.5]))
    .rot("upper_arm_R", loop(T, -2, [36, -3.5]))
    .rot("forearm_L", loop(T, -3, [40, -4]))
    .rot("forearm_R", loop(T, 3, [40, 4]))
    .move("head", [[0, 0, -1.5, E], [36, 0, -2, E], [T, 0, -1.5]])
    .done();
}

function jumpFront(view: RigViewData) {
  // 0.8 s levitating leap: a small dip, she rises with the arms opening like wings, floats down.
  return new AnimBuilder(view, 0.8)
    .move("pelvis", [[0, 0, 0, EO], [5, 0, 10, EO], [8, 0, -40, EO], [14, 0, -150, E], [20, 0, -10, EI], [22, 0, 6, E], [24, 0, 0]])
    .rot("thigh_L", [[0, 0], [5, 6], [8, -2], [14, -3], [20, 0], [22, 5, E], [24, 0]])
    .rot("thigh_R", [[0, 0], [5, -6], [8, 2], [14, 3], [20, 0], [22, -5, E], [24, 0]])
    .rot("shin_L", [[0, 0], [5, -10], [8, 0], [14, 0], [20, 0], [22, -8, E], [24, 0]])
    .rot("shin_R", [[0, 0], [5, 10], [8, 0], [14, 0], [20, 0], [22, 8, E], [24, 0]])
    .rot("foot_L", [[0, 0], [5, 4], [8, -6], [14, -8], [20, -2], [22, 3, E], [24, 0]])
    .rot("foot_R", [[0, 0], [5, -4], [8, 6], [14, 8], [20, 2], [22, -3, E], [24, 0]])
    .rot("upper_arm_L", [[0, 0], [5, -6], [8, 30, EO], [14, 55, E], [20, 20], [22, 5, E], [24, 0]])
    .rot("upper_arm_R", [[0, 0], [5, 6], [8, -30, EO], [14, -55, E], [20, -20], [22, -5, E], [24, 0]])
    .rot("forearm_L", [[0, 0], [8, -10], [14, -18], [20, -5], [24, 0]])
    .rot("forearm_R", [[0, 0], [8, 10], [14, 18], [20, 5], [24, 0]])
    .event(8, "takeoff")
    .event(20, "land")
    .done();
}

function hurtFront(view: RigViewData) {
  // 0.5 s: a short, offended recoil; red flash on every slot, and the orb + eyes drop to RED (drained) and recover.
  const b = new AnimBuilder(view, 0.5)
    .move("pelvis", [[0, 0, 0, EO], [3, -10, 3, E], [15, 0, 0]])
    .rot("torso", [[0, 0, EO], [3, -5, E], [15, 0]])
    .rot("head", [[0, 0, EO], [3, -9, E], [9, 2, E], [15, 0]])
    .rot("upper_arm_L", [[0, 0, EO], [3, 22, E], [15, 0]])
    .rot("upper_arm_R", [[0, 0, EO], [3, -20, E], [15, 0]])
    .rot("forearm_L", [[0, 0, EO], [3, 18, E], [15, 0]])
    .rot("forearm_R", [[0, 0, EO], [3, -18, E], [15, 0]])
    .event(1, "hurt");
  for (const s of view.slots) {
    if (GLOW.includes(s.name)) b.color(s.name, [[0, ENERGY.charged], [1, ENERGY.drained], [8, ENERGY.drained, E], [15, ENERGY.charged]]);
    else b.color(s.name, [[0, "ffffffff"], [2, "ff7070ff"], [6, "ff9090ff"], [10, "ffffffff"]]);
  }
  return b.done();
}

function drainedFrontBack(view: RigViewData) {
  // 2.4 s loop, "continuous drain": grounded, shoulders down, head lowered, slow heavy breath; orb + eyes PINK, pulsing.
  const T = 72;
  const b = new AnimBuilder(view, T / FPS)
    .move("pelvis", [[0, 0, 6, E], [36, 0, 8, E], [T, 0, 6]])
    .scale("torso", [[0, 1, 0.99, E], [36, 1.01, 1.0, E], [T, 1, 0.99]])
    .rot("thigh_L", loop(T, 6, [36, 7]))
    .rot("thigh_R", loop(T, -6, [36, -7]))
    .rot("shin_L", loop(T, -10, [36, -12]))
    .rot("shin_R", loop(T, 10, [36, 12]))
    .rot("foot_L", loop(T, 4, [36, 5]))
    .rot("foot_R", loop(T, -4, [36, -5]))
    .rot("upper_arm_L", loop(T, -4, [36, -3]))
    .rot("upper_arm_R", loop(T, 4, [36, 3]))
    .rot("forearm_L", loop(T, 6, [36, 8]))
    .rot("forearm_R", loop(T, -6, [36, -8]))
    .move("head", [[0, 0, 4, E], [36, 0, 5, E], [T, 0, 4]]);
  for (const s of GLOW) if (view.slots.some((x) => x.name === s)) b.color(s, [[0, ENERGY.drain, E], [36, ENERGY.drainDim, E], [T, ENERGY.drain]]);
  return b.done();
}

// ---------- SIDE (facing right) ----------
// Setup (local) angles of the side legs/arms, used by the rotLocal keys below.
const S = { thighN: -17.4, shinN: 0.2, footN: 17.2, thighF: 25.8, shinF: -9, footF: -0.8, uaN: 11.7, faN: -1.6, hN: -7.4, uaF: -27, faF: -10.6 };
// Hover pose: legs almost together, the far knee a little bent, toes pointed down.
const HOV = { thighN: -6, shinN: 8, footN: 30, thighF: 4, shinF: 18, footF: 30 };

function idleSide(view: RigViewData) {
  // 2.4 s hover: upright, leaning back a touch, chin up; slow bob; arms hang relaxed.
  const T = 72;
  return new AnimBuilder(view, T / FPS)
    .move("pelvis", [[0, 0, HOVER, E], [36, 0, HOVER - 5, E], [T, 0, HOVER]])
    .scale("torso", [[0, 1, 1, E], [36, 1.004, 1.008, E], [T, 1, 1]])
    .rot("torso", loop(T, -3, [36, -3.5]))
    .rot("head", loop(T, -5, [36, -5.5]))
    .rotLocal("thigh_near", loop(T, HOV.thighN, [36, HOV.thighN - 1]))
    .rotLocal("shin_near", loop(T, HOV.shinN, [36, HOV.shinN + 1.5]))
    .rotLocal("foot_near", loop(T, HOV.footN, [36, HOV.footN + 2]))
    .rotLocal("thigh_far", loop(T, HOV.thighF, [36, HOV.thighF + 1]))
    .rotLocal("shin_far", loop(T, HOV.shinF, [36, HOV.shinF + 2]))
    .rotLocal("foot_far", loop(T, HOV.footF, [36, HOV.footF + 2]))
    .rotLocal("upper_arm_near", loop(T, 4, [36, 5]))
    .rotLocal("forearm_near", loop(T, -6, [40, -7]))
    .rotLocal("upper_arm_far", loop(T, -6, [36, -7]))
    .rotLocal("forearm_far", loop(T, -10, [40, -11]))
    .done();
}

function walkSide(view: RigViewData) {
  // 0.9 s loop (27 frames): a slow, stately walk, upright and chin up, small arm swings.
  const T = 27;
  const frames = Array.from({ length: 28 }, (_, i) => i).filter((fr) => fr % 3 === 0 || fr === T);
  const ph = (fr: number) => (fr / T) * Math.PI * 2;
  const leg = (phase: number) => {
    const thigh = -20 * Math.cos(phase);
    const knee = 4 + 40 * Math.max(0, -Math.sin(phase - 0.35));
    const foot = -(thigh + knee) + (Math.sin(phase) > 0.7 ? -6 : 0);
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
  b.rotLocal("upper_arm_near", frames.map((fr) => [fr, 9 * Math.cos(ph(fr))]));
  b.rotLocal("forearm_near", frames.map((fr) => [fr, -5 - 8 * Math.max(0, -Math.cos(ph(fr)))]));
  b.rotLocal("upper_arm_far", frames.map((fr) => [fr, -9 * Math.cos(ph(fr))]));
  b.rotLocal("forearm_far", frames.map((fr) => [fr, -5 - 8 * Math.max(0, Math.cos(ph(fr)))]));
  b.move("pelvis", frames.map((fr) => [fr, 0, -4 * Math.abs(Math.sin(ph(fr)))]));
  b.rot("torso", frames.map((fr) => [fr, -2]));
  b.rot("head", frames.map((fr) => [fr, -4]));
  b.event(1, "footstep").event(15, "footstep");
  return b.done();
}

function punchSide(view: RigViewData) {
  // Signature move, 0.6 s (18 frames): the fist is drawn back to the hip while the orb flares (frame 3), the arm
  // thrusts straight forward (frame 6) and the beam fires out of the fist: flare + beam attachments on at frame 6, the
  // beam bone grows along its length to full reach (~2.2x the art) at frame 8 = the beam's peak ("hit"), flickers,
  // thins out and both are gone at frame 14.
  const T = 18;
  return new AnimBuilder(view, f(T))
    .attach("flare", [[0, null], [6, "flare"], [14, null]])
    .attach("beam", [[0, null], [6, "beam"], [14, null]])
    .scale("flare", [[0, 0.3, 0.3], [6, 0.4, 0.4, EO], [8, 1.3, 1.3, E], [10, 1, 1], [12, 1.1, 1.1, EI], [14, 0.3, 0.3], [T, 0.3, 0.3]])
    .scale("beam", [[0, 1, 0.1], [6, 0.7, 0.1, EO], [8, 1.2, 2.2, E], [10, 1, 2.15], [12, 1.05, 2.2, EI], [14, 0.3, 2.2], [T, 1, 0.1]])
    .rotLocal("upper_arm_near", [[0, S.uaN, E], [3, 35, EI], [6, -90, EO], [12, -88, E], [T, S.uaN]])
    .rotLocal("forearm_near", [[0, S.faN, E], [3, -100, EI], [6, -2, EO], [12, -3, E], [T, S.faN]])
    // hand at +2 so the beam ends up level: torso +4, upper arm -88, forearm -3, hand +2, beam -2.7 -> about -88
    .rotLocal("hand_near", [[0, S.hN, E], [3, -12, EI], [6, 2, EO], [12, 2, E], [T, S.hN]])
    .rotLocal("upper_arm_far", [[0, S.uaF, E], [3, -20, E], [6, 18, EO], [12, 16, E], [T, S.uaF]])
    .rotLocal("forearm_far", [[0, S.faF, E], [6, -25, EO], [12, -24, E], [T, S.faF]])
    .rot("torso", [[0, 0, E], [3, -6, EI], [6, 6, EO], [8, 3, E], [12, 4, E], [T, 0]])
    .rot("head", [[0, 0, E], [3, -4, EI], [6, -6, EO], [12, -6, E], [T, 0]])
    .move("pelvis", [[0, 0, 0, E], [3, -4, 0, EI], [6, 8, 2, EO], [8, 4, 2, E], [12, 5, 2, E], [T, 0, 0]])
    .color("orb", [[0, ENERGY.charged], [3, ENERGY.flash, E], [8, ENERGY.flash, E], [T, ENERGY.charged]])
    .color("eyes", [[0, ENERGY.charged], [3, ENERGY.flash, E], [8, ENERGY.flash, E], [T, ENERGY.charged]])
    .event(8, "hit")
    .done();
}

function jumpSide(view: RigViewData) {
  // 0.8 s: a small dip and a gliding, upright leap (legs together, toes pointed), soft landing.
  return new AnimBuilder(view, 0.8)
    .move("pelvis", [[0, 0, 0, EO], [5, 0, 12, EO], [8, 6, -40, EO], [14, 14, -150, E], [20, 6, -10, EI], [22, 0, 8, E], [24, 0, 0]])
    .rotLocal("thigh_near", [[0, S.thighN], [5, -30], [8, -10], [14, -12], [20, -14], [22, -28, E], [24, S.thighN]])
    .rotLocal("shin_near", [[0, S.shinN], [5, 35], [8, 8], [14, 14], [20, 6], [22, 30, E], [24, S.shinN]])
    .rotLocal("foot_near", [[0, S.footN], [5, -5], [8, 25], [14, 30], [20, 10], [22, -2, E], [24, S.footN]])
    .rotLocal("thigh_far", [[0, S.thighF], [5, 10], [8, 4], [14, 6], [20, 8], [22, 12, E], [24, S.thighF]])
    .rotLocal("shin_far", [[0, S.shinF], [5, 30], [8, 20], [14, 26], [20, 10], [22, 25, E], [24, S.shinF]])
    .rotLocal("foot_far", [[0, S.footF], [5, -30], [8, 25], [14, 30], [20, 0], [22, -25, E], [24, S.footF]])
    .rotLocal("upper_arm_near", [[0, S.uaN], [5, 25], [8, -40, EO], [14, -60, E], [20, -20], [22, 15, E], [24, S.uaN]])
    .rotLocal("upper_arm_far", [[0, S.uaF], [5, 20], [8, -45, EO], [14, -65, E], [20, -30], [22, 5, E], [24, S.uaF]])
    .rot("forearm_near", [[0, 0], [8, -10], [14, -20], [20, -8], [24, 0]])
    .rot("forearm_far", [[0, 0], [8, -10], [14, -20], [20, -8], [24, 0]])
    .rot("torso", [[0, 0], [5, 8], [8, -4], [14, -3], [20, 2], [22, 8, E], [24, 0]])
    .rot("head", [[0, 0], [5, -2], [8, -6], [14, -6], [20, -4], [22, -2, E], [24, 0]])
    .event(8, "takeoff")
    .event(20, "land")
    .done();
}

function drainedSide(view: RigViewData) {
  // 2.4 s loop, "continuous drain": grounded, shoulders dropped, slightly hunched, head down; orb + eyes PINK, pulsing.
  const T = 72;
  const b = new AnimBuilder(view, T / FPS)
    .move("pelvis", [[0, 0, 6, E], [36, 0, 8, E], [T, 0, 6]])
    .rot("torso", loop(T, 7, [36, 8.5]))
    .rot("head", loop(T, 10, [36, 12]))
    .rotLocal("thigh_near", loop(T, -16, [36, -17]))
    .rotLocal("shin_near", loop(T, 14, [36, 16]))
    .rotLocal("foot_near", loop(T, 2, [36, 1]))
    .rotLocal("thigh_far", loop(T, 22, [36, 23]))
    .rotLocal("shin_far", loop(T, 2, [36, 3]))
    .rotLocal("foot_far", loop(T, -24, [36, -26]))
    .rotLocal("upper_arm_near", loop(T, 2, [36, 3]))
    .rotLocal("forearm_near", loop(T, -18, [36, -20]))
    .rotLocal("upper_arm_far", loop(T, -12, [36, -13]))
    .rotLocal("forearm_far", loop(T, -30, [36, -32]));
  for (const s of GLOW) b.color(s, [[0, ENERGY.drain, E], [36, ENERGY.drainDim, E], [T, ENERGY.drain]]);
  return b.done();
}

export function princessAnimations(views: Record<string, RigViewData>) {
  // The orb and the eyes are white art: their setup tint is the charged blue. The flare + beam only exist while she fires.
  for (const v of [views.front!, views.side!]) {
    for (const name of GLOW) {
      const slot = v.slots.find((s) => s.name === name);
      if (!slot) throw new Error(`princess view has no ${name} slot`);
      slot.color = ENERGY.charged;
    }
  }
  for (const name of ["flare", "beam"]) {
    const slot = views.side!.slots.find((s) => s.name === name);
    if (!slot) throw new Error(`princess side view has no ${name} slot`);
    slot.attachment = null;
  }
  views.front!.animations = { idle: idleFrontBack(views.front!), jump: jumpFront(views.front!), hurt: hurtFront(views.front!), drained_idle: drainedFrontBack(views.front!) };
  views.side!.animations = { idle: idleSide(views.side!), walk: walkSide(views.side!), punch: punchSide(views.side!), jump: jumpSide(views.side!), drained_idle: drainedSide(views.side!) };
  views.back!.animations = { idle: idleFrontBack(views.back!), drained_idle: drainedFrontBack(views.back!) };
}
