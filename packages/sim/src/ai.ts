// Computer players (rules section 13). Uses only what its empire has charted or can see, and only
// produces orders that legal() accepts. Cost is bounded by an evaluation budget, never by time.
import { ITEMS, NE, R } from './data.ts';
import { mix, rng } from './rng.ts';
import { available, basePop, cell, cheb, civOf, cloakOf, fleetPower, fleetRange, hasRole, hasYard, refineries, slotShips, freeSupport, upkeep as paid, isWarship, rel, status, barred, supply, shipPower, canRaidShip, canTerraform, stationDesign, trainingGround, trainCap, canBuildItem, pickYard, output, itemCost, buyCost, canQueue, subjugatedAt, trait, WAR, NEUTRAL, NONAGGRESSION, FRIENDSHIP, AFFILIATION, ALLIANCE, MEMBERSHIP, maxPop } from './state.ts';
import { sight, visibleFleet } from './movement.ts';
import { pickBuild, REFINERY } from './governor.ts';
import { regard, strength, judge, aims, patron, bribePrice, isMortal, knownShare } from './diplomacy.ts';
import { legal } from './orders.ts';
import type { State, System, Fleet, Order, Power, Terms, Specialty } from './types.ts';

const A = R.ai;
// colony ships and transports set the reach that matters for settling and building
const REACH: number = R.ships.ranges[R.ships.range.Transport];
export type AiStats = { evaluations: number };

export function aiOrders(S: State, e: number, stats: AiStats = { evaluations: 0 }): Order[] {
  const E = S.empires[e];
  if (!E.alive) return [];
  const orders: Order[] = [];
  let budget = A.budget;
  const spend = () => { stats.evaluations++; return --budget >= 0; };
  const push = (o: Order) => { if (legal(S, e, o)) { orders.push(o); return true; } return false; };
  const rand = rng(mix(S.rand.ai, S.turn, e));
  const civ = civOf(S, e), sup = supply(S, e, REACH), view = sight(S, e);

  const mine = S.systems.filter(s => s.owner === e);
  let myFleets = S.fleets.filter(f => f.owner === e);
  const enemy = (p: Power) => p >= 0 && p !== e && status(S, e, p) === WAR;
  const atWar = S.empires.some(o => o.alive && enemy(o.id)) || S.minors.some((_, i) => enemy(NE + i));
  const foes = S.fleets.filter(f => enemy(f.owner) && visibleFleet(S, f, view));

  // a rival's strength as far as this empire knows it: remembered populations and ships in sight
  const seenStrength = (p: Power) => S.fleets.reduce((a, f) => a + (f.owner === p && visibleFleet(S, f, view) ? fleetPower(S, f) : 0), 0)
    + S.systems.reduce((a, s) => a + (E.known[s.id] === p ? Math.floor(E.knownPop[s.id] / 10) : 0), 0);

  // known free land inside a colony ship's supply
  const free: System[] = [];
  for (const s of S.systems) if (E.known[s.id] === -1 && !E.knownPop[s.id] && sup[cell(S, s.x, s.y)] && basePop(civ, s) > 0) free.push(s);

  // ---- posture, every postureEvery turns
  let { posture, fronts } = E.memo;
  const others = S.empires.filter(o => o.alive && o.id !== e && rel(S, e, o.id));
  const power = strength(S, e);
  if (S.turn % A.postureEvery === 1) {
    const rivals = others.map(o => seenStrength(o.id));
    // within reach of Domination, or with a mortal enemy it can beat, it goes for the win
    if ((S.setup.victory === 'Domination' && knownShare(S, e, e) >= A.winPushPct) || (rivals.length && power > 2 * Math.max(...rivals) && S.turn > 100)) posture = 'closeOut';
    else if (atWar || (S.turn > R.diplomacy.firstWarTurn && others.some(o => isMortal(S, e, o.id) && power * 100 > seenStrength(o.id) * A.mortalWarRatioPct)) || (rivals.length && S.turn > R.diplomacy.firstWarTurn && power * 100 > Math.min(...rivals) * R.diplomacy.warRatioPct)) posture = 'contest';
    else if (free.length > 2 || mine.length < 6) posture = 'expand';
    else posture = 'buildUp';
  }

  // ---- influence map: fronts are clusters of foreign systems near our own
  if (S.turn % A.influenceEvery === 1 || !fronts.length) {
    const reach = REACH + 4, scored: [number, number][] = [];
    for (const s of S.systems) {
      const o = E.known[s.id];
      if (o < 0 || o === e) continue;
      if (!spend()) break;
      let near = 99;
      for (const m of mine) near = Math.min(near, cheb(s.x, s.y, m.x, m.y));
      if (near > reach && !enemy(o)) continue;
      scored.push([(enemy(o) ? 1000 : 0) + E.knownPop[s.id] - near * 20, s.id]);
    }
    scored.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    fronts = [];
    for (const [, id] of scored) {
      if (fronts.length >= A.maxFronts) break;
      if (fronts.every(f => cheb(S.systems[f].x, S.systems[f].y, S.systems[id].x, S.systems[id].y) > 4)) fronts.push(id);
    }
  }
  push({ t: 'memo', posture, fronts });

  // ---- research sliders
  if (S.turn % A.postureEvery === 1) {
    // BioTech, Energy, Computers, Propulsion, Construction, Weapons
    const sliders = posture === 'expand' ? [14, 10, 10, 20, 16, 10] : posture === 'buildUp' ? [14, 14, 14, 10, 18, 10] : [8, 14, 12, 12, 14, 22];
    push({ t: 'sliders', sliders });
  }

  // ---- intelligence: hold most points back, and work against one rival
  if (S.turn % A.postureEvery === 1 && others.length) {
    const war = others.filter(o => enemy(o.id));
    // never against a treaty partner
    const marks = war.length ? war : others.filter(o => status(S, e, o.id) < NONAGGRESSION);
    const mark = [...marks].sort((a, b) => seenStrength(b.id) - seenStrength(a.id) || a.id - b.id)[0];
    const spare = 100 - A.intelSecurity, sabotage = war.length ? Math.floor(spare * A.sabotagePct / 100) : 0;
    push({ t: 'intel', security: A.intelSecurity, ops: !mark ? [] : [{ to: mark.id, mode: 'espionage' as const, weight: spare - sabotage }, ...(sabotage ? [{ to: mark.id, mode: 'sabotage' as const, weight: sabotage }] : [])] });
    if (mark) {
      const sum = (l: number[]) => l.reduce((a, b) => a + b, 0), seen = E.seen[mark.id].science;
      const kind: Specialty = war.length ? 'Military' : seen !== undefined && seen > sum(E.level) ? 'Science' : posture === 'buildUp' ? 'Economy' : 'General';
      push({ t: 'specialty', to: mark.id, kind });
    }
  }
  // a damaging act is blamed on the strongest third party
  if (E.frame) {
    const blame = others.filter(o => o.id !== E.frame!.victim && status(S, e, o.id) !== ALLIANCE).sort((a, b) => seenStrength(b.id) - seenStrength(a.id) || a.id - b.id);
    if (blame.length) push({ t: 'frame', blame: blame[0].id });
  }

  // ---- colonies: a governor focus per system
  const byPop = [...mine].sort((a, b) => b.pop - a.pop || a.id - b.id);
  byPop.forEach((s, i) => {
    const front = fronts.some(f => cheb(S.systems[f].x, S.systems[f].y, s.x, s.y) <= 4);
    // a few of the smaller systems gather intelligence
    const focus = front && atWar ? 'defense' : hasYard(s) || i < 3 ? 'industry' : i % A.intelEvery === A.intelEvery - 1 ? 'intel' : i % 3 ? 'industry' : 'research';
    if (s.focus !== focus) push({ t: 'governor', sys: s.id, focus });
  });

  // ---- what to build in shipyards
  const avail = available(S, e);
  const designs = civ.tree.ships.filter(i => avail.has(i));
  const bestOf = (role: string) => designs.filter(i => ITEMS[i].role === role).sort((a, b) => ITEMS[b].cost - ITEMS[a].cost)[0];
  const count = (role: string) => {
    let n = 0;
    for (const f of myFleets) for (const s of f.ships) if (ITEMS[s.d].role === role) n++;
    for (const s of mine) for (const q of s.queue) if (q.k === 'item' && ITEMS[q.i].role === role) n++;
    return n;
  };
  let upkeep = paid(S, e);
  const free20 = freeSupport(mine.reduce((a, s) => a + s.pop, 0));
  // ---- ships the realm can no longer pay for: an empire that has lost ground must shrink its fleet, or
  // empty coffers drag morale down until its systems revolt
  const takings = E.income + E.trade;
  if (E.credits < A.reserve && upkeep > takings) {
    let ships0 = 0;
    for (const f of myFleets) for (const s of f.ships) ships0 += ITEMS[s.d].maint!;
    const stationCost = upkeep - Math.max(0, ships0 - free20);
    const gone = new Set<number>();
    // never a colony ship: it may be the empire's way back
    const ships = myFleets.flatMap(f => f.ships.map(s => ({ f, s }))).filter(x => ITEMS[x.s.d].maint! > 0 && ITEMS[x.s.d].role !== 'Colony')
      .sort((a, b) => ITEMS[b.s.d].maint! - ITEMS[a.s.d].maint! || a.s.id - b.s.id);
    for (const x of ships) {
      if (upkeep * 100 <= takings * A.upkeepPct || !spend()) break;
      if (push({ t: 'scrap', fleet: x.f.id, ship: x.s.id })) { ships0 -= ITEMS[x.s.d].maint!; upkeep = Math.max(0, ships0 - free20) + stationCost; gone.add(x.s.id); }
    }
    // the rest of this turn's orders must not rely on ships that are about to go
    if (gone.size) myFleets = myFleets.map(f => ({ ...f, ships: f.ships.filter(s => !gone.has(s.id)) })).filter(f => f.ships.length);
  }
  const room = () => upkeep * 100 < E.income * A.upkeepPct || (E.credits > 5000 && upkeep < E.income);
  const have = { Colony: count('Colony'), Scout: count('Scout'), Transport: count('Transport') };
  const wantColony = Math.min(free.length, A.colonyShips + Math.floor(mine.length / 6));
  // a transport to build with: an outpost when free land runs short, a starbase now and then
  const stations = S.outposts.filter(o => o.owner === e);
  const starbases = stations.filter(o => ITEMS[o.d].type === 'Starbase').length + myFleets.filter(f => f.order?.t === 'buildStarbase').length;
  const wantStarbase = stationDesign(S, e, 'Starbase') !== undefined && starbases < Math.floor(mine.length / A.systemsPerStarbase) && room();
  const wantOutpost = free.length < A.outpostWhenFree && mine.length >= 1;
  const wantBuilder = wantOutpost || wantStarbase ? 1 : 0;
  const yards = byPop.filter(s => hasYard(s));
  // one shipyard for every few colonies
  if (yards.length < 1 + Math.floor(mine.length / A.systemsPerYard)) {
    for (const s of byPop) {
      if (hasYard(s) || (s.queue.length && s.prog > 0) || !spend()) continue;
      const i = pickYard(S, s);
      if (i !== undefined && push({ t: 'queue', sys: s.id, queue: [{ k: 'item', i }] })) break;
    }
  }
  // no more ships on the slips than there are refineries to supply them
  const fuel = refineries(S, e);
  let slips = 0;
  for (const s of yards) slips += slotShips(S, s, output(S, s)).length;
  for (const s of yards) {
    const head = s.queue[0];
    // a dark shipyard needs a power plant before anything else
    if (output(S, s).yard < 0) {
      if (spend() && !(head?.k === 'fac' && head.c === 2)) push({ t: 'queue', sys: s.id, queue: [{ k: 'fac', c: 2 }] });
      continue;
    }
    if (head && head.k === 'item' && ITEMS[head.i].kind === 'ship') continue;
    if (!spend()) break;
    // finish a facility already under way before switching
    if (head && s.prog > 0) continue;
    if (canQueue(S, s, { k: 'item', i: REFINERY }) && push({ t: 'queue', sys: s.id, queue: [{ k: 'item', i: REFINERY }] })) continue;
    // a better shipyard when this one can have it soon
    const better = pickYard(S, s);
    if (better !== undefined && ITEMS[better].cost <= Math.max(1, output(S, s).industry) * A.developTurns) {
      push({ t: 'queue', sys: s.id, queue: [{ k: 'item', i: better }] });
      continue;
    }
    // develop the yard's own system while that is quick, or it never gets past its first facilities
    const out = output(S, s), dev = pickBuild(S, s, out);
    if (dev && dev.k !== 'item' && itemCost(S, s, dev) <= Math.max(1, out.industry) * (have.Colony < wantColony ? A.developTurnsExpanding : A.developTurns)) {
      push({ t: 'queue', sys: s.id, queue: [dev] });
      continue;
    }
    if (slips >= fuel) {
      // every refinery is busy: develop instead, or make trade goods
      if (dev && (dev.k !== 'item' || ITEMS[dev.i].kind !== 'ship')) push({ t: 'queue', sys: s.id, queue: [dev] });
      continue;
    }
    let d: number | undefined;
    if (have.Colony < wantColony && (d = bestOf('Colony')) !== undefined) have.Colony++;
    else if (have.Scout < A.scouts && (d = bestOf('Scout')) !== undefined) have.Scout++;
    else if (have.Transport < wantBuilder && (d = bestOf('Transport')) !== undefined) have.Transport++;
    else if (room()) {
      if (atWar && have.Transport < wantBuilder + A.transports + (mine.length >> 4) && (d = bestOf('Transport')) !== undefined) have.Transport++;
      else {
        const war = designs.filter(i => isWarship(i));
        // the strongest design this yard can finish in reasonable time
        const ind = Math.max(1, output(S, s).industry);
        const quick = war.filter(i => ITEMS[i].cost <= ind * 25);
        d = (quick.length ? quick.sort((a, b) => shipPower(b) - shipPower(a) || a - b) : war.sort((a, b) => ITEMS[a].cost - ITEMS[b].cost || a - b))[0];
      }
    }
    if (d !== undefined && canBuildItem(S, s, d)) {
      // fill a larger yard's slots with warships; the other roles are built one at a time
      const slots = ITEMS[output(S, s).yard].slots!;
      const n = isWarship(d) ? Math.max(1, Math.min(slots, R.economy.queueMax, fuel - slips)) : 1;
      if (push({ t: 'queue', sys: s.id, queue: Array.from({ length: n }, () => ({ k: 'item' as const, i: d })) })) { upkeep += ITEMS[d].maint! * n; slips += n; }
    }
  }
  // buy what is urgent when rich
  let purse = E.credits - A.reserve, spent = 0;
  // colony ships first
  const urgent = (s: System) => s.queue[0]?.k === 'item' && ITEMS[(s.queue[0] as { i: number }).i].role === 'Colony' ? 0 : 1;
  // credits are saved for ships; a system builds its own facilities soon enough
  const ship = (s: System) => s.queue[0]?.k === 'item' && ITEMS[(s.queue[0] as { i: number }).i].kind === 'ship';
  const refinery = (s: System) => s.queue[0]?.k === 'item' && s.queue[0].i === REFINERY;
  // each ship bought takes a refinery, and legal() does not yet see this turn's other purchases
  let pumps = refineries(S, e) - mine.filter(s => ship(s) && s.prog >= itemCost(S, s, s.queue[0])).length;
  for (const s of [...byPop].sort((a, b) => urgent(a) - urgent(b))) {
    if (orders.some(o => o.t === 'queue' && o.sys === s.id)) continue;
    if (purse <= 0 || !(refinery(s) || (ship(s) && pumps > 0)) || !canQueue(S, s, s.queue[0]) || !spend()) continue;
    const price = buyCost(S, s);
    if (price > 0 && price <= purse && push({ t: 'buy', sys: s.id })) { purse -= price; spent += price; if (ship(s)) pumps--; }
  }

  // ---- fleets
  const busy = new Set<number>();
  const supOf = (f: Fleet) => supply(S, e, fleetRange(f));
  const building = (f: Fleet) => f.order?.t === 'buildOutpost' || f.order?.t === 'buildStarbase';
  // gather warships (and transports) that share a sector and a range
  const spot = new Map<number, Fleet>(), size = new Map<number, number>(), noCloak = new Set<number>();
  const canCloak = (f: Fleet) => f.ships.every(s => cloakOf(S, e, s.d) > 0);
  for (const f of myFleets) {
    if (building(f) || f.order?.t === 'train' || !f.ships.every(s => ITEMS[s.d].group! < 3 || ITEMS[s.d].role === 'Transport')) continue;
    const c = cell(S, f.x, f.y) * 16 + fleetRange(f), lead = spot.get(c);
    const joined = lead ? size.get(lead.id) ?? lead.ships.length : 0;
    if (lead && joined + f.ships.length <= R.fleet.cap && push({ t: 'merge', fleet: f.id, into: lead.id })) { busy.add(f.id); size.set(lead.id, joined + f.ships.length); if (!canCloak(f)) noCloak.add(lead.id); continue; }
    spot.set(c, f);
  }
  const claimed = new Set<number>();
  for (const f of myFleets) if (f.order && (f.order.t === 'colonize' || f.order.t === 'resettle' || building(f))) claimed.add(cell(S, f.order.x, f.order.y));
  const go = (f: Fleet, order: string, x: number, y: number, arg?: number, liberate = false) => {
    busy.add(f.id);
    if (f.order && f.order.t === order && f.order.x === x && f.order.y === y && f.order.arg === arg && !!f.order.liberate === liberate) return true;
    return push({ t: 'fleet', fleet: f.id, order, x, y, ...(arg === undefined ? {} : { arg }), ...(liberate ? { liberate } : {}) });
  };
  const nearestOwn = (f: Fleet) => mine.reduce<System | null>((b, s) => !b || cheb(f.x, f.y, s.x, s.y) < cheb(f.x, f.y, b.x, b.y) ? s : b, null);
  const closed = barred(S, e);
  /** Sends a fleet to the nearest uncharted sector its range allows. */
  const explore = (f: Fleet) => {
    const reach = supOf(f), o = f.order;
    if (o?.t === 'move') { const c = cell(S, o.x, o.y); if (!E.charted[c] && reach[c]) { busy.add(f.id); return; } }
    let best = -1, bd = 1e9;
    for (let c = 0; c < reach.length; c++) {
      if (!reach[c] || E.charted[c] || closed[c]) continue;
      const x = c % S.w, y = (c - x) / S.w;
      const d = cheb(f.x, f.y, x, y) * 16 + ((c * 7919 + f.id * 131) % 16);
      if (d < bd) { bd = d; best = c; }
    }
    if (best >= 0) go(f, 'move', best % S.w, Math.floor(best / S.w));
  };
  /** The best planet of its own that a colony ship could make worth living on. */
  const terraformSite = (f: Fleet) => {
    const reach = supOf(f);
    let best: { s: System; k: number } | null = null, score = -1e9;
    for (const s of mine) for (let k = 0; k < s.planets.length; k++) {
      if (!reach[cell(S, s.x, s.y)] || !canTerraform(S, e, s, k) || !spend()) continue;
      const v = (s.planets[k].size === 'Large' ? 60 : s.planets[k].size === 'Medium' ? 30 : 0) - cheb(f.x, f.y, s.x, s.y) * 10;
      if (v > score) { score = v; best = { s, k }; }
    }
    return best;
  };
  /** A starbase at a great system, outpost first; otherwise an outpost that brings the most charted worlds into range. */
  const buildStation = (f: Fleet) => {
    const reach = supOf(f);
    if (wantStarbase) for (const s of byPop.slice(0, A.maxTargets)) {
      const here = stations.find(o => o.x === s.x && o.y === s.y);
      if (claimed.has(cell(S, s.x, s.y)) || (here && ITEMS[here.d].type === 'Starbase') || !spend()) continue;
      if (go(f, here ? 'buildStarbase' : 'buildOutpost', s.x, s.y)) { claimed.add(cell(S, s.x, s.y)); return true; }
    }
    if (!wantOutpost) return false;
    const r = REACH;
    let best = -1, score = 0;
    for (let k = 0; k < A.maxTargets * 3; k++) {
      if (!mine.length || !spend()) break;
      const from = mine[rand(mine.length)];
      const x = Math.max(0, Math.min(S.w - 1, from.x + rand(2 * r + 1) - r)), y = Math.max(0, Math.min(S.h - 1, from.y + rand(2 * r + 1) - r));
      if (!reach[cell(S, x, y)] || claimed.has(cell(S, x, y))) continue;
      let v = 0;
      for (let j = Math.max(0, y - r); j <= Math.min(S.h - 1, y + r); j++) for (let i = Math.max(0, x - r); i <= Math.min(S.w - 1, x + r); i++) {
        const c = cell(S, i, j), id = S.cells[c];
        if (!sup[c]) v += !E.charted[c] ? 1 : id >= 0 && E.known[id] === -1 ? 12 : 0;
      }
      if (v > score) { score = v; best = cell(S, x, y); }
    }
    if (best < 0 || !go(f, 'buildOutpost', best % S.w, Math.floor(best / S.w))) return false;
    claimed.add(best);
    return true;
  };

  const transports = myFleets.filter(f => hasRole(f, 'Transport') && !f.ships.some(s => isWarship(s.d)));
  let builder = transports.some(building);
  for (const f of myFleets) {
    if (busy.has(f.id)) continue;
    if (hasRole(f, 'Colony')) {
      if (f.order?.t === 'colonize') { const s = S.cells[cell(S, f.order.x, f.order.y)]; if (s >= 0 && E.known[s] === -1) continue; }
      if (f.order?.t === 'terraform' || f.order?.t === 'resettle') continue;
      let best: System | null = null, score = -1e9, n = 0;
      for (const s of free) {
        if (claimed.has(cell(S, s.x, s.y))) continue;
        if (n++ >= A.maxTargets * 4 || !spend()) break;
        const v = basePop(civ, s) + (s.bonuses.includes(R.fuelResource) ? A.fuelValue : 0) - cheb(f.x, f.y, s.x, s.y) * 25;
        if (v > score) { score = v; best = s; }
      }
      // if what we remember is out of date the order is refused: go and look, then choose again
      if (best && (go(f, 'colonize', best.x, best.y) || go(f, 'move', best.x, best.y))) claimed.add(cell(S, best.x, best.y));
      else {
        const thin = mine.filter(s => s.pop > 0 && s.pop < A.resettleBelow && s.pop * 2 < maxPop(S, s) && !claimed.has(cell(S, s.x, s.y))).sort((a, b) => a.pop - b.pop)[0];
        if (thin && go(f, 'resettle', thin.x, thin.y)) { claimed.add(cell(S, thin.x, thin.y)); continue; }
        const site = terraformSite(f);
        if (!site || !go(f, 'terraform', site.s.x, site.s.y, site.k)) explore(f);
      }
    } else if (transports.includes(f)) {
      if (building(f)) busy.add(f.id);
      // in war a lone transport is kept for landing troops
      else if (!builder && (!atWar || transports.length > 1) && buildStation(f)) builder = true;
    } else if (hasRole(f, 'Scout') && !f.ships.some(s => isWarship(s.d))) {
      explore(f);
    }
  }

  // warships and transports: score targets, assign greedily
  type Target = { x: number; y: number; need: number; value: number; sys: System | null };
  const targets: Target[] = [];
  const defence = (x: number, y: number) => {
    let v = 0;
    for (const f of foes) if (f.x === x && f.y === y) v += fleetPower(S, f);
    return v;
  };
  for (const s of S.systems) {
    const o = E.known[s.id];
    if (o >= 0 && enemy(o)) targets.push({ x: s.x, y: s.y, sys: s, value: E.knownPop[s.id] + 100 + (isMortal(S, e, o) ? A.mortalValue : 0), need: defence(s.x, s.y) + (view.seen[cell(S, s.x, s.y)] ? s.batteries.reduce((a, b) => a + shipPower(b), 0) : 0) });
    else if (o === -1 && E.knownPop[s.id] > 0) targets.push({ x: s.x, y: s.y, sys: s, value: E.knownPop[s.id], need: 0 });
  }
  for (const f of foes) targets.push({ x: f.x, y: f.y, sys: null, value: 150, need: fleetPower(S, f) });
  const warFleets = myFleets.filter(f => !busy.has(f.id) && f.ships.some(s => isWarship(s.d))).sort((a, b) => fleetPower(S, b) - fleetPower(S, a) || a.id - b.id);
  /** Attacks a system, freeing its race instead of taking over its yoke where that pays. */
  const attack = (f: Fleet, t: Target) => {
    const race = subjugatedAt(S, t.sys!);
    // an empire rewarded for it frees subjugated worlds, unless it needs them to win
    const free = race >= 0 && race !== e && !!trait(S, e, 'liberateMorale') && posture !== 'closeOut';
    return go(f, 'attack', t.x, t.y, undefined, free);
  };
  const taken = new Set<number>();
  const assigned: { f: Fleet; t: Target }[] = [];
  // with fleets to spare, the weakest raids the richest enemy world it can handle
  let raider: Fleet | undefined;
  if (atWar && warFleets.length >= A.raidWithFleets) {
    const f = warFleets[warFleets.length - 1], mp = fleetPower(S, f), reach = supOf(f);
    let best: Target | null = null, score = 0, n = 0;
    if (f.ships.some(s => canRaidShip(s.d))) for (const t of targets) {
      if (!t.sys || !enemy(E.known[t.sys.id]) || !reach[cell(S, t.x, t.y)] || mp * 100 < t.need * A.attackRatioPct) continue;
      if (n++ >= A.maxTargets || !spend()) break;
      const v = t.value * 10 / (4 + cheb(f.x, f.y, t.x, t.y));
      if (v > score) { score = v; best = t; }
    }
    if (best && go(f, 'raid', best.x, best.y)) { raider = f; taken.add(cell(S, best.x, best.y)); }
  }
  // one fleet at a time trains its crews while there is peace
  const school = !atWar ? mine.find(trainingGround) : undefined;
  const green = (f: Fleet) => f.ships.some(s => s.xp < trainCap(S, e));
  let training = false;
  for (const f of warFleets) {
    if (f === raider) continue;
    const mp = fleetPower(S, f), reach = supOf(f);
    let best: Target | null = null, score = 0, n = 0;
    for (const t of targets) {
      if (!reach[cell(S, t.x, t.y)] || taken.has(cell(S, t.x, t.y))) continue;
      if (n >= A.maxTargets || !spend()) break;
      n++;
      if (mp * 100 < t.need * A.attackRatioPct) continue;
      const v = t.value * 10 / (4 + cheb(f.x, f.y, t.x, t.y));
      if (v > score) { score = v; best = t; }
    }
    if (best) {
      taken.add(cell(S, best.x, best.y));
      if ((best.sys && attack(f, best)) || go(f, 'move', best.x, best.y)) assigned.push({ f, t: best });
    } else if (!training && school && green(f) && go(f, 'train', school.x, school.y)) {
      training = true;
    } else {
      // gather at a front, or hold at home; at war, wait there to meet what comes
      const front = fronts.length && posture !== 'expand' ? S.systems[fronts[f.id % fronts.length]] : null;
      const rally = front ? mine.reduce<System | null>((b, s) => !b || cheb(front.x, front.y, s.x, s.y) < cheb(front.x, front.y, b.x, b.y) ? s : b, null) : mine.find(hasYard) ?? nearestOwn(f);
      if (rally && (rally.x !== f.x || rally.y !== f.y)) go(f, 'move', rally.x, rally.y);
      else if (rally && atWar) go(f, 'intercept', f.x, f.y);
    }
    if (canCloak(f) && !noCloak.has(f.id) && !f.cloak) push({ t: 'cloak', fleet: f.id, on: true });
  }
  for (const f of myFleets) {
    if (busy.has(f.id) || !hasRole(f, 'Transport')) continue;
    const reach = supOf(f);
    let best: Target | null = null, score = -1e9, n = 0;
    for (const t of targets) {
      if (!t.sys || !reach[cell(S, t.x, t.y)]) continue;
      if (n++ >= A.maxTargets || !spend()) break;
      const v = t.value - cheb(f.x, f.y, t.x, t.y) * 30 + (assigned.some(a => a.t === t) ? 200 : 0) - t.need;
      if (v > score) { score = v; best = t; }
    }
    if (best && (best.need === 0 || assigned.some(a => a.t === best)) && attack(f, best)) continue;
    const home = mine.find(hasYard) ?? nearestOwn(f);
    if (home && (home.x !== f.x || home.y !== f.y)) go(f, 'move', home.x, home.y);
  }

  // ---- diplomacy: answer, then at most maxProposals a turn
  const D = R.diplomacy, th = D.thresholds;
  // what this turn's earlier orders have already spent
  let purseLeft = E.credits - spent;
  for (const q of S.proposals) if (q.to === e) push({ t: 'reply', id: q.id, accept: judge(S, q).ok });
  let left = D.maxProposals;
  const propose = (to: Power, kind: string, terms: Terms = {}) => {
    if (left <= 0 || !spend()) return;
    // only ask when the answer has a chance, and not every turn
    if ((S.turn + to * 3 + e) % 5 !== 0) return;
    const cost = terms.credits && !terms.perTurn && kind !== 'request' ? terms.credits : kind === 'request' && to >= NE ? terms.credits! : 0;
    if (cost > purseLeft) return;
    if (push({ t: 'propose', to, kind, ...terms })) { left--; purseLeft -= cost; }
  };
  const aim = aims(S, e);
  let gifted = false, declared = false;
  // the empire it is aiming at comes first
  for (const o of [...others].sort((a, b) => Number(b.id === aim.enemy) - Number(a.id === aim.enemy))) {
    // a new war draws allies in, so nothing more is said to empires this turn
    if (declared) break;
    const s = status(S, e, o.id), r = regard(S, e, o.id), theirs = seenStrength(o.id), deal = rel(S, e, o.id)!;
    // a broken empire is finished off: no peace is offered it, and war is declared on it even with another in hand,
    // else it can be left alone for good
    const broken = S.turn > 100 && knownShare(S, e, o.id) <= 2 && power > theirs * 4;
    if (s === WAR) { if (!broken && (power * 100 < theirs * D.peaceRatioPct || r > 450)) propose(o.id, 'ceaseFire'); continue; }
    // one war at a time, and a treaty or cease-fire is honoured while it runs
    // a mortal enemy or a rival close to winning is fought at lower odds, whatever it thinks of us
    const fated = isMortal(S, e, o.id) || (S.setup.victory === 'Domination' && knownShare(S, e, o.id) >= A.threatPct);
    if (S.turn > D.firstWarTurn && left > 0 && s < AFFILIATION && deal.until < S.turn && (broken
      || (posture !== 'expand' || fated) && !others.some(x => status(S, e, x.id) === WAR)
      && power * 100 > theirs * (fated ? A.mortalWarRatioPct : D.warRatioPct) && (r < 520 || posture === 'closeOut' || fated)) && rand(10) === 0) {
      if (push({ t: 'war', to: o.id })) { declared = true; continue; }
    }
    // a partner is asked to join against the enemy
    const foe = others.find(x => x.id !== o.id && status(S, e, x.id) === WAR);
    if (foe && !deal.pact && s >= FRIENDSHIP && s < ALLIANCE) propose(o.id, 'warPact', { third: foe.id, ...(purseLeft > D.giftCredits * 3 ? { credits: D.giftCredits } : {}) });
    // no treaties are sought with a mortal enemy
    if (isMortal(S, e, o.id)) continue;
    if (s < NONAGGRESSION && r >= th.nonAggression) propose(o.id, 'nonAggression');
    else if (s < FRIENDSHIP && r >= th.friendship) propose(o.id, 'friendship');
    // its own sympathy stands in for theirs, which it cannot know, so it tries a little early
    else if (s < AFFILIATION && r >= th.affiliation - D.courtMargin) propose(o.id, 'affiliation');
    else if (s === AFFILIATION && r >= th.alliance - D.courtMargin) propose(o.id, 'alliance');
    else if (s === NEUTRAL && r < D.startRegard && power * 100 > theirs * D.requestRatioPct && rand(20) === 0) propose(o.id, 'request', { credits: D.requestCredits });
    // a rich realm smooths things over with a stronger neighbour, and courts its friends
    if (!gifted && o.id !== aim.enemy && ((power < theirs && r < 600) || (s >= FRIENDSHIP && s < ALLIANCE)) && purseLeft > D.giftCredits * 6 && rand(15) === 0 && push({ t: 'gift', to: o.id, amount: D.giftCredits })) { gifted = true; purseLeft -= D.giftCredits; }
  }
  gifted = false;
  for (let i = 0; i < S.minors.length; i++) {
    const p = NE + i, m = S.minors[i];
    if (m.member >= 0 || m.subjugated || !rel(S, e, p)) continue;
    const s = status(S, e, p);
    if (s === WAR) { propose(p, 'ceaseFire'); continue; }
    const bound = patron(S, p);
    if (bound >= 0 && bound !== e) {
      // pay a race to leave an empire it wants weakened
      if (bound === aim.enemy || enemy(bound)) {
        const price = bribePrice(S, e, bound);
        if (purseLeft > price + A.reserve) propose(p, 'request', { third: bound, credits: price });
      }
      continue;
    }
    const r = regard(S, p, e);
    if (s === AFFILIATION && r >= th.membership) propose(p, 'membership');
    else if (s < AFFILIATION && r >= th.affiliation) propose(p, 'affiliation');
    else if (s < FRIENDSHIP && r >= th.friendship) propose(p, 'friendship');
    if (!gifted && purseLeft > D.giftCredits * 4 && s < MEMBERSHIP && r < 950 && i % 7 === (S.turn >> 3) % 7 && push({ t: 'gift', to: p, amount: D.giftCredits })) { gifted = true; purseLeft -= D.giftCredits; }
  }
  return orders;
}
