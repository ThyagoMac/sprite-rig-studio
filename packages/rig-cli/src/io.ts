/**
 * Loading / saving of the three file kinds the CLI understands:
 *  - "rig":     character.rig.json (+ atlas.json + atlas.png next to it)
 *  - "zip":     export bundle (character.rig.json + atlas.json + atlas.png)
 *  - "project": editor project (*.srproj.json, images embedded as data URLs)
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { loadImage, type Image } from "@napi-rs/canvas";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  EXPORT_FILES,
  validateAtlas,
  validateCharacterDetailed,
  formatIssue,
  type AtlasData,
  type CharacterData,
  type Issue,
} from "@sprite-rig/rig-core/core";

export type FileKind = "rig" | "zip" | "project";

/** A drawable region: a rectangle of a source image. */
export interface RegionImage {
  image: Image;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface Loaded {
  kind: FileKind;
  /** Absolute path that was opened (resolved file, not a directory). */
  path: string;
  /** Raw (unvalidated) character JSON. Use validate() for the typed, checked version. */
  raw: unknown;
  character: CharacterData;
  /** Atlas data when available (rig / zip). */
  atlas?: AtlasData;
  /** Raw bytes of atlas.png when available. */
  atlasPng?: Uint8Array;
  /** Embedded images (project only): region name -> PNG bytes. */
  projectImages?: Record<string, string>;
  /** Extra zip entries preserved on save. */
  zipEntries?: Record<string, Uint8Array>;
  /** Issues found while loading (missing atlas, etc.). */
  loadIssues: { errors: Issue[]; warnings: Issue[] };
  /** Whole project JSON when kind = project. */
  projectJson?: Record<string, unknown>;
}

export class CliError extends Error {}

/** Relative paths are resolved from where the user ran `pnpm rig` (INIT_CWD), not from the repo root. */
export function userPath(p: string): string {
  return resolve(process.env.INIT_CWD ?? process.cwd(), p);
}

export function detectKind(path: string): FileKind {
  const l = path.toLowerCase();
  if (l.endsWith(".zip")) return "zip";
  if (l.endsWith(".srproj.json") || l.endsWith(".srproj")) return "project";
  return "rig";
}

function resolveInput(input: string): string {
  const p = userPath(input);
  if (!existsSync(p)) throw new CliError(`File not found: ${p}`);
  if (statSync(p).isDirectory()) {
    const f = readdirSync(p).find((n) => n.endsWith(".rig.json"));
    if (!f) throw new CliError(`No *.rig.json file found in directory ${p}`);
    return join(p, f);
  }
  return p;
}

function parseJson(text: string, what: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new CliError(`${what} is not valid JSON: ${e instanceof Error ? e.message : e}`);
  }
}

export function loadFile(input: string): Loaded {
  const path = resolveInput(input);
  const kind = detectKind(path);
  const loadIssues = { errors: [] as Issue[], warnings: [] as Issue[] };
  const bytes = readFileSync(path);

  if (kind === "project") {
    const json = parseJson(strFromU8(bytes), basename(path)) as Record<string, unknown>;
    if (json.kind !== "sprite-rig-studio-project") throw new CliError(`${basename(path)} is not a Sprite Rig Studio project (missing kind: "sprite-rig-studio-project")`);
    return {
      kind,
      path,
      raw: json.character,
      character: json.character as CharacterData,
      projectImages: (json.images ?? {}) as Record<string, string>,
      projectJson: json,
      loadIssues,
    };
  }

  if (kind === "zip") {
    let all: Record<string, Uint8Array>;
    try {
      all = unzipSync(new Uint8Array(bytes));
    } catch (e) {
      throw new CliError(`${basename(path)} is not a valid zip: ${e instanceof Error ? e.message : e}`);
    }
    const entries: Record<string, Uint8Array> = {};
    for (const [n, d] of Object.entries(all)) entries[n.split("/").pop()!] = d;
    const rigName = Object.keys(entries).find((n) => n.endsWith(".rig.json"));
    if (!rigName) throw new CliError(`No *.rig.json inside ${basename(path)} (found: ${Object.keys(entries).join(", ") || "nothing"})`);
    const raw = parseJson(strFromU8(entries[rigName]!), rigName);
    const out: Loaded = { kind, path, raw, character: raw as CharacterData, loadIssues, zipEntries: entries };
    const atlasName = ((raw as { atlas?: string }).atlas ?? EXPORT_FILES.atlas).split("/").pop()!;
    attachAtlas(out, entries[atlasName] ? strFromU8(entries[atlasName]!) : undefined, atlasName, (img) => entries[img.split("/").pop()!]);
    return out;
  }

  const raw = parseJson(strFromU8(bytes), basename(path));
  const out: Loaded = { kind, path, raw, character: raw as CharacterData, loadIssues };
  const atlasRel = (raw as { atlas?: string }).atlas ?? EXPORT_FILES.atlas;
  const atlasPath = resolve(dirname(path), atlasRel);
  attachAtlas(out, existsSync(atlasPath) ? readFileSync(atlasPath, "utf8") : undefined, atlasRel, (img) => {
    const p = resolve(dirname(atlasPath), img);
    return existsSync(p) ? new Uint8Array(readFileSync(p)) : undefined;
  });
  return out;
}

function attachAtlas(out: Loaded, atlasText: string | undefined, atlasName: string, readImage: (name: string) => Uint8Array | undefined): void {
  if (atlasText === undefined) {
    out.loadIssues.warnings.push({ path: "atlas", message: `atlas file "${atlasName}" not found next to the character file (rendering and atlas checks are unavailable)` });
    return;
  }
  const res = validateAtlas(parseJson(atlasText, atlasName));
  if (!res.ok) {
    for (const e of res.errors) out.loadIssues.errors.push({ path: `${atlasName}`, message: e });
    return;
  }
  out.atlas = res.data;
  const png = readImage(res.data.image);
  if (!png) out.loadIssues.warnings.push({ path: "atlas.image", message: `atlas image "${res.data.image}" not found (rendering is unavailable)` });
  else out.atlasPng = png;
}

export interface ValidationReport {
  ok: boolean;
  errors: Issue[];
  warnings: Issue[];
}

/** Schema + semantic validation, plus atlas / image coverage checks. */
export function validateLoaded(l: Loaded): ValidationReport & { character?: CharacterData } {
  const r = validateCharacterDetailed(l.raw);
  const errors = [...l.loadIssues.errors, ...r.errors];
  const warnings = [...l.loadIssues.warnings, ...r.warnings];
  if (r.ok && r.data) {
    const needed = new Map<string, string>();
    for (const [vn, view] of Object.entries(r.data.views))
      for (const [sn, skin] of Object.entries(view.skins))
        for (const [slot, atts] of Object.entries(skin))
          for (const [an, att] of Object.entries(atts)) if (!needed.has(att.path)) needed.set(att.path, `views.${vn}.skins.${sn}.${slot}.${an}.path`);
    const have = l.kind === "project" ? new Set(Object.keys(l.projectImages ?? {})) : l.atlas ? new Set(Object.keys(l.atlas.regions)) : null;
    if (have) {
      for (const [region, path] of needed)
        if (!have.has(region)) errors.push({ path, message: `region "${region}" is missing from ${l.kind === "project" ? "the project images" : "the atlas"}` });
    }
  }
  return { ok: errors.length === 0, errors, warnings, character: r.data };
}

/** Validates and returns a checked character, or throws CliError listing the problems. */
export function requireValid(l: Loaded): CharacterData {
  const r = validateLoaded(l);
  if (!r.ok || !r.character) throw new CliError(`${basename(l.path)} is invalid:\n${r.errors.slice(0, 30).map((e) => `  - ${formatIssue(e)}`).join("\n")}`);
  return r.character;
}

/** Builds the drawable regions of a loaded file. */
export async function loadRegions(l: Loaded): Promise<Map<string, RegionImage>> {
  const map = new Map<string, RegionImage>();
  if (l.kind === "project") {
    for (const [name, url] of Object.entries(l.projectImages ?? {})) {
      const b64 = url.slice(url.indexOf(",") + 1);
      const image = await loadImage(Buffer.from(b64, "base64"));
      map.set(name, { image, sx: 0, sy: 0, sw: image.width, sh: image.height });
    }
    return map;
  }
  if (!l.atlas || !l.atlasPng) throw new CliError("Rendering needs the atlas image (atlas.json + atlas.png next to the .rig.json, or inside the zip).");
  const image = await loadImage(Buffer.from(l.atlasPng));
  for (const [name, r] of Object.entries(l.atlas.regions)) map.set(name, { image, sx: r.x, sy: r.y, sw: r.w, sh: r.h });
  return map;
}

/** Writes `character` back in the same kind of file (or the kind implied by `outPath`). */
export function saveLoaded(l: Loaded, character: CharacterData, outPath?: string): { path: string; kind: FileKind } {
  const out = outPath ? userPath(outPath) : l.path;
  const kind = outPath ? detectKind(out) : l.kind;
  mkdirSync(dirname(out), { recursive: true });
  const rigText = JSON.stringify({ ...character, atlas: character.atlas || EXPORT_FILES.atlas }, null, 2);
  if (kind === "project") {
    if (l.kind !== "project") throw new CliError("Writing a .srproj.json from a rig/zip input is not supported (the project embeds source images). Use the editor: open the file and press Ctrl+S.");
    writeFileSync(out, JSON.stringify({ ...l.projectJson, character }));
    return { path: out, kind };
  }
  if (kind === "zip") {
    const atlasName = EXPORT_FILES.atlas;
    if (l.kind === "project") throw new CliError("Writing a zip from a project input is not supported; use the editor's Export (Ctrl+E).");
    const entries: Record<string, Uint8Array> = { ...(l.zipEntries ?? {}) };
    if (l.kind === "rig") {
      if (!l.atlas || !l.atlasPng) throw new CliError("Cannot build a zip: atlas.json / atlas.png were not found next to the input.");
      entries[atlasName] = strToU8(JSON.stringify({ ...l.atlas, image: EXPORT_FILES.image }, null, 2));
      entries[EXPORT_FILES.image] = l.atlasPng;
    }
    for (const n of Object.keys(entries)) if (n.endsWith(".rig.json")) delete entries[n];
    const rigName = l.kind === "zip" ? Object.keys(l.zipEntries ?? {}).find((n) => n.endsWith(".rig.json"))! : EXPORT_FILES.character;
    const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = { [rigName]: strToU8(rigText) };
    for (const [n, d] of Object.entries(entries)) files[n] = n.endsWith(".png") ? [d, { level: 0 }] : d;
    writeFileSync(out, zipSync(files as Parameters<typeof zipSync>[0]));
    return { path: out, kind };
  }
  // rig.json
  writeFileSync(out, rigText);
  if (l.kind !== "project" && (resolve(dirname(out)) !== resolve(dirname(l.path)))) {
    // Writing next to a different folder: copy the atlas so the file stays loadable.
    if (l.atlas && l.atlasPng) {
      const atlasRel = (character.atlas || EXPORT_FILES.atlas).split("/").pop()!;
      writeFileSync(join(dirname(out), atlasRel), JSON.stringify({ ...l.atlas, image: l.atlas.image }, null, 2));
      writeFileSync(join(dirname(out), l.atlas.image.split("/").pop()!), l.atlasPng);
    }
  }
  return { path: out, kind };
}
