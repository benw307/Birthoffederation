// Plays many AI-only games and checks every turn: no crash, invariants hold, every order passes legal().
// Usage: node tools/soak/games.ts [first] [last] [turns]. Odd seeds are Small maps, even seeds Medium.
// A game that is won is played on, so that each one reaches the last turn.
import { newGame, resolveTurn, allAiOrders, check, hash } from '../../packages/sim/src/index.ts';
import { apply } from '../../packages/sim/src/orders.ts';
import { governorOrders } from '../../packages/sim/src/governor.ts';
import { NE } from '../../packages/sim/src/data.ts';

const [first = 1, last = 100, turns = 300] = process.argv.slice(2).map(Number);
let ai = 0, governor = 0, illegal = 0, broken = 0, crashed = 0, reached = 0, battles = 0, won = 0;
const hashes: string[] = [];
for (let seed = first; seed <= last; seed++) {
  const size = seed % 2 ? 'Small' : 'Medium';
  try {
    const S = newGame({ seed, size, turnLimit: turns + 1 });
    let decided = false, bad = false;
    while (S.turn <= turns && !bad) {
      const orders = allAiOrders(S);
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
      if (S.winner) { decided = true; S.winner = null; S.turnLimit = turns + 1; }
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
console.log(`orders checked: ${ai} from the AI, ${governor} from governors, ${illegal} refused by legal()`);
console.log(`games with a victory along the way ${won}, battles ${battles}, combined hash ${hashes.join('').length ? [...hashes.join('')].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0, 0x811c9dc5).toString(16) : 'none'}`);
if (crashed || broken || illegal || reached !== last - first + 1) process.exitCode = 1;
