import { parseColor, type RGBA } from "./color";
import { fromTRS, multiply, type Affine } from "./math";
import type { AttachmentData, RigViewData } from "./types";

export interface BonePose {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

export interface SlotPose {
  attachment: string | null;
  color: RGBA;
}

/** Mutable pose of one rig view. Arrays are indexed like view.skeleton.bones / view.slots. */
export interface Pose {
  bones: BonePose[];
  slots: SlotPose[];
  /** Slot indices, back to front. */
  drawOrder: number[];
}

export function setupPose(view: RigViewData): Pose {
  return {
    bones: view.skeleton.bones.map((b) => ({ x: b.x, y: b.y, rotation: b.rotation, scaleX: b.scaleX, scaleY: b.scaleY })),
    slots: view.slots.map((s) => ({ attachment: s.attachment, color: parseColor(s.color) })),
    drawOrder: view.slots.map((_, i) => i),
  };
}

/** Resets an existing pose object to the setup pose without reallocating. */
export function resetPose(view: RigViewData, pose: Pose): void {
  const bones = view.skeleton.bones;
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i]!;
    const p = pose.bones[i]!;
    p.x = b.x;
    p.y = b.y;
    p.rotation = b.rotation;
    p.scaleX = b.scaleX;
    p.scaleY = b.scaleY;
  }
  for (let i = 0; i < view.slots.length; i++) {
    const s = view.slots[i]!;
    const p = pose.slots[i]!;
    p.attachment = s.attachment;
    p.color = parseColor(s.color);
    pose.drawOrder[i] = i;
  }
}

export function clonePose(p: Pose): Pose {
  return {
    bones: p.bones.map((b) => ({ ...b })),
    slots: p.slots.map((s) => ({ attachment: s.attachment, color: { ...s.color } })),
    drawOrder: [...p.drawOrder],
  };
}

export function boneIndexMap(view: RigViewData): Map<string, number> {
  const m = new Map<string, number>();
  view.skeleton.bones.forEach((b, i) => m.set(b.name, i));
  return m;
}

export function slotIndexMap(view: RigViewData): Map<string, number> {
  const m = new Map<string, number>();
  view.slots.forEach((s, i) => m.set(s.name, i));
  return m;
}

/**
 * Computes the world matrix of every bone (parents must come before children).
 * `root` is an optional extra transform applied to the whole skeleton.
 */
export function computeWorld(view: RigViewData, pose: Pose, root?: Affine): Affine[] {
  const bones = view.skeleton.bones;
  const index = boneIndexMap(view);
  const world: Affine[] = new Array(bones.length);
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i]!;
    const p = pose.bones[i]!;
    const local = fromTRS(p.x, p.y, p.rotation, p.scaleX, p.scaleY);
    const pi = b.parent === null ? -1 : (index.get(b.parent) ?? -1);
    if (pi >= i) throw new Error(`Bone "${b.name}" appears before its parent "${b.parent}"`);
    const parentWorld = pi >= 0 ? world[pi]! : root;
    world[i] = parentWorld ? multiply(parentWorld, local) : local;
  }
  return world;
}

/** Matrix mapping image pixels (0..width, 0..height) into bone space. */
export function attachmentLocalMatrix(att: AttachmentData): Affine {
  const trs = fromTRS(att.x, att.y, att.rotation, att.scaleX, att.scaleY);
  return multiply(trs, { a: 1, b: 0, c: 0, d: 1, tx: -att.pivotX, ty: -att.pivotY });
}

/** Looks up an attachment in `skin`, falling back to the default skin. */
export function findAttachment(
  view: RigViewData,
  skin: string,
  slotName: string,
  attachmentName: string | null,
): AttachmentData | undefined {
  if (attachmentName === null) return undefined;
  const fromSkin = view.skins[skin]?.[slotName]?.[attachmentName];
  if (fromSkin) return fromSkin;
  return view.skins.default?.[slotName]?.[attachmentName];
}
