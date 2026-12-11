/**
 * Second half of `pnpm sample`: re-applies the example scripts to the generated sample files
 * (editor project + demo-game export of each character). Order matters: later scripts see earlier results.
 */
import { cmdApply } from "../packages/rig-cli/src/commands";

const TARGETS: Record<string, string[]> = {
  justice: ["apps/demo-game/public/justice/character.rig.json", "apps/editor/public/samples/justice.srproj.json"],
  thrust: ["apps/demo-game/public/thrust/character.rig.json", "apps/editor/public/samples/thrust.srproj.json"],
  shewolf: ["apps/demo-game/public/shewolf/character.rig.json", "apps/editor/public/samples/shewolf.srproj.json"],
  widow: ["apps/demo-game/public/widow/character.rig.json", "apps/editor/public/samples/widow.srproj.json"],
  princess: ["apps/demo-game/public/princess/character.rig.json", "apps/editor/public/samples/princess.srproj.json"],
};
const SCRIPTS: Record<string, string[]> = {
  justice: ["examples/scripts/spin-kick.ts", "examples/scripts/side-catalog.ts"],
  // Same side clips as Justice, then procedural hair/sash follow-through for every clip without a hand-made one,
  // then every event moved to >= frame 1.
  thrust: ["examples/scripts/spin-kick.ts", "examples/scripts/side-catalog.ts", "examples/scripts/secondary-motion.ts", "examples/scripts/events-after-first-frame.ts"],
  // Same as Thrust Girl; secondary-motion.ts gives her ears follow-through in the clips without hand-made ear keys.
  shewolf: ["examples/scripts/spin-kick.ts", "examples/scripts/side-catalog.ts", "examples/scripts/secondary-motion.ts", "examples/scripts/events-after-first-frame.ts"],
  // Same again; secondary-motion.ts drives her hair chain (hair -> hair_mid -> hair_tip) in every clip.
  widow: ["examples/scripts/spin-kick.ts", "examples/scripts/side-catalog.ts", "examples/scripts/secondary-motion.ts", "examples/scripts/events-after-first-frame.ts"],
  // Same again, plus energy-states.ts: orb/eye colours (red = drained, pink = continuous drain) for the side-catalog clips.
  princess: [
    "examples/scripts/spin-kick.ts",
    "examples/scripts/side-catalog.ts",
    "examples/scripts/secondary-motion.ts",
    "examples/scripts/energy-states.ts",
    "examples/scripts/events-after-first-frame.ts",
  ],
};

let failed = 0;
for (const [id, files] of Object.entries(TARGETS)) {
  for (const file of files) {
    for (const script of SCRIPTS[id]!) {
      console.log(`apply ${script} -> ${file}`);
      failed += await cmdApply(file, script, {}, (line) => console.log(line));
    }
  }
}
if (failed) process.exit(1);
