import type { CurveData } from "./types";

export const NAMED_CURVES: Record<"easeIn" | "easeOut" | "easeInOut", [number, number, number, number]> = {
  easeIn: [0.42, 0, 1, 1],
  easeOut: [0, 0, 0.58, 1],
  easeInOut: [0.42, 0, 0.58, 1],
};

export const CURVE_NAMES = ["linear", "stepped", "easeIn", "easeOut", "easeInOut"] as const;

function bezierComponent(t: number, p1: number, p2: number): number {
  // Cubic bezier with P0 = 0 and P3 = 1.
  const it = 1 - t;
  return 3 * it * it * t * p1 + 3 * it * t * t * p2 + t * t * t;
}

/** Evaluates a CSS-style cubic-bezier(x1,y1,x2,y2) at progress x in [0,1]. */
export function cubicBezier(x: number, x1: number, y1: number, x2: number, y2: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  // Bisection on t so that bx(t) = x (robust, monotonic for x1,x2 in [0,1]).
  let lo = 0;
  let hi = 1;
  let t = x;
  for (let i = 0; i < 40; i++) {
    const bx = bezierComponent(t, x1, x2);
    if (Math.abs(bx - x) < 1e-7) break;
    if (bx < x) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return bezierComponent(t, y1, y2);
}

/** Maps linear progress p in [0,1] through the curve. "stepped" returns 0 until the next key. */
export function applyCurve(curve: CurveData | undefined, p: number): number {
  if (curve === undefined || curve === "linear") return p;
  if (curve === "stepped") return p >= 1 ? 1 : 0;
  const c = typeof curve === "string" ? NAMED_CURVES[curve] : curve;
  return cubicBezier(p, c[0], c[1], c[2], c[3]);
}
