import { z } from "zod";
import { FORMAT_VERSION, type AtlasData, type CharacterData } from "./types";

const num = z.number().finite();
const hexColor = z.string().regex(/^[0-9a-fA-F]{8}$/, "color must be 'rrggbbaa' hex");
const curve = z.union([
  z.enum(["linear", "stepped", "easeIn", "easeOut", "easeInOut"]),
  z.tuple([num, num, num, num]),
]);

export const BoneSchema = z.object({
  name: z.string().min(1),
  parent: z.string().nullable(),
  x: num,
  y: num,
  rotation: num,
  scaleX: num,
  scaleY: num,
  length: num.min(0),
});

export const SlotSchema = z.object({
  name: z.string().min(1),
  bone: z.string().min(1),
  attachment: z.string().nullable(),
  color: hexColor,
});

export const RegionAttachmentSchema = z.object({
  type: z.literal("region"),
  path: z.string().min(1),
  x: num,
  y: num,
  rotation: num,
  scaleX: num,
  scaleY: num,
  width: num.positive(),
  height: num.positive(),
  pivotX: num,
  pivotY: num,
});

const SkinSchema = z.record(z.string(), z.record(z.string(), RegionAttachmentSchema));

const time = num.min(0);
const AnimationSchema = z.object({
  duration: num.positive(),
  bones: z
    .record(
      z.string(),
      z.object({
        rotate: z.array(z.object({ time, value: num, curve: curve.optional() })).optional(),
        translate: z.array(z.object({ time, x: num, y: num, curve: curve.optional() })).optional(),
        scale: z.array(z.object({ time, x: num, y: num, curve: curve.optional() })).optional(),
      }),
    )
    .optional(),
  slots: z
    .record(
      z.string(),
      z.object({
        attachment: z.array(z.object({ time, name: z.string().nullable() })).optional(),
        color: z.array(z.object({ time, color: hexColor, curve: curve.optional() })).optional(),
      }),
    )
    .optional(),
  drawOrder: z.array(z.object({ time, order: z.array(z.string()) })).optional(),
  events: z
    .array(
      z.object({
        time,
        name: z.string().min(1),
        int: num.optional(),
        float: num.optional(),
        string: z.string().optional(),
      }),
    )
    .optional(),
});

export const RigViewSchema = z.object({
  skeleton: z.object({ bones: z.array(BoneSchema).min(1) }),
  slots: z.array(SlotSchema),
  skins: z.object({ default: SkinSchema }).catchall(SkinSchema),
  animations: z.record(z.string(), AnimationSchema),
});

export const CharacterSchema = z.object({
  formatVersion: z.literal(FORMAT_VERSION),
  name: z.string(),
  fps: num.positive(),
  atlas: z.string(),
  defaultView: z.string().min(1),
  views: z.record(z.string(), RigViewSchema),
});

export const AtlasSchema = z.object({
  formatVersion: z.literal(FORMAT_VERSION),
  image: z.string().min(1),
  width: num.positive(),
  height: num.positive(),
  regions: z.record(z.string(), z.object({ x: num.min(0), y: num.min(0), w: num.positive(), h: num.positive() })),
});

export type ValidationResult<T> = { ok: true; data: T } | { ok: false; errors: string[] };

function isSorted(keys: { time: number }[] | undefined): boolean {
  if (!keys) return true;
  for (let i = 1; i < keys.length; i++) if (keys[i]!.time < keys[i - 1]!.time) return false;
  return true;
}

/** Structural (zod) + semantic validation of a character file. */
export function validateCharacter(input: unknown): ValidationResult<CharacterData> {
  const res = CharacterSchema.safeParse(input);
  if (!res.success) {
    return { ok: false, errors: res.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  }
  const data = res.data as CharacterData;
  const errors: string[] = [];
  if (!data.views[data.defaultView]) errors.push(`defaultView "${data.defaultView}" does not exist`);
  for (const [viewName, view] of Object.entries(data.views)) {
    const at = (s: string) => `views.${viewName}.${s}`;
    const seen = new Set<string>();
    for (const b of view.skeleton.bones) {
      if (seen.has(b.name)) errors.push(at(`bone "${b.name}" is duplicated`));
      if (b.parent !== null && !seen.has(b.parent)) errors.push(at(`bone "${b.name}" parent "${b.parent}" must exist and come first`));
      seen.add(b.name);
    }
    const slotNames = new Set<string>();
    for (const s of view.slots) {
      if (slotNames.has(s.name)) errors.push(at(`slot "${s.name}" is duplicated`));
      slotNames.add(s.name);
      if (!seen.has(s.bone)) errors.push(at(`slot "${s.name}" uses unknown bone "${s.bone}"`));
      if (s.attachment !== null && !view.skins.default[s.name]?.[s.attachment]) {
        const inOtherSkin = Object.values(view.skins).some((sk) => sk[s.name]?.[s.attachment!]);
        if (!inOtherSkin) errors.push(at(`slot "${s.name}" attachment "${s.attachment}" not found in any skin`));
      }
    }
    for (const [skinName, skin] of Object.entries(view.skins)) {
      for (const slotName of Object.keys(skin)) {
        if (!slotNames.has(slotName)) errors.push(at(`skin "${skinName}" references unknown slot "${slotName}"`));
      }
    }
    for (const [animName, anim] of Object.entries(view.animations)) {
      const a = (s: string) => at(`animations.${animName}: ${s}`);
      for (const [boneName, tl] of Object.entries(anim.bones ?? {})) {
        if (!seen.has(boneName)) errors.push(a(`unknown bone "${boneName}"`));
        if (!isSorted(tl.rotate) || !isSorted(tl.translate) || !isSorted(tl.scale)) errors.push(a(`keys of bone "${boneName}" are not sorted by time`));
      }
      for (const [slotName, tl] of Object.entries(anim.slots ?? {})) {
        if (!slotNames.has(slotName)) errors.push(a(`unknown slot "${slotName}"`));
        if (!isSorted(tl.attachment) || !isSorted(tl.color)) errors.push(a(`keys of slot "${slotName}" are not sorted by time`));
      }
      if (!isSorted(anim.drawOrder) || !isSorted(anim.events)) errors.push(a("drawOrder/events are not sorted by time"));
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, data };
}

export function validateAtlas(input: unknown): ValidationResult<AtlasData> {
  const res = AtlasSchema.safeParse(input);
  if (!res.success) {
    return { ok: false, errors: res.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  }
  return { ok: true, data: res.data as AtlasData };
}

export class RigFormatError extends Error {
  constructor(public readonly errors: string[]) {
    super(`Invalid rig file:\n- ${errors.slice(0, 20).join("\n- ")}`);
  }
}

/** Validates and returns the character, throwing RigFormatError on failure. */
export function parseCharacter(input: unknown): CharacterData {
  const r = validateCharacter(input);
  if (!r.ok) throw new RigFormatError(r.errors);
  return r.data;
}

export function parseAtlas(input: unknown): AtlasData {
  const r = validateAtlas(input);
  if (!r.ok) throw new RigFormatError(r.errors);
  return r.data;
}
