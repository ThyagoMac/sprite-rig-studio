import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { formatIssue, validateCharacterDetailed, type CharacterData } from "@sprite-rig/rig-core/core";
import { RigApi, type RigScript } from "./api";
import { CliError, loadFile, loadRegions, requireValid, saveLoaded, userPath, validateLoaded, type Loaded } from "./io";
import { canvasToPng, encodeGif, makeContactSheet, renderFrames, sampleTimes } from "./render";

export type Out = (line: string) => void;

// ------------------------------------------------------------------ info
export function infoText(l: Loaded, character: CharacterData): string {
  const lines: string[] = [];
  lines.push(`${character.name}  (${l.kind}: ${basename(l.path)}, formatVersion ${character.formatVersion}, ${character.fps} fps, default view "${character.defaultView}")`);
  if (l.atlas) lines.push(`atlas: ${l.atlas.image} ${l.atlas.width}x${l.atlas.height}, ${Object.keys(l.atlas.regions).length} regions`);
  for (const [vn, view] of Object.entries(character.views)) {
    lines.push("", `VIEW ${vn}${vn === character.defaultView ? " (default)" : ""}: ${view.skeleton.bones.length} bones, ${view.slots.length} slots, ${Object.keys(view.animations).length} animations, skins: ${Object.keys(view.skins).join(", ")}`);
    lines.push("  bones (name  local x,y  rot  [len]; slots in <>):");
    const walk = (parent: string | null, depth: number) => {
      for (const b of view.skeleton.bones.filter((x) => x.parent === parent)) {
        const slots = view.slots.filter((s) => s.bone === b.name).map((s) => s.name);
        lines.push(`  ${"  ".repeat(depth)}${b.name}  (${b.x}, ${b.y})  rot ${b.rotation}${b.scaleX !== 1 || b.scaleY !== 1 ? `  scale ${b.scaleX},${b.scaleY}` : ""}  [${b.length}]${slots.length ? `  <${slots.join(", ")}>` : ""}`);
        walk(b.name, depth + 1);
      }
    };
    walk(null, 0);
    lines.push(`  draw order (back -> front): ${view.slots.map((s) => s.name).join(", ")}`);
    lines.push("  animations:");
    for (const [an, a] of Object.entries(view.animations)) {
      const ev = (a.events ?? []).map((e) => `${e.name}@${e.time}`).join(", ");
      const bones = Object.keys(a.bones ?? {});
      lines.push(`    ${an}: ${a.duration}s (${Math.round(a.duration * character.fps)} frames), ${bones.length} animated bones${a.slots ? `, ${Object.keys(a.slots).length} slots` : ""}${ev ? `, events: ${ev}` : ""}`);
    }
    if (!Object.keys(view.animations).length) lines.push("    (none)");
  }
  return lines.join("\n");
}

export function cmdInfo(file: string, flags: { json?: boolean }, out: Out): number {
  const l = loadFile(file);
  const character = requireValid(l);
  if (flags.json) {
    out(JSON.stringify({ name: character.name, fps: character.fps, defaultView: character.defaultView, views: Object.fromEntries(Object.entries(character.views).map(([vn, v]) => [vn, {
      bones: v.skeleton.bones.map((b) => ({ name: b.name, parent: b.parent, x: b.x, y: b.y, rotation: b.rotation, length: b.length })),
      slots: v.slots.map((s) => ({ name: s.name, bone: s.bone, attachment: s.attachment })),
      animations: Object.fromEntries(Object.entries(v.animations).map(([n, a]) => [n, { duration: a.duration, bones: Object.keys(a.bones ?? {}), events: a.events ?? [] }])),
    }])) }, null, 2));
  } else out(infoText(l, character));
  return 0;
}

// ------------------------------------------------------------------ validate
export function cmdValidate(file: string, flags: { json?: boolean; strict?: boolean }, out: Out): number {
  let l: Loaded;
  try {
    l = loadFile(file);
  } catch (e) {
    if (!(e instanceof CliError)) throw e;
    if (flags.json) out(JSON.stringify({ ok: false, file, errors: [{ path: "(file)", message: e.message }], warnings: [] }, null, 2));
    else out(`ERROR ${e.message}`);
    return 1;
  }
  const r = validateLoaded(l);
  const fail = !r.ok || (flags.strict && r.warnings.length > 0);
  if (flags.json) {
    out(JSON.stringify({ ok: !fail, file: l.path, kind: l.kind, errors: r.errors, warnings: r.warnings }, null, 2));
    return fail ? 1 : 0;
  }
  for (const e of r.errors) out(`ERROR   ${formatIssue(e)}`);
  for (const w of r.warnings) out(`WARNING ${formatIssue(w)}`);
  out(r.ok ? `OK: ${basename(l.path)} is valid (${r.errors.length} errors, ${r.warnings.length} warnings)` : `INVALID: ${r.errors.length} error(s), ${r.warnings.length} warning(s) in ${basename(l.path)}`);
  return fail ? 1 : 0;
}

// ------------------------------------------------------------------ render
export interface RenderFlags {
  view?: string;
  out?: string;
  format?: string;
  fps?: string;
  scale?: string;
  bones?: boolean;
  onion?: boolean;
  pose?: string;
  cols?: string;
  bg?: string;
  "no-label"?: boolean;
  "include-end"?: boolean;
  "onion-count"?: string;
  "onion-step"?: string;
  json?: boolean;
}

const num = (v: string | undefined, name: string, def: number): number => {
  if (v === undefined) return def;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 && name !== "pose") throw new CliError(`--${name} expects a positive number, got "${v}"`);
  return n;
};

export async function cmdRender(file: string, animation: string, flags: RenderFlags, out: Out): Promise<number> {
  const l = loadFile(file);
  const character = requireValid(l);
  const regions = await loadRegions(l);
  const formats = (flags.format ?? (flags.pose !== undefined ? "png" : "gif,png-sheet")).split(",").map((f) => f.trim());
  for (const f of formats) if (!["gif", "png-sheet", "frames", "png"].includes(f)) throw new CliError(`Unknown --format "${f}". Use gif, png-sheet, frames (comma separated).`);
  const fps = num(flags.fps, "fps", 12);
  const base = {
    view: flags.view,
    animation,
    fps,
    scale: num(flags.scale, "scale", 1),
    bones: !!flags.bones,
    onion: !!flags.onion,
    onionCount: flags["onion-count"] ? num(flags["onion-count"], "onion-count", 2) : undefined,
    onionStep: flags["onion-step"] ? num(flags["onion-step"], "onion-step", 1) : undefined,
    background: flags.bg,
    includeEnd: !!flags["include-end"],
    label: !flags["no-label"],
  };
  const stemRaw = flags.out ? userPath(flags.out) : userPath(`${animation}_${flags.view ?? character.defaultView}`);
  const stem = stemRaw.replace(/\.(gif|png)$/i, "");
  const written: { path: string; kind: string }[] = [];
  const write = (path: string, data: Uint8Array | Buffer, kind: string) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
    written.push({ path, kind });
  };

  if (flags.pose !== undefined) {
    const t = Number(flags.pose);
    if (!Number.isFinite(t) || t < 0) throw new CliError(`--pose expects a time in seconds >= 0, got "${flags.pose}"`);
    const r = renderFrames(character, regions, { ...base, times: [t] });
    const path = /\.png$/i.test(stemRaw) ? stemRaw : `${stem}_t${t}.png`;
    write(path, canvasToPng(r.frames[0]!), "png");
    return report(out, flags, written, { width: r.width, height: r.height, frames: 1, times: r.times });
  }

  const r = renderFrames(character, regions, base);
  const multi = formats.length > 1;
  for (const f of formats) {
    if (f === "gif") write(`${stem}.gif`, encodeGif(r), "gif");
    if (f === "png-sheet" || f === "png") {
      const sheet = makeContactSheet(r, { cols: flags.cols ? num(flags.cols, "cols", 6) : undefined });
      write(multi || /\.gif$/i.test(stemRaw) || !/\.png$/i.test(stemRaw) ? `${stem}.sheet.png` : stemRaw, canvasToPng(sheet), "contact-sheet");
    }
    if (f === "frames")
      r.frames.forEach((c, i) => write(join(`${stem}_frames`, `frame_${String(i).padStart(3, "0")}.png`), canvasToPng(c), "frame"));
  }
  return report(out, flags, written, { width: r.width, height: r.height, frames: r.frames.length, times: r.times, events: r.events });
}

function report(out: Out, flags: { json?: boolean }, written: { path: string; kind: string }[], info: Record<string, unknown>): number {
  if (flags.json) out(JSON.stringify({ ok: true, files: written, ...info }, null, 2));
  else {
    const frames = info.frames as number;
    out(`Rendered ${frames} frame(s) of ${info.width}x${info.height}px`);
    const grouped = new Map<string, string[]>();
    for (const w of written) grouped.set(w.kind, [...(grouped.get(w.kind) ?? []), w.path]);
    for (const [kind, paths] of grouped) out(`  ${kind}: ${paths.length > 3 ? `${paths[0]} ... (${paths.length} files)` : paths.join(", ")}`);
  }
  return 0;
}

// ------------------------------------------------------------------ apply
export async function runScript(character: CharacterData, scriptPath: string): Promise<void> {
  if (!existsSync(scriptPath)) throw new CliError(`Script not found: ${scriptPath}`);
  const url = pathToFileURL(scriptPath).href;
  let mod: { default?: unknown; run?: unknown };
  try {
    mod = (await import(url)) as typeof mod;
  } catch (e) {
    throw new CliError(`Could not load script ${scriptPath}: ${e instanceof Error ? e.stack ?? e.message : e}`);
  }
  const fn = (mod.default ?? mod.run) as RigScript | undefined;
  if (typeof fn !== "function") throw new CliError(`Script ${basename(scriptPath)} must export a function: export default (rig) => { ... }`);
  const api = new RigApi(character);
  try {
    await fn(api);
  } catch (e) {
    throw new CliError(`Script failed: ${e instanceof Error ? e.message : e}`);
  }
}

function summarize(before: CharacterData, after: CharacterData): string[] {
  const lines: string[] = [];
  for (const [vn, v] of Object.entries(after.views)) {
    const b = before.views[vn];
    for (const [an, a] of Object.entries(v.animations)) {
      const old = b?.animations[an];
      if (!old) lines.push(`  + ${vn}/${an}: new, ${a.duration}s, ${Object.keys(a.bones ?? {}).length} bones, ${(a.events ?? []).length} events`);
      else if (JSON.stringify(old) !== JSON.stringify(a)) lines.push(`  ~ ${vn}/${an}: changed (${old.duration}s -> ${a.duration}s)`);
    }
    for (const an of Object.keys(b?.animations ?? {})) if (!v.animations[an]) lines.push(`  - ${vn}/${an}: removed`);
    if (b && JSON.stringify(b.skeleton) !== JSON.stringify(v.skeleton)) lines.push(`  ~ ${vn}: skeleton changed`);
    if (b && JSON.stringify([b.slots, b.skins]) !== JSON.stringify([v.slots, v.skins])) lines.push(`  ~ ${vn}: slots/skins changed`);
  }
  for (const vn of Object.keys(before.views)) if (!after.views[vn]) lines.push(`  - view ${vn}: removed`);
  return lines.length ? lines : ["  (no changes)"];
}

export async function cmdApply(file: string, script: string, flags: { out?: string; "dry-run"?: boolean }, out: Out): Promise<number> {
  const l = loadFile(file);
  const original = requireValid(l);
  const working = JSON.parse(JSON.stringify(original)) as CharacterData;
  await runScript(working, userPath(script));
  const check = validateCharacterDetailed(working);
  const regionProblems = validateLoaded({ ...l, raw: working, character: working });
  if (!check.ok || !regionProblems.ok) {
    out(`Script result is invalid, nothing written:`);
    for (const e of [...check.errors, ...regionProblems.errors.filter((e) => !check.errors.some((c) => c.path === e.path && c.message === e.message))].slice(0, 40)) out(`  ERROR ${formatIssue(e)}`);
    return 1;
  }
  for (const w of check.warnings) out(`  WARNING ${formatIssue(w)}`);
  out(`Changes:`);
  for (const line of summarize(original, working)) out(line);
  if (flags["dry-run"]) {
    out("Dry run: nothing written.");
    return 0;
  }
  const saved = saveLoaded(l, working, flags.out);
  out(`Wrote ${saved.path} (${saved.kind}). Validated OK.`);
  return 0;
}

export { sampleTimes, extname };
