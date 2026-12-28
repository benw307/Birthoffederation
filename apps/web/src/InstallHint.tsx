import { useState } from 'react';
import { needsInstallHint } from './pwa.ts';

const KEY = 'bof.installHintClosed';
const closed = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

export function InstallHint({ title }: { title: string }) {
  const [open, setOpen] = useState(() => needsInstallHint() && !closed());
  if (!open) return null;
  const close = () => { try { localStorage.setItem(KEY, '1'); } catch { /* private browsing */ } setOpen(false); };
  return (
    <div className="panel hint" role="dialog" aria-label="Add to Home Screen" data-testid="install-hint">
      <h2>Add to Home Screen</h2>
      <p>Install {title} to play offline and keep your data safer. Tap the Share button <span aria-hidden="true">&#x2B06;&#xFE0E;</span> in your browser, then <b>Add to Home Screen</b>.</p>
      <button className="btn" onClick={close}>Not now</button>
    </div>
  );
}
