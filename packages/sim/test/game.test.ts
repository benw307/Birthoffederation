import { available } from '../src/state.ts';
import { test, assert } from 'vitest';
import { newGame, resolveTurn, allAiOrders, check, hash, legal } from '../src/index.ts';
import { apply, FOCUS } from '../src/orders.ts';
import { governorOrders } from '../src/governor.ts';
import { NE, R, ITEMS } from '../src/data.ts';
import type { State } from '../src/index.ts';

const play = (S: State, turns: number) => { for (let t = 0; t < turns; t++) resolveTurn(S, allAiOrders(S)); return S; };

test('same seed gives the same hash after 100 turns', () => {
  const a = play(newGame({ seed: 7, size: 'Small' }), 100), b = play(newGame({ seed: 7, size: 'Small' }), 100);
  assert.strictEqual(a.turn, 101);
  assert.strictEqual(hash(a), hash(b));
  assert.notStrictEqual(hash(a), hash(play(newGame({ seed: 8, size: 'Small' }), 100)));
});

test('a game saved and loaded at turn 60 continues identically', () => {
  const a = play(newGame({ seed: 3, size: 'Small' }), 60), b = JSON.parse(JSON.stringify(a)) as State;
  assert.strictEqual(hash(play(a, 60)), hash(play(b, 60)));
});

test('invariants hold on every turn of a 200-turn small game', () => {
  for (const seed of [1, 2, 3]) {
    const S = newGame({ seed, size: 'Small' });
    assert.deepStrictEqual(check(S), []);
    for (let t = 1; t <= 200 && !S.winner; t++) {
      resolveTurn(S, allAiOrders(S));
      assert.deepStrictEqual(check(S), [], `seed ${seed} turn ${t}`);
    }
  }
});

test('every AI order passes legal()', () => {
  let total = 0;
  for (const [seed, size] of [[1, 'Small'], [5, 'Medium'], [2, 'Large']] as const) {
    const S = newGame({ seed, size });
    for (let t = 1; t <= 200 && !S.winner; t++) {
      const orders = allAiOrders(S);
      for (let e = 0; e < NE; e++) {
        // each empire's orders are checked in sequence against the state it saw
        const copy = JSON.parse(JSON.stringify(S)) as State;
        for (const o of orders[e]) {
          assert.ok(legal(copy, e, o), `seed ${seed} turn ${t} empire ${e}: ${JSON.stringify(o)}`);
          apply(copy, e, o);
          total++;
        }
      }
      resolveTurn(S, orders);
    }
  }
  assert.ok(total > 1000);
});

test('illegal orders are refused and change nothing', () => {
  const S = newGame({ seed: 1, size: 'Small' }), other = S.fleets.find(f => f.owner === 1)!;
  const before = hash(S);
  assert.strictEqual(apply(S, 0, { t: 'fleet', fleet: other.id, order: 'move', x: 0, y: 0 }), false);
  assert.strictEqual(apply(S, 0, { t: 'war', to: 1 }), false);
  assert.strictEqual(apply(S, 0, { t: 'workers', sys: 0, workers: [999, 0, 0, 0, 0] }), false);
  assert.strictEqual(hash(S), before);
});

test('every governor order passes legal()', () => {
  let total = 0;
  for (const [seed, size] of [[2, 'Small'], [4, 'Medium']] as const) {
    const S = newGame({ seed, size });
    for (let t = 1; t <= 200 && !S.winner; t++) {
      const orders = allAiOrders(S), copy = JSON.parse(JSON.stringify(S)) as State;
      // as in resolveTurn: empire orders first, then the governors, each checked before it is applied
      for (let e = 0; e < NE; e++) for (const o of orders[e]) apply(copy, e, o);
      for (const s of copy.systems) if (s.owner >= 0) {
        // every focus a player can pick must give legal orders, not only the ones the AI picks
        s.focus = t % 2 ? FOCUS[(s.id + t) % FOCUS.length] : s.focus ?? 'industry';
        for (const o of governorOrders(copy, s)) {
          assert.ok(legal(copy, s.owner, o), `seed ${seed} turn ${t} system ${s.id}: ${JSON.stringify(o)}`);
          apply(copy, s.owner, o);
          total++;
        }
      }
      resolveTurn(S, orders);
    }
  }
  assert.ok(total > 1000);
});

test('the fleet limit refuses new fleets and ships', () => {
  const S = newGame({ seed: 1, size: 'Small' }), home = S.systems.find(s => s.owner === 0)!;
  const d = [...available(S, 0)].find(i => ITEMS[i].role === 'Scout')!;
  const ship = () => ({ id: S.nextId++, d, hull: ITEMS[d].hull!, xp: 0 });
  while (S.fleets.filter(f => f.owner === 0).length < R.fleet.maxFleets) S.fleets.push({ id: S.nextId++, owner: 0, x: home.x, y: home.y, ships: [ship(), ship()], order: null, cloak: false });
  const f = S.fleets.findLast(x => x.owner === 0)!;
  assert.strictEqual(legal(S, 0, { t: 'split', fleet: f.id, ships: [f.ships[0].id] }), false);
  const queue = { t: 'queue', sys: home.id, queue: [{ k: 'item', i: d }] } as const;
  assert.strictEqual(legal(S, 0, { ...queue, queue: [...queue.queue] }), true);
  for (const x of S.fleets) if (x.owner === 0) while (x.ships.length < R.fleet.cap) x.ships.push(ship());
  assert.strictEqual(legal(S, 0, { ...queue, queue: [...queue.queue] }), false);
});
