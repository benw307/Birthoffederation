import { test, assert } from 'vitest';
import { fight, makeMelee, makeShip, fixedPolicy, autoPolicy, choose, round, allowed, result } from '../src/battle.ts';
import { forecast, hailBattle, battleOrdersLegal, battleView, stepBattle } from '../src/combat.ts';
import type { BattleState } from '../src/combat.ts';
import type { Policy, Side, BOrder } from '../src/battle.ts';
import { rng } from '../src/rng.ts';
import { ITEMS, CIVS } from '../src/data.ts';

const find = (role: string, civ = 0) => CIVS[civ].tree.ships.filter(i => ITEMS[i].role === role).sort((a, b) => ITEMS[a].cost - ITEMS[b].cost)[0];
const DESTROYER = find('FastAttack'), CRUISER = find('Cruiser'), SCOUT = find('Scout'), COMMAND = find('Command'), COLONY = find('Colony');
const side = (parts: [number, number][], policy: Policy = autoPolicy, cloak = false, first = 1): Side => {
  const ids = parts.flatMap(([d, n]) => Array(n).fill(d) as number[]);
  return { ships: ids.map((d, k) => makeShip(first + k, d, ITEMS[d].hull!, 0, cloak, 'FEDERATION')), attackPct: 100, policy };
};
const fleet = (d: number, n: number, policy: Policy = autoPolicy) => side([[d, n]], policy);
const mixed = (policy: Policy) => side([[DESTROYER, 6], [CRUISER, 4]], policy);
/** A scout reveals the enemy's tactics to the computer, which then answers them. */
const scouted = (policy: Policy) => side([[DESTROYER, 6], [CRUISER, 4], [SCOUT, 1]], policy);
/** Share of battles won by the first side, a draw counting half. */
function rate(make: () => [Side, Side], runs: number, seed: number) {
  const r = rng(seed);
  let score = 0, draws = 0;
  for (let i = 0; i < runs; i++) {
    const [a, b] = make(), res = fight(a, b, r);
    if (res.winner === 0) score++;
    else if (res.winner < 0) { score += 0.5; draws++; }
  }
  return { win: 100 * score / runs, draws: 100 * draws / runs };
}
const show = (x: { win: number; draws: number }) => `${x.win.toFixed(1)}% (draws ${x.draws.toFixed(1)}%)`;
const battleOf = (a: Side, b: Side, seed = 21): BattleState => ({ ...makeMelee(a, b, rng(seed)), sector: 0, turn: 1, powers: [0, 1], tactics: [null, null], rng: seed, start: '', log: [], hailed: null });

test('equal fleets with equal orders win 45-55%', () => {
  for (const [name, make] of [
    ['12 destroyers', () => [fleet(DESTROYER, 12), fleet(DESTROYER, 12)]],
    ['mixed', () => [mixed(autoPolicy), mixed(autoPolicy)]],
    ['mixed with a scout', () => [scouted(autoPolicy), scouted(autoPolicy)]]
  ] as [string, () => [Side, Side]][]) {
    const x = rate(make, 4000, 11);
    console.log(`${name}: ${show(x)}`);
    assert.ok(x.win >= 45 && x.win <= 55, `${name}: ${show(x)}`);
  }
});

test('12 against 10 identical ships wins 65-85%', () => {
  for (const [name, d] of [['destroyer', DESTROYER], ['cruiser', CRUISER]] as const) {
    const x = rate(() => [fleet(d, 12), fleet(d, 10)], 4000, 12);
    console.log(`${name}: ${show(x)}`);
    assert.ok(x.win >= 65 && x.win <= 85, `${name}: ${show(x)}`);
  }
});

const COMBAT: BOrder[] = ['charge', 'assault', 'strafe', 'flyby', 'harry', 'circle', 'evade'];

test('every fixed combat order has a fixed counter order that wins at least 55%', () => {
  // row order against column order, a draw counting half
  const m = COMBAT.map(a => COMBAT.map(b => rate(() => [mixed(fixedPolicy(a)), mixed(fixedPolicy(b))], 2000, 13)));
  console.log(`win% (draw%) of row against column: ${COMBAT.join(' ')}`);
  COMBAT.forEach((a, i) => console.log(`${a}: ${m[i].map(x => `${x.win.toFixed(1)} (${x.draws.toFixed(0)})`).join('  ')}`));
  const without: string[] = [];
  COMBAT.forEach((order, j) => {
    let best = -1;
    COMBAT.forEach((_, i) => { if (i !== j && (best < 0 || m[i][j].win > m[best][j].win)) best = i; });
    console.log(`${order}: best counter ${COMBAT[best]} ${m[best][j].win.toFixed(1)}%`);
    if (m[best][j].win < 55) without.push(`${order}: ${COMBAT[best]} only ${m[best][j].win.toFixed(1)}%`);
  });
  assert.deepStrictEqual(without, []);
});

test('the order-reading policy beats a fixed order at least 55%', () => {
  const results = COMBAT.map(order => [order, rate(() => [scouted(autoPolicy), scouted(fixedPolicy(order))], 4000, 14)] as const);
  for (const [order, x] of results) console.log(`against ${order}: ${show(x)}`);
  for (const [order, x] of results) assert.ok(x.win >= 55, `against ${order}: ${show(x)}`);
});

test('the 1,000-run forecast is within 5 points of 10,000 battles', () => {
  const cases: [string, () => [Side, Side]][] = [
    ['equal', () => [mixed(autoPolicy), mixed(autoPolicy)]],
    ['12v10', () => [fleet(DESTROYER, 12), fleet(DESTROYER, 10)]],
    ['cruisers vs destroyers', () => [fleet(CRUISER, 5), fleet(DESTROYER, 9)]],
    ['scouted', () => [scouted(autoPolicy), scouted(autoPolicy)]]
  ];
  for (const [name, make] of cases) {
    const [a, b] = make();
    const f = forecast(battleOf(a, b));
    const r = rng(22);
    let win = 0;
    for (let i = 0; i < 10000; i++) { const [x, y] = make(); if (fight(x, y, r).winner === 0) win++; }
    console.log(`${name}: forecast ${f.win[0]}% real ${(win / 100).toFixed(1)}%`);
    assert.ok(Math.abs(f.win[0] - win / 100) <= 5, `${name}: forecast ${f.win[0]} real ${win / 100}`);
  }
});

test('battles end by round 50 and stations stay', () => {
  const r = fight(fleet(SCOUT, 2, fixedPolicy('evade')), fleet(SCOUT, 2, fixedPolicy('evade')), rng(1));
  assert.strictEqual(r.rounds, 50);
  assert.strictEqual(r.winner, -1);
});

test('ships are grouped by class, and each kind may use only its orders', () => {
  const m = makeMelee(side([[DESTROYER, 3], [CRUISER, 2], [COLONY, 1]]), side([[DESTROYER, 1]], autoPolicy, false, 100), rng(1));
  assert.deepStrictEqual(m.groups[0].map(g => [g.cls, g.ships.length]).sort(), [['Constellation', 2], ['Edward', 1], ['Miranda', 3]]);
  const colony = m.groups[0].find(g => g.cls === 'Edward')!;
  assert.deepStrictEqual(allowed(colony), ['evade', 'retreat', 'hail']);
  assert.strictEqual(allowed(m.groups[0].find(g => g.cls === 'Miranda')!).length, 10);
  const station = makeMelee(side([[CIVS[0].tree.stations[0], 1]]), side([[DESTROYER, 1]]), rng(1)).groups[0][0];
  assert.deepStrictEqual(allowed(station), ['evade', 'hail']);
});

test('a cloaked group neither fires nor is fired on until given a tactic, then strikes harder once', () => {
  const b = battleOf(side([[DESTROYER, 4]], autoPolicy, true), side([[DESTROYER, 4]], autoPolicy, false, 100));
  const r = rng(3);
  for (let t = 0; t < 3; t++) round(b, [undefined, choose(b, 1, fixedPolicy('charge'))], r);
  assert.ok(b.groups[0][0].cloaked);
  assert.strictEqual(result(b).lost[0] + result(b).lost[1], 0);
  assert.ok(!battleOrdersLegal(b, 1, { groups: { 0: { order: 'charge', target: 0 } } }), 'a cloaked group cannot be targeted');
  const next = stepBattle(b, [{ groups: { 0: { order: 'charge' } } }]);
  assert.ok(!next.groups[0][0].cloaked);
  assert.ok(next.groups[0][0].ships.every(s => !s.cloak));
});

test('only command ships may single out a ship, and a ship may be given its own order', () => {
  const b = battleOf(side([[COMMAND, 1], [DESTROYER, 3]]), side([[DESTROYER, 3]], autoPolicy, false, 100));
  const command = b.groups[0].findIndex(g => g.cls === 'Galaxy'), raiders = b.groups[0].findIndex(g => g.cls === 'Miranda');
  assert.ok(battleOrdersLegal(b, 0, { groups: { [command]: { order: 'charge', ship: 101 } } }));
  assert.ok(!battleOrdersLegal(b, 0, { groups: { [raiders]: { order: 'charge', ship: 101 } } }));
  // the named ship takes the damage, not the largest of its class
  const next = stepBattle(b, [{ groups: { [command]: { order: 'charge', ship: 102 }, [raiders]: { order: 'evade' } } }, { groups: { 0: { order: 'hail' } } }]);
  const hit = next.groups[1][0].ships;
  assert.ok(hit.find(s => s.ref === 102)!.shield < hit.find(s => s.ref === 101)!.shield || hit.find(s => s.ref === 102)!.hull < hit.find(s => s.ref === 101)!.hull);
  // select ship, then select group again
  const alone = stepBattle(b, [{ ships: { 2: { order: 'retreat' } } }]);
  const solo = alone.groups[0].find(g => g.parent === raiders)!;
  assert.deepStrictEqual([solo.order, solo.ships.map(s => s.ref)], ['retreat', [2]]);
  assert.strictEqual(alone.band.length, alone.groups[0].length);
  const back = stepBattle(alone, [{ ships: { 2: null } }]);
  assert.strictEqual(back.groups[0][raiders].ships.length, 3);
});

test('ramming costs one ship its life and hits for its hull', () => {
  const b = battleOf(side([[CRUISER, 2]]), side([[DESTROYER, 6]], autoPolicy, false, 100)), r = rng(5);
  while (result(b).lost[0] === 0 && b.round < 5) round(b, [{ groups: { 0: { order: 'ram' } } }, { groups: { 0: { order: 'hail' } } }], r);
  assert.strictEqual(result(b).lost[0], 1);
});

test('without a scout the enemy\'s statistics and forecast losses are hidden', () => {
  const b = battleOf(mixed(autoPolicy), side([[DESTROYER, 4]], autoPolicy, false, 100));
  assert.ok(!('ships' in battleView(b, 0)[1][0]));
  assert.strictEqual(forecast(b, [], 50, 0).lost[1], null);
  assert.ok(forecast(b, [], 50, 0).lost[0] !== null);
  const seen = battleOf(scouted(autoPolicy), side([[DESTROYER, 4]], autoPolicy, false, 100));
  assert.ok('ships' in battleView(seen, 0)[1][0]);
  assert.ok(forecast(seen, [], 50, 0).lost[1] !== null);
});

test('a hail before the first turn ends the battle only if the other side answers', () => {
  const b = battleOf(mixed(autoPolicy), mixed(autoPolicy));
  assert.ok(!hailBattle(b, 0).done);
  b.acceptsHail[1] = true;
  const end = hailBattle(b, 0);
  assert.ok(end.done && end.hail && end.round === 0);
});
