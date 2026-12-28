import { CIVS, G, NE, R, TAB, NC } from './data.ts';
import type { Planet } from './data.ts';
import { rng, mix } from './rng.ts';
import type { Rand } from './rng.ts';
import { cheb, planetMax, relMake, startLevels, bestTier, NEUTRAL } from './state.ts';
import type { State, System } from './types.ts';

function weighted(r: Rand, names: string[], weights: number[]): string {
  let total = 0;
  for (const w of weights) if (w > 0) total += w;
  if (total <= 0) return names[0];
  let k = r(total);
  for (let i = 0; i < names.length; i++) if (weights[i] > 0 && (k -= weights[i]) < 0) return names[i];
  return names[0];
}
const sum = (len: number, ...rows: (number[] | undefined)[]) => Array.from({ length: len }, (_, i) => rows.reduce((a, row) => a + (row?.[i] ?? 0), 0));

export function planet(r: Rand, star: string, slot: number): Planet | null {
  const sizes: string[] = TAB.sizeCols, types: string[] = TAB.typeCols;
  const size = weighted(r, sizes, sum(sizes.length, TAB.slotSize[slot], TAB.starSize[star]));
  if (size === 'NoWorld') return null;
  const type = size === 'GasGiant' ? 'GasGiant' : size === 'Asteroids' ? 'Asteroids'
    : weighted(r, types, sum(types.length, TAB.slotType[slot], TAB.starType[star], TAB.sizeType[size]));
  let moons = 0;
  if (size !== 'Asteroids') for (let m = 0; m < 4; m++) if (weighted(r, ['NoMoon', 'Small', 'Medium', 'Large'], sum(4, TAB.sizeMoon[size], TAB.typeMoon[type])) !== 'NoMoon') moons++;
  return { size, type, moons };
}
function randomPlanets(r: Rand, star: string): Planet[] {
  const out: Planet[] = [];
  for (let slot = 0; slot < R.galaxy.maxSlots; slot++) { const p = planet(r, star, slot); if (p) out.push(p); }
  return out;
}
function homePlanets(r: Rand, civ: number): Planet[] {
  const out: Planet[] = [], c = CIVS[civ];
  let slot = 0;
  for (const p of c.home.planets) {
    if (p.random) {
      let n = p.random[0] + r(p.random[1] - p.random[0] + 1);
      for (let tries = 0; n > 0 && tries < 30; tries++) { const q = planet(r, c.home.star, Math.min(9, slot)); if (q) { out.push(q); n--; slot++; } }
    } else { out.push({ size: p.size, type: p.type, moons: p.moons }); slot++; }
  }
  return out;
}

function blank(id: number, x: number, y: number, name: string): System {
  return { id, x, y, name, star: 'Yellow', planets: [], bonuses: [], owner: -1, pop: 0, food: 0, morale: 110, unrest: 0,
    fac: Array(NC).fill(0), tier: Array(NC).fill(0), work: Array(NC).fill(0), built: [], off: [], batteries: [], queue: [], prog: 0, focus: null, civ: -1, home: -1, causes: [] };
}

type Galaxy = { systems: System[]; homes: number[]; minors: { civ: number; sys: number }[]; links: number[][]; unstable: number[] };

function attempt(seed: number, w: number, h: number): Galaxy {
  const r = rng(seed), gal = R.galaxy;
  const n = Math.floor(w * h * gal.systemPct / 100), gap = Math.floor(w * gal.startGapPct / 100);
  const taken = new Set<number>(), pos: [number, number][] = [];
  // home cells: at least `gap` apart
  for (let tries = 0; pos.length < NE; tries++) {
    const x = 1 + r(w - 2), y = 1 + r(h - 2);
    if (pos.every(([a, b]) => cheb(a, b, x, y) >= gap)) { pos.push([x, y]); taken.add(y * w + x); }
    else if (tries % 500 === 499) { pos.length = 0; taken.clear(); }
  }
  while (pos.length < n) { const x = r(w), y = r(h); if (!taken.has(y * w + x)) { taken.add(y * w + x); pos.push([x, y]); } }
  const names: string[] = [...G.starNames], neb: string[] = [...G.nebulaNames];
  const starTypes = Object.keys(TAB.starTypes), starW = starTypes.map(s => TAB.starTypes[s]);
  const systems = pos.map(([x, y], id) => {
    const s = blank(id, x, y, '');
    s.star = weighted(r, starTypes, starW);
    s.name = s.star === 'Nebula' && neb.length ? neb.splice(r(neb.length), 1)[0] : names.length ? names.splice(r(names.length), 1)[0] : `S${id}`;
    s.planets = randomPlanets(r, s.star);
    if (s.planets.length) {
      if (r(100) < gal.fuelPct) s.bonuses.push(R.fuelResource);
      if (r(100) < gal.rawMaterialsPct) s.bonuses.push('RawMaterials');
    }
    return s;
  });
  const install = (sys: System, civ: number) => {
    const c = CIVS[civ];
    sys.name = c.home.name; sys.star = c.home.star; sys.planets = homePlanets(r, civ); sys.bonuses = [...c.home.bonuses]; sys.civ = civ; sys.home = civ;
  };
  const homes: number[] = [];
  for (let e = 0; e < NE; e++) { install(systems[e], e); homes.push(e); }
  // minor races, weighted toward the home quadrants
  const pool = CIVS.map((_, i) => i).filter(i => !CIVS[i].empire && CIVS[i].type !== 'Empire');
  const weight = pool.map(i => gal.homeQuadrants.includes(CIVS[i].quadrant) ? gal.homeQuadrantWeight : 1);
  const free = systems.filter(s => s.id >= NE && homes.every(e => cheb(systems[e].x, systems[e].y, s.x, s.y) >= 3)).map(s => s.id);
  const minors: { civ: number; sys: number }[] = [];
  const count = Math.min(gal.maxMinors, Math.floor(n / gal.systemsPerMinor), free.length);
  while (minors.length < count && pool.length) {
    const k = Number(weighted(r, pool.map((_, i) => String(i)), weight));
    const civ = pool[k]; pool.splice(k, 1); weight.splice(k, 1);
    const sys = free.splice(r(free.length), 1)[0];
    install(systems[sys], civ);
    minors.push({ civ, sys });
  }
  const links: number[][] = [];
  for (let i = 0; i < gal.wormholePairs && free.length > 1; i++) {
    const a = free.splice(r(free.length), 1)[0];
    const far = free.filter(b => cheb(systems[a].x, systems[a].y, systems[b].x, systems[b].y) > w / 3);
    if (!far.length) continue;
    const b = far[r(far.length)]; free.splice(free.indexOf(b), 1);
    for (const s of [systems[a], systems[b]]) { s.star = 'Wormhole'; s.planets = []; s.bonuses = []; }
    links.push([systems[a].y * w + systems[a].x, systems[b].y * w + systems[b].x]);
  }
  const unstable = links.map((_, i) => i).filter(() => r(100) < gal.unstablePct);
  return { systems, homes, minors, links, unstable };
}

/** Start worth: summed max population and specials within the fairness radius of each home. */
export function startWorth(systems: System[], homes: number[]): number[] {
  return homes.map((h, e) => {
    let v = 0;
    for (const s of systems) if (cheb(s.x, s.y, systems[h].x, systems[h].y) <= R.galaxy.fairRadius) {
      for (const p of s.planets) v += planetMax(CIVS[e], p);
      for (const b of s.bonuses) v += R.galaxy.specialWorth[b] ?? 0;
    }
    return v;
  });
}
const spread = (v: number[]) => Math.floor(100 * (Math.max(...v) - Math.min(...v)) / Math.max(1, Math.max(...v)));

export function newGame(opts: { seed?: number; size?: string; turnLimit?: number; humans?: number[] } = {}): State {
  const seed = opts.seed ?? 1, size = opts.size ?? 'Small';
  const [w, h] = R.sizes[size];
  let best: Galaxy | null = null, bestGap = 101;
  for (let t = 0; t < R.galaxy.fairTries && bestGap > R.galaxy.fairPct; t++) {
    const g = attempt(mix(seed, t, 1), w, h), gap = spread(startWorth(g.systems, g.homes));
    if (gap < bestGap) { best = g; bestGap = gap; }
  }
  const g = best!;
  // RULES-GAP: home layouts differ too much for regeneration alone to reach 10%, so worlds are added near poor starts
  const r = rng(mix(seed, 99));
  for (let k = 0; k < 400; k++) {
    const v = startWorth(g.systems, g.homes);
    if (spread(v) <= R.galaxy.fairPct) break;
    const e = v.indexOf(Math.min(...v)), home = g.systems[g.homes[e]];
    const near = g.systems.filter(s => s.civ < 0 && s.star !== 'Wormhole' && s.planets.length < 10 && cheb(s.x, s.y, home.x, home.y) <= R.galaxy.fairRadius);
    const need = Math.max(...v) * (100 - R.galaxy.fairPct) / 100 - v[e];
    const size2 = need >= 120 ? 'Large' : need >= 60 ? 'Medium' : 'Small';
    const target = near.length ? near[r(near.length)] : home;
    target.planets = [...target.planets, { size: size2, type: CIVS[e].homeType, moons: 0 }];
  }
  const S: State = {
    v: R.version, seed, size, w, h, turn: 1, turnLimit: opts.turnLimit ?? R.victory.turnLimit, supplyVer: 1, nextId: 1,
    rand: { map: mix(seed, 2), combat: mix(seed, 3), ai: mix(seed, 4), events: mix(seed, 5) },
    cells: Array(w * h).fill(-1), links: g.links, unstable: g.unstable, systems: g.systems, empires: [], minors: [], fleets: [], outposts: [],
    rel: {}, memories: [], proposals: [], humans: opts.humans ?? [], log: [], stats: { battles: 0, rejected: 0 }, winner: null
  };
  for (const s of S.systems) S.cells[s.y * w + s.x] = s.id;
  const eco = R.economy;
  const populate = (s: System, p: number, civ: number, pct: number) => {
    const c = CIVS[civ];
    let max = 0;
    for (const pl of s.planets) max += planetMax(c, pl);
    if (max < 100) { s.planets = [...s.planets, { size: 'Medium', type: c.homeType, moons: 0 }]; max += planetMax(c, s.planets[s.planets.length - 1]); }
    s.owner = p; s.pop = Math.floor(max * pct / 100); s.morale = c.moraleBase; s.food = s.pop * 2;
    s.fac = eco.startFacilities.slice(); s.fac[0] = Math.ceil(s.pop / 25) + 1;
    for (let cat = 0; cat < NC; cat++) s.tier[cat] = bestTier(S, p, cat);
    const workers = Math.floor(s.pop / eco.popPerWorker);
    s.work[0] = Math.min(workers, Math.ceil(s.pop / 25));
    s.work[2] = Math.min(workers - s.work[0], 3);
    s.work[1] = Math.min(workers - s.work[0] - s.work[2], s.fac[1]);
    s.work[3] = Math.max(0, Math.min(workers - s.work[0] - s.work[2] - s.work[1], s.fac[3]));
    const yard = c.tree.yards.find(i => G.items[i].tech.every((v: number, f: number) => startLevels()[f] >= v));
    if (yard !== undefined) s.built.push(yard);
    s.built.push(G.items.findIndex((it: { key: string }) => it.key === R.homeRefinery));
  };
  for (let m = 0; m < g.minors.length; m++) S.minors.push({ civ: g.minors[m].civ, sys: g.minors[m].sys, member: -1, subjugated: false });
  for (let e = 0; e < NE; e++) {
    S.empires.push({ id: e, alive: true, credits: eco.startCredits, res: Array(6).fill(0), level: startLevels(), sliders: Array(6).fill(10),
      charted: Array(w * h).fill(0), known: Array(S.systems.length).fill(-2), knownPop: Array(S.systems.length).fill(0), tactics: null, deadly: [],
      popStreak: 0, weakStreak: 0, homeLost: false, security: 100, securityLock: false, ops: [], peace: 0, broke: false,
      trust: R.diplomacy.startTrust, agents: Array.from({ length: NE }, () => ({ kind: 'General' as const })), seen: Array.from({ length: NE }, () => ({})), reports: [], frame: null, memo: { posture: 'expand', fronts: [] }, income: 0, trade: 0 });
    const s = S.systems[g.homes[e]];
    populate(s, e, e, eco.startPopPct);
    s.focus = 'industry';
    for (const role of R.fleet.startShips) {
      const d = CIVS[e].tree.ships.filter(i => G.items[i].role === role && G.items[i].tech.every((v: number, f: number) => startLevels()[f] >= v))[0];
      if (d !== undefined) S.fleets.push({ id: S.nextId++, owner: e, x: s.x, y: s.y, ships: [{ id: S.nextId++, d, hull: G.items[d].hull, xp: 0 }], order: null, cloak: false });
    }
  }
  S.minors.forEach((m, i) => { populate(S.systems[m.sys], NE + i, m.civ, eco.minorPopPct); S.systems[m.sys].focus = 'defense'; });
  for (let a = 0; a < NE; a++) relMake(S, a, a).s = NEUTRAL;
  return S;
}
