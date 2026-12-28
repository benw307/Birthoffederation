// A small diagram of each order: our ships are the circle, the enemy the square, the line is the course.
import type { BOrder } from '../../../../packages/worker/src/protocol.ts';

export const ORDER_NAMES: Record<BOrder, string> = { charge: 'Charge', assault: 'Assault', strafe: 'Strafe', flyby: 'Flyby', harry: 'Harry', circle: 'Circle', evade: 'Evade', retreat: 'Retreat', ram: 'Ram', hail: 'Hail' };
export const ORDER_HINTS: Record<BOrder, string> = {
  charge: 'Close in and fire.', assault: 'Fire from medium range.', strafe: 'Fire on close passes, hard to hit.', flyby: 'Fire on medium passes, hard to hit.',
  harry: 'Circle close, firing.', circle: 'Circle at long range, firing.', evade: 'Keep away; recharge shields.', retreat: 'Leave the battle.', ram: 'One ship collides with the enemy.', hail: 'Hold fire and call for peace.'
};
export const ORDER_KEYS: Record<BOrder, string> = { charge: 'c', assault: 'a', strafe: 's', flyby: 'f', harry: 'h', circle: 'k', evade: 'v', retreat: 'm', ram: 't', hail: 'g' };

const PATHS: Record<BOrder, string> = {
  charge: 'M9 12H26M22 8L27 12L22 16',
  assault: 'M9 12H18M14 8L19 12L14 16M22 6V18',
  strafe: 'M9 18Q28 2 42 4M37 1L42 4L38 9',
  flyby: 'M9 20Q28 20 42 14M37 13L42 14L40 19',
  harry: 'M9 12H23M23 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0',
  circle: 'M19 12a11 11 0 1 0 22 0a11 11 0 1 0-22 0',
  evade: 'M16 12L13 6L10 18L5 10M5 15V10H10',
  retreat: 'M20 12H4M9 7L3 12L9 17',
  ram: 'M9 12H27M27 5L30 10M27 19L30 14M22 8L27 12L22 16',
  hail: 'M10 7q5 5 0 10M14 4q8 8 0 16M18 2q10 10 0 20'
};

export function OrderIcon({ order }: { order: BOrder }) {
  return (
    <svg viewBox="0 0 44 24" width="44" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {order === 'retreat' ? <circle cx="24" cy="12" r="3" fill="currentColor" /> : <circle cx={order === 'evade' ? 18 : 5} cy="12" r="3" fill="currentColor" />}
      {order === 'hail' ? null : <rect x="27" y="9" width="6" height="6" />}
      <path d={PATHS[order]} />
    </svg>
  );
}
