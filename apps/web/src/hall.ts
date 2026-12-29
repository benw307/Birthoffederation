// The Hall of Fame: the player's ten best finished games, kept on this device. Practice games and games where
// the cheat menu was used never enter it.
import * as storage from './storage.ts';
import type { EndingView } from '../../../packages/worker/src/protocol.ts';

export type HallEntry = { key: string; name: string; score: number; turn: number; result: string; size: string; difficulty: string; date: string };
const KEY = 'hall';
export const hall = async (): Promise<HallEntry[]> => await storage.note<HallEntry[]>(KEY) ?? [];

let queue: Promise<unknown> = Promise.resolve();
/** Enters a finished game, once per game at its best score. Resolves with its place, or 0 if it did not make the ten. */
export function enter(v: EndingView): Promise<number> {
  const next = queue.then(async () => {
    const key = `${v.seed}:${v.empire}:${v.size}`, list = await hall(), old = list.find(h => h.key === key);
    if (old && old.score >= v.score) return list.indexOf(old) + 1;
    const result = v.won ? 'Won' : v.dead || v.winner ? 'Lost' : 'Retired';
    const entry: HallEntry = { key, name: v.name, score: v.score, turn: v.turn, result, size: v.size, difficulty: v.difficulty, date: new Date().toLocaleDateString() };
    const out = [...list.filter(h => h.key !== key), entry].sort((a, b) => b.score - a.score).slice(0, 10);
    await storage.setNote(KEY, out);
    return out.findIndex(h => h.key === key) + 1;
  });
  queue = next.catch(() => {});
  return next;
}
