// The game as the worker holds it: messages in, messages out. No DOM, so it also runs in the tests.
import ui from '../../data/ui.json' with { type: 'json' };
import { newGame, resolveTurn, allAiOrders, hash, SETUP, check, previewBattles, nextBattle, replayBattle, stepBattle, hailBattle, forecast, battleResult, attackOutlook } from '../../sim/src/index.ts';
import type { BattleState, BEvent, AttackReport } from '../../sim/src/index.ts';
import { sight } from '../../sim/src/movement.ts';
import { apply, legal } from '../../sim/src/orders.ts';
import { CIVS, ITEMS, NE, R, NC } from '../../sim/src/data.ts';
import { rng } from '../../sim/src/rng.ts';
import { barred, buyCost, cheb, civIndex, fleetRange, itemCost, raiding, status, supply, sysAt, WAR, workforce, output } from '../../sim/src/state.ts';
import type { State, Order, System, QItem, Fleet } from '../../sim/src/types.ts';
import { buildView, className, diffView, decisions, eventViews, holdKey, mapHash, numberForces, powerView } from './view.ts';
import type { Numbers } from './view.ts';
import type { Holds, View } from './view.ts';
import { colonies, designName, firstSteps, goalFor, mark, news, reached, remember, researchGoals, standing, standingView, treasury } from './advice.ts';
import type { History, StepState } from './advice.ts';
import { cheatShips, fieldDb, objectDb, overview, systemDetail, taskForces, techView } from './screens.ts';
import { contactView, diploView, ending, intelView, scores, summaryView } from './strategy.ts';
import { SAVE_FORMAT, SAVE_VERSION, rulesHash } from './save.ts';
import type { SaveFile, War, BattleRecord } from './save.ts';
import { frameOf, numbering } from './battleView.ts';
import { practiceGame } from './practice.ts';
import type { Action, AttackResult, EndingView, AttackView, Brief, BattleAct, BattleFrame, BattleInfo, BattleOrders, EventView, Forecast, FromWorker, Meta, NewGameOptions, PowerView, PracticeKind, Query, SaveInfo, ToWorker, TurnSummary } from './protocol.ts';

export function meta(): Meta {
  return {
    title: ui.title,
    defaults: SETUP.defaults,
    turnLimit: R.victory.turnLimit,
    sizes: Object.entries(R.sizes as Record<string, number[]>).map(([key, [w, h]]) => ({ key, w, h })),
    maps: R.galaxy.maps,
    canonSizes: R.galaxy.canon.sizes,
    shapes: Object.keys(SETUP.shapes),
    minorRaces: Object.entries(SETUP.minorRaces as Record<string, number>).map(([key, count]) => ({ key, count })),
    difficulties: Object.entries(SETUP.difficulty as Record<string, { aiPct: number }>).map(([key, d]) => ({ key, aiPct: d.aiPct })),
    levels: Object.entries(SETUP.levels as Record<string, { tech: number; systems: number; races?: number }>).map(([key, l]) => ({ key, tech: l.tech, systems: l.systems, races: l.races ?? 0 })),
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

const WAITING = 'Finish the battle first.';
/** Practice games that are a single battle. The other practice games play like a real one, but are never saved. */
const DRILLS: PracticeKind[] = ['fleet', 'cloak', 'big', 'watch', 'attack'];
const sameQueue = (a: QItem | undefined, b: QItem | undefined) => JSON.stringify(a) === JSON.stringify(b);

/** The battle now on the screen. */
type Fight = { battle: BattleState; record: BattleRecord; side: number; numbers: Map<number, number>; powers: PowerView[]; frames: BattleFrame[]; hailRefused: boolean };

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
  /** Worlds that turned out to be taken when a colony ship was sent there, so they are not offered again. */
  private taken = new Set<number>();
  private numbers: Numbers = new Map();
  private notices: EventView[] = [];
  private toldIdle = new Set<number>();
  private news: Brief[] = [];
  private history: History = [];
  private goal: string | null = null;
  private steps: StepState = { done: [], off: false };
  private locks: boolean[] = Array(6).fill(false);
  /** Set while a turn waits on its battles. Then `state` is still the start of that turn. */
  private war: War | null = null;
  /** The state after that turn's movement, from which each battle is found. */
  private after: State | null = null;
  private fight: Fight | null = null;
  private attacks: AttackResult[] = [];
  private practice: PracticeKind | null = null;
  private contacts: number[] = [];
  private scores: number[][] = [];
  private cheated = false;
  private retired = false;
  /** Rises with each change to a battle, so the worker knows to write a save. */
  battleSteps = 0;

  handle(m: ToWorker, now: () => number = () => 0): FromWorker[] {
    try {
      switch (m.type) {
        case 'init': return [{ type: 'meta', meta: meta() }];
        case 'newGame': return this.start(m.options);
        case 'orders': return this.orders(m.list);
        case 'act': return this.act(m.action);
        case 'query': return [{ type: 'reply', id: m.id, data: this.query(m.query) }];
        case 'endTurn': return this.endTurn(now);
        case 'battle': return this.battle(m.act);
        case 'forecast': return [{ type: 'reply', id: m.id, data: this.forecast(m.orders) }];
        default: return [{ type: 'error', message: `${m.type} is not built yet` }];
      }
    } catch (error) {
      return [{ type: 'error', message: error instanceof Error ? error.message : String(error) }];
    }
  }

  private start(options: NewGameOptions): FromWorker[] {
    const { autoplay, bench, practice, ...setup } = options;
    this.war = null; this.after = null; this.fight = null; this.attacks = []; this.practice = practice ?? null;
    this.numbers = new Map(); this.notices = []; this.toldIdle = new Set();
    this.news = []; this.history = []; this.goal = null; this.steps = { done: [], off: false };
    this.contacts = []; this.scores = []; this.cheated = false; this.retired = false;
    if (practice) return this.startPractice(practice, setup.seed ?? 1);
    this.player = setup.empire ?? 0;
    const S = newGame(autoplay ? { ...setup, empire: undefined, humans: [] } : { ...setup, empire: this.player });
    const made = mapHash(S), start = hash(S);
    this.reveal = !!bench;
    if (bench) crowd(S, bench.fleets);
    this.state = S; this.preview = null; this.view = null; this.pending = []; this.holds = new Map(); this.taken.clear(); this.locks = Array(6).fill(false);
    return [{ type: 'started', seed: S.seed, mapHash: made, stateHash: start, practice: false }, ...this.publish(null)];
  }

  private startPractice(kind: PracticeKind, seed: number): FromWorker[] {
    const { S, player, pending, contacts = [], scores: rows = [] } = practiceGame(kind, seed);
    this.player = player; this.reveal = false; this.state = S; this.preview = null; this.view = null;
    this.pending = pending; this.contacts = contacts; this.scores = rows; this.cheated = false; this.retired = false; this.holds = new Map(); this.taken.clear(); this.locks = Array(6).fill(false);
    if (pending.length) this.replay();
    const started: FromWorker = { type: 'started', seed: S.seed, mapHash: mapHash(S), stateHash: hash(S), practice: true };
    // an attack starts at its own screen, and a strategy practice on the map; the other battles start at once
    return [started, ...this.publish(null), ...kind === 'attack' || !this.drill ? [] : this.endTurn(() => 0).filter(m => m.type === 'battle')];
  }

  private get drill(): boolean { return !!this.practice && DRILLS.includes(this.practice); }

  info(): SaveInfo {
    const S = this.game();
    return { turn: S.turn, empire: CIVS[this.player].short, seed: S.seed, size: S.size };
  }

  saveFile(): SaveFile {
    return { format: SAVE_FORMAT, version: SAVE_VERSION, rulesHash: rulesHash(), state: this.game(), player: this.player, pending: this.pending, holds: [...this.holds], locks: this.locks, war: this.war, attacks: this.attacks, practice: this.practice, numbers: [...this.numbers], notices: this.notices, toldIdle: [...this.toldIdle], news: this.news, history: this.history, goal: this.goal, steps: this.steps, contacts: this.contacts, scores: this.scores, cheated: this.cheated, retired: this.retired };
  }

  load(save: SaveFile): FromWorker[] {
    this.state = save.state; this.player = save.player; this.reveal = false; this.view = null; this.preview = null;
    this.pending = save.pending; this.holds = new Map(save.holds); this.locks = save.locks;
    this.war = save.war; this.attacks = save.attacks; this.practice = save.practice; this.after = null; this.fight = null;
    this.numbers = new Map(save.numbers ?? []); this.notices = save.notices ?? []; this.toldIdle = new Set(save.toldIdle ?? []);
    this.news = save.news ?? []; this.history = save.history ?? []; this.goal = save.goal ?? null; this.steps = save.steps ?? { done: [], off: true };
    this.contacts = save.contacts ?? []; this.scores = save.scores ?? []; this.cheated = !!save.cheated; this.retired = !!save.retired;
    if (this.pending.length) this.replay();
    const stateHash = hash(save.state);
    return [
      { type: 'started', seed: save.state.seed, mapHash: mapHash(save.state), stateHash, practice: !!save.practice },
      ...this.publish(null),
      { type: 'attacks', list: this.attacks },
      { type: 'loaded', info: this.info(), stateHash, ...save.rulesHash !== rulesHash() && { warning: 'This game was saved with different game data. It may not play as before.' } },
      // a game closed during a battle comes back to it, on the round it had reached
      ...this.war ? this.openNext() : []
    ];
  }

  /** What the screens show: the turn's start with the orders so far. */
  private now(): State { return this.preview ?? this.game(); }

  private replay() {
    this.preview = structuredClone(this.game());
    // what a taken-back order made impossible (an attack without its declaration of war) goes with it
    this.pending = this.pending.filter(o => apply(this.preview!, this.player, o));
  }

  /**
   * Takes one order back. Offers and new task forces draw their numbers from one counter, so later orders
   * that name a task force made this turn are pointed at the number it now gets.
   */
  private drop(at: number) {
    const made = (S: State, o: Order) => { const from = S.nextId; return apply(S, this.player, o) ? [from, S.nextId] as const : null; };
    const trial = structuredClone(this.game());
    const before = this.pending.map(o => made(trial, o));
    const now = new Map<number, number>(), kept: Order[] = [];
    this.preview = structuredClone(this.game());
    this.pending.forEach((old, i) => {
      if (i === at) return;
      const o: Order = { ...old };
      if ('fleet' in o) o.fleet = now.get(o.fleet) ?? o.fleet;
      if ('into' in o) o.into = now.get(o.into) ?? o.into;
      const got = made(this.preview!, o), was = before[i];
      if (!got) return;
      if (was) for (let k = 0; k < Math.min(was[1] - was[0], got[1] - got[0]); k++) now.set(was[0] + k, got[0] + k);
      kept.push(o);
    });
    this.pending = kept;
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
    if (o.t === 'sliders' || o.t === 'intel' || o.t === 'frame' || o.t === 'reserve') { this.pending = this.pending.filter(p => p.t !== o.t); this.pending.push(o); this.replay(); return true; }
    this.preview ??= structuredClone(this.game());
    apply(this.preview, this.player, o);
    this.pending.push(o);
    return true;
  }

  private orders(list: Order[]): FromWorker[] {
    if (this.war) return [{ type: 'error', message: WAITING }];
    const refused = list.filter(o => !this.take(o)).length;
    return [...refused ? [{ type: 'error' as const, message: `${refused} order(s) refused` }] : [], ...this.publish(undefined)];
  }

  private act(a: Action): FromWorker[] {
    // once movement has been shown, the turn's orders stand
    if (this.war) return [{ type: 'acted', error: WAITING }, ...this.publish(undefined)];
    const error = this.perform(a);
    return [{ type: 'acted', ...error && { error } }, ...this.publish(undefined)];
  }

  /** Turns one choice on a screen into orders. Returns why not, if it cannot be done. */
  private perform(a: Action): string | undefined {
    if ((a.a === 'queueAdd' || a.a === 'focus') && this.now().systems[this.now().cells[a.cell]]?.home === this.player && !this.steps.done.includes('build')) this.steps.done.push('build');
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
        if (s.pop < R.economy.popPerWorker && c !== 0 && a.delta > 0) return 'With so few people left, the only work is farming.';
        const spare = workforce(s) - work.reduce((x, y) => x + y, 0);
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
        // a ship paid for at a yard that has since lost its power may still make way
        const stuck = head?.k === 'item' && ITEMS[head.i].kind === 'ship' && output(S, s).yard < 0;
        if (head && !stuck && s.prog >= itemCost(S, s, head) && !sameQueue(queue[0], head)) return 'That item is paid for. It stays first until the turn ends.';
        manual(s);
        return give({ t: 'queue', sys: s.id, queue }, 'The first item must be one that can be built now.');
      }
      case 'buy': {
        const s = sys(a.cell);
        const cost = buyCost(S, s);
        // buying only hurries what is already chosen, so a governor stays on
        const unpowered = s.queue[0]?.k === 'item' && ITEMS[s.queue[0].i].kind === 'ship' && output(S, s).yard < 0;
        return give({ t: 'buy', sys: s.id }, unpowered ? 'The shipyard has no power. Build an energy plant first.' : S.empires[p].credits < cost ? `You need ${cost} credits.` : 'That cannot be bought now.');
      }
      case 'feed': {
        const s = sys(a.cell), farm: QItem = { k: 'fac', c: 0 };
        const queue = [farm, ...s.queue.filter(q => !(q.k === 'fac' && q.c === 0)).map(q => ({ ...q }))].slice(0, R.economy.queueMax);
        const head = s.queue[0];
        if (head && s.prog >= itemCost(S, s, head)) return 'What is first in the queue is paid for. Order the farm next turn.';
        if (!this.take({ t: 'queue', sys: s.id, queue })) return 'A farm cannot be built there now.';
        return a.buy ? give({ t: 'buy', sys: s.id }, 'The farm is first in the queue, but there are not enough credits to buy it.') : undefined;
      }
      case 'goal': {
        this.goal = a.key;
        if (a.key === null) return;
        const g = goalFor(S, p, a.key);
        if (!g) { this.goal = null; return 'There is nothing left to research for that.'; }
        return give({ t: 'sliders', sliders: g.sliders }, 'Those shares are not allowed.');
      }
      case 'stepsOff': this.steps.off = true; return;
      case 'cheat': {
        if (a.what === 'ships') {
          const s = sys(a.cell);
          const why = give({ t: 'cheat', what: 'ships', design: a.design, count: a.count, sys: s.id }, 'Those ships cannot be added there.');
          if (!why) this.cheated = true;
          return why;
        }
        const why = give({ t: 'cheat', what: a.what, ...a.amount !== undefined && { amount: a.amount } }, 'That cheat is not allowed.');
        if (!why) this.cheated = true;
        return why;
      }
      case 'war': return give({ t: 'war', to: a.to }, 'War cannot be declared on them.');
      case 'propose': {
        const { a: _, ...terms } = a;
        const why = give({ t: 'propose', ...terms }, a.credits && !a.perTurn && a.credits > S.empires[p].credits ? 'You do not have that many credits.' : 'That offer cannot be made.');
        if (!why && !this.steps.done.includes('offer')) this.steps.done.push('offer');
        return why;
      }
      case 'gift': {
        const why = give({ t: 'gift', to: a.to, amount: a.amount, ...a.system !== undefined && { system: a.system } }, a.amount > S.empires[p].credits ? 'You do not have that many credits.' : 'That gift cannot be sent.');
        if (!why && !this.steps.done.includes('offer')) this.steps.done.push('offer');
        return why;
      }
      case 'withdraw': {
        const at = this.pending.findLastIndex(o => (o.t === a.kind || (o.t === 'propose' && o.kind === a.kind)) && 'to' in o && o.to === a.to);
        if (at < 0) return 'There is nothing to take back.';
        this.drop(at);
        return;
      }
      case 'intel': return give({ t: 'intel', security: a.security, securityLock: a.securityLock, ops: a.ops }, 'Those shares are not allowed.');
      case 'specialty': return give({ t: 'specialty', to: a.to, kind: a.kind as 'General' }, 'That training cannot be ordered.');
      case 'frame': return give({ t: 'frame', blame: a.blame }, 'They cannot be blamed for it.');
      case 'contactSeen': this.contacts = this.contacts.filter(c => !a.ids.includes(c)); return;
      case 'retire': this.retired = true; return;
      case 'focus': return give({ t: 'governor', sys: sys(a.cell).id, focus: a.focus }, 'No such focus.');
      case 'demolish': return give({ t: 'demolish', sys: sys(a.cell).id, ...a.fac !== undefined ? { fac: a.fac } : { item: a.item } }, 'There is nothing there to scrap.');
      case 'switch': return give({ t: 'switch', sys: sys(a.cell).id, item: a.item, on: a.on }, 'That cannot be switched.');
      case 'order': {
        const x = a.cell % S.w, y = Math.floor(a.cell / S.w);
        force(a.fleet);
        const ok = this.take({ t: 'fleet', fleet: a.fleet, order: a.order, x, y, arg: a.arg, ...a.liberate !== undefined && { liberate: a.liberate } });
        if (ok) this.holds.delete(a.fleet);
        return ok ? undefined : this.whyNot(S, force(a.fleet), a.order, a.cell);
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
      case 'reserve': return give({ t: 'reserve', amount: a.amount }, 'That amount is not allowed.');
      case 'sliders': {
        this.locks = a.locks.slice(0, 6);
        this.goal = null;
        return give({ t: 'sliders', sliders: a.sliders }, 'Those shares are not allowed.');
      }
      case 'reply': return give({ t: 'reply', id: a.id, accept: a.accept }, 'That offer can no longer be accepted.');
    }
  }

  /** Why an order to a sector was refused, told only from what the player knows. */
  private whyNot(S: State, f: Fleet, order: string, at: number): string {
    const p = this.player, i = S.cells[at], sys = i < 0 ? null : S.systems[i];
    const here = f.x === at % S.w && f.y === Math.floor(at / S.w);
    if (!here && order !== 'raid') {
      if (barred(S, p)[at]) return 'A treaty closes that territory to your ships.';
      if (!supply(S, p, fleetRange(f))[at]) {
        const range = Object.entries(R.ships.ranges as Record<string, number>).find(([, v]) => v === fleetRange(f))?.[0] ?? '';
        return `Out of range: this task force has ${range} range from your systems and outposts.`;
      }
    }
    if ((order === 'colonize' || order === 'resettle' || order === 'attack') && !sys) return 'There is no star system there.';
    if (sys && order === 'colonize') {
      const owner = sight(S, p).seen[at] ? sys.owner : S.empires[p].known[i];
      if (owner >= 0) return 'That system is already settled.';
      if (!sys.pop && sys.owner < 0) return 'That system cannot be settled.';
      this.taken.add(at);
      return `Others have moved into ${sys.name} since your people last saw it.`;
    }
    if (sys && order === 'resettle') return sys.owner !== p ? 'Colonists can only be moved to one of your own systems.' : 'That world has no room for more people.';
    if (sys && order === 'attack') return sys.owner === p ? 'That system is yours.' : 'You are not at war with anyone there.';
    if (order === 'buildOutpost') return 'An outpost cannot be built there: the sector may already have a station.';
    if (order === 'buildStarbase') return 'A starbase is built on one of your own outposts.';
    return 'That order cannot be given there.';
  }

  /** Keeps the sliders on the research goal as fields fill, and says when it has been reached. */
  private followGoal(wanted: { item: number } | null | '' ): FromWorker[] {
    if (!this.goal) return [];
    const S = this.now(), p = this.player;
    if (wanted && reached(S, p, wanted.item)) {
      this.news.unshift({ level: 'news', cat: 'Research goal', title: `${designName(p, wanted.item)} can now be built`, detail: 'Choose your next research goal.', cell: null, acts: [{ label: 'Choose a goal', do: 'screen', screen: 'technology' }] });
      this.goal = null;
      return [];
    }
    const g = goalFor(S, p, this.goal);
    if (!g) this.goal = null; else this.take({ t: 'sliders', sliders: g.sliders });
    return [];
  }

  /** What there is to compare after a turn, so the report can say what was finished. */
  private inventory(S: State) {
    return {
      systems: new Map(S.systems.filter(s => s.owner === this.player).map(s => [s.id, { built: new Set(s.built), batteries: s.batteries.length, fac: s.fac.slice(), tier: s.tier.slice(), queued: s.queue.length }])),
      ships: new Set(S.fleets.filter(f => f.owner === this.player).flatMap(f => f.ships.map(s => s.id)))
    };
  }

  private finished(S: State, before: ReturnType<Host['inventory']>): EventView[] {
    const out: EventView[] = [], p = this.player;
    for (const s of S.systems) {
      const was = before.systems.get(s.id);
      if (s.owner !== p) { this.toldIdle.delete(s.id); continue; }
      const at = s.y * S.w + s.x, say = (text: string) => out.push({ cat: 'Colonies', title: `${s.name}: ${text}`, cell: at, open: true });
      if (was) {
        for (const i of s.built) if (!was.built.has(i)) say(`${ITEMS[i].name} finished`);
        if (s.batteries.length > was.batteries) say('orbital battery finished');
        const facility = ['food', 'industry', 'energy', 'research', 'intelligence'];
        s.fac.forEach((n, c) => { if (n > was.fac[c]) say(`${n - was.fac[c] === 1 ? 'a new' : `${n - was.fac[c]} new`} ${facility[c]} structure${n - was.fac[c] === 1 ? '' : 's'}`); });
        s.tier.forEach((n, c) => { if (n > was.tier[c]) say(`${facility[c]} structures upgraded`); });
      }
      // once for each time a system runs out of things to build
      if (s.queue.length) this.toldIdle.delete(s.id);
      else if (!this.toldIdle.has(s.id)) { this.toldIdle.add(s.id); say('nothing to build, so its industry makes trade goods (credits)'); }
    }
    const built = new Map<string, { n: number; at: number }>();
    for (const f of S.fleets) if (f.owner === p) for (const s of f.ships) if (!before.ships.has(s.id)) {
      const at = f.y * S.w + f.x, sys = sysAt(S, f.x, f.y), key = `${sys?.name ?? 'Your fleet'}|${className(p, s.d)}`;
      built.set(key, { n: (built.get(key)?.n ?? 0) + 1, at });
    }
    for (const [key, { n, at }] of built) {
      const [where, ship] = key.split('|');
      out.push({ cat: 'Colonies', title: `${where}: ${n > 1 ? `${n} × ` : ''}${ship} built`, cell: at });
    }
    return out;
  }

  private query(q: Query): unknown {
    const S = this.now(), p = this.player;
    switch (q.q) {
      case 'system': return systemDetail(S, p, q.cell);
      case 'overview': return overview(S, p);
      case 'tech': return techView(S, p, this.locks);
      case 'fieldDb': return fieldDb(S, p);
      case 'objectDb': return objectDb(S, p);
      case 'fleets': numberForces(S, p, this.numbers); return taskForces(S, p, this.holds, this.numbers);
      case 'attack': return this.attackView(S, q.fleet);
      case 'brief': return this.drill ? [] : [...standing(S, p).urgent, ...this.news];
      case 'standing': return standingView(S, p, this.history);
      case 'colonies': {
        const f = S.fleets.find(g => g.id === q.fleet && g.owner === p && g.ships.length);
        return f ? colonies(S, p, f, this.taken) : [];
      }
      case 'treasury': return treasury(S, p);
      case 'cheatShips': return cheatShips(S, p);
      case 'goals': return researchGoals(S, p, this.goal);
      case 'steps': { numberForces(S, p, this.numbers); return firstSteps(S, p, this.numbers, this.goal, this.steps); }
      case 'diplomacy': return diploView(S, p);
      case 'contact': {
        const v = contactView(S, p, q.id), sent = (t: 'war' | 'gift') => this.pending.some(o => o.t === t && o.to === q.id);
        return v && { ...v, warPending: sent('war'), giftPending: sent('gift') };
      }
      case 'newContacts': return this.contacts.map(id => contactView(S, p, id)).filter(x => !!x);
      case 'intel': return intelView(S, p);
      case 'summary': return { ...summaryView(S, p), events: [...eventViews(S, p), ...this.notices] };
      case 'ending': return this.ending(S);
    }
  }

  private ending(S: State): EndingView {
    const e = ending(S, this.player), over = !!e.winner || e.dead || this.retired;
    // the last row is the game as it stands, so a game saved before the graph existed still has one point
    const rows = over ? [...this.scores.filter(r => r[0] < S.turn), scores(S)] : [];
    return {
      ...e, retired: this.retired, cheated: this.cheated, practice: !!this.practice,
      graph: over ? { turns: rows.map(r => r[0]), series: S.empires.map((_, i) => ({ name: CIVS[i].short, color: powerView(S, i).color, me: i === this.player, values: rows.map(r => r[i + 1]) })) } : null
    };
  }

  /** What an attack by this task force faces, at its target or where it stands. Only for a system in sight. */
  private attackView(S: State, fleet: number): AttackView | null {
    const p = this.player, f = S.fleets.find(g => g.id === fleet && g.owner === p && g.ships.length);
    if (!f) return null;
    const o = f.order?.t === 'attack' ? f.order : null;
    const sys = sysAt(S, o?.x ?? f.x, o?.y ?? f.y);
    if (!sys || !sys.pop || sys.owner === p || (sys.owner >= 0 && status(S, p, sys.owner) !== WAR)) return null;
    const at = sys.y * S.w + sys.x;
    if (!sight(S, p).seen[at]) return null;
    // the odds are those of the task force standing at the system
    const there = { ...f, x: sys.x, y: sys.y };
    const { fire, ...rest } = attackOutlook(S, there, sys, !!o?.liberate);
    return {
      fleet, cell: at, system: sys.name, owner: CIVS[sys.owner >= 0 ? civIndex(S, sys.owner) : sys.civ]?.short ?? 'no one', here: f.x === sys.x && f.y === sys.y,
      ordered: !!o, liberate: !!o?.liberate, population: sys.pop, fire, ...rest
    };
  }

  private totals(S: State): TurnSummary {
    const own = S.systems.filter(s => s.owner === this.player);
    return {
      turn: S.turn, credits: S.empires[this.player].credits, population: own.reduce((a, s) => a + s.pop, 0), systems: own.length,
      ships: S.fleets.reduce((a, f) => a + (f.owner === this.player ? f.ships.length : 0), 0)
    };
  }

  private endTurn(now: () => number): FromWorker[] {
    if (this.war) return [{ type: 'error', message: WAITING }];
    const S = this.game();
    if (this.retired) return [{ type: 'error', message: 'You have retired from this game.' }];
    if (S.humans.includes(this.player) && !S.empires[this.player].alive) return [{ type: 'error', message: 'Your empire has fallen.' }];
    // a battle practice turn is only its battle: the computer gives no orders
    const orders: Order[][] = this.drill ? Array.from({ length: NE }, () => []) : allAiOrders(S);
    // ending a turn after a win is playing on: "Keep playing" and End Turn mean the same
    if (S.humans.includes(this.player)) orders[this.player] = S.winner && !S.playOn && !this.pending.some(o => o.t === 'continue') ? [...this.pending, { t: 'continue' }] : this.pending;
    // with the computer playing every side, it also plays on past a win
    else if (S.winner && !S.playOn) orders[S.empires.findIndex(E => E.alive)].push({ t: 'continue' });
    if (S.setup.combat !== 'Automatic' && S.humans.includes(this.player)) {
      const { state, battles } = previewBattles(S, orders);
      if (battles.length) {
        this.war = { orders, records: [] }; this.after = state;
        const out = this.openNext();
        // a battle found beforehand can be gone once earlier ones are fought
        return this.war ? out : [...out];
      }
    }
    return this.resolve(orders, [], now);
  }

  private resolve(orders: Order[][], records: BattleRecord[], now: () => number): FromWorker[] {
    const S = this.game(), t0 = now(), before = this.totals(S), had = this.inventory(S), was = remember(S, this.player), wanted = this.goal && goalFor(S, this.player, this.goal), reports: AttackReport[] = [];
    this.war = null; this.after = null; this.fight = null;
    this.pending = []; this.preview = null;
    resolveTurn(S, orders, { battles: records, reports });
    const ms = now() - t0, after = this.totals(S), p = this.player;
    const name = (e: number) => e < 0 ? 'no one' : CIVS[civIndex(S, e)].short;
    this.attacks = reports.filter(r => r.attacker === p || r.defender === p).map(({ sys, attacker, defender, ...r }) => ({
      ...r, cell: S.systems[sys].y * S.w + S.systems[sys].x, system: S.systems[sys].name, attacker: name(attacker), defender: name(defender), mine: attacker === p
    }));
    this.notices = this.drill ? [] : this.finished(S, had);
    this.news = this.drill ? [] : news(S, this.player, was);
    if (!this.drill) {
      for (const [other, before_] of was.met) if (!before_ && status(S, p, other) && !this.contacts.includes(other)) this.contacts.push(other);
      if (!this.scores.length) this.scores.push(was.score);
      this.scores.push(scores(S));
      if (!this.history.length) this.history.push([before.turn, ...mark(S, this.player).slice(1) as [number, number]]);
      this.history.push(mark(S, this.player));
      if (this.history.length > 500) this.history.shift();
    }
    const followed = this.followGoal(wanted);
    const summary = { turn: after.turn, credits: after.credits - before.credits, population: after.population - before.population, systems: after.systems - before.systems, ships: after.ships - before.ships, urgent: this.drill ? 0 : standing(S, p).urgent.length + this.news.length };
    return [...followed, ...this.publish(summary), { type: 'attacks', list: this.attacks }, { type: 'turnDone', turn: S.turn, ms, stateHash: hash(S) }];
  }

  /** Brings up the next battle, or, with none left, resolves the turn with those the player fought. */
  private openNext(): FromWorker[] {
    const war = this.war!, S = this.game();
    this.after ??= previewBattles(S, war.orders).state;
    const next = nextBattle(this.after, war.records.filter(r => r.done));
    if (!next) {
      const done = this.resolve(war.orders, war.records, () => 0);
      return [{ type: 'battle', info: null, frames: [], from: 0 }, ...done];
    }
    const battle = next.battle, side = next.watch ? -1 : battle.powers.findIndex(p => p === this.player);
    const same = (r: BattleRecord) => r.turn === battle.turn && r.sector === battle.sector && r.powers[0] === battle.powers[0] && r.powers[1] === battle.powers[1] && r.start === battle.start;
    let record = war.records.find(r => !r.done && same(r));
    if (!record) {
      // an unfinished record that no longer matches anything, after a change to the game's data, is dropped
      war.records = war.records.filter(r => r.done);
      record = { sector: battle.sector, turn: battle.turn, powers: battle.powers, start: battle.start, hailed: null, log: [], auto: false, fought: false, done: false };
      war.records.push(record);
    }
    const powers = battle.powers.map(p => powerView(this.after, p)), numbers = numbering(battle);
    const fight: Fight = { battle, record, side, numbers, powers, hailRefused: false, frames: [frameOf(battle, side, numbers, powers, [])] };
    fight.battle = replayBattle(this.after, battle, record, (b, seen) => fight.frames.push(frameOf(b, side, numbers, powers, seen)));
    this.fight = fight;
    this.battleSteps++;
    return [this.battleMessage(0)];
  }

  private battleMessage(from: number): FromWorker {
    const f = this.fight!;
    return { type: 'battle', info: this.battleInfo(f), frames: f.frames.slice(from), from };
  }

  private battleInfo(f: Fight): BattleInfo {
    const S = this.after!, b = f.battle, x = b.sector % S.w, y = Math.floor(b.sector / S.w), sys = sysAt(S, x, y);
    const known = sys && S.empires[this.player].known[sys.id] !== -2;
    const place = known ? sys.name : `sector ${x + 1}-${y + 1}`;
    const names = f.powers.map(p => p.short), foe = f.side < 0 ? -1 : 1 - f.side;
    let contact: string;
    if (f.side < 0) contact = `The ${names[0]} and the ${names[1]} are fighting in your system. You may watch, but give no orders.`;
    else {
      const mine = b.powers[f.side], them = b.powers[foe];
      const why = status(S, mine, them) === WAR ? 'You are at war.' : raiding(S, them, mine, b.sector) ? 'They are raiding you.' : 'You are raiding them.';
      contact = `Your forces meet the ${names[foe]} at ${place}. ${why}`;
    }
    const planet = sys?.planets.find(p => !['UNINHABITABLE', 'HOSTILE'].includes(p.type))?.type ?? sys?.planets[0]?.type;
    return {
      key: `${b.turn}:${b.sector}:${b.powers.join('-')}`, side: f.side, stage: f.record.fought ? 'fight' : 'initiate', auto: f.record.auto,
      place, contact, planet: planet ? planet.toLowerCase().replace(/[ _]/g, '') : null, hailRefused: f.hailRefused,
      result: b.done ? this.battleOutcome(f, place) : null, forecastRuns: R.battle.forecastRuns
    };
  }

  private battleOutcome(f: Fight, place: string): { title: string; text: string } {
    const r = battleResult(f.battle), names = f.powers.map(p => p.short);
    const lost = (s: number) => `${s === f.side ? 'you' : `the ${names[s]}`} lost ${r.lost[s]}`;
    const fled = [0, 1].filter(s => r.gone[s].length).map(s => ` ${r.gone[s].length} of ${s === f.side ? 'your' : `the ${names[s]}`} ships retreated.`).join('');
    // leaving with every ship is a withdrawal, not a defeat
    const withdrew = f.side >= 0 && r.winner !== f.side && !r.lost[f.side] && r.gone[f.side].length > 0;
    const title = withdrew ? `You withdrew from ${place}` : r.hail ? (r.rounds ? `The battle at ${place} is broken off` : `No battle at ${place}`)
      : r.winner < 0 ? (fled ? `The battle at ${place} is over` : `Draw at ${place}`)
        : f.side < 0 ? `The ${names[r.winner]} hold ${place}` : r.winner === f.side ? `Victory at ${place}` : `Defeat at ${place}`;
    const text = r.hail && !r.rounds ? 'Every side hailed. No shot was fired.' : `After ${r.rounds} turn${r.rounds === 1 ? '' : 's'}, ${lost(0)} and ${lost(1)} ship${r.lost[1] === 1 ? '' : 's'}.${fled}`;
    return { title, text };
  }

  private battle(act: BattleAct): FromWorker[] {
    const f = this.fight;
    if (!this.war || !f) return [{ type: 'error', message: 'There is no battle to fight.' }];
    const { record } = f, from = f.frames.length;
    const step = (orders: BattleOrders | null) => {
      const both: (BattleOrders | null)[] = [null, null];
      if (f.side >= 0) both[f.side] = orders;
      const seen: BEvent[] = [];
      f.battle = stepBattle(f.battle, both, seen);
      record.log = f.battle.log;
      f.frames.push(frameOf(f.battle, f.side, f.numbers, f.powers, seen));
    };
    if (act.a === 'end') {
      if (!f.battle.done) return [{ type: 'error', message: 'The battle is not over.' }];
      record.done = true;
      this.fight = null;
      this.battleSteps++;
      return this.openNext();
    }
    if (f.battle.done) return [{ type: 'error', message: 'The battle is over.' }];
    if (act.a === 'hail') {
      if (record.fought || f.side < 0) return [{ type: 'error', message: 'It is too late to hail.' }];
      const after = hailBattle(f.battle, f.side);
      if (after.done) { f.battle = after; record.hailed = f.side; record.fought = true; f.frames.push(frameOf(after, f.side, f.numbers, f.powers, [{ k: 'hail' }])); }
      else f.hailRefused = true;
    } else if (act.a === 'fight') record.fought = true;
    else if (act.a === 'auto') {
      // only from the Initiate Combat window: the whole battle at once
      if (record.fought) return [{ type: 'error', message: 'The battle has begun.' }];
      record.fought = true; record.auto = true;
      while (!f.battle.done) step(null);
    } else {
      record.fought = true;
      record.auto ||= act.auto;
      step(record.auto || f.side < 0 ? null : act.orders);
    }
    this.battleSteps++;
    return [this.battleMessage(from)];
  }

  private forecast(orders: BattleOrders | null): Forecast | null {
    const f = this.fight;
    if (!f || f.side < 0 || f.battle.done) return null;
    const both: (BattleOrders | null)[] = [null, null];
    both[f.side] = orders;
    const r = forecast(f.battle, both, R.battle.forecastRuns, f.side);
    return { win: r.win[f.side], draw: r.draw, loss: r.win[1 - f.side], mine: r.lost[f.side] ?? 0, theirs: r.lost[1 - f.side] };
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
    numberForces(S, this.player, this.numbers);
    const next = buildView(S, this.player, this.reveal, this.holds, this.numbers);
    const changes = diffView(this.view, next);
    this.view = next;
    return [
      { type: 'changes', changes },
      ...summary !== undefined ? [{ type: 'events' as const, turn: S.turn - 1, events: [...eventViews(S, this.player), ...this.notices], summary }] : [],
      { type: 'decisionsNeeded', list: decisions(S, this.player, this.holds, this.numbers) }
    ];
  }
}
