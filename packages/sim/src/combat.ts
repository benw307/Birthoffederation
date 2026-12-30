// Puts battles, invasions and bombardment onto the map.
import { ITEMS, NE, R, NC, FIELDS } from './data.ts';
import { stream, mix } from './rng.ts';
import { makeShip, autoPolicy, fixedPolicy, makeMelee, choose, round, result, fortune, allowed, present, targetable, isCommand, isStation, groupOf, hasScout, attackOf } from './battle.ts';
import type { Side, BOrder, BShip, Choice, BattleOrders, Melee, BEvent } from './battle.ts';
import { cell, empireBonus, startLevels, civOf, civIndex, cloakOf, fighting, raiding, hostile, isEmpire, neighbors, output, setOwner, supply, sysAt, trait, isWarship, status, WAR, SUBJUGATED, relMake, rel, armedShip, fleetRange, willing, barred, subjugatedAt, moraleBase, trimWorkers, NEUTRAL, workforce, raceAt, severTies } from './state.ts';
import { event, loseCapital, shift } from './morale.ts';
import { remember } from './diplomacy.ts';
import type { State, Fleet, Power, System } from './types.ts';

export function removeEmpty(S: State) { S.fleets = S.fleets.filter(f => f.ships.length); }

/** Builds one side of a battle at a cell: the power's fleets plus its outposts and powered batteries there. */
export function sideAt(S: State, p: Power, x: number, y: number, against: Power): Side {
  const ships: BShip[] = [], civ = civOf(S, p).key;
  for (const f of S.fleets) if (f.owner === p && f.x === x && f.y === y)
    for (const s of f.ships) ships.push(makeShip(s.id, s.d, s.hull, s.xp, f.cloak && cloakOf(S, p, s.d) > 0, civ));
  for (const o of S.outposts) if (o.owner === p && o.x === x && o.y === y) ships.push(makeShip(o.id, o.d, o.hull, 0, false, civ));
  const sys = sysAt(S, x, y);
  if (sys && sys.owner === p && sys.batteries.length) {
    const n = output(S, sys).batteries;
    for (let i = 0; i < n; i++) ships.push(makeShip(-(i + 1), sys.batteries[i], ITEMS[sys.batteries[i]].hull!, 0, false, civ));
  }
  const tactic = isEmpire(p) ? S.empires[p].tactics as BOrder | null : null;
  // a computer power answers a hail unless it is at war or is the one raiding here
  const acceptsHail = !S.humans.includes(p) && status(S, p, against) !== WAR && !raiding(S, p, against, cell(S, x, y));
  return { ships, attackPct: 100 + trait(S, p, 'shipAttackPct'), policy: tactic ? fixedPolicy(tactic) : autoPolicy, acceptsHail };
}

function retreatStep(S: State, f: Fleet, foe: Power) {
  const sup = supply(S, f.owner, fleetRange(f)), nb: number[] = [], at = cell(S, f.x, f.y);
  const no = barred(S, f.owner);
  const options = neighbors(S, at, nb).filter(c => sup[c] && !no[c] && !S.fleets.some(o => o.owner === foe && cell(S, o.x, o.y) === c));
  if (!options.length) return;
  const c = options[stream(S.rand, 'combat')(options.length)];
  f.x = c % S.w; f.y = (c - f.x) / S.w; f.order = null;
}

// ---- one battle, stepped round by round. Auto-resolve and the player's battle screen share this code.

export type BattleState = Melee & {
  sector: number; turn: number; powers: [Power, Power]; tactics: (BOrder | null)[]; rng: number;
  start: string; // fingerprint of the starting forces
  log: (BattleOrders | null)[][]; // what each side was told, round by round; null means automatic
  hailed: number | null; // the side that hailed before the first turn, ending the battle
};

const armed = (ships: BShip[]) => ships.some(s => attackOf(s) > 0);

/** The battle between two powers in a sector as the state stands, or null if there is nothing to fight. */
export function setupBattle(S: State, p: Power, q: Power, x: number, y: number): BattleState | null {
  const a = sideAt(S, p, x, y, q), b = sideAt(S, q, x, y, p);
  // two sides with no weapons between them have nothing to resolve
  if (!a.ships.length || !b.ships.length || (!armed(a.ships) && !armed(b.ships))) return null;
  const sector = cell(S, x, y), tactics = [p, q].map(v => isEmpire(v) ? S.empires[v].tactics as BOrder | null : null);
  const start = JSON.stringify([tactics, [a, b].map(s => [s.attackPct, s.acceptsHail, s.ships.map(v => [v.ref, v.d, v.hull, v.acc, v.cloak])])]);
  // the battle's own generator, so it does not depend on which other battles happen or how they are fought
  const holder = { rng: mix(S.seed, S.turn, sector, p, q) };
  const melee = makeMelee(a, b, stream(holder, 'rng'));
  return { ...melee, sector, turn: S.turn, powers: [p, q], tactics, rng: holder.rng, start, log: [], hailed: null };
}

const policyOf = (battle: BattleState, side: number) => battle.tactics[side] ? fixedPolicy(battle.tactics[side]!) : autoPolicy;

/** What the computer would order for a side this round. This is what Auto does. */
export function autoOrders(battle: BattleState, side: number): BattleOrders {
  return choose(battle, side, policyOf(battle, side));
}

export function battleOrdersLegal(battle: BattleState, side: number, orders: BattleOrders): boolean {
  if (battle.done || (side !== 0 && side !== 1) || !orders || typeof orders !== 'object') return false;
  if (Object.keys(orders).some(k => k !== 'groups' && k !== 'ships')) return false;
  const mine = battle.groups[side], foes = battle.groups[1 - side];
  const int = (v: unknown): v is number => Number.isInteger(v);
  const aimOk = (c: Choice, command: boolean) => {
    if (c.target !== undefined && c.target !== -1 && !(int(c.target) && targetable(foes[c.target]))) return false;
    if (c.ship === undefined) return true;
    // only command ships may single out one ship
    return command && int(c.ship) && foes.some(g => targetable(g) && g.ships.some(s => s.ref === c.ship && s.hull > 0));
  };
  const groups = Object.entries(orders.groups ?? {}).every(([key, c]) => {
    const g = mine[Number(key)];
    return !!g && present(g) && !!c && allowed(g).includes(c.order) && aimOk(c, isCommand(g));
  });
  return groups && Object.entries(orders.ships ?? {}).every(([key, c]) => {
    const g = mine[groupOf(battle, side, Number(key))];
    const ship = g?.ships.find(s => s.ref === Number(key));
    if (!g || !ship || ship.hull <= 0 || g.left || isStation(g)) return false;
    return c === null || (allowed({ ...g, ships: [ship] }).includes(c.order) && aimOk(c, ship.type === 'Command'));
  });
}

/** One round in place. A side given null or nothing fights automatically. */
function advance(battle: BattleState, ordersBySide: (BattleOrders | null | undefined)[], rand = stream(battle, 'rng'), seen?: BEvent[]) {
  round(battle, [0, 1].map(s => ordersBySide[s] ?? autoOrders(battle, s)), rand, seen);
}

/**
 * Resolves one round and returns the new battle; the one passed in is not changed.
 * A side given no orders fights automatically. A group left out of a side's orders keeps its last order.
 */
export function stepBattle(battle: BattleState, ordersBySide: (BattleOrders | null | undefined)[] = [], seen?: BEvent[]): BattleState {
  for (let s = 0; s < 2; s++) {
    const o = ordersBySide[s];
    if (o && !battle.done && !battleOrdersLegal(battle, s, o)) throw new Error(`illegal battle orders for side ${s}`);
  }
  const next = structuredClone(battle);
  if (next.done) return next;
  next.log.push([0, 1].map(s => ordersBySide[s] ? structuredClone(ordersBySide[s]!) : null));
  advance(next, ordersBySide, undefined, seen);
  return next;
}

/**
 * Hail, offered before the first turn. If the other side hails too there is no battle; otherwise the battle
 * is returned unchanged and still has to be fought (Fight or Auto).
 */
export function hailBattle(battle: BattleState, side: number): BattleState {
  const next = structuredClone(battle);
  if ((side === 0 || side === 1) && !next.done && next.round === 0 && next.acceptsHail[1 - side]) {
    next.hailed = side; next.hail = true; next.done = true;
  }
  return next;
}

/** What a side may see of a battle: without a scout, only the enemy's classes and numbers. */
export function battleView(battle: BattleState, side: number) {
  const scout = hasScout(battle, side);
  return battle.groups.map((groups, s) => groups.map(g => {
    const ships = g.ships.filter(x => x.hull > 0);
    const base = { cls: g.cls, count: ships.length, left: g.left, cloaked: g.cloaked };
    if (s !== side && !scout) return { ...base, refs: ships.map(x => x.ref) };
    return { ...base, refs: ships.map(x => x.ref), order: g.order, target: g.target, ships: ships.map(x => ({ ...x })) };
  }));
}

/** A copy of the parts of a battle that fighting changes; much cheaper than structuredClone. */
function copyBattle(b: BattleState): BattleState {
  return {
    ...b, band: b.band.map(row => row.slice()), luck: b.luck.slice(),
    groups: b.groups.map(side => side.map(g => ({ ...g, ships: g.ships.map(s => ({ ...s })) })))
  };
}

export type BattleForecast = { win: [number, number]; draw: number; lost: [number | null, number | null] };
/**
 * Chances and expected losses from this point, holding the given orders (a side given none fights automatically).
 * It rolls its own dice and its own fortune, so it cannot give away how the real battle will go. A viewer without
 * a scout is not told the enemy's losses.
 */
export function forecast(battle: BattleState, ordersBySide: (BattleOrders | null | undefined)[] = [], runs: number = R.battle.forecastRuns, viewer?: number): BattleForecast {
  let w0 = 0, w1 = 0, l0 = 0, l1 = 0;
  const before = result(battle).lost, seed = mix(0x0f0ca57, battle.turn, battle.sector, battle.round);
  const { log: _log, ...rest } = battle;
  for (let i = 0; i < runs; i++) {
    const copy = copyBattle(rest as BattleState);
    copy.rng = mix(seed, i);
    const rand = stream(copy, 'rng');
    copy.luck = copy.attackPct.map(a => fortune(a, rand));
    while (!copy.done) advance(copy, ordersBySide, rand);
    const r = result(copy);
    if (r.winner === 0) w0++; else if (r.winner === 1) w1++;
    l0 += r.lost[0] - before[0]; l1 += r.lost[1] - before[1];
  }
  const pct = (n: number) => Math.floor(n * 100 / runs);
  const lost: [number | null, number | null] = [Math.round(l0 * 10 / runs) / 10, Math.round(l1 * 10 / runs) / 10];
  if ((viewer === 0 || viewer === 1) && !hasScout(battle, viewer)) lost[1 - viewer] = null;
  return { win: [pct(w0), pct(w1)], draw: pct(runs - w0 - w1), lost };
}

/** The hostile pairs in each contested sector, in the order they fight. */
function meetings(S: State): [number, Power, Power][] {
  const spots = new Map<number, Set<Power>>();
  const add = (x: number, y: number, p: Power) => { const c = cell(S, x, y); let s = spots.get(c); if (!s) spots.set(c, s = new Set()); s.add(p); };
  for (const f of S.fleets) add(f.x, f.y, f.owner);
  for (const o of S.outposts) add(o.x, o.y, o.owner);
  for (const s of S.systems) if (s.batteries.length && s.owner >= 0 && spots.has(cell(S, s.x, s.y))) add(s.x, s.y, s.owner);
  const out: [number, Power, Power][] = [];
  for (const c of [...spots.keys()].sort((a, b) => a - b)) {
    const powers = [...spots.get(c)!].sort((a, b) => a - b);
    for (let i = 0; i < powers.length; i++) for (let j = i + 1; j < powers.length; j++)
      // two sides that both keep their heads down pass each other by
      if (fighting(S, powers[i], powers[j], c) && (willing(S, powers[i], c) || willing(S, powers[j], c))) out.push([c, powers[i], powers[j]]);
  }
  return out;
}

/** Whether a human player has an inhabited system in the sector. */
const humanSystem = (S: State, c: number) => { const i = S.cells[c]; return i >= 0 && S.systems[i].pop > 0 && S.humans.includes(S.systems[i].owner); };

/**
 * The battles in a state that involve a human player, and those between others in a human's inhabited system,
 * which may be watched but given no orders.
 */
export function playerBattles(S: State): { sector: number; powers: [Power, Power]; watch?: true }[] {
  const out: { sector: number; powers: [Power, Power]; watch?: true }[] = [];
  for (const [c, p, q] of meetings(S)) {
    const mine = S.humans.includes(p) || S.humans.includes(q);
    if ((!mine && !humanSystem(S, c)) || !setupBattle(S, p, q, c % S.w, Math.floor(c / S.w))) continue;
    out.push(mine ? { sector: c, powers: [p, q] } : { sector: c, powers: [p, q], watch: true });
  }
  return out;
}

/** Starts the battle in a sector (cell index y * width + x). `against` picks one pair when three powers meet. */
export function startBattle(S: State, sectorId: number, against?: Power): BattleState | null {
  for (const [c, p, q] of meetings(S)) {
    if (c !== sectorId || (against !== undefined && p !== against && q !== against)) continue;
    if (!S.humans.includes(p) && !S.humans.includes(q) && !humanSystem(S, c)) continue;
    const battle = setupBattle(S, p, q, c % S.w, Math.floor(c / S.w));
    if (battle) return battle;
  }
  return null;
}

/** What is kept of a battle the player fought: enough to find it again and to play it back exactly. */
export type PlayedBattle = Pick<BattleState, 'sector' | 'turn' | 'powers' | 'start' | 'hailed' | 'log'>;
const sameBattle = (a: PlayedBattle, b: PlayedBattle) =>
  a.turn === b.turn && a.sector === b.sector && a.powers[0] === b.powers[0] && a.powers[1] === b.powers[1] && a.start === b.start;

/** Plays the recorded rounds onto a battle that has just been set up. Only legal orders from human sides count. */
export function replayBattle(S: State, battle: BattleState, played: PlayedBattle, each?: (b: BattleState, seen: BEvent[]) => void): BattleState {
  if (played.hailed !== null && S.humans.includes(battle.powers[played.hailed])) battle = hailBattle(battle, played.hailed);
  for (const entry of played.log) {
    if (battle.done) break;
    const seen: BEvent[] | undefined = each && [];
    const orders = [0, 1].map(s => {
      const o = entry[s];
      return o && S.humans.includes(battle.powers[s]) && battleOrdersLegal(battle, s, o) ? o : null;
    });
    battle.log.push(orders);
    advance(battle, orders, undefined, seen);
    each?.(battle, seen!);
  }
  return battle;
}

/**
 * Fights a battle out. A battle the player fought is replayed from their orders, so only legal orders count and
 * only for human sides; rounds they did not play are automatic.
 */
function resolve(S: State, battle: BattleState, played: PlayedBattle[]) {
  const mine = played.find(b => sameBattle(b, battle));
  if (mine) battle = replayBattle(S, battle, mine);
  while (!battle.done) advance(battle, []);
  return result(battle);
}

function battle(S: State, p: Power, q: Power, x: number, y: number, played: PlayedBattle[]) {
  const bt = setupBattle(S, p, q, x, y);
  if (!bt) return;
  const start = bt.groups.map(side => side.flatMap(g => g.ships.map(s => s.ref)));
  const res = resolve(S, bt, played);
  S.stats.battles++;
  const sys = sysAt(S, x, y), outpostsBefore = S.outposts.length;
  for (const e of [p, q]) S.log.push({ e, k: 'battle', at: sys ? sys.id : -1, ...!sys && { cell: cell(S, x, y) } });
  [p, q].forEach((side, s) => {
    const left = new Map<number, BShip>();
    for (const ship of res.ships[s]) left.set(ship.ref, ship);
    for (const ship of res.gone[s]) left.set(ship.ref, ship);
    for (const f of S.fleets) if (f.owner === side && f.x === x && f.y === y) {
      f.ships = f.ships.filter(sh => left.has(sh.id));
      // ships that were never given a tactic are still cloaked
      f.cloak = f.cloak && f.ships.every(sh => left.get(sh.id)!.cloak);
      for (const sh of f.ships) { const r = left.get(sh.id)!; sh.hull = r.hull; sh.xp += r.dealt; }
    }
    S.outposts = S.outposts.filter(o => !(o.owner === side && o.x === x && o.y === y && !left.has(o.id)));
    if (sys && sys.owner === side && sys.batteries.length) {
      const dead = start[s].filter(ref => ref < 0 && !left.has(ref)).length;
      sys.batteries.splice(0, dead);
    }
    const goneRefs = new Set(res.gone[s].map(sh => sh.ref));
    for (const f of S.fleets) if (f.owner === side && f.x === x && f.y === y && f.ships.length && f.ships.every(sh => goneRefs.has(sh.id))) retreatStep(S, f, s === 0 ? q : p);
  });
  if (S.outposts.length !== outpostsBefore) S.supplyVer++;
  if (res.winner >= 0) {
    const win = res.winner === 0 ? p : q, lose = res.winner === 0 ? q : p;
    const major = Math.min(start[0].length, start[1].length) >= R.morale.majorBattleShips;
    event(S, win, major ? 'winMajor' : 'winBattle', major ? 0 : trait(S, win, 'battleWinMorale'));
    event(S, lose, major ? 'loseMajor' : 'loseBattle');
  }
  // a raider without a declared war is the attacker; in a war either side may be
  if (!hostile(S, p, q) && raiding(S, q, p, cell(S, x, y))) remember(S, p, q, 'AttackedUs'); else remember(S, q, p, 'AttackedUs');
  removeEmpty(S);
}

/**
 * The next battle the players are part of, or may watch, after those already played. `after` is the state once
 * movement is done (previewBattles); it is not changed. Battles are taken in the order the turn will fight them,
 * each on what the ones before it left, so what is shown is what will be resolved.
 */
export function nextBattle(after: State, played: PlayedBattle[]): { battle: BattleState; watch: boolean } | null {
  const S = structuredClone(after);
  for (const [c, p, q] of meetings(S)) {
    if (!fighting(S, p, q, c)) continue;
    const x = c % S.w, y = Math.floor(c / S.w), mine = S.humans.includes(p) || S.humans.includes(q);
    if (mine || humanSystem(S, c)) {
      const next = setupBattle(S, p, q, x, y);
      if (next && !played.some(b => sameBattle(b, next))) return { battle: next, watch: !mine };
    }
    battle(S, p, q, x, y, played);
  }
  return null;
}

export function battlePhase(S: State, played: PlayedBattle[] = []) {
  // fleets that retreat during this phase do not start new battles until next turn
  for (const [c, p, q] of meetings(S)) if (fighting(S, p, q, c)) battle(S, p, q, c % S.w, Math.floor(c / S.w), played);
}

export const groundDefense = (S: State, sys: System): number =>
  Math.floor(Math.floor(sys.pop / R.economy.popPerWorker) * (100 + (output(S, sys).bonus.PercentGroundDefense ?? 0) + empireBonus(S, sys.owner, 'PercentGroundCombat') + trait(S, sys.owner, 'groundTroopsPct')) / 100);
export const troopStrength = (S: State, p: Power, ships: { d: number }[]): number =>
  Math.floor(Math.floor(ships.reduce((a, s) => a + (ITEMS[s.d].role === 'Transport' ? ITEMS[s.d].work! : 0), 0) * (R.invasion.groundCombatPct[civOf(S, p).key] ?? R.invasion.groundCombatPct.default) / 100)
    * (100 + empireBonus(S, p, 'PercentGroundCombat') + trait(S, p, 'groundTroopsPct')) / 100);

/** Takes a subjugated system back for its own race, which does not join the liberator. */
/**
 * A system that changes hands keeps no one at work where there was no one before, and food is eaten before a
 * governor next gives orders. So its farms are staffed at once, or a small one starves below a worker for good.
 */
function staffFarms(sys: System) {
  trimWorkers(sys);
  const workers = workforce(sys), farming = Math.min(sys.fac[0], workers);
  if (sys.work[0] >= farming) return;
  sys.work[0] = farming;
  // the others make way, last facility first
  let over = sys.work.reduce((a, b) => a + b, 0) - workers;
  for (let c = sys.work.length - 1; c > 0 && over > 0; c--) { const t = Math.min(over, sys.work[c]); sys.work[c] -= t; over -= t; }
}

export function liberate(S: State, sys: System, p: Power) {
  const race = subjugatedAt(S, sys), holder = sys.owner, m = S.minors[race - NE];
  setOwner(S, sys, race);
  m.subjugated = false;
  m.member = -1;
  severTies(S, race - NE);
  sys.batteries = [];
  sys.pop = Math.max(10, Math.floor(sys.pop * (100 - R.invasion.popLossPct) / 100));
  sys.morale = moraleBase(S, race); sys.focus = 'defense';
  staffFarms(sys);
  for (const e of [holder, p]) {
    const r = relMake(S, e, race);
    if (r.s === SUBJUGATED || (e === p && r.s === WAR)) { r.s = NEUTRAL; r.until = 0; r.gift = 0; }
  }
  S.supplyVer++;
  S.log.push({ e: p, k: 'liberation', at: sys.id });
  event(S, holder, 'loseSystem');
  remember(S, holder, p, 'InvadedUs');
  const d = trait(S, p, 'liberateMorale');
  if (d) for (const s of S.systems) if (s.owner === p) shift(s, 'liberation', d);
}

export function conquer(S: State, sys: System, p: Power) {
  const old = sys.owner, wasHome = old >= 0 && sys.home === civIndex(S, old);
  setOwner(S, sys, p);
  sys.batteries = [];
  sys.pop = Math.max(10, Math.floor(sys.pop * (100 - R.invasion.popLossPct) / 100));
  sys.morale = R.morale.conquered; sys.focus = 'industry';
  staffFarms(sys);
  // facilities are kept at the tier they were built; output uses the new owner's line
  for (let c = 0; c < NC; c++) sys.tier[c] = Math.min(sys.tier[c], Math.max(0, civOf(S, p).tree.facilities[c].length - 1));
  S.log.push({ e: p, k: 'conquest', at: sys.id });
  event(S, p, 'conquer');
  if (isEmpire(p) && sys.home === civIndex(S, p)) S.empires[p].homeLost = false;
  if (old >= 0) {
    if (wasHome) loseCapital(S, old); else event(S, old, 'loseSystem');
    remember(S, old, p, 'InvadedUs');
  }
  // taking a race's world, from the race or from whoever had it, leaves the race held down by the taker
  const race = raceAt(S, sys), theirs = NE + race;
  if (race < 0 || p === theirs || !isEmpire(p)) return;
  const m = S.minors[race];
  m.subjugated = true;
  m.member = -1;
  severTies(S, race, p);
  // there is no diplomacy with a subjugated race, so its other ties end
  for (let e = 0; e < NE; e++) if (e !== p) {
    const r = rel(S, e, theirs);
    if (r && r.s !== WAR) { r.s = NEUTRAL; r.gift = 0; delete r.pay; }
  }
  relMake(S, p, theirs).s = SUBJUGATED;
  S.supplyVer++;
  if (!trait(S, p, 'freeSubjugation')) event(S, p, 'subjugate');
}

/** What an Attack System order faces as things stand. */
export type AttackOutlook = {
  batteries: number; shield: number; fire: number; troops: number; defence: number; transports: number;
  /** Defending warships in the sector stop the attack. */
  blocked: boolean;
  defencesDown: boolean;
  /** Whether troops would land this turn. */
  land: boolean;
  /** Whether freeing the system for its own race is a choice here. */
  canLiberate: boolean;
  /** Chance a landing takes the system, in percent. */
  odds: number;
  /** What a turn of bombardment would do. */
  bombard: { pop: number; facilities: number; battery: boolean };
};
export function attackOutlook(S: State, f: Fleet, sys: System, liberating = false): AttackOutlook {
  const inv = R.invasion, out = output(S, sys);
  // shield generators grow with the owner's energy research
  const energyTech = isEmpire(sys.owner) ? S.empires[sys.owner].level[FIELDS.indexOf('Energy')] : startLevels()[FIELDS.indexOf('Energy')];
  const shield = Math.floor(((out.bonus.PlanetaryShielding ?? 0) * inv.shieldPerBonus + (out.bonus.ShieldPerEnergyTech ?? 0) * energyTech) * (100 + (out.bonus.PercentPlanetaryShielding ?? 0)) / 100);
  let fire = 0;
  for (const s of f.ships) if (armedShip(s.d)) { const d = ITEMS[s.d]; fire += Math.floor(d.beam![0] * d.beam![1] * d.beam![2] / 100) + d.torp![0] * d.torp![1]; }
  const down = out.batteries === 0 && (shield === 0 || fire > shield);
  const race = subjugatedAt(S, sys), canLiberate = isEmpire(f.owner) && race >= 0 && race !== f.owner;
  const troops = troopStrength(S, f.owner, f.ships), defence = groundDefense(S, sys);
  // only land when the odds are not hopeless; until then the guns keep working
  const land = down && troops > 0 && troops * 2 >= defence;
  let won = 0, all = 0;
  for (const help of canLiberate && liberating ? [0, inv.liberationHelpPct] : [0]) {
    const weight = !(canLiberate && liberating) ? 1 : help ? inv.liberationHelpChancePct : 100 - inv.liberationHelpChancePct;
    const strength = Math.floor(troops * (100 + help) / 100);
    for (let a = inv.rollMin; a <= inv.rollMax; a++) for (let d = inv.rollMin; d <= inv.rollMax; d++) { all += weight; if (strength * a > defence * d) won += weight; }
  }
  const net = fire ? Math.max(0, fire - shield) : 0;
  return {
    batteries: out.batteries, shield, fire, troops, defence, transports: f.ships.filter(s => ITEMS[s.d].role === 'Transport').length,
    blocked: S.fleets.some(g => g.x === f.x && g.y === f.y && hostile(S, f.owner, g.owner) && g.ships.some(s => isWarship(s.d))),
    defencesDown: down, land, canLiberate, odds: troops > 0 ? Math.round(won * 100 / all) : 0,
    bombard: {
      pop: Math.floor(net / inv.bombardPopDivisor), facilities: Math.floor(net / inv.bombardFacilityDivisor),
      battery: !!sys.batteries.length && net >= ITEMS[sys.batteries[0]].hull! + ITEMS[sys.batteries[0]].shield!
    }
  };
}

/** What one Attack System order did in a turn, for the screens. It is not part of the state. */
export type AttackReport = {
  attacker: Power; defender: Power; sys: number; result: 'blocked' | 'held' | 'bombarded' | 'taken' | 'liberated' | 'repulsed';
  shield: number; fire: number; pop: [number, number]; facilities: number; batteries: number;
  troops: number; defence: number; transports: number; helped: boolean;
};

/** Attack System: armed ships break the batteries and shields and bombard; transports land once defences are down. */
export function invasionPhase(S: State, reports?: AttackReport[]) {
  const rand = stream(S.rand, 'combat'), inv = R.invasion;
  for (const f of S.fleets) {
    const o = f.order;
    if (!o || o.t !== 'attack' || !f.ships.length || f.x !== o.x || f.y !== o.y) continue;
    const sys = sysAt(S, f.x, f.y);
    if (!sys || !sys.pop || sys.owner === f.owner || (sys.owner >= 0 && !hostile(S, f.owner, sys.owner))) { f.order = null; continue; }
    const at = attackOutlook(S, f, sys, o.liberate);
    const facilities = () => sys.fac.reduce((a, b) => a + b, 0);
    const before = { pop: sys.pop, facilities: facilities(), batteries: sys.batteries.length, defender: sys.owner };
    const report = (result: AttackReport['result'], troops = 0, defence = 0, transports = 0, helped = false) => reports?.push({
      attacker: f.owner, defender: before.defender, sys: sys.id, result, shield: at.shield, fire: at.fire, pop: [before.pop, sys.pop],
      facilities: Math.max(0, before.facilities - facilities()), batteries: Math.max(0, before.batteries - sys.batteries.length), troops, defence, transports, helped
    });
    // defending ships block the attack
    if (at.blocked) { report('blocked'); continue; }
    const { shield, fire, troops } = at;
    const freeing = !!o.liberate && at.canLiberate;
    if (!at.land) {
      if (!fire) continue;
      const net = Math.max(0, fire - shield);
      sys.pop = Math.max(1, sys.pop - Math.floor(net / inv.bombardPopDivisor));
      for (let k = Math.floor(net / inv.bombardFacilityDivisor); k > 0; k--) { const c = rand(NC); if (sys.fac[c] > 0) sys.fac[c]--; }
      for (let c = 0; c < NC; c++) sys.work[c] = Math.min(sys.work[c], sys.fac[c]);
      // batteries are knocked out one at a time
      if (sys.batteries.length && net >= ITEMS[sys.batteries[0]].hull! + ITEMS[sys.batteries[0]].shield!) sys.batteries.shift();
      event(S, sys.owner, 'bombarded');
      if (sys.owner >= 0) remember(S, sys.owner, f.owner, 'BombardedUs');
      report(net ? 'bombarded' : 'held');
      continue;
    }
    const roll = () => inv.rollMin + rand(inv.rollMax - inv.rollMin + 1);
    // the people being freed may rise and help
    const help = freeing && rand(100) < inv.liberationHelpChancePct ? inv.liberationHelpPct : 0;
    const strength = Math.floor(troops * (100 + help) / 100), attack = strength * roll(), ground = at.defence, defence = ground * roll();
    f.ships = f.ships.filter(s => ITEMS[s.d].role !== 'Transport');
    f.order = null;
    if (attack > defence) { (freeing ? liberate : conquer)(S, sys, f.owner); report(freeing ? 'liberated' : 'taken', strength, ground, at.transports, !!help); }
    else { sys.pop = Math.max(1, sys.pop - Math.floor(troops / 2)); S.log.push({ e: f.owner, k: 'repulsed', at: sys.id }); report('repulsed', strength, ground, at.transports, !!help); }
  }
  removeEmpty(S);
}
