import { ITEMS, R, TAB, NC, NE } from './data.ts';
import { bestTier, canQueue, cheb, civIndex, civOf, isEmpire, moraleBase, moraleLabel, output, setOwner, trimWorkers, raceAt, severTies } from './state.ts';
import { rng, mix } from './rng.ts';
import type { Rand } from './rng.ts';
import type { Gains } from './economy.ts';
import type { State, System, Power } from './types.ts';

export function shift(sys: System, cause: string, delta: number) {
  if (!delta) return;
  sys.morale = Math.max(R.morale.min, Math.min(R.morale.max, sys.morale + delta));
  sys.causes.push([cause, delta]);
}
/** An event that moves morale in every system of an empire, by its MoraleEventResults column. */
export function event(S: State, p: Power, kind: string, extra = 0) {
  if (!isEmpire(p)) return;
  const d = (TAB.moraleEvents[p][kind] ?? 0) + extra;
  if (d) for (const s of S.systems) if (s.owner === p) shift(s, kind, d);
}
/** The hit for losing the capital lands once, until the capital is held again. */
export function loseCapital(S: State, p: Power) {
  if (!isEmpire(p) || S.empires[p].homeLost) return;
  S.empires[p].homeLost = true;
  event(S, p, 'loseHome');
}
/** A revolt only shakes the owner's systems nearby, so one loss cannot bring a whole empire down. */
function revolt(S: State, at: System, p: Power) {
  const d = TAB.moraleEvents[p][R.morale.revoltEvent] ?? 0;
  for (const s of S.systems) if (s.owner === p && cheb(s.x, s.y, at.x, at.y) <= R.morale.revoltRadius) shift(s, 'rebellion', d);
}
export function moralePhase(S: State, targets: Map<number, number>, wide: number[]) {
  for (const s of S.systems) {
    const p = s.owner;
    if (p < 0) continue;
    const civ = civOf(S, p);
    if (isEmpire(p)) {
      const E = S.empires[p];
      if (E.broke) shift(s, 'noCredits', -R.morale.brokePenalty);
      const after = civ.traits.longPeaceTurns;
      if (after && E.peace > after && S.turn % R.morale.longPeaceEvery === 0) shift(s, 'longPeace', -1);
    }
    // Drift applies only in turns where nothing else changed morale.
    if (!s.causes.length) {
      // RULES-GAP: Morale building bonuses raise the level morale drifts toward, rather than adding every turn
      const target = moraleBase(S, p) + ((targets.get(s.id) ?? 0) + (wide[p] ?? 0)) * R.morale.buildingTargetStep;
      const d = Math.max(-civ.moraleDrift, Math.min(civ.moraleDrift, target - s.morale));
      shift(s, 'drift', d);
    }
    if (moraleLabel(s.morale) === 'Rebellious') {
      if (++s.unrest >= R.morale.revoltTurns && isEmpire(p)) {
        // RULES-GAP: a revolted system keeps its people and becomes unowned; it can be invaded back
        // a member or conquered race takes its world back; anyone else's is left to no one
        const race = raceAt(S, s), m = S.minors[race];
        const back = !!m && (m.member === p || m.subjugated);
        setOwner(S, s, back ? NE + race : -1);
        if (back) { m.member = -1; m.subjugated = false; severTies(S, race); }
        s.morale = civ.moraleBase; s.focus = back ? 'defense' : null;
        S.log.push({ e: p, k: 'rebellion', at: s.id });
        revolt(S, s, p);
        if (s.home === civIndex(S, p)) loseCapital(S, p);
      }
    } else s.unrest = 0;
  }
}

const RIOTOUS = ['Rebellious', 'Defiant', 'Disgruntled'], HAPPY = ['Loyal', 'Fanatic'];
/** A riot wrecks facilities and buildings. Shipyards are in orbit and out of a mob's reach. */
function riot(s: System, rand: Rand) {
  for (let n = 0; n < R.morale.unrest.riotStructures; n++) {
    const built = s.built.filter(i => ITEMS[i].kind !== 'yard');
    let k = rand(Math.max(1, s.fac.reduce((a, b) => a + b, 0) + built.length));
    const c = s.fac.findIndex(v => (k -= v) < 0);
    if (c >= 0) { s.fac[c]--; s.work[c] = Math.min(s.work[c], s.fac[c]); }
    else if (k < built.length) { const i = built[k]; s.built = s.built.filter(b => b !== i); s.off = s.off.filter(b => b !== i); }
  }
  trimWorkers(s);
}
/**
 * Riots in unhappy systems and booms in contented ones (rules section 4). Each system rolls its own generator,
 * so no other stream moves. The log gives the morale level that caused the event.
 */
export function unrestPhase(S: State, gains: Gains) {
  const U = R.morale.unrest;
  for (const s of S.systems) {
    if (s.owner < 0 || s.pop <= 0) continue;
    const level = moraleLabel(s.morale), bad = RIOTOUS.includes(level);
    if (!bad && !HAPPY.includes(level)) continue;
    const rand = rng(mix(S.seed, S.turn, 0x0b0e, s.id));
    // countermeasures cut the chance of a riot
    const guard = bad ? output(S, s).bonus.UnrestGuard ?? 0 : 0;
    if (rand(1000) >= Math.floor(U.chancePct * 10 * (100 - guard) / 100)) continue;
    let kind = 'riot';
    if (bad) riot(s, rand);
    else {
      const room: number[] = [];
      for (let c = 0; c < NC; c++) if (canQueue(S, s, { k: 'fac', c })) room.push(c);
      if (rand(2) === 0 && room.length) {
        kind = 'buildingBoom';
        const c = room[rand(room.length)];
        if (!s.fac[c]) s.tier[c] = bestTier(S, s.owner, c);
        s.fac[c]++;
      } else {
        kind = 'economicBoom';
        // the system's credits for this turn are paid a second time
        const extra = gains.get(s.id)?.total ?? 0;
        if (isEmpire(s.owner)) { S.empires[s.owner].credits += extra; S.empires[s.owner].income += extra; }
      }
    }
    S.log.push({ e: s.owner, k: kind, at: s.id, ev: level });
  }
}
