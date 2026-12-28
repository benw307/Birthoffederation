export { newGame, startWorth } from './galaxy.ts';
export { resolveTurn, previewBattles, allAiOrders } from './turn.ts';
export { startBattle, playerBattles, stepBattle, battleOrdersLegal, autoOrders, forecast } from './combat.ts';
export type { BattleState, BattleOrders, BattleForecast } from './combat.ts';
export { aiOrders } from './ai.ts';
export { legal } from './orders.ts';
export { check, hash } from './check.ts';
export { fight, result as battleResult, makeShip, autoPolicy, fixedPolicy, allowed } from './battle.ts';
export type { State, Order } from './types.ts';
