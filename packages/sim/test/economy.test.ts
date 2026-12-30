import { test, assert } from 'vitest';
import { newGame, legal, check } from '../src/index.ts';
import type { State } from '../src/index.ts';
import { apply } from '../src/orders.ts';
import { foodPhase, productionPhase, tradePhase } from '../src/economy.ts';
import type { Gains } from '../src/economy.ts';
import { movementPhase } from '../src/movement.ts';
import { conquer, liberate } from '../src/combat.ts';
import { unrestPhase } from '../src/morale.ts';
import { CIVS, ITEMS, NE, R, TAB } from '../src/data.ts';
import { available, buyCost, canBuildItem, itemCost, maxPop, moraleLabel, output, refineries, relMake, setOwner, trimWorkers, upkeep, NEUTRAL, MEMBERSHIP, SUBJUGATED, rel } from '../src/state.ts';

const REFINERY = ITEMS.findIndex(it => it.key === R.homeRefinery), GUARD = ITEMS.findIndex(it => it.key === R.countermeasures);
const home = (S: State, e: number) => S.systems.find(s => s.owner === e)!;
function colony(S: State, e: number) {
  const s = S.systems.find(x => x.owner < 0 && x.planets.length && x.home < 0)!;
  setOwner(S, s, e); s.pop = 200; s.morale = 110; s.bonuses = [];
  return s;
}

test('there are eight morale levels', () => {
  assert.deepStrictEqual(TAB.moraleLabels.map((l: [number, string]) => l[1]), ['Rebellious', 'Defiant', 'Disgruntled', 'Apathetic', 'Content', 'Pleased', 'Loyal', 'Fanatic']);
  assert.strictEqual(moraleLabel(175), 'Pleased');
});

test('every homeworld starts with a refinery and a shipyard, and no race is locked out of building ships', () => {
  const S = newGame({ seed: 1, size: 'Large' });
  for (const s of S.systems) {
    if (s.owner < 0) continue;
    assert.ok(s.built.includes(REFINERY), s.name);
    if (s.owner < NE) assert.ok(s.built.some(i => ITEMS[i].kind === 'yard'), s.name);
    // the homeworld may rebuild one without a deposit
    s.built = s.built.filter(i => i !== REFINERY); s.bonuses = [];
    assert.ok(canBuildItem(S, s, REFINERY), s.name);
  }
  const c = colony(S, 0);
  assert.ok(!canBuildItem(S, c, REFINERY), 'no deposit');
  c.bonuses = [R.fuelResource];
  assert.ok(canBuildItem(S, c, REFINERY));
});

test('one refinery lets one ship be under construction, and a bought ship takes it first', () => {
  const S = newGame({ seed: 1, size: 'Small' }), a = home(S, 0), b = colony(S, 0), E = S.empires[0];
  b.built = a.built.filter(i => i !== REFINERY);
  b.fac = [0, 5, 5, 0, 0]; b.work = [0, 5, 5, 0, 0];
  const d = [...available(S, 0)].find(i => ITEMS[i].role === 'Scout')!;
  a.queue = [{ k: 'item', i: d }]; b.queue = [{ k: 'item', i: d }];
  assert.strictEqual(refineries(S, 0), 1);
  assert.ok(output(S, b).yard >= 0 && output(S, b).industry > 0);
  productionPhase(S, new Map());
  assert.ok(a.prog > 0);
  assert.strictEqual(b.prog, 0);
  E.credits = 100000;
  assert.strictEqual(buyCost(S, b), ITEMS[d].cost, 'one credit per industry unit');
  assert.ok(apply(S, 0, { t: 'buy', sys: b.id }));
  assert.ok(!legal(S, 0, { t: 'buy', sys: a.id }), 'the only refinery is spoken for');
  const before = a.prog;
  productionPhase(S, new Map());
  assert.strictEqual(b.queue.length, 0, 'the bought ship is finished');
  assert.strictEqual(a.prog, before);
});

test('an idle system makes trade goods, which a raid takes', () => {
  const S = newGame({ seed: 1, size: 'Small' }), s = home(S, 0);
  s.queue = [];
  const gains: Gains = new Map(), industry = output(S, s).industry;
  productionPhase(S, new Map(), gains);
  assert.strictEqual(gains.get(s.id)!.goods, Math.floor(industry / R.economy.tradeGoodsIndustry));
  S.fleets = [];
  const d = CIVS[1].tree.ships.find(i => ITEMS[i].role === 'FastAttack')!;
  S.fleets.push({ id: S.nextId++, owner: 1, x: s.x, y: s.y, ships: Array.from({ length: 12 }, () => ({ id: S.nextId++, d, hull: ITEMS[d].hull!, xp: 0 })), order: { t: 'raid', x: s.x, y: s.y }, cloak: false });
  relMake(S, 0, 1).s = NEUTRAL;
  for (S.turn = 1; !S.log.some(l => l.k === 'raid'); S.turn++) {
    const mine = S.empires[0].credits = 100000, theirs = S.empires[1].credits;
    const g = new Map([[s.id, { total: 500, goods: 300 }]]);
    tradePhase(S, new Map(), g);
    if (!S.log.some(l => l.k === 'raid')) continue;
    assert.strictEqual(mine - S.empires[0].credits, s.pop + 300);
    assert.strictEqual(S.empires[1].credits - theirs, s.pop + 300);
    assert.strictEqual(g.get(s.id)!.total, 200);
  }
});

test('population supports some ship maintenance free', () => {
  const S = newGame({ seed: 1, size: 'Small' });
  const ships = S.fleets.filter(f => f.owner === 0).flatMap(f => f.ships).reduce((a, x) => a + ITEMS[x.d].maint!, 0);
  const pop = home(S, 0).pop;
  assert.strictEqual(upkeep(S, 0), Math.max(0, ships - Math.floor(pop / 20)));
  S.fleets = [];
  assert.strictEqual(upkeep(S, 0), 0);
});

test('an upgrade costs the difference for every structure', () => {
  const S = newGame({ seed: 1, size: 'Small' }), s = home(S, 0), E = S.empires[0];
  E.level = E.level.map(() => 7);
  const chain = CIVS[0].tree.facilities[1];
  s.tier[1] = 0; s.fac[1] = 7; s.work[1] = 0;
  assert.strictEqual(itemCost(S, s, { k: 'up', c: 1 }), 7 * (ITEMS[chain[1]].cost - ITEMS[chain[0]].cost));
});

test('scrapping a structure refunds half', () => {
  const S = newGame({ seed: 1, size: 'Small' }), s = home(S, 0), E = S.empires[0];
  const n = s.fac[1], cost = ITEMS[CIVS[0].tree.facilities[1][s.tier[1]]].cost, had = E.credits;
  assert.ok(apply(S, 0, { t: 'demolish', sys: s.id, fac: 1 }));
  assert.strictEqual(s.fac[1], n - 1);
  assert.ok(s.work[1] <= s.fac[1]);
  assert.strictEqual(E.credits, had + Math.floor(cost / 2));
  assert.ok(apply(S, 0, { t: 'demolish', sys: s.id, item: REFINERY }));
  assert.strictEqual(E.credits, had + Math.floor(cost / 2) + ITEMS[REFINERY].cost / 2);
  assert.ok(!legal(S, 0, { t: 'demolish', sys: s.id, item: REFINERY }), 'already gone');
  assert.ok(!legal(S, 0, { t: 'demolish', sys: s.id }));
  assert.ok(!legal(S, 0, { t: 'demolish', sys: s.id, fac: 9 }));
  assert.ok(!legal(S, 1, { t: 'demolish', sys: s.id, fac: 1 }), 'another empire');
});

test('unhappy systems riot, countermeasures halve it, contented systems boom', () => {
  const S = newGame({ seed: 1, size: 'Small' }), s = home(S, 0), E = S.empires[0];
  const count = () => s.fac.reduce((a, b) => a + b, 0) + s.built.length;
  const run = (morale: number, guard: boolean) => {
    const seen: Record<string, number> = {};
    for (S.turn = 1; S.turn <= 4000; S.turn++) {
      const T = structuredClone(S), h = T.systems[s.id];
      h.morale = morale;
      if (guard) h.built.push(GUARD);
      const gains = new Map([[s.id, { total: 70, goods: 0 }]]);
      unrestPhase(T, gains);
      const l = T.log.find(l => l.at === s.id);
      if (!l) continue;
      seen[l.k] = (seen[l.k] ?? 0) + 1;
      const now = h.fac.reduce((a, b) => a + b, 0) + h.built.length;
      if (l.k === 'riot') assert.strictEqual(now, count() + (guard ? 1 : 0) - R.morale.unrest.riotStructures);
      if (l.k === 'buildingBoom') assert.strictEqual(now, count() + 1);
      if (l.k === 'economicBoom') assert.strictEqual(T.empires[0].credits, E.credits + 70);
      assert.deepStrictEqual(check(T), []);
    }
    return seen;
  };
  const bare = run(60, false), guarded = run(60, true), happy = run(200, false);
  assert.ok(bare.riot > 160 && bare.riot < 240, `${bare.riot}`);
  assert.ok(guarded.riot > 70 && guarded.riot < 135, `${guarded.riot}`);
  assert.ok(happy.buildingBoom > 50 && happy.economicBoom > 50 && !happy.riot);
  assert.deepStrictEqual(run(110, false), {});
});

test('a conquered system has its farms staffed before anyone goes hungry', () => {
  const S = newGame({ seed: 1, size: 'Medium', humans: [0] });
  const s = S.systems.find(x => x.owner >= NE)!;
  // bombarded almost empty, and a turn passed, so no one is at work
  s.pop = 1; trimWorkers(s); s.food = 0;
  conquer(S, s, 0);
  assert.strictEqual(s.work[0], 1);
  foodPhase(S);
  assert.isAtLeast(s.pop, 10);
});

test('a few million with a farm keep one farmer and recover', () => {
  const S = newGame({ seed: 1, size: 'Small' }), s = colony(S, 0);
  s.pop = 3; s.fac = [1, 0, 0, 0, 0]; s.work = [0, 0, 0, 0, 0]; s.food = 0;
  foodPhase(S);
  assert.deepStrictEqual(s.work, [1, 0, 0, 0, 0]);
  assert.isAbove(s.pop, 3);
  assert.isFalse(legal(S, 0, { t: 'workers', sys: s.id, workers: [0, 1, 0, 0, 0] }));
  assert.deepStrictEqual(check(S), []);
});

test('a colony ship resettles a world of its own, up to the planet limit', () => {
  const S = newGame({ seed: 1, size: 'Small', humans: [0] }), s = colony(S, 0);
  s.pop = 5; s.fac = [4, 0, 0, 0, 0]; s.food = 0;
  const f = S.fleets.find(g => g.owner === 0 && g.ships.some(x => ITEMS[x.d].role === 'Colony'))!;
  f.x = s.x; f.y = s.y;
  const ships = f.ships.length, order = { t: 'fleet', fleet: f.id, order: 'resettle', x: s.x, y: s.y } as const;
  assert.isTrue(legal(S, 0, order));
  apply(S, 0, order);
  movementPhase(S);
  assert.isAtLeast(s.pop, 25);
  assert.isAtMost(s.pop, maxPop(S, s));
  assert.strictEqual(f.ships.length, ships - 1);
  foodPhase(S);
  assert.isAtLeast(s.pop, 25);
  s.pop = maxPop(S, s);
  assert.isFalse(legal(S, 0, order));
});

test('a shipyard without power takes no money for a ship', () => {
  const S = newGame({ seed: 1, size: 'Small', humans: [0] }), s = home(S, 0);
  const ship = [...available(S, 0)].find(i => ITEMS[i].role === 'Colony')!;
  s.queue = [{ k: 'item', i: ship }]; s.prog = 0; S.empires[0].credits = 100000;
  assert.isTrue(legal(S, 0, { t: 'buy', sys: s.id }));
  s.work = s.work.map((n, c) => c === 2 ? 0 : n);
  s.built = s.built.filter(i => !(ITEMS[i].bonus ?? []).some(b => b[0] === 'Energy'));
  assert.isFalse(legal(S, 0, { t: 'buy', sys: s.id }));
});

test('a member world taken by force is conquered, and one that is freed leaves no old ties', () => {
  const S = newGame({ seed: 1, size: 'Medium' });
  const s = S.systems[S.minors[0].sys], race = NE;
  S.minors[0].member = 0; relMake(S, 0, race).s = MEMBERSHIP; setOwner(S, s, 0); s.pop = 100;
  conquer(S, s, 1);
  assert.deepStrictEqual([S.minors[0].member, S.minors[0].subjugated, rel(S, 1, race)!.s, rel(S, 0, race)!.s], [-1, true, SUBJUGATED, NEUTRAL]);
  liberate(S, s, 2);
  assert.strictEqual(s.owner, race);
  assert.strictEqual(rel(S, 1, race)!.s, NEUTRAL);
});

test('a system with a first shipyard can still climb to the best at high tech', () => {
  const S = newGame({ seed: 1, size: 'Small' }), s = home(S, 0);
  S.empires[0].level = S.empires[0].level.map(() => 10);
  const yards = CIVS[0].tree.yards, first = yards.find(i => !ITEMS[i].pre)!;
  s.built = s.built.filter(i => ITEMS[i].kind !== 'yard'); s.built.push(first);
  assert.isTrue(yards.some(i => i !== first && canBuildItem(S, s, i)));
});

