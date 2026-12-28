import { ITEMS, R, NC } from './data.ts';
import { cell, cheb, civOf, localBonus, cloakOf, fleetSpeed, markSquare, neighbors, pathMap, setOwner, supply, sysAt, bestTier, basePop, available, WAR, status } from './state.ts';
import { event } from './morale.ts';
import { contact } from './diplomacy.ts';
import type { State, Fleet, Power } from './types.ts';

export type Sight = { seen: Uint8Array; scan: Uint8Array };
/** What a power can observe now: a map of seen cells and the best scan power covering each. */
export function sight(S: State, p: Power): Sight {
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
/** Records charted sectors, last-known owners and first contacts. */
export function look(S: State) {
  for (const E of S.empires) {
    if (!E.alive) continue;
    const v = sight(S, E.id);
    for (let c = 0; c < v.seen.length; c++) if (v.seen[c]) E.charted[c] = 1;
    for (const s of S.systems) if (v.seen[cell(S, s.x, s.y)]) {
      E.known[s.id] = s.owner; E.knownPop[s.id] = s.pop;
      if (s.owner >= 0) contact(S, E.id, s.owner);
    }
    for (const f of S.fleets) if (f.owner !== E.id && visibleFleet(S, f, v)) contact(S, E.id, f.owner);
  }
}

function exploreTarget(S: State, f: Fleet): number {
  const E = S.empires[f.owner], sup = supply(S, f.owner);
  let best = -1, bd = 1e9;
  for (let c = 0; c < sup.length; c++) {
    if (!sup[c] || E.charted[c]) continue;
    const x = c % S.w, y = (c - x) / S.w;
    const d = cheb(f.x, f.y, x, y) * 16 + ((c * 7919 + f.id * 131) % 16);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/** Moves a fleet up to its speed toward dest, inside supply. False when dest cannot be reached. */
function travel(S: State, f: Fleet, dest: number): boolean {
  let at = cell(S, f.x, f.y);
  if (at === dest) return true;
  const sup = supply(S, f.owner);
  if (!sup[dest]) return false;
  const tx = dest % S.w, ty = Math.floor(dest / S.w), nb: number[] = [];
  // the straight line usually stays in supply; only search when it does not
  let straight = true;
  for (let x = f.x, y = f.y; x !== tx || y !== ty;) { x += Math.sign(tx - x); y += Math.sign(ty - y); if (!sup[y * S.w + x]) { straight = false; break; } }
  const d = straight ? null : pathMap(S, f.owner, dest);
  for (let step = fleetSpeed(f); step > 0 && at !== dest; step--) {
    let best = -1, score = 1e9;
    if (!d) best = cell(S, f.x + Math.sign(tx - f.x), f.y + Math.sign(ty - f.y));
    else for (const n of neighbors(S, at, nb)) {
      // a fleet cut off from supply may head straight back into it
      const x = n % S.w, y = (n - x) / S.w;
      const v = d[at] < 0 ? (d[n] >= 0 ? d[n] : 10000 + cheb(x, y, dest % S.w, Math.floor(dest / S.w))) : d[n];
      if (v < 0) continue;
      const tie = v * 4096 + Math.abs(x - dest % S.w) + Math.abs(y - Math.floor(dest / S.w));
      if (tie < score) { score = tie; best = n; }
    }
    if (best < 0) return false;
    at = best;
    f.x = at % S.w; f.y = (at - f.x) / S.w;
    // hostile ships stop a fleet that runs into them
    if (S.fleets.some(o => o.x === f.x && o.y === f.y && status(S, f.owner, o.owner) === WAR && o.owner !== f.owner)) break;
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
  sys.morale = civ.moraleBase; sys.food = sys.pop * 2; sys.focus = 'industry';
  sys.fac = R.economy.colonyFacilities.slice();
  for (let c = 0; c < NC; c++) sys.tier[c] = bestTier(S, f.owner, c);
  const w = Math.floor(sys.pop / R.economy.popPerWorker);
  sys.work = [Math.min(w, sys.fac[0]), Math.max(0, Math.min(w - sys.fac[0], sys.fac[1])), 0, 0, 0];
  S.log.push({ e: f.owner, k: 'colony', at: sys.id });
  event(S, f.owner, 'colonize');
}

/** Construction ships work on site until the outpost is paid for. */
function station(S: State, f: Fleet) {
  const o = f.order!;
  const d = civOf(S, f.owner).tree.stations.find(i => available(S, f.owner).has(i));
  const workers = f.ships.reduce((a, s) => a + (ITEMS[s.d].role === 'Construction' ? ITEMS[s.d].work! : 0), 0);
  if (d === undefined || !workers || S.outposts.some(p => p.x === f.x && p.y === f.y)) { f.order = null; return; }
  o.work = (o.work ?? 0) + workers;
  if (o.work >= ITEMS[d].cost) {
    S.outposts.push({ id: S.nextId++, owner: f.owner, x: f.x, y: f.y, d, hull: ITEMS[d].hull! });
    f.ships.splice(f.ships.findIndex(s => ITEMS[s.d].role === 'Construction'), 1);
    f.order = null; S.supplyVer++;
    S.log.push({ e: f.owner, k: 'outpost', at: -1 });
  }
}

export function movementPhase(S: State) {
  for (const f of S.fleets) {
    const o = f.order;
    if (!o || !f.ships.length) continue;
    if (o.t === 'explore') {
      let dest = cell(S, o.x, o.y);
      if (dest === cell(S, f.x, f.y) || S.empires[f.owner].charted[dest] || !supply(S, f.owner)[dest]) {
        dest = exploreTarget(S, f);
        if (dest < 0) { f.order = null; continue; }
        o.x = dest % S.w; o.y = (dest - o.x) / S.w;
      }
      if (!travel(S, f, dest)) f.order = null;
      continue;
    }
    if (o.t === 'escort') {
      const lead = S.fleets.find(g => g.id === o.arg && g.owner === f.owner && g.ships.length);
      if (!lead) { f.order = null; continue; }
      o.x = lead.x; o.y = lead.y;
    }
    const dest = cell(S, o.x, o.y);
    if (!travel(S, f, dest)) { f.order = null; continue; }
    if (cell(S, f.x, f.y) !== dest) continue;
    if (o.t === 'move') f.order = null;
    else if (o.t === 'colonize') colonize(S, f);
    else if (o.t === 'station') station(S, f);
  }
  S.fleets = S.fleets.filter(f => f.ships.length);
  // ships in a friendly system are repaired
  for (const f of S.fleets) {
    const sys = sysAt(S, f.x, f.y);
    if ((sys && sys.owner === f.owner) || S.outposts.some(p => p.owner === f.owner && p.x === f.x && p.y === f.y))
      for (const s of f.ships) s.hull = Math.min(ITEMS[s.d].hull!, s.hull + Math.ceil(ITEMS[s.d].hull! / 4));
  }
}
