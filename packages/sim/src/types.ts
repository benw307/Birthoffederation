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
  /** Trade routes the owner has chosen from here: destination system ids. Other slots fill themselves. */
  routes?: number[];
};
export type Ship = { id: number; d: number; hull: number; xp: number };
/** `liberate` on an attack order returns a subjugated system to its own race. */
export type FleetOrder = { t: string; x: number; y: number; arg?: number; work?: number; liberate?: boolean };
export type Fleet = { id: number; owner: Power; x: number; y: number; ships: Ship[]; order: FleetOrder | null; cloak: boolean; avoid?: boolean };
export type Outpost = { id: number; owner: Power; x: number; y: number; d: number; hull: number };
export type Empire = {
  id: number; alive: boolean; credits: number; res: number[]; level: number[]; sliders: number[];
  charted: number[]; known: number[]; knownPop: number[]; tactics: string | null;
  deadly: number[]; // wormhole links this empire has lost ships in
  homeLost: boolean; security: number; securityLock: boolean; ops: IntelOp[]; peace: number; broke: boolean;
  /** How far others trust this empire's promises, 0 to 1,000. */
  trust: number;
  /** Governors finish builds with any credits above this at the end of a turn. Absent: they spend nothing. */
  reserve?: number;
  agents: Agent[]; // one per empire, by id
  seen: Partial<Status>[]; // what espionage has learned about each empire, by id
  reports: Report[];
  /** The latest especially damaging sabotage, which may still be blamed on someone else. */
  frame: { victim: number; turn: number } | null;
  memo: { posture: string; fronts: number[] }; income: number; trade: number;
};
export type IntelOp = { to: number; mode: 'espionage' | 'sabotage'; weight: number; lock?: boolean };
export type Specialty = 'General' | 'Economy' | 'Science' | 'Military';
/** `next` is the specialty being trained, in use from turn `ready`. */
export type Agent = { kind: Specialty; next?: Specialty; ready?: number };
/** The six Empire Status bars. */
export type Status = { economic: number; science: number; military: number; minors: number; systems: { total: number; fuel: number }; morale: { average: number; unrest: number } };
/** `source` is who the report came from (-1 unknown), `target` who it is about, `at` a system or -1. */
export type Report = { turn: number; source: Power; dept: Specialty; target: Power; at: number; k: string; v?: number };
export type Minor = { civ: number; sys: number; member: number; subjugated: boolean; asked?: number };
export type Memory = { a: Power; b: Power; k: string; w: number; on?: number };
/** A per-turn payment: it stops at `until` (0 never) or when the treaty falls below `min`, or with its war pact. */
export type Payment = { from: Power; amount: number; until: number; min: number; pact?: true };
export type Rel = { s: number; until: number; gift: number; pay?: Payment[]; pact?: { third: Power; until: number } };
/** `third` is the enemy named, `join` that the proposer declares war too, `system` a system given (demanded in a request). */
export type Terms = { third?: number; turns?: number; credits?: number; perTurn?: boolean; system?: number; join?: boolean };
export type Proposal = { id: number; from: Power; to: Power; kind: string; turn: number } & Terms;
/**
 * One line of the diplomatic record, kept only for what involves a human player: it is for the screens and no rule reads it.
 * `cause` is a memory kind or why trust moved, `w` how far sympathy or trust moved.
 */
export type DipEntry = {
  turn: number; k: 'memory' | 'trust' | 'proposed' | 'accepted' | 'refused' | 'lapsed' | 'war' | 'gift' | 'expired';
  from: Power; to: Power; kind?: string; cause?: string; w?: number; terms?: Terms; reason?: string; have?: number; need?: number;
};
export type Setup = {
  map?: string; shape: string; minorRaces: string; difficulty: string; events: boolean;
  /** How the player's battles are meant to be shown; the engine only stores it. */
  combat: string; victory: string; levels: string[];
};
export type State = {
  v: number; seed: number; size: string; w: number; h: number; turn: number; turnLimit: number; supplyVer: number; nextId: number;
  rand: { map: number; combat: number; ai: number; events: number };
  cells: number[]; links: number[][]; unstable: number[]; // links that destroy every ship entering
  systems: System[]; empires: Empire[]; minors: Minor[]; fleets: Fleet[]; outposts: Outpost[];
  rel: Record<string, Rel>; memories: Memory[]; proposals: Proposal[]; humans: number[];
  log: { e: Power; k: string; at: number; ev?: string; cell?: number; who?: Power }[]; stats: { battles: number; rejected: number };
  /** `allies` share the win. */
  winner: { empire: number; how: string; turn: number; allies?: number[] } | null;
  /** Set once a player chooses to play on after a win. */
  playOn: boolean;
  setup: Setup;
  /** Warp travel or trade blocked for an empire, up to and excluding turn `until`. */
  blocks: { e: Power; kind: 'warp' | 'trade'; until: number }[];
  /** Absent in games saved before the diplomacy screen, and in games with no human player. */
  dlog?: DipEntry[];
};
export type Order =
  | { t: 'fleet'; fleet: number; order: string; x: number; y: number; arg?: number; liberate?: boolean }
  | { t: 'continue' }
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
  | { t: 'reserve'; amount: number | null }
  | { t: 'switch'; sys: number; item: number; on: boolean }
  | { t: 'sliders'; sliders: number[] }
  /** For testing only: a human player's cheat menu. No computer player gives it. */
  | { t: 'cheat'; what: 'credits' | 'build' | 'research'; amount?: number }
  /** For testing: `count` ships of a class of one's own, at one of one's systems, at once. */
  | { t: 'cheat'; what: 'ships'; design: number; count: number; sys: number }
  | { t: 'tactics'; order: string | null }
  | { t: 'war'; to: Power }
  | ({ t: 'propose'; to: Power; kind: string } & Terms)
  | { t: 'route'; sys: number; to: number; on: boolean }
  | { t: 'intel'; security: number; ops: IntelOp[]; securityLock?: boolean }
  | { t: 'specialty'; to: Power; kind: Specialty }
  | { t: 'frame'; blame: Power }
  | { t: 'reply'; id: number; accept: boolean }
  | { t: 'gift'; to: Power; amount: number; system?: number }
  | { t: 'memo'; posture: string; fronts: number[] };
