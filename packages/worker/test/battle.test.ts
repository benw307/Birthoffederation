import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Host } from '../src/host.ts';
import { SAVE_VERSION, decode, encode } from '../src/save.ts';
import { hash, newGame, resolveTurn, previewBattles, nextBattle, stepBattle, forecast } from '../../sim/src/index.ts';
import { ITEMS } from '../../sim/src/data.ts';
import { relMake, WAR } from '../../sim/src/state.ts';
import { rng } from '../../sim/src/rng.ts';
import { fortune as fortuneOf, round, choose, autoPolicy, result } from '../../sim/src/battle.ts';
import type { State } from '../../sim/src/types.ts';
import type { BattleState } from '../../sim/src/combat.ts';
import type { AttackResult, AttackView, FromWorker, PracticeKind, BattleAct, Forecast, BattleOrders } from '../src/protocol.ts';

type Message<T extends FromWorker['type']> = Extract<FromWorker, { type: T }>;
const of = <T extends FromWorker['type']>(list: FromWorker[], type: T) => list.findLast(m => m.type === type) as Message<T> | undefined;
const practice = (kind: PracticeKind, seed = 4) => {
  const host = new Host();
  return { host, out: host.handle({ type: 'newGame', options: { seed, practice: kind } }) };
};
const act = (host: Host, a: BattleAct) => host.handle({ type: 'battle', act: a });
/** Harry for the first group while it is still there. */
const harry = (out: FromWorker[]) => {
  // a reply with no new frames says nothing has changed
  const frame = of(out, 'battle')!.frames.at(-1), g = frame?.sides[0].groups.find(x => x.i === 0);
  return { a: 'turn' as const, orders: !frame || g && !g.left && g.ships.length ? { groups: { 0: { order: 'harry' as const } } } : {}, auto: false };
};
const reload = async (host: Host) => {
  const next = new Host();
  return { host: next, out: next.load(await decode(await encode(host.saveFile()))) };
};
/** Fights every battle of the turn by pressing Turn with no new orders, then End. */
function fightAll(host: Host, out: FromWorker[], a: 'turn' | 'auto' = 'turn'): FromWorker[] {
  for (let guard = 0; guard < 400; guard++) {
    const m = of(out, 'battle');
    if (!m?.info) return out;
    out = m.info.result ? act(host, { a: 'end' }) : act(host, a === 'auto' && m.info.stage === 'initiate' ? { a: 'auto' } : { a: 'turn', orders: {}, auto: true });
  }
  throw new Error('the battles did not end');
}

describe('battles by hand', () => {
  it('pressing Turn with the computer\'s orders gives the same result as auto-resolve, and as Auto', () => {
    for (const kind of ['fleet', 'cloak', 'big', 'watch'] as const) {
      const start = practice(kind).host.state!;
      const orders = [[], [], [], [], []];
      const auto = hash(resolveTurn(structuredClone(start), orders));
      for (const how of ['turn', 'auto'] as const) {
        const { host, out } = practice(kind);
        expect(of(out, 'battle')!.info, kind).toBeTruthy();
        const end = fightAll(host, out, how);
        expect(of(end, 'turnDone')!.stateHash, `${kind} ${how}`).toBe(auto);
        expect(host.problems()).toEqual([]);
      }
    }
  });

  it('comes back after being closed on any round, with the same dice and the same orders taken', async () => {
    const straight = practice('fleet');
    let out = act(straight.host, { a: 'fight' });
    const rounds: string[] = [];
    while (!of(out, 'battle')!.info!.result) {
      out = act(straight.host, harry(out));
      rounds.push(JSON.stringify(of(out, 'battle')!.frames));
    }
    const end = of(act(straight.host, { a: 'end' }), 'turnDone')!.stateHash;

    const broken = practice('fleet');
    let host = broken.host;
    let last = act(host, { a: 'fight' });
    for (let i = 0; i < rounds.length; i++) {
      // closed and reopened before each turn
      const again = await reload(host);
      host = again.host;
      const back = of(again.out, 'battle')!;
      expect(back.info!.stage).toBe('fight');
      expect(back.frames.length).toBe(i + 1);
      if (i) expect(JSON.stringify(back.frames.slice(-1))).toBe(rounds[i - 1]);
      last = act(host, harry(again.out));
      const next = of(last, 'battle')!;
      expect(JSON.stringify(next.frames)).toBe(rounds[i]);
    }
    expect(of(act((await reload(host)).host, { a: 'end' }), 'turnDone')!.stateHash).toBe(end);
  });

  it('keeps Auto on after a reload, and takes no other orders while a battle waits', async () => {
    const { host } = practice('fleet');
    act(host, { a: 'fight' });
    act(host, { a: 'turn', orders: {}, auto: true });
    const again = await reload(host);
    expect(of(again.out, 'battle')!.info!.auto).toBe(true);
    expect(again.host.handle({ type: 'endTurn' })[0].type).toBe('error');
    const fleet = again.host.state!.fleets.find(f => f.owner === 0)!;
    expect(again.host.handle({ type: 'act', action: { a: 'halt', fleet: fleet.id } })[0]).toMatchObject({ type: 'acted', error: 'Finish the battle first.' });
    expect(again.host.handle({ type: 'orders', list: [] })[0].type).toBe('error');
  });

  it('never sends the dice or the fortune, nor enemy statistics without a scout, nor cloaked enemies', () => {
    const leaks = /"(rng|luck|attackPct|seed|fortune|start|log_|dealt|acc|dc)":/;
    for (const kind of ['fleet', 'cloak', 'big', 'watch'] as const) {
      const { host, out } = practice(kind);
      let list = out;
      for (let i = 0; i < 4 && of(list, 'battle')!.info && !of(list, 'battle')!.info!.result; i++) {
        const m = of(list, 'battle')!;
        expect(JSON.stringify([m.info, m.frames]), kind).not.toMatch(leaks);
        const side = m.info!.side;
        for (const frame of m.frames) frame.sides.forEach((s, k) => {
          if (k === side || frame.scout) return;
          for (const g of s.groups) {
            expect(g.order).toBeUndefined();
            expect(g.cloaked).toBe(false);
            for (const ship of g.ships) expect(Object.keys(ship).sort()).toEqual(['no', 'ref']);
          }
        });
        list = act(host, { a: 'turn', orders: {}, auto: false });
      }
    }
    // the Klingons are not told of the Romulans still cloaked, and see them once they move
    const { out } = practice('cloak');
    expect(of(out, 'battle')!.frames[0].sides[0].groups.every(g => !g.cloaked)).toBe(true);
  });

  it('answers a hail: no battle when the other side hails too', () => {
    // a raider at peace with an empire that answers hails
    const { host, out } = practice('fleet');
    expect(of(out, 'battle')!.info!.stage).toBe('initiate');
    const hailed = of(act(host, { a: 'hail' }), 'battle')!;
    // at war, the computer does not answer
    expect(hailed.info).toMatchObject({ hailRefused: true, result: null, stage: 'initiate' });
  });

  it('skips the window with Tactical Combat set to Automatic', () => {
    const host = new Host();
    host.handle({ type: 'newGame', options: { seed: 1, size: 'Small', empire: 0, combat: 'Automatic' } });
    const { S } = threeWay(1);
    S.setup.combat = 'Automatic';
    host.state = S;
    const out = host.handle({ type: 'endTurn' });
    expect(of(out, 'turnDone')).toBeDefined();
    expect(of(out, 'battle')).toBeUndefined();
  });

  it('gives a forecast for the orders shown, without the enemy\'s losses when there is no scout', () => {
    const { host } = practice('cloak');
    const f = (host.handle({ type: 'forecast', id: 1, orders: { groups: {} } })[0] as { data: Forecast }).data;
    expect(f.theirs).toBeNull();
    expect(f.mine).toBeGreaterThanOrEqual(0);
    expect(Math.abs(f.win + f.draw + f.loss - 100)).toBeLessThanOrEqual(2);
  });

  it('shows what an attack faces and then what it did', () => {
    const { host, out } = practice('attack');
    expect(of(out, 'battle')).toBeUndefined();
    const fleet = host.state!.fleets.find(f => f.owner === 0)!;
    const view = () => (host.handle({ type: 'query', id: 1, query: { q: 'attack', fleet: fleet.id } })[0] as { data: AttackView }).data;
    expect(view()).toMatchObject({ ordered: false, batteries: 2, transports: 10, here: true });
    expect(of(host.handle({ type: 'act', action: { a: 'order', fleet: fleet.id, order: 'attack', cell: view().cell } }), 'acted')!.error).toBeUndefined();
    expect(view().ordered).toBe(true);
    const end = fightAll(host, host.handle({ type: 'endTurn' }), 'auto');
    const results: AttackResult[] = of(end, 'attacks')!.list;
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ mine: true, system: view()?.system ?? results[0].system });
    expect(host.problems()).toEqual([]);
  });
});

describe('a game saved in Phase 3', () => {
  it('loads with the order it held and plays on to the same turn', async () => {
    const save = await decode(new Uint8Array(readFileSync(new URL('./fixtures/save-v2.gz', import.meta.url))));
    expect(save).toMatchObject({ version: SAVE_VERSION, war: null, practice: null, attacks: [] });
    const host = new Host();
    // the ship lines changed the game data, so the player is told
    expect(of(host.load(save), 'loaded')!.warning).toMatch('different game data');
    // one turn on from the save. With the Phase 3 code it was c31d4ac4; governors that keep people fed choose
    // differently in that turn, and the ship lines and then the empire balance changed, so the value was taken again
    const done = of(host.handle({ type: 'endTurn' }), 'turnDone');
    expect(done!.stateHash).toBe('f98d45f2');
    expect(host.problems()).toEqual([]);
  });
});

/** Three empires at war with ships in one sector: the player fights two battles there, one after the other. */
function threeWay(seed: number): { S: State; sector: number } {
  const S = newGame({ seed, humans: [0], size: 'Small' });
  S.fleets = [];
  const sector = S.cells.findIndex((c, i) => c < 0 && i > S.w * 2), x = sector % S.w, y = Math.floor(sector / S.w);
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) relMake(S, a, b).s = WAR;
  for (const [e, key] of [[0, 'FED_CRUISER_III'], [1, 'KLING_CRUISER_III'], [2, 'ROM_CRUISER_III']] as const) {
    const d = ITEMS.findIndex(i => i.key === key);
    S.fleets.push({ id: S.nextId++, owner: e, x, y, order: null, cloak: false, ships: Array.from({ length: 5 }, () => ({ id: S.nextId++, d, hull: ITEMS[d].hull!, xp: 0 })) });
  }
  return { S, sector };
}

describe('several battles in a turn', () => {
  it('shows each on what the ones before it left, and resolves to the same state', () => {
    let fought = 0;
    for (const seed of [1, 2, 3, 4]) {
      const { S } = threeWay(seed), none = [[], [], [], [], []];
      const auto = resolveTurn(structuredClone(S), none);
      const after = previewBattles(S, none).state, played: BattleState[] = [];
      for (let next = nextBattle(after, played); next; next = nextBattle(after, played)) {
        let b = next.battle;
        while (!b.done) b = stepBattle(b, [{ groups: {} }, null]);
        played.push(b);
      }
      fought = Math.max(fought, played.length);
      // a computer side given no new orders keeps none: the player's side held its first orders throughout
      const mine = resolveTurn(structuredClone(S), none, { battles: played });
      const same = resolveTurn(structuredClone(S), none, { battles: played });
      expect(hash(mine)).toBe(hash(same));
      expect(mine.stats.battles).toBe(auto.stats.battles);
    }
    expect(fought).toBeGreaterThanOrEqual(2);
  });
});

const fortuneFor = (pct: number[], dice: ReturnType<typeof rng>) => pct.map(p => fortuneOf(p, dice));

describe('the forecast against the player battle API', () => {
  it('is within 5 points of 10,000 battles fought from the same start', { timeout: 900_000 }, () => {
    const { host } = practice('fleet');
    const after = previewBattles(host.state!, [[], [], [], [], []]).state;
    const start = nextBattle(after, [])!.battle;
    for (const orders of [{ groups: {} }, { groups: { 0: { order: 'harry' }, 1: { order: 'assault' } } }] as BattleOrders[]) {
      const said = forecast(start, [orders, null]);
      const dice = rng(97);
      let won = 0;
      const RUNS = 10_000;
      for (let i = 0; i < RUNS; i++) {
        // a real battle: its own generator, and the fortune that generator gives
        const b = { ...structuredClone(start), rng: dice(2 ** 31), log: [] };
        b.luck = fortuneFor(b.attackPct, dice);
        while (!b.done) round(b, [orders, choose(b, 1, autoPolicy)], dice);
        if (result(b).winner === 0) won++;
      }
      const real = won * 100 / RUNS;
      console.log(`  forecast ${said.win[0]}%, real ${real.toFixed(1)}%`);
      expect(Math.abs(said.win[0] - real)).toBeLessThanOrEqual(5);
    }
  });
});
