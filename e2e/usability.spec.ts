// Things a player should not be able to lose or miss: an earlier game's saves, an order given by a stray tap,
// the way to other screens on a phone held sideways, and Back.
import { test, expect, devices } from '@playwright/test';
import { start, endTurn } from './helpers.ts';
import type { Page } from '@playwright/test';

const { defaultBrowserType: _, ...phone } = devices['iPhone 13'];
const panel = (page: Page) => page.getByTestId('force-panel');
/** Opens the first task force and shows where a sector is on the screen. */
async function openForce(page: Page) {
  await page.getByRole('button', { name: /^Empire and task forces|pop / }).tap();
  await page.getByTestId('fleet-row').first().tap();
  await expect(panel(page)).toHaveAttribute('data-cell', /\d/);
  await page.waitForTimeout(250);
}
async function tapSector(page: Page, dx: number) {
  const cell = Number(await panel(page).getAttribute('data-cell')) + dx;
  const at = await page.evaluate(c => (window as unknown as { __map: { screenOf(c: number): number[] } }).__map.screenOf(c), cell);
  const box = (await page.getByTestId('map').boundingBox())!;
  await page.touchscreen.tap(box.x + at[0], box.y + at[1]);
}

test.describe('phone', () => {
  test.use(phone);

  test('an order stands until a new destination is asked for, and the next task force is one tap away', async ({ page }) => {
    await start(page);
    await openForce(page);
    await tapSector(page, 1);
    await expect(panel(page)).toHaveAttribute('data-order', 'move');
    await expect(panel(page)).toContainText(/arrives in \d+ turn|It has its orders/);
    await expect(page.getByTestId('range-key')).toBeVisible();
    const heading = await panel(page).locator('.small.dim').first().textContent();
    await tapSector(page, -1);
    await page.waitForTimeout(400);
    await expect(panel(page).locator('.small.dim').first()).toHaveText(heading!);
    await expect(page.getByTestId('new-target')).toBeVisible();
    await expect(page.getByTestId('next-force').or(page.getByTestId('force-end-turn'))).toBeVisible();
  });

  test('Back closes what is open instead of leaving the game', async ({ page }) => {
    await start(page);
    await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'Research' }).tap();
    await expect(page.getByTestId('screen-technology')).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId('screen-technology')).toHaveCount(0);
    await expect(page.getByTestId('game')).toBeVisible();
  });

  test('a new game keeps the last autosave of the one before it', async ({ page }) => {
    await start(page);
    await endTurn(page);
    await expect(page.getByTestId('game')).toHaveAttribute('data-saved-turn', '2');
    await page.getByRole('button', { name: 'Menu' }).tap();
    await page.getByRole('button', { name: 'New game' }).tap();
    await start(page, { seed: 8 });
    await expect(page.getByTestId('game')).toHaveAttribute('data-saved-turn', '1');
    await page.getByRole('button', { name: 'Menu' }).tap();
    await page.getByRole('button', { name: 'Save, load and export' }).tap();
    await expect(page.getByTestId('earlier')).toContainText('turn 2');
  });
});

test.describe('phone on its side', () => {
  test.use({ ...phone, viewport: { width: 750, height: 342 } });

  test('every screen can be reached, and Home is not covered', async ({ page }) => {
    await start(page);
    await page.getByRole('button', { name: 'Home system' }).tap();
    for (const [name, id] of [['Systems', 'overview'], ['Research', 'technology'], ['Forces', 'forces']]) {
      await page.getByRole('button', { name: 'Menu' }).tap();
      await page.getByRole('navigation', { name: 'Go to' }).getByRole('button', { name }).tap();
      await expect(page.getByTestId(`screen-${id}`)).toBeVisible();
      await page.getByTestId(`screen-${id}`).getByRole('button', { name: 'Close', exact: true }).tap();
    }
  });
});
