// The game as the worker holds it: messages in, messages out. No DOM, so it also runs in the tests.
import ui from '../../data/ui.json' with { type: 'json' };
import { newGame, resolveTurn, allAiOrders, legal, hash, SETUP, check } from '../../sim/src/index.ts';
import { CIVS, ITEMS, NE, R } from '../../sim/src/data.ts';
import { rng } from '../../sim/src/rng.ts';
import { cheb } from '../../sim/src/state.ts';
import type { State, Order } from '../../sim/src/types.ts';
import { buildView, diffView, decisions, eventViews, mapHash, powerView } from './view.ts';
import type { View } from './view.ts';
import type { FromWorker, Meta, NewGameOptions, ToWorker } from './protocol.ts';

export function meta(): Meta {
  return {
    title: ui.title,
    defaults: SETUP.defaults,
    turnLimit: R.victory.turnLimit,
    sizes: Object.entries(R.sizes as Record<string, number[]>).map(([key, [w, h]]) => ({ key, w, h })),
    shapes: Object.keys(SETUP.shapes),
    minorRaces: Object.entries(SETUP.minorRaces as Record<string, number>).map(([key, count]) => ({ key, count })),
    difficulties: Object.entries(SETUP.difficulty as Record<string, { aiPct: number }>).map(([key, d]) => ({ key, aiPct: d.aiPct })),
    levels: Object.entries(SETUP.levels as Record<string, { tech: number }>).map(([key, l]) => ({ key, tech: l.tech })),
    combat: SETUP.combat,
    victory: SETUP.victory,
    empires: Array.from({ length: NE }, (_, e) => ({ ...powerView(null, e), name: CIVS[e].name })),
    unclaimedColor: ui.unclaimedColor
  };
}

/** Test only: owners for every system and task forces everywhere, so the frame-rate check has a full map to draw. */
function crowd(S: State, fleets: number) {
  const r = rng(S.seed), homes = Array.from({ length: NE }, (_, e) => S.systems.find(s => s.home === e)!);
  for (const s of S.systems) if (s.owner < 0 && s.civ < 0 && s.planets.length) {
    const near = homes.map((h, e) => [cheb(h.x, h.y, s.x, s.y), e]).sort((a, b) => a[0] - b[0])[0];
    s.owner = near[1]; s.pop = 100; s.morale = 110;
  }
  const hull = S.fleets.map(f => f.ships[0].d);
  while (S.fleets.length < fleets) {
    const d = hull[r(hull.length)];
    S.fleets.push({ id: S.nextId++, owner: r(NE), x: r(S.w), y: r(S.h), ships: Array.from({ length: 1 + r(12) }, () => ({ id: S.nextId++, d, hull: ITEMS[d].hull!, xp: 0 })), order: null, cloak: false });
  }
  S.supplyVer++;
}

export class Host {
  state: State | null = null;
  private view: View | null = null;
  private player = 0;
  private reveal = false;
  private pending: Order[] = [];

  handle(m: ToWorker, now: () => number = () => 0): FromWorker[] {
    try {
      switch (m.type) {
        case 'init': return [{ type: 'meta', meta: meta() }];
        case 'newGame': return this.start(m.options);
        case 'orders': return this.orders(m.list);
        case 'endTurn': return this.endTurn(now);
        default: return [{ type: 'error', message: `${m.type} is not built yet` }];
      }
    } catch (error) {
      return [{ type: 'error', message: error instanceof Error ? error.message : String(error) }];
    }
  }

  private start(options: NewGameOptions): FromWorker[] {
    const { autoplay, bench, ...setup } = options;
    this.player = setup.empire ?? 0;
    const S = newGame(autoplay ? { ...setup, empire: undefined, humans: [] } : { ...setup, empire: this.player });
    const made = mapHash(S), start = hash(S);
    this.reveal = !!bench;
    if (bench) crowd(S, bench.fleets);
    this.state = S; this.view = null; this.pending = [];
    return [{ type: 'started', seed: S.seed, mapHash: made, stateHash: start }, ...this.publish()];
  }

  private orders(list: Order[]): FromWorker[] {
    const S = this.game();
    const refused = list.filter(o => !legal(S, this.player, o));
    this.pending.push(...list.filter(o => !refused.includes(o)));
    return refused.length ? [{ type: 'error', message: `${refused.length} order(s) refused` }] : [];
  }

  private endTurn(now: () => number): FromWorker[] {
    const S = this.game(), t0 = now();
    const orders = allAiOrders(S);
    if (S.humans.includes(this.player)) orders[this.player] = this.pending;
    // with the computer playing every side, it also plays on past a win
    else if (S.winner && !S.playOn) orders[S.empires.findIndex(E => E.alive)].push({ t: 'continue' });
    this.pending = [];
    resolveTurn(S, orders);
    const ms = now() - t0;
    return [...this.publish(), { type: 'turnDone', turn: S.turn, ms, ...S.humans.length === 0 && { stateHash: hash(S) } }];
  }

  /** For tests: the engine's own invariants on the current game. */
  problems(): string[] { return this.state ? check(this.state) : []; }

  private game(): State {
    if (!this.state) throw new Error('no game is running');
    return this.state;
  }

  private publish(): FromWorker[] {
    const S = this.game();
    const next = buildView(S, this.player, this.reveal);
    const changes = diffView(this.view, next);
    this.view = next;
    return [
      { type: 'changes', changes },
      { type: 'events', turn: S.turn - 1, events: eventViews(S, this.player) },
      { type: 'decisionsNeeded', list: decisions(S, this.player) }
    ];
  }
}
