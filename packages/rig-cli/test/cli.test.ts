import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadImage } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { cmdApply, cmdRender, cmdValidate } from "../src/commands";
import { RigApi } from "../src/api";
import { countGifFrames, encodeGif, makeContactSheet, renderFrames, sampleTimes } from "../src/render";
import { loadFile, loadRegions, requireValid, validateLoaded } from "../src/io";

const SAMPLE = join(__dirname, "../../../apps/demo-game/public/justice");

function workdir(): string {
  const dir = mkdtempSync(join(tmpdir(), "rig-cli-"));
  cpSync(SAMPLE, dir, { recursive: true });
  return dir;
}
const capture = () => {
  const lines: string[] = [];
  return { lines, out: (l: string) => void lines.push(l) };
};

describe("validate", () => {
  it("accepts the sample (rig.json, folder)", () => {
    const c = capture();
    expect(cmdValidate(join(SAMPLE, "character.rig.json"), {}, c.out)).toBe(0);
    expect(c.lines.join("\n")).toContain("OK:");
  });

  it("reports JSON paths with actionable messages and a non-zero exit code", () => {
    const dir = workdir();
    const file = join(dir, "character.rig.json");
    const ch = JSON.parse(readFileSync(file, "utf8"));
    const walk = ch.views.side.animations.walk;
    walk.bones.thigh_near.rotate[3].time = 0.9; // > duration 0.8 (and unsorted)
    walk.bones["thigh_nera"] = { rotate: [{ time: 0, value: 1 }] }; // typo
    ch.views.side.slots[0].bone = "missing_bone";
    writeFileSync(file, JSON.stringify(ch));
    const c = capture();
    expect(cmdValidate(file, {}, c.out)).toBe(1);
    const text = c.lines.join("\n");
    expect(text).toContain("views.side.animations.walk.bones.thigh_near.rotate[3]: time 0.9 > duration 0.8");
    expect(text).toContain('views.side.animations.walk.bones.thigh_nera: unknown bone "thigh_nera" (did you mean "thigh_near"?)');
    expect(text).toContain('views.side.slots[0].bone: unknown bone "missing_bone"');

    const j = capture();
    expect(cmdValidate(file, { json: true }, j.out)).toBe(1);
    const parsed = JSON.parse(j.lines.join("\n"));
    expect(parsed.ok).toBe(false);
    expect(parsed.errors[0]).toHaveProperty("path");
    expect(parsed.errors[0]).toHaveProperty("message");
  });

  it("reports a missing file instead of crashing", () => {
    const c = capture();
    expect(cmdValidate(join(tmpdir(), "does-not-exist.rig.json"), { json: true }, c.out)).toBe(1);
    expect(JSON.parse(c.lines.join("\n")).ok).toBe(false);
  });
});

describe("apply", () => {
  const script = `export default (rig) => {
    rig.use("side");
    rig.addAnimation("wave", { duration: 0.5 });
    rig.poses("wave", { 0: { upper_arm_near: 0 }, 0.25: { upper_arm_near: -100 }, 0.5: { upper_arm_near: 0 } });
    rig.addEvent("wave", 0.25, "hit");
  };`;

  it("keeps the file valid and round-trips through rig.json -> zip -> render", async () => {
    const dir = workdir();
    const file = join(dir, "character.rig.json");
    writeFileSync(join(dir, "wave.mjs"), script);
    const c = capture();
    expect(await cmdApply(file, join(dir, "wave.mjs"), {}, c.out)).toBe(0);
    expect(validateLoaded(loadFile(file)).ok).toBe(true);
    expect(requireValid(loadFile(file)).views.side!.animations.wave!.events![0]!.name).toBe("hit");

    const zip = join(dir, "out.zip");
    await expect(cmdApply(file, join(dir, "wave.mjs"), { out: zip }, c.out)).rejects.toThrow(/already exists/); // no silent overwrite
    writeFileSync(join(dir, "wave2.mjs"), script.replaceAll('"wave"', '"wave2"'));
    expect(await cmdApply(file, join(dir, "wave2.mjs"), { out: zip }, c.out)).toBe(0);
    const loaded = loadFile(zip);
    expect(loaded.kind).toBe("zip");
    const report = validateLoaded(loaded);
    expect(report.errors).toEqual([]);
    const ch = requireValid(loaded);
    expect(Object.keys(ch.views.side!.animations)).toContain("wave2");
    expect(Object.keys(ch.views.side!.animations)).toContain("walk"); // untouched
    const r = renderFrames(ch, await loadRegions(loaded), { animation: "wave2", view: "side", scale: 0.25, fps: 10 });
    expect(r.frames.length).toBe(5);
  });

  it("dry-run writes nothing and an invalid result is rejected", async () => {
    const dir = workdir();
    const file = join(dir, "character.rig.json");
    const before = readFileSync(file, "utf8");
    writeFileSync(join(dir, "ok.mjs"), script);
    expect(await cmdApply(file, join(dir, "ok.mjs"), { "dry-run": true }, () => {})).toBe(0);
    expect(readFileSync(file, "utf8")).toBe(before);

    // Directly corrupts the data (bypassing the helper checks) -> validation must block the write.
    writeFileSync(join(dir, "bad.mjs"), `export default (rig) => { rig.use("side"); rig.addAnimation("bad", { duration: 1 }); rig.data.animations.bad.bones = { ghost: { rotate: [{ time: 2, value: 1 }] } }; };`);
    const c = capture();
    expect(await cmdApply(file, join(dir, "bad.mjs"), {}, c.out)).toBe(1);
    expect(c.lines.join("\n")).toContain("unknown bone");
    expect(readFileSync(file, "utf8")).toBe(before);
  });

  it("helper API: key checks, mirror, plantBone, closeLoop", () => {
    const rig = new RigApi(structuredClone(requireValid(loadFile(join(SAMPLE, "character.rig.json")))));
    rig.use("front");
    rig.addAnimation("t", { duration: 1 });
    expect(() => rig.key("t", "head", "rotate", 2, 5)).toThrow(/> duration/);
    expect(() => rig.key("t", "nope", "rotate", 0, 5)).toThrow(/Unknown bone/);
    rig.key("t", "upper_arm_L", "rotate", 0, 10);
    rig.key("t", "upper_arm_L", "rotate", 0.5, 40, "easeOut");
    rig.key("t", "upper_arm_L", "rotate", 0.5, 45); // replaces the key at the same time
    expect(rig.animation("t").bones!.upper_arm_L!.rotate).toEqual([{ time: 0, value: 10 }, { time: 0.5, value: 45 }]);
    rig.mirrorAnimation("t", "t_mirror");
    expect(rig.animation("t_mirror").bones!.upper_arm_R!.rotate![1]!.value).toBe(-45);
    rig.closeLoop("t");
    expect(rig.animation("t").bones!.upper_arm_L!.rotate!.at(-1)).toEqual({ time: 1, value: 10 });
    rig.pose("t", 0.5, { thigh_L: -60, pelvis: { y: 30 } });
    rig.plantBone("t", { bone: "foot_R", root: "pelvis", axes: "y" });
    const foot = rig.boneWorld("foot_R", { animation: "t", time: 0.5 });
    expect(foot.y).toBeCloseTo(rig.boneWorld("foot_R").y, 1);
  });
});

describe("render", () => {
  it("produces the expected frame count, size, contact sheet and gif", async () => {
    const loaded = loadFile(join(SAMPLE, "character.rig.json"));
    const ch = requireValid(loaded);
    const regions = await loadRegions(loaded);
    expect(sampleTimes(0.8, 12)).toHaveLength(10);
    expect(sampleTimes(0.8, 12, true)).toHaveLength(11);
    const r = renderFrames(ch, regions, { animation: "walk", view: "side", fps: 12, scale: 0.25 });
    expect(r.frames).toHaveLength(10);
    expect(r.frames[0]!.width).toBe(r.width);
    expect(r.width).toBeGreaterThan(40);
    expect(r.height).toBeGreaterThan(100);
    const sheet = makeContactSheet(r, { cols: 5 });
    expect(sheet.width).toBeGreaterThanOrEqual(5 * r.width);
    expect(sheet.height).toBeGreaterThanOrEqual(2 * r.height);
    expect(countGifFrames(encodeGif(r))).toBe(10);
    // the frames are not blank and not all identical (the walk moves)
    const px = (i: number) => r.frames[i]!.getContext("2d").getImageData(0, 0, r.width, r.height).data;
    expect(Buffer.from(px(0)).equals(Buffer.from(px(3)))).toBe(false);
  });

  it("CLI render writes gif + sheet + single pose png", async () => {
    const dir = mkdtempSync(join(tmpdir(), "rig-render-"));
    const file = join(SAMPLE, "character.rig.json");
    const c = capture();
    expect(await cmdRender(file, "punch", { view: "side", out: join(dir, "p"), scale: "0.25", fps: "10" }, c.out)).toBe(0);
    expect(existsSync(join(dir, "p.gif"))).toBe(true);
    const sheet = await loadImage(join(dir, "p.sheet.png"));
    expect(sheet.width).toBeGreaterThan(100);
    expect(await cmdRender(file, "punch", { view: "side", out: join(dir, "single"), scale: "0.25", pose: "0.2333" }, c.out)).toBe(0);
    expect(existsSync(join(dir, "single_t0.2333.png"))).toBe(true);
    await expect(cmdRender(file, "nope", { view: "side", out: join(dir, "x") }, c.out)).rejects.toThrow(/not found/);
  });
});
