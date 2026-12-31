import { ITEMS, NE, R, NC, G } from './data.ts';
import { ORDERS } from './battle.ts';
import { INTEL_MODES, SPECIALTIES, frame } from './intel.ts';
import { MINOR_KINDS, EMPIRE_KINDS, accept, refuse, give, declareWar, impossible, transferable, recordProposal } from './diplomacy.ts';
import { buyCost, canQueue, canRaid, canRaidShip, armedShip, canTerraform, cheb, cell, cloakOf, fleetRange, hasRole, isEmpire, itemCost, localBonus, neighbors, rel, barred, routeValid, routeSlots, stationDesign, status, supply, fleetCount, fleetSlot, fleetsFull, maxPop, workforce, shipDesigns, shipRoom, refineries, scrapValue, subjugatedAt, sysAt, trainCap, trainingGround, wormholeAt, WAR, MEMBERSHIP, SUBJUGATED, output, basePop, civOf } from './state.ts';
import type { State, Order, Power, QItem, Fleet } from './types.ts';

export const FLEET_ORDERS = ['move', 'attack', 'avoid', 'engage', 'buildOutpost', 'buildStarbase', 'colonize', 'wormhole', 'intercept', 'raid', 'terraform', 'train', 'resettle'];
/** The most one use of the credits cheat gives. */
export const CHEAT_CREDITS = 100000;
export const FOCUS = ['industry', 'research', 'credits', 'intel', 'defense'];
const int = (n: unknown): n is number => Number.isInteger(n);
/** Whether a power can be dealt with: a living empire, or a minor race that is neither a member nor subjugated. */
function reachable(S: State, p: Power, to: Power): boolean {
  if (to === p || !rel(S, p, to)) return false;
  if (isEmpire(to)) return S.empires[to].alive;
  const m = S.minors[to - NE];
  return !!m && m.member < 0 && !m.subjugated;
}

/** Whether an order from a power is allowed right now. Used for players, governors and the AI alike. */
export function legal(S: State, p: Power, o: Order): boolean {
  if (p < 0 || (isEmpire(p) && !S.empires[p].alive)) return false;
  // after a win the players may choose to play on; with none, any empire's order will do
  if (o.t === 'continue') return isEmpire(p) && !!S.winner && !S.playOn && (!S.humans.length || S.humans.includes(p));
  const fleet = (id: number) => S.fleets.find(f => f.id === id && f.owner === p && f.ships.length);
  const system = (id: number) => { const s = S.systems[id]; return s && s.owner === p ? s : undefined; };
  switch (o.t) {
    case 'fleet': {
      const f = fleet(o.fleet);
      if (!f || !FLEET_ORDERS.includes(o.order) || !int(o.x) || !int(o.y) || o.x < 0 || o.y < 0 || o.x >= S.w || o.y >= S.h) return false;
      // the stance orders leave the course as it is
      if (o.liberate !== undefined && (o.order !== 'attack' || typeof o.liberate !== 'boolean')) return false;
      if (o.order === 'avoid' || o.order === 'engage') return true;
      const here = o.x === f.x && o.y === f.y, c = cell(S, o.x, o.y), sys = sysAt(S, o.x, o.y), sup = supply(S, p, fleetRange(f));
      if (o.order === 'intercept') return here;
      // a treaty partner's territory is closed
      if (!here && o.order !== 'raid' && barred(S, p)[c]) return false;
      if (o.order === 'wormhole') {
        const w = here ? wormholeAt(S, c) : null;
        return !!w && sup[w.far] === 1 && !barred(S, p)[w.far] && !(isEmpire(p) && S.empires[p].deadly.includes(w.link));
      }
      if (o.order === 'raid') {
        // the fleet only has to come within one sector of the target
        const near = () => cheb(f.x, f.y, o.x, o.y) <= 1 || sup[c] === 1 || neighbors(S, c, []).some(n => sup[n]);
        return !!sys && canRaid(S, p, sys.owner) && f.ships.some(s => canRaidShip(s.d)) && near();
      }
      if (!here && !sup[c]) return false;
      switch (o.order) {
        case 'resettle': return hasRole(f, 'Colony') && !!sys && sys.owner === p && sys.pop > 0 && sys.pop < maxPop(S, sys);
        case 'colonize': return hasRole(f, 'Colony') && !!sys && sys.owner < 0 && sys.pop === 0 && basePop(civOf(S, p), sys) > 0;
        case 'buildOutpost': return hasRole(f, 'Transport') && stationDesign(S, p, 'Outpost') !== undefined && !S.outposts.some(x => x.x === o.x && x.y === o.y);
        case 'buildStarbase': return hasRole(f, 'Transport') && stationDesign(S, p, 'Starbase') !== undefined
          && S.outposts.some(x => x.owner === p && x.x === o.x && x.y === o.y && x.hull > 0 && ITEMS[x.d].type === 'Outpost');
        case 'terraform': return hasRole(f, 'Colony') && !!sys && int(o.arg) && canTerraform(S, p, sys, o.arg);
        case 'train': return isEmpire(p) && !!sys && sys.owner === p && trainingGround(sys) && f.ships.some(s => s.xp < trainCap(S, p));
        case 'attack':
          if (!sys || sys.owner === p || (sys.owner >= 0 && status(S, p, sys.owner) !== WAR)) return false;
          // only a system that someone else holds subjugated can be freed
          if (o.liberate && (!isEmpire(p) || subjugatedAt(S, sys) < 0 || subjugatedAt(S, sys) === p)) return false;
          return hasRole(f, 'Transport') || f.ships.some(s => armedShip(s.d));
        default: return true;
      }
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
    case 'cheat':
      if (!S.humans.includes(p) || !isEmpire(p)) return false;
      if (o.what === 'ships') {
        const s = system(o.sys);
        return !!s && int(o.count) && o.count > 0 && o.count <= shipRoom(S, p, s.x, s.y) && shipDesigns(p).includes(o.design);
      }
      return o.what === 'credits' ? int(o.amount) && o.amount > 0 && o.amount <= CHEAT_CREDITS : o.what === 'build' || o.what === 'research';
    case 'buy': {
      const s = system(o.sys);
      if (!s || !isEmpire(p) || !s.queue.length || !canQueue(S, s, s.queue[0])) return false;
      const q = s.queue[0];
      // a yard without power builds nothing, bought or not
      if (q.k === 'item' && ITEMS[q.i].kind === 'ship' && (output(S, s).yard < 0 || !fleetSlot(S, p, s.x, s.y))) return false;
      // a bought ship still takes a refinery for the turn it is finished
      if (q.k === 'item' && ITEMS[q.i].dil) {
        const paid = S.systems.filter(x => x.owner === p && x !== s && x.queue[0]?.k === 'item' && ITEMS[x.queue[0].i].kind === 'ship' && x.prog >= itemCost(S, x, x.queue[0])).length;
        if (refineries(S, p) <= paid) return false;
      }
      return !S.empires[p].broke && S.empires[p].credits >= buyCost(S, s);
    }
    case 'demolish': {
      const s = system(o.sys);
      if (!s || !isEmpire(p) || (o.fac === undefined) === (o.item === undefined)) return false;
      return o.fac !== undefined ? int(o.fac) && o.fac >= 0 && o.fac < NC && s.fac[o.fac] > 0 : s.built.includes(o.item!) || s.batteries.includes(o.item!);
    }
    case 'workers': {
      const s = system(o.sys);
      return !!s && o.workers.length === NC && o.workers.every(n => int(n) && n >= 0) && o.workers.reduce((a, b) => a + b, 0) <= workforce(s)
        && (s.pop >= R.economy.popPerWorker || o.workers.every((n, c) => !c || !n));
    }
    case 'governor': return !!system(o.sys) && (o.focus === null || FOCUS.includes(o.focus));
    case 'reserve': return isEmpire(p) && (o.amount === null || int(o.amount) && o.amount >= 0 && o.amount <= 1e9);
    case 'switch': { const s = system(o.sys); return !!s && s.built.includes(o.item); }
    case 'sliders': return isEmpire(p) && o.sliders.length === 6 && o.sliders.every(n => int(n) && n >= 0 && n <= 100) && o.sliders.some(n => n > 0);
    case 'tactics': return isEmpire(p) && (o.order === null || (ORDERS as readonly string[]).includes(o.order));
    case 'war': {
      if (!isEmpire(p) || o.to === p || !rel(S, p, o.to)) return false;
      const s = status(S, p, o.to);
      return s !== WAR && s !== MEMBERSHIP && s !== SUBJUGATED && reachable(S, p, o.to);
    }
    case 'propose': {
      if (!isEmpire(p) || !reachable(S, p, o.to)) return false;
      const minor = !isEmpire(o.to);
      if (!(minor ? MINOR_KINDS : EMPIRE_KINDS).includes(o.kind)) return false;
      if (o.turns !== undefined && (!R.diplomacy.durationChoices.includes(o.turns) || (o.kind === 'alliance' && o.turns !== 0))) return false;
      if (o.credits !== undefined && (!int(o.credits) || o.credits <= 0)) return false;
      if (o.perTurn && !o.credits) return false;
      // with a minor race the only term is credits
      if (minor && o.system !== undefined) return false;
      if (o.system !== undefined && (o.kind === 'request' ? S.empires[p].known[o.system] !== o.to : !transferable(S, p, o.system))) return false;
      if (o.join && o.kind !== 'warPact') return false;
      if (S.proposals.some(q => q.from === p && q.to === o.to && q.kind === o.kind)) return false;
      const bad = impossible(S, { ...o, id: 0, from: p, turn: S.turn });
      // what a request asks for is the other side's to judge
      return bad === null || (o.kind === 'request' && !minor && (bad === 'the credits are not there' || bad === 'that system cannot change hands'));
    }
    case 'reply': {
      const q = S.proposals.find(x => x.id === o.id && x.to === p);
      return !!q && (!o.accept || impossible(S, q) === null);
    }
    case 'gift': {
      if (!isEmpire(p) || !reachable(S, p, o.to) || status(S, p, o.to) === WAR || !int(o.amount) || o.amount < 0 || S.empires[p].credits < o.amount) return false;
      return o.system === undefined ? o.amount > 0 : isEmpire(o.to) && transferable(S, p, o.system);
    }
    case 'route': {
      const s = system(o.sys), d = S.systems[o.to];
      if (!s || !isEmpire(p) || !d) return false;
      if (!o.on) return !!s.routes?.includes(o.to);
      // one route for each destination, and no more than the system has slots
      return (s.routes?.length ?? 0) < routeSlots(S, s) && !S.systems.some(x => x.owner === p && x.routes?.includes(o.to)) && routeValid(S, s, d);
    }
    case 'intel': {
      const share = (n: unknown) => int(n) && n >= 0 && n <= 100;
      if (!isEmpire(p) || !share(o.security) || !Array.isArray(o.ops)) return false;
      if (new Set(o.ops.map(x => `${x.to}:${x.mode}`)).size !== o.ops.length) return false;
      return o.ops.every(x => x.to !== p && isEmpire(x.to) && S.empires[x.to].alive && !!rel(S, p, x.to) && INTEL_MODES.includes(x.mode) && share(x.weight));
    }
    case 'specialty': {
      if (!isEmpire(p) || o.to === p || !isEmpire(o.to) || !S.empires[o.to].alive || !rel(S, p, o.to)) return false;
      const g = S.empires[p].agents[o.to];
      return SPECIALTIES.includes(o.kind) && o.kind !== (g.next ?? g.kind);
    }
    case 'frame': {
      const f = isEmpire(p) ? S.empires[p].frame : null;
      return !!f && isEmpire(o.blame) && o.blame !== p && o.blame !== f.victim && S.empires[o.blame].alive && !!rel(S, f.victim, o.blame);
    }
    case 'memo': return isEmpire(p) && typeof o.posture === 'string' && Array.isArray(o.fronts) && o.fronts.length <= R.ai.maxFronts;
    default: return false;
  }
}

const strip = (q: QItem): QItem => q.k === 'item' ? { k: 'item', i: q.i } : { k: q.k, c: q.c };

export function apply(S: State, p: Power, o: Order): boolean {
  if (!legal(S, p, o)) return false;
  const fleet = (id: number) => S.fleets.find(f => f.id === id)!;
  switch (o.t) {
    case 'fleet': {
      const f = fleet(o.fleet), old = f.order;
      if (o.order === 'avoid') { f.avoid = true; break; }
      if (o.order === 'engage') { delete f.avoid; break; }
      // keeping the same build order keeps its progress
      f.order = { t: o.order, x: o.x, y: o.y, arg: o.arg };
      if (o.liberate) f.order.liberate = true;
      if (old && old.t === o.order && old.work !== undefined && old.x === o.x && old.y === o.y) f.order.work = old.work;
      if (f.order.arg === undefined) delete f.order.arg;
      break;
    }
    case 'continue': S.playOn = true; break;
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
      S.fleets.push({ id: S.nextId++, owner: p, x: f.x, y: f.y, ships: f.ships.filter(s => o.ships.includes(s.id)), order: null, cloak: f.cloak, ...(f.avoid ? { avoid: true } : {}) });
      f.ships = f.ships.filter(s => !o.ships.includes(s.id));
      break;
    }
    case 'scrap': {
      const f = fleet(o.fleet), ship = f.ships.find(s => s.id === o.ship)!, sys = sysAt(S, f.x, f.y);
      // only a system of one's own can take the ship apart for its parts
      if (isEmpire(p) && sys && sys.owner === p) S.empires[p].credits += Math.floor(ITEMS[ship.d].cost * R.scrapRefundPct * (100 + localBonus(S, sys, 'PercentScrapping')) / 10000);
      f.ships = f.ships.filter(s => s !== ship);
      if (!f.ships.length) S.fleets = S.fleets.filter(g => g !== f);
      break;
    }
    case 'queue': {
      const s = S.systems[o.sys], head = JSON.stringify(s.queue[0] ? strip(s.queue[0]) : null);
      // progress is the yard's to keep: an order cannot set it, and a ship that stays queued keeps its own
      const old = s.queue.map((q, k) => q.k === 'item' ? { i: q.i, p: k ? q.p ?? 0 : s.prog } : null);
      const same = o.queue.length > 0 && JSON.stringify(strip(o.queue[0])) === head;
      s.queue = o.queue.map(strip);
      if (same) old[0] = null; else s.prog = 0;
      s.queue.forEach((q, k) => {
        if (q.k !== 'item' || ITEMS[q.i].kind !== 'ship' || (same && !k)) return;
        const at = old.findIndex(x => x?.i === q.i && x.p > 0);
        if (at < 0) return;
        if (k) q.p = old[at]!.p; else s.prog = old[at]!.p;
        old[at] = null;
      });
      break;
    }
    case 'cheat': {
      const E = S.empires[p];
      if (o.what === 'ships') {
        // as new ships: in task forces of their own while the limit allows, then wherever there is room
        const s = S.systems[o.sys], it = ITEMS[o.design];
        let force: Fleet | undefined;
        for (let n = 0; n < o.count; n++) {
          if (!force || force.ships.length >= R.fleet.cap) {
            if (fleetCount(S, p) < R.fleet.maxFleets) { force = { id: S.nextId++, owner: p, x: s.x, y: s.y, ships: [], order: null, cloak: false }; S.fleets.push(force); }
            else force = S.fleets.find(f => f.owner === p && f.x === s.x && f.y === s.y && f.ships.length > 0 && f.ships.length < R.fleet.cap)!;
          }
          force.ships.push({ id: S.nextId++, d: o.design, hull: it.hull!, xp: 0 });
          force.cloak = false;
        }
      }
      else if (o.what === 'credits') E.credits += o.amount!;
      // everything at the head of a queue counts as paid for, and every field with a share is one step from done
      else if (o.what === 'build') { for (const s of S.systems) if (s.owner === p && s.queue.length) s.prog = Math.max(s.prog, itemCost(S, s, s.queue[0])); }
      else E.sliders.forEach((share, f) => { const cost: number[] = G.research[f].cost; if (share > 0 && E.level[f] + 1 < cost.length) E.res[f] = Math.max(E.res[f], cost[E.level[f] + 1]); });
      break;
    }
    case 'buy': { const s = S.systems[o.sys]; S.empires[p].credits -= buyCost(S, s); s.prog = itemCost(S, s, s.queue[0]); break; }
    case 'demolish': {
      const s = S.systems[o.sys];
      S.empires[p].credits += scrapValue(S, s, o);
      if (o.fac !== undefined) { s.fac[o.fac]--; s.work[o.fac] = Math.min(s.work[o.fac], s.fac[o.fac]); }
      else if (s.batteries.includes(o.item!)) s.batteries.splice(s.batteries.indexOf(o.item!), 1);
      else {
        s.built = s.built.filter(i => i !== o.item);
        s.off = s.off.filter(i => i !== o.item);
        if (ITEMS[o.item!].kind === 'yard') S.supplyVer++;
      }
      break;
    }
    case 'workers': S.systems[o.sys].work = o.workers.slice(); break;
    case 'governor': S.systems[o.sys].focus = o.focus; break;
    case 'reserve': if (o.amount === null) delete S.empires[p].reserve; else S.empires[p].reserve = o.amount; break;
    case 'switch': { const s = S.systems[o.sys]; s.off = s.off.filter(i => i !== o.item); if (!o.on) s.off.push(o.item); break; }
    case 'sliders': S.empires[p].sliders = o.sliders.slice(); break;
    case 'tactics': S.empires[p].tactics = o.order; break;
    case 'war': declareWar(S, p, o.to); break;
    case 'propose': {
      const { t: _, ...terms } = o;
      const offer = { ...terms, id: S.nextId++, from: p, turn: S.turn };
      S.proposals.push(offer);
      recordProposal(S, offer, 'proposed');
      break;
    }
    case 'reply': {
      const q = S.proposals.find(x => x.id === o.id)!;
      S.proposals = S.proposals.filter(x => x !== q);
      if (o.accept) { if (accept(S, q)) recordProposal(S, q, 'accepted'); }
      else { recordProposal(S, q, 'refused'); refuse(S, q); }
      break;
    }
    case 'gift': give(S, p, o.to, o.amount, o.system); break;
    case 'route': {
      const s = S.systems[o.sys], list = (s.routes ?? []).filter(id => id !== o.to);
      if (o.on) list.push(o.to);
      if (list.length) s.routes = list; else delete s.routes;
      break;
    }
    case 'intel': {
      const E = S.empires[p];
      E.security = o.security; E.securityLock = !!o.securityLock;
      E.ops = o.ops.map(x => ({ to: x.to, mode: x.mode, weight: x.weight, ...(x.lock ? { lock: true } : {}) }));
      break;
    }
    case 'specialty': {
      const g = S.empires[p].agents[o.to];
      // ordering the present specialty cancels a training in progress
      if (o.kind === g.kind) { delete g.next; delete g.ready; }
      else { g.next = o.kind; g.ready = S.turn + R.intel.retrainTurns; }
      break;
    }
    case 'frame': frame(S, p, o.blame); break;
    case 'memo': S.empires[p].memo = { posture: o.posture, fronts: o.fronts.slice() }; break;
  }
  return true;
}
