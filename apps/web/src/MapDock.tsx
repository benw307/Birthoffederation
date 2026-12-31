// The foot of the map on a phone held upright: the task forces waiting for orders, and the sector looked at, with
// its world, beside End turn.
import { insigniaUrl, shipUrl, worldArt, starUrl } from './art.ts';
import { Globe } from './Globe.tsx';
import { sectorName } from './panels.tsx';
import type { Game } from './client.ts';

export function IdleTiles({ game, onPick }: { game: Game; onPick: (id: number, cell: number) => void }) {
  const idle = [...game.fleets.values()].filter(f => f.mine && !f.mine.order && !f.mine.held);
  if (!idle.length) return null;
  return (
    <div className="tiles-row" data-testid="idle-forces" role="group" aria-label="Task forces waiting for orders">
      {idle.map(f => (
        <button key={f.id} className="tf" onClick={() => onPick(f.id, f.cell)}>
          <img src={shipUrl(f.art)} alt="" />
          <span><b>{f.mine!.ships[0]}{f.count > 1 ? ` +${f.count - 1}` : ''}</b><small>Idle at {sectorName(game, f.cell)}</small></span>
        </button>
      ))}
    </div>
  );
}

export function SectorCard({ game, cell, open, onToggle }: { game: Game; cell: number | null; open: boolean; onToggle: () => void }) {
  const s = cell === null ? undefined : game.systems.get(cell), mine = s?.mine;
  const owner = s && s.owner >= 0 ? game.powers.get(s.owner) : undefined;
  const name = cell === null ? 'Empire and task forces' : s?.vis === 0 ? 'Unexplored star' : sectorName(game, cell);
  const art = mine && s?.name ? worldArt(s.name, [{ type: mine.planet }], 0, cell!) : null;
  return (
    <button className="peek card-world" onClick={onToggle} aria-expanded={open}>
      {art ? <Globe className="edge" url={s!.name === 'Sol' ? worldArt('Sol', Array(10).fill({ type: mine!.planet }), 2).url : art.url} r={56} clouds={.4} cities atmosphere="#7fb8ff" rotation={.72} light={[.55, -.5, .6]} />
        : owner ? <img className="edge-ins" src={insigniaUrl(owner.insignia)} alt="" /> : s?.star ? <img className="edge-ins" src={starUrl('star4')} alt="" /> : null}
      <span className="grow">
        <b className="world-name">{name}</b>
        {mine ? <><span>{s!.pop} / {mine.max} people · <em className={mine.food < 0 ? 'bad' : 'ok'}>{mine.food >= 0 ? '+' : ''}{mine.food}</em> food</span><span className="dim">{mine.capital ? 'Capital · ' : ''}{mine.morale}</span></>
          : <span className="dim">{owner ? owner.short : s && s.vis ? 'Unclaimed' : 'Tap for what is known'}</span>}
      </span>
    </button>
  );
}
