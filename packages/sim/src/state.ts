// Read helpers shared by rules, governors and AI. Caches live outside the state and can always be rebuilt.
import { CIVS, ITEMS, NE, R, TAB, FIELDS, NC, FOOD, INDUSTRY, ENERGY, RESEARCH, INTEL } from './data.ts';
import type { Civ, Item, Planet } from './data.ts';
import type { State, System, Fleet, QItem, Power, Rel } from './types.ts';

/** Treaty statuses, in order of closeness from Non-Aggression to Alliance. No entry means No Contact. */
export const WAR = 1, NEUTRAL = 2, NONAGGRESSION = 3, FRIENDSHIP = 4, AFFILIATION = 5, ALLIANCE = 6, MEMBERSHIP = 7, SUBJUGATED = 8;
export const isEmpire = (p: Power) => p >= 0 && p < NE;
export const civIndex = (S: State, p: Power) => p < NE ? p : S.minors[p - NE].civ;
export const civOf = (S: State, p: Power): Civ => CIVS[civIndex(S, p)];
/** An empire's trait, with what its Civilization Level adds to it: the periods are balanced one by one. */
export const trait = (S: State, p: Power, k: string): number => !isEmpire(p) ? 0
  : (CIVS[p].traits[k] ?? 0) + (R.setup.levels[S.setup.levels[p]].edge?.[CIVS[p].key]?.[k] ?? 0);
export const cell = (S: State, x: number, y: number) => y * S.w + x;
export const cheb = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
export const sysAt = (S: State, x: number, y: number): System | null => { const i = S.cells[cell(S, x, y)]; return i < 0 ? null : S.systems[i]; };
export const owned = (S: State, p: Power) => S.systems.filter(s => s.owner === p);
export function isqrt(n: number) { let x = Math.floor(Math.sqrt(n)); while (x * x > n) x--; while ((x + 1) * (x + 1) <= n) x++; return x; }

// ---- relations
const relKey = (a: Power, b: Power) => a < b ? `${a}:${b}` : `${b}:${a}`;
export const rel = (S: State, a: Power, b: Power): Rel | undefined => S.rel[relKey(a, b)];
export function relMake(S: State, a: Power, b: Power): Rel {
  return S.rel[relKey(a, b)] ??= { s: NEUTRAL, until: 0, gift: 0 };
}
export const status = (S: State, a: Power, b: Power) => S.rel[relKey(a, b)]?.s ?? 0;
export const hostile = (S: State, a: Power, b: Power) => a !== b && a >= 0 && b >= 0 && status(S, a, b) === WAR;

/** Whether a power may raid another without a declared war: there must be no treaty between them. */
export function canRaid(S: State, raider: Power, other: Power): boolean {
  if (raider === other || raider < 0 || other < 0) return false;
  const r = rel(S, raider, other);
  return !r || r.s <= NEUTRAL;
}
/** The system a fleet is raiding now: the foreign target of its raid order, at most one sector away. */
export function raidTarget(S: State, f: Fleet): System | null {
  const o = f.order;
  if (o?.t !== 'raid' || !f.ships.length || cheb(f.x, f.y, o.x, o.y) > 1) return null;
  const sys = sysAt(S, o.x, o.y);
  return sys && canRaid(S, f.owner, sys.owner) ? sys : null;
}
/** A raider in this sector at work against a system of the other power. */
export const raiding = (S: State, raider: Power, other: Power, c: number): boolean =>
  S.fleets.some(f => f.owner === raider && f.order?.t === 'raid' && cell(S, f.x, f.y) === c && raidTarget(S, f)?.owner === other);
/** Colony ships and transports cannot raid. */
export const canRaidShip = (i: number) => ITEMS[i].role !== 'Colony' && ITEMS[i].role !== 'Transport';
export const armedShip = (i: number) => { const d = ITEMS[i]; return (d.beam![0] > 0 && d.beam![1] > 0) || (d.torp![0] > 0 && d.torp![1] > 0); };
/** Whether a power has something in a sector that will start a fight: a station, batteries, or an armed fleet neither avoiding nor training. */
export function willing(S: State, p: Power, c: number): boolean {
  const i = S.cells[c];
  return S.outposts.some(o => o.owner === p && cell(S, o.x, o.y) === c)
    || (i >= 0 && S.systems[i].owner === p && S.systems[i].batteries.length > 0)
    || S.fleets.some(f => f.owner === p && cell(S, f.x, f.y) === c && !f.avoid && f.order?.t !== 'train' && f.ships.some(s => armedShip(s.d)));
}
/** Two powers fight in a sector when they are at war or one of them is raiding there. */
export const fighting = (S: State, a: Power, b: Power, c: number) => hostile(S, a, b) || raiding(S, a, b, c) || raiding(S, b, a, c);

// ---- planets and population
export function rating(civ: Civ, type: string): string {
  if (type === civ.homeType) return 'Ideal';
  if (type === 'GasGiant' || type === 'Asteroids' || type === 'Crystalline' || type === 'Demon') return 'Uninhabitable';
  if (type === 'Rogue') return 'Hostile';
  const w: string[] = R.wheel, i = w.indexOf(civ.homeType), j = w.indexOf(type);
  if (i < 0 || j < 0) return 'Hostile';
  const d = Math.min(Math.abs(i - j), w.length - Math.abs(i - j));
  return R.wheelRatings[d] ?? 'Uninhabitable';
}
export function planetMax(civ: Civ, p: Planet): number {
  const row = TAB.maxPop.rows[p.size];
  return row ? row[TAB.maxPop.cols.indexOf(rating(civ, p.type))] ?? 0 : 0;
}
const popCache = new WeakMap<Planet[], Map<string, number>>();
export function basePop(civ: Civ, sys: System): number {
  let m = popCache.get(sys.planets);
  if (!m) popCache.set(sys.planets, m = new Map());
  let v = m.get(civ.key);
  if (v === undefined) { v = 0; for (const p of sys.planets) v += planetMax(civ, p); m.set(civ.key, v); }
  return v;
}
export function maxPop(S: State, sys: System, p: Power = sys.owner): number {
  // a native population keeps its own planet preferences under any ruler
  const civ = sys.civ >= 0 ? CIVS[sys.civ] : civOf(S, p);
  let v = basePop(civ, sys);
  for (const i of sys.built) for (const [t, a] of ITEMS[i].bonus ?? []) if (t === 'MaxPopulationPerMoonSize') for (const pl of sys.planets) if (planetMax(civ, pl) > 0) v += pl.moons * a;
  return v;
}
export function growthRate(civ: Civ, sys: System): number {
  let g = 0;
  for (const p of sys.planets) if (planetMax(civ, p) > 0) g = Math.max(g, TAB.growth[rating(civ, p.type)] ?? 0);
  return g;
}

// ---- system bonuses and output
export type Out = { food: number; industry: number; energy: number; research: number; intel: number; demand: number; on: Set<number>; yard: number; slots: number; batteries: number; bonus: Record<string, number>; held: number };
export function moraleLabel(m: number): string {
  let l = TAB.moraleLabels[0][1];
  for (const [low, name] of TAB.moraleLabels) if (m >= low) l = name;
  return l;
}
export const moraleMult = (m: number): number => 100 + R.morale.effects[moraleLabel(m)];
export const unitOut = (S: State, sys: System, c: number): number => {
  const chain = civOf(S, sys.owner).tree.facilities[c];
  return chain.length ? ITEMS[chain[Math.min(sys.tier[c], chain.length - 1)]].out! : 0;
};
const facOut = (S: State, sys: System, c: number) => Math.min(sys.work[c], sys.fac[c]) * unitOut(S, sys, c);

/** Buildings are powered in build order while the system's energy covers them. */
export function output(S: State, sys: System): Out {
  const p = sys.owner, bonus: Record<string, number> = {}, on = new Set<number>();
  if (p < 0) return { food: 0, industry: 0, energy: 0, research: 0, intel: 0, demand: 0, on, yard: -1, slots: 0, batteries: 0, bonus, held: 0 };
  const add = (i: number) => { for (const [t, a] of ITEMS[i].bonus ?? []) bonus[t] = (bonus[t] ?? 0) + a; };
  // free buildings first, so free energy bonuses count toward the supply
  for (const i of sys.built) if (!(ITEMS[i].energy! > 0) && !sys.off.includes(i)) { on.add(i); add(i); }
  const energy = Math.floor((facOut(S, sys, ENERGY) + (bonus.Energy ?? 0)) * (100 + (bonus.PercentEnergy ?? 0)) / 100);
  let left = energy, demand = 0, yard = -1, batteries = 0;
  for (const i of sys.built) {
    const e = ITEMS[i].energy ?? 0;
    // a shipyard needs its own power plus one build slot's
    const isYard = ITEMS[i].kind === 'yard', need = isYard ? e + ITEMS[i].slotEnergy! : e;
    if (need <= 0) { if (isYard) yard = i; continue; }
    if (sys.off.includes(i)) continue;
    demand += need;
    if (need <= left) { left -= need; on.add(i); add(i); if (isYard) yard = i; }
  }
  for (const b of sys.batteries) { const e = ITEMS[b].energy ?? 0; demand += e; if (e <= left) { left -= e; batteries++; } }
  // further build slots draw power only while there are ships waiting for them
  let slots = 0;
  if (yard >= 0) {
    const y = ITEMS[yard], wanted = Math.min(y.slots!, sys.queue.reduce((n, q) => n + (q.k === 'item' && ITEMS[q.i].kind === 'ship' ? 1 : 0), 0));
    slots = 1;
    for (let k = 1; k < wanted; k++) { demand += y.slotEnergy!; if (y.slotEnergy! <= left) { left -= y.slotEnergy!; slots++; } }
  }
  const mm = moraleMult(sys.morale);
  // some empires draw far more from the races they subjugate
  const held = trait(S, p, 'subjugatedPct') && subjugatedAt(S, sys) >= 0 ? trait(S, p, 'subjugatedPct') : 0;
  const calc = (c: number, flat: string, pct: string, extra: number) =>
    Math.floor(Math.floor((facOut(S, sys, c) + (bonus[flat] ?? 0)) * (100 + (bonus[pct] ?? 0) + extra + held) / 100) * mm / 100);
  return {
    // RULES-GAP: morale does not reduce food, to avoid a starvation spiral
    food: Math.floor((facOut(S, sys, FOOD) + (bonus.Food ?? 0)) * (100 + (bonus.PercentFood ?? 0)) / 100),
    industry: calc(INDUSTRY, 'Industry', 'PercentIndustry', trait(S, p, 'industryPct')),
    energy, demand, on, yard, slots, batteries, bonus, held,
    research: calc(RESEARCH, 'Research', 'PercentResearch', 0),
    intel: calc(INTEL, 'Intelligence', 'PercentIntelligence', trait(S, p, 'intelPct'))
  };
}

// ---- unlocks
const availCache = new Map<string, Set<number>>();
/** Designs of a power's tree whose tech levels are met and which no newer met design replaces. */
export function available(S: State, p: Power): Set<number> {
  const c = civIndex(S, p), level = isEmpire(p) ? S.empires[p].level : startLevels();
  const key = `${c}|${level.join(',')}`;
  let set = availCache.get(key);
  if (set) return set;
  const t = CIVS[c].tree, all = [...t.ships, ...t.buildings, ...t.yards, ...t.batteries, ...t.stations];
  const met = all.filter(i => ITEMS[i].tech.every((v, f) => level[f] >= v));
  set = new Set(met);
  for (const i of met) { for (const o of ITEMS[i].obs ?? []) set.delete(o); }
  const open = new Set(set);
  for (const i of met) if ((ITEMS[i].ups ?? []).some(u => open.has(u))) set.delete(i);
  if (availCache.size > 4000) availCache.clear();
  availCache.set(key, set);
  return set;
}
/** The tech levels of powers that are not empires. */
export const startLevels = (level: string = R.startLevel): number[] => FIELDS.map(() => R.setup.levels[level].tech);
/** The difficulty's bonus to a computer empire, in percent. Players and minor races have none. */
export const aiPct = (S: State, p: Power): number => isEmpire(p) && !S.humans.includes(p) ? R.setup.difficulty[S.setup.difficulty].aiPct : 0;
export const blocked = (S: State, p: Power, kind: 'warp' | 'trade'): boolean => S.blocks.some(b => b.e === p && b.kind === kind && S.turn < b.until);
export const moraleBase = (S: State, p: Power): number => Math.floor(civOf(S, p).moraleBase * (100 + aiPct(S, p)) / 100);
/** The minor race whose home system this is, while another power holds it subjugated; else -1. */
export function subjugatedAt(S: State, sys: System): number {
  if (sys.civ < 0 || CIVS[sys.civ].empire) return -1;
  const i = S.minors.findIndex(m => m.sys === sys.id);
  return i >= 0 && S.minors[i].subjugated && sys.owner >= 0 && sys.owner !== NE + i ? NE + i : -1;
}
export function bestTier(S: State, p: Power, c: number): number {
  const chain = civOf(S, p).tree.facilities[c], level = isEmpire(p) ? S.empires[p].level : startLevels();
  let t = 0;
  for (let i = 0; i < chain.length; i++) if (ITEMS[chain[i]].tech.every((v, f) => level[f] >= v)) t = i;
  return t;
}
/** True when `have` is the item or something that replaced it. */
function covers(have: number, want: number): boolean { return have === want || (ITEMS[have].obs ?? []).includes(want); }
export function hasYard(sys: System) { return sys.built.some(i => ITEMS[i].kind === 'yard'); }

const FUEL: string = R.fuelResource;
/** Refineries and mines of a power. Each one lets one ship with a dilithium cost be under construction (rules section 3). */
export const refineries = (S: State, p: Power): number => Math.max(0, empireBonus(S, p, FUEL));
/** Queue places a shipyard's slots would work on this turn: the head, then further ships it may build now. */
export function slotShips(S: State, sys: System, out: Out): number[] {
  const at: number[] = [];
  for (let k = 0; k < sys.queue.length && at.length < out.slots; k++) {
    const q = sys.queue[k];
    if (q.k === 'item' && ITEMS[q.i].kind === 'ship' && (!k || canQueue(S, sys, q))) at.push(k);
  }
  return at;
}
/** Maintenance a power pays each turn. Its population supports some ship maintenance free (rules section 6). */
export function upkeep(S: State, p: Power): number {
  let ships = 0, stations = 0, pop = 0;
  for (const f of S.fleets) if (f.owner === p) for (const x of f.ships) ships += ITEMS[x.d].maint!;
  for (const o of S.outposts) if (o.owner === p) stations += ITEMS[o.d].maint!;
  for (const s of S.systems) if (s.owner === p) pop += s.pop;
  return Math.max(0, ships - freeSupport(pop)) + stations;
}
export const freeSupport = (pop: number): number => Math.floor(pop / R.economy.freeSupportPop);

/** A deposit, or a race's own homeworld. A power that holds neither may put a refinery anywhere. */
const refinerySite = (S: State, p: Power, sys: System) => sys.bonuses.includes(FUEL) || sys.home === civIndex(S, p);

function restrictionOk(S: State, sys: System, i: number): boolean {
  const it = ITEMS[i], p = sys.owner;
  for (const r of it.restrict ?? []) {
    if (r === 'OnePerEmpire' && S.systems.some(o => o.owner === p && o.id !== sys.id && o.built.includes(i))) return false;
    else if (r === 'HomeSystem' && sys.home !== civIndex(S, p)) return false;
    else if (r === 'NativeSystem' && sys.civ !== civIndex(S, p)) return false;
    else if (r === 'ConqueredSystem' && !(sys.civ >= 0 && sys.civ !== p)) return false;
    else if (r === 'MemberSystem' && !S.minors.some(m => m.sys === sys.id && m.member === p)) return false;
    else if (r === `${FUEL}Bonus` && !sys.bonuses.includes(FUEL)) return false;
    // a deposit, or a race's own homeworld, so that no race is locked out of building ships
    else if (r === 'RefinerySite' && !refinerySite(S, p, sys) && S.systems.some(o => o.owner === p && refinerySite(S, p, o))) return false;
    else if (r === 'RawMaterialsBonus' && !sys.bonuses.includes('RawMaterials')) return false;
    else if (r === 'Moons' && !sys.planets.some(pl => pl.moons > 0)) return false;
    else if (r === 'Asteroids' && !sys.planets.some(pl => pl.type === 'Asteroids')) return false;
    else if (r.endsWith('Planet') && !sys.planets.some(pl => pl.type === r.slice(0, -6))) return false;
    else if (r.endsWith('Star') && sys.star !== r.slice(0, -4)) return false;
  }
  return true;
}

export function canBuildItem(S: State, sys: System, i: number): boolean {
  const it = ITEMS[i], p = sys.owner;
  if (!it || p < 0 || it.kind === 'facility' || it.kind === 'station') return false;
  // member and conquered worlds keep their native unique buildings
  const native = it.kind === 'building' && sys.civ >= 0 && sys.civ !== civIndex(S, p) && CIVS[sys.civ].tree.buildings.includes(i) && !CIVS[sys.civ].empire;
  // a system with no shipyard can always start with a first-class one, so later ones have something to build on
  const starter = it.kind === 'yard' && !it.pre && civOf(S, p).tree.yards.includes(i)
    && it.tech.every((v, f) => (isEmpire(p) ? S.empires[p].level : startLevels())[f] >= v);
  // a newer yard retires an older one, but a system still climbs through it: each is built on the one before
  const step = it.kind === 'yard' && !!it.pre && civOf(S, p).tree.yards.includes(i)
    && it.tech.every((v, f) => (isEmpire(p) ? S.empires[p].level : startLevels())[f] >= v)
    && it.pre.some(g => g.some(want => sys.built.some(b => covers(b, want))));
  if (!native && !starter && !step && !available(S, p).has(i)) return false;
  if (it.kind === 'building' && (sys.built.includes(i) || !restrictionOk(S, sys, i))) return false;
  if (it.kind === 'yard') {
    if (sys.built.some(b => ITEMS[b].kind === 'yard' && (b === i || ITEMS[b].tech[0] >= it.tech[0]))) return false;
  }
  if (it.kind === 'battery' && sys.batteries.length >= R.economy.maxBatteries && !sys.batteries.some(b => (it.obs ?? []).includes(b))) return false;
  if (it.kind === 'ship' && !hasYard(sys)) return false;
  if (it.pre && !it.pre.some(g => g.some(want => sys.built.some(b => covers(b, want))))) return false;
  return true;
}

export function canQueue(S: State, sys: System, q: QItem): boolean {
  if (sys.owner < 0) return false;
  if (q.k === 'item') return Number.isInteger(q.i) && canBuildItem(S, sys, q.i);
  if (!(Number.isInteger(q.c) && q.c >= 0 && q.c < NC)) return false;
  const chain = civOf(S, sys.owner).tree.facilities[q.c];
  if (!chain.length) return false;
  if (q.k === 'fac') return sys.fac[q.c] < Math.ceil(maxPop(S, sys) / R.economy.popPerWorker);
  return q.k === 'up' && sys.fac[q.c] > 0 && bestTier(S, sys.owner, q.c) > sys.tier[q.c];
}
export function itemCost(S: State, sys: System, q: QItem): number {
  if (q.k === 'item') return ITEMS[q.i].cost;
  const chain = civOf(S, sys.owner).tree.facilities[q.c];
  if (q.k === 'fac') return ITEMS[chain[Math.min(sys.fac[q.c] ? sys.tier[q.c] : bestTier(S, sys.owner, q.c), chain.length - 1)]].cost;
  // every structure of the type pays the difference, staffed or not
  const tier = (t: number) => ITEMS[chain[Math.min(t, chain.length - 1)]].cost;
  return sys.fac[q.c] * Math.max(0, tier(sys.tier[q.c] + 1) - tier(sys.tier[q.c]));
}
/** Credits for taking a facility or building apart. */
export function scrapValue(S: State, sys: System, what: { fac?: number; item?: number }): number {
  const chain = what.fac === undefined ? null : civOf(S, sys.owner).tree.facilities[what.fac];
  const cost = ITEMS[chain ? chain[Math.min(sys.tier[what.fac!], chain.length - 1)] : what.item!].cost;
  return Math.floor(cost * R.scrapRefundPct * (100 + localBonus(S, sys, 'PercentScrapping')) / 10000);
}
export function buyCost(S: State, sys: System): number {
  return sys.queue.length ? Math.max(0, itemCost(S, sys, sys.queue[0]) - sys.prog) * R.economy.buyMult : 0;
}

/** The best shipyard a system could start building now, or undefined. */
export function pickYard(S: State, sys: System): number | undefined {
  let best: number | undefined;
  for (const i of civOf(S, sys.owner).tree.yards) if (canBuildItem(S, sys, i) && (best === undefined || ITEMS[i].tech[0] > ITEMS[best].tech[0])) best = i;
  return best;
}

// ---- building bonuses outside a system's output
/** A bonus from one system's powered buildings. */
export function localBonus(S: State, sys: System, type: string): number {
  if (!sys.built.some(i => (ITEMS[i].bonus ?? []).some(b => b[0] === type))) return 0;
  return output(S, sys).bonus[type] ?? 0;
}
/** The sum of a bonus over every system of a power. */
export const empireBonus = (S: State, p: Power, type: string): number => S.systems.reduce((a, s) => a + (s.owner === p ? localBonus(S, s, type) : 0), 0);

/** Every ship class of an empire's tree, buildable or not. */
export const shipDesigns = (p: Power): number[] => [...new Set<number>(CIVS[p].tree.ships)].filter(i => ITEMS[i].kind === 'ship');

// ---- ships and fleets
export const design = (i: number): Item => ITEMS[i];
export const fleetCount = (S: State, p: Power) => S.fleets.reduce((n, f) => n + (f.owner === p && f.ships.length ? 1 : 0), 0);
/** Where a new ship at a sector goes: its own fleet while the fleet limit allows, else a fleet there with room. */
export function fleetSlot(S: State, p: Power, x: number, y: number): Fleet | 'new' | null {
  if (fleetCount(S, p) < R.fleet.maxFleets) return 'new';
  return S.fleets.find(f => f.owner === p && f.x === x && f.y === y && f.ships.length > 0 && f.ships.length < R.fleet.cap) ?? null;
}
/** True when a power can hold no more ships at all. */
export const fleetsFull = (S: State, p: Power) => S.fleets.reduce((n, f) => n + (f.owner === p ? f.ships.length : 0), 0) >= R.fleet.maxFleets * R.fleet.cap;
/** How many more ships a power could be given at a sector: its free task forces, and room in those there. */
export const shipRoom = (S: State, p: Power, x: number, y: number) => Math.max(0, R.fleet.maxFleets - fleetCount(S, p)) * R.fleet.cap
  + S.fleets.reduce((n, f) => n + (f.owner === p && f.x === x && f.y === y && f.ships.length ? Math.max(0, R.fleet.cap - f.ships.length) : 0), 0);
export const fleetSpeed = (f: Fleet) => Math.min(...f.ships.map(s => ITEMS[s.d].speed!));
export const hasRole = (f: Fleet, role: string) => f.ships.some(s => ITEMS[s.d].role === role);
export const isWarship = (i: number) => ITEMS[i].kind === 'ship' && ITEMS[i].group! < 3;
export function shipPower(i: number, attackPct = 100): number {
  const d = ITEMS[i];
  const atk = Math.floor((Math.floor(d.beam![0] * d.beam![1] * d.beam![2] / 100) + Math.floor(d.torp![0] * d.torp![1] / 2)) * attackPct / 100);
  return isqrt(atk * (d.hull! + d.shield!));
}
export const fleetPower = (S: State, f: Fleet) => f.ships.reduce((a, s) => a + (isWarship(s.d) ? shipPower(s.d, 100 + trait(S, f.owner, 'shipAttackPct')) : 0), 0);
/** A design's cloak: its own, or the one its owner gives every ship type, or the one its owner gives a class. */
export function cloakOf(S: State, p: Power, i: number): number {
  const d = ITEMS[i];
  if (d.cloak) return d.cloak;
  if (d.kind !== 'ship' || !isEmpire(p) || R.ships.noCloak.includes(d.type)) return 0;
  const e = R.empires[p];
  return trait(S, p, 'cloakStrength') || (e.cloakClasses?.includes(d.cls?.[e.key]) ? e.cloakClassStrength : 0);
}
export const fleetCloak = (S: State, f: Fleet) => Math.min(...f.ships.map(s => cloakOf(S, f.owner, s.d)));
export const fieldIndex = (name: string) => FIELDS.indexOf(name);

// ---- supply and paths
type Cache = { ver: number; supply: Map<number, Uint8Array>; paths: Map<number, Int16Array>; barred: Map<number, Uint8Array> };
const caches = new WeakMap<State, Cache>();
function cacheOf(S: State): Cache {
  let c = caches.get(S);
  if (!c || c.ver !== S.supplyVer) caches.set(S, c = { ver: S.supplyVer, supply: new Map(), paths: new Map(), barred: new Map() });
  return c;
}
export const rangeOf = (i: number): number => R.ships.ranges[R.ships.range[ITEMS[i].type!]];
/** A task force goes only as far as its shortest-ranged ship. */
export const fleetRange = (f: Fleet) => Math.min(...f.ships.map(s => rangeOf(s.d)));
export const TRADE_RANGE: number = R.ships.ranges[R.ships.tradeRange];
/** Partners whose shipyards, outposts and starbases supply our ships. */
export function sharesYards(S: State, a: Power, b: Power): boolean {
  const s = status(S, a, b);
  return s === AFFILIATION || s === ALLIANCE || s === MEMBERSHIP;
}
/** Allies and partners in a war pact see what the other sees. */
export function sharesIntel(S: State, a: Power, b: Power): boolean {
  if (a === b || !isEmpire(a) || !isEmpire(b)) return false;
  const r = rel(S, a, b);
  return !!r && r.s !== WAR && (r.s === ALLIANCE || !!r.pact);
}
/** Trade needs Friendship or closer; a power with the free-trade trait needs only to have met and not be at war. */
export function tradePartner(S: State, exporter: Power, other: Power): boolean {
  if (exporter === other || other < 0) return false;
  const r = rel(S, exporter, other);
  if (!r || r.s === WAR) return false;
  return !!trait(S, exporter, 'freeTrade') || (r.s >= FRIENDSHIP && r.s <= ALLIANCE);
}
/** A route runs from a system to a partner's system, each inside the other side's supply. */
export function routeValid(S: State, from: System, to: System): boolean {
  return tradePartner(S, from.owner, to.owner) && to.pop > 0
    && supply(S, from.owner, TRADE_RANGE)[cell(S, to.x, to.y)] === 1 && supply(S, to.owner, TRADE_RANGE)[cell(S, from.x, from.y)] === 1;
}
export function routeSlots(S: State, sys: System, bonus: Record<string, number> = output(S, sys).bonus): number {
  if (!isEmpire(sys.owner)) return 0;
  const req = CIVS[sys.owner].tradePopReq, extra = bonus.TradeRoutes ?? 0;
  return sys.pop < req ? extra : Math.floor(sys.pop / req) + extra + trait(S, sys.owner, 'tradeRoutes');
}
export function markSquare(map: Uint8Array, w: number, h: number, x: number, y: number, r: number, v = 1) {
  for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++)
    for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) if (map[j * w + i] < v) map[j * w + i] = v;
}
/** The cells within `r` sectors of a power's systems, outposts and starbases, and its partners' shipyards. */
export function supply(S: State, p: Power, r: number): Uint8Array {
  const c = cacheOf(S), key = p * 16 + r;
  let m = c.supply.get(key);
  if (!m) {
    m = new Uint8Array(S.w * S.h);
    for (const s of S.systems) if (s.owner === p || (s.owner >= 0 && hasYard(s) && sharesYards(S, p, s.owner))) markSquare(m, S.w, S.h, s.x, s.y, r);
    for (const o of S.outposts) if (o.owner === p || sharesYards(S, p, o.owner)) markSquare(m, S.w, S.h, o.x, o.y, r);
    c.supply.set(key, m);
  }
  return m;
}
/** System sectors a power's ships may not enter: those of an empire it has a non-aggression or friendship treaty with. */
export function barred(S: State, p: Power): Uint8Array {
  const c = cacheOf(S);
  let m = c.barred.get(p);
  if (!m) {
    m = new Uint8Array(S.w * S.h);
    if (isEmpire(p)) for (const s of S.systems) if (s.owner !== p && isEmpire(s.owner)) {
      const t = status(S, p, s.owner);
      if (t === NONAGGRESSION || t === FRIENDSHIP) m[cell(S, s.x, s.y)] = 1;
    }
    c.barred.set(p, m);
  }
  return m;
}
const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
/** The eight sectors around one. Wormholes are not steps: only the Enter Wormhole order goes through them. */
export function neighbors(S: State, c: number, out: number[]): number[] {
  out.length = 0;
  const x = c % S.w, y = (c - x) / S.w;
  for (let k = 0; k < 8; k++) { const i = x + DX[k], j = y + DY[k]; if (i >= 0 && j >= 0 && i < S.w && j < S.h) out.push(j * S.w + i); }
  return out;
}
/** The wormhole link with an end in this cell, and the other end. */
export function wormholeAt(S: State, c: number): { link: number; far: number } | null {
  for (let i = 0; i < S.links.length; i++) {
    const [a, b] = S.links[i];
    if (a === c || b === c) return { link: i, far: a === c ? b : a };
  }
  return null;
}
/** Steps from every supplied cell to dest, staying inside the power's supply at range r. -1 = unreachable. */
export function pathMap(S: State, p: Power, r: number, dest: number): Int16Array {
  const c = cacheOf(S), key = (p * 16 + r) * 65536 + dest;
  let d = c.paths.get(key);
  if (d) return d;
  const sup = supply(S, p, r), no = barred(S, p), q = new Int32Array(S.w * S.h), nb: number[] = [];
  d = new Int16Array(S.w * S.h).fill(-1);
  if (sup[dest] && !no[dest]) {
    let i = 0, j = 0; q[j++] = dest; d[dest] = 0;
    while (i < j) { const at = q[i++]; for (const n of neighbors(S, at, nb)) if (d[n] < 0 && sup[n] && !no[n]) { d[n] = d[at] + 1; q[j++] = n; } }
  }
  if (c.paths.size > 1200) c.paths.clear();
  c.paths.set(key, d);
  return d;
}

// ---- stations, terraforming, training
/** The best outpost or starbase design a power can build. Outposts stay buildable after starbases arrive. */
export function stationDesign(S: State, p: Power, type: 'Outpost' | 'Starbase'): number | undefined {
  const level = isEmpire(p) ? S.empires[p].level : startLevels();
  let best: number | undefined;
  for (const i of civOf(S, p).tree.stations) if (ITEMS[i].type === type && ITEMS[i].tech.every((v, f) => level[f] >= v) && (best === undefined || ITEMS[i].cost > ITEMS[best].cost)) best = i;
  return best;
}
/** Whether a power may terraform a planet: in its own or an empty system, a normal world its race is not comfortable on. */
export function canTerraform(S: State, p: Power, sys: System, k: number): boolean {
  const pl = sys.planets[k];
  if (!pl || !(sys.owner === p || (sys.owner < 0 && sys.pop === 0))) return false;
  // another race's homes keep their own climate
  if (sys.civ >= 0 && sys.civ !== civIndex(S, p)) return false;
  if (!(R.wheel.includes(pl.type) || pl.type === 'Rogue') || !TAB.maxPop.rows[pl.size]) return false;
  const q = rating(civOf(S, p), pl.type);
  return q !== 'Ideal' && q !== 'Comfortable';
}
/** Terraforming points a turn: the best colony ship, plus a share of each further one. */
export function terraformRate(f: Fleet): number {
  const T = R.terraform;
  const each = f.ships.filter(s => ITEMS[s.d].role === 'Colony').map(s => T.base + Math.max(0, ITEMS[s.d].work! - T.refWork) * T.perWork).sort((a, b) => b - a);
  return each.reduce((a, v, i) => a + (i ? Math.floor(v * T.extraShipPct / 100) : v), 0);
}
export const trainingGround = (sys: System) => sys.built.some(i => (ITEMS[i].bonus ?? []).some(b => b[0] === 'PercentShipExperience'));
/** The most experience training can give: Legendary for some races, else the top of Elite. */
export const trainCap = (S: State, p: Power): number => trait(S, p, 'trainLegendary') ? TAB.ranks[4] : TAB.ranks[4] - 1;
/** Workers a system has. Any people with a farm can put one worker on it, however few they are. */
export const workforce = (sys: System): number => sys.pop >= R.economy.popPerWorker ? Math.floor(sys.pop / R.economy.popPerWorker) : sys.pop > 0 && sys.fac[0] > 0 ? 1 : 0;
/** Takes workers off facilities when the population can no longer supply them. The last of them farm. */
export function trimWorkers(sys: System) {
  if (sys.pop < R.economy.popPerWorker) { sys.work = sys.work.map((_, c) => c ? 0 : workforce(sys)); return; }
  let spare = sys.work.reduce((a, b) => a + b, 0) - workforce(sys);
  for (let c = NC - 1; c >= 0 && spare > 0; c--) { const t = Math.min(spare, sys.work[c]); sys.work[c] -= t; spare -= t; }
}
/** The minor race whose home world this is, as an index into `S.minors`, or -1. */
export const raceAt = (S: State, sys: System): number => S.minors.findIndex(m => m.sys === sys.id);
/** A race's world has changed hands, so whoever had it as a member or held it down no longer does. */
export function severTies(S: State, race: number, keep = -1) {
  for (let e = 0; e < NE; e++) {
    const r = e === keep ? undefined : rel(S, e, NE + race);
    if (r && (r.s === MEMBERSHIP || r.s === SUBJUGATED)) { r.s = NEUTRAL; r.until = 0; r.gift = 0; delete r.pay; }
  }
}
export function setOwner(S: State, sys: System, p: Power) {
  sys.owner = p; sys.queue = []; sys.prog = 0; sys.unrest = 0; sys.off = [];
  delete sys.routes;
  if (p >= 0 && sys.pop > 0) sys.pop = Math.max(10, Math.min(sys.pop, maxPop(S, sys)));
  trimWorkers(sys);
  S.supplyVer++;
}
