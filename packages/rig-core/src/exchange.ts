import { parseAtlas, parseCharacter } from "./schema";
import type { AtlasData, CharacterData } from "./types";

/** File names used by an export bundle (zip or folder). */
export const EXPORT_FILES = {
  character: "character.rig.json",
  atlas: "atlas.json",
  image: "atlas.png",
} as const;

/** Serializes a character + atlas into the text files of an export bundle. */
export function serializeExport(character: CharacterData, atlas: AtlasData): Record<string, string> {
  const ch: CharacterData = { ...character, atlas: EXPORT_FILES.atlas };
  const at: AtlasData = { ...atlas, image: EXPORT_FILES.image };
  return {
    [EXPORT_FILES.character]: JSON.stringify(ch, null, 2),
    [EXPORT_FILES.atlas]: JSON.stringify(at, null, 2),
  };
}

/** Parses + validates the text files of an export bundle. Throws RigFormatError when invalid. */
export function parseExport(characterJson: string, atlasJson: string): { character: CharacterData; atlas: AtlasData } {
  const character = parseCharacter(JSON.parse(characterJson));
  const atlas = parseAtlas(JSON.parse(atlasJson));
  const missing = usedPaths(character).filter((p) => !atlas.regions[p]);
  if (missing.length) throw new Error(`Atlas is missing regions: ${missing.join(", ")}`);
  return { character, atlas };
}

function usedPaths(character: CharacterData): string[] {
  const out: string[] = [];
  for (const view of Object.values(character.views))
    for (const skin of Object.values(view.skins))
      for (const atts of Object.values(skin)) for (const att of Object.values(atts)) out.push(att.path);
  return out;
}

/**
 * Editor project file (*.srproj.json): the character plus every source image embedded
 * as a data URL, so a single file can be saved/opened in the browser.
 */
export interface EditorProjectFile {
  kind: "sprite-rig-studio-project";
  formatVersion: 1;
  character: import("./types").CharacterData;
  /** image/region name -> data URL (PNG). */
  images: Record<string, string>;
}
