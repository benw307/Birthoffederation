// resolveTurn is the only way a game advances (rules section 11).
import { NE } from './data.ts';
import { apply, legal } from './orders.ts';
import { governorOrders, toBuy } from './governor.ts';
import { movementPhase, look } from './movement.ts';
import { battlePhase, invasionPhase, playerBattles } from './combat.ts';
import type { PlayedBattle, AttackReport } from './combat.ts';
import { foodPhase, productionPhase, tradePhase, researchPhase, upgradePhase } from './economy.ts';
import { moralePhase, unrestPhase } from './morale.ts';
import { diplomacyPhase } from './diplomacy.ts';
import { victoryPhase } from './victory.ts';
import { intelligencePhase } from './intel.ts';
import { eventsPhase } from './events.ts';
import { aiOrders } from './ai.ts';
import type { Gains } from './economy.ts';
import { status, WAR, buyCost } from './state.ts';
import type { Out } from './state.ts';
import type { State, Order } from './types.ts';

/** A won game stands still until a player chooses to play on. */
const over = (S: State, ordersByEmpire: (Order[] | undefined)[]) =>
  !!S.winner && !S.playOn && !ordersByEmpire.some((list, e) => list?.some(o => o.t === 'continue' && legal(S, e, o)));

/** Turn steps 1 and 2: orders, then movement. */
function openTurn(S: State, ordersByEmpire: (Order[] | undefined)[]) {
  S.log = [];
  for (const s of S.systems) if (s.causes.length) s.causes = [];
  // 1. orders, then governors for systems left to them
  // The players' orders go first, so what the screen showed while they were given (new task force ids included) is what happens.
  const first = [...S.humans, ...Array.from({ length: NE }, (_, e) => e).filter(e => !S.humans.includes(e))];
  for (const e of first) for (const o of ordersByEmpire[e] ?? []) if (!apply(S, e, o) && !(o.t === 'continue' && S.playOn)) {
    // two empires may declare war in the same turn: the later one's war, gift or offer is overtaken, not refused
    if (!((o.t === 'war' || o.t === 'gift' || o.t === 'propose') && status(S, e, o.to) === WAR)) S.stats.rejected++;
  }
  for (const s of S.systems) if (s.focus && s.owner >= 0) for (const o of governorOrders(S, s)) if (!apply(S, s.owner, o)) S.stats.rejected++;
  // governors allowed to spend finish builds with what lies above the reserve
  for (const E of S.empires) if (E.alive && E.reserve !== undefined) for (const s of toBuy(S, E.id)) {
    const cost = buyCost(S, s);
    // what cannot be bought now (no refinery, no power at the yard, not enough above the reserve) is simply left
    if (cost <= 0 || E.credits - cost < E.reserve || !apply(S, E.id, { t: 'buy', sys: s.id })) continue;
    S.log.push({ e: E.id, k: 'spent', at: s.id, ev: String(cost) });
  }
  // 2. movement
  movementPhase(S);
  look(S);
}

/**
 * The battles the human players will face if the turn is resolved with these orders. `state` is a copy taken
 * after movement: pass it to startBattle, step the battle, and hand the result to resolveTurn.
 */
export function previewBattles(S: State, ordersByEmpire: (Order[] | undefined)[]): { state: State; battles: { sector: number; powers: [number, number]; watch?: true }[] } {
  const state = structuredClone(S);
  const done = over(state, ordersByEmpire);
  if (!done) {
    state.blocks = state.blocks.filter(b => b.until > state.turn);
    // copied, so nothing the preview does can reach the orders the turn is later resolved with
    openTurn(state, structuredClone(ordersByEmpire));
  }
  return { state, battles: done ? [] : playerBattles(state) };
}

/**
 * Advances the game one turn, in place, and returns it. Orders are indexed by empire. `battles` holds the
 * battles the players fought themselves; any other battle is auto-resolved. `reports` is filled with what each
 * Attack System order did.
 */
export function resolveTurn(S: State, ordersByEmpire: (Order[] | undefined)[], opts: { battles?: PlayedBattle[]; reports?: AttackReport[] } = {}): State {
  if (over(S, ordersByEmpire)) return S;
  S.blocks = S.blocks.filter(b => b.until > S.turn);
  openTurn(S, ordersByEmpire);
  // 3-4. battles, invasions
  battlePhase(S, opts.battles);
  invasionPhase(S, opts.reports);
  // 5-7. population and food, production and maintenance, trade
  foodPhase(S);
  const outs = new Map<number, Out>();
  const gains: Gains = new Map();
  productionPhase(S, outs, gains);
  tradePhase(S, outs, gains);
  // 8. morale
  const targets = new Map<number, number>(), wide: number[] = Array(NE).fill(0);
  for (const s of S.systems) {
    const o = outs.get(s.id);
    if (!o || s.owner < 0) continue;
    if (o.bonus.Morale) targets.set(s.id, o.bonus.Morale);
    if (o.bonus.MoraleEmpireWide && s.owner < NE) wide[s.owner] += o.bonus.MoraleEmpireWide;
  }
  moralePhase(S, targets, wide);
  unrestPhase(S, gains);
  // 9. research
  researchPhase(S, outs);
  upgradePhase(S);
  // 10. intelligence, 11. diplomacy, 12. events
  intelligencePhase(S, outs);
  diplomacyPhase(S);
  eventsPhase(S);
  look(S);
  victoryPhase(S);
  S.turn++;
  return S;
}

/** Orders for every computer empire. */
export function allAiOrders(S: State): Order[][] {
  return Array.from({ length: NE }, (_, e) => S.humans.includes(e) ? [] : aiOrders(S, e));
}
