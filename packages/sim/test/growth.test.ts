import { expect, test } from 'vitest';
import { newGame, resolveTurn } from '../src/index.ts';
import { setOwner } from '../src/state.ts';

test('a young colony stops growing when its farms cannot feed more, and never starves from growth', () => {
  const S = newGame({ seed: 3, size: 'Small', humans: [0], events: false } as never);
  const s = S.systems.find(x => x.owner < 0 && !x.pop && x.planets.length > 3)!;
  setOwner(S, s, 0); s.pop = 35; s.morale = 100; s.fac = [2, 1, 1, 0, 0]; s.tier = [1, 1, 1, 1, 1]; s.work = [2, 1, 0, 0, 0]; s.food = 0; s.focus = null;
  let most = s.pop;
  for (let t = 0; t < 40; t++) { resolveTurn(S, []); expect(s.pop).toBeGreaterThanOrEqual(most); most = s.pop; }
  expect(s.pop).toBeLessThanOrEqual(60 + 10);
});
