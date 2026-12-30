import { ITEMS, R, NC } from './data.ts';
import { cell, cheb, civOf, localBonus, cloakOf, fleetSpeed, fleetRange, markSquare, neighbors, pathMap, setOwner, supply, sysAt, bestTier, basePop, hasYard, isEmpire, hostile, canRaid, raidTarget, stationDesign, canTerraform, terraformRate, trainingGround, trainCap, wormholeAt, barred, sharesIntel, blocked, moraleBase, WAR, status, maxPop, workforce } from './state.ts';
import { rankOf } from './battle.ts';
import { event } from './morale.ts';
import { contact } from './diplomacy.ts';
import type { State, Fleet, Power } from './types.ts';

export type Sight = { seen: Uint8Array; scan: Uint8Array };
/** What a power can observe now, with what its allies share: a map of seen cells and the best scan power covering each. */
export function sight(S: State, p: Power): Sight {
  const v = ownSight(S, p);
  for (const o of S.empires) if (o.alive && sharesIntel(S, p, o.id)) join(v, ownSight(S, o.id));
  return v;
}
function join(into: Sight, from: Sight) {
  for (let c = 0; c < into.seen.length; c++) {
    if (from.seen[c]) into.seen[c] = 1;
    if (from.scan[c] > into.scan[c]) into.scan[c] = from.scan[c];
  }
}
function ownSight(S: State, p: Power): Sight {
  const seen = new Uint8Array(S.w * S.h), scan = new Uint8Array(S.w * S.h);
  const add = (x: number, y: number, r: number, power: number) => { markSquare(seen, S.w, S.h, x, y, r); if (power) markSquare(scan, S.w, S.h, x, y, r, power); };
  for (const s of S.systems) if (s.owner === p) {
    let range = 2;
    for (const i of s.built) for (const [t, a] of ITEMS[i].bonus ?? []) if (t === 'ScanRange') range += a;
    add(s.x, s.y, range, Math.floor(2 * (100 + localBonus(S, s, 'PercentAntiCloak')) / 100));
  }
  for (const o of S.outposts) if (o.owner === p) add(o.x, o.y, ITEMS[o.d].sensor!, ITEMS[o.d].scan!);
  for (const f of S.fleets) if (f.owner === p) {
    let r = 1, pw = 0;
    for (const s of f.ships) { r = Math.max(r, ITEMS[s.d].sensor!); pw = Math.max(pw, ITEMS[s.d].scan!); }
    add(f.x, f.y, r, pw);
  }
  return { seen, scan };
}
export function visibleFleet(S: State, f: Fleet, s: Sight): boolean {
  const c = cell(S, f.x, f.y);
  if (!s.seen[c]) return false;
  return !f.cloak || s.scan[c] > Math.min(...f.ships.map(x => cloakOf(S, f.owner, x.d)));
}
/** Records charted sectors, last-known owners and first contacts, and passes charts between allies. */
export function look(S: State) {
  const own = S.empires.map(E => E.alive ? ownSight(S, E.id) : null);
  for (const E of S.empires) {
    const v = own[E.id];
    if (!v) continue;
    for (let c = 0; c < v.seen.length; c++) if (v.seen[c]) E.charted[c] = 1;
    for (const s of S.systems) if (v.seen[cell(S, s.x, s.y)]) {
      E.known[s.id] = s.owner; E.knownPop[s.id] = s.pop;
      if (s.owner >= 0) contact(S, E.id, s.owner);
    }
    // meetings come only from what an empire sees for itself
    for (const f of S.fleets) if (f.owner !== E.id && visibleFleet(S, f, v)) contact(S, E.id, f.owner);
  }
  for (const E of S.empires) {
    if (!E.alive) continue;
    for (const o of S.empires) {
      const v = own[o.id];
      if (!v || !sharesIntel(S, E.id, o.id)) continue;
      for (let c = 0; c < v.seen.length; c++) if (o.charted[c]) E.charted[c] = 1;
      for (const s of S.systems) {
        if (v.seen[cell(S, s.x, s.y)]) { E.known[s.id] = s.owner; E.knownPop[s.id] = s.pop; }
        else if (E.known[s.id] === -2 && o.known[s.id] !== -2) { E.known[s.id] = o.known[s.id]; E.knownPop[s.id] = o.knownPop[s.id]; }
      }
    }
  }
}

/** Moves a fleet up to its speed toward dest, inside its supply. False when dest cannot be reached. */
function travel(S: State, f: Fleet, dest: number): boolean {
  let at = cell(S, f.x, f.y);
  if (at === dest) return true;
  // a fleet that cannot go to warp waits, orders and all
  if (blocked(S, f.owner, 'warp')) return true;
  const range = fleetRange(f), sup = supply(S, f.owner, range), no = barred(S, f.owner);
  if (!sup[dest] || no[dest]) return false;
  const tx = dest % S.w, ty = Math.floor(dest / S.w), nb: number[] = [];
  // the straight line usually stays in supply; only search when it does not
  let straight = true;
  for (let x = f.x, y = f.y; x !== tx || y !== ty;) { x += Math.sign(tx - x); y += Math.sign(ty - y); if (!sup[y * S.w + x] || no[y * S.w + x]) { straight = false; break; } }
  const d = straight ? null : pathMap(S, f.owner, range, dest);
  for (let step = fleetSpeed(f); step > 0 && at !== dest; step--) {
    let best = -1, score = 1e9;
    if (!d) best = cell(S, f.x + Math.sign(tx - f.x), f.y + Math.sign(ty - f.y));
    else for (const n of neighbors(S, at, nb)) {
      // a fleet cut off from supply may head straight back into it
      const x = n % S.w, y = (n - x) / S.w;
      const v = d[at] < 0 ? (d[n] >= 0 ? d[n] : 10000 + cheb(x, y, tx, ty)) : d[n];
      if (v < 0) continue;
      const tie = v * 4096 + Math.abs(x - tx) + Math.abs(y - ty);
      if (tie < score) { score = tie; best = n; }
    }
    if (best < 0) return false;
    at = best;
    f.x = at % S.w; f.y = (at - f.x) / S.w;
    // hostile ships stop a fleet that runs into them, unless it is avoiding a fight
    if (!f.avoid && S.fleets.some(o => o.x === f.x && o.y === f.y && status(S, f.owner, o.owner) === WAR && o.owner !== f.owner)) break;
  }
  return true;
}

function colonize(S: State, f: Fleet) {
  const sys = sysAt(S, f.x, f.y);
  const i = f.ships.findIndex(s => ITEMS[s.d].role === 'Colony');
  f.order = null;
  if (!sys || sys.owner >= 0 || sys.pop > 0 || i < 0) return;
  const civ = civOf(S, f.owner), max = basePop(civ, sys);
  if (max <= 0) return;
  const ship = f.ships.splice(i, 1)[0];
  setOwner(S, sys, f.owner);
  sys.pop = Math.min(max, Math.max(20, ITEMS[ship.d].work!));
  sys.morale = moraleBase(S, f.owner); sys.food = sys.pop * 2; sys.focus = 'industry';
  sys.fac = R.economy.colonyFacilities.slice();
  for (let c = 0; c < NC; c++) sys.tier[c] = bestTier(S, f.owner, c);
  const w = Math.floor(sys.pop / R.economy.popPerWorker);
  sys.work = [Math.min(w, sys.fac[0]), Math.max(0, Math.min(w - sys.fac[0], sys.fac[1])), 0, 0, 0];
  S.log.push({ e: f.owner, k: 'colony', at: sys.id });
  event(S, f.owner, 'colonize');
}

/** A colony ship unloads its people onto one of its owner's worlds that has room for them. */
function resettle(S: State, f: Fleet) {
  const sys = sysAt(S, f.x, f.y), i = f.ships.findIndex(s => ITEMS[s.d].role === 'Colony');
  f.order = null;
  if (!sys || sys.owner !== f.owner || sys.pop <= 0 || i < 0) return;
  const room = maxPop(S, sys) - sys.pop;
  if (room <= 0) return;
  const ship = f.ships.splice(i, 1)[0], people = Math.min(room, Math.max(20, ITEMS[ship.d].work!));
  sys.pop += people;
  // they bring food with them, and those without work take up any free farm before it runs out
  sys.food += people * 2;
  const idle = workforce(sys) - sys.work.reduce((a, b) => a + b, 0);
  sys.work[0] += Math.max(0, Math.min(idle, sys.fac[0] - sys.work[0]));
  S.log.push({ e: f.owner, k: 'resettled', at: sys.id });
}

/** Transports work on site until the outpost or starbase is paid for; one of them becomes part of it. */
function build(S: State, f: Fleet, type: 'Outpost' | 'Starbase') {
  const o = f.order!, d = stationDesign(S, f.owner, type);
  const workers = f.ships.reduce((a, s) => a + (ITEMS[s.d].role === 'Transport' ? ITEMS[s.d].work! : 0), 0);
  const here = S.outposts.find(p => p.x === f.x && p.y === f.y);
  const site = type === 'Outpost' ? !here : !!here && here.owner === f.owner && ITEMS[here.d].type === 'Outpost';
  if (d === undefined || !workers || !site) { f.order = null; return; }
  o.work = (o.work ?? 0) + workers * R.station.workMult;
  if (o.work < ITEMS[d].cost) return;
  if (here) S.outposts.splice(S.outposts.indexOf(here), 1);
  S.outposts.push({ id: S.nextId++, owner: f.owner, x: f.x, y: f.y, d, hull: ITEMS[d].hull! });
  f.ships.splice(f.ships.findIndex(s => ITEMS[s.d].role === 'Transport'), 1);
  f.order = null; S.supplyVer++;
  S.log.push({ e: f.owner, k: type === 'Outpost' ? 'outpost' : 'starbase', at: sysAt(S, f.x, f.y)?.id ?? -1 });
}

function terraform(S: State, f: Fleet) {
  const o = f.order!, sys = sysAt(S, f.x, f.y), k = o.arg!;
  const rate = terraformRate(f);
  if (!sys || !rate || !canTerraform(S, f.owner, sys, k)) { f.order = null; return; }
  const pl = sys.planets[k], done = (pl.tf ?? 0) + rate >= R.terraform.need;
  const next = done ? { size: pl.size, type: civOf(S, f.owner).homeType, moons: pl.moons } : { ...pl, tf: (pl.tf ?? 0) + rate };
  // a new list, never a changed one: population limits are cached by the list
  sys.planets = sys.planets.map((v, i) => i === k ? next : v);
  if (done) { f.order = null; S.log.push({ e: f.owner, k: 'terraformed', at: sys.id }); }
}

function train(S: State, f: Fleet) {
  const sys = sysAt(S, f.x, f.y), cap = trainCap(S, f.owner);
  if (!sys || sys.owner !== f.owner || !trainingGround(sys)) { f.order = null; return; }
  for (const s of f.ships) if (s.xp < cap) s.xp = Math.min(cap, s.xp + R.train.xp);
  if (f.ships.every(s => s.xp >= cap)) f.order = null;
}

/** How many sectors a task force still has to go along the way it would travel now, or null if there is none. */
export function stepsTo(S: State, f: Fleet, dest: number): number | null {
  const at = cell(S, f.x, f.y), range = fleetRange(f), sup = supply(S, f.owner, range), no = barred(S, f.owner);
  if (at === dest) return 0;
  if (!sup[dest] || no[dest]) return null;
  const tx = dest % S.w, ty = Math.floor(dest / S.w);
  for (let x = f.x, y = f.y; x !== tx || y !== ty;) {
    x += Math.sign(tx - x); y += Math.sign(ty - y);
    if (!sup[y * S.w + x] || no[y * S.w + x]) { const d = pathMap(S, f.owner, range, dest)[at]; return d < 0 ? null : d; }
  }
  return cheb(f.x, f.y, tx, ty);
}

/** One turn to the other end. An unstable wormhole destroys the fleet, and its owner remembers. */
function wormhole(S: State, f: Fleet) {
  const w = wormholeAt(S, cell(S, f.x, f.y));
  f.order = null;
  if (!w || !supply(S, f.owner, fleetRange(f))[w.far] || barred(S, f.owner)[w.far]) return;
  if (S.unstable.includes(w.link)) {
    f.ships = [];
    if (isEmpire(f.owner) && !S.empires[f.owner].deadly.includes(w.link)) S.empires[f.owner].deadly.push(w.link);
    S.log.push({ e: f.owner, k: 'wormholeLoss', at: sysAt(S, f.x, f.y)?.id ?? -1 });
    return;
  }
  f.x = w.far % S.w; f.y = (w.far - f.x) / S.w;
}

/** A raider closes to within one sector of its target and stays. */
function approach(S: State, f: Fleet) {
  const o = f.order!, sys = sysAt(S, o.x, o.y);
  if (!sys || !canRaid(S, f.owner, sys.owner)) { f.order = null; return; }
  if (cheb(f.x, f.y, o.x, o.y) <= 1) return;
  const sup = supply(S, f.owner, fleetRange(f));
  let dest = cell(S, o.x, o.y);
  if (!sup[dest]) dest = neighbors(S, dest, []).filter(c => sup[c]).sort((a, b) => cheb(f.x, f.y, a % S.w, Math.floor(a / S.w)) - cheb(f.x, f.y, b % S.w, Math.floor(b / S.w)) || a - b)[0] ?? -1;
  if (dest < 0 || !travel(S, f, dest)) f.order = null;
}

/** Waiting fleets meet hostile or raiding ships they can see and reach this turn. */
function intercept(S: State) {
  const views = new Map<Power, Sight>();
  for (const f of S.fleets) {
    const o = f.order;
    if (o?.t !== 'intercept' || !f.ships.length) continue;
    let view = views.get(f.owner);
    if (!view) views.set(f.owner, view = sight(S, f.owner));
    const sup = supply(S, f.owner, fleetRange(f)), speed = fleetSpeed(f);
    let best: Fleet | null = null, near = 1e9;
    for (const g of S.fleets) {
      if (g.owner === f.owner || !g.ships.length) continue;
      const d = cheb(f.x, f.y, g.x, g.y);
      if (d > speed || d >= near || !sup[cell(S, g.x, g.y)]) continue;
      if (!hostile(S, f.owner, g.owner) && raidTarget(S, g)?.owner !== f.owner) continue;
      if (visibleFleet(S, g, view)) { best = g; near = d; }
    }
    if (best) { travel(S, f, cell(S, best.x, best.y)); o.x = f.x; o.y = f.y; }
  }
}

/** Damaged ships and stations patch themselves up, faster in dock and with better crews. */
function repair(S: State) {
  const C = R.repair, mend = (hull: number, max: number, pct: number) => Math.min(max, hull + Math.ceil(max * pct / 100));
  for (const f of S.fleets) {
    const sys = sysAt(S, f.x, f.y);
    const docked = (sys && sys.owner === f.owner && hasYard(sys)) || S.outposts.some(p => p.owner === f.owner && p.x === f.x && p.y === f.y);
    for (const s of f.ships) s.hull = mend(s.hull, ITEMS[s.d].hull!, (docked ? C.dockPct : C.pct) + rankOf(s.xp) * C.perRank);
  }
  for (const o of S.outposts) o.hull = mend(o.hull, ITEMS[o.d].hull!, C.dockPct);
}

export function movementPhase(S: State) {
  for (const f of S.fleets) {
    const o = f.order;
    if (!o || !f.ships.length || o.t === 'intercept') continue;
    if (o.t === 'wormhole') { wormhole(S, f); continue; }
    if (o.t === 'raid') { approach(S, f); continue; }
    const dest = cell(S, o.x, o.y);
    if (!travel(S, f, dest)) { f.order = null; continue; }
    if (cell(S, f.x, f.y) !== dest) continue;
    if (o.t === 'move') f.order = null;
    else if (o.t === 'colonize') colonize(S, f);
    else if (o.t === 'resettle') resettle(S, f);
    else if (o.t === 'buildOutpost') build(S, f, 'Outpost');
    else if (o.t === 'buildStarbase') build(S, f, 'Starbase');
    else if (o.t === 'terraform') terraform(S, f);
    else if (o.t === 'train') train(S, f);
  }
  intercept(S);
  S.fleets = S.fleets.filter(f => f.ships.length);
  repair(S);
}
