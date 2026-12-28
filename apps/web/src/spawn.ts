// How the simulation's worker is started. The one-page build swaps in spawn.inline.ts.
export const spawnSim = () => new Worker(new URL('../../../packages/worker/src/worker.ts', import.meta.url), { type: 'module' });
