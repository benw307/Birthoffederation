// Plays many AI-only games and checks every turn: no crash, invariants hold, every order passes legal().
// Usage: node tools/soak/games.ts [first] [last] [turns]. Odd seeds are Small maps, even seeds Medium, and the
// seeds cycle the galaxy shapes, victory conditions, civilization levels, difficulties and minor race amounts.
// A game that is won is played on, so that each one reaches the last turn.
import { newGame, resolveTurn, allAiOrders, check, hash } from '../../packages/sim/src/index.ts';
import { apply } from '../../packages/sim/src/orders.ts';
import { governorOrders } from '../../packages/sim/src/governor.ts';
import { NE, R } from '../../packages/sim/src/data.ts';

const names = (o: object) => Object.keys(o);
const SHAPES = names(R.setup.shapes), LEVELS = names(R.setup.levels), HARDNESS = names(R.setup.difficulty), MINORS = names(R.setup.minorRaces);
const wins: string[] = [];

const [first = 1, last = 100, turns = 300] = process.argv.slice(2).filter(a => !a.startsWith('--')).map(Number);
let ai = 0, governor = 0, illegal = 0, broken = 0, crashed = 0, reached = 0, battles = 0, won = 0;
const hashes: string[] = [];
for (let seed = first; seed <= last; seed++) {
  const size = seed % 2 ? 'Small' : 'Medium';
  try {
    const k = seed - 1;
    const setup = {
      shape: SHAPES[(k >> 1) % SHAPES.length], victory: R.setup.victory[(k >> 3) % 2], level: LEVELS[k % LEVELS.length],
      difficulty: HARDNESS[Math.floor(k / 5) % HARDNESS.length], minorRaces: MINORS[MINORS.length - 1 - (Math.floor(k / 7) % MINORS.length)]
    };
    const S = newGame({ seed, size, turnLimit: turns + 1, ...setup });
    let decided = false, bad = false;
    while (S.turn <= turns && !bad) {
      const orders = allAiOrders(S);
      if (S.winner && !S.playOn) orders[S.empires.findIndex(E => E.alive)].push({ t: 'continue' });
      // each empire chose from the same position, so its orders are checked in order against that position
      for (let e = 0; e < NE; e++) {
        const seen = structuredClone(S);
        for (const o of orders[e]) { ai++; if (!apply(seen, e, o)) { illegal++; console.log(`seed ${seed} turn ${S.turn} empire ${e}: ${JSON.stringify(o)}`); } }
      }
      // governors act after all the empires, as in resolveTurn
      const after = structuredClone(S);
      for (let e = 0; e < NE; e++) for (const o of orders[e]) apply(after, e, o);
      for (const s of after.systems) if (s.focus && s.owner >= 0) for (const o of governorOrders(after, s)) { governor++; if (!apply(after, s.owner, o)) { illegal++; console.log(`seed ${seed} turn ${S.turn} governor ${s.id}: ${JSON.stringify(o)}`); } }
      resolveTurn(S, orders);
      const errors = check(S);
      if (errors.length) { bad = true; broken++; console.log(`seed ${seed} turn ${S.turn - 1}: ${errors.slice(0, 5).join('; ')}`); }
      if (S.winner && !decided) { decided = true; wins.push(`${seed}:${size}/${setup.shape}/${setup.victory}/${setup.level}/${setup.difficulty} ${S.winner.how} empire ${S.winner.empire} turn ${S.winner.turn}`); }
    }
    if (S.turn > turns) reached++;
    if (decided) won++;
    battles += S.stats.battles;
    hashes.push(hash(S));
  } catch (error) {
    crashed++;
    console.log(`seed ${seed} ${size} crashed:`, error);
  }
}
console.log(`games ${last - first + 1}, reached turn ${turns}: ${reached}, crashes ${crashed}, invariant failures ${broken}`);
const how = new Map<string, number[]>();
for (const w of wins) { const [, kind, turn] = /\s(\w+) empire \d+ turn (\d+)$/.exec(w)!; how.set(kind, [...how.get(kind) ?? [], Number(turn)]); }
for (const [kind, at] of how) { at.sort((a, b) => a - b); console.log(`victories by ${kind}: ${at.length}, turns ${at[0]}-${at[at.length - 1]}, median ${at[at.length >> 1]}`); }
if (process.argv.includes('--wins')) console.log(wins.join('\n'));
console.log(`orders checked: ${ai} from the AI, ${governor} from governors, ${illegal} refused by legal()`);
console.log(`games with a victory along the way ${won}, battles ${battles}, combined hash ${hashes.join('').length ? [...hashes.join('')].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0, 0x811c9dc5).toString(16) : 'none'}`);
if (crashed || broken || illegal || reached !== last - first + 1) process.exitCode = 1;
