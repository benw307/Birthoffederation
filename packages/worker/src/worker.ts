// The Web Worker: passes messages between the screen and the game.
import { Host } from './host.ts';
import { decode, encode } from './save.ts';
import type { ToWorker, FromWorker } from './protocol.ts';

const scope = self as unknown as { onmessage: (e: { data: ToWorker }) => void; postMessage: (m: FromWorker) => void };
const host = new Host();
const post = (list: FromWorker[]) => { for (const m of list) scope.postMessage(m); };

/**
 * A change to a battle goes out with the game as it now stands, and the screen writes that before showing it, so
 * closing the app cannot take a round back.
 */
async function answer(list: FromWorker[], changed: boolean) {
  const last = list.findLast(m => m.type === 'battle' && !!m.info);
  if (changed && last?.type === 'battle') {
    const info = host.info(), file = host.saveFile();
    last.save = { bytes: await encode(file), info, practice: !!file.practice };
  }
  post(list);
}

async function handle(m: ToWorker) {
  const steps = host.battleSteps;
  try {
    // compressing takes a moment, so these two are the only messages that are not answered at once
    if (m.type === 'save') { const info = host.info(); post([{ type: 'reply', id: m.id, data: await encode(host.saveFile()), info }]); }
    else if (m.type === 'load') await answer(host.load(await decode(m.bytes)), false);
    else await answer(host.handle(m, () => performance.now()), host.battleSteps !== steps);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    post([m.type === 'save' ? { type: 'reply', id: m.id, data: null } : { type: 'error', message }]);
  }
}
// one at a time and in order: a save asked for before End Turn holds the game as it was then
let queue = Promise.resolve();
scope.onmessage = e => { queue = queue.then(() => handle(e.data)); };
