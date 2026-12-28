// Ready-made battles for trying the battle screen without playing up to one. A practice game is a real game of one
// turn: the same engine and screens, but the computer gives no orders and it is never autosaved.
import { newGame } from '../../sim/src/index.ts';
import { ITEMS, CIVS, R } from '../../sim/src/data.ts';
import { cell, relMake, setOwner, WAR } from '../../sim/src/state.ts';
import type { State, Order, Fleet } from '../../sim/src/types.ts';
import type { PracticeKind } from './protocol.ts';

const ship = (key: string) => { const i = ITEMS.findIndex(x => x.key === key); if (i < 0) throw new Error(`no item ${key}`); return i; };
function force(S: State, owner: number, x: number, y: number, ships: [string, number][], cloak = false): Fleet {
  const f: Fleet = { id: S.nextId++, owner, x, y, order: null, cloak, ships: ships.flatMap(([key, n]) => Array.from({ length: n }, () => ({ id: S.nextId++, d: ship(key), hull: ITEMS[ship(key)].hull!, xp: 0 }))) };
  S.fleets.push(f);
  return f;
}
const war = (S: State, a: number, b: number) => { relMake(S, a, b).s = WAR; };

export function practiceGame(kind: PracticeKind, seed: number): { S: State; player: number; pending: Order[] } {
  const player = kind === 'cloak' ? 2 : 0;
  const S = newGame({ seed, humans: [player], size: 'Small', events: false });
  S.fleets = [];
  const open = S.cells.findIndex((c, i) => c < 0 && i > S.w * 2);
  const x = open % S.w, y = Math.floor(open / S.w), pending: Order[] = [];
  const home = (e: number) => S.systems.find(s => s.home === e)!;
  if (kind === 'fleet') {
    war(S, 0, 1);
    force(S, 0, x, y, [['FED_COMMAND_SHIP_I', 1], ['FED_CRUISER_III', 3], ['FED_DESTROYER_I', 4], ['FED_SCOUT_I', 1]]);
    force(S, 1, x, y, [['KLING_COMMAND_SHIP_I', 1], ['KLING_CRUISER_III', 3], ['KLING_DESTROYER_I', 4], ['KLING_SCOUT_I', 1]]);
  } else if (kind === 'cloak') {
    war(S, 2, 1);
    force(S, 2, x, y, [['ROM_COMMAND_SHIP_I', 1], ['ROM_CRUISER_III', 3], ['ROM_DESTROYER_II', 3]], true);
    force(S, 1, x, y, [['KLING_CRUISER_III', 4], ['KLING_DESTROYER_I', 4]]);
  } else if (kind === 'big') {
    war(S, 0, 1);
    for (let k = 0; k < 3; k++) {
      force(S, 0, x, y, [['FED_COMMAND_SHIP_I', 1], ['FED_STRIKE_CRUISER_I', 2], ['FED_CRUISER_III', 4], ['FED_DESTROYER_I', 5], ['FED_SCOUT_I', 1], ['FED_TRANSPORT_I', 1]]);
      force(S, 1, x, y, [['KLING_COMMAND_SHIP_I', 1], ['KLING_STRIKE_CRUISER_I', 2], ['KLING_CRUISER_III', 4], ['KLING_DESTROYER_I', 6], ['KLING_SCOUT_I', 1]]);
    }
    const d = ship('KLING_OUTPOST_I');
    S.outposts.push({ id: S.nextId++, owner: 1, x, y, d, hull: ITEMS[d].hull! });
  } else if (kind === 'watch') {
    // two other powers fight over the player's home system
    war(S, 1, 2);
    const h = home(0);
    force(S, 1, h.x, h.y, [['KLING_CRUISER_III', 3], ['KLING_DESTROYER_I', 3]]);
    force(S, 2, h.x, h.y, [['ROM_CRUISER_III', 3], ['ROM_DESTROYER_II', 3]]);
  } else {
    war(S, 0, 1);
    const target = home(1), battery = CIVS[1].key === 'KLINGONS' ? ship('KLING_ORBITAL_BATTERY_I') : ship('FED_ORBITAL_BATTERY_I');
    setOwner(S, target, 1);
    target.batteries = [battery, battery];
    // enough workers on energy to power them
    const staff = Math.floor(target.pop / R.economy.popPerWorker), power = Math.min(staff, 6);
    target.fac[2] = Math.max(target.fac[2], power);
    target.work = [staff - power, 0, power, 0, 0];
    target.fac[0] = Math.max(target.fac[0], staff - power);
    target.focus = null;
    const f = force(S, 0, target.x, target.y, [['FED_COMMAND_SHIP_I', 1], ['FED_CRUISER_III', 4], ['FED_TRANSPORT_I', 10], ['FED_SCOUT_I', 1]]);
    // the player gives the attack order on the Attack System screen
    f.avoid = false;
  }
  S.supplyVer++;
  // the player has seen the ground the battle is on
  for (const f of S.fleets) S.empires[player].charted[cell(S, f.x, f.y)] = 1;
  return { S, player, pending };
}
