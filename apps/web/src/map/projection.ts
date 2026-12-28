// The map's tilted plane. World units are sectors; screen units are CSS pixels. No drawing here.

/** (u, v) is the world point shown at (cx, cy); size is a sector's width there; h is the view's height. */
export type Camera = { u: number; v: number; size: number; cx: number; cy: number; h: number };

/** Rows look this much shorter than columns. */
export const SQUASH = 0.86;
/** How strongly far rows shrink: about the same across the screen at any zoom. */
const TILT = 0.45;
export const tilt = (c: Camera) => TILT * c.size * SQUASH / Math.max(1, c.h);

export function project(c: Camera, u: number, v: number): [number, number, number] {
  const dv = v - c.v, p = 1 / Math.max(0.35, 1 - tilt(c) * dv);
  return [c.cx + (u - c.u) * c.size * p, c.cy + dv * c.size * SQUASH * p, p];
}
export function unproject(c: Camera, x: number, y: number): [number, number] {
  const k = tilt(c), Y = (y - c.cy) / (c.size * SQUASH), dv = Y / Math.max(0.05, 1 + k * Y);
  const p = 1 / Math.max(0.35, 1 - k * dv);
  return [c.u + (x - c.cx) / (c.size * p), c.v + dv];
}
/** Moves the camera so that the world point (u, v) is shown at (x, y). */
export function anchor(c: Camera, u: number, v: number, x: number, y: number): void {
  const k = tilt(c), Y = (y - c.cy) / (c.size * SQUASH), dv = Y / Math.max(0.05, 1 + k * Y);
  const p = 1 / Math.max(0.35, 1 - k * dv);
  c.v = v - dv;
  c.u = u - (x - c.cx) / (c.size * p);
}
