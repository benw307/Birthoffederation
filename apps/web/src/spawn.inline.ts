// For the one-page build: the worker travels inside the page.
import Sim from '../../../packages/worker/src/worker.ts?worker&inline';
export const spawnSim = (): Worker => new Sim();
