// Population and food, production and maintenance, trade, research.
import { CIVS, G, ITEMS, NE, R, NC, FIELDS } from './data.ts';
import { civOf, fleetPower, growthRate, isEmpire, isqrt, itemCost, maxPop, moraleMult, output, status, trait, canQueue, bestTier, supply, cell, sysAt, hostile, rel, trimWorkers, fleetSlot, supplyRange, FRIENDSHIP, AFFILIATION, WAR } from './state.ts';
import type { Out } from './state.ts';
import type { State, System, Power } from './types.ts';

export function foodPhase(S: State) {
  const eco = R.economy;
  for (const s of S.systems) {
    if (s.owner < 0 || s.pop <= 0) continue;
    const out = output(S, s), need = Math.ceil(s.pop * eco.foodPer10Pop / 10);
    const have = s.food + out.food - need;
    if (have < 0) {
      s.food = 0;
      s.pop -= Math.max(1, Math.floor(isqrt(s.pop * -have) * eco.starveFactorPct / 100));
    } else {
      s.food = Math.min(have, need * eco.foodStoreTurns);
      const max = maxPop(S, s), rate = growthRate(s.civ >= 0 ? CIVS[s.civ] : civOf(S, s.owner), s) + (out.bonus.GrowthRate ?? 0);
      if (s.pop < max) s.pop = Math.min(max, s.pop + Math.ceil(s.pop * rate / 100));
    }
    if (s.pop <= 0) { s.pop = 0; s.owner = -1; s.queue = []; s.built = []; s.batteries = []; s.focus = null; S.supplyVer++; continue; }
    trimWorkers(s);
  }
}

function complete(S: State, s: System) {
  const q = s.queue.shift()!;
  if (q.k === 'fac') { if (!s.fac[q.c]) s.tier[q.c] = bestTier(S, s.owner, q.c); s.fac[q.c]++; }
  else if (q.k === 'up') s.tier[q.c] = bestTier(S, s.owner, q.c);
  else {
    const it = ITEMS[q.i];
    if (it.kind === 'ship') {
      // at the fleet limit a new ship joins a fleet in the system
      const slot = fleetSlot(S, s.owner, s.x, s.y)!;
      const ship = { id: S.nextId++, d: q.i, hull: it.hull!, xp: 0 };
      if (slot === 'new') S.fleets.push({ id: S.nextId++, owner: s.owner, x: s.x, y: s.y, ships: [ship], order: null, cloak: false });
      else { slot.ships.push(ship); slot.cloak = false; }
    }
    else if (it.kind === 'battery') {
      const old = s.batteries.findIndex(b => (it.obs ?? []).includes(b));
      if (s.batteries.length >= R.economy.maxBatteries && old >= 0) s.batteries[old] = q.i; else s.batteries.push(q.i);
    } else if (it.kind === 'yard') { s.built = s.built.filter(b => ITEMS[b].kind !== 'yard'); s.built.push(q.i); }
    else {
      s.built = s.built.filter(b => !(it.obs ?? []).includes(b));
      s.built.push(q.i);
    }
  }
  s.prog = 0;
}

export function productionPhase(S: State, outs: Map<number, Out>) {
  for (const E of S.empires) E.income = 0;
  for (const s of S.systems) {
    const p = s.owner;
    if (p < 0) continue;
    const out = output(S, s);
    outs.set(s.id, out);
    if (s.queue.length) {
      const q = s.queue[0];
      if (!canQueue(S, s, q)) { s.queue.shift(); s.prog = 0; }
      else if (!(q.k === 'item' && ITEMS[q.i].kind === 'ship' && out.yard < 0)) {
        const cost = itemCost(S, s, q);
        s.prog += out.industry;
        // a finished ship waits in the yard while there is no fleet to take it
        if (s.prog >= cost) {
          if (q.k === 'item' && ITEMS[q.i].kind === 'ship' && !fleetSlot(S, s.owner, s.x, s.y)) s.prog = cost;
          else complete(S, s);
        }
      }
    }
    if (isEmpire(p)) {
      const tax = Math.floor(Math.floor(s.pop * R.economy.taxPct / 100) * moraleMult(s.morale) / 100);
      S.empires[p].income += Math.floor((tax + (out.bonus.Credits ?? 0)) * (100 + (out.bonus.PercentCredits ?? 0) + trait(S, p, 'creditsPct')) / 100);
    }
  }
  const upkeep: number[] = Array(NE).fill(0);
  for (const f of S.fleets) if (isEmpire(f.owner)) for (const x of f.ships) upkeep[f.owner] += ITEMS[x.d].maint!;
  for (const o of S.outposts) if (isEmpire(o.owner)) upkeep[o.owner] += ITEMS[o.d].maint!;
  for (const E of S.empires) {
    E.credits += E.income - upkeep[E.id];
    E.broke = E.credits < 0;
    if (E.broke) E.credits = 0;
  }
}

export function tradePhase(S: State, outs: Map<number, Out>) {
  const t = R.trade;
  const byPop = S.systems.filter(s => s.owner >= 0).sort((a, b) => b.pop - a.pop || a.id - b.id);
  const raided = new Map<number, Power[]>();
  for (const f of S.fleets) if (f.order?.t === 'raid') { const c = cell(S, f.x, f.y); raided.set(c, [...raided.get(c) ?? [], f.owner]); }
  for (const E of S.empires) {
    E.trade = 0;
    if (!E.alive) continue;
    const e = E.id, civ = civOf(S, e), sup = supply(S, e);
    const partners = byPop.filter(s => {
      const o = s.owner;
      if (o === e) return false;
      const r = rel(S, e, o);
      if (!r || r.s === WAR || !(r.trade || (!isEmpire(o) && (r.s === FRIENDSHIP || r.s === AFFILIATION)))) return false;
      return sup[cell(S, s.x, s.y)] === 1;
    });
    if (!partners.length) continue;
    const taken = new Set<number>();
    const blocked = (s: System) => (raided.get(cell(S, s.x, s.y)) ?? []).some(p => hostile(S, p, e));
    for (const s of byPop) {
      if (s.owner !== e) continue;
      const out = outs.get(s.id);
      let routes = Math.floor(s.pop / civ.tradePopReq) + (out?.bonus.TradeRoutes ?? 0) + trait(S, e, 'tradeRoutes');
      if (s.pop < civ.tradePopReq) routes = out?.bonus.TradeRoutes ?? 0;
      for (const d of partners) {
        if (routes <= 0) break;
        if (taken.has(d.id) || !supply(S, d.owner)[cell(S, s.x, s.y)]) continue;
        taken.add(d.id); routes--;
        if (!blocked(s) && !blocked(d)) E.trade += Math.floor((s.pop * t.sourcePermille + d.pop * t.targetPermille) / 1000);
      }
    }
    E.credits += E.trade;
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
    for (const f of S.fleets) {
      if (f.owner !== E.id || f.order?.t !== 'survey' || f.x !== f.order.x || f.y !== f.order.y) continue;
      const star = sysAt(S, f.x, f.y);
      if (!star) continue;
      const mult = star.star === 'BlackHole' ? R.research.blackHoleMult : star.star === 'Wormhole' ? R.research.wormholeMult : 1;
      for (const x of f.ships) if (ITEMS[x.d].role === 'Science') pts += Math.floor(ITEMS[x.d].scan! * ITEMS[x.d].sci! * R.research.sciencePctScale / 100) * mult;
    }
    const pacts = S.empires.filter(o => o.id !== E.id && rel(S, E.id, o.id)?.research).length;
    pts = Math.floor(pts * (100 + trait(S, E.id, 'researchPct') + wide + pacts * R.research.pactPct) / 100);
    const total = E.sliders.reduce((a, b) => a + b, 0) || 1;
    for (let f = 0; f < FIELDS.length; f++) {
      E.res[f] += Math.floor(Math.floor(pts * E.sliders[f] / total) * (100 + field[f]) / 100);
      const cost: number[] = G.research[f].cost;
      while (E.level[f] + 1 < cost.length && E.res[f] >= cost[E.level[f] + 1]) {
        const before = supplyRange(S, E.id);
        E.res[f] -= cost[++E.level[f]];
        if (supplyRange(S, E.id) !== before) S.supplyVer++;
        S.log.push({ e: E.id, k: 'research', at: f });
      }
      if (E.level[f] + 1 >= cost.length) E.res[f] = 0;
    }
  }
}
