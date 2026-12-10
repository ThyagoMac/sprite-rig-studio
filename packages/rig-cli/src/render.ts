/**
 * Headless renderer (Node, @napi-rs/canvas). It uses rig-core's pure math (same bone transforms, attachment matrices,
 * draw order and slot color/alpha as the PixiJS runtime) and draws every slot with a 2D canvas.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GlobalFonts, createCanvas, type Canvas, type SKRSContext2D } from "@napi-rs/canvas";
import * as gifencNs from "gifenc";
import {
  apply,
  applyAnimation,
  attachmentLocalMatrix,
  computeWorld,
  eventsInRange,
  findAttachment,
  multiply,
  setupPose,
  type Affine,
  type CharacterData,
  type Pose,
  type RigViewData,
} from "@sprite-rig/rig-core/core";
import type { RegionImage } from "./io";

export interface RenderOptions {
  view?: string;
  /** Animation name, or "setup" for the setup pose. */
  animation: string;
  /** Explicit sample times (seconds). Default: evenly spaced frames over the animation. */
  times?: number[];
  /** Frames per second used to pick the number of frames. Default 12. */
  fps?: number;
  /** Pixels per world unit. Default 1. */
  scale?: number;
  bones?: boolean;
  onion?: boolean;
  /** Ghosts before/after for onion skin. Default 2. */
  onionCount?: number;
  /** Frames between ghosts. Default 1. */
  onionStep?: number;
  background?: string;
  /** Margin in output pixels. Default 24. */
  padding?: number;
  /** Also render a frame at t = duration (default: frames cover [0, duration)). */
  includeEnd?: boolean;
  /** Draw frame number/time in the corner of each frame. Default true. */
  label?: boolean;
  skin?: string;
}

export interface RenderedFrames {
  frames: Canvas[];
  times: number[];
  /** Event names crossed in each frame interval. */
  events: string[][];
  width: number;
  height: number;
  view: string;
  animation: string;
  duration: number;
  /** Seconds each frame is shown for (GIF delay). */
  frameDuration: number;
  scale: number;
}

// gifenc is CommonJS+ESM: the named exports exist under bundlers/vitest, only `default` under plain Node ESM.
const gifenc = ((gifencNs as { GIFEncoder?: unknown }).GIFEncoder ? gifencNs : (gifencNs as unknown as { default: typeof gifencNs }).default) as typeof gifencNs;
const { applyPalette, GIFEncoder, quantize } = gifenc;

const FONT_FAMILY = "RigMono";
let fontReady: boolean | null = null;
function ensureFont(): string {
  if (fontReady === null) {
    const path = join(dirname(fileURLToPath(import.meta.url)), "../fonts/DejaVuSansMono.ttf");
    try {
      fontReady = existsSync(path) && !!GlobalFonts.registerFromPath(path, FONT_FAMILY);
    } catch {
      fontReady = false;
    }
  }
  return fontReady ? FONT_FAMILY : "monospace";
}

function poseAt(view: RigViewData, animation: string, time: number): Pose {
  const pose = setupPose(view);
  if (animation !== "setup") {
    const anim = view.animations[animation];
    if (!anim) throw new Error(`Animation "${animation}" not found in view. Available: ${Object.keys(view.animations).join(", ") || "(none)"}`);
    applyAnimation(view, anim, time, pose);
  }
  return pose;
}

interface Slotdraw {
  region: RegionImage;
  m: Affine;
  alpha: number;
  tint: [number, number, number] | null;
  /** Draw as a flat silhouette of `tint` (onion skin) instead of multiplying. */
  flat?: boolean;
}

function slotDraws(view: RigViewData, skin: string, pose: Pose, world: Affine[], regions: Map<string, RegionImage>): Slotdraw[] {
  const out: Slotdraw[] = [];
  const boneIndex = new Map(view.skeleton.bones.map((b, i) => [b.name, i]));
  for (const si of pose.drawOrder) {
    const slot = view.slots[si]!;
    const sp = pose.slots[si]!;
    const att = findAttachment(view, skin, slot.name, sp.attachment);
    if (!att) continue;
    const region = regions.get(att.path);
    if (!region) continue;
    let m = multiply(world[boneIndex.get(slot.bone) ?? 0]!, attachmentLocalMatrix(att));
    // Same as RigInstance: fit the texture to the authored width/height.
    const fx = att.width / (region.sw || att.width);
    const fy = att.height / (region.sh || att.height);
    if (fx !== 1 || fy !== 1) m = multiply(m, { a: fx, b: 0, c: 0, d: fy, tx: 0, ty: 0 });
    const c = sp.color;
    const white = c.r > 0.999 && c.g > 0.999 && c.b > 0.999;
    out.push({ region, m, alpha: c.a, tint: white ? null : [c.r, c.g, c.b] });
  }
  return out;
}

interface Camera {
  scale: number;
  /** world -> pixel: px = wx * scale + ox */
  ox: number;
  oy: number;
}

function drawSlots(ctx: SKRSContext2D, draws: Slotdraw[], cam: Camera, alphaMul = 1): void {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  for (const d of draws) {
    const { region, m } = d;
    let source: Canvas | RegionImage["image"] = region.image;
    let sx = region.sx;
    let sy = region.sy;
    if (d.tint) {
      // Pixi tint = multiply RGB, keep alpha.
      const tmp = createCanvas(region.sw, region.sh);
      const t = tmp.getContext("2d");
      t.drawImage(region.image, region.sx, region.sy, region.sw, region.sh, 0, 0, region.sw, region.sh);
      t.globalCompositeOperation = d.flat ? "source-in" : "multiply";
      t.fillStyle = `rgb(${Math.round(d.tint[0] * 255)},${Math.round(d.tint[1] * 255)},${Math.round(d.tint[2] * 255)})`;
      t.fillRect(0, 0, region.sw, region.sh);
      if (!d.flat) {
        t.globalCompositeOperation = "destination-in";
        t.drawImage(region.image, region.sx, region.sy, region.sw, region.sh, 0, 0, region.sw, region.sh);
      }
      source = tmp;
      sx = 0;
      sy = 0;
    }
    ctx.setTransform(m.a * cam.scale, m.b * cam.scale, m.c * cam.scale, m.d * cam.scale, m.tx * cam.scale + cam.ox, m.ty * cam.scale + cam.oy);
    ctx.globalAlpha = d.alpha * alphaMul;
    ctx.drawImage(source, sx, sy, region.sw, region.sh, 0, 0, region.sw, region.sh);
  }
  ctx.globalAlpha = 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function drawBones(ctx: SKRSContext2D, view: RigViewData, world: Affine[], cam: Camera): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const px = (x: number, y: number): [number, number] => [x * cam.scale + cam.ox, y * cam.scale + cam.oy];
  view.skeleton.bones.forEach((b, i) => {
    const w = world[i]!;
    const o = px(w.tx, w.ty);
    if (b.length > 0) {
      const e = apply(w, 0, b.length);
      const ep = px(e.x, e.y);
      const dx = ep[0] - o[0];
      const dy = ep[1] - o[1];
      const len = Math.hypot(dx, dy) || 1;
      const half = Math.min(5, len * 0.12);
      const nx = (-dy / len) * half;
      const ny = (dx / len) * half;
      const mx = o[0] + dx * 0.18;
      const my = o[1] + dy * 0.18;
      ctx.beginPath();
      ctx.moveTo(o[0], o[1]);
      ctx.lineTo(mx + nx, my + ny);
      ctx.lineTo(ep[0], ep[1]);
      ctx.lineTo(mx - nx, my - ny);
      ctx.closePath();
      ctx.fillStyle = "rgba(143,176,255,0.35)";
      ctx.fill();
      ctx.strokeStyle = "rgba(143,176,255,0.95)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(o[0], o[1], 3, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  });
}

function drawBackground(ctx: SKRSContext2D, w: number, h: number, bg: string, cam: Camera): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // Ground line (y = 0) and vertical axis (x = 0).
  ctx.strokeStyle = "rgba(120,135,180,0.55)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, cam.oy);
  ctx.lineTo(w, cam.oy);
  ctx.stroke();
  ctx.strokeStyle = "rgba(120,135,180,0.22)";
  ctx.beginPath();
  ctx.moveTo(cam.ox, 0);
  ctx.lineTo(cam.ox, h);
  ctx.stroke();
}

/** Bounding box (world space) of everything drawn over all `times` (+ the ground origin). */
function worldBounds(view: RigViewData, skin: string, animation: string, times: number[], regions: Map<string, RegionImage>, bones: boolean) {
  let minX = 0, maxX = 0, minY = 0, maxY = 0;
  const add = (x: number, y: number) => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  };
  for (const t of times) {
    const pose = poseAt(view, animation, t);
    const world = computeWorld(view, pose);
    for (const d of slotDraws(view, skin, pose, world, regions)) {
      for (const [x, y] of [[0, 0], [d.region.sw, 0], [0, d.region.sh], [d.region.sw, d.region.sh]] as const) {
        const p = apply(d.m, x, y);
        add(p.x, p.y);
      }
    }
    if (bones) world.forEach((w) => add(w.tx, w.ty));
  }
  return { minX, maxX, minY, maxY };
}

export function sampleTimes(duration: number, fps: number, includeEnd = false): number[] {
  const n = Math.max(1, Math.round(duration * fps));
  const times: number[] = [];
  for (let i = 0; i < n; i++) times.push(Math.round(((i * duration) / n) * 10000) / 10000);
  if (includeEnd) times.push(duration);
  return times;
}

function labelText(i: number, t: number): string {
  return `f${i}  ${t.toFixed(3)}s`;
}

function drawLabel(ctx: SKRSContext2D, text: string, x: number, y: number, size = 12, color = "#e6e9f2"): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = `${size}px ${ensureFont()}`;
  ctx.textBaseline = "top";
  const w = ctx.measureText(text).width;
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(x - 3, y - 2, w + 6, size + 5);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Renders every frame of an animation (or a list of explicit times) with one fixed camera. */
export function renderFrames(character: CharacterData, regions: Map<string, RegionImage>, opts: RenderOptions): RenderedFrames {
  const viewName = opts.view ?? character.defaultView;
  const view = character.views[viewName];
  if (!view) throw new Error(`View "${viewName}" not found. Available: ${Object.keys(character.views).join(", ")}`);
  const skin = opts.skin ?? "default";
  const scale = opts.scale ?? 1;
  const fps = opts.fps ?? 12;
  const setup = opts.animation === "setup";
  const anim = setup ? undefined : view.animations[opts.animation];
  if (!setup && !anim) throw new Error(`Animation "${opts.animation}" not found in view "${viewName}". Available: ${Object.keys(view.animations).join(", ") || "(none)"}`);
  const duration = anim?.duration ?? 1;
  const times = opts.times ?? (setup ? [0] : sampleTimes(duration, fps, opts.includeEnd));
  const frameDuration = opts.times ? 1 / fps : times.length > 0 && !setup ? duration / Math.max(1, Math.round(duration * fps)) : 1 / fps;
  const onionCount = opts.onion ? (opts.onionCount ?? 2) : 0;
  const onionStep = Math.max(1, opts.onionStep ?? 1);
  const onionTimes = (t: number, i: number): { time: number; dir: -1 | 1; k: number }[] => {
    if (!onionCount || !anim) return [];
    const out: { time: number; dir: -1 | 1; k: number }[] = [];
    for (let k = 1; k <= onionCount; k++)
      for (const dir of [-1, 1] as const) {
        const j = i + dir * k * onionStep;
        const tt = times[((j % times.length) + times.length) % times.length]!;
        out.push({ time: opts.times ? Math.max(0, Math.min(duration, t + dir * k * onionStep * frameDuration)) : tt, dir, k });
      }
    return out;
  };

  const allTimes = [...times];
  times.forEach((t, i) => onionTimes(t, i).forEach((o) => allTimes.push(o.time)));
  const b = worldBounds(view, skin, opts.animation, allTimes, regions, !!opts.bones);
  const pad = opts.padding ?? 24;
  const width = Math.max(32, Math.ceil((b.maxX - b.minX) * scale + pad * 2));
  const height = Math.max(32, Math.ceil((b.maxY - b.minY) * scale + pad * 2));
  const cam: Camera = { scale, ox: pad - b.minX * scale, oy: pad - b.minY * scale };
  const bg = opts.background ?? "#1b1f2a";

  const frames: Canvas[] = [];
  const events: string[][] = [];
  times.forEach((t, i) => {
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d");
    drawBackground(ctx, width, height, bg, cam);
    for (const o of onionTimes(t, i)) {
      const pose = poseAt(view, opts.animation, o.time);
      const a = 0.4 * (1 - (o.k - 1) / (onionCount + 0.5));
      const tint: [number, number, number] = o.dir < 0 ? [1, 0.3, 0.3] : [0.3, 0.9, 0.45];
      const ghosts = slotDraws(view, skin, pose, computeWorld(view, pose), regions).map((d) => ({ ...d, tint, flat: true }));
      drawSlots(ctx, ghosts, cam, a);
    }
    const pose = poseAt(view, opts.animation, t);
    const world = computeWorld(view, pose);
    drawSlots(ctx, slotDraws(view, skin, pose, world, regions), cam);
    if (opts.bones) drawBones(ctx, view, world, cam);
    const evs = anim && !opts.times
      ? i === 0
        ? (anim.events ?? []).filter((e) => e.time <= t + 1e-9)
        : eventsInRange(anim, times[i - 1]!, t)
      : [];
    events.push(evs.map((e) => e.name));
    if (opts.label !== false) drawLabel(ctx, labelText(i, t) + (evs.length ? "  * " + evs.map((e) => e.name).join(",") : ""), 6, 6, 11);
    frames.push(canvas);
  });
  return { frames, times, events, width, height, view: viewName, animation: opts.animation, duration, frameDuration, scale };
}

/** Frames in a grid; each cell has a label strip with the frame number, time and events. */
export function makeContactSheet(r: RenderedFrames, opts: { cols?: number } = {}): Canvas {
  const n = r.frames.length;
  const cols = Math.max(1, Math.min(n, opts.cols ?? 6));
  const rows = Math.ceil(n / cols);
  const labelH = 34;
  const gap = 4;
  const headerH = 26;
  const W = cols * r.width + (cols + 1) * gap;
  const H = headerH + rows * (r.height + labelH) + (rows + 1) * gap;
  const sheet = createCanvas(W, H);
  const ctx = sheet.getContext("2d");
  ctx.fillStyle = "#0f1118";
  ctx.fillRect(0, 0, W, H);
  drawLabel(ctx, `${r.animation} | view ${r.view} | ${n} frames | ${r.duration.toFixed(3)}s | ${(1 / r.frameDuration).toFixed(1)} fps`, gap + 2, 6, 13, "#ffd27a");
  r.frames.forEach((f, i) => {
    const x = gap + (i % cols) * (r.width + gap);
    const y = headerH + gap + Math.floor(i / cols) * (r.height + labelH + gap);
    ctx.drawImage(f, x, y);
    ctx.fillStyle = "#171a24";
    ctx.fillRect(x, y + r.height, r.width, labelH);
    drawLabel(ctx, `frame ${i}`, x + 6, y + r.height + 4, 12, "#ffffff");
    drawLabel(ctx, `t=${r.times[i]!.toFixed(3)}s${r.events[i]!.length ? "  * " + r.events[i]!.join(",") : ""}`, x + 6, y + r.height + 19, 11, r.events[i]!.length ? "#ffe14d" : "#9aa3bd");
  });
  return sheet;
}

/** Encodes frames to an animated, looping GIF. */
export function encodeGif(r: RenderedFrames): Uint8Array {
  const gif = GIFEncoder();
  const delay = Math.max(20, Math.round(r.frameDuration * 1000));
  for (const f of r.frames) {
    const data = f.getContext("2d").getImageData(0, 0, r.width, r.height).data;
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);
    gif.writeFrame(index, r.width, r.height, { palette, delay, repeat: 0 });
  }
  gif.finish();
  return gif.bytes();
}

export function canvasToPng(c: Canvas): Buffer {
  return c.toBuffer("image/png");
}

export function countGifFrames(bytes: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < bytes.length - 3; i++) if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) n++;
  return n;
}
