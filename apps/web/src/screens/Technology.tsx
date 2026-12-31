// Technology (docs/mocks/modern/research-desktop): six fields with sliders and locks, and the two databases.
import { useEffect, useState } from 'react';
import { client, useQuery } from '../client.ts';
import { shipUrl } from '../art.ts';
import { Screen, turns, cap } from './common.tsx';
import type { FieldDb, ObjectDb, ResearchGoal, TechView } from '../../../../packages/worker/src/protocol.ts';

const ICONS = ['✿', '⚡', '⌨', '➤', '⚒', '✦'];
const COLORS = ['#6fe39a', '#ffd45e', '#b99bff', '#6cc4ff', '#ff9a5c', '#ff7b86'];

/** Sets one share; the unlocked others keep their proportions, and the six still add to 100. */
export function redistribute(shares: number[], locks: boolean[], i: number, value: number): number[] {
  const others = shares.map((_, k) => k).filter(k => k !== i && !locks[k]);
  const fixed = shares.reduce((a, v, k) => a + (k !== i && locks[k] ? v : 0), 0);
  if (!others.length) return shares;
  const mine = Math.max(0, Math.min(100 - fixed, Math.round(value))), left = 100 - fixed - mine;
  const had = others.reduce((a, k) => a + shares[k], 0);
  const exact = others.map(k => had ? shares[k] * left / had : left / others.length), whole = exact.map(Math.floor);
  const order = exact.map((v, j) => [v - whole[j], j]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let n = left - whole.reduce((a, b) => a + b, 0), j = 0; j < n; j++) whole[order[j][1]]++;
  const out = shares.slice();
  out[i] = mine;
  others.forEach((k, j) => { out[k] = whole[j]; });
  return out;
}

/** The unlocked fields share what the locked ones leave, to the point. */
function evenShares(now: number[], locks: boolean[]): number[] {
  const left = 100 - now.reduce((a, v, i) => a + (locks[i] ? v : 0), 0), free = locks.filter(x => !x).length;
  let n = 0;
  return now.map((v, i) => locks[i] ? v : Math.floor(left / free) + (n++ < left % free ? 1 : 0));
}

const TABS = ['Research', 'Field Database', 'Object Database'] as const;

export function Technology({ rev, onClose }: { rev: number; onClose: () => void }) {
  const [tab, setTab] = useState<typeof TABS[number]>('Research');
  return (
    <Screen id="technology" title="Technology" onClose={onClose}>
      <div className="tabs" role="tablist">{TABS.map(t => <button key={t} role="tab" aria-selected={t === tab} className={`btn ${t === tab ? 'on' : ''}`} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'Research' ? <Fields rev={rev} /> : tab === 'Field Database' ? <FieldDatabase rev={rev} /> : <ObjectDatabase rev={rev} />}
    </Screen>
  );
}

const few = (names: string[]) => names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ');

function Fields({ rev }: { rev: number }) {
  const data = useQuery<TechView>({ q: 'tech' }, rev);
  // what the slider shows while a finger is still on it
  const [draft, setDraft] = useState<number[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => { setDraft(null); }, [data]);
  if (!data) return <p className="dim">Loading…</p>;
  const locks = data.fields.map(f => f.locked), real = data.fields.map(f => f.share), shares = draft ?? real;
  const commit = (sliders: number[], l = locks) => void client.act({ a: 'sliders', sliders, locks: l });
  let from = 0;
  const ring = shares.map((v, i) => { const part = `${COLORS[i]} ${from}% ${from + v}%`; from += v; return part; }).join(',');
  return (
    <div className="tech">
      <Goals rev={rev} />
      <div className="panel alloc">
        <h2>Allocation</h2>
        <div className="ring" style={{ background: `conic-gradient(${ring})` }}><div><b>{data.points}</b><span className="dim">points per turn</span></div></div>
        <p className="note">Sliders always total 100%. A locked field keeps its share.</p>
        <button className="btn" onClick={() => commit(evenShares(real, locks))}>Split evenly</button>
      </div>
      {data.fields.map((f, i) => (
        <div className={`panel field-card ${open === i ? 'open' : ''}`} key={f.name} data-testid={`field-${i}`} style={{ borderColor: COLORS[i] }}>
          <div className="row between"><h3><span style={{ color: COLORS[i] }} aria-hidden="true">{ICONS[i]} </span>{f.name}</h3><span className="chip">Level {f.level} of {f.max}</span>
            <button className="btn detail" aria-expanded={open === i} aria-label={`${f.name} details`} onClick={() => setOpen(open === i ? null : i)}>{open === i ? '▲' : '▼'}</button></div>
          <span className="pips wide" aria-hidden="true">{Array.from({ length: f.max }, (_, k) => <i key={k} className={k < f.level ? 'on' : ''} style={k < f.level ? { background: COLORS[i], borderColor: COLORS[i] } : { borderColor: COLORS[i] }} />)}</span>
          <div className="row between next"><b>{f.next ?? 'Complete'}{f.next ? <span className="dim"> {f.progress}%</span> : null}</b><b>{f.next ? turns(f.turns) : ''}</b></div>
          <div className="note unlocks">{f.unlocks.length ? <div>Unlocks now: {few(f.unlocks)}</div> : null}{f.alsoNeeds.length ? <div className="dim">Also needs other fields: {few(f.alsoNeeds)}</div> : null}{f.next && !f.unlocks.length && !f.alsoNeeds.length ? 'Raises the field' : ''}</div>
          <div className="row slider">
            <button className="btn round" aria-label={`Less ${f.name}`} disabled={f.locked} onClick={() => commit(redistribute(real, locks, i, f.share - 5))}>&minus;</button>
            <input type="range" min={0} max={100} value={shares[i]} disabled={f.locked} aria-label={`${f.name} share`} style={{ accentColor: COLORS[i] }}
              onChange={e => setDraft(redistribute(real, locks, i, Number(e.target.value)))} onPointerUp={() => draft && commit(draft)} onTouchEnd={() => draft && commit(draft)} onPointerCancel={() => setDraft(null)} onKeyUp={() => draft && commit(draft)} />
            <b className="count">{shares[i]}%</b>
            <button className="btn round" aria-label={`More ${f.name}`} disabled={f.locked} onClick={() => commit(redistribute(real, locks, i, f.share + 5))}>+</button>
          </div>
          <button className={`btn lock ${f.locked ? 'on' : ''}`} aria-pressed={f.locked} aria-label={`Lock ${f.name}`} onClick={() => commit(real, locks.map((l, k) => k === i ? !l : l))}>{f.locked ? '🔒 Locked' : '🔓 Lock'}</button>
        </div>
      ))}
    </div>
  );
}

/** What the player wants next, instead of shares: the sliders follow and stay on it until it is reached. */
function Goals({ rev }: { rev: number }) {
  const goals = useQuery<ResearchGoal[]>({ q: 'goals' }, rev);
  const [open, setOpen] = useState(false);
  const active = goals?.find(g => g.active);
  return (
    <div className="panel goal-pick" data-testid="research-goals">
      <div className="row"><div className="grow"><h2>Research goal</h2>
        <p>{active ? <><b>{active.what}</b>{active.turns ? ` · about ${turns(active.turns)}` : ''}<span className="note block">Needs {active.needs}</span></> : 'None chosen: the shares below are yours.'}</p></div>
        <button className="btn pri" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : active ? 'Change goal' : 'Choose a goal'}</button></div>
      {open ? <>
        {goals?.map(g => (
          <button className={`option ${g.active ? 'on' : ''}`} key={g.key} data-goal={g.key} onClick={() => { void client.act({ a: 'goal', key: g.key }); setOpen(false); }}>
            <span className="grow"><b className="block">{g.category}: {g.what}</b><span className="note block">Needs {g.needs}</span></span>
            <b>{g.turns ? turns(g.turns) : ''}</b>
          </button>
        ))}
        {active ? <button className="btn" onClick={() => { void client.act({ a: 'goal', key: null }); setOpen(false); }}>No goal: I&apos;ll set the shares</button> : null}
      </> : null}
    </div>
  );
}

function FieldDatabase({ rev }: { rev: number }) {
  const data = useQuery<FieldDb>({ q: 'fieldDb' }, rev);
  const [field, setField] = useState(0);
  if (!data) return <p className="dim">Loading…</p>;
  const f = data[field];
  return (
    <div className="db" data-testid="field-db">
      <div className="pick" role="radiogroup" aria-label="Field">{data.map((d, i) => <button key={d.name} role="radio" aria-checked={i === field} className={`btn ${i === field ? 'on' : ''}`} onClick={() => setField(i)}>{ICONS[i]} {d.name}</button>)}</div>
      <div className="rows">
        {f.levels.map(l => (
          <div className={`panel ${l.level <= f.level ? 'known' : ''}`} key={l.level}>
            <h2>Level {l.level} <em>{l.level <= f.level ? '✓ Known' : `${l.away} level${l.away === 1 ? '' : 's'} away`} &middot; {l.cost.toLocaleString('en-US')} points</em></h2>
            <h3>{l.name}</h3>
            {l.text ? <p className="small">{l.text}</p> : null}
            {l.unlocks.length ? <p className="note">Unlocks {l.unlocks.join(', ')}</p> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function ObjectDatabase({ rev }: { rev: number }) {
  const data = useQuery<ObjectDb>({ q: 'objectDb' }, rev);
  const [at, setAt] = useState(0);
  if (!data) return <p className="dim">Loading…</p>;
  return (
    <div className="db" data-testid="object-db">
      <div className="pick" role="radiogroup" aria-label="Category">{data.map((c, i) => <button key={c.category} role="radio" aria-checked={i === at} className={`btn ${i === at ? 'on' : ''}`} onClick={() => setAt(i)}>{c.category} ({c.items.length})</button>)}</div>
      <div className="rows">
        {data[at].items.map(i => (
          <div className="kv obj" key={i.name}>
            {i.art && shipUrl(i.art) ? <img src={shipUrl(i.art)} alt="" width={52} height={36} /> : null}
            <span className="grow"><b className="block">{i.name}</b><span className="note block">{i.detail}</span><span className="note block">{i.needs.length ? `Needs ${i.needs.join(', ')}` : 'No requirements'}</span></span>
            <span className="cost"><b className="block">{i.cost.toLocaleString('en-US')}</b><span className={`note ${i.have ? 'ok' : ''}`}>{i.have ? `✓ ${cap('known')}` : 'research needed'}</span></span>
          </div>
        ))}
      </div>
    </div>
  );
}
