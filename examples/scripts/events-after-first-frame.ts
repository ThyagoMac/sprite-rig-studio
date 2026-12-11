/**
 * Moves every event that sits before frame 1 to frame 1 (1/fps s). A clip that is mixed in or restarted can skip
 * an event placed exactly at 0 s, so the Thrust Girl sample keeps all events at least one frame in.
 *
 *   pnpm rig apply apps/demo-game/public/thrust/character.rig.json examples/scripts/events-after-first-frame.ts
 */
import type { RigApi, RigScript } from "../../packages/rig-cli/src/api";

export default ((rig: RigApi) => {
  for (const viewName of rig.viewNames) {
    const v = rig.view(viewName);
    const first = Math.round(v.f(1) * 10000) / 10000;
    for (const info of v.listAnimations()) {
      const a = v.animation(info.name);
      for (const e of a.events ?? []) if (e.time < first) e.time = Math.min(first, a.duration);
      a.events?.sort((x, y) => x.time - y.time);
    }
  }
}) satisfies RigScript;
