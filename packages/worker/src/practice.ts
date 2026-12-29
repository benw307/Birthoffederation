// Ready-made games for trying a screen without playing up to it. A battle practice is a real game of one turn, in
// which the computer gives no orders. A strategy practice is a short game the computer has played, then arranged so
// there is something to do. Neither is ever saved.
import { newGame, resolveTurn, allAiOrders } from '../../sim/src/index.ts';
import { ITEMS, CIVS, NE, R } from '../../sim/src/data.ts';
import { declareWar, record, recordProposal, remember } from '../../sim/src/diplomacy.ts';
import { look } from '../../sim/src/movement.ts';
import { cell, relMake, setOwner, status, AFFILIATION, FRIENDSHIP, NONAGGRESSION, WAR } from '../../sim/src/state.ts';
import { scores } from './strategy.ts';
import type { State, Order, Fleet } from '../../sim/src/types.ts';
import type { PracticeKind, ScenarioKind } from './protocol.ts';

export type Practice = { S: State; player: number; pending: Order[]; contacts?: number[]; scores?: number[][] };

/** A game the computer has played for a while, handed to the Federation. */
function scenario(kind: ScenarioKind, seed: number): Practice {
  // the canon map and its well-known races need a Medium galaxy
  const player = 0, S = newGame({ seed, humans: [], size: 'Medium', map: 'Canon', events: false, combat: 'Automatic' });
  const rows: number[][] = [scores(S)];
  for (let t = 0; t < 60 && !S.winner && S.empires[player].alive; t++) { resolveTurn(S, allAiOrders(S)); rows.push(scores(S)); }
  S.winner = null; S.humans = [player]; S.setup.combat = 'Automatic';
  const E = S.empires[player], rivals = S.empires.filter(o => o.alive && o.id !== player).map(o => o.id);
  const meet = (p: number, s: number) => {
    const r = relMake(S, player, p);
    r.s = s; r.until = 0; delete r.pact;
    const id = p < NE ? S.systems.findIndex(x => x.home === p) : S.minors[p - NE].sys, sys = S.systems[id];
    E.known[id] = sys.owner; E.knownPop[id] = sys.pop; E.charted[cell(S, sys.x, sys.y)] = 1;
  };
  E.credits = Math.max(E.credits, 6000);
  if (kind === 'diplomacy') {
    const [a, b, c, d] = rivals;
    [a, b, c, d].forEach((p, i) => { if (p !== undefined) meet(p, [NONAGGRESSION, FRIENDSHIP, 2, WAR][i]); });
    // only three races are met, two of them well-known ones, so that there are others still to find
    const famous = (R.galaxy.canon.minors as [string, number, number][]).map(([key]) => key);
    const rank = (civ: number) => { const i = famous.indexOf(CIVS[civ].key); return i < 0 ? famous.length : i; };
    const free = S.minors.map((m, i) => [NE + i, m] as const).filter(([, m]) => !m.subjugated && m.member < 0).sort((a, b) => rank(a[1].civ) - rank(b[1].civ));
    const minors = [free[0], free[1], free.find(([, m]) => rank(m.civ) === famous.length)].filter(x => !!x).map(([p]) => p);
    S.minors.forEach((_, i) => { delete S.rel[`${player}:${NE + i}`]; });
    // nobody else has a tie with them that would stand in the way
    for (const p of minors) for (let e = 1; e < NE; e++) delete S.rel[`${e}:${p}`];
    minors.forEach((p, i) => meet(p, i === 0 ? AFFILIATION : 2));
    // the first race is nearly ready to join, so the path to Membership can be walked here
    if (minors[0] !== undefined) { relMake(S, player, minors[0]).gift = 500; for (let k = 0; k < 6; k++) remember(S, minors[0], player, 'GaveGift'); for (let k = 0; k < 6; k++) remember(S, minors[0], player, 'AcceptedTreaty'); }
    if (a !== undefined) for (let k = 0; k < 4; k++) remember(S, a, player, 'AcceptedTreaty');
    if (b !== undefined) { const offer = { id: S.nextId++, from: b, to: player, kind: 'affiliation', turn: S.turn - 1, turns: 0 }; S.proposals.push(offer); recordProposal(S, offer, 'proposed'); }
    if (d !== undefined) record(S, { k: 'war', from: d, to: player });
    return { S, player, pending: [], contacts: minors.slice(1, 2), scores: rows };
  }
  if (kind === 'intelligence') {
    rivals.forEach(p => { if (status(S, player, p) !== WAR) meet(p, 2); });
    const home = S.systems.find(x => x.home === player && x.owner === player)!;
    home.fac[4] = 20; home.work[4] = Math.min(20, Math.floor(home.pop / R.economy.popPerWorker)); home.focus = null;
    home.fac[2] = Math.max(home.fac[2], 20);
    E.security = 40; E.securityLock = false;
    E.ops = rivals.flatMap((p, i) => (['espionage', 'sabotage'] as const).map(mode => ({ to: p, mode, weight: i ? 0 : 30 })));
    E.level = E.level.map(l => l + 2);
    if (rivals.length) {
      E.reports.push({ turn: S.turn - 1, source: player, dept: 'General', target: rivals[0], at: -1, k: 'spy:economy', v: 340 }, { turn: S.turn - 1, source: -1, dept: 'General', target: player, at: home.id, k: 'attacked:credits' });
      E.seen[rivals[0]] = { economic: 340, military: 900 };
      E.frame = { victim: rivals[0], turn: S.turn - 1 };
    }
    return { S, player, pending: [], scores: rows };
  }
  // the ending: all but each rival's capital has joined, so ending this turn wins
  rivals.forEach(p => meet(p, status(S, player, p) === WAR ? WAR : 2));
  for (const s of S.systems) if (s.pop > 0 && s.owner !== player && !(s.owner >= 0 && s.owner < NE && s.home === s.owner)) { setOwner(S, s, player); s.focus = 'industry'; }
  // stocked, so the new worlds do not fill the report with hunger
  for (const s of S.systems) if (s.owner === player) s.food = Math.max(s.food, 500);
  if (rivals.length && status(S, player, rivals[0]) !== WAR) declareWar(S, player, rivals[0]);
  // no one is left to attack: ending the turn goes straight to the result
  S.fleets = S.fleets.filter(f => f.owner === player);
  look(S);
  return { S, player, pending: [], scores: rows };
}

const ship = (key: string) => { const i = ITEMS.findIndex(x => x.key === key); if (i < 0) throw new Error(`no item ${key}`); return i; };
function force(S: State, owner: number, x: number, y: number, ships: [string, number][], cloak = false): Fleet {
  const f: Fleet = { id: S.nextId++, owner, x, y, order: null, cloak, ships: ships.flatMap(([key, n]) => Array.from({ length: n }, () => ({ id: S.nextId++, d: ship(key), hull: ITEMS[ship(key)].hull!, xp: 0 }))) };
  S.fleets.push(f);
  return f;
}
const war = (S: State, a: number, b: number) => { relMake(S, a, b).s = WAR; };

export function practiceGame(kind: PracticeKind, seed: number): Practice {
  if (kind === 'diplomacy' || kind === 'intelligence' || kind === 'ending') return scenario(kind, seed);
  const player = kind === 'cloak' ? 2 : 0;
  const S = newGame({ seed, humans: [player], size: 'Small', events: false });
  S.fleets = [];
  const open = S.cells.findIndex((c, i) => c < 0 && i > S.w * 2);
  const x = open % S.w, y = Math.floor(open / S.w), pending: Order[] = [];
  const home = (e: number) => S.systems.find(s => s.home === e)!;
  if (kind === 'fleet') {
    war(S, 0, 1);
    force(S, 0, x, y, [['FED_COMMAND_SHIP_I', 1], ['FED_CRUISER_III', 3], ['FED_DESTROYER_I', 4], ['FED_SCOUT_I', 1]]);
    force(S, 1, x, y, [['KLING_COMMAND_SHIP_I', 1], ['KLING_CRUISER_III', 3], ['KLING_DESTROYER_I', 4], ['KLING_SCOUT_I', 1]]);
  } else if (kind === 'cloak') {
    war(S, 2, 1);
    force(S, 2, x, y, [['ROM_COMMAND_SHIP_I', 1], ['ROM_CRUISER_III', 3], ['ROM_DESTROYER_II', 3]], true);
    force(S, 1, x, y, [['KLING_CRUISER_III', 4], ['KLING_DESTROYER_I', 4]]);
  } else if (kind === 'big') {
    war(S, 0, 1);
    for (let k = 0; k < 3; k++) {
      force(S, 0, x, y, [['FED_COMMAND_SHIP_I', 1], ['FED_STRIKE_CRUISER_I', 2], ['FED_CRUISER_III', 4], ['FED_DESTROYER_I', 5], ['FED_SCOUT_I', 1], ['FED_TRANSPORT_I', 1]]);
      force(S, 1, x, y, [['KLING_COMMAND_SHIP_I', 1], ['KLING_STRIKE_CRUISER_I', 2], ['KLING_CRUISER_III', 4], ['KLING_DESTROYER_I', 6], ['KLING_SCOUT_I', 1]]);
    }
    const d = ship('KLING_OUTPOST_I');
    S.outposts.push({ id: S.nextId++, owner: 1, x, y, d, hull: ITEMS[d].hull! });
  } else if (kind === 'watch') {
    // two other powers fight over the player's home system
    war(S, 1, 2);
    const h = home(0);
    force(S, 1, h.x, h.y, [['KLING_CRUISER_III', 3], ['KLING_DESTROYER_I', 3]]);
    force(S, 2, h.x, h.y, [['ROM_CRUISER_III', 3], ['ROM_DESTROYER_II', 3]]);
  } else {
    war(S, 0, 1);
    const target = home(1), battery = CIVS[1].key === 'KLINGONS' ? ship('KLING_ORBITAL_BATTERY_I') : ship('FED_ORBITAL_BATTERY_I');
    setOwner(S, target, 1);
    target.batteries = [battery, battery];
    // enough workers on energy to power them
    const staff = Math.floor(target.pop / R.economy.popPerWorker), power = Math.min(staff, 6);
    target.fac[2] = Math.max(target.fac[2], power);
    target.work = [staff - power, 0, power, 0, 0];
    target.fac[0] = Math.max(target.fac[0], staff - power);
    target.focus = null;
    const f = force(S, 0, target.x, target.y, [['FED_COMMAND_SHIP_I', 1], ['FED_CRUISER_III', 4], ['FED_TRANSPORT_I', 10], ['FED_SCOUT_I', 1]]);
    // the player gives the attack order on the Attack System screen
    f.avoid = false;
  }
  S.supplyVer++;
  // the player has seen the ground the battle is on
  for (const f of S.fleets) S.empires[player].charted[cell(S, f.x, f.y)] = 1;
  return { S, player, pending };
}
