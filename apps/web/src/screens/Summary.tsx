// The Summary: this turn's events, where the player stands with everyone, and their systems.
import { useState } from 'react';
import { useQuery } from '../client.ts';
import { insigniaUrl } from '../art.ts';
import { Screen, turns } from './common.tsx';
import { Events as Log } from './Diplomacy.tsx';
import type { Overview, SummaryView } from '../../../../packages/worker/src/protocol.ts';

const TABS = ['Events', 'Relationships', 'Systems'] as const;

export function Summary({ rev, onClose, onShow, onOpen, onTalk }: { rev: number; onClose: () => void; onShow: (cell: number) => void; onOpen: (cell: number) => void; onTalk: (id: number) => void }) {
  const data = useQuery<SummaryView>({ q: 'summary' }, rev);
  const systems = useQuery<Overview>({ q: 'overview' }, rev);
  const [tab, setTab] = useState<typeof TABS[number]>('Events');
  return (
    <Screen id="summary" title="Summary" onClose={onClose}>
      <div className="tabs" role="tablist">{TABS.map(t => <button key={t} role="tab" aria-selected={t === tab} className={`btn ${t === tab ? 'on' : ''}`} onClick={() => setTab(t)}>{t}</button>)}</div>
      {!data ? <p className="dim">Loading…</p> : tab === 'Events' ? <div className="rows">
        <div className="panel" data-testid="summary-events">
          <h2>This turn</h2>
          {data.events.map((e, i) => <div className="kv wraps" key={i}><span><small className="dim block">{e.cat}</small>{e.title}</span>
            {e.cell === null ? null : <button className="btn" aria-label={`Show ${e.title} on the map`} onClick={() => onShow(e.cell!)}>Show</button>}</div>)}
          {!data.events.length ? <p className="dim">A quiet turn.</p> : null}
        </div>
        <Log list={data.log} />
      </div> : tab === 'Relationships' ? <div className="rows">
        {data.relations.map(r => <button key={r.id} className="option contact" data-testid="relation" onClick={() => onTalk(r.id)}>
          <img className="ins" src={insigniaUrl(r.insignia)} alt="" width={36} height={36} />
          <span className="grow"><b className="block">{r.name} <small className="dim">{r.empire ? '' : 'minor race'}</small></b>
            {r.lines.map(line => <span key={line} className={`note block ${r.war ? 'bad' : ''}`}>{line}</span>)}
            <span className="note block dim">They are {r.word}.</span></span>
          <span className="gold" aria-hidden="true">&#8250;</span>
        </button>)}
        {!data.relations.length ? <p className="dim">You have met no one yet.</p> : null}
      </div> : <div className="rows">
        {systems?.rows.map(s => <button key={s.cell} className="option contact" data-testid="summary-system" onClick={() => onOpen(s.cell)}>
          <span className="grow"><b className="block">{s.name}{s.capital ? ' ★' : ''}</b>
            <span className="note block">Pop {s.pop}/{s.max} · {s.morale} · industry {s.industry} · research {s.research}</span>
            <span className="note block dim">{s.building}{s.turns === null ? '' : `, ${turns(s.turns)}`}</span></span>
          <span className="gold" aria-hidden="true">&#8250;</span>
        </button>)}
      </div>}
    </Screen>
  );
}
