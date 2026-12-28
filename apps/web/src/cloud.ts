// A second copy of saves in the artifact's own database, in the part only this viewer can read, so that they
// outlast a cleared browser and can be carried between devices. The device stays the first home of a save: the
// game never waits for this, and nothing on the device is replaced unless the player presses Load.
// Each device writes its own entries, so two devices cannot overwrite each other. A database item holds at most
// 256 KiB, so a save is split into parts. There are two sets of them, used in turn, and the entry is pointed at a
// set only once it is all written: an upload cut short leaves the last copy whole and nothing piling up.
import { useSyncExternalStore } from 'react';
import { toText, fromText } from './files.ts';
import * as storage from './storage.ts';
import type { SaveInfo } from '../../../packages/worker/src/protocol.ts';

type Doc = { exists: boolean; id: string; data(): any };
type Ref = { get(): Promise<Doc>; set(data: object): Promise<void>; delete(): Promise<void>; collection(path: string): Collection };
type Collection = { doc(id: string): Ref; get(): Promise<{ docs: Doc[] }> };

export type CloudEntry = SaveInfo & { id: string; device: string; kind: 'auto' | 'slot'; name: string; when: number; gen: number; parts: number; chars: number };
export type Cloud = {
  /** `none`: this page has no database (the plain web version). */
  state: 'looking' | 'none' | 'ready';
  entries: CloudEntry[]; saving: boolean; error: string;
};
export const PART = 180_000;

let cloud: Cloud = { state: 'looking', entries: [], saving: false, error: '' };
const listeners = new Set<() => void>();
const set = (part: Partial<Cloud>) => { cloud = { ...cloud, ...part }; for (const l of listeners) l(); };
export const useCloud = () => useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, () => cloud);

let home: Collection | null = null;
let device = { id: '', label: '' };
const label = () => /iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 'iPad' : 'Computer';

const sorted = (list: CloudEntry[]) => list.sort((a, b) => b.when - a.when);
const failed = (error: unknown) => {
  const code = (error as { code?: string }).code;
  set({ error: code === 'quota_exceeded' ? 'Your cloud saves are full. Delete some to make room.' : 'claude.ai could not be reached. Saves are still on this device.' });
};

/** One entry is written at a time; a newer save of the same entry waiting its turn replaces the older. */
const waiting = new Map<string, { meta: Omit<CloudEntry, 'gen' | 'parts' | 'chars'>; bytes: Uint8Array }>();
let pumping: Promise<void> | null = null;
function pump() {
  return pumping ??= (async () => {
    set({ saving: true });
    for (let next = waiting.entries().next(); !next.done; next = waiting.entries().next()) {
      const [id, { meta, bytes }] = next.value;
      waiting.delete(id);
      try { await upload(meta, bytes); set({ error: '' }); } catch (error) { failed(error); }
    }
    set({ saving: false });
    pumping = null;
  })();
}
async function upload(meta: Omit<CloudEntry, 'gen' | 'parts' | 'chars'>, bytes: Uint8Array) {
  const ref = home!.doc(meta.id), old = cloud.entries.find(e => e.id === meta.id);
  const text = toText(bytes), parts = Math.ceil(text.length / PART), gen = old?.gen === 0 ? 1 : 0;
  for (let i = 0; i < parts; i++) await ref.collection('parts').doc(`${gen}-${i}`).set({ text: text.slice(i * PART, (i + 1) * PART) });
  const entry: CloudEntry = { ...meta, gen, parts, chars: text.length };
  await ref.set(entry);
  set({ entries: sorted([entry, ...cloud.entries.filter(e => e.id !== entry.id)]) });
}

/** Copies a save up. `slot` is a named slot's key; without it this is the game's autosave. */
export function backUp(info: SaveInfo, bytes: Uint8Array, slot?: { key: string; name: string }, when = Date.now()) {
  if (!home) return Promise.resolve();
  const id = slot ? `${device.id}-${slot.key}` : `${device.id}-auto-${info.seed}-${info.empire}-${info.size}`.replace(/[^A-Za-z0-9_.~:@+-]/g, '_');
  const { turn, empire, seed, size } = info;
  waiting.set(id, { meta: { turn, empire, seed, size, id, device: device.label, kind: slot ? 'slot' : 'auto', name: slot?.name ?? 'Autosave', when }, bytes });
  return pump();
}

export async function fetchSave(entry: CloudEntry): Promise<Uint8Array> {
  const ref = home!.doc(entry.id);
  // the list may be older than what that device has since written
  const now = (await ref.get()).data() as CloudEntry | undefined ?? entry;
  const parts = await Promise.all(Array.from({ length: now.parts }, (_, i) => ref.collection('parts').doc(`${now.gen}-${i}`).get()));
  const text = parts.map(p => p.data()?.text ?? '').join('');
  if (text.length !== now.chars) throw new Error('This cloud save is incomplete. Try again in a moment.');
  return fromText(text);
}

export async function remove(entry: CloudEntry) {
  try {
    const ref = home!.doc(entry.id);
    await ref.delete();
    // the other set may hold the save before this one
    for (const d of (await ref.collection('parts').get()).docs) await ref.collection('parts').doc(d.id).delete();
    set({ entries: cloud.entries.filter(e => e.id !== entry.id) });
  } catch (error) { failed(error); }
}

let tries = 0;
export async function connect() {
  try {
    const claude = (window as unknown as { claude?: { use(name: string): Promise<any> } }).claude;
    const [db, user] = claude ? await Promise.all([claude.use('db'), claude.use('user')]) : [null, null];
    const viewer: string | null = db && user ? await user.id() : null;
    if (!viewer) { set({ state: 'none' }); return; }
    let id = await storage.note<string>('device');
    if (!id) await storage.setNote('device', id = Math.random().toString(36).slice(2, 10));
    device = { id, label: label() };
    // nothing is written before the list is read, so that no upload lands on parts that are in use
    const mine = db.collection(`data/users/${viewer}`) as Collection;
    const entries = sorted((await mine.get()).docs.map(d => d.data() as CloudEntry));
    home = mine;
    set({ state: 'ready', entries });
    // what is already on this device goes up without waiting for the next turn
    const local = [await storage.latestAuto(), ...await storage.list(storage.NAMED_SLOTS)];
    for (const r of local) {
      if (!r) continue;
      const slot = r.slot.startsWith('slot') ? { key: r.slot, name: r.name } : undefined;
      const there = cloud.entries.find(e => e.device === device.label && e.seed === r.seed && e.empire === r.empire && e.size === r.size && (slot ? e.id.endsWith(`-${slot.key}`) : e.kind === 'auto') && e.id.startsWith(device.id));
      if (!there || there.when < r.when) void backUp(r, r.bytes, slot, r.when);
    }
  } catch (error) {
    if (home) { failed(error); return; }
    // claude.ai is there but did not answer: try again shortly
    set({ state: 'looking' });
    if (tries++ < 5) setTimeout(() => void connect(), 15_000);
  }
}
