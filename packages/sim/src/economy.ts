import { loseCapital } from './morale.ts';
// Population and food, production and maintenance, trade, research.
import { CIVS, G, ITEMS, R, TAB, FIELDS } from './data.ts';
import { civOf, growthRate, isEmpire, isqrt, itemCost, maxPop, moraleMult, output, trait, canQueue, bestTier, raidTarget, canRaidShip, shipPower, trimWorkers, fleetSlot, localBonus, empireBonus, available, canBuildItem, slotShips, upkeep, tradePartner, routeValid, routeSlots, aiPct, blocked, workforce, raceAt, severTies, civIndex } from './state.ts';
import { rng, mix } from './rng.ts';
import { remember, warm } from './diplomacy.ts';
import type { Out } from './state.ts';
import type { State, System, Power, QItem } from './types.ts';

export function foodPhase(S: State) {
  const eco = R.economy;
  for (const s of S.systems) {
    if (s.owner < 0 || s.pop <= 0) continue;
    // the last farmer is at work before the food is counted
    if (s.pop < eco.popPerWorker) trimWorkers(s);
    const out = output(S, s), need = Math.ceil(s.pop * eco.foodPer10Pop / 10);
    const have = s.food + out.food - need;
    if (have < 0) {
      s.food = 0;
      s.pop -= Math.max(1, Math.floor(isqrt(s.pop * -have) * eco.starveFactorPct / 100));
    } else {
      s.food = Math.min(have, need * eco.foodStoreTurns);
      const max = maxPop(S, s), rate = growthRate(s.civ >= 0 ? CIVS[s.civ] : civOf(S, s.owner), s) + (out.bonus.GrowthRate ?? 0);
      // growth waits for the farms: nobody is born into a famine (rules section 3)
      const fed = Math.floor(out.food * 10 / eco.foodPer10Pop), most = Math.min(max, Math.max(s.pop, fed));
      if (s.pop < most) s.pop = Math.min(most, s.pop + Math.ceil(s.pop * rate * (100 + (out.bonus.PercentPopulationHealth ?? 0)) * (100 + aiPct(S, s.owner)) / 1000000));
    }
    if (s.pop <= 0) { S.log.push({ e: s.owner, k: 'starved', at: s.id });
      if (s.home === civIndex(S, s.owner)) loseCapital(S, s.owner);
      const race = raceAt(S, s);
      if (race >= 0) { S.minors[race].member = -1; S.minors[race].subjugated = false; severTies(S, race); }
      s.pop = 0; s.owner = -1; s.queue = []; s.built = []; s.batteries = []; s.focus = null; S.supplyVer++; continue; }
    trimWorkers(s);
  }
}

/** Finishes the queue item at `at`: the head, or a ship in one of the shipyard's further slots. */
function complete(S: State, s: System, at = 0) {
  const q = s.queue.splice(at, 1)[0];
  if (q.k === 'fac') {
    if (!s.fac[q.c]) s.tier[q.c] = bestTier(S, s.owner, q.c);
    s.fac[q.c]++;
    // someone with nothing to do takes up a new farm where food is short
    if (q.c === 0 && s.work.reduce((a, b) => a + b, 0) < workforce(s) && output(S, s).food <= Math.ceil(s.pop * R.economy.foodPer10Pop / 10)) s.work[0]++;
  }
  // upgrades climb one tier at a time: each tier needs the one before it
  else if (q.k === 'up') s.tier[q.c] = Math.min(bestTier(S, s.owner, q.c), s.tier[q.c] + 1);
  else {
    const it = ITEMS[q.i];
    if (it.kind === 'ship') {
      // at the fleet limit a new ship joins a fleet in the system
      const slot = fleetSlot(S, s.owner, s.x, s.y)!;
      const trained = Math.floor(TAB.ranks[R.bonuses.experienceRank] * localBonus(S, s, 'PercentShipExperience') / 100);
      const ship = { id: S.nextId++, d: q.i, hull: it.hull!, xp: trained };
      if (slot === 'new') S.fleets.push({ id: S.nextId++, owner: s.owner, x: s.x, y: s.y, ships: [ship], order: null, cloak: false });
      else { slot.ships.push(ship); slot.cloak = false; }
    }
    else if (it.kind === 'battery') {
      const old = s.batteries.findIndex(b => (it.obs ?? []).includes(b));
      if (s.batteries.length >= R.economy.maxBatteries && old >= 0) s.batteries[old] = q.i; else s.batteries.push(q.i);
    } else if (it.kind === 'yard') { s.built = s.built.filter(b => ITEMS[b].kind !== 'yard'); s.built.push(q.i); S.supplyVer++; }
    else {
      s.built = s.built.filter(b => !(it.obs ?? []).includes(b));
      s.built.push(q.i);
    }
  }
  if (at) return;
  // the next item takes over the progress it made while waiting in a slot
  const next = s.queue[0];
  s.prog = next?.k === 'item' ? next.p ?? 0 : 0;
  if (next?.k === 'item') delete next.p;
}

/** What a system's work brought in this turn: all its credits, and the part that was trade goods. */
export type Gains = Map<number, { total: number; goods: number }>;

/**
 * Ships at the head of the queue use the shipyard: one per active slot, each taking at most the slot's output.
 * Industry that no slot can take is lost.
 */
function shipyard(S: State, s: System, out: Out, at: number[]) {
  const yard = ITEMS[out.yard], cap = Math.floor(yard.slotOut! * (100 + (out.bonus.PercentShipBuilding ?? 0)) / 100);
  const ready: number[] = [];
  let industry = out.industry;
  for (const k of at) {
    if (industry <= 0) break;
    const q = s.queue[k] as QItem & { k: 'item' };
    const give = Math.min(industry, cap), cost = itemCost(S, s, q);
    industry -= give;
    const done = (k ? q.p ?? 0 : s.prog) + give;
    if (k) q.p = Math.min(done, cost); else s.prog = done;
    if (done >= cost) ready.push(k);
  }
  // last first, so the earlier positions stay good
  for (const k of ready.reverse()) {
    // a finished ship waits in the yard while there is no fleet to take it
    if (!fleetSlot(S, s.owner, s.x, s.y)) { if (!k) s.prog = itemCost(S, s, s.queue[0]); continue; }
    complete(S, s, k);
  }
}

/**
 * Hands out each power's refineries: one for each ship with a dilithium cost under construction. Bought ships
 * come first, then those already started. Returns the queue places each shipyard may work on.
 */
function fuel(S: State, outs: Map<number, Out>): Map<number, number[]> {
  const wants: { s: System; k: number; rank: number }[] = [], may = new Map<number, number[]>(), left = new Map<Power, number>();
  for (const s of S.systems) {
    const out = outs.get(s.id);
    if (!out) continue;
    left.set(s.owner, (left.get(s.owner) ?? 0) + (out.bonus[R.fuelResource] ?? 0));
    const head = s.queue[0];
    if (out.yard < 0 || head?.k !== 'item' || ITEMS[head.i].kind !== 'ship') continue;
    may.set(s.id, []);
    for (const k of slotShips(S, s, out)) {
      const q = s.queue[k] as QItem & { k: 'item' }, done = k ? q.p ?? 0 : s.prog;
      if (!ITEMS[q.i].dil) may.get(s.id)!.push(k);
      else wants.push({ s, k, rank: done >= itemCost(S, s, q) ? 2 : done > 0 ? 1 : 0 });
    }
  }
  wants.sort((a, b) => b.rank - a.rank || a.s.id - b.s.id || a.k - b.k);
  for (const w of wants) {
    const n = left.get(w.s.owner) ?? 0;
    if (n <= 0) continue;
    left.set(w.s.owner, n - 1);
    may.get(w.s.id)!.push(w.k);
  }
  for (const at of may.values()) at.sort((a, b) => a - b);
  return may;
}

export function productionPhase(S: State, outs: Map<number, Out>, gains: Gains = new Map()) {
  for (const E of S.empires) E.income = 0;
  const totalCredits = S.empires.map(E => empireBonus(S, E.id, 'PercentTotalCredits'));
  for (const s of S.systems) {
    if (s.owner < 0) continue;
    outs.set(s.id, output(S, s));
    if (s.queue.length && !canQueue(S, s, s.queue[0])) { s.queue.shift(); s.prog = 0; }
  }
  const may = fuel(S, outs);
  for (const s of S.systems) {
    const p = s.owner;
    if (p < 0) continue;
    const out = outs.get(s.id)!;
    // with nothing queued the system makes trade goods
    let goods = 0;
    if (!s.queue.length) goods = Math.floor(out.industry / R.economy.tradeGoodsIndustry);
    else {
      const q = s.queue[0];
      if (q.k === 'item' && ITEMS[q.i].kind === 'ship') { if (out.yard >= 0) shipyard(S, s, out, may.get(s.id) ?? []); }
      else {
        s.prog += out.industry;
        if (s.prog >= itemCost(S, s, q)) complete(S, s);
      }
    }
    if (isEmpire(p)) {
      const tax = Math.floor(Math.floor(s.pop * R.economy.taxPct / 100) * moraleMult(s.morale) / 100);
      const earned = goods + Math.floor((tax + (out.bonus.Credits ?? 0)) * (100 + (out.bonus.PercentCredits ?? 0) + totalCredits[p] + trait(S, p, 'creditsPct') + out.held) / 100);
      const total = Math.floor(earned * (100 + aiPct(S, p)) / 100);
      S.empires[p].income += total;
      gains.set(s.id, { total, goods });
    }
  }
  for (const E of S.empires) {
    E.credits += E.income - upkeep(S, E.id);
    E.broke = E.credits < 0;
    if (E.broke) E.credits = 0;
  }
}

/** Each raider at work rolls against the credits at stake. Returns the systems raided this turn and by whom. */
function raids(S: State, gains: Gains): Map<number, Power> {
  const out = new Map<number, Power>(), C = R.raid;
  for (const f of S.fleets) {
    const sys = raidTarget(S, f);
    if (!sys || out.has(sys.id) || !isEmpire(f.owner)) continue;
    let force = 0;
    for (const s of f.ships) if (canRaidShip(s.d)) force += shipPower(s.d, 100 + trait(S, f.owner, 'shipAttackPct'));
    force = Math.floor(force * (100 + empireBonus(S, f.owner, 'PercentRaiding')) / 100);
    if (!force) continue;
    const stake = Math.floor(sys.pop * C.stakePct / 100);
    const chance = Math.max(C.minPct, Math.min(C.maxPct, Math.floor(force * 100 / (force + stake))));
    if (rng(mix(S.seed, S.turn, 0x7a1d, f.id))(100) >= chance) continue;
    out.set(sys.id, f.owner);
    const victim = isEmpire(sys.owner) ? S.empires[sys.owner] : null, loot = victim ? Math.min(sys.pop, victim.credits) : 0;
    if (victim) victim.credits -= loot;
    // the system's trade goods of this turn go with it
    const g = gains.get(sys.id), goods = victim && g ? Math.min(g.goods, victim.credits) : 0;
    if (goods) { victim!.credits -= goods; g!.total -= goods; }
    S.empires[f.owner].credits += loot + goods;
    remember(S, sys.owner, f.owner, 'AttackedUs');
    S.log.push({ e: f.owner, k: 'raid', at: sys.id }, { e: sys.owner, k: 'raided', at: sys.id });
  }
  return out;
}

/**
 * Which routes an empire runs: first the ones its owner chose, then every free slot takes the most populous free
 * partner. Changes nothing. `byPop` is every owned system, most populous first.
 */
export function tradeRoutes(S: State, e: number, byPop: System[] = routeOrder(S), outs?: Map<number, Out>): [System, System][] {
  const routes: [System, System][] = [];
  if (!S.empires[e].alive || blocked(S, e, 'trade')) return routes;
  const partners = byPop.filter(s => tradePartner(S, e, s.owner));
  const sources = byPop.filter(s => s.owner === e);
  const taken = new Set<number>(), used = new Map<number, number>();
  const slots = new Map(sources.map(s => [s.id, routeSlots(S, s, outs ? outs.get(s.id)?.bonus ?? {} : output(S, s).bonus)]));
  const run = (s: System, d: System) => { taken.add(d.id); used.set(s.id, (used.get(s.id) ?? 0) + 1); routes.push([s, d]); };
  const room = (s: System) => slots.get(s.id)! - (used.get(s.id) ?? 0);
  for (const s of sources) for (const id of s.routes ?? []) if (room(s) > 0 && !taken.has(id) && routeValid(S, s, S.systems[id])) run(s, S.systems[id]);
  if (!partners.length) return routes;
  for (const s of sources) for (const d of partners) {
    if (room(s) <= 0) break;
    if (!taken.has(d.id) && routeValid(S, s, d)) run(s, d);
  }
  return routes;
}
export const routeOrder = (S: State): System[] => S.systems.filter(s => s.owner >= 0).sort((a, b) => b.pop - a.pop || a.id - b.id);

/** Income goes to the exporter, or to a raider at either end, and the receiver grows warmer to the exporter. */
export function tradePhase(S: State, outs: Map<number, Out>, gains: Gains = new Map()) {
  const t = R.trade;
  const byPop = routeOrder(S);
  for (const E of S.empires) E.trade = 0;
  const raided = raids(S, gains);
  for (const E of S.empires) {
    if (!E.alive || blocked(S, E.id, 'trade')) continue;
    const e = E.id;
    // a chosen route that can no longer run is dropped
    for (const s of byPop) if (s.owner === e && s.routes) {
      s.routes = s.routes.filter(id => routeValid(S, s, S.systems[id]));
      if (!s.routes.length) delete s.routes;
    }
    const warmed = new Set<Power>();
    for (const [s, d] of tradeRoutes(S, e, byPop, outs)) {
      const out = outs.get(s.id);
      const base = Math.floor(Math.floor((s.pop * t.sourcePermille + d.pop * t.targetPermille) / 1000) * (100 + (out?.bonus.PercentTradeIncome ?? 0)) / 100);
      const income = Math.floor(base * (100 + aiPct(S, e)) / 100);
      if (!warmed.has(d.owner)) { warmed.add(d.owner); warm(S, d.owner, e); }
      // a raider at either end takes the whole of the route's credits
      const raider = raided.get(s.id) ?? raided.get(d.id);
      if (raider !== undefined) { S.empires[raider].trade += income; continue; }
      E.trade += income;
      const g = gains.get(s.id);
      if (g) g.total += income;
    }
  }
  for (const E of S.empires) E.credits += E.trade;
}

/** Ships, in service or on the slips, move up to the best design their line now offers. */
export function upgradePhase(S: State) {
  for (const E of S.empires) {
    if (!E.alive) continue;
    const avail = available(S, E.id), found = new Map<number, number>();
    // the furthest design along the upgrade line that can be built now
    const best = (d: number): number => {
      let v = found.get(d);
      if (v !== undefined) return v;
      v = d;
      for (const u of ITEMS[d].ups ?? []) { const w = best(u); if (avail.has(w)) { v = w; break; } }
      found.set(d, v);
      return v;
    };
    for (const f of S.fleets) {
      if (f.owner !== E.id) continue;
      for (const ship of f.ships) {
        const d = best(ship.d);
        if (d === ship.d) continue;
        const price = Math.floor(Math.max(0, ITEMS[d].cost - ITEMS[ship.d].cost) * R.upgrade.costPct / 100);
        if (price > E.credits) continue;
        E.credits -= price;
        ship.hull = Math.max(1, ITEMS[d].hull! - (ITEMS[ship.d].hull! - ship.hull));
        ship.d = d;
      }
    }
    // queued ships keep their progress and simply cost more
    for (const s of S.systems) if (s.owner === E.id) for (const q of s.queue) {
      if (q.k !== 'item' || ITEMS[q.i].kind !== 'ship') continue;
      const d = best(q.i);
      if (d !== q.i && canBuildItem(S, s, d)) q.i = d;
    }
  }
}

const FIELD_BONUS = FIELDS.map(f => `Percent${f === 'Computers' ? 'Computer' : f === 'Weapons' ? 'Weapons' : f}Research`);
export function researchPhase(S: State, outs: Map<number, Out>) {
  for (const E of S.empires) {
    if (!E.alive) continue;
    let pts = 0, wide = 0;
    const field: number[] = Array(FIELDS.length).fill(0);
    for (const s of S.systems) {
      if (s.owner !== E.id) continue;
      const out = outs.get(s.id) ?? output(S, s);
      pts += out.research;
      wide += out.bonus.PercentResearchEmpireWide ?? 0;
      for (let f = 0; f < FIELDS.length; f++) field[f] += out.bonus[FIELD_BONUS[f]] ?? 0;
    }
    pts = Math.floor(pts * (100 + trait(S, E.id, 'researchPct') + wide) / 100);
    const total = E.sliders.reduce((a, b) => a + b, 0) || 1;
    for (let f = 0; f < FIELDS.length; f++) {
      E.res[f] += Math.floor(Math.floor(pts * E.sliders[f] / total) * (100 + field[f]) / 100);
      const cost: number[] = G.research[f].cost;
      while (E.level[f] + 1 < cost.length && E.res[f] >= cost[E.level[f] + 1]) {
        E.res[f] -= cost[++E.level[f]];
        S.log.push({ e: E.id, k: 'research', at: f });
      }
      if (E.level[f] + 1 >= cost.length) E.res[f] = 0;
    }
  }
}
