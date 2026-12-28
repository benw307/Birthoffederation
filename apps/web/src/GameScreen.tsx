// The Main Galactic screen: the map with its five modes, and the shell around it for each size of device.
import { useEffect, useRef, useState } from 'react';
import { client } from './client.ts';
import { insigniaUrl } from './art.ts';
import { MapView } from './map/MapView.ts';
import type { LayerName } from './map/MapView.ts';
import { EmpirePanel, FleetsPanel, Replay, Report, SectorPanel, sectorName } from './panels.tsx';
import { InstallHint } from './InstallHint.tsx';
import { usePwa, STORAGE_TEXT } from './pwa.ts';
import type { Snapshot, Game } from './client.ts';

type Layout = 'phone' | 'tablet' | 'desk';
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
const SCREENS = ['Systems', 'Technology', 'Task forces', 'Diplomacy', 'Intelligence'];

export function GameScreen({ snap }: { snap: Snapshot }) {
  const game = snap.game as Game, meta = snap.meta!;
  const layout = useLayout(), phone = layout === 'phone';
  const host = useRef<HTMLDivElement | null>(null);
  const map = useRef<MapView | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>('Map');
  const [overlays, setOverlays] = useState(() => new Set<LayerName>(['names', 'territory']));
  const [sheet, setSheet] = useState<'none' | 'sector' | 'menu' | 'view'>('none');
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const pwa = usePwa();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const me = game.powers.get(game.player)!;
  const events = snap.events;

  useEffect(() => {
    const view = new MapView(host.current!, cell => { setSelected(cell); setPlaying(false); });
    map.current = view;
    (window as unknown as { __map?: MapView }).__map = view;
    void view.init();
    return () => view.destroy();
  }, []);

  // a new turn starts its replay from the first change; a new game looks at the new capital
  useEffect(() => { setAt(0); setPlaying(false); }, [events]);
  useEffect(() => { setSelected([...game.systems.values()].find(s => s.mine?.capital)?.cell ?? null); }, []);

  const marks = events.map((e, i) => ({ cell: e.cell, n: i + 1, i })).filter(m => m.cell !== null) as { cell: number; n: number; i: number }[];
  const shownMarks = mode === 'Events' || mode === 'Map' ? marks.slice(0, mode === 'Events' ? marks.length : 9) : [];
  useEffect(() => {
    map.current?.setData(game, {
      layers: mode === 'Overlay' ? overlays : new Set(MODE_LAYERS[mode]), selected, unclaimed: meta.unclaimedColor,
      marks: shownMarks, current: shownMarks.findIndex(m => m.i === at)
    });
  }, [game, mode, overlays, selected, at, events]);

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

  const endTurn = () => { setPlaying(false); void client.endTurn(); };
  const pick = (cell: number) => { setSelected(cell); map.current?.center(cell); };

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, select, textarea')) return;
      const m = map.current!, k = e.key.toLowerCase();
      // a focused button keeps its own Enter
      if (k === 't' || (k === 'enter' && !(e.target as HTMLElement).closest('button'))) endTurn();
      else if (k === 'arrowleft') m.panBy(80, 0);
      else if (k === 'arrowright') m.panBy(-80, 0);
      else if (k === 'arrowup') m.panBy(0, 80);
      else if (k === 'arrowdown') m.panBy(0, -80);
      else if (k === '+' || k === '=' || k === 'i') m.zoomBy(1.25);
      else if (k === '-' || k === 'o') m.zoomBy(0.8);
      else if (k === 'escape') setSheet('none');
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  }, []);

  const e = game.empire, n = snap.decisions.length;
  const stat = (label: string, value: unknown) => <div className="stat">{label}<b>{value}</b></div>;
  const endButton = <button className="btn pri big end" disabled={snap.busy} onClick={endTurn} data-testid="end-turn">{snap.busy ? 'Resolving…' : n ? `End turn · ${n} to decide` : 'End turn'}</button>;
  const replay = <Replay game={game} events={events} at={at} playing={playing} canPlay={!reduced} wide={!phone} onAt={goTo} onPlay={() => { if (!playing) goTo(at >= events.length - 1 ? 0 : at); setPlaying(!playing); }} />;
  const selectedSystem = selected === null ? undefined : game.systems.get(selected);
  const views = (
    <div className="modes" role="toolbar" aria-label="Map mode">
      {MODES.map(m => <button key={m} className={`btn ${m === mode ? 'on' : ''}`} aria-pressed={m === mode} onClick={() => setMode(m)}>{m}</button>)}
    </div>
  );
  const layers = mode === 'Overlay' ? (
    <div className="panel layers" aria-label="Overlay layers">
      {OVERLAYS.map(([key, label]) => (
        <label key={key}><input type="checkbox" checked={overlays.has(key)} onChange={() => { const next = new Set(overlays); if (!next.delete(key)) next.add(key); setOverlays(next); }} />{label}</label>
      ))}
    </div>
  ) : null;
  const rangeShown = mode === 'Military' || (mode === 'Overlay' && overlays.has('range'));
  const legend = rangeShown ? <div className="legend"><span className="chip"><i className="key short" />Short range</span><span className="chip"><i className="key medium" />Medium</span><span className="chip"><i className="key long" />Long</span></div>
    : mode === 'Economic' || mode === 'Map' && !phone && game.routes.length ? <div className="legend"><span className="chip"><i className="key short" />Route from your space</span><span className="chip"><i className="key medium" />From another&apos;s</span></div> : null;

  return (
    <div className={`app game ${layout} skin-${me.skin}`} data-testid="game" data-turn={e.turn} data-fleets={game.fleets.size} data-map-hash={snap.mapHash} data-state-hash={snap.stateHash}>
      <header className="top">
        <img className="ins" src={insigniaUrl(me.insignia)} alt={me.name} width={phone ? 36 : 44} height={phone ? 36 : 44} />
        {phone ? stat('Turn', e.turn) : <div className="brand"><h1>{me.short}</h1><span className="note">Turn {e.turn}</span></div>}
        {stat('Credits', <>{e.credits.toLocaleString('en-US')} <small className={e.perTurn < 0 ? 'bad' : 'ok'}>{e.perTurn >= 0 ? '+' : ''}{e.perTurn}</small></>)}
        {stat('Research', <>{e.research}<small>/turn</small></>)}
        <span className="grow" />
        {layout === 'desk' ? <nav aria-label="Screens"><button className="btn on" aria-current="page">Map</button>{SCREENS.map(s => <button key={s} className="btn off" disabled title="Not built yet">{s}</button>)}</nav> : null}
        <button className="btn" aria-label="Menu" aria-expanded={sheet === 'menu'} onClick={() => setSheet(sheet === 'menu' ? 'none' : 'menu')}>&#9776;</button>
      </header>
      <div className="mm">
        <div className="stage">
          <div className="map" ref={host} data-testid="map" role="application" aria-label="Galaxy map. Drag to move, pinch or use the buttons to zoom, tap a sector to select it." />
          <div className="tools">
            {phone ? <button className="btn" aria-expanded={sheet === 'view'} onClick={() => setSheet(sheet === 'view' ? 'none' : 'view')}>View: {mode} &#9662;</button> : views}
            {phone && sheet === 'view' ? views : null}
            {!phone || sheet === 'view' ? layers : null}
            {legend}
          </div>
          <div className="zoom">
            <button className="btn" aria-label="Zoom in" onClick={() => map.current?.zoomBy(1.3)}>+</button>
            <button className="btn" aria-label="Zoom out" onClick={() => map.current?.zoomBy(1 / 1.3)}>&minus;</button>
            <button className="btn" aria-label="Home system" onClick={() => map.current?.home()}>&#8962;</button>
          </div>
          {snap.error ? <p className="toast bad" role="alert">{snap.error}</p> : null}
          {pwa.update ? <button className="btn toast" onClick={pwa.update}>A new version is ready: reload</button> : null}
          {game.winner && game.winner.turn >= e.turn - 1 ? (
            <div className="panel winner" role="dialog"><h2>Victory</h2><p>{game.powers.get(game.winner.empire)?.name} won by {game.winner.how}.</p>
              <button className="btn pri" onClick={() => client.keepPlaying()}>Keep playing</button></div>
          ) : null}
          <div className="dock">
            {replay}
            {phone ? <>
              <button className="btn peek" onClick={() => setSheet(sheet === 'sector' ? 'none' : 'sector')} aria-expanded={sheet === 'sector'}>
                <span className="grow">{selected === null ? 'Empire and task forces' : selectedSystem?.vis === 0 ? 'Unexplored star' : sectorName(game, selected)}{selectedSystem?.mine ? ` · pop ${selectedSystem.pop}/${selectedSystem.mine.max} · ${selectedSystem.mine.morale}` : ''}</span><span aria-hidden="true">{sheet === 'sector' ? '▼' : '▲'}</span>
              </button>
              {endButton}
            </> : null}
          </div>
        </div>
        {phone ? null : (
          <aside className="rail">
            <div className="scroll"><SectorPanel game={game} cell={selected} /><EmpirePanel game={game} /><FleetsPanel game={game} onPick={pick} /></div>
            {endButton}
          </aside>
        )}
      </div>
      {phone && sheet === 'sector' ? (
        <div className="sheet" role="dialog" aria-label="Sector details">
          <button className="btn" onClick={() => setSheet('none')}>Close</button>
          <SectorPanel game={game} cell={selected} /><EmpirePanel game={game} /><FleetsPanel game={game} onPick={cell => { setSheet('none'); pick(cell); }} />
        </div>
      ) : null}
      {sheet === 'menu' ? (
        <div className="sheet menu" role="dialog" aria-label="Menu">
          <button className="btn" onClick={() => setSheet('none')}>Close</button>
          <Report events={events} />
          <InstallHint title={meta.title} />
          <div className="panel">
            <h2>Game</h2>
            <p className="note" data-testid="storage">{STORAGE_TEXT[pwa.storage]}</p>
            <p className="note">{pwa.offline ? 'Ready to play offline.' : 'Not yet available offline.'}</p>
            <p className="note">Saved games arrive in Phase 3: leaving or reloading loses this game.</p>
            <button className="btn" onClick={() => client.quit()}>New game</button>
          </div>
          <div className="panel">
            <h2>Credits</h2>
            <p className="note">Ship, planet, star and insignia art and the game data come from BotF2 (github.com/BotF2/BotF2), shrunk and converted, under CC BY-SA 2.0 (creativecommons.org/licenses/by-sa/2.0). Ship models: the BotF2 team. Insignias: Joel Bailey and Zeleni. Planet textures: Mathias Koehler and Jonathan Hill.</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
