/**
 * Adds a "spin_kick" animation (0.8 s, `hit` event at 0.4 s) to the SIDE view of the Justice sample.
 *
 *   pnpm rig apply apps/demo-game/public/justice/character.rig.json examples/scripts/spin-kick.ts
 *   pnpm rig render apps/demo-game/public/justice/character.rig.json spin_kick --view side --scale 0.5
 *
 * Side view faces RIGHT (+x). Rotation is in degrees, + = clockwise, so a leg swinging FORWARD has a NEGATIVE
 * rotation. All numbers below are ABSOLUTE local rotations (`absolute: true`); 0 = the bone points straight down
 * (limbs) / straight up (torso, head) relative to its parent.
 */
import type { PoseSpec, RigScript } from "../../packages/rig-cli/src/api";

const NAME = "spin_kick";

// Fighting stance. Also used as the first and last pose so the move returns to where it started.
const stance: PoseSpec = {
  torso: { rotate: 4, scale: [1, 1] },
  head: { rotate: -2, scale: [1, 1] },
  thigh_near: -14, shin_near: 14, foot_near: 0,
  thigh_far: 16, shin_far: 8, foot_far: -24,
  upper_arm_near: -25, forearm_near: -105, hand_near: 0,
  upper_arm_far: -35, forearm_far: -100, hand_far: 0,
};

export default ((rig) => {
  rig.use("side");
  rig.addAnimation(NAME, { duration: 0.8, overwrite: true });

  rig.poses(
    NAME,
    {
      // 1) stance
      0: stance,
      // 2) wind-up: crouch, body twists away (narrower torso = turning), kicking knee chambers
      0.16: {
        pelvis: { rotate: 6 },
        torso: { rotate: 12, scale: [0.85, 1] },
        head: { rotate: -6, scale: [0.95, 1] },
        thigh_near: -52, shin_near: 96, foot_near: -24,
        thigh_far: 24, shin_far: 30, foot_far: -54,
        upper_arm_near: 30, forearm_near: -50, hand_near: 0,
        upper_arm_far: -60, forearm_far: -70, hand_far: 0,
      },
      // 3) spin: back to the opponent (narrowest), leg whips up, arms open for balance
      0.3: {
        pelvis: { rotate: -4 },
        torso: { rotate: -2, scale: [0.55, 1] },
        head: { rotate: 0, scale: [0.8, 1] },
        thigh_near: -80, shin_near: 118, foot_near: -42,
        thigh_far: 10, shin_far: 8, foot_far: -18,
        upper_arm_near: 98, forearm_near: -14, hand_near: 0,
        upper_arm_far: -96, forearm_far: -16, hand_far: 0,
      },
      // 4) impact: facing the target again, leg fully extended at chest height, torso leans back
      0.4: {
        pelvis: { rotate: -8 },
        torso: { rotate: -26, scale: [1, 1] },
        head: { rotate: 14, scale: [1, 1] },
        thigh_near: -94, shin_near: 0, foot_near: 4,
        thigh_far: 6, shin_far: 4, foot_far: -10,
        upper_arm_near: 62, forearm_near: -22, hand_near: 0,
        upper_arm_far: -66, forearm_far: -34, hand_far: 0,
      },
      // 5) follow-through: knee folds back
      0.52: {
        pelvis: { rotate: -2 },
        torso: { rotate: -8, scale: [0.9, 1] },
        head: { rotate: 4, scale: [0.95, 1] },
        thigh_near: -58, shin_near: 88, foot_near: -28,
        thigh_far: 14, shin_far: 18, foot_far: -32,
        upper_arm_near: 20, forearm_near: -70, hand_near: 0,
        upper_arm_far: -45, forearm_far: -90, hand_far: 0,
      },
      // 6) land
      0.66: {
        pelvis: { rotate: 3 },
        torso: { rotate: 9, scale: [1, 1] },
        head: { rotate: -4, scale: [1, 1] },
        thigh_near: -26, shin_near: 34, foot_near: -8,
        thigh_far: 20, shin_far: 20, foot_far: -40,
        upper_arm_near: -15, forearm_near: -90, hand_near: 0,
        upper_arm_far: -32, forearm_far: -96, hand_far: 0,
      },
      // 7) back to the stance
      0.8: stance,
    },
    { absolute: true, curve: "easeInOut" },
  );

  // The root rotation of the pelvis lives in the same table above; keep the supporting foot glued to the ground.
  rig.plantBone(NAME, { bone: "foot_far", root: "pelvis", axes: "xy" });

  rig.addEvent(NAME, 0.3, "whoosh");
  rig.addEvent(NAME, 0.4, "hit", { int: 12 });
  rig.addEvent(NAME, 0.66, "land");
}) satisfies RigScript;
