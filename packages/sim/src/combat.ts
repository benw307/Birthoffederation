// Puts battles, invasions and bombardment onto the map.
import { CIVS, ITEMS, NE, R, TAB, NC } from './data.ts';
import { stream } from './rng.ts';
import { fight, makeShip, autoPolicy, fixedPolicy } from './battle.ts';
import type { Side, BOrder, BShip } from './battle.ts';
import { cell, civOf, civIndex, cloakOf, hostile, isEmpire, neighbors, output, setOwner, supply, sysAt, trait, isWarship, status, WAR, SUBJUGATED, relMake } from './state.ts';
import { event } from './morale.ts';
import { remember } from './diplomacy.ts';
import type { State, Fleet, Power, System } from './types.ts';

export function removeEmpty(S: State) { S.fleets = S.fleets.filter(f => f.ships.length); }

/** Builds one side of a battle at a cell: the power's fleets plus its outposts and powered batteries there. */
export function sideAt(S: State, p: Power, x: number, y: number, against: Power): Side {
  const ships: BShip[] = [];
  for (const f of S.fleets) if (f.owner === p && f.x === x && f.y === y)
    for (const s of f.ships) ships.push(makeShip(s.id, s.d, s.hull, s.xp, f.cloak && cloakOf(S, p, s.d) > 0));
  for (const o of S.outposts) if (o.owner === p && o.x === x && o.y === y) ships.push(makeShip(o.id, o.d, o.hull, 0, false));
  const sys = sysAt(S, x, y);
  if (sys && sys.owner === p && sys.batteries.length) {
    const n = output(S, sys).batteries;
    for (let i = 0; i < n; i++) ships.push(makeShip(-(i + 1), sys.batteries[i], ITEMS[sys.batteries[i]].hull!, 0, false));
  }
  const tactic = isEmpire(p) ? S.empires[p].tactics as BOrder | null : null;
  return { ships, attackPct: 100 + trait(S, p, 'shipAttackPct'), policy: tactic ? fixedPolicy(tactic) : autoPolicy, acceptsHail: !isEmpire(p) && status(S, p, against) !== WAR };
}

function retreatStep(S: State, f: Fleet, foe: Power) {
  const sup = supply(S, f.owner), nb: number[] = [], at = cell(S, f.x, f.y);
  const options = neighbors(S, at, nb).filter(c => sup[c] && !S.fleets.some(o => o.owner === foe && cell(S, o.x, o.y) === c));
  if (!options.length) return;
  const c = options[stream(S.rand, 'combat')(options.length)];
  f.x = c % S.w; f.y = (c - f.x) / S.w; f.order = null;
}

function battle(S: State, p: Power, q: Power, x: number, y: number) {
  const a = sideAt(S, p, x, y, q), b = sideAt(S, q, x, y, p);
  if (!a.ships.length || !b.ships.length) return;
  // two sides with no weapons between them have nothing to resolve
  if (![...a.ships, ...b.ships].some(s => s.group !== 3 && (s.beamN || s.torpN))) return;
  const sizeA = a.ships.length, sizeB = b.ships.length;
  const res = fight(a, b, stream(S.rand, 'combat'));
  S.stats.battles++;
  const sys = sysAt(S, x, y), outpostsBefore = S.outposts.length;
  S.log.push({ e: p, k: 'battle', at: sys ? sys.id : -1 });
  [p, q].forEach((side, s) => {
    const left = new Map<number, BShip>();
    for (const ship of res.ships[s]) left.set(ship.ref, ship);
    for (const ship of res.gone[s]) left.set(ship.ref, ship);
    for (const f of S.fleets) if (f.owner === side && f.x === x && f.y === y) {
      f.cloak = false;
      f.ships = f.ships.filter(sh => left.has(sh.id));
      for (const sh of f.ships) { const r = left.get(sh.id)!; sh.hull = r.hull; sh.xp += r.dealt; }
    }
    S.outposts = S.outposts.filter(o => !(o.owner === side && o.x === x && o.y === y && !left.has(o.id)));
    if (sys && sys.owner === side && sys.batteries.length) {
      const sideShips = s === 0 ? a.ships : b.ships;
      const dead = sideShips.filter(sh => sh.ref < 0 && !left.has(sh.ref)).length;
      sys.batteries.splice(0, dead);
    }
    const goneRefs = new Set(res.gone[s].map(sh => sh.ref));
    for (const f of S.fleets) if (f.owner === side && f.x === x && f.y === y && f.ships.length && f.ships.every(sh => goneRefs.has(sh.id))) retreatStep(S, f, s === 0 ? q : p);
  });
  if (S.outposts.length !== outpostsBefore) S.supplyVer++;
  if (res.winner >= 0) {
    const win = res.winner === 0 ? p : q, lose = res.winner === 0 ? q : p;
    const major = Math.min(sizeA, sizeB) >= R.morale.majorBattleShips;
    event(S, win, major ? 'winMajor' : 'winBattle', major ? 0 : trait(S, win, 'battleWinMorale'));
    event(S, lose, major ? 'loseMajor' : 'loseBattle');
  }
  remember(S, q, p, 'AttackedUs');
  removeEmpty(S);
}

export function battlePhase(S: State) {
  const spots = new Map<number, Set<Power>>();
  const add = (x: number, y: number, p: Power) => { const c = cell(S, x, y); let s = spots.get(c); if (!s) spots.set(c, s = new Set()); s.add(p); };
  for (const f of S.fleets) add(f.x, f.y, f.owner);
  for (const o of S.outposts) add(o.x, o.y, o.owner);
  for (const s of S.systems) if (s.batteries.length && s.owner >= 0 && spots.has(cell(S, s.x, s.y))) add(s.x, s.y, s.owner);
  for (const c of [...spots.keys()].sort((a, b) => a - b)) {
    const powers = [...spots.get(c)!].sort((a, b) => a - b);
    for (let i = 0; i < powers.length; i++) for (let j = i + 1; j < powers.length; j++)
      if (hostile(S, powers[i], powers[j])) battle(S, powers[i], powers[j], c % S.w, Math.floor(c / S.w));
  }
}

export const groundDefense = (S: State, sys: System): number =>
  Math.floor(Math.floor(sys.pop / R.economy.popPerWorker) * (100 + (output(S, sys).bonus.PercentGroundDefense ?? 0)) / 100);
export const troopStrength = (S: State, p: Power, ships: { d: number }[]): number =>
  Math.floor(ships.reduce((a, s) => a + (ITEMS[s.d].role === 'Transport' ? ITEMS[s.d].work! : 0), 0) * (R.invasion.groundCombatPct[civOf(S, p).key] ?? R.invasion.groundCombatPct.default) / 100);

export function conquer(S: State, sys: System, p: Power) {
  const old = sys.owner, wasHome = old >= 0 && sys.home === civIndex(S, old);
  setOwner(S, sys, p);
  sys.batteries = [];
  sys.pop = Math.max(10, Math.floor(sys.pop * (100 - R.invasion.popLossPct) / 100));
  sys.morale = R.morale.conquered; sys.focus = 'industry';
  // facilities are kept at the tier they were built; output uses the new owner's line
  for (let c = 0; c < NC; c++) sys.tier[c] = Math.min(sys.tier[c], Math.max(0, civOf(S, p).tree.facilities[c].length - 1));
  S.log.push({ e: p, k: 'conquest', at: sys.id });
  event(S, p, 'conquer');
  if (old >= 0) {
    event(S, old, wasHome ? 'loseHome' : 'loseSystem');
    remember(S, old, p, 'InvadedUs');
    if (!isEmpire(old)) {
      const m = S.minors[old - NE];
      m.subjugated = true;
      relMake(S, p, old).s = SUBJUGATED;
      if (!trait(S, p, 'freeSubjugation')) event(S, p, 'subjugate');
    }
  }
}

export function invasionPhase(S: State) {
  const rand = stream(S.rand, 'combat'), inv = R.invasion;
  for (const f of S.fleets) {
    const o = f.order;
    if (!o || (o.t !== 'invade' && o.t !== 'bombard') || !f.ships.length || f.x !== o.x || f.y !== o.y) continue;
    const sys = sysAt(S, f.x, f.y);
    if (!sys || !sys.pop || sys.owner === f.owner || (sys.owner >= 0 && !hostile(S, f.owner, sys.owner))) { f.order = null; continue; }
    // defending ships or a surviving outpost block the landing
    if (S.fleets.some(g => g.x === f.x && g.y === f.y && hostile(S, f.owner, g.owner) && g.ships.some(s => isWarship(s.d)))) continue;
    const out = output(S, sys);
    const shield = (out.bonus.PlanetaryShielding ?? 0) * inv.shieldPerBonus;
    let fire = 0;
    for (const s of f.ships) if (isWarship(s.d)) { const d = ITEMS[s.d]; fire += Math.floor(d.beam![0] * d.beam![1] * d.beam![2] / 100) + d.torp![0] * d.torp![1]; }
    const mustBombard = o.t === 'bombard' || out.batteries > 0 || shield > 0;
    if (mustBombard && fire > 0) {
      const net = Math.max(0, fire - shield);
      sys.pop = Math.max(1, sys.pop - Math.floor(net / inv.bombardPopDivisor));
      for (let k = Math.floor(net / inv.bombardFacilityDivisor); k > 0; k--) { const c = rand(NC); if (sys.fac[c] > 0) sys.fac[c]--; }
      // batteries are knocked out one at a time
      if (sys.batteries.length && net >= ITEMS[sys.batteries[0]].hull! + ITEMS[sys.batteries[0]].shield!) sys.batteries.shift();
      event(S, sys.owner, 'bombarded');
      if (sys.owner >= 0) remember(S, sys.owner, f.owner, 'BombardedUs');
    }
    if (o.t !== 'invade' || out.batteries > 0 || shield >= fire && shield > 0) continue;
    const troops = troopStrength(S, f.owner, f.ships);
    if (!troops) continue;
    const roll = () => inv.rollMin + rand(inv.rollMax - inv.rollMin + 1);
    const attack = troops * roll(), defence = groundDefense(S, sys) * roll();
    // only land when the odds are not hopeless
    if (troops * 2 < groundDefense(S, sys)) continue;
    f.ships = f.ships.filter(s => ITEMS[s.d].role !== 'Transport');
    f.order = null;
    if (attack > defence) conquer(S, sys, f.owner);
    else { sys.pop = Math.max(1, sys.pop - Math.floor(troops / 2)); S.log.push({ e: f.owner, k: 'repulsed', at: sys.id }); }
  }
  removeEmpty(S);
}
