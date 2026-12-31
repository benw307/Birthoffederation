import { createRoot } from 'react-dom/client';
import { useEffect } from 'react';
import { client, useClient, useQuery } from './client.ts';
import type { Snapshot } from './client.ts';
import { BattleScreen } from './battle/BattleScreen.tsx';
import { AttackResults, AttackScreen } from './battle/Attack.tsx';
import type { TaskForce } from '../../../packages/worker/src/protocol.ts';
import { NewGame } from './NewGame.tsx';
import { GameScreen } from './GameScreen.tsx';
import { startPwa } from './pwa.ts';
import { isScenario } from './client.ts';
import './styles.css';
import './look.css';

function App() {
  const snap = useClient();
  useEffect(() => { if (snap.meta) document.title = snap.meta.title; }, [snap.meta]);
  if (snap.game && snap.meta) {
    const skin = snap.game.powers.get(snap.game.player)!.skin!;
    if (snap.battle) return <BattleScreen key={snap.battle.info.key} info={snap.battle.info} frames={snap.battle.frames} busy={snap.busy} skin={skin} practice={!!snap.practice} error={snap.error} />;
    if (snap.practice && !isScenario(snap.practice.kind)) return <Practice snap={snap} skin={skin} />;
    return <GameScreen snap={snap} />;
  }
  if (snap.meta) return <NewGame meta={snap.meta} busy={snap.busy} />;
  return <p className="loading">{snap.error || 'Loading…'}</p>;
}

/** A practice game shows only its battle and, for the attack, the Attack System screens. */
function Practice({ snap, skin }: { snap: Snapshot; skin: string }) {
  const practice = snap.practice!;
  const forces = useQuery<TaskForce[]>({ q: 'fleets' }, snap.rev);
  const fleet = forces?.find(f => f.canAttack);
  let body;
  if (snap.attacks.length) body = <AttackResults list={snap.attacks} onClose={client.clearAttacks} closeLabel="Continue" />;
  else if (!practice.over && fleet) body = <AttackScreen fleet={fleet.id} rev={snap.rev} onClose={client.quit} onGo={() => void client.endTurn()} goLabel={snap.busy ? 'Resolving…' : 'Carry out the attack'} />;
  else body = (
    <main className="setup">
      <div className="panel" data-testid="practice-over">
        <h2>{practice.over ? 'Practice battle over' : 'Practice battle'}</h2>
        <p className="note">Nothing here touched your game or its saves.</p>
        {practice.kind ? <button className="btn pri" data-testid="practice-again" disabled={snap.busy} onClick={() => void client.practice(practice.kind!)}>Start another</button> : null}
        <button className="btn" data-testid="practice-leave" onClick={client.quit}>Leave practice</button>
      </div>
    </main>
  );
  return <div className={`app skin-${skin}`} data-testid="practice">{body}</div>;
}

startPwa();
createRoot(document.getElementById('root')!).render(<App />);
