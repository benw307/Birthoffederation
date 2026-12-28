// Cloud saves, against a stand-in for claude.ai's database that keeps to its path and size rules.
import { test, expect, devices } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { start, endTurn } from './helpers.ts';

const { defaultBrowserType: _, ...phone } = devices['iPhone 13'];
test.use(phone);

/** The store lives in the test, so it outlasts a browser whose own storage is empty. */
async function claudeAi(context: BrowserContext, store: Map<string, any>) {
  const even = (path: string) => path.split('/').length % 2 === 0;
  await context.exposeFunction('dbOp', (op: string, path: string, data?: any) => {
    if (op === 'list') return [...store].filter(([k]) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/')).map(([k, v]) => ({ id: k.slice(path.length + 1), data: v }));
    if (!even(path)) throw new Error(`not a document path: ${path}`);
    if (op === 'get') return store.get(path) ?? null;
    if (op === 'delete') { store.delete(path); return null; }
    if (JSON.stringify(data).length > 256 * 1024) throw new Error('document too large');
    store.set(path, data);
    return null;
  });
  await context.addInitScript(() => {
    const op = (window as any).dbOp;
    const snap = (id: string, data: any) => ({ id, exists: data !== null, data: () => data ?? undefined });
    const doc = (path: string): any => ({ get: async () => snap(path.split('/').pop()!, await op('get', path)), set: (d: any) => op('set', path, d), delete: () => op('delete', path), collection: (c: string) => collection(`${path}/${c}`) });
    const collection = (path: string): any => ({ doc: (id: string) => doc(`${path}/${id}`), get: async () => ({ docs: (await op('list', path)).map((d: any) => snap(d.id, d.data)) }) });
    (window as any).claude = { use: async (name: string) => name === 'db' ? { collection, doc } : name === 'user' ? { id: async () => 'viewer1' } : null };
  });
}
const openSaves = async (page: Page) => {
  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('button', { name: 'Save, load and export' }).tap();
};

test('a save reaches the cloud and another, empty browser can play on from it', async ({ browser }) => {
  const store = new Map<string, any>();
  const first = await browser.newContext(phone);
  await claudeAi(first, store);
  const a = await first.newPage();
  await start(a, { seed: 1 });
  await endTurn(a);
  await endTurn(a);
  const game = a.getByTestId('game');
  const hash = await game.getAttribute('data-state-hash');
  await openSaves(a);
  await expect(a.getByTestId('cloud')).toContainText('turn 3');
  await a.getByRole('button', { name: 'Save to slot 1', exact: true }).tap();
  await expect(a.getByTestId('cloud')).toContainText('Save 1');
  await a.screenshot({ path: 'test-results/cloud-saves.png' });
  await first.close();
  // one entry for the game, one for the slot, everything under the viewer's own path, nothing left over
  const metas = [...store].filter(([k]) => k.split('/').length === 4);
  expect(metas).toHaveLength(2);
  expect([...store.keys()].every(k => k.startsWith('data/users/viewer1/'))).toBe(true);
  // at most the two sets of parts for each entry, however often it was saved
  expect(store.size).toBeLessThanOrEqual(2 + metas.reduce((n, [, m]) => n + 2 * m.parts, 0));

  const second = await browser.newContext(phone);
  await claudeAi(second, store);
  const b = await second.newPage();
  await b.goto('./');
  await b.getByTestId('continue-cloud').tap();
  await expect(b.getByTestId('game')).toHaveAttribute('data-turn', '3');
  await expect(b.getByTestId('game')).toHaveAttribute('data-state-hash', hash!);
  await openSaves(b);
  const cloud = b.getByTestId('cloud');
  // the first device's entries are still there beside this one's own
  await expect(cloud.getByRole('button', { name: /^Load Save 1/ })).toBeVisible();
  const before = await cloud.locator('.slot').count();
  await cloud.getByRole('button', { name: /^Delete Save 1/ }).tap();
  await b.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).tap();
  await expect(cloud.locator('.slot')).toHaveCount(before - 1);
  await second.close();
});

test('without claude.ai there is no cloud panel', async ({ page }) => {
  await start(page, { seed: 1 });
  await openSaves(page);
  await expect(page.getByTestId('autosaves')).toBeVisible();
  await expect(page.getByTestId('cloud')).toHaveCount(0);
});
