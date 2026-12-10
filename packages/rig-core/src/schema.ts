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

export interface Issue {
  /** JSON path, e.g. views.side.animations.walk.bones.thigh_near.rotate[3] */
  path: string;
  message: string;
}

export interface DetailedValidation {
  ok: boolean;
  errors: Issue[];
  warnings: Issue[];
  data?: CharacterData;
}

/** Formats a path array as a JSON path: a.b[3].c */
export function formatPath(path: readonly (string | number | symbol)[]): string {
  let out = "";
  for (const p of path) {
    if (typeof p === "number") out += `[${p}]`;
    else out += out ? `.${String(p)}` : String(p);
  }
  return out || "(root)";
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length]![b.length]!;
}

/** ' (did you mean "x"?)' for the closest candidate, or a short list when nothing is close. */
export function suggest(name: string, candidates: Iterable<string>): string {
  const list = [...candidates];
  let best: string | null = null;
  let bestD = Infinity;
  for (const c of list) {
    const d = levenshtein(name.toLowerCase(), c.toLowerCase());
    if (d < bestD) (bestD = d), (best = c);
  }
  if (best !== null && bestD <= Math.max(2, Math.floor(name.length / 3))) return ` (did you mean "${best}"?)`;
  return list.length && list.length <= 30 ? ` (available: ${list.join(", ")})` : "";
}

const TIME_EPS = 1e-6;

function checkKeys(
  keys: readonly { time: number }[] | undefined,
  path: string,
  duration: number,
  errors: Issue[],
  warnings: Issue[],
  opts: { allowDuplicateTimes?: boolean } = {},
): void {
  if (!keys) return;
  keys.forEach((k, i) => {
    const at = `${path}[${i}]`;
    if (k.time > duration + TIME_EPS) errors.push({ path: at, message: `time ${k.time} > duration ${duration} (extend the animation duration or move the key)` });
    if (i > 0) {
      const prev = keys[i - 1]!.time;
      if (k.time < prev) errors.push({ path: at, message: `time ${k.time} < previous key time ${prev} (keys must be sorted by time, ascending)` });
      else if (k.time - prev < TIME_EPS && !opts.allowDuplicateTimes) warnings.push({ path: at, message: `duplicate key time ${k.time} (the later key wins)` });
    }
  });
}

function checkCurves(keys: readonly { curve?: unknown }[] | undefined, path: string, errors: Issue[]): void {
  keys?.forEach((k, i) => {
    if (Array.isArray(k.curve)) {
      const c = k.curve as number[];
      if (c[0]! < 0 || c[0]! > 1 || c[2]! < 0 || c[2]! > 1) errors.push({ path: `${path}[${i}].curve`, message: "bezier x1 and x2 must be within [0, 1]" });
    }
  });
}

/** Structural (zod) + semantic validation. Errors make a file unusable; warnings are advice. */
export function validateCharacterDetailed(input: unknown): DetailedValidation {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const res = CharacterSchema.safeParse(input);
  if (!res.success) {
    for (const i of res.error.issues) {
      const path = formatPath(i.path);
      let message = i.message;
      if (i.path[i.path.length - 1] === "curve")
        message = 'invalid curve; use "linear" | "stepped" | "easeIn" | "easeOut" | "easeInOut" or [x1, y1, x2, y2]';
      errors.push({ path, message });
    }
    return { ok: false, errors, warnings };
  }
  const data = res.data as CharacterData;
  if (!data.views[data.defaultView])
    errors.push({ path: "defaultView", message: `view "${data.defaultView}" does not exist${suggest(data.defaultView, Object.keys(data.views))}` });
  for (const [viewName, view] of Object.entries(data.views)) {
    const v = `views.${viewName}`;
    const boneNames = new Set<string>();
    const allBones = view.skeleton.bones.map((b) => b.name);
    view.skeleton.bones.forEach((b, i) => {
      const at = `${v}.skeleton.bones[${i}]`;
      if (boneNames.has(b.name)) errors.push({ path: at, message: `bone "${b.name}" is duplicated` });
      if (b.parent !== null && !boneNames.has(b.parent)) {
        const later = allBones.includes(b.parent);
        errors.push({
          path: `${at}.parent`,
          message: later
            ? `parent "${b.parent}" must appear BEFORE "${b.name}" in the bones array`
            : `unknown parent bone "${b.parent}"${suggest(b.parent, allBones)}`,
        });
      }
      boneNames.add(b.name);
      if (b.scaleX === 0 || b.scaleY === 0) warnings.push({ path: at, message: `bone "${b.name}" has a zero scale (not invertible)` });
    });
    if (!view.skeleton.bones.some((b) => b.parent === null)) errors.push({ path: `${v}.skeleton.bones`, message: "no root bone (a bone with parent null)" });
    const slotNames = new Set<string>();
    const allSlots = view.slots.map((s) => s.name);
    view.slots.forEach((s, i) => {
      const at = `${v}.slots[${i}]`;
      if (slotNames.has(s.name)) errors.push({ path: at, message: `slot "${s.name}" is duplicated` });
      slotNames.add(s.name);
      if (!boneNames.has(s.bone)) errors.push({ path: `${at}.bone`, message: `unknown bone "${s.bone}"${suggest(s.bone, allBones)}` });
      if (s.attachment !== null && !Object.values(view.skins).some((sk) => sk[s.name]?.[s.attachment!]))
        errors.push({ path: `${at}.attachment`, message: `attachment "${s.attachment}" not found in any skin for slot "${s.name}"` });
    });
    for (const [skinName, skin] of Object.entries(view.skins)) {
      for (const slotName of Object.keys(skin)) {
        if (!slotNames.has(slotName)) errors.push({ path: `${v}.skins.${skinName}.${slotName}`, message: `unknown slot "${slotName}"${suggest(slotName, allSlots)}` });
      }
    }
    for (const [animName, anim] of Object.entries(view.animations)) {
      const a = `${v}.animations.${animName}`;
      const empty = !Object.keys(anim.bones ?? {}).length && !Object.keys(anim.slots ?? {}).length && !anim.drawOrder?.length && !anim.events?.length;
      if (empty) warnings.push({ path: a, message: "animation has no timelines or events" });
      for (const [boneName, tl] of Object.entries(anim.bones ?? {})) {
        const b = `${a}.bones.${boneName}`;
        if (!boneNames.has(boneName)) errors.push({ path: b, message: `unknown bone "${boneName}"${suggest(boneName, allBones)}` });
        for (const ch of ["rotate", "translate", "scale"] as const) {
          checkKeys(tl[ch], `${b}.${ch}`, anim.duration, errors, warnings);
          checkCurves(tl[ch], `${b}.${ch}`, errors);
        }
      }
      for (const [slotName, tl] of Object.entries(anim.slots ?? {})) {
        const sp = `${a}.slots.${slotName}`;
        if (!slotNames.has(slotName)) errors.push({ path: sp, message: `unknown slot "${slotName}"${suggest(slotName, allSlots)}` });
        checkKeys(tl.attachment, `${sp}.attachment`, anim.duration, errors, warnings);
        checkKeys(tl.color, `${sp}.color`, anim.duration, errors, warnings);
        checkCurves(tl.color, `${sp}.color`, errors);
        tl.attachment?.forEach((k, i) => {
          if (k.name !== null && !Object.values(view.skins).some((sk) => sk[slotName]?.[k.name!]))
            errors.push({ path: `${sp}.attachment[${i}]`, message: `attachment "${k.name}" not found in any skin for slot "${slotName}"` });
        });
      }
      checkKeys(anim.drawOrder, `${a}.drawOrder`, anim.duration, errors, warnings);
      anim.drawOrder?.forEach((k, i) => {
        const at = `${a}.drawOrder[${i}].order`;
        const seen = new Set<string>();
        for (const n of k.order) {
          if (!slotNames.has(n)) errors.push({ path: at, message: `unknown slot "${n}"${suggest(n, allSlots)}` });
          if (seen.has(n)) errors.push({ path: at, message: `slot "${n}" listed twice` });
          seen.add(n);
        }
        const missing = allSlots.filter((n) => !seen.has(n));
        if (missing.length) warnings.push({ path: at, message: `${missing.length} slot(s) missing from the order (they are appended at the front): ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? ", ..." : ""}` });
      });
      checkKeys(anim.events, `${a}.events`, anim.duration, errors, warnings, { allowDuplicateTimes: true });
    }
  }
  return errors.length ? { ok: false, errors, warnings } : { ok: true, errors, warnings, data };
}

export const formatIssue = (i: Issue) => `${i.path}: ${i.message}`;

/** Structural (zod) + semantic validation of a character file. */
export function validateCharacter(input: unknown): ValidationResult<CharacterData> {
  const r = validateCharacterDetailed(input);
  return r.ok ? { ok: true, data: r.data! } : { ok: false, errors: r.errors.map(formatIssue) };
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
