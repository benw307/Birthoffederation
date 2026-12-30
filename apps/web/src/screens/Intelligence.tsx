// Intelligence: how the points are split between security and work against each rival, what has been reported,
// and what is known of the other empires.
import { useEffect, useState } from 'react';
import { client, useQuery } from '../client.ts';
import { insigniaUrl } from '../art.ts';
import { Screen } from './common.tsx';
import { redistribute } from './Technology.tsx';
import type { Action, IntelRival, IntelView } from '../../../../packages/worker/src/protocol.ts';

const TABS = ['Operations', 'Report', 'Empire Status'] as const;

export function Intelligence({ rev, onClose }: { rev: number; onClose: () => void }) {
  const data = useQuery<IntelView>({ q: 'intel' }, rev);
  const [tab, setTab] = useState<typeof TABS[number]>('Operations');
  return (
    <Screen id="intelligence" title="Intelligence" sub={data ? `${data.points.toLocaleString('en-US')} points a turn` : ''} onClose={onClose}>
      <div className="tabs" role="tablist">{TABS.map(t => <button key={t} role="tab" aria-selected={t === tab} className={`btn ${t === tab ? 'on' : ''}`} onClick={() => setTab(t)}>{t}</button>)}</div>
      {!data ? <p className="dim">Loading…</p> : tab === 'Operations' ? <Operations data={data} /> : tab === 'Report' ? <Reports data={data} /> : <Status data={data} />}
    </Screen>
  );
}

function Operations({ data }: { data: IntelView }) {
  const [draft, setDraft] = useState<number[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { setDraft(null); }, [data]);
  // one list of shares: security first, then each rival's two
  const real = [data.security, ...data.rivals.flatMap(r => [r.espionage, r.sabotage])];
  const locks = [data.securityLock, ...data.rivals.flatMap(r => [r.espionageLock, r.sabotageLock])];
  // before anything is set, everything counts as security
  const total = real.reduce((a, b) => a + b, 0), base = total === 100 ? real : total ? redistribute(real, locks, 0, real[0]) : real.map((_, i) => i ? 0 : 100);
  const shares = draft ?? base;
  const send = (a: Action) => void client.act(a).then(e => setError(e ?? ''));
  const commit = (v: number[], l = locks) => send({
    a: 'intel', security: v[0], securityLock: l[0],
    ops: data.rivals.flatMap((r, i) => (['espionage', 'sabotage'] as const).map((mode, k) => ({ to: r.id, mode, weight: v[1 + 2 * i + k], lock: l[1 + 2 * i + k] })))
  });
  // with every other share locked at nothing, a change has nowhere to go
  const move = (i: number, value: number) => redistribute(base, locks, i, value);
  const slider = (i: number, label: string, name: string) => (
    <div className="share" key={name}>
      <div className="row between"><span>{label}</span><b className="count">{shares[i]}%</b></div>
      <div className="row slider">
        <button className="btn round" aria-label={`Less ${name}`} disabled={locks[i]} onClick={() => commit(move(i, base[i] - 5))}>&minus;</button>
        <input type="range" min={0} max={100} value={shares[i]} disabled={locks[i]} aria-label={`${name} share`} onChange={e => setDraft(move(i, Number(e.target.value)))}
          onPointerUp={() => draft && commit(draft)} onTouchEnd={() => draft && commit(draft)} onPointerCancel={() => setDraft(null)} onKeyUp={() => draft && commit(draft)} />
        <button className="btn round" aria-label={`More ${name}`} disabled={locks[i]} onClick={() => commit(move(i, base[i] + 5))}>+</button>
        <button className={`btn round ${locks[i] ? 'on' : ''}`} aria-pressed={locks[i]} aria-label={`Lock ${name}`} onClick={() => commit(base, locks.map((l, k) => k === i ? !l : l))}>{locks[i] ? '🔒' : '🔓'}</button>
      </div>
    </div>
  );
  const rival = (r: IntelRival, i: number) => (
    <div className="panel" key={r.id} data-testid="rival">
      <div className="row"><img className="ins" src={insigniaUrl(r.insignia)} alt="" width={36} height={36} />
        <div className="grow"><h2>{r.name}</h2><span className={`note ${r.war ? 'bad' : 'dim'}`}>{r.war ? 'At war' : `They are ${r.word} toward you`}</span></div></div>
      <div className="kv"><span>Chance each attempt succeeds</span><b data-testid="chance">{r.chance}%</b></div>
      {slider(1 + 2 * i, 'Espionage', `espionage against the ${r.name}`)}
      {slider(2 + 2 * i, 'Sabotage', `sabotage against the ${r.name}`)}
      <label className="field"><span>Agent specialty</span>
        <select value={r.specialty} aria-label={`Agent specialty against the ${r.name}`} onChange={e => send({ a: 'specialty', to: r.id, kind: e.target.value })}>
          {data.specialties.map(s => <option key={s} value={s}>{s}</option>)}</select></label>
      {r.training ? <p className="note">Training: {r.specialty} in {r.training} turn{r.training > 1 ? 's' : ''}; {r.current} until then.</p> : null}
    </div>
  );
  return (
    <div className="rows">
      {error ? <p className="alert bad" role="alert">{error}</p> : null}
      {data.frame ? <div className="panel" data-testid="frame">
        <h2>Lay the blame elsewhere?</h2>
        <p className="note">Your agents did great damage to the {data.frame.victim}. Name another empire to take the blame; they may not believe it.</p>
        <div className="acts">{data.frame.options.map(o => <button key={o.id} className="btn" onClick={() => send({ a: 'frame', blame: o.id })}>Blame the {o.name}</button>)}</div>
      </div> : null}
      <p className="note">Sliders always total 100%. A rival gets one attempt from you for each time your points outweigh their security, up to four.</p>
      <div className="panel">
        <h2>Internal security</h2>
        <p className="note">Guards you against every rival&apos;s agents.</p>
        {slider(0, 'Security', 'internal security')}
      </div>
      {data.rivals.map(rival)}
      {!data.rivals.length ? <p className="dim">You have met no other empire, so everything guards your own.</p> : null}
    </div>
  );
}

function Reports({ data }: { data: IntelView }) {
  return (
    <div className="rows">
      <div className="panel" data-testid="reports">
        <h2>Report <em>last 30</em></h2>
        {data.reports.map((r, i) => <div className="kv wraps" key={i}><span><b className={`block ${r.bad ? 'bad' : ''}`}>{r.text}</b>
          <small className="dim block">{r.ago <= 1 ? 'This turn' : `${r.ago - 1} turns ago`} · {r.dept} · {r.about}{r.from ? ` · ${r.from}` : ''}</small></span></div>)}
        {!data.reports.length ? <p className="dim">No reports yet. Give an espionage slider some points and end the turn.</p> : null}
      </div>
    </div>
  );
}

function Status({ data }: { data: IntelView }) {
  return (
    <div className="rows">
      <p className="note">Your own and your allies&apos; figures are current. Others&apos; are what your spies last learned; dark bars are unknown.</p>
      {data.status.map(e => <div className="panel" key={e.id} data-testid="status">
        <div className="row"><img className="ins" src={insigniaUrl(e.insignia)} alt="" width={32} height={32} /><h2>{e.name}{e.me ? ' (you)' : ''}</h2></div>
        {e.bars.map(b => <div className="statbar" key={b.label}>
          <div className="row between"><span>{b.label}</span><span className={b.pct === null ? 'dim' : ''}>{b.text}</span></div>
          <span className={`bar ${b.pct === null ? 'unknown' : ''}`}><i style={{ width: `${b.pct ?? 0}%` }} /></span>
        </div>)}
      </div>)}
    </div>
  );
}
