import { Rectangle, Texture } from "pixi.js";
import { parseAtlas, parseCharacter } from "../schema";
import type { AtlasData, CharacterData } from "../types";
import { RigInstance, type RigInstanceOptions, type TextureResolver } from "./RigInstance";

export interface LoadedCharacter {
  character: CharacterData;
  atlas: AtlasData;
  textures: Map<string, Texture>;
  /** Texture resolver to pass to RigInstance. */
  texture: TextureResolver;
  /** Convenience: creates a new RigInstance of this character. */
  create(options?: RigInstanceOptions): RigInstance;
}

/** Cuts every atlas region out of the atlas texture. */
export function texturesFromAtlas(atlas: AtlasData, atlasTexture: Texture): Map<string, Texture> {
  const map = new Map<string, Texture>();
  for (const [name, r] of Object.entries(atlas.regions)) {
    map.set(name, new Texture({ source: atlasTexture.source, frame: new Rectangle(r.x, r.y, r.w, r.h) }));
  }
  return map;
}

export function createLoaded(character: CharacterData, atlas: AtlasData, textures: Map<string, Texture>): LoadedCharacter {
  const texture: TextureResolver = (p) => textures.get(p);
  return { character, atlas, textures, texture, create: (o) => new RigInstance(character, texture, o) };
}

/**
 * Loads an exported character: `character.rig.json` + the atlas JSON + atlas PNG it points to.
 * Paths inside the files are resolved relative to `url`.
 */
export async function loadCharacter(url: string): Promise<LoadedCharacter> {
  const base = new URL(url, globalThis.location?.href ?? "http://localhost/");
  const character = parseCharacter(await (await fetch(base)).json());
  const atlasUrl = new URL(character.atlas, base);
  const atlas = parseAtlas(await (await fetch(atlasUrl)).json());
  const imageUrl = new URL(atlas.image, atlasUrl).href;
  const atlasTexture = await loadImageTexture(imageUrl);
  return createLoaded(character, atlas, texturesFromAtlas(atlas, atlasTexture));
}

/** Loads an image URL (or object/data URL) into a PixiJS texture. */
export async function loadImageTexture(src: string): Promise<Texture> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  return Texture.from(img);
}
