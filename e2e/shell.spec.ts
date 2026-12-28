// The three layouts, the setup screen's options, touch target sizes and offline play.
import { test, expect, devices } from '@playwright/test';
import { start, endTurn, allOptions, closeSteps } from './helpers.ts';
import type { Page } from '@playwright/test';

/** Every button a finger can reach is at least 44 points both ways. */
async function small(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll('button, select, input:not([type=checkbox]), label:has(input[type=checkbox])')]
    .map(e => ({ text: (e.getAttribute('aria-label') || e.textContent || e.outerHTML).trim().slice(0, 200), box: e.getBoundingClientRect() }))
    .filter(e => e.box.width > 0 && (e.box.width < 44 || e.box.height < 44))
    .map(e => `${e.text} ${Math.round(e.box.width)}x${Math.round(e.box.height)}`));
}
const views = [['iphone', devices['iPhone 13']], ['ipad', devices['iPad Pro 11 landscape']], ['computer', { viewport: { width: 1440, height: 900 } }]] as const;

for (const [name, all] of views) {
  const { defaultBrowserType: _, ...use } = all as typeof all & { defaultBrowserType?: string };
  test.describe(name, () => {
    test.use(use);
    test('setup options, layout and targets', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto('./');
      // first only what most games change
      if (name === 'iphone') {
        await expect(page.getByRole('radiogroup', { name: 'Galaxy Size' })).toBeVisible();
        await expect(page.getByRole('radiogroup', { name: 'Galaxy Shape' })).toHaveCount(0);
        expect(await small(page)).toEqual([]);
        await allOptions(page);
      }
      for (const group of ['Civilization Level', 'Galaxy Size', 'Galaxy Shape', 'Minor Races', 'Difficulty', 'Victory Conditions', 'Turn limit', 'Random Events', 'Tactical Combat'])
        await expect(page.getByRole('radiogroup', { name: group })).toBeVisible();
      await expect(page.locator('.emp .card')).toHaveCount(5);
      await page.getByRole('radio', { name: 'Hard', exact: true }).click();
      await expect(page.getByTestId('ai-bonus')).toContainText('AI gets');
      expect(await small(page)).toEqual([]);
      await page.locator('.emp .card').nth(1).click();
      await page.getByTestId('seed').fill('7');
      await page.getByTestId('start').click();
      await expect(page.getByTestId('game')).toHaveClass(/skin-kli/);
      expect(await small(page)).toEqual([]);
      await closeSteps(page);
      expect(await small(page)).toEqual([]);
      await endTurn(page);
      for (const mode of ['Military', 'Events', 'Economic', 'Overlay', 'Map']) {
        if (name === 'iphone') await page.getByRole('button', { name: /^View:/ }).click();
        await page.getByRole('toolbar', { name: 'Map mode' }).getByRole('button', { name: mode, exact: true }).click();
        if (mode === 'Overlay') {
          await page.getByRole('checkbox', { name: 'Range' }).check();
          expect(await small(page)).toEqual([]);
          if (name === 'iphone') await page.getByRole('dialog', { name: 'Map view' }).getByRole('button', { name: 'Close' }).click();
        }
      }
      await expect(page.getByTestId('empire-info')).toHaveCount(name === 'iphone' ? 0 : 1);
      await page.getByRole('button', { name: 'Menu' }).click();
      await expect(page.getByTestId('storage')).toContainText('Storage:');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(errors).toEqual([]);
    });

    test('the map is moved by drag, zoom buttons and keyboard, and tapped', async ({ page }) => {
      await start(page);
      const where = () => page.evaluate(() => (window as unknown as { __map: { screenOf(c: number): number[] } }).__map.screenOf(0));
      const before = await where();
      const box = (await page.getByTestId('map').boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 30, { steps: 5 });
      await page.mouse.up();
      const dragged = await where();
      expect(dragged[0]).not.toBeCloseTo(before[0], 0);
      await page.keyboard.press('ArrowLeft');
      expect((await where())[0]).not.toBeCloseTo(dragged[0], 0);
      // a finger pinches; buttons for it would only cover a phone's map
      if (name === 'iphone') await expect(page.getByRole('button', { name: 'Zoom in' })).toBeHidden();
      else await page.getByRole('button', { name: 'Zoom in' }).click();
    });
  });
}

test('the Add to Home Screen prompt shows on an iPhone', async ({ browser }) => {
  const { defaultBrowserType: _, ...device } = devices['iPhone 13'];
  const context = await browser.newContext(device), page = await context.newPage();
  await page.goto('./');
  await expect(page.getByTestId('install-hint')).toBeVisible();
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByTestId('install-hint')).toHaveCount(0);
  await context.close();
});

test('it plays with the network off once loaded', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright cannot take a service worker offline in WebKit');
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await start(page);
  await endTurn(page);
  await expect(page.locator('.ins').first()).toBeVisible();
  expect(await page.evaluate(() => [...document.images].filter(i => !i.complete || !i.naturalWidth).length)).toBe(0);
});

test('with reduced motion nothing moves on its own and there is no replay button', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page);
  await endTurn(page);
  await page.waitForTimeout(600);
  const frames = () => page.evaluate(() => (window as unknown as { __map: { frames: number } }).__map.frames);
  const before = await frames();
  await page.waitForTimeout(1000);
  expect(await frames()).toBe(before);
  await expect(page.getByRole('button', { name: /replay/ })).toHaveCount(0);
});
