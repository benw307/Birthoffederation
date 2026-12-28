// What one viewer may see of a battle. Everything sent is picked field by field, so the battle's dice state and each
// side's fortune cannot reach the screen. Without a scout the enemy is classes and numbers only (rules section 7),
// and enemy ships still cloaked are not sent at all.
import { ITEMS, TAB } from '../../sim/src/data.ts';
import { allowed, hasScout, isCommand, isStation } from '../../sim/src/battle.ts';
import type { BEvent } from '../../sim/src/battle.ts';
import type { BattleState } from '../../sim/src/combat.ts';
import type { BattleFrame, BattleFx, BattleGroup, BattleShip, PowerView } from './protocol.ts';

const RANKS = ['Green', 'Regular', 'Veteran', 'Elite', 'Legendary'];
export const BANDS = ['Long', 'Medium', 'Close'];

/** Each ship's number within its class on its side, fixed for the whole battle. */
export function numbering(battle: BattleState): Map<number, number> {
  const out = new Map<number, number>();
  for (const side of battle.groups) {
    const count = new Map<string, number>();
    for (const s of side.flatMap(g => g.ships.map(x => ({ ref: x.ref, cls: g.cls }))).sort((a, b) => a.ref - b.ref)) {
      const n = (count.get(s.cls) ?? 0) + 1;
      count.set(s.cls, n);
      out.set(s.ref, n);
    }
  }
  return out;
}

/** `viewer` is the player's side, or -1 for someone watching, who has no scout in the battle. */
export function frameOf(battle: BattleState, viewer: number, numbers: Map<number, number>, powers: PowerView[], seen: BEvent[]): BattleFrame {
  const scout = viewer >= 0 && hasScout(battle, viewer);
  const open = (side: number) => side === viewer || scout;
  const sides = battle.groups.map((groups, s) => ({
    power: powers[s],
    groups: groups.flatMap((g, i): BattleGroup[] => {
      if (!g.ships.length || (g.cloaked && s !== viewer)) return [];
      const living = g.ships.filter(x => x.hull > 0);
      const ships: BattleShip[] = living.map(x => ({
        ref: x.ref, no: numbers.get(x.ref)!,
        ...open(s) && {
          hull: x.hull, maxHull: x.maxHull, shield: x.shield, maxShield: x.maxShield,
          beams: [x.beamN, x.beamD, x.beamR] as [number, number, number], torps: [x.torpN, x.torpD] as [number, number], rank: rankName(x.acc)
        }
      }));
      const d = g.ships[0].d;
      return [{
        i, cls: g.cls, type: g.ships[0].type, art: ITEMS[d].art ?? ITEMS[d].key.toLowerCase(), station: isStation(g), command: isCommand(g), solo: g.parent,
        left: g.left, cloaked: g.cloaked, lost: g.ships.length - living.length, ships,
        ...open(s) && { order: g.order, target: g.target, aim: g.aim, prey: g.prey },
        ...s === viewer && { allowed: allowed(g) }
      }];
    })
  })) as BattleFrame['sides'];
  const shown = sides.map(side => new Map(side.groups.map(g => [g.i, g])));
  const bands: BattleFrame['bands'] = [];
  battle.band.forEach((row, i) => row.forEach((band, j) => { if (shown[0].has(i) && shown[1].has(j)) bands.push([i, j, band]); }));
  return { round: battle.round, done: battle.done, scout, sides, bands, ...narrate(battle, viewer, numbers, powers, seen, shown, open) };
}

// accuracy rises with rank, so a ship's rank can be read back from it
const rankName = (acc: number) => RANKS[Math.max(0, (TAB.accuracy as number[]).indexOf(acc))];

/** The Tactical Events lines and the shots to animate. */
function narrate(battle: BattleState, viewer: number, numbers: Map<number, number>, powers: PowerView[], seen: BEvent[], shown: Map<number, BattleGroup>[], open: (side: number) => boolean) {
  const log: string[] = [], fx: BattleFx[] = [];
  const who = (side: number) => side === viewer ? 'Our' : powers[side].short;
  const ships = new Map<number, string>(), sideOf = new Map<number, number>();
  battle.groups.forEach((groups, s) => groups.forEach(g => g.ships.forEach(x => { ships.set(x.ref, `${who(s)} ${g.cls} ${numbers.get(x.ref)}`); sideOf.set(x.ref, s); })));
  const group = (side: number, i: number) => `${who(side)} ${battle.groups[side][i].cls}`;
  // one line for each pair of firer and target, in the order the shots landed
  type Volley = { from: number; to: number; side: number; beams: number; torps: number; shield: number; hull: number };
  const volleys = new Map<string, Volley>();
  const lines: (string | Volley)[] = [];
  const spotted = new Set<number>(), dead: number[] = [];
  const range = new Map<string, string>();
  for (const e of seen) {
    switch (e.k) {
      case 'uncloak': if (shown[e.side].has(e.group)) lines.push(`${group(e.side, e.group)} uncloaks.`); break;
      case 'range': {
        if (!shown[0].has(e.a) || !shown[1].has(e.b)) break;
        const key = `${battle.groups[0][e.a].cls}/${battle.groups[1][e.b].cls}`;
        range.set(key, `${group(0, e.a)} and ${group(1, e.b)} ${e.closer ? 'close' : 'open'} to ${BANDS[e.band]} range.`);
        break;
      }
      case 'hit': case 'ram': {
        const torp = e.k === 'hit' && e.torp;
        fx.push({ k: e.k === 'ram' ? 'ram' : torp ? 'torp' : 'beam', from: e.from, to: e.to, shield: e.shield > 0, hull: e.hull > 0 });
        if (e.k === 'ram') { lines.push(`${ships.get(e.from)} rams ${ships.get(e.to)}${open(e.side) ? `: ${e.shield} to shields, ${e.hull} to hull` : ''}.`); break; }
        const key = `${e.from}:${e.to}`;
        let v = volleys.get(key);
        if (!v) { v = { from: e.from, to: e.to, side: e.side, beams: 0, torps: 0, shield: 0, hull: 0 }; volleys.set(key, v); lines.push(v); }
        if (torp) v.torps++; else v.beams++;
        v.shield += e.shield; v.hull += e.hull;
        break;
      }
      case 'miss': lines.push(`${ships.get(e.from)} fires at ${ships.get(e.to)} and misses.`); break;
      case 'kill': if (!spotted.has(e.ship)) { spotted.add(e.ship); dead.push(e.ship); fx.push({ k: 'kill', from: e.ship, to: e.ship, shield: false, hull: false }); lines.push(`${ships.get(e.ship)} is destroyed.`); } break;
      case 'left': if (shown[e.side].has(e.group)) lines.push(`${group(e.side, e.group)} leaves the battle.`); break;
      case 'hail': lines.push('Every side calls on open hailing frequencies. The fighting stops.'); break;
    }
  }
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : word === 'torpedo' ? 'es' : 's'}`;
  log.push(...range.values());
  for (const l of lines) {
    if (typeof l === 'string') { log.push(l); continue; }
    const what = [l.beams ? plural(l.beams, 'beam') : '', l.torps ? plural(l.torps, 'torpedo') : ''].filter(Boolean).join(', ');
    log.push(`${ships.get(l.from)} hits ${ships.get(l.to)} with ${what}${open(l.side) ? `: ${l.shield} to shields, ${l.hull} to hull` : ''}.`);
  }
  return { log, fx };
}
