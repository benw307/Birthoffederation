// Task forces: the list, and one task force with its ships, orders, Cloak and Redeploy (docs/mocks/fleet).
import { useEffect, useState } from 'react';
import { client, useQuery } from '../client.ts';
import { shipUrl } from '../art.ts';
import { Screen, Confirm, cap } from './common.tsx';
import { kind } from './SystemScreen.tsx';
import { AttackScreen } from '../battle/Attack.tsx';
import type { Action, ColonyChoice, OrderChoice, SystemDetail, TaskForce } from '../../../../packages/worker/src/protocol.ts';

export const ORDERS: Record<string, string> = { move: 'Moving', attack: 'Attack System', avoid: 'Avoid', engage: 'Engage', buildOutpost: 'Building outpost', buildStarbase: 'Building starbase', colonize: 'Colonize', resettle: 'Resettle', wormhole: 'Wormhole', intercept: 'Intercept', raid: 'Raid', terraform: 'Terraform', train: 'Train Crew' };
const arrives = (f: TaskForce) => f.work !== null ? ` · ${f.work} turn${f.work === 1 ? '' : 's'} left` : f.eta === null ? '' : ` · arrives in ${f.eta} turn${f.eta === 1 ? '' : 's'}`;
const status = (f: TaskForce) => f.order ? `${ORDERS[f.order] ?? f.order}${f.destName ? ` → ${f.destName}` : ''}${arrives(f)}` : f.held ? 'Holding' : 'Idle';
const roles = (f: TaskForce) => [...new Set(f.ships.map(s => s.type))].join(', ');
/** The order in as few words as a row has room for. */
const brief = (f: TaskForce) => !f.order ? status(f) : `${ORDERS[f.order] ?? f.order}${f.destName ? ` → ${f.destName}` : ''}${f.work !== null ? ` · ${f.work} turn${f.work === 1 ? '' : 's'} left` : f.eta === null ? '' : ` · ${f.eta} turn${f.eta === 1 ? '' : 's'}`}`;
const classes = (f: TaskForce) => [...new Set(f.ships.map(s => s.name))].join(', ');

export function ForceList({ rev, onClose, onOpen, tabs, inline }: { tabs?: import('react').ReactNode; inline?: boolean; rev: number; onClose: () => void; onOpen: (id: number, cell: number) => void }) {
  const forces = useQuery<TaskForce[]>({ q: 'fleets' }, rev);
  return (
    <Screen id="forces" tabs={tabs} inline={inline} title="Task forces" sub={forces ? `${forces.length} · ${forces.filter(f => !f.order && !f.held).length} idle` : ''} onClose={onClose}>
      <div className="rows">
        {/* the ones waiting for orders come first */}
        {forces && [...forces].sort((a, b) => Number(!!(a.order || a.held)) - Number(!!(b.order || b.held))).map(f => (
          <button className="option force-row" data-testid="fleet-row" data-force={f.id} key={f.id} onClick={() => onOpen(f.id, f.cell)}>
            {shipUrl(f.ships[0].art) ? <img src={shipUrl(f.ships[0].art)} alt="" width={52} height={36} /> : null}
            <span className="grow"><b className="block">{roles(f)} · {f.place}</b><span className="note block">{f.name} · {classes(f)} ({f.ships.length})</span>
              <span className={`block small ${f.order || f.held ? 'dim' : 'warn'}`}>{brief(f)}</span></span>
          </button>
        ))}
        {forces && !forces.length ? <p className="dim">No task forces. Ships come from shipyards.</p> : null}
      </div>
    </Screen>
  );
}

/** The best worlds this colony ship knows of, numbered on the map. */
function Worlds({ fleet, rev, onPicks, onChoose, onBack }: { fleet: number; rev: number; onPicks: (cells: number[]) => void; onChoose: (cell: number) => void; onBack: () => void }) {
  const list = useQuery<ColonyChoice[]>({ q: 'colonies', fleet }, rev);
  useEffect(() => { onPicks(list?.map(c => c.cell) ?? []); return () => onPicks([]); }, [list]);
  if (!list) return <p className="dim">Loading…</p>;
  const unexplored = list[0]?.unexplored ?? 0;
  return (
    <div className="worlds" data-testid="world-list">
      {list.map(c => (
        <button className="option" key={c.cell} disabled={!c.inRange} onClick={() => onChoose(c.cell)}>
          <b className="rank">{c.rank}</b>
          <span className="grow"><b className="block">{c.name}: room for {c.max} million</b>
            <span className="note block">{[c.best, c.bonuses.join(', '), c.inRange ? (c.turns === 0 ? 'here' : `${c.turns} turn${c.turns === 1 ? '' : 's'} away`) : 'out of range'].filter(Boolean).join(' · ')}</span></span>
        </button>
      ))}
      {list.length ? null : <p className="dim">No world you know of can be settled. Send a scout to unexplored stars.</p>}
      {unexplored ? <p className="note">{unexplored} unexplored star{unexplored === 1 ? '' : 's'} in range may hold better.</p> : null}
      <button className="btn" onClick={onBack}>Back</button>
    </div>
  );
}

/** A ship's row is a label only where tapping it ticks a box; elsewhere a button in it must keep its own name. */
function Ship({ pick, className, children }: { pick: boolean; className: string; children?: unknown }) {
  return pick ? <label className={className}>{children as never}</label> : <div className={className}>{children as never}</div>;
}

/** `aim` is the order waiting for its target sector; with none, a tapped sector means Move. */
export function ForcePanel({ force, rev, aim, onAim, onClose, onSelect, onEndTurn, onPicks }: {
  force: number; rev: number; aim: string | null; onAim: (order: string | null) => void; onClose: () => void; onSelect: (id: number) => void;
  /** Offered when no task force is left idle, on a screen where the panel covers End Turn. */
  onEndTurn?: () => void;
  /** The sectors to number on the map while worlds are being compared. */
  onPicks: (cells: number[]) => void;
}) {
  const forces = useQuery<TaskForce[]>({ q: 'fleets' }, rev);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'orders' | 'add' | 'redeploy' | 'scrap' | 'terraform' | 'worlds'>('orders');
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  /** Ships unticked on the list of those that could be added. */
  const [left, setLeft] = useState<number[]>([]);
  const [small, setSmall] = useState(false);
  const [attacking, setAttacking] = useState(false);
  const [ask, setAsk] = useState<{ text: string; action: Action } | null>(null);
  // a station can go up here or elsewhere, and building it uses the transport, so which is meant is asked
  const [station, setStation] = useState<OrderChoice | null>(null);
  const f = forces?.find(x => x.id === force);
  // its last ship scrapped, or all of them moved to another: there is nothing left to show
  const gone = !!forces && !f;
  useEffect(() => { if (gone) onClose(); }, [gone]);
  if (!f) return <div className="force panel"><div className="row between"><p className="dim">{forces ? '' : 'Loading…'}</p><button className="btn close" aria-label="Close task force" onClick={onClose}>&#10005;</button></div></div>;
  const act = (a: Action) => { setError(''); return client.act(a).then(e => { setError(e ?? ''); return e; }); };
  const order = (c: OrderChoice) => {
    onAim(null);
    if (c.order === 'attack' && c.here) { setAttacking(true); return; }
    if (c.order === 'terraform' && c.here) { setMode('terraform'); return; }
    if (c.order === 'buildOutpost' && c.here && c.target) { setStation(c); return; }
    if (c.here) { void act({ a: 'order', fleet: f.id, order: c.order, cell: f.cell }); return; }
    if (c.target) { onAim(c.order); setSmall(true); }
  };
  const redeploy = (into: number | null) => void act({ a: 'redeploy', fleet: f.id, ships: picked, into }).then(e => { if (!e) { setPicked([]); setMode('orders'); } });
  const aimed = aim ? f.choices.find(c => c.order === aim)?.label : null;
  const idle = forces!.filter(x => x.id !== f.id && !x.order && !x.held);
  // ships of the other task forces here, to bring into this one
  const nearby = f.others.flatMap(o => forces!.find(x => x.id === o.id)?.ships.map(s => ({ ...s, from: o.id, fromName: o.name })) ?? []);
  const chosen = nearby.filter(s => !left.includes(s.id));
  const slowest = Math.min(f.speed, ...chosen.map(s => forces!.find(x => x.id === s.from)!.speed));
  // no more are ticked than there is room for
  const tickAll = () => setLeft(nearby.slice(f.room).map(s => s.id));
  const openAdd = () => { tickAll(); setError(''); setMode('add'); };
  const add = async () => {
    for (const o of f.others) {
      const ships = chosen.filter(s => s.from === o.id).map(s => s.id);
      if (ships.length && await act({ a: 'redeploy', fleet: o.id, ships, into: f.id })) return;
    }
    setMode('orders');
  };
  return (
    <div className={`force panel ${small ? 'small-force' : ''}`} data-testid="force-panel" data-force={f.id} data-cell={f.cell} data-order={f.order ?? ''}>
      <div className="row">
        <div className="grow"><h3>{f.name} · {f.ships.length} ship{f.ships.length === 1 ? '' : 's'}</h3>
          <div className="small">{classes(f)}</div>
          <div className="small dim">At {f.place} · speed {f.speed} · {f.rangeName} range · <b className={f.order || f.held ? '' : 'warn'}>{status(f)}</b></div></div>
        <button className="btn round" aria-label={small ? 'Show orders' : 'Show more map'} aria-expanded={!small} onClick={() => setSmall(!small)}>{small ? '▲' : '▼'}</button>
        <button className="btn close" aria-label="Close task force" onClick={onClose}>&#10005;</button>
      </div>
      <p className={`hintline ${aimed ? 'gold' : ''}`} role="status">{aimed ? `${aimed}: tap the target sector.` : f.order ? 'It has its orders. Tapping the map only looks.' : 'Tap a sector on the map to move there.'}
        {aim ? <button className="btn" onClick={() => onAim(null)}>Cancel</button> : f.order ? <button className="btn" data-testid="new-target" onClick={() => { onAim('move'); setSmall(true); }}>New destination</button> : null}</p>
      {(f.order || f.held) && !aim ? idle.length ? <button className="btn pri next-force" data-testid="next-force" onClick={() => onSelect(idle[0].id)}>Next: {idle[0].name} ({idle.length} idle)</button>
        : onEndTurn ? <button className="btn pri next-force" data-testid="force-end-turn" onClick={onEndTurn}>No idle task forces · End turn</button> : null : null}
      {error ? <p className="bad" role="alert">{error}</p> : null}
      {small ? null : <div className="force-body">
        {mode === 'orders' && nearby.length && f.room ? <button className="btn wide" data-testid="add-ships" onClick={openAdd}>Add ships here ({nearby.length > f.room ? `room for ${f.room}` : nearby.length})</button> : null}
        {mode === 'orders' && nearby.length && !f.room ? <p className="note">This task force is full.</p> : null}
        {mode === 'orders' && f.ships.length > 1 ? <button className="btn wide" data-testid="split-ships" onClick={() => { setPicked([]); setMode('redeploy'); }}>Split off ships</button> : null}
        {mode === 'add' ? <>
          <h2>Other ships in this sector <em>{chosen.length} ticked</em></h2>
          {slowest < f.speed ? <p className="note warn">{f.name} would slow from speed {f.speed} to as little as {slowest}.</p> : null}
          <div className="two"><button className="btn" onClick={tickAll}>{nearby.length > f.room ? `Tick ${f.room}` : 'Add all'}</button><button className="btn" onClick={() => setMode('orders')}>Cancel</button></div>
          {nearby.map(s => (
            <label className="ship pickable" key={s.id} data-testid="nearby-ship">
              <input type="checkbox" checked={!left.includes(s.id)} onChange={() => setLeft(left.includes(s.id) ? left.filter(x => x !== s.id) : [...left, s.id])} />
              {shipUrl(s.art) ? <img src={shipUrl(s.art)} alt="" width={52} height={36} /> : null}
              <span className="grow"><b>{s.name}</b> <span className="dim">({s.type})</span><span className="note block">now in {s.fromName}</span></span>
            </label>
          ))}
          <button className="btn pri wide confirm" data-testid="add-confirm" disabled={!chosen.length || chosen.length > f.room} onClick={() => void add()}>{chosen.length > f.room ? `Only room for ${f.room}` : `Add ${chosen.length} ship${chosen.length === 1 ? '' : 's'} to ${f.name}`}</button>
        </> : f.ships.map(s => (
          <Ship pick={mode === 'redeploy'} className={`ship ${mode === 'redeploy' || mode === 'scrap' ? 'pickable' : ''}`} key={s.id}>
            {mode === 'redeploy' ? <input type="checkbox" checked={picked.includes(s.id)} onChange={() => setPicked(picked.includes(s.id) ? picked.filter(x => x !== s.id) : [...picked, s.id])} /> : null}
            {shipUrl(s.art) ? <img src={shipUrl(s.art)} alt="" width={52} height={36} /> : null}
            <span className="grow"><b>{s.name}</b> <span className="dim">({s.type}) · {s.rank}</span>
              <span className="row hull"><span className="small">Hull {s.hull}%</span><span className="bar grow"><i style={{ width: `${s.hull}%` }} /></span></span>
              <span className="row hull"><span className="small">Shields {s.shield}</span><span className="bar grow shield"><i style={{ width: '100%' }} /></span></span></span>
            {mode === 'scrap' ? <button className="btn" onClick={() => setAsk({ text: `Scrap this ${s.name}? ${f.scrapCredits ? 'You get some of its cost back.' : 'Outside your own systems you get nothing back.'}`, action: { a: 'scrap', fleet: f.id, ship: s.id } })}>Scrap</button> : null}
          </Ship>
        ))}
        {mode === 'terraform' ? <>
          <h2>Terraform which planet?</h2>
          {f.terraform.map(t => <button className="btn" key={t.k} onClick={() => void act({ a: 'order', fleet: f.id, order: 'terraform', cell: f.cell, arg: t.k }).then(() => setMode('orders'))}>{cap(t.label)}</button>)}
          <button className="btn" onClick={() => setMode('orders')}>Back</button>
        </> : mode === 'worlds' ? <Worlds fleet={f.id} rev={rev} onPicks={onPicks} onBack={() => setMode('orders')}
          onChoose={c => { onPicks([]); setMode('orders'); void act({ a: 'order', fleet: f.id, order: 'colonize', cell: c }); }} />
        : mode === 'redeploy' ? <>
          <h2>Split off ships <em>{picked.length} ticked</em></h2>
          <div className="orders">
            {f.canSplit ? <button className="btn" disabled={!picked.length || picked.length === f.ships.length} onClick={() => redeploy(null)}>Form new task force</button> : null}
            {f.others.map(o => <button className="btn" key={o.id} disabled={!picked.length} onClick={() => redeploy(o.id)}>Join {o.name} ({o.count})</button>)}
            <button className="btn" onClick={() => setPicked(f.ships.map(s => s.id))}>Choose all</button>
            <button className="btn" onClick={() => { setMode('orders'); setPicked([]); }}>Back</button>
          </div>
          {f.others.length ? <div className="row switcher">{f.others.map(o => <button className="btn" key={o.id} onClick={() => { setPicked([]); onSelect(o.id); }}>Open {o.name}</button>)}</div> : null}
        </> : mode === 'scrap' ? <button className="btn" onClick={() => setMode('orders')}>Back</button> : <>
          {f.choices.some(c => c.order === 'colonize' && c.why !== 'No colony ship') ? <button className="btn pri" data-testid="worlds" onClick={() => setMode('worlds')}>Choose a world to colonize</button> : null}
          <div className={`orders ${all ? 'all' : ''}`}>
            {f.canAttack && !f.choices.some(c => c.order === 'attack' && c.here) ? <button className="btn" data-testid="attack-outlook-open" onClick={() => setAttacking(true)}>Attack outlook</button> : null}
            {f.choices.filter(c => c.order !== 'move').map(c => <button key={c.order} data-order={c.order} className={`btn ${f.order === c.order ? 'on' : aim === c.order ? 'on' : ''} ${c.why ? 'off' : ''}`} disabled={!!c.why} onClick={() => order(c)}>{f.order === c.order ? '✓ ' : ''}<span>{c.label}{c.why ? <small>{c.why}</small> : null}</span></button>)}
            <button className={`btn ${f.avoid ? 'on' : ''}`} aria-pressed={f.avoid} onClick={() => void act({ a: 'order', fleet: f.id, order: f.avoid ? 'engage' : 'avoid', cell: f.cell })}>{f.avoid ? '✓ Avoid' : 'Avoid'}</button>
            <button className={`btn ${f.avoid ? '' : 'on'}`} aria-pressed={!f.avoid} onClick={() => void act({ a: 'order', fleet: f.id, order: 'engage', cell: f.cell })}>{f.avoid ? 'Engage' : '✓ Engage'}</button>
            <button className="btn" onClick={() => setMode('scrap')}>Scrap</button>
            <button className={`btn ${f.cloak ? 'on' : ''} ${f.canCloak ? '' : 'off'}`} aria-pressed={f.cloak} disabled={!f.canCloak} onClick={() => void act({ a: 'cloak', fleet: f.id, on: !f.cloak })}><span>{f.cloak ? '✓ Cloaked' : 'Cloak'}{f.canCloak ? '' : <small>Cannot cloak</small>}</span></button>
            {f.choices.some(c => c.why) ? <button className="btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Fewer orders' : `More orders (${f.choices.filter(c => c.why).length} not possible)`}</button> : null}
            {f.order ? <button className="btn" onClick={() => void act({ a: 'halt', fleet: f.id })}>Cancel order</button>
              : <button className={`btn ${f.held ? 'on' : ''}`} aria-pressed={f.held} onClick={() => void act({ a: 'hold', fleet: f.id, on: !f.held })}>{f.held ? '✓ Holding' : 'Hold here'}</button>}
          </div>
        </>}
      </div>}
      {station ? (
        <div className="veil" role="dialog" aria-label={station.label}>
          <div className="panel ask">
            <h2>{station.label}</h2>
            <p>Building it uses up a transport.</p>
            <button className="btn pri" onClick={() => { void act({ a: 'order', fleet: f.id, order: station.order, cell: f.cell }); setStation(null); }}>Build here, at {f.place}</button>
            <button className="btn" onClick={() => { onAim(station.order); setSmall(true); setStation(null); }}>Choose another sector</button>
            <button className="btn" onClick={() => setStation(null)}>Cancel</button>
          </div>
        </div>
      ) : null}
      {attacking ? <AttackScreen fleet={f.id} rev={rev} onClose={() => setAttacking(false)} /> : null}
      {ask ? <Confirm text={ask.text} yes="Scrap" onNo={() => setAsk(null)} onYes={() => { void act(ask.action); setAsk(null); }} /> : null}
    </div>
  );
}

/** After the target of a Terraform order is tapped, which of its planets. */
export function TerraformPick({ force, cell, rev, onDone }: { force: number; cell: number; rev: number; onDone: (error?: string) => void }) {
  const s = useQuery<SystemDetail | null>({ q: 'system', cell }, rev);
  return (
    <div className="veil" role="dialog" aria-label="Choose a planet">
      <div className="panel ask">
        <h2>Terraform which planet?</h2>
        {s?.planets.map((p, k) => p.terraformable ? <button className="btn" key={k} onClick={() => void client.act({ a: 'order', fleet: force, order: 'terraform', cell, arg: k }).then(onDone)}>{kind(p)}</button> : null)}
        {s && !s.planets.some(p => p.terraformable) ? <p className="dim">No planet there can be terraformed.</p> : null}
        <button className="btn" onClick={() => onDone()}>Cancel</button>
      </div>
    </div>
  );
}
