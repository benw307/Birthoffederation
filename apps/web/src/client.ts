// The screen's side of the worker: sends messages, and keeps the visible game built from the changes it gets back.
import { useSyncExternalStore } from 'react';
import type { Changes, Decision, EmpireView, EventView, FleetView, FromWorker, Meta, NewGameOptions, OutpostView, PowerView, RouteView, SystemView, ToWorker, Vis, Winner } from '../../../packages/worker/src/protocol.ts';

export type Game = {
  w: number; h: number; player: number;
  cells: Uint8Array; range: Uint8Array;
  systems: Map<number, SystemView>; fleets: Map<number, FleetView>; outposts: Map<number, OutpostView>;
  powers: Map<number, PowerView>; routes: RouteView[]; empire: EmpireView; winner: Winner | null;
  /** Where each task force that moved this turn came from: its id to a sector. */
  trails: Map<number, number>;
};
export type Snapshot = {
  meta: Meta | null; game: Game | null; events: EventView[]; decisions: Decision[];
  mapHash: string; stateHash: string; busy: boolean; error: string; version: number;
};

let snap: Snapshot = { meta: null, game: null, events: [], decisions: [], mapHash: '', stateHash: '', busy: false, error: '', version: 0 };
const listeners = new Set<() => void>();
const set = (part: Partial<Snapshot>) => { snap = { ...snap, ...part, version: snap.version + 1 }; for (const l of listeners) l(); };

function apply(old: Game | null, c: Changes): Game {
  const g: Game = !old || c.full ? {
    w: c.w, h: c.h, player: c.player, cells: new Uint8Array(c.w * c.h), range: new Uint8Array(c.w * c.h),
    systems: new Map(), fleets: new Map(), outposts: new Map(), powers: new Map(), routes: [], empire: c.empire, winner: null, trails: new Map()
  } : { ...old, trails: new Map() };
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

const worker = new Worker(new URL('../../../packages/worker/src/worker.ts', import.meta.url), { type: 'module' });
const waiting: (() => void)[] = [];
worker.onmessage = (e: MessageEvent<FromWorker>) => {
  const m = e.data;
  if (m.type === 'meta') set({ meta: m.meta });
  else if (m.type === 'started') set({ mapHash: m.mapHash, stateHash: m.stateHash, game: null, events: [], error: '' });
  else if (m.type === 'changes') set({ game: apply(snap.game, m.changes) });
  else if (m.type === 'events') set({ events: m.events });
  else if (m.type === 'turnDone') { if (m.stateHash) set({ stateHash: m.stateHash }); }
  else if (m.type === 'decisionsNeeded') { set({ decisions: m.list, busy: false }); waiting.shift()?.(); }
  else if (m.type === 'error') { set({ error: m.message, busy: false }); waiting.shift()?.(); }
};
worker.onerror = e => { set({ error: e.message || 'The game stopped working.', busy: false }); waiting.shift()?.(); };
const send = (m: ToWorker) => worker.postMessage(m);
/** Sends a message that is answered with a new view, and waits for it. */
const ask = (m: ToWorker) => new Promise<void>(done => { waiting.push(done); set({ busy: true, error: '' }); send(m); });

export const client = {
  newGame: (options: NewGameOptions) => ask({ type: 'newGame', options }),
  endTurn: () => snap.busy ? Promise.resolve() : ask({ type: 'endTurn' }),
  keepPlaying: () => send({ type: 'orders', list: [{ t: 'continue' }] }),
  quit: () => set({ game: null, events: [], decisions: [] }),
  snapshot: () => snap
};
send({ type: 'init' });

export function useClient(): Snapshot {
  return useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, () => snap);
}
