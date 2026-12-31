import { test, assert } from 'vitest';
import { newGame, resolveTurn, previewBattles, check, hash, legal, inShape, startWorth as worthOf, SETUP } from '../src/index.ts';
import type { State, System } from '../src/index.ts';
import { apply } from '../src/orders.ts';
import { accept, regard, give, bribePrice, aims } from '../src/diplomacy.ts';
import { victoryPhase } from '../src/victory.ts';
import { eventsPhase } from '../src/events.ts';
import { invasionPhase, troopStrength } from '../src/combat.ts';
import { movementPhase } from '../src/movement.ts';
import { CIVS, ITEMS, NE, R, TAB } from '../src/data.ts';
import { available, relMake, status, setOwner, output, basePop, subjugatedAt, ALLIANCE, NEUTRAL, SUBJUGATED, WAR } from '../src/state.ts';

const owned = (S: State, e: number) => S.systems.filter(s => s.owner === e);
const small = (opts: Parameters<typeof newGame>[0] = {}) => newGame({ seed: 1, size: 'Small', ...opts });
/** Empties the map of owners, then hands out `pop` people a system to each listed power. */
function share(S: State, holders: [number, number][], pop = 100): void {
  for (const s of S.systems) { s.owner = -1; s.pop = 0; }
  let i = 0;
  for (const [p, n] of holders) for (let k = 0; k < n; k++, i++) { S.systems[i].owner = p; S.systems[i].pop = pop; }
}

test('the setup defaults follow the table', () => {
  const S = newGame({ seed: 1 });
  assert.deepStrictEqual([S.size, S.setup.shape, S.setup.minorRaces, S.setup.difficulty, S.setup.events, S.setup.combat, S.setup.victory, S.turnLimit],
    ['Medium', 'Irregular', 'Many', 'Normal', true, 'Manual', 'Domination', 0]);
  assert.strictEqual(S.minors.length, 30);
  assert.strictEqual(newGame({ seed: 1, turnLimit: true }).turnLimit, 400);
  assert.deepStrictEqual(newGame({ seed: 1, empire: 2 }).humans, [2]);
  assert.throws(() => newGame({ shape: 'Cube' }));
});

test('minor race amounts and galaxy shapes', () => {
  assert.deepStrictEqual(['None', 'Few', 'Some', 'Many'].map(minorRaces => newGame({ seed: 2, minorRaces }).minors.length), [0, 10, 20, 30]);
  for (const shape of Object.keys(SETUP.shapes)) for (const size of ['Small', 'Medium', 'Large']) for (let seed = 1; seed <= 5; seed++) {
    const S = newGame({ seed, size, shape }), at = `${shape} ${size} ${seed}`;
    assert.deepStrictEqual([S.w, S.h], R.sizes[size], at);
    for (const s of S.systems) assert.ok(inShape(shape, S.w, S.h, s.x, s.y), at);
    assert.strictEqual(S.systems.length, Math.floor(S.w * S.h * R.galaxy.systemPct / 100), at);
    const worth = startWorth(S);
    assert.ok(Math.floor((Math.max(...worth) - Math.min(...worth)) * 100 / Math.max(...worth)) <= R.galaxy.fairPct, `${at}: ${worth}`);
  }
});
const startWorth = (S: State) => worthOf(S.systems, S.empires.map(E => S.systems.find(s => s.owner === E.id && s.home === E.id)!.id));

test('each civilization level gives its tech level and start', () => {
  const S = small({ level: ['Beginning', 'Early', 'Developed', 'Expanded', 'Advanced'] });
  assert.deepStrictEqual(S.empires.map(E => E.level[0]), [1, 2, 3, 5, 8]);
  assert.deepStrictEqual(S.empires.map(E => owned(S, E.id).length), [1, 1, 3, 6, 9]);
  assert.deepStrictEqual(S.empires.map(E => E.credits), [1000, 1000, 1000, 5000, 5000]);
  assert.deepStrictEqual(S.empires.map(E => S.fleets.filter(f => f.owner === E.id).length), [4, 4, 4, 4, 8]);
  const homeOf = (e: number) => owned(S, e).find(s => s.home === e)!, developed = homeOf(1), plain = homeOf(0);
  assert.ok(developed.fac.reduce((a, b) => a + b, 0) >= Math.floor(developed.pop / R.economy.popPerWorker));
  assert.ok(developed.pop * 100 / basePop(CIVS[1], developed) > plain.pop * 100 / basePop(CIVS[0], plain));
  assert.deepStrictEqual(check(S), []);
});

test('each era has its own ships, and every start flies them', () => {
  const names = (S: State, e: number) => S.fleets.filter(f => f.owner === e).flatMap(f => f.ships.map(s => ITEMS[s.d].cls![CIVS[e].key]));
  const S = small({ level: ['Beginning', 'Early', 'Developed', 'Expanded', 'Advanced'] });
  assert.deepStrictEqual(names(S, 0), ['Hermes', 'Hermes', 'Conestoga', 'NX']);
  assert.deepStrictEqual(names(S, 1), ["R'Kuf", "R'Kuf", "Qo'taj", 'D7']);
  assert.deepStrictEqual(names(S, 4).slice(0, 5), ['Gint', 'Gint', 'Marab', "D'Kora", 'Tokorn']);
  for (const E of S.empires) {
    const built = [...available(S, E.id)].filter(i => ITEMS[i].kind === 'ship');
    // whatever a power starts with, it can also build
    for (const f of S.fleets.filter(f => f.owner === E.id)) for (const s of f.ships) assert.ok(built.includes(s.d), `${CIVS[E.id].key} ${ITEMS[s.d].key}`);
  }
});

test('difficulty changes the computer credits, population and morale', () => {
  const hard = small({ difficulty: 'Impossible', empire: 0 }), easy = small({ difficulty: 'Simple', empire: 0 }), even = small({ empire: 0 });
  assert.deepStrictEqual([hard.empires[0].credits, hard.empires[1].credits, easy.empires[1].credits], [1000, 1300, 700]);
  const home = (S: State, e: number) => owned(S, e)[0];
  assert.strictEqual(home(hard, 0).morale, home(even, 0).morale);
  assert.ok(home(hard, 1).morale > home(even, 1).morale && home(easy, 1).morale < home(even, 1).morale);
  assert.ok(home(easy, 1).pop < home(even, 1).pop);
  assert.strictEqual(SETUP.difficulty.Hard.aiPct, 15);
});

test('random events off means none, and difficulty sets how often they strike', () => {
  const count = (S: State) => {
    let n = 0;
    for (S.turn = 20; S.turn < 1020; S.turn++) { S.log = []; eventsPhase(S); n += S.log.filter(l => l.k === 'event').length; assert.deepStrictEqual(check(S), []); }
    return n;
  };
  assert.strictEqual(count(small({ events: false })), 0);
  const few = count(small({ difficulty: 'Simple' })), many = count(small({ difficulty: 'Impossible' }));
  assert.ok(few > 50 && few < 150 && many > 380 && many < 520, `${few} ${many}`);
});

test('a warp block holds fleets where they are', () => {
  const S = small(), f = S.fleets.find(f => f.owner === 0)!, home = owned(S, 0)[0];
  const x = f.x + (home.x + 1 < S.w ? 1 : -1);
  assert.ok(apply(S, 0, { t: 'fleet', fleet: f.id, order: 'move', x, y: f.y }));
  S.blocks.push({ e: 0, kind: 'warp', until: S.turn + 2 });
  movementPhase(S);
  assert.strictEqual(f.x, home.x);
  S.blocks = [];
  movementPhase(S);
  assert.strictEqual(f.x, x);
});

test('domination needs 60% of population and of inhabited systems', () => {
  const S = small({ minorRaces: 'None' });
  share(S, [[0, 6], [1, 2], [2, 2], [3, 0]]);
  S.systems[0].pop = 10; // still 6 of 10 systems, but short of the population
  for (const s of S.systems.slice(1, 6)) s.pop = 50;
  victoryPhase(S);
  assert.strictEqual(S.winner, null);
  for (const s of S.systems.slice(0, 6)) s.pop = 100;
  victoryPhase(S);
  assert.deepStrictEqual([S.winner!.empire, S.winner!.how], [0, 'domination']);
});

test('two allies need 75% between them and share the win', () => {
  const S = small({ minorRaces: 'None' });
  share(S, [[0, 4], [1, 3], [2, 2], [3, 1]]);
  relMake(S, 0, 1).s = ALLIANCE;
  victoryPhase(S);
  assert.strictEqual(S.winner, null);
  S.systems[9].owner = 0; S.systems[8].owner = 1;
  victoryPhase(S);
  const w = S.winner!;
  assert.strictEqual(w.how, 'alliance');
  assert.deepStrictEqual([w.empire, ...w.allies!].sort(), [0, 1]);
});

test('vendetta is won by the death of both mortal enemies', () => {
  const S = small({ victory: 'Vendetta' });
  const enemies = R.empires[0].mortalEnemies.map((k: string) => R.empires.findIndex((e: { key: string }) => e.key === k));
  assert.deepStrictEqual(enemies, [2, 3]);
  assert.strictEqual(aims(S, 0).enemy, -1);
  relMake(S, 0, 2);
  assert.strictEqual(aims(S, 0).enemy, 2);
  S.empires[2].alive = false;
  victoryPhase(S);
  assert.strictEqual(S.winner, null);
  S.empires[3].alive = false;
  victoryPhase(S);
  assert.deepStrictEqual([S.winner!.empire, S.winner!.how], [0, 'vendetta']);
});

test('the turn limit gives the game to the highest score, and only when set', () => {
  const off = small(), on = small({ turnLimit: 3 });
  for (const S of [off, on]) for (let t = 0; t < 3; t++) resolveTurn(S, []);
  assert.strictEqual(off.winner, null);
  assert.strictEqual(on.winner!.how, 'score');
});

test('a won game stands still until a player plays on', () => {
  const S = small({ turnLimit: 2, empire: 0 });
  resolveTurn(S, []); resolveTurn(S, []);
  const winner = S.winner, at = hash(S);
  assert.ok(winner);
  resolveTurn(S, []);
  assert.strictEqual(hash(S), at);
  assert.strictEqual(legal(S, 1, { t: 'continue' }), false);
  const orders = [[{ t: 'continue' as const }]];
  assert.ok(previewBattles(S, orders).state.turn === S.turn && previewBattles(S, orders).state.playOn);
  resolveTurn(S, orders);
  resolveTurn(S, []);
  assert.strictEqual(S.turn, 5);
  assert.deepStrictEqual(S.winner, winner);
  assert.strictEqual(S.stats.rejected, 0);
});

test('Federation gifts and treaty payments count for more, and minor races start warmer', () => {
  const S = small();
  // the default start level trims the Federation's head start by 25 to balance the empires
  assert.strictEqual(regard(S, NE, 0) - regard(S, NE, 1), 32);
  for (const e of [0, 1]) { relMake(S, e, NE); relMake(S, e, 4); give(S, e, NE, 200); give(S, e, 4, 200); }
  assert.deepStrictEqual([S.rel[`0:${NE}`].gift, S.rel[`1:${NE}`].gift], [12, 10]);
  assert.strictEqual(regard(S, 4, 0) - R.diplomacy.startRegard, Math.floor((regard(S, 4, 1) - R.diplomacy.startRegard) * 125 / 100));
});

test('Klingon ground troops, Ferengi bribes and Federation peace morale', () => {
  const S = small(), transport = (e: number) => [{ d: CIVS[e].tree.ships.find(i => ITEMS[i].role === 'Transport')! }];
  const work = (e: number) => ITEMS[transport(e)[0].d].work!;
  assert.strictEqual(troopStrength(S, 1, transport(1)), Math.floor(work(1) * 125 / 100));
  assert.strictEqual(troopStrength(S, 0, transport(0)), work(0));
  assert.strictEqual(bribePrice(S, 4, 1) * 2, bribePrice(S, 0, 1));
  const morale = (e: number) => {
    const G = small(), s = owned(G, e)[0], before = s.morale;
    relMake(G, e, 4);
    assert.ok(accept(G, { id: 1, from: e, to: 4, kind: 'nonAggression', turn: 1 }));
    return s.morale - before;
  };
  assert.strictEqual(morale(0), TAB.moraleEvents[0].treaty + 2);
  assert.strictEqual(morale(1), TAB.moraleEvents[1].treaty);
});

/** Empire `e` holds the first minor race's home subjugated. */
function subjugate(S: State, e: number): System {
  const m = S.minors[0], s = S.systems[m.sys];
  setOwner(S, s, e);
  m.subjugated = true;
  relMake(S, e, NE).s = SUBJUGATED;
  return s;
}

test('Cardassians draw 25% more from subjugated systems', () => {
  const S = small(), s = subjugate(S, 3);
  assert.strictEqual(output(S, s).held, 25);
  S.minors[0].subjugated = false;
  assert.strictEqual(output(S, s).held, 0);
});

test('a subjugated system can be liberated or taken over', () => {
  for (const liberate of [true, false]) {
    const S = small(), s = subjugate(S, 1), mine = owned(S, 0)[0], before = mine.morale;
    relMake(S, 0, 1).s = WAR;
    const d = CIVS[0].tree.ships.find(i => ITEMS[i].role === 'Transport')!;
    S.fleets = [{ id: 900, owner: 0, x: s.x, y: s.y, ships: Array.from({ length: 12 }, (_, i) => ({ id: 901 + i, d, hull: ITEMS[d].hull!, xp: 0 })), order: null, cloak: false }];
    s.batteries = []; s.built = []; s.pop = 40;
    assert.strictEqual(subjugatedAt(S, s), NE);
    S.supplyVer++;
    S.outposts.push({ id: 950, owner: 0, x: s.x, y: s.y, d: CIVS[0].tree.stations[0], hull: 1 });
    assert.ok(apply(S, 0, { t: 'fleet', fleet: 900, order: 'attack', x: s.x, y: s.y, ...(liberate ? { liberate } : {}) }));
    invasionPhase(S);
    if (liberate) {
      assert.deepStrictEqual([s.owner, S.minors[0].subjugated, S.minors[0].member, status(S, 0, NE), status(S, 1, NE)], [NE, false, -1, NEUTRAL, NEUTRAL]);
      assert.ok(mine.morale > before);
      assert.ok(S.log.some(l => l.k === 'liberation'));
    } else assert.deepStrictEqual([s.owner, S.minors[0].subjugated], [0, true]);
    assert.deepStrictEqual(check(S), []);
  }
});

test('liberate is refused where no race is held subjugated', () => {
  const S = small(), f = S.fleets.find(f => f.owner === 0)!, s = owned(S, 1)[0];
  relMake(S, 0, 1).s = WAR;
  assert.strictEqual(legal(S, 0, { t: 'fleet', fleet: f.id, order: 'move', x: s.x, y: s.y, liberate: true }), false);
});

test('the canon map puts the empires and the best-known races in the same places every game', () => {
  const layout = (S: State) => S.systems.filter(s => s.civ >= 0 || s.owner >= 0).slice(0, 25).map(s => `${s.name} ${s.x},${s.y} ${s.planets.length}`);
  const [a, b] = [1, 2].map(seed => newGame({ seed, level: 'Advanced' }));
  assert.deepStrictEqual(layout(a).slice(0, 20), layout(b).slice(0, 20));
  assert.deepStrictEqual(owned(a, 0).filter(s => ['Sol', 'Alpha Centauri', 'Vega'].includes(s.name)).map(s => s.name), ['Sol', 'Alpha Centauri', 'Vega']);
  for (const name of ['Vulcan', 'Andoria', 'Bajor', 'Breen']) assert.ok(a.systems.some(s => s.name === name), name);
  assert.strictEqual(new Set(a.systems.map(s => s.name)).size, a.systems.length, 'no name twice');
  // an early start owns only its home, with the named neighbours there to claim
  const early = newGame({ seed: 1 });
  assert.deepStrictEqual(owned(early, 0).map(s => s.name), ['Sol']);
  assert.strictEqual(early.systems.find(s => s.name === 'Vega')!.owner, -1);
  assert.notStrictEqual(layout(newGame({ seed: 1, map: 'Random' })).join(), layout(early).join());
  assert.strictEqual(newGame({ seed: 1, size: 'Small' }).setup.map, 'Random');
});

test('a gift to an empire counts by its size, and an ignored demand is a refusal', () => {
  const weight = (amount: number) => { const S = small(); relMake(S, 1, 2); give(S, 1, 2, amount); return S.memories.find(m => m.a === 2 && m.b === 1 && m.k === 'GaveGift')!.w; };
  const one = weight(R.diplomacy.giftCredits);
  assert.strictEqual(weight(R.diplomacy.giftCredits * 4), one * 4);
  assert.strictEqual(weight(R.diplomacy.giftCredits * 100), one * R.diplomacy.maxGiftScale);
  const S = newGame({ seed: 3, size: 'Small', humans: [0] });
  relMake(S, 0, 1);
  S.proposals.push({ id: S.nextId++, from: 1, to: 0, kind: 'request', turn: S.turn - 2, credits: 500 });
  resolveTurn(S, []);
  assert.strictEqual(S.proposals.length, 0);
  assert.ok(S.memories.some(m => m.a === 1 && m.b === 0 && m.k === 'RejectedDemand'));
});

test('later periods start with more worlds, races of their own and, at the last, outposts', () => {
  const count = (level: string) => {
    const S = newGame({ seed: 1, size: 'Medium', level });
    assert.deepStrictEqual(check(S), []);
    return [S.systems.filter(s => s.owner === 0 && s.civ === 0).length + S.systems.filter(s => s.owner === 0 && s.civ < 0).length, S.minors.filter(m => m.member === 0).length, S.outposts.filter(o => o.owner === 0).length];
  };
  assert.deepStrictEqual(count('Early'), [1, 0, 0]);
  assert.deepStrictEqual(count('Developed'), [2, 1, 0]);
  assert.deepStrictEqual(count('Expanded'), [4, 2, 0]);
  assert.deepStrictEqual(count('Advanced'), [6, 3, 2]);
  for (const level of ['Developed', 'Advanced']) for (const map of ['Canon', 'Random']) for (const seed of [2, 3]) assert.deepStrictEqual(check(newGame({ seed, size: 'Medium', map, level, minorRaces: 'None' })), []);
});

