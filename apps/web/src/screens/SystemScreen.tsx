// The Solar System screen (docs/mocks/modern/system-*): planets, population and food, workers, the build queue,
// buildings and the governor.
import { useState } from 'react';
import { client, useQuery } from '../client.ts';
import { shipUrl } from '../art.ts';
import { Screen, Confirm, planetArt, turns, signed, cap } from './common.tsx';
import type { Action, BuildOption, PlanetView, SystemDetail } from '../../../../packages/worker/src/protocol.ts';

const ICONS = ['✿', '⚒', '⚡', '⚛', '◉'];
const RATING: Record<string, [string, string]> = { Ideal: ['✓', 'ok'], Comfortable: ['✓', 'ok'], Marginal: ['▲', 'warn'], Hostile: ['✕', 'bad'], Uninhabitable: ['✕', 'bad'] };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const SIZE: Record<string, number> = { tiny: 36, small: 46, medium: 60, large: 78, huge: 96 };

/** A gas giant or a belt has no size worth naming apart from what it is. */
export const kind = (p: PlanetView) => p.type === 'gas giant' || p.type === 'asteroids' ? cap(p.type) : `${cap(p.size)} ${p.type}`;

function Planet({ p, k }: { p: PlanetView; k: number }) {
  const [mark, color] = RATING[p.rating] ?? ['', ''];
  const size = p.type === 'gas giant' ? 100 : SIZE[p.size] ?? 60;
  return (
    <figure className="planet">
      <span className="orbit-slot"><span className="orb" style={{ width: size, height: size, backgroundImage: `url("${planetArt(p.type)}")` }} />{p.moons ? <i className="moons" aria-label={`${p.moons} moons`}>{'●'.repeat(Math.min(p.moons, 4))}</i> : null}</span>
      <figcaption>
        <b>{ROMAN[k]} &middot; <span className={color}><span aria-hidden="true">{mark} </span>{p.rating}</span></b>
        <span>{kind(p)}</span>
        {p.terraformed ? <span className="warn">Terraforming {p.terraformed}%</span> : p.terraformable ? <span className="chip" title="Can be terraformed">T&middot; terraform</span> : null}
      </figcaption>
    </figure>
  );
}

export function SystemScreen({ cell, rev, onClose }: { cell: number; rev: number; onClose: () => void }) {
  const s = useQuery<SystemDetail | null>({ q: 'system', cell }, rev);
  const [adding, setAdding] = useState(false);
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
  const stage = (
    <div className="stage3">
      <div className="sun" aria-hidden="true" />
      <div className="planets">{s.planets.map((p, k) => <Planet key={k} p={p} k={k} />)}</div>
      {s.planets.length ? null : <p className="dim">No planets known.</p>}
    </div>
  );
  return (
    <Screen id="system" title={s.name} sub={[s.capital ? 'Capital' : '', s.star ? `${s.star} star` : '', s.owner ? (s.mine ? '' : `held by the ${s.owner}`) : s.vis ? 'unclaimed' : '', s.vis === 1 ? 'as last seen' : '', s.bonuses.join(', ')].filter(Boolean).join(' · ')} onClose={onClose}>
      {error ? <p className="alert bad" role="alert">{error}</p> : null}
      <div className={`sys ${o ? 'mine' : ''}`}>
        {stage}
        {o ? <div className="sys-cols">
          <div className="col">
            <div className="tiles">
              <div className="tile">Population<b>{o.pop}<small>/{o.max}</small></b><span className={o.growth < 0 ? 'bad' : 'ok'}>{o.growth < 0 ? 'starving' : `${signed(o.growth)} a turn`}</span></div>
              <div className="tile">Morale<b aria-hidden="true">{o.moraleEffect > 0 ? '▲' : o.moraleEffect < 0 ? '▼' : '◆'}</b><span>{o.morale} {o.moraleEffect ? `${signed(o.moraleEffect)}%` : ''}</span></div>
              <div className="tile">Food<b className={o.food < 0 ? 'bad' : 'ok'}>{signed(o.food)}</b><span>{o.food < 0 ? `short · ${o.stored} stored` : 'surplus'}</span></div>
            </div>
            {o.causes.length ? <p className="note">Morale last turn: {o.causes.map(([k, v]) => `${k.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()} ${signed(v)}`).join(', ')}</p> : null}
            <div className="panel" data-testid="workers">
              <h2>Workers <em>{o.idle} idle</em></h2>
              {notice('workers')}
              {o.facilities.map(f => (
                <div className="work" key={f.c}>
                  <span className="gold ico" aria-hidden="true">{ICONS[f.c]}</span>
                  <div className="grow"><b>{f.label} <span className="gold">{f.output}</span></b>
                    <span className="pips" aria-hidden="true">{Array.from({ length: Math.min(f.count, 16) }, (_, i) => <i key={i} className={i < f.workers ? 'on' : ''} />)}</span>
                    <span className="note block">{f.name} &middot; {Math.min(f.workers, f.count)} of {f.count} staffed</span></div>
                  <button className="btn round" aria-label={`Fewer ${f.label} workers`} disabled={!f.workers} onClick={() => act({ a: 'worker', cell, facility: f.c, delta: -1 })}>&minus;</button>
                  <b className="count">{f.workers}</b>
                  <button className="btn round" aria-label={`More ${f.label} workers`} disabled={!o.idle || f.workers >= f.count} onClick={() => act({ a: 'worker', cell, facility: f.c, delta: 1 })}>+</button>
                </div>
              ))}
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
