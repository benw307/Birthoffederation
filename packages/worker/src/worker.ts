// The Web Worker: passes messages between the screen and the game.
import { Host } from './host.ts';
import { decode, encode } from './save.ts';
import type { ToWorker, FromWorker } from './protocol.ts';

const scope = self as unknown as { onmessage: (e: { data: ToWorker }) => void; postMessage: (m: FromWorker) => void };
const host = new Host();
const post = (list: FromWorker[]) => { for (const m of list) scope.postMessage(m); };

async function handle(m: ToWorker) {
  try {
    // compressing takes a moment, so these two are the only messages that are not answered at once
    if (m.type === 'save') { const info = host.info(); post([{ type: 'reply', id: m.id, data: await encode(host.saveFile()), info }]); }
    else if (m.type === 'load') post(host.load(await decode(m.bytes)));
    else post(host.handle(m, () => performance.now()));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    post([m.type === 'save' ? { type: 'reply', id: m.id, data: null } : { type: 'error', message }]);
  }
}
// one at a time and in order: a save asked for before End Turn holds the game as it was then
let queue = Promise.resolve();
scope.onmessage = e => { queue = queue.then(() => handle(e.data)); };
