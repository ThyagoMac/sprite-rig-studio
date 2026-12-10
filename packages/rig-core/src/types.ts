/**
 * Sprite Rig file format (formatVersion 1).
 *
 * Conventions (same as PixiJS / the screen):
 * - Units are pixels, origin top-left, +x right, +y DOWN.
 * - Rotations are in DEGREES, positive = clockwise on screen.
 * - A bone's visual axis points along its local +Y (down) when rotation is 0.
 * - Animation values are RELATIVE to the setup pose: rotate/translate are added,
 *   scale is multiplied.
 *
 * See docs/FORMAT.md for the full specification.
 */

export const FORMAT_VERSION = 1 as const;

export interface BoneData {
  name: string;
  /** Parent bone name, or null for a root bone. Parents must appear before children. */
  parent: string | null;
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  /** Visual length along local +Y (editor display / tooling only). */
  length: number;
}

export interface SlotData {
  name: string;
  bone: string;
  /** Attachment shown in the setup pose (key inside the active skin), or null. */
  attachment: string | null;
  /** Tint as "rrggbbaa" hex. "ffffffff" = no tint, fully opaque. */
  color: string;
}

export interface RegionAttachment {
  type: "region";
  /** Region / image name inside the atlas (e.g. "side/head"). */
  path: string;
  /** Position of the pivot in bone space. */
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  /** Source image size in pixels. */
  width: number;
  height: number;
  /** Pivot inside the image, in image pixels (0,0 = top-left of the image). */
  pivotX: number;
  pivotY: number;
}

export type AttachmentData = RegionAttachment;

/** slotName -> attachmentName -> attachment */
export type SkinData = Record<string, Record<string, AttachmentData>>;

/**
 * Curve of the segment that STARTS at this key.
 * - "linear" | "stepped"
 * - named eases: "easeIn" | "easeOut" | "easeInOut"
 * - [x1, y1, x2, y2]: cubic bezier like CSS cubic-bezier()
 */
export type CurveData = "linear" | "stepped" | "easeIn" | "easeOut" | "easeInOut" | [number, number, number, number];

export interface RotateKey {
  time: number;
  value: number;
  curve?: CurveData;
}
export interface Vec2Key {
  time: number;
  x: number;
  y: number;
  curve?: CurveData;
}
export interface AttachmentKey {
  time: number;
  name: string | null;
}
export interface ColorKey {
  time: number;
  color: string;
  curve?: CurveData;
}
export interface DrawOrderKey {
  time: number;
  /** Full list of slot names, back to front. */
  order: string[];
}
export interface EventKey {
  time: number;
  name: string;
  int?: number;
  float?: number;
  string?: string;
}

export interface BoneTimelines {
  rotate?: RotateKey[];
  translate?: Vec2Key[];
  scale?: Vec2Key[];
}
export interface SlotTimelines {
  attachment?: AttachmentKey[];
  color?: ColorKey[];
}

export interface AnimationData {
  /** Seconds. */
  duration: number;
  bones?: Record<string, BoneTimelines>;
  slots?: Record<string, SlotTimelines>;
  drawOrder?: DrawOrderKey[];
  events?: EventKey[];
}

/** One complete rig: a skeleton + slots + skins + animations. A character has one per view. */
export interface RigViewData {
  skeleton: { bones: BoneData[] };
  /** Array order = draw order, index 0 is drawn first (furthest back). */
  slots: SlotData[];
  /** skinName -> SkinData. "default" must exist; other skins override it per slot/attachment name. */
  skins: { default: SkinData; [name: string]: SkinData };
  animations: Record<string, AnimationData>;
}

export interface CharacterData {
  formatVersion: typeof FORMAT_VERSION;
  name: string;
  /** Editor-preferred frame rate (runtime is time based). */
  fps: number;
  /** Relative path of the atlas JSON next to this file. */
  atlas: string;
  defaultView: string;
  views: Record<string, RigViewData>;
}

export interface AtlasRegion {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AtlasData {
  formatVersion: typeof FORMAT_VERSION;
  /** Relative path of the atlas image next to the atlas JSON. */
  image: string;
  width: number;
  height: number;
  regions: Record<string, AtlasRegion>;
}
