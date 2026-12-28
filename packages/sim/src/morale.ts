import { R, TAB } from './data.ts';
import { cheb, civIndex, civOf, isEmpire, moraleLabel, setOwner } from './state.ts';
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
      const target = civ.moraleBase + ((targets.get(s.id) ?? 0) + (wide[p] ?? 0)) * R.morale.buildingTargetStep;
      const d = Math.max(-civ.moraleDrift, Math.min(civ.moraleDrift, target - s.morale));
      shift(s, 'drift', d);
    }
    if (moraleLabel(s.morale) === 'Rebellious') {
      if (++s.unrest >= R.morale.revoltTurns && isEmpire(p)) {
        // RULES-GAP: a revolted system keeps its people and becomes unowned; it can be invaded back
        setOwner(S, s, -1);
        s.morale = civ.moraleBase; s.focus = null;
        S.log.push({ e: p, k: 'rebellion', at: s.id });
        revolt(S, s, p);
        if (s.home === civIndex(S, p)) loseCapital(S, p);
      }
    } else s.unrest = 0;
  }
}
