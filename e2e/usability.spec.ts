// Things a player should not be able to lose or miss: an earlier game's saves, an order given by a stray tap,
// the way to other screens on a phone held sideways, and Back.
import { test, expect, devices } from '@playwright/test';
import { start, endTurn } from './helpers.ts';
import type { Page } from '@playwright/test';

const { defaultBrowserType: _, ...phone } = devices['iPhone 13'];
const panel = (page: Page) => page.getByTestId('force-panel');
/** The task forces, by way of the bar along the bottom. */
async function openForces(page: Page) {
  await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'Empire' }).tap();
  await page.getByRole('tab', { name: 'Task forces' }).tap();
}
/** Opens the first task force and shows where a sector is on the screen. */
async function openForce(page: Page) {
  await openForces(page);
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

test.describe('what the game tells and offers', () => {
  test.use(phone);
  const targets = (page: Page) => page.evaluate(() => [...document.querySelectorAll('[data-testid=steps] button, .goals button, .bottombar button, .top button, .screen button, .sheet button, .force button')]
    .map(e => ({ text: (e.getAttribute('aria-label') || e.textContent || '').trim(), box: e.getBoundingClientRect() }))
    .filter(e => e.box.width > 0 && (e.box.width < 44 || e.box.height < 44)).map(e => `${e.text} ${Math.round(e.box.width)}x${Math.round(e.box.height)}`));
  const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/advice-${name}.png` });

  test('a new game opens on how to win and what to do first', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'More options' }).tap();
    await page.getByTestId('seed').fill('1');
    await page.getByTestId('start').tap();
    const steps = page.getByTestId('steps');
    await expect(steps).toContainText('To win, hold 60%');
    await expect(steps.locator('.step')).toHaveCount(6);
    expect(await targets(page)).toEqual([]);
    await shot(page, 'welcome');
    await steps.getByRole('button', { name: /Send a scout out/ }).tap();
    await expect(panel(page)).toBeVisible();
    await panel(page).getByRole('button', { name: 'Close task force' }).tap();
    await page.getByTestId('goal').tap();
    await expect(page.getByTestId('screen-standing')).toContainText('People');
    expect(await targets(page)).toEqual([]);
    await shot(page, 'standing');
    await page.getByTestId('screen-standing').getByRole('button', { name: 'Close', exact: true }).tap();
    await expect(page.getByTestId('first-steps')).toHaveAccessibleName(/of 6/);
    await shot(page, 'map');
  });

  test('a colony ship lists worlds, a research goal sets the shares and credits have their uses', async ({ page }) => {
    await start(page, { seed: 1 });
    await openForces(page);
    await page.getByTestId('fleet-row').filter({ hasText: /DY-500|Colony/ }).first().tap();
    await page.getByTestId('worlds').tap();
    const list = page.getByTestId('world-list');
    await expect(list.locator('.option').first()).toContainText('room for');
    expect(await targets(page)).toEqual([]);
    await shot(page, 'worlds');
    await list.locator('.option:enabled').first().tap();
    // out of sight, nothing has been chosen for the player: the order is one of the listed worlds
    await expect(panel(page)).toHaveAttribute('data-order', 'colonize');
    await panel(page).getByRole('button', { name: 'Close task force' }).tap();

    await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'Research' }).tap();
    const goals = page.getByTestId('research-goals');
    await goals.getByRole('button', { name: 'Choose a goal' }).tap();
    await shot(page, 'goals');
    expect(await targets(page)).toEqual([]);
    await goals.locator('[data-goal]').first().tap();
    await expect(goals).toContainText('about');
    await page.getByTestId('screen-technology').getByRole('button', { name: 'Close', exact: true }).tap();

    // a system that builds by hand has something to hurry
    await page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name: 'Empire' }).tap();
    await page.getByTestId('system-row').first().getByRole('button').first().tap();
    await page.getByTestId('queue').getByRole('button', { name: '+ Add item' }).tap();
    await page.getByTestId('options').locator('.option').filter({ hasText: 'Scout' }).first().tap();
    await page.goBack();
    await page.waitForTimeout(300);
    await page.goBack();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /^Treasury/ }).tap();
    const spend = page.getByTestId('spend').first();
    await expect(spend).toBeVisible();
    expect(await targets(page)).toEqual([]);
    await shot(page, 'treasury');
    await spend.getByRole('button', { name: /^Buy/ }).tap();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Buy' }).tap();
    await expect(page.getByTestId('spend')).toHaveCount(0);

    // letting the governors spend is off until asked for, and keeps a reserve
    const spending = page.getByTestId('governor-spending');
    await expect(spending).toContainText('Off: only you spend credits.');
    await spending.getByText('Let governors finish builds with spare credits').tap();
    await expect(spending.getByLabel('Credits to keep')).toHaveValue('1000');
    await spending.getByLabel('Credits to keep').selectOption('5000');
    await expect(spending.getByLabel('Credits to keep')).toHaveValue('5000');
    expect(await targets(page)).toEqual([]);
    await shot(page, 'governor-spending');
  });

  test('the briefing after a turn leads with what needs the player', async ({ page }) => {
    await start(page, { seed: 1 });
    for (let i = 0; i < 2; i++) await endTurn(page);
    await page.getByRole('button', { name: 'Menu' }).tap();
    await page.getByRole('button', { name: 'Turn report' }).tap();
    const report = page.getByTestId('turn-report');
    await expect(report).toContainText('Waiting for you');
    expect(await targets(page)).toEqual([]);
    await shot(page, 'briefing');
  });
});

test.describe('the cheat menu', () => {
  test.use(phone);
  test('adds credits, and finishes construction and research when the turn ends', async ({ page }) => {
    await start(page, { seed: 1 });
    await page.getByRole('button', { name: 'Menu' }).tap();
    await page.getByRole('button', { name: 'Cheats (testing)' }).tap();
    const screen = page.getByTestId('screen-cheats');
    await screen.getByRole('button', { name: '+100,000' }).tap();
    await expect(screen).toContainText('101,000');
    await screen.getByTestId('cheat-build').tap();
    await expect(screen.getByRole('status')).toContainText('finishes when you end the turn');
    await screen.getByTestId('cheat-research').tap();
    await expect(screen.getByRole('status')).toContainText('gains a level');
    expect(await screen.locator('button').evaluateAll(list => list.filter(b => b.getBoundingClientRect().width < 44 || b.getBoundingClientRect().height < 44).length)).toBe(0);
    await page.screenshot({ path: 'test-results/advice-cheats.png' });
  });

  test('adds as many ships of a chosen class as asked, and shows them', async ({ page }) => {
    await start(page, { seed: 1 });
    await page.getByRole('button', { name: 'Menu' }).tap();
    await page.getByRole('button', { name: 'Cheats (testing)' }).tap();
    const screen = page.getByTestId('screen-cheats');
    await expect(screen.getByTestId('ship-count')).toHaveText('5');
    await screen.getByTestId('ship-class').tap();
    await screen.getByRole('button', { name: 'All classes' }).tap();
    expect(await screen.getByRole('dialog').locator('.option').count()).toBeGreaterThan(3);
    await screen.getByRole('button', { name: 'You can build now' }).tap();
    await screen.getByRole('dialog').getByRole('button', { name: /Warship/ }).tap();
    await screen.getByRole('button', { name: '10', exact: true }).tap();
    await screen.getByRole('button', { name: 'One ship more' }).tap();
    expect(await screen.locator('button, select').evaluateAll(list => list.filter(b => b.getBoundingClientRect().width < 44 || b.getBoundingClientRect().height < 44).length)).toBe(0);
    await screen.screenshot({ path: 'test-results/cheat-ships.png' });
    await screen.getByTestId('add-cheat-ships').tap();
    await expect(screen.getByTestId('ships-added')).toContainText('11 ships added at');
    await screen.getByRole('button', { name: 'Show them' }).tap();
    await expect(page.getByText('11 ships').first()).toBeVisible();
    await page.screenshot({ path: 'test-results/cheat-ships-shown.png' });
  });
});

test.describe('ships', () => {
  test.use(phone);
  test('the ships in a sector are gathered into one task force, and split off again', async ({ page }) => {
    await start(page, { seed: 1 });
    await openForces(page);
    await page.getByTestId('fleet-row').first().tap();
    const add = panel(page).getByTestId('add-ships');
    const n = Number((await add.textContent())!.match(/\((\d+)\)/)![1]);
    await add.tap();
    await expect(panel(page).getByTestId('nearby-ship')).toHaveCount(n);
    await page.screenshot({ path: 'test-results/combine-add.png' });
    await panel(page).getByTestId('add-confirm').tap();
    await expect(panel(page).locator('h3')).toContainText(`${n + 1} ships`);
    await panel(page).getByTestId('split-ships').tap();
    await panel(page).getByRole('checkbox').first().check();
    await panel(page).getByRole('button', { name: 'Form new task force' }).tap();
    await expect(panel(page).locator('h3')).toContainText(`${n} ship`);
    await expect(panel(page).getByTestId('add-ships')).toContainText('(1)');
  });
});

test.describe('a frame that keeps nothing', () => {
  test.use(phone);
  test('says so quietly on the first turn only', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
    await start(page, { seed: 1 });
    await expect(page.getByTestId('save-note')).toContainText('Not saved');
    await expect(page.getByTestId('backup')).toHaveCount(0);
    await endTurn(page);
    await expect(page.getByTestId('save-note')).toHaveCount(0);
    await expect(page.getByTestId('backup')).toHaveCount(0);
  });
});


test.describe('resettling', () => {
  test.use(phone);
  test('a colony ship can be ordered to take people to one of your own systems', async ({ page }) => {
    await start(page, { seed: 1 });
    await openForces(page);
    await page.getByTestId('fleet-row').filter({ hasText: /Colony/ }).tap();
    const more = page.getByRole('button', { name: /More orders/ });
    if (await more.count()) await more.tap();
    const order = page.locator('[data-order=resettle]');
    await expect(order).toBeEnabled();
    await order.tap();
    await expect(page.locator('.force, [data-testid^=screen-forces]').first()).toContainText(/Resettle/);
    await page.screenshot({ path: 'test-results/resettle.png' });
  });
});
