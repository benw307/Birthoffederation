import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export async function start(page: Page, { query = '', seed = 7, size = '' } = {}) {
  await page.goto(`./${query}`);
  if (size) await page.getByRole('radio', { name: size, exact: true }).click();
  await page.getByTestId('seed').fill(String(seed));
  await page.getByTestId('start').click();
  await expect(page.getByTestId('game')).toBeVisible();
}
export const hashes = (page: Page) => page.getByTestId('game').evaluate(el => ({ map: (el as HTMLElement).dataset.mapHash!, state: (el as HTMLElement).dataset.stateHash! }));
export async function endTurn(page: Page) {
  const game = page.getByTestId('game'), turn = Number(await game.getAttribute('data-turn'));
  await page.getByTestId('end-turn').click();
  await expect(game).toHaveAttribute('data-turn', String(turn + 1));
}
