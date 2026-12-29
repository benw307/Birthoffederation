// The saved game: what is in it, how older versions are brought up to date, and its compressed bytes
// (docs/design.md, Saves). Gzip is the platform's own CompressionStream, so there is no library.
import type { Brief, EventView } from './protocol.ts';
import { R, G } from '../../sim/src/data.ts';
import type { State, Order } from '../../sim/src/types.ts';
import type { PlayedBattle } from '../../sim/src/index.ts';
import type { AttackResult, PracticeKind } from './protocol.ts';

export const SAVE_FORMAT = 'birth-of-the-federation';
export const SAVE_VERSION = 3;

/** `fought`: the Initiate Combat window has been answered. `done`: the player has left the finished battle. */
export type BattleRecord = PlayedBattle & { auto: boolean; fought: boolean; done: boolean };
/**
 * A turn stopped for its battles. The computer's orders are kept with it, and each battle as the orders given in it:
 * the dice come from the game's seed, so replaying them gives the same battle and there is nothing to roll again.
 */
export type War = { orders: Order[][]; records: BattleRecord[] };

export type SaveFile = {
  /** The screen's own bookkeeping, absent in older saves: task force numbers, the last turn's completions, systems already reported idle. */
  numbers?: [number, number][]; notices?: EventView[]; toldIdle?: number[];
  news?: Brief[]; history?: [number, number, number][]; goal?: string | null; steps?: { done: string[]; off: boolean };
  /** First contacts not yet shown in their window. */
  contacts?: number[];
  /** Scores of every empire by turn, for the Power Graph. */
  scores?: number[][];
  /** The cheat menu has been used: the game does not go into the Hall of Fame. */
  cheated?: boolean;
  retired?: boolean;
  format: typeof SAVE_FORMAT;
  version: number;
  /** A fingerprint of the items and rules the state was made with: item ids mean nothing under other data. */
  rulesHash: string;
  state: State;
  /** The viewing player, the orders given but not yet resolved, task forces told to hold, and locked research sliders. */
  player: number;
  pending: Order[];
  holds: [number, string][];
  locks: boolean[];
  war: War | null;
  /** What the last turn's Attack System orders did. */
  attacks: AttackResult[];
  practice: PracticeKind | null;
};

let fingerprint = '';
export function rulesHash(): string {
  if (!fingerprint) {
    const text = JSON.stringify([R, G.items]);
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    fingerprint = h.toString(16).padStart(8, '0');
  }
  return fingerprint;
}

/** One step per version: MIGRATIONS[n] turns a version n save into version n + 1. */
export const MIGRATIONS: Record<number, (save: any) => any> = {
  // version 1 held only the state; version 2 keeps what the player was in the middle of
  1: s => ({ ...s, version: 2, player: s.state.humans[0] ?? 0, pending: [], holds: [], locks: Array(6).fill(false) }),
  // version 2 was saved before battles could be fought by hand
  2: s => ({ ...s, version: 3, war: null, attacks: [], practice: null })
};

export function migrate(raw: any): SaveFile {
  if (!raw || typeof raw !== 'object' || raw.format !== SAVE_FORMAT) throw new Error('This is not a saved game.');
  if (!Number.isInteger(raw.version) || raw.version < 1) throw new Error('This saved game has no version.');
  if (raw.version > SAVE_VERSION) throw new Error('This game was saved by a newer version. Update the game first.');
  let save = raw;
  while (save.version < SAVE_VERSION) save = MIGRATIONS[save.version](save);
  // state version 1 numbered items differently and cannot be converted (docs/save-migration.md)
  if (!save.state || save.state.v !== R.version) throw new Error('This game was saved under older rules and cannot be opened.');
  return save;
}

const through = async (bytes: Uint8Array, stream: { readable: ReadableStream; writable: WritableStream }) =>
  new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer());

export const encode = (save: SaveFile): Promise<Uint8Array> => through(new TextEncoder().encode(JSON.stringify(save)), new CompressionStream('gzip'));

export async function decode(bytes: Uint8Array): Promise<SaveFile> {
  let raw: unknown;
  try { raw = JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream('gzip')))); }
  catch { throw new Error('This file is damaged or is not a saved game.'); }
  return migrate(raw);
}
