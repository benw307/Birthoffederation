// resolveTurn is the only way a game advances (rules section 11).
import { NE } from './data.ts';
import { apply } from './orders.ts';
import { governorOrders } from './governor.ts';
import { movementPhase, look } from './movement.ts';
import { battlePhase, invasionPhase } from './combat.ts';
import { foodPhase, productionPhase, tradePhase, researchPhase } from './economy.ts';
import { moralePhase } from './morale.ts';
import { diplomacyPhase } from './diplomacy.ts';
import { victoryPhase } from './victory.ts';
import { aiOrders } from './ai.ts';
import type { Out } from './state.ts';
import type { State, Order } from './types.ts';

/** Advances the game one turn, in place, and returns it. Orders are indexed by empire. */
export function resolveTurn(S: State, ordersByEmpire: (Order[] | undefined)[]): State {
  if (S.winner) return S;
  S.log = [];
  for (const s of S.systems) if (s.causes.length) s.causes = [];
  // 1. orders, then governors for systems left to them
  for (let e = 0; e < NE; e++) for (const o of ordersByEmpire[e] ?? []) if (!apply(S, e, o)) S.stats.rejected++;
  for (const s of S.systems) if (s.focus && s.owner >= 0) for (const o of governorOrders(S, s)) apply(S, s.owner, o);
  // 2-4. movement, battles, invasions
  movementPhase(S);
  look(S);
  battlePhase(S);
  invasionPhase(S);
  // 5-7. population and food, production and maintenance, trade
  foodPhase(S);
  const outs = new Map<number, Out>();
  productionPhase(S, outs);
  tradePhase(S, outs);
  // 8. morale
  const targets = new Map<number, number>(), wide: number[] = Array(NE).fill(0);
  for (const s of S.systems) {
    const o = outs.get(s.id);
    if (!o || s.owner < 0) continue;
    if (o.bonus.Morale) targets.set(s.id, o.bonus.Morale);
    if (o.bonus.MoraleEmpireWide && s.owner < NE) wide[s.owner] += o.bonus.MoraleEmpireWide;
  }
  moralePhase(S, targets, wide);
  // 9. research
  researchPhase(S, outs);
  // LATER: 10. intelligence
  diplomacyPhase(S);
  // LATER: 12. events from turn 20, using S.rand.events
  look(S);
  victoryPhase(S);
  S.turn++;
  return S;
}

/** Orders for every computer empire. */
export function allAiOrders(S: State): Order[][] {
  return Array.from({ length: NE }, (_, e) => S.humans.includes(e) ? [] : aiOrders(S, e));
}
