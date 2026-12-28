import { NE, R, TAB } from './data.ts';
import { isEmpire, rel, relMake, setOwner, status, trait, fleetPower, WAR, NEUTRAL, NONAGGRESSION, FRIENDSHIP, DEFENSE, ALLIANCE, AFFILIATION, MEMBERSHIP } from './state.ts';
import { event } from './morale.ts';
import type { State, Power, Proposal } from './types.ts';

const D = R.diplomacy;
export const MINOR_KINDS = ['friendship', 'affiliation', 'membership', 'ceaseFire', 'trade'];
export const EMPIRE_KINDS = ['nonAggression', 'openBorders', 'trade', 'researchPact', 'defensiveAlliance', 'fullAlliance', 'ceaseFire', 'warPact'];

/** `holder` remembers something `about` did. */
export function remember(S: State, holder: Power, about: Power, k: string) {
  if (holder < 0 || about < 0 || holder === about) return;
  const row = TAB.memory[k];
  if (!row) return;
  const [w, max] = row;
  if (S.memories.filter(m => m.a === holder && m.b === about && m.k === k).length >= max) return;
  S.memories.push({ a: holder, b: about, k, w });
}
export function regard(S: State, holder: Power, about: Power): number {
  let v = D.startRegard;
  for (const m of S.memories) if (m.a === holder && m.b === about) v += m.w;
  if (!isEmpire(holder)) v += S.rel[`${about}:${holder}`]?.gift ?? 0;
  return Math.max(0, Math.min(1000, v));
}
export const strength = (S: State, p: Power) => S.fleets.reduce((a, f) => a + (f.owner === p ? fleetPower(S, f) : 0), 0) + S.systems.reduce((a, s) => a + (s.owner === p ? Math.floor(s.pop / 10) : 0), 0);

export function contact(S: State, a: Power, b: Power) {
  if (a !== b && a >= 0 && b >= 0 && !rel(S, a, b)) relMake(S, a, b);
}

function openWar(S: State, from: Power, to: Power): boolean {
  const r = relMake(S, from, to);
  if (r.s === WAR) return false;
  // partners' shipyards count toward supply, so a change of treaty changes it
  S.supplyVer++;
  r.s = WAR; r.trade = false; r.research = false; r.until = 0; r.tradeUntil = 0; r.researchUntil = 0; r.gift = 0;
  remember(S, to, from, 'DeclaredWarOnUs');
  event(S, to, 'warDeclared');
  S.log.push({ e: from, k: 'war', at: -1 });
  return true;
}

export function declareWar(S: State, from: Power, to: Power) {
  const before = status(S, from, to);
  // who was bound to whom before the first shot
  const bound = S.empires.filter(e => e.alive && e.id !== from && e.id !== to).map(e => ({ id: e.id, victim: status(S, e.id, to), aggressor: status(S, e.id, from) }));
  if (!openWar(S, from, to)) return;
  event(S, from, 'declareWar');
  if (before >= NONAGGRESSION && before <= ALLIANCE) event(S, from, 'breakTreaty');
  // Defensive and full allies of the victim come to its aid; full allies of the aggressor follow it.
  // An ally bound to both sides by an alliance stays out. Joining costs no morale: it keeps a promise.
  for (const x of bound) {
    const forVictim = x.victim === DEFENSE || x.victim === ALLIANCE, forAggressor = x.aggressor === ALLIANCE;
    if (forVictim && x.aggressor < DEFENSE && x.aggressor !== WAR) openWar(S, x.id, from);
    else if (forAggressor && x.victim < DEFENSE && x.victim !== WAR) openWar(S, x.id, to);
  }
}

/** Treaties that have run their course lapse. A duration of 0 lasts for good. */
export function expireTreaties(S: State) {
  for (const [key, r] of Object.entries(S.rel)) {
    const lapse = (kind: string) => { const [a] = key.split(':').map(Number); S.log.push({ e: a, k: `expired:${kind}`, at: -1 }); };
    if (r.s >= NONAGGRESSION && r.s <= ALLIANCE && r.until && S.turn >= r.until) { r.s = NEUTRAL; r.until = 0; S.supplyVer++; lapse('treaty'); }
    if (r.trade && r.tradeUntil && S.turn >= r.tradeUntil) { r.trade = false; r.tradeUntil = 0; lapse('trade'); }
    if (r.research && r.researchUntil && S.turn >= r.researchUntil) { r.research = false; r.researchUntil = 0; lapse('researchPact'); }
  }
}

/** Whether `p.to` accepts, and why. Never uses information the recipient does not have. */
export function judge(S: State, p: Proposal): { ok: boolean; reason: string } {
  const { from, to, kind } = p, s = status(S, from, to);
  let need: number = D.thresholds[kind];
  const have = regard(S, to, from);
  if (kind === 'ceaseFire') {
    if (s !== WAR) return { ok: false, reason: 'not at war' };
    if (isEmpire(to) && strength(S, to) > strength(S, from) * 2) return { ok: false, reason: 'we are winning' };
    return have >= need ? { ok: true, reason: 'peace suits us' } : { ok: false, reason: 'the injury is too fresh' };
  }
  if (s === WAR) return { ok: false, reason: 'we are at war' };
  if (kind === 'membership') {
    if (s !== AFFILIATION) return { ok: false, reason: 'we are not yet affiliated' };
  }
  if (kind === 'warPact') {
    if (p.third === undefined || status(S, to, p.third) === ALLIANCE) return { ok: false, reason: 'they are our ally' };
    if (regard(S, to, p.third) > D.startRegard) return { ok: false, reason: 'we have no quarrel with them' };
  }
  if (isEmpire(to) && (kind === 'fullAlliance' || kind === 'defensiveAlliance') && S.empires.some(e => e.alive && e.id !== from && e.id !== to && status(S, from, e.id) === ALLIANCE && status(S, to, e.id) === WAR))
    return { ok: false, reason: 'you are allied with our enemy' };
  if (have < need) return { ok: false, reason: `regard ${have} is below ${need}` };
  return { ok: true, reason: 'agreed' };
}

export function accept(S: State, p: Proposal) {
  const { from, to, kind } = p, r = relMake(S, from, to);
  S.supplyVer++;
  const turns = p.turns ?? D.durations[kind], until = turns ? S.turn + turns : 0;
  // a treaty renewed or raised runs from today; a lesser one leaves the greater alone
  const raise = (v: number) => { if (r.s <= v) { r.s = v; r.until = until; } };
  if (kind === 'ceaseFire') { r.s = NEUTRAL; r.until = until; }
  else if (kind === 'nonAggression') raise(NONAGGRESSION);
  else if (kind === 'openBorders' || kind === 'friendship') raise(FRIENDSHIP);
  else if (kind === 'trade') { r.trade = true; r.tradeUntil = until; }
  else if (kind === 'researchPact') { r.research = true; r.researchUntil = until; }
  else if (kind === 'defensiveAlliance') raise(DEFENSE);
  else if (kind === 'fullAlliance') raise(ALLIANCE);
  else if (kind === 'affiliation') raise(AFFILIATION);
  else if (kind === 'warPact' && p.third !== undefined) declareWar(S, to, p.third);
  else if (kind === 'membership') {
    r.s = MEMBERSHIP; r.until = 0;
    const m = S.minors[to - NE];
    m.member = from;
    const sys = S.systems[m.sys];
    if (sys.owner === to) { setOwner(S, sys, from); sys.focus = 'industry'; }
    for (const f of S.fleets) if (f.owner === to) f.owner = from;
  }
  if (kind !== 'ceaseFire') { remember(S, to, from, 'AcceptedTreaty'); remember(S, from, to, 'AcceptedTreaty'); }
  const ev = kind === 'membership' ? 'membership' : kind === 'fullAlliance' ? 'alliance' : 'treaty';
  event(S, from, ev, trait(S, from, 'treatyMorale'));
  event(S, to, ev, trait(S, to, 'treatyMorale'));
}

export function diplomacyPhase(S: State) {
  // AI and minor races answer at once; humans have until the proposal is two turns old
  const waiting: Proposal[] = [];
  for (const p of S.proposals) {
    if (S.humans.includes(p.to)) { if (S.turn - p.turn < 2) waiting.push(p); continue; }
    if (judge(S, p).ok) accept(S, p); else remember(S, p.from, p.to, 'RejectedTreaty');
  }
  S.proposals = waiting;
  expireTreaties(S);
  // memories fade toward nothing
  if (S.turn % 5 === 0) for (const m of S.memories) { const step = Math.max(1, Math.floor(Math.abs(m.w) * D.memoryDecayPct * 5 / 100)); m.w -= Math.sign(m.w) * Math.min(step, Math.abs(m.w)); }
  S.memories = S.memories.filter(m => m.w !== 0);
  for (const E of S.empires) if (E.alive) {
    const atWar = Object.entries(S.rel).some(([k, r]) => r.s === WAR && k.split(':').map(Number).includes(E.id));
    E.peace = atWar ? 0 : E.peace + 1;
  }
}
