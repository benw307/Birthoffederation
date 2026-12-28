// Intelligence (rules section 10). Each turn a power's intelligence points are split between security and
// operations against rivals; an attack gets one attempt for each time it outweighs the defender's security.
import { FIELDS, ITEMS, R, NC } from './data.ts';
import { rng, mix } from './rng.ts';
import type { Rand } from './rng.ts';
import { cell, output } from './state.ts';
import type { Out } from './state.ts';
import { shift } from './morale.ts';
import { remember } from './diplomacy.ts';
import type { State, System, IntelOp } from './types.ts';

const C = R.intel;
const LEVEL = FIELDS.indexOf(C.levelField);
export const INTEL_MODES = ['espionage', 'sabotage'] as const;
type Kind = 'research' | 'credits' | 'map' | 'facility' | 'shields' | 'morale' | 'unrest';
const TARGETS: Record<IntelOp['mode'], Kind[]> = { espionage: ['research', 'credits', 'map'], sabotage: ['facility', 'shields', 'morale', 'unrest'] };
// which typed building bonuses bear on each kind of target
const BRANCH: Partial<Record<Kind, [attack: string, defence: string]>> = {
  credits: ['PercentEconomicSabotage', 'PercentEconomicSecurity'], facility: ['PercentEconomicSabotage', 'PercentEconomicSecurity'],
  shields: ['PercentMilitarySabotage', ''], morale: ['PercentPoliticalSabotage', 'PercentInternalAffairs'], unrest: ['PercentPoliticalSabotage', 'PercentInternalAffairs']
};

/** The chance, in percent, that one attempt succeeds. Shown to the player before choosing. */
export function intelChance(S: State, attacker: number, defender: number): number {
  const diff = S.empires[attacker].level[LEVEL] - S.empires[defender].level[LEVEL];
  return Math.max(C.minPct, Math.min(C.maxPct, C.basePct + C.perLevelPct * diff));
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

/** Does the harm, or takes the prize, of one successful attempt. False when there was nothing to take. */
function strike(S: State, a: number, d: number, kind: Kind, factor: number, rand: Rand): boolean {
  const A = S.empires[a], D = S.empires[d], systems = S.systems.filter(s => s.owner === d && s.pop > 0);
  const scaled = (n: number) => Math.floor(n * factor / 100);
  const hit = (list: System[]) => list.length ? list[rand(list.length)] : null;
  let at: System | null = null;
  if (kind === 'research') {
    const f = D.res.indexOf(Math.max(...D.res)), n = Math.min(D.res[f], scaled(C.stealResearch));
    if (n <= 0) return false;
    D.res[f] -= n; A.res[f] += n;
  } else if (kind === 'credits') {
    const n = Math.min(D.credits, scaled(Math.min(C.stealCreditsMax, Math.floor(D.credits * C.stealCreditsPct / 100))));
    if (n <= 0) return false;
    D.credits -= n; A.credits += n;
  } else if (kind === 'map') {
    let news = 0;
    for (const s of S.systems) if (A.known[s.id] === -2 && D.known[s.id] !== -2) { A.known[s.id] = D.known[s.id]; A.knownPop[s.id] = D.knownPop[s.id]; A.charted[cell(S, s.x, s.y)] = 1; news++; }
    for (let c = 0; c < D.charted.length; c++) if (D.charted[c] && !A.charted[c] && S.cells[c] < 0) { A.charted[c] = 1; news++; }
    if (!news) return false;
  } else if (kind === 'facility') {
    at = hit(systems.filter(s => s.fac.some(n => n > 0)));
    if (!at) return false;
    for (let k = Math.max(1, scaled(C.facilitiesLost)); k > 0; k--) {
      const types = Array.from({ length: NC }, (_, c) => c).filter(c => at!.fac[c] > 0);
      if (types.length) at.fac[types[rand(types.length)]]--;
    }
  } else if (kind === 'shields') {
    // a damaged shield goes offline until its owner switches it back on
    const shield = (s: System) => s.built.find(i => !s.off.includes(i) && (ITEMS[i].bonus ?? []).some(b => b[0] === 'PlanetaryShielding' || b[0] === 'ShieldPerEnergyTech'));
    at = hit(systems.filter(s => shield(s) !== undefined));
    if (!at) return false;
    at.off.push(shield(at)!);
  } else {
    // unrest goes to where the mood is already worst
    at = kind === 'unrest' ? systems.reduce<System | null>((b, s) => !b || s.morale < b.morale ? s : b, null) : hit(systems);
    if (!at) return false;
    shift(at, kind === 'unrest' ? 'unrest' : 'sabotage', -scaled(kind === 'unrest' ? C.unrestHit : C.moraleHit));
  }
  S.log.push({ e: d, k: `intel:${kind}`, at: at ? at.id : -1 });
  return true;
}

export function intelligencePhase(S: State, outs: Map<number, Out>) {
  const pools = S.empires.map(E => E.alive ? pool(S, E.id, outs) : { points: 0, bonus: {} });
  for (const A of S.empires) {
    if (!A.alive) continue;
    for (const op of A.ops) {
      const D = S.empires[op.to];
      if (!D?.alive || D.id === A.id) continue;
      const mine = pools[A.id];
      const style = op.mode === 'espionage' ? mine.bonus.PercentExternalAffairs ?? 0 : mine.bonus.PercentSabotage ?? 0;
      const attack = pct(share(S, A.id, op.weight)(mine.points), style);
      const rand = rng(mix(S.seed, S.turn, 0x17e1, A.id, D.id));
      const chance = intelChance(S, A.id, D.id);
      for (let n = attempts(attack, defence(S, D.id, pools[D.id])); n > 0; n--) {
        const kinds = TARGETS[op.mode], kind = kinds[rand(kinds.length)];
        if (rand(100) < chance) {
          const [up, down] = BRANCH[kind] ?? ['', ''];
          strike(S, A.id, D.id, kind, Math.floor((100 + (mine.bonus[up] ?? 0)) * 100 / (100 + (pools[D.id].bonus[down] ?? 0))), rand);
        } else if (rand(100) < C.tracePct) remember(S, D.id, A.id, op.mode === 'espionage' ? 'SpiedOnUs' : 'SabotagedUs');
      }
    }
  }
}
