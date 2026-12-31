// The Solar System screen (docs/mocks/modern/system-*): planets, population and food, workers, the build queue,
// buildings and the governor.
import { useState } from 'react';
import { client, useQuery } from '../client.ts';
import { shipUrl, shipyardUrl, worldArt } from '../art.ts';
import { Globe } from '../Globe.tsx';
import { Screen, Confirm, turns, signed, cap } from './common.tsx';
import type { Action, BuildOption, PlanetView, SystemDetail } from '../../../../packages/worker/src/protocol.ts';

const RATING: Record<string, [string, string]> = { Ideal: ['✓', 'ok'], Comfortable: ['✓', 'ok'], Marginal: ['▲', 'warn'], Hostile: ['✕', 'bad'], Uninhabitable: ['✕', 'bad'] };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const SIZE: Record<string, number> = { tiny: 12, small: 15, medium: 19, large: 23, huge: 27 };
const SHORT = ['Food', 'Industry', 'Energy', 'Research', 'Intel'];
const YARDS: Record<string, string> = { fed: 'fed_shipyard_i', kli: 'kling_shipyard_i', rom: 'rom_shipyard_i', car: 'card_shipyard_i', fer: 'minor_shipyard_i' };
const AIR: Record<string, string> = { terran: '#7fb8ff', oceanic: '#7fb8ff', jungle: '#8fe0a8', desert: '#f0b060', volcanic: '#ff7a4a', arctic: '#cfe6ff', barren: '#b8bcc8', demon: '#ffb040', 'gas giant': '#e8d0a0' };

/** A gas giant or a belt has no size worth naming apart from what it is. */
export const kind = (p: PlanetView) => p.type === 'gas giant' || p.type === 'asteroids' ? cap(p.type) : `${cap(p.size)} ${p.type}`;

function Glyph({ c }: { c: number }) {
  const d = [
    'M12 21V9M12 13c-4 0-6-2-6-6 4 0 6 2 6 6zM12 10c0-4 2-6 6-6 0 4-2 6-6 6z', 'M3 20V10l5 3v-3l5 3V5h4l1 15z', 'M13 2 5 13h6l-1 9 8-12h-6z',
    'M12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M2 12c0-2.2 4.5-4 10-4s10 1.8 10 4-4.5 4-10 4S2 14.2 2 12M7 3.3c1.9-1.1 5.8 1.9 8.5 6.7s3.4 9.6 1.5 10.7-5.800-1.900-8.500-6.700S5.100 4.400 7 3.300',
    'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 9.5a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5'
  ][c];
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

/** The star, then its planets in order; one can be tapped to be looked at. */
function Orbits({ system, list, seed, shown, onPick }: { system: string; list: PlanetView[]; seed: number; shown: number; onPick: (k: number) => void }) {
  return (
    <div className="orbits" role="group" aria-label="Planets">
      {list.map((p, k) => {
        const [mark, color] = RATING[p.rating] ?? ['', ''];
        const art = worldArt(system, list, k, seed);
        const r = p.type === 'gas giant' ? 24 : SIZE[p.size] ?? 18;
        return (
          <button key={k} className={`planet ${k === shown ? 'on' : ''}`} aria-pressed={k === shown} aria-label={`${ROMAN[k]}, ${kind(p)}, ${p.rating}`} onClick={() => onPick(k)}>
            <span className="slot">
              {p.type === 'asteroids' ? <span className="belt" aria-hidden="true" />
                : <Globe url={art.url} r={r} atmosphere={AIR[p.type] ?? '#b8bcc8'} gas={p.type === 'gas giant'} rings={art.name === 'saturn'} light={[-.7, -.3, .6]} />}
            </span>
            <b>{ROMAN[k]} <span className={color} aria-hidden="true">{mark}</span></b>
          </button>
        );
      })}
    </div>
  );
}

export function SystemScreen({ cell, rev, onClose }: { cell: number; rev: number; onClose: () => void }) {
  const s = useQuery<SystemDetail | null>({ q: 'system', cell }, rev);
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [column, setColumn] = useState(0);
  const [hero] = useState(heroNow);
  const [error, setError] = useState('');
  // the focus a change of the player's own has just switched off, so it can be said and taken back
  const [dropped, setDropped] = useState<{ focus: string; at: 'workers' | 'queue' } | null>(null);
  const [ask, setAsk] = useState<{ text: string; yes: string; action: Action } | null>(null);
  if (!s) return <Screen id="system" title="System" onClose={onClose}><p className="dim">Loading…</p></Screen>;
  const o = s.own;
  const act = (a: Action) => {
    setError('');
    const had = o?.focus, mine = a.a === 'worker' || a.a === 'queueAdd' || a.a === 'queueMove' || a.a === 'queueRemove' || a.a === 'buy';
    if (a.a === 'focus') setDropped(null);
    void client.act(a).then(e => { setError(e ?? ''); if (!e && had && mine) setDropped({ focus: had, at: a.a === 'worker' ? 'workers' : 'queue' }); });
  };
  const notice = (at: 'workers' | 'queue') => dropped?.at === at ? (
    <p className="alert governed" role="status"><span className="grow">Governor switched off.</span><button className="btn" onClick={() => act({ a: 'focus', cell, focus: dropped.focus as never })}>Turn it back on</button></p>
  ) : null;
  // the planet in the large picture: the one tapped, else the best for living on
  const best = Math.max(0, s.planets.findIndex(p => p.rating === 'Ideal' && p.type !== 'asteroids'));
  const shown = picked ?? (s.planets[best]?.rating === 'Ideal' ? best : Math.max(0, s.planets.findIndex(p => p.rating === 'Comfortable')));
  const world = s.planets[shown];
  const art = world && world.type !== 'asteroids' ? worldArt(s.name, s.planets, shown, cell) : null;
  const sub = [s.capital ? 'Capital' : '', s.star ? `${s.star} star` : '', s.owner ? (s.mine ? '' : `held by the ${s.owner}`) : s.vis ? 'unclaimed' : '', s.vis === 1 ? 'as last seen' : '', s.bonuses.join(', ')].filter(Boolean).join(' · ');
  const fac = o?.facilities.find(f => f.c === column) ?? o?.facilities[0];
  const head = o?.queue[0];
  const yard = o?.buildings.some(b => b.yard);
  const addItem = () => {
    setAdding(true);
    requestAnimationFrame(() => document.querySelector('[data-testid=screen-system] [data-testid=queue]')?.scrollIntoView({ block: 'start' }));
  };
  return (
    <Screen id="system" title={s.name} sub={sub} onClose={onClose} className="world" foot={o && !adding ? <div className="yardbar">
        <button className="yard" aria-label="Build queue" onClick={() => document.querySelector('[data-testid=screen-system] [data-testid=queue]')?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>
          {head?.art && shipUrl(head.art) ? <img src={shipUrl(head.art)} alt="" /> : yard && shipyardUrl(YARDS[skin()]) ? <img src={shipyardUrl(YARDS[skin()])} alt="" /> : null}
          <span className="grow">
            <b className="block">{head ? head.name : o.focus ? `Governor: ${o.focus}` : 'Nothing queued'}</b>
            <span className="note block">{head ? `${turns(head.turns)}${o.queue.length > 1 ? ` · ${o.queue.length - 1} more` : ''}` : o.focus ? 'picks what to build' : 'industry becomes credits'}</span>
            {head ? <span className="bar gold"><i style={{ width: `${head.progress}%` }} /></span> : null}
          </span>
        </button>
        <button className="btn pri build" disabled={o.queue.length >= o.queueMax} onClick={addItem}>Build</button>
      </div> : null}>
      {error ? <p className="alert bad" role="alert">{error}</p> : null}
      <div className={`sys ${o ? 'mine' : ''}`}>
        <div className="hero-world">
          {art ? <Globe className="big" url={art.url} r={hero} atmosphere={AIR[world.type] ?? '#b8bcc8'} gas={world.type === 'gas giant'} rings={art.name === 'saturn'}
            clouds={['terran', 'oceanic', 'jungle'].includes(world.type) ? .5 : 0} cities={!!o && shown === best} light={[.55, -.45, .66]} /> : null}
          {o ? <div className="vitals">
            <div><b>{o.pop}<small> / {o.max}</small></b><span className={o.growth < 0 ? 'bad' : ''}>people · {o.growth < 0 ? 'starving' : `${signed(o.growth)} a turn`}</span></div>
            <div><b className={o.food < 0 ? 'bad' : 'ok'}>{signed(o.food)}</b><span>{o.food < 0 ? `food short · ${o.stored} stored` : 'food a turn'}</span></div>
            <div><b>{o.morale}</b><span><span aria-hidden="true">{o.moraleEffect > 0 ? '▲' : o.moraleEffect < 0 ? '▼' : '◆'}</span> morale {o.moraleEffect ? `${signed(o.moraleEffect)}%` : ''}</span></div>
          </div> : null}
          {s.planets.length ? <Orbits system={s.name} list={s.planets} seed={cell} shown={shown} onPick={setPicked} /> : <p className="dim">No planets known.</p>}
          {world ? <p className="world-note" data-testid="world-note">
            <b>{ROMAN[shown]} · {kind(world)}</b> <span className={RATING[world.rating]?.[1]}>{world.rating}</span>
            {world.moons ? <span className="dim"> · {world.moons} moon{world.moons > 1 ? 's' : ''}</span> : null}
            {world.terraformed ? <span className="warn"> · terraforming {world.terraformed}%</span> : world.terraformable ? <span className="dim"> · can be terraformed</span> : null}
          </p> : null}
          {o?.causes.length ? <p className="note">Morale last turn: {o.causes.map(([k, v]) => `${k.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()} ${signed(v)}`).join(', ')}</p> : null}
        </div>
        {o && fac ? <div className="sys-cols">
          <div className="col">
            <div className="panel" data-testid="workers">
              <h2>Workers <em className={o.idle ? 'warn' : ''}>{o.idle} idle</em></h2>
              {notice('workers')}
              <div className="crew" role="group" aria-label="Kind of work">
                {o.facilities.map(f => (
                  <button key={f.c} className={f.c === fac.c ? 'on' : ''} aria-pressed={f.c === fac.c} data-facility={f.c} aria-label={`${f.label}: ${f.output}, ${f.workers} of ${f.count} staffed`} onClick={() => setColumn(f.c)}>
                    <b>{f.output.toLocaleString('en-US')}</b>
                    <span className="tower" aria-hidden="true">{Array.from({ length: Math.min(f.count, 14) }, (_, i) => <i key={i} className={i < Math.round(f.count > 14 ? f.workers * 14 / f.count : f.workers) ? 'on' : ''} />)}</span>
                    <Glyph c={f.c} />
                    <span>{SHORT[f.c]}</span>
                  </button>
                ))}
              </div>
              <div className="stepper">
                <span className="grow"><b className="block">{fac.name}</b><span className="note block">{Math.min(fac.workers, fac.count)} of {fac.count} staffed</span></span>
                <button className="btn round" aria-label={`Fewer ${fac.label} workers`} disabled={!fac.workers} onClick={() => act({ a: 'worker', cell, facility: fac.c, delta: -1 })}>&minus;</button>
                <b className="count">{fac.workers}</b>
                <button className="btn round" aria-label={`More ${fac.label} workers`} disabled={!o.idle || fac.workers >= fac.count} onClick={() => act({ a: 'worker', cell, facility: fac.c, delta: 1 })}>+</button>
              </div>
              <p className="note">Industry {o.industry} &middot; energy {o.energy} (needs {o.demand}) &middot; research {o.research} &middot; intel {o.intel}</p>
            </div>
            <div className="panel" data-testid="governor">
              <h2>Governor</h2>
              <div className="pick" role="radiogroup" aria-label="Governor focus">
                {[null, ...o.focuses].map(f => <button key={f ?? 'off'} role="radio" aria-checked={o.focus === f} className={`btn ${o.focus === f ? 'on' : ''}`} onClick={() => act({ a: 'focus', cell, focus: f })}>{o.focus === f ? '✓ ' : ''}{f ? cap(f) : 'Off'}</button>)}
              </div>
              <p className="note">{o.focus ? 'The governor sets workers and picks what to build. Changing either yourself switches it off.' : 'You decide the workers and the queue.'}</p>
            </div>
          </div>
          <div className="col">
            <div className="panel" data-testid="queue">
              <h2>Build queue <em>{o.queue.length} of {o.queueMax}</em></h2>
              {notice('queue')}
              {o.queue.map((q, k) => (
                <div className="q" key={`${k}${q.name}`}>
                  {q.art && shipUrl(q.art) ? <img src={shipUrl(q.art)} alt="" width={44} height={30} /> : <span className="ico gold" aria-hidden="true">⚒</span>}
                  <div className="grow"><div className="row between"><span>{k + 1}. {q.name}</span><b>{turns(q.turns)}</b></div><div className="bar gold"><i style={{ width: `${q.progress}%` }} /></div></div>
                  <div className="row qbtns">
                    <button className="btn round" aria-label={`Move ${q.name} up`} disabled={!k} onClick={() => act({ a: 'queueMove', cell, from: k, to: k - 1 })}>&#8593;</button>
                    <button className="btn round" aria-label={`Move ${q.name} down`} disabled={k === o.queue.length - 1} onClick={() => act({ a: 'queueMove', cell, from: k, to: k + 1 })}>&#8595;</button>
                    <button className="btn round" aria-label={`Remove ${q.name}`} onClick={() => q.progress && !k ? setAsk({ text: `Remove ${q.name}? The work put into it may be lost.`, yes: 'Remove', action: { a: 'queueRemove', cell, at: k } }) : act({ a: 'queueRemove', cell, at: k })}>&#10005;</button>
                  </div>
                </div>
              ))}
              {o.queue.length ? null : <p className="dim">{o.focus ? 'The governor chooses when the turn ends.' : `Nothing to build: ${o.industry} industry makes trade goods (credits).`}</p>}
              {o.bought ? <p className="note ok">Paid for: it is finished when the turn ends.</p> : null}
              <div className="two">
                {o.buy ? <button className="btn pri" disabled={!o.buy.can} onClick={() => setAsk({ text: `Buy ${o.queue[0].name} for ${o.buy!.cost} credits? It is finished when the turn ends.`, yes: 'Buy', action: { a: 'buy', cell } })}>Buy &middot; {o.buy.cost.toLocaleString('en-US')} cr</button> : null}
                <button className="btn" aria-expanded={adding} disabled={!adding && o.queue.length >= o.queueMax} onClick={() => setAdding(!adding)}>{adding ? 'Done adding' : o.queue.length >= o.queueMax ? 'Queue full' : '+ Add item'}</button>
              </div>
              {adding && o.queue.length < o.queueMax ? <Options options={o.options} onPick={b => act({ a: 'queueAdd', cell, item: b.key })} /> : null}
            </div>
            <div className="panel" data-testid="buildings">
              <h2>Buildings <em>energy {Math.min(o.demand, o.energy)} of {o.energy}</em></h2>
              {o.buildings.map(b => (
                <div className="kv" key={b.item}>
                  <span><span className="block">{b.name}</span><span className="note block">{b.energy ? `${b.energy} energy` : 'no energy needed'}{b.yard ? '' : ` · ${b.detail}`}</span></span>
                  {b.energy ? <button className={`btn ${b.off ? 'off' : b.powered ? 'on' : ''}`} aria-pressed={!b.off} aria-label={`${b.name}: ${b.off ? 'off' : b.powered ? 'on' : 'no power'}`}
                    onClick={() => b.yard && !b.off ? setAsk({ text: 'Switch off the shipyard? Ships that depend on it for supply range can be stranded.', yes: 'Switch off', action: { a: 'switch', cell, item: b.item, on: false } }) : act({ a: 'switch', cell, item: b.item, on: b.off })}>
                    {b.off ? '○ Off' : b.powered ? '✓ On' : '! No power'}</button> : <span className="chip">always on</span>}
                  <button className="btn" aria-label={`Scrap ${b.name}`} onClick={() => setAsk({ text: `Scrap ${b.name}? You get ${b.scrap.toLocaleString('en-US')} credits and it is gone.`, yes: 'Scrap', action: { a: 'demolish', cell, item: b.item } })}>Scrap</button>
                </div>
              ))}
              {o.batteries.built ? <div className="kv"><span>Orbital batteries</span><b>{o.batteries.powered} of {o.batteries.built} powered</b>
                <button className="btn" aria-label="Scrap an orbital battery" onClick={() => setAsk({ text: `Scrap one orbital battery? You get ${o.batteries.scrap!.toLocaleString('en-US')} credits.`, yes: 'Scrap', action: { a: 'demolish', cell, item: o.batteries.item } })}>Scrap</button></div> : null}
              {o.facilities.filter(x => x.count).map(x => <div className="kv" key={x.c}>
                <span><span className="block">{x.name}</span><span className="note block">{x.count} built</span></span>
                <button className="btn" aria-label={`Scrap one ${x.name}`} onClick={() => setAsk({ text: `Scrap one ${x.name}? You get ${x.scrap.toLocaleString('en-US')} credits.`, yes: 'Scrap', action: { a: 'demolish', cell, fac: x.c } })}>Scrap one</button></div>)}
              {o.buildings.length || o.batteries.built ? null : <p className="dim">None yet.</p>}
            </div>
          </div>
        </div> : null}
      </div>
      {ask ? <Confirm text={ask.text} yes={ask.yes} onNo={() => setAsk(null)} onYes={() => { act(ask.action); setAsk(null); }} /> : null}
    </Screen>
  );
}

const skin = () => /skin-(\w+)/.exec(document.querySelector('[data-testid=game]')?.className ?? '')?.[1] ?? 'fed';
const heroNow = () => Math.round(innerWidth >= 900 && innerHeight >= 600 ? Math.min(230, innerWidth * .19) : Math.min(150, innerWidth * .36, innerHeight * .26));

function Options({ options, onPick }: { options: BuildOption[]; onPick: (b: BuildOption) => void }) {
  const groups = [...new Set(options.map(o => o.group))];
  return (
    <div className="options" data-testid="options">
      {groups.map(g => (
        <div key={g}>
          <h3 className="group">{g}</h3>
          {options.filter(o => o.group === g).map(o => (
            <button className="option" key={JSON.stringify(o.key)} onClick={() => onPick(o)}>
              {o.art && shipUrl(o.art) ? <img src={shipUrl(o.art)} alt="" width={44} height={30} /> : null}
              <span className="grow"><b className="block">{o.name}</b><span className="note block">{o.detail}</span></span>
              <span className="cost"><b className="block">{turns(o.turns)}</b><span className="note">{o.cost.toLocaleString('en-US')} ind.</span></span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
