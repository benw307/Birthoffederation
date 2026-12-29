// Fifty turns on an iPhone, by touch alone: build, research, explore, colonize; then a reload resumes the
// autosave. The save it exports and the turn after it are left in test-results/ for the WebKit script.
import { test, expect, devices } from '@playwright/test';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { allOptions, closeContacts, closeSteps } from './helpers.ts';

const { defaultBrowserType: _, ...device } = devices['iPhone 13'];
test.use(device);

type Sys = { cell: number; vis: number; owner: number; mine?: unknown };
type Seen = { w: number; h: number; player: number; systems: Sys[] };
const seen = (page: Page): Promise<Seen> => page.evaluate(() => {
  const g = (window as unknown as { __map: { game: { w: number; h: number; player: number; systems: Map<number, Sys> } } }).__map.game;
  return { w: g.w, h: g.h, player: g.player, systems: [...g.systems.values()] };
});

test('50 turns by touch, then a reload resumes the same game', async ({ page }) => {
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const game = page.getByTestId('game'), panel = page.getByTestId('force-panel');
  const screens = page.getByRole('navigation', { name: 'Screens' });
  const close = (id: string) => page.getByTestId(`screen-${id}`).getByRole('button', { name: 'Close', exact: true }).tap();
  const settle = () => page.evaluate(() => new Promise(done => setTimeout(done, 60)));
  let given = 0;
  const done = { builds: 0, bought: 0, research: 0, moves: 0, colonizeOrders: 0, holds: 0, governors: 0 };
  const listed: number[] = [], orders: number[] = [];

  await page.goto('./');
  await allOptions(page);
  await page.getByTestId('seed').fill('7');
  await page.getByTestId('start').tap();
  await expect(game).toBeVisible();
  await closeSteps(page);

  // turn 1: build something in the capital and pay for it, then move research around
  await screens.getByRole('button', { name: 'Systems' }).tap();
  await page.getByTestId('system-row').first().getByRole('button').first().tap();
  const queue = page.getByTestId('queue');
  await queue.getByRole('button', { name: '+ Add item' }).tap();
  await page.getByTestId('options').locator('.option').first().tap();
  await expect(queue.locator('.q')).toHaveCount(1);
  given++; done.builds++;
  const buy = queue.getByRole('button', { name: /^Buy/ });
  if (await buy.isEnabled()) {
    await buy.tap();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Buy' }).tap();
    await expect(queue).toContainText('Paid for');
    given++; done.bought++;
  }
  await close('system');
  await close('overview');
  await screens.getByRole('button', { name: 'Research' }).tap();
  await page.getByTestId('field-0').getByRole('button', { name: 'Lock BioTech' }).tap();
  await expect(page.getByTestId('field-0').getByRole('button', { name: 'Lock BioTech' })).toHaveAttribute('aria-pressed', 'true');
  const share = page.getByTestId('field-3').locator('.count'), was = await share.textContent();
  await page.getByTestId('field-3').getByRole('button', { name: /^More/ }).tap();
  await expect(share).not.toHaveText(was!);
  given += 2; done.research += 2;
  await close('technology');

  /** Aims an order, if it is not a plain move, and taps the sector. True if the task force took it. */
  async function send(order: string, cell: number): Promise<boolean> {
    if (order !== 'move') {
      const button = panel.locator(`button[data-order="${order}"]`);
      if (!await button.isEnabled()) return false;
      await button.tap();
    }
    await page.evaluate(c => (window as unknown as { __map: { center(c: number): void } }).__map.center(c), cell);
    await settle();
    const at = await page.evaluate(c => (window as unknown as { __map: { screenOf(c: number): number[] } }).__map.screenOf(c), cell);
    const box = (await page.getByTestId('map').boundingBox())!;
    await page.touchscreen.tap(box.x + at[0], box.y + at[1]);
    const toast = page.locator('.toast.bad');
    await expect.poll(async () => await toast.count() > 0 || await panel.getAttribute('data-order') === order).toBe(true).catch(async e => {
      console.log('no reply to the tap', { order, cell, at, box, force: await panel.getAttribute('data-force'), from: await panel.getAttribute('data-cell'), now: await panel.getAttribute('data-order') });
      await page.screenshot({ path: 'test-results/tap.png' });
      throw e;
    });
    if (!await toast.count()) return true;
    await toast.tap();
    const cancel = panel.getByRole('button', { name: 'Cancel', exact: true });
    if (await cancel.count()) await cancel.tap();
    return false;
  }

  /** An idle task force: colonize if it can, else explore, else hold. */
  async function command() {
    // the game centres the map on the task force a moment after its panel opens
    await page.waitForTimeout(200);
    await expect(panel).toHaveAttribute('data-cell', /\d/);
    const from = Number(await panel.getAttribute('data-cell'));
    const open = panel.getByRole('button', { name: 'Show orders' });
    if (await open.count()) await open.tap();
    const { w, h, systems } = await seen(page);
    const away = (a: number, b: number) => Math.max(Math.abs(a % w - b % w), Math.abs(Math.floor(a / w) - Math.floor(b / w)));
    const colony = await panel.locator('button[data-order="colonize"]').isEnabled();
    if (colony) {
      for (const s of systems.filter(s => s.owner < 0 && s.vis > 0).sort((a, b) => away(from, a.cell) - away(from, b.cell)).slice(0, 8))
        if (await send('colonize', s.cell)) { given++; done.colonizeOrders++; return; }
    } else {
      // the nearest sector with a star nobody has looked at
      const unknown = systems.filter(s => s.vis === 0 && s.cell !== from && s.cell < w * h).sort((a, b) => away(from, a.cell) - away(from, b.cell));
      for (const s of unknown.slice(0, 6)) if (await send('move', s.cell)) { given++; done.moves++; return; }
    }
    const hold = panel.getByRole('button', { name: /Hold/ });
    if (await panel.getByRole('button', { name: 'Show orders' }).count()) await panel.getByRole('button', { name: 'Show orders' }).tap();
    await hold.tap();
    given++; done.holds++;
  }

  for (let turn = 1; turn <= 50; turn++) {
    await expect(game).toHaveAttribute('data-turn', String(turn));
    listed.push(Number(await game.getAttribute('data-decisions')));
    const handled = new Set<string>();
    for (;;) {
      if (!Number(await game.getAttribute('data-decisions'))) break;
      await page.getByTestId('end-turn').tap();
      const items = page.getByTestId('decide').locator('.decision');
      await expect(items.first()).toBeVisible();
      const keys = await items.evaluateAll(all => all.map(e => (e as HTMLElement).dataset.key!));
      const next = keys.find(k => !handled.has(k));
      if (!next) { await page.getByTestId('decide').getByRole('button', { name: 'Close' }).tap(); break; }
      handled.add(next);
      const item = page.locator(`.decision[data-key="${next}"]`), kind = next.split(':')[0];
      if (kind === 'proposal') { await item.getByRole('button', { name: 'Refuse' }).tap(); given++; await settle(); await page.getByTestId('decide').getByRole('button', { name: 'Close' }).tap(); continue; }
      await item.locator('.option').tap();
      if (kind === 'system') {
        await page.getByTestId('governor').getByRole('radio', { name: 'Industry' }).tap();
        await expect(page.getByTestId('governor').getByRole('radio', { name: /Industry/ })).toHaveAttribute('aria-checked', 'true');
        given++; done.governors++;
        await close('system');
      } else {
        await command();
        await panel.getByRole('button', { name: 'Close task force' }).tap();
      }
      await settle();
    }
    orders.push(given);
    given = 0;
    await page.getByTestId('end-turn').tap();
    const anyway = page.getByTestId('end-anyway');
    await expect.poll(async () => await anyway.count() > 0 || Number(await game.getAttribute('data-turn')) > turn || await game.getAttribute('data-busy') === 'yes').toBe(true);
    if (await anyway.count()) await anyway.tap();
    await expect(game).toHaveAttribute('data-turn', String(turn + 1));
    await expect(game).toHaveAttribute('data-busy', 'no');
    await settle();
    const report = page.getByTestId('turn-report');
    if (await report.count()) await report.getByRole('button', { name: 'Continue to map' }).tap();
    // a power met for the first time is introduced
    await closeContacts(page);
    // every 25 turns a backup is asked for
    const later = page.getByTestId('backup').getByRole('button', { name: 'Later' });
    if (await later.count()) await later.tap();
  }

  const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
  const mine = (await seen(page)).systems.filter(s => s.mine).length;
  console.log(`  decisions per turn over ${orders.length} turns: median ${median(orders)}, most ${Math.max(...orders)}; items End Turn listed: median ${median(listed)}, most ${Math.max(...listed)}`);
  console.log(`  done by touch: ${JSON.stringify(done)}; systems owned at the end: ${mine}`);
  expect(median(orders)).toBeLessThan(12);
  expect(median(listed)).toBeLessThan(12);
  expect(done.builds && done.research && done.moves && done.colonizeOrders).toBeTruthy();
  expect(mine).toBeGreaterThan(1);

  // close and reopen
  await expect(game).toHaveAttribute('data-saved-turn', '51');
  const state = await game.getAttribute('data-state-hash');
  await page.reload();
  await page.getByTestId('continue').tap();
  await expect(game).toHaveAttribute('data-turn', '51');
  await expect(game).toHaveAttribute('data-state-hash', state!);
  console.log(`  state hash before the reload and after resuming: ${state} ${await game.getAttribute('data-state-hash')}`);

  // export, then note where the next turn leads, for the other browser to match
  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('button', { name: 'Save, load and export' }).tap();
  const download = page.waitForEvent('download');
  await page.getByTestId('export').tap();
  const file = await (await download).path();
  await close('saves');
  await page.getByTestId('end-turn').tap();
  const anyway = page.getByTestId('end-anyway');
  await expect.poll(async () => await anyway.count() > 0 || await game.getAttribute('data-turn') === '52' || await game.getAttribute('data-busy') === 'yes').toBe(true);
  if (await anyway.count()) await anyway.tap();
  await expect(game).toHaveAttribute('data-turn', '52');
  await expect(game).toHaveAttribute('data-busy', 'no');
  mkdirSync('test-results', { recursive: true });
  writeFileSync('test-results/cross-save.json', readFileSync(file));
  writeFileSync('test-results/cross-next.json', JSON.stringify({ state, next: await game.getAttribute('data-state-hash') }));
  expect(errors).toEqual([]);
});
