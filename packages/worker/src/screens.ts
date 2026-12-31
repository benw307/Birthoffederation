// What each full screen shows: the Solar System, the empire overview, Technology with its two databases and
// the task forces. Reads the state, never changes it, and hands over only what the player may know.
import research from '../../data/botf2/research.json' with { type: 'json' };
import { CIVS, ITEMS, R, G, FIELDS, NC } from '../../sim/src/data.ts';
import { legal } from '../../sim/src/orders.ts';
import { sight, stepsTo } from '../../sim/src/movement.ts';
import { rankOf } from '../../sim/src/battle.ts';
import {
  aiPct, bestTier, buyCost, canQueue, canRaidShip, canTerraform, cell, civIndex, civOf, cloakOf, fleetRange, fleetSpeed, fleetCount, growthRate, hasRole,
  itemCost, maxPop, moraleLabel, output, planetMax, rating, stationDesign, sysAt, trait, unitOut, armedShip, wormholeAt, status, WAR, workforce, available, shipDesigns, shipRoom, refineries, scrapValue, terraformRate } from '../../sim/src/state.ts';
import type { State, System, Fleet, QItem, Order } from '../../sim/src/types.ts';
import { className, forceName, isHeld, picture, placeName } from './view.ts';
import type { Holds, Numbers } from './view.ts';
import type { BuildOption, CheatShips, FieldDb, ObjectDb, OrderChoice, Overview, PlanetView, QueueKey, SystemDetail, TaskForce, TechView, Vis } from './protocol.ts';

export const FACILITY_LABELS = ['Food', 'Industry', 'Energy', 'Research', 'Intel'];
export const FOCUSES = ['industry', 'research', 'credits', 'intel', 'defense'];
const words = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
const art = (i: number) => ITEMS[i].kind === 'ship' || ITEMS[i].kind === 'station' ? picture(i) : undefined;

function bonusText(i: number): string {
  return (ITEMS[i].bonus ?? []).map(([t, v]) => {
    const pct = t.startsWith('Percent');
    const what = words(t.replace(/^Percent/, '')).replace(' empire wide', ' in every system');
    return `${v > 0 ? '+' : ''}${v}${pct ? '%' : ''} ${what}`;
  }).join(', ');
}
/** One line on what an item does. */
export function detail(i: number): string {
  const d = ITEMS[i];
  if (d.kind === 'facility') return `${d.out} a worker`;
  if (d.kind === 'ship') return `${d.type} · hull ${d.hull}, shields ${d.shield}, speed ${d.speed}, range ${R.ships.range[d.type!]}`;
  if (d.kind === 'battery' || d.kind === 'station') return `hull ${d.hull}, shields ${d.shield}`;
  if (d.kind === 'yard') return `builds ships · ${d.slots} slot${d.slots === 1 ? '' : 's'} of ${d.slotOut} industry`;
  return bonusText(i) || 'no effect on this game';
}

const tierItem = (S: State, s: System, c: number, tier: number) => { const chain = civOf(S, s.owner).tree.facilities[c]; return chain[Math.min(tier, chain.length - 1)]; };
export function queueItem(S: State, s: System, q: QItem): number {
  if (q.k === 'item') return q.i;
  return tierItem(S, s, q.c, q.k === 'up' ? s.tier[q.c] + 1 : s.fac[q.c] ? s.tier[q.c] : bestTier(S, s.owner, q.c));
}
const queueLabel = (S: State, s: System, q: QItem) => {
  const i = queueItem(S, s, q);
  return q.k === 'item' ? (ITEMS[i].kind === 'ship' ? `${className(s.owner, i)} (${ITEMS[i].type})` : ITEMS[i].name) : q.k === 'up' ? `Upgrade to ${ITEMS[i].name}` : ITEMS[i].name;
};
const keyOf = (q: QItem): QueueKey => q.k === 'item' ? { k: 'item', i: q.i } : { k: q.k, c: q.c };

/** Turns to finish from `done`, or null when nothing is being put into it. Ships take no more than one slot builds. */
export function turnsFor(S: State, s: System, q: QItem, done: number, out: ReturnType<typeof output>): number | null {
  let per = out.industry;
  // with no refinery at all, a ship that needs dilithium waits
  if (q.k === 'item' && ITEMS[q.i].kind === 'ship' && ITEMS[q.i].dil && !refineries(S, s.owner)) return null;
  if (q.k === 'item' && ITEMS[q.i].kind === 'ship') per = out.yard < 0 ? 0 : Math.min(per, Math.floor(ITEMS[out.yard].slotOut! * (100 + (out.bonus.PercentShipBuilding ?? 0)) / 100));
  return per > 0 ? Math.max(1, Math.ceil((itemCost(S, s, q) - done) / per)) : null;
}

function options(S: State, s: System, out: ReturnType<typeof output>): BuildOption[] {
  const list: BuildOption[] = [], queued = new Set(s.queue.flatMap(q => q.k === 'item' && ITEMS[q.i].kind !== 'ship' && ITEMS[q.i].kind !== 'battery' ? [q.i] : []));
  const add = (q: QItem, group: string) => {
    if (!canQueue(S, s, q)) return;
    const i = queueItem(S, s, q);
    list.push({ key: keyOf(q), name: queueLabel(S, s, q), group, cost: itemCost(S, s, q), turns: turnsFor(S, s, q, 0, out), detail: detail(i), art: art(i) });
  };
  const tree = civOf(S, s.owner).tree;
  const native = s.civ >= 0 && s.civ !== s.owner ? CIVS[s.civ].tree.buildings : [];
  for (let c = 0; c < NC; c++) add({ k: 'fac', c }, 'Structures');
  for (let c = 0; c < NC; c++) add({ k: 'up', c }, 'Upgrades');
  for (const i of tree.ships) add({ k: 'item', i }, 'Ships');
  for (const i of new Set([...tree.buildings, ...native])) if (!queued.has(i)) add({ k: 'item', i }, 'Buildings');
  for (const i of tree.yards) if (!queued.has(i)) add({ k: 'item', i }, 'Shipyards');
  for (const i of tree.batteries) add({ k: 'item', i }, 'Defences');
  // the two items the game adds to every tree
  for (const i of [R.homeRefinery, R.countermeasures].map(k => ITEMS.findIndex(it => it.key === k))) if (!queued.has(i) && !list.some(o => o.key.k === 'item' && o.key.i === i)) add({ k: 'item', i }, 'Buildings');
  return list;
}

const rank = (xp: number) => ['Green', 'Regular', 'Veteran', 'Elite', 'Legendary'][rankOf(xp)];

/** The Solar System screen for the star in a sector, or null if there is none the player knows. */
export function systemDetail(S: State, player: number, at: number): SystemDetail | null {
  const i = S.cells[at];
  if (i < 0) return null;
  const s = S.systems[i], E = S.empires[player], seen = sight(S, player).seen[at];
  const vis: Vis = seen ? 2 : E.charted[at] ? 1 : 0;
  const known = seen ? s.owner : E.known[i];
  if (known === -2 && !seen) return { cell: at, name: 'Unexplored star', star: '', capital: false, owner: null, mine: false, vis: 0, planets: [], bonuses: [] };
  const mine = s.owner === player, civ = civOf(S, player);
  // a native race keeps its own preferences under any ruler
  const rate = mine && s.civ >= 0 ? CIVS[s.civ] : civ;
  const planets: PlanetView[] = s.planets.map((p, k) => ({
    type: words(p.type), size: p.size.toLowerCase(), moons: p.moons, rating: planetMax(rate, p) || rating(rate, p.type) !== 'Uninhabitable' ? rating(rate, p.type) : 'Uninhabitable',
    terraformable: canTerraform(S, player, s, k), terraformed: Math.floor((p.tf ?? 0) * 100 / R.terraform.need)
  }));
  const view: SystemDetail = {
    cell: at, name: s.name, star: words(s.star), capital: s.home === player && mine, mine, vis,
    owner: known >= 0 ? CIVS[known < R.empires.length ? known : S.minors[known - R.empires.length].civ].short : null,
    planets, bonuses: s.bonuses.map(b => b.replace(/([a-z])([A-Z])/g, '$1 $2'))
  };
  if (!mine) return view;
  const out = output(S, s), need = Math.ceil(s.pop * R.economy.foodPer10Pop / 10), max = maxPop(S, s), label = moraleLabel(s.morale);
  const surplus = out.food - need;
  const fed = Math.floor(out.food * 10 / R.economy.foodPer10Pop);
  const grow = s.food + surplus < 0 ? -1 : Math.min(Math.max(0, Math.min(max, fed) - s.pop), Math.ceil(s.pop * (growthRate(s.civ >= 0 ? CIVS[s.civ] : civ, s) + (out.bonus.GrowthRate ?? 0)) * (100 + (out.bonus.PercentPopulationHealth ?? 0)) * (100 + aiPct(S, player)) / 1000000));
  const facilities = [] as NonNullable<SystemDetail['own']>['facilities'];
  for (let c = 0; c < NC; c++) {
    if (!civ.tree.facilities[c].length) continue;
    const workers = s.work[c], count = s.fac[c];
    facilities.push({ c, scrap: count ? scrapValue(S, s, { fac: c }) : 0, label: FACILITY_LABELS[c], name: ITEMS[tierItem(S, s, c, count ? s.tier[c] : bestTier(S, player, c))].name, workers, count, output: Math.min(workers, count) * unitOut(S, s, c) });
  }
  const head = s.queue[0], buyOrder: Order = { t: 'buy', sys: s.id };
  view.own = {
    pop: s.pop, max, growth: grow, morale: label, moraleEffect: R.morale.effects[label], causes: s.causes,
    food: surplus, stored: s.food, industry: out.industry, energy: out.energy, demand: out.demand, research: out.research, intel: out.intel,
    idle: workforce(s) - s.work.reduce((a, b) => a + b, 0),
    facilities,
    buildings: s.built.map(b => ({ item: b, name: ITEMS[b].name, energy: (ITEMS[b].energy ?? 0) + (ITEMS[b].kind === 'yard' ? ITEMS[b].slotEnergy! : 0), powered: out.on.has(b), off: s.off.includes(b), yard: ITEMS[b].kind === 'yard', detail: detail(b), scrap: scrapValue(S, s, { item: b }) })),
    batteries: { built: s.batteries.length, powered: out.batteries, ...s.batteries.length && { item: s.batteries[0], scrap: scrapValue(S, s, { item: s.batteries[0] }) } },
    queue: s.queue.map((q, k) => {
      const done = k ? (q.k === 'item' ? q.p ?? 0 : 0) : s.prog, cost = itemCost(S, s, q);
      return { key: keyOf(q), name: queueLabel(S, s, q), turns: done >= cost ? 1 : turnsFor(S, s, q, done, out), progress: cost ? Math.min(100, Math.floor(done * 100 / cost)) : 0, art: art(queueItem(S, s, q)) };
    }),
    queueMax: R.economy.queueMax, bought: !!head && s.prog >= itemCost(S, s, head),
    buy: head && s.prog < itemCost(S, s, head) ? { cost: buyCost(S, s), can: legal(S, player, buyOrder) } : null,
    options: s.queue.length < R.economy.queueMax ? options(S, s, out) : [],
    focus: s.focus, focuses: FOCUSES
  };
  return view;
}

export function overview(S: State, player: number): Overview {
  const rows = S.systems.filter(s => s.owner === player).map(s => {
    const out = output(S, s), q = s.queue[0];
    return {
      cell: cell(S, s.x, s.y), name: s.name, capital: s.home === player, pop: s.pop, max: maxPop(S, s), morale: moraleLabel(s.morale), moraleValue: s.morale,
      food: out.food - Math.ceil(s.pop * R.economy.foodPer10Pop / 10), industry: out.industry, research: out.research, intel: out.intel,
      building: q ? queueLabel(S, s, q) : 'Trade Goods', turns: q ? turnsFor(S, s, q, s.prog, out) : null, focus: s.focus
    };
  });
  return { rows, focuses: FOCUSES };
}

const RESEARCH = research as unknown as { category: string; levels: { level: number; name: string; description: string; cost: number }[] }[];
const treeItems = (p: number): number[] => {
  const t = CIVS[p].tree;
  return [...new Set([...t.facilities.flat(), ...t.ships, ...t.buildings, ...t.yards, ...t.batteries, ...t.stations])];
};
const itemName = (p: number, i: number) => ITEMS[i].kind === 'ship' ? `${className(p, i)} (${ITEMS[i].type})` : ITEMS[i].name;
/** The items of a tree whose requirement in this field is exactly this level. */
const unlocks = (p: number, field: number, level: number): string[] => level ? [...new Set(treeItems(p).filter(i => ITEMS[i].tech[field] === level).map(i => itemName(p, i)))] : [];

export function techView(S: State, player: number, locks: boolean[]): TechView {
  const E = S.empires[player];
  let pts = 0, wide = 0;
  const bonus: number[] = Array(FIELDS.length).fill(0);
  for (const s of S.systems) if (s.owner === player) {
    const out = output(S, s);
    pts += out.research;
    wide += out.bonus.PercentResearchEmpireWide ?? 0;
    FIELDS.forEach((f, k) => { bonus[k] += out.bonus[`Percent${f === 'Computers' ? 'Computer' : f}Research`] ?? 0; });
  }
  pts = Math.floor(pts * (100 + trait(S, player, 'researchPct') + wide) / 100);
  const total = E.sliders.reduce((a, b) => a + b, 0) || 1;
  // whole percentages that add to 100, the largest remainders rounded up
  const exact = E.sliders.map(v => v * 100 / total), share = exact.map(Math.floor);
  exact.map((v, k) => [v - share[k], k]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, 100 - share.reduce((a, b) => a + b, 0)).forEach(([, k]) => share[k]++);
  return {
    points: pts,
    fields: FIELDS.map((name, f) => {
      const cost: number[] = G.research[f].cost, level = E.level[f], max = cost.length - 1;
      const per = Math.floor(Math.floor(pts * E.sliders[f] / total) * (100 + bonus[f]) / 100);
      const next = level < max ? level + 1 : null;
      // what the next level finishes, and what it only helps toward because another field is still short
      const opens = next === null ? [] : treeItems(player).filter(i => ITEMS[i].tech[f] === next);
      const short = (i: number) => ITEMS[i].tech.flatMap((v, k) => k !== f && v > E.level[k] ? [`${FIELDS[k]} ${v}`] : []);
      const ready = [...new Set(opens.filter(i => !short(i).length).map(i => itemName(player, i)))];
      const waiting = [...new Set(opens.filter(i => short(i).length).map(i => itemName(player, i)))].filter(n => !ready.includes(n));
      return {
        name, level, max, share: share[f], locked: !!locks[f],
        progress: next === null ? 100 : Math.min(100, Math.floor(E.res[f] * 100 / cost[next])),
        turns: next !== null && per > 0 ? Math.max(1, Math.ceil((cost[next] - E.res[f]) / per)) : null,
        next: next === null ? null : G.research[f].levels[next], unlocks: ready, alsoNeeds: waiting
      };
    })
  };
}

export function fieldDb(S: State, player: number): FieldDb {
  const E = S.empires[player];
  return FIELDS.map((name, f) => {
    const data = RESEARCH.find(r => r.category === name)!;
    return {
      name, level: E.level[f],
      levels: (G.research[f].cost as number[]).map((cost, level) => ({ level, name: G.research[f].levels[level], text: data.levels[level]?.description ?? '', cost, away: Math.max(0, level - E.level[f]), unlocks: unlocks(player, f, level) }))
    };
  });
}

const CATEGORIES = ['Research', 'Development', 'Food', 'Energy', 'Defence', 'Ships'];
function category(i: number): string {
  const d = ITEMS[i];
  if (d.kind === 'ship') return 'Ships';
  if (d.kind === 'battery' || d.kind === 'station') return 'Defence';
  if (d.kind === 'facility') return ['Food', 'Development', 'Energy', 'Research', 'Research'][d.cat!];
  const b = (d.bonus ?? []).map(x => x[0]).join(' ');
  return /Research|Intelligence|Espionage|Sabotage|Security/.test(b) ? 'Research'
    : /Food|Growth|Population|Moon/.test(b) ? 'Food'
    : /Energy(?!Tech)/.test(b) ? 'Energy'
    : /Ground|Shield|AntiCloak|Scan/.test(b) ? 'Defence' : 'Development';
}

export function objectDb(S: State, player: number): ObjectDb {
  const level = S.empires[player].level;
  const items = treeItems(player);
  return CATEGORIES.map(c => ({
    category: c,
    items: items.filter(i => category(i) === c).map(i => {
      const d = ITEMS[i];
      const needs = d.tech.flatMap((v, f) => v ? [`${FIELDS[f]} ${v}`] : []);
      for (const group of d.pre ?? []) if (group.length) needs.push(group.map(g => ITEMS[g].name).join(' or '));
      for (const r of d.restrict ?? []) needs.push(words(r));
      return { name: itemName(player, i), cost: d.cost, needs, have: d.tech.every((v, f) => level[f] >= v), detail: detail(i) + ((d.energy ?? 0) > 0 ? ` · ${d.energy} energy` : ''), art: art(i) };
    }).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name))
  }));
}

const RANGE_NAMES = (r: number) => Object.entries(R.ships.ranges as Record<string, number>).find(([, v]) => v === r)?.[0] ?? '';

/** Turns until a planet is terraformed by this task force, working where it is. */
function terraformTurns(f: Fleet, pl: { tf?: number }): number | null {
  const rate = terraformRate(f);
  return rate ? Math.max(1, Math.ceil((R.terraform.need - (pl.tf ?? 0)) / rate)) : null;
}

/** Turns of work left on what a task force is building or changing where it stands. */
function workTurns(S: State, f: Fleet, dest: number | null): number | null {
  const o = f.order;
  if (!o || dest !== f.y * S.w + f.x) return null;
  if (o.t === 'terraform') {
    const sys = sysAt(S, f.x, f.y);
    return sys && o.arg !== undefined && sys.planets[o.arg] ? terraformTurns(f, sys.planets[o.arg]) : null;
  }
  if (o.t !== 'buildOutpost' && o.t !== 'buildStarbase') return null;
  const d = stationDesign(S, f.owner, o.t === 'buildOutpost' ? 'Outpost' : 'Starbase');
  const rate = f.ships.reduce((a, s) => a + (ITEMS[s.d].role === 'Transport' ? ITEMS[s.d].work! : 0), 0) * R.station.workMult;
  return d === undefined || !rate ? null : Math.max(1, Math.ceil((ITEMS[d].cost - (o.work ?? 0)) / rate));
}

/** Turns until a task force reaches where it is going, if nothing stops it. */
function eta(S: State, f: Fleet, dest: number | null): number | null {
  if (dest === null || f.order?.t === 'intercept' || f.order?.t === 'raid' || f.order?.t === 'wormhole') return null;
  const steps = stepsTo(S, f, dest);
  return steps === null ? null : Math.max(1, Math.ceil(steps / fleetSpeed(f)));
}

/** Every order of rules section 6, whether it can be given, and if not, why. */
function choices(S: State, player: number, f: Fleet): OrderChoice[] {
  const here = (order: string, arg?: number) => legal(S, player, { t: 'fleet', fleet: f.id, order, x: f.x, y: f.y, arg });
  const colony = hasRole(f, 'Colony'), transport = hasRole(f, 'Transport');
  const war = S.empires.some(E => E.id !== player && E.alive && S.rel[E.id < player ? `${E.id}:${player}` : `${player}:${E.id}`]?.s === WAR) || S.minors.some((_, m) => S.rel[`${player}:${R.empires.length + m}`]?.s === WAR);
  const list: [string, string, boolean, string][] = [
    ['move', 'Move', true, ''],
    ['attack', 'Attack System', true, !transport && !f.ships.some(s => armedShip(s.d)) ? 'No weapons or troops' : !war ? 'Not at war' : ''],
    ['buildOutpost', 'Build Outpost', true, !transport ? 'No transport' : stationDesign(S, player, 'Outpost') === undefined ? 'Not researched' : ''],
    ['buildStarbase', 'Build Starbase', true, !transport ? 'No transport' : stationDesign(S, player, 'Starbase') === undefined ? 'Not researched' : !S.outposts.some(o => o.owner === player && ITEMS[o.d].type === 'Outpost') ? 'No outpost' : ''],
    ['colonize', 'Colonize', true, !colony ? 'No colony ship' : ''],
    ['resettle', 'Resettle', true, !colony ? 'No colony ship' : ''],
    ['wormhole', 'Enter Wormhole', false, !wormholeAt(S, cell(S, f.x, f.y)) ? 'No wormhole here' : here('wormhole') ? '' : 'Far end out of range'],
    ['intercept', 'Intercept', false, ''],
    ['raid', 'Raid', true, !f.ships.some(s => canRaidShip(s.d)) ? 'No raiding ships' : ''],
    ['terraform', 'Terraform', true, !colony ? 'No colony ship' : ''],
    ['train', 'Train Crew', false, here('train') ? '' : 'Needs your training system']
  ];
  return list.map(([order, label, target, why]) => ({
    order, label, target, why,
    here: !why && (order === 'terraform' ? [...(sysAt(S, f.x, f.y)?.planets.keys() ?? [])].some(k => here(order, k)) : order !== 'move' && here(order))
  }));
}

export function taskForces(S: State, player: number, holds: Holds, numbers?: Numbers): TaskForce[] {
  const own = S.fleets.filter(f => f.owner === player && f.ships.length).sort((a, b) => a.id - b.id);
  const seen = sight(S, player).seen, place = (c: number) => placeName(S, player, c, seen);
  return own.map(f => {
    const at = cell(S, f.x, f.y), o = f.order, range = fleetRange(f), dest = o && (o.x !== f.x || o.y !== f.y) ? cell(S, o.x, o.y) : null;
    const sys = sysAt(S, f.x, f.y);
    return {
      id: f.id, name: forceName(S, f, numbers), eta: eta(S, f, dest), work: workTurns(S, f, dest), cell: at, place: place(at), speed: fleetSpeed(f), range, rangeName: RANGE_NAMES(range),
      ships: f.ships.map(s => ({ id: s.id, name: className(player, s.d), type: ITEMS[s.d].type!, art: picture(s.d), hull: Math.round(s.hull * 100 / ITEMS[s.d].hull!), shield: ITEMS[s.d].shield!, rank: rank(s.xp) })),
      order: o?.t ?? null, dest, destName: dest === null ? null : place(dest), held: isHeld(S, f, holds), avoid: !!f.avoid,
      cloak: f.cloak, canCloak: f.ships.every(s => cloakOf(S, player, s.d) > 0),
      choices: choices(S, player, f),
      terraform: !sys ? [] : sys.planets.flatMap((p, k) => canTerraform(S, player, sys, k) ? [{ k, label: `${p.size.toLowerCase()} ${words(p.type)}${terraformTurns(f, p) === null ? '' : ` · ${terraformTurns(f, p)} turn${terraformTurns(f, p) === 1 ? '' : 's'}`}` }] : []),
      others: own.filter(g => g !== f && g.x === f.x && g.y === f.y).map(g => ({ id: g.id, name: forceName(S, g, numbers), count: g.ships.length })),
      room: Math.max(0, R.fleet.cap - f.ships.length),
      canSplit: f.ships.length > 1 && fleetCount(S, player) < R.fleet.maxFleets,
      scrapCredits: !!sys && sys.owner === player,
      canAttack: o?.t === 'attack' || (!!sys && !!sys.pop && sys.owner !== player && (sys.owner < 0 || status(S, player, sys.owner) === WAR))
    };
  });
}

/** What the ship cheat can add, and where. */
export function cheatShips(S: State, player: number): CheatShips {
  const now = available(S, player), home = civIndex(S, player);
  return {
    designs: shipDesigns(player).map(i => ({ id: i, name: itemName(player, i), art: picture(i), now: now.has(i) })),
    places: S.systems.filter(s => s.owner === player).map(s => ({ cell: cell(S, s.x, s.y), name: s.name, home: s.home === home, room: shipRoom(S, player, s.x, s.y) }))
      .sort((a, b) => Number(b.home) - Number(a.home) || a.name.localeCompare(b.name))
  };
}
