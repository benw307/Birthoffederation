// Every option of the setup screen (rules section 15).
import { useState } from 'react';
import { client, useClient } from './client.ts';
import { HallList } from './screens/Ending.tsx';
import { Screen } from './screens/common.tsx';
import { Saves } from './screens/Saves.tsx';
import { fetchSave, useCloud } from './cloud.ts';
import { insigniaUrl } from './art.ts';
import { keepStorage, usePwa, STORAGE_TEXT } from './pwa.ts';
import { InstallHint } from './InstallHint.tsx';
import type { Meta, PracticeKind } from '../../../packages/worker/src/protocol.ts';

type Choice = { value: string; label: string; off?: boolean };
function Pick({ label, choices, value, onPick }: { label: string; choices: Choice[]; value: string; onPick: (v: string) => void }) {
  return (
    <div className="pick" role="radiogroup" aria-label={label}>
      {choices.map(c => (
        <button key={c.value} role="radio" aria-checked={c.value === value} disabled={c.off} className={`btn ${c.value === value ? 'on' : ''} ${c.off ? 'off' : ''}`} onClick={() => onPick(c.value)}>
          {c.value === value ? <span aria-hidden="true">&#10003;</span> : null}{c.label}
        </button>
      ))}
    </div>
  );
}
const PRACTICE: [PracticeKind, string][] = [['fleet', 'Fleet battle'], ['cloak', 'Cloaked ships'], ['big', 'Big battle'], ['watch', 'Watch others'], ['attack', 'Attack a system']];
/** Games set up to try the strategy screens, played on the whole game screen. */
const SCENARIOS: [PracticeKind, string][] = [['diplomacy', 'Diplomacy'], ['intelligence', 'Intelligence'], ['ending', 'An ending']];
const same = (list: string[]): Choice[] => list.map(v => ({ value: v, label: v }));

export function NewGame({ meta, busy }: { meta: Meta; busy: boolean }) {
  const d = meta.defaults;
  const [empire, setEmpire] = useState(0);
  const [levels, setLevels] = useState(() => meta.empires.map(() => d.level));
  const [levelFor, setLevelFor] = useState('all');
  const [size, setSize] = useState(d.size);
  const [map, setMap] = useState(d.map);
  const [shape, setShape] = useState(d.shape);
  const [minorRaces, setMinorRaces] = useState(d.minorRaces);
  const [difficulty, setDifficulty] = useState(d.difficulty);
  const [events, setEvents] = useState(d.events);
  const [combat, setCombat] = useState(d.combat);
  const [victory, setVictory] = useState(d.victory);
  const [limit, setLimit] = useState(false);
  const [turns, setTurns] = useState(String(meta.turnLimit));
  const [seed, setSeed] = useState('');
  const pwa = usePwa();
  const { resume, error, practiceSave } = useClient();
  const [loading, setLoading] = useState(false);
  // offered when claude.ai holds a later save than this device does, or this device has none
  const cloud = useCloud();
  const newest = cloud.entries[0];
  const newer = newest && (!resume || newest.when > resume.when + 60_000 && !(newest.seed === resume.seed && newest.turn === resume.turn)) ? newest : null;
  const [testing, setTesting] = useState(false);
  const [fame, setFame] = useState(false);
  // on a phone the page is very long, so only the choices most games change are shown at first
  const [more, setMore] = useState(() => innerWidth >= 700 && innerHeight >= 500);

  const chosen = meta.empires[empire];
  const shown = levelFor === 'all' ? empire : Number(levelFor);
  const level = levelFor === 'all' && !levels.every(l => l === levels[0]) ? '' : levels[shown];
  const { tech, systems, races } = meta.levels.find(l => l.key === levels[shown])!;
  const starts = `${systems} ${systems === 1 ? 'world' : 'worlds'}${races ? ` and ${races} ${races === 1 ? 'race' : 'races'} already yours` : ''}`;
  const bonus = meta.difficulties.find(x => x.key === difficulty)!.aiPct;
  const note = bonus === 0 ? `${difficulty}: AI gets no bonuses.`
    : `${difficulty}: AI ${bonus > 0 ? 'gets' : 'loses'} ${Math.abs(bonus)}% credits, population and morale.`;

  const start = () => {
    void keepStorage();
    const params = new URLSearchParams(location.search);
    void client.newGame({
      empire, size, map, shape, minorRaces, difficulty, events, combat, victory, level: levels,
      turnLimit: limit ? Math.max(1, Math.floor(Number(turns)) || meta.turnLimit) : 0,
      // a galaxy can be replayed from its seed; without one, a new one each time
      seed: seed.trim() ? Number(seed) >>> 0 : crypto.getRandomValues(new Uint32Array(1))[0] >>> 1,
      ...params.has('autoplay') && { autoplay: true },
      ...params.has('bench') && { bench: { fleets: Number(params.get('bench')) || 500 } }
    });
  };
  const startButton = <button className="btn pri big" disabled={busy} onClick={start} data-testid="start">{busy ? 'Making the galaxy…' : `Start as the ${chosen.short}`}</button>;

  return (
    <div className={`app skin-${chosen.skin}`}>
      <header className="top"><h1>New game</h1><span className="grow" /><button className="btn" data-testid="practice-open" onClick={() => setTesting(true)}>Practice</button><button className="btn" data-testid="hall-open" onClick={() => setFame(true)}>Hall of Fame</button><button className="btn" onClick={() => setLoading(true)}>Load Game</button></header>
      <main className="setup">
        {error ? <p className="alert bad hint" role="alert">{error}</p> : null}
        {resume ? <button className="btn pri big hint" data-testid="continue" disabled={busy} onClick={() => void client.load(resume.bytes)}>Continue · turn {resume.turn}, {resume.empire}</button> : null}
        {newer ? <button className="btn big hint" data-testid="continue-cloud" disabled={busy} onClick={() => void fetchSave(newer).then(b => client.load(b), () => setLoading(true))}>Continue from {newer.device} · turn {newer.turn}, {newer.empire}</button> : null}
        <section className="emp" aria-label="Empire selection">
          <h2>Empire Selection</h2>
          {meta.empires.map((e, i) => (
            <button key={e.id} className={`panel card ${i === empire ? 'sel' : ''}`} aria-pressed={i === empire} onClick={() => setEmpire(i)}>
              <img className="ins" src={insigniaUrl(e.insignia)} alt="" width={44} height={44} />
              <span><b>{e.name}</b>{i === empire ? <span className="chip gold">&#10003; Chosen</span> : null}<span className="small dim block">{e.blurb}</span></span>
            </button>
          ))}
        </section>
        <section className="opts" aria-label="Galaxy and game">
          <div className="panel"><h2>Galaxy Size</h2><Pick label="Galaxy Size" choices={same(meta.sizes.map(s => s.key))} value={size} onPick={setSize} />
            <p className="note">{meta.sizes.find(s => s.key === size)!.w} &times; {meta.sizes.find(s => s.key === size)!.h} sectors</p></div>
          <div className="panel"><h2>Difficulty</h2><Pick label="Difficulty" choices={same(meta.difficulties.map(x => x.key))} value={difficulty} onPick={setDifficulty} />
            <p className="note ok" data-testid="ai-bonus">&#9432; {note}</p></div>
          <button className="btn more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Fewer options' : 'More options'}</button>
          {more ? <>
            <div className="panel">
              <h2>Civilization Level <em>{meta.empires[shown].short} &middot; tech {tech}</em></h2>
              <Pick label="Civilization Level" choices={same(meta.levels.map(l => l.key))} value={level}
                onPick={v => setLevels(levels.map((old, i) => levelFor === 'all' || i === Number(levelFor) ? v : old))} />
              <p className="note" data-testid="level-starts">Starts with {starts}.</p>
              <label className="field">Set for
                <select value={levelFor} onChange={e => setLevelFor(e.target.value)}>
                  <option value="all">All empires</option>
                  {meta.empires.map((e, i) => <option key={e.id} value={String(i)}>{e.short}: {levels[i]}</option>)}
                </select>
              </label>
            </div>
            <div className="panel"><h2>Galaxy Map</h2><Pick label="Galaxy Map" choices={meta.maps.map(v => ({ value: v, label: v, off: v === 'Canon' && !meta.canonSizes.includes(size) }))} value={meta.canonSizes.includes(size) ? map : 'Random'} onPick={setMap} />
              <p className="note">{!meta.canonSizes.includes(size) ? `${size} maps are too crowded for the canon map.` : map === 'Canon' ? 'The empires and the best-known races start where the shows put them.' : 'Everyone starts somewhere new.'}</p></div>
            <div className="panel"><h2>Galaxy Shape</h2><Pick label="Galaxy Shape" choices={same(meta.shapes)} value={shape} onPick={setShape} /></div>
            <div className="panel"><h2>Minor Races <em>up to {Math.max(...meta.minorRaces.map(m => m.count))}</em></h2><Pick label="Minor Races" choices={same(meta.minorRaces.map(m => m.key))} value={minorRaces} onPick={setMinorRaces} /></div>
            <div className="panel">
              <h2>Victory Conditions</h2>
              <Pick label="Victory Conditions" choices={[...same(meta.victory), { value: 'Team Play', label: 'Team Play', off: true }]} value={victory} onPick={setVictory} />
              <p className="note">Team Play needs multiplayer.</p>
              <Pick label="Turn limit" choices={[{ value: 'off', label: 'No turn limit' }, { value: 'on', label: 'Turn limit' }]} value={limit ? 'on' : 'off'} onPick={v => setLimit(v === 'on')} />
              {limit ? <label className="field">Turns<input type="number" inputMode="numeric" min={1} value={turns} onChange={e => setTurns(e.target.value)} /></label> : null}
            </div>
            <div className="panel">
              <h2>Random Events</h2>
              <Pick label="Random Events" choices={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} value={events ? 'on' : 'off'} onPick={v => setEvents(v === 'on')} />
              <h2 className="second">Tactical Combat</h2>
              <Pick label="Tactical Combat" choices={same(meta.combat)} value={combat} onPick={setCombat} />
              <p className="note">Manual: you are asked before each of your battles. Automatic: the computer fights them.</p>
            </div>
            <div className="panel">
              <h2>Galaxy seed</h2>
              <label className="field">Optional<input type="number" inputMode="numeric" min={0} value={seed} placeholder="random" onChange={e => setSeed(e.target.value)} data-testid="seed" /></label>
            </div>
          </> : null}
          <p className="note" data-testid="storage">{STORAGE_TEXT[pwa.storage]}</p>
        </section>
        <InstallHint title={meta.title} />
      </main>
      <footer className="foot"><p className="note ok">&#9432; {note}</p>{startButton}</footer>
      {testing ? (
        <div className="veil" role="dialog" aria-label="Test battle">
          <div className="panel ask" data-testid="practice-panel">
            <h2>Practice</h2>
            <p className="note">Ready-made games to try things without playing up to them. Your own game, its saves and your Hall of Fame are not touched.</p>
            <h3>Battles</h3>
            <div className="practice-buttons">
              {PRACTICE.map(([kind, label]) => <button key={kind} className="btn" data-practice={kind} disabled={busy} onClick={() => void client.practice(kind)}>{label}</button>)}
              {practiceSave ? <button className="btn pri" data-testid="practice-resume" disabled={busy} onClick={() => void client.load(practiceSave.bytes)}>Resume practice battle</button> : null}
            </div>
            <h3>Strategy</h3>
            <div className="practice-buttons">
              {SCENARIOS.map(([kind, label]) => <button key={kind} className="btn" data-practice={kind} disabled={busy} onClick={() => void client.practice(kind)}>{label}</button>)}
            </div>
            <button className="btn" onClick={() => setTesting(false)}>Close</button>
          </div>
        </div>
      ) : null}
      {loading ? <Saves inGame={false} onClose={() => setLoading(false)} /> : null}
      {fame ? <Screen id="hall" title="Hall of Fame" onClose={() => setFame(false)}><div className="rows"><HallList /></div></Screen> : null}
    </div>
  );
}
