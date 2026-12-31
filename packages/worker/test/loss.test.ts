import { expect, test } from 'vitest';
import { newGame } from '../../sim/src/index.ts';
import { setOwner } from '../../sim/src/state.ts';
import { news, remember } from '../src/advice.ts';

test('a world lost in the turn is in the news', () => {
  const S = newGame({ seed: 5, size: 'Small', humans: [0] } as never);
  const home = S.systems.find(s => s.owner === 0)!;
  const was = remember(S, 0);
  setOwner(S, home, 1);
  expect(news(S, 0, was).some(b => b.level === 'urgent' && b.title === `You have lost ${home.name}`)).toBe(true);
});
