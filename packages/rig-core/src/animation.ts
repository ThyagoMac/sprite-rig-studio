import { applyCurve } from "./curves";
import { parseColor, type RGBA } from "./color";
import { lerp } from "./math";
import { boneIndexMap, slotIndexMap, type Pose } from "./skeleton";
import type { AnimationData, CurveData, EventKey, RigViewData } from "./types";

interface TimedKey {
  time: number;
  curve?: CurveData;
}

/** Index of the last key with key.time <= time, or -1 if time is before the first key. */
export function findKeyIndex(keys: readonly { time: number }[], time: number): number {
  let lo = 0;
  let hi = keys.length - 1;
  let res = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid]!.time <= time) {
      res = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return res;
}

/**
 * Returns [indexA, indexB, t] for interpolating a timeline at `time`.
 * Before the first key / after the last key the value is held.
 */
export function keySegment(keys: readonly TimedKey[], time: number): [number, number, number] {
  const i = findKeyIndex(keys, time);
  if (i < 0) return [0, 0, 0];
  if (i >= keys.length - 1) return [i, i, 0];
  const a = keys[i]!;
  const b = keys[i + 1]!;
  const span = b.time - a.time;
  const p = span <= 0 ? 1 : (time - a.time) / span;
  return [i, i + 1, applyCurve(a.curve, p)];
}

export function sampleNumber<K extends TimedKey>(keys: readonly K[], time: number, get: (k: K) => number): number {
  const [ia, ib, t] = keySegment(keys, time);
  return lerp(get(keys[ia]!), get(keys[ib]!), t);
}

export function sampleColor(keys: readonly (TimedKey & { color: string })[], time: number): RGBA {
  const [ia, ib, t] = keySegment(keys, time);
  const a = parseColor(keys[ia]!.color);
  const b = parseColor(keys[ib]!.color);
  return { r: lerp(a.r, b.r, t), g: lerp(a.g, b.g, t), b: lerp(a.b, b.b, t), a: lerp(a.a, b.a, t) };
}

/**
 * Applies an animation at `time` onto `pose`.
 * The pose is expected to hold the setup pose (see resetPose) when alpha = 1.
 * Values are relative to the SETUP pose of the view: rotate/translate add, scale multiplies.
 * With alpha < 1 the result is blended with what is already in `pose` (used for mixing).
 */
export function applyAnimation(view: RigViewData, anim: AnimationData, time: number, pose: Pose, alpha = 1): void {
  const bones = view.skeleton.bones;
  if (anim.bones) {
    const bIndex = boneIndexMap(view);
    for (const [boneName, tl] of Object.entries(anim.bones)) {
      const bi = bIndex.get(boneName);
      if (bi === undefined) continue;
      const setup = bones[bi]!;
      const p = pose.bones[bi]!;
      if (tl.rotate && tl.rotate.length) {
        const v = setup.rotation + sampleNumber(tl.rotate, time, (k) => k.value);
        p.rotation = lerp(p.rotation, v, alpha);
      }
      if (tl.translate && tl.translate.length) {
        const x = setup.x + sampleNumber(tl.translate, time, (k) => k.x);
        const y = setup.y + sampleNumber(tl.translate, time, (k) => k.y);
        p.x = lerp(p.x, x, alpha);
        p.y = lerp(p.y, y, alpha);
      }
      if (tl.scale && tl.scale.length) {
        const x = setup.scaleX * sampleNumber(tl.scale, time, (k) => k.x);
        const y = setup.scaleY * sampleNumber(tl.scale, time, (k) => k.y);
        p.scaleX = lerp(p.scaleX, x, alpha);
        p.scaleY = lerp(p.scaleY, y, alpha);
      }
    }
  }
  const sIndex = slotIndexMap(view);
  if (anim.slots) {
    for (const [slotName, tl] of Object.entries(anim.slots)) {
      const si = sIndex.get(slotName);
      if (si === undefined) continue;
      const p = pose.slots[si]!;
      if (tl.attachment && tl.attachment.length && alpha >= 0.5) {
        const i = findKeyIndex(tl.attachment, time);
        p.attachment = i < 0 ? view.slots[si]!.attachment : tl.attachment[i]!.name;
      }
      if (tl.color && tl.color.length) {
        const c = sampleColor(tl.color, time);
        p.color = {
          r: lerp(p.color.r, c.r, alpha),
          g: lerp(p.color.g, c.g, alpha),
          b: lerp(p.color.b, c.b, alpha),
          a: lerp(p.color.a, c.a, alpha),
        };
      }
    }
  }
  if (anim.drawOrder && anim.drawOrder.length && alpha >= 0.5) {
    const i = findKeyIndex(anim.drawOrder, time);
    if (i >= 0) {
      const order = anim.drawOrder[i]!.order.map((n) => sIndex.get(n)).filter((n): n is number => n !== undefined);
      // Slots missing from the key keep their relative order at the end.
      const missing = pose.drawOrder.filter((n) => !order.includes(n));
      pose.drawOrder = [...order, ...missing];
    }
  }
}

/** Events with lastTime < time <= nowTime (handles loop wrap when nowTime < lastTime). */
export function eventsInRange(anim: AnimationData, lastTime: number, nowTime: number): EventKey[] {
  const events = anim.events ?? [];
  if (nowTime >= lastTime) return events.filter((e) => e.time > lastTime && e.time <= nowTime);
  return events.filter((e) => e.time > lastTime || e.time <= nowTime);
}

/** All key times used by an animation (sorted, unique) - handy for editors. */
export function animationKeyTimes(anim: AnimationData): number[] {
  const set = new Set<number>();
  for (const tl of Object.values(anim.bones ?? {})) {
    for (const k of tl.rotate ?? []) set.add(k.time);
    for (const k of tl.translate ?? []) set.add(k.time);
    for (const k of tl.scale ?? []) set.add(k.time);
  }
  for (const tl of Object.values(anim.slots ?? {})) {
    for (const k of tl.attachment ?? []) set.add(k.time);
    for (const k of tl.color ?? []) set.add(k.time);
  }
  for (const k of anim.drawOrder ?? []) set.add(k.time);
  for (const k of anim.events ?? []) set.add(k.time);
  return [...set].sort((a, b) => a - b);
}
