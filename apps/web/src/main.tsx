import { createRoot } from 'react-dom/client';
import { useEffect } from 'react';
import { useClient } from './client.ts';
import { NewGame } from './NewGame.tsx';
import { GameScreen } from './GameScreen.tsx';
import { startPwa } from './pwa.ts';
import './styles.css';

function App() {
  const snap = useClient();
  useEffect(() => { if (snap.meta) document.title = snap.meta.title; }, [snap.meta]);
  if (snap.game && snap.meta) return <GameScreen snap={snap} />;
  if (snap.meta) return <NewGame meta={snap.meta} busy={snap.busy} />;
  return <p className="loading">{snap.error || 'Loading…'}</p>;
}

startPwa();
createRoot(document.getElementById('root')!).render(<App />);
