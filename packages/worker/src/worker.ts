// The Web Worker: passes messages between the screen and the game.
import { Host } from './host.ts';
import type { ToWorker, FromWorker } from './protocol.ts';

const scope = self as unknown as { onmessage: (e: { data: ToWorker }) => void; postMessage: (m: FromWorker) => void };
const host = new Host();
scope.onmessage = e => { for (const m of host.handle(e.data, () => performance.now())) scope.postMessage(m); };
