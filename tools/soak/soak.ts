// AI-only games with timing. Usage: node tools/soak/soak.ts [seed] [size] [turns] [csv] [--full-caps] [--refill]
// --full-caps starts the map full (speed gate, part one): every habitable system colonized, every empire at
// its fleet limit and at war. Its gate is the ratio; a normal game is held to the absolute targets.
// --refill restores full caps just before each measured window (turns 41 and 281). Wars shrink the load over a
// long game, which would flatter the ratio; with --refill both windows carry the same load.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { setFlagsFromString, getHeapStatistics } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { newGame, resolveTurn, allAiOrders, check, hash } from '../../packages/sim/src/index.ts';
import { fullCaps, assign } from './fullCaps.ts';

setFlagsFromString('--expose-gc');
const gc = runInNewContext('gc') as () => void;
const args = process.argv.slice(2).filter(a => !a.startsWith('--')), full = process.argv.includes('--full-caps'), refill = process.argv.includes('--refill');
const seed = Number(args[0] ?? 1), size = args[1] ?? 'Large', turns = Number(args[2] ?? 300);
const csv = args[3] ?? `soak-${size}-${seed}${full ? refill ? '-refill' : '-full' : ''}.csv`;

// warm the compiler on a throwaway game, so early turns are not slowed and do not flatter the ratio
{ const w = newGame({ seed: seed + 1000, size, turnLimit: turns + 100 }); for (let t = 0; t < 150; t++) resolveTurn(w, allAiOrders(w)); }

const S = newGame({ seed, size, turnLimit: turns + 1 });
const plan = full ? assign(S) : [];
if (full) fullCaps(S, plan);
let wins = 0;
/** The AI's orders, playing on past a win so that turn 300 is measured. */
const orders = () => {
  const all = allAiOrders(S);
  if (S.winner && !S.playOn) all[S.empires.findIndex(E => E.alive)].push({ t: 'continue' });
  return all;
};
const ms: number[] = [], rows = ['turn,ms,systems_owned,fleets,ships,battles'];
let heap100 = 0, failed = 0;
const mb = () => { gc(); return Math.round(getHeapStatistics().used_heap_size / 1048576); };
const load: number[][] = [];
for (let t = 1; t <= turns; t++) {
  if (full && refill && (t === 41 || t === 281)) fullCaps(S, plan);
  const t0 = performance.now();
  resolveTurn(S, orders());
  ms.push(performance.now() - t0);
  // each full-caps refill starts over, so later wins are counted too
  if (full && S.winner && !S.playOn) wins++;
  load.push([S.systems.filter(s => s.owner >= 0).length, S.fleets.reduce((a, f) => a + f.ships.length, 0)]);
  const bad = check(S);
  if (bad.length && !failed++) console.log('invariant broken at turn', t, bad.slice(0, 5));
  rows.push([t, ms[t - 1].toFixed(3), S.systems.filter(s => s.owner >= 0 && s.owner < 5).length, S.fleets.length, S.fleets.reduce((a, f) => a + f.ships.length, 0), S.stats.battles].join(','));
  if (t === 100) heap100 = mb();
}
writeFileSync(csv, rows.join('\n') + '\n');
const pick = (from: number, to: number) => ms.slice(from - 1, to).sort((a, b) => a - b);
const q = (a: number[], p: number) => a.length ? a[Math.min(a.length - 1, Math.ceil(a.length * p) - 1)] : NaN;
const early = pick(41, 60), late = pick(281, 300);
const ratio = q(late, 0.95) / q(early, 0.95);
const json = JSON.stringify(S);
const mean = (from: number, to: number, i: number) => { const a = load.slice(from - 1, to); return a.length ? Math.round(a.reduce((n, r) => n + r[i], 0) / a.length) : 0; };
const f = (n: number) => Number.isNaN(n) ? 'n/a' : n.toFixed(2);
console.log(`seed ${seed} ${size}: played ${ms.length} turns, invariant failures ${failed}, hash ${hash(S)}`);
console.log(`  turns 41-60   median ${f(q(early, 0.5))} ms  p95 ${f(q(early, 0.95))} ms`);
console.log(`  turns 281-300 median ${f(q(late, 0.5))} ms  p95 ${f(q(late, 0.95))} ms`);
console.log(`  turn 300 / turn 50: median ${f(q(late, 0.5) / q(early, 0.5))}x  p95 ${f(ratio)}x`);
console.log(`  load: turns 41-60 ${mean(41, 60, 0)} owned systems, ${mean(41, 60, 1)} ships; turns 281-300 ${mean(281, 300, 0)} systems, ${mean(281, 300, 1)} ships`);
if (full) console.log(`  full caps gate (p95 ratio <= 2x): ${Number.isNaN(ratio) ? 'NOT MEASURED' : ratio <= 2 ? 'PASS' : 'FAIL'}${wins ? ` (played past ${wins} victory checks)` : ''}`);
else console.log(`  absolute gate, computer (p95 <= 100 ms at turn 50, <= 200 ms at turn 300): ${Number.isNaN(ratio) ? 'NOT MEASURED' : q(early, 0.95) <= 100 && q(late, 0.95) <= 200 ? 'PASS' : 'FAIL'}`);
console.log(`  save ${(json.length / 1024).toFixed(0)} KB json, ${(gzipSync(json).length / 1024).toFixed(0)} KB gzip; heap turn 100 ${heap100} MB, end ${mb()} MB`);
console.log(`  battles ${S.stats.battles}, rejected orders ${S.stats.rejected}`);
console.log(`  systems per empire ${S.empires.map(e => S.systems.filter(s => s.owner === e.id).length).join(' ')}; minor-owned ${S.systems.filter(s => s.owner >= 5).length}; members ${S.minors.filter(m => m.member >= 0).length}`);
console.log(`  research levels ${S.empires.map(e => e.level.join('/')).join('  ')}`);
console.log(`  winner ${S.winner ? `empire ${S.winner.empire} by ${S.winner.how} at turn ${S.winner.turn}` : 'none'}`);
