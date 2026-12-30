import { describe, it, expect } from 'vitest';
import { Host } from '../src/host.ts';
import { decode, encode } from '../src/save.ts';
import { hash } from '../../sim/src/index.ts';
import { NE } from '../../sim/src/data.ts';
import type { Action, ContactView, DiploView, EndingView, FromWorker, IntelView, Query } from '../src/protocol.ts';

const practice = (kind: 'diplomacy' | 'intelligence' | 'ending') => {
  const host = new Host();
  host.handle({ type: 'newGame', options: { practice: kind, seed: 7 } });
  return host;
};
const ask = <T>(host: Host, query: Query) => (host.handle({ type: 'query', id: 1, query })[0] as { data: T }).data;
const act = (host: Host, action: Action) => host.handle({ type: 'act', action });
const errors = (out: FromWorker[]) => out.filter(m => m.type === 'acted' && m.error);
const contacts = (host: Host) => ask<DiploView>(host, { q: 'diplomacy' }).contacts;

describe('Diplomacy through the worker', () => {
  it('declares war only when told to, and lets it be taken back before the turn ends', () => {
    const host = practice('diplomacy');
    const friend = contacts(host).find(c => c.empire && !c.war)!;
    const before = hash(host.state!);
    expect(errors(act(host, { a: 'war', to: friend.id }))).toEqual([]);
    expect(ask<ContactView>(host, { q: 'contact', id: friend.id }).warPending).toBe(true);
    act(host, { a: 'withdraw', to: friend.id, kind: 'war' });
    expect(ask<ContactView>(host, { q: 'contact', id: friend.id }).warPending).toBeFalsy();
    expect(hash(host.state!)).toBe(before);
    act(host, { a: 'war', to: friend.id });
    host.handle({ type: 'endTurn' });
    expect(contacts(host).find(c => c.id === friend.id)!.war).toBe(true);
    expect(host.problems()).toEqual([]);
  });

  it('tells only of powers you have met', () => {
    const host = practice('diplomacy'), S = host.state!;
    const met = new Set(contacts(host).map(c => c.id));
    const unmet = S.minors.map((_, i) => NE + i).filter(p => !met.has(p));
    expect(unmet.length).toBeGreaterThan(0);
    for (const p of unmet.slice(0, 5)) expect(ask<ContactView | null>(host, { q: 'contact', id: p })).toBeFalsy();
  });

  it('keeps what was said across a save', async () => {
    const host = practice('diplomacy');
    const who = contacts(host).find(c => !c.empire)!.id;
    act(host, { a: 'gift', to: who, amount: 500 });
    const other = new Host();
    other.load(await decode(await encode(host.saveFile())));
    host.handle({ type: 'endTurn' });
    other.handle({ type: 'endTurn' });
    expect(hash(other.state!)).toBe(hash(host.state!));
    expect(ask(other, { q: 'contact', id: who })).toEqual(ask(host, { q: 'contact', id: who }));
  });
});

describe('Intelligence through the worker', () => {
  it('takes new shares and shows unknown figures as unknown', () => {
    const host = practice('intelligence');
    const view = ask<IntelView>(host, { q: 'intel' });
    const to = view.rivals[0].id;
    expect(errors(act(host, { a: 'intel', security: 50, securityLock: false, ops: [{ to, mode: 'espionage', weight: 50 }] }))).toEqual([]);
    expect(ask<IntelView>(host, { q: 'intel' }).security).toBe(50);
    expect(errors(act(host, { a: 'intel', security: 50, securityLock: false, ops: [{ to, mode: 'espionage', weight: 150 }] }))).toHaveLength(1);
    expect(view.status.filter(e => !e.me).some(e => e.bars.some(b => b.pct === null))).toBe(true);
    host.handle({ type: 'endTurn' });
    expect(host.problems()).toEqual([]);
  });
});

describe('the end of a game', () => {
  it('shows no rivals’ power until it is over', () => {
    const host = practice('ending');
    expect(ask<EndingView>(host, { q: 'ending' }).graph).toBeFalsy();
    host.handle({ type: 'endTurn' });
    const over = ask<EndingView>(host, { q: 'ending' });
    expect(over.winner?.how).toBe('domination');
    expect(over.won).toBe(true);
    expect(over.graph!.turns.length).toBeGreaterThan(1);
    // and the game goes on if you want it to
    const turn = host.state!.turn;
    host.handle({ type: 'endTurn' });
    expect(host.state!.turn).toBe(turn + 1);
  });

  it('stops after Retire', () => {
    const host = practice('diplomacy');
    act(host, { a: 'retire' });
    expect(ask<EndingView>(host, { q: 'ending' }).retired).toBe(true);
    const turn = host.state!.turn;
    host.handle({ type: 'endTurn' });
    expect(host.state!.turn).toBe(turn);
  });

  it('remembers that a game was cheated in', async () => {
    const host = new Host();
    host.handle({ type: 'newGame', options: { seed: 3, size: 'Small', empire: 0 } });
    expect(ask<EndingView>(host, { q: 'ending' }).cheated).toBe(false);
    act(host, { a: 'cheat', what: 'credits', amount: 1000 });
    const other = new Host();
    other.load(await decode(await encode(host.saveFile())));
    expect(ask<EndingView>(other, { q: 'ending' }).cheated).toBe(true);
  });
});

describe('taking an offer back', () => {
  it('leaves the orders given to a task force made afterwards', () => {
    const host = practice('diplomacy');
    const who = contacts(host).find(c => !c.empire)!.id;
    act(host, { a: 'gift', to: who, amount: 250 });
    act(host, { a: 'propose', kind: 'nonAggression', to: who } as unknown as Action);
    const orders = () => (host as unknown as { pending: { t: string; fleet?: number }[] }).pending;
    const S = host.state!, force = S.fleets.find(f => f.owner === 0 && f.ships.length > 1)!;
    host.handle({ type: 'orders', list: [{ t: 'split', fleet: force.id, ships: [force.ships[0].id] }] });
    const made = (host as unknown as { preview: { nextId: number } }).preview.nextId - 1;
    host.handle({ type: 'orders', list: [{ t: 'cloak', fleet: made, on: false }, { t: 'halt', fleet: made }] });
    const given = orders().filter(o => o.t === 'halt').length;
    act(host, { a: 'withdraw', to: who, kind: 'nonAggression' });
    expect(orders().filter(o => o.t === 'halt')).toHaveLength(given);
    expect(orders().find(o => o.t === 'halt')!.fleet).toBe((host as unknown as { preview: { nextId: number } }).preview.nextId - 1);
  });
});
