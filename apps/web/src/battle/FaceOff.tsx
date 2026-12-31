// The two sides face to face before a battle: each in its own half, with its ships and what it brings.
import { insigniaUrl, unitUrl } from '../art.ts';
import type { BattleFrame } from '../../../../packages/worker/src/protocol.ts';

type BattleSide = BattleFrame['sides'][number];

/** The biggest ship first and large, a few more behind it. */
function Ships({ side }: { side: BattleSide }) {
  const art: string[] = [];
  for (const g of side.groups) for (let i = 0; i < g.ships.length && art.length < 5; i++) { const url = unitUrl(g.art); if (url) art.push(url); }
  return <div className="hulls" aria-hidden="true">{art.map((url, i) => <img key={i} src={url} alt="" />)}</div>;
}

export function Half({ side, name, foe }: { side: BattleSide; name: string; foe: boolean }) {
  const groups = side.groups.filter(g => g.ships.length);
  return (
    <div className={`half ${foe ? 'theirs' : 'mine'}`}>
      <Ships side={side} />
      <div className="roll">
        <img className="ins" src={insigniaUrl(side.power.insignia)} alt="" width={44} height={44} />
        <h2>{name}</h2>
        {groups.map(g => <span key={g.i}>{g.cls} ×{g.ships.length}{g.cloaked ? ' (cloaked)' : ''}</span>)}
        {side.groups.length ? null : <span className="dim">Nothing in sight</span>}
      </div>
    </div>
  );
}
