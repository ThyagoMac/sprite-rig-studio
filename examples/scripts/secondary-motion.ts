/**
 * Procedural follow-through for "hanging" bones (Thrust Girl's `hair` and `sash`, Viúva Ametista's `hair` -> `hair_mid`
 * -> `hair_tip` chain and UltraPrincess's `braid` -> `braid_mid` -> `braid_tip` chain, handled link by link in list
 * order) and for She-Wolf's upright, stiff `ear_*` bones (no gravity, small clamp, negative swing because the tip points up).
 *
 * For every animation of every view that has a hanging bone but NO keys on it yet (for example `spin_kick` or the
 * side-catalog clips, which were written for Justice), this keys the bone every 2 frames so that it:
 *   - lags behind its parent's rotation (`lag` seconds) and is pulled back toward hanging straight (`gravity`),
 *   - swings back when its pivot accelerates sideways (tip trails the motion).
 * Loops (first pose == last pose) are sampled cyclically so they stay seamless. Animations that already key the bone
 * are left alone, so hand-made secondary motion always wins. Bones that do not exist in a view are skipped.
 *
 *   pnpm rig apply apps/demo-game/public/thrust/character.rig.json examples/scripts/secondary-motion.ts
 */
import type { RigApi, RigScript, ViewApi } from "../../packages/rig-cli/src/api";

interface Hanging {
  bone: string;
  /** Delay of the follow-through (s). */
  lag: number;
  /** 0 = rotates rigidly with the parent, 1 = always hangs straight down. */
  gravity: number;
  /** Degrees per (unit/s^2) of sideways pivot acceleration (negative for parts that point up). */
  swing: number;
  /** Clamp of the resulting local offset (deg). */
  max: number;
}

const HANGING: Hanging[] = [
  { bone: "hair", lag: 0.1, gravity: 0.35, swing: 0.0012, max: 10 },
  // Viúva Ametista: the links of her long hair chain (after `hair`, so each link follows the one above)
  { bone: "hair_mid", lag: 0.12, gravity: 0.45, swing: 0.0018, max: 10 },
  { bone: "hair_tip", lag: 0.14, gravity: 0.5, swing: 0.0024, max: 12 },
  // UltraPrincess: her single braid, a heavier rope than loose hair (each link follows the one above)
  { bone: "braid", lag: 0.1, gravity: 0.4, swing: 0.0016, max: 10 },
  { bone: "braid_mid", lag: 0.12, gravity: 0.45, swing: 0.002, max: 12 },
  { bone: "braid_tip", lag: 0.14, gravity: 0.5, swing: 0.0026, max: 14 },
  { bone: "sash", lag: 0.12, gravity: 0.55, swing: 0.002, max: 18 },
  // She-Wolf: cartilage-stiff ears, a short lag and a few degrees of wobble at most
  { bone: "ear_L", lag: 0.06, gravity: 0, swing: -0.0006, max: 7 },
  { bone: "ear_R", lag: 0.06, gravity: 0, swing: -0.0006, max: 7 },
  { bone: "ear_near", lag: 0.06, gravity: 0, swing: -0.0006, max: 7 },
  { bone: "ear_far", lag: 0.06, gravity: 0, swing: -0.0006, max: 7 },
];

function addFollowThrough(v: ViewApi, anim: string, h: Hanging) {
  const a = v.animation(anim);
  const parent = v.bone(h.bone).parent!;
  const d = a.duration;
  const step = v.f(2);
  const n = Math.max(1, Math.round(d / step));
  const times = Array.from({ length: n + 1 }, (_, i) => Math.min(d, i * (d / n)));

  const setup = v.boneWorld(parent);
  const at = (t: number) => v.boneWorld(parent, { animation: anim, time: t });
  const first = at(0);
  const last = at(d);
  const loop = Math.abs(first.rotation - last.rotation) < 0.5 && Math.hypot(first.x - last.x, first.y - last.y) < 0.5;
  const wrap = (t: number) => (loop ? ((t % d) + d) % d : Math.max(0, Math.min(d, t)));
  const rot = (t: number) => at(wrap(t)).rotation - setup.rotation;
  const x = (t: number) => at(wrap(t)).x;
  const dt = v.f(1);
  const accel = (t: number) => (x(t + dt) - 2 * x(t) + x(t - dt)) / (dt * dt);

  const values = times.map((t) => {
    // world angle the hanging part wants: the parent's angle `lag` ago, partly pulled back to vertical
    const wanted = (1 - h.gravity) * rot(t - h.lag);
    let local = wanted - rot(t);
    // sideways acceleration of the pivot, a bit late: the tip trails behind (+ = tip moves to -x)
    local += h.swing * (0.5 * accel(t - h.lag) + 0.5 * accel(t - h.lag * 0.5));
    return Math.max(-h.max, Math.min(h.max, local));
  });
  if (loop) values[values.length - 1] = values[0]!;
  times.forEach((t, i) => v.key(anim, h.bone, "rotate", t, Math.round(values[i]! * 100) / 100));
}

export default ((rig: RigApi) => {
  for (const viewName of rig.viewNames) {
    const v = rig.view(viewName);
    const bones = new Set(v.listBones().map((b) => b.name));
    for (const h of HANGING) {
      if (!bones.has(h.bone)) continue;
      for (const info of v.listAnimations()) {
        if (info.bones.includes(h.bone)) continue; // hand-keyed already
        addFollowThrough(v, info.name, h);
      }
    }
  }
}) satisfies RigScript;
