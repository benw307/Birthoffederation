// What the Diplomacy, Intelligence, Summary and endgame screens show. Reads the state, never changes it,
// and tells only what the player's empire knows.
import ui from '../../data/ui.json' with { type: 'json' };
import races from '../../data/botf2/races.json' with { type: 'json' };
import { CIVS, ITEMS, NE, R, FIELDS } from '../../sim/src/data.ts';
import { aims, sympathyWord, sympathy, intelChance, empireStatus, score } from '../../sim/src/index.ts';
import { EMPIRE_KINDS, MINOR_KINDS, bribePrice, impossible, patron, transferable } from '../../sim/src/diplomacy.ts';
import { legal } from '../../sim/src/orders.ts';
import { cell, civIndex, isEmpire, output, rel, status, trait, ALLIANCE, AFFILIATION, FRIENDSHIP, MEMBERSHIP, NEUTRAL, NONAGGRESSION, SUBJUGATED, WAR } from '../../sim/src/state.ts';
import type { State, Proposal, DipEntry, Power } from '../../sim/src/types.ts';
import { powerView } from './view.ts';
import type { Contact, ContactView, DiploView, Ending, IntelView, LogLine, OfferKind, RaceInfo, StatusBar, SummaryView } from './protocol.ts';

export const RELATION: Record<number, string> = {
  [WAR]: 'At war', [NEUTRAL]: 'No treaty', [NONAGGRESSION]: 'Non-aggression', [FRIENDSHIP]: 'Friendship',
  [AFFILIATION]: 'Affiliation', [ALLIANCE]: 'Alliance', [MEMBERSHIP]: 'Member', [SUBJUGATED]: 'Subjugated'
};
const D = R.diplomacy;
const KINDS = ui.kinds as Record<string, { label: string; means: string; minor?: string }>;
export const kindLabel = (k: string) => KINDS[k]?.label ?? k;
export const nameOf = (S: State, p: Power) => CIVS[civIndex(S, p)].short;
const theName = (S: State, p: Power) => `the ${nameOf(S, p)}`;
/** A power the viewer has not met is never named. */
const known = (S: State, viewer: number, p: Power) => p === viewer || !!status(S, viewer, p);
const nameFor = (S: State, viewer: number, p: Power) => known(S, viewer, p) ? nameOf(S, p) : 'an unknown power';

export function termsText(S: State, viewer: number, p: { kind?: string; terms?: Proposal | DipEntry['terms'] }): string {
  const t = p.terms;
  if (!t) return '';
  return [
    t.third !== undefined ? `against ${nameFor(S, viewer, t.third)}` : '',
    t.credits ? `${t.credits} credits${t.perTurn ? ' a turn' : ''}` : '',
    t.system !== undefined ? `the system ${S.systems[t.system].name}` : '',
    t.turns ? `for ${t.turns} turns` : '',
    t.join ? 'you join the war' : ''
  ].filter(Boolean).join(', ');
}

/** A refusal in words: the engine's reason, with the numbers put into the nine sympathy words. */
export function refusalText(e: { reason?: string; have?: number; need?: number }): string {
  if (e.have !== undefined && e.need !== undefined) {
    const have = sympathyWord(e.have), want = e.need > 1000 ? 'more goodwill than can be had now' : `${sympathyWord(e.need)} (${e.need})`;
    return `They are ${have} (${e.have}) toward you; this needs ${want}.`;
  }
  const r = e.reason ?? '';
  return r ? `“${r.charAt(0).toUpperCase()}${r.slice(1)}.”` : '';
}

/** One line of the record, from the player's side. Null when it is not the player's business. */
export function logLine(S: State, viewer: number, e: DipEntry): LogLine | null {
  const other = e.from === viewer ? e.to : e.from;
  if (e.from !== viewer && e.to !== viewer) return null;
  if (!known(S, viewer, other)) return null;
  const who = theName(S, other), Who = `The ${nameOf(S, other)}`, mine = e.from === viewer;
  const terms = termsText(S, viewer, e), what = e.kind ? kindLabel(e.kind).toLowerCase() : '';
  const offer = e.kind === 'request' ? (mine ? 'request' : 'demand') : `${what} offer`;
  const a = /^[aeiou]/.test(offer) ? 'an' : 'a';
  const line = (title: string, detail = '', tone: LogLine['tone'] = 'plain'): LogLine => ({ turn: e.turn, other, k: e.k, title, detail, tone });
  switch (e.k) {
    case 'proposed': return line(mine ? `You sent ${who} ${a} ${offer}` : `${Who} sent you ${a} ${offer}`, terms);
    case 'accepted': return line(mine ? `${Who} accepted your ${offer}` : `You accepted their ${offer}`, terms, 'good');
    case 'refused': return mine ? line(`${Who} refused your ${offer}`, refusalText(e), 'bad') : line(`You refused their ${offer}`, terms);
    case 'lapsed': return line(mine ? `Your ${offer} to ${who} went unanswered` : `Their ${offer} lapsed without an answer`);
    case 'war': return line(mine ? `You declared war on ${who}` : `${Who} declared war on you`, '', 'bad');
    case 'gift': return line(mine ? `You sent ${who} a gift` : `${Who} sent you a gift`, terms, 'good');
    case 'expired': return line(`A treaty with ${who} ran its term`);
    default: return null;
  }
}

/** What the player has done that moved what a power thinks of them, oldest memories rolled into one line per cause. */
function causes(S: State, viewer: number, p: Power): { label: string; w: number; turn: number | null; times: number }[] {
  const out: { label: string; w: number; turn: number | null; times: number }[] = [{ label: 'Where everyone starts', w: D.startRegard, turn: null, times: 1 }];
  const labels = ui.memories as Record<string, string>;
  const by = new Map<string, { w: number; times: number }>();
  for (const m of S.memories) if (m.a === p && m.b === viewer) {
    const x = by.get(m.k) ?? { w: 0, times: 0 };
    x.w += m.w; x.times++;
    by.set(m.k, x);
  }
  for (const [k, x] of by) {
    const last = (S.dlog ?? []).findLast(e => e.k === 'memory' && e.from === viewer && e.to === p && e.cause === k);
    out.push({ label: labels[k] ?? k, w: x.w, turn: last?.turn ?? null, times: x.times });
  }
  if (!isEmpire(p)) {
    const gift = rel(S, viewer, p)?.gift ?? 0;
    if (gift) out.push({ label: 'Credits given to them', w: gift, turn: null, times: 1 });
    const bonus = trait(S, viewer, 'minorRegard');
    if (bonus) out.push({ label: bonus > 0 ? `Minor races think well of the ${CIVS[viewer].short}` : `Minor races are wary of the ${CIVS[viewer].short}`, w: bonus, turn: null, times: 1 });
  }
  return out;
}

const insignia = (S: State, p: Power) => powerView(S, p).insignia;
const alive = (S: State, p: Power) => isEmpire(p) ? S.empires[p].alive : !S.minors[p - NE].subjugated && S.minors[p - NE].member < 0;

function contactRow(S: State, viewer: number, p: Power): Contact {
  const s = status(S, viewer, p), v = sympathy(S, p, viewer), r = rel(S, viewer, p)!;
  const minor = isEmpire(p) ? null : S.minors[p - NE];
  const relation = minor?.member === viewer ? 'Your member' : minor && minor.member >= 0 ? `Member of ${nameFor(S, viewer, minor.member)}` : minor?.subjugated ? 'Subjugated'
    : isEmpire(p) && !S.empires[p].alive ? 'Destroyed' : RELATION[s];
  return {
    id: p, name: nameOf(S, p), insignia: insignia(S, p), empire: isEmpire(p), alive: alive(S, p), relation, war: s === WAR,
    sympathy: v, word: sympathyWord(v), until: r.until || null,
    mortal: S.setup.victory === 'Vendetta' && isEmpire(p) && R.empires[viewer].mortalEnemies.includes(R.empires[p].key),
    offers: S.proposals.filter(q => q.from === p && q.to === viewer).length
  };
}

/** Every empire and minor race the player has met. */
export function contacts(S: State, viewer: number): Contact[] {
  const list: Contact[] = [];
  for (let p = 0; p < NE + S.minors.length; p++) if (p !== viewer && status(S, viewer, p)) list.push(contactRow(S, viewer, p));
  return list.sort((a, b) => Number(b.empire) - Number(a.empire) || Number(b.alive) - Number(a.alive) || b.offers - a.offers || b.sympathy - a.sympathy || a.id - b.id);
}

export function diploView(S: State, viewer: number): DiploView {
  const E = S.empires[viewer], met = contacts(S, viewer);
  const metMinors = new Set(met.filter(c => !c.empire).map(c => S.minors[c.id - NE].civ));
  // the canon map's races are known by name from the start; where they live is not told until they are found
  const unmet = S.setup.map === 'Canon' ? S.minors.filter(m => !metMinors.has(m.civ) && (R.galaxy.canon.minors as [string, number, number][]).some(([k]) => k === CIVS[m.civ].key)).map(m => {
    const seen = E.known[m.sys] !== -2;
    return { name: CIVS[m.civ].short, insignia: CIVS[m.civ].key.toLowerCase(), cell: seen ? cell(S, S.systems[m.sys].x, S.systems[m.sys].y) : null, system: seen ? S.systems[m.sys].name : null };
  }) : [];
  return {
    trust: E.trust, trustStart: D.startTrust,
    trustLog: (S.dlog ?? []).filter(e => e.k === 'trust' && e.from === viewer).map(e => ({ turn: e.turn, label: (ui.trust as Record<string, string>)[e.cause!] ?? e.cause!, w: e.w! })).reverse(),
    contacts: met, unmetEmpires: S.empires.filter(o => o.id !== viewer && o.alive && !status(S, viewer, o.id)).length,
    unmetMinors: S.minors.filter((_, i) => !status(S, viewer, NE + i)).length,
    wanted: unmet
  };
}

const PLAIN_WHY: Record<string, string> = {
  'there is no such enemy': 'You know no one they could be asked to fight.',
  'name the empire to drop': 'They have no tie with another empire to drop.',
  'we are bound to another empire': 'They are tied to another empire. A Request can break that tie.',
  'we are not yet affiliated': 'You need an Affiliation with them first.',
  'we already have a closer treaty': 'You already have a closer treaty.',
  'we are at war': 'You are at war. Offer a cease fire first.',
  'we are not at war': 'You are not at war.'
};
const sentence = (s: string) => PLAIN_WHY[s] ?? `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;

/** Powers that can be named in a war pact with, or a request to, `to`. */
function thirds(S: State, viewer: number, to: Power, kind: string): Power[] {
  const out: Power[] = [];
  for (let p = 0; p < NE + S.minors.length; p++) {
    if (p === viewer || p === to || !status(S, viewer, p) || (kind === 'request' && !isEmpire(p))) continue;
    if (!impossible(S, { id: 0, from: viewer, to, kind, third: p, turn: S.turn })) out.push(p);
  }
  return out;
}

/** The buttons on the Propose tab, each with why it is closed when it is. */
function offers(S: State, viewer: number, to: Power): OfferKind[] {
  const minor = !isEmpire(to);
  const kinds = [...minor ? MINOR_KINDS : EMPIRE_KINDS, 'gift'];
  return kinds.map(kind => {
    const k = KINDS[kind], base: Proposal = { id: 0, from: viewer, to, kind, turn: S.turn };
    const out: OfferKind = { kind, label: k.label, means: minor ? k.minor ?? k.means : k.means, why: null };
    if (S.proposals.some(q => q.from === viewer && q.to === to && q.kind === kind)) out.why = 'Already sent this turn.';
    else if (kind === 'gift') { if (status(S, viewer, to) === WAR) out.why = sentence('we are at war'); }
    else if (kind === 'warPact' || (kind === 'request' && minor)) {
      const list = thirds(S, viewer, to, kind);
      if (!list.length) out.why = sentence(impossible(S, { ...base, third: undefined }) ?? 'there is no such enemy');
      else out.thirds = list.map(p => ({ id: p, name: nameOf(S, p) }));
      if (kind === 'request' && out.thirds) out.price = Object.fromEntries(list.map(p => [p, bribePrice(S, viewer, p)]));
    } else { const bad = impossible(S, base); if (bad) out.why = sentence(bad); }
    if (kind === 'nonAggression' || kind === 'friendship' || kind === 'affiliation' || kind === 'ceaseFire' || kind === 'warPact') out.turns = kind === 'warPact' || kind === 'nonAggression' || kind === 'ceaseFire' ? D.durations[kind] : 0;
    return out;
  });
}

/** The systems that could change hands: the player's own to give, or what the player knows `to` to hold, to demand. */
function systemsFor(S: State, viewer: number, to: Power) {
  const spot = (i: number) => ({ id: i, name: S.systems[i].name });
  return {
    give: isEmpire(to) ? S.systems.filter(s => transferable(S, viewer, s.id)).map(s => spot(s.id)) : [],
    demand: isEmpire(to) ? S.systems.filter(s => S.empires[viewer].known[s.id] === to && s.civ < 0).map(s => spot(s.id)) : []
  };
}

function raceInfo(S: State, viewer: number, p: Power): RaceInfo {
  const c = CIVS[civIndex(S, p)];
  const blurb = (races as Record<string, { description?: string }>)[c.key]?.description ?? '';
  if (isEmpire(p)) return { name: c.name, home: null, homeCell: null, text: (ui.empires[p] as { blurb: string }).blurb, buildings: [], path: null };
  const m = S.minors[p - NE], sys = S.systems[m.sys], seen = S.empires[viewer].known[sys.id] !== -2;
  // what only this race can build
  const buildings = c.tree.buildings.map((i: number) => ITEMS[i]).filter(b => b.restrict?.includes('HomeSystem') && !/Refinery|Countermeasure/.test(b.name))
    .map(b => ({ name: b.name, detail: (b.bonus ?? []).map(([k, v]) => `${v > 0 ? '+' : ''}${v}${k.startsWith('Percent') ? '%' : ''} ${k.replace(/^Percent/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}`).join(', ') }));
  const s = status(S, viewer, p), v = sympathy(S, p, viewer), holder = patron(S, p);
  const step = (label: string, done: boolean, need: number | null, how: string) => ({ label, done, need: need === null ? null : { value: need, word: sympathyWord(need) }, how });
  const path = {
    steps: [
      step('Meet them', true, null, 'Done.'),
      step('Friendship', s >= FRIENDSHIP && s <= MEMBERSHIP, D.thresholds.friendship, 'Offer it on the Propose tab.'),
      step('Affiliation', s === AFFILIATION || s === MEMBERSHIP, D.thresholds.affiliation, 'Needs more goodwill. Ends their tie with anyone else.'),
      step('Membership', s === MEMBERSHIP, D.thresholds.membership, 'Only from an Affiliation. Their system and buildings become yours.')
    ],
    now: v, word: sympathyWord(v),
    blocked: m.member >= 0 && m.member !== viewer ? `They are a member of ${nameFor(S, viewer, m.member)}.`
      : m.subjugated ? 'They are subjugated; no diplomacy is possible.'
      : s === WAR ? 'You are at war. Offer a cease fire first.'
      : holder >= 0 && holder !== viewer ? `They are affiliated with ${nameFor(S, viewer, holder)}. Make a Request with credits to break the tie.` : null,
    giftRaises: Math.floor(D.giftRegard * (100 + trait(S, viewer, 'giftSympathyPct')) / 100), giftCredits: D.giftCredits
  };
  return { name: c.name, home: seen ? sys.name : null, homeCell: seen ? cell(S, sys.x, sys.y) : null, text: blurb, buildings, path };
}

function aimsText(S: State, viewer: number, p: Power): string[] {
  if (!isEmpire(p)) return [];
  const a = aims(S, p), out: string[] = [];
  const list = (ids: Power[]) => ids.map(x => x === viewer ? 'you' : known(S, viewer, x) ? theName(S, x) : 'a power you have not met').join(', ');
  out.push(a.posture === 'closeOut' ? 'Pushing to win.' : a.posture === 'contest' ? 'Ready to fight for ground.' : 'Building up.');
  if (a.enemy >= 0) out.push(`Sees ${list([a.enemy])} as the enemy.`);
  if (a.wantsPeace.length) out.push(`Would welcome peace with ${list(a.wantsPeace)}.`);
  if (a.courting.length) out.push(`Courting ${list(a.courting)}.`);
  return out;
}

export function contactView(S: State, viewer: number, p: Power): ContactView | null {
  if (p === viewer || !status(S, viewer, p)) return null;
  const row = contactRow(S, viewer, p), r = rel(S, viewer, p)!;
  const s = status(S, viewer, p);
  const active: string[] = [];
  if (s === WAR) active.push('War.');
  else if (s === NEUTRAL) active.push(r.until ? `Cease fire until turn ${r.until}.` : 'No treaty.');
  else active.push(`${RELATION[s]}${r.until ? ` until turn ${r.until}` : ', with no end date'}.`);
  if (r.pact) active.push(`War pact against ${nameFor(S, viewer, r.pact.third)}${r.pact.until ? ` until turn ${r.pact.until}` : ''}.`);
  for (const x of r.pay ?? []) active.push(`${x.from === viewer ? 'You pay them' : 'They pay you'} ${x.amount} credits a turn${x.until ? ` until turn ${x.until}` : ''}.`);
  return {
    contact: row, active, causes: causes(S, viewer, p),
    events: (S.dlog ?? []).filter(e => (e.from === p && e.to === viewer) || (e.from === viewer && e.to === p)).map(e => logLine(S, viewer, e)).filter(x => !!x).reverse(),
    aims: aimsText(S, viewer, p),
    offers: offers(S, viewer, p), systems: systemsFor(S, viewer, p), race: raceInfo(S, viewer, p),
    durations: D.durationChoices, credits: S.empires[viewer].credits, gift: D.giftCredits,
    warWhy: !legal(S, viewer, { t: 'war', to: p }) ? (s === WAR ? 'You are already at war.' : s === MEMBERSHIP ? 'They are your member.' : 'There is no one to declare war on.') : null,
    warNote: warNote(S, viewer, p),
    pending: S.proposals.filter(q => q.from === viewer && q.to === p).map(q => ({ kind: q.kind, label: kindLabel(q.kind), terms: termsText(S, viewer, { terms: q }) })),
    incoming: S.proposals.filter(q => q.to === viewer && q.from === p).map(q => ({ id: q.id, kind: q.kind, label: q.kind === 'request' ? 'They demand something of you' : q.kind === 'membership' && q.from >= NE ? 'They ask to join you' : `They offer ${kindLabel(q.kind).toLowerCase()}`, terms: termsText(S, viewer, { terms: q }), means: KINDS[q.kind]?.means ?? '', can: impossible(S, q) === null }))
  };
}

/** What declaring war would break and who would join, as far as the player knows. */
function warNote(S: State, viewer: number, p: Power): string[] {
  const out = ['Your ships can be ordered to attack at once. It takes effect when you end the turn, and you can take it back until then.'];
  const s = status(S, viewer, p), r = rel(S, viewer, p)!;
  if ((s >= NONAGGRESSION && s <= ALLIANCE) || (s === NEUTRAL && r.until > S.turn)) out.push(`This breaks your ${s === NEUTRAL ? 'cease fire' : RELATION[s].toLowerCase()}: every power will trust you less (trust −${D.trustBroken}).`);
  const allies = S.empires.filter(o => o.alive && o.id !== viewer && o.id !== p && known(S, viewer, o.id) && status(S, o.id, p) === ALLIANCE && status(S, viewer, o.id) !== ALLIANCE);
  if (allies.length) out.push(`Their allies may join against you: ${allies.map(o => nameOf(S, o.id)).join(', ')}.`);
  return out;
}

// ---- intelligence

export function intelView(S: State, viewer: number): IntelView {
  const E = S.empires[viewer];
  let points = 0;
  for (const s of S.systems) if (s.owner === viewer) points += output(S, s).intel;
  const rivals = S.empires.filter(o => o.alive && o.id !== viewer && status(S, viewer, o.id));
  const op = (to: number, mode: 'espionage' | 'sabotage') => E.ops.find(x => x.to === to && x.mode === mode);
  const statusOf = (p: number) => empireStatus(S, viewer, p);
  const all = [viewer, ...rivals.map(o => o.id)].map(p => ({ p, v: statusOf(p) }));
  const top = (f: (v: ReturnType<typeof statusOf>) => number | null) => Math.max(1, ...all.map(a => f(a.v) ?? 0));
  const bar = (label: string, n: number | null, max: number, text: string): StatusBar => ({ label, pct: n === null ? null : Math.round(Math.max(0, n) * 100 / max), text: n === null ? 'unknown' : text });
  const frame = E.frame;
  const why = (e: { k: string; v?: number; source: Power; target: Power; at: number }): string => {
    const texts = ui.reports as Record<string, string>, sab = ui.sabotage as Record<string, string>;
    const [head, ...rest] = e.k.split(':'), ally = head === 'ally';
    const key = ally ? rest.join(':') : e.k, [kind, sub] = key.split(':');
    const sys = e.at >= 0 ? S.systems[e.at] : null;
    const place = sys && E.known[sys.id] !== -2 ? sys.name : 'one of their systems';
    const t = texts[key] ?? texts[kind] ?? key;
    return t.replace('{v}', String(e.v ?? '')).replace('{field}', FIELDS[e.v ?? 0] ?? '').replace('{place}', place)
      .replace('{what}', sab[sub] ?? sub ?? '').replace('{source}', e.source >= 0 ? nameFor(S, viewer, e.source) : 'an unknown power').replace('{target}', nameFor(S, viewer, e.target));
  };
  return {
    points, security: E.security, securityLock: E.securityLock,
    rivals: rivals.map(o => {
      const g = E.agents[o.id], v = sympathy(S, o.id, viewer);
      return {
        id: o.id, name: nameOf(S, o.id), insignia: insignia(S, o.id), word: sympathyWord(v), war: status(S, viewer, o.id) === WAR,
        espionage: op(o.id, 'espionage')?.weight ?? 0, sabotage: op(o.id, 'sabotage')?.weight ?? 0,
        espionageLock: !!op(o.id, 'espionage')?.lock, sabotageLock: !!op(o.id, 'sabotage')?.lock,
        specialty: g.next ?? g.kind, training: g.next ? Math.max(1, g.ready! - S.turn) : null, current: g.kind,
        chance: intelChance(S, viewer, o.id)
      };
    }),
    specialties: Object.keys(R.intel.specialties),
    frame: frame && { victim: nameFor(S, viewer, frame.victim), options: S.empires.filter(o => o.alive && legal(S, viewer, { t: 'frame', blame: o.id })).map(o => ({ id: o.id, name: nameOf(S, o.id) })) },
    reports: E.reports.slice().reverse().map(r => ({
      turn: r.turn, ago: S.turn - r.turn, dept: r.dept, text: why(r),
      from: r.k.startsWith('ally:') ? `from ${nameFor(S, viewer, r.source)}` : '',
      about: r.target === viewer ? 'You' : nameFor(S, viewer, r.target), bad: r.k.startsWith('attacked') || r.k.startsWith('traced')
    })),
    status: all.map(({ p, v }) => ({
      id: p, name: nameOf(S, p), insignia: insignia(S, p), me: p === viewer,
      bars: [
        bar('Economic', v.economic, top(x => x.economic), `${v.economic} cr a turn`),
        bar('Science', v.science, top(x => x.science), `${v.science} levels`),
        bar('Military', v.military, top(x => x.military), `${v.military?.toLocaleString('en-US')}`),
        bar('Minor races', v.minors, top(x => x.minors), `${v.minors}`),
        bar('Systems', v.systems?.total ?? null, top(x => x.systems?.total ?? null), `${v.systems?.total} (${v.systems?.fuel} with fuel)`),
        bar('Morale', v.morale?.average ?? null, 200, `${v.morale?.average}${v.morale?.unrest ? `, ${v.morale.unrest} in unrest` : ''}`)
      ]
    }))
  };
}

// ---- summary

export function summaryView(S: State, viewer: number): Omit<SummaryView, 'events'> {
  const met = contacts(S, viewer);
  return {
    relations: met.map(c => {
      const view = contactView(S, viewer, c.id)!;
      return { id: c.id, name: c.name, insignia: c.insignia, empire: c.empire, war: c.war, relation: c.relation, word: c.word, lines: view.active };
    }),
    log: (S.dlog ?? []).map(e => logLine(S, viewer, e)).filter(x => !!x).reverse().slice(0, 40)
  };
}

// ---- the end of the game

export function ending(S: State, viewer: number): Ending {
  const w = S.winner, E = S.empires[viewer];
  const winners = w ? [w.empire, ...w.allies ?? []] : [];
  return {
    winner: w && { name: nameFor(S, viewer, w.empire), how: w.how, turn: w.turn, allies: (w.allies ?? []).map(a => nameFor(S, viewer, a)) },
    won: winners.includes(viewer), dead: !E.alive, turn: S.turn, turnLimit: S.turnLimit,
    playOn: S.playOn, score: score(S, viewer), victory: S.setup.victory, size: S.size, seed: S.seed, empire: viewer,
    name: CIVS[viewer].name, difficulty: S.setup.difficulty
  };
}

/** Every empire's score now, for the Power Graph. Shown only once the game is over. */
export const scores = (S: State) => [S.turn, ...S.empires.map(e => e.alive ? score(S, e.id) : 0)];

