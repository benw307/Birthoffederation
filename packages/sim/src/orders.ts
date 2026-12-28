import { ITEMS, NE, R, NC } from './data.ts';
import { allowed } from './battle.ts';
import { MINOR_KINDS, EMPIRE_KINDS, accept, declareWar, remember } from './diplomacy.ts';
import { buyCost, canQueue, cell, cloakOf, hasRole, isEmpire, itemCost, rel, relMake, status, supply, fleetCount, fleetSlot, fleetsFull, sysAt, trait, WAR, ALLIANCE, SUBJUGATED, MEMBERSHIP } from './state.ts';
import { event } from './morale.ts';
import type { State, Order, Power } from './types.ts';

export const FLEET_ORDERS = ['move', 'patrol', 'explore', 'colonize', 'station', 'raid', 'escort', 'invade', 'bombard', 'survey'];
export const FOCUS = ['industry', 'research', 'credits', 'intel', 'defense'];
const int = (n: unknown): n is number => Number.isInteger(n);
const BRIBE_COST: number = R.diplomacy.bribeCost;

/** Whether an order from a power is allowed right now. Used for players, governors and the AI alike. */
export function legal(S: State, p: Power, o: Order): boolean {
  if (p < 0 || (isEmpire(p) && !S.empires[p].alive)) return false;
  const fleet = (id: number) => S.fleets.find(f => f.id === id && f.owner === p && f.ships.length);
  const system = (id: number) => { const s = S.systems[id]; return s && s.owner === p ? s : undefined; };
  switch (o.t) {
    case 'fleet': {
      const f = fleet(o.fleet);
      if (!f || !FLEET_ORDERS.includes(o.order) || !int(o.x) || !int(o.y) || o.x < 0 || o.y < 0 || o.x >= S.w || o.y >= S.h) return false;
      if (o.order === 'explore') return isEmpire(p);
      if (o.order === 'escort') return o.arg !== o.fleet && !!fleet(o.arg!);
      const here = o.x === f.x && o.y === f.y;
      if (!here && !supply(S, p)[cell(S, o.x, o.y)]) return false;
      const sys = sysAt(S, o.x, o.y);
      if (o.order === 'colonize') return hasRole(f, 'Colony') && !!sys && sys.owner < 0 && sys.pop === 0 && sys.planets.length > 0;
      if (o.order === 'station') return hasRole(f, 'Construction') && !S.outposts.some(x => x.x === o.x && x.y === o.y);
      if (o.order === 'survey') return hasRole(f, 'Science') && !!sys;
      if (o.order === 'invade' || o.order === 'bombard') {
        if (!sys || sys.owner === p || (sys.owner >= 0 && status(S, p, sys.owner) !== WAR)) return false;
        return o.order === 'bombard' ? f.ships.some(s => ITEMS[s.d].group! < 3) : hasRole(f, 'Transport');
      }
      return true;
    }
    case 'halt': return !!fleet(o.fleet);
    case 'cloak': { const f = fleet(o.fleet); return !!f && (!o.on || f.ships.every(s => cloakOf(S, p, s.d) > 0)); }
    case 'merge': {
      const a = fleet(o.fleet), b = fleet(o.into);
      return !!a && !!b && a !== b && a.x === b.x && a.y === b.y && a.ships.length + b.ships.length <= R.fleet.cap;
    }
    case 'split': {
      const f = fleet(o.fleet);
      return !!f && fleetCount(S, p) < R.fleet.maxFleets && o.ships.length > 0 && o.ships.length < f.ships.length && new Set(o.ships).size === o.ships.length && o.ships.every(id => f.ships.some(s => s.id === id));
    }
    case 'scrap': { const f = fleet(o.fleet); return !!f && f.ships.some(s => s.id === o.ship); }
    case 'queue': {
      const s = system(o.sys);
      if (!s || !Array.isArray(o.queue) || o.queue.length > R.economy.queueMax) return false;
      // the first item must be buildable now; later ones may wait on earlier ones
      if (!o.queue.length) return true;
      const head = o.queue[0];
      if (head.k === 'item' && ITEMS[head.i]?.kind === 'ship' && fleetsFull(S, p)) return false;
      return canQueue(S, s, head);
    }
    case 'buy': {
      const s = system(o.sys);
      if (!s || !isEmpire(p) || !s.queue.length || !canQueue(S, s, s.queue[0])) return false;
      const q = s.queue[0];
      if (q.k === 'item' && ITEMS[q.i].kind === 'ship' && !fleetSlot(S, p, s.x, s.y)) return false;
      return !S.empires[p].broke && S.empires[p].credits >= buyCost(S, s);
    }
    case 'workers': {
      const s = system(o.sys);
      return !!s && o.workers.length === NC && o.workers.every(n => int(n) && n >= 0) && o.workers.reduce((a, b) => a + b, 0) <= Math.floor(s.pop / R.economy.popPerWorker);
    }
    case 'governor': return !!system(o.sys) && (o.focus === null || FOCUS.includes(o.focus));
    case 'switch': { const s = system(o.sys); return !!s && s.built.includes(o.item); }
    case 'sliders': return isEmpire(p) && o.sliders.length === 6 && o.sliders.every(n => int(n) && n >= 0 && n <= 100) && o.sliders.some(n => n > 0);
    case 'tactics': return isEmpire(p) && (o.order === null || allowed(1).includes(o.order as any));
    case 'war': return isEmpire(p) && o.to !== p && !!rel(S, p, o.to) && status(S, p, o.to) !== WAR && status(S, p, o.to) !== MEMBERSHIP && (!isEmpire(o.to) || S.empires[o.to].alive);
    case 'propose': {
      if (!isEmpire(p) || o.to === p || !rel(S, p, o.to)) return false;
      if (S.proposals.some(q => q.from === p && q.to === o.to && q.kind === o.kind)) return false;
      if (isEmpire(o.to)) return S.empires[o.to].alive && EMPIRE_KINDS.includes(o.kind) && (o.kind !== 'warPact' || (int(o.third) && o.third !== p && o.third !== o.to && !!rel(S, p, o.third!)));
      const m = S.minors[o.to - NE];
      return !!m && m.member < 0 && !m.subjugated && MINOR_KINDS.includes(o.kind);
    }
    case 'reply': return S.proposals.some(q => q.id === o.id && q.to === p);
    case 'gift': return isEmpire(p) && o.to !== p && !!rel(S, p, o.to) && status(S, p, o.to) !== WAR && int(o.amount) && o.amount > 0 && S.empires[p].credits >= o.amount;
    case 'bribe': {
      const m = S.minors[o.to - NE];
      return isEmpire(p) && !!m && m.member < 0 && !!rel(S, p, o.to) && S.empires[p].credits >= Math.floor(BRIBE_COST * (trait(S, p, 'bribeCostPct') || 100) / 100);
    }
    case 'memo': return isEmpire(p) && typeof o.posture === 'string' && Array.isArray(o.fronts) && o.fronts.length <= R.ai.maxFronts;
    default: return false;
  }
}

export function apply(S: State, p: Power, o: Order): boolean {
  if (!legal(S, p, o)) return false;
  const fleet = (id: number) => S.fleets.find(f => f.id === id)!;
  switch (o.t) {
    case 'fleet': {
      const f = fleet(o.fleet), old = f.order;
      // keeping the same build order keeps its progress
      f.order = { t: o.order, x: o.x, y: o.y, arg: o.arg };
      if (old && old.t === 'station' && o.order === 'station' && old.x === o.x && old.y === o.y) f.order.work = old.work;
      if (f.order.arg === undefined) delete f.order.arg;
      break;
    }
    case 'halt': fleet(o.fleet).order = null; break;
    case 'cloak': fleet(o.fleet).cloak = o.on; break;
    case 'merge': {
      const a = fleet(o.fleet), b = fleet(o.into);
      b.ships.push(...a.ships); a.ships = []; b.cloak = b.cloak && a.cloak;
      S.fleets = S.fleets.filter(f => f !== a);
      break;
    }
    case 'split': {
      const f = fleet(o.fleet);
      S.fleets.push({ id: S.nextId++, owner: p, x: f.x, y: f.y, ships: f.ships.filter(s => o.ships.includes(s.id)), order: null, cloak: f.cloak });
      f.ships = f.ships.filter(s => !o.ships.includes(s.id));
      break;
    }
    case 'scrap': { const f = fleet(o.fleet); f.ships = f.ships.filter(s => s.id !== o.ship); if (!f.ships.length) S.fleets = S.fleets.filter(g => g !== f); break; }
    case 'queue': {
      const s = S.systems[o.sys], head = JSON.stringify(s.queue[0] ?? null);
      s.queue = o.queue.map(q => ({ ...q }));
      if (JSON.stringify(s.queue[0] ?? null) !== head) s.prog = 0;
      break;
    }
    case 'buy': { const s = S.systems[o.sys]; S.empires[p].credits -= buyCost(S, s); s.prog = itemCost(S, s, s.queue[0]); break; }
    case 'workers': S.systems[o.sys].work = o.workers.slice(); break;
    case 'governor': S.systems[o.sys].focus = o.focus; break;
    case 'switch': { const s = S.systems[o.sys]; s.off = s.off.filter(i => i !== o.item); if (!o.on) s.off.push(o.item); break; }
    case 'sliders': S.empires[p].sliders = o.sliders.slice(); break;
    case 'tactics': S.empires[p].tactics = o.order; break;
    case 'war': declareWar(S, p, o.to); break;
    case 'propose': S.proposals.push({ id: S.nextId++, from: p, to: o.to, kind: o.kind, third: o.third, turn: S.turn }); break;
    case 'reply': {
      const q = S.proposals.find(x => x.id === o.id)!;
      S.proposals = S.proposals.filter(x => x !== q);
      if (o.accept) accept(S, q); else remember(S, q.from, p, 'RejectedTreaty');
      break;
    }
    case 'gift': {
      S.empires[p].credits -= o.amount;
      if (isEmpire(o.to)) { S.empires[o.to].credits += o.amount; remember(S, o.to, p, 'GaveGift'); }
      else {
        const r = relMake(S, p, o.to);
        r.gift = Math.min(R.diplomacy.maxGiftRegard, r.gift + Math.floor(o.amount * R.diplomacy.giftRegard / R.diplomacy.giftCredits));
        remember(S, o.to, p, 'GaveGift');
      }
      break;
    }
    case 'bribe': {
      S.empires[p].credits -= Math.floor(BRIBE_COST * (trait(S, p, 'bribeCostPct') || 100) / 100);
      for (let e = 0; e < NE; e++) if (e !== p) { const r = rel(S, e, o.to); if (r) r.gift = Math.max(0, r.gift - 100); }
      break;
    }
    case 'memo': S.empires[p].memo = { posture: o.posture, fronts: o.fronts.slice() }; break;
  }
  return true;
}
