// A small, seeded stand-in for the battle rules in docs/rules.md section 7, for the 3D mock only.
// The real rules live in packages/sim.

export const BANDS = ['Long', 'Medium', 'Close'];
const BEAM = [50, 100, 125], TORP = [100, 100, 75], K = 0.5;
export const HAIL = 'Open Hailing Frequencies';

// band: the range the order moves to; pass: fly past, firing every other turn
export const ORDERS = {
  Charge:  { key: 'C', band: 2, fire: 100, ev: 0,  hint: 'Approach · close' },
  Assault: { key: 'A', band: 1, fire: 100, ev: 0,  hint: 'Approach · medium' },
  Strafe:  { key: 'S', band: 2, fire: 100, ev: 30, pass: true, hint: 'Fly past · close' },
  Flyby:   { key: 'F', band: 1, fire: 100, ev: 30, pass: true, hint: 'Fly past · medium' },
  Harry:   { key: 'H', band: 2, fire: 86,  ev: 35, hint: 'Circle · close' },
  Circle:  { key: 'K', band: 0, fire: 86,  ev: 35, hint: 'Circle · long' },
  Evade:   { key: 'V', fire: 0,   ev: 50, hint: 'Dodge, no retreat' },
  Ram:     { key: 'M', band: 2, fire: 0,   ev: 0,  hint: 'Collision course' },
  Retreat: { key: 'T', fire: 0,   ev: 40, hint: 'Leave the battle' },
  [HAIL]:  { key: 'G', fire: 0,   ev: 0,  hint: 'Ends if all hail' },
};
export const allowed = g => g.unarmed ? ['Evade', 'Retreat', HAIL] : Object.keys(ORDERS);
const AUTO = { Command: 'Charge', Warship: 'Harry', Raider: 'Strafe', Scout: 'Circle', Transport: 'Evade' };
export const autoOrder = g => AUTO[g.type];

const ship = (cls, type, img, n, hull, shield, beam, torp, man, size, order, more = {}) =>
  ({ cls, type, img, n, hull, shield, beam, torp, man, size, order, ...more });
export const FLEETS = {
  Federation: [
    ship('Galaxy', 'Command', 'fed_command_ship_i', 1, 320, 620, [10, 32], [4, 55], 3, 11, 'Charge'),
    ship('Ambassador', 'Warship', 'fed_cruiser_ii', 3, 180, 430, [8, 25], [4, 42], 4, 8.5, 'Harry'),
    ship('Miranda', 'Raider', 'fed_destroyer_i', 3, 120, 270, [5, 23], [2, 38], 6, 7, 'Strafe'),
    ship('Oberth', 'Scout', 'fed_scout_i', 1, 90, 180, [3, 16], [0, 0], 6, 6, 'Circle'),
    ship('London', 'Transport', 'fed_transport_i', 1, 110, 200, [0, 0], [0, 0], 3, 6.5, 'Evade', { unarmed: true }),
  ],
  Romulans: [
    ship("D'Deridex", 'Command', 'rom_command_ship_ii', 1, 330, 560, [10, 32], [5, 60], 3, 12, 'Charge', { cloaks: true }),
    ship("R'derex", 'Warship', 'rom_cruiser_iii', 3, 180, 380, [8, 26], [4, 48], 4, 9, 'Harry', { cloaks: true }),
    ship("D'ridren", 'Raider', 'rom_destroyer_ii', 3, 120, 250, [5, 23], [2, 40], 6, 7.5, 'Strafe', { cloaks: true }),
    ship("D'renet", 'Scout', 'rom_scout_i', 1, 90, 170, [3, 16], [0, 0], 6, 6, 'Circle', { cloaks: true }),
    ship("D'retex", 'Transport', 'rom_transport_i', 1, 110, 190, [0, 0], [0, 0], 3, 6.5, 'Evade', { unarmed: true }),
  ],
  Klingons: [
    ship("Vor'cha", 'Command', 'kling_command_ship_i', 1, 285, 455, [10, 32], [4, 55], 3, 11, 'Charge'),
    ship("K't'inga", 'Warship', 'kling_cruiser_ii', 5, 160, 335, [7, 26], [3, 45], 4, 8.5, 'Charge'),
    ship("May'Duj", 'Raider', 'kling_destroyer_i', 2, 105, 220, [5, 22], [2, 36], 6, 7, 'Strafe'),
  ],
};

// mulberry32, state kept in the battle so it can be copied and saved
function rnd(b) {
  let t = (b.rs = (b.rs + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function makeBattle(fleet, seed) {
  const defs = [...FLEETS[fleet].map(d => ({ ...d, side: 0 })), ...FLEETS.Klingons.map(d => ({ ...d, side: 1 }))];
  return {
    fleet, round: 0, rs: seed | 0, over: null, log: [],
    groups: defs.map((d, i) => ({
      ...d, id: i, band: 0, passed: false, retreat: 0, gone: false, target: null, aim: null,
      cloaked: !!d.cloaks, ambush: !!d.cloaks, order: d.cloaks ? null : d.order,
      ships: Array.from({ length: d.n }, (_, j) => ({ id: i * 100 + j, no: j + 1, hull: d.hull, shield: d.shield, alive: true })),
    })),
  };
}

export const alive = g => !g.gone && g.ships.some(s => s.alive);
const liveShips = g => g.ships.filter(s => s.alive);
const attack = g => liveShips(g).length * (g.beam[0] * g.beam[1] + g.torp[0] * g.torp[1]);
const sideOf = (b, side) => b.groups.filter(g => g.side === side && alive(g));
const strength = (b, side) => sideOf(b, side).reduce((a, g) => a + attack(g) * (g.hull + g.shield), 0);
// The stand-in enemy answers a hail when it is clearly outmatched.
export const enemyAccepts = b => strength(b, 0) > strength(b, 1) * 1.15;
export const hasScout = b => b.groups.some(g => !g.side && g.type === 'Scout' && alive(g));
export const giveOrder = (g, o) => { g.order = o; g.cloaked = false; };

export function pickTarget(b, g) {
  const t = b.groups[g.target];
  if (t && alive(t) && t.side !== g.side && !t.cloaked) return t;
  const foes = sideOf(b, 1 - g.side).filter(f => !f.cloaked);
  foes.sort((x, y) => Math.abs(x.band - g.band) - Math.abs(y.band - g.band) || attack(y) - attack(x));
  return foes[0] || null;
}

const toward = (from, to) => from + Math.sign(to - from);

// One turn, everything simultaneous. Returns what happened, for the screen to show.
export function step(b) {
  if (b.over) return null;
  const ev = { round: ++b.round, moves: [], shots: [], kills: [], rams: [], left: [], log: [] };
  const groups = b.groups.filter(alive);
  const mine = sideOf(b, 0);
  if (mine.length && mine.every(g => g.order === HAIL) && enemyAccepts(b)) {
    b.over = 'ceasefire'; ev.log.push('All sides hail. The Klingon commander stands down.');
    b.log.push(...ev.log); return ev;
  }

  for (const g of groups) {
    const from = g.band, o = ORDERS[g.order];
    if (!o) continue;
    if (o.pass) { g.passed = !g.passed; g.band = g.passed ? toward(g.band, o.band) : o.band - 1; if (g.band !== o.band) g.passed = false; }
    else { g.passed = false; g.band = o.band !== undefined ? toward(g.band, o.band) : Math.max(0, g.band - 1); }
    if (g.order === 'Retreat') {
      if (++g.retreat >= 2) { g.gone = true; ev.left.push(g.id); ev.log.push(`${g.cls} group leaves the battle.`); }
    } else g.retreat = 0;
    if (from !== g.band) ev.moves.push({ g: g.id, from, to: g.band });
  }

  const dmg = new Map();
  const hurt = (s, d) => dmg.set(s.id, (dmg.get(s.id) || 0) + d);
  const fired = [];
  for (const g of groups) {
    if (g.gone || !g.order) continue;
    const o = ORDERS[g.order], t = pickTarget(b, g);
    if (!t) continue;
    const band = Math.max(g.band, t.band);
    if (g.order === 'Ram') {
      if (g.band === 2) {
        const r = liveShips(g)[0], v = liveShips(t)[0];
        if (r && v) { hurt(v, r.hull + r.shield / 2); hurt(r, 1e9); ev.rams.push({ from: r.id, to: v.id }); ev.log.push(`A ${g.cls} rams a ${t.cls}.`); }
      }
      continue;
    }
    let fire = o.fire;
    if (o.pass && !g.passed) fire = 0;
    if (g.order === 'Evade' && band === 2 && !g.unarmed) fire = 100;
    if (!fire || !attack(g)) continue;
    const to = ORDERS[t.order];
    const evade = Math.min(80, t.man * 5 + (to ? to.ev : 0)) * (band === 2 ? 0.5 : 1);
    const hit = Math.max(0.1, Math.min(0.95, 0.8 * (1 - evade / 100)));
    const boost = g.ambush ? 1.5 : 1;
    fired.push(g);
    let total = 0;
    for (const s of liveShips(g)) {
      const pool = liveShips(t), one = g.type === 'Command' && pool.find(x => x.id === g.aim);
      const v = one || pool[Math.floor(rnd(b) * pool.length)];
      const bh = Math.floor(g.beam[0] * hit + rnd(b));
      if (bh) { const d = bh * g.beam[1] * BEAM[band] / 100 * fire / 100 * K * boost; hurt(v, d); total += d; ev.shots.push({ from: s.id, to: v.id, kind: 'beam', d: Math.round(d) }); }
      if (b.round % 2 === 1 && g.torp[0]) {
        const th = Math.floor(g.torp[0] * hit + rnd(b));
        if (th) { const d = th * g.torp[1] * TORP[band] / 100 * K * boost; hurt(v, d); total += d; ev.shots.push({ from: s.id, to: v.id, kind: 'torp', d: Math.round(d) }); }
      }
    }
    if (total) ev.log.push(`${g.cls}${g.n > 1 ? ' group' : ''} hits ${t.side ? 'Klingon' : ''} ${t.cls} for ${Math.round(total)} (${BANDS[band]} range).`.replace('hits  ', 'hits '));
  }
  for (const g of fired) g.ambush = false;

  for (const g of b.groups) for (const s of g.ships) {
    if (!s.alive) continue;
    let d = dmg.get(s.id) || 0;
    const sd = Math.min(s.shield, d); s.shield -= sd; d -= sd; s.hull -= d;
    if (s.hull <= 0) { s.alive = false; s.hull = 0; s.shield = 0; ev.kills.push(s.id); ev.log.push(`${g.side ? 'Klingon ' : ''}${g.cls} destroyed.`); }
    else s.shield = Math.min(g.shield, s.shield + Math.round(g.shield * (g.order === 'Evade' ? 0.24 : 0.12)));
  }

  const f = sideOf(b, 0).length, k = sideOf(b, 1).length;
  if (!f || !k) b.over = f ? 'win' : k ? (ev.left.length ? 'retreat' : 'loss') : 'draw';
  else if (b.round >= 50) b.over = 'draw';
  b.log.push(...ev.log);
  return ev;
}

export function forecast(b, runs = 200) {
  const r = { win: 0, draw: 0, loss: 0, lost: [0, 0] };
  for (let i = 0; i < runs; i++) {
    const c = structuredClone(b); c.rs = (b.rs ^ Math.imul(i + 1, 0x9E3779B1)) | 0; c.log = [];
    for (const g of c.groups) if (!g.order) giveOrder(g, autoOrder(g));
    while (!c.over) step(c);
    r[c.over === 'win' || c.over === 'loss' ? c.over : c.over === 'retreat' ? 'loss' : 'draw']++;
    for (const s of [0, 1]) r.lost[s] += c.groups.filter(g => g.side === s).reduce((a, g) => a + g.ships.filter(x => !x.alive).length, 0);
  }
  return { win: Math.round(r.win * 100 / runs), draw: Math.round(r.draw * 100 / runs), loss: Math.round(r.loss * 100 / runs),
    lost: r.lost.map(x => Math.round(x / runs * 10) / 10) };
}
