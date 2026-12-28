// Fleet battles (rules section 7). Pure: ships in, result out, all randomness from the given generator.
// The order table's numbers live in packages/data/rules.json (battle.orders).
import { ITEMS, R, TAB } from './data.ts';
import type { Rand } from './rng.ts';

const B = R.battle;
export const ORDERS = ['charge', 'assault', 'strafe', 'flyby', 'harry', 'circle', 'evade', 'retreat', 'ram', 'hail'] as const;
export type BOrder = typeof ORDERS[number];
/** `want` cycles with the turns an order has been held: the band the group steers for. */
type Spec = { want: number[]; fire: number[]; evasion: number };
const SPEC = B.orders as Record<BOrder, Spec>;
export const LONG = 0, MEDIUM = 1, CLOSE = 2;

export type BShip = {
  ref: number; d: number; cls: string; type: string; station: boolean; speed: number; maxHull: number; hull: number;
  maxShield: number; shield: number; recharge: number; beamN: number; beamD: number; beamR: number; torpN: number; torpD: number;
  man: number; acc: number; dc: number; cloak: boolean; dealt: number;
};
/** `target` is an enemy group; `ship` is one enemy ship, which only command ships may pick. */
export type Choice = { order: BOrder; target?: number; ship?: number };
/** `groups` is keyed by group number; `ships` gives one ship its own order, or null to return it to its group. */
export type BattleOrders = { groups?: Record<number, Choice>; ships?: Record<number, Choice | null> };
/**
 * What happened in a round, for the screen's animation and Tactical Events log. Recording it uses no dice, so a
 * battle goes the same way whether or not anyone is watching. `side` is the side of the ship or group named.
 */
export type BEvent =
  | { k: 'uncloak'; side: number; group: number }
  | { k: 'range'; a: number; b: number; band: number; closer: boolean }
  | { k: 'hit'; side: number; from: number; to: number; torp: boolean; shield: number; hull: number }
  | { k: 'ram'; side: number; from: number; to: number; shield: number; hull: number }
  | { k: 'miss'; side: number; from: number; to: number }
  | { k: 'kill'; side: number; ship: number }
  | { k: 'left'; side: number; group: number }
  | { k: 'hail' };
export type View = { round: number; side: number; group: number; m: Melee };
/** Undefined keeps the group's order; a cloaked group stays cloaked. */
export type Policy = (v: View) => Choice | undefined;
export type Side = { ships: BShip[]; attackPct: number; policy: Policy; acceptsHail?: boolean };
export type Group = {
  cls: string; ships: BShip[]; parent: number; // parent: the class group a single ship was taken from, else -1
  order: BOrder; prev: BOrder | null; streak: number; target: number; aim: number; prey: number | null;
  left: boolean; cloaked: boolean; ambush: boolean;
  torpAt: number; // the last turn its torpedoes fired; they fire every other turn
};
export type Result = { winner: number; rounds: number; lost: [number, number]; ships: [BShip[], BShip[]]; gone: [BShip[], BShip[]]; hail: boolean };

export function rankOf(xp: number): number { let r = 0; for (let i = 0; i < TAB.ranks.length; i++) if (xp >= TAB.ranks[i]) r = i; return r; }
export function makeShip(ref: number, d: number, hull: number, xp: number, cloak: boolean, civ = ''): BShip {
  const it = ITEMS[d], rank = rankOf(xp), station = it.kind !== 'ship';
  const cls = it.kind === 'battery' ? 'Orbital battery' : it.kind === 'station' ? (it.type ?? 'Outpost') : it.cls?.[civ] ?? it.className ?? it.name;
  return {
    ref, d, cls, type: station ? 'Station' : it.type ?? it.role!, station, speed: it.speed ?? 0, maxHull: it.hull!, hull,
    maxShield: it.shield!, shield: it.shield!, recharge: it.recharge!, beamN: it.beam![0], beamD: it.beam![1], beamR: it.beam![2],
    torpN: it.torp![0], torpD: it.torp![1], man: it.man ?? 0, acc: TAB.accuracy[rank], dc: TAB.damageControl[rank], cloak, dealt: 0
  };
}
export const attackOf = (s: BShip) => Math.floor(s.beamN * s.beamD * s.beamR / 100) + (s.torpN * s.torpD >> 1);
const armed = (s: BShip) => (s.beamN > 0 && s.beamD > 0) || (s.torpN > 0 && s.torpD > 0);

const newGroup = (cls: string, ships: BShip[], parent: number, cloaked: boolean): Group => ({
  cls, ships, parent, order: ships.every(armed) && !ships[0]?.station ? 'charge' : 'evade', prev: null, streak: 0, target: -1, aim: -1, prey: null,
  left: false, cloaked, ambush: false, torpAt: -1
});
/** One group for each class, largest ships first. */
function makeGroups(ships: BShip[]): Group[] {
  const by = new Map<string, BShip[]>();
  for (const s of [...ships].sort((a, b) => b.maxHull - a.maxHull || a.ref - b.ref)) {
    const list = by.get(s.cls);
    if (list) list.push(s); else by.set(s.cls, [s]);
  }
  return [...by].map(([cls, list]) => newGroup(cls, list, -1, list.every(s => s.cloak)));
}

export const alive = (g: Group) => { let n = 0; for (const s of g.ships) if (s.hull > 0) n++; return n; };
export const present = (g: Group) => !g.left && g.ships.some(s => s.hull > 0);
export const isStation = (g: Group) => g.ships.length > 0 && g.ships[0].station;
/** A group that can be shot at. */
export const targetable = (g: Group | undefined) => !!g && !g.cloaked && present(g);
/** A group led by command ships may single out one enemy ship. */
export const isCommand = (g: Group) => g.ships.length > 0 && g.ships.every(s => s.type === 'Command');

/**
 * Orders a group may take. Armed ships may use all ten; unarmed ships may only evade, retreat or hail; outposts,
 * starbases and batteries may only evade or hail.
 */
export function allowed(g: Group): BOrder[] {
  if (isStation(g)) return ['evade', 'hail'];
  if (!g.ships.some(s => s.hull > 0 && armed(s))) return ['evade', 'retreat', 'hail'];
  return [...ORDERS];
}

/**
 * A battle in progress. Plain data, so it survives JSON. `band[i][j]` is the range between side 0's group i and
 * side 1's group j.
 */
export type Melee = {
  round: number; hail: boolean; done: boolean; groups: Group[][]; band: number[][];
  luck: number[]; attackPct: number[]; acceptsHail: boolean[];
};
const anyLeft = (m: Melee, s: number) => m.groups[s].some(present);
const over = (m: Melee) => m.hail || m.round >= B.rounds || !anyLeft(m, 0) || !anyLeft(m, 1);
export const bandOf = (m: Melee, side: number, i: number, j: number) => side === 0 ? m.band[i][j] : m.band[j][i];

// RULES-GAP: without a per-battle swing per side, identical fleets resolve almost deterministically and the
// 12-against-10 target (65-85%) cannot be met. fortunePct in rules.json sets the swing; 0 turns it off.
export const fortune = (attackPct: number, rand: Rand) => Math.floor(attackPct * (100 - B.fortunePct + (B.fortunePct ? rand(2 * B.fortunePct + 1) : 0)) / 100);

/** Sets up a battle. Takes over the ship objects it is given. */
export function makeMelee(a: Omit<Side, 'policy'>, b: Omit<Side, 'policy'>, rand: Rand): Melee {
  const groups = [makeGroups(a.ships), makeGroups(b.ships)];
  const m: Melee = {
    round: 0, hail: false, done: false, groups, band: groups[0].map(() => Array(groups[1].length).fill(LONG)),
    luck: [a, b].map(s => fortune(s.attackPct, rand)), attackPct: [a.attackPct, b.attackPct], acceptsHail: [!!a.acceptsHail, !!b.acceptsHail]
  };
  m.done = over(m);
  return m;
}

/** The choices a policy makes for every group of a side that is still in the battle. */
export function choose(m: Melee, side: number, policy: Policy): BattleOrders {
  const groups: Record<number, Choice> = {};
  m.groups[side].forEach((g, i) => {
    if (!present(g)) return;
    const c = policy({ round: m.round + 1, side, group: i, m });
    if (c) groups[i] = c;
  });
  return { groups };
}

/** Adds an empty row or column for a new group, at the ranges of the group it came from. */
function addBand(m: Melee, side: number, from: number) {
  if (side === 0) m.band.push(m.band[from].slice());
  else for (const row of m.band) row.push(row[from]);
}
/** Which group of a side holds a ship, or -1. */
export function groupOf(m: Melee, side: number, ref: number): number {
  return m.groups[side].findIndex(g => g.ships.some(s => s.ref === ref));
}
/** Takes a ship out of its group to act on its own, or puts it back. Returns the group it is now in. */
function detach(m: Melee, side: number, ref: number, rejoin: boolean): number {
  const list = m.groups[side], i = groupOf(m, side, ref);
  if (i < 0) return -1;
  const g = list[i], ship = g.ships.find(s => s.ref === ref)!;
  if (rejoin) {
    if (g.parent < 0) return i;
    const home = list[g.parent];
    g.ships = [];
    home.ships.push(ship);
    home.ships.sort((a, b) => b.maxHull - a.maxHull || a.ref - b.ref);
    return g.parent;
  }
  if (g.parent >= 0 || g.ships.length === 1) return i;
  g.ships = g.ships.filter(s => s !== ship);
  const solo = { ...newGroup(g.cls, [ship], i, g.cloaked), order: g.order, prev: g.prev, streak: g.streak, aim: g.aim, prey: g.prey, ambush: g.ambush, torpAt: g.torpAt };
  // reuse the group this ship left before, so the list cannot grow without end
  const old = list.findIndex(o => o.parent === i && !o.ships.length);
  if (old >= 0) {
    list[old] = solo;
    if (side === 0) m.band[old] = m.band[i].slice(); else for (const row of m.band) row[old] = row[i];
    return old;
  }
  list.push(solo);
  addBand(m, side, i);
  return list.length - 1;
}

/** Gives a group its order. Any order uncloaks a cloaked group for the rest of the battle. */
function command(g: Group, c: Choice) {
  g.order = allowed(g).includes(c.order) ? c.order : 'evade';
  g.aim = c.target ?? -1;
  g.prey = c.ship ?? null;
  if (g.cloaked) { g.cloaked = false; g.ambush = true; for (const s of g.ships) s.cloak = false; }
}

function issue(m: Melee, side: number, orders: BattleOrders | undefined) {
  if (!orders) return;
  const own = new Map<number, Choice>();
  for (const [key, c] of Object.entries(orders.ships ?? {})) {
    const i = detach(m, side, Number(key), c === null);
    if (c && i >= 0) own.set(i, c);
  }
  for (const [key, c] of Object.entries(orders.groups ?? {})) {
    const g = m.groups[side][Number(key)];
    if (g && present(g)) command(g, c);
  }
  // a ship's own order comes after its group's
  for (const [i, c] of own) command(m.groups[side][i], c);
}

/** The band a group steers for this turn, given how long it has held its order. */
const wantOf = (g: Group) => { const w = SPEC[g.order].want; return w.length ? w[(g.streak - 1) % w.length] : -1; };
const fireOf = (g: Group) => { const f = SPEC[g.order].fire; return f[(g.streak - 1) % f.length]; };

/** The ship of a target class that takes the next hit: the largest hull first. */
function victim(m: Melee, side: number, t: number): BShip | undefined {
  const cls = m.groups[side][t].cls;
  let best: BShip | undefined;
  for (const g of m.groups[side]) {
    if (g.cls !== cls || g.left || g.cloaked) continue;
    for (const s of g.ships) {
      if (s.hull <= 0) continue;
      if (!best || s.maxHull > best.maxHull || (s.maxHull === best.maxHull && s.ref < best.ref)) best = s;
      break;
    }
  }
  return best;
}

type Shot = { s: number; t: number; dmg: number; from: BShip | null; prey: number | null; torp?: boolean; ram?: number };

/** Resolves one round in place. A group without a choice keeps its order and target. */
export function round(m: Melee, orders: (BattleOrders | undefined)[], rand: Rand, seen?: BEvent[]): void {
  if (m.done) return;
  const G = m.groups, luck = m.luck;
  const n = ++m.round;
  for (let s = 0; s < 2; s++) {
    const hidden = seen ? new Set(G[s].flatMap(g => g.cloaked ? g.ships.map(x => x.ref) : [])) : null;
    issue(m, s, orders[s]);
    if (hidden?.size) G[s].forEach((g, i) => { if (!g.cloaked && g.ships.some(x => hidden.has(x.ref))) seen!.push({ k: 'uncloak', side: s, group: i }); });
  }
  for (let s = 0; s < 2; s++) for (const g of G[s]) {
    if (!present(g) || g.cloaked) continue;
    g.streak = g.order === g.prev ? g.streak + 1 : 1;
    g.prev = g.order;
  }
  // targets: the chosen one, else the nearest in band, then the one with the most attack
  const threat = G.map(side => side.map(g => g.ships.reduce((a, s) => a + (s.hull > 0 ? attackOf(s) : 0), 0)));
  for (let s = 0; s < 2; s++) G[s].forEach((g, i) => {
    g.target = -1;
    if (!present(g) || g.cloaked) return;
    const foes = G[1 - s];
    if (g.aim >= 0 && targetable(foes[g.aim])) { g.target = g.aim; return; }
    let at = -1;
    for (let j = 0; j < foes.length; j++) {
      if (!targetable(foes[j])) continue;
      const band = bandOf(m, s, i, j);
      if (band > at || (band === at && threat[1 - s][j] > threat[1 - s][g.target])) { g.target = j; at = band; }
    }
  });
  // movement: each pair moves at most one band a turn, towards where the two groups' orders pull it
  const pull = (g: Group, other: number, band: number) => {
    if (g.cloaked || isStation(g)) return 0;
    // opening the range needs no target; closing on a group does
    const want = wantOf(g);
    if (want < 0 || (want > band && g.target !== other)) return 0;
    if (want < band && g.target !== other && g.order !== 'evade' && g.order !== 'retreat') return 0;
    return Math.sign(want - band);
  };
  G[0].forEach((x, i) => G[1].forEach((y, j) => {
    if (!present(x) || !present(y)) return;
    const band = m.band[i][j], v = band + Math.max(-1, Math.min(1, pull(x, j, band) + pull(y, i, band)));
    m.band[i][j] = v;
    if (v !== band) seen?.push({ k: 'range', a: i, b: j, band: v, closer: v > band });
  }));
  // fire, everything computed from the state at the start of the round
  const shots: Shot[] = [];
  const rammed: BShip[] = [], fired: Group[] = [];
  for (let s = 0; s < 2; s++) G[s].forEach((g, i) => {
    if (!present(g) || g.cloaked) return;
    const station = isStation(g);
    let t = g.target;
    let fire = station ? (g.order === 'hail' ? 0 : 100) : fireOf(g);
    // evading ships fire only on enemies that have closed with them
    if (g.order === 'evade' && !station) {
      if (t < 0 || bandOf(m, s, i, t) !== CLOSE) t = G[1 - s].findIndex((f, j) => targetable(f) && bandOf(m, s, i, j) === CLOSE);
    }
    if (t < 0) return;
    const foe = G[1 - s][t], at = bandOf(m, s, i, t);
    if (g.order === 'ram') {
      const ship = g.ships.find(x => x.hull > 0);
      if (ship && at === CLOSE) {
        rammed.push(ship);
        shots.push({ s: 1 - s, t, dmg: ship.hull, from: null, prey: g.prey, ram: ship.ref });
      }
      return;
    }
    if (!fire) return;
    const bonus = g.ambush ? B.cloakDamagePct : 100;
    const lead = victim(m, 1 - s, t);
    if (!lead) return;
    const eo = isStation(foe) ? 0 : SPEC[foe.order].evasion;
    const beamMod = B.beamBand[at], torpMod = B.torpBand[at], torps = n - g.torpAt >= 2 || g.torpAt < 0;
    // only command ships may single out a ship
    const prey = isCommand(g) ? g.prey : null;
    let shooting = false;
    for (const ship of g.ships) {
      if (ship.hull <= 0 || !armed(ship)) continue;
      shooting = true;
      // evasion belongs to the target; the largest living hull stands for its class
      let ev = lead.man * B.evasionPerManeuver + eo;
      if (at === CLOSE) ev = Math.floor(ev * B.closeEvasionPct / 100);
      let hit = Math.floor(ship.acc * (100 - ev) / 10); // permille
      hit = Math.max(B.hitMin * 10, Math.min(B.hitMax * 10, hit));
      hit = Math.floor(hit * fire / 100);
      const before = shots.length;
      const nb = Math.floor((ship.beamN * ship.beamR * hit + rand(100) * 1000) / 100000);
      if (nb) {
        const dmg = Math.floor(ship.beamD * beamMod * luck[s] * bonus / 1000000);
        for (let k = 0; k < nb; k++) shots.push({ s: 1 - s, t, dmg, from: ship, prey });
      }
      if (torps && ship.torpN) {
        const nt = Math.floor((ship.torpN * hit + rand(100) * 10) / 1000);
        if (nt) {
          const dmg = Math.floor(ship.torpD * torpMod * luck[s] * bonus / 1000000);
          for (let k = 0; k < nt; k++) shots.push({ s: 1 - s, t, dmg, from: ship, prey, torp: true });
        }
      }
      if (shots.length === before) seen?.push({ k: 'miss', side: 1 - s, from: ship.ref, to: lead.ref });
    }
    if (shooting) { fired.push(g); if (torps) g.torpAt = n; }
  });
  for (const g of fired) g.ambush = false;
  // damage: one ship of the target class at a time, largest hull first, shields then hull
  for (const ship of rammed) {
    ship.hull = 0;
    seen?.push({ k: 'kill', side: G[0].some(g => g.ships.includes(ship)) ? 0 : 1, ship: ship.ref });
  }
  for (const shot of shots) {
    let ship: BShip | undefined;
    if (shot.prey !== null) ship = G[shot.s][shot.t].ships.find(x => x.ref === shot.prey && x.hull > 0)
      ?? G[shot.s].flatMap(g => g.cloaked || g.left ? [] : g.ships).find(x => x.ref === shot.prey && x.hull > 0);
    ship ??= victim(m, shot.s, shot.t);
    if (!ship) continue;
    let d = shot.dmg;
    const soak = Math.min(ship.shield, d);
    ship.shield -= soak; d -= soak;
    const hurt = Math.min(ship.hull, Math.floor(d * ship.dc / 100));
    ship.hull -= hurt;
    if (shot.from) shot.from.dealt += soak + hurt;
    if (seen) {
      if (shot.from) seen.push({ k: 'hit', side: shot.s, from: shot.from.ref, to: ship.ref, torp: !!shot.torp, shield: soak, hull: hurt });
      else seen.push({ k: 'ram', side: shot.s, from: shot.ram!, to: ship.ref, shield: soak, hull: hurt });
      if (ship.hull <= 0) seen.push({ k: 'kill', side: shot.s, ship: ship.ref });
    }
  }
  // hail: every group still in the battle holds its fire and calls, or the other side is one that accepts
  const hails = (s: number) => { const on = G[s].filter(present); return on.length > 0 && on.every(g => !g.cloaked && g.order === 'hail'); };
  if ([0, 1].every(s => hails(s) || (m.acceptsHail[s] && hails(1 - s)))) { m.hail = true; m.done = true; seen?.push({ k: 'hail' }); return; }
  // recharge and retreat
  const fastest = G.map(side => side.reduce((a, g) => present(g) && !isStation(g) ? Math.max(a, ...g.ships.map(x => x.hull > 0 ? x.speed : 0)) : a, 0));
  for (let s = 0; s < 2; s++) for (const [i, g] of G[s].entries()) {
    if (!present(g)) continue;
    const mult = g.order === 'evade' && !isStation(g) ? 2 : 1;
    let speed = 99;
    for (const ship of g.ships) {
      if (ship.hull <= 0) continue;
      speed = Math.min(speed, ship.speed);
      ship.shield = Math.min(ship.maxShield, ship.shield + Math.floor(ship.maxShield * ship.recharge * mult / 100));
    }
    if (g.order === 'retreat' && !g.cloaked && g.streak >= (speed < fastest[1 - s] ? B.slowRetreatRounds : B.retreatRounds)) { g.left = true; seen?.push({ k: 'left', side: s, group: i }); }
  }
  m.done = over(m);
}

/**
 * The computer's order policy, used for its own battles and for a player's Auto. It reads only what its side may
 * see: classes and numbers always, and the enemy's tactic only when one of its groups has a scout.
 */
export const autoPolicy: Policy = v => {
  const mine = v.m.groups[v.side], foes = v.m.groups[1 - v.side], g = mine[v.group];
  if (isStation(g)) return { order: 'evade' };
  if (!g.ships.some(s => s.hull > 0 && armed(s))) return { order: 'retreat' };
  const weight = (list: Group[]) => list.reduce((a, o) => a + (o.left || o.cloaked ? 0 : o.ships.reduce((b, s) => b + (s.hull > 0 ? attackOf(s) : 0), 0)), 0);
  const own = mine.reduce((a, o) => a + (o.left ? 0 : o.ships.reduce((b, s) => b + (s.hull > 0 ? attackOf(s) : 0), 0)), 0);
  const theirs = weight(foes);
  // a cloaked group that is outgunned stays hidden
  if (own * 3 < theirs) return g.cloaked ? undefined : { order: 'retreat' };
  let order: BOrder = B.ai.order;
  if (hasScout(v.m, v.side)) {
    order = B.ai.opening;
    // answer what the enemy's heaviest group is doing
    let lead: Group | undefined, most = -1;
    for (const f of foes) {
      if (!targetable(f) || !f.prev) continue;
      const w = f.ships.reduce((a, s) => a + (s.hull > 0 ? attackOf(s) : 0), 0);
      if (w > most) { most = w; lead = f; }
    }
    if (lead) order = (B.ai.counters as Partial<Record<BOrder, BOrder>>)[lead.order] ?? order;
  }
  return { order };
};
export const fixedPolicy = (order: BOrder): Policy => v => allowed(v.m.groups[v.side][v.group]).includes(order) ? { order } : autoPolicy(v);

/** Whether a side has a scout in the battle, which reveals the enemy's statistics and tactics. */
export const hasScout = (m: Melee, side: number) => m.groups[side].some(g => !g.left && g.ships.some(s => s.hull > 0 && s.type === 'Scout'));

export function result(m: Melee): Result {
  const living: [BShip[], BShip[]] = [[], []], gone: [BShip[], BShip[]] = [[], []], lost: [number, number] = [0, 0];
  for (let s = 0; s < 2; s++) for (const g of m.groups[s]) for (const ship of g.ships) {
    if (ship.hull <= 0) lost[s]++; else if (g.left) gone[s].push(ship); else living[s].push(ship);
  }
  const winner = m.hail ? -1 : living[0].length && !living[1].length ? 0 : living[1].length && !living[0].length ? 1 : -1;
  return { winner, rounds: m.round, lost, ships: living, gone, hail: m.hail };
}

export function fight(a: Side, b: Side, rand: Rand): Result {
  const m = makeMelee(a, b, rand);
  while (!m.done) round(m, [choose(m, 0, a.policy), choose(m, 1, b.policy)], rand);
  return result(m);
}
