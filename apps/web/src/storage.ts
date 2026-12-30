// Where saves live: three rotating autosaves and twelve named slots in IndexedDB (docs/design.md). A browser may
// refuse or clear that storage, above all inside another page's frame, so every use can fail and says so.
import { openDB } from 'idb';
import type { IDBPDatabase } from 'idb';
import type { SaveInfo } from '../../../packages/worker/src/protocol.ts';

export const AUTO_SLOTS = ['auto0', 'auto1', 'auto2'];
/** The last autosave of each of the three games played before this one. */
export const PREV_SLOTS = ['prev0', 'prev1', 'prev2'];
export const NAMED_SLOTS = Array.from({ length: 12 }, (_, i) => `slot${i + 1}`);
export type Record_ = SaveInfo & { slot: string; name: string; when: number; seq: number; bytes: Uint8Array };

/** `kept`: saves are written to the device. `memory`: they last only while the page is open. */
export type StorageState = 'opening' | 'kept' | 'memory';

const memory = new Map<string, unknown>();
let db: Promise<IDBPDatabase | null> | null = null;
let state: StorageState = 'opening';
let onState: (s: StorageState) => void = () => {};
const report = (s: StorageState) => { if (s !== state) { state = s; onState(s); } };
export function watchStorage(f: (s: StorageState) => void) { onState = f; f(state); void open(); }

function open(): Promise<IDBPDatabase | null> {
  return db ??= (async () => {
    try {
      // some frames neither open the database nor refuse it
      const opened = await Promise.race([
        openDB('birth-of-the-federation', 1, { upgrade(d) { d.createObjectStore('kv'); } }),
        new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), 5000))
      ]);
      report('kept');
      return opened;
    } catch { report('memory'); return null; }
  })();
}
async function get<T>(key: string): Promise<T | undefined> {
  const d = await open();
  if (d) try { const v = await d.get('kv', key); if (v !== undefined) return v as T; } catch { report('memory'); }
  return memory.get(key) as T | undefined;
}
async function put(key: string, value: unknown): Promise<void> {
  const d = await open();
  if (d) try { await d.put('kv', value, key); memory.delete(key); report('kept'); return; } catch { report('memory'); }
  memory.set(key, value);
}

export async function list(slots: string[]): Promise<(Record_ | undefined)[]> {
  return Promise.all(slots.map(s => get<Record_>(s)));
}
export const read = (slot: string) => get<Record_>(slot);
export async function write(slot: string, name: string, info: SaveInfo, bytes: Uint8Array, seq = 0) {
  await put(slot, { ...info, slot, name, when: Date.now(), seq, bytes } satisfies Record_);
}
const sameGame = (a: SaveInfo, b: SaveInfo) => a.seed === b.seed && a.empire === b.empire && a.size === b.size;
/** Before another game takes over the autosaves, the newest of the old one is put aside. */
async function keepGame(r: Record_) {
  const kept = await list(PREV_SLOTS);
  // the same game's place is reused, but never for an earlier turn than it already holds
  let at = kept.findIndex(k => k && sameGame(k, r) && k.turn <= r.turn);
  if (at < 0) at = kept.findIndex(k => !k);
  if (at < 0) at = kept.reduce((best, k, i) => k!.when < kept[best]!.when ? i : best, 0);
  await write(PREV_SLOTS[at], 'Earlier game', r, r.bytes, r.seq);
}
/** Each turn takes the oldest of the three slots; saving again within a turn rewrites that turn's slot. */
export async function autosave(info: SaveInfo, bytes: Uint8Array): Promise<Record_ | undefined> {
  const all = await list(AUTO_SLOTS);
  const seq = 1 + Math.max(0, ...all.map(r => r?.seq ?? 0));
  const latest = all.reduce((best, r) => r && (!best || r.seq > best.seq) ? r : best, undefined as Record_ | undefined);
  // an earlier turn of the same game is an older save loaded, or the same settings and seed started afresh
  const dropped = !!latest && (!sameGame(latest, info) || info.turn < latest.turn);
  if (dropped) await keepGame(latest!);
  let at = all.findIndex(r => r && r.seed === info.seed && r.turn === info.turn && r.empire === info.empire && r.size === info.size);
  if (at < 0) at = all.findIndex(r => !r);
  if (at < 0) at = all.reduce((best, r, i) => r!.seq < all[best]!.seq ? i : best, 0);
  await write(AUTO_SLOTS[at], 'Autosave', info, bytes, seq);
  // the newer turns of this same game, which the caller keeps a copy of elsewhere too
  return dropped && sameGame(latest!, info) ? latest : undefined;
}
export async function latestAuto(): Promise<Record_ | undefined> {
  return (await list(AUTO_SLOTS)).filter((r): r is Record_ => !!r).sort((a, b) => b.seq - a.seq)[0];
}

/** A practice battle in progress, kept apart from the autosaves and the named slots. */
export const PRACTICE_SLOT = 'practice';
export const clearPractice = () => put(PRACTICE_SLOT, undefined);

export const note = <T>(key: string) => get<T>(`note:${key}`);
export const setNote = (key: string, value: unknown) => put(`note:${key}`, value);
