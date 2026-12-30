// Trade, diplomacy and intelligence (rules sections 8 to 10).
import { test, assert } from 'vitest';
import { newGame, resolveTurn, check, legal, empireStatus, judge, aims, sympathyWord } from '../src/index.ts';
import type { State, System, Order } from '../src/index.ts';
import { apply } from '../src/orders.ts';
import { accept, declareWar, diplomacyPhase, patron, regard } from '../src/diplomacy.ts';
import { tradePhase } from '../src/economy.ts';
import { intelligencePhase } from '../src/intel.ts';
import { look } from '../src/movement.ts';
import { NE, R } from '../src/data.ts';
import { relMake, rel, setOwner, supply, cell, cheb, barred, WAR, NEUTRAL, FRIENDSHIP, AFFILIATION } from '../src/state.ts';

const home = (S: State, e: number) => S.systems.find(s => s.owner === e)!;
/** Hands an empire free systems close to `by`. */
function grant(S: State, e: number, by: System, n: number): System[] {
  const out = S.systems.filter(s => s.owner < 0 && s.planets.length).sort((a, b) => cheb(a.x, a.y, by.x, by.y) - cheb(b.x, b.y, by.x, by.y)).slice(0, n);
  for (const s of out) { setOwner(S, s, e); s.pop = 200; s.morale = 110; }
  return out;
}
const must = (S: State, e: number, o: Order) => assert.ok(apply(S, e, o), JSON.stringify(o));

test('trade needs friendship, except for the free trader, and chosen routes come first', () => {
  const S = newGame({ seed: 1, size: 'Small' }), a = home(S, 0);
  a.pop = 450;
  const [p, q] = grant(S, 1, a, 2);
  p.pop = 400; q.pop = 50;
  relMake(S, 0, 1); relMake(S, 4, 1);
  tradePhase(S, new Map());
  assert.strictEqual(S.empires[0].trade, 0);
  relMake(S, 0, 1).s = FRIENDSHIP;
  assert.strictEqual(legal(S, 0, { t: 'route', sys: a.id, to: a.id, on: true }), false);
  must(S, 0, { t: 'route', sys: a.id, to: q.id, on: true });
  assert.strictEqual(legal(S, 0, { t: 'route', sys: a.id, to: q.id, on: true }), false, 'one route per destination');
  const before = regard(S, 1, 0);
  tradePhase(S, new Map());
  assert.ok(S.empires[0].trade > 0);
  assert.strictEqual(regard(S, 1, 0), before + R.diplomacy.tradeSympathy.perTurn);
  must(S, 0, { t: 'route', sys: a.id, to: q.id, on: false });
  assert.strictEqual(a.routes, undefined);
  // the free trader needs no treaty
  const f = grant(S, 4, p, 1)[0];
  f.pop = 300;
  tradePhase(S, new Map());
  assert.ok(S.empires[4].trade > 0);
});

test('a friendship closes borders, and an affiliation opens them and lends supply', () => {
  const S = newGame({ seed: 1, size: 'Small' }), a = home(S, 0), [p] = grant(S, 1, a, 1);
  const f = S.fleets.find(x => x.owner === 0)!, c = cell(S, p.x, p.y);
  relMake(S, 0, 1).s = FRIENDSHIP; S.supplyVer++;
  assert.strictEqual(barred(S, 0)[c], 1);
  assert.strictEqual(legal(S, 0, { t: 'fleet', fleet: f.id, order: 'move', x: p.x, y: p.y }), false);
  relMake(S, 0, 1).s = AFFILIATION; S.supplyVer++;
  assert.strictEqual(barred(S, 0)[c], 0);
  assert.ok(supply(S, 0, 3)[c] === 1);
});

test('terms: payments run while the treaty does, and a war ends them', () => {
  const S = newGame({ seed: 1, humans: [1], size: 'Small' }), E = S.empires;
  relMake(S, 0, 1);
  must(S, 0, { t: 'propose', to: 1, kind: 'nonAggression', turns: 25, credits: 100, perTurn: true });
  must(S, 1, { t: 'reply', id: S.proposals[0].id, accept: true });
  const paid = E[0].credits;
  diplomacyPhase(S);
  assert.strictEqual(E[0].credits, paid - 100);
  declareWar(S, 1, 0);
  assert.strictEqual(rel(S, 0, 1)!.pay, undefined);
  assert.ok(E[1].trust < R.diplomacy.startTrust, 'breaking a treaty costs trust');
  diplomacyPhase(S);
  assert.strictEqual(E[0].credits, paid - 100);
});

test('a minor race bound to one empire refuses the others until a request breaks the tie', () => {
  const S = newGame({ seed: 1, size: 'Small' }), minor = NE;
  relMake(S, 0, minor); relMake(S, 1, minor); relMake(S, 0, 1);
  assert.ok(accept(S, { id: 1, from: 1, to: minor, kind: 'friendship', turn: 1 }));
  assert.ok(accept(S, { id: 2, from: 0, to: minor, kind: 'affiliation', turn: 1 }));
  assert.strictEqual(patron(S, minor), 0);
  assert.strictEqual(rel(S, 1, minor)!.s, NEUTRAL, 'affiliation ends the other tie');
  for (const kind of ['friendship', 'affiliation', 'membership']) assert.strictEqual(legal(S, 1, { t: 'propose', to: minor, kind }), false, kind);
  S.empires[1].credits = 5000;
  must(S, 1, { t: 'propose', to: minor, kind: 'request', third: 0, credits: R.diplomacy.bribeCost });
  assert.ok(judge(S, S.proposals[0]).ok, judge(S, S.proposals[0]).reason);
  diplomacyPhase(S);
  assert.strictEqual(patron(S, minor), -1);
  assert.strictEqual(S.empires[1].credits, 5000 - R.diplomacy.bribeCost);
});

test('a war pact brings the partner in and shares intelligence, and every answer has a reason', () => {
  const S = newGame({ seed: 1, size: 'Small' });
  relMake(S, 0, 1); relMake(S, 0, 2); relMake(S, 1, 2); relMake(S, 0, 2).s = WAR;
  const offer = { id: 9, from: 0, to: 1, kind: 'warPact', third: 2, turn: 1 };
  assert.ok(judge(S, offer).reason);
  assert.ok(accept(S, offer));
  assert.strictEqual(rel(S, 1, 2)!.s, WAR);
  S.turn = 2; look(S);
  assert.notStrictEqual(empireStatus(S, 0, 1).military, null);
  assert.strictEqual(empireStatus(S, 0, 3).military, null);
  assert.ok('posture' in aims(S, 1));
  assert.deepStrictEqual([0, 111, 112, 500, 889, 1000].map(sympathyWord), ['Enraged', 'Enraged', 'Hostile', 'Neutral', 'Worshipful', 'Worshipful']);
});

test('two empires declaring war on each other in one turn is not a refused order', () => {
  const S = newGame({ seed: 1, size: 'Small' });
  relMake(S, 0, 1);
  resolveTurn(S, [[{ t: 'war', to: 1 }], [{ t: 'war', to: 0 }]]);
  assert.strictEqual(S.stats.rejected, 0);
});

test('intelligence: two sliders a rival, specialties, reports, status and framing', () => {
  const S = newGame({ seed: 4, size: 'Small' }), E = S.empires;
  relMake(S, 0, 1); relMake(S, 0, 2); relMake(S, 1, 2);
  const a = home(S, 0);
  a.fac[4] = 20; a.work = [0, 0, 0, 0, 20]; a.pop = Math.max(a.pop, 200);
  E[0].level[2] += 9;
  const ops = [{ to: 1, mode: 'espionage' as const, weight: 50, lock: true }, { to: 1, mode: 'sabotage' as const, weight: 50 }];
  assert.strictEqual(legal(S, 0, { t: 'intel', security: 0, ops: [ops[0], ops[0]] }), false);
  must(S, 0, { t: 'intel', security: 0, ops });
  must(S, 1, { t: 'intel', security: 0, ops: [] });
  must(S, 0, { t: 'specialty', to: 1, kind: 'Military' });
  S.turn = 1 + R.intel.retrainTurns - 1; intelligencePhase(S, new Map());
  assert.strictEqual(E[0].agents[1].kind, 'General');
  S.turn++; intelligencePhase(S, new Map());
  assert.strictEqual(E[0].agents[1].kind, 'Military');
  must(S, 0, { t: 'specialty', to: 1, kind: 'General' });
  for (let t = 10; t < 80; t++) { S.turn = t; intelligencePhase(S, new Map()); }
  assert.strictEqual(E[0].reports.length, R.intel.reportCap);
  assert.notStrictEqual(empireStatus(S, 0, 1).science, null);
  assert.ok(E[1].reports.some(r => r.k.startsWith('attacked:')));
  assert.deepStrictEqual(check(S), []);
  // a damaging act may be blamed on a third party, who then gets the memory
  let believed = 0;
  for (let t = 100; t < 140; t++) {
    S.turn = t; S.memories = [];
    E[0].frame = { victim: 1, turn: t };
    must(S, 0, { t: 'frame', blame: 2 });
    if (S.memories.some(m => m.a === 1 && m.b === 2 && m.k === 'SabotagedUs')) believed++;
  }
  assert.ok(believed > 8 && believed < 32, `${believed} of 40`);
  assert.strictEqual(legal(S, 0, { t: 'frame', blame: 2 }), false);
});

test('a request refused and a gift given move sympathy', () => {
  const S = newGame({ seed: 1, humans: [1], size: 'Small' });
  relMake(S, 0, 1);
  const before = regard(S, 1, 0);
  must(S, 0, { t: 'gift', to: 1, amount: 500 });
  assert.ok(regard(S, 1, 0) > before);
  must(S, 0, { t: 'propose', to: 1, kind: 'request', credits: 500 });
  const mid = regard(S, 1, 0);
  must(S, 1, { t: 'reply', id: S.proposals[0].id, accept: false });
  assert.ok(regard(S, 1, 0) < mid);
});

test('a race affiliated and warm enough asks to join, may be refused, and waits before asking again', () => {
  const S = newGame({ seed: 1, size: 'Small', humans: [0] });
  const race = NE, r = relMake(S, 0, race);
  r.s = AFFILIATION; r.gift = 1000;
  diplomacyPhase(S);
  const asked = S.proposals.find(p => p.from === race && p.kind === 'membership')!;
  assert.isDefined(asked);
  assert.isTrue(legal(S, 0, { t: 'reply', id: asked.id, accept: true }));
  const T = structuredClone(S);
  apply(T, 0, { t: 'reply', id: asked.id, accept: true });
  assert.strictEqual(T.minors[0].member, 0);
  apply(S, 0, { t: 'reply', id: asked.id, accept: false });
  S.proposals = [];
  S.turn++;
  diplomacyPhase(S);
  assert.isUndefined(S.proposals.find(p => p.kind === 'membership'));
});
