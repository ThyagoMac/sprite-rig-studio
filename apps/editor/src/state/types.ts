import type { CharacterData } from "@sprite-rig/rig-core/core";

export interface ImageAsset {
  /** data: URL (PNG) so projects are self-contained. */
  url: string;
  width: number;
  height: number;
}

/** Everything that is undoable lives in the document. */
export interface Doc {
  character: CharacterData;
  /** region/image name (e.g. "front/head") -> image */
  images: Record<string, ImageAsset>;
}

export type Mode = "setup" | "animate";
export type Tool = "select" | "move" | "rotate" | "scale" | "pivot";
export type BoneChannel = "rotate" | "translate" | "scale";
export type SlotChannel = "attachment" | "color";

export type Selection = { type: "bone"; name: string } | { type: "slot"; name: string } | null;

export type KeyRef =
  | { kind: "bone"; name: string; channel: BoneChannel; time: number }
  | { kind: "slot"; name: string; channel: SlotChannel; time: number }
  | { kind: "drawOrder"; time: number }
  | { kind: "event"; time: number; name: string };

/** Un-keyed live edits in Animate mode when auto-key is off (absolute local values). */
export type PendingPose = Record<string, { x?: number; y?: number; rotation?: number; scaleX?: number; scaleY?: number }>;

export function emptyCharacter(name = "Character"): CharacterData {
  return {
    formatVersion: 1,
    name,
    fps: 30,
    atlas: "atlas.json",
    defaultView: "front",
    views: {
      front: {
        skeleton: { bones: [{ name: "root", parent: null, x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, length: 0 }] },
        slots: [],
        skins: { default: {} },
        animations: {},
      },
    },
  };
}
