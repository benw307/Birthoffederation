import { test, assert } from 'vitest';
import { newGame, resolveTurn, check, legal } from '../src/index.ts';
import type { State, System, Fleet } from '../src/index.ts';
import { apply } from '../src/orders.ts';
import { upgradePhase, tradePhase } from '../src/economy.ts';
import { movementPhase } from '../src/movement.ts';
import { CIVS, ITEMS, NE, R, TAB } from '../src/data.ts';
import { relMake, cell, cheb, fleetRange, supply, stationDesign, cloakOf, canTerraform, pathMap, WAR, NEUTRAL, AFFILIATION } from '../src/state.ts';

const design = (e: number, role: string) => CIVS[e].tree.ships.filter(i => ITEMS[i].role === role).sort((a, b) => ITEMS[a].cost - ITEMS[b].cost)[0];
const home = (S: State, e: number) => S.systems.find(s => s.owner === e)!;
function fleet(S: State, e: number, x: number, y: number, role: string, n = 1): Fleet {
  const d = design(e, role);
  const f: Fleet = { id: S.nextId++, owner: e, x, y, ships: Array.from({ length: n }, () => ({ id: S.nextId++, d, hull: ITEMS[d].hull!, xp: 0 })), order: null, cloak: false };
  S.fleets.push(f);
  return f;
}
const order = (S: State, f: Fleet, t: string, x = f.x, y = f.y, arg?: number) => apply(S, f.owner, { t: 'fleet', fleet: f.id, order: t, x, y, ...(arg === undefined ? {} : { arg }) });
/** A game with no starting fleets and an empty sector next to the Federation home. */
function quiet() {
  const S = newGame({ seed: 1, size: 'Small' });
  S.fleets = [];
  const h = home(S, 0);
  let spot = { x: 0, y: 0 };
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const x = h.x + dx, y = h.y + dy;
    if (x >= 0 && y >= 0 && x < S.w && y < S.h && S.cells[cell(S, x, y)] < 0) spot = { x, y };
  }
  return { S, h, spot };
}

test('there are no construction, science or medical designs, and every ship has a type', () => {
  for (const c of CIVS) for (const i of c.tree.ships) assert.ok(ITEMS[i].type, `${c.key} ${ITEMS[i].key}`);
  for (let e = 0; e < NE; e++) assert.deepStrictEqual([...new Set(CIVS[e].tree.stations.map(i => ITEMS[i].type))].sort(), ['Outpost', 'Starbase']);
});

test('range goes by ship type and a task force takes its shortest', () => {
  const { S, h } = quiet();
  const f = fleet(S, 0, h.x, h.y, 'Scout');
  assert.strictEqual(fleetRange(f), 6);
  f.ships.push(...fleet(S, 0, h.x, h.y, 'FastAttack').ships);
  assert.strictEqual(fleetRange(f), 4);
  f.ships.push(...fleet(S, 0, h.x, h.y, 'Command').ships);
  assert.strictEqual(fleetRange(f), 3);
  const count = (r: number) => supply(S, 0, r).reduce((a, v) => a + v, 0);
  assert.ok(count(3) < count(4) && count(4) < count(6));
});

test('a partner\'s shipyard extends supply', () => {
  const { S } = quiet(), other = home(S, 1);
  relMake(S, 0, 1);
  const before = supply(S, 0, 3)[cell(S, other.x, other.y)];
  relMake(S, 0, 1).s = AFFILIATION;
  S.supplyVer++;
  assert.strictEqual(before, 0);
  assert.strictEqual(supply(S, 0, 3)[cell(S, other.x, other.y)], 1);
});

test('a transport builds an outpost in 4 to 6 turns, then another makes it a starbase', () => {
  const { S, spot } = quiet();
  S.empires[0].level = S.empires[0].level.map(() => 1);
  const f = fleet(S, 0, spot.x, spot.y, 'Transport', 2);
  assert.ok(!order(S, f, 'buildStarbase'), 'no outpost yet');
  assert.ok(order(S, f, 'buildOutpost'));
  let turns = 0;
  while (!S.outposts.length && turns < 20) { movementPhase(S); turns++; }
  // two transports work twice as fast
  assert.ok(turns >= 2 && turns <= 3, `${turns}`);
  assert.strictEqual(f.ships.length, 1);
  const d = stationDesign(S, 0, 'Outpost')!;
  assert.ok(Math.ceil(ITEMS[d].cost / (ITEMS[f.ships[0].d].work! * R.station.workMult)) >= 4);
  assert.ok(Math.ceil(ITEMS[d].cost / (ITEMS[f.ships[0].d].work! * R.station.workMult)) <= 6);
  S.empires[0].level = S.empires[0].level.map(() => 6);
  assert.strictEqual(ITEMS[stationDesign(S, 0, 'Outpost')!].type, 'Outpost', 'outposts stay buildable');
  assert.ok(order(S, f, 'buildStarbase'));
  for (let t = 0; t < 40 && f.ships.length; t++) movementPhase(S);
  assert.strictEqual(S.outposts.length, 1);
  assert.strictEqual(ITEMS[S.outposts[0].d].type, 'Starbase');
});

test('avoiding and training fleets start no battle unless the other side will', () => {
  const { S, spot } = quiet();
  relMake(S, 0, 1).s = WAR;
  const a = fleet(S, 0, spot.x, spot.y, 'FastAttack'), b = fleet(S, 1, spot.x, spot.y, 'FastAttack');
  a.avoid = true; b.avoid = true;
  assert.strictEqual(resolveTurn(structuredClone(S), []).stats.battles, 0);
  assert.ok(order(S, b, 'engage'));
  assert.ok(!b.avoid);
  assert.strictEqual(resolveTurn(S, []).stats.battles, 1);
});

test('only Enter Wormhole uses a wormhole, and an unstable one is learned by trying', () => {
  const S = newGame({ seed: 1, size: 'Small' });
  const [a, b] = S.links[0], at = (c: number) => ({ x: c % S.w, y: Math.floor(c / S.w) });
  S.fleets = [];
  // supply at both ends
  for (const c of [a, b]) S.outposts.push({ id: S.nextId++, owner: 0, ...at(c), d: CIVS[0].tree.stations[0], hull: ITEMS[CIVS[0].tree.stations[0]].hull! });
  S.supplyVer++;
  const path = pathMap(S, 0, 4, b)[a];
  assert.ok(path < 0 || path >= cheb(at(a).x, at(a).y, at(b).x, at(b).y), 'paths do not step through');
  S.unstable = [];
  const f = fleet(S, 0, at(a).x, at(a).y, 'Scout');
  assert.ok(order(S, f, 'wormhole'));
  movementPhase(S);
  assert.strictEqual(cell(S, f.x, f.y), b);
  S.unstable = [0];
  assert.ok(order(S, f, 'wormhole'));
  movementPhase(S);
  assert.strictEqual(S.fleets.length, 0);
  assert.deepStrictEqual(S.empires[0].deadly, [0]);
  assert.ok(!order(S, fleet(S, 0, at(a).x, at(a).y, 'Scout'), 'wormhole'));
});

test('colony ships terraform a planet to the home type', () => {
  const { S, h } = quiet();
  h.planets = [...h.planets, { size: 'Medium', type: 'Volcanic', moons: 0 }];
  const k = h.planets.length - 1;
  assert.ok(canTerraform(S, 0, h, k));
  const f = fleet(S, 0, h.x, h.y, 'Colony'), list = h.planets;
  assert.ok(order(S, f, 'terraform', h.x, h.y, k));
  for (let t = 0; t < 4; t++) movementPhase(S);
  assert.strictEqual(h.planets[k].tf, 400);
  assert.notStrictEqual(h.planets, list);
  movementPhase(S);
  assert.strictEqual(h.planets[k].type, CIVS[0].homeType);
  assert.strictEqual(f.order, null);
  // a second ship speeds the work
  h.planets = h.planets.map((p, i) => i === k ? { ...p, type: 'Volcanic' } : p);
  f.ships.push(...fleet(S, 0, h.x, h.y, 'Colony').ships);
  assert.ok(order(S, f, 'terraform', h.x, h.y, k));
  movementPhase(S);
  assert.strictEqual(h.planets[k].tf, 150);
});

test('training stops at Elite, and at Legendary for Klingons', () => {
  const S = newGame({ seed: 1, size: 'Small' });
  S.fleets = [];
  const academy = (e: number) => CIVS[e].tree.buildings.find(i => (ITEMS[i].bonus ?? []).some(x => x[0] === 'PercentShipExperience'))!;
  for (const [e, cap] of [[0, TAB.ranks[4] - 1], [1, TAB.ranks[4]]]) {
    const s = home(S, e);
    s.built.push(academy(e));
    const f = fleet(S, e, s.x, s.y, 'FastAttack');
    assert.ok(order(S, f, 'train'));
    for (let t = 0; t < 100; t++) movementPhase(S);
    assert.strictEqual(f.ships[0].xp, cap);
    assert.strictEqual(f.order, null);
  }
});

test('ships upgrade between turns for the difference in cost, keeping damage and queue progress', () => {
  const { S, h } = quiet(), E = S.empires[0];
  const f = fleet(S, 0, h.x, h.y, 'Scout'), old = f.ships[0].d, next = ITEMS[old].ups![0];
  f.ships[0].hull -= 10;
  h.queue = [{ k: 'item', i: old }]; h.prog = 50;
  E.level = ITEMS[next].tech.slice();
  E.credits = 0;
  upgradePhase(S);
  assert.strictEqual(f.ships[0].d, old, 'not without the credits');
  E.credits = 10000;
  upgradePhase(S);
  assert.strictEqual(f.ships[0].d, next);
  assert.strictEqual(E.credits, 10000 - (ITEMS[next].cost - ITEMS[old].cost));
  assert.strictEqual(f.ships[0].hull, ITEMS[next].hull! - 10);
  assert.deepStrictEqual([h.queue[0], h.prog], [{ k: 'item', i: next }, 50]);
});

test('damaged ships repair, faster in dock, and scrapping pays only at home', () => {
  const { S, h, spot } = quiet(), E = S.empires[0];
  const away = fleet(S, 0, spot.x, spot.y, 'FastAttack'), dock = fleet(S, 0, h.x, h.y, 'FastAttack');
  const hull = ITEMS[away.ships[0].d].hull!;
  away.ships[0].hull = dock.ships[0].hull = 1;
  movementPhase(S);
  assert.strictEqual(away.ships[0].hull, 1 + Math.ceil(hull * R.repair.pct / 100));
  assert.strictEqual(dock.ships[0].hull, 1 + Math.ceil(hull * R.repair.dockPct / 100));
  const before = E.credits, d = away.ships[0].d;
  apply(S, 0, { t: 'scrap', fleet: away.id, ship: away.ships[0].id });
  assert.strictEqual(E.credits, before);
  apply(S, 0, { t: 'scrap', fleet: dock.id, ship: dock.ships[0].id });
  assert.strictEqual(E.credits, before + Math.floor(ITEMS[d].cost / 2));
  assert.deepStrictEqual(check(S), []);
});

test('who can cloak goes by ship type', () => {
  const S = newGame({ seed: 1, size: 'Small' }), all = (e: number, role: string) => CIVS[e].tree.ships.filter(i => ITEMS[i].role === role);
  for (const role of ['FastAttack', 'Scout', 'Command']) for (const i of all(2, role)) assert.ok(cloakOf(S, 2, i) > 0);
  for (const role of ['Colony', 'Transport']) for (const i of all(2, role)) assert.strictEqual(cloakOf(S, 2, i), 0);
  for (const i of CIVS[1].tree.ships.filter(i => ['K\'Vort', 'B\'rel'].includes(ITEMS[i].cls?.KLINGONS ?? ''))) assert.ok(cloakOf(S, 1, i) > 0);
  for (const i of all(0, 'Scout')) assert.strictEqual(cloakOf(S, 0, i), 0);
});

test('a waiting fleet intercepts a hostile ship within a turn\'s reach', () => {
  const { S, h } = quiet();
  relMake(S, 0, 1).s = WAR;
  const y = h.y, x = h.x + 1 < S.w ? h.x + 1 : h.x - 1;
  const guard = fleet(S, 0, h.x, h.y, 'FastAttack');
  fleet(S, 1, x, y, 'FastAttack');
  assert.ok(order(S, guard, 'intercept'));
  movementPhase(S);
  assert.deepStrictEqual([guard.x, guard.y, guard.order?.t], [x, y, 'intercept']);
});

test('a raid takes credits and routes, and colony ships cannot raid', () => {
  const { S } = quiet(), target: System = home(S, 1);
  relMake(S, 0, 1).s = NEUTRAL;
  const colony = fleet(S, 0, target.x, target.y, 'Colony');
  assert.ok(!legal(S, 0, { t: 'fleet', fleet: colony.id, order: 'raid', x: target.x, y: target.y }));
  const raider = fleet(S, 0, target.x, target.y, 'Cruiser', 12);
  assert.ok(order(S, raider, 'raid', target.x, target.y));
  S.empires[1].credits = 100000; S.empires[0].credits = 0;
  let taken = 0;
  for (S.turn = 1; S.turn <= 20; S.turn++) { const before = S.empires[1].credits; tradePhase(S, new Map()); taken += before - S.empires[1].credits; }
  assert.ok(taken >= target.pop && taken % target.pop === 0, `${taken}`);
  assert.strictEqual(S.empires[0].credits, taken);
});
