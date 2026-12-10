import { Container, Matrix, Sprite, Texture } from "pixi.js";
import { applyAnimation, eventsInRange } from "../animation";
import { rgbToNumber } from "../color";
import { multiply, type Affine } from "../math";
import { attachmentLocalMatrix, computeWorld, findAttachment, resetPose, setupPose, type Pose } from "../skeleton";
import type { AnimationData, CharacterData, EventKey, RigViewData } from "../types";

/** Resolves an atlas region / image name to a PixiJS texture. */
export type TextureResolver = (path: string) => Texture | undefined;

export interface RigInstanceOptions {
  /** View to show first (default: character.defaultView). */
  view?: string;
  skin?: string;
  /** Default cross-fade duration (seconds) used by play(). Default 0.12. */
  defaultMix?: number;
}

export type RigEventListener = (event: EventKey, animation: string, instance: RigInstance) => void;

interface Track {
  name: string;
  anim: AnimationData;
  time: number;
  loop: boolean;
}

/**
 * A playable character: owns a PixiJS Container with one Sprite per slot.
 *
 * ```ts
 * const rig = new RigInstance(loaded.character, loaded.texture, { view: "side" });
 * app.stage.addChild(rig.container);
 * rig.play("walk", true);
 * app.ticker.add((t) => rig.update(t.deltaMS / 1000));
 * ```
 */
export class RigInstance {
  readonly container = new Container();
  /** Current pose (setup + animation). Exposed for tools/debug. */
  pose!: Pose;
  /** World matrices of the bones after the last render (skeleton space, before the container transform). */
  world: Affine[] = [];
  timeScale = 1;
  paused = false;

  private character: CharacterData;
  private viewName: string;
  private skinName: string;
  private sprites: Sprite[] = [];
  private track: Track | null = null;
  private previous: Track | null = null;
  private mixTime = 0;
  private mixDuration = 0;
  private listeners = new Set<RigEventListener>();
  private completeListeners = new Set<(animation: string) => void>();
  private defaultMix: number;

  constructor(
    character: CharacterData,
    private readonly textures: TextureResolver,
    options: RigInstanceOptions = {},
  ) {
    this.character = character;
    this.viewName = options.view ?? character.defaultView;
    this.skinName = options.skin ?? "default";
    this.defaultMix = options.defaultMix ?? 0.12;
    this.container.sortableChildren = true;
    this.rebuild();
  }

  get view(): RigViewData {
    const v = this.character.views[this.viewName];
    if (!v) throw new Error(`View "${this.viewName}" not found`);
    return v;
  }
  get currentView(): string {
    return this.viewName;
  }
  get viewNames(): string[] {
    return Object.keys(this.character.views);
  }
  get animationNames(): string[] {
    return Object.keys(this.view.animations);
  }
  get currentAnimation(): string | null {
    return this.track?.name ?? null;
  }
  get time(): number {
    return this.track?.time ?? 0;
  }

  /** Mirrors the character horizontally (e.g. to make a right-facing side view face left). */
  set flipX(v: boolean) {
    this.container.scale.x = Math.abs(this.container.scale.x) * (v ? -1 : 1);
  }
  get flipX(): boolean {
    return this.container.scale.x < 0;
  }

  /** Replaces the character data (e.g. after editing) keeping the current view if it still exists. */
  setCharacter(character: CharacterData): void {
    this.character = character;
    if (!character.views[this.viewName]) this.viewName = character.defaultView;
    if (this.track && !this.view.animations[this.track.name]) this.track = null;
    else if (this.track) this.track.anim = this.view.animations[this.track.name]!;
    this.previous = null;
    this.rebuild();
  }

  /** Switches view (front/side/back...). Keeps playing an animation of the same name if the new view has it. */
  setView(name: string): void {
    if (!this.character.views[name]) throw new Error(`View "${name}" not found`);
    const playing = this.track;
    this.viewName = name;
    this.previous = null;
    this.track = null;
    this.rebuild();
    if (playing && this.view.animations[playing.name]) this.play(playing.name, playing.loop, 0);
  }

  setSkin(name: string): void {
    this.skinName = name;
    this.render();
  }

  /** Plays an animation of the current view. `mix` = cross-fade seconds from the previous one. */
  play(name: string, loop = true, mix = this.defaultMix): this {
    const anim = this.view.animations[name];
    if (!anim) throw new Error(`Animation "${name}" not found in view "${this.viewName}"`);
    if (this.track && mix > 0) {
      this.previous = this.track;
      this.mixTime = 0;
      this.mixDuration = mix;
    } else this.previous = null;
    this.track = { name, anim, time: 0, loop };
    this.render();
    return this;
  }

  /** Stops animating and returns to the setup pose. */
  stop(): void {
    this.track = null;
    this.previous = null;
    this.render();
  }

  /** Jumps the current animation to `time` seconds (no events fired). */
  setTime(time: number): void {
    if (this.track) this.track.time = this.wrap(this.track, time);
    this.render();
  }

  /** Advances time by dt seconds, fires events and renders. */
  update(dt: number): void {
    if (this.paused) return;
    dt *= this.timeScale;
    const tr = this.track;
    if (tr) {
      const last = tr.time;
      const raw = last + dt;
      let now = this.wrap(tr, raw);
      for (const ev of eventsInRange(tr.anim, last, now)) this.listeners.forEach((l) => l(ev, tr.name, this));
      if (!tr.loop && raw >= tr.anim.duration && last < tr.anim.duration) {
        now = tr.anim.duration;
        this.completeListeners.forEach((l) => l(tr.name));
      } else if (tr.loop && raw >= tr.anim.duration) {
        this.completeListeners.forEach((l) => l(tr.name));
      }
      tr.time = now;
    }
    if (this.previous) {
      this.previous.time = this.wrap(this.previous, this.previous.time + dt);
      this.mixTime += dt;
      if (this.mixTime >= this.mixDuration) this.previous = null;
    }
    this.render();
  }

  onEvent(listener: RigEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onComplete(listener: (animation: string) => void): () => void {
    this.completeListeners.add(listener);
    return () => this.completeListeners.delete(listener);
  }

  /** Computes the pose for the current state without rendering. */
  computePose(): Pose {
    const view = this.view;
    const pose = this.pose;
    resetPose(view, pose);
    if (this.previous) applyAnimation(view, this.previous.anim, this.previous.time, pose, 1);
    if (this.track) {
      const alpha = this.previous ? Math.min(1, this.mixTime / this.mixDuration) : 1;
      applyAnimation(view, this.track.anim, this.track.time, pose, alpha);
    }
    return pose;
  }

  /** Recomputes the pose from the current animation state and updates the sprites. */
  render(): void {
    this.renderPose(this.computePose());
  }

  /** Draws an arbitrary pose (used by the editor for scrubbing, onion skin, live edits). */
  renderPose(pose: Pose, root?: Affine): void {
    const view = this.view;
    this.world = computeWorld(view, pose, root);
    const boneIndex = new Map(view.skeleton.bones.map((b, i) => [b.name, i]));
    for (let order = 0; order < pose.drawOrder.length; order++) {
      const si = pose.drawOrder[order]!;
      const slot = view.slots[si]!;
      const sprite = this.sprites[si]!;
      sprite.zIndex = order;
      const sp = pose.slots[si]!;
      const att = findAttachment(view, this.skinName, slot.name, sp.attachment);
      const tex = att ? this.textures(att.path) : undefined;
      if (!att || !tex) {
        sprite.visible = false;
        continue;
      }
      sprite.visible = true;
      if (sprite.texture !== tex) sprite.texture = tex;
      const bw = this.world[boneIndex.get(slot.bone) ?? 0]!;
      let m = multiply(bw, attachmentLocalMatrix(att));
      // Texture may differ from the authored size (e.g. hi-res swap): fit it to width/height.
      const fx = att.width / (tex.width || att.width);
      const fy = att.height / (tex.height || att.height);
      if (fx !== 1 || fy !== 1) m = multiply(m, { a: fx, b: 0, c: 0, d: fy, tx: 0, ty: 0 });
      sprite.setFromMatrix(new Matrix(m.a, m.b, m.c, m.d, m.tx, m.ty));
      sprite.tint = rgbToNumber(sp.color);
      sprite.alpha = sp.color.a;
    }
  }

  destroy(): void {
    this.container.destroy({ children: true });
    this.listeners.clear();
    this.completeListeners.clear();
  }

  private wrap(tr: Track, t: number): number {
    const d = tr.anim.duration;
    if (tr.loop) return d > 0 ? ((t % d) + d) % d : 0;
    return Math.min(Math.max(t, 0), d);
  }

  private rebuild(): void {
    for (const s of this.sprites) s.destroy();
    this.sprites = [];
    this.container.removeChildren();
    const view = this.view;
    this.pose = setupPose(view);
    for (const slot of view.slots) {
      const s = new Sprite(Texture.EMPTY);
      s.label = slot.name;
      this.sprites.push(s);
      this.container.addChild(s);
    }
    this.render();
  }
}
