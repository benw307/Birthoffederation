// Random events (rules section 11, step 12). The events and their text live in packages/data/events.json.
// All randomness comes from the events generator, so events never disturb the other streams.
import { ITEMS, NE, R, G, FIELDS } from './data.ts';
import { maxPop, trimWorkers, status, SUBJUGATED } from './state.ts';
import { shift } from './morale.ts';
import { stream } from './rng.ts';
import type { Rand } from './rng.ts';
import type { State, System, Fleet } from './types.ts';

type Effect = {
  op: 'morale' | 'population' | 'food' | 'facility' | 'structures' | 'research' | 'credits' | 'relations' | 'block' | 'progress' | 'hullDamage' | 'defences';
  pct?: number; amount?: number; cat?: number; what?: 'warp' | 'trade'; turns?: number;
};
export type GameEvent = { key: string; name: string; text: string; weight: number; scope: 'empire' | 'system' | 'fleet'; minTurn?: number; effects: Effect[] };
export const EVENTS = G.events as GameEvent[];

type Target = { empire: number; systems: System[]; system: System | null; fleet: Fleet | null };

/** The powers an empire has met that could think better or worse of it. */
const acquaintances = (S: State, e: number) => Array.from({ length: NE + S.minors.length }, (_, p) => p)
  .filter(p => p !== e && status(S, e, p) > 0 && status(S, e, p) !== SUBJUGATED && (p >= NE || S.empires[p].alive));

/** Takes facilities and buildings away. Shipyards are in orbit and are spared. */
function wreck(s: System, n: number, rand: Rand) {
  for (; n > 0; n--) {
    const built = s.built.filter(i => ITEMS[i].kind !== 'yard');
    let k = rand(Math.max(1, s.fac.reduce((a, b) => a + b, 0) + built.length));
    const c = s.fac.findIndex(v => (k -= v) < 0);
    if (c >= 0) s.fac[c]--;
    else if (k < built.length) { const i = built[k]; s.built = s.built.filter(b => b !== i); s.off = s.off.filter(b => b !== i); }
  }
  for (let c = 0; c < s.fac.length; c++) s.work[c] = Math.min(s.work[c], s.fac[c]);
}
const damage = (hull: number, i: number, pct: number) => Math.max(1, hull - Math.floor(ITEMS[i].hull! * pct / 100));

/** `strength` is the difficulty's share, in percent, of how hard an event hits. */
function applyEffect(S: State, t: Target, x: Effect, rand: Rand, strength: number) {
  const E = S.empires[t.empire], s = t.system;
  const scale = (n: number) => Math.trunc(n * strength / 100);
  switch (x.op) {
    // an empire-wide event reaches every system
    case 'morale': for (const sys of s ? [s] : t.systems) shift(sys, 'event', scale(x.amount!)); break;
    case 'population':
      if (s) {
        const change = Math.trunc(s.pop * scale(x.pct!) / 100);
        s.pop = Math.max(10, Math.min(s.pop + change, Math.max(s.pop, maxPop(S, s))));
        trimWorkers(s);
      }
      break;
    // the store as a share of ten turns of eating
    case 'food': if (s) s.food = Math.floor(Math.ceil(s.pop * R.economy.foodPer10Pop / 10) * R.economy.foodStoreTurns * x.pct! / 100); break;
    case 'facility': if (s) { s.fac[x.cat!] = Math.max(0, s.fac[x.cat!] + x.amount!); s.work[x.cat!] = Math.min(s.work[x.cat!], s.fac[x.cat!]); } break;
    // a wrecked habitat may leave less room than there were people
    case 'structures':
      if (s) {
        wreck(s, Math.max(1, scale(x.amount!)), rand);
        s.pop = Math.min(s.pop, Math.max(10, maxPop(S, s)));
        trimWorkers(s);
      }
      break;
    case 'progress': if (s) s.prog = Math.max(0, s.prog - Math.floor(s.prog * Math.min(100, scale(100 - x.pct!)) / 100)); break;
    case 'research': E.res[rand(FIELDS.length)] += scale(x.amount!); break;
    case 'credits': E.credits = Math.max(0, E.credits + scale(x.amount!)); break;
    // one power the empire has met changes its mind, and in time forgets
    case 'relations': {
      const known = acquaintances(S, t.empire);
      if (!known.length) break;
      const a = known[rand(known.length)];
      let m = S.memories.find(v => v.a === a && v.b === t.empire && v.k === 'Event');
      if (!m) S.memories.push(m = { a, b: t.empire, k: 'Event', w: 0 });
      m.w += scale(x.amount!);
      break;
    }
    case 'block': S.blocks.push({ e: t.empire, kind: x.what!, until: S.turn + 1 + Math.max(1, scale(x.turns!)) }); break;
    case 'hullDamage': for (const ship of t.fleet!.ships) ship.hull = damage(ship.hull, ship.d, scale(x.pct!)); break;
    // everything that fights over the system: batteries, its stations and its ships there
    case 'defences':
      if (s) {
        s.batteries.splice(0, Math.floor(s.batteries.length * Math.min(100, scale(x.pct!)) / 100));
        for (const o of S.outposts) if (o.owner === t.empire && o.x === s.x && o.y === s.y) o.hull = damage(o.hull, o.d, scale(x.pct!));
        for (const f of S.fleets) if (f.owner === t.empire && f.x === s.x && f.y === s.y) for (const ship of f.ships) ship.hull = damage(ship.hull, ship.d, scale(x.pct!));
      }
      break;
  }
}

export function eventsPhase(S: State) {
  if (!S.setup.events || S.turn < R.events.startTurn || !EVENTS.length) return;
  const rand = stream(S.rand, 'events'), level = R.setup.difficulty[S.setup.difficulty];
  if (rand(100) >= level.eventPct) return;
  const alive = S.empires.filter(e => e.alive && e.id < NE);
  if (!alive.length) return;
  const empire = alive[rand(alive.length)].id;
  const systems = S.systems.filter(s => s.owner === empire && s.pop > 0), fleets = S.fleets.filter(f => f.owner === empire && f.ships.length);
  const can = EVENTS.filter(v => S.turn >= (v.minTurn ?? 0) && (v.scope === 'fleet' ? fleets.length : systems.length));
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
  for (const x of ev.effects) applyEffect(S, target, x, rand, level.strengthPct);
  S.log.push({ e: empire, k: 'event', at: target.system ? target.system.id : -1, ev: ev.key });
}
