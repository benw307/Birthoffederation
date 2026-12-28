// Seeded integer generators (mulberry32). Each stream is one uint32 kept in the state.
export type Rand = (n: number) => number;
export function next(state: number): [number, number] {
  const s = (state + 0x6D2B79F5) >>> 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [s, (t ^ (t >>> 14)) >>> 0];
}
export function rng(seed: number): Rand {
  let s = seed >>> 0;
  return (n: number) => { const [a, v] = next(s); s = a; return v % n; };
}
/** A generator whose position lives in holder[key], so it survives saves. */
export function stream<K extends string>(holder: Record<K, number>, key: K): Rand {
  return (n: number) => { const [a, v] = next(holder[key]); holder[key] = a; return v % n; };
}
export function mix(...parts: number[]): number {
  let h = 0x811c9dc5;
  for (const p of parts) { h = Math.imul(h ^ (p >>> 0), 0x01000193) >>> 0; h ^= h >>> 13; }
  return h >>> 0;
}
