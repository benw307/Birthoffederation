// The strategy rules. resolveTurn(state, orders) is the only way time passes. No screen, clock or network. Integer math.
if (typeof module !== 'undefined') { var { DATA } = require('./data.js'); var { rng, newBattle, resolveRound, chooseOrders, battleRoll, strength, SHIPS } = require('./battle.js'); }
const NE = 5, FIELD = Object.keys(DATA.fields), LANES = new WeakMap();
const roll = (S, stream, n) => { let s = S.rand[stream] = (S.rand[stream] + 0x6D2B79F5) >>> 0; s = Math.imul(s ^ (s >>> 15), 1 | s); s = (s + Math.imul(s ^ (s >>> 7), 61 | s)) ^ s; return ((s ^ (s >>> 14)) >>> 0) % n; };
const isqrt = n => Math.floor(Math.sqrt(n));
// ---- galaxy
function newGame({ seed = 1, size = 'Small', human = 0 } = {}) {
  for (let tries = 0, best = null; ; tries++) {
    const S = tryGalaxy(seed * 1009 + tries, size), v = S.home.map(h => S.worth[h]), gap = Math.floor(100 * (Math.max(...v) - Math.min(...v)) / Math.max(...v));
    if (!best || gap < best.gap) best = { S, gap };
    if (gap <= 10 || tries > 60) { const G = best.S; delete G.worth; G.seed = seed; G.size = size; G.human = human; G.fair = best.gap; settleStart(G); return G; }
  }
}
function tryGalaxy(seed, size) {
  const r = rng(seed), n = DATA.sizes[size], W = isqrt(n) * 130, H = W, sys = [];
  while (sys.length < n) { const x = r(W), y = r(H); let far = true; for (const s of sys) if ((s.x - x) ** 2 + (s.y - y) ** 2 < 78 * 78) { far = false; break; } if (far) sys.push({ x, y }); else if (r(400) === 0) sys.length = 0; }
  const d2 = (a, b) => (sys[a].x - sys[b].x) ** 2 + (sys[a].y - sys[b].y) ** 2, lanes = sys.map(() => []);
  // join two stars when no third star is closer to both: always connected, 1-5 lanes each
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const d = d2(a, b); let ok = true; for (let c = 0; c < n; c++) if (c !== a && c !== b && d2(a, c) < d && d2(b, c) < d) { ok = false; break; } if (ok) { lanes[a].push(b); lanes[b].push(a); } }
  for (let a = 0; a < n; a++) if (lanes[a].length < 2) { let best = -1; for (let b = 0; b < n; b++) if (b !== a && !lanes[a].includes(b) && lanes[b].length < 5 && (best < 0 || d2(a, b) < d2(a, best))) best = b; if (best >= 0) { lanes[a].push(best); lanes[best].push(a); } }
  const names = []; for (const e of DATA.starEnds) for (const s of DATA.starNames) names.push(s + e);
  sys.forEach((s, i) => { const k = r(names.length); s.name = names.splice(k, 1)[0]; s.star = [0, 1, 1, 2][r(4)]; s.worlds = Array.from({ length: 1 + r(4) }, () => ['Lush', 'Mild', 'Mild', 'Barren', 'Barren'][r(5)]); s.lanes = lanes[i].sort((a, b) => a - b); Object.assign(s, { own: -1, wards: 0, grow: 0, res: 60, dist: {}, hungry: 0, unrest: 0, pol: 'grow', job: null, done: 0, bast: 0, anchor: 0, why: [], hold: -1 }); });
  const S = { v: DATA.version, turn: 1, sys, rand: { ai: seed ^ 0x1111, event: seed ^ 0x2222, map: seed ^ 0x3333 }, emp: [], fleets: [], nextId: 1, war: [], pact: [], trust: [], holdTrust: [], log: [], fail: [], won: null, hist: [] };
  const D = distances(S), home = [r(n)]; while (home.length < NE) { let best = 0, bd = -1; for (let i = 0; i < n; i++) { let m = 99; for (const h of home) m = Math.min(m, D[h * n + i]); m = m * 1000 + r(400); if (m > bd) { bd = m; best = i; } } home.push(best); }
  S.home = home; for (const h of home) { sys[h].worlds = ['Lush', 'Lush', 'Mild', 'Mild']; sys[h].star = 1; }
  const worth = h => { let v = 0; for (let i = 0; i < n; i++) { const d = D[h * n + i]; if (d <= 4) v += room(sys[i], -1, S) * (5 - d); } return v; };
  for (let k = 0; k < 40; k++) { // enrich stars near the poorest start until starts are within 10%
    const v = home.map(worth), lo = v.indexOf(Math.min(...v)); if (v[lo] * 100 >= Math.max(...v) * 91) break;
    const near = sys.map((_, i) => i).filter(i => !home.includes(i) && D[home[lo] * n + i] <= 2 && sys[i].worlds.length < 4).sort((a, b) => room(sys[a], -1, S) - room(sys[b], -1, S) || a - b)[0];
    if (near != null) sys[near].worlds.push('Mild'); else { const w = sys.findIndex((x, i) => D[home[lo] * n + i] <= 3 && !home.includes(i) && x.worlds.includes('Barren')); if (w < 0) break; sys[w].worlds[sys[w].worlds.indexOf('Barren')] = 'Lush'; }
  }
  S.worth = sys.map((_, h) => home.includes(h) ? worth(h) : 0);
  return S;
}
function settleStart(S) {
  const r = rng(S.seed * 77 + 3), n = S.sys.length, D = distances(S);
  for (let e = 0; e < NE; e++) {
    S.emp.push({ id: e, alive: true, credits: 60, influence: 20, field: FIELD[(e * 2) % 5], insight: 0, picks: Object.fromEntries(FIELD.map(f => [f, []])), built: 0, weak: 0, dom: 0, con: 0, posture: 'expand', foe: -1, broke: 0, seen: S.sys.map(() => 0), mem: S.sys.map(() => null), gave: {} });
    const s = S.sys[S.home[e]]; s.own = e; s.wards = 5; s.res = 70; s.bast = 1; s.pol = DATA.factions[e].aim === 'defend' ? 'build' : 'grow';
    newFleet(S, e, S.home[e], ['Wayfinder']); newFleet(S, e, S.home[e], ['Seedship']); newFleet(S, e, S.home[e], ['Cutter', 'Cutter', 'Lancer']);
    S.war.push(Array(NE).fill(0)); S.trust.push(Array(NE).fill(0)); S.pact.push(Array.from({ length: NE }, () => ({})));
  }
  const free = S.sys.map((_, i) => i).filter(i => S.home.every(h => D[h * n + i] >= 2)), wish = Object.keys(DATA.wishes);
  S.holds = []; for (let k = 0; k < DATA.holds[S.size] && free.length; k++) { const i = free.splice(r(free.length), 1)[0], a = r(6), b = (a + 1 + r(5)) % 6; Object.assign(S.sys[i], { own: NE + k, hold: k, wards: 4 + r(4), bast: 2, name: DATA.holdList[k][0] }); S.holds.push({ at: i, wish: [wish[a], wish[b]], free: true }); }
  for (let e = 0; e < NE; e++) S.holdTrust.push(S.holds.map(() => 0));
  S.sys.forEach((s, i) => { if (s.wards) govern(S, i); }); look(S);
}
function distances(S) { // lanes between every pair of stars, kept until the lanes change
  const key = S.sys, hit = LANES.get(key); if (hit && hit.cut === S.fail.length) return hit.D;
  const n = S.sys.length, D = new Uint8Array(n * n).fill(255), q = new Int16Array(n);
  for (let a = 0; a < n; a++) { let i = 0, j = 0; q[j++] = a; D[a * n + a] = 0; while (i < j) { const c = q[i++], d = D[a * n + c]; for (const b of S.sys[c].lanes) if (D[a * n + b] === 255) { D[a * n + b] = d + 1; q[j++] = b; } } }
  LANES.set(key, { D, cut: S.fail.length }); return D;
}
// ---- helpers
const isEmp = o => o >= 0 && o < NE, atWar = (S, a, b) => a !== b && isEmp(a) && isEmp(b) && S.war[a][b] > 0;
const hostile = (S, a, b) => a !== b && (isEmp(a) && isEmp(b) ? S.war[a][b] > 0 : false);
function bonus(S, e, k) { if (!isEmp(e)) return 0; const E = S.emp[e]; if (E.bt !== S.turn) { E.bt = S.turn; E.bon = {}; for (const f of FIELD) E.picks[f].forEach((p, t) => { const o = DATA.fields[f][t][p]; E.bon[o[1]] = (E.bon[o[1]] || 0) + o[2]; }); S.holds.forEach((h, i) => { if (S.sys[h.at].own === e || (h.free && S.holdTrust[e][i] >= 50)) { const o = DATA.holdList[i]; E.bon[o[2]] = (E.bon[o[2]] || 0) + o[3]; } }); } return E.bon[k] || 0; }
const stale = E => { E.bt = -1; };
function room(s, e, S) { let v = 0; for (const w of s.worlds) v += w === 'Barren' && isEmp(e) && DATA.factions[e].barren ? 3 : DATA.worlds[w]; return Math.min(12, v + (isEmp(e) && S.emp[e] ? bonus(S, e, 'room') : 0)); }
const mood = r => r < 20 ? 0 : r < 40 ? 75 : r < 70 ? 100 : r < 90 ? 110 : 120;
function output(S, i, k) { const s = S.sys[i], F = DATA.factions[s.own]; let v = (s.dist[k] || 0) * DATA.districts[k] * 100; if (isEmp(s.own)) { v = Math.floor(v * (100 + bonus(S, s.own, k.toLowerCase()) + (k === 'Farm' && F.farm || 0) + (F.sun ? (s.star - 1) * 20 : 0)) / 100); if (k !== 'Farm') v = Math.floor(v * mood(s.res) / 100); else if (s.res < 20) v = Math.floor(v / 2); } return Math.floor(v / 100); }
const owned = (S, e) => { const o = []; for (let i = 0; i < S.sys.length; i++) if (S.sys[i].own === e) o.push(i); return o; };
const fleetCap = (S, e) => Math.min(24, 6 + Math.floor(owned(S, e).length / 3) + Math.min(6, bonus(S, e, 'fleets')));
const range = (S, e) => Math.min(8, 3 + bonus(S, e, 'range')), reachable = (S, e, own = owned(S, e)) => { const n = S.sys.length, D = distances(S), R = range(S, e), o = new Uint8Array(n); for (const a of own) for (let b = 0; b < n; b++) if (D[a * n + b] <= R) o[b] = 1; return o; };
const speedOf = (S, f) => { let v = 9; for (const x of f.ships) v = Math.min(v, SHIPS[x.type].speed); return v + bonus(S, f.own, 'speed'); };
const upkeep = (S, f) => { const n = f.ships.length; return Math.max(1, Math.floor((n + Math.floor(n * n / 24)) * (100 - bonus(S, f.own, 'upkeep') + (DATA.factions[f.own].upkeep || 0)) / 100)); };
const shipCost = (S, e, t) => Math.floor(SHIPS[t].cost * (100 - bonus(S, e, 'cheap')) / 100);
const power = (ships, a = 100, h = 100) => { let A = 0, H = 0; for (const x of ships) { A += SHIPS[x.type].attack; H += SHIPS[x.type].hull * (x.hull == null ? 100 : x.hull) / 100; } return isqrt(Math.floor(A * a / 100) * Math.floor(H * h / 100)); };
const fleetPower = (S, f) => power(f.ships, 100 + bonus(S, f.own, 'attack'), 100 + bonus(S, f.own, 'hull'));
const wallPower = (S, i) => { const s = S.sys[i]; return s.bast ? power(Array(s.bast).fill({ type: 'Bastion' }), 100 + bonus(S, s.own, 'wall'), 100 + bonus(S, s.own, 'wall')) : 0; };
const garrison = (S, i) => { const s = S.sys[i]; return Math.floor((s.wards * 2 + s.bast * 2) * (s.res < 40 ? 70 : 100) / 100) + 1; };
const troops = (S, f) => Math.floor(f.ships.filter(x => x.type === 'Hauler').length * 6 * (100 + bonus(S, f.own, 'landing')) / 100);
function newFleet(S, e, at, types, mission = null) { const f = { id: S.nextId++, own: e, at, path: [], ships: types.map(t => ({ type: t, hull: 100 })), job: mission }; S.fleets.push(f); return f; }
function log(S, e, kind, text, at = -1) { S.log.push({ t: S.turn, e, k: kind, x: text, at }); }
const nameOf = (S, o) => o < 0 ? 'No one' : isEmp(o) ? DATA.factions[o].name : S.sys[S.holds[o - NE].at].name;
function feel(S, a, b, n) { if (a === b) return; n = n > 0 ? Math.floor(n * (100 + bonus(S, b, 'trust')) / 100) : n; S.trust[a][b] = Math.max(-100, Math.min(100, S.trust[a][b] + n)); }
function score(S, e) { let w = 0; for (const s of S.sys) if (s.own === e) w += s.wards * 10 + 15 + s.anchor * 60; for (const f of FIELD) w += S.emp[e].picks[f].length * 12; S.holdTrust[e].forEach((t, i) => { if (S.holds[i].free && t >= 60) w += 25; }); return w; }
function look(S) { // what each empire can see now, and what it remembers
  const n = S.sys.length, D = distances(S), str = new Map(); for (const f of S.fleets) { const k = f.at; if (!str.has(k)) str.set(k, []); str.get(k).push(f); }
  S.now = []; for (let e = 0; e < NE; e++) { const E = S.emp[e], v = new Uint8Array(n); S.now.push(v); if (!E.alive) continue; const mark = (a, r) => { for (let b = 0; b < n; b++) if (D[a * n + b] <= r) v[b] = 1; }; S.sys.forEach((s, i) => { if (s.own === e) mark(i, 2); }); for (const f of S.fleets) if (f.own === e) mark(f.at, f.ships.some(x => x.type === 'Wayfinder') ? 2 : 1); for (let a = 0; a < NE; a++) if (a !== e && S.pact[e][a].Alliance) S.sys.forEach((s, i) => { if (s.own === a) mark(i, 1); });
    for (let i = 0; i < n; i++) if (v[i]) { E.seen[i] = 2; let p = 0, fo = -1; for (const f of str.get(i) || []) if (f.own !== e) { p += fleetPower(S, f); fo = f.own; } E.mem[i] = [S.sys[i].own, S.sys[i].wards, S.sys[i].bast, p, fo, S.turn]; for (const b of S.sys[i].lanes) if (!E.seen[b]) E.seen[b] = 1; } }
}
const view = (S, e, i) => S.emp[e].mem[i]; // [owner, wards, bastions, rival fleet power, fleet owner, turn seen]
// ---- districts: the governor feeds people, powers buildings, then follows the policy
function govern(S, i) {
  const s = S.sys[i], n = s.wards, F = isEmp(s.own) ? DATA.factions[s.own] : null, d = { Farm: 0, Foundry: 0, Reactor: 0, Archive: 0, Exchange: 0, Relay: 0 }, per = Math.max(1, Math.floor(3 * (100 + (F && F.farm || 0) + bonus(S, s.own, 'farm')) / 100));
  const want = DATA.policies[s.pol] || DATA.policies.grow, extra = s.pol === 'grow' ? 3 : 1; d.Farm = Math.min(n, Math.ceil((n + (s.wards < room(s, s.own, S) ? extra : 0)) / per)); let left = n - d.Farm, k = 0, need = 0;
  const pw = Math.max(1, Math.floor(4 * (100 + bonus(S, s.own, 'reactor')) / 100)); while (left > 0) { const t = want[k++ % want.length], eats = t !== 'Exchange'; if (eats && need + 1 > d.Reactor * pw) { if (left < 2) { d.Exchange++; left--; continue; } d.Reactor++; left--; } d[t]++; if (eats) need++; left--; }
  s.dist = d;
}
// ---- orders: the same checks for people and for the computer
function legal(S, e, o) {
  const E = S.emp[e]; if (!E || !E.alive) return 'gone'; const s = S.sys[o.s], f = o.f != null && S.fleets.find(x => x.id === o.f), mine = s && s.own === e;
  if (o.f != null && (!f || f.own !== e)) return 'not your fleet';
  switch (o.t) {
    case 'move': if (!S.sys[o.to]) return 'nowhere'; if (!E.seen[o.to]) return 'unknown star'; if (distances(S)[f.at * S.sys.length + o.to] === 255) return 'no lane'; return reachable(S, e)[o.to] ? '' : 'out of supply range';
    case 'stop': case 'job': return '';
    case 'split': return o.n > 0 && o.n < f.ships.length && S.fleets.filter(x => x.own === e).length < fleetCap(S, e) ? '' : 'cannot split';
    case 'policy': return mine && DATA.policies[o.p] ? '' : 'not your system';
    case 'build': if (!mine) return 'not your system'; if (o.k === 'Anchor') return E.picks.Tides.length >= DATA.anchor.tier && !s.anchor ? '' : 'needs six Tides discoveries'; if (o.k === 'Bastion') return s.bast < 6 ? '' : 'enough Bastions'; return SHIPS[o.k] ? '' : 'unknown project';
    case 'research': return DATA.fields[o.field] && E.picks[o.field].length < 8 ? '' : 'field complete';
    case 'pick': return E.next && DATA.fields[E.next] && (o.p === 0 || o.p === 1) ? '' : 'nothing to pick';
    case 'war': return isEmp(o.to) && o.to !== e && S.emp[o.to].alive && !S.war[e][o.to] ? '' : 'cannot';
    case 'offer': { if (!isEmp(o.to) || o.to === e || !S.emp[o.to].alive || !DATA.pacts[o.k]) return 'cannot'; if (o.k === 'Truce') return S.war[e][o.to] ? '' : 'not at war'; return S.war[e][o.to] ? 'at war' : S.pact[e][o.to][o.k] ? 'already agreed' : ''; }
    case 'gift': return S.holds[o.h] && S.holds[o.h].free && E.influence >= 10 && E.seen[S.holds[o.h].at] ? '' : 'needs 10 influence';
    case 'union': return S.holds[o.h] && S.holds[o.h].free && S.holdTrust[e][o.h] >= 80 && E.influence >= 40 ? '' : 'needs 80 Trust and 40 influence';
    default: return 'unknown order';
  }
}
const inPart = (S, e) => { const p = new Int16Array(S.sys.length).fill(-1); let k = 0; S.sys.forEach((s, i) => { if (s.own !== e || p[i] >= 0) return; const q = [i]; p[i] = k; while (q.length) for (const b of S.sys[q.pop()].lanes) if (p[b] < 0 && S.sys[b].own === e) { p[b] = k; q.push(b); } k++; }); return [p, k]; };
function pathTo(S, a, b, e) { const n = S.sys.length, D = distances(S), out = []; let c = a, g = 0; while (c !== b && g++ < n) { let best = -1, bv = 1e9; for (const x of S.sys[c].lanes) { const v = D[x * n + b] * 100 + (hostile(S, e, S.sys[x].own) && x !== b ? 20 : 0) + x % 7; if (D[x * n + b] < D[c * n + b] && v < bv) { bv = v; best = x; } } if (best < 0) return []; out.push(best); c = best; } return out; }
function wouldAgree(S, a, b, k) { // does a accept b's offer? returns [yes, reason]
  const t = S.trust[a][b], A = S.emp[a]; if (k === 'Truce') { const tired = S.war[a][b] > 25, weak = score(S, a) < score(S, b); return tired || (weak && S.war[a][b] > 8) ? [true, 'We have had enough of this war.'] : [false, 'We believe we can still win this war.']; }
  if (A.foe === b && k !== 'Trade') return [false, 'Your borders worry us too much.']; const need = DATA.pacts[k].trust; return t >= need ? [true, 'We trust you enough for this.'] : [false, 'Our Trust in you is ' + t + '. This needs ' + need + '.'];
}
function apply(S, e, o) {
  if (legal(S, e, o)) { S.bad = (S.bad || 0) + 1; return; } const E = S.emp[e], s = S.sys[o.s], f = o.f != null && S.fleets.find(x => x.id === o.f);
  switch (o.t) {
    case 'move': f.path = pathTo(S, f.at, o.to, e); f.job = o.job || null; break; case 'stop': f.path = []; f.job = null; break; case 'job': f.job = o.j || null; break;
    case 'split': { const g = newFleet(S, e, f.at, []); g.ships = f.ships.splice(f.ships.length - o.n, o.n); break; }
    case 'policy': s.pol = o.p; govern(S, o.s); break;
    case 'build': s.job = { k: o.k, left: Math.floor((o.k === 'Anchor' ? DATA.anchor.cost : shipCost(S, e, o.k)) / (DATA.factions[e].fourth && E.built % 4 === 3 ? 2 : 1)), rep: !!o.rep }; break;
    case 'research': E.field = o.field; break;
    case 'pick': { E.picks[E.next].push(o.p); const d = DATA.fields[E.next][E.picks[E.next].length - 1][o.p]; log(S, e, 'research', 'Discovered ' + d[0]); E.next = null; stale(E); break; }
    case 'war': if (S.pact[e][o.to].Alliance || S.pact[e][o.to].Trade) for (let x = 0; x < NE; x++) feel(S, x, e, -10); S.war[e][o.to] = S.war[o.to][e] = 1; S.pact[e][o.to] = {}; S.pact[o.to][e] = {}; feel(S, o.to, e, -60); feel(S, e, o.to, -20); for (let x = 0; x < NE; x++) if (x !== e && x !== o.to) { feel(S, x, e, -8); if (S.pact[x][o.to].Alliance && !S.war[x][e]) { S.war[x][e] = S.war[e][x] = 1; S.pact[x][e] = {}; S.pact[e][x] = {}; log(S, -1, 'war', nameOf(S, x) + ' honors its alliance and fights ' + nameOf(S, e)); } } log(S, -1, 'war', nameOf(S, e) + ' declared war on ' + nameOf(S, o.to)); break;
    case 'offer': { if (o.to === S.human && !S.auto) { S.asks = (S.asks || []).filter(a => !(a.from === e && a.k === o.k)); S.asks.push({ from: e, k: o.k, t: S.turn }); break; } const [yes, why] = wouldAgree(S, o.to, e, o.k); if (yes) seal(S, e, o.to, o.k); log(S, e, yes ? 'deal' : 'refuse', nameOf(S, o.to) + ': ' + why); break; }
    case 'gift': E.influence -= 10; S.holdTrust[e][o.h] = Math.min(100, S.holdTrust[e][o.h] + Math.floor((S.holds[o.h].wish.includes('gift') ? 12 : 7) * (100 + bonus(S, e, 'trust')) / 100)); E.gave[o.h] = S.turn; break;
    case 'union': { E.influence -= 40; const h = S.holds[o.h]; h.free = false; S.sys[h.at].own = e; S.sys[h.at].pol = 'grow'; for (let x = 0; x < NE; x++) stale(S.emp[x]); log(S, -1, 'union', S.sys[h.at].name + ' joined ' + nameOf(S, e), h.at); break; }
  }
}
function seal(S, a, b, k) { if (k === 'Truce') { S.war[a][b] = S.war[b][a] = 0; S.trust[a][b] = Math.max(S.trust[a][b], -20); S.trust[b][a] = Math.max(S.trust[b][a], -20); } else S.pact[a][b][k] = S.pact[b][a][k] = S.turn; log(S, -1, 'deal', nameOf(S, a) + ' and ' + nameOf(S, b) + (k === 'Truce' ? ' stopped fighting' : ' agreed: ' + k)); }
// ---- a turn
function move(S) {
  for (const f of S.fleets) { let steps = speedOf(S, f); while (steps-- > 0 && f.path.length) { const to = f.path[0]; if (!S.sys[f.at].lanes.includes(to)) { f.path = []; break; } const o = S.sys[to].own; if (isEmp(o) && o !== f.own && !S.war[f.own][o] && !S.pact[f.own][o].Lanes && !S.pact[f.own][o].Alliance && !f.ships.every(x => x.type === 'Wayfinder')) { f.path = []; break; } f.at = f.path.shift(); if (hostile(S, f.own, o) || S.fleets.some(g => g.at === f.at && hostile(S, f.own, g.own))) { f.path = []; break; } } }
}
function findBattles(S) { // one battle per star per turn, between the two strongest rivals there
  const out = [], by = new Map(); for (const f of S.fleets) { if (!by.has(f.at)) by.set(f.at, []); by.get(f.at).push(f); }
  for (const [at, fl] of [...by].sort((a, b) => a[0] - b[0])) { const s = S.sys[at], str = new Map(); for (const f of fl) str.set(f.own, (str.get(f.own) || 0) + fleetPower(S, f)); if (isEmp(s.own) && s.bast) str.set(s.own, (str.get(s.own) || 0) + wallPower(S, at));
    let best = null; const k = [...str.keys()].sort((a, b) => a - b); for (const a of k) for (const b of k) if (a < b && hostile(S, a, b) && (!best || str.get(a) + str.get(b) > best.v)) best = { a, b, v: str.get(a) + str.get(b) };
    if (best && best.v > 0) { const def = best.a === s.own ? best.a : best.b, att = def === best.a ? best.b : best.a; out.push({ at, att, def }); } }
  return out;
}
function setBattle(S, q) { const side = e => { const ships = []; for (const f of S.fleets) if (f.own === e && f.at === q.at) f.ships.forEach((x, i) => ships.push({ type: x.type, hull: x.hull, ref: [f.id, i] })); if (S.sys[q.at].own === e) for (let i = 0; i < S.sys[q.at].bast; i++) ships.push({ type: 'Bastion', hull: 100, ref: null }); const wall = S.sys[q.at].own === e ? Math.floor(bonus(S, e, 'wall') / 3) : 0; return { ships, attack: 100 + bonus(S, e, 'attack') + wall, hull: 100 + bonus(S, e, 'hull') + wall }; }; return newBattle(side(q.att), side(q.def), S.seed * 7 + S.turn * 1013 + q.at * 17); }
function fight(S, q, mine) { // mine: the human's stances round by round, if they commanded this battle
  let b = setBattle(S, q); while (!b.over) { const h = mine && mine[b.round], o = [chooseOrders(b, 0, battleRoll(b, 0)), chooseOrders(b, 1, battleRoll(b, 1))]; if (h) o[q.att === S.human ? 0 : 1] = h; b = resolveRound(b, o).battle; }
  const a = strength(b, 0), d = strength(b, 1), s = S.sys[q.at], gone = [0, 0]; for (const x of b.ships) { if (x.hull <= 0) gone[x.side]++; if (x.ref) { const f = S.fleets.find(g => g.id === x.ref[0]); if (f) f.ships[x.ref[1]].hull = x.hull <= 0 ? 0 : Math.max(1, Math.floor(100 * x.hull / x.max)); } else if (x.hull <= 0) s.bast--; }
  for (const f of S.fleets) if (f.at === q.at) f.ships = f.ships.filter(x => x.hull > 0); S.fleets = S.fleets.filter(f => f.ships.length);
  const win = b.winner === 0 ? q.att : b.winner === 1 ? q.def : -1, lose = win === q.att ? q.def : q.att; if (win < 0) back(S, q.at, a > d ? q.def : q.att); else back(S, q.at, lose);
  for (const e of [q.att, q.def]) for (let i = 0; i < S.sys.length; i++) if (S.sys[i].own === e && win >= 0) nudge(S.sys[i], e === win ? 1 : -2, e === win ? 'Victory at ' + s.name : 'Defeat at ' + s.name);
  log(S, -1, 'battle', (win < 0 ? 'Neither side broke at ' : nameOf(S, win) + ' won at ') + s.name + '. Losses: ' + nameOf(S, q.att) + ' ' + gone[0] + ', ' + nameOf(S, q.def) + ' ' + gone[1], q.at); S.battles = (S.battles || 0) + 1; return win;
}
function back(S, at, e) { const own = owned(S, e), n = S.sys.length, D = distances(S); if (S.sys[at].own === e) return; for (const f of S.fleets) if (f.at === at && f.own === e) { let best = -1; for (const o of own) if (best < 0 || D[at * n + o] < D[at * n + best]) best = o; if (best < 0) continue; const p = pathTo(S, at, best, e); if (p.length) { f.at = p[0]; f.path = p.slice(1); f.job = null; } } }
function nudge(s, n, why) { s.res = Math.max(0, Math.min(100, s.res + n)); s.why.push([why, n]); }
function take(S, i, e, how) { const s = S.sys[i], was = s.own; s.own = e; s.job = null; s.unrest = 0; s.anchor = 0; s.pol = 'grow'; if (s.hold >= 0) S.holds[s.hold].free = false; for (let x = 0; x < NE; x++) stale(S.emp[x]); if (isEmp(was) && DATA.factions[was].grief) for (const j of owned(S, was)) nudge(S.sys[j], -DATA.factions[was].grief, 'The loss of ' + s.name); s.res = how === 'landing' ? 30 : 55; s.why = [[how === 'landing' ? 'Taken by force' : 'Joined us', 0]]; govern(S, i); }
function landings(S) {
  for (const f of S.fleets) { const s = S.sys[f.at], T = troops(S, f); if (f.path.length) continue;
    if (T && f.job === 'Strike' && s.own !== f.own && s.wards && (s.own < 0 || atWar(S, f.own, s.own)) && !S.fleets.some(g => g.at === f.at && hostile(S, f.own, g.own)) && !s.bast && canHold(S, f.own)) { const g = garrison(S, f.at), a = Math.floor(T * (80 + roll(S, 'event', 41)) / 100); f.ships = f.ships.filter(x => x.type !== 'Hauler'); if (a >= g) { const was = s.own; take(S, f.at, f.own, 'landing'); if (s.wards > 1) s.wards--; log(S, -1, 'taken', nameOf(S, f.own) + ' took ' + s.name + (was >= 0 ? ' from ' + nameOf(S, was) : ''), f.at); if (isEmp(was)) feel(S, was, f.own, -20); } else log(S, -1, 'landing', 'A landing at ' + s.name + ' failed', f.at); }
    else if (s.own < 0 && !s.wards && f.job === 'Settle' && canHold(S, f.own)) { const k = f.ships.findIndex(x => x.type === 'Seedship'); if (k >= 0) { f.ships.splice(k, 1); Object.assign(s, { own: f.own, wards: 1, grow: 0, res: 60, hungry: 0, pol: 'grow', why: [['A new settlement', 0]] }); govern(S, f.at); stale(S.emp[f.own]); log(S, f.own, 'settle', 'Settled ' + s.name, f.at); } } }
  S.fleets = S.fleets.filter(f => f.ships.length);
}
const canHold = (S, e) => owned(S, e).length < (DATA.factions[e].maxSystems || 999);
function economy(S) {
  for (let e = 0; e < NE; e++) { const E = S.emp[e]; if (!E.alive) continue; const own = owned(S, e), F = DATA.factions[e], [part, k] = inPart(S, e), food = Array(k).fill(0); let cr = 0, ins = 0, inf = 1;
    for (const i of own) { const s = S.sys[i]; food[part[i]] += output(S, i, 'Farm') - s.wards; const pw = output(S, i, 'Reactor'), eat = s.dist.Foundry + s.dist.Archive + s.dist.Relay, ok = eat ? Math.min(100, Math.floor(100 * pw / eat)) : 100; s.short = ok < 100; cr += Math.floor(s.wards * mood(s.res) / 200) + 1 + output(S, i, 'Exchange'); ins += Math.floor(output(S, i, 'Archive') * ok / 100); inf += Math.floor(output(S, i, 'Relay') * ok / 100); s.ind = Math.floor(output(S, i, 'Foundry') * ok / 100) + 1; build(S, i, E); if (s.idle) cr += Math.floor(s.ind / 4); }
    let wards = 0; for (const i of own) wards += S.sys[i].wards; for (let o = 0; o < NE; o++) if (o !== e) { if (S.pact[e][o].Trade) { let w = 0; for (const s of S.sys) if (s.own === o) w += s.wards; cr += Math.floor(Math.min(w, wards) / 4); } if (S.pact[e][o].Study) ins += Math.floor(ins / 10); }
    let cost = 0; for (const f of S.fleets) if (f.own === e) cost += upkeep(S, f); E.net = cr - cost; E.ins = ins; E.inf = inf; E.credits += cr - cost; E.influence += inf;
    if (E.credits < 0) { E.broke++; const fl = S.fleets.filter(f => f.own === e).sort((a, b) => b.ships.length - a.ships.length || a.id - b.id)[0]; if (E.broke > 2 && fl) { fl.ships.pop(); log(S, e, 'broke', 'A ship left for want of pay', fl.at); } for (const i of own) nudge(S.sys[i], -2, 'Unpaid wages'); if (E.credits < -100) E.credits = -100; } else E.broke = 0;
    for (const i of own) grow(S, i, food[part[i]], own.length, F);
    research(S, e, ins); }
  for (const h of S.holds) if (h.free) { const s = S.sys[h.at]; if (S.turn % 12 === 0 && s.wards < room(s, -1, S)) { s.wards++; govern(S, h.at); } } S.fleets = S.fleets.filter(f => f.ships.length);
}
function build(S, i, E) { const s = S.sys[i]; s.idle = !s.job; if (!s.job) return; s.job.left -= s.ind; if (s.job.left > 0) return; const k = s.job.k, rep = s.job.rep; s.job = null; if (k === 'Bastion') s.bast++; else if (k === 'Anchor') { s.anchor = 1; log(S, -1, 'anchor', nameOf(S, s.own) + ' raised a Tide Anchor at ' + s.name, i); } else { const fl = S.fleets.filter(f => f.own === s.own), solo = k === 'Wayfinder' || k === 'Seedship', home = !solo && fl.find(f => f.at === i && !f.path.length && f.ships.length < 12 && !f.ships.some(x => x.type === 'Wayfinder' || x.type === 'Seedship')); if (home) home.ships.push({ type: k, hull: 100 }); else if (fl.length < fleetCap(S, s.own)) newFleet(S, s.own, i, [k]); else { s.job = { k, left: 0, rep }; s.wait = 1; return; } } E.built++; s.wait = 0; log(S, s.own, 'built', s.name + ' finished a ' + k, i); if (rep) apply(S, s.own, { t: 'build', s: i, k, rep }); }
function grow(S, i, food, parts, F) { const s = S.sys[i], cap = room(s, s.own, S); if (food < 0) { s.hungry++; nudge(s, -3, 'Not enough provisions'); if (s.hungry > 5 && s.wards > 1) { s.wards--; s.hungry = 3; govern(S, i); log(S, s.own, 'famine', s.name + ' lost a ward to hunger', i); } return; } s.hungry = 0; if (s.wards >= cap || s.res < 20) return; s.grow += Math.floor((DATA.growth.base * 100 + Math.min(DATA.growth.cap, Math.floor(food / Math.max(1, isqrt(parts)))) * 100) * (100 + (F.growth || 0) + bonus(S, s.own, 'growth')) / 10000); const need = DATA.growth.first + DATA.growth.step * s.wards; if (s.grow >= need) { s.grow -= need; s.wards++; govern(S, i); } }
function resolveMood(S) {
  for (let i = 0; i < S.sys.length; i++) { const s = S.sys[i]; if (!isEmp(s.own)) continue; const rest = 60 + bonus(S, s.own, 'calm'), step = DATA.factions[s.own].slowResolve && s.res < rest ? 1 : 2; const wars = S.war[s.own].filter(x => x > 20).length; if (wars) nudge(s, -wars, 'A long war'); const camp = S.fleets.some(f => f.at === i && hostile(S, f.own, s.own)); if (camp) nudge(s, -5, 'Rival ships overhead'); if (s.res !== rest) { const d = s.res < rest ? Math.min(step, rest - s.res) : -Math.min(step, s.res - rest); nudge(s, d, d > 0 ? 'Settling down' : 'Good news fades'); }
    if (s.res < 20) { if (++s.unrest >= 3) { const e = s.own; s.own = -1; s.job = null; s.unrest = 0; s.res = 50; s.bast = 0; log(S, -1, 'revolt', s.name + ' broke away from ' + nameOf(S, e), i); if (s.hold >= 0) { S.holds[s.hold].free = true; s.own = NE + s.hold; for (let x = 0; x < NE; x++) S.holdTrust[x][s.hold] = x === e ? -20 : 10; } } } else s.unrest = 0; }
}
function research(S, e, ins) { const E = S.emp[e]; E.insight += ins; if (E.next) return; if (E.picks[E.field].length >= 8) { const f = FIELD.find(x => E.picks[x].length < 8); if (!f) return; E.field = f; } const c = DATA.tierCost[E.picks[E.field].length]; if (E.insight >= c) { E.insight -= c; E.next = E.field; } }
function diplomacy(S) {
  const avg = Array(NE).fill(0), D = distances(S), n = S.sys.length; for (let e = 0; e < NE; e++) { const o = owned(S, e); avg[e] = o.length ? Math.floor(o.reduce((a, i) => a + S.sys[i].res, 0) / o.length) : 0; }
  for (let a = 0; a < NE; a++) for (let b = 0; b < NE; b++) if (a !== b && S.emp[a].alive && S.emp[b].alive) { if (S.war[a][b]) { S.war[a][b]++; if (S.turn % 3 === 0) feel(S, a, b, -1); } else { const p = S.pact[a][b]; if (S.turn % 4 === 0) feel(S, a, b, (p.Trade ? 1 : 0) + (p.Lanes ? 1 : 0) + (p.Study ? 1 : 0) + (S.trust[a][b] < 0 ? 1 : 0)); for (let x = 0; x < NE; x++) if (x !== a && x !== b && S.war[a][x] && S.war[b][x] && S.turn % 4 === 0) feel(S, a, b, 2); } }
  for (let e = 0; e < NE; e++) if (S.emp[e].alive) S.holds.forEach((h, k) => { if (!h.free) return; let d = 0; for (const w of h.wish) d += w === 'peace' ? (S.war[e].some(x => x) ? -1 : 1) : w === 'gift' ? (S.turn - (S.emp[e].gave[k] || -99) < 10 ? 1 : 0) : w === 'shield' ? (S.fleets.some(f => f.own === e && !f.path.length && D[f.at * n + h.at] <= 1 && f.ships.length > 2) ? 1 : 0) : w === 'trade' ? (S.pact[e].some(p => p.Trade) ? 1 : 0) : w === 'learn' ? (FIELD.reduce((m, f) => m + S.emp[e].picks[f].length, 0) >= 8 ? 1 : 0) : avg[e] >= 65 ? 1 : 0; const t = S.holdTrust[e][k]; if (S.turn % 3 === 0) S.holdTrust[e][k] = Math.max(-100, Math.min(t > 60 && d > 0 && S.turn % 6 ? t : 100, t + d)); });
}
function ebb(S) { // from turn 141 the outermost lanes fail, ten turns after a warning, but never cut the map in two
  if (S.endless) return; for (const w of S.warn || []) if (w.t === S.turn) { const [a, b] = w.l; S.sys[a].lanes = S.sys[a].lanes.filter(x => x !== b); S.sys[b].lanes = S.sys[b].lanes.filter(x => x !== a); S.fail.push(w.l); log(S, -1, 'ebb', 'The lane between ' + S.sys[a].name + ' and ' + S.sys[b].name + ' went dark', a); } S.warn = (S.warn || []).filter(w => w.t > S.turn);
  if (S.turn < 131 || S.turn > 230 || S.turn % 5) return; const n = S.sys.length; let cx = 0, cy = 0; for (const s of S.sys) { cx += s.x; cy += s.y; } cx = Math.floor(cx / n); cy = Math.floor(cy / n); const c = []; S.sys.forEach((s, a) => s.lanes.forEach(b => { if (a < b && !S.warn.some(w => w.l[0] === a && w.l[1] === b)) c.push([(s.x + S.sys[b].x - 2 * cx) ** 2 + (s.y + S.sys[b].y - 2 * cy) ** 2, a, b]); })); c.sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  for (const [, a, b] of c) { const seen = new Uint8Array(n), q = [0]; seen[0] = 1; let k = 1; while (q.length) { const u = q.pop(); for (const v of S.sys[u].lanes) if (!seen[v] && !(u === a && v === b) && !(u === b && v === a) && !S.warn.some(w => (w.l[0] === u && w.l[1] === v) || (w.l[0] === v && w.l[1] === u))) { seen[v] = 1; k++; q.push(v); } } if (k === n) { S.warn.push({ t: S.turn + 10, l: [a, b] }); log(S, -1, 'warn', 'The lane between ' + S.sys[a].name + ' and ' + S.sys[b].name + ' will fail in 10 turns', a); break; } }
}
function endings(S) {
  let all = 0; const w = Array(NE).fill(0), an = Array(NE).fill(0); for (const s of S.sys) if (isEmp(s.own)) { all += s.wards; w[s.own] += s.wards; an[s.own] += s.anchor; } else all += s.wards; const sc = S.emp.map(E => E.alive ? score(S, E.id) : 0), top = Math.max(...sc), free = S.holds.filter(h => h.free), V = DATA.victory;
  for (const E of S.emp) { const e = E.id; if (!E.alive) continue; if (!owned(S, e).length) { E.alive = false; S.fleets = S.fleets.filter(f => f.own !== e); log(S, -1, 'fall', nameOf(S, e) + ' has fallen'); continue; } E.dom = w[e] * 100 >= all * V.dominion ? E.dom + 1 : 0; const back = S.holds.filter((h, k) => (h.free && S.holdTrust[e][k] >= 60 && S.holdTrust.every((t, x) => x === e || t[k] <= S.holdTrust[e][k])) || S.sys[h.at].own === e && !h.free && !h.forced).length; E.back = back; E.con = S.holds.length && back * 100 >= S.holds.length * V.concord ? E.con + 1 : 0; E.anc = an[e];
    if (S.won) continue; if (E.dom >= V.dominionTurns) S.won = { e, how: 'Dominion' }; else if (an[e] >= V.anchors) S.won = { e, how: 'Anchor' }; else if (E.con >= V.concordTurns) S.won = { e, how: 'Concord' };
    E.weak = sc[e] * 10 < top ? E.weak + 1 : 0; if (E.weak >= 15 && !(e === S.human && !S.auto)) { let b = -1; for (let x = 0; x < NE; x++) if (x !== e && S.emp[x].alive && canHold(S, x) && (b < 0 || S.trust[e][x] > S.trust[e][b])) b = x; if (b >= 0) { for (const i of owned(S, e)) take(S, i, b, 'join'); S.fleets = S.fleets.filter(f => f.own !== e); E.alive = false; log(S, -1, 'join', nameOf(S, e) + ' joined ' + nameOf(S, b)); } } }
  const left = S.emp.filter(E => E.alive); if (!S.won && left.length === 1) S.won = { e: left[0].id, how: 'Dominion' }; if (!S.won && !S.endless && S.turn >= V.last) S.won = { e: sc.indexOf(top), how: 'Legacy' }; if (S.won && !S.won.t) { S.won.t = S.turn; log(S, -1, 'won', nameOf(S, S.won.e) + ' won by ' + S.won.how); }
}
function tidy(S) { // merge idle fleets that share a star, mend ships, forget old events
  const at = new Map(), own = S.sys; for (const f of S.fleets) { if (!f.ships.length) continue; if (own[f.at].own === f.own) { const fix = 10 + bonus(S, f.own, 'repair'); for (const x of f.ships) x.hull = Math.min(100, x.hull + fix); } if (f.path.length || f.job === 'Settle' || f.job === 'Explore' || f.apart || f.ships.some(x => x.type === 'Wayfinder' || x.type === 'Seedship')) continue; const k = f.own * 1000 + f.at, g = at.get(k); if (g && g.ships.length + f.ships.length <= 12) { g.ships.push(...f.ships); f.ships = []; if (f.job) g.job = f.job; } else at.set(k, f); }
  S.fleets = S.fleets.filter(f => f.ships.length); for (const s of S.sys) if (s.why.length > 6) s.why = s.why.slice(-6); if (S.log.length && S.log[0].t < S.turn - 30) S.log = S.log.filter(l => l.t >= S.turn - 30);
}
function resolveTurn(S, orders = {}, think) { // orders: { empire: [order...] , battles: { star: [stances...] } }; think: the AI's order maker
  S = structuredClone(S); for (let e = 0; e < NE; e++) if (S.emp[e].alive) { stale(S.emp[e]); const list = e === S.human && !S.auto ? orders[e] || [] : think ? think(S, e) : orders[e] || []; for (const o of list) apply(S, e, o); }
  for (const a of orders.agree || []) { const k = (S.asks || []).findIndex(x => x.from === a.from && x.k === a.k); if (k >= 0) { S.asks.splice(k, 1); if (a.yes && !legal(S, a.from, { t: 'offer', to: S.human, k: a.k })) seal(S, S.human, a.from, a.k); else feel(S, a.from, S.human, -2); } } S.asks = (S.asks || []).filter(a => S.turn - a.t < 6);
  for (const s of S.sys) s.why = []; move(S); for (const q of findBattles(S)) fight(S, q, orders.battles && orders.battles[q.at]); landings(S); economy(S); resolveMood(S); diplomacy(S); ebb(S); endings(S); tidy(S); S.turn++; for (const E of S.emp) stale(E); look(S); if (S.turn % 10 === 0) S.hist.push([S.turn, ...S.emp.map(E => E.alive ? score(S, E.id) : 0)]); return S;
}
function comingBattles(S, orders, think) { // the human's battles this turn, before committing: same movement, same seeds
  S = structuredClone(S); for (let e = 0; e < NE; e++) if (S.emp[e].alive) { stale(S.emp[e]); for (const o of e === S.human ? orders[e] || [] : think(S, e)) apply(S, e, o); }
  for (const a of orders.agree || []) if (a.yes && !legal(S, a.from, { t: 'offer', to: S.human, k: a.k })) seal(S, S.human, a.from, a.k); move(S); return findBattles(S).filter(q => q.att === S.human || q.def === S.human).map(q => ({ ...q, battle: setBattle(S, q) }));
}
function check(S) { // things that must always be true
  const bad = [], ids = new Set(); for (const [i, s] of S.sys.entries()) { if (s.wards < 0 || s.wards > 14) bad.push('wards ' + i); if (s.res < 0 || s.res > 100) bad.push('resolve ' + i); if (isEmp(s.own) && !S.emp[s.own].alive) bad.push('dead owner ' + i); if (isEmp(s.own) && !s.wards) bad.push('empty owned ' + i); if (s.wards && Object.values(s.dist).reduce((a, b) => a + b, 0) !== s.wards) bad.push('districts ' + i); for (const b of s.lanes) if (!S.sys[b].lanes.includes(i)) bad.push('one-way lane ' + i); }
  for (const f of S.fleets) { if (ids.has(f.id)) bad.push('twin fleet'); ids.add(f.id); if (!f.ships.length || f.ships.length > 12) bad.push('fleet size ' + f.ships.length); if (!S.emp[f.own].alive) bad.push('ghost fleet'); for (const x of f.ships) if (!(x.hull > 0 && x.hull <= 100)) bad.push('hull'); } for (const E of S.emp) { if (!Number.isInteger(E.credits) || !Number.isInteger(E.insight) || !Number.isInteger(E.influence)) bad.push('not whole ' + E.id); if (S.fleets.filter(f => f.own === E.id).length > 24) bad.push('too many fleets'); } if (S.bad) bad.push('illegal orders ' + S.bad); return bad;
}
function hash(S) { const t = JSON.stringify([S.turn, S.sys, S.fleets, S.emp.map(E => [E.credits, E.insight, E.influence, E.picks, E.mem]), S.war, S.trust, S.holdTrust, S.rand]); let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return (h >>> 0).toString(16); }
if (typeof module !== 'undefined') module.exports = { NE, FIELD, newGame, resolveTurn, comingBattles, legal, check, hash, view, distances, reachable, range, owned, output, room, mood, bonus, power, fleetPower, wallPower, garrison, troops, speedOf, upkeep, fleetCap, shipCost, score, isEmp, atWar, hostile, wouldAgree, nameOf, canHold, roll, setBattle, pathTo };
