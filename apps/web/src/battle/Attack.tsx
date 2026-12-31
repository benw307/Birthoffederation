// The Attack System screens (rules section 7): what the attack faces, and afterwards what it did.
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { client, useQuery } from '../client.ts';
import { Screen } from '../screens/common.tsx';
import type { AttackResult, AttackView } from '../../../../packages/worker/src/protocol.ts';

const tile = (label: string, value: unknown) => <div className="tile">{label}<b>{value}</b></div>;

export function AttackScreen({ fleet, rev, onClose, onGo, goLabel }: {
  fleet: number; rev: number; onClose: () => void;
  /** For the practice attack: the button that ends the turn. */
  onGo?: () => void; goLabel?: string;
}) {
  const a = useQuery<AttackView | null>({ q: 'attack', fleet }, rev);
  const [error, setError] = useState('');
  // opened from inside the task force panel, which would trap the screen under the header and map buttons
  const over = (screen: ReactNode) => { const game = document.querySelector('[data-testid="game"]'); return game ? createPortal(screen, game) : <>{screen}</>; };
  if (!a) return over(<Screen id="attack" title="Attack System" onClose={onClose}><p className="dim">There is nothing to attack in sight.</p></Screen>);
  const order = (o: string, liberate?: boolean) => void client.act({ a: 'order', fleet: a.fleet, order: o, cell: a.cell, ...liberate !== undefined && { liberate } }).then(e => setError(e ?? ''));
  // batteries fight in the battle before the attack: if it destroys them all, the troops land the same turn
  const mayLand = !a.land && a.batteries > 0 && a.transports > 0 && a.troops > 0 && a.troops * 2 >= a.defence && (a.shield === 0 || a.fire > a.shield);
  const next = a.blocked ? 'Their warships are in the way. Beat them before the attack can go on.'
    : a.land ? `Your transports land this turn, with a ${a.odds}% chance of taking the system. All ${a.transports} are lost in the assault, win or lose.`
      : mayLand ? `Their batteries fight your ships first. If that battle destroys them all, your transports land this turn and all ${a.transports} are lost, win or lose. If any battery survives, your ships only bombard.`
      : !a.fire ? (a.transports ? 'You have no armed ships, and the troops cannot land yet.' : 'You have no armed ships or troops here.')
        : a.transports && !a.defencesDown ? 'The batteries and shields must go before troops can land. Your ships bombard this turn.'
          : a.transports ? 'The troops wait: they are less than half the defence. Your ships bombard this turn.'
            : 'Your ships bombard this turn. With no transports the system cannot be taken.';
  return over(
    <Screen id="attack" title={`Attack ${a.system}`} sub={`Held by the ${a.owner} · population ${a.population}`} onClose={onClose}>
      <div className="panel">
        <h2>Batteries and shields</h2>
        <div className="tiles">{tile('Batteries powered', a.batteries)}{tile('Shield strength', a.shield)}{tile('Your firepower', a.fire)}</div>
        <p className="small">{a.defencesDown ? 'Their defences are down.' : a.batteries ? `${a.batteries} orbital batter${a.batteries === 1 ? 'y fires' : 'ies fire'} back in the battle before the attack.` : 'The planetary shields hold off your fire.'}</p>
      </div>
      <div className="panel">
        <h2>Bombardment</h2>
        {a.fire > a.shield ? <p className="small">A turn of bombardment would kill about {a.bombard.pop} population and destroy up to {a.bombard.facilities} facilities{a.bombard.battery ? ', and knock out a battery' : ''}.</p>
          : <p className="small">{a.fire ? 'The shields absorb everything your ships can fire.' : 'No armed ships.'}</p>}
      </div>
      <div className="panel">
        <h2>Troops</h2>
        <div className="tiles">{tile('Your troops', a.troops)}{tile('Their defence', a.defence)}{tile('Transports', a.transports)}</div>
        {a.canLiberate ? (
          <div className="two" role="radiogroup" aria-label="Liberate or subjugate">
            <button className={`btn ${a.liberate ? 'on' : ''}`} role="radio" aria-checked={a.liberate} onClick={() => order('attack', true)}>Liberate</button>
            <button className={`btn ${a.ordered && !a.liberate ? 'on' : ''}`} role="radio" aria-checked={a.ordered && !a.liberate} onClick={() => order('attack', false)}>Subjugate</button>
          </div>
        ) : null}
        {a.canLiberate ? <p className="note">Liberate gives the system back to its own people, who may help the assault.</p> : null}
      </div>
      <p className="note" data-testid="attack-outlook">{next}</p>
      {!a.here ? <p className="note warn">The task force is not there yet. The attack starts when it arrives.</p> : null}
      {error ? <p className="bad" role="alert">{error}</p> : null}
      {a.ordered ? <button className="btn" data-testid="attack-cancel" onClick={() => void client.act({ a: 'halt', fleet: a.fleet })}>Call off the attack</button>
        : <button className="btn pri big" data-testid="attack-order" onClick={() => order('attack')}>Order the attack</button>}
      {onGo && a.ordered ? <button className="btn pri big" data-testid="attack-go" onClick={onGo}>{goLabel}</button> : null}
    </Screen>
  );
}

const TITLES: Record<AttackResult['result'], string> = { blocked: 'Attack blocked', held: 'The shields held', bombarded: 'Bombardment', taken: 'System taken', liberated: 'System liberated', repulsed: 'Invasion thrown back' };

export function AttackResults({ list, onClose, closeLabel }: { list: AttackResult[]; onClose: () => void; closeLabel: string }) {
  return (
    <Screen id="attack-results" title="Attack System" sub={`${list.length} attack${list.length === 1 ? '' : 's'} this turn`} onClose={onClose}>
      {list.map((r, i) => (
        <div className="panel" key={i} data-testid="attack-result" data-result={r.result}>
          <h2>{TITLES[r.result]}: {r.system}</h2>
          <p className="small">{r.mine ? `Your attack on the ${r.defender}.` : `The ${r.attacker} attacked you.`}</p>
          {r.result === 'blocked' ? <p className="small">Defending warships stood in the way.</p> : <>
            <div className="kv"><span>Shield strength against firepower</span><b>{r.shield} / {r.fire}</b></div>
            <div className="kv"><span>Population</span><b>{r.pop[0]} → {r.pop[1]}</b></div>
            <div className="kv"><span>Batteries lost</span><b>{r.batteries}</b></div>
            <div className="kv"><span>Facilities destroyed</span><b>{r.facilities}</b></div>
            {r.transports ? <>
              <div className="kv"><span>Troops against defence</span><b>{r.troops} / {r.defence}</b></div>
              <div className="kv"><span>Transports lost</span><b>{r.transports}</b></div>
              {r.helped ? <p className="small ok">The people rose to help.</p> : null}
            </> : null}
          </>}
        </div>
      ))}
      <button className="btn pri big" data-testid="attack-done" onClick={onClose}>{closeLabel}</button>
    </Screen>
  );
}
