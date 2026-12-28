import { test, assert } from 'vitest';
import { newGame, resolveTurn, previewBattles, startBattle, stepBattle, autoOrders, battleOrdersLegal, battleResult, forecast, hash } from '../src/index.ts';
import type { State, BattleState } from '../src/index.ts';
import { ITEMS, CIVS } from '../src/data.ts';
import { relMake, cell, WAR } from '../src/state.ts';

const find = (civ: number, role: string) => CIVS[civ].tree.ships.filter(i => ITEMS[i].role === role).sort((a, b) => ITEMS[a].cost - ITEMS[b].cost)[0];

/** A game with a human Federation at war with the Klingons, both with a fleet in one empty sector. */
function meeting(seed: number): { S: State; sector: number } {
  const S = newGame({ seed, humans: [0], size: 'Small' });
  relMake(S, 0, 1).s = WAR;
  const sector = S.cells.findIndex(c => c < 0), x = sector % S.w, y = Math.floor(sector / S.w);
  assert.strictEqual(sector, cell(S, x, y));
  for (const [e, n] of [[0, 6], [1, 6]]) {
    const d = find(e, 'FastAttack');
    S.fleets.push({ id: S.nextId++, owner: e, x, y, ships: Array.from({ length: n }, () => ({ id: S.nextId++, d, hull: ITEMS[d].hull!, xp: 0 })), order: null, cloak: false });
  }
  return { S, sector };
}
const playOut = (b: BattleState) => { while (!b.done) b = stepBattle(b, [autoOrders(b, 0), autoOrders(b, 1)]); return b; };
/** The ships left in the sector after a turn, as auto-resolve or a played battle left them. */
const left = (S: State, sector: number) => S.fleets.filter(f => (f.owner === 0 || f.owner === 1) && cell(S, f.x, f.y) === sector).flatMap(f => f.ships.map(s => [s.id, s.hull]));

test('stepping a battle with automatic orders equals auto-resolve', () => {
  let fought = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    const { S, sector } = meeting(seed);
    const { state, battles } = previewBattles(S, []);
    assert.deepStrictEqual(battles, [{ sector, powers: [0, 1] }]);
    const start = startBattle(state, sector)!, end = playOut(JSON.parse(JSON.stringify(start)));
    const res = battleResult(end);
    const survivors = [...res.ships[0], ...res.ships[1]].map(s => [s.ref, s.hull]).sort((a, b) => a[0] - b[0]);
    const auto = resolveTurn(structuredClone(S), []);
    // ships that retreated or are repaired later are left out of the comparison
    if (!res.gone[0].length && !res.gone[1].length) { assert.deepStrictEqual(left(auto, sector).sort((a, b) => a[0] - b[0]), survivors); fought++; }
    const played = resolveTurn(structuredClone(S), [], { battles: [end] });
    assert.strictEqual(hash(played), hash(auto));
  }
  assert.ok(fought > 0);
});

test('a battle the player fights decides the turn', () => {
  const { S, sector } = meeting(1);
  let b = startBattle(previewBattles(S, []).state, sector)!;
  const run = { groups: Object.fromEntries(Object.keys(autoOrders(b, 0).groups!).map(i => [i, { order: 'retreat' as const }])) };
  while (!b.done) b = stepBattle(b, [run]);
  assert.strictEqual(battleResult(b).gone[0].length + battleResult(b).ships[0].length, 6 - battleResult(b).lost[0]);
  const played = resolveTurn(structuredClone(S), [], { battles: [b] }), auto = resolveTurn(structuredClone(S), []);
  assert.notStrictEqual(hash(played), hash(auto));
});

test('battle orders are checked, and stepping and forecasting leave the battle unchanged', () => {
  const { S, sector } = meeting(2);
  const b = startBattle(previewBattles(S, []).state, sector)!, before = JSON.stringify(b);
  assert.ok(battleOrdersLegal(b, 0, { groups: { 0: { order: 'harry', target: 0 } } }));
  assert.ok(!battleOrdersLegal(b, 0, { groups: { 1: { order: 'charge' } } }), 'no such group');
  assert.ok(!battleOrdersLegal(b, 0, { groups: { 0: { order: 'harry', target: 3 } } }), 'no such target');
  assert.ok(!battleOrdersLegal(b, 0, { ships: { [b.groups[1][0].ships[0].ref]: { order: 'charge' } } }), 'not our ship');
  assert.throws(() => stepBattle(b, [{ groups: { 0: { order: 'nonsense' as any } } }]));
  stepBattle(b);
  const f = forecast(b, [{ groups: { 0: { order: 'charge' } } }]);
  assert.ok(Math.abs(f.win[0] + f.win[1] + f.draw - 100) <= 2);
  assert.ok(f.lost[0]! >= 0 && f.lost[0]! <= 6);
  assert.strictEqual(JSON.stringify(b), before);
});
