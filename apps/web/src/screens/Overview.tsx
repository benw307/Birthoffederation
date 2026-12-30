// Every system of the empire with its key numbers and governor focus, sortable.
import { useState } from 'react';
import { client, useQuery } from '../client.ts';
import { Screen, turns, signed, cap } from './common.tsx';
import type { Overview as Data, OverviewRow } from '../../../../packages/worker/src/protocol.ts';

const SORTS: [string, string, (r: OverviewRow) => string | number][] = [
  ['name', 'Name', r => r.name], ['pop', 'Population', r => r.pop], ['moraleValue', 'Morale', r => r.moraleValue], ['food', 'Food', r => r.food],
  ['industry', 'Industry', r => r.industry], ['research', 'Research', r => r.research], ['intel', 'Intel', r => r.intel], ['turns', 'Turns to build', r => r.turns ?? 1e9], ['focus', 'Governor', r => r.focus ?? '']
];

export function Overview({ rev, onClose, onOpen, tabs }: { tabs?: import('react').ReactNode; rev: number; onClose: () => void; onOpen: (cell: number) => void }) {
  const data = useQuery<Data>({ q: 'overview' }, rev);
  const [sort, setSort] = useState('name');
  const [down, setDown] = useState(false);
  const value = SORTS.find(s => s[0] === sort)![2];
  const rows = [...data?.rows ?? []].sort((a, b) => {
    const x = value(a), y = value(b);
    return (x < y ? -1 : x > y ? 1 : a.name.localeCompare(b.name)) * (down ? -1 : 1);
  });
  return (
    <Screen tabs={tabs} id="overview" title="Systems" sub={data ? `${data.rows.length} in the empire` : ''} onClose={onClose}>
      <div className="row sorter">
        <label className="field grow">Sort by
          <select value={sort} onChange={e => setSort(e.target.value)} data-testid="sort">{SORTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
        </label>
        <button className="btn" aria-label={down ? 'Largest first' : 'Smallest first'} onClick={() => setDown(!down)}>{down ? '↓ Down' : '↑ Up'}</button>
      </div>
      <div className="rows">
        {rows.map(r => (
          <div className="panel sysrow" key={r.cell} data-testid="system-row">
            <button className="btn open" onClick={() => onOpen(r.cell)}>{r.capital ? '★ ' : ''}{r.name} &#8250;</button>
            <div className="nums">
              <span>Pop<b>{r.pop}/{r.max}</b></span><span>Morale<b>{r.morale}</b></span><span>Food<b className={r.food < 0 ? 'bad' : 'ok'}>{signed(r.food)}</b></span>
              <span>Industry<b>{r.industry}</b></span><span>Research<b>{r.research}</b></span><span>Intel<b>{r.intel}</b></span>
            </div>
            <div className="building"><span className="grow">{r.building}</span><b>{r.turns === null ? '' : turns(r.turns)}</b></div>
            <label className="field">Governor
              <select value={r.focus ?? ''} aria-label={`Governor of ${r.name}`} onChange={e => void client.act({ a: 'focus', cell: r.cell, focus: e.target.value || null })}>
                <option value="">Off</option>
                {data!.focuses.map(f => <option key={f} value={f}>{cap(f)}</option>)}
              </select>
            </label>
          </div>
        ))}
      </div>
    </Screen>
  );
}
