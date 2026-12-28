// The view from above, drawn without WebGL: the same places as the 3D view, a circle under the ships on the left
// and a square under those on the right.
import { RINGS, leftSide } from './layout.ts';
import type { Layout, Marks } from './layout.ts';
import type { BattleFx } from '../../../../packages/worker/src/protocol.ts';

export function Flat({ at, viewer, marks, fx, onPick }: { at: Layout; viewer: number; marks: Marks; fx: BattleFx[]; onPick: (ref: number) => void }) {
  const r = at.reach + 10, mine = leftSide(viewer);
  const ships = [...at.ships.values()];
  return (
    <svg className="flat" viewBox={`${-r} ${-r} ${2 * r} ${2 * r}`} role="img" aria-label="The battle from above" data-testid="flat-view">
      {RINGS.map(radius => <circle key={radius} r={radius} fill="none" stroke="#6f9be0" strokeOpacity=".3" strokeWidth=".5" />)}
      {fx.map((e, i) => {
        const a = at.ships.get(e.from), b = at.ships.get(e.to);
        return e.k === 'kill' || !a || !b ? null : <line key={i} x1={a.x} y1={a.z} x2={b.x} y2={b.z} stroke={a.side === mine ? '#a9d6ff' : '#ff9a6a'} strokeWidth=".4" strokeDasharray={e.k === 'torp' ? '1.5 1' : undefined} />;
      })}
      {ships.map(s => {
        const own = s.side === mine, color = own ? '#4ade80' : '#ff6b57', w = s.size, h = s.size * 167 / 200;
        return (
          <g key={s.ref} data-ref={s.ref} transform={`translate(${s.x} ${s.z})`} opacity={s.cloaked ? 0.4 : 1} onClick={() => onPick(s.ref)}>
            {own ? <circle r={w * 0.55} fill="none" stroke={color} strokeWidth=".35" /> : <rect x={-w * 0.5} y={-w * 0.5} width={w} height={w} fill="none" stroke={color} strokeWidth=".35" />}
            {marks.own.has(s.ref) ? <circle r={w * 0.75} fill="none" stroke="#ffe27a" strokeWidth=".7" /> : null}
            {marks.target.has(s.ref) ? <circle r={w * 0.75} fill="none" stroke="#ff5fd0" strokeWidth=".7" strokeDasharray="2 1" /> : null}
            {s.url ? <image href={s.url} x={-w / 2} y={-h / 2} width={w} height={h} transform={own ? undefined : 'scale(-1 1)'} /> : <circle r={w * 0.3} fill={color} />}
          </g>
        );
      })}
      {at.groups.map(g => <text key={`${g.side}:${g.group}`} x={g.x} y={g.z - 5} textAnchor="middle" fontSize={r / 22} fill="#dce8ff">{g.text}</text>)}
    </svg>
  );
}
