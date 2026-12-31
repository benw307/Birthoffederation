// The two sheets around End Turn: what still needs a decision (docs/mocks/endturn), and the turn report
// (docs/mocks/modern/digest-*).
import { client, useQuery } from '../client.ts';
import { BriefCards } from './Advice.tsx';
import type { OnAct } from './Advice.tsx';
import { useState } from 'react';
import { insigniaUrl, shipUrl } from '../art.ts';
import { signed } from './common.tsx';
import type { Game } from '../client.ts';
import type { Brief, Decision, EventView, Standing, TurnSummary } from '../../../../packages/worker/src/protocol.ts';

export function Decide({ turn, list, rev, onGo, onAct, onEnd, onClose }: { turn: number; list: Decision[]; rev: number; onGo: (d: Decision) => void; onAct: OnAct; onEnd: () => void; onClose: () => void }) {
  const n = list.length;
  const urgent = (useQuery<Brief[]>({ q: 'brief' }, rev) ?? []).filter(b => b.level === 'urgent');
  return (
    <div className="sheet decide" role="dialog" aria-label="Decisions" data-testid="decide">
      <div className="row"><div className="grow"><h3>{n} thing{n === 1 ? ' needs' : 's need'} a decision</h3><div className="small dim">Turn {turn}. Everything else runs on standing orders.</div></div>
        <button className="btn close" aria-label="Close" onClick={onClose}>&#10005;</button></div>
      <BriefCards items={urgent} onAct={onAct} />
      {list.map(d => <DecisionRow key={`${d.kind}${d.id}${d.cell}`} d={d} onGo={onGo} onTalk={() => onAct({ label: 'Diplomacy', do: 'screen', screen: 'diplomacy' })} />)}
      <HoldAll list={list} />
      {n ? <button className="btn pri big" onClick={() => onGo(list.find(d => d.kind !== 'proposal') ?? list[0])}>Go to first item</button> : <p className="dim">Nothing is waiting.</p>}
      <button className="btn big" onClick={onEnd} data-testid="end-anyway">{n ? 'End turn anyway' : 'End turn'}</button>
    </div>
  );
}

function DecisionRow({ d, onGo, onTalk }: { d: Decision; onGo: (d: Decision) => void; onTalk?: () => void }) {
  return (
        <div className="decision" data-kind={d.kind} data-key={`${d.kind}:${d.id}:${d.cell}`} data-id={d.id}>
          <button className="option" onClick={() => onGo(d)} disabled={d.kind === 'proposal'}>
            {d.art && shipUrl(d.art) ? <img src={shipUrl(d.art)} alt="" width={52} height={36} /> : d.insignia ? <img className="ins" src={insigniaUrl(d.insignia)} alt="" width={40} height={40} /> : <span className="ico gold" aria-hidden="true">⚒</span>}
            <span className="grow"><b className="block">{d.title}</b><span className="note block">{d.sub}</span></span>
            {d.kind === 'proposal' ? null : <span className="gold" aria-hidden="true">&#8250;</span>}
          </button>
          {d.kind === 'system' && d.cell !== null ? <button className="btn" data-testid="let-governor" onClick={() => void client.act({ a: 'focus', cell: d.cell!, focus: 'industry' })}>Let the governor choose</button> : null}
          {d.kind === 'fleet' ? <button className="btn" data-testid="hold" onClick={() => void client.act({ a: 'hold', fleet: d.id, on: true })}>Hold</button> : null}
          {d.kind === 'proposal' && onTalk ? <button className="btn" onClick={onTalk}>Diplomacy</button> : null}
          {d.kind === 'proposal' ? <><button className="btn pri" onClick={() => void client.act({ a: 'reply', id: d.id, accept: true })}>Accept</button><button className="btn" onClick={() => void client.act({ a: 'reply', id: d.id, accept: false })}>Refuse</button></> : null}
        </div>
  );
}

/** Tells every idle task force to stay where it is, in one tap. */
function HoldAll({ list }: { list: Decision[] }) {
  const idle = list.filter(d => d.kind === 'fleet');
  if (idle.length < 2) return null;
  return <button className="btn big" data-testid="hold-all" onClick={() => { for (const d of idle) void client.act({ a: 'hold', fleet: d.id, on: true }); }}>Hold all {idle.length} idle task forces</button>;
}

const CAT_ART: Record<string, string> = { Battles: '⚔', Colonies: '◍', Research: '⚛', Diplomacy: '✉', Intelligence: '◉', Events: '✦', Other: '•' };

/** The briefing after a turn: what is urgent, what is new, what waits for the player, then the routine. */
export function TurnReport({ game, turn, events, summary, decisions, rev, auto, onAuto, onShow, onOpen, onAct, onGo, onClose }: {
  game: Game; turn: number; events: EventView[]; summary: TurnSummary | null; decisions: Decision[]; rev: number; auto: boolean;
  onAuto: (on: boolean) => void; onShow: (cell: number) => void; onOpen: (cell: number) => void; onAct: OnAct; onGo: (d: Decision) => void; onClose: () => void;
}) {
  const me = game.powers.get(game.player)!;
  const brief = useQuery<Brief[]>({ q: 'brief' }, rev);
  const standing = useQuery<Standing>({ q: 'standing' }, rev);
  const [routine, setRoutine] = useState(false);
  const urgent = brief?.filter(b => b.level === 'urgent') ?? [], news = brief?.filter(b => b.level === 'news') ?? [];
  // research, random events and treaties are told above, with what they mean
  const order = ['Battles', 'Colonies', 'Intelligence', 'Diplomacy', 'Other'];
  const rest = events.filter(e => order.includes(e.cat) && !(e.cat === 'Diplomacy' && /War declared|treaty expired/.test(e.title))).sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat));
  // battles and new colonies are news in themselves
  const fresh = rest.filter(e => e.cat === 'Battles' || / colonized$/.test(e.title)), usual = rest.filter(e => !fresh.includes(e));
  const line = (e: EventView, i: number) => (
    <article className="panel story" key={i}>
      <div className={`banner ${e.cat.toLowerCase()}`} aria-hidden="true"><img className="ins" src={insigniaUrl(me.insignia)} alt="" width={40} height={40} /><span>{CAT_ART[e.cat] ?? '•'}</span></div>
      <span className="kicker">{e.cat}</span>
      <h3>{e.title}</h3>
      {e.cell === null ? null : <div className="two">
        {e.open ? <button className="btn" onClick={() => onOpen(e.cell!)}>Open system</button> : null}
        <button className="btn" onClick={() => onShow(e.cell!)}>&#8982; Show on map</button>
      </div>}
    </article>
  );
  return (
    <section className="screen report" aria-label="Turn report" data-testid="turn-report">
      <header className="screen-head"><div className="grow"><h1>Turn {turn}</h1><div className="small dim">{standing?.headline ?? ''}</div></div>
        <button className="btn close" aria-label="Close" onClick={onClose}>&#10005;</button></header>
      <div className="screen-body">
        {summary ? <div className="tiles four">
          <div className="tile">Credits<b className={summary.credits < 0 ? 'bad' : 'ok'}>{signed(summary.credits)}</b></div>
          <div className="tile">Population<b>{signed(summary.population)}</b></div>
          <div className="tile">Systems<b>{signed(summary.systems)}</b></div>
          <div className="tile">Ships<b>{signed(summary.ships)}</b></div>
        </div> : null}
        <div className="cards">
          <BriefCards items={[...urgent, ...news]} onAct={onAct} />
          {fresh.map(line)}
        </div>
        {brief && !urgent.length && !news.length && !fresh.length && !decisions.length ? <p className="dim">A quiet turn: nothing needs you.</p> : null}
        {decisions.length ? <><h2>Waiting for you</h2>{decisions.map(d => <DecisionRow key={`${d.kind}${d.id}${d.cell}`} d={d} onGo={onGo} onTalk={() => onAct({ label: 'Diplomacy', do: 'screen', screen: 'diplomacy' })} />)}<HoldAll list={decisions} /></> : null}
        {usual.length ? <button className="btn" aria-expanded={routine} onClick={() => setRoutine(!routine)}>{routine ? 'Hide' : 'Show'} routine news ({usual.length})</button> : null}
        {routine ? <div className="cards">{usual.map(line)}</div> : null}
      </div>
      <footer className="screen-foot">
        <label className="check"><input type="checkbox" checked={auto} onChange={() => onAuto(!auto)} />Show after each turn</label>
        <button className="btn pri big" onClick={onClose}>Continue to map</button>
      </footer>
    </section>
  );
}
