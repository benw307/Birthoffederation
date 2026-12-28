// A small, seeded stand-in for the battle rules in docs/rules.md section 7, for the 3D mock only.
// The real rules live in packages/sim.

export const BANDS = ['Long', 'Medium', 'Close'];
const BEAM = [50, 100, 125], TORP = [100, 100, 75], K = 0.5;

export const ORDERS = {
  Engage:  { key: 'E', fire: 100, ev: 0,  hint: 'Close in, full fire' },
  Strafe:  { key: 'S', fire: 100, ev: 30, hint: 'Dash in, fall back' },
  Harry:   { key: 'H', fire: 86,  ev: 35, hint: 'Medium, +35% evade' },
  Assault: { key: 'A', fire: 100, ev: 0,  hint: 'Hit stations first' },
  Evade:   { key: 'V', fire: 0,   ev: 50, hint: 'No fire, fast recharge' },
  Retreat: { key: 'T', fire: 0,   ev: 40, hint: 'Leave after 2 rounds' },
  Ram:     { key: 'M', fire: 0,   ev: 0,  hint: 'One ship rams' },
  Hail:    { key: 'L', fire: 0,   ev: 0,  hint: 'Hold fire, talk' },
};

// mulberry32, state kept in the battle so it can be copied and saved
function rnd(b) {
  let t = (b.rs = (b.rs + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function makeBattle(defs, seed) {
  return {
    round: 0, rs: seed | 0, over: null, log: [],
    groups: defs.map((d, i) => ({
      ...d, id: i, band: 0, dashed: false, retreat: 0, gone: false, target: null, xp: 0,
      ships: Array.from({ length: d.n }, (_, j) => ({ id: i * 100 + j, hull: d.hull, shield: d.shield, alive: true })),
    })),
  };
}

export const alive = g => !g.gone && g.ships.some(s => s.alive);
const liveShips = g => g.ships.filter(s => s.alive);
const attack = g => liveShips(g).length * (g.beam[0] * g.beam[1] + g.torp[0] * g.torp[1]);
const sideOf = (b, side) => b.groups.filter(g => g.side === side && alive(g));

export function pickTarget(b, g) {
  const t = b.groups[g.target];
  if (t && alive(t) && t.side !== g.side) return t;
  const foes = sideOf(b, 1 - g.side);
  foes.sort((x, y) => Math.abs(x.band - g.band) - Math.abs(y.band - g.band) || attack(y) - attack(x));
  return foes[0] || null;
}

// One round, everything simultaneous. Returns what happened, for the screen to show.
export function step(b) {
  if (b.over) return null;
  const ev = { round: ++b.round, moves: [], shots: [], kills: [], rams: [], left: [], log: [] };
  const groups = b.groups.filter(alive);

  if ([0, 1].every(s => sideOf(b, s).length && sideOf(b, s).every(g => g.order === 'Hail'))) {
    b.over = 'ceasefire'; ev.log.push('Both sides hail. The Klingon commander accepts a ceasefire.');
    b.log.push(...ev.log); return ev;
  }

  for (const g of groups) {
    const from = g.band;
    if (g.order === 'Strafe') { g.band = g.dashed ? 1 : 2; g.dashed = !g.dashed; }
    else if (g.order === 'Harry') g.band = 1;
    else if (g.order === 'Ram') g.band = 2;
    else if (g.order === 'Engage' || g.order === 'Assault') g.band = Math.min(2, g.band + 1);
    else if (g.order === 'Evade' || g.order === 'Retreat') g.band = Math.max(0, g.band - 1);
    if (g.order !== 'Strafe') g.dashed = false;
    if (g.order === 'Retreat') {
      if (++g.retreat > 2) { g.gone = true; ev.left.push(g.id); ev.log.push(`${g.cls} group leaves the battle.`); }
    } else g.retreat = 0;
    if (from !== g.band) ev.moves.push({ g: g.id, from, to: g.band });
  }

  const dmg = new Map();
  const hurt = (s, d) => dmg.set(s.id, (dmg.get(s.id) || 0) + d);
  for (const g of groups) {
    if (g.gone) continue;
    const o = ORDERS[g.order], t = pickTarget(b, g);
    if (!t) continue;
    const band = Math.max(g.band, t.band);
    if (g.order === 'Ram' && g.band === 2 && g.rammed !== b.round) {
      const r = liveShips(g)[0], v = liveShips(t)[0];
      if (r && v) { hurt(v, r.hull + r.shield / 2); hurt(r, 1e9); ev.rams.push({ from: r.id, to: v.id }); ev.log.push(`A ${g.cls} rams a ${t.cls}.`); g.order = 'Engage'; }
      continue;
    }
    if (!o.fire) continue;
    const evade = Math.min(80, t.man * 5 + ORDERS[t.order].ev) * (band === 2 ? 0.5 : 1);
    const hit = Math.max(0.1, Math.min(0.95, 0.8 * (1 - evade / 100)));
    let total = 0;
    for (const s of liveShips(g)) {
      const v = liveShips(t)[Math.floor(rnd(b) * liveShips(t).length)];
      const bh = Math.floor(g.beam[0] * hit + rnd(b));
      if (bh) { const d = bh * g.beam[1] * BEAM[band] / 100 * o.fire / 100 * K; hurt(v, d); total += d; ev.shots.push({ from: s.id, to: v.id, kind: 'beam', d: Math.round(d) }); }
      if (b.round % 2 === 0 && g.torp[0]) {
        const th = Math.floor(g.torp[0] * hit + rnd(b));
        if (th) { const d = th * g.torp[1] * TORP[band] / 100 * K; hurt(v, d); total += d; ev.shots.push({ from: s.id, to: v.id, kind: 'torp', d: Math.round(d) }); }
      }
    }
    if (total) ev.log.push(`${g.cls} ${g.n > 1 ? 'group ' : ''}hits ${t.side ? 'Klingon' : 'Federation'} ${t.name.toLowerCase()} for ${Math.round(total)} (${BANDS[band]} range).`);
    g.xp += Math.round(total);
  }

  for (const g of b.groups) for (const s of g.ships) {
    if (!s.alive) continue;
    let d = dmg.get(s.id) || 0;
    const sd = Math.min(s.shield, d); s.shield -= sd; d -= sd; s.hull -= d;
    if (s.hull <= 0) { s.alive = false; s.hull = 0; s.shield = 0; ev.kills.push(s.id); ev.log.push(`${g.side ? 'Klingon' : 'Federation'} ${g.cls} destroyed.`); }
    else s.shield = Math.min(g.shield, s.shield + Math.round(g.shield * (g.order === 'Evade' ? 0.24 : 0.12)));
  }

  const f = sideOf(b, 0).length, k = sideOf(b, 1).length;
  if (!f || !k) b.over = f ? 'win' : k ? 'loss' : 'draw';
  else if (b.round >= 50) b.over = 'draw';
  b.log.push(...ev.log);
  return ev;
}

export function forecast(b, runs = 200) {
  const r = { win: 0, draw: 0, loss: 0, lost: [0, 0] };
  for (let i = 0; i < runs; i++) {
    const c = structuredClone(b); c.rs = (b.rs ^ Math.imul(i + 1, 0x9E3779B1)) | 0; c.log = [];
    while (!c.over) step(c);
    r[c.over === 'ceasefire' ? 'draw' : c.over]++;
    for (const s of [0, 1]) r.lost[s] += c.groups.filter(g => g.side === s).reduce((a, g) => a + g.ships.filter(x => !x.alive).length, 0);
  }
  return { win: Math.round(r.win * 100 / runs), draw: Math.round(r.draw * 100 / runs), loss: Math.round(r.loss * 100 / runs),
    lost: r.lost.map(x => Math.round(x / runs * 10) / 10) };
}

export const FLEETS = [
  { side: 0, name: 'Command', cls: 'Ambassador', img: 'fed_command_ship_i', n: 1, hull: 260, shield: 520, beam: [9, 30], torp: [4, 50], man: 3, order: 'Engage', size: 11 },
  { side: 0, name: 'Cruisers', cls: 'Constitution', img: 'fed_cruiser_ii', n: 4, hull: 170, shield: 420, beam: [7, 24], torp: [4, 40], man: 4, order: 'Harry', size: 8.5 },
  { side: 0, name: 'Fast attack', cls: 'Constellation', img: 'fed_destroyer_i', n: 3, hull: 120, shield: 260, beam: [5, 22], torp: [2, 36], man: 6, order: 'Strafe', size: 7 },
  { side: 0, name: 'Support', cls: 'Chapman', img: 'fed_medical_ship_i', n: 2, hull: 110, shield: 200, beam: [0, 0], torp: [0, 0], man: 3, order: 'Evade', size: 6.5 },
  { side: 1, name: 'Command', cls: 'D5', img: 'kling_command_ship_i', n: 1, hull: 300, shield: 480, beam: [10, 32], torp: [4, 55], man: 3, order: 'Engage', size: 11 },
  { side: 1, name: 'Cruisers', cls: 'D6', img: 'kling_cruiser_ii', n: 5, hull: 190, shield: 400, beam: [8, 29], torp: [3, 50], man: 4, order: 'Engage', size: 8.5 },
];
