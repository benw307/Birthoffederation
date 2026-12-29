// Balance of AI-only games: who wins, how and when, with a turn limit on (docs/plan.md, Phase 5).
// Usage: node tools/soak/balance.ts [games] [--size=Medium] [--map=Canon] [--victory=Domination] [--limit=240] [--jobs=4] [--first=1] [--out=file.json] [--set=key=value]
// Every game plays without a limit until it is won or reaches --run turns, and notes the score ranking each turn,
// so that the result under any turn limit up to --run can be read from one run (--sweep).
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { newGame, resolveTurn, allAiOrders, score } from '../../packages/sim/src/index.ts';
import { CIVS, G, R } from '../../packages/sim/src/data.ts';

const flag = (name: string) => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const games = Number(process.argv[2]?.startsWith('--') ? 500 : process.argv[2] ?? 500);
const size = flag('size') ?? 'Medium', map = flag('map') ?? R.setup.defaults.map;
const victory = flag('victory') ?? R.setup.defaults.victory;
const limit = Number(flag('limit') ?? R.victory.turnLimit), run = Math.max(limit, Number(flag('run') ?? limit));

// --set=civs.0.traits.researchPct=0 tries a value without touching the data files; repeatable. For finding options.
for (const a of process.argv) if (a.startsWith('--set=')) {
  const [path, value] = a.slice(6).split('='), keys = path.split('.'), last = keys.pop()!;
  keys.reduce((o: any, k) => o[k], G)[last] = JSON.parse(value);
}

type Game = { seed: number; how: string | null; empire: number; turn: number; leaders: number[] };

function play(seed: number): Game {
  const S = newGame({ seed, size, map, victory, turnLimit: 0 });
  // leaders[t] is who would win on score if the limit were turn t
  const leaders: number[] = [-1];
  while (S.turn <= run && !S.winner) {
    resolveTurn(S, allAiOrders(S));
    const alive = S.empires.filter(e => e.alive).map(e => e.id);
    leaders.push(alive.sort((a, b) => score(S, b) - score(S, a) || a - b)[0]);
  }
  const w = S.winner;
  return { seed, how: w?.how ?? null, empire: w?.empire ?? -1, turn: w?.turn ?? run + 1, leaders };
}

function report(all: Game[], at: number) {
  const wins = Array(5).fill(0), how: Record<string, number> = {};
  let by240 = 0;
  for (const g of all) {
    const early = g.how && g.turn <= at;
    const empire = early ? g.empire : g.leaders[Math.min(at, g.leaders.length - 1)], path = early ? g.how! : 'score';
    wins[empire]++; how[path] = (how[path] ?? 0) + 1;
    if ((early ? g.turn : at) <= 240) by240++;
  }
  const pct = (n: number) => (100 * n / all.length).toFixed(1);
  console.log(`limit ${at}: ${wins.map((n, e) => `${CIVS[e].short} ${pct(n)}%`).join('  ')}`);
  console.log(`  paths ${Object.entries(how).map(([k, n]) => `${k} ${pct(n)}%`).join('  ')}  |  over by turn 240: ${pct(by240)}%`);
}

if (process.argv.includes('--worker')) {
  process.on('message', (seed: number) => process.send!(play(seed)));
} else if (flag('read')) {
  const all: Game[] = JSON.parse(readFileSync(flag('read')!, 'utf8'));
  for (const at of (flag('sweep') ?? String(limit)).split(',').map(Number)) report(all, at);
} else {
  const first = Number(flag('first') ?? 1), jobs = Number(flag('jobs') ?? availableParallelism());
  const all: Game[] = [];
  let next = first;
  const t0 = Date.now();
  await Promise.all(Array.from({ length: Math.min(jobs, games) }, () => new Promise<void>((done, fail) => {
    const child = spawn(process.execPath, [...process.argv.slice(1), '--worker'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    const give = () => { if (next < first + games) child.send(next++); else { child.disconnect(); done(); } };
    child.on('message', (g: Game) => { all.push(g); if (all.length % 50 === 0) console.log(`${all.length} games, ${Math.round((Date.now() - t0) / 1000)} s`); give(); });
    child.on('error', fail);
    give();
  })));
  all.sort((a, b) => a.seed - b.seed);
  if (flag('out')) writeFileSync(flag('out')!, JSON.stringify(all));
  console.log(`${games} ${size} games, map ${map}, ${victory}, seeds ${first}-${first + games - 1}`);
  report(all, limit);
}
