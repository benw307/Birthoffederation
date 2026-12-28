// AI-only games with timing. Usage: node tools/soak/soak.ts [seed] [size] [turns] [csv]
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { setFlagsFromString, getHeapStatistics } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { newGame, resolveTurn, allAiOrders, check, hash } from '../../packages/sim/src/index.ts';

setFlagsFromString('--expose-gc');
const gc = runInNewContext('gc') as () => void;
const seed = Number(process.argv[2] ?? 1), size = process.argv[3] ?? 'Large', turns = Number(process.argv[4] ?? 300);
const csv = process.argv[5] ?? `soak-${size}-${seed}.csv`;

// warm the compiler on a throwaway game, so early turns are not slowed and do not flatter the ratio
{ const w = newGame({ seed: seed + 1000, size, turnLimit: turns + 100 }); for (let t = 0; t < 150; t++) resolveTurn(w, allAiOrders(w)); }

const S = newGame({ seed, size, turnLimit: turns + 1 });
const ms: number[] = [], rows = ['turn,ms,systems_owned,fleets,ships,battles'];
let heap100 = 0, failed = 0;
const mb = () => { gc(); return Math.round(getHeapStatistics().used_heap_size / 1048576); };
for (let t = 1; t <= turns && !S.winner; t++) {
  const t0 = performance.now();
  resolveTurn(S, allAiOrders(S));
  ms.push(performance.now() - t0);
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
const f = (n: number) => Number.isNaN(n) ? 'n/a' : n.toFixed(2);
console.log(`seed ${seed} ${size}: played ${ms.length} turns, invariant failures ${failed}, hash ${hash(S)}`);
console.log(`  turns 41-60   median ${f(q(early, 0.5))} ms  p95 ${f(q(early, 0.95))} ms`);
console.log(`  turns 281-300 median ${f(q(late, 0.5))} ms  p95 ${f(q(late, 0.95))} ms`);
console.log(`  turn 300 / turn 50: median ${f(q(late, 0.5) / q(early, 0.5))}x  p95 ${f(ratio)}x  speed gate (p95 <= 2x): ${Number.isNaN(ratio) ? 'NOT MEASURED' : ratio <= 2 ? 'PASS' : 'FAIL'}`);
console.log(`  save ${(json.length / 1024).toFixed(0)} KB json, ${(gzipSync(json).length / 1024).toFixed(0)} KB gzip; heap turn 100 ${heap100} MB, end ${mb()} MB`);
console.log(`  battles ${S.stats.battles}, rejected orders ${S.stats.rejected}`);
console.log(`  systems per empire ${S.empires.map(e => S.systems.filter(s => s.owner === e.id).length).join(' ')}; minor-owned ${S.systems.filter(s => s.owner >= 5).length}; members ${S.minors.filter(m => m.member >= 0).length}`);
console.log(`  research levels ${S.empires.map(e => e.level.join('/')).join('  ')}`);
console.log(`  winner ${S.winner ? `empire ${S.winner.empire} by ${S.winner.how} at turn ${S.winner.turn}` : 'none'}`);
