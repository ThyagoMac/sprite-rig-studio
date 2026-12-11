/**
 * Energy states on slot colour timelines (UltraPrincess): her `orb` and `eyes` slots hold white glow art, tinted by the
 * slot colour - BLUE = charged (the setup colour), RED = weak/drained, PINK = continuous drain (weak but alive).
 *
 * The side-catalog clips were written for Justice and know nothing about the orb, so this keys it for them:
 *   - `hurt`: flash to red on the hit and recover to the setup colour,
 *   - `ko`, `down_idle`, `captive_idle`, `grab_struggle`, `drag`: drained (red) for the whole clip,
 *   - `crawl`, `all_fours`: continuous drain (pink, pulsing).
 * Clips that already key a glow slot's colour (hand-made, e.g. the base `hurt`, `punch`, `drained_idle`) are left alone,
 * and views without the slots are skipped, so the script is safe on every sample.
 *
 *   pnpm rig apply apps/demo-game/public/princess/character.rig.json examples/scripts/energy-states.ts
 */
import type { RigApi, RigScript, ViewApi } from "../../packages/rig-cli/src/api";

const GLOW = ["orb", "eyes"];
const RED = "ff4848ff";
const PINK = "ff80d8ff";
const PINK_DIM = "c0589fff";
const DRAINED = ["ko", "down_idle", "captive_idle", "grab_struggle", "drag"];
const DRAIN = ["crawl", "all_fours"];

function keyClip(v: ViewApi, anim: string, slot: string) {
  const a = v.animation(anim);
  const d = a.duration;
  const setup = v.slot(slot).color;
  if (anim === "hurt") {
    v.keySlot(anim, slot, "color", 0, setup);
    v.keySlot(anim, slot, "color", Math.min(d, v.f(1)), RED);
    v.keySlot(anim, slot, "color", Math.min(d, d * 0.55), RED, "easeInOut");
    v.keySlot(anim, slot, "color", d, setup);
  } else if (DRAINED.includes(anim)) {
    v.keySlot(anim, slot, "color", 0, RED);
    v.keySlot(anim, slot, "color", d, RED);
  } else if (DRAIN.includes(anim)) {
    v.keySlot(anim, slot, "color", 0, PINK, "easeInOut");
    v.keySlot(anim, slot, "color", d / 2, PINK_DIM, "easeInOut");
    v.keySlot(anim, slot, "color", d, PINK);
  }
}

export default ((rig: RigApi) => {
  for (const viewName of rig.viewNames) {
    const v = rig.view(viewName);
    const slots = new Set(v.listSlots().map((s) => s.name));
    const anims = new Set(v.listAnimations().map((a) => a.name));
    for (const slot of GLOW) {
      if (!slots.has(slot)) continue;
      for (const anim of ["hurt", ...DRAINED, ...DRAIN]) {
        if (!anims.has(anim)) continue;
        if (v.animation(anim).slots?.[slot]?.color?.length) continue; // hand-keyed already
        keyClip(v, anim, slot);
      }
    }
  }
}) satisfies RigScript;
