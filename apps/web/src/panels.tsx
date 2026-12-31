// The panels beside or below the map: the selected sector, the empire, task forces and the turn's changes.
import { insigniaUrl, shipUrl, worldArt } from './art.ts';
import { Globe } from './Globe.tsx';
import { ORDERS } from './screens/TaskForces.tsx';
import type { Game } from './client.ts';
import type { EventView, FleetView } from '../../../packages/worker/src/protocol.ts';

export const sectorName = (g: Game, cell: number) => g.systems.get(cell)?.name ?? `Sector ${cell % g.w + 1}-${Math.floor(cell / g.w) + 1}`;
const ships = (n: number) => `${n} ship${n === 1 ? '' : 's'}`;

export function SectorPanel({ game, cell, onSystem, onForce, onTalk }: { game: Game; cell: number | null; onSystem: (cell: number) => void; onForce: (id: number, cell: number) => void; onTalk?: (id: number) => void }) {
  if (cell === null) return <div className="panel"><h2>Selected sector</h2><p className="dim">Tap the map to look at a sector.</p></div>;
  const s = game.systems.get(cell), fleets = [...game.fleets.values()].filter(f => f.cell === cell);
  const owner = s && s.owner >= 0 ? game.powers.get(s.owner) : undefined;
  const mine = s?.mine;
  const vis = game.cells[cell];
  return (
    <div className="panel" data-testid="sector-panel">
      <h2>{s ? 'Selected system' : 'Selected sector'} <em>{vis === 2 ? 'observed' : vis === 1 ? 'charted, last known' : 'unknown'}</em></h2>
      <div className="row hero">
        {mine && s!.name ? <Globe url={worldArt(s!.name, s!.name === 'Sol' ? Array(10).fill({ type: mine.planet }) : [{ type: mine.planet }], s!.name === 'Sol' ? 2 : 0, cell).url} r={38} clouds={.4} cities atmosphere="#7fb8ff" rotation={.72} /> : owner ? <img className="ins" src={insigniaUrl(owner.insignia)} alt="" width={44} height={44} /> : null}
        <div>
          <h3 className="world-name">{s && s.vis === 0 ? 'Unexplored star' : sectorName(game, cell)}</h3>
          <div className="small dim">
            {s && s.vis ? <>{mine?.capital ? 'Capital · ' : ''}{(s.star ?? '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()} star{mine ? <><br />{mine.planets} planets</> : null}</> : s ? 'Nothing is known about it.' : 'No star.'}
          </div>
        </div>
      </div>
      {s && s.vis && owner && !mine ? <div className="kv"><span>Held by</span><b>{owner.name}</b></div> : null}
      {s && s.vis && !owner ? <div className="kv"><span>Held by</span><b>No one</b></div> : null}
      {s?.pop && !mine ? <div className="kv"><span>Population</span><b>{s.pop}</b></div> : null}
      {mine ? <>
        <div className="kv"><span>Population</span><b>{s!.pop} / {mine.max}</b></div>
        <div className="kv"><span>Morale</span><b>{mine.morale}</b></div>
        <div className="kv"><span>Food surplus</span><b className={mine.food < 0 ? 'bad' : 'ok'}>{mine.food >= 0 ? '+' : ''}{mine.food}</b></div>
        <div className="kv"><span>{mine.building}</span><b>{mine.turns === null ? '' : `${mine.turns} turn${mine.turns === 1 ? '' : 's'}`}</b></div>
        {mine.turns === null ? null : <div className="bar gold"><i style={{ width: `${mine.progress}%` }} /></div>}
      </> : null}
      {s?.bonuses?.length ? <div className="kv"><span>Found here</span><b>{s.bonuses.map(b => b.replace(/([a-z])([A-Z])/g, '$1 $2')).join(', ')}</b></div> : null}
      {fleets.map(f => f.mine ? <FleetRow key={f.id} game={game} f={f} onPick={onForce} /> : (
        <div className="kv" key={f.id}>
          <span><img className="ins" src={insigniaUrl(game.powers.get(f.owner)!.insignia)} alt="" width={20} height={20} /> {game.powers.get(f.owner)!.short}{f.cloak ? ' (cloaked)' : ''}</span>
          <b>{ships(f.count)}</b>
        </div>
      ))}
      {s && s.vis ? <div className="two"><button className="btn" data-testid="open-system" onClick={() => onSystem(cell)}>Open system</button></div> : null}
      {onTalk ? [...new Set([...s && s.vis && s.owner >= 0 ? [s.owner] : [], ...fleets.map(f => f.owner)])].filter(p => p !== game.player).map(p =>
        <button className="btn" key={p} data-testid="talk" onClick={() => onTalk(p)}>Talk to the {game.powers.get(p)!.short} · war or peace</button>) : null}
    </div>
  );
}

export function EmpirePanel({ game }: { game: Game }) {
  const e = game.empire, short = e.dilithium.supply < e.dilithium.used;
  return (
    <div className="panel" data-testid="empire-info">
      <h2>Empire Info</h2>
      <div className="kv"><span>Credits</span><b>{e.credits.toLocaleString('en-US')}</b></div>
      <div className="kv"><span>Credits per turn</span><b className={e.perTurn < 0 ? 'bad' : 'ok'}>{e.perTurn >= 0 ? '+' : ''}{e.perTurn.toLocaleString('en-US')}</b></div>
      <div className="kv"><span>Dilithium</span><b className={short ? 'bad' : ''}>{e.dilithium.used} of {e.dilithium.supply} in use{short ? ' · short' : ''}</b></div>
      <div className="kv"><span>Events this turn</span><b>{e.events}</b></div>
      <div className="kv wraps"><span>{e.build ? `${e.build.system}: ${e.build.item}` : 'Nothing being built'}</span><b>{e.build?.turns ? `${e.build.turns} turn${e.build.turns === 1 ? '' : 's'}` : ''}</b></div>
    </div>
  );
}

export function FleetsPanel({ game, onPick }: { game: Game; onPick: (id: number, cell: number) => void }) {
  const mine = [...game.fleets.values()].filter(f => f.mine);
  const idle = mine.filter(f => !f.mine!.order && !f.mine!.held).length;
  return (
    <div className="panel">
      <h2>Task forces <em>{idle} idle</em></h2>
      {mine.length ? mine.map(f => <FleetRow key={f.id} game={game} f={f} onPick={onPick} />) : <p className="dim">None yet.</p>}
    </div>
  );
}
function FleetRow({ game, f, onPick }: { game: Game; f: FleetView; onPick: (id: number, cell: number) => void }) {
  const names = [...new Set(f.mine!.ships)].join(', ');
  return (
    <button className="kv fleet" data-testid="fleet-row" data-force={f.id} data-ships={names} onClick={() => onPick(f.id, f.cell)}>
      <img src={shipUrl(f.art)} alt="" width={52} height={36} />
      <span className="grow">{names}{f.count > 1 ? ` (${f.count})` : ''}<small className="dim block">{f.mine!.name} · {sectorName(game, f.cell)}</small></span>
      <span className={`chip ${f.mine!.order || f.mine!.held ? '' : 'warn'}`}>{f.mine!.order ? ORDERS[f.mine!.order] ?? f.mine!.order : f.mine!.held ? 'Holding' : <><span aria-hidden="true">&#9679;</span> Idle</>}</span>
    </button>
  );
}

/** The changes of the last turn, played back one at a time on the map (the modern mocks' replay strip). */
export function Replay({ game, events, at, playing, canPlay, wide, onAt, onPlay, onHide }: {
  game: Game; events: EventView[]; at: number; playing: boolean; canPlay: boolean; wide: boolean; onAt: (i: number) => void; onPlay: () => void; onHide?: () => void;
}) {
  if (!events.length) return null;
  const current = events[Math.min(at, events.length - 1)];
  const icon = insigniaUrl(game.powers.get(game.player)!.insignia);
  // a window of three around the current one keeps the strip the same size on a busy turn
  const from = Math.max(0, Math.min(events.length - 3, at - 1));
  return (
    <div className="panel replay" data-testid="replay">
      <div className="row">
        {canPlay ? <button className="btn pri play" aria-label={playing ? 'Pause replay' : 'Play replay'} onClick={onPlay}>{playing ? '❚❚' : '▶'}</button> : null}
        <button className="btn play" aria-label="Previous change" disabled={at <= 0} onClick={() => onAt(at - 1)}>&#8249;</button>
        <div className="grow"><b>This turn</b><span className="dim"> {at + 1} of {events.length}</span></div>
        <button className="btn play" aria-label="Next change" disabled={at >= events.length - 1} onClick={() => onAt(at + 1)}>&#8250;</button>
        {onHide ? <button className="btn play" aria-label="Hide this turn's changes" onClick={onHide}>&#10005;</button> : null}
      </div>
      <div className="evs">
        {(wide ? events.slice(from, from + 3).map((e, i) => [e, from + i] as const) : [[current, at] as const]).map(([e, i]) => (
          <button key={i} className={`ev ${i === at ? 'cur' : ''}`} onClick={() => onAt(i)}>
            <img className="ins" src={icon} alt="" width={24} height={24} /><span><b>{i + 1}. {e.title}</b><span className="dim block">{e.cat}</span></span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Report({ events }: { events: EventView[] }) {
  const cats = [...new Set(events.map(e => e.cat))];
  return (
    <>
      {cats.map(cat => (
        <div className="panel" key={cat}>
          <h2>{cat} <em>{events.filter(e => e.cat === cat).length}</em></h2>
          {events.filter(e => e.cat === cat).map((e, i) => <div className="kv wraps" key={i}><span>{e.title}</span></div>)}
        </div>
      ))}
      {events.length ? null : <div className="panel"><h2>Turn report</h2><p className="dim">Nothing to report.</p></div>}
    </>
  );
}
