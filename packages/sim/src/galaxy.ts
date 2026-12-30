import { CIVS, G, NE, R, TAB, NC, ITEMS } from './data.ts';
import type { Planet } from './data.ts';
import { rng, mix } from './rng.ts';
import type { Rand } from './rng.ts';
import { cheb, planetMax, basePop, relMake, startLevels, bestTier, moraleBase, aiPct, NEUTRAL, stationDesign, MEMBERSHIP, SUBJUGATED } from './state.ts';
import type { State, System, Setup } from './types.ts';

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

type Galaxy = {
  systems: System[]; homes: number[]; minors: { civ: number; sys: number }[]; links: number[][]; unstable: number[];
  /** The canon map's named systems, which are never changed to even the starts, and each empire's own among them. */
  fixed: Set<number>; extras: number[][];
};
/** The canon map's layouts come from their own seed, so they are the same in every game. */
const CANON_SEED = 7919;

/** Whether a galaxy shape lets a sector hold a star. The grid stays the same. */
export function inShape(shape: string, w: number, h: number, x: number, y: number): boolean {
  const mask: string[] | null = R.setup.shapes[shape];
  return !mask || mask[Math.floor(y * mask.length / h)][Math.floor(x * mask[0].length / w)] === '#';
}

function attempt(seed: number, w: number, h: number, shape: string, minorCount: number, map: string): Galaxy {
  const r = rng(seed), gal = R.galaxy;
  const n = Math.floor(w * h * gal.systemPct / 100), gap = Math.floor(w * gal.startGapPct / 100);
  const taken = new Set<number>(), pos: [number, number][] = [];
  const canon = map === 'Canon' ? gal.canon : null;
  const civOf = (key: string) => CIVS.findIndex(c => c.key === key);
  // the free sector nearest to a wanted one, on the grid and in the galaxy's shape
  const place = (wx: number, wy: number, fits: (x: number, y: number) => boolean = () => true): void => {
    let best: [number, number] | null = null, score = Infinity;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const d = cheb(x, y, wx, wy) * 1000 + (x - wx) ** 2 + (y - wy) ** 2;
      if (d < score && !taken.has(y * w + x) && inShape(shape, w, h, x, y) && fits(x, y)) { best = [x, y]; score = d; }
    }
    if (!best) throw new Error('no room for the canon map');
    taken.add(best[1] * w + best[0]); pos.push(best);
  };
  const extraNames: string[] = [], canonMinors: number[] = [];
  const extras: number[][] = Array.from({ length: NE }, () => []);
  if (canon) {
    const at = (px: number, py: number): [number, number] => [Math.round(px * (w - 1) / 100), Math.round(py * (h - 1) / 100)];
    for (let e = 0; e < NE; e++) place(...at(...canon.homes[CIVS[e].key] as [number, number]));
    for (let e = 0; e < NE; e++) for (const [name, dx, dy] of canon.extras[CIVS[e].key] as [string, number, number][]) {
      extras[e].push(pos.length); extraNames.push(name);
      place(pos[e][0] + dx, pos[e][1] + dy);
    }
    for (const [key, px, py] of (canon.minors as [string, number, number][]).slice(0, minorCount)) {
      canonMinors.push(civOf(key));
      place(...at(px, py), (x, y) => pos.slice(0, NE).every(([a, b]) => cheb(a, b, x, y) >= gal.canonMinorGap));
    }
  } else {
    // home cells: at least `gap` apart
    for (let tries = 0; pos.length < NE; tries++) {
      const x = 1 + r(w - 2), y = 1 + r(h - 2);
      if (inShape(shape, w, h, x, y) && pos.every(([a, b]) => cheb(a, b, x, y) >= gap)) { pos.push([x, y]); taken.add(y * w + x); }
      else if (tries % 500 === 499) { pos.length = 0; taken.clear(); }
    }
  }
  const named = pos.length;
  while (pos.length < n) { const x = r(w), y = r(h); if (!taken.has(y * w + x) && inShape(shape, w, h, x, y)) { taken.add(y * w + x); pos.push([x, y]); } }
  const names: string[] = (G.starNames as string[]).filter(x => !extraNames.includes(x)), neb: string[] = [...G.nebulaNames];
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
    sys.name = c.home.name; sys.star = c.home.star; sys.planets = homePlanets(canon ? rng(mix(CANON_SEED, civ)) : r, civ); sys.bonuses = [...c.home.bonuses]; sys.civ = civ; sys.home = civ;
    // a home too small to live on gets one more world, before the starts are compared
    if (basePop(c, sys) < 100) sys.planets = [...sys.planets, { size: 'Medium', type: c.homeType, moons: 0 }];
  };
  const homes: number[] = [];
  for (let e = 0; e < NE; e++) { install(systems[e], e); homes.push(e); }
  // each empire's named neighbours, with a world it can live on
  extras.flatMap((ids, e) => ids.map(id => [id, e])).forEach(([id, e], k) => {
    const s = systems[id];
    s.name = extraNames[k]; s.star = 'Yellow'; s.bonuses = []; s.planets = randomPlanets(rng(mix(CANON_SEED, 1000 + k)), s.star);
    if (basePop(CIVS[e], s) < 100) s.planets = [...s.planets, { size: 'Medium', type: CIVS[e].homeType, moons: 0 }];
  });
  // minor races, weighted toward the home quadrants
  const pool = CIVS.map((_, i) => i).filter(i => !CIVS[i].empire && CIVS[i].type !== 'Empire' && !canonMinors.includes(i));
  const weight = pool.map(i => gal.homeQuadrants.includes(CIVS[i].quadrant) ? gal.homeQuadrantWeight : 1);
  const free = systems.filter(s => s.id >= named && homes.every(e => cheb(systems[e].x, systems[e].y, s.x, s.y) >= 3)).map(s => s.id);
  // wormholes are placed first, so that crowding minor races cannot push them off a small map
  const links: number[][] = [];
  for (let i = 0; i < gal.wormholePairs && free.length > 1; i++) {
    const a = free.splice(r(free.length), 1)[0];
    const far = free.filter(b => cheb(systems[a].x, systems[a].y, systems[b].x, systems[b].y) > w / 3);
    if (!far.length) continue;
    const b = far[r(far.length)]; free.splice(free.indexOf(b), 1);
    for (const s of [systems[a], systems[b]]) { s.star = 'Wormhole'; s.planets = []; s.bonuses = []; }
    links.push([systems[a].y * w + systems[a].x, systems[b].y * w + systems[b].x]);
  }
  const minors: { civ: number; sys: number }[] = [];
  canonMinors.forEach((civ, k) => { const sys = named - canonMinors.length + k; install(systems[sys], civ); minors.push({ civ, sys }); });
  // a small map has no room for them all
  // a small map has no room for them all
  const count = Math.min(minorCount, minors.length + free.length);
  while (minors.length < count && pool.length) {
    const k = Number(weighted(r, pool.map((_, i) => String(i)), weight));
    const civ = pool[k]; pool.splice(k, 1); weight.splice(k, 1);
    const sys = free.splice(r(free.length), 1)[0];
    install(systems[sys], civ);
    minors.push({ civ, sys });
  }
  const unstable = links.map((_, i) => i).filter(() => r(100) < gal.unstablePct);
  return { systems, homes, minors, links, unstable, extras, fixed: new Set(Array.from({ length: canon ? named : 0 }, (_, i) => i)) };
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

/**
 * RULES-GAP: home layouts differ too much for regeneration alone to reach the fairness limit, so worlds are added
 * near poor starts, and taken from near rich ones where an addition would help a rich neighbour too.
 */
function even(g: Galaxy, r: Rand) {
  for (let k = 0; k < 400; k++) {
    const v = startWorth(g.systems, g.homes);
    if (spread(v) <= R.galaxy.fairPct) return;
    const e = v.indexOf(Math.min(...v)), top = v.indexOf(Math.max(...v)), home = g.systems[g.homes[e]];
    const reaches = (s: System, o: number) => cheb(s.x, s.y, g.systems[g.homes[o]].x, g.systems[g.homes[o]].y) <= R.galaxy.fairRadius;
    const near = g.systems.filter(s => s.civ < 0 && !g.fixed.has(s.id) && s.star !== 'Wormhole' && s.planets.length < 10 && reaches(s, e));
    const helps = (s: System) => v.reduce((n, worth, o) => n + (o !== e && worth > v[e] && reaches(s, o) ? 1 : 0), 0);
    const least = Math.min(...near.map(helps)), own = near.filter(s => helps(s) === least);
    if (least > 0) {
      const thin = g.systems.filter(s => s.civ < 0 && !g.fixed.has(s.id) && s.planets.length > 0 && reaches(s, top) && !reaches(s, e));
      if (thin.length) { const s = thin[r(thin.length)]; s.planets = s.planets.slice(0, -1); continue; }
    }
    const need = Math.max(...v) * (100 - R.galaxy.fairPct) / 100 - v[e];
    const size = need >= 120 ? 'Large' : need >= 60 ? 'Medium' : 'Small';
    const target = own.length ? own[r(own.length)] : home;
    target.planets = [...target.planets, { size, type: CIVS[e].homeType, moons: 0 }];
  }
}

/** The outposts a late start already has: in its own part of space, where the most systems are in reach. */
function outposts(S: State, closest: (s: { x: number; y: number }, e: number) => boolean, near: (s: { x: number; y: number }, e: number) => number) {
  const [least, most] = R.galaxy.outpostFromHome;
  for (let e = 0; e < NE; e++) {
    const want = R.setup.levels[S.setup.levels[e]].outposts ?? 0, d = want ? stationDesign(S, e, 'Outpost') : undefined;
    if (d === undefined) continue;
    const sites: { x: number; y: number; worth: number }[] = [];
    for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) {
      const p = { x, y };
      if (S.cells[y * S.w + x] < 0 && near(p, e) >= least && near(p, e) <= most && closest(p, e))
        sites.push({ x, y, worth: S.systems.filter(s => s.owner < 0 && cheb(s.x, s.y, x, y) <= least).length });
    }
    sites.sort((a, b) => b.worth - a.worth || a.y - b.y || a.x - b.x);
    const taken: { x: number; y: number }[] = [];
    for (const p of sites) {
      if (taken.length >= want) break;
      if (taken.some(t => cheb(t.x, t.y, p.x, p.y) < least)) continue;
      taken.push(p);
      S.outposts.push({ id: S.nextId++, owner: e, x: p.x, y: p.y, d, hull: ITEMS[d].hull! });
    }
  }
}

export type NewGame = {
  seed?: number; size?: string; map?: string; shape?: string; minorRaces?: string; difficulty?: string; events?: boolean; combat?: string; victory?: string;
  /** Civilization Level: one for every empire, or one each. */
  level?: string | string[];
  /** The empire a single player takes. `humans` names several. */
  empire?: number; humans?: number[];
  /** 0 or false is no limit; true takes the usual one. */
  turnLimit?: number | boolean;
};

export function newGame(opts: NewGame = {}): State {
  const D = R.setup.defaults;
  const seed = opts.seed ?? 1, size = opts.size ?? D.size;
  const level = opts.level ?? D.level;
  const setup: Setup = {
    // a small map is too crowded to hold the canon layout and still start the empires evenly
    map: R.galaxy.canon.sizes.includes(size) ? opts.map ?? D.map : 'Random', shape: opts.shape ?? D.shape, minorRaces: opts.minorRaces ?? D.minorRaces, difficulty: opts.difficulty ?? D.difficulty,
    events: opts.events ?? D.events, combat: opts.combat ?? D.combat, victory: opts.victory ?? D.victory,
    levels: Array.from({ length: NE }, (_, e) => typeof level === 'string' ? level : level[e] ?? D.level)
  };
  const known = (ok: boolean, what: string) => { if (!ok) throw new Error(`unknown ${what}`); };
  known(Object.hasOwn(R.sizes, size), 'galaxy size');
  known(R.galaxy.maps.includes(opts.map ?? D.map), 'galaxy map');
  known(Object.hasOwn(R.setup.shapes, setup.shape), 'galaxy shape');
  known(Object.hasOwn(R.setup.minorRaces, setup.minorRaces), 'number of minor races');
  known(Object.hasOwn(R.setup.difficulty, setup.difficulty), 'difficulty');
  known(R.setup.combat.includes(setup.combat), 'combat setting');
  known(R.setup.victory.includes(setup.victory), 'victory condition');
  known(setup.levels.every(l => Object.hasOwn(R.setup.levels, l)), 'civilization level');
  const [w, h] = R.sizes[size];
  // each attempt is evened out; the first fair one is taken, else the fairest
  let best: Galaxy | null = null, bestGap = 101;
  for (let k = 0; k < R.galaxy.fairTries && bestGap > R.galaxy.fairPct; k++) {
    const g = attempt(mix(seed, k, 1), w, h, setup.shape, R.setup.minorRaces[setup.minorRaces], setup.map!);
    even(g, rng(mix(seed, k, 99)));
    const gap = spread(startWorth(g.systems, g.homes));
    if (gap < bestGap) { best = g; bestGap = gap; }
  }
  const g = best!;
  const S: State = {
    v: R.version, seed, size, w, h, turn: 1, turnLimit: opts.turnLimit === true ? R.victory.turnLimit : Number(opts.turnLimit ?? 0), supplyVer: 1, nextId: 1,
    rand: { map: mix(seed, 2), combat: mix(seed, 3), ai: mix(seed, 4), events: mix(seed, 5) },
    cells: Array(w * h).fill(-1), links: g.links, unstable: g.unstable, systems: g.systems, empires: [], minors: [], fleets: [], outposts: [],
    rel: {}, memories: [], proposals: [], humans: opts.humans ?? (opts.empire === undefined ? [] : [opts.empire]), log: [], stats: { battles: 0, rejected: 0 }, winner: null, playOn: false, setup, blocks: []
  };
  for (const s of S.systems) S.cells[s.y * w + s.x] = s.id;
  const eco = R.economy;
  const populate = (s: System, p: number, civ: number, pct: number, developed = false) => {
    const c = CIVS[civ], levels = p < NE ? S.empires[p].level : startLevels();
    let max = 0;
    for (const pl of s.planets) max += planetMax(c, pl);
    if (max < 100) { s.planets = [...s.planets, { size: 'Medium', type: c.homeType, moons: 0 }]; max += planetMax(c, s.planets[s.planets.length - 1]); }
    s.owner = p; s.pop = Math.min(max, Math.floor(max * pct * (100 + aiPct(S, p)) / 10000)); s.morale = moraleBase(S, p); s.food = s.pop * 2;
    s.fac = eco.startFacilities.slice(); s.fac[0] = Math.ceil(s.pop / 25) + 1;
    for (let cat = 0; cat < NC; cat++) s.tier[cat] = bestTier(S, p, cat);
    const workers = Math.floor(s.pop / eco.popPerWorker);
    if (developed) {
      // fully developed: a facility for every worker, industry first
      const spare = Math.max(0, workers - s.fac[0]);
      s.fac[2] = Math.max(s.fac[2], 4);
      s.fac[3] = Math.max(s.fac[3], Math.floor(spare * 3 / 10));
      s.fac[1] = Math.max(s.fac[1], spare - s.fac[2] - s.fac[3] - s.fac[4]);
    }
    s.work[0] = Math.min(workers, Math.ceil(s.pop / 25));
    s.work[2] = Math.min(workers - s.work[0], 3);
    s.work[1] = Math.min(workers - s.work[0] - s.work[2], s.fac[1]);
    s.work[3] = Math.max(0, Math.min(workers - s.work[0] - s.work[2] - s.work[1], s.fac[3]));
    const yard = c.tree.yards.find(i => G.items[i].tech.every((v: number, f: number) => levels[f] >= v));
    if (yard !== undefined) s.built.push(yard);
    s.built.push(G.items.findIndex((it: { key: string }) => it.key === R.homeRefinery));
  };
  for (let m = 0; m < g.minors.length; m++) S.minors.push({ civ: g.minors[m].civ, sys: g.minors[m].sys, member: -1, subjugated: false });
  for (let e = 0; e < NE; e++) {
    const L = R.setup.levels[setup.levels[e]];
    S.empires.push({ id: e, alive: true, credits: 0, res: Array(6).fill(0), level: startLevels(setup.levels[e]), sliders: Array(6).fill(10),
      charted: Array(w * h).fill(0), known: Array(S.systems.length).fill(-2), knownPop: Array(S.systems.length).fill(0), tactics: null, deadly: [],
      homeLost: false, security: 100, securityLock: false, ops: [], peace: 0, broke: false,
      trust: R.diplomacy.startTrust, agents: Array.from({ length: NE }, () => ({ kind: 'General' as const })), seen: Array.from({ length: NE }, () => ({})), reports: [], frame: null, memo: { posture: 'expand', fronts: [] }, income: 0, trade: 0 });
    S.empires[e].credits = Math.floor((L.credits ?? eco.startCredits) * (100 + aiPct(S, e)) / 100);
  }
  // every home is settled before any empire takes further systems
  for (let e = 0; e < NE; e++) {
    const s = S.systems[g.homes[e]];
    populate(s, e, e, R.setup.levels[setup.levels[e]].developed ? 100 : eco.startPopPct, R.setup.levels[setup.levels[e]].developed);
    s.focus = 'industry';
  }
  const near = (s: { x: number; y: number }, k: number) => cheb(s.x, s.y, S.systems[g.homes[k]].x, S.systems[g.homes[k]].y);
  const closest = (s: { x: number; y: number }, e: number) => g.homes.every((_, k) => k === e || near(s, k) > near(s, e));
  // later periods start with races already in the fold: the nearest of an empire's own neighbours, taken in turns
  const claimed = new Map<number, number>(), got: number[] = Array(NE).fill(0);
  for (let turn = 0; turn < Math.max(...setup.levels.map(l => R.setup.levels[l].races ?? 0)); turn++) for (let e = 0; e < NE; e++) {
    if (turn >= (R.setup.levels[setup.levels[e]].races ?? 0)) continue;
    const i = S.minors.map((m, k) => ({ k, s: S.systems[m.sys] })).filter(x => !claimed.has(x.k) && near(x.s, e) <= R.galaxy.raceRadius && closest(x.s, e))
      .sort((a, b) => near(a.s, e) - near(b.s, e) || a.k - b.k)[0]?.k;
    if (i === undefined) continue;
    claimed.set(i, e); got[e]++;
    const m = S.minors[i], s = S.systems[m.sys], subjugated = !!R.galaxy.conqueredAtStart[CIVS[e].key]?.includes(CIVS[m.civ].key);
    populate(s, e, m.civ, eco.minorPopPct); s.focus = 'industry';
    if (subjugated) m.subjugated = true; else m.member = e;
    relMake(S, e, NE + i).s = subjugated ? SUBJUGATED : MEMBERSHIP;
  }
  // further worlds are handed out in turns, the nearest good ones first; an empire whose own part of space is full looks further
  const free = (s: System) => s.civ < 0 && s.owner < 0 && s.star !== 'Wormhole';
  const wanted = setup.levels.map((l, e) => R.setup.levels[l].systems - 1 + (R.setup.levels[l].races ?? 0) - got[e]);
  const prefer = (e: number) => [...g.extras[e].map(id => S.systems[id]), ...S.systems.filter(s => !g.extras.some(x => x.includes(s.id)))
    .sort((a, b) => Number(!closest(a, e)) - Number(!closest(b, e)) || Number(!basePop(CIVS[e], a)) - Number(!basePop(CIVS[e], b)) || near(a, e) - near(b, e) || basePop(CIVS[e], b) - basePop(CIVS[e], a) || a.id - b.id)];
  const order = g.homes.map((_, e) => prefer(e));
  for (let turn = 0; turn < Math.max(...wanted); turn++) for (let e = 0; e < NE; e++) {
    if (turn >= wanted[e]) continue;
    const s = order[e].find(free);
    if (s) { populate(s, e, e, eco.startPopPct); s.focus = 'industry'; }
  }
  for (let e = 0; e < NE; e++) {
    const L = R.setup.levels[setup.levels[e]], home = S.systems[g.homes[e]];
    const starting = CIVS[e].start![setup.levels[e]];
    for (const d of [...starting, ...(L.moreShips ?? []).map((k: number) => starting[k])]) S.fleets.push({ id: S.nextId++, owner: e, x: home.x, y: home.y, ships: [{ id: S.nextId++, d, hull: G.items[d].hull, xp: 0 }], order: null, cloak: false });
  }
  outposts(S, closest, near);
  S.minors.forEach((m, i) => { if (claimed.has(i)) return; populate(S.systems[m.sys], NE + i, m.civ, eco.minorPopPct); S.systems[m.sys].focus = 'defense'; });
  for (let a = 0; a < NE; a++) relMake(S, a, a).s = NEUTRAL;
  return S;
}
