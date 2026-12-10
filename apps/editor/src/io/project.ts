import { parseCharacter, type EditorProjectFile } from "@sprite-rig/rig-core/core";
import type { Doc, ImageAsset } from "../state/types";
import { download, loadImage } from "./files";

const AUTOSAVE_KEY = "sprite-rig-studio:autosave";

export function docToProject(doc: Doc): EditorProjectFile {
  return {
    kind: "sprite-rig-studio-project",
    formatVersion: 1,
    character: doc.character,
    images: Object.fromEntries(Object.entries(doc.images).map(([k, v]) => [k, v.url])),
  };
}

export async function projectToDoc(json: unknown): Promise<Doc> {
  const p = json as Partial<EditorProjectFile>;
  if (p?.kind !== "sprite-rig-studio-project") throw new Error("Not a Sprite Rig Studio project file");
  const character = parseCharacter(p.character);
  const images: Record<string, ImageAsset> = {};
  await Promise.all(
    Object.entries(p.images ?? {}).map(async ([k, url]) => {
      const img = await loadImage(url);
      images[k] = { url, width: img.naturalWidth, height: img.naturalHeight };
    }),
  );
  return { character, images };
}

export function saveProjectFile(doc: Doc): void {
  const text = JSON.stringify(docToProject(doc));
  const name = (doc.character.name || "character").replace(/[^\w-]+/g, "_");
  download(new Blob([text], { type: "application/json" }), `${name}.srproj.json`);
}

export function autosave(doc: Doc): string | null {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(docToProject(doc)));
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

export async function loadAutosave(): Promise<Doc | null> {
  const text = localStorage.getItem(AUTOSAVE_KEY);
  if (!text) return null;
  try {
    return await projectToDoc(JSON.parse(text));
  } catch {
    return null;
  }
}

export function clearAutosave(): void {
  localStorage.removeItem(AUTOSAVE_KEY);
}

export async function loadSample(): Promise<Doc> {
  const res = await fetch(`${import.meta.env.BASE_URL}samples/justice.srproj.json`);
  if (!res.ok) throw new Error(`Sample not found (${res.status})`);
  return projectToDoc(await res.json());
}
