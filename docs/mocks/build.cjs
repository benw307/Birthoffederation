// Generates the static mock pages. Run: node docs/mocks/build.cjs
// Names come from the setting. Insignias and ship renders come from BotF2 (CC BY-SA 2.0, see assets/botf2/README.md).
const fs = require('fs'), path = require('path');
const out = (n, title, body, extra = '') => fs.writeFileSync(path.join(__dirname, n + '.html'),
`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><link rel="stylesheet" href="mock.css"><style>${extra}</style></head>
<body>
<script>if(location.hash==='#korvath')document.body.classList.add('theme-korvath');
if(location.hash==='#sereni')document.body.classList.add('sereni');
if(location.hash==='#more')addEventListener('load',()=>{const e=document.querySelector('.scroller');if(e){e.scrollTop=e.scrollHeight;document.body.classList.add('more-on')}})</script>
<div class="app">
${body}
</div></body></html>
`);
const A = '../../assets/botf2/';
const planet = (t, s = 44) => `<span class="planet" style="width:${s}px;height:${s}px;background-image:url(${A}planets/${t}01.webp)"></span>`;

// ---- original emblems ----
const E = {
  accord:   { n: 'United Federation of Planets', s: 'Federation',  c: '#5aa2ff', d: `<image href="${A}insignias/federation.webp" width="24" height="24"/>` },
  korvath:  { n: 'Klingon Empire',      s: 'Klingons',    c: '#ff6b57', d: `<image href="${A}insignias/klingons.webp" width="24" height="24"/>` },
  veyl:     { n: 'Romulan Star Empire', s: 'Romulans',    c: '#54d39a', d: `<image href="${A}insignias/romulans.webp" width="24" height="24"/>` },
  ossarin:  { n: 'Cardassian Union',    s: 'Cardassians', c: '#e0a84a', d: `<image href="${A}insignias/cardassians.webp" width="24" height="24"/>` },
  tallis:   { n: 'Ferengi Alliance',    s: 'Ferengi',     c: '#ff9a3c', d: `<image href="${A}insignias/ferengi.webp" width="24" height="24"/>` },
  sereni:   { n: 'Bajorans',            s: 'Bajorans',    c: '#cfd8ea', d: `<image href="${A}insignias/bajorans.webp" width="24" height="24"/>` },
  moru:     { n: 'Vulcans',             s: 'Vulcans',     c: '#cfd8ea', d: `<image href="${A}insignias/vulcans.webp" width="24" height="24"/>` },
};
const ins = (k, s = 28, extra = '') => `<svg class="ins" style="width:${s}px;height:${s}px" viewBox="0 0 24 24" fill="${E[k].c}" stroke="${E[k].c}" stroke-linejoin="round" role="img" aria-label="${E[k].s}" ${extra}>${E[k].d}</svg>`;

// ---- original ship silhouettes (nose up), one per role and side ----
const SH = {
  accord: {
    command: 'M32 2l8 14v14l18 12v10l-16-4-4 12h-12l-4-12-16 4V42l18-12V16z',
    cruiser: 'M32 6l6 12v12l14 14v8l-14-5-2 9h-8l-2-9-14 5v-8l14-14V18z',
    fast:    'M32 8l5 24 18 18-20-7-3 11-3-11-20 7 18-18z',
    scout:   'M32 10a9 9 0 019 9l-5 10v17l-4 8-4-8V29l-5-10a9 9 0 019-9z',
    support: 'M24 8h16l4 8v34l-6 6H26l-6-6V16z M8 26h10v18H8z M46 26h10v18H46z',
  },
  korvath: {
    command: 'M32 4l6 20 22-8-6 20 6 18-20-8-8 14-8-14-20 8 6-18-6-20 22 8z',
    cruiser: 'M32 8l5 18 21 22-18-6-8 14-8-14-18 6 21-22z',
  },
};
const SHF = { accord: { command: 'fed_command_ship_i', cruiser: 'fed_cruiser_ii', fast: 'fed_destroyer_i', scout: 'fed_scout_i', support: 'fed_medical_ship_i' },
  korvath: { command: 'kling_command_ship_i', cruiser: 'kling_cruiser_ii', fast: 'kling_destroyer_i', scout: 'kling_scout_i', support: 'kling_transport_i' } };
const shipSrc = (kind, side) => `${A}ships/${(SHF[side] || SHF.accord)[kind] || SHF.accord.cruiser}.webp`;
const ship = (kind, side = 'accord', size = 40, flip = false) => `<img class="ship" src="${shipSrc(kind, side)}" alt="" width="${size}" height="${size}" style="object-fit:contain${flip ? ';transform:scaleX(-1)' : ''}">`;

// ---- galaxy map ----
const C = 60, W = 15, H = 13, ctr = (c, r) => [c * C + 30, r * C + 30];
const own = {
  accord:  ['1,5','2,5','3,5','1,6','2,6','3,6','4,6','1,7','2,7','3,7','4,7','5,7','2,8','3,8','4,4','4,5','3,4','5,6','5,5'],
  korvath: ['7,3','8,3','9,3','7,4','8,4','9,4','10,2','9,2','10,3','8,2','8,5','8,6','9,5','9,6'],
  veyl:    ['10,8','11,8','12,8','11,9','12,9','11,7','12,7'],
};
const stars = [ // c,r,name,sprite,tint,owner,unexplored
  [3,6,'Sol','star4',0,'accord'],[4,4,'Vega','star2',0,'accord'],[2,8,'Altair','star1',0,'accord'],[5,7,'Procyon','star3',0,'accord'],
  [5,3,'Deneb','star5',0,'sereni'],[2,3,'Capella','star3',0,'moru'],[7,4,'Antares','star1',0,'korvath'],[9,2,'Qo\'noS','star4',0,'korvath'],[8,6,'Mirzam','star2',0,'korvath'],
  [11,8,'Rigel','star5',0,'veyl'],[1,10,'Achernar','star2'],[6,9,'Castor','star3'],[6,1,'Spica','star1'],[10,5,'Hadar','star4'],
  [13,3,'','star5'],[12,11,'','star1'],
];
const unexplored = (c, r) => (c - 3.5) ** 2 / 64 + (r - 5.8) ** 2 / 36 > 1 && !(c >= 10 && c <= 12 && r >= 7 && r <= 9);
function map(viewBox, opt = {}) {
  let s = `<svg class="map ${opt.cls || ''}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid slice" font-family="system-ui,sans-serif"><defs>
<pattern id="p-accord" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="${E.accord.c}" stroke-width="2" opacity=".5"/></pattern>
<pattern id="p-korvath" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 0L10 10M10 0L0 10" stroke="${E.korvath.c}" stroke-width="1.3" opacity=".5"/></pattern>
<pattern id="p-veyl" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.8" fill="${E.veyl.c}" opacity=".7"/></pattern></defs>
<rect x="-200" y="-200" width="1300" height="1200" fill="#060b18"/>`;
  for (let c = -2; c < W + 2; c++) for (let r = -2; r < H + 2; r++) if (unexplored(c, r)) s += `<rect x="${c*C}" y="${r*C}" width="${C}" height="${C}" fill="#000" opacity=".72"/>`;
  for (const [k, cells] of Object.entries(own)) for (const key of cells) {
    const [c, r] = key.split(',').map(Number), x = c * C, y = r * C;
    s += `<rect x="${x}" y="${y}" width="${C}" height="${C}" fill="${E[k].c}" opacity=".13"/><rect x="${x}" y="${y}" width="${C}" height="${C}" fill="url(#p-${k})"/>`;
    const dash = k === 'korvath' ? '9 4' : k === 'veyl' ? '2 4' : '';
    for (const [dc, dr, x1, y1, x2, y2] of [[-1,0,0,0,0,1],[1,0,1,0,1,1],[0,-1,0,0,1,0],[0,1,0,1,1,1]])
      if (!cells.includes(`${c+dc},${r+dr}`)) s += `<line x1="${x+x1*C}" y1="${y+y1*C}" x2="${x+x2*C}" y2="${y+y2*C}" stroke="${E[k].c}" stroke-width="3" stroke-dasharray="${dash}"/>`;
  }
  for (let i = -3; i <= 20; i++) s += `<path d="M${i*C} -200V1000M-200 ${i*C}H1100" stroke="#9fc4ff" opacity=".13" fill="none"/>`;
  if (opt.supply) s += `<path d="M60 240H180V180H360V240H420V540H300V600H60z" fill="#7fe0a8" fill-opacity=".07" stroke="#7fe0a8" stroke-width="3" stroke-dasharray="3 6"/><text x="68" y="588" fill="#7fe0a8" font-size="13">Supply range</text>`;
  if (opt.path) s += `<path d="M${ctr(4,4)} L${ctr(5,4)} L${ctr(6,3)} L${ctr(6,1)}" fill="none" stroke="#f2c66d" stroke-width="4" stroke-dasharray="10 7"/>`
    + [[5,4,'1'],[6,2,'2'],[6,1,'3']].map(([c,r,t]) => { const [x,y] = ctr(c,r); return `<circle cx="${x}" cy="${y}" r="10" fill="#f2c66d"/><text x="${x}" y="${y+4}" font-size="13" font-weight="700" text-anchor="middle" fill="#111">${t}</text>`; }).join('')
    + `<text x="398" y="72" fill="#f2c66d" font-size="14" font-weight="700">arrives in 3 turns</text>`;
  for (const [c, r, n, sp,, o] of stars) {
    const [x, y] = ctr(c, r);
    s += `<image href="${A}stars/${sp}.webp" x="${x-17}" y="${y-21}" width="34" height="34" opacity="${unexplored(c,r) ? .5 : 1}"/>`;
    s += `<text x="${x}" y="${y+24}" font-size="13" text-anchor="middle" fill="#eaf1ff" stroke="#04070f" stroke-width="3" paint-order="stroke">${n || '?'}</text>`;
    if (o) s += `<g transform="translate(${x-29} ${y-28})"><rect x="-1" y="-1" width="18" height="18" rx="4" fill="#04070f"/><svg width="16" height="16" viewBox="0 0 24 24" fill="${E[o].c}" stroke="${E[o].c}">${E[o].d}</svg></g>`;
  }
  if (opt.selected !== false) { const [x, y] = ctr(...(opt.selected || [3,6])); s += `<rect x="${x-29}" y="${y-29}" width="58" height="58" rx="10" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="14 8"/>`; }
  const fleet = (c, r, k, n) => { const [x, y] = ctr(c, r); return `<g transform="translate(${x+4} ${y-29})"><rect width="34" height="19" rx="9" fill="#04070f" stroke="${E[k].c}" stroke-width="2"/><svg x="3" y="2" width="15" height="15" viewBox="0 0 24 24" fill="${E[k].c}" stroke="${E[k].c}">${E[k].d}</svg><text x="26" y="14" font-size="13" font-weight="700" fill="#fff" text-anchor="middle">${n}</text></g>`; };
  s += fleet(4,4,'accord',7) + fleet(3,6,'accord',3) + fleet(2,8,'accord',1) + fleet(7,4,'korvath',6) + fleet(8,6,'korvath',2) + fleet(11,8,'veyl',4);
  return s + '</svg>';
}

const stat = (l, v) => `<div class="stat">${l}<b>${v}</b></div>`;
const gameTop = (title = 'Birth of the Federation') => `<div class="top">${ins('accord',30)}<h1 class="wide">${title}</h1>${stat('Turn','62')}${stat('Credits','4,820 <span class="ok small">+340</span>')}${stat('Research','412<span class="small">/turn</span>')}<span class="grow narrow"></span>
<span class="btn narrow" aria-label="Menu">&#9776;</span><span class="row wide">${['Map','Systems','Technology','Task forces','Diplomacy','Intel'].map((t,i)=>`<span class="btn ${i?'':'on'}">${t}</span>`).join('')}<span class="btn" aria-label="Menu">&#9776;</span></span></div>`;

// ---- 1 new game ----
const empCards = [['accord','Diplomacy: credits go further, minor races like you more. Strong shields and hulls.'],['korvath','Warriors: strong ground troops, armed transports, cloaked Birds of Prey.'],['veyl','Secrecy: cloaking ships, strong intelligence, plasma torpedoes.'],['ossarin','Subjugation: more from subjugated races. Intelligence, beams, hulls.'],['tallis','Money: trade without treaties, strong shields and torpedoes.']];
const seg = (list, on) => `<div class="row seg">${list.map((t,i)=>`<span class="btn grow ${i===on?'on':''}">${i===on?'&#10003; ':''}${t}</span>`).join('')}</div>`;
const pick = (list, on, off = -1) => `<div class="pk pk${list.length}">${list.map((t,i)=>`<span class="btn ${i===on?'on':''} ${i===off?'off':''}">${i===on?'&#10003; ':''}${t}</span>`).join('')}</div>`;
out('setup', 'New game', `<div class="top"><h1>New game</h1><span class="btn">Load Game</span></div>
<div class="main setup scroller">
 <div class="col emp">
  <h2>Empire Selection</h2>
  ${empCards.map(([k,t],i)=>`<div class="panel card ${i?'':'sel'}">${ins(k,44)}<div><h3>${E[k].n}${i?'':' <span class="chip gold">&#10003; Chosen</span>'}</h3><div class="small dim">${t}</div></div></div>`).join('')}
 </div>
 <div class="col opts">
  <div class="panel"><h2>Civilization Level <span>Federation &middot; tech 2</span></h2>${pick(['Beginning','Early','Developed','Expanded','Advanced'],1)}<div class="allrow"><span class="btn">Federation only &#9662;</span><span class="btn">Set all empires</span></div></div>
  <div class="panel"><h2>Galaxy Size</h2>${pick(['Small','Medium','Large'],1)}</div>
  <div class="panel"><h2>Galaxy Shape</h2>${pick(['Irregular','Elliptical','Ring','Spiral'],0)}</div>
  <div class="panel"><h2>Minor Races <span>up to 30</span></h2>${pick(['None','Few','Some','Many'],3)}</div>
  <div class="panel"><h2>Difficulty</h2>${pick(['Simple','Easy','Normal','Hard','Impossible'],2)}<div class="small note"><b class="ok">&#9432; Normal: AI gets no bonuses.</b></div></div>
  <div class="panel"><h2>Victory Conditions</h2>${pick(['Domination','Vendetta','Team Play'],0,2)}<div class="small dim note">Team Play needs multiplayer.</div>${seg(['No turn limit','Limit 400'],0)}</div>
  <div class="panel"><h2>Random Events</h2>${seg(['On','Off'],0)}<h2 class="h2b">Tactical Combat</h2>${seg(['Manual','Automatic'],0)}</div>
  <span class="btn primary big wide">Start as the ${E.accord.n}</span>
 </div>
</div>
<div class="foot narrow"><div class="small" style="text-align:center;margin-bottom:4px"><b class="ok">&#9432; Normal: AI gets no bonuses.</b> <span class="dim">&#9662; More settings</span></div><span class="btn primary big">Start as the Federation</span></div>`,
`.setup{justify-content:center;padding:14px;gap:16px}.emp{width:500px}.opts{width:820px;display:grid;grid-template-columns:1fr 1fr;gap:10px;align-content:start}.opts .wide.btn{grid-column:1/-1;display:inline-flex!important}.card{display:flex;gap:14px;align-items:center;min-height:104px}.card.sel{border:2px solid var(--gold);background:var(--panel2)}.pk{display:grid;gap:6px}.pk .btn{padding:2px 6px}.pk3{grid-template-columns:repeat(3,1fr)}.pk4{grid-template-columns:1fr 1fr}.pk5{grid-template-columns:repeat(3,1fr)}.allrow{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}.seg{margin-top:6px}.note{margin-top:4px}.h2b{margin-top:8px}
@media(max-width:1200px){.emp{width:420px}.opts{width:700px}}
@media(max-width:500px){.setup{display:block;overflow:auto;scrollbar-width:none;padding:8px}.emp,.opts{width:auto;margin-bottom:8px;gap:6px}.opts{display:flex;flex-direction:column}.opts .wide.btn{display:none!important}.emp h2{margin:0}.card{min-height:0;gap:10px;padding-top:7px;padding-bottom:7px}.card h3{font-size:16px}.card .ins{width:30px!important;height:30px!important}.card .small{font-size:12.5px;line-height:1.25}.card h3 .chip{display:none}.opts .panel{padding-top:4px;padding-bottom:6px}.opts h2{margin-bottom:2px}.emp{gap:4px;margin-bottom:5px}.setup .card{padding-top:3px;padding-bottom:3px}.foot{display:grid;padding:8px 12px;border-top:1px solid var(--line);background:var(--panel)}}`);

// ---- 2 map ----
const sysSummary = `<div class="panel"><h2>Selected system</h2><div class="row">${planet('terran',56)}<div><h3>Sol</h3><div class="small dim">Capital &middot; yellow star &middot; 6 planets</div></div></div>
<div class="line row between"><span>Population</span><b>84 / 120 <span class="ok small">+3</span></b></div><div class="line row between"><span>Morale</span><b>&#9650; Pleased</b></div><div class="line row between"><span>Food surplus</span><b class="ok">+14</b></div>
<div class="line"><div class="row between"><span>Building: Orbital shipyard II</span><b>3 turns</b></div><div class="bar gold"><i style="width:62%"></i></div></div><div class="grid2"><span class="btn primary">Open system</span><span class="btn">Task force (3)</span></div></div>`;
const fleetsPanel = `<div class="panel"><h2>Task forces <span>2 idle</span></h2><div class="line row between"><span>${ship('cruiser','accord',26)}</span><span class="grow">1st Task Force &middot; Vega</span><span class="chip warn">&#9679; Idle</span></div><div class="line row between"><span>${ship('support','accord',26)}</span><span class="grow">Survey &middot; Altair</span><span class="chip">Survey 4t</span></div><div class="line row between"><span>${ship('scout','accord',26)}</span><span class="grow">Home guard</span><span class="chip warn">&#9679; Idle</span></div></div>`;
const report = [['Battles','&#9876;',[['Battle at Vega: you won','Lost 1 Miranda. The Klingons lost 3 ships.']]],['Colonies','&#9873;',[['Procyon II colonized','Population 6 of 70.'],['Altair finished Automated Farm II','Food +15 per worker.']]],['Research','&#9883;',[['Propulsion reached level 3','Unlocked: Plasma Injection scout.'],['Weapons 64% to level 3','About 4 turns.']]],['Diplomacy','&#9993;',[['The Klingons propose Non-aggression','Expires in 3 turns.'],['Bajorans grow Cordial','Your gift arrived.']]]];
const reportHtml = () => report.map(([g,i,l])=>`<div class="panel"><h2>${i} ${g} <span>${l.length}</span></h2>${l.map(([a,b])=>`<div class="line row between"><div><b>${a}</b><div class="small dim">${b}</div></div><span class="btn" aria-label="Show">&#8250;</span></div>`).join('')}</div>`).join('');
out('map', 'Galaxy map', `${gameTop()}
<div class="main mapmain">
 <div class="grow frame">${map('90 90 410 600',{cls:'narrow'})}${map('0 0 840 750',{cls:'wide mid'})}${map('0 0 900 780',{cls:'desk big'})}
   <div class="zoom"><span class="btn" aria-label="Zoom in">+</span><span class="btn" aria-label="Zoom out">&minus;</span></div></div>
 <div class="col side wide">${sysSummary}${fleetsPanel}<span class="btn primary big">End turn &middot; 5 to decide</span></div>
 <div class="col rep desk"><h2>Last turn report <span>turn 61</span></h2>${reportHtml()}</div>
</div>
<div class="sheet narrow"><div class="grab"></div><div class="row between" style="min-height:44px"><div><b>Sol</b> <span class="small dim">&middot; pop 84/120 &middot; &#9650; Pleased</span></div><span class="btn" aria-label="Expand">&#9650;</span></div><div style="display:grid"><span class="btn primary big">End turn &middot; 5 to decide</span></div></div>
<div class="hints desk"><span><kbd>Enter</kbd> end turn</span><span><kbd>N</kbd> next idle fleet</span><span><kbd>S</kbd> system</span><span><kbd>R</kbd> research</span><span><kbd>D</kbd> diplomacy</span><span><kbd>Arrows</kbd> pan</span><span><kbd>+</kbd> <kbd>&minus;</kbd> zoom</span><span><kbd>Esc</kbd> close</span></div>`,
`.frame{position:relative;border:1px solid var(--line);border-radius:4px 18px;overflow:hidden}.frame>svg{position:absolute;inset:0}.side{width:320px}.rep{width:320px;overflow:hidden}.rep .panel .btn{display:none}.rep h2{margin:0}.zoom{position:absolute;right:8px;top:8px;display:flex;flex-direction:column;gap:6px}
@media(max-width:500px){.mapmain{padding:0}.frame{border:0;border-radius:0}}
@media(min-width:1201px){.mid{display:none}}`);

// ---- 3 system ----
const planets = [['volcanic','I','Small volcanic','Hostile'],['terran','III','Large terran','Ideal'],['barren','IV','Medium barren','Marginal'],['gasgiant','VI','Gas giant','Uninhabitable']];
const workers = [['&#10047;','Food',3,8,'90 food'],['&#9874;','Industry',2,6,'96 industry'],['&#9889;','Energy',1,4,'40 energy'],['&#9883;','Research',1,3,'52 research'],['&#9673;','Intelligence',1,2,'30 intel']];
const sysBody = `<div class="row between"><div class="row"><span class="star" style="background-image:url(${A}stars/star4.webp)"></span><div><h3>Sol</h3><div class="small dim">Capital &middot; yellow star</div></div></div><span class="btn" aria-label="Close">&#10005;</span></div>
<div class="grid4 planets">${planets.map(([t,n,d,e])=>`<div class="pl">${planet(t,40)}<b>${n}</b><span>${d}</span><span class="${e==='Ideal'?'ok':e==='Marginal'?'warn':'bad'}">${e}</span></div>`).join('')}</div>
<div class="panel"><div class="row between"><span>Population <b>84 / 120</b> <span class="ok">+3</span></span><span>Food <b class="ok">+14</b></span></div><div class="bar"><i style="width:70%"></i></div><div class="row between"><span>Morale <b>&#9650; Pleased</b> <span class="dim small">+5% output</span></span><span class="btn">Why?</span></div></div>
<div class="panel"><h2>Workers <span>8 assigned &middot; 0 idle</span></h2>${workers.map(([i,n,w,f,o])=>`<div class="wk"><span>${i} ${n}<small>${w} of ${f} staffed &middot; <b>${o}</b></small></span><span class="btn" aria-label="Remove worker from ${n}">&minus;</span><b class="n">${w}</b><span class="btn" aria-label="Add worker to ${n}">+</span></div>`).join('')}</div>
<div class="panel"><h2>Build queue <span>3 of 5</span></h2>${[['Orbital shipyard II',62,'3 turns'],['Ambassador class warship',0,'8 turns'],['Automated Farm II',0,'3 turns']].map(([n,p,t],i)=>`<div class="line"><div class="row between"><span>${i+1}. ${n}</span><b>${t}</b></div><div class="bar gold"><i style="width:${p}%"></i></div></div>`).join('')}<div class="grid2"><span class="btn primary">Buy &middot; 760 cr</span><span class="btn">+ Add item</span></div></div>
<div class="panel"><h2>Buildings <span>energy 40 of 40</span></h2>${[['Research institute',20,1],['Trade exchange',20,1],['Planetary shield',30,0]].map(([n,e,on])=>`<div class="line row between"><span>${n}<div class="small dim">${e} energy</div></span><span class="btn ${on?'on':'off'}">${on?'&#10003; On':'&#9675; Off'}</span></div>`).join('')}</div>
<div class="panel"><h2>Governor</h2><div class="grid3">${['Off','Industry','Research','Credits','Intel','Defense'].map((t,i)=>`<span class="btn ${i?'':'on'}">${i?'':'&#10003; '}${t}</span>`).join('')}</div></div>`;
out('system', 'System', `<div class="narrow" style="display:contents"></div>
<div class="behind narrow">${gameTop()}<div class="peek">${map('60 300 390 120')}</div></div>
<div class="main sysmain">
 <div class="col grow wide"><div class="grow frame">${map('0 0 700 720')}</div></div>
 <div class="side sheet"><div class="grab narrow"></div><div class="col scroller">${sysBody}</div><div class="more narrow">&#9662; Scroll for queue, buildings, governor</div></div>
</div>`,
`.star{width:40px;height:40px;background-size:cover}.planets .pl{display:flex;flex-direction:column;align-items:center;text-align:center;font-size:11px;line-height:1.2;gap:1px}.pl b{font-size:13px}
.wk{display:grid;grid-template-columns:1fr 44px 24px 44px;gap:6px;align-items:center;padding:2px 0;border-top:1px solid #ffffff1c}.wk small{display:block;color:var(--dim);font-size:12px}.wk .n{text-align:center}
.frame{position:relative;border:1px solid var(--line);border-radius:4px 18px;overflow:hidden}.frame>svg{position:absolute;inset:0}
.side{width:740px;border:1px solid var(--line);border-radius:4px 18px;overflow:hidden}.side .col{gap:8px}
@media(min-width:501px){.behind{display:none}.sysmain{flex-direction:row}.app{height:100%}.side .scroller{display:block;columns:2;column-gap:10px;column-fill:auto;height:100%}.side .scroller>*{break-inside:avoid;margin-bottom:8px}}
@media(max-width:500px){.behind{height:120px;overflow:hidden;opacity:.5}.behind .top{min-height:48px}.peek{height:72px}.sysmain{padding:0;display:block;min-height:0}.side{width:auto;height:100%;border-radius:20px 20px 0 0;border-width:2px 0 0;border-color:var(--accent);display:flex;flex-direction:column}.scroller{flex:1;overflow:auto;scrollbar-width:none}.scroller>*{flex:none}.more{text-align:center;font-size:12px;color:var(--gold);padding-top:4px}body.more-on .more{visibility:hidden}}`);

// ---- 4 research ----
const fields = [['&#10047;','BioTech',3,45,15,'Bionics','Hydroponic farm III, Medical ship II',9],['&#9889;','Energy',2,80,15,'Matter Conversion','Fusion plant II',3],['&#9000;','Computers',2,30,10,'Quantum Computing','Research lab II, Scout II',11],['&#10148;','Propulsion',3,12,20,'Plasma Injection','Medium supply range (4), faster scouts',14],['&#9874;','Construction',2,55,15,'Epitaxy','Shipyard II, Cruiser II hull',6],['&#10022;','Weapons',2,64,25,'Phase Convergence','Miranda II, orbital battery II',4]];
out('research', 'Research', `<div class="top"><span class="btn" aria-label="Back">&#8249;</span><h1>Research</h1>${stat('Points','412<span class="small">/turn</span>')}${stat('Allocated','100%')}</div>
<div class="main rs"><div class="fields">${fields.map(([i,n,l,p,a,next,un,t])=>`<div class="panel f"><div class="row between"><h3>${i} ${n}</h3><span class="chip">Level ${l} of 12</span></div>
<div class="bar"><i style="width:${p}%"></i></div><div class="small row between"><span>Next: <b class="gold">${next}</b></span><span class="dim">${p}% &middot; ${t} turns</span></div>
<div class="small dim un">Unlocks ${un}</div><div class="row"><span class="btn" aria-label="Less">&minus;</span><div class="slider grow" style="--v:${a*2}%"></div><span class="btn" aria-label="More">+</span><b class="pct">${a}%</b></div></div>`).join('')}</div></div>
<div class="foot"><span class="btn">Split evenly</span><span class="btn wide">Focus one field</span><span class="small dim">Sliders always total 100%. Points carry over within a field.</span></div>
<div class="hints desk"><span><kbd>1</kbd>&ndash;<kbd>6</kbd> pick field</span><span><kbd>&larr;</kbd> <kbd>&rarr;</kbd> adjust 5%</span><span><kbd>E</kbd> split evenly</span><span><kbd>Esc</kbd> back to map</span></div>`,
`.rs{padding:18px;overflow:hidden}.fields{flex:1;display:grid;grid-template-columns:repeat(3,1fr);gap:16px;align-content:start;max-width:1400px}.f{display:flex;flex-direction:column;gap:12px;padding-top:18px;padding-bottom:18px;padding-right:16px}.pct{width:42px;text-align:right}.foot{display:flex;gap:10px;align-items:center;padding:10px 14px}
@media(max-width:500px){.rs{padding:6px 8px}.fields{display:flex;flex-direction:column;gap:5px}.f{gap:1px;padding-top:4px;padding-bottom:2px}.un{display:none}.f h3{font-size:16px}.foot{padding:4px 10px}.foot .small{font-size:12px;line-height:1.2}.f .slider{min-width:0}}`);

// ---- 5 fleet ----
const orders = [['&#9876;','Attack System','Not at war here'],['&#8856;','Avoid'],['&#10010;','Build Outpost','No transport'],['&#9733;','Build Starbase','No outpost'],['&#9873;','Colonize','No colony ship'],['&#9670;','Engage'],['&#9678;','Enter Wormhole','No wormhole'],['&#8677;','Intercept'],['&#9986;','Raid'],['&#10006;','Scrap'],['&#9967;','Terraform','No colony ship'],['&#9650;','Train Crew','Not in your system'],['&#9682;','Cloak','Cannot cloak'],['&#8644;','Redeploy']];
out('fleet', 'Task force orders', `${gameTop()}
<div class="main" style="padding:0"><div class="grow frame">${map('150 40 390 300',{supply:1,path:1,selected:[4,4]})}</div></div>
<div class="sheet"><div class="grab"></div><div class="row between"><div><h3>1st Task Force &middot; 8 ships</h3><div class="small dim">At Vega &middot; speed 3 &middot; tap a sector to move</div></div><span class="btn" aria-label="Close">&#10005;</span></div>
${[['command','Galaxy (Command)',1,100,92],['cruiser','Ambassador (Warship)',4,100,78],['fast','Miranda (Raider)',3,64,40]].map(([k,n,c,h,s])=>`<div class="line row srow">${ship(k,'accord',38)}<div class="grow"><b>${n}</b> &times;${c}<div class="row small"><span class="lb">Hull ${h}%</span><div class="bar hu grow"><i style="width:${h}%"></i></div></div><div class="row small"><span class="lb">Shield ${s}%</span><div class="bar sh grow"><i style="width:${s}%"></i></div></div></div></div>`).join('')}
<div class="orders">${orders.map(([i,n,why])=>`<span class="btn ${n==='Engage'?'on':why?'off':''}"><span>${n==='Engage'?'&#10003; ':''}${n}${why?`<br><small>${why}</small>`:''}</span></span>`).join('')}</div></div>`,
`.frame{position:relative;overflow:hidden}.frame>svg{position:absolute;inset:0}.lb{width:88px;font-size:12px}.srow{padding:2px 0}.orders{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding-top:4px}.orders .btn{border-radius:12px;line-height:1.1;font-size:13px;padding:2px 3px;white-space:normal}.orders small{font-size:10.5px}`);

// ---- 6 end turn ----
const todo = [[ship('cruiser','accord',34),'1st Task Force is idle','At Vega &middot; 7 ships'],[ship('scout','accord',34),'Home guard is idle','At Sol &middot; 3 ships'],['&#9874;','Altair: build queue is empty','96 industry would be lost'],[ins('korvath',32),'The Klingons propose Non-aggression','Expires in 3 turns'],['&#9876;','Battle at Antares','Your 2nd Task Force meets 8 Klingon ships']];
out('endturn', 'End turn', `${gameTop()}
<div class="stage"><div class="bgmap">${map('0 0 700 600',{selected:false})}</div>
<div class="sheet dlg"><div class="grab narrow"></div><div class="row between"><div><h3>5 things need a decision</h3><div class="small dim">Turn 62. Everything else runs on standing orders.</div></div><span class="btn" aria-label="Close">&#10005;</span></div>
${todo.map(([i,a,b],n)=>`<div class="item"><span class="ic">${i}</span><div class="grow"><b>${a}</b><div class="small dim">${b}</div></div><kbd class="desk">${n+1}</kbd><span class="gold">&#8250;</span></div>`).join('')}
<div class="acts"><span class="btn primary big">Go to first item</span><span class="btn big">End turn anyway</span></div><div class="small dim desk" style="margin-top:8px"><kbd>Enter</kbd> first item &middot; <kbd>Shift</kbd>+<kbd>Enter</kbd> end anyway &middot; <kbd>Esc</kbd> close</div></div></div>`,
`.stage{flex:1;position:relative;min-height:0}.bgmap{position:absolute;inset:0;opacity:.4}.dlg{position:absolute;left:0;right:0;bottom:0}.item{display:flex;align-items:center;gap:10px;min-height:64px;margin-top:8px;padding:6px 12px;background:var(--panel2);border:1px solid var(--line);border-radius:4px 14px}.ic{width:36px;text-align:center;font-size:26px;color:var(--gold)}.acts{display:grid;gap:8px;margin-top:10px}
@media(min-width:501px){.dlg{left:50%;top:50%;bottom:auto;right:auto;width:620px;transform:translate(-50%,-50%);border:2px solid var(--accent);border-radius:6px 24px;padding:20px}.acts{grid-template-columns:1fr 1fr}}`);
out('report', 'Turn report', `<div class="top"><h1>Turn 61 report</h1><span class="btn" aria-label="Close">&#10005;</span></div>
<div class="main"><div class="rgrid">${reportHtml()}</div></div>
<div class="foot"><span class="btn">All</span><span class="btn">&#8249; Turn 60</span><span class="btn primary big grow">Continue to map</span></div>`,
`.rgrid{display:grid;grid-template-columns:1fr 1fr;gap:16px;width:1000px;margin:12px auto;align-content:start}.foot{display:flex;gap:8px;padding:8px 12px;align-items:center;width:100%;max-width:1024px;margin:0 auto}
@media(max-width:500px){.rgrid{display:flex;flex-direction:column;gap:6px;margin:0;width:auto}.rgrid .line{padding:3px 0}.rgrid .panel{padding-top:6px;padding-bottom:4px}.rgrid h2{margin:0}.main{overflow:hidden}}`);

// ---- 7 battle ----
const ORD = [['C','Charge','Approach, close'],['A','Assault','Approach, medium'],['S','Strafe','Fly past, close'],['F','Flyby','Fly past, medium'],['H','Harry','Circle, close'],['K','Circle','Circle, long'],['V','Evade','Dodge, no retreat'],['M','Ram','Collision course'],['T','Retreat','Leave the battle'],['G','Open Hailing Frequencies','Ends if all hail']];
const mine = [['command','Galaxy','Command',1,100,85,'Charge','Long'],['cruiser','Ambassador','Warship',4,88,52,'Harry','Medium'],['fast','Miranda','Raider',3,70,30,'Strafe','Close'],['scout','Oberth','Scout',1,100,100,'Circle','Long']];
// Bands as concentric arcs around the enemy: Close innermost, Long outermost.
function field() {
  const g = (x, y, k, side, label, sel) => `<g transform="translate(${x} ${y})">${sel ? '<circle r="31" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="7 5"/>' : ''}<image href="${shipSrc(k, side)}" x="-26" y="-26" width="52" height="52" ${side==='accord'?'':'transform="scale(-1 1)"'}/><text y="29" font-size="12" font-weight="700" text-anchor="middle" fill="#fff" stroke="#04070f" stroke-width="3" paint-order="stroke">${label}</text></g>`;
  return `<svg class="map" viewBox="0 0 390 300" preserveAspectRatio="xMidYMid meet" font-family="system-ui,sans-serif">
${[[270,'Long'],[190,'Medium'],[110,'Close']].map(([r,n],i)=>`<circle cx="195" cy="0" r="${r}" fill="${['#1a2c52','#22365f','#35304e'][i]}" fill-opacity=".55" stroke="#9fc4ff" stroke-width="1.5" stroke-dasharray="${['2 5','8 5',''][i]}"/>`).join('')}
<text x="8" y="240" fill="#a9bbdb" font-size="12" font-weight="700">LONG</text><text x="34" y="128" fill="#a9bbdb" font-size="12" font-weight="700">MEDIUM</text><text x="92" y="50" fill="#a9bbdb" font-size="12" font-weight="700">CLOSE</text>
${g(150,32,'command','korvath','Vor&#39;cha ×1')}${g(250,32,'cruiser','korvath','K&#39;t&#39;inga ×5')}
${g(195,82,'fast','accord','Miranda ×3')}
${g(150,155,'cruiser','accord','Ambassador ×4',1)}
${g(105,226,'command','accord','Galaxy ×1')}${g(290,220,'scout','accord','Oberth ×1')}
<path d="M195 108v26M189 127l6 9 6-9" stroke="#f2c66d" stroke-width="2" fill="none"/></svg>`;
}
const gcard = (g, side, i, sel) => { const [k,n,type,c,h,s,o,band] = g; return `<div class="gc ${side==='korvath'?'theme-korvath':''} ${sel?'sel':''}">${ship(k,side,34,side==='korvath')}<div class="grow"><div class="row between"><b><kbd class="desk">${i}</kbd> ${n} &times;${c}</b><span class="small dim">${band}</span></div><div class="row hs"><span>H</span><div class="bar hu grow"><i style="width:${h}%"></i></div><span>${h}%</span></div><div class="row hs"><span>S</span><div class="bar sh grow"><i style="width:${s}%"></i></div><span>${s}%</span></div></div><span class="btn ord ${sel?'on':''}">${o}</span></div>`; };
const shiplist = (side) => { const l = side==='accord' ? [['command','Galaxy',[[100,85]]],['cruiser','Ambassador',[[100,80],[100,62],[82,40],[70,26]]],['fast','Miranda',[[90,45],[72,30],[48,15]]],['scout','Oberth',[[100,100]]]] : [['command','Vor&#39;cha',[[90,60]]],['cruiser','K&#39;t&#39;inga',[[92,70],[88,55],[80,40],[72,38],[48,17]]]];
  return l.map(([k,n,a])=>a.map(([h,s],i)=>`<div class="sl">${ship(k,side,22,side==='korvath')}<span class="nm">${n} ${i+1}</span><div class="bar hu"><i style="width:${h}%"></i></div><div class="bar sh"><i style="width:${s}%"></i></div><span class="nm r">${h}/${s}</span></div>`).join('')).join(''); };
const forecast = `<div class="panel fc"><div class="row between"><b>Forecast <span class="ok">Win 64%</span> &middot; Draw 3% &middot; <span class="bad">Loss 33%</span></b></div><div class="odds"><i style="width:64%">W</i><i style="width:3%"></i><i style="width:33%">L</i></div><div class="small dim">Likely losses: 2 Ambassador, 1 Miranda. 1,000 trial battles.</div></div>`;
const picker = `<div class="picker">${ORD.map(([k,n,h])=>`<span class="btn ${n==='Harry'?'on':''} ${k==='G'?'ohf':''}"><span>${n} <kbd class="desk">${k}</kbd><br><small>${h}</small></span></span>`).join('')}</div>`;
out('battle', 'Battle', `<div class="top">${ins('accord',28)}<h1>Battle at Antares</h1><span class="chip">Turn 3 of 50</span>${ins('korvath',28)}</div>
<div class="main bm">
 <div class="col fleetcol desk"><div class="panel"><h2>Your task force <span>9 ships &middot; hull/shield %</span></h2>${shiplist('accord')}</div></div>
 <div class="col grow mid">
  <div class="field">${field()}</div>
  <div class="small row between korv theme-korvath">${ins('korvath',18)}<span class="grow">Scout data: <b>Vor&#39;cha</b> 90/60 &middot; <b>K&#39;t&#39;inga &times;5</b> 76/44 &middot; Charge</span></div>
  ${forecast}
  <div class="cards">${mine.map((g,i)=>gcard(g,'accord',i+1,i===1)).join('')}</div>
  <div class="small dim">Order for <b class="gold">Ambassador &times;4</b> (target: all K&#39;t&#39;inga)</div>
  ${picker}
  <div class="acts"><span class="btn big">Auto</span><span class="btn primary big">Turn <kbd class="desk">Space</kbd></span></div>
 </div>
 <div class="col fleetcol wide">
  <div class="panel tabonly"><h2>All ships <span>hull/shield %</span></h2>${shiplist('accord')}</div>
  <div class="panel theme-korvath"><h2>Klingons <span>6 ships &middot; hull/shield %</span></h2>${shiplist('korvath')}</div>
  <div class="panel desk"><h2>Tactical Events</h2><div class="small">Mirandas strafed K&#39;t&#39;inga 5: shields &minus;61%.<br>Vor&#39;cha hit Ambassador 4: hull &minus;30%.<br>No ships lost.</div></div>
 </div>
</div>
<div class="hints desk"><span><kbd>1</kbd>&ndash;<kbd>5</kbd> select group</span><span>Letters set order (shown on buttons)</span><span><kbd>Space</kbd> Turn</span><span><kbd>Tab</kbd> <kbd>&lt;</kbd> <kbd>&gt;</kbd> <kbd>[</kbd> <kbd>]</kbd> ships</span></div>`,
`.mid{gap:6px}.field{flex:1;min-height:0;position:relative;border:1px solid var(--line);border-radius:4px 18px;overflow:hidden;background:#060b18}.field>svg{position:absolute;inset:0}
.korv{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:3px 8px;color:var(--text);font-size:12px}
.fc{padding-top:6px;padding-bottom:6px}.odds{display:flex;height:14px;border-radius:7px;overflow:hidden;margin:3px 0;font:700 10px/14px system-ui;text-align:center;color:#06101f}.odds i{font-style:normal;background:var(--ok)}.odds i+i{background:#999}.odds i+i+i{background:repeating-linear-gradient(45deg,var(--bad) 0 5px,#e57777 5px 9px)}
.cards{display:flex;flex-direction:column;gap:3px}.gc{display:flex;gap:6px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:4px 12px;padding:1px 4px 1px 6px}.gc.sel{border:2px solid var(--gold)}.gc b{font-size:14px}.gc .bar{height:6px}.hs{font-size:10px;line-height:1.1;gap:4px}.ord{width:84px}
.picker{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.picker .ohf{grid-column:span 2}.picker .btn{white-space:normal}.picker .btn{border-radius:12px;padding:2px;font-size:13px;line-height:1.1}.picker small{font-size:10px;font-weight:400}.acts{display:grid;grid-template-columns:1fr 2fr;gap:8px}
.sl{display:grid;grid-template-columns:24px 78px 1fr 1fr 52px;gap:6px;align-items:center;font-size:12px;line-height:1;padding:1px 0}
.fleetcol{width:300px}
@media(max-width:500px){.top h1{font-size:16px}.top{min-height:44px;padding-top:2px;padding-bottom:2px}.bm{padding:5px 8px;gap:5px}.fc .small{font-size:12px}.fc b{font-size:14px}.picker small{font-size:9.5px}.gc b{font-size:13px}.gc .ship{width:30px;height:30px}.mid>.small.dim{font-size:12px}}
@media(min-width:501px){.field{min-height:160px}.gc{padding:2px 8px}.picker .btn{min-height:44px}.picker small{font-size:11px}.bm .acts .btn.big{min-height:48px}.bm .mid{gap:4px}}
@media(min-width:1201px){.tabonly{display:none}.fleetcol{width:320px}.sl{padding:3px 0}.picker{grid-template-columns:repeat(5,1fr)}.picker .ohf{grid-column:span 1}.picker .btn{min-height:52px}.cards{display:grid;grid-template-columns:1fr 1fr;gap:6px}}`);

// ---- 8 diplomacy ----
// the manual's nine sympathy words over the 0-1000 scale
const WORDS = ['Enraged','Hostile','Icy','Uncooperative','Neutral','Receptive','Cordial','Enthusiastic','Worshipful'];
const word = v => WORDS[Math.min(8, Math.floor(v / 111.2))];
const regard = (v) => `<div class="rg"><div class="track">${[1,2,3,4,5,6,7,8].map(i=>`<s style="left:${i*100/9}%"></s>`).join('')}<em style="left:${v/10}%">&#9660;</em></div><div class="lbls"><span>Enraged</span><span>Neutral</span><span>Worshipful</span></div></div>`;
const rivals = [['korvath','Neutral',420,1],['veyl','War',140],['ossarin','No contact','?'],['tallis','Friendship',610],['sereni','Friendship',760],['moru','Neutral',505]];
const rlist = rivals.map(([k,st,v,sel])=>`<div class="rv ${sel?'sel':''}">${ins(k,30)}<div class="grow"><b>${sel?'&#9656; ':''}${E[k].s}</b><div class="small dim">${st==='War'?'&#9876; ':''}${st}${v==='?'?'':' &middot; '+word(v)}</div></div><b>${v}</b></div>`).join('');
const tabs = on => `<div class="dtabs">${['Active','Propose','Event','Race Info'].map((t,i)=>`<span class="btn ${i===on?'on':''}">${t}</span>`).join('')}</div>`;
const props = [['Non-aggression'],['Friendship'],['Affiliation'],['Alliance','needs Enthusiastic'],['War Pact','needs Cordial'],['Request'],['Gift'],['Declare War']];
const send = `<div class="send"><span class="btn primary">Send</span><span class="btn">Change Tone</span><span class="btn">Cancel</span></div>`;
const detail = `<div class="panel"><div class="row">${ins('korvath',36)}<div class="grow"><h3>Klingon Empire</h3><div class="small">Status: <b>Neutral</b> &middot; Trust 380</div></div></div>
<div class="small">Sympathy <b class="gold">${word(420)}</b> &middot; 420 / 1000</div>${regard(420)}</div>
${tabs(1)}
<div class="panel"><h2>Treaty <span>with an empire</span></h2><div class="grid2">${props.map(([p,why],i)=>`<span class="btn ${i===7?'danger':''} ${why?'off':''} ${i===0?'on':''}">${i===0?'&#10003; ':i===7?'&#9876; ':''}${p}${why?'<br><small>'+why+'</small>':''}</span>`).join('')}</div></div>
<div class="panel"><h2>Terms</h2><div class="grid2"><span class="btn">Duration: 50 turns &#9662;</span><span class="btn">Credits: none &#9662;</span></div></div>
${send}
<div class="panel why"><h2>Event</h2>${[['+30','Accepted Non-aggression talks','turn 41'],['&minus;10','Our task force entered their space','turn 52'],['&minus;10','Caught spying on them','turn 57']].map(([v,t,n])=>`<div class="line row small"><b class="${v[0]==='+'?'ok':'bad'}" style="width:34px">${v}</b><span class="grow">${t}</span><span class="dim">${n}</span></div>`).join('')}<div class="small dim">Their aims: border systems near Antares. They fear Romulan expansion.</div></div>`;
const mprops = [['Friendship','in force'],['Affiliation'],['Membership','needs Worshipful'],['Request'],['Gift'],['Declare War']];
const minor = `<div class="panel"><div class="row">${ins('sereni',36)}<div><h3>Bajorans <span class="chip">Minor race</span></h3><div class="small">Sympathy <b class="gold">${word(760)}</b> &middot; 760 &middot; home: Deneb</div></div></div>${regard(760)}</div>
${tabs(1)}
<div class="panel"><h2>Treaty <span>with a minor race</span></h2><div class="grid2">${mprops.map(([p,why],i)=>`<span class="btn ${i===5?'danger':''} ${why?'off':''} ${i===1?'on':''}">${i===1?'&#10003; ':i===5?'&#9876; ':''}${p}${why?'<br><small>'+why+'</small>':''}</span>`).join('')}</div><div class="small dim" style="margin-top:6px">As a member, Deneb and its special structure are yours.</div></div>
<div class="panel"><h2>Terms</h2><div class="grid2"><span class="btn off">Credit payment only</span><span class="btn">Credits: 200 once &#9662;</span></div></div>
${send}`;
out('diplomacy', 'Diplomacy', `<div class="top"><span class="btn" aria-label="Back">&#8249;</span><h1>Diplomacy</h1><span class="chip">Turn 62</span></div>
<div class="main dm"><div class="col list wide"><h2>Empires and minor races</h2>${rlist}</div>
<div class="tabs narrow">${rivals.slice(0,5).map(([k],i)=>`<span class="btn ${i?'':'on'}">${ins(k,24, i?'':'style="filter:brightness(.25)"')}<small>${E[k].s}</small></span>`).join('')}</div>
<div class="col grow det">${detail}</div><div class="col mcol">${minor}</div></div>`,
`.list{width:260px}.rv{display:flex;gap:10px;align-items:center;min-height:60px;padding:6px 12px;background:var(--panel);border:1px solid var(--line);border-radius:4px 14px}.rv.sel{border:2px solid var(--gold);background:var(--panel2)}
.mcol{width:380px}.det,.mcol{overflow:hidden}.det>*,.mcol>*{flex:none}.rg{margin:2px 0 0}.track{position:relative;height:12px;margin-top:14px;border-radius:7px;border:1px solid var(--line);background:linear-gradient(90deg,#8d2f3a,#6b4a4a 30%,#55607a 50%,#2f7a63 75%,#3f9a6a)}.track s{position:absolute;top:0;bottom:0;width:2px;background:#fff9}.track em{position:absolute;bottom:7px;transform:translateX(-50%);font-style:normal;font-size:16px;color:#fff}.lbls{display:flex;justify-content:space-between;font-size:12px;color:var(--dim)}
.dtabs{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.dtabs .btn{padding:2px;font-size:14px}.send{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}.det .btn small,.mcol .btn small{font-size:11px}
@media(max-width:500px){.mcol{display:none;width:auto}.sereni .det{display:none}.sereni .mcol{display:flex}.sereni .tabs .btn{background:var(--panel2);color:var(--text)}.sereni .tabs .btn:nth-child(5){background:var(--accent);color:#06101f}.sereni .tabs .btn:nth-child(5) .ins{filter:brightness(.25)}.sereni .tabs .btn:first-child .ins{filter:none!important}.dm{padding:5px 8px;gap:5px}.tabs{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}.tabs .btn{flex-direction:column;gap:0;border-radius:12px;padding:2px}.det,.mcol{gap:4px}.det .panel,.mcol .panel{padding-top:4px;padding-bottom:4px}.det h2,.mcol h2{margin-bottom:2px}.det .grid2,.mcol .grid2{gap:4px}.det .why{display:none}}
@media(min-width:501px){.det .btn,.mcol .btn{min-height:44px}}`);

// ---- 9 intelligence ----
const targets = [['korvath','Espionage','Research',56,26],['veyl','Sabotage','Shields',32,18],['tallis','Espionage','Credits',64,0]];
out('intel', 'Intelligence', `<div class="top"><span class="btn" aria-label="Back">&#8249;</span><h1>Intelligence</h1>${stat('Points','130<span class="small">/turn</span>')}</div>
<div class="main"><div class="panel"><div class="row between"><b>&#9960; Security</b><b>56% &middot; 73 pts</b></div><div class="slider" style="--v:56%"></div><div class="row between small dim"><span>Defense</span><span>Operations 44% &middot; 57 pts &#8594;</span></div></div>
${targets.map(([k,m,t,c,p])=>`<div class="panel tg"><div class="row">${ins(k,30)}<b class="grow">${E[k].s}</b><span class="small dim">${p?p+' pts':'not targeted'}</span></div>
<div class="row"><div class="slider grow" style="--v:${p*2}%"></div></div>${p?`<div class="grid2"><span class="btn ${m==='Espionage'?'on':''}">${m==='Espionage'?'&#10003; ':''}Espionage</span><span class="btn ${m==='Sabotage'?'on':''}">${m==='Sabotage'?'&#10003; ':''}Sabotage</span></div><div class="row between"><span class="btn">${t} &#9662;</span><span class="r"><b class="${c>=50?'ok':'warn'}">Success ${c}%</b><div class="small dim">30% trace if it fails</div></span></div>`:''}</div>`).join('')}
<div class="panel"><h2>Recent reports</h2><div class="line small"><b class="ok">&#10003; T61</b> Stole 85 research points from the Klingons.</div><div class="line small"><b class="bad">&#10007; T59</b> Veyl sabotage failed. Traced to us.</div><div class="line small"><b class="ok">&#9960; T57</b> Security stopped a Romulan agent at Vega.</div></div></div>`,
`@media(max-width:500px){.main{gap:6px;padding:6px 8px;overflow:hidden}.tg{flex:none}.panel{padding-top:5px;padding-bottom:5px}.line{padding:2px 0}h2{margin-bottom:0}}`);

// ---- 10 saves ----
out('saves', 'Saves and settings', `<div class="top"><span class="btn" aria-label="Back">&#8249;</span><h1>Saves and settings</h1></div>
<div class="main"><div class="banner"><span>&#9888;</span><div class="grow"><b>Last export 25 turns ago</b><div class="small">Keep a copy outside this device.</div></div><span class="btn primary">Export</span></div>
<div class="panel"><h2>Autosaves <span>every turn</span></h2>${[['Turn 62','Today 21:14'],['Turn 61','Today 21:09'],['Turn 60','Today 20:58']].map(([a,b])=>`<div class="line row"><div class="grow"><b>${a}</b> <span class="small dim">${b}</span></div><span class="btn">Load</span></div>`).join('')}
<div class="line row"><div class="grow"><b>Manual save</b> <span class="small dim">turn 48</span></div><span class="btn">Load</span><span class="btn">Save</span></div><div class="grid2"><span class="btn">&#8679; Export file</span><span class="btn">&#8681; Import file</span></div></div>
<div class="panel"><h2>Storage</h2><div class="small"><b class="warn">&#9888; Add to Home Screen to keep saves safe</b><br>1. Open the Share menu. 2. Choose "Add to Home Screen". 3. Open the game from its new icon.<br><span class="dim">Persistent storage: <b>not granted yet</b></span></div></div>
<div class="panel"><h2>Settings</h2><div class="set"><span>Battles</span><span class="btn on">&#10003; Ask</span><span class="btn">Auto</span></div><div class="set"><span>Text size</span><span class="btn" aria-label="Smaller">A&minus;</span><span class="btn" aria-label="Larger">A+</span></div><div class="set"><span>Reduced motion</span><span></span><span class="btn off">&#9675; Off</span></div></div></div>`,
`.banner{display:flex;gap:10px;align-items:center;border:2px solid var(--warn);border-radius:4px 16px;padding:8px 10px;background:#3a2a10}.set{display:grid;grid-template-columns:1fr 92px 92px;gap:6px;align-items:center;padding:2px 0}
@media(max-width:500px){.main{gap:6px;padding:6px 8px;overflow:hidden}.line{padding:2px 0}.panel{padding-top:6px;padding-bottom:6px}h2{margin-bottom:2px}}`);

// ---- combat flow ----
require('./combat.cjs')({ out, ins, E, A });

// ---- overview ----
const SCREENS = require('./screens.cjs');
const DEV = { iphone: 'iPhone', ipad: 'iPad', desktop: 'Computer' };
const section = s => `<section class="panel"><h2>${s.title}</h2><p>${s.cap}</p><div class="shots">${s.shots.map(([d,f])=>`<figure><a href="png/${f}.png"><img src="png/${f}.png" alt="${s.title} on ${DEV[d]}" class="${d}"></a><figcaption class="dim small">${DEV[d]}</figcaption></figure>`).join('')}</div></section>`;
out('index', 'UX mocks overview', `<div class="ov"><h1>Birth of the Federation: UX mocks</h1><p class="dim">Static mocks. Unofficial private fan project. Insignias, ships, stars and planets from BotF2 (CC BY-SA 2.0). Numbers are illustrative.</p>
${SCREENS.filter(s=>!s.group).map(section).join('')}<h1>Combat</h1><p class="dim">The combat flow in order, from contact to invasion. Static frames: beams, torpedoes and explosions are frozen mid-round. Battlefields are drawn from a camera looking down at about 35 degrees.</p>${SCREENS.filter(s=>s.group==='Combat').map(section).join('')}</div>`,
`html,body{height:auto;width:auto;overflow:auto}.app{display:block;padding:0!important}.app:before,.app:after{display:none!important}.ov{max-width:1400px;margin:0 auto;padding:20px;display:flex;flex-direction:column;gap:16px}.shots{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start;margin-top:10px}.shots img{display:block;border:1px solid var(--line);border-radius:8px;max-width:100%}img.iphone{width:220px}img.ipad{width:440px}img.desktop{width:560px}`);
