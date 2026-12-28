// Combat flow mocks. Required by build.cjs. Battlefields are SVG drawn in perspective (camera looking
// down at about 35 degrees) at the CSS pixel size of their box, so text is never scaled below its stated
// size. Numbers are illustrative; rules follow docs/rules.md section 7
// (the 1999 manual's orders, groups by ship class, class targeting).
module.exports = ({ out, ins, E, A }) => {
const COL = { accord: '#8fc4ff', korvath: '#ff7a63', veyl: '#54d39a' };
const SHIPS = {
  fc: ['accord', 'fed_command_ship_i', 'Galaxy'], fr: ['accord', 'fed_cruiser_ii', 'Ambassador'],
  ff: ['accord', 'fed_destroyer_i', 'Miranda'], fs: ['accord', 'fed_scout_i', 'Oberth'],
  ft: ['accord', 'fed_transport_i', 'London'],
  kc: ['korvath', 'kling_command_ship_i', 'Vor&#39;cha'], kr: ['korvath', 'kling_cruiser_ii', 'K&#39;t&#39;inga'], kf: ['korvath', 'kling_destroyer_i', 'May&#39;Duj'],
  rc: ['veyl', 'rom_command_ship_ii', 'D&#39;Deridex'], rr: ['veyl', 'rom_cruiser_iii', 'R&#39;derex'], rf: ['veyl', 'rom_destroyer_ii', 'D&#39;ridren'],
};
const src = k => `${A}ships/${SHIPS[k][1]}.webp`;
const pic = (k, w = 48) => `<img class="ship glow-${SHIPS[k][0]}" src="${src(k)}" alt="${SHIPS[k][2]}" width="${w}" height="${Math.round(w * .84)}" style="width:${w}px;height:${Math.round(w * .84)}px;object-fit:contain">`;

// ---------- tactical field ----------
let uid = 0;
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const f1 = n => n.toFixed(1);
// Group x,y are positions on the battle plane, given as if seen from straight above in a w by h box.
// P is the perspective strength; the plane is projected and then fitted between margins mt and mb.
const camera = (w, h, mt, mb, k, P = .5) => {
  const sc = v => 1 / (1 - v * P), Y = v => v * sc(v), y0 = Y(-.5), y1 = Y(.5);
  const at = (u, v) => [w / 2 + u * w * k * sc(v), mt + (h - mt - mb) * (Y(v) - y0) / (y1 - y0)];
  return { sc, at };
};
function field({ w, h, mode, cls = '', groups: flat, beams = [], torps = [], dmg = [], boom = [], labels = true, mt, mb, planet = 'gasgiant' }) {
  const id = 'f' + (++uid), r = rng(7 + uid);
  const small = w < 500, cam = camera(w, h, mt ?? (small ? 50 : h * .13), mb ?? (small ? 26 : h * .07), mode === 'lanes' ? .92 : .97);
  const groups = flat.map(g => {
    const u = g.x / w - .5, v = g.y / h - .5, s = cam.sc(v), [gx, gy] = cam.at(u, v), sz = g.sz * s * .98;
    return { ...g, gx, gy, sz, s, x: gx, y: gy - sz * (g.alt ?? .46) };
  });
  const G = Object.fromEntries(groups.map(g => [g.id, g]));
  const path = pts => pts.map(([u, v], i) => `${i ? 'L' : 'M'}${cam.at(u, v).map(f1).join(' ')}`).join('');
  const oval = (rx, ry) => path(Array.from({ length: 73 }, (_, i) => [rx * Math.cos(i / 72 * Math.PI * 2), ry * Math.sin(i / 72 * Math.PI * 2)])) + 'Z';
  let s = `<svg class="tac ${cls}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="system-ui,sans-serif" role="img" aria-label="Tactical view in perspective">
<defs><radialGradient id="${id}n1"><stop offset="0" stop-color="#2b4f9e" stop-opacity=".42"/><stop offset="1" stop-color="#2b4f9e" stop-opacity="0"/></radialGradient>
<radialGradient id="${id}n2"><stop offset="0" stop-color="#7a2f6e" stop-opacity=".38"/><stop offset="1" stop-color="#7a2f6e" stop-opacity="0"/></radialGradient>
${Object.entries(COL).map(([k, c]) => `<radialGradient id="${id}g-${k}"><stop offset="0" stop-color="${c}" stop-opacity=".4"/><stop offset=".55" stop-color="${c}" stop-opacity=".12"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('')}
<radialGradient id="${id}p" cx=".3" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".15"/><stop offset=".6" stop-color="#000" stop-opacity=".25"/><stop offset="1" stop-color="#000" stop-opacity=".92"/></radialGradient>
<clipPath id="${id}c"><circle cx="${w * .9}" cy="${h * .02}" r="${w * (small ? .2 : .13)}"/></clipPath>
<radialGradient id="${id}x"><stop offset="0" stop-color="#fff"/><stop offset=".25" stop-color="#ffe08a"/><stop offset=".6" stop-color="#ff7a2f" stop-opacity=".85"/><stop offset="1" stop-color="#ff3b2f" stop-opacity="0"/></radialGradient></defs>
<rect width="${w}" height="${h}" fill="#03060f"/>
<ellipse cx="${w * .15}" cy="${h * .1}" rx="${w * .6}" ry="${h * .4}" fill="url(#${id}n1)"/><ellipse cx="${w * .7}" cy="${h * .3}" rx="${w * .55}" ry="${h * .36}" fill="url(#${id}n2)"/>`;
  for (let i = 0; i < w * h / 2400; i++) s += `<circle cx="${f1(r() * w)}" cy="${f1(r() * h)}" r="${r() < .93 ? .7 : 1.5}" fill="#fff" opacity="${(.18 + r() * .55).toFixed(2)}"/>`;
  { const R = w * (small ? .2 : .13), px = w * .9, py = h * .02;
    s += `<g opacity=".8"><g clip-path="url(#${id}c)"><image href="${A}planets/${planet}01.webp" x="${px - R * 2}" y="${py - R}" width="${R * 4}" height="${R * 2}" preserveAspectRatio="none"/><circle cx="${px}" cy="${py}" r="${R}" fill="url(#${id}p)"/></g></g>`; }
  const line = (d, c, dash = '', o = .6) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="7" opacity=".09"/><path d="${d}" fill="none" stroke="${c}" stroke-width="1.3" opacity="${o}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
  const tag = (x, y, t, anchor = 'start') => labels ? `<text x="${f1(x)}" y="${f1(y)}" font-size="12" font-weight="700" letter-spacing="1.5" text-anchor="${anchor}" fill="#8fa6d6" stroke="#040813" stroke-width="4" paint-order="stroke">${t}</text>` : '';
  // faint grid on the plane, for depth
  for (let i = -8; i <= 8; i++) s += `<path d="${path([[i / 10, -.5], [i / 10, .55]])}" stroke="#6f95e0" stroke-width="1" opacity=".16" fill="none"/>`;
  for (let i = -5; i <= 5; i++) s += `<path d="${path([[-.9, i / 10], [.9, i / 10]])}" stroke="#6f95e0" stroke-width="1" opacity=".16" fill="none"/>`;
  if (mode === 'rings') {
    for (const [rx, ry, n, d] of [[.475, .485, 'LONG', '3 6'], [.325, .34, 'MEDIUM', '12 7'], [.165, .2, 'CLOSE', '']]) {
      const o = oval(rx, ry);
      s += `<path d="${o}" fill="#5f86d8" fill-opacity=".055"/>` + line(o, '#7fb0ff', d, .7);
      const [x, y] = cam.at(0, -ry); s += tag(x, y + 16, n, 'middle');
    }
    const [x, y] = cam.at(0, 0); s += `<ellipse cx="${x}" cy="${y}" rx="6" ry="3" fill="#8fa6d6"/>`;
  } else {
    const cuts = [-.5, -.3, -.11, .11, .3, .5], names = ['LONG', 'MEDIUM', 'CLOSE', 'MEDIUM', 'LONG'], op = [.025, .06, .12, .06, .025];
    names.forEach((n, i) => {
      s += `<path d="${path([[-.9, cuts[i]], [.9, cuts[i]], [.9, cuts[i + 1]], [-.9, cuts[i + 1]]])}Z" fill="#5f86d8" fill-opacity="${op[i]}"/>`;
      s += line(path([[-.9, cuts[i]], [.9, cuts[i]]]), '#7fb0ff', i === 2 || i === 3 ? '' : '10 6');
      s += tag(7, cam.at(0, cuts[i])[1] + 15, n);
    });
  }
  // shadows and drop lines first, so ships and fire sit above them
  for (const g of groups) {
    const c = COL[SHIPS[g.kind][0]], sz = g.sz;
    s += `<ellipse cx="${f1(g.gx)}" cy="${f1(g.gy)}" rx="${f1(sz * .4)}" ry="${f1(sz * .13)}" fill="#000" opacity=".65"/><ellipse cx="${f1(g.gx)}" cy="${f1(g.gy)}" rx="${f1(sz * .4)}" ry="${f1(sz * .13)}" fill="none" stroke="${c}" stroke-width="1.3" opacity=".7"/>`;
    s += `<path d="M${f1(g.gx)} ${f1(g.gy)}V${f1(g.y)}" stroke="${c}" stroke-width="1.2" opacity=".7" stroke-dasharray="2 3"/><circle cx="${f1(g.gx)}" cy="${f1(g.gy)}" r="2.2" fill="${c}"/>`;
    if (g.sel) s += `<ellipse cx="${f1(g.gx)}" cy="${f1(g.gy)}" rx="${f1(sz * .62)}" ry="${f1(sz * .23)}" fill="#ffffff10" stroke="#fff" stroke-width="2.2" stroke-dasharray="8 5"/>`;
  }
  const pt = (k, to) => { const g = G[k], t = G[to], dx = t.x - g.x, dy = t.y - g.y, l = Math.hypot(dx, dy) || 1, off = g.sz * .32; return [g.x + dx / l * off, g.y + dy / l * off]; };
  for (const [from, to, spread = 0] of beams) {
    const side = SHIPS[G[from].kind][0], c = COL[side], [x1, y1] = pt(from, to), [x2, y2] = pt(to, from), w1 = 2.2 * G[from].s, w2 = 2.2 * G[to].s;
    const d = `M${f1(x1)} ${f1(y1 + spread / 3)}L${f1(x2 + spread)} ${f1(y2)}`, l = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / l, ny = (x2 - x1) / l;
    s += `<path d="${d}" stroke="${c}" stroke-width="8" opacity=".22" stroke-linecap="round"/><path d="${d}" stroke="${side === 'accord' ? '#ffe2a0' : side === 'veyl' ? '#c9ffd9' : '#ffb3a4'}" stroke-width="${f1((w1 + w2) / 2)}" ${side === 'accord' ? '' : 'stroke-dasharray="14 4"'}/>`;
    s += `<circle cx="${f1(x1)}" cy="${f1(y1 + spread / 3)}" r="${f1(w1 * 1.6)}" fill="#fff" opacity=".8"/>`;
  }
  for (const [from, to, at = .55, spread = 14] of torps) {
    const side = SHIPS[G[from].kind][0], c = side === 'accord' ? '#ffb347' : side === 'veyl' ? '#7dffb0' : '#ff5a47';
    const [x1, y1] = pt(from, to), [x2, y2] = pt(to, from), dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    for (const [dt, off] of [[0, spread], [.13, spread * .45]]) {
      const t = at + dt, x = x1 + dx * t + nx * off, y = y1 + dy * t + ny * off, k = G[from].s + (G[to].s - G[from].s) * t;
      for (let i = 5; i >= 1; i--) s += `<circle cx="${f1(x - dx / l * i * 7 * k)}" cy="${f1(y - dy / l * i * 7 * k)}" r="${f1((3.8 - i * .55) * k)}" fill="${c}" opacity="${(.8 - i * .13).toFixed(2)}"/>`;
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(9 * k)}" fill="${c}" opacity=".28"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(3.8 * k)}" fill="#fff" stroke="${c}" stroke-width="1.6"/>`;
    }
  }
  // ships as upright billboards, far ones first
  for (const g of [...groups].sort((a, b) => a.gy - b.gy)) {
    const [side] = SHIPS[g.kind], c = COL[side], sz = g.sz, ih = sz * .84;
    const flip = mode === 'rings' && side === 'accord' ? `transform="translate(${f1(2 * g.x)} 0) scale(-1 1)"` : '';
    if (g.cloak) {
      s += `<ellipse cx="${f1(g.x)}" cy="${f1(g.y)}" rx="${f1(sz * .68)}" ry="${f1(sz * .42)}" fill="${c}" fill-opacity=".07" stroke="${c}" stroke-width="1.5" stroke-dasharray="3 6"/><ellipse cx="${f1(g.x)}" cy="${f1(g.y)}" rx="${f1(sz * .46)}" ry="${f1(sz * .26)}" fill="none" stroke="${c}" stroke-dasharray="2 5" opacity=".55"/><text x="${f1(g.x)}" y="${f1(g.y + 9)}" font-size="26" font-weight="700" text-anchor="middle" fill="${c}">?</text>`;
    } else {
      s += `<ellipse cx="${f1(g.x)}" cy="${f1(g.y)}" rx="${f1(sz * .7)}" ry="${f1(sz * .48)}" fill="url(#${id}g-${side})"/>`;
      for (const [ox, oy] of g.count > 1 ? [[-.34, -.18], [.32, -.22]] : []) s += `<image href="${src(g.kind)}" x="${f1(g.x - sz * .28 + ox * sz)}" y="${f1(g.y - ih * .28 + oy * sz)}" width="${f1(sz * .56)}" height="${f1(ih * .56)}" opacity=".55" ${flip}/>`;
      s += `<image href="${src(g.kind)}" x="${f1(g.x - sz / 2)}" y="${f1(g.y - ih / 2)}" width="${f1(sz)}" height="${f1(ih)}" ${flip}/>`;
    }
    if (g.target) { const rx = sz * .6, ry = sz * .42; s += `<g stroke="#f2c66d" stroke-width="3" fill="none">${[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => `<path d="M${f1(g.x + a * rx)} ${f1(g.y + b * (ry - 11))}V${f1(g.y + b * ry)}H${f1(g.x + a * (rx - 13))}"/>`).join('')}</g>`; }
    if (g.flare) {
      const a = g.flare === 'down' ? Math.PI / 2 : g.flare === 'up' ? -Math.PI / 2 : g.flare === 'left' ? Math.PI : 0, rx = sz * .62, ry = sz * .44;
      const p = t => `${f1(g.x + rx * Math.cos(t))} ${f1(g.y + ry * Math.sin(t))}`, d = `M${p(a - 1.2)}A${f1(rx)} ${f1(ry)} 0 0 1 ${p(a + 1.2)}`;
      s += `<ellipse cx="${f1(g.x)}" cy="${f1(g.y)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="${c}" fill-opacity=".08" stroke="${c}" stroke-opacity=".35"/><path d="${d}" fill="none" stroke="${c}" stroke-width="11" opacity=".25" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#e8f4ff" stroke-width="2.5"/><path d="${d}" fill="none" stroke="${c}" stroke-width="6" stroke-dasharray="1.5 6" opacity=".9"/>`;
    }
  }
  for (const b of boom) {
    const g = G[b.at], x = g.x + (b.dx || 0), y = g.y + (b.dy || 0), R = b.r || 30;
    s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${R * 1.25}" fill="url(#${id}x)"/><path d="${Array.from({ length: 22 }, (_, i) => { const a = i / 22 * Math.PI * 2, q = i % 2 ? R * .28 : R * (i % 4 ? .75 : 1.15); return `${i ? 'L' : 'M'}${f1(x + Math.cos(a) * q)} ${f1(y + Math.sin(a) * q)}`; }).join('')}Z" fill="#fff3c4" opacity=".9"/>`;
    for (let i = 0; i < 12; i++) { const a = r() * 6.28, q = R * (.9 + r() * .8); s += `<circle cx="${f1(x + Math.cos(a) * q)}" cy="${f1(y + Math.sin(a) * q)}" r="${f1(1 + r() * 1.8)}" fill="#ffb060"/>`; }
    s += `<text x="${f1(x)}" y="${f1(y + 5)}" font-size="13" font-weight="800" text-anchor="middle" fill="#fff" stroke="#3a0b05" stroke-width="4" paint-order="stroke">&#10005; ${b.text}</text>`;
  }
  // name plates under each foot point
  for (const g of groups) {
    const side = SHIPS[g.kind][0], c = COL[side], text = g.label, lw = Math.ceil(text.replace(/&[^;]+;/g, 'x').length * 7.2) + 34;
    const ly = Math.min(h - (g.hp ? 36 : 22), g.gy + g.sz * .13 + 3), lx = Math.max(3, Math.min(w - lw - 3, g.gx - lw / 2)), mid = lx + lw / 2;
    const plate = side === 'accord' ? `<rect x="${f1(lx)}" y="${f1(ly)}" width="${lw}" height="19" rx="9.5"` : `<path d="M${f1(lx + 7)} ${f1(ly)}H${f1(lx + lw)}V${f1(ly + 12)}L${f1(lx + lw - 7)} ${f1(ly + 19)}H${f1(lx)}V${f1(ly + 7)}Z"`;
    s += `${plate} fill="#050a17" fill-opacity=".9" stroke="${g.sel ? '#fff' : c}" stroke-width="1.3"/>`;
    s += g.cloak ? `<text x="${f1(lx + 11)}" y="${f1(ly + 14)}" font-size="13" font-weight="800" text-anchor="middle" fill="${c}">?</text>` : `<svg x="${f1(lx + 4)}" y="${f1(ly + 2)}" width="15" height="15" viewBox="0 0 24 24">${E[side].d}</svg>`;
    s += `<text x="${f1(lx + 22)}" y="${f1(ly + 14)}" font-size="12" font-weight="700" fill="#fff">${text}</text>`;
    if (g.hp) [[g.hp[0], '#7fe0a8', 21], [g.hp[1], c, 27]].forEach(([v, col, dy]) => { s += `<rect x="${f1(mid - 30)}" y="${f1(ly + dy)}" width="60" height="4" rx="2" fill="#000c"/><rect x="${f1(mid - 30)}" y="${f1(ly + dy)}" width="${.6 * v}" height="4" rx="2" fill="${col}"/>`; });
  }
  for (const [at, dx, dy, text, kind = 'sh'] of dmg) {
    const g = G[at];
    s += `<text x="${f1(Math.max(50, Math.min(w - 50, g.x + dx)))}" y="${f1(g.y + dy)}" font-size="${kind === 'hull' || kind === 'x15' ? 17 : 15}" font-weight="800" text-anchor="middle" fill="${kind === 'hull' ? '#ffb86b' : kind === 'x15' ? '#c9ffd9' : '#cfe8ff'}" stroke="#040813" stroke-width="4" paint-order="stroke">${text}</text>`;
  }
  return s + '</svg>';
}

// ---------- shared pieces ----------
const top = (title, chip, foe = 'korvath', me = 'accord') => `<div class="top ctop">${ins(me, 28)}<h1>${title}</h1>${chip ? `<span class="chip">${chip}</span>` : ''}${ins(foe, 28)}</div>`;
const box = (opts, cls = '') => `<div class="fieldbox ${cls}">${field(opts)}</div>`;
const odds = (w, d, l, note, was = '') => `<div class="odds2"><div class="row between head"><b class="ok">Win ${was ? `<s>${was}%</s> &rarr; ` : ''}${w}%</b><b class="dim">Draw ${d}%</b><b class="bad">Loss ${l}%</b></div><div class="bar3"><i class="w" style="width:${w}%"></i><i class="d" style="width:${d}%"></i><i class="l" style="width:${l}%"></i></div>${note ? `<div class="small dim">${note}</div>` : ''}</div>`;
const fleetRow = (k, n, note) => `<div class="fr">${pic(k, 52)}<b>${SHIPS[k][2]} &times;${n}</b><span class="dim">${note}</span></div>`;
const playback = (on = 2) => `<div class="play" role="group" aria-label="Playback">${[['&#9198;&#xFE0E;', 'To start'], ['&#9664;&#xFE0E;', 'Back one turn'], ['&#9654;&#xFE0E;', 'Play or stop'], ['&#9654;&#xFE0E;|', 'Forward one turn'], ['&#9197;&#xFE0E;', 'To current turn']].map(([i, t], n) => `<span class="btn ${n === on ? 'on' : ''}" aria-label="${t}">${i}</span>`).join('')}</div>`;
const views = () => `<div class="views" role="group" aria-label="Camera views">${['Top View', 'Chasing View', 'Reverse Angle', 'From Target', 'Towards Target', 'Reset'].map((n, i) => `<span class="btn ${i === 5 ? 'on' : ''}">${n}</span>`).join('')}</div>`;
const L = (side, text) => `<div class="lg">${ins(side, 16)}<span>${text}</span></div>`;
const roundLog = [
  L('accord', '<b>Ambassador 2</b> hits <b>K&#39;t&#39;inga 3</b> with phasers: shields &minus;175'),
  L('accord', '<b>Miranda 1&ndash;3</b> torpedo <b>May&#39;Duj 1</b>: <b class="warn">destroyed</b>'),
  L('korvath', '<b>Vor&#39;cha 1</b> hits <b>Ambassador 4</b>: shields &minus;210, hull &minus;48'),
  L('accord', '<b>Galaxy 1</b> torpedoes <b>Vor&#39;cha 1</b>: shields &minus;150'),
  L('korvath', '<b>K&#39;t&#39;inga 1&ndash;5</b> fire on <b>Ambassador 3</b>: shields &minus;260'),
];
const CSS = `
.ctop h1{font-size:18px}.tac{display:block}
.fieldbox{border:1px solid #3d5f9c;border-radius:4px 18px;overflow:hidden;box-shadow:0 0 24px #2b5dbb40;align-self:center;flex:none;line-height:0}
.glow-accord{filter:drop-shadow(0 0 5px #6fb0ffaa)}.glow-korvath{filter:drop-shadow(0 0 5px #ff5a47aa)}.glow-veyl{filter:drop-shadow(0 0 5px #3fe096aa)}
.fr{display:grid;grid-template-columns:56px 1fr auto;gap:8px;align-items:center;font-size:14px;line-height:1.2;border-top:1px solid #ffffff14}
.side-k{--line:#8a4a35;--panel:#2a0d0f;--dim:#e0bcae;--accent:#f0a878;--gold:#e7ad66}.side-r{--line:#2f7a58;--panel:#0a241a;--dim:#b4dcc8;--accent:#54d39a;--gold:#b6f0a0}
.odds2 .head{font-size:16px}.odds2 s{opacity:.65;font-weight:400}
.bar3{display:flex;height:14px;border-radius:7px;overflow:hidden;margin:4px 0;box-shadow:0 0 10px #7fe0a844}.bar3 i{display:block}.bar3 .w{background:var(--ok)}.bar3 .d{background:#9aa3b5}.bar3 .l{background:repeating-linear-gradient(45deg,#ff9a9a 0 5px,#d96b6b 5px 9px)}
.play{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}.views{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}.views .btn{font-size:13px;padding:2px 10px}
.lg{display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.3;padding:4px 0;border-top:1px solid #ffffff14}.lg .ins{margin-top:1px}
.chk{display:flex;gap:10px;align-items:center;min-height:44px;font-size:14px;line-height:1.25}.box{width:26px;height:26px;border:2px solid var(--accent);border-radius:6px;flex:none;display:grid;place-items:center;font-weight:800}
.rk{display:inline-block;border:1px solid var(--line);border-radius:9px;padding:0 7px;font-size:12px;white-space:nowrap}.rk.up{border-color:var(--gold);color:var(--gold);font-weight:700}
.mbar{height:12px;border-radius:6px;background:#0008;border:1px solid var(--line);overflow:hidden}.mbar i{display:block;height:100%}
.pbtns{display:grid;gap:8px}.btn.two{flex-direction:column;gap:0;white-space:normal;line-height:1.15;border-radius:16px}.btn.two small{font-size:12px}
@media(max-width:500px){
 .ctop{min-height:46px;padding-top:2px;padding-bottom:2px}.ctop h1{font-size:16px}
 .cm{gap:6px!important;padding:6px 8px!important}.cm .panel{padding-top:6px;padding-bottom:6px}.cm>*{flex:none}
 .btn.big{min-height:52px}.cm h2{margin-bottom:3px}
}`;
const page = (n, title, body, extra = '') => out(n, title, body, CSS + extra);

// ---------- 1 contact alert ----------
const alertFleet = (k, cls, name, rows, note) => `<div class="panel ${cls}"><h2>${ins(k, 24)}<b>${name}</b><span>${note}</span></h2>${rows}</div>`;
const fedRows = fleetRow('fc', 1, 'hull 100%') + fleetRow('fr', 4, 'hull 100%') + fleetRow('ff', 3, 'hull 100%') + fleetRow('fs', 1, 'Scout');
const klRows = fleetRow('kc', 1, 'Command') + fleetRow('kr', 5, 'Warship') + fleetRow('kf', 2, 'Raider');
const choices = `<div class="pbtns"><div class="grid3"><span class="btn big">Hail</span><span class="btn primary big">&#9876; Fight</span><span class="btn big">Auto</span></div>
<div class="small rule"><b>Hail:</b> no battle if all sides hail. <b>Fight:</b> give orders. <b>Auto:</b> shows only the result.</div></div>`;
const fc = `<div class="panel"><h2>Forecast <span>if you fight</span></h2>${odds(64, 3, 33, 'You likely lose 2 Ambassador, 1 Miranda. Your scout shows they likely lose 5 ships.')}</div>`;
page('combat-alert', 'Initiate Combat', `${top('Initiate Combat', 'Turn 62')}
<div class="main cm al">
 <div class="alert"><span class="ic">&#9888;</span><div><b>A Klingon task force meets your 2nd Task Force at Antares</b><div class="small">At war &middot; 1 of 2 battles this turn</div></div></div>
 <div class="al-grid">
  ${alertFleet('accord', 'f1', '2nd Task Force', fedRows, '9 ships')}
  ${alertFleet('korvath', 'f2 side-k', 'Klingons', klRows, '8 ships')}
  <div class="col mid">${fc}${choices}</div>
 </div>
</div>
<div class="hints desk"><span><kbd>H</kbd> hail</span><span><kbd>F</kbd> fight</span><span><kbd>A</kbd> auto</span><span><kbd>Esc</kbd> look at the map first</span></div>`,
`.alert{display:flex;gap:12px;align-items:center;border:2px solid var(--warn);border-radius:4px 18px;padding:8px 14px;background:linear-gradient(90deg,#4a2410,#1a1020)}.alert .ic{font-size:26px;color:var(--warn)}
.al{flex-direction:column}.al h2{align-items:center;justify-content:flex-start;margin:0}.al h2 span{margin-left:auto}.rule{line-height:1.3}
.al-grid{display:flex;flex-direction:column;gap:6px}.al-grid .mid{gap:6px}
@media(min-width:501px){.al{padding:28px;align-items:center;gap:18px}.alert{width:1300px;font-size:19px;padding:14px 20px}.al-grid{display:grid;grid-template-columns:1fr 1.15fr 1fr;width:1300px;gap:18px;align-items:start}.al-grid .f1{order:1}.al-grid .mid{order:2;gap:14px}.al-grid .f2{order:3}.al-grid .fr{grid-template-columns:110px 1fr auto;font-size:17px;padding:8px 0}.al-grid .fr img{width:104px!important;height:87px!important}}
@media(max-width:500px){.al-grid .fr img{width:40px!important;height:30px!important}.al-grid .fr{grid-template-columns:44px 1fr auto;min-height:32px}.al .alert{padding:6px 10px;font-size:15px}.al .chk{font-size:13px}.al .btn small{font-size:12px}.al .two{min-height:50px}.al .rule{font-size:12.5px}.al .odds2 .small{font-size:12.5px;line-height:1.3}}`);

// ---------- 2 deployment ----------
const laneGroups = (w, h, over = {}) => [
  { id: 'kc', kind: 'kc', x: w * .15, y: h * .13, sz: 56, label: 'Vor&#39;cha &times;1' },
  { id: 'kr', kind: 'kr', x: w * .5, y: h * .09, sz: 64, count: 5, label: 'K&#39;t&#39;inga &times;5' },
  { id: 'kf', kind: 'kf', x: w * .85, y: h * .13, sz: 46, count: 2, label: 'May&#39;Duj &times;2' },
  { id: 'ff', kind: 'ff', x: w * .19, y: h * .86, sz: 50, count: 3, label: 'Miranda &times;3' },
  { id: 'fr', kind: 'fr', x: w * .5, y: h * .88, sz: 62, count: 4, label: 'Ambassador &times;4' },
  { id: 'fc', kind: 'fc', x: w * .81, y: h * .86, sz: 56, label: 'Galaxy &times;1' },
].map(g => ({ ...g, ...(over[g.id] || {}) }));
const ringGroups = (w, h, over = {}) => [
  { id: 'fc', kind: 'fc', x: w * .17, y: h * .17, sz: 108, label: 'Galaxy &times;1' },
  { id: 'fr', kind: 'fr', x: w * .11, y: h * .49, sz: 112, count: 4, label: 'Ambassador &times;4' },
  { id: 'ff', kind: 'ff', x: w * .18, y: h * .77, sz: 88, count: 3, label: 'Miranda &times;3' },
  { id: 'fs', kind: 'fs', x: w * .36, y: h * .9, sz: 62, label: 'Oberth &times;1' },
  { id: 'kc', kind: 'kc', x: w * .83, y: h * .17, sz: 104, label: 'Vor&#39;cha &times;1' },
  { id: 'kr', kind: 'kr', x: w * .89, y: h * .49, sz: 110, count: 5, label: 'K&#39;t&#39;inga &times;5' },
  { id: 'kf', kind: 'kf', x: w * .82, y: h * .77, sz: 86, count: 2, label: 'May&#39;Duj &times;2' },
].map(g => ({ ...g, sz: g.sz * Math.min(1, h / 720), ...(over[g.id] || {}) }));
const deployGroups = [['fc', 'Galaxy &times;1', 'Charge', 'all K&#39;t&#39;inga'], ['fr', 'Ambassador &times;4', 'Harry', 'all K&#39;t&#39;inga'], ['ff', 'Miranda &times;3', 'Strafe', 'all May&#39;Duj'], ['fs', 'Oberth &times;1', 'Circle', 'auto']];
const groupRows = deployGroups.map(([k, n, o, t], i) => `<div class="grow-row ${i === 1 ? 'sel' : ''}">${pic(k, 40)}<div class="grow"><b>${n}</b> <span class="small dim tg">&#8594; ${t}</span></div><span class="btn ord">${o} &#9662;</span></div>`).join('');
const deployCSS = `.grow-row{display:flex;gap:8px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:4px 12px;padding:1px 4px 1px 8px}.grow-row.sel{border:2px solid var(--gold)}.grow-row .ord{width:100px}.sec{margin:0}.tip{line-height:1.25}
.dep .btn.big{width:100%}.dbtns{display:grid;grid-template-columns:1fr 2fr;gap:8px}
@media(max-width:500px){.grow-row b{font-size:14px}.dep .col.dside{gap:4px}.dep .sec{display:none}.dep .odds2 .small{display:none}.tip{font-size:12.5px}.dep .btn.big{min-height:48px}.dep .dside .panel{padding-top:4px;padding-bottom:2px}.dep .dviews{display:none}}
@media(min-width:501px){.dside{width:330px}.grow-row{min-height:62px}.grow-row .small{display:block}}`;
const deploySel = { kr: { target: 1 }, fr: { sel: 1 } };
const hint = '<div class="small dim tip"><b class="gold">Pick a tactic, then tap an enemy ship.</b> Your group targets all of its class; command ships can single one out.</div>';
page('combat-deploy', 'Deployment', `${top('Antares: deploy', 'Turn 0 of 50')}
<div class="main cm dep">
 ${box({ w: 372, h: 298, mode: 'lanes', groups: laneGroups(372, 298, deploySel) }, 'narrow')}
 <div class="col wide grow">${box({ w: 814, h: 634, mode: 'rings', groups: ringGroups(814, 634, deploySel) })}<div class="dviews">${views()}</div></div>
 <div class="col dside">
  ${hint}
  <h2 class="sec">Groups by class <span>tap to change</span></h2>${groupRows}
  <div class="panel">${odds(64, 3, 33, 'Updates as you change orders or targets.')}</div>
  <div class="dbtns"><span class="btn big">Auto</span><span class="btn primary big">Turn</span></div>
 </div>
</div>`, deployCSS);

// ---------- 3 round in progress ----------
const roundFx = (groups, narrow) => ({
  groups,
  beams: [['fr', 'kr', -8], ['fr', 'kr', 10], ['fc', 'kc'], ['ff', 'kf'], ['kc', 'fr', 8], ['kr', 'fr', -10]],
  torps: [['ff', 'kf', .42, 12], ['fc', 'kc', .28, -12], ['kr', 'fr', .22, 18]],
  boom: [{ at: 'kf', text: 'May&#39;Duj 1', r: narrow ? 26 : 42, dx: narrow ? -4 : -10, dy: narrow ? -8 : 0 }],
  dmg: narrow
    ? [['kr', 70, 12, '&minus;175'], ['fr', 70, -20, '&minus;48 hull', 'hull'], ['kc', -4, 62, '&minus;150'], ['fr', -66, -14, '&minus;210']]
    : [['kr', -112, 34, '&minus;175 shields'], ['fr', 128, 28, '&minus;48 hull', 'hull'], ['fr', 130, 50, '&minus;210 shields'], ['kc', -100, -20, '&minus;150 shields'], ['fr', 130, 72, '&minus;260 shields']],
});
const fxOver = { kr: { flare: 'left', hp: [88, 40] }, fr: { flare: 'right', hp: [88, 52] }, kc: { hp: [96, 55] }, fc: { hp: [100, 85] }, ff: { hp: [92, 66] }, fs: { hp: [100, 100] }, kf: { hp: [50, 0], label: 'May&#39;Duj &times;1' } };
const laneOver = { kr: { flare: 'down', x: 286, y: 78 }, kc: { x: 82, y: 56 }, kf: { x: 176, y: 160, label: 'May&#39;Duj &times;1' }, fr: { flare: 'up', x: 190, y: 356 }, ff: { x: 74, y: 252 }, fc: { x: 302, y: 408 } };
const legend = `<div class="legend small"><span>${ins('accord', 18)} phasers: solid</span><span>${ins('korvath', 18)} disruptors: dashed</span><span>&#9679;&#8226;&#183; torpedo</span><span>&#8978; shield hit</span></div>`;
const tally = `<div class="panel"><h2>This turn</h2><div class="row between small"><span>${ins('accord', 16)} Lost <b>0</b> &middot; hull hit 1</span><span>${ins('korvath', 16)} Lost <b class="warn">1</b> May&#39;Duj</span></div></div>`;
const round1 = L('accord', 'Both fleets close from Long to Medium') + L('korvath', '<b>K&#39;t&#39;inga 1&ndash;5</b> torpedo <b>Ambassador 4</b>: shields &minus;130') + L('accord', '<b>Mirandas</b> hit <b>May&#39;Duj 1</b>: shields &minus;140, hull &minus;22');
page('combat-round', 'Round in progress', `${top('Battle at Antares', 'Turn 2 of 50')}
<div class="main cm rd">
 ${box({ w: 372, h: 470, mode: 'lanes', ...roundFx(laneGroups(372, 470, laneOver), true) }, 'narrow')}
 <div class="col grow wide">
  ${box({ w: 814, h: 620, mode: 'rings', ...roundFx(ringGroups(814, 620, fxOver)) }, 'tabf')}
  ${box({ w: 1028, h: 674, mode: 'rings', ...roundFx(ringGroups(1028, 674, fxOver)) }, 'desk')}
  ${views()}
  <div class="ctl">${playback()}<span class="btn">&#9998; Orders</span><span class="btn">Auto</span><span class="btn primary">Turn</span></div>
 </div>
 <div class="col lside">
  <div class="wide col">${tally}</div>
  <div class="panel log"><h2>Tactical Events <span>turn 2</span></h2>${roundLog.map((x, i) => i > 2 ? x.replace('class="lg"', 'class="lg wide"') : x).join('')}</div>
  <div class="panel wide"><h2>Turn 1</h2>${round1}</div>
  <div class="narrow ctlp">${playback()}<div class="grid3"><span class="btn">&#9998; Orders</span><span class="btn">Auto</span><span class="btn primary">Turn</span></div></div>
  <div class="wide">${legend}</div>
 </div>
</div>
<div class="hints desk"><span><kbd>Space</kbd> Turn</span><span><kbd>&larr;</kbd><kbd>&rarr;</kbd> rotate</span><span><kbd>I</kbd> <kbd>O</kbd> zoom</span><span><kbd>Tab</kbd> <kbd>&lt;</kbd> <kbd>&gt;</kbd> <kbd>[</kbd> <kbd>]</kbd> ships</span></div>`,
`.ctl{display:flex;gap:10px;justify-content:center}.ctl .play{width:360px}.ctlp{display:flex;flex-direction:column;gap:6px}.legend{display:flex;flex-wrap:wrap;gap:4px 14px;color:var(--dim)}.legend span{display:inline-flex;gap:4px;align-items:center}
.rd .col{gap:8px}
@media(min-width:501px){.lside{width:320px}.lg{font-size:14px;padding:6px 0}}
@media(min-width:1201px){.tabf{display:none}.lside{width:360px}}
@media(max-width:500px){.rd .lg{font-size:12.5px;padding:2px 0}.rd .views{display:none}.rd .log .lg:nth-of-type(n+3){display:none}}`);

// ---------- 4 cloaked ambush ----------
const amb = (h, over) => [
  { id: 'fc', kind: 'fc', x: 300, y: h * .87, sz: 58, label: 'Galaxy &times;1' },
  { id: 'fr', kind: 'fr', x: 104, y: h * .85, sz: 66, count: 4, label: 'Ambassador &times;4' },
  { id: 'ff', kind: 'ff', x: 204, y: h * .68, sz: 50, count: 3, label: 'Miranda &times;3' },
  ...over,
];
page('combat-cloak', 'Cloaked contact', `${top('Hadar: contact', 'Turn 1 of 50', 'veyl')}
<div class="main cm">
 ${box({ w: 372, h: 392, mode: 'lanes', planet: 'barren', groups: amb(392, [
  { id: 'r1', kind: 'rc', x: 170, y: 62, sz: 92, cloak: 1, label: 'Cloaked: unknown' },
  { id: 'r2', kind: 'rr', x: 308, y: 164, sz: 62, cloak: 1, label: 'Unknown' }]) })}
 <div class="panel side-r"><h2>${ins('veyl', 22)}<b>Romulan signature</b></h2><div class="small">Ship types and numbers are hidden. A cloaked group <b>can't be targeted</b> until its commander gives it a tactic, which uncloaks it. Its first shots then do <b>&times;1.5 damage</b>.</div></div>
 <div class="panel">${L('accord', 'Your groups hold fire: there is nothing to target.')}<div class="small dim">No forecast against cloaked ships.</div></div>
 <div class="grid2"><span class="btn two">Evade all<br><small>+50% evasion</small></span><span class="btn two">Retreat all<br><small>leave in 2 turns</small></span></div>
 <span class="btn primary big">Turn</span>
</div>`, `.cm h2{justify-content:flex-start;align-items:center}`);

page('combat-decloak', 'Decloak strike', `${top('Ambush at Hadar', 'Turn 2 of 50', 'veyl')}
<div class="main cm">
 <div class="alert2"><b>&#9888; DECLOAK STRIKE</b><span>first shots from cloak: <b>damage &times;1.5</b></span></div>
 ${box({ w: 372, h: 388, mode: 'lanes', planet: 'barren', groups: amb(388, [
   { id: 'r1', kind: 'rc', x: 176, y: 52, sz: 100, label: 'D&#39;Deridex &times;1' },
   { id: 'r2', kind: 'rr', x: 306, y: 134, sz: 68, count: 3, label: 'R&#39;derex &times;3' },
   { id: 'r3', kind: 'rf', x: 62, y: 110, sz: 58, count: 2, label: 'D&#39;ridren &times;2' }]).map(g => g.id === 'fr' ? { ...g, flare: 'up', hp: [71, 4] } : g.id === 'ff' ? { ...g, x: 290 } : g),
  beams: [['r1', 'fr', -10], ['r2', 'fr', 12], ['r3', 'fr']], torps: [['r1', 'fr', .44, 16], ['r2', 'fr', .32, -16]],
  dmg: [['fr', 80, -46, '&minus;720 (&times;1.5)', 'x15'], ['fr', 76, -20, '&minus;117 hull', 'hull']], boom: [{ at: 'fr', text: 'Ambassador 1', r: 26, dx: -30, dy: -4 }] })}
 <div class="panel">${L('veyl', '<b>D&#39;Deridex 1</b> decloaks, torpedoes <b>Ambassador 1</b>: &minus;720 (&times;1.5), <b class="warn">destroyed</b>')}${L('veyl', '<b>R&#39;derex 1&ndash;3</b> hit <b>Ambassador 2</b>: hull &minus;117')}<div class="small dim">The Romulans are now visible and stay decloaked.</div></div>
 ${playback(0)}
 <span class="btn primary big">&#9998; Answer with new orders</span>
</div>`, `.alert2{display:flex;justify-content:space-between;align-items:center;gap:8px;border:2px solid #54d39a;border-radius:4px 16px;background:#0a2a1d;padding:6px 12px;font-size:13px}.alert2 b{white-space:nowrap}`);

// ---------- 5 order change ----------
// a small diagram of each manoeuvre: you on the left, the target (square) on the right
const dia = n => {
  const p = { Charge: 'M5 14H36', Assault: 'M5 14H27', Strafe: 'M5 22Q42 14 44 5', Flyby: 'M5 24Q30 20 44 10', Harry: 'M5 14H32C32 4 54 4 54 14S32 24 32 15', Circle: 'M5 14H22C22 -2 62 -2 62 14S22 30 22 15', Evade: 'M24 14L19 6L13 22L8 8L3 18', Ram: 'M5 14H46M40 8l6 6-6 6', Retreat: 'M26 14H3M9 8l-6 6 6 6', 'Open Hailing Frequencies': 'M12 8q6 6 0 12M19 5q10 9 0 18M26 2q14 12 0 24' }[n];
  return `<svg width="64" height="28" viewBox="0 0 64 28" aria-hidden="true"><circle cx="5" cy="14" r="3.5" fill="#8fc4ff"/><rect x="43" y="10" width="8" height="8" fill="#ff7a63"/><path d="${p}" fill="none" stroke="#f2c66d" stroke-width="2" stroke-dasharray="${n === 'Evade' ? '' : '5 3'}"/></svg>`;
};
const ords = [['Charge', 'Approach, close'], ['Assault', 'Approach, medium'], ['Strafe', 'Fly past, close'], ['Flyby', 'Fly past, medium'], ['Harry', 'Circle, close'], ['Circle', 'Circle, long'], ['Evade', 'Dodge, no retreat'], ['Ram', 'Collision course'], ['Retreat', 'Leave the battle'], ['Open Hailing Frequencies', 'Ends if all hail']];
page('combat-order', 'Change orders', `${top('Battle at Antares', 'Turn 3 of 50')}
<div class="behind">${field({ w: 390, h: 146, mt: 34, mb: 14, mode: 'lanes', labels: false, groups: [{ id: 'kr', kind: 'kr', x: 232, y: 14, sz: 52, count: 5, label: 'K&#39;t&#39;inga &times;5: Charge' }, { id: 'fr', kind: 'fr', x: 150, y: 122, sz: 54, count: 4, sel: 1, label: 'Ambassador &times;4' }] })}</div>
<div class="sheet os"><div class="grab"></div>
 <div class="row between"><div class="row">${pic('fr', 46)}<div><h3>Ambassador &times;4</h3><div class="small dim">Now: <b>Charge</b> &middot; target all K&#39;t&#39;inga</div></div></div><span class="btn" aria-label="Close">&#10005;</span></div>
 <div class="ol">${ords.map(([n, e]) => `<div class="opt ${n === 'Harry' ? 'sel' : ''} ${n.length > 12 ? 'wideo' : ''} btn"><span class="on1">${n === 'Harry' ? '&#10003; ' : ''}${n}</span>${dia(n)}<span class="ef">${e}</span></div>`).join('')}</div>
 <div class="fcbox">${odds(71, 3, 26, '', 64)}</div>
 <span class="btn primary big">Set Harry, then tap a target</span>
 <div class="small dim foot">Only this ship type&#39;s tactics are listed.</div>
</div>`, `.behind{height:146px;overflow:hidden;opacity:.8;line-height:0}.os{flex:1;display:flex;flex-direction:column;gap:5px;min-height:0;padding-bottom:2px}
.ol{display:grid;grid-template-columns:1fr 1fr;gap:4px}.opt{display:flex;flex-direction:column;gap:0;border-radius:12px;min-height:66px;padding:2px 4px;white-space:normal}.opt .on1{font-size:15px}.opt .ef{font-size:12.5px;font-weight:400;line-height:1.2}.opt.sel{border:2px solid var(--gold);background:#2b3658}.opt.wideo{grid-column:1/-1;min-height:48px;flex-direction:row;justify-content:space-between;padding:2px 10px}.opt.wideo .ef{display:none}.os .btn.big{width:100%;min-height:48px;flex:none}.fcbox .odds2 .bar3{margin:2px 0}.foot{font-size:12px!important;text-align:center;line-height:1.2}
@media(max-height:850px){.opt{min-height:62px}}`);

// ---------- 6 retreat and hail ----------
page('combat-retreat', 'Retreat', `${top('Battle at Antares', 'Turn 6 of 50')}
<div class="main cm">
 ${box({ w: 372, h: 372, mode: 'lanes', groups: [
   { id: 'kr', kind: 'kr', x: 250, y: 120, sz: 66, count: 3, label: 'K&#39;t&#39;inga &times;3', hp: [60, 20] }, { id: 'kc', kind: 'kc', x: 96, y: 38, sz: 58, label: 'Vor&#39;cha &times;1' },
   { id: 'fr', kind: 'fr', x: 120, y: 240, sz: 66, count: 3, label: 'Ambassador &times;3' },
   { id: 'ff', kind: 'ff', x: 258, y: 308, sz: 60, count: 2, sel: 1, label: 'Miranda &times;2 leaving', hp: [34, 0] },
 ], beams: [['fr', 'kr'], ['kr', 'fr', -8]] }).replace('</svg></div>', '<g stroke="#f2c66d" stroke-width="3" fill="none"><path d="M346 280L358 348" stroke-dasharray="7 5"/><path d="M348 340l10 9 5-13"/></g></svg></div>')}
 <div class="panel"><h2>Miranda &times;2 <span>retreating</span></h2><div class="row">${pic('ff', 56)}<div class="grow"><b>Leaves after 1 more turn</b><div class="steps2"><i class="done">&#10003; 1</i><i>2</i></div></div></div>
 <div class="small dim">No fire while retreating, +40% evasion. Ships slower than the fastest pursuer need 3 turns; Mirandas (speed 4) need 2.</div></div>
 <div class="panel">${L('korvath', '<b>K&#39;t&#39;inga 1&ndash;3</b> fire on <b>Ambassador 1</b>: shields &minus;190')}${L('accord', '<b>Mirandas</b> open to Long, no hits taken')}</div>
 <div class="grid2"><span class="btn">Cancel retreat</span><span class="btn">Retreat all</span></div>
 <span class="btn primary big">Turn</span>
</div>`, `.steps2{display:flex;gap:6px;margin-top:4px}.steps2 i{font-style:normal;flex:1;text-align:center;border:1px dashed var(--line);border-radius:8px;font-size:13px}.steps2 .done{border-style:solid;background:var(--gold);color:#141006;font-weight:700}`);

page('combat-hail', 'Open Hailing Frequencies', `${top('Battle at Antares', 'Turn 4 of 50')}
<div class="main cm hl">
 <div class="hailbox side-k"><div class="ring">${ins('korvath', 96)}</div><div class="small dim">Open Hailing Frequencies &middot; all sides hailed in turn 4</div><h3>The Klingon commander accepts a ceasefire</h3>${pic('kc', 120)}</div>
 <div class="panel"><h2>What this means</h2>
  <div class="line row"><span class="ok">&#10003;</span><span class="grow">This battle ends now. No more ships are lost.</span></div>
  <div class="line row"><span class="ok">&#10003;</span><span class="grow">Both task forces stay at Antares.</span></div>
  <div class="line row"><span class="warn">&#9888;</span><span class="grow">You are <b>still at war</b>. If both task forces are here next turn, they fight again.</span></div>
  <div class="line row"><span class="gold">&#9993;</span><span class="grow">A lasting Cease Fire is a diplomacy proposal. Klingon sympathy 420 (needs 350).</span></div></div>
 <span class="btn primary big">Propose Cease Fire &#8250;</span>
 <div class="grid2"><span class="btn">Playback</span><span class="btn">End</span></div>
</div>`, `.hailbox{text-align:center;background:radial-gradient(circle at 50% 30%,#5a1a16,#1a0809 70%);border:1px solid var(--line);border-radius:6px 24px;padding:16px 14px;color:var(--text);display:flex;flex-direction:column;align-items:center;gap:8px}.hailbox h3{font-size:22px;line-height:1.2}.ring{width:128px;height:128px;border-radius:50%;display:grid;place-items:center;border:2px solid #ff7a63;box-shadow:0 0 0 7px #ff7a6322,0 0 0 16px #ff7a6311,0 0 30px #ff7a6355}.hl .line{align-items:flex-start;font-size:15px;line-height:1.3}`);

// ---------- 7 result ----------
const ship1 = (k, name, state, hull, xp, rank) => `<div class="rs ${state}">${pic(k, 54)}<div class="grow"><b>${name}</b><div class="small">${state === 'lost' ? '<span class="bad">&#10005; Destroyed</span>' : state === 'left' ? '<span class="warn">&#8630; Retreated</span>' : `<span class="${hull < 100 ? 'warn' : 'ok'}">Hull ${hull}%</span>`}${xp ? ` <span class="dim">+${xp} XP</span>` : ''}</div></div>${rank ? `<span class="rk ${rank.includes('&rarr;') ? 'up' : ''}">${rank}</span>` : ''}</div>`;
const fedRes = [ship1('fr', 'Ambassador 4', 'lost'), ship1('ff', 'Miranda 3', 'lost'), ship1('fr', 'Ambassador 3', 'hurt', 46, 710, 'Green &rarr; Regular'), ship1('ff', 'Miranda 1', 'hurt', 71, 820, 'Green &rarr; Regular'), ship1('fc', 'Galaxy 1', 'hurt', 92, 640, 'Regular &rarr; Veteran'), ship1('fr', 'Ambassador 1', 'hurt', 88, 180, 'Regular')];
const klRes = [ship1('kr', 'K&#39;t&#39;inga 1&ndash;4', 'lost'), ship1('kf', 'May&#39;Duj 1&ndash;2', 'lost'), ship1('kc', 'Vor&#39;cha 1', 'left'), ship1('kr', 'K&#39;t&#39;inga 5', 'left')];
const morale = good => `<div class="panel"><h2>Morale <span>major battle</span></h2><div class="small"><b class="${good ? 'ok' : 'bad'}">${good ? '&#9650; Federation morale +5' : '&#9660; Federation morale &minus;7'}</b> across your 4 systems</div><div class="small dim">${good ? 'Sol, Vega, Altair, Procyon. The Klingons also take a loss for losing.' : 'Sol, Vega, Altair, Procyon. The Klingons gain morale for winning.'}</div></div>`;
const repairs = `<div class="panel"><h2>Repairs <span>automatic</span></h2><div class="small">4 ships damaged, worst: Ambassador 3 (46% hull). 10% a turn here, 25% at the Vega shipyard.</div></div>`;
const resBtns = `<div class="grid2 rbtn"><span class="btn big">&#8635; Playback</span><span class="btn primary big">End</span></div>`;
const head = (kind, title, sub) => `<div class="verdict ${kind}"><b>${title}</b><span>${sub}</span></div>`;
const resCSS = `.verdict{text-align:center;border-radius:6px 24px;padding:8px;border:2px solid}.verdict b{display:block;font-size:30px;letter-spacing:.14em;line-height:1.15}.verdict span{font-size:14px}
.verdict.win{border-color:var(--gold);background:radial-gradient(circle at 50% 0,#6b5320,#0e1a33 75%);box-shadow:0 0 26px #f2c66d44}.verdict.win b{color:var(--gold)}.verdict.loss{border-color:var(--bad);background:radial-gradient(circle at 50% 0,#6b2020,#160b14 75%)}.verdict.loss b{color:var(--bad)}
.rs{display:flex;gap:8px;align-items:center;border-top:1px solid #ffffff14;padding:2px 0;line-height:1.2}.rs.lost img{filter:grayscale(1) brightness(.6)}.rs.left img{opacity:.6}.rs b{font-size:14px}
.lostrow{gap:2px}.lostrow img{width:44px!important;height:34px!important;filter:grayscale(.8) brightness(.7)}
@media(min-width:501px){.res{flex-direction:column;align-items:center;padding:20px;gap:14px}.res>.verdict{width:1200px}.rcols{display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;width:1200px;align-items:start}.rcols .col{gap:12px}.rbtn{width:600px}.rs{padding:8px 0}.rs b{font-size:16px}.rs img{width:92px!important;height:70px!important}.verdict b{font-size:44px}}
@media(max-width:500px){.rcols{display:flex;flex-direction:column;gap:6px}.rcols>.col{gap:6px}.res .rs img{width:40px!important;height:30px!important}.res .rs{padding:0;min-height:34px}.res .rs b{font-size:13px}.res .rs .small{font-size:12px}.res .panel .small{font-size:13px;line-height:1.3}}`;
const resPanel = (cls, title, note, rows) => `<div class="panel ${cls}"><h2>${title} <span>${note}</span></h2>${rows}</div>`;
page('combat-result', 'Battle result', `${top('Antares: result', 'Turn 7')}
<div class="main cm res">${head('win', '&#9733; VICTORY', 'You hold Antares. 6 Klingon ships destroyed, 2 fled.')}
 <div class="rcols">
  <div class="col">${resPanel('', '2nd Task Force', 'lost 2 &middot; damaged 4', fedRes.join(''))}</div>
  <div class="col wide">${resPanel('side-k', 'Klingons', 'lost 6 &middot; fled 2', klRes.join(''))}</div>
  <div class="col"><div class="panel narrow side-k"><h2>Klingons <span>lost 6 &middot; fled 2</span></h2><div class="row between lostrow">${['kr', 'kr', 'kr', 'kr', 'kf', 'kf'].map(k => pic(k, 46)).join('')}</div></div>${morale(1)}${repairs}</div>
 </div>
 ${resBtns}
</div>
<div class="hints desk"><span><kbd>V</kbd> playback</span><span><kbd>Enter</kbd> end</span></div>`, resCSS);

page('combat-loss', 'Battle lost', `${top('Antares: result', 'Turn 9')}
<div class="main cm res">${head('loss', '&#10005; DEFEAT', 'The Klingons hold Antares. 3 of your ships escaped to Vega.')}
 <div class="rcols">
  <div class="col">${resPanel('', '2nd Task Force', 'lost 7 &middot; fled 3', [ship1('fc', 'Galaxy 1', 'lost'), ship1('fr', 'Ambassador 1&ndash;4', 'lost'), ship1('ff', 'Miranda 2&ndash;3', 'lost'), ship1('ff', 'Miranda 1', 'left', 0, 760, 'Green &rarr; Regular'), ship1('fs', 'Oberth 1&ndash;2', 'left')].join(''))}
  <div class="panel side-k"><h2>Klingons <span>lost 3 ships</span></h2><div class="row">${pic('kr', 52)}${pic('kr', 52)}${pic('kf', 52)}<span class="small dim">2 K&#39;t&#39;inga, 1 May&#39;Duj</span></div></div>
  ${morale(0)}
  <div class="panel"><h2>Retreat</h2><div class="small">Survivors are at <b>Vega</b>, 1 sector back. Miranda 1 has 38% hull; both Oberths are undamaged.</div></div></div>
 </div>
 <div class="small dim" style="text-align:center">A 50-turn draw uses this screen headed DRAW: both task forces stay.</div>
 ${resBtns}
</div>`, resCSS);

// ---------- 8 invasion ----------
// Orbit view from the same 35 degree camera: the orbit ring is a tilted ellipse, ships and batteries stand off it.
const orbit = (w, h, cleared) => {
  const big = w > 500, R = big ? w * .25 : h * .36, cx = w * (big ? .54 : .5), cy = h * (big ? .5 : .52), r = rng(99), rx = R * 1.55, ry = rx * .57 * (big ? 1 : .8);
  const id = 'o' + w;
  let s = `<svg class="tac" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="system-ui,sans-serif" role="img" aria-label="Orbit view of Antares II"><defs><clipPath id="${id}c"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath>
<radialGradient id="${id}s" cx=".34" cy=".3" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".55" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".85"/></radialGradient>
<radialGradient id="${id}a"><stop offset=".8" stop-color="#6fb0ff" stop-opacity="0"/><stop offset=".85" stop-color="#6fb0ff" stop-opacity=".55"/><stop offset="1" stop-color="#6fb0ff" stop-opacity="0"/></radialGradient></defs><rect width="${w}" height="${h}" fill="#03060f"/>`;
  for (let i = 0; i < w * h / 1800; i++) s += `<circle cx="${f1(r() * w)}" cy="${f1(r() * h)}" r="${r() < .93 ? .7 : 1.5}" fill="#fff" opacity="${(.2 + r() * .5).toFixed(2)}"/>`;
  const half = sweep => `<path d="M${cx - rx} ${cy}A${rx} ${ry} 0 0 ${sweep} ${cx + rx} ${cy}" fill="none" stroke="#7fb0ff" stroke-width="1.5" opacity=".6" stroke-dasharray="10 6"/>`;
  s += half(1);
  s += `<circle cx="${cx}" cy="${cy}" r="${R * 1.18}" fill="url(#${id}a)"/><g clip-path="url(#${id}c)"><image href="${A}planets/terran01.webp" x="${cx - R * 2}" y="${cy - R}" width="${R * 4}" height="${R * 2}" preserveAspectRatio="none"/><rect x="${cx - R}" y="${cy - R}" width="${R * 2}" height="${R * 2}" fill="url(#${id}s)"/></g>`;
  s += `<circle cx="${cx}" cy="${cy}" r="${R * 1.1}" fill="#ff7a6314" stroke="#ff7a63" stroke-width="2.5" stroke-dasharray="${cleared ? '3 12' : '18 5'}" opacity=".85"/>`;
  s += half(0);
  const at = a => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  for (const [i, a] of [-.62, .5].entries()) {
    const [gx, gy] = at(a), x = gx, y = gy - (big ? 46 : 24), q = big ? 24 : 15;
    s += `<ellipse cx="${gx}" cy="${gy}" rx="${q * .8}" ry="${q * .3}" fill="#000a" stroke="#ff7a63"/><path d="M${gx} ${gy}V${y}" stroke="#ff7a63" stroke-dasharray="2 3"/><circle cx="${x}" cy="${y}" r="${q}" fill="#2a0d0f" stroke="#ff7a63" stroke-width="2" ${cleared ? 'stroke-dasharray="3 4"' : ''}/><svg x="${x - q * .6}" y="${y - q * .6}" width="${q * 1.2}" height="${q * 1.2}" viewBox="0 0 24 24">${E.korvath.d}</svg>`;
    if (cleared) s += `<path d="M${x - q} ${y - q}L${x + q} ${y + q}M${x + q} ${y - q}L${x - q} ${y + q}" stroke="#fff" stroke-width="3"/>`;
    s += `<text x="${x}" y="${gy + q * .3 + 14}" font-size="12" font-weight="700" text-anchor="middle" fill="#fff" stroke="#040813" stroke-width="3" paint-order="stroke">Battery ${i + 1}${cleared ? ' &#10005;' : ''}</text>`;
  }
  const ships = [['fc', 3.72, .85], ['fr', 3.1, 1], ['ff', 2.45, .8], ['ft', 1.85, 1]], pos = {};
  for (const [k, a, sz] of ships) {
    const [gx, gy] = at(a), d = 1 + .22 * Math.sin(a), q = (big ? 130 : 68) * sz * d, y = gy - q * .45;
    pos[k] = [gx, y];
    s += `<ellipse cx="${gx}" cy="${gy}" rx="${q * .36}" ry="${q * .11}" fill="#000b" stroke="#8fc4ff" opacity=".8"/><path d="M${gx} ${gy}V${y}" stroke="#8fc4ff" stroke-dasharray="2 3"/><image href="${src(k)}" x="${gx - q / 2}" y="${y - q * .42}" width="${q}" height="${q * .84}" transform="translate(${2 * gx} 0) scale(-1 1)"/>`;
    if (k === 'ft') s += `<text x="${gx}" y="${gy + q * .11 + 14}" font-size="12" font-weight="700" text-anchor="middle" fill="#fff" stroke="#040813" stroke-width="3" paint-order="stroke">Transport</text>`;
  }
  if (!cleared) { const [x, y] = pos.fr; s += `<path d="M${x + 24} ${y}L${cx - R * .55} ${cy - R * .2}" stroke="#ffe2a0" stroke-width="2.5"/><circle cx="${cx - R * .55}" cy="${cy - R * .2}" r="10" fill="#ffb347" opacity=".85"/>`; }
  else { const [x, y] = pos.ft; s += `<path d="M${x + 24} ${y}Q${cx + R * .1} ${cy + R * 1.05} ${cx + R * .25} ${cy + R * .35}" stroke="#f2c66d" stroke-width="3" stroke-dasharray="8 7" fill="none"/><circle cx="${cx + R * .25}" cy="${cy + R * .35}" r="9" fill="none" stroke="#f2c66d" stroke-width="3"/>`; }
  s += `<text x="8" y="18" font-size="12" font-weight="700" fill="#eaf1ff">Antares II &middot; terran</text><text x="${w - 8}" y="18" font-size="12" font-weight="700" text-anchor="end" fill="#ff9d8a">Planetary shield up</text>`;
  return s + '</svg>';
};
const meter = (l, v, pct, col) => `<div class="mt"><div class="row between small"><span>${l}</span><b>${v}</b></div><div class="mbar"><i style="width:${pct}%;background:${col}"></i></div></div>`;
const defences = (bat, pop) => `<div class="panel side-k"><h2>Defences <span>Klingon &middot; pop ${pop}</span></h2>${meter('Orbital batteries', `${bat} of 2`, bat * 50, '#ff7a63')}${meter('Shield absorbs, per round', '1,500 of your 2,725', 55, 'repeating-linear-gradient(90deg,#f0a878 0 8px,#b9764f 8px 10px)')}</div>`;
const range = (l, lo, hi, v, col) => `<div class="rng"><span class="small">${l} <b>${v}</b></span><div class="track"><i style="left:${(lo - 18) * 5}%;width:${(hi - lo) * 5}%;background:${col}"></i></div><span class="small">${lo}&ndash;${hi}</span></div>`;
const troops = `<div class="panel"><h2>Ground battle <span>each side rolls 85&ndash;115%</span></h2>${range('You', 25.5, 34.5, '30', 'var(--accent)').replace('25.5&ndash;34.5', '25&ndash;34')}${range('Defenders', 23, 31, '27', '#ff7a63')}</div>`;
const invFc = sub => `<div class="panel"><div class="row between"><b>Landing forecast</b><b class="ok big">78%</b></div><div class="small dim">${sub}</div></div>`;
const bombRows = (title, note, rows) => `<div class="panel"><h2>${title} <span>${note}</span></h2>${rows.map(([a, b, c]) => `<div class="row between small"><span>${a}</span><b class="${c}">${b}</b></div>`).join('')}</div>`;
const liberate = `<div class="panel"><h2>If you win <span>the Klingons had subjugated it</span></h2><div class="grid2"><span class="btn on">&#10003; Liberate</span><span class="btn">Subjugate</span></div><div class="small dim">Liberate: the people may help; joining you still needs diplomacy. Federation bonus applies.</div></div>`;
const invCSS = `.mt{margin-top:4px}.rng{display:grid;grid-template-columns:120px 1fr 44px;gap:8px;align-items:center;padding:3px 0}.track{position:relative;height:14px;border-radius:7px;background:#0008;border:1px solid var(--line)}.track i{position:absolute;top:1px;bottom:1px;border-radius:6px}.big{font-size:22px}
@media(max-width:500px){.inv .panel .small{font-size:13px;line-height:1.3}}
@media(min-width:501px){.inv .iside{width:380px}.inv .btn.big{min-height:64px}}`;
page('combat-invasion', 'Attack System', `${top('Attack System: Antares II', 'Turn 63')}
<div class="main cm inv">
 <div class="fieldbox narrow">${orbit(372, 250, false)}</div>
 <div class="col grow wide"><div class="fieldbox">${orbit(758, 742, true)}</div></div>
 <div class="col iside narrow">
  ${defences(2, 280)}
  ${bombRows('Bombardment', 'one round', [['Population', '280 &rarr; 250', 'bad'], ['Facilities destroyed', '4', 'bad'], ['Batteries destroyed', '1 of 2', 'ok'], ['Federation morale', '&minus;1', 'warn']])}
  ${invFc('After 2 bombard rounds: 30 troops against 27. Some transports are always lost.')}
  <div class="grid2"><span class="btn primary big">Bombard</span><span class="btn off big two">Invade<br><small>batteries still up</small></span></div>
  <span class="btn">Leave orbit</span>
 </div>
 <div class="col iside wide">
  ${defences(0, 220)}
  ${troops}
  ${bombRows('Bombardment so far', '2 rounds', [['Population', '280 &rarr; 220', 'bad'], ['Facilities destroyed', '8', 'bad'], ['Federation morale', '&minus;2', 'warn']])}
  ${invFc('Some transports are always lost: here at least 1 of 2.')}
  ${liberate}
  <div class="grid2"><span class="btn primary big two">&#9660; Invade<br><small>land 2 London transports</small></span><span class="btn big two">Bombard again<br><small>pop 220 &rarr; 190</small></span></div>
  <span class="btn">Leave orbit</span>
 </div>
</div>`, invCSS);

// ---------- 9 desktop full battle ----------
const unit = (k, name, h, s, rank, sel) => `<div class="u ${sel ? 'sel' : ''}">${pic(k, 34)}<span class="nm">${name}<small>${rank}</small></span><div class="bars"><div class="bar hu"><i style="width:${h}%"></i></div><div class="bar sh"><i style="width:${s}%"></i></div></div><span class="v">${h ? `${h}/${s}` : '&#10005;'}</span></div>`;
const units = list => list.map(([k, pre, arr, sel]) => arr.map(([h, s, rank = 'Green'], i) => unit(k, `${pre} ${i + 1}`, h, s, h ? rank : 'destroyed', sel)).join('')).join('');
const fedUnits = units([['fc', 'Galaxy', [[100, 85, 'Regular']]], ['fr', 'Ambassador', [[100, 80, 'Regular'], [100, 62], [82, 40], [70, 26]], 1], ['ff', 'Miranda', [[92, 66], [72, 30], [48, 15]]], ['fs', 'Oberth', [[100, 100]]]]);
const klUnits = units([['kc', 'Vor&#39;cha', [[96, 55, 'Regular']]], ['kr', 'K&#39;t&#39;inga', [[92, 70], [88, 55], [80, 40], [72, 38], [48, 17]]], ['kf', 'May&#39;Duj', [[0, 0], [100, 45]]]]);
const groupsBar = [['1', 'fc', 'Galaxy', 'Charge'], ['2', 'fr', 'Ambassador', 'Harry'], ['3', 'ff', 'Miranda', 'Strafe'], ['4', 'fs', 'Oberth', 'Circle']];
const keys = [['C', 'Charge'], ['A', 'Assault'], ['S', 'Strafe'], ['F', 'Flyby'], ['H', 'Harry'], ['K', 'Circle'], ['V', 'Evade'], ['M', 'Ram'], ['T', 'Retreat'], ['G', 'Open Hailing Frequencies']];
page('combat-full', 'Desktop battle', `${top('Battle at Antares', 'Turn 3 of 50')}
<div class="main full">
 <div class="col fl">
  <div class="panel"><h2>${ins('accord', 18)} 2nd Task Force <span>9 ships &middot; hull/shield %</span></h2>${fedUnits}</div>
  <div class="panel side-k"><h2>${ins('korvath', 18)} Klingons <span>7 of 8 &middot; scout data</span></h2>${klUnits}</div>
 </div>
 <div class="col grow mid">
  ${views()}
  ${box({ w: 764, h: 470, mode: 'rings', groups: ringGroups(764, 470, { kr: { target: 1, hp: [76, 44] }, kc: { hp: [96, 55] }, kf: { label: 'May&#39;Duj &times;1', hp: [100, 45] }, fr: { sel: 1, hp: [88, 52] }, fc: { hp: [100, 85] }, ff: { hp: [70, 30] }, fs: { hp: [100, 100] } }) })}
  <div class="gbar">${groupsBar.map(([n, k, t, o], i) => `<span class="btn ${i === 1 ? 'selg' : ''}"><kbd>${n}</kbd>${pic(k, 36)}<span>${t}<br><small>${o}</small></span></span>`).join('')}</div>
  <div class="obar">${keys.map(([k, n]) => `<span class="btn ${n === 'Harry' ? 'on' : ''}">${n === 'Open Hailing Frequencies' ? 'Open Hailing Frequencies' : n} <kbd>${k}</kbd></span>`).join('')}</div>
  <div class="acts"><div class="panel">${odds(71, 3, 26, '')}</div><span class="btn big">Auto <kbd>U</kbd></span><span class="btn primary big">Turn <kbd>Space</kbd></span></div>
 </div>
 <div class="col lc"><div class="panel grow"><h2>Tactical Events</h2>${playback()}<div class="rh">Turn 2</div>${roundLog.join('')}<div class="rh">Turn 1</div>${round1}${L('korvath', '<b>May&#39;Duj 2</b> misses <b>Miranda 3</b>')}</div></div>
</div>
<div class="hints desk"><span><kbd>1</kbd>&ndash;<kbd>4</kbd> select group</span><span><kbd>C A S F H K V M T G</kbd> order</span><span><kbd>Space</kbd> Turn</span><span><kbd>&larr;</kbd><kbd>&rarr;</kbd> rotate</span><span><kbd>I</kbd> <kbd>O</kbd> zoom</span><span><kbd>Tab</kbd> <kbd>&lt;</kbd> <kbd>&gt;</kbd> <kbd>[</kbd> <kbd>]</kbd> ships</span></div>`,
`.full .fl{width:310px}.full .lc{width:300px}.full .col{gap:8px}
.u{display:grid;grid-template-columns:38px 96px 1fr 50px;gap:6px;align-items:center;border-top:1px solid #ffffff12;height:35px}.u.sel{background:#f2c66d1c;box-shadow:inset 3px 0 var(--gold)}.u .nm{font-size:13px;line-height:1.05}.u small{display:block;color:var(--dim);font-size:11px}.u .v{font-size:12px;text-align:right}.bars{display:flex;flex-direction:column;gap:3px}.bars .bar{height:6px}.u img{width:34px!important;height:28px!important}
.full h2{align-items:center;justify-content:flex-start;margin-bottom:2px}.full h2 span{margin-left:auto}.full .fl .panel{padding-top:6px;padding-bottom:4px}
.gbar{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.gbar .btn{justify-content:flex-start;border-radius:4px 14px;min-height:50px;text-align:left}.gbar small{font-size:12px;color:var(--dim)}.gbar .selg{border:2px solid var(--gold)}
.obar{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}.obar .btn{padding:2px 4px;border-radius:12px;font-size:14px;white-space:normal;line-height:1.1}
.acts{display:grid;grid-template-columns:1fr 150px 190px;gap:8px;align-items:stretch}.acts .panel{padding-top:6px;padding-bottom:4px}.acts .btn.big{height:100%}
.rh{font-size:12px;color:var(--gold);text-transform:uppercase;letter-spacing:.08em;margin-top:8px}.lc .lg{font-size:14px;padding:7px 0}`);
};
