// What a player should know and could do next: the turn's briefing, how close the game is to being won, the
// worlds worth colonizing, the ways to spend credits, research goals and the first steps of a new game.
// Reads the state, never changes it, and tells only what the player's empire knows.
import ui from '../../data/ui.json' with { type: 'json' };
import galaxyEvents from '../../data/events.json' with { type: 'json' };
import { CIVS, ITEMS, NE, R, G, FIELDS } from '../../sim/src/data.ts';
import { sight, stepsTo, visibleFleet } from '../../sim/src/movement.ts';
import { legal } from '../../sim/src/orders.ts';
import {
  available, barred, bestTier, buyCost, canQueue, cell, cheb, civIndex, civOf, fleetRange, fleetSpeed, hasRole, isWarship,
  itemCost, maxPop, moraleLabel, output, planetMax, rating, status, supply, WAR, workforce, refineries } from '../../sim/src/state.ts';
import type { State, System, Fleet, QItem } from '../../sim/src/types.ts';
import { className, forceName } from './view.ts';
import type { Numbers } from './view.ts';
import { score, sympathy, sympathyWord } from '../../sim/src/index.ts';
import { logLine, scores } from './strategy.ts';
import { queueItem, techView } from './screens.ts';
import type { Brief, BriefAct, ColonyChoice, FirstSteps, ResearchGoal, Spend, Standing } from './protocol.ts';

const RELATION: Record<number, string> = { 1: 'at war', 2: 'no treaty', 3: 'non-aggression', 4: 'friendship', 5: 'affiliation', 6: 'alliance', 7: 'member', 8: 'subjugated' };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const shortName = (S: State, p: number) => CIVS[civIndex(S, p)].short;
const own = (S: State, p: number) => S.systems.filter(s => s.owner === p);
const at = (S: State, s: { x: number; y: number }) => cell(S, s.x, s.y);
const need = (s: System) => Math.ceil(s.pop * R.economy.foodPer10Pop / 10);
const FARM: QItem = { k: 'fac', c: 0 };

/** The systems a power's people believe a viewer holds, told from what the viewer has seen. */
function knownOwner(S: State, viewer: number, s: System, seen: Uint8Array): number {
  return s.owner === viewer || seen[at(S, s)] ? s.owner : S.empires[viewer].known[s.id];
}

// ---- what there was before a turn, to tell the news by

export type Before = {
  met: Map<number, number>; level: number[]; pop: Map<number, number>; foreign: Set<number>;
  score: number[];
};
export function remember(S: State, player: number): Before {
  const met = new Map<number, number>(), seen = sight(S, player);
  for (let p = 0; p < NE + S.minors.length; p++) if (p !== player) met.set(p, status(S, player, p));
  return {
    met, score: scores(S), level: S.empires[player].level.slice(), pop: new Map(own(S, player).map(s => [s.id, s.pop])),
    foreign: new Set(S.fleets.filter(f => f.owner !== player && f.ships.length && visibleFleet(S, f, seen)).map(f => f.id))
  };
}

const compass = (dx: number, dy: number) => [dy < 0 ? 'north' : dy > 0 ? 'south' : '', dx < 0 ? 'west' : dx > 0 ? 'east' : ''].filter(Boolean).join('-');

/** The turn's news, most pressing first. What still holds (hunger, unrest) is added when the briefing is read. */
export function news(S: State, player: number, was: Before): Brief[] {
  const out: Brief[] = [], seen = sight(S, player), E = S.empires[player];
  const home = S.systems.find(s => s.home === player && s.owner === player) ?? own(S, player)[0];
  const where = (c: number) => {
    if (!home) return '';
    const x = c % S.w, y = Math.floor(c / S.w), d = cheb(home.x, home.y, x, y);
    return d ? `${plural(d, 'sector')} ${compass(x - home.x, y - home.y)} of ${home.name}` : `at ${home.name}`;
  };

  // a world that was yours at the start of the turn and is not now
  for (const id of was.pop.keys()) {
    const s = S.systems[id];
    if (s.owner === player) continue;
    out.push({
      level: 'urgent', cat: 'Loss', cell: at(S, s), title: `You have lost ${s.name}`,
      detail: s.owner >= 0 ? `The ${shortName(S, s.owner)} hold it now.` : s.pop > 0 ? 'It has broken away.' : 'No one is left there.',
      acts: [{ label: 'Show on map', do: 'show', cell: at(S, s) }]
    });
  }

  for (const [p, before] of was.met) {
    const now = status(S, player, p), empire = p < NE;
    if (now === before) continue;
    const who = shortName(S, p);
    if (!before && now) {
      const theirs = S.systems.find(s => knownOwner(S, player, s, seen.seen) === p)
        ?? S.fleets.find(f => f.owner === p && f.ships.length && visibleFleet(S, f, seen));
      const c = theirs ? at(S, theirs) : null;
      out.push({
        level: now === WAR ? 'urgent' : 'news', cat: 'Contact', cell: c,
        title: empire ? `First contact: ${who}` : `You have met the ${who}`,
        detail: `${c === null ? '' : `Seen ${where(c)}. `}${empire ? 'A rival empire: watch its borders.' : 'A minor race: treaties and gifts can win it over.'}`,
        acts: [{ label: 'Diplomacy', do: 'screen', screen: 'diplomacy', id: p }, ...c === null ? [] : [{ label: 'Show on map', do: 'show' as const, cell: c }]]
      });
    } else if (now === WAR) out.push({ level: 'urgent', cat: 'War', title: `You are at war with the ${who}`, detail: 'Their ships will fight yours where they meet, and may attack your systems.', cell: null, acts: [] });
    else if (before === WAR) out.push({ level: 'news', cat: 'Diplomacy', title: `Peace with the ${who}`, detail: `You are no longer at war. Now: ${RELATION[now] ?? 'no treaty'}.`, cell: null, acts: [] });
    else if (now && before) out.push({ level: 'news', cat: 'Diplomacy', title: now > before ? `Closer to the ${who}` : `A treaty with the ${who} has ended`, detail: `It was ${RELATION[before]}; it is now ${RELATION[now]}.`, cell: null, acts: [] });
  }

  const crowd = [...was.met].filter(([p, before]) => p >= NE && !before && status(S, player, p) && status(S, player, p) !== WAR).map(([p]) => shortName(S, p));
  if (crowd.length >= 3) {
    const rest = out.filter(b => !(b.cat === 'Contact' && b.level === 'news' && b.title.startsWith('You have met')));
    out.length = 0;
    out.push(...rest, { level: 'news', cat: 'Contact', cell: null, title: `You have met ${crowd.length} minor races`, detail: `${crowd.join(', ')}. Treaties and gifts can win them over.`, acts: [{ label: 'Diplomacy', do: 'screen', screen: 'diplomacy' }] });
  }

  // ships newly in sight near your systems
  const close = new Map<number, { n: number; c: number; d: number; sys: System }>();
  for (const f of S.fleets) {
    // a first contact already says where they were seen
    if (f.owner === player || !was.met.get(f.owner) && status(S, player, f.owner) || !f.ships.length || was.foreign.has(f.id) || !visibleFleet(S, f, seen)) continue;
    for (const s of own(S, player)) {
      const d = cheb(s.x, s.y, f.x, f.y);
      if (d > 2) continue;
      const k = close.get(f.owner);
      if (!k || d < k.d) close.set(f.owner, { n: (k?.n ?? 0) + f.ships.length, c: cell(S, f.x, f.y), d, sys: s });
      else k.n += f.ships.length;
      break;
    }
  }
  for (const [p, k] of close) {
    const war = status(S, player, p) === WAR;
    out.push({
      level: war ? 'urgent' : 'news', cat: war ? 'Threat' : 'Sighting', cell: k.c,
      title: `${shortName(S, p)}: ${plural(k.n, 'ship')} ${k.d ? `${plural(k.d, 'sector')} from` : 'at'} ${k.sys.name}`,
      detail: `In sight of your people.${war ? ' You are at war.' : ''}`, acts: [{ label: 'Show on map', do: 'show', cell: k.c }]
    });
  }

  FIELDS.forEach((name, f) => {
    const level = E.level[f];
    if (level <= was.level[f]) return;
    const unlocked = [...available(S, player)].filter(i => ITEMS[i].tech[f] === level).map(i => ITEMS[i].kind === 'ship' ? className(player, i) : ITEMS[i].name);
    const up = own(S, player).filter(s => [0, 1, 2, 3, 4].some(c => canQueue(S, s, { k: 'up', c })));
    out.push({
      level: 'news', cat: 'Research', cell: null, title: `${name} reached level ${level}`,
      detail: `${unlocked.length ? `Now possible: ${unlocked.slice(0, 4).join(', ')}${unlocked.length > 4 ? ` and ${unlocked.length - 4} more` : ''}.` : 'It counts toward later designs.'}${up.length ? ` ${plural(up.length, 'system has', 'systems have')} structures that can be upgraded.` : ''}`,
      acts: up.length ? [{ label: `Upgrade at ${up[0].name}`, do: 'open', cell: at(S, up[0]) }] : []
    });
  });

  for (const l of S.log) {
    if (l.e !== player || l.k !== 'event') continue;
    const ev = galaxyEvents.find(e => e.key === l.ev), sys = S.systems[l.at];
    if (!ev) continue;
    const title = sys ? `${ev.name}: ${sys.name}` : ev.name;
    out.push({
      level: 'news', cat: 'Events', title, cell: sys ? at(S, sys) : null,
      detail: ev.text.replace('{system}', sys?.name ?? 'a system').replace('{empire}', shortName(S, player)),
      acts: sys && sys.owner === player ? [{ label: 'Open system', do: 'open', cell: at(S, sys) }] : []
    });
  }
  diplomaticNews(S, player, out);
  return out.sort((a, b) => Number(b.level === 'urgent') - Number(a.level === 'urgent'));
}

/** Answers, offers, treaties running out, intelligence and how the race to win stands. */
function diplomaticNews(S: State, player: number, out: Brief[]) {
  const talk = (id: number): BriefAct => ({ label: 'Diplomacy', do: 'screen', screen: 'diplomacy', id });
  const turn = S.turn - 1, E = S.empires[player];
  for (const e of S.dlog ?? []) {
    if (e.turn !== turn) continue;
    const answered = e.from === player && (e.k === 'accepted' || e.k === 'refused' || e.k === 'lapsed');
    const received = e.to === player && (e.k === 'proposed' || e.k === 'gift');
    if (!answered && !received) continue;
    const line = logLine(S, player, e);
    if (line) out.push({ level: e.k === 'proposed' && e.kind === 'request' ? 'urgent' : 'news', cat: 'Diplomacy', title: line.title, detail: e.k === 'proposed' ? `${line.detail ? `${line.detail}. ` : ''}Answer it this turn or next.` : line.detail, cell: null, acts: [talk(line.other)] });
  }
  for (let p = 0; p < NE + S.minors.length; p++) {
    const r = p !== player && status(S, player, p) ? S.rel[player < p ? `${player}:${p}` : `${p}:${player}`] : undefined;
    if (r && r.until && r.until - S.turn === 3) out.push({ level: 'news', cat: 'Diplomacy', title: `${r.s === 2 ? 'Your cease fire' : 'A treaty'} with the ${shortName(S, p)} ends in 3 turns`, detail: r.s === 2 ? 'A cease fire cannot be renewed. Offer a treaty if you want the peace to last.' : 'Offer it again to renew it.', cell: null, acts: [talk(p)] });
  }
  const reports = E.reports.filter(r => r.turn === turn);
  if (reports.length) {
    const hit = reports.filter(r => r.k.startsWith('attacked')).length;
    out.push({ level: hit ? 'urgent' : 'news', cat: 'Intelligence', title: hit ? `Saboteurs struck ${hit === 1 ? 'once' : `${hit} times`}` : `${plural(reports.length, 'intelligence report')}`, detail: hit && reports.length > hit ? `And ${plural(reports.length - hit, 'other report')}.` : 'The details are in Intelligence.', cell: null, acts: [{ label: 'Read the reports', do: 'screen', screen: 'intelligence' }] });
  }
  if (E.frame && E.frame.turn === turn) out.push({ level: 'news', cat: 'Intelligence', title: 'Your agents did great damage', detail: 'You may name another empire to take the blame, this turn or next.', cell: null, acts: [{ label: 'Choose', do: 'screen', screen: 'intelligence' }] });
  // a rival drawing near to a win, as far as it has been seen
  if (S.setup.victory === 'Domination' && !S.winner) {
    const seen = sight(S, player).seen;
    let total = 0;
    const of = new Map<number, number>();
    for (const s of S.systems) {
      const o = knownOwner(S, player, s, seen), pop = seen[at(S, s)] || s.owner === player ? s.pop : E.knownPop[s.id];
      if (o === -2 || !pop) continue;
      total += pop;
      if (o >= 0 && o < NE && o !== player) of.set(o, (of.get(o) ?? 0) + pop);
    }
    for (const [p, pop] of of) if (total && pop * 100 / total >= R.ai.threatPct && S.turn % 5 === 0) out.push({ level: 'urgent', cat: 'Victory', title: `The ${shortName(S, p)} are close to winning`, detail: `They hold about ${Math.floor(pop * 100 / total)}% of the people you know of; ${R.victory.popPct}% wins.`, cell: null, acts: [talk(p)] });
  }
  if (S.turnLimit && !S.winner && [50, 20, 10, 3].includes(S.turnLimit - S.turn + 1)) {
    const left = S.turnLimit - S.turn + 1;
    out.push({ level: 'news', cat: 'Victory', title: `${left} turns until the game is decided`, detail: `The highest score wins at turn ${S.turnLimit}. Yours is ${score(S, player).toLocaleString('en-US')}.`, cell: null, acts: [] });
  }
}

// ---- what still holds

/** How many turns of food are left, or null when the system feeds itself. */
function hunger(S: State, s: System): { short: number; turns: number } | null {
  const short = need(s) - output(S, s).food;
  return short > 0 ? { short, turns: Math.floor(s.food / short) } : null;
}
/** Whether a farm would help and can be ordered: the farms there are cannot feed everyone. */
function wantsFarm(S: State, s: System): boolean {
  return !!hunger(S, s) && !s.queue.some((q, k) => !k && q.k === 'fac' && q.c === 0) && canQueue(S, s, FARM);
}
/** What is lost by putting a farm ahead of a building part done; a ship keeps its progress. */
function farmLoses(s: System): string {
  const q = s.queue[0];
  return q && s.prog > 0 && q.k !== 'item' || (q?.k === 'item' && ITEMS[q.i].kind !== 'ship' && s.prog > 0) ? ` The ${s.prog} industry already put into what is first in the queue is lost.` : '';
}
/** Credits to order a farm and buy it, first in the queue. */
function farmPrice(S: State, s: System): number {
  return Math.max(0, itemCost(S, s, FARM)) * R.economy.buyMult;
}

export function standing(S: State, player: number): { urgent: Brief[] } {
  const urgent: Brief[] = [], E = S.empires[player];
  const hungry = own(S, player).filter(s => s.pop > 0).map(s => ({ s, h: hunger(S, s) })).filter(x => x.h && x.h.turns < 3)
    .sort((a, b) => a.h!.turns - b.h!.turns || b.h!.short - a.h!.short);
  for (const { s, h } of hungry) {
    const lost = Math.floor(0.1 * Math.sqrt(s.pop * h!.short)), queued = s.queue[0]?.k === 'fac' && s.queue[0].c === 0;
    const acts: BriefAct[] = [], W = workforce(s);
    if (s.work[0] < Math.min(s.fac[0], W)) acts.push({ label: 'Staff more farms', do: 'open', cell: at(S, s) });
    else if (wantsFarm(S, s)) {
      const price = farmPrice(S, s);
      if (!E.broke && E.credits >= price) acts.push({ label: `Buy a farm · ${price} cr`, do: 'action', confirm: `Buy a farm at ${s.name} for ${price} credits? It is finished when the turn ends.${farmLoses(s)}`, action: { a: 'feed', cell: at(S, s), buy: true } });
      acts.push({ label: 'Build a farm first', do: 'action', ...(farmLoses(s) ? { confirm: `Build a farm first at ${s.name}?${farmLoses(s)}` } : {}), action: { a: 'feed', cell: at(S, s), buy: false } });
    }
    acts.push({ label: 'Open', do: 'open', cell: at(S, s) });
    // a growing colony often outruns its farms for a turn or two: no alarm when it is slight and a farm is nearly ready
    const slight = queued && h!.short * 10 <= need(s) && itemCost(S, s, s.queue[0]) - s.prog <= output(S, s).industry * 3;
    urgent.push({
      level: slight ? 'news' : 'urgent', cat: 'Food', cell: at(S, s), acts,
      title: slight ? `${s.name} is briefly short of food` : h!.turns ? `${s.name} runs out of food in ${plural(h!.turns, 'turn')}` : `${s.name} is starving`,
      detail: `Its people eat ${need(s)} and it grows ${need(s) - h!.short}.${h!.turns ? '' : ` About ${plural(Math.max(1, lost), 'million people', 'million people')} lost each turn.`}${queued ? ' A farm is being built.' : ''}`
    });
  }
  if (!refineries(S, player)) for (const s of own(S, player)) {
    const q = s.queue[0];
    if (q?.k !== 'item' || ITEMS[q.i].kind !== 'ship' || !ITEMS[q.i].dil) continue;
    urgent.push({ level: 'urgent', cat: 'Shipyard', title: `${s.name} is waiting for dilithium`, detail: 'This ship needs a refinery and you have none. Build one where there is a deposit or on your homeworld, or build something else.', cell: at(S, s), acts: [{ label: 'Open', do: 'open', cell: at(S, s) }] });
  }
  for (const s of own(S, player)) {
    const label = moraleLabel(s.morale);
    if (label !== 'Rebellious' && label !== 'Defiant') continue;
    urgent.push({ level: 'urgent', cat: 'Unrest', title: `${s.name} is ${label.toLowerCase()}`, detail: 'It may break away. Raise its morale.', cell: at(S, s), acts: [{ label: 'Open', do: 'open', cell: at(S, s) }] });
  }
  if (E.broke) urgent.push({ level: 'urgent', cat: 'Treasury', title: 'Your treasury is empty', detail: 'Nothing can be bought, and morale falls everywhere each turn it stays empty.', cell: null, acts: [] });
  return { urgent };
}

// ---- winning

export type History = [turn: number, pop: number, systems: number][];
function shares(S: State, player: number): [number, number] {
  let total = 0, inhabited = 0, pop = 0, systems = 0;
  for (const s of S.systems) {
    if (s.pop <= 0) continue;
    total += s.pop; inhabited++;
    if (s.owner === player) { pop += s.pop; systems++; }
  }
  return [total ? Math.floor(pop * 100 / total) : 0, inhabited ? Math.floor(systems * 100 / inhabited) : 0];
}
export const mark = (S: State, player: number): History[number] => [S.turn, ...shares(S, player)];

export function standingView(S: State, player: number, history: History): Standing {
  const seen = sight(S, player).seen, E = S.empires[player], [pop, systems] = shares(S, player), v = R.victory;
  const vendetta = S.setup.victory === 'Vendetta';
  const rivals = S.empires.filter(o => o.id !== player && status(S, player, o.id)).map(o => {
    const theirs = S.systems.filter(s => knownOwner(S, player, s, seen) === o.id);
    return {
      id: o.id, word: sympathyWord(sympathy(S, o.id, player)), name: CIVS[o.id].short, insignia: ui.empires[o.id].insignia, relation: o.alive ? RELATION[status(S, player, o.id)] : 'destroyed', systems: theirs.length,
      mortal: vendetta && R.empires[player].mortalEnemies.includes(R.empires[o.id].key)
    };
  }).sort((a, b) => b.systems - a.systems);
  const mine = own(S, player).filter(s => s.pop > 0).length;
  const enemies: string[] = vendetta ? R.empires[player].mortalEnemies.map((k: string) => {
    const i = R.empires.findIndex((x: { key: string }) => x.key === k);
    return `${CIVS[i].short} (${S.empires[i].alive ? 'still standing' : 'gone'})`;
  }) : [];
  let total = 0;
  for (const s of S.systems) if (s.pop > 0) total++;
  const left = Math.max(0, Math.ceil(total * v.systemsPct / 100) - mine);
  const friend = S.empires.find(o => o.alive && o.id !== player && status(S, player, o.id) === 6);
  const together = friend ? shares(S, friend.id) : null;
  return {
    score: score(S, player), turn: S.turn, turnLimit: S.turnLimit, ally: friend ? CIVS[friend.id].short : null,
    headline: vendetta ? `Mortal enemies left: ${enemies.filter(e => e.endsWith('standing)')).length} of ${enemies.length}` : `People ${pop}% · systems ${systems}% (win at ${v.popPct}%)`,
    how: vendetta ? `To win, eliminate your mortal enemies: ${enemies.join(' and ')}.` : `To win, hold ${v.popPct}% of all people and ${v.systemsPct}% of inhabited systems. With an ally, ${v.allyPct}% between you.`,
    bars: vendetta ? [] : [{ label: 'People', now: pop, goal: v.popPct }, { label: 'Inhabited systems', now: systems, goal: v.systemsPct },
      ...together ? [{ label: `People, with the ${CIVS[friend!.id].short}`, now: pop + together[0], goal: v.allyPct }, { label: `Systems, with the ${CIVS[friend!.id].short}`, now: systems + together[1], goal: v.allyPct }] : []],
    next: vendetta ? 'Find your enemies and build a fleet that can take their systems.' : left ? `You hold ${plural(mine, 'system')}. About ${left} more are needed.` : 'You hold enough systems; now the people.',
    systems: mine, met: rivals.length, unmet: S.empires.filter(o => o.id !== player && o.alive && !status(S, player, o.id)).length,
    rivals, history: history.filter((_, i) => history.length <= 12 || i % Math.ceil(history.length / 12) === 0 || i === history.length - 1),
    credits: E.credits
  };
}

// ---- colonizing

export function colonies(S: State, player: number, f: Fleet, moved: Set<number> = new Set()): ColonyChoice[] {
  const seen = sight(S, player).seen, E = S.empires[player], civ = civOf(S, player), range = fleetRange(f);
  const sup = supply(S, player, range), no = barred(S, player), list: ColonyChoice[] = [];
  const taken = new Set(S.fleets.filter(g => g.owner === player && g.id !== f.id && g.order?.t === 'colonize').map(g => cell(S, g.order!.x, g.order!.y)));
  let unexplored = 0;
  for (const s of S.systems) {
    const c = at(S, s), lit = seen[c] === 1;
    if (!lit && !E.charted[c]) { if (E.known[s.id] === -2 && sup[c]) unexplored++; continue; }
    const owner = lit ? s.owner : E.known[s.id];
    if (owner !== -1 || (lit && s.pop > 0) || !s.planets.length || taken.has(c) || (!lit && moved.has(c))) continue;
    const max = maxPop(S, s, player);
    if (max <= 0) continue;
    const best = s.planets.filter(p => planetMax(civ, p) > 0).sort((a, b) => planetMax(civ, b) - planetMax(civ, a))[0];
    const inRange = !!sup[c] && !no[c], steps = inRange ? stepsTo(S, f, c) : null;
    list.push({
      cell: c, name: s.name, max, best: best ? `${rating(civ, best.type)} ${best.type.toLowerCase()}` : '',
      bonuses: s.bonuses.map(b => b.replace(/([a-z])([A-Z])/g, '$1 $2')), turns: steps === null ? null : Math.max(steps ? 1 : 0, Math.ceil(steps / fleetSpeed(f))), inRange
    });
  }
  // room counts most, then how soon it can be reached
  const worth = (c: ColonyChoice) => (c.inRange ? 0 : -1e6) + (c.max + c.bonuses.length * 60) / (2 + (c.turns ?? 20));
  list.sort((a, b) => worth(b) - worth(a) || a.cell - b.cell);
  return list.slice(0, 8).map((c, i) => ({ ...c, rank: i + 1, unexplored }));
}

// ---- spending credits

export function treasury(S: State, player: number): { credits: number; spends: Spend[]; reserve: number | null; governed: number } {
  const E = S.empires[player], spends: (Spend & { rank: number })[] = [];
  for (const s of own(S, player)) {
    const c = at(S, s), h = hunger(S, s);
    if (h && h.turns < 3 && wantsFarm(S, s)) {
      const cost = farmPrice(S, s);
      spends.push({ cell: c, system: s.name, title: `A farm for ${s.name}`, detail: (h.turns ? `Food runs out in ${plural(h.turns, 'turn')}.` : 'Its people are starving.') + farmLoses(s), cost, can: !E.broke && E.credits >= cost, action: { a: 'feed', cell: c, buy: true }, rank: 1e9 - h.turns });
    }
    const q = s.queue[0];
    if (!q || s.prog >= itemCost(S, s, q)) continue;
    if (q.k === 'item' && ITEMS[q.i].kind === 'ship' && output(S, s).yard < 0) continue;
    const out = output(S, s), i = queueItem(S, s, q), ship = q.k === 'item' && ITEMS[i].kind === 'ship';
    const per = ship ? (out.yard < 0 ? 0 : Math.min(out.industry, ITEMS[out.yard].slotOut!)) : out.industry;
    const turns = per > 0 ? Math.ceil((itemCost(S, s, q) - s.prog) / per) : null;
    // a turn is all that buying can save once it would be done next turn anyway
    if (turns !== null && turns <= 1) continue;
    const cost = buyCost(S, s), name = ship ? className(player, i) : q.k === 'up' ? `Upgrade to ${ITEMS[i].name}` : ITEMS[i].name;
    const saved = turns === null ? 20 : turns - 1;
    const weight = ship && ITEMS[i].role === 'Colony' ? 4 : ITEMS[i].kind === 'yard' ? 3 : q.k === 'item' && !ship ? 2 : 1;
    spends.push({
      cell: c, system: s.name, title: `Finish ${name} at ${s.name}`, detail: turns === null ? 'Nothing is being put into it now.' : `Ready next turn instead of in ${turns} turns.`,
      cost, can: legal(S, player, { t: 'buy', sys: s.id }), action: { a: 'buy', cell: c }, rank: weight * saved * 1000 / Math.max(1, cost)
    });
  }
  spends.sort((a, b) => Number(b.can) - Number(a.can) || b.rank - a.rank);
  return { credits: E.credits, spends: spends.map(({ rank: _, ...x }) => x), reserve: E.reserve ?? null, governed: own(S, player).filter(s => s.focus).length };
}

// ---- research as goals

type Target = { key: string; category: string; items: (p: number) => number[] };
const facility = (c: number) => (p: number) => CIVS[p].tree.facilities[c];
const TARGETS: (Target & { c?: number })[] = [
  { key: 'farms', category: 'Better farms', c: 0, items: facility(0) },
  { key: 'industry', category: 'Better industry', c: 1, items: facility(1) },
  { key: 'labs', category: 'Better research', c: 3, items: facility(3) },
  { key: 'energy', category: 'Better energy', c: 2, items: facility(2) },
  { key: 'warship', category: 'A new warship', items: p => CIVS[p].tree.ships.filter(isWarship) },
  { key: 'support', category: 'A new colony ship or transport', items: p => CIVS[p].tree.ships.filter(i => !isWarship(i) && (ITEMS[i].role === 'Colony' || ITEMS[i].role === 'Transport')) },
  { key: 'yard', category: 'A bigger shipyard', items: p => CIVS[p].tree.yards },
  { key: 'defence', category: 'Stronger planetary defences', items: p => CIVS[p].tree.batteries },
  { key: 'building', category: 'A new building', items: p => CIVS[p].tree.buildings }
];
const RESEARCHED = (S: State, p: number, i: number) => ITEMS[i].tech.every((v, f) => S.empires[p].level[f] >= v);

/** Research points still needed in each field to make a design possible. */
function missing(S: State, p: number, i: number): number[] {
  const E = S.empires[p];
  return FIELDS.map((_, f) => {
    const cost: number[] = G.research[f].cost, want = Math.min(ITEMS[i].tech[f], cost.length - 1);
    let n = 0;
    for (let l = E.level[f] + 1; l <= want; l++) n += cost[l];
    return want > E.level[f] ? Math.max(1, n - E.res[f]) : 0;
  });
}
/** Shares that fill the missing fields at the same time, adding to 100. */
function split(points: number[]): number[] {
  const total = points.reduce((a, b) => a + b, 0);
  const exact = points.map(n => n * 100 / total), whole = exact.map((v, k) => points[k] ? Math.max(1, Math.floor(v)) : 0);
  let left = 100 - whole.reduce((a, b) => a + b, 0);
  const order = exact.map((v, k) => [v - Math.floor(v), k]).filter(([, k]) => points[k]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let j = 0; left > 0; j++, left--) whole[order[j % order.length][1]]++;
  while (left < 0) { whole[whole.indexOf(Math.max(...whole))]--; left++; }
  return whole;
}
/** The nearest design of a kind that is not yet possible, and the shares that would reach it soonest. */
export function goalFor(S: State, p: number, key: string): { item: number; sliders: number[]; points: number } | null {
  const t = TARGETS.find(x => x.key === key);
  if (!t) return null;
  const tree = t.items(p);
  let list = tree.filter(i => !RESEARCHED(S, p, i));
  // structures go up a tier at a time
  if (t.c !== undefined) list = list.filter(i => tree.indexOf(i) > bestTier(S, p, t.c!)).slice(0, 1);
  let best: { item: number; sliders: number[]; points: number } | null = null;
  for (const i of list) {
    const need = missing(S, p, i), points = need.reduce((a, b) => a + b, 0);
    if (points && (!best || points < best.points)) best = { item: i, sliders: split(need), points };
  }
  return best;
}
export const reached = (S: State, p: number, item: number) => RESEARCHED(S, p, item);
export const designName = (p: number, i: number) => ITEMS[i].kind === 'ship' ? `${className(p, i)} (${ITEMS[i].type})` : ITEMS[i].name;

export function researchGoals(S: State, player: number, active: string | null): ResearchGoal[] {
  const points = techView(S, player, []).points, E = S.empires[player];
  return TARGETS.flatMap(t => {
    const g = goalFor(S, player, t.key);
    if (!g) return [];
    const needs = FIELDS.flatMap((name, f) => ITEMS[g.item].tech[f] > E.level[f] ? [`${name} ${ITEMS[g.item].tech[f]}`] : []);
    return [{ key: t.key, category: t.category, what: designName(player, g.item), needs: needs.join(', '), turns: points > 0 ? Math.max(1, Math.ceil(g.points / points)) : null, active: active === t.key, sliders: g.sliders }];
  }).sort((a, b) => (a.turns ?? 1e9) - (b.turns ?? 1e9));
}

// ---- the first turns

export type StepState = { done: string[]; off: boolean };
/** Steps once done stay done. */
export function firstSteps(S: State, player: number, numbers: Numbers, goal: string | null, state: StepState): FirstSteps {
  const seen = sight(S, player), E = S.empires[player], mine = own(S, player);
  const home = mine.find(s => s.home === player) ?? mine[0];
  const forces = S.fleets.filter(f => f.owner === player && f.ships.length);
  const scout = forces.find(f => f.ships.some(s => ITEMS[s.d].role === 'Scout'));
  const settler = forces.find(f => hasRole(f, 'Colony'));
  const force = (f: Fleet | undefined): BriefAct | undefined => f && { label: `Open ${forceName(S, f, numbers)}`, do: 'force', id: f.id, cell: cell(S, f.x, f.y) };
  const list: [string, string, string, boolean, BriefAct | undefined][] = [
    ['scout', 'Send a scout out', 'Tap a sector far from home. What it sees stays on your map.', !!scout?.order || forces.some(f => home && (f.x !== home.x || f.y !== home.y)), force(scout)],
    ['settle', 'Settle a new world', 'Your colony ship can list the best worlds it knows of.', mine.length > 1 || forces.some(f => f.order?.t === 'colonize'), force(settler)],
    // a governor runs the capital at the start, so only the player's own choice counts (the host records it)
    ['build', `Decide what ${home?.name ?? 'your capital'} builds`, 'A governor runs it now. Add an item yourself, or choose its focus.', false, home && { label: `Open ${home.name}`, do: 'open', cell: at(S, home) }],
    ['research', 'Choose a research goal', 'Pick what you want next and the sliders follow.', !!goal || new Set(E.sliders).size > 2, { label: 'Open Research', do: 'screen', screen: 'technology' }],
    ['meet', 'Meet a neighbor', 'Scouting finds them.', S.empires.some(o => o.id !== player && status(S, player, o.id)) || S.minors.some((_, i) => status(S, player, NE + i)), undefined],
    // the host records the offer or gift
    ['offer', 'Make an approach', 'Send an offer or a gift to someone you have met.', false, { label: 'Open Diplomacy', do: 'screen', screen: 'diplomacy' }]
  ];
  for (const [key, , , done] of list) if (done && !state.done.includes(key)) state.done.push(key);
  let near = 0;
  if (home) for (const s of S.systems) if (s !== home && !seen.seen[at(S, s)] && !E.charted[at(S, s)] && cheb(s.x, s.y, home.x, home.y) <= 6) near++;
  return {
    off: state.off,
    intro: `You lead the ${CIVS[player].name}${home ? `, from ${home.name}` : ''}. ${near ? `${plural(near, 'star')} nearby ${near === 1 ? 'has' : 'have'} not been visited.` : ''} Others are out there.`,
    steps: list.map(([key, label, hint, , act]) => ({ key, label, hint, done: state.done.includes(key), act }))
  };
}
