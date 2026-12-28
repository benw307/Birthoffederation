// Installing to the Home Screen, offline use and keeping the browser from clearing saved data.
import { useSyncExternalStore } from 'react';
import { registerSW } from 'virtual:pwa-register';

export type Status = { storage: 'asking' | 'kept' | 'not-kept' | 'unsupported'; offline: boolean; update: (() => void) | null };
let status: Status = { storage: 'asking', offline: false, update: null };
const listeners = new Set<() => void>();
const set = (part: Partial<Status>) => { status = { ...status, ...part }; for (const l of listeners) l(); };
export const usePwa = () => useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, () => status);

export const STORAGE_TEXT: Record<Status['storage'], string> = {
  asking: 'Storage: asking the browser…',
  kept: 'Storage: protected. The browser will keep your data.',
  'not-kept': 'Storage: not protected. The browser may clear data if space runs low.',
  unsupported: 'Storage: this browser or connection cannot protect data.'
};

export async function keepStorage() {
  if (!navigator.storage?.persist) { set({ storage: 'unsupported' }); return; }
  try { set({ storage: await navigator.storage.persisted() || await navigator.storage.persist() ? 'kept' : 'not-kept' }); }
  catch { set({ storage: 'unsupported' }); }
}

export function startPwa() {
  const update = registerSW({
    onOfflineReady: () => set({ offline: true }),
    // never reload under a game: the player chooses
    onNeedRefresh: () => set({ update: () => void update(true) })
  });
  // a page inside a locked-down frame may not even ask
  try { navigator.serviceWorker?.ready.then(() => set({ offline: true })); } catch { /* no offline use there */ }
  void keepStorage();
}

/** Safari and Chrome on iPhone and iPad: only the player can add the game to the Home Screen. */
export function needsInstallHint(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  // inside another page's frame there is nothing to add to the Home Screen
  return ios && !installed && window.top === window.self;
}
