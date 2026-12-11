/**
 * Builds the sample characters from samples-src/<id> (Justice, Thrust Girl, She-Wolf, Viúva Ametista and UltraPrincess):
 *  - apps/editor/public/samples/<id>.srproj.json   (editor project, images embedded)
 *  - apps/demo-game/public/<id>/{character.rig.json, atlas.json, atlas.png}  (export bundle)
 *
 * Run: pnpm sample   (also re-applies the example scripts, see scripts/apply-examples.ts)
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";
import {
  FORMAT_VERSION,
  makeAtlasData,
  packAtlas,
  parseCharacter,
  rigFromPartsJson,
  serializeExport,
  usedRegionNames,
  type CharacterData,
  type EditorProjectFile,
  type PartsJson,
  type RigViewData,
} from "../packages/rig-core/src/core";
import { AnimBuilder, E, FPS } from "./sample-anim";
import { thrustAnimations } from "./thrust-animations";
import { shewolfAnimations } from "./shewolf-animations";
import { widowAnimations } from "./widow-animations";
import { princessAnimations } from "./princess-animations";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const VIEWS = ["front", "side", "back"] as const;
type Images = Record<string, { png: PNG; buf: Buffer }>;

// ---------- load parts ----------
function loadViews(id: string): { views: Record<string, RigViewData>; images: Images } {
  const src = join(ROOT, "samples-src", id);
  const images: Images = {};
  const views: Record<string, RigViewData> = {};
  for (const v of VIEWS) {
    const parts = JSON.parse(readFileSync(join(src, v, "parts.json"), "utf8")) as PartsJson;
    const sizes: Record<string, { width: number; height: number }> = {};
    for (const f of readdirSync(join(src, v, "parts"))) {
      if (!f.endsWith(".png")) continue;
      const buf = readFileSync(join(src, v, "parts", f));
      const png = PNG.sync.read(buf);
      const name = f.replace(/\.png$/, "");
      images[`${v}/${name}`] = { png, buf };
      sizes[name] = { width: png.width, height: png.height };
    }
    views[v] = rigFromPartsJson(parts, { pathPrefix: v, imageSizes: sizes });
  }
  return { views, images };
}

// ---------- JUSTICE animations ----------
// ---------- FRONT / BACK ----------
function idleFrontBack(view: RigViewData, mirror: 1 | -1) {
  // 2 s breathing loop: chest expands, shoulders lift, arms sway outwards.
  return new AnimBuilder(view, 2)
    .scale("torso", [[0, 1, 1, E], [30, 1.012, 1.025, E], [60, 1, 1]])
    .move("pelvis", [[0, 0, 0, E], [30, 0, -1.5, E], [60, 0, 0]])
    .rot("upper_arm_L", [[0, 0, E], [30, 3 * mirror, E], [60, 0]])
    .rot("upper_arm_R", [[0, 0, E], [30, -3 * mirror, E], [60, 0]])
    .rot("forearm_L", [[0, 0, E], [30, 2 * mirror, E], [60, 0]])
    .rot("forearm_R", [[0, 0, E], [30, -2 * mirror, E], [60, 0]])
    .rot("head", [[0, 0, E], [30, -1.5, E], [60, 0]])
    .done();
}

function jumpFront(view: RigViewData) {
  // 0.9 s: crouch -> takeoff -> air (arms up) -> land -> recover.
  return new AnimBuilder(view, 0.9)
    .move("pelvis", [[0, 0, 0, "easeOut"], [6, 0, 22, "easeOut"], [9, 0, -20, "easeOut"], [15, 0, -120, "easeIn"], [21, 0, 0, "easeOut"], [23, 0, 16, E], [27, 0, 0]])
    .rot("thigh_L", [[0, 0], [6, 12], [9, -2], [15, 10], [21, 0], [23, 10, E], [27, 0]])
    .rot("thigh_R", [[0, 0], [6, -12], [9, 2], [15, -10], [21, 0], [23, -10, E], [27, 0]])
    .rot("shin_L", [[0, 0], [6, -22], [9, 0], [15, -18], [21, 0], [23, -18, E], [27, 0]])
    .rot("shin_R", [[0, 0], [6, 22], [9, 0], [15, 18], [21, 0], [23, 18, E], [27, 0]])
    .rot("foot_L", [[0, 0], [6, 10], [9, 0], [15, 8], [21, 0], [23, 8, E], [27, 0]])
    .rot("foot_R", [[0, 0], [6, -10], [9, 0], [15, -8], [21, 0], [23, -8, E], [27, 0]])
    .rot("upper_arm_L", [[0, 0], [6, -15], [9, 60, "easeOut"], [15, 145, "easeIn"], [21, 40], [23, 10, E], [27, 0]])
    .rot("upper_arm_R", [[0, 0], [6, 15], [9, -60, "easeOut"], [15, -145, "easeIn"], [21, -40], [23, -10, E], [27, 0]])
    .rot("forearm_L", [[0, 0], [9, 10], [15, 15], [21, 5], [27, 0]])
    .rot("forearm_R", [[0, 0], [9, -10], [15, -15], [21, -5], [27, 0]])
    .rot("head", [[0, 0], [6, 0], [15, -4], [21, 0], [27, 0]])
    .event(9, "takeoff")
    .event(21, "land")
    .done();
}

function hurtFront(view: RigViewData) {
  // 0.5 s: knocked back, red flash on every slot, recover.
  const b = new AnimBuilder(view, 0.5)
    .move("pelvis", [[0, 0, 0, "easeOut"], [3, -14, 4, E], [15, 0, 0]])
    .rot("torso", [[0, 0, "easeOut"], [3, -7, E], [15, 0]])
    .rot("head", [[0, 0, "easeOut"], [3, -12, E], [9, 3, E], [15, 0]])
    .rot("upper_arm_L", [[0, 0, "easeOut"], [3, 35, E], [15, 0]])
    .rot("upper_arm_R", [[0, 0, "easeOut"], [3, -30, E], [15, 0]])
    .rot("forearm_L", [[0, 0, "easeOut"], [3, 25, E], [15, 0]])
    .rot("forearm_R", [[0, 0, "easeOut"], [3, -25, E], [15, 0]])
    .event(0, "hurt");
  for (const s of view.slots) b.color(s.name, [[0, "ffffffff"], [2, "ff7070ff"], [6, "ff9090ff"], [10, "ffffffff"]]);
  return b.done();
}

// ---------- SIDE (facing right) ----------
function idleSide(view: RigViewData) {
  return new AnimBuilder(view, 2)
    .scale("torso", [[0, 1, 1, E], [30, 1.015, 1.025, E], [60, 1, 1]])
    .move("pelvis", [[0, 0, 0, E], [30, 0, -1.5, E], [60, 0, 0]])
    .rot("upper_arm_near", [[0, 0, E], [30, -3, E], [60, 0]])
    .rot("upper_arm_far", [[0, 0, E], [30, 3, E], [60, 0]])
    .rot("forearm_near", [[0, 0, E], [30, -3, E], [60, 0]])
    .rot("head", [[0, 0, E], [30, -1.5, E], [60, 0]])
    .done();
}

function walkSide(view: RigViewData) {
  // 0.8 s loop (24 frames), keys every 2 frames sampled from a procedural gait.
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
  // Arms swing opposite to the legs (positive = backward).
  b.rotLocal("upper_arm_near", frames.map((fr) => [fr, 16 * Math.cos(ph(fr))]));
  b.rotLocal("forearm_near", frames.map((fr) => [fr, -8 - 14 * Math.max(0, -Math.cos(ph(fr)))]));
  b.rotLocal("upper_arm_far", frames.map((fr) => [fr, -16 * Math.cos(ph(fr))]));
  b.rotLocal("forearm_far", frames.map((fr) => [fr, -8 - 14 * Math.max(0, Math.cos(ph(fr)))]));
  // Body bob: highest on passing poses, lowest on contacts.
  b.move("pelvis", frames.map((fr) => [fr, 0, -6 * Math.abs(Math.sin(ph(fr)))]));
  b.rot("torso", frames.map((fr) => [fr, 3 + 1 * Math.abs(Math.sin(ph(fr)))]));
  b.rot("head", frames.map((fr) => [fr, -2]));
  b.event(0, "footstep").event(12, "footstep");
  return b.done();
}

function punchSide(view: RigViewData) {
  // 0.6 s (18 frames): guard -> wind-up -> jab (event "hit") -> hold -> back to guard.
  const g = { ua: -25, fa: -105 }; // guard: fist near the chin
  return new AnimBuilder(view, 0.6)
    .rotLocal("upper_arm_near", [[0, g.ua, E], [4, 15, "easeIn"], [7, -88, "easeOut"], [10, -86, E], [18, g.ua]])
    .rotLocal("forearm_near", [[0, g.fa, E], [4, -120, "easeIn"], [7, -2, "easeOut"], [10, -4, E], [18, g.fa]])
    .rotLocal("hand_near", [[0, 0], [7, 0], [18, 0]])
    .rotLocal("upper_arm_far", [[0, -35, E], [4, -30, E], [7, -45, E], [18, -35]])
    .rotLocal("forearm_far", [[0, -100, E], [7, -110, E], [18, -100]])
    .rot("torso", [[0, 2, E], [4, -5, "easeIn"], [7, 9, "easeOut"], [10, 8, E], [18, 2]])
    .rot("head", [[0, -2, E], [4, 3, "easeIn"], [7, -6, E], [18, -2]])
    .move("pelvis", [[0, 0, 0, E], [4, -6, 2, "easeIn"], [7, 10, 2, "easeOut"], [10, 9, 2, E], [18, 0, 0]])
    .event(7, "hit")
    .done();
}

function jumpSide(view: RigViewData) {
  return new AnimBuilder(view, 0.9)
    .move("pelvis", [[0, 0, 0, "easeOut"], [6, 0, 24, "easeOut"], [9, 4, -20, "easeOut"], [15, 8, -125, "easeIn"], [21, 0, 0, "easeOut"], [23, 0, 18, E], [27, 0, 0]])
    .rotLocal("thigh_near", [[0, -16.7], [6, -55], [9, -10], [15, -70], [21, -20], [23, -50, E], [27, -16.7]])
    .rotLocal("shin_near", [[0, 1.1], [6, 75], [9, 5], [15, 95], [21, 10], [23, 70, E], [27, 1.1]])
    .rotLocal("foot_near", [[0, 15.6], [6, -20], [9, 10], [15, -10], [21, 10], [23, -20, E], [27, 15.6]])
    .rotLocal("thigh_far", [[0, 21.9], [6, -25], [9, 20], [15, -45], [21, 10], [23, -30, E], [27, 21.9]])
    .rotLocal("shin_far", [[0, -2.7], [6, 70], [9, 5], [15, 90], [21, 10], [23, 65, E], [27, -2.7]])
    .rotLocal("foot_far", [[0, -19.2], [6, -45], [9, -20], [15, -40], [21, -20], [23, -35, E], [27, -19.2]])
    .rotLocal("upper_arm_near", [[0, 12.9], [6, 40], [9, -120, "easeOut"], [15, -160, "easeIn"], [21, -40], [23, 20, E], [27, 12.9]])
    .rotLocal("upper_arm_far", [[0, -23.6], [6, 35], [9, -110, "easeOut"], [15, -150, "easeIn"], [21, -50], [23, 10, E], [27, -23.6]])
    .rot("torso", [[0, 0], [6, 14], [9, -2], [15, 4], [21, 8], [23, 14, E], [27, 0]])
    .rot("head", [[0, 0], [6, -10], [9, 0], [15, -2], [21, -4], [23, -10, E], [27, 0]])
    .event(9, "takeoff")
    .event(21, "land")
    .done();
}

function justiceAnimations(views: Record<string, RigViewData>) {
  views.front!.animations = { idle: idleFrontBack(views.front!, 1), jump: jumpFront(views.front!), hurt: hurtFront(views.front!) };
  views.side!.animations = { idle: idleSide(views.side!), walk: walkSide(views.side!), punch: punchSide(views.side!), jump: jumpSide(views.side!) };
  views.back!.animations = { idle: idleFrontBack(views.back!, 1) };
}

// ---------- output ----------
function writeSample(id: string, name: string, views: Record<string, RigViewData>, images: Images) {
  const character: CharacterData = parseCharacter({
    formatVersion: FORMAT_VERSION,
    name,
    fps: FPS,
    atlas: "atlas.json",
    defaultView: "side",
    views,
  });

  // editor project
  const project: EditorProjectFile = {
    kind: "sprite-rig-studio-project",
    formatVersion: 1,
    character,
    images: Object.fromEntries(Object.entries(images).map(([k, v]) => [k, "data:image/png;base64," + v.buf.toString("base64")])),
  };
  const editorOut = join(ROOT, "apps/editor/public/samples");
  mkdirSync(editorOut, { recursive: true });
  writeFileSync(join(editorOut, `${id}.srproj.json`), JSON.stringify(project));

  // export bundle (atlas)
  const names = usedRegionNames(character);
  const pack = packAtlas(names.map((n) => ({ name: n, w: images[n]!.png.width, h: images[n]!.png.height })));
  const atlasPng = new PNG({ width: pack.width, height: pack.height });
  atlasPng.data.fill(0);
  for (const n of names) {
    const r = pack.regions[n]!;
    PNG.bitblt(images[n]!.png, atlasPng, 0, 0, r.w, r.h, r.x, r.y);
  }
  const atlas = makeAtlasData(pack);
  const files = serializeExport(character, atlas);
  const gameOut = join(ROOT, "apps/demo-game/public", id);
  mkdirSync(gameOut, { recursive: true });
  for (const [file, text] of Object.entries(files)) writeFileSync(join(gameOut, file), text);
  writeFileSync(join(gameOut, "atlas.png"), PNG.sync.write(atlasPng));

  console.log(`${name} sample: ${Object.keys(views).length} views, ${names.length} regions, atlas ${pack.width}x${pack.height}`);
  for (const [v, d] of Object.entries(views)) console.log(`  ${v}: ${d.skeleton.bones.length} bones, animations: ${Object.keys(d.animations).join(", ")}`);
}

const SAMPLES: { id: string; name: string; animate: (views: Record<string, RigViewData>) => void }[] = [
  { id: "justice", name: "Justice", animate: justiceAnimations },
  { id: "thrust", name: "Thrust Girl", animate: thrustAnimations },
  { id: "shewolf", name: "She-Wolf", animate: shewolfAnimations },
  { id: "widow", name: "Viúva Ametista", animate: widowAnimations },
  { id: "princess", name: "UltraPrincess", animate: princessAnimations },
];
for (const sample of SAMPLES) {
  const { views, images } = loadViews(sample.id);
  sample.animate(views);
  writeSample(sample.id, sample.name, views, images);
}
