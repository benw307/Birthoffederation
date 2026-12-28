// Tactical Combat (rules section 7, docs/mocks/battle3d). It shows what the worker sends and passes back the orders;
// every result comes from the worker.
import { useEffect, useRef, useState } from 'react';
import { client } from '../client.ts';
import { planetUrl, insigniaUrl, unitUrl } from '../art.ts';
import { layout, leftSide } from './layout.ts';
import type { Marks } from './layout.ts';
import type { Scene3D, CameraView } from './scene3d.ts';
import { Flat } from './Flat.tsx';
import { OrderIcon, ORDER_NAMES, ORDER_HINTS, ORDER_KEYS } from './OrderIcon.tsx';
import type { BattleFrame, BattleGroup, BattleInfo, BattleOrders, BattleShip, BOrder, Forecast } from '../../../../packages/worker/src/protocol.ts';

type Choice = { order: BOrder; target?: number; ship?: number };
type Picked = { groups: Record<number, Choice>; ships: Record<number, Choice | null> };
type Sel = { group: number } | { ship: number };
type Layout = 'phone' | 'tablet' | 'desk';

const BANDS = ['Long', 'Medium', 'Close'];
const VIEWS: [CameraView, string][] = [['reset', 'Reset'], ['top', 'Top View'], ['chase', 'Chasing View'], ['reverse', 'Reverse Angle'], ['from', 'From Target'], ['towards', 'Towards Target']];
const FORECAST_KEY = 'bof.forecast';
const wantsForecast = () => { try { return localStorage.getItem(FORECAST_KEY) !== 'off'; } catch { return true; } };
const reducedNow = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const noOrders = (): Picked => ({ groups: {}, ships: {} });
const percent = (ships: BattleShip[], value: 'hull' | 'shield') => {
  const max = ships.reduce((a, s) => a + (s[value === 'hull' ? 'maxHull' : 'maxShield'] ?? 0), 0);
  return max ? Math.round(ships.reduce((a, s) => a + (s[value] ?? 0), 0) * 100 / max) : 0;
};
const living = (g: BattleGroup) => !g.left && g.ships.length > 0;

function Bars({ ships }: { ships: BattleShip[] }) {
  if (!ships.length || ships[0].hull === undefined) return null;
  const hull = percent(ships, 'hull'), shield = percent(ships, 'shield');
  return (
    <span className="bars">
      <span className="small">Hull {hull}%</span><span className="bar grow"><i style={{ width: `${hull}%` }} /></span>
      <span className="small">Shields {shield}%</span><span className="bar grow shield"><i style={{ width: `${shield}%` }} /></span>
    </span>
  );
}

/** One side's ships, one row each, with everything a viewer may know of them. */
function ShipList({ frame, side, viewer, picked, onPick }: { frame: BattleFrame; side: number; viewer: number; picked: number | null; onPick?: (ref: number) => void }) {
  const s = frame.sides[side];
  return (
    <div className="panel shiplist" data-testid={side === viewer ? 'own-ships' : 'enemy-ships'}>
      <h2><img className="ins" src={insigniaUrl(s.power.insignia)} alt="" width={20} height={20} />{side === viewer ? 'Your fleet' : s.power.short}</h2>
      {s.groups.filter(g => g.ships.length).map(g => g.ships.map(x => {
        const body = (
          <>
            {unitUrl(g.art) ? <img src={unitUrl(g.art)} alt="" width={40} height={28} /> : null}
            <span className="grow">
              <b>{g.cls} {x.no}</b> <span className="dim small">{g.type}{x.rank ? ` · ${x.rank}` : ''}{g.left ? ' · left' : ''}{g.cloaked ? ' · cloaked' : ''}</span>
              {x.hull === undefined ? <span className="small dim block">No scout: no statistics</span> : <>
                <span className="small block">Hull {x.hull}/{x.maxHull} · Shields {x.shield}/{x.maxShield}</span>
                <span className="small dim block">Beams {x.beams![0]}×{x.beams![1]} · Torpedoes {x.torps![0]}×{x.torps![1]}</span>
              </>}
            </span>
          </>
        );
        return onPick && !g.left ? <button key={x.ref} className={`unit ${picked === x.ref ? 'on' : ''}`} data-ref={x.ref} onClick={() => onPick(x.ref)}>{body}</button> : <div key={x.ref} className="unit">{body}</div>;
      }))}
    </div>
  );
}

export function BattleScreen({ info, frames, busy, skin, practice, error }: { info: BattleInfo; frames: BattleFrame[]; busy: boolean; skin: string; practice: boolean; error: string }) {
  const latest = frames.length - 1;
  const [shown, setShown] = useState(latest);
  const [playing, setPlaying] = useState(false);
  const [sel, setSel] = useState<Sel>({ group: -1 });
  const [picked, setPicked] = useState(noOrders);
  const [autoOn, setAutoOn] = useState(false);
  const [wanted, setWanted] = useState(wantsForecast);
  const [odds, setOdds] = useState<{ key: string; value: Forecast } | null>(null);
  const [sheet, setSheet] = useState<'none' | 'log' | 'ships' | 'camera'>('none');
  const [view, setView] = useState<CameraView>('reset');
  const [flat, setFlat] = useState(false);
  const [size, setSize] = useState(() => [innerWidth, innerHeight]);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const radar = useRef<HTMLCanvasElement | null>(null);
  const labels = useRef<HTMLDivElement | null>(null);
  const scene = useRef<Scene3D | null>(null);
  const [ready, setReady] = useState(0);
  const drawn = useRef(-1);
  const tapShip = useRef<(ref: number) => void>(() => {});

  const [w, h] = size;
  const device: Layout = w < 700 || h < 500 ? 'phone' : w >= 1200 && matchMedia('(pointer: fine)').matches ? 'desk' : 'tablet';
  const viewer = info.side, mine = leftSide(viewer), foe = 1 - mine;
  const at = Math.min(shown, latest), frame = frames[at], now = frames[latest];
  const atNow = at === latest;
  const watching = viewer < 0;
  const over = !!info.result;
  const autoRunning = info.auto && !over && info.stage === 'fight';
  const initiate = info.stage === 'initiate' && !over;

  // what is selected: an own group, or one ship given its own orders
  const own = now.sides[mine].groups, enemy = now.sides[foe].groups;
  const shipIn = (ref: number) => own.find(g => g.ships.some(s => s.ref === ref));
  const selShip = 'ship' in sel ? sel.ship : null;
  const group: BattleGroup | undefined = selShip !== null ? shipIn(selShip) : own.find(g => g.i === (sel as { group: number }).group && living(g)) ?? own.find(living);
  const commandable = !watching && !over && !autoRunning && !autoOn && atNow && !!group && living(group) && info.stage === 'fight';
  const single = selShip !== null && !!group;
  const current: Choice = (group && (single ? picked.ships[selShip] ?? (picked.groups[group.i]) : picked.groups[group.i])) || { order: group?.order ?? 'evade', ...group?.aim !== undefined && group.aim >= 0 && { target: group.aim }, ...group?.prey != null && { ship: group.prey } };
  const targets = enemy.filter(g => living(g) && !g.cloaked);
  const aimed = targets.find(g => g.i === current.target) ?? targets.find(g => g.i === group?.target);
  const commandShip = !!group && (single ? group.type === 'Command' : group.command);

  const choose = (part: Partial<Choice>) => {
    if (!group || !commandable) return;
    const next: Choice = { ...current, ...part };
    if (next.target === undefined) delete next.target;
    if (next.ship === undefined) delete next.ship;
    if (single) setPicked({ groups: picked.groups, ships: { ...picked.ships, [selShip]: next } });
    else setPicked({ groups: { ...picked.groups, [group.i]: next }, ships: picked.ships });
  };
  /** Back to its class group: a ship already on its own rejoins, one only just picked is simply forgotten. */
  const selectGroup = () => {
    if (!group || selShip === null) return;
    const ships = { ...picked.ships };
    if (group.solo >= 0) ships[selShip] = null; else delete ships[selShip];
    setPicked({ groups: picked.groups, ships });
    setSel({ group: group.solo >= 0 ? group.solo : group.i });
  };

  /** The orders as the worker takes them: only for groups and ships still in the battle. */
  const orders = (): BattleOrders => {
    const out: Required<BattleOrders> = { groups: {}, ships: {} };
    const foes = (c: Choice): Choice => {
      const g = targets.find(t => t.i === c.target);
      return { order: c.order, ...g && { target: g.i }, ...c.ship !== undefined && targets.some(t => t.ships.some(s => s.ref === c.ship)) && { ship: c.ship } };
    };
    for (const [i, c] of Object.entries(picked.groups)) if (own.some(g => g.i === Number(i) && living(g))) out.groups[Number(i)] = foes(c);
    for (const [ref, c] of Object.entries(picked.ships)) if (shipIn(Number(ref))?.left === false) out.ships[Number(ref)] = c && foes(c);
    return out;
  };

  const turn = () => {
    if (busy) return;
    if (over) { void client.battle({ a: 'end' }); return; }
    if (initiate || !atNow) return;
    setPlaying(false);
    void client.battle({ a: 'turn', orders: orders(), auto: autoOn || info.auto }).then(() => setPicked(noOrders()));
  };

  // a new round is shown as it arrives, and playback goes on from there
  useEffect(() => { setShown(latest); setPlaying(false); }, [latest]);
  // once a turn has run on Auto the rest follow by themselves
  useEffect(() => {
    if (!autoRunning || busy) return;
    const timer = setTimeout(() => void client.battle({ a: 'turn', orders: { groups: {} }, auto: true }), reducedNow() ? 500 : 1900);
    return () => clearTimeout(timer);
  }, [autoRunning, busy, latest]);
  useEffect(() => {
    if (!playing) return;
    if (at >= latest) { setPlaying(false); return; }
    const timer = setTimeout(() => setShown(at + 1), reducedNow() ? 900 : 1900);
    return () => clearTimeout(timer);
  }, [playing, at]);

  // the forecast is for the orders shown, asked for a moment after they stop changing
  const forecastKey = `${info.key}:${latest}:${autoOn}:${JSON.stringify(picked)}`;
  const forecasting = wanted && !watching && !over && !info.auto && !busy;
  useEffect(() => {
    if (!forecasting) return;
    let live = true;
    const timer = setTimeout(() => { void client.forecast(autoOn ? null : orders()).then(value => { if (live && value) setOdds({ key: forecastKey, value }); }); }, 200);
    return () => { live = false; clearTimeout(timer); };
  }, [forecastKey, forecasting]);

  // the 3D view, loaded only when a battle is shown; without WebGL the 2D view stands in
  useEffect(() => {
    let live = true;
    void import('./scene3d.ts').then(({ Scene3D }) => {
      if (!live) return;
      scene.current = new Scene3D({ canvas: canvas.current!, radar: radar.current!, labels: labels.current!, reduced: reducedNow, onPick: ref => tapShip.current(ref) });
      (window as unknown as { __battle?: Scene3D }).__battle = scene.current;
      drawn.current = -1;
      setReady(n => n + 1);
    }).catch(() => { if (live) setFlat(true); });
    return () => { live = false; scene.current?.dispose(); scene.current = null; };
  }, []);
  useEffect(() => { const f = () => setSize([innerWidth, innerHeight]); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);

  const at3d = layout(frame, viewer);
  const marks: Marks = { own: new Set(single ? [selShip] : group?.ships.map(s => s.ref) ?? []), target: new Set(current.ship !== undefined ? [current.ship] : aimed?.ships.map(s => s.ref) ?? []) };
  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    // the round is played when it is the next one on from what was last drawn
    const forward = drawn.current >= 0 && at === drawn.current + 1;
    s.select(marks);
    s.show(at3d, viewer, info.planet ? planetUrl(info.planet) : '', forward ? frame.fx : null);
    drawn.current = at;
  }, [ready, at, info.key]);
  useEffect(() => { scene.current?.select(marks); }, [ready, JSON.stringify([...marks.own, -1, ...marks.target])]);

  const camera = (v: CameraView) => { setView(v); scene.current?.setView(v); if (sheet === 'camera') setSheet('none'); };

  tapShip.current = ref => {
    if (shipIn(ref)) { setSel(single ? { ship: ref } : { group: shipIn(ref)!.i }); return; }
    const g = targets.find(t => t.ships.some(s => s.ref === ref));
    if (g) choose({ target: g.i, ship: commandShip ? ref : undefined });
  };

  const go = (to: number) => { setPlaying(false); setShown(Math.max(0, Math.min(latest, to))); };
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  const cycled = useRef(-1);
  keys.current = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, select, textarea')) return;
    const k = e.key, s = scene.current;
    const step = (side: number | null, by: number) => {
      const refs = [...at3d.ships.values()].filter(p => side === null || p.side === side).map(p => p.ref);
      if (!refs.length) return;
      cycled.current = (cycled.current + by + refs.length) % refs.length;
      s?.focus(refs[cycled.current]);
    };
    if (k === 'Escape') setSheet('none');
    else if (k === 'ArrowLeft') s?.orbit(-0.2, 0);
    else if (k === 'ArrowRight') s?.orbit(0.2, 0);
    else if (k === 'ArrowUp') s?.orbit(0, -0.12);
    else if (k === 'ArrowDown') s?.orbit(0, 0.12);
    else if (k === 'i' || k === 'I') s?.orbit(0, 0, 0.82);
    else if (k === 'o' || k === 'O') s?.orbit(0, 0, 1.22);
    else if (k === 'Tab') step(null, e.shiftKey ? -1 : 1);
    else if (k === '<' || k === ',') step(mine, -1);
    else if (k === '>' || k === '.') step(mine, 1);
    else if (k === '[') step(foe, -1);
    else if (k === ']') step(foe, 1);
    else if (k === ' ' || (k === 'Enter' && !(e.target as HTMLElement).closest('button'))) turn();
    else if (k >= '1' && k <= '9') { const g = own.filter(living)[Number(k) - 1]; if (g) setSel({ group: g.i }); }
    else {
      const order = (Object.keys(ORDER_KEYS) as BOrder[]).find(o => ORDER_KEYS[o] === k.toLowerCase());
      if (order && group?.allowed?.includes(order)) choose({ order });
      else return;
    }
    e.preventDefault();
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);

  const bandTo = (g: BattleGroup, f: BattleFrame) => {
    const side = f.sides[mine].groups.includes(g) ? 0 : 1;
    let best = -1;
    for (const [a, b, r] of f.bands) if ((side === mine ? a : b) === g.i && r > best) best = r;
    return best < 0 ? '' : BANDS[best];
  };
  const range = group && aimed ? now.bands.find(([a, b]) => a === (mine === 0 ? group.i : aimed.i) && b === (mine === 0 ? aimed.i : group.i)) : undefined;
  const orderOf = (g: BattleGroup) => picked.groups[g.i]?.order ?? g.order;

  // cloaked ships given no order hold their fire, so the forecast of that is a certain draw
  const hidden = own.filter(living).length > 0 && own.filter(living).every(g => g.cloaked && !picked.groups[g.i]) && !autoOn;
  const forecast = (
    <div className="forecast" data-testid="forecast">
      <label className="check"><input type="checkbox" checked={wanted} onChange={() => { setWanted(!wanted); try { localStorage.setItem(FORECAST_KEY, wanted ? 'off' : 'on'); } catch { /* private browsing */ } }} />Forecast</label>
      {!wanted ? null : hidden ? <p className="small">You stay cloaked: give an order to see the odds.</p> : odds && odds.key.startsWith(`${info.key}:`) ? (
        <p className={`small ${odds.key === forecastKey ? '' : 'dim'}`} data-testid="forecast-odds">
          Win <b>{odds.value.win}%</b> · Draw {odds.value.draw}% · Loss <b>{odds.value.loss}%</b> · you lose about {Math.round(odds.value.mine)} ship{Math.round(odds.value.mine) === 1 ? '' : 's'}{odds.value.theirs === null ? '' : `, they lose ${Math.round(odds.value.theirs)}`}
        </p>
      ) : <p className="small dim">Working it out…</p>}
    </div>
  );

  const playback = latest > 0 ? (
    <div className="playback" role="group" aria-label="Playback">
      <button className="btn" aria-label="To the start" disabled={at === 0} onClick={() => go(0)}>&#9198;</button>
      <button className="btn" aria-label="Back one turn" disabled={at === 0} onClick={() => go(at - 1)}>&#9664;</button>
      <button className="btn" aria-label={playing ? 'Stop' : 'Play'} onClick={() => { if (playing) setPlaying(false); else { if (atNow) { drawn.current = -1; setShown(0); } setPlaying(true); } }}>{playing ? '■' : '▶'}</button>
      <button className="btn" aria-label="Forward one turn" disabled={atNow} onClick={() => go(at + 1)}>&#9654;</button>
      <button className="btn" aria-label="To the current turn" disabled={atNow} onClick={() => go(latest)}>&#9197;</button>
      <span className="small dim">{atNow ? 'Now' : `Turn ${frame.round}`}</span>
    </div>
  ) : null;

  const cards = (
    <div className="cards-row" role="group" aria-label="Your groups">
      {own.filter(g => g.ships.length || g.lost).filter(g => g.ships.length || g.solo < 0).map(g => (
        <button key={g.i} className={`gcard ${group?.i === g.i ? 'on' : ''}`} data-testid="group-card" data-group={g.i} aria-pressed={group?.i === g.i} disabled={!living(g)} onClick={() => setSel({ group: g.i })}>
          {unitUrl(g.art) ? <img src={unitUrl(g.art)} alt="" width={36} height={26} /> : null}
          <b>{g.cls} ×{g.ships.length}{g.solo >= 0 ? ' (single)' : ''}</b>
          <span className="small">{g.left ? 'Left the battle' : !g.ships.length ? 'Destroyed' : g.cloaked && !picked.groups[g.i] ? 'Cloaked' : `${ORDER_NAMES[orderOf(g)!]}${bandTo(g, now) ? ` · ${bandTo(g, now)}` : ''}`}</span>
          <Bars ships={g.ships} />
        </button>
      ))}
    </div>
  );

  const controls = !watching && group ? (
    <>
      <div className="row between selhead">
        <b className="grow" data-testid="selected">{single ? `${group.cls} ${group.ships.find(s => s.ref === selShip)?.no} (single ship)` : `${group.cls} ×${group.ships.length}`} <span className="dim small">{group.type}</span></b>
        {single ? <button className="btn" onClick={selectGroup}>Select Group</button>
          : group.ships.length > 1 && !group.station ? (
            <label className="btn pickship">Select Ship
              <select aria-label="Select Ship" value="" disabled={!commandable} onChange={e => { if (e.target.value) setSel({ ship: Number(e.target.value) }); }}>
                <option value="">Choose a ship</option>
                {group.ships.map(s => <option key={s.ref} value={s.ref}>{group.cls} {s.no}{s.hull === undefined ? '' : ` · hull ${s.hull}`}</option>)}
              </select>
            </label>
          ) : null}
      </div>
      {group.cloaked ? <p className="note gold" data-testid="cloak-note">Cloaked: it holds, does not fire and cannot be targeted. Any order uncloaks it for the rest of the battle; its first volley does half as much again.</p> : null}
      {group.station ? <p className="note">Stations cannot move. They fire while on Evade.</p> : null}
      <div className="targets" role="group" aria-label="Target">
        <span className="small dim">Target</span>
        <button className={`btn ${current.target === undefined ? 'on' : ''}`} aria-pressed={current.target === undefined} disabled={!commandable} onClick={() => choose({ target: undefined, ship: undefined })}>Nearest</button>
        {targets.map(g => <button key={g.i} data-target={g.i} className={`btn ${current.target === g.i ? 'on' : ''}`} aria-pressed={current.target === g.i} disabled={!commandable} onClick={() => choose({ target: g.i, ship: undefined })}>{g.cls} ×{g.ships.length}</button>)}
        {commandShip && aimed ? (
          <label className="field one">One ship
            <select aria-label="Single ship target" value={current.ship ?? ''} disabled={!commandable} onChange={e => choose({ target: aimed.i, ship: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">All {aimed.cls}</option>
              {aimed.ships.map(s => <option key={s.ref} value={s.ref}>{aimed.cls} {s.no}</option>)}
            </select>
          </label>
        ) : null}
      </div>
      {aimed ? <p className="small dim" data-testid="target-info">{aimed.cls}{range ? ` at ${BANDS[range[2]]} range` : ''}{aimed.ships[0].hull === undefined ? ': no scout, no statistics' : `: hull ${percent(aimed.ships, 'hull')}%, shields ${percent(aimed.ships, 'shield')}%${aimed.order ? `, on ${ORDER_NAMES[aimed.order]}` : ''}`}</p> : null}
      <div className="orderpad" role="group" aria-label="Orders">
        {(group.allowed ?? []).map(o => (
          <button key={o} className={`btn order ${current.order === o && !(group.cloaked && !picked.groups[group.i]) ? 'on' : ''}`} data-order={o} aria-pressed={current.order === o} disabled={!commandable} title={ORDER_HINTS[o]} onClick={() => choose({ order: o })}>
            <OrderIcon order={o} /><span>{ORDER_NAMES[o]}</span>
          </button>
        ))}
      </div>
      <p className="small dim">{autoOn ? 'Auto: the computer gives the orders. Tap Auto again to take yours back.' : ORDER_HINTS[current.order]}</p>
    </>
  ) : watching ? <p className="dim">You are watching. You give no orders here.</p> : null;

  const turnButton = <button className="btn pri big" data-testid="turn" disabled={busy || (!over && (!atNow || initiate || autoRunning))} onClick={turn}>{over ? 'End' : busy || autoRunning ? 'Turn…' : 'Turn'}</button>;
  const views = VIEWS.map(([v, label]) => <button key={v} className={`btn ${view === v ? 'on' : ''}`} data-view={v} aria-pressed={view === v} disabled={flat && v !== 'top' && v !== 'reset'} onClick={() => camera(v)}>{label}</button>);
  const list = (side: number) => <ShipList frame={now} side={side} viewer={viewer} picked={selShip} onPick={side === mine && commandable ? ref => setSel({ ship: ref }) : undefined} />;

  return (
    <section className={`battle ${device} ${w > h ? 'wide' : 'tall'} skin-${skin}`} aria-label="Tactical Combat" data-testid="battle" data-round={now.round} data-shown={frame.round} data-stage={info.stage} data-over={over ? 'yes' : 'no'} data-busy={busy ? 'yes' : 'no'} data-flat={flat ? 'yes' : 'no'}>
      <header className="bhead">
        <div className="grow"><h1>{info.place}</h1><div className="small dim">{practice ? 'Practice battle · ' : ''}Turn {now.round} of 50{watching ? ' · watching' : ''}</div></div>
        <button className="btn" aria-expanded={sheet === 'log'} onClick={() => setSheet(sheet === 'log' ? 'none' : 'log')}>Events</button>
        {device === 'phone' ? <button className="btn" aria-expanded={sheet === 'ships'} onClick={() => setSheet(sheet === 'ships' ? 'none' : 'ships')}>Ships</button> : null}
        {practice ? <button className="btn" onClick={() => client.quit()}>Leave</button> : null}
      </header>
      {device === 'desk' ? <aside className="bfleet left">{list(mine)}</aside> : null}
      <div className="bview">
        {flat ? <Flat at={at3d} viewer={viewer} marks={marks} fx={frame.fx} onPick={ref => tapShip.current(ref)} /> : <canvas ref={canvas} className="scene" role="img" aria-label="The battle in three dimensions. Drag to turn, pinch to zoom." />}
        {flat ? null : <div className="blabels" ref={labels} aria-hidden="true" />}
        {flat ? null : <canvas ref={radar} className="radar" width="200" height="200" role="img" aria-label="Radar: your ships are circles, the enemy's squares" />}
        {device === 'phone' ? <button className="btn camera" aria-expanded={sheet === 'camera'} onClick={() => setSheet(sheet === 'camera' ? 'none' : 'camera')}>View</button> : null}
        {sheet === 'camera' ? <div className="views pop" role="group" aria-label="Camera">{views}</div> : null}
        {playback}
        {!initiate && !watching && !over && !info.auto ? forecast : null}
      </div>
      {device !== 'phone' ? <div className="views strip" role="group" aria-label="Camera">{views}</div> : null}
      <div className="bpanel">
        {error ? <p className="bad" role="alert">{error}</p> : null}
        {info.result ? <div className="panel result" role="status" data-testid="battle-result"><h2>{info.result.title}</h2><p>{info.result.text}</p></div> : null}
        {watching ? null : cards}
        {controls}
      </div>
      {device === 'desk' ? <aside className="bfleet right">{list(foe)}</aside> : null}
      {device === 'tablet' ? <aside className="bfleet right">{list(mine)}{list(foe)}</aside> : null}
      <footer className="bfoot">
        {watching || over ? null : <button className={`btn big ${autoOn || info.auto ? 'on' : ''}`} data-testid="auto" aria-pressed={autoOn || info.auto} disabled={busy || info.auto || initiate} onClick={() => setAutoOn(!autoOn)}>{info.auto ? 'Auto on' : 'Auto'}</button>}
        {turnButton}
      </footer>

      {sheet === 'log' ? (
        <div className="sheet blog" role="dialog" aria-label="Tactical Events">
          <button className="btn" onClick={() => setSheet('none')}>Close</button>
          <h2>Tactical Events</h2>
          {at === 0 ? <p className="dim">Nothing has happened yet.</p> : null}
          {frames.slice(1, at + 1).map((f, i) => <div className="panel" key={i}><h2>Turn {f.round}</h2>{f.log.length ? f.log.map((line, k) => <p className="small" key={k}>{line}</p>) : <p className="small dim">The ships hold their fire.</p>}</div>).reverse()}
        </div>
      ) : null}
      {sheet === 'ships' ? (
        <div className="sheet blog" role="dialog" aria-label="Ships">
          <button className="btn" onClick={() => setSheet('none')}>Close</button>
          <ShipList frame={now} side={mine} viewer={viewer} picked={selShip} onPick={commandable ? ref => { setSel({ ship: ref }); setSheet('none'); } : undefined} />
          {list(foe)}
        </div>
      ) : null}

      {initiate ? (
        <div className="veil initiate" role="dialog" aria-label="Initiate Combat" data-testid="initiate">
          <div className="panel ask">
            <h2>Initiate Combat</h2>
            <p>{info.contact}</p>
            <div className="fleets">
              {[mine, foe].map(s => (
                <div key={s}>
                  <b><img className="ins" src={insigniaUrl(now.sides[s].power.insignia)} alt="" width={20} height={20} /> {s === viewer ? 'You' : now.sides[s].power.short}</b>
                  {now.sides[s].groups.filter(g => g.ships.length).map(g => <span className="small block" key={g.i}>{g.cls} ×{g.ships.length}{g.cloaked ? ' (cloaked)' : ''}</span>)}
                  {now.sides[s].groups.length ? null : <span className="small dim block">Nothing in sight</span>}
                </div>
              ))}
            </div>
            {watching ? null : forecast}
            {info.hailRefused ? <p className="note warn" role="alert" data-testid="hail-refused">They do not answer your hail. Fight or Auto.</p> : null}
            <div className="choices">
              {watching ? null : <button className="btn" data-testid="hail" disabled={busy || info.hailRefused} onClick={() => void client.battle({ a: 'hail' })}>Hail</button>}
              <button className="btn pri" data-testid="fight" disabled={busy} onClick={() => void client.battle({ a: 'fight' })}>{watching ? 'Watch' : 'Fight'}</button>
              <button className="btn" data-testid="auto-resolve" disabled={busy} onClick={() => void client.battle({ a: 'auto' })}>{watching ? 'Skip' : 'Auto'}</button>
            </div>
            <p className="note">{watching ? 'Skip shows only the result.' : 'Hail: no battle if every side hails. Auto: shows only the result.'}</p>
            {practice ? <button className="btn" onClick={() => client.quit()}>Leave practice</button> : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
