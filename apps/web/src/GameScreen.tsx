// The Main Galactic screen: the map with its five modes, and the shell around it for each size of device.
import { useEffect, useRef, useState } from 'react';
import { client } from './client.ts';
import { insigniaUrl } from './art.ts';
import { MapView } from './map/MapView.ts';
import type { LayerName } from './map/MapView.ts';
import { EmpirePanel, FleetsPanel, Replay, Report, SectorPanel, sectorName } from './panels.tsx';
import { InstallHint } from './InstallHint.tsx';
import { IdleTiles, SectorCard } from './MapDock.tsx';
import { usePwa, STORAGE_TEXT } from './pwa.ts';
import { SystemScreen } from './screens/SystemScreen.tsx';
import { Overview } from './screens/Overview.tsx';
import { Technology } from './screens/Technology.tsx';
import { ForceList, ForcePanel, TerraformPick } from './screens/TaskForces.tsx';
import { Decide, TurnReport } from './screens/Turn.tsx';
import { AttackResults } from './battle/Attack.tsx';
import { Cheats, StandingSheet, StepsSheet, Treasury } from './screens/Advice.tsx';
import { useQuery } from './client.ts';
import { Saves, storageNote, exportGame } from './screens/Saves.tsx';
import * as storage from './storage.ts';
import { Diplomacy, FirstContact } from './screens/Diplomacy.tsx';
import { Intelligence } from './screens/Intelligence.tsx';
import { Summary } from './screens/Summary.tsx';
import { EndScreen } from './screens/Ending.tsx';
import { Confirm } from './screens/common.tsx';
import { useCloud } from './cloud.ts';
import type { BriefAct, EndingView, FirstSteps, Standing, Decision } from '../../../packages/worker/src/protocol.ts';
import type { Snapshot, Game } from './client.ts';

type Layout = 'phone' | 'tablet' | 'desk';
/** A phone held upright has the bar along the bottom; on its side there is no height for one. */
function useTall() {
  const [tall, setTall] = useState(() => innerHeight >= 500);
  useEffect(() => { const f = () => setTall(innerHeight >= 500); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  return tall;
}
/** The bar's own buttons; the rest of the screens are under More. */
const BAR: [string, string, string][] = [['map', 'Map', '▦'], ['empire', 'Empire', '★'], ['technology', 'Research', '◎'], ['diplomacy', 'Diplomacy', '⇄'], ['menu', 'More', '☰']];
const layoutNow = (): Layout => innerWidth < 700 || innerHeight < 500 ? 'phone' : innerWidth >= 1200 && matchMedia('(pointer: fine)').matches ? 'desk' : 'tablet';
function useLayout(): Layout {
  const [layout, setLayout] = useState(layoutNow);
  useEffect(() => { const f = () => setLayout(layoutNow()); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  return layout;
}

const MODES = ['Map', 'Military', 'Events', 'Economic', 'Overlay'] as const;
type Mode = typeof MODES[number];
const MODE_LAYERS: Record<Mode, LayerName[]> = {
  Map: ['territory', 'names', 'routes', 'paths'], Military: ['territory', 'names', 'paths', 'range', 'sensors'],
  Events: ['territory', 'names'], Economic: ['territory', 'names', 'routes'], Overlay: []
};
const OVERLAYS: [LayerName, string][] = [['build', 'Build Tasks'], ['defence', 'Defence'], ['population', 'Population'], ['range', 'Range'], ['paths', 'Ship Paths'], ['bonus', 'System Bonus'], ['names', 'System Names'], ['territory', 'Territory'], ['routes', 'Trade Routes']];
type ScreenName = 'overview' | 'technology' | 'forces' | 'diplomacy' | 'intelligence' | 'summary' | 'saves' | 'treasury' | 'standing' | 'cheats' | 'ending';
/** The six screens of the switcher, in the order of the function keys they answer to on a computer (F2 to F4). */
const SCREENS: [ScreenName, string, string][] = [['overview', 'Systems', 'Systems'], ['technology', 'Technology', 'Research'], ['forces', 'Task forces', 'Forces'], ['diplomacy', 'Diplomacy', 'Diplomacy'], ['intelligence', 'Intelligence', 'Intel'], ['summary', 'Summary', 'Summary']];
const autoplay = () => new URLSearchParams(location.search).has('autoplay');
const REPORT_KEY = 'bof.report';
const reportWanted = () => { try { return localStorage.getItem(REPORT_KEY) !== 'off'; } catch { return true; } };
/** A backup is asked for after this many turns without one (docs/design.md). */
const BACKUP_EVERY = 25;

/** Keeps what the map centres on out from under what floats over it: the side panel, or a phone's header. */
function clear(view: MapView) {
  const rail = document.querySelector('.game:not(.phone) .rail'), head = document.querySelector('.game.float .top');
  view.inset(rail ? rail.getBoundingClientRect().width + 10 : 0, head ? head.getBoundingClientRect().height - 14 : 0);
}

export function GameScreen({ snap }: { snap: Snapshot }) {
  const game = snap.game as Game, meta = snap.meta!;
  const layout = useLayout(), phone = layout === 'phone', tall = useTall(), upright = phone && tall;
  const host = useRef<HTMLDivElement | null>(null);
  const map = useRef<MapView | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>('Map');
  const [overlays, setOverlays] = useState(() => new Set<LayerName>(['names', 'territory']));
  const [sheet, setSheet] = useState<'none' | 'sector' | 'menu' | 'view'>('none');
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const pwa = usePwa();
  const [screen, setScreen] = useState<ScreenName | null>(null);
  const [system, setSystem] = useState<number | null>(null);
  const [force, setForce] = useState<number | null>(null);
  const [aim, setAim] = useState<string | null>(null);
  const [terraformAt, setTerraformAt] = useState<number | null>(null);
  const [deciding, setDeciding] = useState(false);
  const [report, setReport] = useState(false);
  const [autoReport, setAutoReport] = useState(reportWanted);
  const [toast, setToast] = useState('');
  const [backup, setBackup] = useState(false);
  /** The power Diplomacy opens on. */
  const [talkTo, setTalkTo] = useState<number | undefined>(undefined);
  const [retiring, setRetiring] = useState(false);
  /** The turn whose ending has been seen and put away. */
  const [seenEnd, setSeenEnd] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);
  const cloud = useCloud();
  // a new game opens on what to do first; a loaded one does not
  const [steps, setSteps] = useState<'welcome' | 'open' | null>(() => game.empire.turn === 1 && snap.fresh && !snap.practice && !autoplay() ? 'welcome' : null);
  /** Numbers on the map for the worlds a colony ship is choosing between. */
  const [picks, setPicks] = useState<number[]>([]);
  const standing = useQuery<Standing>({ q: 'standing' }, snap.rev);
  const first = useQuery<FirstSteps>({ q: 'steps' }, snap.rev);
  const ending = useQuery<EndingView>({ q: 'ending' }, snap.rev);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const me = game.powers.get(game.player)!;
  const events = snap.events;

  // what a tap on the map means depends on what is open, which the map itself need not know
  const tap = useRef<(cell: number) => void>(() => {});
  tap.current = cell => {
    setPlaying(false);
    setToast('');
    const f = force === null ? undefined : game.fleets.get(force);
    if (!f) { setSelected(cell); return; }
    if (aim === 'terraform') { setTerraformAt(cell); return; }
    // a task force with its orders keeps them until a new destination is asked for
    if (!aim && (cell === f.cell || f.mine?.order)) { setSelected(cell); return; }
    void client.act({ a: 'order', fleet: f.id, order: aim ?? 'move', cell }).then(error => { if (error) setToast(error); else { setAim(null); setSelected(cell); } });
  };
  useEffect(() => {
    const view = new MapView(host.current!, cell => tap.current(cell));
    map.current = view;
    (window as unknown as { __map?: MapView }).__map = view;
    void view.init();
    const rail = () => clear(view);
    rail(); addEventListener('resize', rail);
    return () => { removeEventListener('resize', rail); view.destroy(); };
  }, []);

  // a new turn starts its replay from the first change; a new game looks at the new capital
  useEffect(() => { setAt(0); setPlaying(false); setHidden(false); }, [events]);
  useEffect(() => { setSelected([...game.systems.values()].find(s => s.mine?.capital)?.cell ?? null); }, []);

  const marks = events.map((e, i) => ({ cell: e.cell, n: i + 1, i })).filter(m => m.cell !== null) as { cell: number; n: number; i: number }[];
  const shownMarks = mode === 'Events' || mode === 'Map' ? marks.slice(0, mode === 'Events' ? marks.length : 9) : [];
  useEffect(() => {
    const layers = new Set(mode === 'Overlay' ? overlays : MODE_LAYERS[mode]);
    // a task force on the move shows how far its ships can go
    if (force !== null) { layers.add('range'); layers.add('paths'); }
    map.current?.setData(game, { layers, reach: force === null ? undefined : game.fleets.get(force)?.mine?.reach, selected, unclaimed: meta.unclaimedColor, marks: picks.length ? picks.map((cell, i) => ({ cell, n: i + 1 })) : shownMarks, current: picks.length ? -1 : shownMarks.findIndex(m => m.i === at) });
  }, [game, mode, overlays, selected, at, events, force, picks]);

  const goTo = (i: number) => {
    setAt(i);
    const cell = events[i]?.cell;
    if (cell != null) { map.current?.center(cell); setSelected(cell); }
  };
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => { if (at >= events.length - 1) setPlaying(false); else goTo(at + 1); }, 2200);
    return () => clearTimeout(timer);
  }, [playing, at]);

  const closeAll = () => { setScreen(null); setSystem(null); setForce(null); setAim(null); setSheet('none'); setDeciding(false); setReport(false); setSteps(null); setPicks([]); };
  const endNow = () => { setPlaying(false); setToast(''); closeAll(); void client.endTurn(); };
  /** Ending the turn first shows what still needs a decision, if anything does. */
  const endTurn = () => {
    if (snap.decisions.length && !deciding && !autoplay()) { setSheet('none'); setDeciding(true); }
    else endNow();
  };
  const openForce = (id: number, cell: number) => {
    closeAll(); setForce(id); setSelected(cell);
    // the panel takes some of the map's height, so the sector is centred once that has happened
    setTimeout(() => map.current?.center(cell), 60);
  };
  /** The biggest task force in a sector, newest first: where the ships just added by the cheat mostly are. */
  const showNewShips = (cell: number) => {
    const [best] = [...game.fleets.values()].filter(f => f.mine && f.cell === cell).sort((a, b) => b.count - a.count || b.id - a.id);
    if (best) openForce(best.id, cell); else show(cell);
  };
  const openSystem = (cell: number) => { setSystem(cell); setSheet('none'); setSelected(cell); };
  const openScreen = (s: ScreenName) => { closeAll(); setTalkTo(undefined); setScreen(s); };
  const talk = (id?: number) => { closeAll(); setTalkTo(id); setScreen('diplomacy'); };
  const show = (cell: number) => { closeAll(); setSelected(cell); map.current?.center(cell); };
  /** The game is over for this player: won, lost or left. */
  const finished = !!ending && (ending.dead || ending.retired || !!ending.winner && ending.winner.turn >= game.empire.turn - 1);

  // the browser's Back gesture closes what is open instead of leaving the game
  const open = screen !== null || system !== null || force !== null || sheet !== 'none' || report || deciding || steps !== null;
  // the full screens hide the map entirely, so it need not be redrawn under them
  const mapHidden = system !== null || !!snap.battle || snap.attacks.length > 0 || (screen !== null && screen !== 'standing' && screen !== 'treasury' && screen !== 'cheats' && !(screen === 'forces' && !phone));
  useEffect(() => { const m = map.current; if (m) { m.covered = mapHidden; if (!mapHidden) m.invalidate(); } }, [mapHidden]);
  useEffect(() => { if (map.current) clear(map.current); }, [layout, upright]);
  const pushed = useRef(false);
  const back = useRef(() => {});
  back.current = () => {
    pushed.current = false;
    // a system opened from a list goes back to the list
    if (system !== null && screen !== null) setSystem(null); else closeAll();
  };
  useEffect(() => {
    const popped = () => { if (pushed.current) back.current(); };
    addEventListener('popstate', popped);
    return () => removeEventListener('popstate', popped);
  }, []);
  useEffect(() => {
    try {
      if (open && !pushed.current) { history.pushState({ bof: 1 }, ''); pushed.current = true; }
      else if (!open && pushed.current) { pushed.current = false; history.back(); }
    } catch { /* a frame that may not touch history */ }
  }, [open, system, screen]);
  const go = (d: Decision) => {
    if (d.kind === 'fleet' || (d.kind === 'battle' && d.id >= 0)) openForce(d.id, d.cell!);
    else if (d.cell !== null) { closeAll(); setSelected(d.cell); map.current?.center(d.cell); openSystem(d.cell); }
  };

  /** What a button on a briefing line or a first step does. */
  const onAct = (a: BriefAct) => {
    if (a.do === 'open') { closeAll(); map.current?.center(a.cell); openSystem(a.cell); }
    else if (a.do === 'show') { closeAll(); setSelected(a.cell); map.current?.center(a.cell); }
    else if (a.do === 'force') openForce(a.id, a.cell);
    else if (a.do === 'screen') { if (a.screen === 'diplomacy') talk(a.id); else openScreen(a.screen); }
  };

  useEffect(() => {
    if (snap.turnsPlayed && (events.length || snap.summary?.urgent) && autoReport && !autoplay()) setReport(true);
  }, [snap.turnsPlayed]);

  useEffect(() => {
    let live = true;
    void Promise.all([storage.note<number>(`backup:${snap.seed}`), storage.note<number>(`later:${snap.seed}`)])
      .then(([done, later]) => { if (live) setBackup(!autoplay() && game.empire.turn - Math.max(done ?? 1, later ?? 1) >= BACKUP_EVERY); });
    return () => { live = false; };
  }, [game.empire.turn, screen]);

  const keysNow = useRef({ end: () => {}, close: () => {}, open: (_: ScreenName) => {}, covered: false });
  keysNow.current = { end: endTurn, close: closeAll, open: openScreen, covered: screen !== null || system !== null || report || deciding || retiring || steps !== null || snap.attacks.length > 0 };
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, select, textarea')) return;
      const m = map.current!, k = e.key.toLowerCase();
      // a focused button keeps its own Enter
      if (k === 'escape') keysNow.current.close();
      else if (k === 'f1') keysNow.current.close();
      else if (k === 'f2' || k === 'f3' || k === 'f4') keysNow.current.open(SCREENS[Number(k[1]) - 2][0]);
      // with a screen open, the map's keys are its own
      else if (keysNow.current.covered) return;
      else if (k === 't' || (k === 'enter' && !(e.target as HTMLElement).closest('button'))) keysNow.current.end();
      else if (k === 'arrowleft') m.panBy(80, 0);
      else if (k === 'arrowright') m.panBy(-80, 0);
      else if (k === 'arrowup') m.panBy(0, 80);
      else if (k === 'arrowdown') m.panBy(0, -80);
      else if (k === '+' || k === '=' || k === 'i') m.zoomBy(1.25);
      else if (k === '-' || k === 'o') m.zoomBy(0.8);
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  }, []);

  const e = game.empire, n = snap.decisions.length;
  const barShown = upright && force === null && system === null && !report && !deciding && !retiring && !steps && !snap.battle && !snap.attacks.length && !(finished && seenEnd !== e.turn)
    && (screen === null || screen === 'overview' || screen === 'forces' || screen === 'technology' || screen === 'diplomacy' || screen === 'intelligence' || screen === 'summary');
  const here = sheet === 'menu' || screen === 'intelligence' || screen === 'summary' ? 'menu' : screen === 'overview' || screen === 'forces' ? 'empire' : screen ?? 'map';
  const bar = (key: string) => {
    if (key === 'map') { closeAll(); }
    else if (key === 'menu') { const open = sheet === 'menu'; closeAll(); setSheet(open ? 'none' : 'menu'); }
    else openScreen(key === 'empire' ? 'overview' : key as ScreenName);
  };
  const empireTabs = upright ? <div className="tabs empire-tabs" role="tablist">{([['overview', 'Systems'], ['forces', 'Task forces']] as const).map(([key, label]) =>
    <button key={key} role="tab" aria-selected={screen === key} className={`btn ${screen === key ? 'on' : ''}`} onClick={() => setScreen(key)}>{label}</button>)}</div> : undefined;
  const forceList = <ForceList rev={snap.rev} tabs={empireTabs} inline={!phone} onClose={() => setScreen(null)} onOpen={openForce} />;
  const goal = force === null && standing && !snap.practice;
  const stepsLeft = goal && first && !first.off && first.steps.some(s => !s.done) ? first.steps.filter(s => s.done).length : null;
  const won = standing?.bars.slice(0, 2) ?? [];
  // where the device keeps nothing, a word on the first turn; after that only if the copy to the account fails too
  const inCloud = cloud.state === 'ready' && !cloud.error;
  const saveNote = snap.storage !== 'memory' || snap.practice || cloud.state === 'looking' ? null
    : cloud.error ? 'Not saved' : e.turn > 1 ? null : inCloud ? 'Saved to claude.ai' : 'Not saved';
  const stat = (label: string, value: unknown) => <div className="stat">{label}<b>{value}</b></div>;
  const endButton = <button className="btn pri big end" disabled={snap.busy} onClick={endTurn} data-testid="end-turn">{snap.busy ? 'Resolving…' : upright ? <><b>End turn</b>{n ? <small>{n} to decide</small> : null}</> : n ? `End turn · ${n} to decide` : 'End turn'}</button>;
  const replay = hidden ? null : <Replay game={game} events={events} at={at} playing={playing} canPlay={!reduced} wide={!phone} onHide={phone ? () => { setPlaying(false); setHidden(true); } : undefined} onAt={goTo} onPlay={() => { if (!playing) goTo(at >= events.length - 1 ? 0 : at); setPlaying(!playing); }} />;
  const selectedSystem = selected === null ? undefined : game.systems.get(selected);
  const switcher = (short: boolean) => (
    <>
      {SCREENS.filter(([key]) => !upright || key === 'intelligence' || key === 'summary').map(([key, label, brief]) => <button key={key} className={`btn ${!phone && screen === key ? 'on' : ''}`} onClick={() => openScreen(key)}>{short && !upright ? brief : label}</button>)}
    </>
  );
  const views = (
    <div className="modes" role="toolbar" aria-label="Map mode">
      {MODES.map(m => <button key={m} className={`btn ${m === mode ? 'on' : ''}`} aria-pressed={m === mode} onClick={() => { setMode(m); if (m !== 'Overlay') setSheet('none'); }}>{m}</button>)}
    </div>
  );
  const layers = mode === 'Overlay' ? (
    <div className="panel layers" aria-label="Overlay layers">
      {OVERLAYS.map(([key, label]) => (
        <label key={key}><input type="checkbox" checked={overlays.has(key)} onChange={() => { const next = new Set(overlays); if (!next.delete(key)) next.add(key); setOverlays(next); }} />{label}</label>
      ))}
    </div>
  ) : null;
  const rangeShown = force !== null || mode === 'Military' || (mode === 'Overlay' && overlays.has('range'));
  const legend = rangeShown ? <div className="legend" data-testid="range-key">{(['short', 'medium', 'long'] as const).map((k, i) => {
    const mine = force !== null && game.fleets.get(force)?.mine?.reach === 1 << i;
    return <span key={k} className={`chip ${mine ? 'own' : ''}`} aria-current={mine || undefined}><i className={`key ${k}`} />{['Short range', 'Medium', 'Long'][i]}{mine ? ' ✓' : ''}</span>;
  })}</div>
    : mode === 'Economic' || mode === 'Map' && !phone && game.routes.length ? <div className="legend"><span className="chip"><i className="key short" />Route from your space</span><span className="chip"><i className="key medium" />From another&apos;s</span></div> : null;

  return (
    <div className={`app game ${layout} ${upright ? 'float' : ''} skin-${me.skin} ${force !== null ? 'forcing' : ''} ${barShown ? 'barred' : ''}`} data-testid="game" data-turn={e.turn} data-fleets={game.fleets.size} data-map-hash={snap.mapHash} data-state-hash={snap.stateHash} data-saved-turn={snap.savedTurn} data-busy={snap.busy ? 'yes' : 'no'} data-decisions={n} data-seed={snap.seed}>
      <header className="top">
        <img className="ins" src={insigniaUrl(me.insignia)} alt={me.name} width={phone ? 36 : 44} height={phone ? 36 : 44} />
        {upright ? <div className="brand"><h1>Turn {e.turn}</h1><span className="note">{me.short}</span></div> : phone ? stat('Turn', e.turn) : <div className="brand"><h1>{me.short}</h1><span className="note">Turn {e.turn}</span></div>}
        {upright ? <span className="grow" /> : null}
        <button className="stat money" aria-label={`Treasury: ${e.credits} credits`} onClick={() => { closeAll(); setScreen('treasury'); }}>Credits<b>{e.credits.toLocaleString('en-US')} <small className={e.perTurn < 0 ? 'bad' : 'ok'}>{e.perTurn >= 0 ? '+' : ''}{e.perTurn}</small></b></button>
        {stat('Research', <>{e.research}<small>/turn</small></>)}
        {upright ? null : <span className="grow" />}
        {upright && goal ? <button className="victory" data-testid="goal" aria-label={standing.headline} onClick={() => { closeAll(); setScreen('standing'); }}>
          {won.length ? <>
            <span>Victory</span>
            <span className="track" aria-hidden="true"><i style={{ width: `${Math.min(100, won[0].now)}%` }} /><u style={{ left: `${won[0].goal}%` }} /></span>
            <span>{won.map(b => `${b.now}%`).join(' · ')} of {won[0].goal}%</span>
          </> : <span>{standing.headline}</span>}</button> : null}
        {layout === 'desk' ? <nav aria-label="Screens"><button className="btn on" aria-current="page">Map</button>{switcher(false)}</nav> : null}
        {upright ? null : <button className="btn" aria-label="Menu" aria-expanded={sheet === 'menu'} onClick={() => setSheet(sheet === 'menu' ? 'none' : 'menu')}>&#9776;</button>}
      </header>
      <div className="mm">
        <div className="stage">
          <div className="map" ref={host} data-testid="map" role="application" aria-label="Galaxy map. Drag to move, pinch or use the buttons to zoom, tap a sector to select it." />
          <div className="tools">
            {phone ? upright ? null : <button className="btn" aria-expanded={sheet === 'view'} onClick={() => setSheet(sheet === 'view' ? 'none' : 'view')}>View: {mode} &#9662;</button> : views}
            {upright && stepsLeft !== null ? <button className="btn goal" data-testid="first-steps" aria-label={`First steps ${stepsLeft} of ${first!.steps.length}`} onClick={() => { closeAll(); setSteps('open'); }}>&#9745; {stepsLeft}/{first!.steps.length}</button> : null}
            {!phone ? layers : null}
            {snap.practice ? <span className="chip practice" data-testid="practice-banner">Practice: nothing is saved</span> : null}
            {!upright && goal ? <div className="goals">
              <button className="btn goal" data-testid="goal" onClick={() => { closeAll(); setScreen('standing'); }}>&#9678; {standing.headline}</button>
              {stepsLeft !== null ? <button className="btn goal" data-testid="first-steps" onClick={() => { closeAll(); setSteps('open'); }}>First steps {stepsLeft} of {first!.steps.length}</button> : null}
            </div> : null}
            {saveNote ? <button className={`btn goal ${inCloud ? '' : 'bad'}`} data-testid="save-note" onClick={() => { closeAll(); setScreen('saves'); }}>{saveNote} &#9432;</button> : null}
            {legend}
          </div>
          <div className="zoom">
            {upright ? <button className="btn" aria-label={`View: ${mode}`} aria-expanded={sheet === 'view'} onClick={() => setSheet(sheet === 'view' ? 'none' : 'view')}>&#9636;</button> : null}
            <button className="btn step" aria-label="Zoom in" onClick={() => map.current?.zoomBy(1.3)}>+</button>
            <button className="btn step" aria-label="Zoom out" onClick={() => map.current?.zoomBy(1 / 1.3)}>&minus;</button>
            <button className="btn" aria-label="Home system" onClick={() => map.current?.home()}>&#8962;</button>
          </div>
          {toast || snap.error ? <p className="toast bad" role="alert" onClick={() => { setToast(''); client.clearError(); }}>{toast || snap.error}</p> : null}
          {!snap.practice && backup ? (
            <div className="alert backup" data-testid="backup">
              <span className="grow">{BACKUP_EVERY} turns since your last backup. Keep a copy outside this device.</span>
              <button className="btn pri" onClick={() => void exportGame().then(message => { setToast(message); setBackup(false); })}>Export</button>
              <button className="btn" onClick={() => { void storage.setNote(`later:${snap.seed}`, e.turn); setBackup(false); }}>Later</button>
            </div>
          ) : null}
          {pwa.update ? <button className="btn toast" onClick={pwa.update}>A new version is ready: reload</button> : null}
          <div className="dock">
            {force === null ? replay : null}
            {phone && force === null ? upright ? <>
              {replay && events.length ? null : <IdleTiles game={game} onPick={openForce} />}
              <div className="dock-row">
                <SectorCard game={game} cell={selected} open={sheet === 'sector'} onToggle={() => setSheet(sheet === 'sector' ? 'none' : 'sector')} />
                {endButton}
              </div>
            </> : <>
              <button className="btn peek" onClick={() => setSheet(sheet === 'sector' ? 'none' : 'sector')} aria-expanded={sheet === 'sector'}>
                <span className="grow">{selected === null ? 'Empire and task forces' : selectedSystem?.vis === 0 ? 'Unexplored star' : sectorName(game, selected)}{selectedSystem?.mine ? ` · pop ${selectedSystem.pop}/${selectedSystem.mine.max} · ${selectedSystem.mine.morale}` : ''}</span><span aria-hidden="true">{sheet === 'sector' ? '▼' : '▲'}</span>
              </button>
              {endButton}
            </> : null}
          </div>
        </div>
        {phone ? (force === null ? null : <ForcePanel key={force} force={force} rev={snap.rev} aim={aim} onAim={setAim} onClose={() => { setForce(null); setAim(null); setPicks([]); }} onSelect={id => openForce(id, game.fleets.get(id)?.cell ?? selected!)} onEndTurn={endTurn} onPicks={setPicks} />) : (
          <aside className="rail">
            {layout === 'tablet' ? <nav className="switch" aria-label="Screens">{switcher(true)}</nav> : null}
            {screen === 'forces' && force === null ? forceList : <div className="scroll">
              {force !== null ? <ForcePanel key={force} force={force} rev={snap.rev} aim={aim} onAim={setAim} onClose={() => { setForce(null); setAim(null); setPicks([]); }} onSelect={id => openForce(id, game.fleets.get(id)?.cell ?? selected!)} onPicks={setPicks} />
                : <><SectorPanel game={game} cell={selected} onSystem={openSystem} onForce={openForce} onTalk={talk} /><EmpirePanel game={game} /><FleetsPanel game={game} onPick={openForce} /></>}
            </div>}
            {endButton}
          </aside>
        )}
      </div>
      {barShown ? <nav className="bottombar" aria-label="Screens">
        {BAR.map(([key, label, icon]) => <button key={key} className={`btn ${here === key ? 'on' : ''}`} aria-current={here === key ? 'page' : undefined} aria-label={key === 'menu' ? 'More: menu' : undefined} onClick={() => bar(key)}><span aria-hidden="true">{icon}</span>{label}</button>)}
      </nav> : null}
      {phone && sheet === 'view' ? (
        <div className="sheet view-sheet" role="dialog" aria-label="Map view">
          <button className="btn" onClick={() => setSheet('none')}>Close</button>
          {views}
          {layers}
        </div>
      ) : null}
      {phone && sheet === 'sector' ? (
        <div className="sheet" role="dialog" aria-label="Sector details">
          <button className="btn" onClick={() => setSheet('none')}>Close</button>
          <SectorPanel game={game} cell={selected} onSystem={openSystem} onForce={openForce} onTalk={talk} /><EmpirePanel game={game} /><FleetsPanel game={game} onPick={openForce} />
        </div>
      ) : null}
      {sheet === 'menu' ? (
        <div className="sheet menu" role="dialog" aria-label="Menu">
          <button className="btn" onClick={() => setSheet('none')}>Close</button>
          {phone ? <nav className="goto" aria-label="Go to">{switcher(true)}</nav> : null}
          {snap.practice ? <button className="btn" onClick={client.quit}>Leave practice</button> : <button className="btn" onClick={() => { closeAll(); setScreen('saves'); }}>Save, load and export</button>}
          <button className="btn" onClick={() => { closeAll(); setReport(true); }}>Turn report</button>
          <button className="btn" onClick={() => { closeAll(); setScreen('treasury'); }}>Spend credits</button>
          <button className="btn" onClick={() => { closeAll(); setScreen('standing'); }}>Standing</button>
          <button className="btn" onClick={() => openScreen('ending')}>Hall of Fame and score</button>
          {ending && !ending.retired && !ending.dead ? <button className="btn" data-testid="retire" onClick={() => { setSheet('none'); setRetiring(true); }}>Retire</button> : null}
          <button className="btn" onClick={() => { closeAll(); setScreen('cheats'); }}>Cheats (testing)</button>
          <Report events={events} />
          <InstallHint title={meta.title} />
          <div className="panel">
            <h2>Game</h2>
            <p className="note" data-testid="storage">{STORAGE_TEXT[pwa.storage]}</p>
            <p className="note">{pwa.offline ? 'Ready to play offline.' : 'Not yet available offline.'}</p>
            <p className="note">{storageNote(snap.storage, inCloud)} The game is saved every turn.{cloud.state === 'ready' ? cloud.error ? ` ${cloud.error}` : snap.storage === 'memory' ? '' : ' A copy goes to your claude.ai account.' : ''}</p>
            <button className="btn" onClick={() => client.quit()}>New game</button>
          </div>
          <div className="panel">
            <h2>Credits</h2>
            <p className="note">Ship, planet, star and insignia art and the game data come from BotF2 (github.com/BotF2/BotF2), shrunk and converted, under CC BY-SA 2.0 (creativecommons.org/licenses/by-sa/2.0). Ship models: the BotF2 team. Insignias: Joel Bailey and Zeleni. Planet textures: Mathias Koehler and Jonathan Hill.</p>
          </div>
        </div>
      ) : null}
      {screen === 'overview' ? <Overview tabs={empireTabs} rev={snap.rev} onClose={() => setScreen(null)} onOpen={openSystem} /> : null}
      {screen === 'technology' ? <Technology rev={snap.rev} onClose={() => setScreen(null)} /> : null}
      {screen === 'forces' && phone ? forceList : null}
      {screen === 'saves' ? <Saves inGame onClose={() => setScreen(null)} /> : null}
      {screen === 'diplomacy' ? <Diplomacy key={talkTo ?? 'all'} rev={snap.rev} start={talkTo} onClose={() => setScreen(null)} onShow={show} /> : null}
      {screen === 'intelligence' ? <Intelligence rev={snap.rev} onClose={() => setScreen(null)} /> : null}
      {screen === 'summary' ? <Summary rev={snap.rev} onClose={() => setScreen(null)} onShow={show} onOpen={openSystem} onTalk={talk} /> : null}
      {screen === 'ending' ? <EndScreen rev={snap.rev} onClose={() => setScreen(null)} /> : null}
      {retiring ? <Confirm text="Retire from this game? You see the Power Graph and your final score, and can play no more turns of it." yes="Retire" onNo={() => setRetiring(false)} onYes={() => { setRetiring(false); void client.act({ a: 'retire' }).then(() => { setSeenEnd(null); openScreen('ending'); }); }} /> : null}
      {screen === 'treasury' ? <Treasury rev={snap.rev} onClose={() => setScreen(null)} onOpen={openSystem} /> : null}
      {screen === 'cheats' ? <Cheats rev={snap.rev} credits={e.credits} onClose={() => setScreen(null)} onShow={showNewShips} /> : null}
      {screen === 'standing' ? <StandingSheet rev={snap.rev} onClose={() => setScreen(null)} onTalk={talk} /> : null}
      {steps ? <StepsSheet rev={snap.rev} welcome={steps === 'welcome'} onAct={onAct} onClose={() => setSteps(null)} /> : null}
      {system !== null ? <SystemScreen key={system} cell={system} rev={snap.rev} onClose={() => setSystem(null)} /> : null}
      {terraformAt !== null && force !== null ? <TerraformPick force={force} cell={terraformAt} rev={snap.rev} onDone={error => { setTerraformAt(null); setAim(null); if (error) setToast(error); }} /> : null}
      {deciding ? <Decide turn={e.turn} list={snap.decisions} rev={snap.rev} onAct={onAct} onGo={go} onEnd={endNow} onClose={() => setDeciding(false)} /> : null}
      {report && !snap.attacks.length ? <TurnReport game={game} turn={e.turn} events={events} summary={snap.summary} decisions={snap.decisions} rev={snap.rev} onAct={onAct} onGo={d => { setReport(false); go(d); }} auto={autoReport}
        onAuto={on => { setAutoReport(on); try { localStorage.setItem(REPORT_KEY, on ? 'on' : 'off'); } catch { /* private browsing */ } }}
        onShow={cell => { setReport(false); setSelected(cell); map.current?.center(cell); }} onOpen={cell => { setReport(false); openSystem(cell); }} onClose={() => setReport(false)} /> : null}
      {snap.attacks.length ? <AttackResults list={snap.attacks} onClose={client.clearAttacks} closeLabel="Continue" /> : null}
      {finished && seenEnd !== e.turn && !report && !snap.attacks.length && screen !== 'ending' ? <EndScreen rev={snap.rev} onClose={() => setSeenEnd(e.turn)} /> : null}
      {!finished && !report && !snap.attacks.length && !deciding && screen === null && system === null && !snap.busy && !autoplay() ? <FirstContact rev={snap.rev} onTalk={talk} onShow={show} /> : null}
    </div>
  );
}
