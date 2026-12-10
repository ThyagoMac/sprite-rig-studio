/**
 * Export bundle = zip with character.rig.json + atlas.json + atlas.png (the format the game loads).
 */
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  EXPORT_FILES,
  makeAtlasData,
  packAtlas,
  parseExport,
  serializeExport,
  usedRegionNames,
} from "@sprite-rig/rig-core/core";
import type { Doc, ImageAsset } from "../state/types";
import { download, loadImage } from "./files";

export async function buildExportZip(doc: Doc): Promise<{ zip: Uint8Array; atlasSize: string; regions: number }> {
  const names = usedRegionNames(doc.character);
  const missing = names.filter((n) => !doc.images[n]);
  if (missing.length) throw new Error(`Missing images: ${missing.join(", ")}`);
  const pack = packAtlas(names.map((n) => ({ name: n, w: doc.images[n]!.width, h: doc.images[n]!.height })));
  const canvas = document.createElement("canvas");
  canvas.width = pack.width;
  canvas.height = pack.height;
  const ctx = canvas.getContext("2d")!;
  for (const n of names) {
    const img = await loadImage(doc.images[n]!.url);
    const r = pack.regions[n]!;
    ctx.drawImage(img, r.x, r.y, r.w, r.h);
  }
  const png = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("PNG encoding failed"))), "image/png"));
  const files = serializeExport(doc.character, makeAtlasData(pack));
  const zip = zipSync({
    [EXPORT_FILES.character]: strToU8(files[EXPORT_FILES.character]!),
    [EXPORT_FILES.atlas]: strToU8(files[EXPORT_FILES.atlas]!),
    [EXPORT_FILES.image]: [new Uint8Array(await png.arrayBuffer()), { level: 0 }],
  });
  return { zip, atlasSize: `${pack.width}x${pack.height}`, regions: names.length };
}

export async function exportZip(doc: Doc): Promise<string> {
  const { zip, atlasSize, regions } = await buildExportZip(doc);
  const name = (doc.character.name || "character").replace(/[^\w-]+/g, "_");
  download(new Blob([zip as BlobPart], { type: "application/zip" }), `${name}.rig.zip`);
  return `Exported ${name}.rig.zip (${regions} regions, atlas ${atlasSize})`;
}

/** Re-imports an export bundle (zip, or the three loose files) back into an editable document. */
export async function importBundle(files: File[]): Promise<Doc> {
  let entries: Record<string, Uint8Array> = {};
  const zip = files.find((f) => f.name.toLowerCase().endsWith(".zip"));
  if (zip) {
    const all = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    // Accept files at the root or inside one folder.
    for (const [path, data] of Object.entries(all)) entries[path.split("/").pop()!] = data;
  } else {
    for (const f of files) entries[f.name] = new Uint8Array(await f.arrayBuffer());
  }
  const rigName = Object.keys(entries).find((n) => n.endsWith(".rig.json"));
  if (!rigName) throw new Error("No *.rig.json found in the bundle");
  const rigText = strFromU8(entries[rigName]!);
  const atlasRef = (JSON.parse(rigText) as { atlas?: string }).atlas ?? EXPORT_FILES.atlas;
  const atlasData = entries[atlasRef.split("/").pop()!] ?? entries[EXPORT_FILES.atlas];
  if (!atlasData) throw new Error(`Atlas JSON "${atlasRef}" not found in the bundle`);
  const { character, atlas } = parseExport(rigText, strFromU8(atlasData));
  const pngData = entries[atlas.image.split("/").pop()!];
  if (!pngData) throw new Error(`Atlas image "${atlas.image}" not found in the bundle`);
  const url = URL.createObjectURL(new Blob([pngData as BlobPart], { type: "image/png" }));
  const atlasImg = await loadImage(url);
  const images: Record<string, ImageAsset> = {};
  for (const [name, r] of Object.entries(atlas.regions)) {
    const c = document.createElement("canvas");
    c.width = r.w;
    c.height = r.h;
    c.getContext("2d")!.drawImage(atlasImg, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    images[name] = { url: c.toDataURL("image/png"), width: r.w, height: r.h };
  }
  URL.revokeObjectURL(url);
  entries = {};
  return { character, images };
}
