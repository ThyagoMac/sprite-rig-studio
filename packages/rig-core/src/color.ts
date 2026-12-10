export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function parseColor(hex: string): RGBA {
  const h = hex.replace(/^#/, "").padEnd(8, "f");
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255;
  return { r: n(0), g: n(2), b: n(4), a: n(6) };
}

export function formatColor(c: RGBA): string {
  const f = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, "0");
  return f(c.r) + f(c.g) + f(c.b) + f(c.a);
}

export function rgbToNumber(c: RGBA): number {
  return (Math.round(c.r * 255) << 16) | (Math.round(c.g * 255) << 8) | Math.round(c.b * 255);
}
