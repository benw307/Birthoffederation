// Intelligence (rules section 10). Each turn a power's intelligence points are split between security and
// operations against rivals; an attack gets one attempt for each time it outweighs the defender's security.
import { FIELDS, ITEMS, NE, R, NC, FOOD, INDUSTRY, RESEARCH, INTEL } from './data.ts';
import { rng, mix } from './rng.ts';
import type { Rand } from './rng.ts';
import { cell, output, fleetSlot, hasYard, itemCost, sharesIntel, moraleLabel, trimWorkers, status, AFFILIATION, MEMBERSHIP } from './state.ts';
import type { Out } from './state.ts';
import { shift } from './morale.ts';
import { remember, strength } from './diplomacy.ts';
import type { State, System, Specialty, Status, Report, Power } from './types.ts';

const C = R.intel;
const LEVEL = FIELDS.indexOf(C.levelField);
export const INTEL_MODES = ['espionage', 'sabotage'] as const;
export const SPECIALTIES = Object.keys(C.specialties) as Specialty[];
// which typed building bonuses bear on each kind of target
const ECONOMIC: [string, string] = ['PercentEconomicSabotage', 'PercentEconomicSecurity'], POLITICAL: [string, string] = ['PercentPoliticalSabotage', 'PercentInternalAffairs'];
const BRANCH: Record<string, [attack: string, defence: string]> = {
  credits: ECONOMIC, trade: ECONOMIC, economyStructure: ECONOMIC, morale: POLITICAL, relations: POLITICAL,
  shipbuilding: ['PercentMilitarySabotage', ''], intelStructure: ['PercentMilitarySabotage', ''], defence: ['PercentMilitarySabotage', ''],
  shipDamage: ['PercentMilitarySabotage', ''], shipDestroy: ['PercentMilitarySabotage', ''], shipSteal: ['PercentMilitarySabotage', ''], starbase: ['PercentMilitarySabotage', '']
};
const ECONOMY_BONUS = ['Credits', 'PercentCredits', 'PercentTradeIncome', 'TradeRoutes', 'Food', 'Industry', 'PercentFood', 'PercentIndustry', 'PercentTotalCredits'];

/** The chance, in percent, that one attempt succeeds. Shown to the player before choosing. */
export function intelChance(S: State, attacker: number, defender: number): number {
  const diff = S.empires[attacker].level[LEVEL] - S.empires[defender].level[LEVEL];
  return Math.max(C.minPct, Math.min(C.maxPct, C.basePct + C.perLevelPct * diff));
}

// ---- empire status
function measure(S: State, e: number): Status {
  const E = S.empires[e], mine = S.systems.filter(s => s.owner === e);
  return {
    economic: E.income + E.trade,
    science: E.level.reduce((a, b) => a + b, 0),
    military: strength(S, e),
    minors: S.minors.filter((m, i) => m.member === e || status(S, e, NE + i) === AFFILIATION || status(S, e, NE + i) === MEMBERSHIP).length,
    systems: { total: mine.length, fuel: mine.filter(s => s.bonuses.includes(R.fuelResource)).length },
    morale: { average: mine.length ? Math.floor(mine.reduce((a, s) => a + s.morale, 0) / mine.length) : 0, unrest: mine.filter(s => moraleLabel(s.morale) === 'Rebellious' || moraleLabel(s.morale) === 'Defiant').length }
  };
}
/** The six bars a viewer has for a target: live for itself and its allies, else what espionage last learned, else null. */
export function empireStatus(S: State, viewer: number, target: number): { [K in keyof Status]: Status[K] | null } {
  if (viewer === target || sharesIntel(S, viewer, target)) return measure(S, target);
  const k = S.empires[viewer].seen[target];
  return { economic: k.economic ?? null, science: k.science ?? null, military: k.military ?? null, minors: k.minors ?? null, systems: k.systems ?? null, morale: k.morale ?? null };
}
const BARS: Record<string, (keyof Status)[]> = { economy: ['economic'], science: ['science'], military: ['military'], diplomacy: ['minors'], morale: ['morale'], system: ['systems'], map: [] };

// ---- reports
function report(S: State, e: number, r: Omit<Report, 'turn'>) {
  const list = S.empires[e].reports;
  list.push({ turn: S.turn, ...r });
  if (list.length > C.reportCap) list.splice(0, list.length - C.reportCap);
}
/** A report for an empire, and a tip for those who share its intelligence. */
function tell(S: State, e: number, r: Omit<Report, 'turn'>) {
  report(S, e, r);
  for (const o of S.empires) if (o.alive && o.id !== r.target && sharesIntel(S, e, o.id)) report(S, o.id, { ...r, source: e, k: `ally:${r.k}` });
}

type Pool = { points: number; bonus: Record<string, number> };
const pct = (n: number, p: number) => Math.floor(n * (100 + p) / 100);

/** A power's intelligence points and empire-wide intelligence bonuses. */
function pool(S: State, e: number, outs: Map<number, Out>): Pool {
  let points = 0;
  const bonus: Record<string, number> = {};
  for (const s of S.systems) {
    if (s.owner !== e) continue;
    const out = outs.get(s.id) ?? output(S, s);
    points += out.intel;
    for (const [k, v] of Object.entries(out.bonus)) bonus[k] = (bonus[k] ?? 0) + v;
  }
  return { points: pct(points, (bonus.PercentGeneralIntelligence ?? 0) + (bonus.PercentTotalIntelligence ?? 0)), bonus };
}
const share = (S: State, e: number, weight: number) => {
  const E = S.empires[e], total = E.ops.reduce((a, o) => a + o.weight, E.security);
  return (points: number) => total ? Math.floor(points * weight / total) : 0;
};
/** The security points an empire holds back this turn. */
const defence = (S: State, e: number, p: Pool) => pct(share(S, e, S.empires[e].security)(p.points), p.bonus.PercentInternalSecurity ?? 0);
export function attempts(attack: number, defend: number): number {
  return attack > 0 ? Math.min(C.maxAttempts, Math.floor(attack / Math.max(1, defend))) : 0;
}

/** What a successful espionage attempt brings home. */
function spy(S: State, a: number, d: number, topic: string, dept: Specialty, rand: Rand): void {
  const A = S.empires[a], D = S.empires[d], now = measure(S, d);
  let v: number | undefined;
  for (const bar of BARS[topic]) {
    for (const o of S.empires) if (o.alive && o.id !== d && (o.id === a || sharesIntel(S, a, o.id))) (o.seen[d] as Record<string, unknown>)[bar] = now[bar];
    if (typeof now[bar] === 'number') v = now[bar] as number;
  }
  if (topic === 'science') {
    // research is copied: the owner loses nothing
    const f = D.res.indexOf(Math.max(...D.res));
    A.res[f] += Math.min(D.res[f], C.stealResearch);
    // the direction of their work: the field with the largest share
    report(S, a, { source: a, dept, target: d, at: -1, k: 'spy:direction', v: D.sliders.indexOf(Math.max(...D.sliders)) });
  } else if (topic === 'military') {
    const sys = S.systems.filter(s => s.owner === d && s.batteries.length);
    if (sys.length) { const s = sys[rand(sys.length)]; report(S, a, { source: a, dept, target: d, at: s.id, k: 'spy:planetDefence', v: s.batteries.length }); }
    report(S, a, { source: a, dept, target: d, at: -1, k: 'spy:intelligence', v: D.security });
  } else if (topic === 'map') {
    for (const s of S.systems) if (A.known[s.id] === -2 && D.known[s.id] !== -2) { A.known[s.id] = D.known[s.id]; A.knownPop[s.id] = D.knownPop[s.id]; A.charted[cell(S, s.x, s.y)] = 1; }
    for (let c = 0; c < D.charted.length; c++) if (D.charted[c] && !A.charted[c] && S.cells[c] < 0) A.charted[c] = 1;
  }
  tell(S, a, { source: a, dept, target: d, at: -1, k: `spy:${topic}`, ...(v === undefined ? {} : { v }) });
}

/** Does the harm, or takes the prize, of one successful sabotage. Null when there was nothing to hit. */
function strike(S: State, a: number, d: number, kind: string, factor: number, rand: Rand): { at: number; damaging: boolean } | null {
  const A = S.empires[a], D = S.empires[d], systems = S.systems.filter(s => s.owner === d && s.pop > 0);
  const scaled = (n: number) => Math.floor(n * factor / 100);
  const pick = <T>(list: T[]): T | null => list.length ? list[rand(list.length)] : null;
  const done = (at: System | null = null, damaging = false) => ({ at: at ? at.id : -1, damaging });
  /** Wrecks a facility of one of the categories, or a building that has one of the bonuses. */
  const wreck = (cats: number[], wants: (bonus: string) => boolean): { at: number; damaging: boolean } | null => {
    const fits = (i: number) => (ITEMS[i].bonus ?? []).some(b => wants(b[0]));
    const s = pick(systems.filter(s => cats.some(c => s.fac[c] > 0) || s.built.some(fits)));
    if (!s) return null;
    for (let k = Math.max(1, scaled(C.facilitiesLost)); k > 0; k--) {
      const types = cats.filter(c => s.fac[c] > 0), built = s.built.filter(fits);
      const n = rand(Math.max(1, types.length + built.length));
      if (n < types.length) s.fac[types[n]]--;
      else if (n - types.length < built.length) { const i = built[n - types.length]; s.built = s.built.filter(b => b !== i); s.off = s.off.filter(b => b !== i); }
    }
    for (let c = 0; c < NC; c++) s.work[c] = Math.min(s.work[c], s.fac[c]);
    return done(s);
  };
  switch (kind) {
    case 'research': {
      const f = D.res.indexOf(Math.max(...D.res)), n = Math.min(D.res[f], scaled(C.stealResearch));
      if (n <= 0) return null;
      // destroyed, or stolen
      D.res[f] -= n;
      if (rand(2)) A.res[f] += n;
      return done();
    }
    case 'credits': {
      const n = Math.min(D.credits, scaled(Math.min(C.stealCreditsMax, Math.floor(D.credits * C.stealCreditsPct / 100))));
      if (n <= 0) return null;
      D.credits -= n; A.credits += n;
      return done(null, n >= C.frameCredits);
    }
    case 'trade': {
      // this turn's trade never arrives
      const n = Math.min(D.credits, scaled(D.trade));
      if (n <= 0) return null;
      D.credits -= n;
      return done(null, n >= C.frameCredits);
    }
    case 'economyStructure': return wreck([FOOD, INDUSTRY], b => ECONOMY_BONUS.includes(b));
    case 'scienceStructure': return wreck([RESEARCH], b => b.includes('Research'));
    case 'intelStructure': return wreck([INTEL], b => /Intelligence|Security|Sabotage|Affairs/.test(b));
    case 'defence': {
      const shield = (s: System) => s.built.find(i => !s.off.includes(i) && (ITEMS[i].bonus ?? []).some(b => b[0] === 'PlanetaryShielding' || b[0] === 'ShieldPerEnergyTech'));
      const s = pick(systems.filter(s => s.batteries.length || shield(s) !== undefined));
      if (!s) return null;
      // a damaged shield goes offline until its owner switches it back on
      if (shield(s) !== undefined) s.off.push(shield(s)!);
      else s.batteries.splice(rand(s.batteries.length), 1);
      return done(s);
    }
    case 'shipbuilding': {
      const s = pick(systems.filter(s => hasYard(s) && s.queue[0]?.k === 'item' && s.prog > 0 && ITEMS[(s.queue[0] as { i: number }).i].kind === 'ship'));
      if (!s) return null;
      const lost = Math.min(s.prog, scaled(Math.floor(itemCost(S, s, s.queue[0]) / 2)));
      s.prog -= lost;
      return done(s, lost >= C.frameCredits);
    }
    case 'shipDamage': case 'shipDestroy': case 'shipSteal': {
      const f = pick(S.fleets.filter(f => f.owner === d && f.ships.length));
      if (!f) return null;
      const ship = pick(f.ships)!, at = S.cells[cell(S, f.x, f.y)], sys = at < 0 ? null : S.systems[at];
      if (kind === 'shipDamage') {
        ship.hull = Math.max(1, ship.hull - Math.max(1, scaled(Math.floor(ITEMS[ship.d].hull! * C.shipDamagePct / 100))));
        return done(sys);
      }
      if (kind === 'shipSteal') {
        const base = S.systems.find(s => s.owner === a), slot = base ? fleetSlot(S, a, base.x, base.y) : null;
        if (!base || !slot) return null;
        if (slot === 'new') S.fleets.push({ id: S.nextId++, owner: a, x: base.x, y: base.y, ships: [ship], order: null, cloak: false });
        else { slot.ships.push(ship); slot.cloak = false; }
      }
      f.ships = f.ships.filter(x => x !== ship);
      if (!f.ships.length) S.fleets = S.fleets.filter(x => x !== f);
      return done(sys, true);
    }
    case 'starbase': {
      const o = pick(S.outposts.filter(o => o.owner === d));
      if (!o) return null;
      o.hull -= Math.max(1, scaled(Math.floor(ITEMS[o.d].hull! * C.stationDamagePct / 100)));
      const at = S.cells[cell(S, o.x, o.y)], gone = o.hull <= 0;
      if (gone) { S.outposts = S.outposts.filter(x => x !== o); S.supplyVer++; }
      return done(at < 0 ? null : S.systems[at], gone);
    }
    case 'population': {
      const s = pick(systems.filter(s => s.pop > 10));
      if (!s) return null;
      s.pop = Math.max(10, s.pop - Math.max(1, scaled(Math.floor(s.pop * C.populationPct / 100))));
      trimWorkers(s);
      return done(s, true);
    }
    case 'relations': {
      // someone the victim knows comes to think less of it
      const others: Power[] = [];
      for (let p = 0; p < NE + S.minors.length; p++) if (p !== a && p !== d && status(S, d, p)) others.push(p);
      const p = pick(others);
      if (p === null) return null;
      remember(S, p, d, 'Slandered');
      return done();
    }
    case 'morale': {
      const s = pick(systems);
      if (!s) return null;
      shift(s, 'sabotage', -scaled(C.moraleHit));
      return done(s);
    }
  }
  return null;
}

/** Agents whose training has finished take up their new specialty. */
function retrain(S: State) {
  for (const E of S.empires) for (const g of E.agents) if (g.next && S.turn >= g.ready!) { g.kind = g.next; delete g.next; delete g.ready; }
}

/** Blames the latest especially damaging sabotage on another empire. It is believed or it is not. */
export function frame(S: State, a: number, blame: number) {
  const { victim } = S.empires[a].frame!;
  S.empires[a].frame = null;
  if (rng(mix(S.seed, S.turn, 0xf2a3, a, victim))(100) >= C.framePct) return;
  // if the victim had traced the attacker, the blame moves
  const at = S.memories.findLastIndex(m => m.a === victim && m.b === a && m.k === 'SabotagedUs');
  if (at >= 0) S.memories.splice(at, 1);
  remember(S, victim, blame, 'SabotagedUs');
  report(S, victim, { source: -1, dept: 'General', target: blame, at: -1, k: 'blame' });
}

export function intelligencePhase(S: State, outs: Map<number, Out>) {
  retrain(S);
  const pools = S.empires.map(E => E.alive ? pool(S, E.id, outs) : { points: 0, bonus: {} as Record<string, number> });
  for (const A of S.empires) {
    if (!A.alive) continue;
    if (A.frame && S.turn > A.frame.turn + 1) A.frame = null;
    for (const op of A.ops) {
      const D = S.empires[op.to];
      if (!D?.alive || D.id === A.id) continue;
      const mine = pools[A.id], dept = A.agents[D.id].kind;
      const style = op.mode === 'espionage' ? mine.bonus.PercentExternalAffairs ?? 0 : mine.bonus.PercentSabotage ?? 0;
      const attack = pct(share(S, A.id, op.weight)(mine.points), style);
      const rand = rng(mix(S.seed, S.turn, 0x17e1, A.id, D.id, op.mode === 'espionage' ? 0 : 1));
      const chance = intelChance(S, A.id, D.id);
      const kinds: string[] = C.specialties[dept][op.mode];
      for (let n = attempts(attack, defence(S, D.id, pools[D.id])); n > 0; n--) {
        const kind = kinds[rand(kinds.length)];
        if (rand(100) >= chance) {
          if (rand(100) < C.tracePct) {
            remember(S, D.id, A.id, op.mode === 'espionage' ? 'SpiedOnUs' : 'SabotagedUs');
            report(S, D.id, { source: A.id, dept, target: D.id, at: -1, k: `traced:${op.mode}` });
          }
          continue;
        }
        if (op.mode === 'espionage') { spy(S, A.id, D.id, kind, dept, rand); continue; }
        const [up, down] = BRANCH[kind] ?? ['', ''];
        const hit = strike(S, A.id, D.id, kind, Math.floor((100 + (mine.bonus[up] ?? 0)) * 100 / (100 + (pools[D.id].bonus[down] ?? 0))), rand);
        if (!hit) continue;
        S.log.push({ e: D.id, k: `intel:${kind}`, at: hit.at });
        tell(S, A.id, { source: A.id, dept, target: D.id, at: hit.at, k: `sabotage:${kind}` });
        report(S, D.id, { source: -1, dept, target: D.id, at: hit.at, k: `attacked:${kind}` });
        if (hit.damaging) A.frame = { victim: D.id, turn: S.turn };
      }
    }
  }
  S.fleets = S.fleets.filter(f => f.ships.length);
}

