// The messages between the screen and the worker (docs/design.md), and the view the screen is allowed to see.
// Types only: the screen imports these without pulling in any rules code.
import type { NewGame, Order } from '../../sim/src/index.ts';

export type NewGameOptions = NewGame & {
  /** The computer plays every empire, the viewer's too. */
  autoplay?: boolean;
  /** Test only: reveals the whole map and fills it with this many task forces, for the frame-rate check. */
  bench?: { fleets: number };
};

export type ToWorker =
  | { type: 'init' }
  | { type: 'newGame'; options: NewGameOptions }
  | { type: 'load'; save: unknown }
  | { type: 'orders'; list: Order[] }
  | { type: 'endTurn' }
  | { type: 'hail'; battle: number }
  | { type: 'forecast'; battle: number; orders: unknown }
  | { type: 'battleStep'; orders: unknown };

export type Meta = {
  title: string;
  defaults: { size: string; shape: string; minorRaces: string; difficulty: string; events: boolean; combat: string; victory: string; level: string };
  turnLimit: number;
  sizes: { key: string; w: number; h: number }[];
  shapes: string[];
  minorRaces: { key: string; count: number }[];
  difficulties: { key: string; aiPct: number }[];
  levels: { key: string; tech: number }[];
  combat: string[];
  victory: string[];
  empires: PowerView[];
  unclaimedColor: string;
};

export type PowerView = {
  id: number; name: string; short: string; empire: boolean;
  /** File name of the insignia in assets/botf2/insignias, without the extension. */
  insignia: string;
  color: string; dash: number[]; blurb?: string;
  /** The interface skin of an empire. */
  skin?: string;
};

/** 0 unknown, 1 charted (shown as last known), 2 observed. */
export type Vis = 0 | 1 | 2;

export type SystemView = {
  /** Sector index, y * width + x. Also the system's key: engine ids are never sent. */
  cell: number; vis: Vis;
  name?: string; star?: string; owner: number; pop?: number; bonuses?: string[];
  mine?: {
    capital: boolean; max: number; morale: string; food: number; building: string; turns: number | null; progress: number;
    batteries: number; shields: boolean; yard: boolean; planets: number; planet: string;
  };
};
export type FleetView = {
  id: number; cell: number; owner: number; count: number; cloak: boolean;
  /** File name of the art of its costliest ship, in assets/botf2/ships. */
  art: string;
  /** Own task forces only. */
  mine?: { ships: string[]; order: string | null; dest: number | null };
};
export type OutpostView = { id: number; cell: number; owner: number; type: string };
export type RouteView = { from: number; to: number; own: boolean };
export type EventView = { cat: string; title: string; cell: number | null };
export type EmpireView = {
  turn: number; credits: number; perTurn: number; research: number;
  dilithium: { supply: number; used: number };
  events: number;
  build: { system: string; item: string; turns: number | null } | null;
};
export type Decision = { kind: 'fleet' | 'system' | 'proposal'; cell: number | null; text: string };
export type Winner = { empire: number; how: string; turn: number };

export type Changes = {
  /** A full view: the screen drops what it had. */
  full: boolean;
  w: number; h: number; player: number;
  /** Sector visibility, as [sector, value] pairs. */
  cells: [number, Vis][];
  /** Own supply range as bits: 1 short, 2 medium, 4 long. */
  range: [number, number][];
  systems: SystemView[];
  fleets: FleetView[]; goneFleets: number[];
  outposts: OutpostView[]; goneOutposts: number[];
  powers: PowerView[];
  routes?: RouteView[];
  empire: EmpireView;
  winner: Winner | null;
};

export type FromWorker =
  | { type: 'meta'; meta: Meta }
  | { type: 'started'; seed: number; mapHash: string; stateHash: string }
  | { type: 'changes'; changes: Changes }
  | { type: 'events'; turn: number; events: EventView[] }
  | { type: 'decisionsNeeded'; list: Decision[] }
  | { type: 'battle'; battle: number }
  | { type: 'saved'; slot: string }
  /** `stateHash` comes only with AI-only play, to compare one browser's game with another's. */
  | { type: 'turnDone'; turn: number; ms: number; stateHash?: string }
  | { type: 'error'; message: string };
