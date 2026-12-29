import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/** A new game opens on its first steps. */
export async function closeSteps(page: Page) {
  const go = page.getByTestId('steps-close');
  await expect(go).toBeVisible();
  await go.click();
}
/** A phone folds the less common choices of a new game away. */
export async function allOptions(page: Page) {
  const more = page.getByRole('button', { name: 'More options' });
  await expect(page.getByTestId('start')).toBeVisible();
  if (await more.count()) await more.click();
}
export async function start(page: Page, { query = '', seed = 7, size = '' } = {}) {
  await page.goto(`./${query}`);
  await allOptions(page);
  if (size) await page.getByRole('radio', { name: size, exact: true }).click();
  await page.getByTestId('seed').fill(String(seed));
  await page.getByTestId('start').click();
  await expect(page.getByTestId('game')).toBeVisible();
  if (!query.includes('autoplay')) await closeSteps(page);
}
export const hashes = (page: Page) => page.getByTestId('game').evaluate(el => ({ map: (el as HTMLElement).dataset.mapHash!, state: (el as HTMLElement).dataset.stateHash! }));
export async function endTurn(page: Page) {
  const game = page.getByTestId('game'), turn = Number(await game.getAttribute('data-turn'));
  await page.getByTestId('end-turn').click();
  // with decisions waiting, End Turn lists them first
  const anyway = page.getByTestId('end-anyway');
  await expect.poll(async () => await anyway.count() > 0 || Number(await game.getAttribute('data-turn')) > turn || await game.getAttribute('data-busy') === 'yes').toBe(true);
  if (await anyway.count()) await anyway.click();
  // a battle on the way is left to the computer
  const window = page.getByTestId('initiate'), next = page.getByTestId('turn');
  await expect.poll(async () => {
    if (await window.count()) await page.getByTestId('auto-resolve').click();
    else if (await next.count() && await next.textContent() === 'End' && await next.isEnabled()) await next.click();
    const attacks = page.getByTestId('attack-done');
    if (await attacks.count()) await attacks.click();
    return await game.count() ? Number(await game.getAttribute('data-turn')) : 0;
  }, { timeout: 60_000 }).toBe(turn + 1);
  await expect(game).toHaveAttribute('data-busy', 'no');
  await closeReport(page);
  await closeContacts(page);
}
/** Each power met for the first time is introduced in a window of its own. */
export async function closeContacts(page: Page) {
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const ok = page.getByTestId('contact-ok');
  // read without waiting: the window may be gone at any moment
  const said = async () => (await page.getByTestId('first-contact').allTextContents()).join();
  for (let n = 0; n < 40; n++) {
    const before = await said();
    if (!before) return;
    // the last one may close between the count and the click
    await ok.click({ timeout: 3000 }).catch(() => {});
    await expect.poll(said).not.toBe(before);
  }
}
/** The turn report opens by itself when something happened. */
export async function closeReport(page: Page) {
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const report = page.getByTestId('turn-report');
  if (await report.count()) await report.getByRole('button', { name: 'Continue to map' }).click();
}
