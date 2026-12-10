/**
 * Scripting API for `pnpm rig apply`.
 *
 * A script is a .ts/.js module whose default export receives a `RigApi`:
 *
 * ```ts
 * import type { RigScript } from "../../packages/rig-cli/src/api";
 * export default ((rig) => {
 *   rig.use("side");
 *   rig.addAnimation("wave", { duration: 1, overwrite: true });
 *   rig.poses("wave", {
 *     0:   { upper_arm_near: 0 },
 *     0.5: { upper_arm_near: -120 },
 *     1:   { upper_arm_near: 0 },
 *   });
 *   rig.addEvent("wave", 0.5, "hit");
 * }) satisfies RigScript;
 * ```
 *
 * CONVENTIONS (same as the file format, see docs/FORMAT.md)
 * - Rotation in degrees, positive = clockwise on screen. +x right, +y down.
 * - Animation values are RELATIVE to the bone's setup pose: rotate/translate are added, scale is multiplied.
 *   Pass `{ absolute: true }` to `poses()/pose()` to give absolute local values instead
 *   (rotation = the local rotation of the bone, x/y = local position).
 * - Times are seconds, unless an option says `unit: "frames"` (frames of `rig.fps`).
 */
import {
  applyAnimation,
  computeWorld,
  formatColor,
  parseColor,
  rotationOf,
  setupPose,
  type AnimationData,
  type BoneData,
  type CharacterData,
  type CurveData,
  type RigViewData,
  type SlotData,
} from "@sprite-rig/rig-core/core";

export type BoneProp = "rotate" | "translate" | "scale";
export type SlotProp = "attachment" | "color" | "alpha";
export type Curve = CurveData;
export type Vec2 = { x: number; y: number } | [number, number];

export interface BoneInfo {
  name: string;
  parent: string | null;
  /** Depth in the hierarchy (root = 0). */
  depth: number;
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  length: number;
  children: string[];
}
export interface SlotInfo {
  name: string;
  bone: string;
  attachment: string | null;
  color: string;
  /** Attachment names available in the default skin. */
  attachments: string[];
}
export interface AnimationInfo {
  name: string;
  duration: number;
  bones: string[];
  slots: string[];
  events: { time: number; name: string }[];
  keyCount: number;
}

/** What a bone does at one pose. A bare number means `{ rotate: number }`. */
export type BonePose =
  | number
  | {
      /** rotation (degrees) */
      rotate?: number;
      /** translation (x / y, pixels) */
      x?: number;
      y?: number;
      /** uniform scale (number) or per axis */
      scale?: number | Vec2;
      /** curve of the segment that starts at this key (applies to every channel set here) */
      curve?: Curve;
    };
export type PoseSpec = Record<string, BonePose>;

export interface PoseOptions {
  /** Interpret values as absolute local values instead of offsets from the setup pose. Default false. */
  absolute?: boolean;
  /** Unit of the times. Default "seconds". */
  unit?: "seconds" | "frames";
  /** Default curve for every key written by this call (a per-bone `curve` wins). */
  curve?: Curve;
}

export interface MirrorOptions {
  /**
   * "lr": left/right mirror: swaps paired bones and negates rotation and X translation (also on unpaired bones such as the torso).
   * "swap": only swaps the timelines of paired bones (e.g. near/far in a side view = shift the phase of a cycle).
   * Default: "lr" when pairs are _L/_R (or _left/_right), "swap" when pairs are _near/_far.
   */
  mode?: "lr" | "swap";
  /** Extra / explicit pairs [boneA, boneB]. */
  pairs?: [string, string][];
  overwrite?: boolean;
}

const TIME_DECIMALS = 10000;
const EPS = 1e-4;
const rt = (t: number) => Math.round(t * TIME_DECIMALS) / TIME_DECIMALS;
const rv = (v: number) => Math.round(v * 1000) / 1000;

function upsert<K extends { time: number }>(keys: K[], key: K): void {
  const i = keys.findIndex((k) => Math.abs(k.time - key.time) < EPS);
  if (i >= 0) keys[i] = key;
  else {
    keys.push(key);
    keys.sort((a, b) => a.time - b.time);
  }
}

const toVec = (v: Vec2): { x: number; y: number } => (Array.isArray(v) ? { x: v[0], y: v[1] } : v);

/** Operations on ONE view (front / side / back ...). */
export class ViewApi {
  constructor(
    protected readonly root: CharacterData,
    private readonly viewName: string,
  ) {}

  /** Name of the view this handle targets. */
  get name(): string {
    return this.viewName;
  }

  /** The raw view data (mutable). */
  get data(): RigViewData {
    const v = this.root.views[this.name];
    if (!v) throw new Error(`View "${this.name}" does not exist. Available: ${Object.keys(this.root.views).join(", ")}`);
    return v;
  }
  /** Frames per second used by `unit: "frames"` and `f()`. */
  get fps(): number {
    return this.root.fps;
  }
  /** Frame number -> seconds. `rig.f(6)` = 0.2 at 30 fps. */
  f(frame: number): number {
    return rt(frame / this.fps);
  }

  // -------------------------------------------------------- discovery
  listBones(): BoneInfo[] {
    const bones = this.data.skeleton.bones;
    const depth = new Map<string, number>();
    return bones.map((b) => {
      const d = b.parent ? (depth.get(b.parent) ?? 0) + 1 : 0;
      depth.set(b.name, d);
      return {
        name: b.name,
        parent: b.parent,
        depth: d,
        x: b.x,
        y: b.y,
        rotation: b.rotation,
        scaleX: b.scaleX,
        scaleY: b.scaleY,
        length: b.length,
        children: bones.filter((c) => c.parent === b.name).map((c) => c.name),
      };
    });
  }
  bone(name: string): BoneData {
    const b = this.data.skeleton.bones.find((x) => x.name === name);
    if (!b) throw new Error(`Unknown bone "${name}" in view "${this.name}". Bones: ${this.data.skeleton.bones.map((x) => x.name).join(", ")}`);
    return b;
  }
  /** Setup (rest) local rotation of a bone in degrees. */
  setupRotation(bone: string): number {
    return this.bone(bone).rotation;
  }
  listSlots(): SlotInfo[] {
    return this.data.slots.map((s) => ({
      name: s.name,
      bone: s.bone,
      attachment: s.attachment,
      color: s.color,
      attachments: Object.keys(this.data.skins.default[s.name] ?? {}),
    }));
  }
  slot(name: string): SlotData {
    const s = this.data.slots.find((x) => x.name === name);
    if (!s) throw new Error(`Unknown slot "${name}" in view "${this.name}". Slots: ${this.data.slots.map((x) => x.name).join(", ")}`);
    return s;
  }
  listAnimations(): AnimationInfo[] {
    return Object.entries(this.data.animations).map(([name, a]) => {
      let keyCount = 0;
      for (const tl of Object.values(a.bones ?? {})) keyCount += (tl.rotate?.length ?? 0) + (tl.translate?.length ?? 0) + (tl.scale?.length ?? 0);
      for (const tl of Object.values(a.slots ?? {})) keyCount += (tl.attachment?.length ?? 0) + (tl.color?.length ?? 0);
      keyCount += (a.drawOrder?.length ?? 0) + (a.events?.length ?? 0);
      return {
        name,
        duration: a.duration,
        bones: Object.keys(a.bones ?? {}),
        slots: Object.keys(a.slots ?? {}),
        events: (a.events ?? []).map((e) => ({ time: e.time, name: e.name })),
        keyCount,
      };
    });
  }
  hasAnimation(name: string): boolean {
    return !!this.data.animations[name];
  }
  animation(name: string): AnimationData {
    const a = this.data.animations[name];
    if (!a) throw new Error(`Unknown animation "${name}" in view "${this.name}". Animations: ${Object.keys(this.data.animations).join(", ") || "(none)"}`);
    return a;
  }

  /**
   * World position / rotation of a bone (in skeleton space: x right, y down, origin = ground point between the feet),
   * at the setup pose or at `time` of an animation. Handy to check that feet touch the ground (y close to 0) or that a hand reaches a target.
   */
  boneWorld(bone: string, at?: { animation: string; time: number }): { x: number; y: number; rotation: number } {
    const view = this.data;
    const pose = setupPose(view);
    if (at) applyAnimation(view, this.animation(at.animation), at.time, pose);
    const world = computeWorld(view, pose);
    const i = view.skeleton.bones.findIndex((b) => b.name === bone);
    if (i < 0) this.bone(bone);
    const m = world[i]!;
    return { x: rv(m.tx), y: rv(m.ty), rotation: rv(rotationOf(m)) };
  }

  // -------------------------------------------------------- animations
  /** Creates an empty animation. Throws if it exists unless `overwrite: true`. */
  addAnimation(name: string, opts: { duration: number; overwrite?: boolean }): string {
    if (!(opts.duration > 0)) throw new Error(`addAnimation("${name}"): duration must be > 0`);
    if (this.data.animations[name] && !opts.overwrite)
      throw new Error(`Animation "${name}" already exists in view "${this.name}". Pass { overwrite: true } to replace it.`);
    this.data.animations[name] = { duration: rt(opts.duration) };
    return name;
  }
  removeAnimation(name: string): void {
    this.animation(name);
    delete this.data.animations[name];
  }
  renameAnimation(from: string, to: string): void {
    const a = this.animation(from);
    if (this.data.animations[to]) throw new Error(`Animation "${to}" already exists`);
    this.data.animations = Object.fromEntries(Object.entries(this.data.animations).map(([k, v]) => [k === from ? to : k, v === a ? a : v]));
  }
  setDuration(anim: string, duration: number): void {
    if (!(duration > 0)) throw new Error("duration must be > 0");
    this.animation(anim).duration = rt(duration);
  }
  duplicateAnimation(from: string, to: string, opts: { overwrite?: boolean } = {}): string {
    const src = this.animation(from);
    if (this.data.animations[to] && !opts.overwrite) throw new Error(`Animation "${to}" already exists. Pass { overwrite: true }.`);
    this.data.animations[to] = JSON.parse(JSON.stringify(src));
    return to;
  }
  /** Multiplies every key time (and the duration) by `factor`: 2 = twice as slow. */
  retime(anim: string, factor: number): void {
    if (!(factor > 0)) throw new Error("factor must be > 0");
    const a = this.animation(anim);
    a.duration = rt(a.duration * factor);
    const scale = (keys?: { time: number }[]) => keys?.forEach((k) => (k.time = rt(k.time * factor)));
    for (const tl of Object.values(a.bones ?? {})) (scale(tl.rotate), scale(tl.translate), scale(tl.scale));
    for (const tl of Object.values(a.slots ?? {})) (scale(tl.attachment), scale(tl.color));
    scale(a.drawOrder);
    scale(a.events);
  }

  /**
   * Left/right mirrors an animation into a new one (see MirrorOptions). Pairs are detected from bone names:
   * `_L/_R`, `_l/_r`, `_left/_right`, `_near/_far`.
   */
  mirrorAnimation(from: string, to: string, opts: MirrorOptions = {}): string {
    const src = this.animation(from);
    if (this.data.animations[to] && !opts.overwrite) throw new Error(`Animation "${to}" already exists. Pass { overwrite: true }.`);
    const pairs: [string, string][] = [...(opts.pairs ?? [])];
    const names = this.data.skeleton.bones.map((b) => b.name);
    let sawLR = false;
    let sawNearFar = false;
    for (const [a, b, lr] of [["_L", "_R", true], ["_l", "_r", true], ["_left", "_right", true], ["_near", "_far", false]] as const) {
      for (const n of names) {
        if (n.endsWith(a)) {
          const other = n.slice(0, -a.length) + b;
          if (names.includes(other)) {
            pairs.push([n, other]);
            if (lr) sawLR = true;
            else sawNearFar = true;
          }
        }
      }
    }
    const mode = opts.mode ?? (sawLR || !sawNearFar ? "lr" : "swap");
    const partner = new Map<string, string>();
    for (const [a, b] of pairs) (partner.set(a, b), partner.set(b, a));
    const out: AnimationData = JSON.parse(JSON.stringify(src));
    if (src.bones) {
      out.bones = {};
      for (const [bone, tl] of Object.entries(src.bones)) {
        const target = partner.get(bone) ?? bone;
        const copy = JSON.parse(JSON.stringify(tl)) as typeof tl;
        if (mode === "lr") {
          copy.rotate?.forEach((k) => (k.value = -k.value));
          copy.translate?.forEach((k) => (k.x = -k.x));
        }
        out.bones[target] = copy;
      }
    }
    if (src.slots) {
      out.slots = {};
      for (const [slot, tl] of Object.entries(src.slots)) out.slots[partner.get(slot) ?? slot] = JSON.parse(JSON.stringify(tl));
    }
    this.data.animations[to] = out;
    return to;
  }

  /** Makes an animation loop seamlessly: copies the first key of every timeline to time = duration. */
  closeLoop(anim: string): void {
    const a = this.animation(anim);
    const end = a.duration;
    const close = <K extends { time: number }>(keys?: K[]) => {
      if (!keys?.length) return;
      const first = keys[0]!;
      if (Math.abs(keys[keys.length - 1]!.time - end) > EPS) keys.push({ ...JSON.parse(JSON.stringify(first)), time: end, curve: undefined });
      else if (keys.length > 1) {
        const last = keys[keys.length - 1] as Record<string, unknown>;
        for (const [k, v] of Object.entries(first)) if (k !== "time" && k !== "curve") last[k] = JSON.parse(JSON.stringify(v));
      }
    };
    for (const tl of Object.values(a.bones ?? {})) (close(tl.rotate), close(tl.translate), close(tl.scale));
    for (const tl of Object.values(a.slots ?? {})) close(tl.color);
  }

  /** Removes keys. `clearTimeline(anim)` clears everything; add a bone and optionally a property to be narrower. */
  clearTimeline(anim: string, bone?: string, prop?: BoneProp): void {
    const a = this.animation(anim);
    if (!bone) {
      delete a.bones;
      delete a.slots;
      delete a.drawOrder;
      delete a.events;
      return;
    }
    const tl = a.bones?.[bone];
    if (!tl) return;
    if (prop) delete tl[prop];
    else delete a.bones![bone];
  }

  // -------------------------------------------------------- keys
  /**
   * Sets (or replaces) a bone key.
   * - "rotate": `value` is a number (degrees offset from setup rotation).
   * - "translate": `value` is {x,y} or [x,y] (pixels offset from setup position).
   * - "scale": `value` is a number (uniform) or {x,y} / [x,y] (multiplier of setup scale).
   * `curve` is the curve of the segment that STARTS at this key.
   */
  key(anim: string, bone: string, prop: "rotate", time: number, value: number, curve?: Curve): void;
  key(anim: string, bone: string, prop: "translate", time: number, value: Vec2, curve?: Curve): void;
  key(anim: string, bone: string, prop: "scale", time: number, value: number | Vec2, curve?: Curve): void;
  key(anim: string, bone: string, prop: BoneProp, time: number, value: number | Vec2, curve?: Curve): void {
    const a = this.animation(anim);
    this.bone(bone);
    const t = rt(time);
    if (t < 0) throw new Error(`key(): negative time ${time}`);
    if (t > a.duration + 1e-6) throw new Error(`key(${anim}, ${bone}, ${prop}): time ${t} > duration ${a.duration}. Increase the duration (setDuration) or fix the time.`);
    const tl = ((a.bones ??= {})[bone] ??= {});
    const c = curve && curve !== "linear" ? { curve } : {};
    if (prop === "rotate") {
      if (typeof value !== "number") throw new Error("key(rotate): value must be a number");
      upsert((tl.rotate ??= []), { time: t, value: rv(value), ...c });
    } else if (prop === "translate") {
      if (typeof value === "number") throw new Error("key(translate): value must be {x,y} or [x,y]");
      const v = toVec(value);
      upsert((tl.translate ??= []), { time: t, x: rv(v.x), y: rv(v.y), ...c });
    } else if (prop === "scale") {
      const v = typeof value === "number" ? { x: value, y: value } : toVec(value);
      upsert((tl.scale ??= []), { time: t, x: rv(v.x), y: rv(v.y), ...c });
    } else throw new Error(`key(): unknown property "${String(prop)}" (use rotate | translate | scale)`);
  }

  /**
   * Keys a slot property.
   * - "attachment": value = attachment name or null (hide).
   * - "color": value = "rrggbb" or "rrggbbaa" hex tint (no #).
   * - "alpha": value = 0..1 (keeps the tint of the slot's setup color).
   */
  keySlot(anim: string, slot: string, prop: "attachment", time: number, value: string | null): void;
  keySlot(anim: string, slot: string, prop: "color", time: number, value: string, curve?: Curve): void;
  keySlot(anim: string, slot: string, prop: "alpha", time: number, value: number, curve?: Curve): void;
  keySlot(anim: string, slot: string, prop: SlotProp, time: number, value: string | number | null, curve?: Curve): void {
    const a = this.animation(anim);
    const s = this.slot(slot);
    const t = rt(time);
    if (t > a.duration + 1e-6) throw new Error(`keySlot(${anim}, ${slot}, ${prop}): time ${t} > duration ${a.duration}`);
    const tl = ((a.slots ??= {})[slot] ??= {});
    const c = curve && curve !== "linear" ? { curve } : {};
    if (prop === "attachment") {
      if (value !== null && typeof value !== "string") throw new Error("keySlot(attachment): value must be a name or null");
      if (value !== null && !this.data.skins.default[slot]?.[value])
        throw new Error(`Slot "${slot}" has no attachment "${value}". Available: ${Object.keys(this.data.skins.default[slot] ?? {}).join(", ") || "(none)"}`);
      upsert((tl.attachment ??= []), { time: t, name: value });
    } else if (prop === "color") {
      if (typeof value !== "string" || !/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(value)) throw new Error('keySlot(color): value must be "rrggbb" or "rrggbbaa"');
      upsert((tl.color ??= []), { time: t, color: (value.length === 6 ? value + "ff" : value).toLowerCase(), ...c });
    } else if (prop === "alpha") {
      if (typeof value !== "number") throw new Error("keySlot(alpha): value must be a number 0..1");
      const base = parseColor(s.color);
      upsert((tl.color ??= []), { time: t, color: formatColor({ ...base, a: Math.max(0, Math.min(1, value)) }), ...c });
    } else throw new Error(`keySlot(): unknown property "${String(prop)}"`);
  }

  /** Sets a draw order key: `order` lists ALL slot names back to front. */
  keyDrawOrder(anim: string, time: number, order: string[]): void {
    const a = this.animation(anim);
    for (const n of order) this.slot(n);
    upsert((a.drawOrder ??= []), { time: rt(time), order: [...order] });
  }

  addEvent(anim: string, time: number, name: string, payload: { int?: number; float?: number; string?: string } = {}): void {
    const a = this.animation(anim);
    const t = rt(time);
    if (t > a.duration + 1e-6) throw new Error(`addEvent(${anim}, "${name}"): time ${t} > duration ${a.duration}`);
    (a.events ??= []).push({ time: t, name, ...payload });
    a.events.sort((x, y) => x.time - y.time);
  }

  // -------------------------------------------------------- pose helpers
  /**
   * Keys several bones at one time. `spec` maps bone name -> rotation number or { rotate, x, y, scale, curve }.
   *
   * ```ts
   * rig.pose("kick", 0.4, { thigh_near: -95, shin_near: 10, torso: { rotate: -20, y: 4 } });
   * ```
   * Values are offsets from the setup pose unless `{ absolute: true }`.
   */
  pose(anim: string, time: number, spec: PoseSpec, opts: PoseOptions = {}): void {
    const t = opts.unit === "frames" ? this.f(time) : time;
    for (const [bone, p] of Object.entries(spec)) {
      const b = this.bone(bone);
      const o = typeof p === "number" ? { rotate: p } : p;
      const curve = o.curve ?? opts.curve;
      const abs = !!opts.absolute;
      if (o.rotate !== undefined) this.key(anim, bone, "rotate", t, abs ? o.rotate - b.rotation : o.rotate, curve);
      if (o.x !== undefined || o.y !== undefined) {
        // A missing axis keeps the setup value (0 offset); merge with an existing key at the same time.
        const existing = this.animation(anim).bones?.[bone]?.translate?.find((k) => Math.abs(k.time - rt(t)) < EPS);
        const x = o.x !== undefined ? (abs ? o.x - b.x : o.x) : (existing?.x ?? 0);
        const y = o.y !== undefined ? (abs ? o.y - b.y : o.y) : (existing?.y ?? 0);
        this.key(anim, bone, "translate", t, { x, y }, curve);
      }
      if (o.scale !== undefined) {
        const s = typeof o.scale === "number" ? { x: o.scale, y: o.scale } : toVec(o.scale);
        this.key(anim, bone, "scale", t, abs ? { x: s.x / (b.scaleX || 1), y: s.y / (b.scaleY || 1) } : s, curve);
      }
    }
  }

  /**
   * Keys a whole table of poses: `{ time: PoseSpec }`.
   *
   * ```ts
   * rig.poses("kick", { 0: { torso: 0 }, 0.4: { torso: -20 }, 0.8: { torso: 0 } });
   * rig.poses("kick", { 0: {...}, 12: {...} }, { unit: "frames" });
   * ```
   * Bones that are not mentioned at a time keep interpolating between their other keys.
   * To make a bone return to rest at the end, key it explicitly (rotation 0 = setup pose).
   */
  poses(anim: string, table: Record<string | number, PoseSpec>, opts: PoseOptions = {}): void {
    const times = Object.keys(table)
      .map(Number)
      .sort((a, b) => a - b);
    for (const t of times) this.pose(anim, t, table[t]!, opts);
  }

  /**
   * Keeps `bone` (e.g. the support foot "foot_far") where it is in the setup pose by moving the `root` bone
   * (default "pelvis") with translate keys. Typical use: a kick or a punch where one foot must stay on the ground.
   * It writes a translate key on `root` at every frame (`every: "frame"`) or only where keys already exist (`every: "key"`).
   * `axes: "y"` only keeps the height (feet may slide in x), "xy" (default) also keeps the horizontal position.
   * Call it AFTER keying the poses; the pelvis translate keys it replaces/creates take over any earlier ones.
   */
  plantBone(anim: string, opts: { bone: string; root?: string; axes?: "xy" | "y"; every?: "frame" | "key" }): void {
    const a = this.animation(anim);
    const view = this.data;
    const rootName = opts.root ?? "pelvis";
    const rootIdx = view.skeleton.bones.findIndex((b) => b.name === rootName);
    const boneIdx = view.skeleton.bones.findIndex((b) => b.name === opts.bone);
    if (rootIdx < 0) this.bone(rootName);
    if (boneIdx < 0) this.bone(opts.bone);
    const setup = this.boneWorld(opts.bone);
    const times = new Set<number>();
    if ((opts.every ?? "frame") === "frame") {
      const n = Math.round(a.duration * this.fps);
      for (let i = 0; i <= n; i++) times.add(rt(Math.min(a.duration, i / this.fps)));
      times.add(a.duration);
    }
    for (const k of a.bones?.[rootName]?.translate ?? []) times.add(k.time);
    for (const tl of Object.values(a.bones ?? {})) for (const ch of [tl.rotate, tl.translate, tl.scale]) for (const k of ch ?? []) times.add(k.time);
    const sorted = [...times].sort((x, y) => x - y);
    const rootSetup = view.skeleton.bones[rootIdx]!;
    const evalAt = (t: number) => {
      const pose = setupPose(view);
      applyAnimation(view, a, t, pose);
      const world = computeWorld(view, pose);
      return { pose, world };
    };
    // 1) materialise a translate key at every sample time without changing the pose
    const current = sorted.map((t) => {
      const { pose } = evalAt(t);
      return { x: pose.bones[rootIdx]!.x - rootSetup.x, y: pose.bones[rootIdx]!.y - rootSetup.y };
    });
    const tl = ((a.bones ??= {})[rootName] ??= {});
    tl.translate = sorted.map((t, i) => ({ time: t, x: rv(current[i]!.x), y: rv(current[i]!.y) }));
    // 2) correct each key so that `bone` is back at its setup world position (2 passes)
    const parentIdx = rootSetup.parent ? view.skeleton.bones.findIndex((b) => b.name === rootSetup.parent) : -1;
    for (let pass = 0; pass < 2; pass++) {
      sorted.forEach((t, i) => {
        const { world } = evalAt(t);
        const w = world[boneIdx]!;
        let dx = opts.axes === "y" ? 0 : setup.x - w.tx;
        let dy = setup.y - w.ty;
        if (parentIdx >= 0) {
          const pw = world[parentIdx]!;
          const det = pw.a * pw.d - pw.b * pw.c || 1;
          const lx = (pw.d * dx - pw.c * dy) / det;
          const ly = (-pw.b * dx + pw.a * dy) / det;
          dx = lx;
          dy = ly;
        }
        const key = tl.translate![i]!;
        key.x = rv(key.x + dx);
        key.y = rv(key.y + dy);
      });
    }
  }

  /** Keys every bone that already has keys in `anim` at `time` with the setup pose (value 0 / scale 1). Useful to close a one-shot move. */
  restPose(anim: string, time: number, bones?: string[]): void {
    const a = this.animation(anim);
    for (const bone of bones ?? Object.keys(a.bones ?? {})) {
      const tl = a.bones?.[bone];
      if (tl?.rotate) this.key(anim, bone, "rotate", time, 0);
      if (tl?.translate) this.key(anim, bone, "translate", time, { x: 0, y: 0 });
      if (tl?.scale) this.key(anim, bone, "scale", time, { x: 1, y: 1 });
    }
  }
}

/**
 * The object passed to a script. It IS a ViewApi bound to the "current" view (default: the character's default view);
 * switch with `rig.use("front")`. `rig.view("side")` gives an independent handle on another view.
 */
export class RigApi extends ViewApi {
  private current: string;
  constructor(readonly character: CharacterData) {
    super(character, character.defaultView);
    this.current = character.defaultView;
  }
  override get name(): string {
    return this.current;
  }
  /** Names of all views. */
  get viewNames(): string[] {
    return Object.keys(this.character.views);
  }
  /** Makes `view` the target of every following call on `rig`. */
  use(view: string): this {
    if (!this.character.views[view]) throw new Error(`Unknown view "${view}". Available: ${this.viewNames.join(", ")}`);
    this.current = view;
    return this;
  }
  /** Independent handle for another view: `rig.view("front").addAnimation(...)`. */
  view(name: string): ViewApi {
    return new ViewApi(this.character, name);
  }
  getView(name: string = this.current): RigViewData {
    return this.view(name).data;
  }
  setFps(fps: number): void {
    this.character.fps = fps;
  }
}

/** Type of a script's default export. */
export type RigScript = (rig: RigApi) => void | Promise<void>;
