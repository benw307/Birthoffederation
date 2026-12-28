/// <reference path="../../../apps/web/src/shims.d.ts" />
// The cloud copy of a large save: split into parts, and whole even when an upload is cut off.
import { describe, it, expect } from 'vitest';
import { backUp, connect, fetchSave, PART } from '../../../apps/web/src/cloud.ts';

const store = new Map<string, any>();
let failAfter = Infinity;
const doc = (path: string): any => ({
  get: async () => ({ exists: store.has(path), id: path, data: () => store.get(path) }),
  set: async (d: unknown) => {
    if (failAfter-- <= 0) throw new Error('gone');
    expect(JSON.stringify(d).length).toBeLessThanOrEqual(256 * 1024);
    store.set(path, d);
  },
  delete: async () => { store.delete(path); },
  collection: (c: string) => collection(`${path}/${c}`)
});
const collection = (path: string): any => ({
  doc: (id: string) => doc(`${path}/${id}`),
  get: async () => ({ docs: [...store].filter(([k]) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/')).map(([, v]) => ({ exists: true, data: () => v })) })
});

describe('cloud saves', () => {
  it('splits a large save, and keeps the last whole copy when an upload fails', async () => {
    (globalThis as any).window = { claude: { use: async (n: string) => n === 'db' ? { collection } : { id: async () => 'v' } } };
    await connect();
    const info = { turn: 500, empire: 'Federation', seed: 1, size: 'Large' };
    const bytes = (fill: number) => new Uint8Array(PART * 2).map((_, i) => i ? (i * fill) & 255 : 0x1f).fill(0x8b, 1, 2);
    const entry = () => [...store].find(([k]) => k.split('/').length === 4)![1];
    await backUp(info, bytes(3));
    expect(entry().parts).toBeGreaterThan(2);
    expect(await fetchSave(entry())).toEqual(bytes(3));
    await backUp({ ...info, turn: 501 }, bytes(5));
    expect(await fetchSave(entry())).toEqual(bytes(5));
    const size = store.size;
    failAfter = 1;
    await backUp({ ...info, turn: 502 }, bytes(7));
    expect(entry().turn).toBe(501);
    expect(await fetchSave(entry())).toEqual(bytes(5));
    failAfter = Infinity;
    await backUp({ ...info, turn: 503 }, bytes(9));
    expect(await fetchSave(entry())).toEqual(bytes(9));
    expect(store.size).toBe(size);
  });
});
