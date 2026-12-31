import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { Host } from '../src/host.ts';
import { SAVE_VERSION, decode, encode, migrate } from '../src/save.ts';
import { hash } from '../../sim/src/index.ts';
import type { FromWorker, SystemDetail, TaskForce, Decision } from '../src/protocol.ts';

const start = (seed = 3) => {
  const host = new Host();
  host.handle({ type: 'newGame', options: { seed, size: 'Small', empire: 0 } });
  return host;
};
const ask = <T>(host: Host, query: Parameters<Host['handle']>[0] & { type: 'query' }) => (host.handle(query)[0] as { data: T }).data;
const forces = (host: Host) => ask<TaskForce[]>(host, { type: 'query', id: 1, query: { q: 'fleets' } });
const decisions = (out: FromWorker[]) => (out.find(m => m.type === 'decisionsNeeded') as { list: Decision[] }).list;
const home = (host: Host) => {
  const S = host.state!, s = S.systems.find(x => x.home === 0)!;
  return s.y * S.w + s.x;
};
const reload = async (host: Host) => {
  const next = new Host();
  next.load(await decode(await encode(host.saveFile())));
  return next;
};

describe('saved games', () => {
  it('brings a stored version 1 save up to date and plays on from it', async () => {
    const save = await decode(new Uint8Array(readFileSync(new URL('./fixtures/save-v1.gz', import.meta.url))));
    expect(save).toMatchObject({ version: SAVE_VERSION, player: 0, pending: [], holds: [] });
    expect(save.locks).toEqual(Array(6).fill(false));
    const host = new Host();
    host.load(save);
    host.handle({ type: 'endTurn' });
    expect(host.state!.turn).toBe(7);
    expect(host.problems()).toEqual([]);
  });

  it('refuses what it cannot open', async () => {
    expect(() => migrate({ format: 'something else' })).toThrow('not a saved game');
    expect(() => migrate({ ...start().saveFile(), version: SAVE_VERSION + 1 })).toThrow('newer version');
    expect(() => migrate({ format: 'birth-of-the-federation', version: 2, state: { v: 0 } })).toThrow('older rules');
    await expect(decode(new Uint8Array([1, 2, 3]))).rejects.toThrow('damaged');
  });

  it('keeps the orders given this turn, so the next turn comes out the same', async () => {
    const host = start();
    host.handle({ type: 'act', action: { a: 'focus', cell: home(host), focus: null } });
    const force = forces(host)[0];
    host.handle({ type: 'act', action: { a: 'hold', fleet: force.id, on: true } });
    host.handle({ type: 'act', action: { a: 'sliders', sliders: [50, 10, 10, 10, 10, 10], locks: [true, false, false, false, false, false] } });
    const other = await reload(host);
    expect(forces(other)[0].held).toBe(true);
    expect(hash(other.state!)).toBe(hash(host.state!));
    host.handle({ type: 'endTurn' });
    other.handle({ type: 'endTurn' });
    expect(hash(other.state!)).toBe(hash(host.state!));
    expect(other.state!.empires[0].sliders).toEqual([50, 10, 10, 10, 10, 10]);
  });
});

describe('screen actions', () => {
  it('shows an order at once and resolves it the same way', () => {
    const host = start(), cell = home(host);
    const system = () => ask<SystemDetail>(host, { type: 'query', id: 1, query: { q: 'system', cell } }).own!;
    const before = hash(host.state!);
    host.handle({ type: 'act', action: { a: 'focus', cell, focus: null } });
    const item = system().options[0];
    host.handle({ type: 'act', action: { a: 'queueAdd', cell, item: item.key } });
    expect(system().queue.map(q => q.name)).toEqual([item.name]);
    // the saved game is still the start of the turn
    expect(hash(host.state!)).toBe(before);
    host.handle({ type: 'endTurn' });
    expect(system().queue.map(q => q.name)).toEqual([item.name]);
    expect(host.problems()).toEqual([]);
  });

  it('lists idle task forces until they are held, and says why an action is refused', () => {
    const host = start();
    let list = decisions(host.handle({ type: 'act', action: { a: 'focus', cell: home(host), focus: null } }));
    const idle = list.filter(d => d.kind === 'fleet');
    expect(idle.length).toBe(forces(host).length);
    expect(list.some(d => d.kind === 'system')).toBe(true);
    for (const d of idle) list = decisions(host.handle({ type: 'act', action: { a: 'hold', fleet: d.id, on: true } }));
    expect(list.some(d => d.kind === 'fleet')).toBe(false);
    expect(host.handle({ type: 'act', action: { a: 'halt', fleet: 99999 } })[0]).toMatchObject({ type: 'acted', error: expect.any(String) });
  });
});

describe('a game saved before Diplomacy and Intelligence had screens', () => {
  it('loads, plays on and answers the new screens', async () => {
    const save = await decode(new Uint8Array(readFileSync(new URL('./fixtures/save-v3-phase4.gz', import.meta.url))));
    const host = new Host();
    host.load(save);
    // after loading, the hash the version that wrote it got; the turn after follows the present empire balance
    expect(hash(host.state!)).toBe('ec9ec77b');
    for (const q of ['diplomacy', 'intel', 'summary', 'ending', 'newContacts'] as const)
      expect((host.handle({ type: 'query', id: 1, query: { q } })[0] as { type: string }).type).toBe('reply');
    host.handle({ type: 'endTurn' });
    expect(hash(host.state!)).toBe('6100ac98');
    expect(host.problems()).toEqual([]);
  });
});
