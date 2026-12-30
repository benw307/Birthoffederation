// Diplomacy (rules section 9): sympathy, treaties and their terms, war, trust, and how a computer power answers.
import { NE, R, TAB } from './data.ts';
import { rng, mix } from './rng.ts';
import { isEmpire, rel, relMake, setOwner, status, trait, civIndex, empireBonus, fleetPower, WAR, NEUTRAL, NONAGGRESSION, FRIENDSHIP, AFFILIATION, ALLIANCE, MEMBERSHIP, SUBJUGATED } from './state.ts';
import { event } from './morale.ts';
import type { State, Power, Proposal, Rel, DipEntry, Terms } from './types.ts';

const D = R.diplomacy;
export const MINOR_KINDS = ['friendship', 'affiliation', 'membership', 'ceaseFire', 'request'];
export const EMPIRE_KINDS = ['nonAggression', 'friendship', 'affiliation', 'alliance', 'ceaseFire', 'warPact', 'request'];
/** The status each treaty gives. */
export const LEVEL: Record<string, number> = { nonAggression: NONAGGRESSION, friendship: FRIENDSHIP, affiliation: AFFILIATION, alliance: ALLIANCE, membership: MEMBERSHIP };

const clamp = (v: number) => Math.max(0, Math.min(1000, v));
const RECORD_CAP = 300;

/** Adds to the record when a human player is one of the two sides. Computer games stay as they were without it. */
export function record(S: State, e: Omit<DipEntry, 'turn'>) {
  if (!S.humans.includes(e.from) && !S.humans.includes(e.to)) return;
  const list = S.dlog ??= [];
  list.push({ turn: S.turn, ...e });
  if (list.length > RECORD_CAP) list.splice(0, list.length - RECORD_CAP);
}
const termsOf = ({ third, turns, credits, perTurn, system, join }: Proposal): Terms =>
  Object.fromEntries(Object.entries({ third, turns, credits, perTurn, system, join }).filter(([, v]) => v !== undefined));
/** Records what became of a proposal, or that it was made. */
export function recordProposal(S: State, p: Proposal, k: 'proposed' | 'accepted' | 'refused' | 'lapsed', why: { reason?: string; have?: number; need?: number } = {}) {
  record(S, { k, from: p.from, to: p.to, kind: p.kind, terms: termsOf(p), ...why });
}

/** `holder` remembers something `about` did. */
export function remember(S: State, holder: Power, about: Power, k: string, pct = 0) {
  if (holder < 0 || about < 0 || holder === about) return;
  const row = TAB.memory[k] ?? D.extraMemory[k];
  if (!row) return;
  const [w, max] = row;
  if (S.memories.filter(m => m.a === holder && m.b === about && m.k === k).length >= max) return;
  const moved = Math.floor(w * (100 + pct) / 100);
  S.memories.push({ a: holder, b: about, k, w: moved });
  // `from` is who acted, `to` who remembers it
  record(S, { k: 'memory', from: about, to: holder, cause: k, w: moved });
}
/** A power that receives trade grows warmer to the exporter. One memory per pair, so it never grows the list. */
export function warm(S: State, holder: Power, about: Power) {
  const T = D.tradeSympathy;
  let m = S.memories.find(x => x.a === holder && x.b === about && x.k === 'Trade');
  if (!m) S.memories.push(m = { a: holder, b: about, k: 'Trade', w: 0 });
  m.w = Math.min(T.max, m.w + T.perTurn);
  m.on = S.turn;
}
/** Sympathy of `holder` towards `about`, 0 to 1,000. */
export function regard(S: State, holder: Power, about: Power): number {
  let v = D.startRegard;
  for (const m of S.memories) if (m.a === holder && m.b === about) v += m.w;
  if (!isEmpire(holder)) v += (S.rel[`${about}:${holder}`]?.gift ?? 0) + trait(S, about, 'minorRegard');
  return clamp(v);
}
export const sympathy = regard;
export function sympathyWord(v: number): string {
  let word: string = D.sympathy[0][1];
  for (const [low, name] of D.sympathy) if (v >= low) word = name;
  return word;
}
export const strength = (S: State, p: Power) => S.fleets.reduce((a, f) => a + (f.owner === p ? fleetPower(S, f) : 0), 0) + S.systems.reduce((a, s) => a + (s.owner === p ? Math.floor(s.pop / 10) : 0), 0);

export function contact(S: State, a: Power, b: Power) {
  if (a !== b && a >= 0 && b >= 0 && !rel(S, a, b)) relMake(S, a, b);
}

function trustShift(S: State, p: Power, d: number, cause: string) {
  if (!isEmpire(p)) return;
  const before = S.empires[p].trust;
  S.empires[p].trust = clamp(before + d);
  if (S.empires[p].trust !== before) record(S, { k: 'trust', from: p, to: p, cause, w: S.empires[p].trust - before });
}

/** The empire a minor race is bound to by affiliation or membership, or -1. */
export function patron(S: State, minor: Power): number {
  const m = S.minors[minor - NE];
  if (!m) return -1;
  if (m.member >= 0) return m.member;
  for (let e = 0; e < NE; e++) if (S.empires[e].alive && status(S, e, minor) === AFFILIATION) return e;
  return -1;
}

function openWar(S: State, from: Power, to: Power): boolean {
  const r = relMake(S, from, to);
  if (r.s === WAR) return false;
  // borders and partners' shipyards follow the treaty, so a change of treaty changes them
  S.supplyVer++;
  r.s = WAR; r.until = 0; r.gift = 0;
  delete r.pay; delete r.pact;
  remember(S, to, from, 'DeclaredWarOnUs');
  event(S, to, 'warDeclared');
  S.log.push({ e: from, k: 'war', at: -1 });
  record(S, { k: 'war', from, to });
  return true;
}

export function declareWar(S: State, from: Power, to: Power) {
  const before = status(S, from, to), truce = before === NEUTRAL && rel(S, from, to)!.until > S.turn;
  // who was bound to whom before the first shot
  const bound = S.empires.filter(e => e.alive && e.id !== from && e.id !== to).map(e => ({ id: e.id, victim: status(S, e.id, to), aggressor: status(S, e.id, from) }));
  if (!openWar(S, from, to)) return;
  event(S, from, 'declareWar');
  if (truce || (before >= NONAGGRESSION && before <= ALLIANCE)) {
    event(S, from, 'breakTreaty');
    trustShift(S, from, -D.trustBroken, 'broken');
    remember(S, to, from, 'BrokeTreaty');
  }
  // Allies of the victim come to its aid; allies of the aggressor follow it.
  // An ally bound to both sides stays out. Joining costs no morale: it keeps a promise.
  for (const x of bound) {
    if (x.victim === ALLIANCE && x.aggressor !== ALLIANCE && x.aggressor !== WAR) openWar(S, x.id, from);
    else if (x.aggressor === ALLIANCE && x.victim !== ALLIANCE && x.victim !== WAR) openWar(S, x.id, to);
  }
}

/** Ends the payments of a relation that no longer have their treaty. Run to their term, they were kept. */
function lapsePayments(S: State, r: Rel) {
  if (!r.pay) return;
  r.pay = r.pay.filter(x => {
    if (x.until && S.turn >= x.until) { trustShift(S, x.from, D.trustKept, 'paid'); return false; }
    return r.s !== WAR && r.s >= x.min && (!x.pact || !!r.pact);
  });
  if (!r.pay.length) delete r.pay;
}

/** Treaties that have run their course lapse, which keeps the promise. A duration of 0 lasts for good. */
export function expireTreaties(S: State) {
  for (const [key, r] of Object.entries(S.rel)) {
    const [a, b] = key.split(':').map(Number);
    if (r.s >= NONAGGRESSION && r.s <= ALLIANCE && r.until && S.turn >= r.until) {
      r.s = NEUTRAL; r.until = 0; S.supplyVer++;
      trustShift(S, a, D.trustKept, 'kept'); trustShift(S, b, D.trustKept, 'kept');
      record(S, { k: 'expired', from: a, to: b });
      S.log.push({ e: a, k: 'expired:treaty', at: -1 });
    }
    // a war pact ends with its term, or when either side is no longer at war with the enemy named
    const p = r.pact;
    if (p && (r.s === WAR || (p.until && S.turn >= p.until) || (status(S, a, p.third) !== WAR && status(S, b, p.third) !== WAR))) delete r.pact;
    lapsePayments(S, r);
  }
}

/** Per-turn payments. One that cannot be met is a broken promise and ends. */
function payments(S: State) {
  for (const [key, r] of Object.entries(S.rel)) {
    if (!r.pay) continue;
    const [a, b] = key.split(':').map(Number);
    r.pay = r.pay.filter(x => {
      const to = x.from === a ? b : a, payer = S.empires[x.from];
      if (!payer.alive || (isEmpire(to) && !S.empires[to].alive)) return false;
      const n = Math.min(payer.credits, x.amount);
      payer.credits -= n;
      if (isEmpire(to)) S.empires[to].credits += n; else sweetenMinor(S, r, x.from, n);
      if (n < x.amount) { trustShift(S, x.from, -Math.floor(D.trustBroken / 2), 'unpaid'); return false; }
      return true;
    });
    if (!r.pay.length) delete r.pay;
  }
}
/** How much more an empire's gifts and treaty payments are worth in sympathy. */
const generosity = (S: State, from: Power) => trait(S, from, 'giftSympathyPct');
const sweetenMinor = (S: State, r: Rel, from: Power, credits: number) => { r.gift = Math.min(D.maxGiftRegard, r.gift + Math.floor(credits * D.giftRegard * (100 + generosity(S, from)) / (D.giftCredits * 100))); };

// ---- terms
/** A system one empire may hand to another: not its capital, its last one or a member race's home. */
export function transferable(S: State, p: Power, id: number): boolean {
  const s = S.systems[id];
  return !!s && s.owner === p && s.pop > 0 && s.home !== civIndex(S, p) && s.civ < 0 && S.systems.some(o => o.owner === p && o.id !== id);
}
function handOver(S: State, id: number, to: Power) {
  const s = S.systems[id];
  setOwner(S, s, to);
  s.focus = 'industry';
}
/** The empire that pays the credits or gives the system of a proposal. */
const payerOf = (p: Proposal) => p.kind === 'request' && isEmpire(p.to) ? p.to : p.from;
/** What the terms of a proposal are worth in credits. */
export function termsValue(S: State, p: Proposal): number {
  const turns = p.turns || D.perTurnValueTurns;
  return (p.credits ?? 0) * (p.perTurn ? Math.min(turns, D.perTurnValueTurns) : 1) + (p.system !== undefined ? D.systemValue + S.systems[p.system].pop : 0);
}
const durationOf = (p: Proposal) => p.kind === 'alliance' ? 0 : p.turns ?? D.durations[p.kind] ?? 0;
/** The price of the Request that makes a minor race drop another empire. */
export const bribePrice = (S: State, from: Power, third: Power) =>
  Math.floor(D.bribeCost * (100 + empireBonus(S, third, 'PercentBribeResistanceEmpireWide')) * (trait(S, from, 'bribeCostPct') || 100) / 10000);

/** A race that asks to join is read as the empire's offer of Membership, which is what accepting it carries out. */
const asEmpire = (p: Proposal): Proposal => p.kind === 'membership' && !isEmpire(p.from) ? { ...p, from: p.to, to: p.from } : p;

/** A race that trusts its affiliate enough asks to join it, and if turned away waits before asking again. */
function askToJoin(S: State, waiting: Proposal[]) {
  for (const e of S.humans) S.minors.forEach((m, i) => {
    const race = NE + i;
    if (!S.empires[e]?.alive || (m.asked !== undefined && S.turn - m.asked < R.diplomacy.askAgainTurns) || waiting.some(q => q.kind === 'membership' && q.from === race)) return;
    const theirs: Proposal = { id: S.nextId, from: race, to: e, kind: 'membership', turn: S.turn };
    if (status(S, e, race) !== AFFILIATION || impossible(S, theirs) || !judge(S, asEmpire(theirs)).ok) return;
    S.nextId++; m.asked = S.turn;
    waiting.push(theirs);
    recordProposal(S, theirs, 'proposed');
  });
}

/** Why a proposal can no longer be carried out, or null. The same check guards offers, answers and acceptance. */
export function impossible(S: State, offer: Proposal): string | null {
  const p = asEmpire(offer);
  const { from, to, kind } = p, s = status(S, from, to);
  if (!s) return 'we have not met';
  if (!S.empires[from]?.alive || (isEmpire(to) && !S.empires[to].alive)) return 'there is no one to treat with';
  const minor = isEmpire(to) ? null : S.minors[to - NE];
  if (minor?.subjugated || s === SUBJUGATED) return 'there is no diplomacy with a subjugated race';
  if (minor && minor.member >= 0) return 'we are part of another realm';
  if (kind === 'ceaseFire') { if (s !== WAR) return 'we are not at war'; }
  else if (s === WAR) return 'we are at war';
  if (minor && (kind === 'friendship' || kind === 'affiliation' || kind === 'membership')) {
    const p0 = patron(S, to);
    if (p0 >= 0 && p0 !== from) return 'we are bound to another empire';
  }
  if (LEVEL[kind] && s > LEVEL[kind]) return 'we already have a closer treaty';
  if (kind === 'membership' && s !== AFFILIATION) return 'we are not yet affiliated';
  const third = p.third;
  if (kind === 'warPact') {
    if (third === undefined || third === from || third === to || !status(S, from, third) || (isEmpire(third) && !S.empires[third].alive)) return 'there is no such enemy';
    const t = status(S, to, third);
    if (t === ALLIANCE) return 'they are our ally';
    if (t === MEMBERSHIP || t === SUBJUGATED) return 'we will not fight our own';
  }
  if (kind === 'request' && minor) {
    if (third === undefined || third === from || !isEmpire(third)) return 'name the empire to drop';
    const t = status(S, third, to);
    if (t !== FRIENDSHIP && t !== AFFILIATION && t !== NONAGGRESSION) return 'we have no tie with them';
  }
  const payer = payerOf(p);
  if (p.credits && !p.perTurn && S.empires[payer].credits < p.credits) return 'the credits are not there';
  if (p.system !== undefined && !transferable(S, payer, p.system)) return 'that system cannot change hands';
  return null;
}

// ---- how a computer power thinks
/** Whether `q` is one of the two mortal enemies `p` has to eliminate, in a Vendetta game. */
export const isMortal = (S: State, p: Power, q: Power): boolean => S.setup.victory === 'Vendetta' && isEmpire(p) && isEmpire(q) && R.empires[p].mortalEnemies.includes(R.empires[q].key);
/** A power's share of the population an empire knows about, in percent: its own exactly, others as last seen. */
export function knownShare(S: State, viewer: number, p: Power): number {
  let total = 0, theirs = 0;
  for (const s of S.systems) {
    const own = s.owner === viewer, o = own ? viewer : S.empires[viewer].known[s.id], pop = own ? s.pop : o === -2 || o === viewer ? 0 : S.empires[viewer].knownPop[s.id];
    total += pop;
    if (o === p) theirs += pop;
  }
  return total ? Math.floor(theirs * 100 / total) : 0;
}
export type Aims = { posture: string; enemy: Power; wantsPeace: Power[]; courting: Power[] };
/** What a computer power is after, from its posture and its sympathies. Shown to the player. */
export function aims(S: State, p: Power): Aims {
  const posture = isEmpire(p) ? S.empires[p].memo.posture : 'buildUp';
  const met = S.empires.filter(o => o.alive && o.id !== p && status(S, p, o.id)).map(o => ({ id: o.id, s: status(S, p, o.id), r: regard(S, p, o.id) }));
  const rivals = met.filter(o => o.s < AFFILIATION && o.r < D.startRegard).sort((a, b) => a.r - b.r || a.id - b.id);
  // the victory condition picks the enemy first: a mortal enemy, or a rival close to winning
  const mortals = met.filter(o => isMortal(S, p, o.id)).sort((a, b) => a.r - b.r || a.id - b.id);
  const leader = isEmpire(p) && S.setup.victory === 'Domination' ? met.filter(o => o.s < ALLIANCE && knownShare(S, p, o.id) >= R.ai.threatPct) : [];
  const fixed = mortals[0] ?? leader[0];
  return {
    posture,
    enemy: fixed ? fixed.id : (posture === 'contest' || posture === 'closeOut') && rivals.length ? rivals[0].id : -1,
    wantsPeace: met.filter(o => o.s === WAR && posture !== 'closeOut').map(o => o.id),
    courting: posture === 'closeOut' ? [] : met.filter(o => o.s !== WAR && o.s < ALLIANCE && o.r >= D.startRegard && !isMortal(S, p, o.id)).map(o => o.id)
  };
}
/** A leader's temperament, drawn from the BotF2 ranges by seed: it never changes during a game. */
function temper(S: State, p: Power, kind: string): { attitude: number; floor: number } {
  const rand = rng(mix(S.seed, 0x1ead, p));
  const [most, least] = TAB.attitude;
  const attitude = least + rand(most - least + 1);
  const row = TAB.refuseAttitude[D.attitudeRows[kind]];
  return { attitude, floor: row ? D.attitudeFloor[row[rng(mix(S.seed, 0x1eae, p))(2)]] : 0 };
}
/** The sympathy `p.to` asks for before it agrees. */
export function threshold(S: State, p: Proposal): number {
  const { from, to, kind } = p;
  let need: number = D.thresholds[kind];
  const t = temper(S, to, kind);
  need -= t.attitude * D.attitudeStep;
  if (isEmpire(from)) need += Math.floor((D.startTrust - S.empires[from].trust) * D.trustPct / 100);
  if (isEmpire(to) && kind !== 'ceaseFire') {
    const a = aims(S, to);
    if (a.enemy === from) need += D.aimPenalty;
    if (a.posture === 'closeOut' && (kind === 'affiliation' || kind === 'alliance')) need += D.aimPenalty;
  }
  return Math.max(need, t.floor + 1);
}

/** Whether `p.to` accepts, and why. Never uses information the recipient does not have. */
export function judge(S: State, p: Proposal): { ok: boolean; reason: string; have?: number; need?: number } {
  const no = (reason: string) => ({ ok: false, reason }), yes = (reason: string) => ({ ok: true, reason });
  const { from, to, kind } = p, bad = impossible(S, p);
  if (bad) return no(bad);
  if (kind === 'request') {
    if (!isEmpire(to)) return (p.credits ?? 0) >= bribePrice(S, from, p.third!) && !p.perTurn ? yes('the price is right') : no('the offer is too small');
    const value = termsValue(S, p);
    if (!value) return no('nothing is asked');
    if (strength(S, from) * 100 < strength(S, to) * D.requestRatioPct) return no('you are in no position to make demands');
    const spare = S.empires[to].credits;
    return p.system === undefined && value <= Math.max(D.requestCredits, spare) ? yes('better to pay than to fight') : no('that is too much to ask');
  }
  const sweet = Math.floor(Math.min(D.maxSweetener, Math.floor(termsValue(S, p) * D.sweetenerPer500 / 500)) * (100 + generosity(S, from)) / 100);
  const have = regard(S, to, from) + sweet, need = threshold(S, p);
  if (kind === 'ceaseFire') {
    if (isEmpire(to) && strength(S, to) > strength(S, from) * 2) return no('we are winning');
    return have >= need ? yes('peace suits us') : no('the injury is too fresh');
  }
  if (kind === 'warPact' && regard(S, to, p.third!) > D.startRegard) return no('we have no quarrel with them');
  if (isEmpire(to) && kind === 'alliance' && S.empires.some(e => e.alive && e.id !== from && e.id !== to && status(S, from, e.id) === ALLIANCE && status(S, to, e.id) === WAR))
    return no('you are allied with our enemy');
  if (have < need) return { ok: false, reason: `regard ${have} is below ${need}`, have, need };
  return yes('agreed');
}

/** Carries out an agreed proposal. False when its terms can no longer be met. */
export function accept(S: State, offer: Proposal): boolean {
  const p = asEmpire(offer);
  if (impossible(S, p)) return false;
  const { from, to, kind } = p, r = relMake(S, from, to);
  S.supplyVer++;
  const turns = durationOf(p), until = turns ? S.turn + turns : 0;
  const payer = payerOf(p), payee = payer === from ? to : from;
  if (p.credits && !p.perTurn) {
    S.empires[payer].credits -= p.credits;
    if (isEmpire(payee)) S.empires[payee].credits += p.credits;
    else if (kind !== 'request') sweetenMinor(S, r, payer, p.credits);
  }
  if (p.system !== undefined) handOver(S, p.system, payee);
  // a treaty renewed or raised runs from today
  if (LEVEL[kind]) { r.s = LEVEL[kind]; r.until = until; }
  if (kind === 'ceaseFire') { r.s = NEUTRAL; r.until = until; }
  else if (kind === 'alliance') delete r.pact;
  else if (kind === 'warPact') {
    const third = p.third!;
    declareWar(S, to, third);
    if (p.join) declareWar(S, from, third);
    r.pact = { third, until };
  }
  if (p.credits && p.perTurn) {
    (r.pay ??= []).push({ from: payer, amount: p.credits, until, min: LEVEL[kind] ?? NEUTRAL, ...(kind === 'warPact' ? { pact: true as const } : {}) });
  }
  if (kind === 'request') {
    if (!isEmpire(to)) {
      // the race drops the other empire, and thinks less of it
      const old = relMake(S, p.third!, to);
      if (old.s !== WAR) { old.s = NEUTRAL; old.until = 0; delete old.pay; }
      old.gift = Math.max(0, old.gift - Math.floor(D.bribeSympathy * 100 / (100 + empireBonus(S, p.third!, 'PercentBribeResistanceEmpireWide'))));
      remember(S, p.third!, from, 'HiredTradeEmbargo');
    } else { remember(S, to, from, 'MadeDemand'); remember(S, from, to, 'AcceptedDemand'); }
    return true;
  }
  // affiliation and membership end a minor race's ties with every other empire
  if (!isEmpire(to) && (kind === 'affiliation' || kind === 'membership')) for (let e = 0; e < NE; e++) if (e !== from) {
    const x = rel(S, e, to);
    if (x && x.s !== WAR && x.s > NEUTRAL) { x.s = NEUTRAL; x.until = 0; x.gift = 0; delete x.pay; }
  }
  if (kind === 'membership') {
    r.until = 0;
    const m = S.minors[to - NE];
    m.member = from;
    const sys = S.systems[m.sys];
    if (sys.owner === to) { setOwner(S, sys, from); sys.focus = 'industry'; }
    for (const f of S.fleets) if (f.owner === to) f.owner = from;
  }
  if (p.credits || p.system !== undefined) remember(S, payee, payer, 'GaveGift', generosity(S, payer));
  if (kind === 'warPact') { remember(S, from, to, 'AcceptedWarPact'); remember(S, to, from, 'AcceptedWarPact'); }
  else if (kind !== 'ceaseFire') { remember(S, to, from, 'AcceptedTreaty'); remember(S, from, to, 'AcceptedTreaty'); }
  const ev = kind === 'membership' ? 'membership' : kind === 'alliance' ? 'alliance' : kind === 'ceaseFire' || kind === 'warPact' ? null : 'treaty';
  if (ev) { event(S, from, ev, trait(S, from, 'treatyMorale')); event(S, to, ev, trait(S, to, 'treatyMorale')); }
  return true;
}

/** Turns a proposal down. A refused demand may cost the refuser a war with a computer power. */
export function refuse(S: State, p: Proposal) {
  const { from, to, kind } = p;
  if (kind !== 'request') { remember(S, from, to, kind === 'warPact' ? 'RejectedWarPact' : 'RejectedTreaty'); return; }
  if (!isEmpire(to)) return;
  remember(S, from, to, 'RejectedDemand');
  remember(S, to, from, 'MadeDemand');
  if (S.humans.includes(from) || !S.empires[from].alive || status(S, from, to) === WAR || status(S, from, to) === ALLIANCE) return;
  if (strength(S, from) * 100 >= strength(S, to) * D.requestRatioPct && rng(mix(S.seed, S.turn, 0xde3a, from, to))(100) < D.requestWarPct) declareWar(S, from, to);
}

/** A gift of credits, a system or both, which raises sympathy. */
export function give(S: State, from: Power, to: Power, amount: number, system?: number) {
  S.empires[from].credits -= amount;
  if (system !== undefined) handOver(S, system, to);
  if (isEmpire(to)) S.empires[to].credits += amount;
  else sweetenMinor(S, relMake(S, from, to), from, amount);
  // an empire is as pleased as the gift is large (a system counts at its bargaining value); a minor race already
  // counts the credits through its goodwill
  const size = isEmpire(to) ? Math.min(D.maxGiftScale, (amount + (system !== undefined ? D.systemValue : 0)) / D.giftCredits) : 1;
  remember(S, to, from, 'GaveGift', Math.round((100 + generosity(S, from)) * size) - 100);
  record(S, { k: 'gift', from, to, terms: { ...(amount ? { credits: amount } : {}), ...(system !== undefined ? { system } : {}) } });
}

export function diplomacyPhase(S: State) {
  // AI and minor races answer at once; humans have until the proposal is two turns old
  const waiting: Proposal[] = [];
  for (const p of S.proposals) {
    if (S.humans.includes(p.to)) {
      if (S.turn - p.turn < 2) waiting.push(p);
      // a demand left unanswered is a demand refused
      else { recordProposal(S, p, 'lapsed'); if (p.kind === 'request') refuse(S, p); }
      continue;
    }
    const answer = judge(S, p);
    if (answer.ok && accept(S, p)) recordProposal(S, p, 'accepted');
    else {
      recordProposal(S, p, 'refused', { reason: answer.ok ? 'the terms can no longer be met' : answer.reason, have: answer.have, need: answer.need });
      refuse(S, p);
    }
  }
  askToJoin(S, waiting);
  S.proposals = waiting;
  payments(S);
  expireTreaties(S);
  // memories fade toward nothing; the warmth of trade holds while the trade goes on
  if (S.turn % 5 === 0) for (const m of S.memories) if (m.on !== S.turn) { const step = Math.max(1, Math.floor(Math.abs(m.w) * D.memoryDecayPct * 5 / 100)); m.w -= Math.sign(m.w) * Math.min(step, Math.abs(m.w)); }
  S.memories = S.memories.filter(m => m.w !== 0);
  for (const E of S.empires) if (E.alive) {
    const atWar = Object.entries(S.rel).some(([k, r]) => r.s === WAR && k.split(':').map(Number).includes(E.id));
    E.peace = atWar ? 0 : E.peace + 1;
  }
}
