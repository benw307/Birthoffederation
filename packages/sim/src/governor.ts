// Colony automation. It only ever produces orders a player could give.
import { CIVS, ITEMS, NE, R, NC } from './data.ts';
import { available, canQueue, civOf, hasYard, pickYard, itemCost, output, unitOut, canBuildItem, isWarship, moraleLabel, maxPop, refineries, workforce, buyCost } from './state.ts';
import type { Out } from './state.ts';
import type { State, System, Order, QItem } from './types.ts';

const F = 0, I = 1, E = 2, Rs = 3, In = 4;

const added = (key: string) => ITEMS.findIndex(it => it.key === key);
export const REFINERY = added(R.homeRefinery), GUARD = added(R.countermeasures);
const UNHAPPY = ['Rebellious', 'Defiant', 'Disgruntled', 'Apathetic'];

export function workerPlan(S: State, s: System, out: Out): number[] {
  const eco = R.economy, W = workforce(s), work = Array(NC).fill(0);
  let left = W;
  const put = (c: number, n: number) => { const t = Math.max(0, Math.min(n, left, s.fac[c] - work[c])); work[c] += t; left -= t; };
  const need = Math.ceil(s.pop * eco.foodPer10Pop / 10);
  // too few to do anything but farm
  if (s.pop < eco.popPerWorker) { work[0] = W; return work; }
  const foodPer = Math.max(1, Math.floor(unitOut(S, s, F) * (100 + (out.bonus.PercentFood ?? 0)) / 100));
  // grow a small store, then only replace what is eaten
  put(F, Math.ceil((need + (s.food < need * 3 ? Math.ceil(need / 10) : 0) - (out.bonus.Food ?? 0)) / foodPer));
  put(E, Math.ceil(Math.max(0, out.demand - (out.bonus.Energy ?? 0)) / Math.max(1, unitOut(S, s, E))));
  const focus = s.focus ?? 'industry';
  const building = s.queue.length > 0;
  if (focus === 'research') { if (building) put(I, Math.ceil(left / 3)); put(Rs, left); put(I, left); }
  else if (focus === 'intel') { if (building) put(I, Math.ceil(left / 3)); put(In, left); put(Rs, left); put(I, left); }
  else { put(I, building ? Math.ceil(left * 2 / 3) : 0); put(Rs, left); put(I, left); }
  put(In, left); put(F, left); put(E, left);
  return work;
}

/** The next thing a governor would build, or null. */
export function pickBuild(S: State, s: System, out: Out): QItem | null {
  const eco = R.economy, W = workforce(s), focus = s.focus ?? 'industry';
  const ind = Math.max(out.industry, Math.min(W, s.fac[I]) * unitOut(S, s, I), 10);
  const can = (q: QItem) => canQueue(S, s, q);
  const fac = (c: number): QItem | null => can({ k: 'fac', c }) ? { k: 'fac', c } : null;
  const foodPer = Math.max(1, unitOut(S, s, F));
  const need = Math.ceil(s.pop * eco.foodPer10Pop / 10);
  if (s.fac[F] * foodPer < need + Math.ceil(need / 5)) { const q = fac(F); if (q) return q; }
  if (s.fac[I] < Math.min(2, W)) { const q = fac(I); if (q) return q; }
  if (out.energy < out.demand) { const q = fac(E); if (q) return q; }
  // a refinery wherever one can stand: each lets one more ship be built
  if (can({ k: 'item', i: REFINERY })) return { k: 'item', i: REFINERY };
  if (UNHAPPY.includes(moraleLabel(s.morale)) && can({ k: 'item', i: GUARD })) return { k: 'item', i: GUARD };
  // upgrades pay for themselves, cheapest first
  let best: QItem | null = null, cost = 1e9;
  for (const c of [F, I, focus === 'research' ? Rs : focus === 'intel' ? In : I]) {
    const q: QItem = { k: 'up', c };
    if (!can(q)) continue;
    const v = itemCost(S, s, q);
    if (v < cost && v <= ind * 30) { best = q; cost = v; }
  }
  if (best) return best;
  const staffed = s.fac[F] + s.fac[I] + s.fac[E] + s.fac[Rs] + s.fac[In];
  if (W > staffed) {
    const want = focus === 'research' ? (s.fac[I] * 2 < s.fac[Rs] ? I : Rs) : focus === 'intel' ? In : (s.fac[Rs] * 2 < s.fac[I] ? Rs : I);
    const q = fac(want); if (q) return q;
  }
  const c = civOf(S, s.owner), avail = available(S, s.owner);
  if (s.pop >= 150 && (focus === 'industry' || focus === 'defense')) {
    // a first shipyard, or a better one when it is not too long a job
    const i = pickYard(S, s);
    if (i !== undefined && (!hasYard(s) || ITEMS[i].cost <= ind * 30)) return { k: 'item', i };
  }
  if (focus === 'defense') for (const i of c.tree.batteries) if (avail.has(i) && canBuildItem(S, s, i)) return { k: 'item', i };
  const buildings = s.civ >= 0 && s.civ !== s.owner ? [...c.tree.buildings, ...nativeBuildings(s)] : c.tree.buildings;
  for (const i of buildings) {
    const it = ITEMS[i];
    // a complex that ties up a refinery only where there are several
    if (it.bonus!.some(b => b[0] === R.fuelResource && b[1] < 0) && refineries(S, s.owner) < R.ai.spareRefineries) continue;
    if (it.cost <= ind * 40 && it.bonus!.length && canBuildItem(S, s, i)) return { k: 'item', i };
  }
  if (W > s.fac[I]) return fac(I);
  return null;
}
const nativeBuildings = (s: System) => CIVS[s.civ].empire ? [] : CIVS[s.civ].tree.buildings;

/** A minor race keeps a few warships at home. */
function minorShip(S: State, s: System, out: Out): QItem | null {
  if (s.owner < NE || out.yard < 0) return null;
  let n = 0;
  for (const f of S.fleets) if (f.owner === s.owner) n += f.ships.length;
  if (n >= R.economy.minorShips) return null;
  const i = civOf(S, s.owner).tree.ships.find(d => isWarship(d) && canBuildItem(S, s, d));
  return i === undefined ? null : { k: 'item', i };
}

const FARM: QItem = { k: 'fac', c: F };
/** How much more the people will eat in that many turns, up to what the planets can hold. */
const outgrowth = (S: State, s: System, need: number, turns: number) =>
  Math.min(Math.ceil(need * Math.min(turns, 20) * 2 / 100), Math.max(0, Math.ceil(maxPop(S, s) * R.economy.foodPer10Pop / 10) - need));
const isFarm = (q: QItem) => q.k === 'fac' && q.c === F;
/** Food the system would grow with every farm it has staffed, and what its people eat. */
function farming(S: State, s: System, out: Out) {
  const full = Math.min(s.fac[F], workforce(s)) * unitOut(S, s, F);
  return { most: Math.floor((full + (out.bonus.Food ?? 0)) * (100 + (out.bonus.PercentFood ?? 0)) / 100), need: Math.ceil(s.pop * R.economy.foodPer10Pop / 10) };
}

/**
 * A governor keeps its people fed (rules section 3), even with something else under construction. A farm goes to the
 * front of the queue when the farms there are cannot feed everyone and little work would be thrown away by it: the
 * item in front was hardly started, or the shortage is bad and the item is not half built.
 */
function farmFirst(S: State, s: System, out: Out): Order | null {
  const head = s.queue[0];
  if (!head || isFarm(head) || !canQueue(S, s, FARM)) return null;
  const { most, need } = farming(S, s, out);
  // a farm takes turns to build, so it is started for the people there will be, not once they are going hungry
  if (most >= need + outgrowth(S, s, need, Math.ceil(itemCost(S, s, FARM) / Math.max(1, out.industry)))) return null;
  const cost = itemCost(S, s, head), bad = most * 10 < need * 9;
  if (s.prog >= cost || !(s.prog <= out.industry * 2 || (bad && s.prog * 2 < cost))) return null;
  const queue = [FARM, ...s.queue.filter(q => !isFarm(q))].slice(0, R.economy.queueMax);
  return { t: 'queue', sys: s.id, queue: queue.map(q => ({ ...q })) };
}

export function governorOrders(S: State, s: System): Order[] {
  if (!s.focus || s.owner < 0 || s.pop <= 0) return [];
  const orders: Order[] = [];
  let out = output(S, s);
  if (!s.queue.length) {
    let q = minorShip(S, s, out) ?? pickBuild(S, s, out);
    // nothing long is started that the people would outgrow their farms during
    if (q && !isFarm(q) && canQueue(S, s, FARM)) {
      const turns = Math.ceil(itemCost(S, s, q) / Math.max(1, out.industry)), { most, need } = farming(S, s, out);
      if (turns > 3 && most < need + outgrowth(S, s, need, turns)) q = FARM;
    }
    if (q) orders.push({ t: 'queue', sys: s.id, queue: [q] });
  } else {
    const o = farmFirst(S, s, out);
    if (o) orders.push(o);
  }
  const queued = s.queue.length || orders.length;
  const work = workerPlan(S, queued && !s.queue.length ? { ...s, queue: [{ k: 'fac', c: 0 }] } : s, out);
  if (work.some((n, i) => n !== s.work[i])) orders.push({ t: 'workers', sys: s.id, workers: work });
  return orders;
}

/**
 * The governed systems whose first build credits could finish this turn, cheapest first, so the money finishes as
 * many as it can. One that industry finishes this turn anyway is left alone.
 */
export function toBuy(S: State, e: number): System[] {
  return S.systems.filter(s => {
    if (s.owner !== e || !s.focus || !s.queue.length) return false;
    const q = s.queue[0], out = output(S, s);
    const made = q.k === 'item' && ITEMS[q.i].kind === 'ship' ? (out.yard < 0 ? 0 : Math.min(out.industry, ITEMS[out.yard].slotOut!)) : out.industry;
    return itemCost(S, s, q) - s.prog > made;
  }).sort((a, b) => buyCost(S, a) - buyCost(S, b) || a.id - b.id);
}
