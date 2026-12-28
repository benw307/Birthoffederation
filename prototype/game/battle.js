// Battle rules only: no screen, clock or network. Same seed and orders give the same battle.
if (typeof module !== 'undefined') { var { DATA } = require('./data.js'); }
const LINE = ['Bulwark', 'Lancer', 'Cutter', 'Support']; // who is hit first
const STANCES = DATA.stances, SHIPS = DATA.ships;
function rng(seed) { let s = seed >>> 0; return n => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; }; }
// a fleet: { ships: [{ type, hull, ref }], attack: percent, hull: percent }
function newBattle(a, b, seed) {
  const ships = [];
  [a, b].forEach((f, side) => LINE.forEach(g => f.ships.forEach(s => { if (SHIPS[s.type].group === g) { const max = Math.floor(SHIPS[s.type].hull * (f.hull || 100) / 100); ships.push({ id: ships.length, side, type: s.type, group: g, hull: Math.max(1, Math.floor(max * (s.hull == null ? 100 : s.hull) / 100)), max, gone: false, ref: s.ref }); } })));
  const band = () => ({ Bulwark: 1, Lancer: 1, Cutter: 1, Support: 2 });
  return { seed, round: 0, over: false, winner: -1, ships, band: [band(), band()], last: [null, null], power: [a.attack || 100, b.attack || 100] };
}
const alive = (b, side, group) => b.ships.filter(s => s.side === side && s.hull > 0 && !s.gone && (!group || s.group === group));
function resolveRound(prev, orders) {
  const b = { ...prev, round: prev.round + 1, ships: prev.ships.map(s => ({ ...s })), band: prev.band.map(x => ({ ...x })), last: orders };
  const roll = rng(prev.seed * 31 + b.round), shots = [], hits = b.ships.map(() => 0), L = DATA.battle.luck;
  for (const side of [0, 1]) for (const g of LINE) b.band[side][g] = Math.max(0, Math.min(2, b.band[side][g] + STANCES[orders[side][g]].move));
  for (const side of [0, 1]) {
    const foes = alive(b, 1 - side), planned = hits.map(() => 0), luck = {};
    for (const g of LINE) luck[g] = 100 - L + roll(2 * L + 1); // how well each group's volley goes
    alive(b, side).filter(s => SHIPS[s.type].attack).sort((x, y) => SHIPS[y.type].attack - SHIPS[x.type].attack || x.id - y.id).forEach((s, i) => {
      const order = s.group === 'Cutter' && orders[side].Cutter === 'Press' ? ['Support', 'Lancer', 'Cutter', 'Bulwark'] : LINE; // pressing Cutters hunt from the back
      let pool = []; for (const g of order) { pool = foes.filter(f => f.group === g && planned[f.id] < f.hull); if (pool.length) break; }
      if (!pool.length) return;
      const f = pool[roll(pool.length)], mine = STANCES[orders[side][s.group]], theirs = STANCES[orders[1 - side][f.group]];
      let d = SHIPS[s.type].attack * b.power[side];
      d = Math.floor(d * mine.attack / 100); d = Math.floor(d * (mine.beats === orders[1 - side][f.group] ? 120 : 100) / 100);
      d = Math.floor(d * SHIPS[s.type].reach[b.band[side][s.group]] / 100); d = Math.floor(d * luck[s.group] / 100);
      d = Math.floor(d * (85 + roll(31)) / 100); d = Math.floor(d * theirs.taken / 100);
      if (i >= DATA.battle.full) d = Math.floor(d / 2);
      d = Math.max(1, Math.floor(d / 100)); planned[f.id] += d; hits[f.id] += d; shots.push({ from: s.id, to: f.id, damage: d });
    });
  }
  b.ships.forEach(s => { s.hull = Math.max(0, s.hull - hits[s.id]); });
  if (b.round >= 2) for (const side of [0, 1]) for (const s of alive(b, side)) if (orders[side][s.group] === 'Withdraw' && s.type !== 'Bastion') s.gone = true;
  const l = [alive(b, 0).length, alive(b, 1).length];
  if (!l[0] || !l[1] || b.round >= DATA.battle.rounds) { b.over = true; b.winner = l[0] && !l[1] ? 0 : l[1] && !l[0] ? 1 : -1; }
  return { battle: b, shots };
}
const strength = (b, side) => alive(b, side).reduce((n, s) => n + s.hull * (SHIPS[s.type].attack + 2), 0);
// The computer sees only what a player sees: ships left and last round's orders.
function chooseOrders(b, side, roll) {
  const out = {}, foe = b.last[1 - side], counter = { Screen: 'Press', Press: 'Hold', Hold: 'Screen' }, any = ['Press', 'Hold', 'Screen'];
  const losing = b.round >= 1 && strength(b, side) * 3 < strength(b, 1 - side);
  for (const g of LINE) out[g] = losing ? 'Withdraw' : g === 'Support' ? 'Screen' : foe && roll(100) < 50 ? counter[foe[g]] || 'Press' : any[roll(3)];
  return out;
}
const battleRoll = (b, side) => rng(b.seed * 13 + b.round * 101 + side * 7 + 5);
function autoFight(b, plan) { while (!b.over) b = resolveRound(b, [plan ? plan(b) : chooseOrders(b, 0, battleRoll(b, 0)), chooseOrders(b, 1, battleRoll(b, 1))]).battle; return b; }
function forecast(b, runs = 200, side = 0) { // win = more fighting strength left at the end
  let win = 0, lost = 0; const start = alive(b, side).length;
  for (let i = 0; i < runs; i++) { const e = autoFight({ ...b, seed: b.seed + 7919 * (i + 1) }); if (strength(e, side) > strength(e, 1 - side)) win++; lost += b.ships.filter(s => s.side === side).length - e.ships.filter(s => s.side === side && s.hull > 0).length; }
  return { win: Math.round(100 * win / runs), lost: Math.round(lost / runs), start };
}
if (typeof module !== 'undefined') module.exports = { LINE, STANCES, SHIPS, rng, newBattle, alive, resolveRound, chooseOrders, battleRoll, autoFight, forecast, strength };
