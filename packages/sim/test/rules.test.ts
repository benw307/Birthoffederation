import { test, assert } from 'vitest';
import { newGame, resolveTurn, allAiOrders, check, hash, legal, forecast, intelChance, startBattle, previewBattles, aiOrders, EVENTS } from '../src/index.ts';
import type { State, System } from '../src/index.ts';
import { apply } from '../src/orders.ts';
import { accept, declareWar, expireTreaties } from '../src/diplomacy.ts';
import { moralePhase, loseCapital } from '../src/morale.ts';
import { intelligencePhase, attempts } from '../src/intel.ts';
import { eventsPhase } from '../src/events.ts';
import { productionPhase } from '../src/economy.ts';
import { look } from '../src/movement.ts';
import { CIVS, ITEMS, NE, R, G, TAB } from '../src/data.ts';
import { available, relMake, status, cell, cheb, canBuildItem, output, pickYard, itemCost, bestTier, setOwner, maxPop, WAR, NEUTRAL, NONAGGRESSION, ALLIANCE } from '../src/state.ts';

const home = (S: State, e: number) => S.systems.find(s => s.owner === e)!;
const play = (S: State, turns: number) => { for (let t = 0; t < turns && !S.winner; t++) resolveTurn(S, allAiOrders(S)); return S; };
/** Hands an empire some more systems, anywhere on the map. */
function grant(S: State, e: number, n: number): System[] {
  const out = S.systems.filter(s => s.owner < 0 && s.planets.length).slice(0, n);
  for (const s of out) { setOwner(S, s, e); s.pop = Math.min(100, Math.max(10, maxPop(S, s))); s.morale = 110; }
  return out;
}

test('a revolt lowers morale only within 4 sectors', () => {
  const S = newGame({ seed: 2, size: 'Large' });
  const rest = grant(S, 0, 60), rebel = rest[0];
  rebel.morale = 0; rebel.unrest = R.morale.revoltTurns - 1;
  const near = rest.slice(1).filter(s => cheb(s.x, s.y, rebel.x, rebel.y) <= R.morale.revoltRadius), far = rest.slice(1).filter(s => cheb(s.x, s.y, rebel.x, rebel.y) > R.morale.revoltRadius);
  assert.ok(near.length && far.length);
  moralePhase(S, new Map(), Array(NE).fill(0));
  assert.strictEqual(rebel.owner, -1);
  for (const s of near) assert.ok(s.causes.some(c => c[0] === 'rebellion'), `near ${s.id}`);
  for (const s of far) assert.ok(!s.causes.some(c => c[0] === 'rebellion'), `far ${s.id}`);
});

test('losing the capital hits the whole empire once', () => {
  const S = newGame({ seed: 2, size: 'Small' }), other = grant(S, 0, 1)[0];
  loseCapital(S, 0);
  const after = other.morale;
  assert.strictEqual(after, 110 + TAB.moraleEvents[0].loseHome);
  loseCapital(S, 0);
  assert.strictEqual(other.morale, after);
});

test('a forecast runs 1,000 battles by default', () => {
  assert.strictEqual(R.battle.forecastRuns, 1000);
  const S = newGame({ seed: 1, humans: [0], size: 'Small' });
  relMake(S, 0, 1).s = WAR;
  const c = S.cells.findIndex(v => v < 0);
  for (const e of [0, 1]) {
    const d = CIVS[e].tree.ships.find(i => ITEMS[i].role === 'FastAttack')!;
    S.fleets.push({ id: S.nextId++, owner: e, x: c % S.w, y: Math.floor(c / S.w), ships: Array.from({ length: 4 }, () => ({ id: S.nextId++, d, hull: ITEMS[d].hull!, xp: 0 })), order: null, cloak: false });
  }
  const battle = startBattle(previewBattles(S, []).state, c)!;
  assert.deepStrictEqual(forecast(battle), forecast(battle, [], 1000));
});

test('intelligence: attempts, chance, effects and tracing', () => {
  assert.strictEqual(attempts(0, 0), 0);
  assert.strictEqual(attempts(9, 10), 0);
  assert.strictEqual(attempts(25, 10), 2);
  assert.strictEqual(attempts(500, 10), 4);
  const S = newGame({ seed: 4, size: 'Small' });
  assert.strictEqual(intelChance(S, 0, 1), 40);
  S.empires[0].level[2] += 3;
  assert.strictEqual(intelChance(S, 0, 1), 64);
  S.empires[0].level[2] += 9;
  assert.strictEqual(intelChance(S, 0, 1), 85);
  assert.strictEqual(intelChance(S, 1, 0), 10);
  relMake(S, 0, 1);
  assert.strictEqual(legal(S, 0, { t: 'intel', security: 50, ops: [{ to: 2, mode: 'sabotage', weight: 50 }] }), false, 'an unknown rival');
  assert.ok(apply(S, 0, { t: 'intel', security: 0, ops: [{ to: 1, mode: 'sabotage', weight: 100 }] }));
  assert.ok(apply(S, 1, { t: 'intel', security: 0, ops: [] }));
  // nobody staffs intelligence at the start
  home(S, 0).fac[4] = 5; home(S, 0).work = [0, 0, 0, 0, 5];
  const before = JSON.stringify(home(S, 1));
  for (let t = 1; t <= 10; t++) { S.turn = t; intelligencePhase(S, new Map()); }
  assert.notStrictEqual(JSON.stringify(home(S, 1)), before);
  assert.ok(S.log.some(l => l.k.startsWith('intel:') && l.e === 1));
  assert.ok(S.memories.some(m => m.a === 1 && m.b === 0 && m.k === 'SabotagedUs'));
});

test('treaties lapse after their term, and a term of 0 lasts', () => {
  const S = newGame({ seed: 1, size: 'Small' });
  S.turn = 10;
  for (const [a, b] of [[0, 1], [2, 3]]) relMake(S, a, b);
  assert.ok(accept(S, { id: 1, from: 0, to: 1, kind: 'nonAggression', turns: 25, turn: 10 }));
  assert.ok(accept(S, { id: 3, from: 2, to: 3, kind: 'alliance', turn: 10 }));
  S.turn = 34; expireTreaties(S);
  assert.strictEqual(status(S, 0, 1), NONAGGRESSION);
  S.turn = 35; expireTreaties(S);
  assert.strictEqual(status(S, 0, 1), NEUTRAL);
  S.turn = 5000; expireTreaties(S);
  assert.strictEqual(status(S, 2, 3), ALLIANCE);
});

test('allies join wars', () => {
  const S = newGame({ seed: 1, size: 'Small' });
  relMake(S, 1, 2).s = ALLIANCE; // defends 1
  relMake(S, 0, 3).s = ALLIANCE; // follows 0
  relMake(S, 1, 4).s = ALLIANCE; relMake(S, 0, 4).s = ALLIANCE; // bound to both
  relMake(S, 0, 1);
  declareWar(S, 0, 1);
  assert.strictEqual(status(S, 2, 0), WAR);
  assert.strictEqual(status(S, 3, 1), WAR);
  assert.strictEqual(status(S, 4, 0), ALLIANCE);
  assert.strictEqual(status(S, 4, 1), ALLIANCE);
});

test('a raid starts a battle without a war, but never against a treaty partner', () => {
  const S = newGame({ seed: 1, size: 'Small' }), target = home(S, 1);
  const d = CIVS[0].tree.ships.find(i => ITEMS[i].role === 'FastAttack')!;
  const raider = { id: S.nextId++, owner: 0, x: target.x, y: target.y, ships: [{ id: S.nextId++, d, hull: ITEMS[d].hull!, xp: 0 }], order: null, cloak: false };
  S.fleets.push(raider);
  S.fleets.push({ id: S.nextId++, owner: 1, x: target.x, y: target.y, ships: [{ id: S.nextId++, d, hull: ITEMS[d].hull!, xp: 0 }], order: null, cloak: false });
  relMake(S, 0, 1);
  const order = { t: 'fleet', fleet: raider.id, order: 'raid', x: target.x, y: target.y } as const;
  relMake(S, 0, 1).s = NONAGGRESSION;
  assert.strictEqual(legal(S, 0, order), false);
  relMake(S, 0, 1).s = NEUTRAL;
  assert.ok(legal(S, 0, order));
  const quiet = resolveTurn(structuredClone(S), []);
  assert.strictEqual(quiet.stats.battles, 0);
  const raided = resolveTurn(S, [[order]]);
  assert.strictEqual(raided.stats.battles, 1);
  assert.notStrictEqual(status(raided, 0, 1), WAR);
  assert.ok(raided.memories.some(m => m.a === 1 && m.b === 0 && m.k === 'AttackedUs'));
  assert.ok(cell(raided, target.x, target.y) >= 0);
});

test('a shipyard builds one ship in each powered slot, up to the slot output', () => {
  const S = newGame({ seed: 1, size: 'Small' }), s = home(S, 0), E = S.empires[0];
  E.level = E.level.map(() => 4);
  const two = CIVS[0].tree.yards.find(i => ITEMS[i].slots === 2)!;
  assert.ok(canBuildItem(S, s, two), 'the home system has the first-class yard it needs');
  assert.strictEqual(pickYard(S, s), two);
  // two ships under construction need two refineries: the second stands in another system
  const refinery = ITEMS.findIndex(it => it.key === R.homeRefinery);
  s.built = [two, refinery];
  grant(S, 0, 1)[0].built = [refinery];
  s.pop = 1000; s.morale = 110; s.fac = [20, 40, 40, 0, 0]; s.work = [20, 40, 40, 0, 0]; s.tier = [3, 3, 3, 0, 0];
  const d = [...available(S, 0)].find(i => ITEMS[i].role === 'Scout')!;
  s.queue = [{ k: 'item', i: d }, { k: 'item', i: d }, { k: 'item', i: d }];
  const out = output(S, s), cap = ITEMS[two].slotOut!;
  assert.strictEqual(out.slots, 2);
  assert.ok(out.industry > cap);
  productionPhase(S, new Map());
  const cost = ITEMS[d].cost;
  if (cost > cap) {
    assert.strictEqual(s.prog, cap);
    assert.strictEqual((s.queue[1] as { p?: number }).p, Math.min(cost, out.industry - cap, cap));
  } else assert.ok(s.queue.length < 3);
  assert.strictEqual((s.queue.at(-1) as { p?: number }).p, undefined, 'no slot for the third');
  // an order cannot set progress
  assert.ok(apply(S, 0, { t: 'queue', sys: s.id, queue: [{ k: 'item', i: d, p: 99999 }] }));
  assert.ok(s.prog <= cap);
});

test('yards and facilities need the step before them', () => {
  const S = newGame({ seed: 1, size: 'Small' }), s = home(S, 0), E = S.empires[0];
  E.level = E.level.map(() => 7);
  s.built = [];
  const yards = CIVS[0].tree.yards;
  assert.ok(!canBuildItem(S, s, yards.find(i => ITEMS[i].slots === 2)!), 'no second-class yard without a first');
  assert.ok(canBuildItem(S, s, yards.find(i => ITEMS[i].slots === 1)!));
  s.tier[1] = 0; s.queue = [{ k: 'up', c: 1 }];
  assert.ok(bestTier(S, 0, 1) > 1);
  s.prog = itemCost(S, s, s.queue[0]);
  productionPhase(S, new Map());
  assert.strictEqual(s.tier[1], 1);
});

test('every building bonus type is active or explained', () => {
  for (const k of Object.keys(G.report.unsupportedBonuses)) assert.ok(R.inactiveBonuses[k], k);
});

test('random events start at turn 20 and use only their own generator', () => {
  assert.strictEqual(EVENTS.length, 18);
  const S = newGame({ seed: 6, size: 'Small' }), others = [S.rand.map, S.rand.combat, S.rand.ai];
  const events = S.rand.events;
  for (S.turn = 1; S.turn < 20; S.turn++) eventsPhase(S);
  assert.strictEqual(S.rand.events, events);
  const seen = new Set<string>();
  grant(S, 0, 3);
  for (S.turn = 20; S.turn < 2000; S.turn++) {
    S.log = [];
    eventsPhase(S);
    for (const l of S.log) seen.add(l.ev!);
    assert.deepStrictEqual(check(S), []);
  }
  assert.strictEqual(seen.size, 18);
  assert.deepStrictEqual([S.rand.map, S.rand.combat, S.rand.ai], others);
});

test('the AI scraps ships it can no longer pay for', () => {
  const S = newGame({ seed: 1, size: 'Small' }), s = home(S, 0), E = S.empires[0];
  const d = [...available(S, 0)].find(i => ITEMS[i].role === 'Scout')!;
  for (let n = 0; n < 12; n++) S.fleets.push({ id: S.nextId++, owner: 0, x: s.x, y: s.y, ships: Array.from({ length: 12 }, () => ({ id: S.nextId++, d, hull: ITEMS[d].hull!, xp: 0 })), order: null, cloak: false });
  E.credits = 0; E.income = 50; look(S);
  const orders = aiOrders(S, 0);
  assert.ok(orders.some(o => o.t === 'scrap'));
  for (const o of orders) assert.ok(apply(S, 0, o), JSON.stringify(o));
});

test('no empire is left with 0-1 systems while at peace with everyone in a late Large game', () => {
  for (const seed of [1, 2, 3]) {
    const S = newGame({ seed, size: 'Large' });
    for (let t = 1; t <= 300 && !S.winner; t++) {
      resolveTurn(S, allAiOrders(S));
      if (t < 100) continue;
      for (const E of S.empires) {
        if (!E.alive || S.systems.filter(s => s.owner === E.id).length > 1) continue;
        assert.ok(S.empires.some(o => status(S, E.id, o.id) === WAR) || S.minors.some((_, i) => status(S, E.id, NE + i) === WAR), `seed ${seed} turn ${t} empire ${E.id}`);
      }
    }
  }
});

test('the same seed and orders give the same hash on a Large game with events and intelligence', () => {
  const a = play(newGame({ seed: 9, size: 'Large' }), 150), b = play(newGame({ seed: 9, size: 'Large' }), 150);
  assert.strictEqual(hash(a), hash(b));
  const c = JSON.parse(JSON.stringify(play(newGame({ seed: 9, size: 'Large' }), 80))) as State;
  assert.strictEqual(hash(play(c, 70)), hash(a));
});
