// State invariants and a stable hash.
import { ITEMS, NE, R, NC } from './data.ts';
import { cell, maxPop } from './state.ts';
import type { State } from './types.ts';

export function check(S: State): string[] {
  const bad: string[] = [];
  const int = (v: number, what: string) => { if (!Number.isInteger(v)) bad.push(`${what} is not an integer: ${v}`); };
  const powers = NE + S.minors.length;
  for (const s of S.systems) {
    const at = `system ${s.id}`;
    if (s.owner < -1 || s.owner >= powers) bad.push(`${at}: bad owner`);
    if (S.cells[cell(S, s.x, s.y)] !== s.id) bad.push(`${at}: cell map`);
    int(s.pop, `${at} pop`); int(s.food, `${at} food`); int(s.prog, `${at} progress`); int(s.morale, `${at} morale`);
    if (s.pop < 0 || s.food < 0 || s.prog < 0) bad.push(`${at}: negative stock`);
    if (s.morale < R.morale.min || s.morale > R.morale.max) bad.push(`${at}: morale ${s.morale}`);
    if (s.owner >= 0 && s.pop > 0 && s.pop > Math.max(10, maxPop(S, s))) bad.push(`${at}: pop ${s.pop} far over max ${maxPop(S, s)}`);
    let workers = 0;
    for (let c = 0; c < NC; c++) { int(s.fac[c], `${at} facility`); int(s.work[c], `${at} workers`); if (s.fac[c] < 0 || s.work[c] < 0) bad.push(`${at}: negative facility or worker`); workers += s.work[c]; }
    if (s.owner >= 0 && workers > Math.floor(s.pop / R.economy.popPerWorker)) bad.push(`${at}: ${workers} workers for ${s.pop} pop`);
    if (s.batteries.length > R.economy.maxBatteries) bad.push(`${at}: too many batteries`);
    if (new Set(s.built).size !== s.built.length) bad.push(`${at}: duplicate building`);
  }
  const ids = new Set<number>();
  for (const f of S.fleets) {
    if (f.owner < 0 || f.owner >= powers) bad.push(`fleet ${f.id}: bad owner`);
    if (!(f.x >= 0 && f.y >= 0 && f.x < S.w && f.y < S.h)) bad.push(`fleet ${f.id}: off the map`);
    if (!f.ships.length || f.ships.length > R.fleet.cap) bad.push(`fleet ${f.id}: ${f.ships.length} ships`);
    if (ids.has(f.id)) bad.push(`duplicate id ${f.id}`);
    ids.add(f.id);
    for (const s of f.ships) {
      if (ids.has(s.id)) bad.push(`duplicate ship id ${s.id}`);
      ids.add(s.id);
      int(s.hull, `ship ${s.id} hull`); int(s.xp, `ship ${s.id} xp`);
      if (s.hull <= 0 || s.hull > ITEMS[s.d].hull!) bad.push(`ship ${s.id}: hull ${s.hull}`);
    }
  }
  for (const E of S.empires) {
    int(E.credits, `empire ${E.id} credits`);
    if (E.credits < 0) bad.push(`empire ${E.id}: negative credits`);
    for (const v of E.res) int(v, `empire ${E.id} research`);
    for (const v of E.level) if (v < 0 || v > 12) bad.push(`empire ${E.id}: level ${v}`);
    int(E.trust, `empire ${E.id} trust`);
    if (E.trust < 0 || E.trust > 1000) bad.push(`empire ${E.id}: trust ${E.trust}`);
    if (E.reports.length > R.intel.reportCap) bad.push(`empire ${E.id}: ${E.reports.length} reports`);
  }
  return bad;
}

/** The record kept for the screens is left out: no rule reads it, so games with and without it are the same game. */
export function hash(S: State): string {
  const text = JSON.stringify(S, (key, value) => key === 'dlog' ? undefined : value);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}
