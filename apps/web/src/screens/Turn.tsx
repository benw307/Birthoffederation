// The two sheets around End Turn: what still needs a decision (docs/mocks/endturn), and the turn report
// (docs/mocks/modern/digest-*).
import { client } from '../client.ts';
import { insigniaUrl, shipUrl } from '../art.ts';
import { signed } from './common.tsx';
import type { Game } from '../client.ts';
import type { Decision, EventView, TurnSummary } from '../../../../packages/worker/src/protocol.ts';

export function Decide({ turn, list, onGo, onEnd, onClose }: { turn: number; list: Decision[]; onGo: (d: Decision) => void; onEnd: () => void; onClose: () => void }) {
  const n = list.length;
  return (
    <div className="sheet decide" role="dialog" aria-label="Decisions" data-testid="decide">
      <div className="row"><div className="grow"><h3>{n} thing{n === 1 ? ' needs' : 's need'} a decision</h3><div className="small dim">Turn {turn}. Everything else runs on standing orders.</div></div>
        <button className="btn close" aria-label="Close" onClick={onClose}>&#10005;</button></div>
      {list.map(d => (
        <div className="decision" key={`${d.kind}${d.id}${d.cell}`} data-kind={d.kind} data-key={`${d.kind}:${d.id}:${d.cell}`} data-id={d.id}>
          <button className="option" onClick={() => onGo(d)} disabled={d.kind === 'proposal'}>
            {d.art && shipUrl(d.art) ? <img src={shipUrl(d.art)} alt="" width={52} height={36} /> : d.insignia ? <img className="ins" src={insigniaUrl(d.insignia)} alt="" width={40} height={40} /> : <span className="ico gold" aria-hidden="true">⚒</span>}
            <span className="grow"><b className="block">{d.title}</b><span className="note block">{d.sub}</span></span>
            {d.kind === 'proposal' ? null : <span className="gold" aria-hidden="true">&#8250;</span>}
          </button>
          {d.kind === 'fleet' ? <button className="btn" data-testid="hold" onClick={() => void client.act({ a: 'hold', fleet: d.id, on: true })}>Hold</button> : null}
          {d.kind === 'proposal' ? <><button className="btn pri" onClick={() => void client.act({ a: 'reply', id: d.id, accept: true })}>Accept</button><button className="btn" onClick={() => void client.act({ a: 'reply', id: d.id, accept: false })}>Refuse</button></> : null}
        </div>
      ))}
      {n ? <button className="btn pri big" onClick={() => onGo(list.find(d => d.kind !== 'proposal') ?? list[0])}>Go to first item</button> : <p className="dim">Nothing is waiting.</p>}
      <button className="btn big" onClick={onEnd} data-testid="end-anyway">{n ? 'End turn anyway' : 'End turn'}</button>
    </div>
  );
}

const CAT_ART: Record<string, string> = { Battles: '⚔', Colonies: '◍', Research: '⚛', Diplomacy: '✉', Intelligence: '◉', Events: '✦', Other: '•' };

export function TurnReport({ game, turn, events, summary, auto, onAuto, onShow, onOpen, onClose }: {
  game: Game; turn: number; events: EventView[]; summary: TurnSummary | null; auto: boolean; onAuto: (on: boolean) => void; onShow: (cell: number) => void; onOpen: (cell: number) => void; onClose: () => void;
}) {
  const me = game.powers.get(game.player)!;
  const order = ['Battles', 'Colonies', 'Research', 'Diplomacy', 'Intelligence', 'Events', 'Other'];
  const sorted = [...events].sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat));
  return (
    <section className="screen report" aria-label="Turn report" data-testid="turn-report">
      <header className="screen-head"><div className="grow"><h1>Turn {turn}</h1><div className="small dim">{events.length ? `${events.length} thing${events.length === 1 ? '' : 's'} changed` : 'A quiet turn'}</div></div>
        <button className="btn close" aria-label="Close" onClick={onClose}>&#10005;</button></header>
      <div className="screen-body">
        {summary ? <div className="tiles four">
          <div className="tile">Credits<b className={summary.credits < 0 ? 'bad' : 'ok'}>{signed(summary.credits)}</b></div>
          <div className="tile">Population<b>{signed(summary.population)}</b></div>
          <div className="tile">Systems<b>{signed(summary.systems)}</b></div>
          <div className="tile">Ships<b>{signed(summary.ships)}</b></div>
        </div> : null}
        <div className="cards">
          {sorted.map((e, i) => (
            <article className="panel story" key={i}>
              <div className={`banner ${e.cat.toLowerCase()}`} aria-hidden="true"><img className="ins" src={insigniaUrl(me.insignia)} alt="" width={40} height={40} /><span>{CAT_ART[e.cat] ?? '•'}</span></div>
              <div className="row between"><span className="kicker">{e.cat}</span><span className="small dim">{i + 1} of {sorted.length}</span></div>
              <h3>{e.title}</h3>
              {e.cell === null ? null : <div className="two">
                {e.open ? <button className="btn" onClick={() => onOpen(e.cell!)}>Open system</button> : null}
                <button className="btn" onClick={() => onShow(e.cell!)}>&#8982; Show on map</button>
              </div>}
            </article>
          ))}
        </div>
      </div>
      <footer className="screen-foot">
        <label className="check"><input type="checkbox" checked={auto} onChange={() => onAuto(!auto)} />Show after each turn</label>
        <button className="btn pri big" onClick={onClose}>Continue to map</button>
      </footer>
    </section>
  );
}
