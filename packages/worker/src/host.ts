// The game as the worker holds it: messages in, messages out. No DOM, so it also runs in the tests.
import ui from '../../data/ui.json' with { type: 'json' };
import { newGame, resolveTurn, allAiOrders, hash, SETUP, check } from '../../sim/src/index.ts';
import { apply, legal } from '../../sim/src/orders.ts';
import { CIVS, ITEMS, NE, R, NC } from '../../sim/src/data.ts';
import { rng } from '../../sim/src/rng.ts';
import { buyCost, cheb, itemCost } from '../../sim/src/state.ts';
import type { State, Order, System, QItem } from '../../sim/src/types.ts';
import { buildView, diffView, decisions, eventViews, holdKey, mapHash, powerView } from './view.ts';
import type { Holds, View } from './view.ts';
import { fieldDb, objectDb, overview, systemDetail, taskForces, techView } from './screens.ts';
import { SAVE_FORMAT, SAVE_VERSION, rulesHash } from './save.ts';
import type { SaveFile } from './save.ts';
import type { Action, FromWorker, Meta, NewGameOptions, Query, SaveInfo, ToWorker, TurnSummary } from './protocol.ts';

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

const sameQueue = (a: QItem | undefined, b: QItem | undefined) => JSON.stringify(a) === JSON.stringify(b);

export class Host {
  /** The game at the start of this turn: what is saved and resolved. */
  state: State | null = null;
  /** The same with the orders given this turn applied, which is what the screens show. */
  private preview: State | null = null;
  private view: View | null = null;
  private player = 0;
  private reveal = false;
  private pending: Order[] = [];
  private holds: Holds = new Map();
  private locks: boolean[] = Array(6).fill(false);

  handle(m: ToWorker, now: () => number = () => 0): FromWorker[] {
    try {
      switch (m.type) {
        case 'init': return [{ type: 'meta', meta: meta() }];
        case 'newGame': return this.start(m.options);
        case 'orders': return this.orders(m.list);
        case 'act': return this.act(m.action);
        case 'query': return [{ type: 'reply', id: m.id, data: this.query(m.query) }];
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
    this.state = S; this.preview = null; this.view = null; this.pending = []; this.holds = new Map(); this.locks = Array(6).fill(false);
    return [{ type: 'started', seed: S.seed, mapHash: made, stateHash: start }, ...this.publish(null)];
  }

  info(): SaveInfo {
    const S = this.game();
    return { turn: S.turn, empire: CIVS[this.player].short, seed: S.seed, size: S.size };
  }

  saveFile(): SaveFile {
    return { format: SAVE_FORMAT, version: SAVE_VERSION, rulesHash: rulesHash(), state: this.game(), player: this.player, pending: this.pending, holds: [...this.holds], locks: this.locks };
  }

  load(save: SaveFile): FromWorker[] {
    this.state = save.state; this.player = save.player; this.reveal = false; this.view = null; this.preview = null;
    this.pending = save.pending; this.holds = new Map(save.holds); this.locks = save.locks;
    if (this.pending.length) this.replay();
    const stateHash = hash(save.state);
    return [
      { type: 'started', seed: save.state.seed, mapHash: mapHash(save.state), stateHash },
      ...this.publish(null),
      { type: 'loaded', info: this.info(), stateHash, ...save.rulesHash !== rulesHash() && { warning: 'This game was saved with different game data. It may not play as before.' } }
    ];
  }

  /** What the screens show: the turn's start with the orders so far. */
  private now(): State { return this.preview ?? this.game(); }

  private replay() {
    this.preview = structuredClone(this.game());
    for (const o of this.pending) apply(this.preview, this.player, o);
  }

  /** Takes an order if it is legal now. Returns false if it is not. */
  private take(o: Order): boolean {
    if (!legal(this.now(), this.player, o)) return false;
    // an order that only replaces an earlier one of its kind takes its place, so changing one's mind costs nothing
    const same = (p: Order) => p.t === o.t && 'sys' in p && 'sys' in o && p.sys === o.sys;
    if (o.t === 'queue' || o.t === 'workers' || o.t === 'governor') {
      const bought = this.pending.map((p, i) => p.t === 'buy' && p.sys === o.sys ? i : -1).reduce((a, b) => Math.max(a, b), -1);
      const kept = this.pending.filter((p, i) => i < bought || !same(p));
      if (kept.length < this.pending.length) { this.pending = [...kept, o]; this.replay(); return true; }
    }
    if (o.t === 'sliders') { this.pending = this.pending.filter(p => p.t !== 'sliders'); this.pending.push(o); this.replay(); return true; }
    this.preview ??= structuredClone(this.game());
    apply(this.preview, this.player, o);
    this.pending.push(o);
    return true;
  }

  private orders(list: Order[]): FromWorker[] {
    const refused = list.filter(o => !this.take(o)).length;
    return [...refused ? [{ type: 'error' as const, message: `${refused} order(s) refused` }] : [], ...this.publish(undefined)];
  }

  private act(a: Action): FromWorker[] {
    const error = this.perform(a);
    return [{ type: 'acted', ...error && { error } }, ...this.publish(undefined)];
  }

  /** Turns one choice on a screen into orders. Returns why not, if it cannot be done. */
  private perform(a: Action): string | undefined {
    const S = this.now(), p = this.player;
    const sys = (at: number): System => {
      const s = S.systems[S.cells[at]];
      if (!s || s.owner !== p) throw new Error('That system is not yours.');
      return s;
    };
    const force = (id: number) => {
      const f = S.fleets.find(g => g.id === id && g.owner === p && g.ships.length);
      if (!f) throw new Error('That task force is gone.');
      return f;
    };
    const give = (o: Order, why: string) => this.take(o) ? undefined : why;
    /** A player's own change takes a system back from its governor. */
    const manual = (s: System) => { if (s.focus) this.take({ t: 'governor', sys: s.id, focus: null }); };
    switch (a.a) {
      case 'worker': {
        const s = sys(a.cell), work = s.work.slice(), c = a.facility;
        if (!(c >= 0 && c < NC)) return 'No such facility.';
        const spare = Math.floor(s.pop / R.economy.popPerWorker) - work.reduce((x, y) => x + y, 0);
        if (a.delta > 0 && (spare <= 0 || work[c] >= s.fac[c])) return spare <= 0 ? 'Every worker is busy. Take one from somewhere first.' : 'There is no free structure for another worker.';
        work[c] = Math.max(0, work[c] + Math.sign(a.delta));
        manual(s);
        return give({ t: 'workers', sys: s.id, workers: work }, 'Those workers cannot be assigned.');
      }
      case 'queueAdd': {
        const s = sys(a.cell);
        if (s.queue.length >= R.economy.queueMax) return 'The queue is full.';
        const queue = [...s.queue.map(q => ({ ...q })), a.item];
        manual(s);
        return give({ t: 'queue', sys: s.id, queue }, 'That cannot be built here now.');
      }
      case 'queueMove':
      case 'queueRemove': {
        const s = sys(a.cell), queue = s.queue.map(q => ({ ...q }));
        if (a.a === 'queueMove') { if (!queue[a.from] || !queue[a.to]) return 'No such place in the queue.'; queue.splice(a.to, 0, ...queue.splice(a.from, 1)); }
        else { if (!queue[a.at]) return 'No such place in the queue.'; queue.splice(a.at, 1); }
        const head = s.queue[0];
        if (head && s.prog >= itemCost(S, s, head) && !sameQueue(queue[0], head)) return 'That item is paid for. It stays first until the turn ends.';
        manual(s);
        return give({ t: 'queue', sys: s.id, queue }, 'The first item must be one that can be built now.');
      }
      case 'buy': {
        const s = sys(a.cell);
        const cost = buyCost(S, s);
        manual(s);
        return give({ t: 'buy', sys: s.id }, S.empires[p].credits < cost ? `You need ${cost} credits.` : 'That cannot be bought now.');
      }
      case 'focus': return give({ t: 'governor', sys: sys(a.cell).id, focus: a.focus }, 'No such focus.');
      case 'switch': return give({ t: 'switch', sys: sys(a.cell).id, item: a.item, on: a.on }, 'That cannot be switched.');
      case 'order': {
        const x = a.cell % S.w, y = Math.floor(a.cell / S.w);
        force(a.fleet);
        const ok = this.take({ t: 'fleet', fleet: a.fleet, order: a.order, x, y, arg: a.arg });
        if (ok) this.holds.delete(a.fleet);
        return ok ? undefined : a.order === 'move' ? 'Out of supply range, or closed by a treaty.' : 'That order cannot be given there.';
      }
      case 'halt': return give({ t: 'halt', fleet: a.fleet }, 'That task force is gone.');
      case 'cloak': return give({ t: 'cloak', fleet: a.fleet, on: a.on }, 'Not every ship can cloak.');
      case 'hold': {
        const f = force(a.fleet);
        if (a.on) this.holds.set(f.id, holdKey(S, f)); else this.holds.delete(f.id);
        return;
      }
      case 'scrap': return give({ t: 'scrap', fleet: a.fleet, ship: a.ship }, 'That ship is gone.');
      case 'redeploy': {
        const f = force(a.fleet), all = a.ships.length === f.ships.length;
        if (!a.ships.length) return 'Choose the ships to move.';
        const full = `A task force holds at most ${R.fleet.cap} ships, and you may have ${R.fleet.maxFleets} task forces.`;
        if (a.into === null) return all ? 'Leave at least one ship behind.' : give({ t: 'split', fleet: f.id, ships: a.ships }, full);
        const to = force(a.into);
        if (to.x !== f.x || to.y !== f.y) return 'Both task forces must be in the same sector.';
        if (to.ships.length + a.ships.length > R.fleet.cap) return full;
        if (all) return give({ t: 'merge', fleet: f.id, into: to.id }, full);
        // moving some ships is forming a task force of them and joining that one on
        const id = S.nextId;
        if (!this.take({ t: 'split', fleet: f.id, ships: a.ships })) return full;
        return give({ t: 'merge', fleet: id, into: to.id }, full);
      }
      case 'sliders': {
        this.locks = a.locks.slice(0, 6);
        return give({ t: 'sliders', sliders: a.sliders }, 'Those shares are not allowed.');
      }
      case 'reply': return give({ t: 'reply', id: a.id, accept: a.accept }, 'That offer can no longer be accepted.');
    }
  }

  private query(q: Query): unknown {
    const S = this.now(), p = this.player;
    switch (q.q) {
      case 'system': return systemDetail(S, p, q.cell);
      case 'overview': return overview(S, p);
      case 'tech': return techView(S, p, this.locks);
      case 'fieldDb': return fieldDb(S, p);
      case 'objectDb': return objectDb(S, p);
      case 'fleets': return taskForces(S, p, this.holds);
    }
  }

  private totals(S: State): TurnSummary {
    const own = S.systems.filter(s => s.owner === this.player);
    return {
      turn: S.turn, credits: S.empires[this.player].credits, population: own.reduce((a, s) => a + s.pop, 0), systems: own.length,
      ships: S.fleets.reduce((a, f) => a + (f.owner === this.player ? f.ships.length : 0), 0)
    };
  }

  private endTurn(now: () => number): FromWorker[] {
    const S = this.game(), t0 = now(), before = this.totals(S);
    const orders = allAiOrders(S);
    if (S.humans.includes(this.player)) orders[this.player] = this.pending;
    // with the computer playing every side, it also plays on past a win
    else if (S.winner && !S.playOn) orders[S.empires.findIndex(E => E.alive)].push({ t: 'continue' });
    this.pending = []; this.preview = null;
    resolveTurn(S, orders);
    const ms = now() - t0, after = this.totals(S);
    const summary = { turn: after.turn, credits: after.credits - before.credits, population: after.population - before.population, systems: after.systems - before.systems, ships: after.ships - before.ships };
    return [...this.publish(summary), { type: 'turnDone', turn: S.turn, ms, stateHash: hash(S) }];
  }

  /** For tests: the engine's own invariants on the current game. */
  problems(): string[] { return this.state ? check(this.state) : []; }

  private game(): State {
    if (!this.state) throw new Error('no game is running');
    return this.state;
  }

  /** `summary` undefined means no turn has passed, so the screen keeps the turn's report. */
  private publish(summary: TurnSummary | null | undefined): FromWorker[] {
    const S = this.now();
    const next = buildView(S, this.player, this.reveal, this.holds);
    const changes = diffView(this.view, next);
    this.view = next;
    return [
      { type: 'changes', changes },
      ...summary !== undefined ? [{ type: 'events' as const, turn: S.turn - 1, events: eventViews(S, this.player), summary }] : [],
      { type: 'decisionsNeeded', list: decisions(S, this.player, this.holds) }
    ];
  }
}
