import { ITEMS, NE, R } from './data.ts';
import { status, ALLIANCE } from './state.ts';
import type { State } from './types.ts';

export function score(S: State, e: number): number {
  const w = R.victory.score;
  let pop = 0, systems = 0;
  for (const s of S.systems) if (s.owner === e) { pop += s.pop; systems++; }
  const E = S.empires[e];
  return Math.floor(pop / w.popDivisor) + systems * w.system + E.level.reduce((a, b) => a + b, 0) * w.level
    + Math.floor(E.credits / w.creditDivisor) + S.minors.filter(m => m.member === e).length * w.member;
}

const best = (S: State, list: number[]) => [...list].sort((a, b) => score(S, b) - score(S, a) || a - b)[0];

/** Who has met the victory condition chosen at setup, and who shares it (rules section 12). */
function victor(S: State, alive: number[]): { empire: number; how: string; allies: number[] } | null {
  const v = R.victory;
  const won = (empire: number, how: string, allies: number[] = []) => ({ empire, how, allies });
  const allies = (e: number) => alive.filter(o => o !== e && status(S, e, o) === ALLIANCE);
  if (alive.length === 1) return won(alive[0], 'conquest');
  if (S.setup.victory === 'Vendetta') {
    const done = alive.filter(e => R.empires[e].mortalEnemies.every((k: string) => !S.empires[R.empires.findIndex((x: { key: string }) => x.key === k)].alive));
    if (done.length) { const e = best(S, done); return won(e, 'vendetta', allies(e)); }
    return null;
  }
  let total = 0, inhabited = 0;
  const pop: number[] = Array(NE).fill(0), systems: number[] = Array(NE).fill(0);
  for (const s of S.systems) {
    if (s.pop <= 0) continue;
    total += s.pop; inhabited++;
    if (s.owner >= 0 && s.owner < NE) { pop[s.owner] += s.pop; systems[s.owner]++; }
  }
  const holds = (list: number[], popPct: number, systemsPct: number) =>
    list.reduce((a, e) => a + pop[e], 0) * 100 >= total * popPct && list.reduce((a, e) => a + systems[e], 0) * 100 >= inhabited * systemsPct;
  for (const e of alive) if (holds([e], v.popPct, v.systemsPct)) return won(e, 'domination');
  // two allies need more between them, and share the win
  for (const a of alive) for (const b of allies(a)) if (holds([a, b], v.allyPct, v.allyPct)) {
    const e = best(S, [a, b]);
    return won(e, 'alliance', [e === a ? b : a]);
  }
  return null;
}

/** Those who had met an empire that is gone hear of it, and stop spending intelligence on it. */
function gone(S: State, dead: number) {
  for (const E of S.empires) {
    if (!E.alive || E.id === dead) continue;
    if (status(S, E.id, dead)) S.log.push({ e: E.id, k: 'fell', at: -1, who: dead });
    // the share goes back to internal security
    const freed = E.ops.reduce((a, o) => a + (o.to === dead ? o.weight : 0), 0);
    if (!freed) continue;
    E.ops = E.ops.filter(o => o.to !== dead);
    E.security += freed;
  }
}

export function victoryPhase(S: State) {
  for (const E of S.empires) {
    if (!E.alive) continue;
    if (!S.systems.some(s => s.owner === E.id) && !S.fleets.some(f => f.owner === E.id && f.ships.some(x => ITEMS[x.d].role === 'Colony'))) {
      E.alive = false;
      S.fleets = S.fleets.filter(f => f.owner !== E.id);
      S.outposts = S.outposts.filter(o => o.owner !== E.id);
      S.proposals = S.proposals.filter(p => p.from !== E.id && p.to !== E.id);
      S.supplyVer++;
      S.log.push({ e: E.id, k: 'eliminated', at: -1 });
      gone(S, E.id);
    }
  }
  // a game played on past its end keeps its first winner
  if (S.winner) return;
  const living = S.empires.filter(e => e.alive).map(e => e.id);
  let w = victor(S, living);
  if (!w && S.turnLimit && S.turn >= S.turnLimit) w = { empire: best(S, living), how: 'score', allies: [] };
  if (w) S.winner = { empire: w.empire, how: w.how, turn: S.turn, ...(w.allies.length ? { allies: w.allies } : {}) };
}
