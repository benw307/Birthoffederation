// Random events (rules section 11, step 12). The events and their text live in packages/data/events.json.
// All randomness comes from the events generator, so events never disturb the other streams.
import { ITEMS, NE, R, G, FIELDS } from './data.ts';
import { maxPop, trimWorkers } from './state.ts';
import { shift } from './morale.ts';
import { stream } from './rng.ts';
import type { Rand } from './rng.ts';
import type { State, System, Fleet } from './types.ts';

type Effect = { op: 'morale' | 'population' | 'food' | 'facility' | 'research' | 'credits' | 'progress' | 'hullDamage'; pct?: number; amount?: number; cat?: number };
export type GameEvent = { key: string; name: string; text: string; weight: number; scope: 'empire' | 'system' | 'fleet'; effects: Effect[] };
export const EVENTS = G.events as GameEvent[];

type Target = { empire: number; systems: System[]; system: System | null; fleet: Fleet | null };

function applyEffect(S: State, t: Target, x: Effect, rand: Rand) {
  const E = S.empires[t.empire], s = t.system;
  switch (x.op) {
    // an empire-wide event reaches every system
    case 'morale': for (const sys of s ? [s] : t.systems) shift(sys, 'event', x.amount!); break;
    case 'population':
      if (s) {
        const change = Math.trunc(s.pop * x.pct! / 100);
        s.pop = Math.max(10, Math.min(s.pop + change, Math.max(s.pop, maxPop(S, s))));
        trimWorkers(s);
      }
      break;
    // the store as a share of ten turns of eating
    case 'food': if (s) s.food = Math.floor(Math.ceil(s.pop * R.economy.foodPer10Pop / 10) * R.economy.foodStoreTurns * x.pct! / 100); break;
    case 'facility': if (s) s.fac[x.cat!] = Math.max(0, s.fac[x.cat!] + x.amount!); break;
    case 'progress': if (s) s.prog = Math.floor(s.prog * x.pct! / 100); break;
    case 'research': E.res[rand(FIELDS.length)] += x.amount!; break;
    case 'credits': E.credits = Math.max(0, E.credits + x.amount!); break;
    case 'hullDamage': for (const ship of t.fleet!.ships) ship.hull = Math.max(1, ship.hull - Math.floor(ITEMS[ship.d].hull! * x.pct! / 100)); break;
  }
}

export function eventsPhase(S: State) {
  if (S.turn < R.events.startTurn || !EVENTS.length) return;
  const rand = stream(S.rand, 'events');
  if (rand(100) >= R.events.chancePct) return;
  const alive = S.empires.filter(e => e.alive && e.id < NE);
  if (!alive.length) return;
  const empire = alive[rand(alive.length)].id;
  const systems = S.systems.filter(s => s.owner === empire && s.pop > 0), fleets = S.fleets.filter(f => f.owner === empire && f.ships.length);
  const can = EVENTS.filter(v => v.scope === 'fleet' ? fleets.length : systems.length);
  let total = 0;
  for (const v of can) total += v.weight;
  if (!total) return;
  let k = rand(total);
  const ev = can.find(v => (k -= v.weight) < 0)!;
  const target: Target = {
    empire, systems,
    system: ev.scope === 'system' ? systems[rand(systems.length)] : null,
    fleet: ev.scope === 'fleet' ? fleets[rand(fleets.length)] : null
  };
  for (const x of ev.effects) applyEffect(S, target, x, rand);
  S.log.push({ e: empire, k: 'event', at: target.system ? target.system.id : -1, ev: ev.key });
}
