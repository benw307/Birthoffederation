// The screen's side of the worker: sends messages, keeps the visible game built from the changes it gets back,
// and writes the autosave.
import { spawnSim } from './spawn.ts';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { autosave, latestAuto, watchStorage, read, write, clearPractice, PRACTICE_SLOT } from './storage.ts';
import type { Record_, StorageState } from './storage.ts';
import { backUp, connect } from './cloud.ts';
import type { Action, AttackResult, BattleAct, BattleFrame, BattleInfo, BattleOrders, Changes, Forecast, PracticeKind, Decision, EmpireView, EventView, FleetView, FromWorker, Meta, NewGameOptions, OutpostView, PowerView, Query, RouteView, SaveInfo, SystemView, ToWorker, TurnSummary, Vis, Winner } from '../../../packages/worker/src/protocol.ts';

export type Game = {
  w: number; h: number; player: number;
  cells: Uint8Array; range: Uint8Array;
  systems: Map<number, SystemView>; fleets: Map<number, FleetView>; outposts: Map<number, OutpostView>;
  powers: Map<number, PowerView>; routes: RouteView[]; empire: EmpireView; winner: Winner | null;
  /** Where each task force that moved this turn came from: its id to a sector. */
  trails: Map<number, number>;
};
export type Snapshot = {
  meta: Meta | null; game: Game | null; events: EventView[]; summary: TurnSummary | null; decisions: Decision[];
  mapHash: string; stateHash: string; busy: boolean; error: string; version: number;
  /** Rises whenever the game changes, so open screens ask again. */
  rev: number;
  /** Turns ended in this sitting, so the report opens once for each. */
  turnsPlayed: number;
  storage: StorageState;
  /** The turn held by the last autosave written. */
  savedTurn: number;
  seed: number;
  /** The autosave to offer when the game is opened. */
  resume: Record_ | null;
  /** The battle waiting for the player, with a picture of each round so far. */
  battle: { info: BattleInfo; frames: BattleFrame[] } | null;
  /** What the last turn's Attack System orders did, until the player has read it. */
  attacks: AttackResult[];
  /** A practice battle is on: nothing of it goes into the game's saves. `over` once it has been resolved. */
  practice: { kind: PracticeKind | null; over: boolean } | null;
  practiceSave: Record_ | null;
  /** The game on screen was just made, not loaded. */
  fresh: boolean;
};

let snap: Snapshot = { meta: null, game: null, events: [], summary: null, decisions: [], mapHash: '', stateHash: '', busy: false, error: '', version: 0, rev: 0, turnsPlayed: 0, storage: 'opening', savedTurn: 0, seed: 0, resume: null, battle: null, attacks: [], practice: null, practiceSave: null, fresh: false };
const listeners = new Set<() => void>();
const set = (part: Partial<Snapshot>) => { snap = { ...snap, ...part, version: snap.version + 1 }; for (const l of listeners) l(); };

function apply(old: Game | null, c: Changes): Game {
  const g: Game = !old || c.full ? {
    w: c.w, h: c.h, player: c.player, cells: new Uint8Array(c.w * c.h), range: new Uint8Array(c.w * c.h),
    systems: new Map(), fleets: new Map(), outposts: new Map(), powers: new Map(), routes: [], empire: c.empire, winner: null, trails: new Map()
  } : { ...old, trails: new Map(old.trails) };
  for (const [at, v] of c.cells) g.cells[at] = v as Vis;
  for (const [at, v] of c.range) g.range[at] = v;
  for (const s of c.systems) g.systems.set(s.cell, s);
  for (const f of c.fleets) {
    const before = g.fleets.get(f.id);
    if (before && before.cell !== f.cell) g.trails.set(f.id, before.cell);
    g.fleets.set(f.id, f);
  }
  for (const id of c.goneFleets) g.fleets.delete(id);
  for (const o of c.outposts) g.outposts.set(o.id, o);
  for (const id of c.goneOutposts) g.outposts.delete(id);
  for (const p of c.powers) g.powers.set(p.id, p);
  if (c.routes) g.routes = c.routes;
  g.empire = c.empire;
  g.winner = c.winner;
  return g;
}

const worker = spawnSim();
/** Callers waiting for a new view, oldest first, each told why its request failed, if it did. */
const waiting: ((error?: string) => void)[] = [];
const replies = new Map<number, (data: unknown, info?: SaveInfo) => void>();
let nextId = 1, refusal: string | undefined, benching = false;
/** The kind of practice asked for, so it can be started again. */
let practising: PracticeKind | null = null;
/** The practice games that play like a real one, on the whole game screen. */
export const isScenario = (kind: PracticeKind | null | undefined) => kind === 'diplomacy' || kind === 'intelligence' || kind === 'ending';
/** Callers waiting for the battle to move on. */
const fighting: (() => void)[] = [];
// battle messages are taken in order, each after its save is on the device
let battles = Promise.resolve();
const settle = (error?: string) => { refusal = undefined; waiting.shift()?.(error); };

worker.onmessage = (e: MessageEvent<FromWorker>) => {
  const m = e.data;
  if (m.type === 'meta') set({ meta: m.meta });
  else if (m.type === 'started') set({ mapHash: m.mapHash, stateHash: m.stateHash, seed: m.seed, game: null, events: [], summary: null, decisions: [], error: '', battle: null, attacks: [], practice: m.practice ? { kind: practising, over: false } : null });
  else if (m.type === 'battle') {
    battles = battles.then(async () => {
      if (m.save) {
        try {
          if (m.save.practice) await write(PRACTICE_SLOT, 'Practice battle', m.save.info, m.save.bytes);
          else await keep(m.save.info, m.save.bytes);
        } catch { set({ error: 'The battle could not be saved.' }); }
      }
      const old = snap.battle && m.info && snap.battle.info.key === m.info.key ? snap.battle.frames.slice(0, m.from) : [];
      set({ battle: m.info ? { info: m.info, frames: [...old, ...m.frames] } : null, busy: false });
      fighting.shift()?.();
    });
  }
  else if (m.type === 'attacks') set({ attacks: m.list });
  else if (m.type === 'changes') set({ game: apply(snap.game, m.changes) });
  else if (m.type === 'events') set({ events: m.events, summary: m.summary });
  else if (m.type === 'turnDone') {
    set({ stateHash: m.stateHash ?? '', turnsPlayed: snap.turnsPlayed + 1 });
    // a strategy practice goes on turn after turn and leaves the saved practice battle alone
    if (!snap.practice) void saveNow();
    else if (!isScenario(snap.practice.kind)) { set({ practice: { ...snap.practice, over: true }, practiceSave: null }); void clearPractice(); }
  }
  else if (m.type === 'acted') refusal = m.error;
  else if (m.type === 'loaded') { set({ stateHash: m.stateHash, error: m.warning ?? '' }); void saveNow(); }
  else if (m.type === 'decisionsNeeded') { set({ decisions: m.list, busy: false, rev: snap.rev + 1 }); settle(refusal); }
  else if (m.type === 'reply') { replies.get(m.id)?.(m.data, m.info); replies.delete(m.id); }
  else if (m.type === 'error') { set({ error: m.message, busy: false }); settle(m.message); fighting.shift()?.(); }
};
worker.onerror = e => { set({ error: e.message || 'The game stopped working.', busy: false }); settle(); };
const send = (m: ToWorker) => worker.postMessage(m);
/** Sends a message that is answered with a new view, and waits for it. */
const ask = (m: ToWorker, busy = true) => new Promise<string | undefined>(done => { waiting.push(done); if (busy) set({ busy: true, error: '' }); send(m); });
const request = <T>(make: (id: number) => ToWorker) => new Promise<{ data: T; info?: SaveInfo }>(done => {
  const id = nextId++;
  replies.set(id, (data, info) => done({ data: data as T, info }));
  send(make(id));
});

export async function saveBytes(): Promise<{ bytes: Uint8Array; info: SaveInfo } | null> {
  const r = await request<Uint8Array | null>(id => ({ type: 'save', id }));
  return r.data && r.info ? { bytes: r.data, info: r.info } : null;
}
/** Writes an autosave to the device and copies it to the cloud. */
async function keep(info: SaveInfo, bytes: Uint8Array) {
  const newer = await autosave(info, bytes);
  set({ savedTurn: info.turn });
  // the cloud has one autosave per game: the turns left behind by loading an older save get an entry of their own
  if (newer) await backUp(newer, newer.bytes, { key: `earlier-${newer.seed}-${newer.empire}-${newer.size}`, name: 'Earlier game' }, newer.when);
  void backUp(info, bytes);
}
// autosaves are written in the order they were asked for
let saving = Promise.resolve();
let soon: ReturnType<typeof setTimeout> | undefined;
function saveNow() {
  clearTimeout(soon); soon = undefined;
  // a practice game is only ever kept while its battle is on, by the battle's own saves
  if (benching || !snap.game || snap.practice) return saving;
  const taken = saveBytes();
  return saving = saving.then(async () => {
    const s = await taken;
    if (s) await keep(s.info, s.bytes);
  }).catch(() => set({ error: 'The autosave could not be written.' }));
}
const saveSoon = () => { clearTimeout(soon); soon = setTimeout(() => void saveNow(), 250); };
// a phone may close a page that is out of sight
addEventListener('pagehide', () => { if (soon) void saveNow(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && soon) void saveNow(); });

export const client = {
  newGame: (options: NewGameOptions) => { benching = !!options.bench; practising = options.practice ?? null; set({ turnsPlayed: 0, savedTurn: 0, fresh: true, practice: options.practice ? { kind: options.practice, over: false } : null }); return ask({ type: 'newGame', options }).then(e => { if (!e) void saveNow(); }); },
  load: (bytes: Uint8Array) => { benching = false; practising = null; set({ turnsPlayed: 0, savedTurn: 0, fresh: false, practice: null }); return ask({ type: 'load', bytes }); },
  /** Starts a ready-made game. A battle's seed is new each time, so the dice are too; a strategy practice opens the same way every time. */
  practice: (kind: PracticeKind) => client.newGame({ practice: kind, seed: isScenario(kind) ? 7 : crypto.getRandomValues(new Uint32Array(1))[0] >>> 1 }),
  battle: (act: BattleAct) => new Promise<void>(done => { fighting.push(done); set({ busy: true, error: '' }); send({ type: 'battle', act }); }),
  forecast: (orders: BattleOrders | null) => request<Forecast | null>(id => ({ type: 'forecast', id, orders })).then(r => r.data),
  clearAttacks: () => set({ attacks: [] }),
  endTurn: () => snap.busy ? Promise.resolve(undefined) : ask({ type: 'endTurn' }),
  /** An order or a choice on a screen. Resolves with why it was refused, or nothing. */
  act: (action: Action) => ask({ type: 'act', action }, false).then(e => { if (!e) saveSoon(); return e; }),
  query: <T>(query: Query) => request<T>(id => ({ type: 'query', id, query })).then(r => r.data),
  keepPlaying: () => ask({ type: 'orders', list: [{ t: 'continue' }] }, false).then(() => saveSoon()),
  clearError: () => set({ error: '' }),
  quit: () => {
    // a game left in the middle of a battle never answers its End Turn: the next game's answers must not go to it
    for (const done of waiting.splice(0)) done();
    for (const done of fighting.splice(0)) done();
    void saveNow().then(() => Promise.all([latestAuto(), read(PRACTICE_SLOT)])).then(([r, p]) => set({ resume: r ?? null, practiceSave: p ?? null }));
    set({ game: null, events: [], summary: null, decisions: [], battle: null, attacks: [], practice: null });
  },
  snapshot: () => snap
};
send({ type: 'init' });
watchStorage(storage => set({ storage }));
void latestAuto().then(r => set({ resume: r ?? null }));
void read(PRACTICE_SLOT).then(r => set({ practiceSave: r ?? null }));
void connect();

export function useClient(): Snapshot {
  return useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, () => snap);
}

/** The worker's answer to a query, asked again whenever the game changes. */
export function useQuery<T>(query: Query, rev: number): T | null {
  const [data, setData] = useState<{ key: string; value: T } | null>(null);
  const key = JSON.stringify(query);
  useEffect(() => {
    let live = true;
    void client.query<T>(query).then(value => { if (live) setData({ key, value }); });
    return () => { live = false; };
  }, [key, rev]);
  return data && data.key === key ? data.value : null;
}
