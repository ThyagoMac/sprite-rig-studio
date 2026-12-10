import { FORMAT_VERSION, type AtlasData, type AtlasRegion, type CharacterData } from "./types";

export interface PackItem {
  name: string;
  w: number;
  h: number;
}

export interface PackOptions {
  /** Empty pixels around every region (avoids texture bleeding). Default 2. */
  padding?: number;
  /** Maximum atlas width. Default 4096. */
  maxWidth?: number;
  /** Round the atlas size up to powers of two. Default true. */
  powerOfTwo?: boolean;
}

export interface PackResult {
  width: number;
  height: number;
  regions: Record<string, AtlasRegion>;
}

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/** Simple shelf packer: tallest items first, rows left to right. Deterministic. */
export function packAtlas(items: PackItem[], options: PackOptions = {}): PackResult {
  const padding = options.padding ?? 2;
  const maxWidth = options.maxWidth ?? 4096;
  const pot = options.powerOfTwo ?? true;
  if (items.length === 0) return { width: 1, height: 1, regions: {} };

  const sorted = [...items].sort((a, b) => b.h - a.h || b.w - a.w || a.name.localeCompare(b.name));
  const area = sorted.reduce((s, it) => s + (it.w + padding) * (it.h + padding), 0);
  const widest = Math.max(...sorted.map((it) => it.w + padding * 2));
  let width = Math.max(widest, Math.ceil(Math.sqrt(area) * 1.15));
  if (pot) width = nextPow2(width);
  width = Math.min(Math.max(width, widest), Math.max(maxWidth, widest));

  const regions: Record<string, AtlasRegion> = {};
  let x = padding;
  let y = padding;
  let rowH = 0;
  for (const it of sorted) {
    if (x + it.w + padding > width) {
      x = padding;
      y += rowH + padding;
      rowH = 0;
    }
    regions[it.name] = { x, y, w: it.w, h: it.h };
    x += it.w + padding;
    rowH = Math.max(rowH, it.h);
  }
  let height = y + rowH + padding;
  if (pot) height = nextPow2(height);
  return { width, height, regions };
}

export function makeAtlasData(pack: PackResult, image = "atlas.png"): AtlasData {
  return { formatVersion: FORMAT_VERSION, image, width: pack.width, height: pack.height, regions: pack.regions };
}

/** All region names referenced by attachments of all views/skins of a character. */
export function usedRegionNames(character: CharacterData): string[] {
  const set = new Set<string>();
  for (const view of Object.values(character.views)) {
    for (const skin of Object.values(view.skins)) {
      for (const atts of Object.values(skin)) {
        for (const att of Object.values(atts)) set.add(att.path);
      }
    }
  }
  return [...set].sort();
}
