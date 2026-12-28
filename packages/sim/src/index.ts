export { newGame, startWorth, inShape } from './galaxy.ts';
export type { NewGame } from './galaxy.ts';
import { R } from './data.ts';
/** The choices of the setup screen, with each difficulty's AI bonus and each Civilization Level's start. */
export const SETUP = R.setup;
export { score } from './victory.ts';
export { resolveTurn, previewBattles, allAiOrders } from './turn.ts';
export { startBattle, playerBattles, nextBattle, replayBattle, stepBattle, hailBattle, battleView, battleOrdersLegal, autoOrders, forecast, attackOutlook } from './combat.ts';
export type { BattleState, BattleForecast, PlayedBattle, AttackReport, AttackOutlook } from './combat.ts';
export type { BattleOrders, Choice, BOrder, BEvent } from './battle.ts';
export { aiOrders } from './ai.ts';
export { intelChance, empireStatus } from './intel.ts';
export { judge, aims, sympathy, sympathyWord } from './diplomacy.ts';
export { EVENTS } from './events.ts';
export { legal } from './orders.ts';
export { tradeRoutes } from './economy.ts';
export { check, hash } from './check.ts';
export { fight, result as battleResult, makeShip, autoPolicy, fixedPolicy, allowed, ORDERS, hasScout } from './battle.ts';
export type { State, Order, System, Fleet, QItem } from './types.ts';
