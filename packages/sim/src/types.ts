import type { Planet } from './data.ts';

/** Owner codes: -1 none, 0..NE-1 empires, NE+m minor race m. */
export type Power = number;
/** `p` is the progress of a ship waiting in a further build slot of the shipyard. */
export type QItem = { k: 'fac'; c: number } | { k: 'up'; c: number } | { k: 'item'; i: number; p?: number };
export type System = {
  id: number; x: number; y: number; name: string; star: string; planets: Planet[]; bonuses: string[];
  owner: Power; pop: number; food: number; morale: number; unrest: number;
  fac: number[]; tier: number[]; work: number[]; built: number[]; off: number[]; batteries: number[];
  queue: QItem[]; prog: number; focus: string | null; civ: number; home: number; causes: [string, number][];
};
export type Ship = { id: number; d: number; hull: number; xp: number };
export type FleetOrder = { t: string; x: number; y: number; arg?: number; work?: number };
export type Fleet = { id: number; owner: Power; x: number; y: number; ships: Ship[]; order: FleetOrder | null; cloak: boolean; avoid?: boolean };
export type Outpost = { id: number; owner: Power; x: number; y: number; d: number; hull: number };
export type Empire = {
  id: number; alive: boolean; credits: number; res: number[]; level: number[]; sliders: number[];
  charted: number[]; known: number[]; knownPop: number[]; tactics: string | null;
  deadly: number[]; // wormhole links this empire has lost ships in
  popStreak: number; weakStreak: number; homeLost: boolean; security: number; ops: IntelOp[]; peace: number; broke: boolean;
  memo: { posture: string; fronts: number[] }; income: number; trade: number;
};
export type IntelOp = { to: number; mode: 'espionage' | 'sabotage'; weight: number };
export type Minor = { civ: number; sys: number; member: number; subjugated: boolean };
export type Memory = { a: Power; b: Power; k: string; w: number };
export type Rel = { s: number; trade: boolean; research: boolean; until: number; tradeUntil: number; researchUntil: number; gift: number };
export type Proposal = { id: number; from: Power; to: Power; kind: string; third?: number; turns?: number; turn: number };
export type State = {
  v: number; seed: number; size: string; w: number; h: number; turn: number; turnLimit: number; supplyVer: number; nextId: number;
  rand: { map: number; combat: number; ai: number; events: number };
  cells: number[]; links: number[][]; unstable: number[]; // links that destroy every ship entering
  systems: System[]; empires: Empire[]; minors: Minor[]; fleets: Fleet[]; outposts: Outpost[];
  rel: Record<string, Rel>; memories: Memory[]; proposals: Proposal[]; humans: number[];
  log: { e: Power; k: string; at: number; ev?: string }[]; stats: { battles: number; rejected: number };
  winner: { empire: number; how: string; turn: number } | null;
};
export type Order =
  | { t: 'fleet'; fleet: number; order: string; x: number; y: number; arg?: number }
  | { t: 'halt'; fleet: number }
  | { t: 'cloak'; fleet: number; on: boolean }
  | { t: 'merge'; fleet: number; into: number }
  | { t: 'split'; fleet: number; ships: number[] }
  | { t: 'scrap'; fleet: number; ship: number }
  | { t: 'queue'; sys: number; queue: QItem[] }
  | { t: 'buy'; sys: number }
  | { t: 'demolish'; sys: number; fac?: number; item?: number }
  | { t: 'workers'; sys: number; workers: number[] }
  | { t: 'governor'; sys: number; focus: string | null }
  | { t: 'switch'; sys: number; item: number; on: boolean }
  | { t: 'sliders'; sliders: number[] }
  | { t: 'tactics'; order: string | null }
  | { t: 'war'; to: Power }
  | { t: 'propose'; to: Power; kind: string; third?: number; turns?: number }
  | { t: 'intel'; security: number; ops: IntelOp[] }
  | { t: 'reply'; id: number; accept: boolean }
  | { t: 'gift'; to: Power; amount: number }
  | { t: 'bribe'; to: Power }
  | { t: 'memo'; posture: string; fronts: number[] };
