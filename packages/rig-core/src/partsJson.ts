import { fromTRS, invert, multiply, rotationOf, type Affine } from "./math";
import type { BoneData, RigViewData, SlotData } from "./types";

/** One entry of a cut-out "parts.json" (the format produced by the Justice slicer tools). */
export interface PartsJsonPart {
  name: string;
  file?: string;
  width: number;
  height: number;
  /** Joint inside the part image (px). */
  pivot: [number, number];
  parent: string | null;
  /** Higher = in front. */
  z: number;
  /** Where the pivot sits in the assembled image. */
  assembled_position: [number, number];
  /** Limb axis angle from straight down in the setup pose (deg, + = clockwise). */
  rest_rotation_deg?: number | null;
  /** World rotation of the part image in the setup pose (deg). */
  setup_rotation_deg?: number | null;
}

export interface PartsJson {
  character?: string;
  assembled_canvas?: { width: number; height: number } | [number, number];
  parts: PartsJsonPart[];
}

export interface PartsImportOptions {
  /** Prefix for region/image names, e.g. "front" -> "front/head". */
  pathPrefix: string;
  /** Real image sizes (overrides width/height of parts.json), keyed by part name. */
  imageSizes?: Record<string, { width: number; height: number }>;
  /** Name of the root bone that is created at the feet (default "root"). */
  rootName?: string;
}

const r1 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Builds a rig view from a parts.json:
 * - a root bone at ground level, horizontally centered (skeleton origin = feet),
 * - one bone per part at its joint, aligned with the limb axis (rest_rotation_deg),
 * - one slot + region attachment per part, slots ordered by z.
 */
export function rigFromPartsJson(json: PartsJson, options: PartsImportOptions): RigViewData {
  const rootName = options.rootName ?? "root";
  const parts = json.parts;
  const byName = new Map(parts.map((p) => [p.name, p]));
  const size = (p: PartsJsonPart) => options.imageSizes?.[p.name] ?? { width: p.width, height: p.height };

  // Origin: horizontal center of the canvas (or of the parts), lowest pixel of all parts.
  let cx: number;
  const canvas = json.assembled_canvas;
  if (canvas) cx = (Array.isArray(canvas) ? canvas[0] : canvas.width) / 2;
  else {
    const xs = parts.flatMap((p) => [p.assembled_position[0] - p.pivot[0], p.assembled_position[0] - p.pivot[0] + size(p).width]);
    cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  }
  const ground = Math.max(...parts.map((p) => p.assembled_position[1] - p.pivot[1] + size(p).height));

  // Topological order (parents first), stable by original order.
  const ordered: PartsJsonPart[] = [];
  const placed = new Set<string>();
  const visit = (p: PartsJsonPart, stack: Set<string>) => {
    if (placed.has(p.name)) return;
    if (stack.has(p.name)) throw new Error(`Cycle in parts.json parents at "${p.name}"`);
    stack.add(p.name);
    const parent = p.parent ? byName.get(p.parent) : undefined;
    if (parent) visit(parent, stack);
    placed.add(p.name);
    ordered.push(p);
  };
  for (const p of parts) visit(p, new Set());

  const worldRot = (p: PartsJsonPart) => p.rest_rotation_deg ?? p.setup_rotation_deg ?? 0;
  const worlds = new Map<string, Affine>();
  const rootWorld = fromTRS(0, 0, 0, 1, 1);
  worlds.set(rootName, rootWorld);

  const bones: BoneData[] = [{ name: rootName, parent: null, x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1, length: 0 }];
  const slots: (SlotData & { z: number; idx: number })[] = [];
  const skin: RigViewData["skins"]["default"] = {};

  ordered.forEach((p) => {
    const parentName = p.parent && byName.has(p.parent) ? p.parent : rootName;
    const parentWorld = worlds.get(parentName)!;
    const wr = worldRot(p);
    const world = fromTRS(p.assembled_position[0] - cx, p.assembled_position[1] - ground, wr, 1, 1);
    worlds.set(p.name, world);
    const local = multiply(invert(parentWorld), world);

    const children = parts.filter((c) => c.parent === p.name);
    const firstChild = children.find((c) => !c.name.startsWith("hair"));
    const length = firstChild
      ? Math.hypot(firstChild.assembled_position[0] - p.assembled_position[0], firstChild.assembled_position[1] - p.assembled_position[1])
      : Math.max(8, (size(p).height - p.pivot[1]) * 0.7);

    bones.push({
      name: p.name,
      parent: parentName,
      x: r1(local.tx),
      y: r1(local.ty),
      rotation: r1(rotationOf(local)),
      scaleX: 1,
      scaleY: 1,
      length: r1(length),
    });

    const sz = size(p);
    const imageRot = p.setup_rotation_deg ?? 0;
    skin[p.name] = {
      [p.name]: {
        type: "region",
        path: `${options.pathPrefix}/${p.name}`,
        x: 0,
        y: 0,
        rotation: r1(imageRot - wr),
        scaleX: 1,
        scaleY: 1,
        width: sz.width,
        height: sz.height,
        pivotX: p.pivot[0],
        pivotY: p.pivot[1],
      },
    };
    slots.push({ name: p.name, bone: p.name, attachment: p.name, color: "ffffffff", z: p.z, idx: parts.indexOf(p) });
  });

  slots.sort((a, b) => a.z - b.z || a.idx - b.idx);
  return {
    skeleton: { bones },
    slots: slots.map(({ name, bone, attachment, color }) => ({ name, bone, attachment, color })),
    skins: { default: skin },
    animations: {},
  };
}
