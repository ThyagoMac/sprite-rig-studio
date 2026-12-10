import { Application, Container, Graphics, Texture } from "pixi.js";
import {
  RigInstance,
  apply,
  applyVector,
  attachmentLocalMatrix,
  computeWorld,
  findAttachment,
  invert,
  multiply,
  type Affine,
  type CharacterData,
  type Pose,
  type RegionAttachment,
} from "@sprite-rig/rig-core";
import { editorPose } from "../state/pose";
import { currentAnim, currentView, editor, fps, snapTime, useEditor, type EditorState } from "../state/store";
import { getAttachment, moveBonePivot, setAttachmentPivot, setBoneKey } from "../state/ops";
import type { BoneChannel, Tool } from "../state/types";

const COLORS = {
  bone: 0x8fb0ff,
  boneSel: 0xffa23a,
  slotSel: 0x3ad1ff,
  grid: 0x2a3040,
  axis: 0x4a5370,
  ground: 0x6a7598,
};

interface Drag {
  kind: "bone" | "slot" | "pan";
  name: string;
  tool: Tool;
  startWorld: { x: number; y: number };
  startScreen: { x: number; y: number };
  startPan: { x: number; y: number };
  /** Local values at drag start (pose values in Animate mode). */
  bone?: { x: number; y: number; rotation: number; scaleX: number; scaleY: number };
  boneWorld?: Affine;
  parentWorld?: Affine;
  att?: RegionAttachment;
  attWorld?: Affine;
  shift: boolean;
  moved: boolean;
}

interface AlphaMask {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

/**
 * Owns the PixiJS application of the editor viewport. It subscribes to the zustand store directly
 * (no React re-render per frame) and draws the rig with rig-core's RigInstance.
 */
export class ViewportController {
  app = new Application();
  private world = new Container();
  private grid = new Graphics();
  private ghostLayer = new Container();
  private overlay = new Graphics();
  private rig: RigInstance | null = null;
  private ghosts: RigInstance[] = [];
  private character: CharacterData | null = null;
  private textures = new Map<string, { url: string; tex: Texture }>();
  private masks = new Map<string, AlphaMask>();
  private loading = new Set<string>();
  private dirty = true;
  private zoom = 1;
  private pan = { x: 0, y: 0 };
  private drag: Drag | null = null;
  private unsub: (() => void) | null = null;
  private destroyed = false;
  private lastWorld: Affine[] = [];
  private lastPose: Pose | null = null;
  private resizeObs: ResizeObserver | null = null;

  async init(host: HTMLElement): Promise<void> {
    await this.app.init({ resizeTo: host, background: "#1a1d26", antialias: true, preference: "webgl" });
    if (this.destroyed) {
      this.app.destroy(true);
      return;
    }
    host.appendChild(this.app.canvas);
    this.world.addChild(this.grid, this.ghostLayer);
    this.app.stage.addChild(this.world);
    this.world.addChild(this.overlay); // overlay is re-added above the rig in ensureRig
    this.unsub = useEditor.subscribe(() => (this.dirty = true));
    this.app.ticker.add(() => this.tick());
    this.installInput(this.app.canvas);
    this.resizeObs = new ResizeObserver(() => {
      this.app.resize();
      this.dirty = true;
    });
    this.resizeObs.observe(host);
    this.fit();
  }

  destroy(): void {
    this.destroyed = true;
    this.unsub?.();
    this.resizeObs?.disconnect();
    try {
      this.app.destroy(true, { children: true });
    } catch {
      /* not initialised yet */
    }
  }

  // ------------------------------------------------------------------ camera

  fit(): void {
    const s = editor();
    const view = currentView(s);
    const pose = editorPose(s);
    const world = computeWorld(view, pose);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const add = (x: number, y: number) => {
      minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    };
    view.skeleton.bones.forEach((_, i) => add(world[i]!.tx, world[i]!.ty));
    view.slots.forEach((slot, si) => {
      const att = findAttachment(view, "default", slot.name, pose.slots[si]!.attachment);
      if (!att) return;
      const bi = view.skeleton.bones.findIndex((b) => b.name === slot.bone);
      const m = multiply(world[bi]!, attachmentLocalMatrix(att));
      for (const [x, y] of [[0, 0], [att.width, 0], [0, att.height], [att.width, att.height]] as const) {
        const p = apply(m, x, y);
        add(p.x, p.y);
      }
    });
    if (!isFinite(minX)) (minX = -100), (maxX = 100), (minY = -200), (maxY = 20);
    const w = this.app.screen.width || 800;
    const h = this.app.screen.height || 600;
    const bw = Math.max(50, maxX - minX);
    const bh = Math.max(50, maxY - minY);
    this.zoom = Math.min(4, Math.min(w / bw, h / bh) * 0.8);
    this.pan.x = w / 2 - ((minX + maxX) / 2) * this.zoom;
    this.pan.y = h / 2 - ((minY + maxY) / 2) * this.zoom;
    this.dirty = true;
  }

  private toWorld(clientX: number, clientY: number) {
    const r = this.app.canvas.getBoundingClientRect();
    return { x: (clientX - r.left - this.pan.x) / this.zoom, y: (clientY - r.top - this.pan.y) / this.zoom };
  }

  // ------------------------------------------------------------------ textures

  private texture = (path: string): Texture | undefined => {
    const img = editor().doc.images[path];
    if (!img) return undefined;
    const cached = this.textures.get(path);
    if (cached && cached.url === img.url) return cached.tex;
    if (!this.loading.has(path)) {
      this.loading.add(path);
      const el = new Image();
      el.onload = () => {
        const old = this.textures.get(path);
        this.textures.set(path, { url: img.url, tex: Texture.from(el) });
        if (old) old.tex.destroy(true);
        const c = document.createElement("canvas");
        c.width = el.naturalWidth;
        c.height = el.naturalHeight;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(el, 0, 0);
        this.masks.set(path, { w: c.width, h: c.height, data: ctx.getImageData(0, 0, c.width, c.height).data });
        this.loading.delete(path);
        this.dirty = true;
      };
      el.src = img.url;
    }
    return cached?.tex;
  };

  // ------------------------------------------------------------------ render loop

  private tick(): void {
    const s = editor();
    if (s.playing && s.mode === "animate") {
      const anim = currentAnim(s);
      if (anim) {
        let t = s.time + this.app.ticker.deltaMS / 1000;
        if (t > anim.duration) {
          if (s.loop) t = t % anim.duration;
          else {
            t = anim.duration;
            s.set({ playing: false });
          }
        }
        useEditor.setState({ time: t });
      }
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.render(editor());
  }

  private ensureRig(s: EditorState): RigInstance {
    const ch = s.doc.character;
    if (!this.rig) {
      this.rig = new RigInstance(ch, this.texture, { view: s.view });
      this.character = ch;
      this.world.addChild(this.rig.container);
      this.world.addChild(this.overlay);
    } else if (this.character !== ch) {
      this.character = ch;
      this.rig.setCharacter(ch);
      for (const g of this.ghosts) g.setCharacter(ch);
    }
    if (this.rig.currentView !== s.view) {
      this.rig.setView(s.view);
      for (const g of this.ghosts) g.setView(s.view);
    }
    return this.rig;
  }

  private render(s: EditorState): void {
    this.world.position.set(this.pan.x, this.pan.y);
    this.world.scale.set(this.zoom);
    const rig = this.ensureRig(s);
    const pose = editorPose(s);
    rig.renderPose(pose);
    this.lastPose = pose;
    this.lastWorld = rig.world;
    this.renderGhosts(s);
    this.drawGrid();
    this.drawOverlay(s);
  }

  private renderGhosts(s: EditorState): void {
    const anim = currentAnim(s);
    const want = s.mode === "animate" && s.onion.enabled && anim ? s.onion.count * 2 : 0;
    while (this.ghosts.length < want) {
      const g = new RigInstance(s.doc.character, this.texture, { view: s.view });
      this.ghosts.push(g);
      this.ghostLayer.addChild(g.container);
    }
    this.ghosts.forEach((g, i) => (g.container.visible = i < want));
    if (!want || !anim) return;
    const step = s.onion.step / fps(s);
    for (let i = 0; i < s.onion.count; i++) {
      for (const dir of [-1, 1] as const) {
        const g = this.ghosts[i * 2 + (dir === 1 ? 1 : 0)]!;
        let t = s.time + dir * (i + 1) * step;
        if (s.loop) t = ((t % anim.duration) + anim.duration) % anim.duration;
        else t = Math.min(anim.duration, Math.max(0, t));
        const pose = editorPose(s, t, false);
        const a = 0.32 * (1 - i / (s.onion.count + 0.5));
        for (const sp of pose.slots) sp.color = dir < 0 ? { r: 1, g: 0.35, b: 0.35, a } : { r: 0.35, g: 1, b: 0.5, a };
        g.renderPose(pose);
      }
    }
  }

  private drawGrid(): void {
    const g = this.grid.clear();
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    const x0 = -this.pan.x / this.zoom;
    const y0 = -this.pan.y / this.zoom;
    const x1 = x0 + w / this.zoom;
    const y1 = y0 + h / this.zoom;
    const step = this.zoom > 1.5 ? 25 : this.zoom > 0.5 ? 50 : 200;
    const lw = 1 / this.zoom;
    for (let x = Math.floor(x0 / step) * step; x < x1; x += step) g.moveTo(x, y0).lineTo(x, y1);
    for (let y = Math.floor(y0 / step) * step; y < y1; y += step) g.moveTo(x0, y).lineTo(x1, y);
    g.stroke({ color: COLORS.grid, width: lw });
    g.moveTo(0, y0).lineTo(0, y1).stroke({ color: COLORS.axis, width: lw });
    g.moveTo(x0, 0).lineTo(x1, 0).stroke({ color: COLORS.ground, width: 2 * lw });
  }

  private drawOverlay(s: EditorState): void {
    const g = this.overlay.clear();
    const view = currentView(s);
    const world = this.lastWorld;
    const lw = 1 / this.zoom;
    const selBone = s.selection?.type === "bone" ? s.selection.name : null;
    const selSlot = s.selection?.type === "slot" ? s.selection.name : null;

    if (s.showBones) {
      view.skeleton.bones.forEach((b, i) => {
        const w = world[i];
        if (!w) return;
        const sel = b.name === selBone;
        const color = sel ? COLORS.boneSel : COLORS.bone;
        const o = { x: w.tx, y: w.ty };
        if (b.length > 0) {
          const end = apply(w, 0, b.length);
          const dx = end.x - o.x;
          const dy = end.y - o.y;
          const len = Math.hypot(dx, dy) || 1;
          const width = Math.min(7 / this.zoom, len * 0.12);
          const px = (-dy / len) * width;
          const py = (dx / len) * width;
          const mx = o.x + dx * 0.18;
          const my = o.y + dy * 0.18;
          g.poly([o.x, o.y, mx + px, my + py, end.x, end.y, mx - px, my - py])
            .fill({ color, alpha: sel ? 0.55 : 0.28 })
            .stroke({ color, width: lw * (sel ? 2 : 1), alpha: 0.9 });
        } else {
          const r = 10 / this.zoom;
          g.moveTo(o.x - r, o.y).lineTo(o.x + r, o.y).moveTo(o.x, o.y - r).lineTo(o.x, o.y + r).stroke({ color, width: 2 * lw });
        }
        g.circle(o.x, o.y, 3.5 / this.zoom).fill({ color: sel ? COLORS.boneSel : 0xffffff, alpha: 0.9 });
      });
    }

    if (selSlot && this.lastPose) {
      const si = view.slots.findIndex((x) => x.name === selSlot);
      const slot = view.slots[si];
      const att = slot ? findAttachment(view, "default", slot.name, this.lastPose.slots[si]!.attachment) : undefined;
      if (slot && att) {
        const bw = world[view.skeleton.bones.findIndex((b) => b.name === slot.bone)]!;
        const m = multiply(bw, attachmentLocalMatrix(att));
        const c = [[0, 0], [att.width, 0], [att.width, att.height], [0, att.height]].map(([x, y]) => apply(m, x!, y!));
        g.poly(c.flatMap((p) => [p.x, p.y])).stroke({ color: COLORS.slotSel, width: 1.5 * lw });
        const pv = apply(m, att.pivotX, att.pivotY);
        const r = 8 / this.zoom;
        g.circle(pv.x, pv.y, r * 0.6).stroke({ color: COLORS.slotSel, width: 2 * lw });
        g.moveTo(pv.x - r, pv.y).lineTo(pv.x + r, pv.y).moveTo(pv.x, pv.y - r).lineTo(pv.x, pv.y + r).stroke({ color: COLORS.slotSel, width: lw });
      }
    }

    // Tool hint around the selection origin.
    const origin = this.selectionOrigin(s);
    if (origin && s.tool !== "select") {
      const r = 34 / this.zoom;
      const color = s.selection?.type === "slot" ? COLORS.slotSel : COLORS.boneSel;
      if (s.tool === "rotate") g.circle(origin.x, origin.y, r).stroke({ color, width: 1.5 * lw, alpha: 0.7 });
      if (s.tool === "scale") g.rect(origin.x - r * 0.7, origin.y - r * 0.7, r * 1.4, r * 1.4).stroke({ color, width: 1.5 * lw, alpha: 0.7 });
      if (s.tool === "move" || s.tool === "pivot") {
        g.moveTo(origin.x, origin.y).lineTo(origin.x + r, origin.y).stroke({ color: 0xff5a5a, width: 2 * lw });
        g.moveTo(origin.x, origin.y).lineTo(origin.x, origin.y + r).stroke({ color: 0x5aff7a, width: 2 * lw });
        if (s.tool === "pivot") g.circle(origin.x, origin.y, r * 0.35).stroke({ color, width: 2 * lw });
      }
    }
  }

  private selectionOrigin(s: EditorState): { x: number; y: number } | null {
    const view = currentView(s);
    if (s.selection?.type === "bone") {
      const w = this.lastWorld[view.skeleton.bones.findIndex((b) => b.name === s.selection!.name)];
      return w ? { x: w.tx, y: w.ty } : null;
    }
    if (s.selection?.type === "slot" && this.lastPose) {
      const si = view.slots.findIndex((x) => x.name === s.selection!.name);
      const slot = view.slots[si];
      const att = slot ? findAttachment(view, "default", slot.name, this.lastPose.slots[si]!.attachment) : undefined;
      if (!slot || !att) return null;
      const bw = this.lastWorld[view.skeleton.bones.findIndex((b) => b.name === slot.bone)]!;
      return apply(bw, att.x, att.y);
    }
    return null;
  }

  // ------------------------------------------------------------------ picking

  private pick(p: { x: number; y: number }): { type: "bone" | "slot"; name: string; bone?: string } | null {
    const s = editor();
    const view = currentView(s);
    const world = this.lastWorld;
    if (s.showBones) {
      let best: { name: string; d: number } | null = null;
      view.skeleton.bones.forEach((b, i) => {
        const w = world[i];
        if (!w) return;
        const o = { x: w.tx, y: w.ty };
        const e = b.length > 0 ? apply(w, 0, b.length) : o;
        const d = distToSegment(p, o, e);
        const tol = (b.length > 0 ? 5 : 9) / this.zoom;
        if (d < tol && (!best || d < best.d)) best = { name: b.name, d };
      });
      if (best) return { type: "bone", name: (best as { name: string }).name };
    }
    const pose = this.lastPose;
    if (!pose) return null;
    for (let k = pose.drawOrder.length - 1; k >= 0; k--) {
      const si = pose.drawOrder[k]!;
      const slot = view.slots[si]!;
      const att = findAttachment(view, "default", slot.name, pose.slots[si]!.attachment);
      if (!att) continue;
      const bw = world[view.skeleton.bones.findIndex((b) => b.name === slot.bone)];
      if (!bw) continue;
      const ip = apply(invert(multiply(bw, attachmentLocalMatrix(att))), p.x, p.y);
      if (ip.x < 0 || ip.y < 0 || ip.x >= att.width || ip.y >= att.height) continue;
      const mask = this.masks.get(att.path);
      if (mask) {
        const mx = Math.floor((ip.x / att.width) * mask.w);
        const my = Math.floor((ip.y / att.height) * mask.h);
        if (mask.data[(my * mask.w + mx) * 4 + 3]! < 24) continue;
      }
      return { type: "slot", name: slot.name, bone: slot.bone };
    }
    return null;
  }

  // ------------------------------------------------------------------ input

  private installInput(canvas: HTMLCanvasElement): void {
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const r = canvas.getBoundingClientRect();
        const sx = e.clientX - r.left;
        const sy = e.clientY - r.top;
        const wx = (sx - this.pan.x) / this.zoom;
        const wy = (sy - this.pan.y) / this.zoom;
        this.zoom = Math.min(20, Math.max(0.05, this.zoom * Math.exp(-e.deltaY * 0.0015)));
        this.pan.x = sx - wx * this.zoom;
        this.pan.y = sy - wy * this.zoom;
        this.dirty = true;
      },
      { passive: false },
    );
    canvas.addEventListener("pointerdown", (e) => this.onDown(e));
    canvas.addEventListener("pointermove", (e) => this.onMove(e));
    canvas.addEventListener("pointerup", (e) => this.onUp(e));
    canvas.addEventListener("pointercancel", (e) => this.onUp(e));
    canvas.addEventListener("dblclick", (e) => {
      const hit = this.pick(this.toWorld(e.clientX, e.clientY));
      if (hit?.type === "slot") editor().set({ selection: { type: "slot", name: hit.name } });
    });
  }

  private onDown(e: PointerEvent): void {
    this.app.canvas.setPointerCapture(e.pointerId);
    (document.activeElement as HTMLElement | null)?.blur?.();
    const s = editor();
    const p = this.toWorld(e.clientX, e.clientY);
    const base = {
      startWorld: p,
      startScreen: { x: e.clientX, y: e.clientY },
      startPan: { ...this.pan },
      shift: e.shiftKey,
      moved: false,
    };
    if (e.button === 1 || e.button === 2) {
      this.drag = { kind: "pan", name: "", tool: s.tool, ...base };
      return;
    }
    const hit = this.pick(p);
    let sel = s.selection;
    if (hit) {
      if (hit.type === "slot") {
        const keepSlot = e.altKey || (sel?.type === "slot" && sel.name === hit.name);
        sel = keepSlot ? { type: "slot", name: hit.name } : { type: "bone", name: hit.bone! };
      } else sel = { type: "bone", name: hit.name };
      if (sel.type !== s.selection?.type || sel.name !== s.selection?.name) s.set({ selection: sel });
    } else if (s.tool === "select") {
      if (s.selection) s.set({ selection: null });
      this.drag = { kind: "pan", name: "", tool: s.tool, ...base };
      return;
    }
    if (!sel || s.tool === "select") return;
    this.startDrag(sel.type, sel.name, s.tool, base);
  }

  private startDrag(kind: "bone" | "slot", name: string, tool: Tool, base: Omit<Drag, "kind" | "name" | "tool">): void {
    const s = editor();
    const view = currentView(s);
    if (s.mode === "animate" && kind === "slot") {
      s.setStatus("Attachments are edited in Setup mode (Tab). In Animate mode select a bone.");
      return;
    }
    if (s.mode === "animate" && !currentAnim(s)) {
      s.setStatus("Create or select an animation first.");
      return;
    }
    if (s.mode === "animate" && tool === "pivot") {
      s.setStatus("Pivot editing is a Setup mode operation.");
      return;
    }
    const pose = this.lastPose!;
    const drag: Drag = { kind, name, tool, ...base };
    if (kind === "bone") {
      const i = view.skeleton.bones.findIndex((b) => b.name === name);
      const b = view.skeleton.bones[i]!;
      drag.bone = { ...pose.bones[i]! };
      drag.boneWorld = this.lastWorld[i];
      const pi = b.parent ? view.skeleton.bones.findIndex((x) => x.name === b.parent) : -1;
      drag.parentWorld = pi >= 0 ? this.lastWorld[pi] : { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
    } else {
      const att = getAttachment(view, name);
      if (!att) return;
      const slot = view.slots.find((x) => x.name === name)!;
      drag.att = { ...att };
      drag.boneWorld = this.lastWorld[view.skeleton.bones.findIndex((b) => b.name === slot.bone)];
      drag.attWorld = multiply(drag.boneWorld!, attachmentLocalMatrix(att));
    }
    this.drag = drag;
    s.beginGesture();
  }

  private onMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    if (d.kind === "pan") {
      this.pan.x = d.startPan.x + (e.clientX - d.startScreen.x);
      this.pan.y = d.startPan.y + (e.clientY - d.startScreen.y);
      this.dirty = true;
      return;
    }
    const p = this.toWorld(e.clientX, e.clientY);
    if (!d.moved && Math.hypot(e.clientX - d.startScreen.x, e.clientY - d.startScreen.y) < 2) return;
    d.moved = true;
    if (d.kind === "bone") this.dragBone(d, p, e.shiftKey);
    else this.dragSlot(d, p, e.shiftKey);
  }

  private onUp(e: PointerEvent): void {
    const d = this.drag;
    this.drag = null;
    try {
      this.app.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (d && d.kind !== "pan") editor().endGesture(d.moved ? `${toolLabel(d.tool)} ${d.name}` : undefined);
  }

  private dragBone(d: Drag, p: { x: number; y: number }, shift: boolean): void {
    const s = editor();
    const start = d.bone!;
    const bw = d.boneWorld!;
    const o = { x: bw.tx, y: bw.ty };
    const next = { ...start };
    let channel: BoneChannel = "translate";
    if (d.tool === "move" || d.tool === "pivot") {
      const delta = applyVector(invert(d.parentWorld!), p.x - d.startWorld.x, p.y - d.startWorld.y);
      next.x = round(start.x + delta.x);
      next.y = round(start.y + delta.y);
      channel = "translate";
    } else if (d.tool === "rotate") {
      const a0 = Math.atan2(d.startWorld.y - o.y, d.startWorld.x - o.x);
      const a1 = Math.atan2(p.y - o.y, p.x - o.x);
      let delta = ((a1 - a0) * 180) / Math.PI;
      delta = ((delta + 540) % 360) - 180;
      const pw = d.parentWorld!;
      const flip = pw.a * pw.d - pw.b * pw.c < 0 ? -1 : 1;
      let r = start.rotation + delta * flip;
      if (shift) r = Math.round(r / 15) * 15;
      next.rotation = round(r);
      channel = "rotate";
    } else if (d.tool === "scale") {
      if (shift) {
        const inv = invert({ ...bw, tx: 0, ty: 0 });
        const l0 = applyVector(inv, d.startWorld.x - o.x, d.startWorld.y - o.y);
        const l1 = applyVector(inv, p.x - o.x, p.y - o.y);
        if (Math.abs(l0.x) > 2) next.scaleX = round(start.scaleX * (l1.x / l0.x));
        if (Math.abs(l0.y) > 2) next.scaleY = round(start.scaleY * (l1.y / l0.y));
      } else {
        const r0 = Math.hypot(d.startWorld.x - o.x, d.startWorld.y - o.y) || 1;
        const k = Math.hypot(p.x - o.x, p.y - o.y) / r0;
        next.scaleX = round(start.scaleX * k);
        next.scaleY = round(start.scaleY * k);
      }
      channel = "scale";
    }

    if (s.mode === "setup") {
      if (d.tool === "pivot") {
        s.live((doc) => moveBonePivot(doc, s.view, d.name, next.x, next.y));
      } else {
        s.live((doc) => {
          const b = doc.character.views[s.view]!.skeleton.bones.find((x) => x.name === d.name)!;
          Object.assign(b, { x: next.x, y: next.y, rotation: next.rotation, scaleX: next.scaleX, scaleY: next.scaleY });
        });
      }
      return;
    }
    // Animate mode
    const time = snapTime(s.time);
    if (s.autoKey) {
      s.live((doc) => setBoneKey(doc, s.view, s.anim!, d.name, channel, time, next));
    } else {
      s.set({ pending: { ...s.pending, [d.name]: { ...s.pending[d.name], ...pick(next, channel) } } });
    }
  }

  private dragSlot(d: Drag, p: { x: number; y: number }, shift: boolean): void {
    const s = editor();
    const start = d.att!;
    const bw = d.boneWorld!;
    const pivotWorld = apply(bw, start.x, start.y);
    const next: RegionAttachment = { ...start };
    if (d.tool === "move") {
      const delta = applyVector(invert(bw), p.x - d.startWorld.x, p.y - d.startWorld.y);
      next.x = round(start.x + delta.x);
      next.y = round(start.y + delta.y);
    } else if (d.tool === "rotate") {
      const a0 = Math.atan2(d.startWorld.y - pivotWorld.y, d.startWorld.x - pivotWorld.x);
      const a1 = Math.atan2(p.y - pivotWorld.y, p.x - pivotWorld.x);
      let r = start.rotation + (((((a1 - a0) * 180) / Math.PI + 540) % 360) - 180);
      if (shift) r = Math.round(r / 15) * 15;
      next.rotation = round(r);
    } else if (d.tool === "scale") {
      const r0 = Math.hypot(d.startWorld.x - pivotWorld.x, d.startWorld.y - pivotWorld.y) || 1;
      const k = Math.hypot(p.x - pivotWorld.x, p.y - pivotWorld.y) / r0;
      next.scaleX = round(start.scaleX * k);
      next.scaleY = round(start.scaleY * k);
    } else if (d.tool === "pivot") {
      const ip = apply(invert(d.attWorld!), p.x, p.y);
      setAttachmentPivot(next, round(ip.x), round(ip.y));
    }
    s.live((doc) => {
      const view = doc.character.views[s.view]!;
      const slot = view.slots.find((x) => x.name === d.name)!;
      const att = view.skins.default[d.name]![slot.attachment!]!;
      Object.assign(att, next);
    });
  }
}

function pick(v: { x: number; y: number; rotation: number; scaleX: number; scaleY: number }, ch: BoneChannel) {
  if (ch === "rotate") return { rotation: v.rotation };
  if (ch === "translate") return { x: v.x, y: v.y };
  return { scaleX: v.scaleX, scaleY: v.scaleY };
}

function toolLabel(t: Tool) {
  return { select: "Select", move: "Moved", rotate: "Rotated", scale: "Scaled", pivot: "Pivot of" }[t];
}

const round = (n: number) => Math.round(n * 100) / 100;

function distToSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Module-level handle so toolbar/shortcuts can call fit() etc. */
export const viewportApi: { current: ViewportController | null } = { current: null };
