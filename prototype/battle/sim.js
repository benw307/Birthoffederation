// Battle rules only: no screen, clock or network. Same seed and orders give the same battle.
const SHIPS = { // attack, hull from docs/spec.md; reach = percent of attack at [close, middle, far]
  Bulwark: { attack: 9, hull: 70, reach: [100, 100, 70], size: 1.5 },
  Lancer: { attack: 14, hull: 30, reach: [70, 100, 115], size: 1.1 },
  Cutter: { attack: 6, hull: 18, reach: [150, 100, 60], size: 0.7 },
};
const LINE = ['Bulwark', 'Lancer', 'Cutter']; // who is hit first
const STANCES = {
  Press: { attack: 125, taken: 115, move: -1, beats: 'Screen' },
  Hold: { attack: 95, taken: 88, move: 0, beats: 'Press' },
  Screen: { attack: 95, taken: 85, move: 1, beats: 'Hold' },
  Withdraw: { attack: 40, taken: 100, move: 1, beats: null },
};
const MAX_ROUNDS = 6, FULL_FIRE = 8;
function rng(seed) { let s = seed >>> 0; return n => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; }; }
function newBattle(a, b, seed) {
  const ships = [];
  [a, b].forEach((fleet, side) => LINE.forEach(type => { for (let i = 0; i < (fleet[type] || 0); i++) ships.push({ id: ships.length, side, type, hull: SHIPS[type].hull, gone: false }); }));
  return { seed, round: 0, over: false, winner: -1, ships, band: [{ Bulwark: 1, Lancer: 1, Cutter: 1 }, { Bulwark: 1, Lancer: 1, Cutter: 1 }], last: [null, null] };
}
const alive = (b, side, type) => b.ships.filter(s => s.side === side && s.hull > 0 && !s.gone && (!type || s.type === type));
// orders: [{Bulwark:'Hold',Lancer:'Press',Cutter:'Screen'}, {...}]. Returns the new battle and the shots for the screen to replay.
function resolveRound(prev, orders) {
  const b = { ...prev, round: prev.round + 1, ships: prev.ships.map(s => ({ ...s })), band: prev.band.map(x => ({ ...x })), last: orders };
  const roll = rng(prev.seed * 31 + b.round), shots = [], hits = b.ships.map(() => 0);
  for (const side of [0, 1]) for (const t of LINE) b.band[side][t] = Math.max(0, Math.min(2, b.band[side][t] + STANCES[orders[side][t]].move));
  for (const side of [0, 1]) {
    const luck = {}; for (const t of LINE) luck[t] = 75 + roll(51); // how well each group's volley goes
    const foes = alive(b, 1 - side), planned = new Map(foes.map(f => [f.id, 0]));
    alive(b, side).sort((x, y) => SHIPS[y.type].attack - SHIPS[x.type].attack || x.id - y.id).forEach((s, i) => {
      // The front line is hit first. Cutters that press slip past it and hunt from the back.
      const order = s.type === 'Cutter' && orders[side].Cutter === 'Press' ? ['Lancer', 'Cutter', 'Bulwark'] : LINE;
      let pool = []; for (const t of order) { pool = foes.filter(f => f.type === t && planned.get(f.id) < f.hull); if (pool.length) break; }
      if (!pool.length) return;
      const f = pool[roll(pool.length)], mine = STANCES[orders[side][s.type]], theirs = STANCES[orders[1 - side][f.type]];
      let d = SHIPS[s.type].attack * 100;
      d = Math.floor(d * mine.attack / 100); d = Math.floor(d * (mine.beats === orders[1 - side][f.type] ? 120 : 100) / 100);
      d = Math.floor(d * SHIPS[s.type].reach[b.band[side][s.type]] / 100); d = Math.floor(d * luck[s.type] / 100 * (85 + roll(31)) / 100); d = Math.floor(d * theirs.taken / 100);
      if (i >= FULL_FIRE) d = Math.floor(d / 2);
      d = Math.max(1, Math.floor(d / 100)); planned.set(f.id, planned.get(f.id) + d); hits[f.id] += d; shots.push({ from: s.id, to: f.id, damage: d });
    });
  }
  b.ships.forEach(s => { s.hull = Math.max(0, s.hull - hits[s.id]); });
  if (b.round >= 2) for (const side of [0, 1]) for (const s of alive(b, side)) if (orders[side][s.type] === 'Withdraw') s.gone = true;
  const l = [alive(b, 0).length, alive(b, 1).length];
  if (!l[0] || !l[1] || b.round >= MAX_ROUNDS) { b.over = true; b.winner = l[0] && !l[1] ? 0 : l[1] && !l[0] ? 1 : -1; }
  return { battle: b, shots };
}
// The computer sees only what the player sees: ships left and last round's orders.
function chooseOrders(b, side, roll) {
  const out = {}, foe = b.last[1 - side], counter = { Screen: 'Press', Press: 'Hold', Hold: 'Screen' }, any = ['Press', 'Hold', 'Screen'];
  for (const t of LINE) out[t] = foe && roll(100) < 50 ? counter[foe[t]] || 'Press' : any[roll(3)];
  return out;
}
function strength(b, side) { return alive(b, side).reduce((n, s) => n + s.hull, 0); }
function autoFight(b, roll, plan) { while (!b.over) b = resolveRound(b, [plan ? plan(b, roll) : chooseOrders(b, 0, roll), chooseOrders(b, 1, roll)]).battle; return b; }
function forecast(b, runs = 200) { // win = enemy gone, or more hull left after the last round
  let win = 0, lost = 0; const start = alive(b, 0).length, roll = rng(b.seed + 977 + b.round);
  for (let i = 0; i < runs; i++) { const e = autoFight({ ...b, seed: b.seed + 7919 * (i + 1) }, roll); if (strength(e, 0) > strength(e, 1)) win++; lost += start - alive(e, 0).length; }
  return { win: Math.round(100 * win / runs), lost: Math.round(lost / runs) };
}
