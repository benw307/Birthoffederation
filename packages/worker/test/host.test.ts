import { describe, it, expect } from 'vitest';
import { Host } from '../src/host.ts';
import { buildView, diffView } from '../src/view.ts';
import { sight } from '../../sim/src/movement.ts';
import type { FromWorker, Changes } from '../src/protocol.ts';

const changes = (out: FromWorker[]) => (out.find(m => m.type === 'changes') as { changes: Changes }).changes;

describe('worker host', () => {
  it('sends a full view first, then only what changed', () => {
    const host = new Host();
    const first = changes(host.handle({ type: 'newGame', options: { seed: 3, size: 'Small', empire: 0 } }));
    expect(first.full).toBe(true);
    expect(first.cells.length).toBe(16 * 12);
    // the home system is there before any turn has run
    expect(first.systems.filter(x => x.mine?.capital).map(x => [x.name, x.vis, x.owner])).toEqual([['Sol', 2, 0]]);
    const next = changes(host.handle({ type: 'endTurn' }));
    expect(next.full).toBe(false);
    expect(next.cells.length).toBeLessThan(first.cells.length);
    expect(next.systems.length).toBeLessThan(first.systems.length);
  });

  it('never sends what the player cannot see', () => {
    const host = new Host();
    host.handle({ type: 'newGame', options: { seed: 5, size: 'Medium', autoplay: true, empire: 0 } });
    for (let t = 0; t < 60; t++) host.handle({ type: 'endTurn' });
    const S = host.state!, view = buildView(S, 0), seen = sight(S, 0).seen;
    for (const v of view.systems.values()) {
      if (v.vis === 0) expect(Object.keys(v).sort()).toEqual(['cell', 'owner', 'vis']);
      if (v.vis !== 2) expect(v.mine).toBeUndefined();
    }
    for (const f of view.fleets.values()) {
      expect(f.owner === 0 || seen[f.cell] === 1).toBe(true);
      if (f.owner !== 0) expect(f.mine).toBeUndefined();
    }
    // nothing has changed, so nothing but the empire panel goes out
    const same = diffView(view, buildView(S, 0));
    expect([same.cells, same.systems, same.fleets, same.goneFleets, same.outposts, same.powers]).toEqual([[], [], [], [], [], []]);
    expect(host.problems()).toEqual([]);
  });

  it('gives the same map hash and game for the same seed', () => {
    const run = () => {
      const host = new Host();
      const out = host.handle({ type: 'newGame', options: { seed: 9, size: 'Small', autoplay: true } });
      for (let t = 0; t < 20; t++) host.handle({ type: 'endTurn' });
      return [out[0], JSON.stringify(host.state)];
    };
    expect(run()).toEqual(run());
  });

  it('refuses an illegal order and does not crash on an unbuilt message', () => {
    const host = new Host();
    expect(host.handle({ type: 'endTurn' })[0].type).toBe('error');
    host.handle({ type: 'newGame', options: { seed: 1, size: 'Small' } });
    expect(host.handle({ type: 'orders', list: [{ t: 'buy', sys: 9999 }] })[0].type).toBe('error');
    // a battle message with no battle on
    expect(host.handle({ type: 'battle', act: { a: 'hail' } })[0].type).toBe('error');
  });
});
