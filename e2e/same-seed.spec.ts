// The same seed gives the same galaxy, and the same game, in every browser and in Node.
import { test, expect } from '@playwright/test';
import { Host } from '../packages/worker/src/host.ts';
import { SETUP } from '../packages/sim/src/index.ts';
import { start, hashes, endTurn } from './helpers.ts';

for (const [seed, size] of [[1, 'Small'], [7, 'Medium'], [1999, 'Large']] as const) {
  test(`seed ${seed}, ${size}: the browser matches Node`, async ({ page }) => {
    const host = new Host();
    const options = { ...SETUP.defaults, empire: 0, size, seed, turnLimit: 0, autoplay: true };
    const started = host.handle({ type: 'newGame', options: options as never })[0] as { mapHash: string; stateHash: string };
    await start(page, { query: '?autoplay', seed, size });
    expect(await hashes(page)).toEqual({ map: started.mapHash, state: started.stateHash });

    for (let turn = 2; turn <= 11; turn++) {
      const done = host.handle({ type: 'endTurn' }).find(m => m.type === 'turnDone') as { stateHash: string };
      await endTurn(page);
      await expect.poll(async () => (await hashes(page)).state, { message: `state at turn ${turn}` }).toBe(done.stateHash);
    }
    const after = await hashes(page);
    expect(after.state).not.toBe(started.stateHash);
    test.info().annotations.push({ type: 'hashes', description: `map ${after.map}, state after 10 turns ${after.state}` });
    console.log(`  ${test.info().project.name} seed ${seed} ${size}: map ${after.map}, state at turn 11 ${after.state}`);
  });
}
