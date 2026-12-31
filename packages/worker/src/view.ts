// What one empire may see of a game, and the difference between two such views. Reads the state, never changes it.
import { turnsFor } from './screens.ts';
import ui from '../../data/ui.json' with { type: 'json' };
import { CIVS, ITEMS, NE, R, G, FIELDS } from '../../sim/src/data.ts';
import { tradeRoutes, hash } from '../../sim/src/index.ts';
import { sight, visibleFleet } from '../../sim/src/movement.ts';
import { cell, civIndex, civOf, fleetRange, itemCost, maxPop, moraleLabel, output, rating, refineries, slotShips, status, supply, trait, upkeep, WAR } from '../../sim/src/state.ts';
import type { State, System, Fleet, Power, QItem } from '../../sim/src/types.ts';
import type { Changes, Decision, EmpireView, EventView, FleetView, OutpostView, PowerView, RouteView, SystemView, Vis } from './protocol.ts';

export type View = {
  w: number; h: number; player: number;
  cells: Uint8Array; range: Uint8Array;
  systems: Map<number, SystemView>; fleets: Map<number, FleetView>; outposts: Map<number, OutpostView>;
  powers: Map<number, PowerView>; routes: RouteView[]; empire: EmpireView; winner: Changes['winner'];
};

/** Task forces told to stay where they are, by id, with where they were and how many ships they had. */
export type Holds = Map<number, string>;
export const holdKey = (S: State, f: Fleet) => `${cell(S, f.x, f.y)}:${f.ships.length}`;
export const isHeld = (S: State, f: Fleet, holds: Holds) => holds.get(f.id) === holdKey(S, f);
/** The number each of the player's task forces was given, by id. A number is never handed out twice. */
export type Numbers = Map<number, number>;
export function numberForces(S: State, player: number, numbers: Numbers) {
  let last = Math.max(0, ...numbers.values());
  for (const f of S.fleets.filter(g => g.owner === player && g.ships.length && !numbers.has(g.id)).sort((a, b) => a.id - b.id)) numbers.set(f.id, ++last);
}
export const forceName = (S: State, f: Fleet, numbers?: Numbers) =>
  `Task Force ${numbers?.get(f.id) ?? S.fleets.filter(g => g.owner === f.owner && g.ships.length && g.id <= f.id).length}`;
export const className = (p: Power, i: number) => ITEMS[i].cls?.[R.empires[p]?.key] ?? ITEMS[i].className ?? ITEMS[i].name;
/** A model added by the ship lines borrows another's picture. */
export const picture = (i: number) => ITEMS[i].art ?? ITEMS[i].key.toLowerCase();
export const classes = (f: Fleet) => [...new Set(f.ships.map(s => className(f.owner, s.d)))].join(', ');
/** A system is named once the player knows of it or has it in sight. */
export const placeName = (S: State, player: number, c: number, seen: Uint8Array) => {
  const i = S.cells[c];
  return i >= 0 && (seen[c] || S.empires[player].known[i] !== -2) ? S.systems[i].name : `sector ${c % S.w + 1}-${Math.floor(c / S.w) + 1}`;
};

export function powerView(S: State | null, p: Power): PowerView {
  if (p < NE) {
    const u = ui.empires[p], c = CIVS[p];
    return { id: p, name: c.name, short: c.short, empire: true, insignia: u.insignia, color: u.color, dash: u.dash, blurb: u.blurb, skin: u.skin };
  }
  const c = CIVS[S!.minors[p - NE].civ];
  return { id: p, name: c.name, short: c.short, empire: false, insignia: c.key.toLowerCase(), color: ui.minor.color, dash: ui.minor.dash };
}

function queueName(S: State, s: System, q: QItem | undefined): string {
  if (!q) return 'Trade Goods';
  if (q.k === 'item') return ITEMS[q.i].kind === 'ship' ? className(s.owner, q.i) : ITEMS[q.i].name;
  const chain = civOf(S, s.owner).tree.facilities[q.c];
  const item = ITEMS[chain[Math.min(q.k === 'up' ? s.tier[q.c] + 1 : s.tier[q.c], chain.length - 1)]];
  return q.k === 'up' ? `Upgrade to ${item.name}` : item.name;
}

function ownSystem(S: State, s: System): NonNullable<SystemView['mine']> {
  const out = output(S, s), q = s.queue[0], civ = civOf(S, s.owner);
  const cost = q ? itemCost(S, s, q) : 0;
  const planet = s.planets.find(p => !['Uninhabitable', 'Hostile'].includes(rating(civ, p.type))) ?? s.planets[0];
  return {
    capital: s.home === s.owner, max: maxPop(S, s), morale: moraleLabel(s.morale), food: out.food - s.pop,
    building: queueName(S, s, q), turns: q ? turnsFor(S, s, q, s.prog, out) : null,
    progress: cost ? Math.min(100, Math.floor(s.prog * 100 / cost)) : 0,
    batteries: s.batteries.length, shields: s.built.some(i => (ITEMS[i].bonus ?? []).some(b => b[0] === 'PercentPlanetaryShielding')),
    yard: out.yard >= 0, planets: s.planets.length, planet: (planet?.type ?? 'Barren').toLowerCase()
  };
}

/** The view of one empire. `reveal` shows everything and is only for the frame-rate check. */
export function buildView(S: State, player: number, reveal = false, holds: Holds = new Map(), numbers?: Numbers): View {
  const E = S.empires[player], seen = sight(S, player);
  const cells = new Uint8Array(S.w * S.h);
  for (let c = 0; c < cells.length; c++) cells[c] = reveal || seen.seen[c] ? 2 : E.charted[c] ? 1 : 0;

  const powers = new Map<number, PowerView>();
  const power = (p: Power) => { if (p >= 0 && !powers.has(p)) powers.set(p, powerView(S, p)); return p; };
  power(player);

  const systems = new Map<number, SystemView>();
  for (const s of S.systems) {
    // what is in sensor range is read as it is now; the engine only records it when a turn resolves
    const at = cell(S, s.x, s.y), known = cells[at] === 2 ? s.owner : E.known[s.id];
    if (known === -2) { systems.set(at, { cell: at, vis: 0, owner: -1 }); continue; }
    const vis = cells[at] === 2 ? 2 : 1;
    const v: SystemView = { cell: at, vis, name: s.name, star: s.star, owner: power(known), pop: vis === 2 ? s.pop : E.knownPop[s.id], bonuses: s.bonuses };
    if (s.owner === player) v.mine = ownSystem(S, s);
    systems.set(at, v);
  }

  const fleets = new Map<number, FleetView>();
  for (const f of S.fleets) {
    if (!f.ships.length || !(reveal || f.owner === player || visibleFleet(S, f, seen))) continue;
    const lead = f.ships.reduce((a, s) => ITEMS[s.d].cost > ITEMS[a.d].cost ? s : a);
    const v: FleetView = { id: f.id, cell: cell(S, f.x, f.y), owner: power(f.owner), count: f.ships.length, cloak: f.cloak, art: picture(lead.d) };
    if (f.owner === player) {
      const key = R.empires[player].key;
      v.mine = {
        name: forceName(S, f, numbers), held: isHeld(S, f, holds),
        reach: 1 << [R.ships.ranges.short, R.ships.ranges.medium, R.ships.ranges.long].indexOf(fleetRange(f)),
        ships: f.ships.map(s => ITEMS[s.d].cls?.[key] ?? ITEMS[s.d].name),
        order: f.order?.t ?? null,
        dest: f.order && (f.order.x !== f.x || f.order.y !== f.y) ? cell(S, f.order.x, f.order.y) : null
      };
    }
    fleets.set(f.id, v);
  }

  const outposts = new Map<number, OutpostView>();
  for (const o of S.outposts) {
    const at = cell(S, o.x, o.y);
    if (reveal || o.owner === player || cells[at] === 2) outposts.set(o.id, { id: o.id, cell: at, owner: power(o.owner), type: ITEMS[o.d].type! });
  }

  // met powers stay known even when nothing of theirs is in view
  for (let p = 0; p < NE + S.minors.length; p++) if (p !== player && status(S, player, p)) power(p);

  const range = new Uint8Array(S.w * S.h);
  [R.ships.ranges.short, R.ships.ranges.medium, R.ships.ranges.long].forEach((r: number, bit) => {
    supply(S, player, r).forEach((on, c) => { if (on) range[c] |= 1 << bit; });
  });

  // own routes, and foreign ones with an end in view
  const routes: RouteView[] = [];
  for (let e = 0; e < NE; e++) for (const [a, b] of tradeRoutes(S, e)) {
    const from = cell(S, a.x, a.y), to = cell(S, b.x, b.y);
    if (e === player || (cells[from] && cells[to] && (cells[from] === 2 || cells[to] === 2))) routes.push({ from, to, own: e === player });
  }

  return {
    w: S.w, h: S.h, player, cells, range, systems, fleets, outposts, powers, routes,
    empire: empireView(S, player),
    winner: S.winner && { empire: power(S.winner.empire), how: S.winner.how, turn: S.winner.turn }
  };
}

function empireView(S: State, player: number): EmpireView {
  const E = S.empires[player];
  let used = 0, research = 0, build: EmpireView['build'] = null;
  for (const s of S.systems) if (s.owner === player) {
    const out = output(S, s);
    research += out.research;
    for (const k of slotShips(S, s, out)) { const q = s.queue[k]; if (q.k === 'item' && ITEMS[q.i].dil) used++; }
    const q = s.queue[0];
    if (q && (!build || s.home === player)) build = { system: s.name, item: queueName(S, s, q), turns: turnsFor(S, s, q, s.prog, out) };
  }
  return {
    turn: S.turn, credits: E.credits,
    // the last turn's income; nothing has been earned before the first
    perTurn: S.turn > 1 ? E.income + E.trade - upkeep(S, player) : 0,
    research: Math.floor(research * (100 + trait(S, player, 'researchPct')) / 100),
    dilithium: { supply: refineries(S, player), used },
    events: S.log.filter(l => l.e === player).length,
    build
  };
}

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? ''));
const words = (k: string) => k.replace(/([A-Z])/g, ' $1').toLowerCase();

/** This turn's log for one empire, in words. */
export function eventViews(S: State, player: number): EventView[] {
  const text = ui.events as Record<string, string[]>;
  return S.log.filter(l => l.e === player).map(l => {
    const kind = l.k.split(':')[0];
    const sys = kind === 'research' ? undefined : S.systems[l.at];
    const at = sys ? cell(S, sys.x, sys.y) : l.cell ?? null;
    // a system the empire has never seen is not named
    const name = sys && S.empires[player].known[sys.id] !== -2 ? sys.name : l.cell !== undefined ? 'open space' : 'an unknown system';
    const ev = l.ev ? (G.events as { key: string; name: string }[]).find(e => e.key === l.ev) : undefined;
    if (kind === 'event' && ev) return { cat: 'Events', title: sys ? `${ev.name}: ${name}` : ev.name, cell: at };
    const [cat, title] = text[kind] ?? text.other;
    return {
      cat, cell: at,
      title: fill(title, { system: name, field: FIELDS[l.at] ?? '', level: S.empires[player].level[l.at] ?? '', kind: words(kind), cost: Number(l.ev ?? 0).toLocaleString('en-US'), who: l.who === undefined ? '' : CIVS[civIndex(S, l.who)].short })
    };
  });
}

const KIND_WORDS: Record<string, string> = {
  nonAggression: 'a non-aggression treaty', friendship: 'a friendship treaty', affiliation: 'an affiliation', alliance: 'an alliance',
  ceaseFire: 'a cease fire', warPact: 'a war pact', request: 'a demand', membership: 'membership'
};
/** What taking an offer would mean, in a line. */
const MEANS: Record<string, string> = {
  nonAggression: 'Each respects the other’s territory: no ships go into it.', friendship: 'Each stays out of the other’s territory, and trade routes can run.',
  affiliation: 'Trade; ships may enter and use each other’s outposts, starbases and shipyards.', alliance: 'Affiliation, plus shared intelligence and a shared victory.',
  ceaseFire: 'The war ends.', warPact: 'War on the named power, with intelligence shared.', request: 'Refusing risks war.', membership: 'They join your empire.'
};
const shipCount = (n: number) => `${n} ship${n === 1 ? '' : 's'}`;

/** What still needs the player: battles about to happen, offers, task forces with nothing to do and empty build queues. */
export function decisions(S: State, player: number, holds: Holds = new Map(), numbers?: Numbers): Decision[] {
  const list: Decision[] = [], seen = sight(S, player);
  const at = (c: number) => placeName(S, player, c, seen.seen);
  const mine = S.fleets.filter(f => f.owner === player && f.ships.length);
  const insignia = (p: Power) => powerView(S, p).insignia;

  // hostile ships where the player has ships, a system or a station: they will fight unless someone leaves
  const here = new Set([...mine.map(f => cell(S, f.x, f.y)), ...S.systems.filter(s => s.owner === player).map(s => cell(S, s.x, s.y)), ...S.outposts.filter(o => o.owner === player).map(o => cell(S, o.x, o.y))]);
  for (const c of here) {
    const foes = S.fleets.filter(f => f.ships.length && cell(S, f.x, f.y) === c && status(S, player, f.owner) === WAR && f.owner !== player && visibleFleet(S, f, seen));
    if (!foes.length) continue;
    const n = foes.reduce((a, f) => a + f.ships.length, 0), own = mine.find(f => cell(S, f.x, f.y) === c);
    list.push({ kind: 'battle', id: own?.id ?? -1, cell: c, title: `Battle at ${at(c)}`, sub: `${shipCount(n)} of the ${CIVS[civIndex(S, foes[0].owner)].short} are here. ${S.setup.combat === 'Automatic' ? 'The computer fights it' : 'You choose how to fight it'} when the turn ends.`, insignia: insignia(foes[0].owner) });
  }
  for (const p of S.proposals) if (p.to === player) {
    const who = CIVS[civIndex(S, p.from)].short;
    const terms = [p.turns ? `${p.turns} turns` : '', p.credits ? `${p.credits} credits${p.perTurn ? ' a turn' : ''}` : '', p.third !== undefined ? status(S, player, p.third) ? `against the ${CIVS[civIndex(S, p.third)].short}` : 'against an unknown power' : '', p.system !== undefined ? `the system ${S.systems[p.system].name}` : ''].filter(Boolean).join(', ');
    list.push({ kind: 'proposal', id: p.id, cell: null, title: p.kind === 'request' ? `The ${who} demand something of you` : `The ${who} offer ${KIND_WORDS[p.kind] ?? p.kind}`, sub: [terms, MEANS[p.kind]].filter(Boolean).join('. '), insignia: insignia(p.from) });
  }
  for (const f of mine) if (!f.order && !isHeld(S, f, holds)) {
    const lead = f.ships.reduce((a, s) => ITEMS[s.d].cost > ITEMS[a.d].cost ? s : a), c = cell(S, f.x, f.y);
    list.push({ kind: 'fleet', id: f.id, cell: c, title: `${forceName(S, f, numbers)} is idle`, sub: `${[...new Set(f.ships.map(s => ITEMS[s.d].role))].join(', ')} · ${classes(f)} · at ${at(c)} · ${shipCount(f.ships.length)}`, art: picture(lead.d) });
  }
  for (const s of S.systems) if (s.owner === player && !s.queue.length && !s.focus) {
    const c = cell(S, s.x, s.y);
    list.push({ kind: 'system', id: c, cell: c, title: `${s.name}: build queue is empty`, sub: `${output(S, s).industry} industry would become trade goods` });
  }
  return list;
}

/** A hash of the galaxy alone, to show that two devices made the same map. */
export function mapHash(S: State): string {
  const map = [S.w, S.h, S.cells, S.links, S.unstable, S.systems.map(s => [s.x, s.y, s.name, s.star, s.planets, s.bonuses, s.owner, s.civ])];
  return hash(map as unknown as State);
}

function changedCells<T extends number>(prev: Uint8Array | undefined, next: Uint8Array): [number, T][] {
  const out: [number, T][] = [];
  for (let c = 0; c < next.length; c++) if (!prev || prev[c] !== next[c]) out.push([c, next[c] as T]);
  return out;
}
function changedIn<V>(prev: Map<number, V> | undefined, next: Map<number, V>): { changed: V[]; gone: number[] } {
  const changed: V[] = [], gone: number[] = [];
  for (const [k, v] of next) { const old = prev?.get(k); if (old === undefined || JSON.stringify(old) !== JSON.stringify(v)) changed.push(v); }
  if (prev) for (const k of prev.keys()) if (!next.has(k)) gone.push(k);
  return { changed, gone };
}

/** What the screen needs to turn `prev` into `next`. With no `prev`, everything. */
export function diffView(prev: View | null, next: View): Changes {
  const fleets = changedIn(prev?.fleets, next.fleets), outposts = changedIn(prev?.outposts, next.outposts);
  const routes = !prev || JSON.stringify(prev.routes) !== JSON.stringify(next.routes) ? next.routes : undefined;
  return {
    full: !prev, w: next.w, h: next.h, player: next.player,
    cells: changedCells<Vis>(prev?.cells, next.cells),
    range: changedCells<number>(prev?.range, next.range),
    systems: changedIn(prev?.systems, next.systems).changed,
    fleets: fleets.changed, goneFleets: fleets.gone,
    outposts: outposts.changed, goneOutposts: outposts.gone,
    powers: changedIn(prev?.powers, next.powers).changed,
    ...routes && { routes },
    empire: next.empire, winner: next.winner
  };
}
