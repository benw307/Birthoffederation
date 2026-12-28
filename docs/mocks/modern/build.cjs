// Generates the modernized mock pages and pairs.json. Run: node docs/mocks/modern/build.cjs
// Names come from the setting. Insignias, ships, stars, planets and music are from BotF2 (CC BY-SA 2.0, see assets/botf2/README.md).
const fs = require('fs'), path = require('path');
const A = '../../../assets/botf2/';

const out = (n, skin, title, body, css = '') => fs.writeFileSync(path.join(__dirname, n + '.html'),
`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><link rel="stylesheet" href="modern.css"><style>${css}</style></head>
<body class="skin-${skin}">
<div class="app">
${body}
</div></body></html>
`);

const E = {
  fed: { s: 'Federation', n: 'United Federation of Planets', c: '#6fb0ff', i: 'federation', dash: '' },
  kli: { s: 'Klingons', n: 'Klingon Empire', c: '#ff5f4a', i: 'klingons', dash: '16 7' },
  rom: { s: 'Romulans', n: 'Romulan Star Empire', c: '#4fe3a5', i: 'romulans', dash: '3 6' },
  car: { s: 'Cardassians', n: 'Cardassian Union', c: '#f0b546', i: 'cardassians', dash: '22 6 4 6' },
  fer: { s: 'Ferengi', n: 'Ferengi Alliance', c: '#ff9a3c', i: 'ferengi', dash: '10 4' },
  baj: { s: 'Bajorans', n: 'Bajorans', c: '#d6def0', i: 'bajorans' },
  vul: { s: 'Vulcans', n: 'Vulcans', c: '#d6def0', i: 'vulcans' },
};
const insSrc = k => `${A}insignias/${E[k].i}.webp`;
const ins = (k, s = 28, style = '') => `<img class="ins" src="${insSrc(k)}" alt="${E[k].s}" width="${s}" height="${s}" style="${style}">`;
const ship = (f, w = 60, style = '') => `<img src="${A}ships/${f}.webp" alt="" width="${w}" style="object-fit:contain;flex:none;${style}">`;
const orb = (tex, size, atm, style = '') => `<span class="orb" style="width:${size}px;height:${size}px;background-image:url('${A}planets/${tex}.webp');--atm:${atm};${style}"></span>`;

// deterministic random for stars
const rng = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
function starfield(w, h, seed = 7) {
  const r = rng(seed); let s = '';
  for (const [n, rad, op, col] of [[w * h / 1100, .6, .45, '#9db4de'], [w * h / 4500, 1.1, .7, '#dbe8ff'], [w * h / 22000, 1.8, .95, '#fff']])
    for (let i = 0; i < n; i++) {
      const x = (r() * w).toFixed(1), y = (r() * h).toFixed(1);
      s += `<circle cx="${x}" cy="${y}" r="${rad}" fill="${col}" opacity="${(op * (.5 + r() / 2)).toFixed(2)}"/>`;
      if (rad > 1.5 && r() > .5) s += `<circle cx="${x}" cy="${y}" r="6" fill="${col}" opacity=".12"/>`;
    }
  return s;
}

// ---------- living galaxy map ----------
const own = {
  fed: ['1,5','2,5','3,5','1,6','2,6','3,6','4,6','1,7','2,7','3,7','4,7','5,7','2,8','3,8','4,4','4,5','3,4','5,6','5,5'],
  kli: ['7,3','8,3','9,3','7,4','8,4','9,4','10,2','9,2','10,3','8,2','8,5','8,6','9,5','9,6'],
  rom: ['10,8','11,8','12,8','11,9','12,9','11,7','12,7'],
};
// c,r,name,color,owner
const Y = '#ffd36b', W = '#cfe4ff', O = '#ff9a5a', R = '#ff7458';
const stars = [
  [3,6,'Sol',Y,'fed'],[4,4,'Vega',W,'fed'],[2,8,'Altair',W,'fed'],[5,7,'Procyon',Y,'fed'],
  [5,3,'Deneb',W,'baj'],[2,3,'Capella',Y,'vul'],[7,4,'Antares',R,'kli'],[9,2,"Qo'noS",O,'kli'],[8,6,'Mirzam',W,'kli'],
  [11,8,'Rigel',W,'rom'],[1,10,'Achernar',W],[6,9,'Castor',Y],[6,1,'Spica',W],[10,5,'Hadar',O],[13,3,'',O],[12,11,'',Y],
];
// o: w,h (css px), S (cell px), u0,v0 (focus cell), cx,cy (focus on screen), me, routes, trails, marks, fleets, sel
function galaxy(o) {
  const k = o.k ?? .032, t = o.t ?? .86;
  const P = (u, v) => { const d = v - o.v0, p = 1 / Math.max(.35, 1 - k * d); return [o.cx + (u - o.u0) * o.S * p, o.cy + d * o.S * t * p, p]; };
  const pt = (u, v) => P(u, v).slice(0, 2).map(n => n.toFixed(1)).join(' ');
  const mid = (c, r) => P(c + .5, r + .5);
  const seg = (a, b) => `M${pt(...a)}L${pt(...b)}`;
  let s = `<svg class="gx" viewBox="0 0 ${o.w} ${o.h}" preserveAspectRatio="xMidYMid slice" font-family="Inter,system-ui,sans-serif"><defs>
<radialGradient id="neb1"><stop offset="0" stop-color="#3a5ec4" stop-opacity=".34"/><stop offset="1" stop-color="#3a5ec4" stop-opacity="0"/></radialGradient>
<radialGradient id="neb2"><stop offset="0" stop-color="#9a3c8a" stop-opacity=".26"/><stop offset="1" stop-color="#9a3c8a" stop-opacity="0"/></radialGradient>
<radialGradient id="neb3"><stop offset="0" stop-color="#1c9a8a" stop-opacity=".2"/><stop offset="1" stop-color="#1c9a8a" stop-opacity="0"/></radialGradient>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#01030a" stop-opacity=".9"/><stop offset=".4" stop-color="#01030a" stop-opacity="0"/></linearGradient>
<filter id="blur" filterUnits="userSpaceOnUse" x="-50" y="-50" width="${o.w + 100}" height="${o.h + 100}"><feGaussianBlur stdDeviation="6"/></filter></defs>
<rect width="${o.w}" height="${o.h}" fill="${o.space || '#030712'}"/>
<ellipse cx="${o.w * .72}" cy="${o.h * .22}" rx="${o.w * .55}" ry="${o.h * .34}" fill="url(#neb2)"/>
<ellipse cx="${o.w * .18}" cy="${o.h * .62}" rx="${o.w * .7}" ry="${o.h * .4}" fill="url(#neb1)"/>
<ellipse cx="${o.w * .8}" cy="${o.h * .8}" rx="${o.w * .5}" ry="${o.h * .3}" fill="url(#neb3)"/>
${starfield(o.w, o.h)}`;
  // tilted grid
  let g = '';
  for (let u = -4; u <= 19; u++) g += seg([u, -6], [u, 18]);
  for (let v = -6; v <= 18; v++) g += seg([-4, v], [19, v]);
  s += `<path d="${g}" stroke="#8fb8ff" stroke-width="1" opacity=".16" fill="none"/>`;
  // territory
  for (const [e, cells] of Object.entries(own)) {
    let fill = '', edge = '';
    for (const key of cells) {
      const [c, r] = key.split(',').map(Number);
      fill += `M${pt(c, r)}L${pt(c + 1, r)}L${pt(c + 1, r + 1)}L${pt(c, r + 1)}Z`;
      for (const [dc, dr, a, b] of [[-1,0,[c,r],[c,r+1]],[1,0,[c+1,r],[c+1,r+1]],[0,-1,[c,r],[c+1,r]],[0,1,[c,r+1],[c+1,r+1]]])
        if (!cells.includes(`${c + dc},${r + dr}`)) edge += seg(a, b);
    }
    const col = E[e].c;
    s += `<path d="${fill}" fill="${col}" opacity=".15"/>
<path d="${edge}" stroke="${col}" stroke-width="12" opacity=".75" filter="url(#blur)" fill="none" stroke-linecap="round"/>
<path d="${edge}" stroke="${col}" stroke-width="3" stroke-dasharray="${E[e].dash}" fill="none" stroke-linecap="round"/>
<path class="pulse" d="${edge}" stroke="#fff" stroke-width="2.4" stroke-dasharray="26 94" opacity=".85" fill="none" stroke-linecap="round"/>`;
  }
  // trade routes
  for (const [a, b, bend = .7] of o.routes || []) {
    const A0 = mid(...a), B = mid(...b), mx = (A0[0] + B[0]) / 2, my = (A0[1] + B[1]) / 2, dx = B[0] - A0[0], dy = B[1] - A0[1];
    const d = `M${A0[0]} ${A0[1]}Q${mx - dy * bend / 2} ${my + dx * bend / 2} ${B[0]} ${B[1]}`;
    s += `<path d="${d}" fill="none" stroke="#ffcf6b" stroke-width="8" opacity=".35" filter="url(#blur)"/><path d="${d}" fill="none" stroke="#ffd98a" stroke-width="1.6" opacity=".8"/><path class="flow" d="${d}" fill="none" stroke="#fff3cf" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="1 19"/>`;
  }
  // fleet trails: fading segments that end at the fleet
  for (const [e, pts] of o.trails || []) {
    const Q = pts.map(p => mid(...p));
    const n = 14, at = f => { const i = Math.min(Q.length - 2, Math.floor(f * (Q.length - 1))), g2 = f * (Q.length - 1) - i; return [Q[i][0] + (Q[i + 1][0] - Q[i][0]) * g2, Q[i][1] + (Q[i + 1][1] - Q[i][1]) * g2]; };
    for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 1) / n); s += `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke="${E[e].c}" stroke-width="${1 + i * .55}" opacity="${(.1 + i / n * .85).toFixed(2)}" stroke-linecap="round"/>`; }
    for (const q of Q.slice(0, -1)) s += `<circle cx="${q[0]}" cy="${q[1]}" r="4" fill="none" stroke="${E[e].c}" stroke-width="1.5"/>`;
  }
  // planned move
  if (o.plan) {
    const Q = o.plan.map(p => mid(...p));
    s += `<path class="flow" d="M${Q.map(q => q[0] + ' ' + q[1]).join('L')}" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="7 8" opacity=".85"/>`;
  }
  // stars
  for (const [c, r, n, col, e] of stars) {
    const [x, y, p] = mid(c, r);
    if (x < -30 || x > o.w + 30 || y < -30 || y > o.h + 30) continue;
    const R0 = 7 * p * p * (o.S / 66);
    s += `<circle cx="${x}" cy="${y}" r="${R0 * 3.2}" fill="${col}" opacity=".16" filter="url(#blur)"/><circle cx="${x}" cy="${y}" r="${R0 * 1.7}" fill="${col}" opacity=".35" filter="url(#blur)"/>
<image href="${A}stars/star4.webp" x="${x - R0 * 1.5}" y="${y - R0 * 1.5}" width="${R0 * 3}" height="${R0 * 3}"/><circle cx="${x}" cy="${y}" r="${R0 * 1.08}" fill="${col}" style="mix-blend-mode:multiply"/><circle cx="${x - R0 * .25}" cy="${y - R0 * .25}" r="${R0 * .45}" fill="#fff" opacity=".55"/>
<text x="${x}" y="${y + R0 * 1.5 + 15}" font-size="14" font-weight="650" text-anchor="middle" fill="#f2f6ff" stroke="#02050d" stroke-width="3.5" paint-order="stroke">${n || '?'}</text>`;
    if (e) s += `<image href="${insSrc(e)}" x="${x - R0 * 1.2 - 22}" y="${y - R0 - 16}" width="22" height="22"/>`;
  }
  if (o.sel) { const [c, r] = o.sel; const [x, y, p] = mid(c, r); s += `<ellipse cx="${x}" cy="${y}" rx="${o.S * .36 * p}" ry="${o.S * .23 * p}" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="18 9"/><ellipse cx="${x}" cy="${y}" rx="${o.S * .45 * p}" ry="${o.S * .29 * p}" fill="none" stroke="#fff" opacity=".35"/>`; }
  for (const [c, r, e, n, sh] of o.fleets || []) {
    const [x, y, p] = mid(c, r);
    s += `<image href="${A}ships/${sh}.webp" x="${x - 2}" y="${y - 58 * p}" width="${54 * p}" height="${44 * p}"/>
<g transform="translate(${x + 13} ${y - 22 * p})"><rect width="42" height="22" rx="11" fill="#030712" stroke="${E[e].c}" stroke-width="2"/><image href="${insSrc(e)}" x="4" y="3" width="16" height="16"/><text x="30" y="16" font-size="13" font-weight="800" fill="#fff" text-anchor="middle">${n}</text></g>`;
  }
  for (const [c, r, num, dx = -30, dy = 26, cur] of o.marks || []) {
    const [x, y] = mid(c, r);
    s += `<g transform="translate(${x + dx} ${y + dy})">${cur ? '<circle r="21" fill="none" stroke="#fff" stroke-width="2" opacity=".6"/><circle r="28" fill="none" stroke="#fff" opacity=".25"/>' : ''}<circle r="14" fill="${cur ? '#fff' : '#f4c96b'}" stroke="#02050d" stroke-width="3"/><text y="5" font-size="14" font-weight="850" text-anchor="middle" fill="#0a0a12">${num}</text></g>`;
  }
  s += `<rect width="${o.w}" height="${o.h * .5}" fill="url(#fade)"/>`;
  return s + '</svg>';
}

const fedMap = {
  routes: [[[3,6],[4,4]], [[3,6],[5,7],.5], [[3,6],[2,8],.7]],
  trails: [['fed', [[3,6],[3,5],[4,4]]], ['kli', [[9,2],[8,3],[7,4]]], ['rom', [[12,7],[11,8]]]],
  plan: [[4,4],[5,3],[6,2],[6,1]],
  fleets: [[4,4,'fed',7,'fed_command_ship_i'],[3,6,'fed',3,'fed_cruiser_ii'],[2,8,'fed',1,'fed_scout_i'],[7,4,'kli',6,'kling_command_ship_i'],[8,6,'kli',2,'kling_cruiser_ii'],[11,8,'rom',4,'rom_cruiser_ii']],
  marks: [[7,4,1,-44,6],[3,6,2,-44,10,true],[5,3,3,32,-20]],
  sel: [3,6],
};
const events = [['kli', 'Klingons took Antares'], ['fed', 'Warp 7 research complete'], ['baj', 'Bajorans now Friendly']];
const scrub = on => `<div class="scrub">${events.map((e, i) => `<span class="tick ${i === on ? 'cur' : ''}" style="left:${i * 50}%">${i + 1}</span>`).join('')}<i style="width:${on * 50}%"></i></div>`;
const replay = compact => `<div class="replay"><div class="row"><span class="btn pri play" aria-label="Pause replay">&#10074;&#10074;</span><div class="grow"><div class="rh"><b>What changed this turn</b><span class="dim">2 of 3</span></div>${scrub(1)}</div></div>
<div class="evs">${compact ? `<div class="ev cur">${ins('fed', 24)}<span class="grow"><b>2. ${events[1][1]}</b><span class="dim">Sol &middot; Propulsion level 3</span></span><span class="btn" aria-label="Next event">&#8250;</span></div>`
  : events.map(([k, t], i) => `<div class="ev ${i === 1 ? 'cur' : ''}">${ins(k, 24)}<span><b>${i + 1}. ${t}</b></span></div>`).join('')}</div></div>`;
const replayCss = `.replay{display:flex;flex-direction:column;gap:8px}.rh{display:flex;justify-content:space-between;gap:8px;font-size:14px;white-space:nowrap}
.scrub{position:relative;height:28px;margin:4px 14px 0}.scrub:before,.scrub i{content:"";position:absolute;left:0;top:12px;height:4px;border-radius:2px;background:#ffffff33;width:100%}.scrub i{background:var(--head);box-shadow:0 0 10px var(--head)}
.tick{position:absolute;top:1px;z-index:1;width:26px;height:26px;margin-left:-13px;border-radius:50%;background:var(--solid);border:2px solid var(--line);font-size:13px;font-weight:800;text-align:center;line-height:22px}.tick.cur{background:#fff;border-color:#fff;color:#07101c;box-shadow:0 0 0 5px #ffffff33}
.evs{display:flex;gap:8px}.ev{display:flex;align-items:center;gap:8px;flex:1;min-width:0;padding:6px 10px;min-height:44px;border:1px solid #ffffff22;border-radius:12px;background:#0006;font-size:13px;line-height:1.25}.ev b{display:block}.ev.cur{border:2px solid #fff;background:#ffffff14}.ev .grow span{display:block;font-size:12.5px}
.play{width:48px;height:48px;padding:0;font-size:14px}`;

const nav = ['Map','Systems','Research','Fleets','Diplomacy','Intel'];
const stat = (l, v) => `<div class="stat">${l}<b>${v}</b></div>`;
const topBar = (me, { phone, wideNav, rsch = '412', cred = '4,820', inc = '+340' } = {}) => `<div class="top">${ins(me, phone ? 36 : 44)}${phone ? '' : `<div class="brand"><h1>${E[me].s}</h1><span class="note">Turn 62</span></div>`}${phone ? stat('Turn', 62) : ''}${stat('Credits', `${cred} <small class="ok">${inc}</small>`)}${stat('Research', `${rsch}<small>/turn</small>`)}<span class="grow"></span>${wideNav ? nav.map((t, i) => `<span class="btn ${i ? '' : 'on'}">${t}</span>`).join('') : ''}<span class="btn" aria-label="Menu">&#9776;</span></div>`;

// ---- 1. skins sheet ----
const skinInfo = [['fed','Federation','Console curves and elbows. Pale blue and gold on navy.'],['kli','Klingon','Chamfered frames. Bronze and blood red. Heavy type.'],['rom','Romulan','Layered translucent panels. Thin lines.'],['car','Cardassian','Segmented ribbed frames. Amber and brown.'],['fer','Ferengi','Double gilt frames. Gold and burnt orange.']];
const home = { fed: ['Sol','earth','#7fb8ff'], kli: ["Qo'noS",'qonos','#ff8a70'], rom: ['Romulus','romulus','#6ff0bb'], car: ['Cardassia','cardassia','#f0b546'], fer: ['Ferenginar','ferenginar','#ffb04a'] };
const col = ([k, name, desc]) => { const [sys, tex, atm] = home[k]; return `<section class="sk skin-${k}">
<header>${ins(k, 52)}<h1>${name}</h1><p>${desc}</p></header>
<div class="panel"><h2>System <em>capital</em></h2><div class="row hero">${orb(tex, 76, atm)}<div><h3>${sys}</h3><div class="small dim">Population 84 / 120</div><div class="small">&#9650; Pleased <span class="ok">+5%</span></div></div></div>
<div class="kv"><span>Food surplus</span><b class="ok">+14</b></div><div class="kv"><span>Industry</span><b>96</b></div><div class="kv"><span>Shipyard II</span><b>3 turns</b></div><div class="bar gold"><i style="width:62%"></i></div></div>
<div class="panel"><h2>Buttons</h2><div class="btns"><span class="btn pri big">End turn</span><span class="btn">Open system</span><span class="btn on">&#10003; Selected</span><span class="btn off">&#8856; Unavailable</span></div></div></section>`; };
out('skins', 'none', 'Five empire skins', `<div class="sheet5">${skinInfo.map(col).join('')}</div>`,
`.sheet5{display:grid;grid-template-columns:repeat(5,1fr);height:100%}.sk{background:var(--sky);color:var(--text);padding:18px 14px;display:flex;flex-direction:column;gap:18px;border-right:1px solid #000}
.sk header{display:grid;justify-items:center;text-align:center;gap:6px;min-height:150px}.sk header p{font-size:13px;color:var(--dim);max-width:240px}.hero{gap:14px;margin:4px 0 12px}
.kv{display:flex;justify-content:space-between;border-top:1px solid #ffffff1c;padding:7px 0;white-space:nowrap}.btns{display:flex;flex-direction:column;gap:10px;padding:0 2px}`);

// ---- 2. maps ----
const endBtn = (t = 'End turn &middot; 5 to decide') => `<span class="btn pri big">${t}</span>`;
const zoom = `<div class="zoom"><span class="btn" aria-label="Zoom in">+</span><span class="btn" aria-label="Zoom out">&minus;</span></div>`;
const phoneMapCss = `${replayCss}.stage>.top{position:absolute;left:0;right:0;top:0;background:linear-gradient(180deg,var(--solid),color-mix(in srgb,var(--solid) 75%,transparent))}
.zoom{position:absolute;right:8px;top:78px;display:flex;flex-direction:column;gap:6px;z-index:4}
.dock{position:absolute;left:0;right:0;bottom:0;padding:10px 10px 6px;display:flex;flex-direction:column;gap:8px;background:linear-gradient(180deg,#02050d00,#02050dcc 14%)}.dock .btn.big{width:100%}`;
out('map-iphone', 'fed', 'Galaxy map (iPhone)', `<div class="stage">${galaxy({ ...fedMap, w: 390, h: 763, S: 58, u0: 5, v0: 5.2, cx: 195, cy: 290 })}${topBar('fed', { phone: true })}${zoom}
<div class="dock"><div class="panel">${replay(true)}</div>${endBtn()}</div></div>`, phoneMapCss + '.dock .panel{padding:8px 10px}');

// Klingon skin, Klingon player
out('map-klingon', 'kli', 'Galaxy map, Klingon skin (iPhone)', `<div class="stage">${galaxy({
  w: 390, h: 763, S: 62, u0: 8.2, v0: 4.8, cx: 195, cy: 300, space: '#0a0304',
  routes: [[[9,2],[7,4],.6], [[9,2],[8,6],-.5]], trails: [['kli', [[9,2],[8,3],[7,4]]]], plan: [[7,4],[6,5],[5,6]],
  fleets: [[7,4,'kli',6,'kling_command_ship_i'],[8,6,'kli',2,'kling_cruiser_ii'],[4,4,'fed',7,'fed_command_ship_i']],
  marks: [[7,4,1,-44,8,true],[9,2,2,32,-20],[10,5,3,-36,2]], sel: [7,4] })}${topBar('kli', { phone: true, rsch: '338', cred: '3,910', inc: '+280' })}${zoom}
<div class="dock"><div class="panel"><div class="replay"><div class="row"><span class="btn pri play" aria-label="Pause replay">&#10074;&#10074;</span><div class="grow"><div class="rh"><b>This turn</b><span class="dim">1 of 3</span></div>${scrub(0)}</div></div>
<div class="row ev cur">${ins('kli', 26)}<span class="grow"><b>1. Antares is ours</b><span class="dim">6 ships hold the system</span></span><span class="btn" aria-label="Next event">&#8250;</span></div></div></div>${endBtn('End turn &middot; 3 to decide')}</div></div>`,
phoneMapCss + '.dock .panel{padding:10px 14px}.ev span span{display:block}');

const systemRail = `<div class="panel"><h2>Selected system</h2><div class="row" style="gap:14px">${orb('earth', 72, '#7fb8ff')}<div><h3>Sol</h3><div class="small dim">Capital &middot; yellow star<br>6 planets</div></div></div>
<div class="kv"><span>Population</span><b>84 / 120 <span class="ok small">+3</span></b></div><div class="kv"><span>Morale</span><b>&#9650; Pleased</b></div><div class="kv"><span>Orbital shipyard II</span><b>3 turns</b></div><div class="bar gold"><i style="width:62%"></i></div>
<div class="two"><span class="btn pri">Open system</span><span class="btn">Fleet (3)</span></div></div>`;
const fleetRail = `<div class="panel"><h2>Fleets <em>2 idle</em></h2>${[['fed_command_ship_i','1st Fleet','Vega','&#9679; Idle','warn'],['fed_science_ship_i','Survey','Altair','4 turns',''],['fed_scout_i','Home guard','Sol','&#9679; Idle','warn']].map(([f,n,p,st,c]) => `<div class="kv fl">${ship(f, 60, 'height:40px')}<span class="grow">${n}<small class="dim">${p}</small></span><span class="chip ${c}">${st}</span></div>`).join('')}</div>`;
const legend = `<div class="legend"><span class="chip"><svg width="22" height="8"><path d="M0 4H22" stroke="#ffd98a" stroke-width="3" stroke-dasharray="3 3"/></svg>Trade route</span><span class="chip"><svg width="22" height="8"><path d="M0 6L22 3L22 7Z" fill="#6fb0ff"/></svg>Fleet trail</span><span class="chip">&#8766; Motion off with Reduced motion</span></div>`;
for (const [name, w, h, o, rail, wideNav] of [
  ['map-ipad', 870, 742, { S: 64, u0: 6.9, v0: 5.6, cx: 435, cy: 330 }, 310, false],
  ['map-desktop', 1070, 822, { S: 78, u0: 6.6, v0: 5.7, cx: 535, cy: 360 }, 370, true]]) {
  out(name, 'fed', 'Galaxy map', `${topBar('fed', { wideNav })}<div class="mm"><div class="stage">${galaxy({ ...fedMap, w, h, ...o })}${zoom}${legend}<div class="strip panel">${replay(false)}</div></div>
<div class="col rail">${systemRail}${fleetRail}<span class="grow"></span>${endBtn()}</div></div>`,
  `${replayCss}.mm{flex:1;display:flex;min-height:0}.rail{width:${rail}px;padding:12px;background:#02061288;border-left:1px solid var(--line)}
.kv{display:flex;align-items:center;justify-content:space-between;gap:8px;border-top:1px solid #ffffff1c;padding:7px 0;margin-top:2px}.kv small{display:block}.fl{padding:4px 0}.two{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
.zoom{position:absolute;right:12px;top:12px;display:flex;flex-direction:column;gap:6px}.strip{position:absolute;left:14px;right:14px;bottom:12px;padding-top:8px;padding-bottom:10px}.legend{position:absolute;left:14px;top:12px;display:flex;gap:8px}
.brand{display:flex;flex-direction:column;margin-right:14px}.top .btn:not([aria-label]){padding:4px 16px}
@media(max-width:1200px){.ev{font-size:12.5px}}`);
}

// ---- 3. system view: star, orbit lines, planets as lit spheres ----
const planets = [ // tex, roman, desc, rating, class, size, atm, moons
  ['volcanic01','I','Small volcanic','Hostile','bad',.62,'#ff7a50',0],
  ['earth','III','Large terran','Ideal','ok',1,'#7fb8ff',1],
  ['barren01','IV','Medium barren','Marginal','warn',.74,'#c9ced8',0],
  ['jupiter','VI','Gas giant','Uninhabitable','bad',1.45,'#f0c48a',3]];
// spots: [x,y] per planet; star at [sx,sy]
function orrery(w, h, sx, sy, base, spots, starR, tilt, rot) {
  let s = `<div class="orr" style="width:${w}px;height:${h}px"><svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${starfield(w, h, 23)}`;
  for (const [x, y] of spots) {
    const ca = Math.cos(rot), sa = Math.sin(rot), dx = (x - sx) * ca + (y - sy) * sa, dy = -(x - sx) * sa + (y - sy) * ca;
    const rx = Math.sqrt(dx * dx + (dy / tilt) ** 2);
    s += `<ellipse cx="${sx}" cy="${sy}" rx="${rx}" ry="${rx * tilt}" transform="rotate(${rot * 180 / Math.PI} ${sx} ${sy})" fill="none" stroke="#9fc4ff" stroke-opacity=".3" stroke-width="1.2"/>`;
  }
  s += `</svg><span class="sun" style="left:${sx - starR}px;top:${sy - starR}px;width:${starR * 2}px;height:${starR * 2}px"></span>`;
  planets.forEach(([tex, num, desc, rate, cls, k, atm, moons], i) => {
    const [x, y] = spots[i], d = Math.round(base * k), ang = Math.atan2(sy - y, sx - x) * 180 / Math.PI;
    const light = `transform:translate(-50%,-50%) rotate(${Math.round(ang + 141)}deg)`;
    s += `<span class="at" style="left:${x}px;top:${y}px">${i === 1 ? `<span class="ring" style="width:${d + 26}px;height:${d + 26}px"></span>` : ''}${orb(tex, d, atm, `position:absolute;${light}`)}
${Array.from({ length: moons }, (_, m) => orb('barren02', Math.round(base * (.2 - m * .035)), '#aab4c855', `position:absolute;transform:translate(${Math.round(d * .62 + m * base * .17) - 4}px,${Math.round(-d * .45 + m * m * base * .16) - 4}px)`)).join('')}
<span class="tag" style="top:${d / 2 + 14}px"><b>${num} &middot; ${rate === 'Ideal' ? '&#10003; ' : rate === 'Marginal' ? '&#9650; ' : '&#10005; '}<span class="${cls}">${rate}</span></b><span class="dim">${desc}</span></span></span>`;
  });
  return s + `<div class="sunlab" style="left:8px;top:8px"><h3>Sol</h3><span class="dim small">Capital &middot; yellow star</span></div></div>`;
}
const orrCss = `.orr{position:relative;overflow:hidden;flex:none}.orr svg{position:absolute;inset:0}.sun{position:absolute;border-radius:50%;background:radial-gradient(circle at 45% 45%,#fffbe8,#ffd867 45%,#ff9a1f 72%);}.sun:before{content:"";position:absolute;inset:-130%;border-radius:50%;background:radial-gradient(closest-side,#ffd060 26%,#ffb833aa 30%,#ff991f55 45%,#ff991f1c 70%,transparent)}
.at{position:absolute;width:0;height:0}.ring{position:absolute;left:0;top:0;transform:translate(-50%,-50%);border:2px dashed #fff;border-radius:50%}
.tag{position:absolute;left:0;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;white-space:nowrap;font-size:12.5px;line-height:1.25;text-shadow:0 0 4px #000,0 0 8px #000}.sunlab{position:absolute}`;
const workers = [['&#10047;','Food',3,8,'90'],['&#9874;','Industry',2,6,'96'],['&#9889;','Energy',1,4,'40'],['&#9883;','Research',1,3,'52'],['&#9673;','Intel',1,2,'30']];
const pips = (w, f) => `<span class="pips">${Array.from({ length: f }, (_, i) => `<i class="${i < w ? 'f' : ''}"></i>`).join('')}</span>`;
const workerRows = `${workers.map(([i, n, w, f, o]) => `<div class="wk"><span class="ic">${i}</span><span><b>${n}</b> <span class="gold">${o}</span>${pips(w, f)}<span class="vh">${w} of ${f} staffed</span></span><span class="btn" aria-label="Remove worker from ${n}">&minus;</span><b class="n">${w}</b><span class="btn" aria-label="Add worker to ${n}">+</span></div>`).join('')}`;
const wkCss = `.wk{display:grid;grid-template-columns:22px 1fr 44px 18px 44px;gap:6px;align-items:center;padding:3px 0;border-top:1px solid #ffffff1c}.wk .ic{font-size:18px;color:var(--head);text-align:center}.wk .n{text-align:center;font-size:17px}
.pips{display:flex;gap:3px;margin-top:3px}.pips i{width:12px;height:7px;border-radius:2px;border:1px solid #8fc0ff99}.pips i.f{background:var(--accent);border-color:var(--accent);box-shadow:0 0 6px var(--accent)}.vh{display:block;font-size:12px;color:var(--dim)}`;
const vitals = `<div class="vitals"><div><span class="dim">Population</span><b>84<small>/120</small></b><span class="ok">+3 a turn</span></div><div><span class="dim">Morale</span><b>&#9650;</b><span>Pleased +5%</span></div><div><span class="dim">Food</span><b class="ok">+14</b><span>surplus</span></div></div>`;
const vitCss = `.vitals{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.vitals div{display:flex;flex-direction:column;align-items:center;padding:6px 4px;border-radius:14px;background:#0007;border:1px solid #ffffff22;font-size:12.5px;line-height:1.25}.vitals b{font-size:24px}.vitals small{font-size:13px;color:var(--dim)}`;
const queue = [['Orbital shipyard II', 62, '3 turns', ship('fed_cruiser_iii', 54, 'height:36px')], ['Constitution class cruiser', 0, '8 turns', ship('fed_cruiser_ii', 54, 'height:36px')], ['Automated Farm II', 0, '3 turns', '<span class="qi">&#10047;</span>']];
const queueHtml = n => queue.slice(0, n).map(([t, p, turns, pic], i) => `<div class="q">${pic}<div class="grow"><div class="row between"><span>${i + 1}. ${t}</span><b>${turns}</b></div><div class="bar gold"><i style="width:${p}%"></i></div></div></div>`).join('');
const qCss = `.q{display:flex;align-items:center;gap:10px;padding:6px 0;border-top:1px solid #ffffff1c}.qi{width:54px;text-align:center;font-size:24px;color:var(--head)}.two{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}`;

out('system-iphone', 'fed', 'System (iPhone)', `<div class="hd">${orrery(390, 320, -22, 118, 68, [[66,82],[158,188],[250,70],[322,192]], 54, .62, .08)}<span class="btn x" aria-label="Close">&#10005;</span></div>
<div class="sh"><div class="grab"></div>${vitals}<div class="panel"><h2>Workers <em>8 assigned &middot; 0 idle</em></h2>${workerRows}</div></div><div class="more">&#9662; Scroll for queue, buildings, governor</div>`,
`${orrCss}${wkCss}${vitCss}.hd{position:relative;height:320px}.x{position:absolute;right:10px;top:8px}.sunlab{left:12px!important}
.sh{flex:1;min-height:0;overflow:hidden;padding:6px 8px;display:flex;flex-direction:column;gap:8px;border-top:2px solid var(--accent);border-radius:22px 22px 0 0;background:#08122a}.grab{width:42px;height:5px;border-radius:3px;background:var(--line);margin:0 auto}
.sh .panel{padding:6px 10px 4px}.sh h2{margin-bottom:4px}.sh .panel{flex:none}.more{text-align:center;font-size:12.5px;color:var(--head);padding:5px 0 0;background:#08122a}.vh{display:none}`);

out('system-ipad', 'fed', 'System (iPad)', `<div class="sys"><div class="left">${orrery(496, 820, -70, 330, 112, [[118,170],[264,358],[370,150],[318,625]], 130, .8, .15)}</div>
<div class="col c"><div class="row between"><h1>System view</h1></div>${vitals}<div class="panel"><h2>Workers <em>8 assigned &middot; 0 idle</em></h2>${workerRows}</div><div class="panel"><h2>Governor</h2><div class="g3">${['Off','Industry','Research','Credits','Intel','Defense'].map((t, i) => `<span class="btn ${i ? '' : 'on'}">${i ? '' : '&#10003; '}${t}</span>`).join('')}</div></div></div>
<div class="col c"><div class="row between"><span></span><span class="btn" aria-label="Close">&#10005;</span></div><div class="panel"><h2>Build queue <em>3 of 5</em></h2>${queueHtml(3)}<div class="two"><span class="btn pri">Buy &middot; 760 cr</span><span class="btn">+ Add item</span></div></div>
<div class="panel"><h2>Buildings <em>energy 40 of 40</em></h2>${[['Research institute',20,1],['Trade exchange',20,1],['Planetary shield',30,0]].map(([n, e, on]) => `<div class="q"><span class="grow">${n}<div class="small dim">${e} energy</div></span><span class="btn ${on ? 'on' : 'off'}">${on ? '&#10003; On' : '&#9675; Off'}</span></div>`).join('')}</div></div></div>`,
`${orrCss}${wkCss}${vitCss}${qCss}.sys{display:flex;height:100%}.left{width:496px;flex:none;border-right:2px solid var(--line);overflow:hidden;position:relative}.sunlab{left:16px!important;top:14px!important}.sunlab h3{font-size:30px}.c{width:342px;padding:12px}.q b{white-space:nowrap}.tag{font-size:13px}.g3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.g3 .btn{padding:4px 6px}`);

// ---- 4. turn digest ----
const streaks = Array.from({ length: 16 }, (_, i) => { const r = rng(i * 91 + 5); r(); r(); return `<i style="left:${Math.round(r() * 80)}%;top:${Math.round(r() * 96)}%;width:${30 + Math.round(r() * 110)}px"></i>`; }).join('');
const vis = {
  war: `<div class="vis war">${orb('mars', 150, '#ff6a50', 'position:absolute;right:-30px;bottom:-60px')}${ship('kling_command_ship_i', 170, 'position:absolute;left:8%;top:4px')}${ship('kling_cruiser_ii', 100, 'position:absolute;left:52%;top:8px')}${ins('kli', 46, 'position:absolute;left:10px;bottom:8px')}</div>`,
  warp: `<div class="vis warp"><span class="streaks">${streaks}</span>${ship('fed_cruiser_iii', 210, 'position:absolute;left:28%;top:50%;transform:translateY(-50%)')}<b class="big">WARP 7</b></div>`,
  baj: `<div class="vis baj">${ins('baj', 84)}<div class="meter"><span>Neutral</span><div class="bar"><i style="width:76%"></i></div><span>&#9679; Friendly 760</span></div></div>`,
};
const cards = [
  ['war', 'Battle &middot; Antares', 'Klingons took Antares', 'Their 6 ships hold the system, 3 sectors from Vega.'],
  ['warp', 'Research &middot; Propulsion', 'Warp 7 research complete', 'Faster scouts are now in the build list.'],
  ['baj', 'Diplomacy &middot; Deneb', 'Bajorans now Cordial', 'Your gift arrived. Affiliation can be proposed.'],
];
const story = ([v, kicker, h, p], i) => `<article class="panel story ${v}">${vis[v]}<div class="txt"><h2>${kicker} <em>${i + 1} of 3</em></h2><h3>${h}</h3><p class="dim">${p}</p><span class="btn ${i ? '' : 'pri'}">&#8982; Show on map</span></div></article>`;
const storyCss = `.story{display:flex;flex-direction:column;padding:0;overflow:hidden}.vis{position:relative;overflow:hidden;flex:none}
.vis.war{background:radial-gradient(80% 100% at 80% 100%,#a3231a,transparent 70%),linear-gradient(#22060a,#0b0308)}.vis.warp{background:radial-gradient(60% 80% at 70% 50%,#1d55b8,transparent 70%),#050b20}.vis.baj{background:radial-gradient(70% 90% at 30% 50%,#7a4a14,transparent 70%),#140c10;display:flex;align-items:center;gap:18px;padding:0 20px}
.streaks i{position:absolute;height:2px;border-radius:1px;background:linear-gradient(90deg,transparent,#bfe0ff)}.vis .big{position:absolute;left:14px;top:8px;font-size:26px;letter-spacing:.14em;color:#dbeaff;text-shadow:0 0 14px #6fb0ff}
.meter{flex:1;display:flex;flex-direction:column;gap:6px;font-size:13px}.meter span:last-child{text-align:right;font-weight:700}
.txt{padding:10px 14px 12px;display:flex;flex-direction:column;gap:6px;align-items:flex-start}.txt h2{margin:0;align-self:stretch}.txt h3{font-size:20px}.txt p{font-size:14px}`;
out('digest-iphone', 'fed', 'Turn digest (iPhone)', `<div class="dg"><div class="row between head"><div><h1>Turn 62</h1><span class="note">3 things changed</span></div><span class="btn" aria-label="Close">&#10005;</span></div>
${cards.map(story).join('')}<span class="btn pri big">Continue to map</span></div>`,
`${storyCss}.dg{height:100%;padding:4px 10px 4px;display:flex;flex-direction:column;gap:8px}.head h1{font-size:24px}
.story{flex:none;border-width:0 0 0 10px!important;border-radius:18px!important}.story:before{display:none}.story .vis{height:80px}.story .txt{padding:6px 12px 8px;gap:3px}.story .btn{align-self:flex-end;margin-top:-2px}.story p{padding-right:0;font-size:13px}
.story:first-of-type .vis{height:118px}.story:not(:first-of-type) p{display:none}.vis .big{font-size:18px}.vis.warp img{height:76px}.vis.baj img{width:48px;height:48px}.story:not(:first-of-type) h3{font-size:17px}.dg>.btn.big{margin-top:auto;flex:none}
@media(max-width:500px){.story h2:after{display:none}.story h2 em{margin-left:auto}}`);
out('digest-desktop', 'fed', 'Turn digest (computer)', `${topBar('fed', { wideNav: true })}<div class="stage">${galaxy({ ...fedMap, w: 1440, h: 828, S: 90, u0: 6.4, v0: 5.4, cx: 720, cy: 360 })}<div class="veil"></div>
<div class="dg"><div class="ttl"><h1>Turn 62: what happened</h1><span class="dim">3 stories, most urgent first</span></div><div class="cards">${cards.map(story).join('')}</div>
<div class="acts"><span class="btn big">&#9654; Replay on map</span><span class="btn pri big">Continue &middot; 5 to decide</span></div><div class="note"><kbd>&larr;</kbd> <kbd>&rarr;</kbd> story &middot; <kbd>M</kbd> show on map &middot; <kbd>Enter</kbd> continue</div></div></div>`,
`${storyCss}.brand{display:flex;flex-direction:column;margin-right:14px}.veil{position:absolute;inset:0;background:radial-gradient(70% 70% at 50% 50%,#02050dd9,#02050da6)}
.dg{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px}.ttl{text-align:center}.ttl h1{font-size:34px}
.cards{display:flex;gap:22px;align-items:center}.story{width:380px;height:450px;box-shadow:0 30px 60px #000c!important}.story .vis{height:210px}.story.war{transform:scale(1.04)}.story .txt{flex:1;padding:14px 18px 18px;gap:10px}.story .txt h3{font-size:23px}.story .txt .btn{margin-top:auto;align-self:stretch}.story .txt p{font-size:15px}
.vis.war img:first-of-type{top:46px!important}.vis.warp img{height:auto;width:270px;left:16%!important}.vis.baj{flex-direction:column;justify-content:center;gap:16px}.vis.baj img{width:110px;height:110px}.meter{flex:none;align-self:stretch}
.acts{display:flex;gap:14px}.acts .btn{min-width:260px}kbd{font:600 12px ui-monospace,monospace;border:1px solid var(--line);border-radius:4px;padding:0 5px}`);

// ---- 5. sound and haptics ----
const tracks = [['Building the Dream', 1], ['Portal Mastery', 0], ['Starlight Requiem', 0]];
const bars = Array.from({ length: 36 }, (_, i) => `<i style="height:${Math.round(8 + Math.abs(Math.sin(i * .7) * 20 + Math.sin(i * 1.9) * 9))}px" class="${i < 14 ? 'p' : ''}"></i>`).join('');
const slider = (v, label) => `<div class="sl"><span aria-hidden="true">&#128264;&#xFE0E;</span><div class="slider" style="--v:${v}%" role="slider" aria-label="${label}" aria-valuenow="${v}"></div><b>${v}%</b></div>`;
const tog = (on) => `<span class="btn tg ${on ? 'on' : 'off'}">${on ? '&#10003; On' : '&#9675; Off'}</span>`;
out('settings-iphone', 'fed', 'Sound and haptics (iPhone)', `<div class="top"><span class="btn" aria-label="Back">&#8249;</span><h1>Sound and haptics</h1></div>
<div class="set"><div class="panel"><h2>Music <em>by Kenneth Welch</em></h2><div class="wave" aria-hidden="true">${bars}</div>
${tracks.map(([t, on]) => `<div class="tr ${on ? 'cur' : ''}"><span class="btn ${on ? 'pri' : ''}" aria-label="${on ? 'Pause' : 'Play'} ${t}">${on ? '&#10074;&#10074;' : '&#9654;&#xFE0E;'}</span><span class="grow"><b>${t}</b><small class="dim">${on ? 'Now playing' : 'In rotation'}</small></span></div>`).join('')}${slider(60, 'Music volume')}</div>
<div class="panel"><h2>Effects</h2>${slider(80, 'Effects volume')}<div class="note">Effect sounds still need to be made.</div></div>
<div class="panel"><h2>Haptics</h2>${[['Battle hits', 1], ['End turn', 1], ['Turn digest', 0]].map(([n, on]) => `<div class="tr"><span class="grow">${n}</span>${tog(on)}</div>`).join('')}<div class="note">Only on devices whose browser supports vibration.</div></div>
<div class="panel"><div class="tr" style="border:0;padding:0"><span class="grow"><b>Reduced motion</b><small class="dim">Stops trails and pulses</small></span>${tog(0)}</div></div></div>`,
`.set{padding:8px;display:flex;flex-direction:column;gap:8px}.set .panel{padding:6px 10px}.set h2{margin-bottom:3px}
.wave{display:flex;align-items:center;gap:3px;height:30px}.wave i{flex:1;border-radius:2px;background:#8fc0ff44}.wave i.p{background:var(--head);box-shadow:0 0 8px var(--head)}
.tr{display:flex;align-items:center;gap:10px;padding:2px 0;border-top:1px solid #ffffff1c;min-height:48px}.tr small{display:block;font-size:12.5px}.tr.cur b{color:var(--head)}.tr>.btn:first-child{width:44px;padding:0;font-size:13px}.tg{min-width:88px}
.sl{display:grid;grid-template-columns:22px 1fr 44px;gap:8px;align-items:center}.slider{position:relative;height:44px;margin:0 6px}.slider:before{content:"";position:absolute;left:0;right:0;top:19px;height:6px;border-radius:3px;background:linear-gradient(90deg,var(--accent) var(--v),#000a var(--v))}.slider:after{content:"";position:absolute;left:calc(var(--v) - 14px);top:8px;width:28px;height:28px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff,#8fc0ff);box-shadow:0 0 12px var(--accent)}`);

// ---- 6. diplomacy with placeholder portrait ----
const bust = `<svg viewBox="0 0 400 470" width="100%" height="100%" preserveAspectRatio="xMidYMin slice" role="img" aria-label="Placeholder portrait"><defs>
<radialGradient id="bg" cx=".62" cy=".3" r=".8"><stop offset="0" stop-color="#c2452c"/><stop offset=".45" stop-color="#561418"/><stop offset="1" stop-color="#110406"/></radialGradient>
<linearGradient id="body" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a4a3a"/><stop offset=".35" stop-color="#3a1a1c"/><stop offset="1" stop-color="#0d0507"/></linearGradient>
<linearGradient id="rim" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#ffc48a"/><stop offset=".5" stop-color="#ffc48a" stop-opacity="0"/></linearGradient>
<pattern id="hz" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="10" stroke="#fff" stroke-width="1" opacity=".05"/></pattern></defs>
<rect width="400" height="470" fill="url(#bg)"/>${starfield(400, 200, 99)}
<g fill="none" stroke="#ffb27a" stroke-opacity=".22"><circle cx="200" cy="150" r="108"/><circle cx="200" cy="150" r="140" stroke-dasharray="3 8"/></g>
<g transform="translate(50 10) scale(.75)"><g fill="url(#body)" stroke="url(#rim)" stroke-width="5"><path d="M38 800V470C44 362 92 318 160 300L162 262C136 240 124 206 124 162C124 100 154 62 200 62s76 38 76 100c0 44-12 78-38 100l2 38c68 18 116 62 122 170V800z"/></g>
<image href="${insSrc('kli')}" x="150" y="330" width="100" height="100"/></g>
<rect width="400" height="470" fill="url(#hz)"/></svg>`;
const rivals = [['kli','Neutral',420,1],['rom','War',140],['car','No contact','?'],['fer','Friendship',610],['baj','Friendship',760],['vul','Neutral',505]];
// the manual's nine sympathy words over the 0-1000 scale
const word = v => ['Enraged','Hostile','Icy','Uncooperative','Neutral','Receptive','Cordial','Enthusiastic','Worshipful'][Math.min(8, Math.floor(v / 111.2))];
out('diplomacy-ipad', 'fed', 'Diplomacy (iPad)', `<div class="top"><span class="btn" aria-label="Back">&#8249;</span><h1>Diplomacy</h1><span class="grow"></span><span class="chip">Turn 62</span></div>
<div class="dm"><div class="col list">${rivals.map(([k, st, v, sel]) => `<div class="rv ${sel ? 'sel' : ''}" style="--e:${E[k].c}">${ins(k, 36)}<span class="grow"><b>${sel ? '&#9656; ' : ''}${E[k].s}</b><small>${st === 'War' ? '&#9876; ' : ''}${st}${v === '?' ? '' : ' &middot; ' + word(v)}</small></span><b>${v}</b></div>`).join('')}</div>
<div class="portrait">${bust}<span class="ph">&#9888; Placeholder portrait: new art to be made</span><div class="say"><h3>Klingon Empire</h3><p>&ldquo;Keep your ships out of our space, and we may talk of peace.&rdquo;</p><span class="chip">&#9679; Offers Non-aggression, 25 turns</span><div class="two"><span class="btn pri">&#10003; Accept</span><span class="btn">&#10005; Decline</span></div></div></div>
<div class="col det"><div class="panel"><h2>Sympathy <em>Trust 380</em></h2><div class="big"><b>${word(420)}</b><span class="dim" style="display:block">420 / 1000</span></div><div class="track"><em style="left:42%"></em></div><div class="lb"><span>&#9876; Enraged</span><span>Neutral</span><span>Worshipful &#9733;</span></div></div>
<div class="tabs4">${['Active','Propose','Event','Race Info'].map((t, i) => `<span class="btn ${i === 1 ? 'pri' : ''}">${t}</span>`).join('')}</div>
<div class="panel"><h2>Treaty</h2><div class="pg">${['Non-aggression','Friendship','Affiliation','Alliance','War Pact','Request','Gift'].map((p, i) => `<span class="btn ${i === 3 || i === 4 ? 'off' : ''}">${i === 3 || i === 4 ? '&#8856; ' : ''}${p}</span>`).join('')}<span class="btn war">&#9876; Declare War</span></div><div class="note" style="margin:6px 0">Alliance needs Enthusiastic, War Pact needs Cordial.</div><div class="pg3"><span class="btn pri">Send</span><span class="btn">Change Tone</span><span class="btn">Cancel</span></div></div>
<div class="panel"><h2>Event</h2>${[['+30','Accepted talks','t41','ok'],['&minus;10','Task force in their space','t52','bad'],['&minus;10','Caught spying','t57','bad']].map(([v, t, n, c]) => `<div class="why"><b class="${c}">${v}</b><span class="grow">${t}</span><span class="dim">${n}</span></div>`).join('')}</div></div></div>`,
`.dm{flex:1;min-height:0;display:flex;gap:12px;padding:12px}.list{width:236px;gap:8px}.rv{display:flex;align-items:center;gap:10px;min-height:66px;padding:6px 12px;border-radius:30px 12px 12px 30px;background:linear-gradient(90deg,color-mix(in srgb,var(--e) 22%,#0c1836),#0c1836);border:1px solid #ffffff22}.rv small{display:block;font-size:12.5px;color:var(--dim)}.rv.sel{border:2px solid #fff;box-shadow:0 0 22px color-mix(in srgb,var(--e) 60%,transparent)}
.portrait{position:relative;flex:1;border-radius:22px;overflow:hidden;border:1px solid #ff9a7066;box-shadow:0 20px 40px #000a}.portrait>svg{position:absolute;inset:0}.ph{position:absolute;left:12px;top:12px;font-size:12.5px;padding:4px 10px;border-radius:12px;border:1px dashed #fff9;background:#000b}
.say{position:absolute;left:10px;right:10px;bottom:10px;padding:12px 16px;border-radius:18px;background:#0a0306e0;border:1px solid #ff9a7055;display:flex;flex-direction:column;gap:8px;align-items:flex-start}.say p{font-size:17px;line-height:1.35}.two{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-self:stretch}
.det{width:336px;gap:10px}.det .panel{padding:8px 12px}.big b{font-size:34px}.track{position:relative;height:14px;border-radius:7px;margin-top:6px;background:linear-gradient(90deg,#b8343c,#6d5a78 45%,#2f9a74)}.track em{position:absolute;top:-4px;width:8px;height:22px;margin-left:-4px;border-radius:4px;background:#fff;box-shadow:0 0 12px #fff}.lb{display:flex;justify-content:space-between;font-size:12px;color:var(--dim);margin-top:6px}
.why{display:flex;gap:10px;border-top:1px solid #ffffff1c;padding:6px 0;font-size:13.5px}.why b{width:32px}.pg3{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}.tabs4{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.tabs4 .btn{padding:2px;font-size:13px}.pg3 .btn{padding:2px;font-size:13px}.pg{display:grid;grid-template-columns:1fr 1fr;gap:6px}.pg .btn{padding:4px 6px;font-size:14px}.war{display:flex;border-color:#ff9d94;color:#ff9d94;background:#3a0d12}`);

// ---- 7. research ----
const fields = [ // icon, name, color, level, progress, alloc, next, unlocks, turns, render
  ['&#10047;','BioTech','#6fe39a',3,45,15,'Bionics','Hydroponic farm III, Medical ship II',9,'fed_medical_ship_i'],
  ['&#9889;','Energy','#ffd45e',2,80,15,'Matter Conversion','Fusion plant II',3,'fed_starbase'],
  ['&#9000;&#xFE0E;','Computers','#b99cff',2,30,10,'Quantum Computing','Research lab II, Scout II',11,'fed_scout_ii'],
  ['&#10148;','Propulsion','#6fc3ff',3,12,20,'Plasma Injection','Supply range 4, faster scouts',14,'fed_destroyer_i'],
  ['&#9874;','Construction','#ff9a5a',2,55,15,'Epitaxy','Shipyard II, Cruiser II hull',6,'fed_cruiser_ii'],
  ['&#10022;','Weapons','#ff7b86',2,64,25,'Phase Convergence','Constellation II, orbital battery II',4,'fed_destroyer_ii']];
let acc = 0;
const donut = `<svg viewBox="0 0 300 300" width="340" height="340" font-family="Inter,system-ui,sans-serif">${fields.map(([, n, c, , , a]) => {
  const R0 = 112, C0 = 2 * Math.PI * R0, len = C0 * a / 100;
  const seg = `<circle cx="150" cy="150" r="${R0}" fill="none" stroke="${c}" stroke-width="30" stroke-dasharray="${len - 3} ${C0 - len + 3}" stroke-dashoffset="${-C0 * acc / 100}" transform="rotate(-90 150 150)"/>`;
  const m = (acc + a / 2) / 100 * 2 * Math.PI - Math.PI / 2; acc += a;
  return seg + `<text x="${150 + R0 * Math.cos(m)}" y="${150 + R0 * Math.sin(m) + 5}" font-size="13" font-weight="800" fill="#07101c" text-anchor="middle">${a}%</text>`;
}).join('')}<circle cx="150" cy="150" r="90" fill="#050b1c" stroke="#ffffff22"/><text x="150" y="148" font-size="52" font-weight="800" fill="#fff" text-anchor="middle">412</text><text x="150" y="176" font-size="14" fill="#b3c6ea" text-anchor="middle">points per turn</text></svg>`;
const lvl = (l, p, c) => `<div class="lv" aria-label="Level ${l} of 12">${Array.from({ length: 12 }, (_, i) => `<i style="${i < l ? `background:${c};border-color:${c}` : i === l ? `background:linear-gradient(90deg,${c} ${p}%,transparent ${p}%);border-color:${c}` : ''}"></i>`).join('')}</div>`;
const pic = f => f === 'fed_starbase' ? `<img src="${A}stations/fed_starbase_i.webp" alt="" class="pic">` : `<img src="${A}ships/${f}.webp" alt="" class="pic">`;
out('research-desktop', 'fed', 'Research (computer)', `<div class="top"><span class="btn" aria-label="Back">&#8249;</span>${ins('fed', 40)}<h1>Research</h1><span class="grow"></span>${stat('Turn', '62')}${stat('Allocated', '100%')}</div>
<div class="rs"><div class="col hub"><div class="panel ring"><h2>Allocation</h2>${donut}<div class="key">${fields.map(([i, n, c]) => `<span><i style="background:${c}"></i>${i} ${n}</span>`).join('')}</div><div class="two"><span class="btn">Split evenly</span><span class="btn">Focus one field</span></div></div>
<div class="panel next"><h2>Next breakthrough</h2><div class="row"><div class="grow"><h3>Matter Conversion</h3><div class="small dim">Energy level 3 &middot; unlocks Fusion plant II</div></div><div class="eta"><b>3</b>turns</div></div><div class="bar gold"><i style="width:80%"></i></div></div></div>
<div class="fields">${fields.map(([i, n, c, l, p, a, next, un, t, f], x) => `<div class="panel f" style="--f:${c}"><div class="row between"><h3><span style="color:${c}">${i}</span> ${n}</h3><span class="chip">Level ${l} of 12</span></div>
<div class="art">${pic(f)}<span class="eta"><b>${t}</b>turns</span></div>${lvl(l, p, c)}<div><div class="nx">${next} <span class="dim">${p}%</span></div><div class="small dim">Unlocks ${un}</div></div>
<div class="row al"><span class="btn" aria-label="Less ${n}">&minus;</span><div class="am grow"><i style="width:${a}%"></i><b>${a}%</b></div><span class="btn" aria-label="More ${n}">+</span></div></div>`).join('')}</div></div>
<div class="keys">Sliders always total 100%. Points carry over within a field. &nbsp; <kbd>1</kbd>&ndash;<kbd>6</kbd> field &nbsp; <kbd>&larr;</kbd> <kbd>&rarr;</kbd> adjust 5% &nbsp; <kbd>E</kbd> split &nbsp; <kbd>Esc</kbd> map</div>`,
`.rs{flex:1;min-height:0;display:flex;gap:16px;padding:16px}.hub{width:400px;gap:14px}.ring{flex:1;display:flex;flex-direction:column;align-items:center;gap:12px}.ring h2,.next h2{align-self:stretch;margin:0}.key{display:grid;grid-template-columns:repeat(3,auto);gap:6px 14px;font-size:13px}.key i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}.two{display:flex;gap:10px;margin-top:auto}
.eta{display:flex;flex-direction:column;align-items:center;font-size:12px;line-height:1.1;color:var(--dim)}.eta b{font-size:30px;color:var(--text)}
.fields{flex:1;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:1fr 1fr;gap:16px;min-height:0}.f{display:flex;flex-direction:column;gap:8px;border-color:var(--f)!important;overflow:hidden}.f:before{display:none}
.art{position:relative;flex:1;min-height:0;border-radius:14px;background:radial-gradient(70% 100% at 40% 60%,color-mix(in srgb,var(--f) 38%,transparent),transparent 75%),#04091a;overflow:hidden}.pic{position:absolute;left:10px;top:6px;width:calc(100% - 90px);height:calc(100% - 12px);object-fit:contain}.art .eta{position:absolute;right:14px;top:50%;transform:translateY(-50%)}
.lv{display:flex;gap:3px}.lv i{flex:1;height:10px;border-radius:2px;border:1px solid #ffffff33}.nx{font-size:17px;font-weight:700}
.am{position:relative;height:44px;border-radius:12px;background:#0008;border:1px solid #ffffff22;overflow:hidden}.am i{position:absolute;left:0;top:0;bottom:0;background:color-mix(in srgb,var(--f) 40%,transparent);border-right:3px solid var(--f)}.am b{position:absolute;inset:0;text-align:center;line-height:42px;font-size:18px}
.keys{padding:8px 16px;border-top:1px solid var(--line);font-size:13px;color:var(--dim)}kbd{font:600 12px ui-monospace,monospace;border:1px solid var(--line);border-radius:4px;padding:0 5px;color:var(--text)}`);

// ---- pairs ----
const pairs = [
  ['Five empire skins', 'One layout and one set of components, with a distinct frame shape, color, type and texture for each empire.', null, 'skins', 'Computer'],
  ['Galaxy map, Klingon skin', 'The same map and controls recast for a Klingon player, with chamfered bronze frames, blood red actions and heavy type.', 'map-iphone', 'map-klingon', 'iPhone'],
  ['Living galaxy map', 'A tilted grid over a layered starfield, glowing borders, trade routes, fleet trails and a replay of what changed this turn.', 'map-iphone', 'map-iphone', 'iPhone'],
  ['Living galaxy map', 'Depth, glow and motion cues on the map, with the replay strip docked under it and the system and fleets at the side.', 'map-ipad', 'map-ipad', 'iPad'],
  ['Living galaxy map', 'The turn report list gives way to a larger tilted map with numbered change markers that replay in order.', 'map-desktop', 'map-desktop', 'Computer'],
  ['System view', 'Planets are lit spheres with atmosphere and moons on orbit lines around the star, above larger vital figures and worker pips.', 'system-iphone', 'system-iphone', 'iPhone'],
  ['System view', 'A full-height orbital view replaces the map slice, so the system reads as a place with its controls beside it.', 'system-ipad', 'system-ipad', 'iPad'],
  ['Turn digest', 'The end of a turn is told as a short stack of illustrated stories, each with a Show on map action.', null, 'digest-iphone', 'iPhone'],
  ['Turn digest', 'Three large story cards sit over the dimmed map, followed by the decisions still waiting.', null, 'digest-desktop', 'Computer'],
  ['Sound and haptics', 'A dedicated screen offers the three Kenneth Welch tracks, effects volume, haptics toggles and reduced motion.', 'saves-iphone', 'settings-iphone', 'iPhone'],
  ['Diplomacy', 'The rival now faces you through a lit portrait stage (a clearly marked placeholder until new portraits are made) with their offer up front.', 'diplomacy-ipad', 'diplomacy-ipad', 'iPad'],
  ['Research', 'An allocation ring and next-breakthrough card lead the screen, and each field shows its unlock art and twelve level steps.', 'research-desktop', 'research-desktop', 'Computer'],
].map(([title, caption, b, a, device]) => ({ title, caption, before: b ? `png/${b}.png` : null, after: `modern/png/${a}.png`, device }));
fs.writeFileSync(path.join(__dirname, 'pairs.json'), JSON.stringify(pairs, null, 2) + '\n');
