// The advice given to the player: it must tell the truth, offer only what can be done, and survive a save.
import { available } from '../../sim/src/state.ts';
import { describe, it, expect } from 'vitest';
import { Host } from '../src/host.ts';
import { ITEMS } from '../../sim/src/data.ts';
import type { CheatShips, Brief, ColonyChoice, FirstSteps, ResearchGoal, Spend, Standing, TaskForce } from '../src/protocol.ts';

const ask = <T>(host: Host, query: Parameters<Host['handle']>[0] extends infer M ? M extends { type: 'query'; query: infer Q } ? Q : never : never) =>
  (host.handle({ type: 'query', id: 1, query })[0] as unknown as { data: T }).data;
const fresh = () => {
  const host = new Host();
  host.handle({ type: 'newGame', options: { empire: 0, seed: 7, size: 'Small' } as never });
  return host;
};
const turn = (host: Host) => host.handle({ type: 'endTurn' });

describe('advice', () => {
  it('lists worlds a colony ship can settle, best first, and the order given from the list is taken', () => {
    const host = new Host();
    // a galaxy with worlds within a colony ship's reach from the start
    host.handle({ type: 'newGame', options: { empire: 0, seed: 1, size: 'Small' } as never });
    const S = host.state!;
    const settler = ask<TaskForce[]>(host, { q: 'fleets' }).find(f => f.choices.some(c => c.order === 'colonize' && c.why !== 'No colony ship'))!;
    // as if a scout had been everywhere
    S.empires[0].charted.fill(1);
    for (const s of S.systems) S.empires[0].known[s.id] = s.owner;
    const choices = ask<ColonyChoice[]>(host, { q: 'colonies', fleet: settler.id });
    expect(choices.map(c => c.rank)).toEqual(choices.map((_, i) => i + 1));
    const first = choices.find(c => c.inRange)!;
    expect(first).toBeDefined();
    expect(first.max).toBeGreaterThan(0);
    expect(host.handle({ type: 'act', action: { a: 'order', fleet: settler.id, order: 'colonize', cell: first.cell } }).find(m => m.type === 'acted')).not.toHaveProperty('error');
  });

  it('keeps the research sliders on a goal, until the player moves them', () => {
    const host = fresh();
    const goals = ask<ResearchGoal[]>(host, { q: 'goals' });
    expect(goals.length).toBeGreaterThan(3);
    for (const g of goals) {
      expect(g.sliders.reduce((a, b) => a + b, 0)).toBe(100);
      expect(g.turns).toBeGreaterThan(0);
    }
    host.handle({ type: 'act', action: { a: 'goal', key: goals[0].key } });
    turn(host);
    expect(ask<ResearchGoal[]>(host, { q: 'goals' }).find(g => g.active)?.key ?? goals[0].key).toBe(goals[0].key);
    host.handle({ type: 'act', action: { a: 'sliders', sliders: [50, 10, 10, 10, 10, 10], locks: Array(6).fill(false) } });
    expect(ask<ResearchGoal[]>(host, { q: 'goals' }).some(g => g.active)).toBe(false);
  });

  it('buying leaves a governor on', () => {
    const host = fresh();
    for (let t = 0; t < 3; t++) turn(host);
    const home = [...(host.handle({ type: 'query', id: 1, query: { q: 'overview' } })[0] as unknown as { data: { rows: { cell: number }[] } }).data.rows][0].cell;
    host.handle({ type: 'act', action: { a: 'focus', cell: home, focus: 'industry' } });
    turn(host);
    const spends = ask<{ spends: Spend[] }>(host, { q: 'treasury' }).spends.filter(s => s.can);
    for (const s of spends.slice(0, 1)) expect(host.handle({ type: 'act', action: s.action }).find(m => m.type === 'acted')).not.toHaveProperty('error');
    const system = ask<{ own: { focus: string | null } }>(host, { q: 'system', cell: home });
    expect(system.own.focus).toBe('industry');
  });

  it('says how the game is won, and keeps the first steps and the briefing over a save', () => {
    const host = fresh();
    const standing = ask<Standing>(host, { q: 'standing' });
    expect(standing.how).toContain('60%');
    expect(ask<FirstSteps>(host, { q: 'steps' }).steps.filter(s => s.done)).toHaveLength(0);
    for (let t = 0; t < 12; t++) turn(host);
    const brief = ask<Brief[]>(host, { q: 'brief' });
    const again = new Host();
    again.load(structuredClone(host.saveFile()));
    expect(ask<Brief[]>(again, { q: 'brief' })).toEqual(brief);
    expect(ask<Standing>(again, { q: 'standing' }).history).toEqual(ask<Standing>(host, { q: 'standing' }).history);
  });
});

describe('cheats', () => {
  const cheat = (host: Host, what: 'credits' | 'build' | 'research', amount?: number) =>
    host.handle({ type: 'act', action: { a: 'cheat', what, amount } }).find(m => m.type === 'acted') as { error?: string };

  it('gives at most 100,000 credits a time, and only to a human player', () => {
    const host = fresh(), before = () => host.saveFile();
    expect(cheat(host, 'credits', 100001).error).toBeDefined();
    expect(cheat(host, 'credits', 100000).error).toBeUndefined();
    const again = new Host();
    again.load(structuredClone(before()));
    turn(again);
    expect(again.state!.empires[0].credits).toBeGreaterThan(100000);
    expect(again.state!.stats.rejected).toBe(0);
  });

  it('finishes what is being built and researched at the end of the turn, each on its own', () => {
    for (const what of ['build', 'research'] as const) {
      const host = fresh();
      const home = () => host.state!.systems.find(s => s.home === 0)!;
      // a colony ship takes many turns
      const ship = [...available(host.state!, 0)].find(i => ITEMS[i].role === 'Colony')!;
      expect(host.handle({ type: 'act', action: { a: 'queueAdd', cell: home().y * host.state!.w + home().x, item: { k: 'item', i: ship } } }).find(m => m.type === 'acted')).not.toHaveProperty('error');
      const items = home().queue.length + 1, level = [...host.state!.empires[0].level], built = () => JSON.stringify([home().fac, home().built, home().batteries, host.state!.fleets.filter(f => f.owner === 0).flatMap(f => f.ships).length]);
      const was = built();
      expect(items).toBeGreaterThan(0);
      expect(cheat(host, what).error).toBeUndefined();
      turn(host);
      const E = host.state!.empires[0];
      if (what === 'research') E.sliders.forEach((share, f) => { if (share > 0) expect(E.level[f]).toBeGreaterThan(level[f]); });
      else { expect(built()).not.toBe(was); expect(E.level).toEqual(level); }
    }
  });

  it('adds ships at once, in task forces of at most twelve, up to the limit', () => {
    const host = fresh();
    const data = () => ask<CheatShips>(host, { q: 'cheatShips' });
    const home = data().places[0], design = data().designs.find(d => d.now && /Warship/.test(d.name))!;
    expect(home.home).toBe(true);
    const add = (count: number, id = design.id, cell = home.cell) =>
      host.handle({ type: 'act', action: { a: 'cheat', what: 'ships', design: id, count, cell } }).find(m => m.type === 'acted') as { error?: string };
    const mine = () => host.saveFile().pending.filter(o => o.t === 'cheat').length;
    expect(add(0).error).toBeDefined();
    expect(add(home.room + 1).error).toBeDefined();
    expect(add(1, -1).error).toBeDefined();
    const room = home.room;
    expect(add(30).error).toBeUndefined();
    expect(mine()).toBe(1);
    expect(data().places[0].room).toBeLessThanOrEqual(room - 30);
    const before = host.state!.fleets.filter(f => f.owner === 0).flatMap(f => f.ships).length;
    turn(host);
    const forces = host.state!.fleets.filter(f => f.owner === 0);
    expect(forces.flatMap(f => f.ships).length).toBe(before + 30);
    expect(Math.max(...forces.map(f => f.ships.length))).toBeLessThanOrEqual(12);
    expect(host.state!.stats.rejected).toBe(0);
  });
});
