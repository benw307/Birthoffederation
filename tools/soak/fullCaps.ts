// The full-caps starting position for the speed gate.
import { CIVS, G, ITEMS, NE, R, NC, FOOD, INDUSTRY, ENERGY, RESEARCH, INTEL } from '../../packages/sim/src/data.ts';
import { available, basePop, bestTier, cheb, isWarship, relMake, setOwner, unitOut, shipPower, WAR } from '../../packages/sim/src/state.ts';
import { look } from '../../packages/sim/src/movement.ts';
import type { State, System } from '../../packages/sim/src/index.ts';

function settle(S: State, s: System, e: number, pct: number) {
  setOwner(S, s, e);
  s.pop = Math.max(20, Math.floor(basePop(CIVS[e], s) * pct / 100));
  s.morale = CIVS[e].moraleBase; s.food = s.pop * 2; s.focus = 'industry';
  for (let c = 0; c < NC; c++) s.tier[c] = bestTier(S, e, c);
  const w = Math.floor(s.pop / R.economy.popPerWorker);
  const food = Math.min(w, Math.ceil(s.pop * R.economy.foodPer10Pop / 10 / Math.max(1, unitOut(S, s, FOOD))) + 1);
  const energy = Math.min(w - food, 3), rest = w - food - energy;
  const fac = [0, 0, 0, 0, 0];
  fac[FOOD] = food; fac[ENERGY] = energy; fac[INDUSTRY] = rest - (rest >> 1);
  fac[RESEARCH] = (rest >> 1) - (rest >> 3); fac[INTEL] = rest >> 3;
  s.fac = fac.slice(); s.work = fac;
}

/** Which empire each system is filled for: the nearest home whose race can live there. */
export function assign(S: State): number[] {
  const homes = S.empires.map(E => S.systems.find(s => s.owner === E.id)!);
  return S.systems.map(s => {
    if (s.owner >= 0) return s.owner < NE ? s.owner : -1;
    const order = homes.map((h, e) => [cheb(s.x, s.y, h.x, h.y), e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return order.map(o => o[1]).find(n => basePop(CIVS[n], s) >= 20) ?? -1;
  });
}

/**
 * Fills the map: every assigned system owned and peopled, every empire at its fleet limit and at war. Called
 * again later in a game, it restores the same load while the game's history stays.
 */
export function fullCaps(S: State, plan: number[], pct = 80, level = 'Advanced') {
  // a late game: at the Early start there is no warship to fill a fleet with
  for (const E of S.empires) { E.alive = true; E.weakStreak = 0; E.popStreak = 0; E.level = E.level.map((v, f) => Math.max(v, G.startLevels[level][f])); }
  S.supplyVer++; S.winner = null;
  for (const s of S.systems) if (plan[s.id] >= 0) settle(S, s, plan[s.id], pct);
  S.fleets = S.fleets.filter(f => f.owner >= NE);
  for (let e = 0; e < NE; e++) {
    const mine = S.systems.filter(s => s.owner === e), E = S.empires[e];
    // money for the whole run, so that the fleets do not put every system into revolt
    E.credits = 1_000_000_000;
    mine.forEach((s, i) => {
      if (i % R.ai.systemsPerYard !== 0 || s.built.some(b => ITEMS[b].kind === 'yard')) return;
      // a long game has upgraded its yards: take the best the level allows
      const yard = CIVS[e].tree.yards.filter(y => ITEMS[y].tech.every((v, f) => E.level[f] >= v)).sort((a, b) => ITEMS[b].tech[0] - ITEMS[a].tech[0])[0];
      if (yard !== undefined) s.built.push(yard);
    });
    const avail = available(S, e);
    const designs = CIVS[e].tree.ships.filter(i => avail.has(i) && isWarship(i)).sort((a, b) => shipPower(b) - shipPower(a) || a - b);
    const troop = CIVS[e].tree.ships.find(i => avail.has(i) && ITEMS[i].role === 'Transport');
    for (let n = 0; n < R.fleet.maxFleets; n++) {
      const at = mine[Math.floor(n * mine.length / R.fleet.maxFleets)];
      const ships = Array.from({ length: R.fleet.cap }, (_, k) => {
        const d = n % 6 === 5 && k < 2 && troop !== undefined ? troop : designs[k % Math.min(3, designs.length)];
        return { id: S.nextId++, d, hull: ITEMS[d].hull!, xp: 0 };
      });
      S.fleets.push({ id: S.nextId++, owner: e, x: at.x, y: at.y, ships, order: null, cloak: false });
    }
  }
  for (let a = 0; a < NE; a++) for (let b = a + 1; b < NE; b++) relMake(S, a, b).s = WAR;
  look(S);
}
