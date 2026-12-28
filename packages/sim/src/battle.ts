// Fleet battles (rules section 7). Pure: ships in, result out, all randomness from the given generator.
import { ITEMS, R, TAB } from './data.ts';
import type { Rand } from './rng.ts';

const B = R.battle;
export type BOrder = 'engage' | 'strafe' | 'harry' | 'assault' | 'evade' | 'retreat' | 'ram' | 'hail';
export type BShip = {
  ref: number; d: number; group: number; speed: number; maxHull: number; hull: number; maxShield: number; shield: number; recharge: number;
  beamN: number; beamD: number; beamR: number; torpN: number; torpD: number; man: number; acc: number; dc: number; cloak: boolean; dealt: number;
};
export type Choice = { order: BOrder; target?: number };
export type View = { round: number; side: number; group: number; groups: Group[][] };
export type Policy = (v: View) => Choice;
export type Side = { ships: BShip[]; attackPct: number; policy: Policy; acceptsHail?: boolean };
export type Group = {
  ships: BShip[]; next: number; alive: number; atk: number; station: boolean; speed: number; cloaked: boolean;
  order: BOrder; prev: BOrder | null; streak: number; target: number; aim: number; left: boolean;
};
export type Result = { winner: number; rounds: number; lost: [number, number]; ships: [BShip[], BShip[]]; gone: [BShip[], BShip[]]; hail: boolean };
export const STATIONS = 4, SUPPORT = 3;

export function rankOf(xp: number): number { let r = 0; for (let i = 0; i < TAB.ranks.length; i++) if (xp >= TAB.ranks[i]) r = i; return r; }
export function makeShip(ref: number, d: number, hull: number, xp: number, cloak: boolean): BShip {
  const it = ITEMS[d], rank = rankOf(xp);
  return {
    ref, d, group: it.kind === 'ship' ? it.group! : STATIONS, speed: it.speed ?? 0, maxHull: it.hull!, hull, maxShield: it.shield!, shield: it.shield!,
    recharge: it.recharge!, beamN: it.beam![0], beamD: it.beam![1], beamR: it.beam![2], torpN: it.torp![0], torpD: it.torp![1],
    man: it.man ?? 0, acc: TAB.accuracy[rank], dc: TAB.damageControl[rank], cloak, dealt: 0
  };
}
const attack = (s: BShip) => Math.floor(s.beamN * s.beamD * s.beamR / 100) + (s.torpN * s.torpD >> 1);

function makeGroups(ships: BShip[]): Group[] {
  const groups: Group[] = [];
  for (let g = 0; g < 5; g++) {
    const list = ships.filter(s => s.group === g).sort((a, b) => b.maxHull - a.maxHull || a.ref - b.ref);
    let atk = 0, speed = 99;
    for (const s of list) { atk += attack(s); speed = Math.min(speed, s.speed); }
    groups.push({ ships: list, next: 0, alive: list.length, atk, station: g === STATIONS, speed, cloaked: list.length > 0 && list.every(s => s.cloak), order: 'engage', prev: null, streak: 0, target: -1, aim: -1, left: false });
  }
  return groups;
}
const present = (g: Group) => g.alive > 0 && !g.left;

/** Orders a group may take. Support can only evade, retreat or hail; stations only evade or hail. */
export function allowed(group: number): BOrder[] {
  if (group === STATIONS) return ['evade', 'hail'];
  if (group === SUPPORT) return ['evade', 'retreat', 'hail'];
  return ['engage', 'strafe', 'harry', 'assault', 'evade', 'retreat', 'ram', 'hail'];
}

/** The auto-resolve policy: the same one for AI battles and player auto-resolve. */
export const autoPolicy: Policy = v => {
  if (v.group === STATIONS) return { order: 'evade' };
  if (v.group === SUPPORT) return { order: 'retreat' };
  let mine = 0, theirs = 0;
  for (const g of v.groups[v.side]) if (present(g)) mine += g.atk * g.alive / g.ships.length;
  for (const g of v.groups[1 - v.side]) if (present(g)) theirs += g.atk * g.alive / g.ships.length;
  if (mine * 3 < theirs) return { order: 'retreat' };
  if (theirs === 0) return { order: 'engage' };
  if (v.group === 0 && present(v.groups[1 - v.side][STATIONS])) return { order: 'assault' };
  return { order: 'engage' };
};
export const fixedPolicy = (order: BOrder): Policy => v => ({ order: allowed(v.group).includes(order) ? order : autoPolicy(v).order });

/** A battle in progress. Plain data, so it survives JSON. */
export type Melee = {
  round: number; hail: boolean; done: boolean; groups: Group[][];
  band: number[]; // band[i * 5 + j]: side 0 group i against side 1 group j. 0 long, 1 medium, 2 close
  atClose: number[][]; luck: number[]; attackPct: number[]; acceptsHail: boolean[];
};
const count = (m: Melee, s: number) => { let n = 0; for (const g of m.groups[s]) if (present(g)) n += g.alive; return n; };
const over = (m: Melee) => m.hail || m.round >= B.rounds || !count(m, 0) || !count(m, 1);

// RULES-GAP: without a per-battle swing per side, identical fleets resolve almost deterministically and the
// 12-against-10 target (65-85%) cannot be met. fortunePct in rules.json sets the swing; 0 turns it off.
export const fortune = (attackPct: number, rand: Rand) => Math.floor(attackPct * (100 - B.fortunePct + (B.fortunePct ? rand(2 * B.fortunePct + 1) : 0)) / 100);

/** Sets up a battle. Takes over the ship objects it is given. */
export function makeMelee(a: Omit<Side, 'policy'>, b: Omit<Side, 'policy'>, rand: Rand): Melee {
  const m: Melee = {
    round: 0, hail: false, done: false, groups: [makeGroups(a.ships), makeGroups(b.ships)], band: Array(25).fill(0), atClose: [Array(5).fill(0), Array(5).fill(0)],
    luck: [a, b].map(s => fortune(s.attackPct, rand)), attackPct: [a.attackPct, b.attackPct], acceptsHail: [!!a.acceptsHail, !!b.acceptsHail]
  };
  m.done = over(m);
  return m;
}

/** The choices a policy makes for every group of a side that is still in the battle. */
export function choose(m: Melee, side: number, policy: Policy): (Choice | undefined)[] {
  return m.groups[side].map((g, i) => present(g) ? policy({ round: m.round + 1, side, group: i, groups: m.groups }) : undefined);
}

/** Resolves one round in place. A group without a choice keeps its order and target. */
export function round(m: Melee, choices: (Choice | undefined)[][], rand: Rand): void {
  if (m.done) return;
  const G = m.groups, band = m.band, atClose = m.atClose, luck = m.luck;
  const b2 = (s: number, i: number, j: number) => s === 0 ? i * 5 + j : j * 5 + i;
  const n = ++m.round;
  for (let s = 0; s < 2; s++) for (let i = 0; i < 5; i++) {
    const g = G[s][i], c = choices[s]?.[i];
    if (!present(g)) continue;
    const want = c ? c.order : g.order;
    const order: BOrder = allowed(i).includes(want) ? want : 'evade';
    g.streak = order === g.prev ? g.streak + 1 : 1;
    g.order = order; g.prev = order; if (c) g.aim = c.target ?? -1;
    g.target = g.aim;
  }
  // targets: the chosen one, else nearest in band, then most attack
  for (let s = 0; s < 2; s++) for (let i = 0; i < 5; i++) {
    const g = G[s][i];
    if (!present(g)) continue;
    const foes = G[1 - s];
    const ok = (j: number) => present(foes[j]) && !foes[j].cloaked && (g.order !== 'assault' || !present(foes[STATIONS]) || j === STATIONS);
    if (g.target >= 0 && ok(g.target)) continue;
    g.target = -1;
    for (let j = 0; j < 5; j++) {
      if (!ok(j)) continue;
      const best = g.target;
      if (best < 0 || band[b2(s, i, j)] > band[b2(s, i, best)] || (band[b2(s, i, j)] === band[b2(s, i, best)] && foes[j].atk > foes[best].atk)) g.target = j;
    }
  }
  // movement
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
    const x = G[0][i], y = G[1][j];
    if (!present(x) || !present(y)) continue;
    const mv = (g: Group, other: number) => g.station ? 0 : g.order === 'retreat' ? -1 : g.target === other ? B.orders[g.order].move : 0;
    const k = i * 5 + j;
    let v = band[k] + Math.max(-1, Math.min(1, mv(x, j) + mv(y, i)));
    if ((x.order === 'harry' && x.target === j) || (y.order === 'harry' && y.target === i)) v = 1;
    for (const [g, other] of [[x, j], [y, i]] as [Group, number][]) if (g.order === 'strafe' && g.target === other) v = g.streak % 2 ? 2 : 1;
    band[k] = v < 0 ? 0 : v > 2 ? 2 : v;
  }
  // fire, everything computed from the state at the start of the round
  const shots: { s: number; g: number; dmg: number; from: BShip | null }[] = [];
  const uncloak: Group[] = [];
  for (let s = 0; s < 2; s++) for (let i = 0; i < 5; i++) {
    const g = G[s][i];
    if (!present(g) || g.target < 0) continue;
    const t = g.target, foe = G[1 - s][t], at = band[b2(s, i, t)];
    if (g.order === 'ram') {
      atClose[s][i] = at === 2 ? atClose[s][i] + 1 : 0;
      if (atClose[s][i] >= 2) {
        let k = g.next; while (k < g.ships.length && g.ships[k].hull <= 0) k++;
        if (k < g.ships.length) {
          const ship = g.ships[k];
          shots.push({ s: 1 - s, g: t, dmg: ship.hull, from: null });
          shots.push({ s, g: i, dmg: -1, from: ship });
        }
      }
      continue;
    }
    // RULES-GAP: stations fire while on their only fighting order (the table gives "evade" no fire)
    let fire: number = g.station ? (g.order === 'hail' ? 0 : 100) : B.orders[g.order].fire;
    if (g.order === 'strafe' && !(g.streak % 2)) fire = 0;
    if (g.order === 'assault' && present(G[1 - s][STATIONS]) && t !== STATIONS) fire = 0;
    if (!fire || g.atk <= 0) continue;
    const cloakBonus = g.cloaked ? B.cloakDamagePct : 100;
    if (g.cloaked) uncloak.push(g);
    const eo = foe.station ? 0 : B.orders[foe.order].evasion;
    const beamMod = B.beamBand[at], torpMod = B.torpBand[at], torps = n % 2 === 1;
    for (let k = g.next; k < g.ships.length; k++) {
      const ship = g.ships[k];
      if (ship.hull <= 0) continue;
      // evasion belongs to the target; the largest living hull stands for its group
      let ev = foe.ships[foe.next].man * B.evasionPerManeuver + eo;
      if (at === 2) ev = Math.floor(ev * B.closeEvasionPct / 100);
      let hit = Math.floor(ship.acc * (100 - ev) / 10); // permille
      hit = Math.max(B.hitMin * 10, Math.min(B.hitMax * 10, hit));
      hit = Math.floor(hit * fire / 100);
      const nb = Math.floor((ship.beamN * ship.beamR * hit + rand(100) * 1000) / 100000);
      if (nb) {
        const dmg = Math.floor(ship.beamD * beamMod * luck[s] * cloakBonus / 1000000);
        for (let n = 0; n < nb; n++) shots.push({ s: 1 - s, g: t, dmg, from: ship });
      }
      if (torps && ship.torpN) {
        const nt = Math.floor((ship.torpN * hit + rand(100) * 10) / 1000);
        if (nt) {
          const dmg = Math.floor(ship.torpD * torpMod * luck[s] * cloakBonus / 1000000);
          for (let n = 0; n < nt; n++) shots.push({ s: 1 - s, g: t, dmg, from: ship });
        }
      }
    }
  }
  for (const g of uncloak) { g.cloaked = false; for (const s of g.ships) s.cloak = false; }
  // damage: one ship of the target group at a time, largest hull first, shields then hull
  for (const shot of shots) {
    const g = G[shot.s][shot.g];
    if (shot.dmg < 0) { const ship = shot.from!; if (ship.hull > 0) { ship.hull = 0; g.alive--; } }
    else {
      while (g.next < g.ships.length && g.ships[g.next].hull <= 0) g.next++;
      if (g.next >= g.ships.length) continue;
      const ship = g.ships[g.next];
      let d = shot.dmg;
      const soak = Math.min(ship.shield, d);
      ship.shield -= soak; d -= soak;
      const hurt = Math.min(ship.hull, Math.floor(d * ship.dc / 100));
      ship.hull -= hurt;
      if (shot.from) shot.from.dealt += soak + hurt;
      if (ship.hull <= 0) g.alive--;
    }
    while (g.next < g.ships.length && g.ships[g.next].hull <= 0) g.next++;
  }
  // hail
  let both = true;
  for (let s = 0; s < 2; s++) {
    const mobile = G[s].filter(present);
    const hails = mobile.length > 0 && mobile.every(g => g.order === 'hail');
    if (!hails && !(m.acceptsHail[s] && G[1 - s].filter(present).every(g => g.order === 'hail'))) both = false;
  }
  if (both) { m.hail = true; m.done = true; return; }
  // recharge and retreat
  for (let s = 0; s < 2; s++) {
    let pursuer = 0;
    for (const g of G[1 - s]) if (present(g) && !g.station) pursuer = Math.max(pursuer, g.speed);
    for (const g of G[s]) {
      if (!present(g)) continue;
      const mult = g.order === 'evade' && !g.station ? 2 : 1;
      for (let k = g.next; k < g.ships.length; k++) {
        const ship = g.ships[k];
        if (ship.hull > 0) ship.shield = Math.min(ship.maxShield, ship.shield + Math.floor(ship.maxShield * ship.recharge * mult / 100));
      }
      if (g.order === 'retreat' && g.streak >= (g.speed < pursuer ? B.slowRetreatRounds : B.retreatRounds)) g.left = true;
    }
  }
  m.done = over(m);
}

export function result(m: Melee): Result {
  const alive: [BShip[], BShip[]] = [[], []], gone: [BShip[], BShip[]] = [[], []], lost: [number, number] = [0, 0];
  for (let s = 0; s < 2; s++) for (const g of m.groups[s]) for (const ship of g.ships) {
    if (ship.hull <= 0) lost[s]++; else if (g.left) gone[s].push(ship); else alive[s].push(ship);
  }
  const winner = m.hail ? -1 : alive[0].length && !alive[1].length ? 0 : alive[1].length && !alive[0].length ? 1 : -1;
  return { winner, rounds: m.round, lost, ships: alive, gone, hail: m.hail };
}

export function fight(a: Side, b: Side, rand: Rand): Result {
  const m = makeMelee(a, b, rand);
  while (!m.done) round(m, [choose(m, 0, a.policy), choose(m, 1, b.policy)], rand);
  return result(m);
}
