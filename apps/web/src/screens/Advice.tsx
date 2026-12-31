// What the game tells the player and offers to do about it: the briefing's cards, the standing against the
// victory condition, the first steps of a new game and the best uses of credits.
import { useState } from 'react';
import { client, useQuery } from '../client.ts';
import { insigniaUrl, shipUrl } from '../art.ts';
import { Screen, Confirm } from './common.tsx';
import type { Brief, BriefAct, CheatShips, FirstSteps, Spend, Standing } from '../../../../packages/worker/src/protocol.ts';

/** A briefing line's buttons. Those that change the game are done here; the rest are the map screen's to do. */
export type OnAct = (act: BriefAct) => void;

export function BriefCards({ items, onAct }: { items: Brief[]; onAct: OnAct }) {
  const [ask, setAsk] = useState<BriefAct | null>(null);
  const [error, setError] = useState('');
  const run = (a: BriefAct) => {
    if (a.do !== 'action') { onAct(a); return; }
    setError('');
    void client.act(a.action).then(e => setError(e ?? ''));
  };
  return (
    <>
      {error ? <p className="alert bad" role="alert">{error}</p> : null}
      {items.map(b => (
        <article className={`panel brief ${b.level}`} key={`${b.cat}${b.title}`} data-testid="brief" data-cat={b.cat}>
          <div className="kicker">{b.level === 'urgent' ? '! ' : ''}{b.cat}</div>
          <h3>{b.title}</h3>
          <p className="small">{b.detail}</p>
          {b.acts.length ? <div className="acts">{b.acts.map(a => <button key={a.label} className={`btn ${a.do === 'action' ? 'pri' : ''}`} onClick={() => a.do === 'action' && a.confirm ? setAsk(a) : run(a)}>{a.label}</button>)}</div> : null}
        </article>
      ))}
      {ask && ask.do === 'action' ? <Confirm text={ask.confirm!} yes="Buy" onNo={() => setAsk(null)} onYes={() => { run(ask); setAsk(null); }} /> : null}
    </>
  );
}

export function StandingSheet({ rev, onClose, onTalk }: { rev: number; onClose: () => void; onTalk?: (id: number) => void }) {
  const s = useQuery<Standing>({ q: 'standing' }, rev);
  return (
    <Screen id="standing" title="Standing" sub={s?.headline ?? ''} onClose={onClose}>
      {s ? <div className="standing">
        <div className="panel">
          <h2>How to win</h2>
          <p>{s.how}</p>
          <div className="kv"><span>Your score</span><b>{s.score.toLocaleString('en-US')}</b></div>
          {s.turnLimit ? <div className="kv"><span>Turn limit</span><b data-testid="turns-left">{Math.max(0, s.turnLimit - s.turn + 1)} turns left</b></div> : null}
          {s.bars.map(b => (
            <div key={b.label}>
              <div className="row between"><span>{b.label}</span><b>{b.now}% of {b.goal}%</b></div>
              <div className="bar gold"><i style={{ width: `${Math.min(100, Math.floor(b.now * 100 / b.goal))}%` }} /></div>
            </div>
          ))}
          <p className="note">{s.next}</p>
        </div>
        <div className="panel">
          <h2>Rivals <em>{s.met} met{s.unmet ? `, ${s.unmet} not yet` : ''}</em></h2>
          <div className="kv"><span>You</span><b>{s.systems} system{s.systems === 1 ? '' : 's'}</b></div>
          {s.rivals.map(r => <div className="kv" key={r.name}><span><img className="ins" src={insigniaUrl(r.insignia)} alt="" width={20} height={20} /> {r.name}<small className="dim block">{r.relation} · {r.word}{r.mortal ? ' · mortal enemy' : ''} · {r.systems} known</small></span>{onTalk && r.relation !== 'destroyed' ? <button className="btn" aria-label={`Talk to the ${r.name}`} onClick={() => onTalk(r.id)}>Talk</button> : null}</div>)}
          {s.rivals.length ? <p className="note">Only the systems your people have seen are counted.</p> : <p className="dim">You have met no other empire. Send scouts.</p>}
        </div>
        {s.history.length > 1 ? <div className="panel">
          <h2>Your share of the galaxy</h2>
          <table className="trend"><thead><tr><th>Turn</th><th>People</th><th>Systems</th></tr></thead>
            <tbody>{s.history.map(([t, p, n]) => <tr key={t}><td>{t}</td><td>{p}%</td><td>{n}%</td></tr>)}</tbody></table>
        </div> : null}
      </div> : <p className="dim">Loading…</p>}
    </Screen>
  );
}

export function StepsSheet({ rev, welcome, onAct, onClose }: { rev: number; welcome: boolean; onAct: OnAct; onClose: () => void }) {
  const s = useQuery<FirstSteps>({ q: 'steps' }, rev);
  const standing = useQuery<Standing>({ q: 'standing' }, rev);
  return (
    <div className="sheet steps" role="dialog" aria-label="First steps" data-testid="steps">
      <button className="btn" aria-label="Close" onClick={onClose}>&#10005;</button>
      <h2>{welcome ? 'Welcome, Commander' : 'First steps'}</h2>
      {s ? <>
        <p>{s.intro}</p>
        <p>{standing?.how}</p>
        {s.steps.map(x => (
          <div className={`panel step ${x.done ? 'done' : ''}`} key={x.key}>
            <div className="grow"><b>{x.done ? '✓ ' : ''}{x.label}</b><span className="note block">{x.hint}</span></div>
            {x.act && !x.done ? <button className="btn" aria-label={`${x.act.label}: ${x.label}`} onClick={() => onAct(x.act!)}>Show me</button> : null}
          </div>
        ))}
        <button className="btn pri big" data-testid="steps-close" onClick={onClose}>{welcome ? 'Start playing' : 'Back to the map'}</button>
        <button className="btn" onClick={() => { void client.act({ a: 'stepsOff' }); onClose(); }}>Don&apos;t show the first steps again</button>
      </> : <p className="dim">Loading…</p>}
    </div>
  );
}

const RESERVES = [0, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000], FIRST_RESERVE = 1000;

/** Lets governors put idle credits to work, keeping back what the player chooses. */
function GovernorSpending({ reserve, governed, set }: { reserve: number | null; governed: number; set: (amount: number | null) => void }) {
  return (
    <div className="panel" data-testid="governor-spending">
      <h2>Governor spending</h2>
      <label className="check"><input type="checkbox" checked={reserve !== null} onChange={() => set(reserve === null ? FIRST_RESERVE : null)} />Let governors finish builds with spare credits</label>
      {reserve !== null ? <label className="field"><span>Always keep</span>
        <select value={reserve} onChange={e => set(Number(e.target.value))} aria-label="Credits to keep">
          {[...new Set([...RESERVES, reserve])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n.toLocaleString('en-US')} credits</option>)}
        </select></label> : null}
      <p className="note">{reserve === null ? 'Off: only you spend credits.' : governed
        ? `When a turn ends, governors finish what they can with credits above this, cheapest first. ${governed} system${governed === 1 ? ' has' : 's have'} a governor.`
        : 'No system has a governor yet, so nothing will be bought. Turn one on in a system.'}</p>
    </div>
  );
}

export function Treasury({ rev, onClose, onOpen }: { rev: number; onClose: () => void; onOpen: (cell: number) => void }) {
  const t = useQuery<{ credits: number; spends: Spend[]; reserve: number | null; governed: number }>({ q: 'treasury' }, rev);
  const [ask, setAsk] = useState<Spend | null>(null);
  const [error, setError] = useState('');
  return (
    <Screen id="treasury" title="Treasury" sub={t ? `${t.credits.toLocaleString('en-US')} credits` : ''} onClose={onClose}>
      {error ? <p className="alert bad" role="alert">{error}</p> : null}
      <p className="note">The most useful first. Buying finishes something when the turn ends, and leaves a governor on.</p>
      <div className="rows">
        {t ? <GovernorSpending reserve={t.reserve} governed={t.governed} set={amount => { setError(''); void client.act({ a: 'reserve', amount }).then(e => setError(e ?? '')); }} /> : null}
        {t?.spends.map(s => (
          <div className="panel spend" key={`${s.cell}${s.title}`} data-testid="spend">
            <div className="grow"><b className="block">{s.title}</b><span className="note block">{s.detail}</span></div>
            <button className="btn" onClick={() => onOpen(s.cell)} aria-label={`Open ${s.system}`}>Open</button>
            <button className="btn pri" disabled={!s.can} onClick={() => setAsk(s)}>Buy · {s.cost.toLocaleString('en-US')} cr</button>
          </div>
        ))}
        {t && !t.spends.length ? <p className="dim">Nothing is waiting to be bought. Give your systems something to build.</p> : null}
      </div>
      {ask ? <Confirm text={`${ask.title} for ${ask.cost} credits? It is finished when the turn ends.`} yes="Buy" onNo={() => setAsk(null)} onYes={() => { setError(''); void client.act(ask.action).then(e => setError(e ?? '')); setAsk(null); }} /> : null}
    </Screen>
  );
}

const SHIP_COUNTS = [1, 5, 10, 25], MOST_SHIPS = 99;

/** For testing: ships out of nowhere, at once. `onShow` opens the first new task force. */
function Starships({ rev, onShow }: { rev: number; onShow: (cell: number) => void }) {
  const data = useQuery<CheatShips>({ q: 'cheatShips' }, rev);
  const [design, setDesign] = useState<number | null>(null);
  const [cellAt, setCell] = useState<number | null>(null);
  const [count, setCount] = useState(5);
  const [choosing, setChoosing] = useState(false);
  const [all, setAll] = useState(false);
  const [said, setSaid] = useState<{ text: string; cell?: number } | null>(null);
  if (!data) return null;
  const ship = data.designs.find(d => d.id === design) ?? data.designs.find(d => d.now && /Warship/.test(d.name)) ?? data.designs.find(d => d.now) ?? data.designs[0];
  const place = data.places.find(p => p.cell === cellAt) ?? data.places[0];
  if (!ship || !place) return <div className="panel"><h2>Starships</h2><p className="note">You need a system to put ships in.</p></div>;
  const most = Math.min(MOST_SHIPS, place.room), n = Math.min(count, most), ships = `${n} ship${n === 1 ? '' : 's'}`;
  const add = () => void client.act({ a: 'cheat', what: 'ships', design: ship.id, count: n, cell: place.cell })
    .then(error => setSaid(error ? { text: error } : { text: `${ships} added at ${place.name}.`, cell: place.cell }));
  const picture = (art: string) => shipUrl(art) ? <img src={shipUrl(art)} width={52} height={36} alt="" /> : null;
  return (
    <>
      {said ? (
        <div className="alert" role="status" data-testid="ships-added">
          <span className="grow">{said.text}</span>
          {said.cell !== undefined ? <button className="btn pri" onClick={() => onShow(said.cell!)}>Show them</button> : null}
        </div>
      ) : null}
      <div className="panel" data-testid="cheat-ships">
        <h2>Starships</h2>
        <button className="option" data-testid="ship-class" onClick={() => setChoosing(true)}>
          {picture(ship.art)}<span className="grow"><b className="block">{ship.name}</b><span className="note block">Tap to choose another class</span></span><span className="gold">›</span>
        </button>
        <div className="row between gap-v">
          <button className="btn round" aria-label="One ship fewer" disabled={n <= 1} onClick={() => setCount(n - 1)}>−</button>
          <b className="big-number" data-testid="ship-count">{n}</b>
          <button className="btn round" aria-label="One ship more" disabled={n >= most} onClick={() => setCount(n + 1)}>+</button>
        </div>
        <div className="acts">{SHIP_COUNTS.map(k => <button key={k} className={`btn ${k === n ? 'on' : ''}`} aria-pressed={k === n} disabled={k > most} onClick={() => setCount(k)}>{k}</button>)}</div>
        <label className="kv"><span>Where</span>
          <select className="btn" data-testid="ship-place" value={place.cell} onChange={x => setCell(Number(x.target.value))}>
            {data.places.map(p => <option key={p.cell} value={p.cell}>{p.name}{p.home ? ' (home)' : ''}</option>)}
          </select>
        </label>
        {most ? null : <p className="note">No room there: every task force is full.</p>}
        <button className="btn pri big wide" data-testid="add-cheat-ships" disabled={!most} onClick={add}>Add {ships} at {place.name}</button>
      </div>
      {choosing ? (
        <div className="veil" onClick={() => setChoosing(false)}>
          <div className="panel ask pick" role="dialog" aria-label="Which ship?" onClick={x => x.stopPropagation()}>
            <h2>Which ship?</h2>
            <div className="two">
              <button className={`btn ${all ? '' : 'on'}`} aria-pressed={!all} onClick={() => setAll(false)}>You can build now</button>
              <button className={`btn ${all ? 'on' : ''}`} aria-pressed={all} onClick={() => setAll(true)}>All classes</button>
            </div>
            <div className="choices">
              {data.designs.filter(d => all || d.now).map(d => (
                <button key={d.id} className={`option ${d.id === ship.id ? 'picked' : ''}`} onClick={() => { setDesign(d.id); setChoosing(false); setSaid(null); }}>
                  {picture(d.art)}<span className="grow"><b className="block">{d.name}</b></span>
                </button>
              ))}
            </div>
            <button className="btn" onClick={() => setChoosing(false)}>Cancel</button>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** For testing: ships, more credits, or everything under way finished at the end of this turn. */
export function Cheats({ rev, credits, onClose, onShow }: { rev: number; credits: number; onClose: () => void; onShow: (cell: number) => void }) {
  const [said, setSaid] = useState('');
  const cheat = (what: 'credits' | 'build' | 'research', done: string, amount?: number) =>
    void client.act({ a: 'cheat', what, ...amount !== undefined && { amount } }).then(e => setSaid(e ?? done));
  return (
    <Screen id="cheats" title="Cheats" sub="For testing" onClose={onClose}>
      {said ? <p className="alert" role="status">{said}</p> : null}
      <Starships rev={rev} onShow={onShow} />
      <div className="panel">
        <h2>Credits <em>{credits.toLocaleString('en-US')}</em></h2>
        <div className="acts">{[1000, 10000, 100000].map(n => <button key={n} className="btn pri" onClick={() => cheat('credits', `${n.toLocaleString('en-US')} credits added.`, n)}>+{n.toLocaleString('en-US')}</button>)}</div>
      </div>
      <div className="panel">
        <h2>Construction</h2>
        <p className="note">The first item in every build queue is ready when you end the turn. A ship still needs a shipyard, and dilithium if it uses it.</p>
        <button className="btn pri" data-testid="cheat-build" onClick={() => cheat('build', 'Everything under construction finishes when you end the turn.')}>Finish all construction</button>
      </div>
      <div className="panel">
        <h2>Research</h2>
        <p className="note">Every field with a share of your research gains a level when you end the turn.</p>
        <button className="btn pri" data-testid="cheat-research" onClick={() => cheat('research', 'Every researched field gains a level when you end the turn.')}>Finish all research</button>
      </div>
    </Screen>
  );
}
