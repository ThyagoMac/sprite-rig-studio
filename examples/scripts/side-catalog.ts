/**
 * Side-view clips the Justice export was missing (GDD sections 6–7).
 *
 * Durations inside a printed range use the midpoint. Events use appendix A names.
 * Joint numbers are absolute local degrees (appendix B). +rotation is clockwise;
 * on the side view a limb swinging forward is negative.
 *
 * The pelvis is rotated only when the whole body leaves vertical (fall, all-fours,
 * drag). Standing leans stay on the torso: both legs are parented to the pelvis,
 * so a torso rotation cannot lay the figure down. Root is never keyed.
 *
 *   pnpm rig apply apps/demo-game/public/justice/character.rig.json examples/scripts/side-catalog.ts
 *
 * `pnpm sample` applies this after the base sample and spin-kick.
 */
import type { Curve, PoseSpec, RigApi, RigScript } from "../../packages/rig-cli/src/api";

const ABS = { absolute: true as const };

/** Appendix B, absolute local degrees. Hands are not listed there. */
const LIMITS: Record<string, [number, number]> = {
  upper_arm_near: [-120, 120],
  upper_arm_far: [-120, 120],
  forearm_near: [-150, 0],
  forearm_far: [-150, 0],
  thigh_near: [-110, 60],
  thigh_far: [-110, 60],
  shin_near: [0, 120],
  shin_far: [0, 120],
  foot_near: [-45, 45],
  foot_far: [-45, 45],
  torso: [-25, 25],
  head: [-25, 25],
  neck: [-25, 25],
};

/** These stay upright: pelvis rotation is not a stand-in for a torso lean. */
const UPRIGHT = new Set(["run", "fly_idle", "fly_move", "kick", "cast", "hurt", "captive_idle"]);

type Key = { t: number; pose: PoseSpec; curve?: Curve };

/**
 * Rotations in a pose are absolute local degrees. x/y are offsets from the setup
 * pose (negative y is up). One `pose()` call cannot mix those two readings.
 */
function poseAt(rig: RigApi, anim: string, time: number, spec: PoseSpec, curve?: Curve) {
  const turns: PoseSpec = {};
  const shifts: PoseSpec = {};
  for (const [bone, value] of Object.entries(spec)) {
    if (typeof value === "number") {
      turns[bone] = value;
      continue;
    }
    const turn: PoseSpec[string] = {};
    const shift: PoseSpec[string] = {};
    if (value.rotate !== undefined) turn.rotate = value.rotate;
    if (value.scale !== undefined) turn.scale = value.scale;
    if (value.x !== undefined) shift.x = value.x;
    if (value.y !== undefined) shift.y = value.y;
    if (turn.rotate !== undefined || turn.scale !== undefined) turns[bone] = turn;
    if (shift.x !== undefined || shift.y !== undefined) shifts[bone] = shift;
  }
  if (Object.keys(turns).length) rig.pose(anim, time, turns, { ...ABS, curve });
  if (Object.keys(shifts).length) rig.pose(anim, time, shifts, { curve });
}

function writeClip(rig: RigApi, name: string, duration: number, keys: Key[], events: { t: number; name: string }[] = []) {
  rig.addAnimation(name, { duration, overwrite: true });
  for (const key of keys) poseAt(rig, name, key.t, key.pose, key.curve ?? "easeInOut");
  for (const event of events) rig.addEvent(name, event.t, event.name);
}

/** Boot line used by the setup pose (ankle joint, not y = 0). */
function bootY(rig: RigApi): number {
  return Math.max(rig.boneWorld("foot_near").y, rig.boneWorld("foot_far").y);
}

/**
 * Moves the pelvis so the lowest contact joint sits on `targetY`.
 * Pelvis translation moves every child by the same world delta (root is still).
 */
function dropContacts(rig: RigApi, anim: string, times: number[], contacts: string[], targetY: number, curve: Curve = "easeInOut") {
  const setup = rig.bone("pelvis");
  for (const time of times) {
    const lowest = Math.max(...contacts.map((bone) => rig.boneWorld(bone, { animation: anim, time }).y));
    const pelvis = rig.boneWorld("pelvis", { animation: anim, time });
    rig.pose(
      anim,
      time,
      { pelvis: { x: pelvis.x - setup.x, y: pelvis.y + (targetY - lowest) - setup.y } },
      { curve },
    );
  }
}

/** Raises the body if a foot has sunk through the boot line. Flight frames stay up. */
function keepFeetUp(rig: RigApi, anim: string, times: number[], targetY: number) {
  for (const time of times) {
    const lowest = Math.max(
      rig.boneWorld("foot_near", { animation: anim, time }).y,
      rig.boneWorld("foot_far", { animation: anim, time }).y,
    );
    if (lowest <= targetY + 0.5) continue;
    const setup = rig.bone("pelvis");
    const pelvis = rig.boneWorld("pelvis", { animation: anim, time });
    rig.pose(
      anim,
      time,
      { pelvis: { x: pelvis.x - setup.x, y: pelvis.y + (targetY - lowest) - setup.y } },
      { curve: "easeInOut" },
    );
  }
}

function assertLimits(rig: RigApi, name: string) {
  const anim = rig.animation(name);
  for (const [bone, timeline] of Object.entries(anim.bones ?? {})) {
    if (bone === "root") throw new Error(`${name}: root is keyed (no root motion)`);
    const setup = rig.setupRotation(bone);
    for (const key of timeline.rotate ?? []) {
      const absolute = setup + key.value;
      const limit = LIMITS[bone];
      if (limit && (absolute < limit[0] - 0.05 || absolute > limit[1] + 0.05)) {
        throw new Error(`${name} ${bone} @ ${key.time}s absolute ${absolute.toFixed(2)} outside ${limit[0]}..${limit[1]}`);
      }
      if (bone === "pelvis" && UPRIGHT.has(name) && Math.abs(absolute) > 0.05) {
        throw new Error(`${name}: pelvis rotation ${absolute.toFixed(2)} on an upright clip`);
      }
    }
    if (bone === "pelvis" && timeline.scale?.length) throw new Error(`${name}: pelvis is scaled`);
    if ((bone === "torso" || bone === "head") && timeline.scale) {
      for (const key of timeline.scale) {
        if (key.x < 0.95 - 1e-3 || key.x > 1.05 + 1e-3 || key.y < 0.95 - 1e-3 || key.y > 1.05 + 1e-3) {
          throw new Error(`${name} ${bone} scale @ ${key.time}s (${key.x}, ${key.y}) outside 0.95..1.05`);
        }
      }
    }
  }
}

// --- shared poses -----------------------------------------------------------

/**
 * On her back, head to screen-left, face up. Pelvis −90 sends local +Y (the legs)
 * to the right. Legs stay nearly straight so the boots sit on the same line as the torso.
 */
const lying: PoseSpec = {
  pelvis: { rotate: -90, x: 8, y: 190 },
  torso: { rotate: 0, scale: [1, 1] },
  neck: -2,
  head: -6,
  thigh_near: 4,
  shin_near: 14,
  foot_near: 0,
  thigh_far: 0,
  shin_far: 12,
  foot_far: 0,
  upper_arm_near: -18,
  forearm_near: -22,
  hand_near: 0,
  upper_arm_far: 14,
  forearm_far: -16,
  hand_far: 0,
};

const defiant: PoseSpec = {
  pelvis: { rotate: 0, x: 0, y: 0 },
  torso: { rotate: -4, scale: [1, 1] },
  neck: -4,
  head: -14,
  thigh_near: -10,
  shin_near: 14,
  foot_near: 6,
  thigh_far: 16,
  shin_far: 12,
  foot_far: -8,
  upper_arm_near: -24,
  forearm_near: -108,
  hand_near: 0,
  upper_arm_far: -10,
  forearm_far: -96,
  hand_far: 0,
};

/**
 * Low four-point stance. Pelvis +75 pitches the shoulders down far enough for the
 * arms (shorter than the legs) to meet the ground with the knees. Head stays forward.
 */
const fours: PoseSpec = {
  pelvis: { rotate: 75, x: 0, y: 140 },
  torso: { rotate: 4, scale: [1, 1] },
  neck: 2,
  head: -10,
  thigh_near: -30,
  shin_near: 40,
  foot_near: -6,
  thigh_far: -36,
  shin_far: 46,
  foot_far: -4,
  upper_arm_near: -60,
  forearm_near: -10,
  hand_near: 0,
  upper_arm_far: -52,
  forearm_far: -4,
  hand_far: 0,
};

// --- clips ------------------------------------------------------------------

/** 0.6 s is the midpoint of 0.5–0.7. Footsteps at the contacts, same pattern as walk. */
function addRun(rig: RigApi, boot: number) {
  const duration = 0.6;
  const keys: Key[] = [];
  for (let frame = 0; frame <= 6; frame++) {
    const t = (frame / 6) * duration;
    const phase = (t / duration) * Math.PI * 2;
    const c = Math.cos(phase);
    const lift = Math.max(0, -Math.sin(phase - 0.5));
    keys.push({
      t,
      pose: {
        pelvis: { rotate: 0, x: 0, y: -20 * Math.abs(Math.sin(phase)) },
        torso: { rotate: 8 + 2 * Math.abs(Math.sin(phase)), scale: [1, 1] },
        neck: -2,
        head: -5,
        thigh_near: -32 * c,
        shin_near: 8 + 72 * lift,
        foot_near: Math.max(-35, Math.min(35, -10 * Math.sin(phase))),
        thigh_far: 32 * c,
        shin_far: 8 + 72 * Math.max(0, Math.sin(phase - 0.5)),
        foot_far: Math.max(-35, Math.min(35, 10 * Math.sin(phase))),
        upper_arm_near: 46 * c,
        forearm_near: -18 - 52 * Math.max(0, -c),
        hand_near: 0,
        upper_arm_far: -46 * c,
        forearm_far: -18 - 52 * Math.max(0, c),
        hand_far: 0,
      },
    });
  }
  writeClip(rig, "run", duration, keys, [
    { t: 0, name: "footstep" },
    { t: 0.3, name: "footstep" },
  ]);
  dropContacts(rig, "run", [0, 0.3, 0.6], ["foot_near", "foot_far"], boot);
  const flight = keys.map((key) => key.t).filter((t) => t !== 0 && t !== 0.3 && t !== 0.6);
  keepFeetUp(rig, "run", flight, boot);
}

/** Hover. The ground shadow is drawn by the game from height, not by this clip. */
function addFlyIdle(rig: RigApi) {
  const high: PoseSpec = {
    pelvis: { rotate: 0, x: 0, y: -150 },
    torso: { rotate: 2, scale: [1.012, 1.025] },
    neck: -2,
    head: -8,
    thigh_near: -18,
    shin_near: 58,
    foot_near: -12,
    thigh_far: 14,
    shin_far: 50,
    foot_far: -8,
    upper_arm_near: -42,
    forearm_near: -28,
    hand_near: -4,
    upper_arm_far: -24,
    forearm_far: -24,
    hand_far: 4,
  };
  const low: PoseSpec = {
    ...high,
    pelvis: { rotate: 0, x: 0, y: -132 },
    torso: { rotate: 3, scale: [1, 1] },
    head: -5,
    shin_near: 48,
    shin_far: 42,
    upper_arm_near: -34,
    upper_arm_far: -16,
  };
  writeClip(rig, "fly_idle", 2, [
    { t: 0, pose: low },
    { t: 1, pose: high },
    { t: 2, pose: low },
  ]);
}

/** 0.8 s flying stride. No footstep: the feet do not touch the ground. */
function addFlyMove(rig: RigApi) {
  const pose = (swap: boolean, y: number, torso: number): PoseSpec => ({
    pelvis: { rotate: 0, x: 0, y },
    torso: { rotate: torso, scale: [1, 1] },
    neck: -2,
    head: -4,
    thigh_near: swap ? 10 : 36,
    shin_near: swap ? 28 : 52,
    foot_near: -10,
    thigh_far: swap ? 40 : 8,
    shin_far: swap ? 56 : 26,
    foot_far: -8,
    upper_arm_near: swap ? 20 : 48,
    forearm_near: -18,
    hand_near: 0,
    upper_arm_far: swap ? 50 : 16,
    forearm_far: -16,
    hand_far: 0,
  });
  const trail = pose(false, -140, 8);
  writeClip(rig, "fly_move", 0.8, [
    { t: 0, pose: trail },
    { t: 0.4, pose: pose(true, -156, 10) },
    { t: 0.8, pose: trail },
  ]);
}

/** 0.8 s is the midpoint of 0.6–0.9. whoosh on the swing, hit on the extended leg, hold ~0.08 s. */
function addKick(rig: RigApi) {
  const stance: PoseSpec = {
    pelvis: { rotate: 0, x: 0, y: 0 },
    torso: { rotate: 4, scale: [1, 1] },
    neck: 0,
    head: -2,
    thigh_near: -16,
    shin_near: 18,
    foot_near: 2,
    thigh_far: 22,
    shin_far: 16,
    foot_far: -10,
    upper_arm_near: -30,
    forearm_near: -100,
    hand_near: 0,
    upper_arm_far: -16,
    forearm_far: -90,
    hand_far: 0,
  };
  writeClip(
    rig,
    "kick",
    0.8,
    [
      { t: 0, pose: stance, curve: "easeIn" },
      {
        t: 0.16,
        curve: "easeIn",
        pose: {
          ...stance,
          torso: { rotate: -10, scale: [1, 1] },
          head: 4,
          thigh_near: -74,
          shin_near: 108,
          foot_near: -16,
          thigh_far: 26,
          shin_far: 30,
          foot_far: -12,
          upper_arm_near: 24,
          forearm_near: -42,
          upper_arm_far: -38,
          forearm_far: -58,
        },
      },
      {
        t: 0.3,
        curve: "easeOut",
        pose: {
          ...stance,
          torso: { rotate: -16, scale: [1, 1] },
          neck: 3,
          head: 6,
          thigh_near: -102,
          shin_near: 34,
          foot_near: -4,
          upper_arm_near: 38,
          forearm_near: -26,
          upper_arm_far: -46,
          forearm_far: -34,
        },
      },
      {
        t: 0.38,
        curve: "easeOut",
        pose: {
          ...stance,
          torso: { rotate: -20, scale: [1, 1] },
          neck: 4,
          head: 8,
          thigh_near: -98,
          shin_near: 6,
          foot_near: 8,
          thigh_far: 20,
          shin_far: 18,
          foot_far: -8,
          upper_arm_near: 46,
          forearm_near: -20,
          upper_arm_far: -42,
          forearm_far: -28,
        },
      },
      {
        t: 0.46,
        pose: {
          ...stance,
          torso: { rotate: -18, scale: [1, 1] },
          neck: 6,
          head: 12,
          thigh_near: -96,
          shin_near: 8,
          foot_near: 6,
          thigh_far: 20,
          shin_far: 18,
          foot_far: -8,
          upper_arm_near: 40,
          forearm_near: -24,
          hand_near: -6,
          upper_arm_far: -36,
          forearm_far: -32,
        },
      },
      {
        t: 0.62,
        pose: {
          ...stance,
          torso: { rotate: -6, scale: [1, 1] },
          head: 2,
          thigh_near: -58,
          shin_near: 72,
          foot_near: -10,
          upper_arm_near: 8,
          forearm_near: -72,
          upper_arm_far: -22,
          forearm_far: -78,
        },
      },
      { t: 0.8, pose: stance },
    ],
    [
      { t: 0.3, name: "whoosh" },
      { t: 0.38, name: "hit" },
    ],
  );
  rig.plantBone("kick", { bone: "foot_far", root: "pelvis", axes: "xy" });
}

/**
 * 1.2 s is the midpoint of 0.8–1.5. One `cast` clip: the GDD puts the
 * per-heroine ultimate pose on the state machine, and does not name another clip.
 */
function addCast(rig: RigApi) {
  const ready: PoseSpec = {
    pelvis: { rotate: 0, x: 0, y: 0 },
    torso: { rotate: 3, scale: [1, 1] },
    neck: 0,
    head: -2,
    thigh_near: -14,
    shin_near: 16,
    foot_near: 4,
    thigh_far: 20,
    shin_far: 14,
    foot_far: -8,
    upper_arm_near: -20,
    forearm_near: -96,
    hand_near: 0,
    upper_arm_far: -10,
    forearm_far: -86,
    hand_far: 0,
  };
  writeClip(
    rig,
    "cast",
    1.2,
    [
      { t: 0, pose: ready, curve: "easeIn" },
      {
        t: 0.28,
        curve: "easeInOut",
        pose: {
          ...ready,
          torso: { rotate: -8, scale: [1, 1] },
          neck: 3,
          head: 6,
          shin_near: 28,
          shin_far: 24,
          upper_arm_near: 30,
          forearm_near: -48,
          upper_arm_far: 14,
          forearm_far: -40,
          pelvis: { rotate: 0, x: -4, y: 6 },
        },
      },
      {
        t: 0.55,
        curve: "easeIn",
        pose: {
          ...ready,
          torso: { rotate: 2, scale: [1, 1] },
          head: -2,
          upper_arm_near: -76,
          forearm_near: -118,
          upper_arm_far: -62,
          forearm_far: -108,
        },
      },
      {
        t: 0.75,
        curve: "easeOut",
        pose: {
          ...ready,
          torso: { rotate: 12, scale: [1, 1] },
          neck: -2,
          head: -4,
          thigh_near: -20,
          shin_near: 14,
          thigh_far: 22,
          shin_far: 18,
          upper_arm_near: -108,
          forearm_near: -6,
          upper_arm_far: -96,
          forearm_far: -8,
          pelvis: { rotate: 0, x: 8, y: 0 },
        },
      },
      {
        t: 0.86,
        pose: {
          ...ready,
          torso: { rotate: 10, scale: [1, 1] },
          head: 2,
          upper_arm_near: -104,
          forearm_near: -10,
          hand_near: -8,
          upper_arm_far: -90,
          forearm_far: -12,
          hand_far: 6,
          pelvis: { rotate: 0, x: 6, y: 0 },
        },
      },
      { t: 1.2, pose: ready },
    ],
    [{ t: 0.75, name: "cast" }],
  );
  rig.plantBone("cast", { bone: "foot_far", root: "pelvis", axes: "xy" });
}

/** 0.5 s. Recoil peaks at 0.1 s (3 frames) with easeOut. `hurt` is one frame after 0. */
function addHurt(rig: RigApi) {
  const stand: PoseSpec = {
    pelvis: { rotate: 0, x: 0, y: 0 },
    torso: { rotate: 0, scale: [1, 1] },
    neck: 0,
    head: 0,
    thigh_near: -12,
    shin_near: 10,
    foot_near: 4,
    thigh_far: 16,
    shin_far: 8,
    foot_far: -6,
    upper_arm_near: -8,
    forearm_near: -18,
    hand_near: 0,
    upper_arm_far: 6,
    forearm_far: -14,
    hand_far: 0,
  };
  writeClip(
    rig,
    "hurt",
    0.5,
    [
      { t: 0, pose: stand, curve: "easeOut" },
      {
        t: 0.1,
        curve: "easeIn",
        pose: {
          ...stand,
          pelvis: { rotate: 0, x: -12, y: 2 },
          torso: { rotate: -14, scale: [1, 1] },
          neck: -6,
          head: -12,
          foot_near: 8,
          foot_far: -18,
          thigh_near: 8,
          shin_near: 30,
          thigh_far: 28,
          shin_far: 18,
          upper_arm_near: -72,
          forearm_near: -22,
          upper_arm_far: -48,
          forearm_far: -18,
        },
      },
      { t: 0.5, pose: stand },
    ],
    [{ t: 0.033, name: "hurt" }],
  );
  rig.plantBone("hurt", { bone: "foot_far", root: "pelvis", axes: "y" });
}

/** 1.2 s is the midpoint of 0.8–1.5. Ends lying. Does not return to the setup pose. */
function addKo(rig: RigApi) {
  const stagger: PoseSpec = {
    pelvis: { rotate: 0, x: 0, y: 0 },
    torso: { rotate: -8, scale: [1, 1] },
    neck: -4,
    head: -10,
    thigh_near: -8,
    shin_near: 22,
    foot_near: 2,
    thigh_far: 18,
    shin_far: 16,
    foot_far: -6,
    upper_arm_near: 16,
    forearm_near: -36,
    hand_near: 0,
    upper_arm_far: 8,
    forearm_far: -28,
    hand_far: 0,
  };
  const down: PoseSpec = { ...lying };
  writeClip(rig, "ko", 1.2, [
    { t: 0, pose: stagger, curve: "easeIn" },
    {
      t: 0.22,
      curve: "easeIn",
      pose: {
        ...stagger,
        pelvis: { rotate: -16, x: -8, y: 18 },
        torso: { rotate: -16, scale: [1, 1] },
        head: -14,
        shin_near: 48,
        shin_far: 36,
        upper_arm_near: -24,
        forearm_near: -20,
        upper_arm_far: 22,
        forearm_far: -16,
      },
    },
    {
      t: 0.55,
      curve: "easeOut",
      pose: {
        ...lying,
        pelvis: { rotate: -48, x: -12, y: 70 },
        torso: { rotate: -6, scale: [1, 1] },
        head: -6,
        thigh_near: 4,
        shin_near: 36,
        thigh_far: -4,
        shin_far: 22,
      },
    },
    { t: 0.82, pose: down, curve: "easeOut" },
    {
      t: 0.96,
      pose: {
        ...down,
        pelvis: { rotate: -90, x: 6, y: 186 },
        shin_near: 22,
        shin_far: 18,
      },
    },
    { t: 1.2, pose: down },
  ]);
  // Horizontal body: the standing ankle line (-50) would leave the torso floating.
  dropContacts(rig, "ko", [0.82, 0.96, 1.2], ["head", "pelvis", "foot_near", "foot_far"], -18);
}

function addDownIdle(rig: RigApi) {
  const breathe: PoseSpec = {
    ...lying,
    torso: { rotate: 2, scale: [1.012, 1.024] },
    neck: -6,
    head: -12,
  };
  writeClip(rig, "down_idle", 2, [
    { t: 0, pose: lying },
    { t: 1, pose: breathe },
    { t: 2, pose: lying },
  ]);
  dropContacts(rig, "down_idle", [0, 1, 2], ["head", "pelvis", "foot_near", "foot_far"], -18);
}

/** 0.9 s is the midpoint of 0.8–1.0. Opposite arm and leg reach. */
function addCrawl(rig: RigApi, _boot: number) {
  const duration = 0.9;
  const keys: Key[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = (i / 6) * duration;
    const phase = (t / duration) * Math.PI * 2;
    const c = Math.cos(phase);
    keys.push({
      t,
      pose: {
        pelvis: { rotate: 75, x: 6 * Math.sin(phase), y: 140 },
        torso: { rotate: 4, scale: [1, 1] },
        neck: 2,
        head: -10,
        thigh_near: -30 - 16 * c,
        shin_near: 42 + 16 * Math.max(0, -c),
        foot_near: -6,
        thigh_far: -36 + 16 * c,
        shin_far: 46 + 16 * Math.max(0, c),
        foot_far: -4,
        upper_arm_near: -58 + 22 * c,
        forearm_near: -14,
        hand_near: 0,
        upper_arm_far: -50 - 22 * c,
        forearm_far: -8,
        hand_far: 0,
      },
    });
  }
  writeClip(rig, "crawl", duration, keys);
  dropContacts(rig, "crawl", keys.map((key) => key.t), ["shin_near", "shin_far", "hand_near", "hand_far"], -36);
}

function addAllFours(rig: RigApi, _boot: number) {
  const breathe: PoseSpec = {
    ...fours,
    torso: { rotate: 4, scale: [1.012, 1.022] },
    head: -16,
    neck: 2,
  };
  writeClip(rig, "all_fours", 2, [
    { t: 0, pose: fours },
    { t: 1, pose: breathe },
    { t: 2, pose: fours },
  ]);
  dropContacts(rig, "all_fours", [0, 1, 2], ["shin_near", "shin_far", "hand_near", "hand_far"], -36);
}

function addGrabStruggle(rig: RigApi, _boot: number) {
  const back: PoseSpec = {
    ...fours,
    pelvis: { rotate: 68, x: -10, y: 140 },
    head: 2,
    neck: 6,
    upper_arm_near: -28,
    forearm_near: -80,
    upper_arm_far: -18,
    forearm_far: -72,
  };
  const forth: PoseSpec = {
    ...fours,
    pelvis: { rotate: 80, x: 12, y: 140 },
    head: -16,
    neck: -2,
    upper_arm_near: -96,
    forearm_near: -24,
    upper_arm_far: -84,
    forearm_far: -18,
  };
  const shake: PoseSpec = {
    ...fours,
    pelvis: { rotate: 72, x: -6, y: 140 },
    head: 8,
    neck: 8,
    upper_arm_near: -40,
    forearm_near: -55,
    upper_arm_far: -88,
    forearm_far: -30,
  };
  writeClip(rig, "grab_struggle", 0.8, [
    { t: 0, pose: fours },
    { t: 0.2, pose: back, curve: "easeIn" },
    { t: 0.4, pose: forth, curve: "easeOut" },
    { t: 0.6, pose: shake },
    { t: 0.8, pose: fours },
  ]);
  dropContacts(rig, "grab_struggle", [0, 0.2, 0.4, 0.6, 0.8], ["shin_near", "shin_far", "hand_near", "hand_far"], -36);
}

/**
 * The duration column says "em cena" and the only number is about 4.8 s.
 * The clip is that long, loops, and stays in place: the container is what the winner drags.
 */
function addDrag(rig: RigApi, _boot: number) {
  const duration = 4.8;
  const keys: Key[] = [];
  const step = 0.2;
  for (let t = 0; t <= duration + 1e-6; t += step) {
    const time = Math.min(duration, Math.round(t * 1000) / 1000);
    const sway = Math.sin((time / duration) * Math.PI * 12);
    keys.push({
      t: time,
      pose: {
        ...lying,
        pelvis: { rotate: -90, x: 8 + 8 * sway, y: 190 },
        torso: { rotate: 3 * sway, scale: [1, 1] },
        head: -6 + 4 * sway,
        thigh_near: -36 + 8 * sway,
        shin_near: 72,
        foot_near: 6,
        thigh_far: 2,
        shin_far: 14,
        foot_far: 0,
        upper_arm_near: -30,
        forearm_near: -18,
        upper_arm_far: 18 + 6 * sway,
        forearm_far: -14,
      },
    });
    if (time === duration) break;
  }
  writeClip(rig, "drag", duration, keys);
  dropContacts(
    rig,
    "drag",
    keys.map((key) => key.t),
    ["head", "pelvis", "foot_far"],
    -18,
  );
}

function addCaptiveIdle(rig: RigApi) {
  const breathe: PoseSpec = {
    ...defiant,
    pelvis: { rotate: 0, x: 1, y: -1.5 },
    torso: { rotate: -3, scale: [1.012, 1.025] },
    head: -16,
    neck: -6,
    upper_arm_near: -20,
    upper_arm_far: -6,
  };
  writeClip(rig, "captive_idle", 2, [
    { t: 0, pose: defiant },
    { t: 1, pose: breathe },
    { t: 2, pose: defiant },
  ]);
}

export default ((rig) => {
  rig.use("side");
  const boot = bootY(rig);
  addRun(rig, boot);
  addFlyIdle(rig);
  addFlyMove(rig);
  addKick(rig);
  addCast(rig);
  addHurt(rig);
  addKo(rig);
  addDownIdle(rig);
  addCrawl(rig, boot);
  addAllFours(rig, boot);
  addGrabStruggle(rig, boot);
  addDrag(rig, boot);
  addCaptiveIdle(rig);
  for (const name of [
    "run",
    "fly_idle",
    "fly_move",
    "kick",
    "cast",
    "hurt",
    "ko",
    "down_idle",
    "crawl",
    "all_fours",
    "grab_struggle",
    "drag",
    "captive_idle",
  ]) {
    assertLimits(rig, name);
  }
}) satisfies RigScript;
