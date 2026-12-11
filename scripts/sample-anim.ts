/**
 * Shared helpers for the sample builders (scripts/build-sample.ts, scripts/thrust-animations.ts, scripts/shewolf-animations.ts).
 * Animation values are offsets from the setup pose; times are written in seconds from 30 fps frame numbers.
 */
import type { AnimationData, CurveData, RigViewData } from "../packages/rig-core/src/core";

export const FPS = 30;
export const f = (frame: number) => Math.round((frame / FPS) * 10000) / 10000;

export class AnimBuilder {
  anim: AnimationData;
  constructor(
    private view: RigViewData,
    duration: number,
  ) {
    this.anim = { duration, bones: {}, slots: {}, events: [] };
  }
  private setupRot(bone: string) {
    const b = this.view.skeleton.bones.find((x) => x.name === bone);
    if (!b) throw new Error(`no bone ${bone}`);
    return b.rotation;
  }
  /** Rotation keys as deltas from the setup pose. */
  rot(bone: string, keys: [number, number, CurveData?][]) {
    this.setupRot(bone);
    const tl = (this.anim.bones![bone] ??= {});
    tl.rotate = keys.map(([fr, value, curve]) => ({ time: f(fr), value: round(value), ...(curve ? { curve } : {}) }));
    return this;
  }
  /** Rotation keys as absolute LOCAL rotations (converted to deltas). */
  rotLocal(bone: string, keys: [number, number, CurveData?][]) {
    const s = this.setupRot(bone);
    return this.rot(bone, keys.map(([fr, v, c]) => [fr, v - s, c] as [number, number, CurveData?]));
  }
  move(bone: string, keys: [number, number, number, CurveData?][]) {
    this.setupRot(bone);
    const tl = (this.anim.bones![bone] ??= {});
    tl.translate = keys.map(([fr, x, y, curve]) => ({ time: f(fr), x: round(x), y: round(y), ...(curve ? { curve } : {}) }));
    return this;
  }
  scale(bone: string, keys: [number, number, number, CurveData?][]) {
    this.setupRot(bone);
    const tl = (this.anim.bones![bone] ??= {});
    tl.scale = keys.map(([fr, x, y, curve]) => ({ time: f(fr), x: round(x), y: round(y), ...(curve ? { curve } : {}) }));
    return this;
  }
  color(slot: string, keys: [number, string, CurveData?][]) {
    const tl = (this.anim.slots![slot] ??= {});
    tl.color = keys.map(([fr, color, curve]) => ({ time: f(fr), color, ...(curve ? { curve } : {}) }));
    return this;
  }
  /** Attachment keys (null hides the slot), e.g. retracting claws. */
  attach(slot: string, keys: [number, string | null][]) {
    if (!this.view.slots.some((x) => x.name === slot)) throw new Error(`no slot ${slot}`);
    const tl = (this.anim.slots![slot] ??= {});
    tl.attachment = keys.map(([fr, name]) => ({ time: f(fr), name }));
    return this;
  }
  event(frame: number, name: string) {
    this.anim.events!.push({ time: f(frame), name });
    this.anim.events!.sort((a, b) => a.time - b.time);
    return this;
  }
  done(): AnimationData {
    if (!Object.keys(this.anim.slots!).length) delete this.anim.slots;
    if (!this.anim.events!.length) delete this.anim.events;
    return this.anim;
  }
}
export const round = (n: number) => Math.round(n * 100) / 100;
export const E: CurveData = "easeInOut";
