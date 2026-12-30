// The end of a game: who won and how, the Power Graph, retiring, and the Hall of Fame kept on this device.
import { useEffect, useState } from 'react';
import { client, useQuery } from '../client.ts';
import { Screen } from './common.tsx';
import { enter, hall } from '../hall.ts';
import type { HallEntry } from '../hall.ts';
import type { EndingView } from '../../../../packages/worker/src/protocol.ts';

const HOW: Record<string, string> = {
  conquest: 'as the only empire left', domination: 'by Domination', vendetta: 'by Vendetta',
  alliance: 'as allies', score: 'on score at the turn limit'
};
const DASHES = ['', '9 4', '2 4', '14 4 2 4', '5 3 2 3 2 3'];

export function EndScreen({ rev, onClose }: { rev: number; onClose: () => void }) {
  const v = useQuery<EndingView>({ q: 'ending' }, rev);
  const [place, setPlace] = useState<number | null>(null);
  const over = !!v && (!!v.winner || v.dead || v.retired);
  const ranked = over && !v.cheated && !v.practice;
  useEffect(() => {
    if (!v || !ranked) return;
    let live = true;
    void enter(v).then(at => { if (live) setPlace(at); });
    return () => { live = false; };
  }, [ranked, v?.score, v?.turn]);
  if (!v) return null;
  const title = v.winner ? (v.won ? 'Victory' : 'Defeat') : v.dead ? 'Defeat' : v.retired ? 'Retired' : 'The game so far';
  const said = v.winner ? `${v.winner.allies.length ? `The ${v.winner.name}, with the ${v.winner.allies.join(' and ')},` : `The ${v.winner.name}`} won ${HOW[v.winner.how] ?? v.winner.how} on turn ${v.winner.turn}.`
    : v.dead ? 'Your empire has fallen: no system and no colony ship is left.' : v.retired ? `You left the game on turn ${v.turn}.` : '';
  return (
    <Screen id="ending" title={title} onClose={onClose}>
      <div className="rows">
        <div className="panel" data-testid="end-summary">
          <p>{said}</p>
          {v.winner?.how === 'conquest' ? <p className="note">Every other major empire has lost all its systems and colony ships. Minor races do not count.</p> : null}
          <div className="kv"><span>Your score</span><b data-testid="score">{v.score.toLocaleString('en-US')}</b></div>
          <div className="kv"><span>Turn</span><b>{v.turn}{v.turnLimit ? ` of ${v.turnLimit}` : ''}</b></div>
          <p className="note" data-testid="hall-note">{v.practice ? 'A practice game does not go into the Hall of Fame.'
            : v.cheated ? 'The cheat menu was used, so this game does not go into the Hall of Fame.'
              : place === null ? '' : place ? `Number ${place} in your Hall of Fame.` : 'Not among your ten best games.'}</p>
          {v.winner && !v.playOn && !v.retired && !v.dead ? <button className="btn pri big" data-testid="keep-playing" onClick={() => { void client.keepPlaying(); onClose(); }}>Keep playing</button> : null}
          <button className="btn" data-testid="end-new" onClick={client.quit}>{v.practice ? 'Leave practice' : 'New game'}</button>
          <button className="btn" onClick={onClose}>Look at the map</button>
        </div>
        {v.graph ? <PowerGraph graph={v.graph} /> : null}
        <HallList refresh={place} />
      </div>
    </Screen>
  );
}

/** Every empire's score turn by turn. Lines differ by dashes and names as well as colour. */
function PowerGraph({ graph }: { graph: NonNullable<EndingView['graph']> }) {
  const [at, setAt] = useState<number | null>(null);
  const { turns, series } = graph, n = turns.length;
  const W = 320, H = 180, L = 4, R = 60, T = 8, B = 18;
  const top = Math.max(1, ...series.flatMap(s => s.values)), first = turns[0], span = Math.max(1, turns[n - 1] - first);
  const x = (i: number) => L + (W - L - R) * (turns[i] - first) / span, y = (v: number) => T + (H - T - B) * (1 - v / top);
  // the names at the line ends are pushed apart so they never overlap
  const ends = series.map((s, i) => ({ i, y: y(s.values[n - 1]) })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 10);
  for (let k = ends.length - 1; k >= 0; k--) ends[k].y = Math.min(ends[k].y, H - B - (ends.length - 1 - k) * 10);
  const shown = at ?? n - 1;
  const pick = ({ clientX, currentTarget }: { clientX: number; currentTarget: SVGSVGElement }) => {
    const box = currentTarget.getBoundingClientRect();
    const want = first + span * ((clientX - box.left) * W / box.width - L) / (W - L - R);
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(turns[i] - want) < Math.abs(turns[best] - want)) best = i;
    setAt(best);
  };
  return (
    <div className="panel" data-testid="power-graph">
      <h2>Power Graph <em>score by turn</em></h2>
      <svg viewBox={`0 0 ${W} ${H}`} className="graph" role="img" aria-label="Score of each empire by turn; the same figures are listed below"
        onPointerDown={pick} onPointerMove={pick}>
        {[0, 0.5, 1].map(f => <g key={f}><line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} className="grid" />{f ? <text x={L} y={y(top * f) - 2}>{Math.round(top * f).toLocaleString('en-US')}</text> : null}</g>)}
        <text x={L} y={H - 4}>Turn {turns[0]}</text><text x={W - R} y={H - 4} textAnchor="end">Turn {turns[n - 1]}</text>
        <line x1={x(shown)} x2={x(shown)} y1={T} y2={H - B} className="cross" />
        {series.map((s, i) => <polyline key={s.name} fill="none" stroke={s.color} strokeWidth={s.me ? 3 : 2} strokeDasharray={DASHES[i]} points={s.values.map((v, k) => `${x(k)},${y(v)}`).join(' ')} />)}
        {ends.map(e => <text key={e.i} x={W - R + 4} y={e.y + 3}>{series[e.i].name.slice(0, 10)}</text>)}
      </svg>
      <div className="small dim">Turn {turns[shown]} (touch the graph to look back)</div>
      {series.map((s, i) => <div className="kv" key={s.name}>
        <span><svg width="28" height="8" aria-hidden="true"><line x1="0" x2="28" y1="4" y2="4" stroke={s.color} strokeWidth="3" strokeDasharray={DASHES[i]} /></svg> {s.name}{s.me ? ' (you)' : ''}</span>
        <b>{s.values[shown].toLocaleString('en-US')}</b></div>)}
    </div>
  );
}

export function HallList({ refresh }: { refresh?: number | null }) {
  const [list, setList] = useState<HallEntry[] | null>(null);
  useEffect(() => { let live = true; void hall().then(l => { if (live) setList(l); }); return () => { live = false; }; }, [refresh]);
  return (
    <div className="panel" data-testid="hall">
      <h2>Hall of Fame <em>your ten best</em></h2>
      {list?.map((h, i) => <div className="kv" key={h.key}><span>{i + 1}. {h.name}<small className="dim block">{h.result} · turn {h.turn} · {h.size} · {h.difficulty} · {h.date}</small></span><b>{h.score.toLocaleString('en-US')}</b></div>)}
      {list && !list.length ? <p className="dim">No finished games yet. A game enters when it is won or lost, or when you retire.</p> : null}
    </div>
  );
}
