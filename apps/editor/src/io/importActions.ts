import { rigFromPartsJson, type PartsJson } from "@sprite-rig/rig-core/core";
import { addImageSlot, uniqueName } from "../state/ops";
import { currentView, editor } from "../state/store";
import type { ImageAsset } from "../state/types";
import { importBundle } from "./bundle";
import { baseName, fileToImageAsset } from "./files";
import { projectToDoc } from "./project";

const isPng = (f: File) => /\.png$/i.test(f.name) || f.type === "image/png";

/** Routes dropped / picked files to the right importer. */
export async function handleFiles(files: File[]): Promise<void> {
  const s = editor();
  try {
    const parts = files.find((f) => /parts\.json$/i.test(f.name));
    const zip = files.find((f) => /\.zip$/i.test(f.name));
    const rig = files.find((f) => /\.rig\.json$/i.test(f.name));
    const project = files.find((f) => /\.json$/i.test(f.name) && f !== parts && f !== rig && !/atlas\.json$/i.test(f.name));
    if (zip || rig) {
      const doc = await importBundle(files);
      s.loadDoc(doc, `Imported export bundle "${doc.character.name}"`);
      return;
    }
    if (parts) return await importPartsJson(parts, files.filter(isPng));
    if (project) {
      const doc = await projectToDoc(JSON.parse(await project.text()));
      s.loadDoc(doc, `Opened ${project.name}`);
      return;
    }
    const pngs = files.filter(isPng);
    if (pngs.length) return await importPngs(pngs);
    s.setStatus("Nothing to import (expected PNG, parts.json, .srproj.json or an export .zip)");
  } catch (e) {
    console.error(e);
    s.setStatus(`Import failed: ${e instanceof Error ? e.message : String(e)}`);
    alert(`Import failed:\n${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Adds PNGs as images and creates one slot per image on the selected bone (or root). */
export async function importPngs(files: File[]): Promise<void> {
  const s = editor();
  const assets: [string, ImageAsset][] = [];
  for (const f of files) assets.push([baseName(f.name), await fileToImageAsset(f)]);
  const view = currentView(s);
  const bone =
    s.selection?.type === "bone" ? s.selection.name : s.selection?.type === "slot" ? view.slots.find((x) => x.name === s.selection!.name)!.bone : view.skeleton.bones[0]!.name;
  let last = "";
  s.commit((d) => {
    let offset = 0;
    for (const [name, asset] of assets) {
      const key = uniqueName(`${s.view}/${name}`, Object.keys(d.images));
      d.images[key] = asset;
      last = addImageSlot(d, s.view, bone, key, { x: offset, y: -asset.height / 2 });
      offset += 12;
    }
  }, `Imported ${assets.length} image(s) onto bone "${bone}"`);
  if (last) s.set({ selection: { type: "slot", name: last } });
}

/** Creates (or replaces) a view from a parts.json + its PNG files. */
export async function importPartsJson(partsFile: File, pngs: File[]): Promise<void> {
  const s = editor();
  const json = JSON.parse(await partsFile.text()) as PartsJson & { view?: string };
  if (!Array.isArray(json.parts)) throw new Error("parts.json has no 'parts' array");
  const byName = new Map(pngs.map((f) => [baseName(f.name), f]));
  const missing = json.parts.filter((p) => !byName.has(p.name)).map((p) => p.name);
  if (missing.length === json.parts.length)
    throw new Error("Select the parts.json TOGETHER with its PNG files (multi-select or drop them all at once).");
  const suggested = json.view ?? (Object.keys(s.doc.character.views).includes("front") ? "side" : "front");
  const viewName = prompt("View name for these parts (existing view with this name is replaced):", suggested)?.trim();
  if (!viewName) return;
  const images: Record<string, ImageAsset> = {};
  const sizes: Record<string, { width: number; height: number }> = {};
  for (const p of json.parts) {
    const f = byName.get(p.name);
    if (!f) continue;
    const asset = await fileToImageAsset(f);
    images[`${viewName}/${p.name}`] = asset;
    sizes[p.name] = { width: asset.width, height: asset.height };
  }
  const rig = rigFromPartsJson({ ...json, parts: json.parts.filter((p) => byName.has(p.name)) }, { pathPrefix: viewName, imageSizes: sizes });
  s.commit((d) => {
    Object.assign(d.images, images);
    d.character.views[viewName] = rig;
    if (json.character && (d.character.name === "Character" || !d.character.name)) d.character.name = json.character;
  }, `Imported parts.json into view "${viewName}" (${rig.slots.length} parts${missing.length ? `, missing PNGs: ${missing.join(", ")}` : ""})`);
  s.set({ view: viewName, selection: null, anim: null, mode: "setup" });
}
