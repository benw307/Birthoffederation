import { ITEMS, NE, R } from './data.ts';
import { fleetPower, setOwner, status, ALLIANCE, NEUTRAL } from './state.ts';
import { regard } from './diplomacy.ts';
import type { State } from './types.ts';

export function score(S: State, e: number): number {
  let pop = 0, systems = 0;
  for (const s of S.systems) if (s.owner === e) { pop += s.pop; systems++; }
  const E = S.empires[e];
  return Math.floor(pop / 10) + systems * 20 + E.level.reduce((a, b) => a + b, 0) * 10 + Math.floor(E.credits / 100) + S.minors.filter(m => m.member === e).length * 50;
}

export function victoryPhase(S: State) {
  const v = R.victory;
  for (const E of S.empires) {
    if (!E.alive) continue;
    if (!S.systems.some(s => s.owner === E.id) && !S.fleets.some(f => f.owner === E.id && f.ships.some(x => ITEMS[x.d].role === 'Colony'))) {
      E.alive = false;
      S.fleets = S.fleets.filter(f => f.owner !== E.id);
      S.outposts = S.outposts.filter(o => o.owner !== E.id);
      S.proposals = S.proposals.filter(p => p.from !== E.id && p.to !== E.id);
      S.supplyVer++;
      S.log.push({ e: E.id, k: 'eliminated', at: -1 });
    }
  }
  if (S.winner) return;
  const alive = S.empires.filter(e => e.alive);
  const win = (empire: number, how: string) => { S.winner = { empire, how, turn: S.turn }; };
  if (alive.length === 1) return win(alive[0].id, 'conquest');
  let total = 0;
  const pop: number[] = Array(NE).fill(0);
  for (const s of S.systems) { total += s.pop; if (s.owner >= 0 && s.owner < NE) pop[s.owner] += s.pop; }
  for (const E of alive) {
    E.popStreak = pop[E.id] * 100 >= total * v.popPct ? E.popStreak + 1 : 0;
    if (E.popStreak >= v.popTurns) return win(E.id, 'conquest');
  }
  for (const E of alive) {
    if (!alive.every(o => o === E || status(S, E.id, o.id) === ALLIANCE)) continue;
    const minors = S.minors.filter(m => !m.subjugated);
    if (minors.length && minors.filter(m => m.member === E.id).length * 2 >= minors.length) return win(E.id, 'alliance');
  }
  // surrender: a hopelessly weak AI empire joins its most trusted neighbour
  // population counts for more here than in war planning: a large realm is not hopeless just because it has few ships
  const pop2 = (e: number) => S.systems.reduce((a, s) => a + (s.owner === e ? s.pop : 0), 0);
  const power = alive.map(e => S.fleets.reduce((a, f) => a + (f.owner === e.id ? fleetPower(S, f) : 0), 0) + Math.floor(pop2(e.id) / v.surrenderPopDivisor)), top = Math.max(...power);
  alive.forEach((E, i) => {
    E.weakStreak = power[i] * 100 < top * v.surrenderPct ? E.weakStreak + 1 : 0;
    if (E.weakStreak < v.surrenderTurns || S.humans.includes(E.id) || alive.length < 3) return;
    // the most trusted neighbour it has met and is not fighting (rules section 12)
    const host = alive.filter(o => o !== E && o.alive && status(S, E.id, o.id) >= NEUTRAL).sort((a, b) => regard(S, E.id, b.id) - regard(S, E.id, a.id) || a.id - b.id)[0];
    if (!host) return;
    for (const s of S.systems) if (s.owner === E.id) { setOwner(S, s, host.id); s.focus = 'industry'; }
    for (const f of S.fleets) if (f.owner === E.id) { f.owner = host.id; f.order = null; }
    for (const o of S.outposts) if (o.owner === E.id) o.owner = host.id;
    E.alive = false; S.supplyVer++;
    S.log.push({ e: E.id, k: 'surrender', at: -1 });
  });
  if (S.turn >= S.turnLimit) {
    const best = S.empires.filter(e => e.alive).map(e => [e.id, score(S, e.id)]).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    win(best[0], 'score');
  }
}
