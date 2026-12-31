// The messages between the screen and the worker (docs/design.md), and the view the screen is allowed to see.
// Types only: the screen imports these without pulling in any rules code.
import type { NewGame, Order, BattleOrders, BOrder } from '../../sim/src/index.ts';
export type { BattleOrders, BOrder };

export type NewGameOptions = NewGame & {
  /** The computer plays every empire, the viewer's too. */
  autoplay?: boolean;
  /** Test only: reveals the whole map and fills it with this many task forces, for the frame-rate check. */
  bench?: { fleets: number };
  /** A ready-made battle to try the battle screen with, never autosaved. */
  practice?: PracticeKind;
};
export type PracticeKind = 'fleet' | 'cloak' | 'big' | 'watch' | 'attack' | ScenarioKind;
/** Ready-made games to try the strategy screens with, never saved. */
export type ScenarioKind = 'diplomacy' | 'intelligence' | 'ending';

export type ToWorker =
  | { type: 'init' }
  | { type: 'newGame'; options: NewGameOptions }
  | { type: 'load'; bytes: Uint8Array }
  | { type: 'save'; id: number }
  | { type: 'query'; id: number; query: Query }
  | { type: 'act'; action: Action }
  | { type: 'orders'; list: Order[] }
  | { type: 'endTurn' }
  | { type: 'battle'; act: BattleAct }
  | { type: 'forecast'; id: number; orders: BattleOrders | null };

/** `turn` with `auto` hands this and every later round to the computer. `end` leaves a finished battle. */
export type BattleAct =
  | { a: 'hail' }
  | { a: 'fight' }
  | { a: 'auto' }
  | { a: 'turn'; orders: BattleOrders; auto: boolean }
  | { a: 'end' };

export type BattleShip = {
  ref: number; no: number;
  /** Absent for enemy ships without a scout. */
  hull?: number; maxHull?: number; shield?: number; maxShield?: number; beams?: [number, number, number]; torps?: [number, number]; rank?: string;
};
export type BattleGroup = {
  /** The group's number in its side, which orders name it by. */
  i: number; cls: string; type: string; art: string; station: boolean; command: boolean;
  /** For a single ship taken from its class group, that group's number; else -1. */
  solo: number;
  left: boolean; cloaked: boolean; lost: number; ships: BattleShip[];
  order?: BOrder; target?: number; aim?: number; prey?: number | null;
  /** Own groups only. */
  allowed?: BOrder[];
};
export type BattleFx = { k: 'beam' | 'torp' | 'ram' | 'kill'; from: number; to: number; shield: boolean; hull: boolean };
/** The battle after a number of rounds, and what happened in the last of them. */
export type BattleFrame = {
  round: number; done: boolean; scout: boolean;
  sides: [{ power: PowerView; groups: BattleGroup[] }, { power: PowerView; groups: BattleGroup[] }];
  /** [group of side 0, group of side 1, band]: 0 long, 1 medium, 2 close. */
  bands: [number, number, number][];
  log: string[]; fx: BattleFx[];
};
export type BattleInfo = {
  /** Changes with each battle, so the screen starts afresh. */
  key: string;
  /** The player's side, 0 or 1; -1 when only watching. */
  side: number;
  stage: 'initiate' | 'fight';
  /** A round has run on Auto, so the rest run by themselves. */
  auto: boolean;
  place: string; contact: string;
  /** Planet art of the system here, if there is one. */
  planet: string | null;
  hailRefused: boolean;
  /** Set once the battle is over. */
  result: { title: string; text: string } | null;
  forecastRuns: number;
};
export type Forecast = { win: number; draw: number; loss: number; mine: number; theirs: number | null };

export type AttackView = {
  fleet: number; cell: number; system: string; owner: string; here: boolean;
  /** The attack is ordered, and whether to free the system. */
  ordered: boolean; liberate: boolean;
  population: number; batteries: number; shield: number; fire: number; troops: number; defence: number; transports: number;
  blocked: boolean; defencesDown: boolean; land: boolean; canLiberate: boolean; odds: number;
  bombard: { pop: number; facilities: number; battery: boolean };
};
export type AttackResult = {
  cell: number; system: string; attacker: string; defender: string; mine: boolean;
  result: 'blocked' | 'held' | 'bombarded' | 'taken' | 'liberated' | 'repulsed';
  shield: number; fire: number; pop: [number, number]; facilities: number; batteries: number;
  troops: number; defence: number; transports: number; helped: boolean;
};

export type Meta = {
  title: string;
  defaults: { size: string; map: string; shape: string; minorRaces: string; difficulty: string; events: boolean; combat: string; victory: string; level: string };
  turnLimit: number;
  sizes: { key: string; w: number; h: number }[];
  maps: string[];
  canonSizes: string[];
  shapes: string[];
  minorRaces: { key: string; count: number }[];
  difficulties: { key: string; aiPct: number }[];
  levels: { key: string; tech: number; systems: number; races: number }[];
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
  mine?: { name: string; ships: string[]; order: string | null; dest: number | null; held: boolean; /** Its supply range, as the bit used in the range layer. */ reach: number };
};
export type OutpostView = { id: number; cell: number; owner: number; type: string };
export type RouteView = { from: number; to: number; own: boolean };
export type EventView = { cat: string; title: string; cell: number | null; /** The report offers to open the system. */ open?: boolean };
/** How the last turn changed the empire, for the turn report. */
export type TurnSummary = { turn: number; credits: number; population: number; systems: number; ships: number; /** Briefing lines the player should see. */ urgent?: number };
export type EmpireView = {
  turn: number; credits: number; perTurn: number; research: number;
  dilithium: { supply: number; used: number };
  events: number;
  build: { system: string; item: string; turns: number | null } | null;
};
export type Decision = {
  kind: 'fleet' | 'system' | 'proposal' | 'battle';
  /** The task force, system (its sector) or proposal it is about. */
  id: number; cell: number | null; title: string; sub: string;
  /** Ship art or insignia file names. */
  art?: string; insignia?: string;
};
/** A choice the worker turns into orders, so two quick taps never act on a stale picture. */
/** Something a line of advice offers to do. */
export type BriefAct =
  | { label: string; do: 'open' | 'show'; cell: number }
  | { label: string; do: 'force'; id: number; cell: number }
  | { label: string; do: 'screen'; screen: 'technology' }
  | { label: string; do: 'screen'; screen: 'diplomacy'; id?: number }
  | { label: string; do: 'screen'; screen: 'intelligence' | 'ending' }
  | { label: string; do: 'action'; action: Action; confirm?: string };
export type Brief = { level: 'urgent' | 'news'; cat: string; title: string; detail: string; cell: number | null; acts: BriefAct[] };
export type Standing = {
  headline: string; how: string; next: string; bars: { label: string; now: number; goal: number }[];
  systems: number; met: number; unmet: number; credits: number;
  rivals: { id: number; name: string; insignia: string; relation: string; word: string; systems: number; mortal: boolean }[];
  history: [turn: number, pop: number, systems: number][];
  score: number; turn: number; turnLimit: number; ally: string | null;
};

// ---- diplomacy
export type Contact = {
  id: number; name: string; insignia: string; empire: boolean; alive: boolean; relation: string; war: boolean;
  /** What they think of the player, and the word for it. */
  sympathy: number; word: string; until: number | null; mortal: boolean; offers: number;
};
export type LogLine = { turn: number; other: number; k: string; title: string; detail: string; tone: 'good' | 'bad' | 'plain' };
export type DiploView = {
  trust: number; trustStart: number; trustLog: { turn: number; label: string; w: number }[];
  contacts: Contact[]; unmetEmpires: number; unmetMinors: number;
  /** The canon map's races not yet met: by name, with their home if it has been seen. */
  wanted: { name: string; insignia: string; cell: number | null; system: string | null }[];
};
export type OfferKind = {
  kind: string; label: string; means: string; why: string | null;
  /** The usual duration, when it can be chosen. */
  turns?: number;
  thirds?: { id: number; name: string }[];
  /** A request to a minor race: the credits it takes, by the empire to be dropped. */
  price?: Record<number, number>;
};
export type RaceInfo = {
  name: string; home: string | null; homeCell: number | null; text: string;
  buildings: { name: string; detail: string }[];
  path: null | {
    steps: { label: string; done: boolean; need: { value: number; word: string } | null; how: string }[];
    now: number; word: string; blocked: string | null; giftRaises: number; giftCredits: number;
  };
};
export type ContactView = {
  contact: Contact; active: string[];
  causes: { label: string; w: number; turn: number | null; times: number }[];
  events: LogLine[]; aims: string[];
  offers: OfferKind[]; systems: { give: { id: number; name: string }[]; demand: { id: number; name: string }[] };
  race: RaceInfo; durations: number[]; credits: number; gift: number;
  /** Why war cannot be declared, or null when it can. */
  warWhy: string | null; warNote: string[];
  /** What the player has sent this turn and can still take back. */
  pending: { kind: string; label: string; terms: string }[];
  incoming: { id: number; kind: string; label: string; terms: string; means: string; can: boolean }[];
  /** A war or a gift ordered this turn, which can still be taken back. */
  warPending?: boolean; giftPending?: boolean;
};

// ---- intelligence
export type StatusBar = { label: string; pct: number | null; text: string };
export type IntelRival = {
  id: number; name: string; insignia: string; word: string; war: boolean;
  espionage: number; sabotage: number; espionageLock: boolean; sabotageLock: boolean;
  specialty: string; current: string; training: number | null; chance: number;
};
export type IntelView = {
  points: number; security: number; securityLock: boolean; rivals: IntelRival[]; specialties: string[];
  frame: { victim: string; options: { id: number; name: string }[] } | null;
  reports: { turn: number; ago: number; dept: string; text: string; from: string; about: string; bad: boolean }[];
  status: { id: number; name: string; insignia: string; me: boolean; bars: StatusBar[] }[];
};

export type SummaryView = {
  events: EventView[];
  relations: { id: number; name: string; insignia: string; empire: boolean; war: boolean; relation: string; word: string; lines: string[] }[];
  log: LogLine[];
};

export type Ending = {
  winner: { name: string; how: string; turn: number; allies: string[] } | null;
  won: boolean; dead: boolean; turn: number; turnLimit: number; score: number; victory: string;
  size: string; seed: number; empire: number; name: string; difficulty: string;
  /** Already chose to play on after the win. */
  playOn: boolean;
};
export type EndingView = Ending & {
  retired: boolean; cheated: boolean; practice: boolean;
  /** Empire scores by turn: only once the game is over or retired. */
  graph: null | { turns: number[]; series: { name: string; color: string; me: boolean; values: number[] }[] };
};
export type ColonyChoice = { cell: number; name: string; max: number; best: string; bonuses: string[]; turns: number | null; inRange: boolean; rank?: number; unexplored?: number };
export type Spend = { cell: number; system: string; title: string; detail: string; cost: number; can: boolean; action: Action };
export type ResearchGoal = { key: string; category: string; what: string; needs: string; turns: number | null; active: boolean; sliders: number[] };
export type FirstSteps = { intro: string; off: boolean; steps: { key: string; label: string; hint: string; done: boolean; act?: BriefAct }[] };

export type Action =
  | { a: 'worker'; cell: number; facility: number; delta: number }
  | { a: 'queueAdd'; cell: number; item: QueueKey }
  | { a: 'queueMove'; cell: number; from: number; to: number }
  | { a: 'queueRemove'; cell: number; at: number }
  | { a: 'buy'; cell: number }
  | { a: 'reserve'; amount: number | null }
  /** A farm ahead of everything else, bought if asked. A governor stays on. */
  | { a: 'feed'; cell: number; buy: boolean }
  | { a: 'goal'; key: string | null }
  | { a: 'stepsOff' }
  /** The testing cheat menu. */
  | { a: 'cheat'; what: 'credits' | 'build' | 'research'; amount?: number }
  | { a: 'cheat'; what: 'ships'; design: number; count: number; cell: number }
  | { a: 'focus'; cell: number; focus: string | null }
  | { a: 'switch'; cell: number; item: number; on: boolean }
  | { a: 'demolish'; cell: number; fac?: number; item?: number }
  | { a: 'order'; fleet: number; order: string; cell: number; arg?: number; liberate?: boolean }
  | { a: 'halt'; fleet: number }
  | { a: 'cloak'; fleet: number; on: boolean }
  | { a: 'hold'; fleet: number; on: boolean }
  | { a: 'scrap'; fleet: number; ship: number }
  | { a: 'redeploy'; fleet: number; ships: number[]; into: number | null }
  | { a: 'sliders'; sliders: number[]; locks: boolean[] }
  | { a: 'reply'; id: number; accept: boolean }
  | { a: 'war'; to: number }
  | { a: 'propose'; to: number; kind: string; third?: number; turns?: number; credits?: number; perTurn?: boolean; system?: number; join?: boolean }
  | { a: 'gift'; to: number; amount: number; system?: number }
  /** Takes back what was sent to a power this turn, before the turn ends. */
  | { a: 'withdraw'; to: number; kind: string }
  | { a: 'intel'; security: number; securityLock: boolean; ops: { to: number; mode: 'espionage' | 'sabotage'; weight: number; lock?: boolean }[] }
  | { a: 'specialty'; to: number; kind: string }
  | { a: 'frame'; blame: number }
  | { a: 'contactSeen'; ids: number[] }
  | { a: 'retire' };
export type QueueKey = { k: 'fac' | 'up'; c: number } | { k: 'item'; i: number };

export type CheatShips = {
  designs: { id: number; name: string; art: string; now: boolean }[];
  /** One's own systems, home first; `room` is how many more ships can be put there. */
  places: { cell: number; name: string; home: boolean; room: number }[];
};
export type Query =
  | { q: 'system'; cell: number }
  | { q: 'overview' }
  | { q: 'tech' }
  | { q: 'fieldDb' }
  | { q: 'objectDb' }
  | { q: 'fleets' }
  | { q: 'attack'; fleet: number }
  | { q: 'brief' }
  | { q: 'standing' }
  | { q: 'colonies'; fleet: number }
  | { q: 'treasury' }
  | { q: 'cheatShips' }
  | { q: 'goals' }
  | { q: 'steps' }
  | { q: 'diplomacy' }
  | { q: 'contact'; id: number }
  | { q: 'newContacts' }
  | { q: 'intel' }
  | { q: 'summary' }
  | { q: 'ending' };

export type PlanetView = { type: string; size: string; moons: number; rating: string; terraformable: boolean; terraformed: number };
export type BuildOption = { key: QueueKey; name: string; group: string; cost: number; turns: number | null; detail: string; art?: string };
export type SystemDetail = {
  cell: number; name: string; star: string; capital: boolean; owner: string | null; mine: boolean; vis: Vis;
  planets: PlanetView[]; bonuses: string[];
  /** Only for the player's own systems. */
  own?: {
    pop: number; max: number; growth: number; morale: string; moraleEffect: number; causes: [string, number][];
    food: number; stored: number; industry: number; energy: number; demand: number; research: number; intel: number;
    idle: number;
    facilities: { c: number; label: string; name: string; workers: number; count: number; output: number; scrap: number }[];
    buildings: { item: number; name: string; energy: number; powered: boolean; off: boolean; yard: boolean; detail: string; scrap: number }[];
    batteries: { built: number; powered: number; item?: number; scrap?: number };
    queue: { key: QueueKey; name: string; turns: number | null; progress: number; art?: string }[];
    queueMax: number; bought: boolean;
    buy: { cost: number; can: boolean } | null;
    options: BuildOption[];
    focus: string | null; focuses: string[];
  };
};
export type OverviewRow = {
  cell: number; name: string; capital: boolean; pop: number; max: number; morale: string; moraleValue: number; food: number;
  industry: number; research: number; intel: number; building: string; turns: number | null; focus: string | null;
};
export type Overview = { rows: OverviewRow[]; focuses: string[] };
export type TechView = {
  points: number;
  fields: { name: string; level: number; max: number; share: number; locked: boolean; progress: number; turns: number | null; next: string | null; unlocks: string[]; alsoNeeds: string[] }[];
};
export type FieldDb = { name: string; level: number; levels: { level: number; name: string; text: string; cost: number; away: number; unlocks: string[] }[] }[];
export type ObjectDb = { category: string; items: { name: string; cost: number; needs: string[]; have: boolean; detail: string; art?: string }[] }[];

export type OrderChoice = {
  order: string; label: string;
  /** Allowed where the task force stands. */
  here: boolean;
  /** Takes a target sector. */
  target: boolean;
  /** Why it is not offered; empty when it is. */
  why: string;
};
/** `hull` is percent left; `shield` is the strength of its shields, which are whole again by the next battle. */
export type ShipView = { id: number; name: string; type: string; art: string; hull: number; shield: number; rank: string };
export type TaskForce = {
  id: number; name: string; cell: number; place: string; speed: number; range: number; rangeName: string;
  ships: ShipView[]; order: string | null; dest: number | null; destName: string | null; held: boolean; avoid: boolean;
  eta: number | null;
  /** Turns of building or terraforming left, where it stands. */
  work: number | null;
  cloak: boolean; canCloak: boolean; choices: OrderChoice[];
  terraform: { k: number; label: string }[];
  /** Other task forces in the same sector, to redeploy into. */
  others: { id: number; name: string; count: number }[];
  /** How many more ships it can take. */
  room: number;
  canSplit: boolean; scrapCredits: boolean;
  /** There is something for the Attack System screen to show. */
  canAttack: boolean;
};

/** What a save is, seen from outside. */
export type SaveInfo = { turn: number; empire: string; seed: number; size: string };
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
  | { type: 'started'; seed: number; mapHash: string; stateHash: string; practice: boolean }
  | { type: 'changes'; changes: Changes }
  | { type: 'events'; turn: number; events: EventView[]; summary: TurnSummary | null }
  | { type: 'decisionsNeeded'; list: Decision[] }
  /**
   * The battle waiting for the player, or null when there is none left. `frames` replace those from `from` on.
   * `save` is the game as it now stands; the screen writes it before it shows any of this.
   */
  | { type: 'battle'; info: BattleInfo | null; frames: BattleFrame[]; from: number; save?: { bytes: Uint8Array; info: SaveInfo; practice: boolean }; acted?: boolean }
  | { type: 'attacks'; list: AttackResult[] }
  /** The answer to a `query` (data) or a `save` (bytes). */
  | { type: 'reply'; id: number; data: unknown; info?: SaveInfo }
  /** An action was taken or refused; `error` says why it was refused. */
  | { type: 'acted'; error?: string }
  | { type: 'loaded'; warning?: string; info: SaveInfo; stateHash: string }
  /** `stateHash` is compared between browsers and across a reload. */
  | { type: 'turnDone'; turn: number; ms: number; stateHash?: string }
  | { type: 'error'; message: string };
