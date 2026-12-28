// Where each ship is drawn. The engine knows only how far apart two groups are (long, medium or close), so a group
// stands as near the middle as its closest enemy is: the viewer's side on the left, the enemy on the right.
import { unitUrl } from '../art.ts';
import type { BattleFrame, BattleGroup } from '../../../../packages/worker/src/protocol.ts';

/** How far from the middle a group stands at long, medium and close range. */
export const RINGS = [58, 36, 14];
const SIZES: Record<string, number> = { Command: 11, Strike: 9.5, Warship: 9, Station: 14 };

export type Placed = {
  ref: number; side: number; group: number; x: number; y: number; z: number; size: number;
  art: string; url: string | undefined; cloaked: boolean;
};
export type GroupMark = { side: number; group: number; x: number; y: number; z: number; text: string };
export type Layout = { ships: Map<number, Placed>; groups: GroupMark[]; reach: number };

/** 1 when the side drawn on the left is side 1: a player sees their own ships there. */
export const leftSide = (viewer: number) => viewer === 1 ? 1 : 0;

export function layout(frame: BattleFrame, viewer: number): Layout {
  const ships = new Map<number, Placed>(), groups: GroupMark[] = [];
  let reach = 30;
  frame.sides.forEach((side, s) => {
    const left = s === leftSide(viewer), here = side.groups.filter(g => !g.left && g.ships.length);
    const columns = (g: BattleGroup) => Math.ceil(Math.sqrt(g.ships.length));
    const width = (g: BattleGroup) => columns(g) * 6 + 5;
    let z = -here.reduce((a, g) => a + width(g), 0) / 2;
    // the two lines run opposite ways, so the largest ships do not face each other head on
    for (const g of left ? here : [...here].reverse()) {
      let band = 0;
      for (const [a, b, r] of frame.bands) if ((s === 0 ? a : b) === g.i && r > band) band = r;
      const x = (left ? -1 : 1) * RINGS[band], cols = columns(g), rows = Math.ceil(g.ships.length / cols), middle = z + width(g) / 2;
      g.ships.forEach((ship, k) => {
        // rows stack away from the middle, so a big group does not spill into the enemy
        const back = Math.floor(k / cols), px = x + (left ? -1 : 1) * back * 6, pz = middle + (k % cols - (cols - 1) / 2) * 6;
        ships.set(ship.ref, {
          ref: ship.ref, side: s, group: g.i, x: px, y: 4 + (k * 37 % 5), z: pz, size: SIZES[g.type] ?? 7,
          art: g.art, url: unitUrl(g.art), cloaked: g.cloaked
        });
        reach = Math.max(reach, Math.hypot(px, pz));
      });
      groups.push({ side: s, group: g.i, x: x + (left ? -1 : 1) * (rows - 1) * 3, y: 12, z: middle, text: `${g.cls} ×${g.ships.length}${g.cloaked ? ' (cloaked)' : ''}` });
      z += width(g);
    }
  });
  return { ships, groups, reach };
}

export type Marks = { own: Set<number>; target: Set<number> };
