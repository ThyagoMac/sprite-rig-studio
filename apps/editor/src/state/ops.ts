/**
 * Pure document operations. Every function mutates an immer draft of the Doc.
 */
import {
  apply,
  applyVector,
  computeWorld,
  fromTRS,
  invert,
  multiply,
  rotationOf,
  scaleOf,
  setupPose,
  type AnimationData,
  type BoneData,
  type CurveData,
  type RegionAttachment,
  type RigViewData,
} from "@sprite-rig/rig-core/core";
import type { BoneChannel, Doc, SlotChannel } from "./types";

export const EPS_TIME = 1e-4;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function getView(doc: Doc, view: string): RigViewData {
  const v = doc.character.views[view];
  if (!v) throw new Error(`View ${view} not found`);
  return v;
}

export function uniqueName(base: string, taken: Iterable<string>): string {
  const set = new Set(taken);
  if (!set.has(base)) return base;
  let i = 2;
  while (set.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

export function boneWorlds(view: RigViewData) {
  return computeWorld(view, setupPose(view));
}

// ---------------------------------------------------------------- bones

export function addBone(doc: Doc, viewName: string, parent: string | null, name: string, x = 0, y = 0): string {
  const view = getView(doc, viewName);
  const finalName = uniqueName(name, view.skeleton.bones.map((b) => b.name));
  const bone: BoneData = { name: finalName, parent, x, y, rotation: 0, scaleX: 1, scaleY: 1, length: 40 };
  // Insert right after the parent's last descendant to keep parent-before-child order.
  const bones = view.skeleton.bones;
  let insertAt = bones.length;
  if (parent) {
    const desc = descendants(view, parent);
    insertAt = Math.max(...[parent, ...desc].map((n) => bones.findIndex((b) => b.name === n))) + 1;
  }
  bones.splice(insertAt, 0, bone);
  return finalName;
}

export function descendants(view: RigViewData, bone: string): string[] {
  const out: string[] = [];
  const walk = (n: string) => {
    for (const b of view.skeleton.bones) if (b.parent === n) (out.push(b.name), walk(b.name));
  };
  walk(bone);
  return out;
}

/** Deletes a bone, its descendants and their slots (+ animation timelines). */
export function deleteBone(doc: Doc, viewName: string, bone: string): void {
  const view = getView(doc, viewName);
  const gone = new Set([bone, ...descendants(view, bone)]);
  view.skeleton.bones = view.skeleton.bones.filter((b) => !gone.has(b.name));
  const goneSlots = view.slots.filter((s) => gone.has(s.bone)).map((s) => s.name);
  for (const s of goneSlots) deleteSlot(doc, viewName, s);
  for (const anim of Object.values(view.animations)) for (const b of gone) delete anim.bones?.[b];
}

export function renameBone(doc: Doc, viewName: string, from: string, to: string): string {
  const view = getView(doc, viewName);
  if (from === to || !to) return from;
  const name = uniqueName(to, view.skeleton.bones.map((b) => b.name));
  for (const b of view.skeleton.bones) {
    if (b.name === from) b.name = name;
    if (b.parent === from) b.parent = name;
  }
  for (const s of view.slots) if (s.bone === from) s.bone = name;
  for (const anim of Object.values(view.animations)) {
    if (anim.bones?.[from]) {
      anim.bones[name] = anim.bones[from]!;
      delete anim.bones[from];
    }
  }
  return name;
}

/** Changes the parent of a bone keeping its world transform (setup pose). */
export function reparentBone(doc: Doc, viewName: string, bone: string, newParent: string | null): void {
  const view = getView(doc, viewName);
  if (newParent === bone || (newParent && descendants(view, bone).includes(newParent))) return;
  const worlds = boneWorlds(view);
  const idx = view.skeleton.bones.findIndex((b) => b.name === bone);
  const b = view.skeleton.bones[idx]!;
  const world = worlds[idx]!;
  const pIdx = newParent ? view.skeleton.bones.findIndex((x) => x.name === newParent) : -1;
  const parentWorld = pIdx >= 0 ? worlds[pIdx]! : fromTRS(0, 0, 0, 1, 1);
  const local = multiply(invert(parentWorld), world);
  b.parent = newParent;
  b.x = r3(local.tx);
  b.y = r3(local.ty);
  b.rotation = r3(rotationOf(local));
  const s = scaleOf(local);
  b.scaleX = r3(s.x);
  b.scaleY = r3(s.y);
  // Re-sort so parents come before children.
  const subtree = [bone, ...descendants(view, bone)];
  const moved = view.skeleton.bones.filter((x) => subtree.includes(x.name));
  const rest = view.skeleton.bones.filter((x) => !subtree.includes(x.name));
  const at = newParent ? rest.findIndex((x) => x.name === newParent) + 1 : rest.length;
  // place after parent's existing descendants
  let insertAt = at;
  if (newParent) {
    const pd = new Set(descendants({ ...view, skeleton: { bones: rest } }, newParent));
    while (insertAt < rest.length && pd.has(rest[insertAt]!.name)) insertAt++;
  }
  view.skeleton.bones = [...rest.slice(0, insertAt), ...moved, ...rest.slice(insertAt)];
}

/** Moves a bone origin (setup pose) without moving its children or attachments in the world. */
export function moveBonePivot(doc: Doc, viewName: string, bone: string, newLocalX: number, newLocalY: number): void {
  const view = getView(doc, viewName);
  const idx = view.skeleton.bones.findIndex((b) => b.name === bone);
  const b = view.skeleton.bones[idx]!;
  const worlds = boneWorlds(view);
  const before = worlds[idx]!;
  const parentWorld = b.parent ? worlds[view.skeleton.bones.findIndex((x) => x.name === b.parent)]! : fromTRS(0, 0, 0, 1, 1);
  const dWorld = applyVector(parentWorld, newLocalX - b.x, newLocalY - b.y);
  const dLocal = applyVector(invert(before), dWorld.x, dWorld.y); // delta expressed in the bone space
  b.x = r3(newLocalX);
  b.y = r3(newLocalY);
  for (const c of view.skeleton.bones) {
    if (c.parent === bone) {
      c.x = r3(c.x - dLocal.x);
      c.y = r3(c.y - dLocal.y);
    }
  }
  for (const s of view.slots) {
    if (s.bone !== bone) continue;
    for (const skin of Object.values(view.skins)) {
      for (const att of Object.values(skin[s.name] ?? {})) {
        att.x = r3(att.x - dLocal.x);
        att.y = r3(att.y - dLocal.y);
      }
    }
  }
}

// ---------------------------------------------------------------- slots / attachments

export function deleteSlot(doc: Doc, viewName: string, slot: string): void {
  const view = getView(doc, viewName);
  view.slots = view.slots.filter((s) => s.name !== slot);
  for (const skin of Object.values(view.skins)) delete skin[slot];
  for (const anim of Object.values(view.animations)) {
    delete anim.slots?.[slot];
    for (const k of anim.drawOrder ?? []) k.order = k.order.filter((n) => n !== slot);
  }
}

export function renameSlot(doc: Doc, viewName: string, from: string, to: string): string {
  const view = getView(doc, viewName);
  if (from === to || !to) return from;
  const name = uniqueName(to, view.slots.map((s) => s.name));
  for (const s of view.slots) if (s.name === from) s.name = name;
  for (const skin of Object.values(view.skins)) {
    if (skin[from]) {
      skin[name] = skin[from]!;
      delete skin[from];
    }
  }
  for (const anim of Object.values(view.animations)) {
    if (anim.slots?.[from]) {
      anim.slots[name] = anim.slots[from]!;
      delete anim.slots[from];
    }
    for (const k of anim.drawOrder ?? []) k.order = k.order.map((n) => (n === from ? name : n));
  }
  return name;
}

/** Moves a slot in the draw order. delta > 0 = towards the front. */
export function moveSlot(doc: Doc, viewName: string, slot: string, delta: number): void {
  const view = getView(doc, viewName);
  const i = view.slots.findIndex((s) => s.name === slot);
  const j = Math.max(0, Math.min(view.slots.length - 1, i + delta));
  if (i < 0 || i === j) return;
  const [s] = view.slots.splice(i, 1);
  view.slots.splice(j, 0, s!);
}

/** Binds a slot to another bone keeping its attachments in place (setup pose). */
export function rebindSlot(doc: Doc, viewName: string, slot: string, newBone: string): void {
  const view = getView(doc, viewName);
  const s = view.slots.find((x) => x.name === slot);
  if (!s || s.bone === newBone) return;
  const worlds = boneWorlds(view);
  const oldW = worlds[view.skeleton.bones.findIndex((b) => b.name === s.bone)]!;
  const newW = worlds[view.skeleton.bones.findIndex((b) => b.name === newBone)]!;
  const conv = multiply(invert(newW), oldW);
  for (const skin of Object.values(view.skins)) {
    for (const att of Object.values(skin[slot] ?? {})) {
      const m = multiply(conv, fromTRS(att.x, att.y, att.rotation, att.scaleX, att.scaleY));
      att.x = r3(m.tx);
      att.y = r3(m.ty);
      att.rotation = r3(rotationOf(m));
      const sc = scaleOf(m);
      att.scaleX = r3(sc.x * Math.sign(att.scaleX || 1));
      att.scaleY = r3(sc.y * Math.sign(att.scaleY || 1));
    }
  }
  s.bone = newBone;
}

/** Creates a slot + region attachment for an image, bound to a bone, centered on the bone origin. */
export function addImageSlot(doc: Doc, viewName: string, bone: string, imageName: string, worldPos?: { x: number; y: number }): string {
  const view = getView(doc, viewName);
  const img = doc.images[imageName]!;
  const base = imageName.split("/").pop()!.replace(/\.png$/i, "");
  const slotName = uniqueName(base, view.slots.map((s) => s.name));
  let x = 0;
  let y = 0;
  if (worldPos) {
    const worlds = boneWorlds(view);
    const bw = worlds[view.skeleton.bones.findIndex((b) => b.name === bone)]!;
    const p = apply(invert(bw), worldPos.x, worldPos.y);
    x = r3(p.x);
    y = r3(p.y);
  }
  view.slots.push({ name: slotName, bone, attachment: base, color: "ffffffff" });
  view.skins.default[slotName] = {
    [base]: {
      type: "region",
      path: imageName,
      x,
      y,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      width: img.width,
      height: img.height,
      pivotX: r3(img.width / 2),
      pivotY: r3(img.height / 2),
    },
  };
  return slotName;
}

export function getAttachment(view: RigViewData, slot: string): RegionAttachment | undefined {
  const s = view.slots.find((x) => x.name === slot);
  if (!s || !s.attachment) return undefined;
  return view.skins.default[slot]?.[s.attachment];
}

/** Changes an attachment pivot keeping the image in place. */
export function setAttachmentPivot(att: RegionAttachment, px: number, py: number): void {
  const m = fromTRS(att.x, att.y, att.rotation, att.scaleX, att.scaleY);
  const p = apply(m, px - att.pivotX, py - att.pivotY);
  att.x = r3(p.x);
  att.y = r3(p.y);
  att.pivotX = r3(px);
  att.pivotY = r3(py);
}

// ---------------------------------------------------------------- animations

export function addAnimation(doc: Doc, viewName: string, name: string, duration = 1): string {
  const view = getView(doc, viewName);
  const n = uniqueName(name, Object.keys(view.animations));
  view.animations[n] = { duration, bones: {} };
  return n;
}

export function renameAnimation(doc: Doc, viewName: string, from: string, to: string): string {
  const view = getView(doc, viewName);
  if (!to || from === to) return from;
  const n = uniqueName(to, Object.keys(view.animations));
  // keep insertion order
  view.animations = Object.fromEntries(Object.entries(view.animations).map(([k, v]) => [k === from ? n : k, v]));
  return n;
}

export function duplicateAnimation(doc: Doc, viewName: string, from: string): string {
  const view = getView(doc, viewName);
  const n = uniqueName(`${from}_copy`, Object.keys(view.animations));
  view.animations[n] = JSON.parse(JSON.stringify(view.animations[from]));
  return n;
}

function upsert<K extends { time: number }>(keys: K[], key: K): void {
  const i = keys.findIndex((k) => Math.abs(k.time - key.time) < EPS_TIME);
  if (i >= 0) keys[i] = { ...keys[i], ...key };
  else {
    keys.push(key);
    keys.sort((a, b) => a.time - b.time);
  }
}

/**
 * Sets a bone key from ABSOLUTE local values (converted to values relative to the setup pose).
 */
export function setBoneKey(
  doc: Doc,
  viewName: string,
  animName: string,
  bone: string,
  channel: BoneChannel,
  time: number,
  abs: { rotation?: number; x?: number; y?: number; scaleX?: number; scaleY?: number },
  curve?: CurveData,
): void {
  const view = getView(doc, viewName);
  const anim = view.animations[animName]!;
  const setup = view.skeleton.bones.find((b) => b.name === bone)!;
  const tl = ((anim.bones ??= {})[bone] ??= {});
  const c = curve && curve !== "linear" ? { curve } : {};
  if (channel === "rotate") upsert((tl.rotate ??= []), { time, value: r3((abs.rotation ?? setup.rotation) - setup.rotation), ...c });
  if (channel === "translate")
    upsert((tl.translate ??= []), { time, x: r3((abs.x ?? setup.x) - setup.x), y: r3((abs.y ?? setup.y) - setup.y), ...c });
  if (channel === "scale")
    upsert((tl.scale ??= []), {
      time,
      x: r3((abs.scaleX ?? setup.scaleX) / (setup.scaleX || 1)),
      y: r3((abs.scaleY ?? setup.scaleY) / (setup.scaleY || 1)),
      ...c,
    });
}

export function setSlotKey(
  doc: Doc,
  viewName: string,
  animName: string,
  slot: string,
  channel: SlotChannel,
  time: number,
  value: { attachment?: string | null; color?: string },
): void {
  const anim = getView(doc, viewName).animations[animName]!;
  const tl = ((anim.slots ??= {})[slot] ??= {});
  if (channel === "attachment") upsert((tl.attachment ??= []), { time, name: value.attachment ?? null });
  if (channel === "color") upsert((tl.color ??= []), { time, color: value.color ?? "ffffffff" });
}

export function setDrawOrderKey(doc: Doc, viewName: string, animName: string, time: number, order: string[]): void {
  const anim = getView(doc, viewName).animations[animName]!;
  upsert((anim.drawOrder ??= []), { time, order });
}

type AnyKeyList = { time: number; curve?: CurveData }[];

export function keyList(anim: AnimationData, ref: import("./types").KeyRef): AnyKeyList | undefined {
  if (ref.kind === "bone") return anim.bones?.[ref.name]?.[ref.channel] as AnyKeyList | undefined;
  if (ref.kind === "slot") return anim.slots?.[ref.name]?.[ref.channel] as AnyKeyList | undefined;
  if (ref.kind === "drawOrder") return anim.drawOrder as AnyKeyList | undefined;
  return anim.events as AnyKeyList | undefined;
}

function findRefIndex(list: AnyKeyList, ref: import("./types").KeyRef): number {
  return list.findIndex(
    (k) => Math.abs(k.time - ref.time) < EPS_TIME && (ref.kind !== "event" || (k as unknown as { name: string }).name === ref.name),
  );
}

export function deleteKey(doc: Doc, viewName: string, animName: string, ref: import("./types").KeyRef): void {
  const anim = getView(doc, viewName).animations[animName]!;
  const list = keyList(anim, ref);
  if (!list) return;
  const i = findRefIndex(list, ref);
  if (i >= 0) list.splice(i, 1);
  cleanupAnimation(anim);
}

/** Moves a key to a new time (replacing any key already there). Returns the new time. */
export function moveKey(doc: Doc, viewName: string, animName: string, ref: import("./types").KeyRef, newTime: number): number {
  const anim = getView(doc, viewName).animations[animName]!;
  const list = keyList(anim, ref);
  if (!list) return ref.time;
  const i = findRefIndex(list, ref);
  if (i < 0) return ref.time;
  const key = list[i]!;
  list.splice(i, 1);
  const t = Math.max(0, newTime);
  if (ref.kind !== "event") {
    const j = list.findIndex((k) => Math.abs(k.time - t) < EPS_TIME);
    if (j >= 0) list.splice(j, 1);
  }
  key.time = t;
  list.push(key);
  list.sort((a, b) => a.time - b.time);
  return t;
}

export function setKeyCurve(doc: Doc, viewName: string, animName: string, ref: import("./types").KeyRef, curve: CurveData): void {
  const anim = getView(doc, viewName).animations[animName]!;
  const list = keyList(anim, ref);
  const k = list?.[findRefIndex(list, ref)];
  if (!k) return;
  if (curve === "linear") delete k.curve;
  else k.curve = curve;
}

export function getKey(anim: AnimationData | undefined, ref: import("./types").KeyRef | null): Record<string, unknown> | undefined {
  if (!anim || !ref) return undefined;
  const list = keyList(anim, ref);
  return list ? (list[findRefIndex(list, ref)] as unknown as Record<string, unknown>) : undefined;
}

export function cleanupAnimation(anim: AnimationData): void {
  for (const [b, tl] of Object.entries(anim.bones ?? {})) {
    for (const ch of ["rotate", "translate", "scale"] as const) if (tl[ch] && tl[ch]!.length === 0) delete tl[ch];
    if (!Object.keys(tl).length) delete anim.bones![b];
  }
  for (const [s, tl] of Object.entries(anim.slots ?? {})) {
    for (const ch of ["attachment", "color"] as const) if (tl[ch] && tl[ch]!.length === 0) delete tl[ch];
    if (!Object.keys(tl).length) delete anim.slots![s];
  }
  if (anim.drawOrder && !anim.drawOrder.length) delete anim.drawOrder;
  if (anim.events && !anim.events.length) delete anim.events;
}

export function addEvent(doc: Doc, viewName: string, animName: string, time: number, name: string): void {
  const anim = getView(doc, viewName).animations[animName]!;
  (anim.events ??= []).push({ time, name });
  anim.events.sort((a, b) => a.time - b.time);
}
