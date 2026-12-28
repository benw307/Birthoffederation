import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fight, makeMelee, result, makeShip, fixedPolicy, autoPolicy } from '../src/battle.ts';
import { forecast } from '../src/combat.ts';
import type { BattleState } from '../src/combat.ts';
import type { Policy, Side, BOrder } from '../src/battle.ts';
import { rng } from '../src/rng.ts';
import { ITEMS, CIVS } from '../src/data.ts';

const find = (role: string, civ = 0) => CIVS[civ].tree.ships.filter(i => ITEMS[i].role === role).sort((a, b) => ITEMS[a].cost - ITEMS[b].cost)[0];
const DESTROYER = find('FastAttack'), CRUISER = find('Cruiser');
const fleet = (d: number, n: number, policy: Policy = autoPolicy, extra: [number, number][] = []): Side => {
  const ids = [...Array(n).fill(d), ...extra.flatMap(([x, k]) => Array(k).fill(x))];
  return { ships: ids.map((i, k) => makeShip(k + 1, i, ITEMS[i].hull!, 0, false)), attackPct: 100, policy };
};
const mixed = (policy: Policy) => fleet(DESTROYER, 6, policy, [[CRUISER, 4]]);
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

test('equal fleets with equal orders win 45-55%', t => {
  for (const [name, make] of [['12 destroyers', () => [fleet(DESTROYER, 12), fleet(DESTROYER, 12)]], ['mixed', () => [mixed(autoPolicy), mixed(autoPolicy)]]] as [string, () => [Side, Side]][]) {
    const x = rate(make, 4000, 11);
    t.diagnostic(`${name}: ${show(x)}`);
    assert.ok(x.win >= 45 && x.win <= 55, `${name}: ${show(x)}`);
  }
});

test('12 against 10 identical ships wins 65-85%', t => {
  for (const [name, d] of [['destroyer', DESTROYER], ['cruiser', CRUISER]] as const) {
    const x = rate(() => [fleet(d, 12), fleet(d, 10)], 4000, 12);
    t.diagnostic(`${name}: ${show(x)}`);
    assert.ok(x.win >= 65 && x.win <= 85, `${name}: ${show(x)}`);
  }
});

const ORDERS: BOrder[] = ['engage', 'strafe', 'harry', 'assault', 'evade'];

test('every fixed combat order has a fixed counter order that wins at least 55%', t => {
  // row order against column order, a draw counting half
  const m = ORDERS.map(a => ORDERS.map(b => rate(() => [mixed(fixedPolicy(a)), mixed(fixedPolicy(b))], 2000, 13)));
  t.diagnostic(`win% (draw%) of row against column: ${ORDERS.join(' ')}`);
  ORDERS.forEach((a, i) => t.diagnostic(`${a}: ${m[i].map(x => `${x.win.toFixed(1)} (${x.draws.toFixed(0)})`).join('  ')}`));
  const without: string[] = [];
  ORDERS.forEach((order, j) => {
    let best = -1;
    ORDERS.forEach((_, i) => { if (i !== j && (best < 0 || m[i][j].win > m[best][j].win)) best = i; });
    t.diagnostic(`${order}: best counter ${ORDERS[best]} ${m[best][j].win.toFixed(1)}%`);
    if (m[best][j].win < 55) without.push(`${order}: ${ORDERS[best]} only ${m[best][j].win.toFixed(1)}%`);
  });
  assert.deepEqual(without, []);
});

/** Reads the other side's last orders: target its most dangerous group, and harry while being targeted, else close. */
const reading: Policy = v => {
  const foes = v.groups[1 - v.side];
  const live = [0, 1, 2, 3, 4].filter(j => foes[j].alive && !foes[j].left);
  const target = live.sort((a, b) => foes[b].atk - foes[a].atk)[0];
  return { order: live.some(j => foes[j].target === v.group) ? 'harry' : 'engage', target };
};

test('a policy that reads orders beats a fixed order at least 55%', t => {
  const results = ORDERS.map(order => [order, rate(() => [mixed(reading), mixed(fixedPolicy(order))], 4000, 14)] as const);
  for (const [order, x] of results) t.diagnostic(`against ${order}: ${show(x)}`);
  for (const [order, x] of results) assert.ok(x.win >= 55, `against ${order}: ${show(x)}`);
});

test('the 200-run forecast is within 5 points of 10,000 battles', t => {
  const cases: [string, () => [Side, Side]][] = [
    ['equal', () => [mixed(autoPolicy), mixed(autoPolicy)]],
    ['12v10', () => [fleet(DESTROYER, 12), fleet(DESTROYER, 10)]],
    ['cruisers vs destroyers', () => [fleet(CRUISER, 5), fleet(DESTROYER, 9)]]
  ];
  for (const [name, make] of cases) {
    const [a, b] = make();
    const battle: BattleState = { ...makeMelee(a, b, rng(21)), sector: 0, turn: 1, powers: [0, 1], tactics: [null, null], rng: 21, start: '', log: [] };
    const f = forecast(battle);
    const r = rng(22);
    let win = 0;
    for (let i = 0; i < 10000; i++) { const [x, y] = make(); if (fight(x, y, r).winner === 0) win++; }
    t.diagnostic(`${name}: forecast ${f.win[0]}% real ${(win / 100).toFixed(1)}%`);
    assert.ok(Math.abs(f.win[0] - win / 100) <= 5, `${name}: forecast ${f.win[0]} real ${win / 100}`);
  }
});

test('battles end by round 50 and stations stay', () => {
  const r = fight(fleet(find('Scout'), 2, fixedPolicy('evade')), fleet(find('Scout'), 2, fixedPolicy('evade')), rng(1));
  assert.equal(r.rounds, 50);
  assert.equal(r.winner, -1);
});
