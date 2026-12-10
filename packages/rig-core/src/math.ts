/** 2D affine matrix [a c tx; b d ty] (same layout as PixiJS Matrix). */
export interface Affine {
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
}

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function identity(): Affine {
  return { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
}

/** Local transform: translate(x,y) * rotate(rotationDeg) * scale(sx,sy). */
export function fromTRS(x: number, y: number, rotationDeg: number, sx: number, sy: number): Affine {
  const r = rotationDeg * DEG2RAD;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return { a: cos * sx, b: sin * sx, c: -sin * sy, d: cos * sy, tx: x, ty: y };
}

/** Returns m1 * m2 (apply m2 first, then m1). */
export function multiply(m1: Affine, m2: Affine): Affine {
  return {
    a: m1.a * m2.a + m1.c * m2.b,
    b: m1.b * m2.a + m1.d * m2.b,
    c: m1.a * m2.c + m1.c * m2.d,
    d: m1.b * m2.c + m1.d * m2.d,
    tx: m1.a * m2.tx + m1.c * m2.ty + m1.tx,
    ty: m1.b * m2.tx + m1.d * m2.ty + m1.ty,
  };
}

export function invert(m: Affine): Affine {
  const det = m.a * m.d - m.b * m.c;
  if (Math.abs(det) < 1e-12) return identity();
  const id = 1 / det;
  return {
    a: m.d * id,
    b: -m.b * id,
    c: -m.c * id,
    d: m.a * id,
    tx: (m.c * m.ty - m.d * m.tx) * id,
    ty: (m.b * m.tx - m.a * m.ty) * id,
  };
}

export function apply(m: Affine, x: number, y: number): { x: number; y: number } {
  return { x: m.a * x + m.c * y + m.tx, y: m.b * x + m.d * y + m.ty };
}

/** Applies only the linear part (no translation) - for direction vectors / deltas. */
export function applyVector(m: Affine, x: number, y: number): { x: number; y: number } {
  return { x: m.a * x + m.c * y, y: m.b * x + m.d * y };
}

/** World rotation (degrees) of the matrix X axis. */
export function rotationOf(m: Affine): number {
  return Math.atan2(m.b, m.a) * RAD2DEG;
}

export function scaleOf(m: Affine): { x: number; y: number } {
  return { x: Math.hypot(m.a, m.b), y: Math.hypot(m.c, m.d) };
}

/** Normalizes an angle in degrees to (-180, 180]. */
export function normalizeDeg(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
