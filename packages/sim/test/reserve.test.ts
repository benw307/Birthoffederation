import { test, assert } from 'vitest';
import { newGame, resolveTurn, legal } from '../src/index.ts';
import { apply } from '../src/orders.ts';
import type { State } from '../src/index.ts';

const start = () => {
  const S = newGame({ seed: 4, size: 'Small' });
  const home = S.systems.find(s => s.owner === 0)!;
  apply(S, 0, { t: 'governor', sys: home.id, focus: 'industry' });
  S.empires[0].credits = 100000;
  return { S, home };
};
const spent = (S: State) => S.log.filter(l => l.e === 0 && l.k === 'spent').map(l => Number(l.ev));

test('governors spend nothing until they are allowed to', () => {
  const { S } = start();
  resolveTurn(S, []);
  resolveTurn(S, []);
  assert.deepStrictEqual(spent(S), []);
});

test('governors finish builds with credits above the reserve, and never go below it', () => {
  const { S } = start();
  resolveTurn(S, [[{ t: 'reserve', amount: 1000 }]]);
  let bought = spent(S).length;
  for (let n = 0; n < 8; n++) { resolveTurn(S, []); bought += spent(S).length; }
  assert.ok(bought > 0, 'something was bought');
  assert.ok(S.empires[0].credits >= 1000);
  assert.strictEqual(S.stats.rejected, 0);
  // a reserve above what is held stops the spending
  resolveTurn(S, [[{ t: 'reserve', amount: 1000000 }]]);
  assert.deepStrictEqual(spent(S), []);
  // turning it off removes the setting altogether, so an untouched game is as it was
  resolveTurn(S, [[{ t: 'reserve', amount: null }]]);
  assert.ok(!('reserve' in S.empires[0]));
});

test('a reserve must be a whole number that is not negative', () => {
  const { S } = start();
  assert.ok(legal(S, 0, { t: 'reserve', amount: 0 }));
  for (const amount of [-1, 1.5, NaN]) assert.ok(!legal(S, 0, { t: 'reserve', amount }));
});
