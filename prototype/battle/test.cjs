// Run: node prototype/battle/test.cjs
const fs = require('fs'), path = require('path');
const R = new Function(fs.readFileSync(path.join(__dirname, 'sim.js'), 'utf8') + ';return {newBattle,resolveRound,chooseOrders,autoFight,forecast,rng,strength,alive,LINE};')();
let failed = 0; const check = (n, ok, v) => { console.log((ok ? 'pass ' : 'FAIL ') + n + ': ' + v); if (!ok) failed++; };
const base = { Bulwark: 2, Lancer: 5, Cutter: 3 }, N = 2000;
function rate(a, b, plan) { let w = 0, r = 0, wiped = 0; const roll = R.rng(5); for (let i = 0; i < N; i++) { const e = R.autoFight(R.newBattle(a, b, i + 1), roll, plan); if (R.strength(e, 0) > R.strength(e, 1)) w++; r += e.round; if (e.winner >= 0) wiped++; } return { w: 100 * w / N, r: r / N, wiped: 100 * wiped / N }; }
const same = () => { const roll = R.rng(9); return JSON.stringify(R.autoFight(R.newBattle(base, base, 42), roll)); };
check('same seed, same battle', same() === same(), 'compared full final state');
let x = rate(base, base); check('equal fleets 45-55%', x.w >= 45 && x.w <= 55, x.w.toFixed(1) + '% wins, ' + x.r.toFixed(1) + ' rounds, ' + x.wiped.toFixed(0) + '% fought to the end');
x = rate({ Bulwark: 2, Lancer: 6, Cutter: 4 }, base); check('12 against 10 wins 65-85%', x.w >= 65 && x.w <= 85, x.w.toFixed(1) + '%');
const counter = { Screen: 'Press', Press: 'Hold', Hold: 'Screen' };
const smart = (b) => Object.fromEntries(R.LINE.map(t => [t, b.last[1] ? counter[counter[b.last[0][t]]] || 'Hold' : 'Hold']));
x = rate(base, base, smart); check('reading the enemy adds 15 points or more', x.w >= 65, x.w.toFixed(1) + '%');
for (const s of ['Press', 'Hold', 'Screen']) { x = rate(base, base, () => Object.fromEntries(R.LINE.map(t => [t, s]))); check('always ' + s + ' is not a sure win', x.w < 65, x.w.toFixed(1) + '%'); }
const f = R.forecast(R.newBattle({ Bulwark: 2, Lancer: 6, Cutter: 4 }, base, 3)); x = rate({ Bulwark: 2, Lancer: 6, Cutter: 4 }, base); check('forecast within 5 points', Math.abs(f.win - x.w) <= 5, f.win + '% forecast, ' + x.w.toFixed(1) + '% real');
process.exit(failed ? 1 : 0);
