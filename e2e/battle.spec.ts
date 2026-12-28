// Tactical Combat in the built game: whole battles played by touch, and every control big enough and whole on screen.
import { test, expect, devices } from '@playwright/test';
import type { Page } from '@playwright/test';
import { Host } from '../packages/worker/src/host.ts';
import { encode } from '../packages/worker/src/save.ts';
import { newGame } from '../packages/sim/src/index.ts';
import { ITEMS } from '../packages/sim/src/data.ts';
import { relMake, WAR } from '../packages/sim/src/state.ts';

const bare = ({ defaultBrowserType: _, ...d }: (typeof devices)[string]) => d;
const SIZES = ['iPhone 13', 'iPhone 13 landscape', 'iPad Pro 11', 'iPad Pro 11 landscape'];

const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on('pageerror', e => list.push(e.message));
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });

/** Every control of the open window, or of the screen: at least 44 points each way, whole, and not under anything. */
async function controls(page: Page, where: string) {
  const bad = await page.evaluate(() => {
    const open = [...document.querySelectorAll('[role=dialog]')].pop() ?? document.getElementById('root')!;
    const out: string[] = [];
    let n = 0;
    for (const el of open.querySelectorAll<HTMLElement>('button, select, input, label.check')) {
      if (el.matches('input, .pickship select') || !el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect(), name = `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.x)},${Math.round(r.y)}`;
      n++;
      if (r.width < 43.5 || r.height < 43.5) out.push(`small: ${name}`);
      if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(`off screen: ${name}`);
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!hit || !(el === hit || el.contains(hit))) out.push(`covered: ${name} by ${hit?.className}`);
      if (el.tagName === 'BUTTON' && !el.matches('.unit, .gcard') && el.scrollWidth > el.clientWidth + 1) out.push(`text cut: ${name}`);
    }
    if (document.documentElement.scrollWidth > innerWidth) out.push('page scrolls sideways');
    return n ? out : ['no controls found'];
  });
  expect(bad, where).toEqual([]);
}

const battle = (page: Page) => page.getByTestId('battle');
/** Waits until the worker has answered. */
const settled = (page: Page) => expect(battle(page)).toHaveAttribute('data-busy', 'no');
const round = async (page: Page) => Number(await battle(page).getAttribute('data-round'));

async function practice(page: Page, kind: string, tap = true) {
  await page.goto('./');
  const open = page.getByTestId('practice-open');
  await (tap ? open.tap() : open.click());
  const button = page.locator(`[data-practice="${kind}"]`);
  await (tap ? button.tap() : button.click());
}

for (const name of SIZES) {
  test.describe(name, () => {
    test.use(bare(devices[name]));

    test('a whole battle by touch', async ({ page }) => {
      await practice(page, 'fleet');
      await expect(page.getByTestId('initiate')).toBeVisible();
      await expect(page.getByTestId('forecast-odds')).toBeVisible();
      await controls(page, 'initiate');
      // at war the other side does not answer a hail
      await page.getByTestId('hail').tap();
      await expect(page.getByTestId('hail-refused')).toBeVisible();
      await page.getByTestId('fight').tap();
      await expect(page.getByTestId('initiate')).toBeHidden();
      await settled(page);
      await expect(battle(page)).toHaveAttribute('data-flat', 'no');
      await controls(page, 'orders');

      // orders for one group, and for one of its ships
      const cards = page.getByTestId('group-card');
      await cards.nth(1).tap();
      await expect(cards.nth(1)).toHaveAttribute('aria-pressed', 'true');
      await page.locator('[data-order="flyby"]').tap();
      await page.locator('[data-target]').first().tap();
      await page.getByRole('combobox', { name: 'Select Ship' }).selectOption({ index: 1 });
      await expect(page.getByTestId('selected')).toContainText('single ship');
      await page.locator('[data-order="evade"]').tap();
      await controls(page, 'single ship');
      await page.getByRole('button', { name: 'Select Group' }).tap();
      await expect(page.getByTestId('selected')).not.toContainText('single ship');
      await page.getByTestId('turn').tap();
      await settled(page);
      expect(await round(page)).toBe(1);
      await controls(page, 'after a turn');

      // the camera's six views
      const phone = await page.getByRole('button', { name: 'View', exact: true }).count() > 0;
      for (const v of ['top', 'chase', 'reverse', 'from', 'towards', 'reset']) {
        if (phone) await page.getByRole('button', { name: 'View', exact: true }).tap();
        if (phone && v === 'top') await controls(page, 'camera list');
        await page.locator(`[data-view="${v}"]`).tap();
      }

      await page.getByRole('button', { name: 'Events' }).tap();
      await expect(page.getByRole('dialog', { name: 'Tactical Events' })).toContainText('Turn 1');
      await controls(page, 'events');
      await page.getByRole('dialog', { name: 'Tactical Events' }).getByRole('button', { name: 'Close' }).tap();
      if (phone) {
        await page.getByRole('button', { name: 'Ships' }).tap();
        await expect(page.getByTestId('own-ships')).toContainText('Hull');
        await controls(page, 'ships');
        await page.getByRole('dialog', { name: 'Ships' }).getByRole('button', { name: 'Close' }).tap();
      } else {
        await expect(page.getByTestId('own-ships')).toBeVisible();
        await expect(page.getByTestId('enemy-ships')).toBeVisible();
      }

      // playback
      await page.getByRole('button', { name: 'Back one turn' }).tap();
      await expect(battle(page)).toHaveAttribute('data-shown', '0');
      await expect(page.getByTestId('turn')).toBeDisabled();
      await page.getByRole('button', { name: 'To the current turn' }).tap();
      await expect(battle(page)).toHaveAttribute('data-shown', '1');

      // Auto can be taken back before Turn
      const auto = page.getByTestId('auto');
      await auto.tap();
      await expect(auto).toHaveAttribute('aria-pressed', 'true');
      await auto.tap();
      await expect(auto).toHaveAttribute('aria-pressed', 'false');

      for (let i = 0; i < 2 && await battle(page).getAttribute('data-over') === 'no'; i++) {
        await page.getByTestId('turn').tap();
        await settled(page);
      }
      if (await battle(page).getAttribute('data-over') === 'no') {
        await auto.tap();
        await page.getByTestId('turn').tap();
      }
      await expect(battle(page)).toHaveAttribute('data-over', 'yes', { timeout: 150_000 });
      await expect(page.getByTestId('battle-result')).toBeVisible();
      await expect(page.getByTestId('turn')).toHaveText('End');
      await controls(page, 'result');
      await page.getByTestId('turn').tap();
      await expect(page.getByTestId('practice-over')).toBeVisible();
      await controls(page, 'practice over');
      await page.getByTestId('practice-leave').tap();
      await expect(page.getByTestId('start')).toBeVisible();
    });

    test('cloaked ships, a big battle, watching and attacking', async ({ page }) => {
      await practice(page, 'cloak');
      await page.getByTestId('fight').tap();
      await settled(page);
      await expect(page.getByTestId('cloak-note')).toBeVisible();
      await controls(page, 'cloaked');

      await practice(page, 'big');
      await page.getByTestId('fight').tap();
      await settled(page);
      await controls(page, 'big');
      await page.getByTestId('turn').tap();
      await settled(page);
      await controls(page, 'big, after a turn');

      await practice(page, 'watch');
      await expect(page.getByTestId('hail')).toHaveCount(0);
      await controls(page, 'watch window');
      await page.getByTestId('fight').tap();
      await settled(page);
      await expect(page.getByTestId('auto')).toHaveCount(0);
      await expect(page.locator('[data-order]')).toHaveCount(0);
      await controls(page, 'watching');
      await page.getByTestId('turn').tap();
      await settled(page);
      expect(await round(page)).toBe(1);

      await practice(page, 'attack');
      await expect(page.getByTestId('screen-attack')).toBeVisible();
      await controls(page, 'attack');
      // two batteries, which the battle can destroy: the screen must not promise bombardment only
      await expect(page.getByTestId('attack-outlook')).toContainText('transports land this turn');
      await page.getByTestId('attack-order').tap();
      await page.getByTestId('attack-go').tap();
      await expect(page.getByTestId('battle').or(page.getByTestId('screen-attack-results'))).toBeVisible();
      if (await page.getByTestId('initiate').count()) await page.getByTestId('auto-resolve').tap();
      if (await battle(page).count()) {
        await expect(page.getByTestId('battle-result')).toBeVisible();
        await page.getByTestId('turn').tap();
      }
      await expect(page.getByTestId('screen-attack-results')).toBeVisible();
      await controls(page, 'attack results');
      await page.getByTestId('attack-done').tap();
      await expect(page.getByTestId('practice-over')).toBeVisible();
    });
  });
}

test.describe('closing and fallbacks', () => {
  test.use(bare(devices['iPhone 13']));

  test('a battle closed in the middle is picked up where it was', async ({ page }) => {
    await practice(page, 'fleet');
    await page.getByTestId('fight').tap();
    await settled(page);
    await page.getByTestId('turn').tap();
    await settled(page);
    const hulls = () => page.getByTestId('group-card').allInnerTexts();
    const before = await hulls();
    await page.reload();
    await page.getByTestId('practice-open').tap();
    await page.getByTestId('practice-resume').tap();
    await expect(battle(page)).toHaveAttribute('data-round', '1');
    await expect(page.getByTestId('initiate')).toBeHidden();
    expect(await hulls()).toEqual(before);
    // the game's own autosave was never written
    await page.reload();
    await expect(page.getByTestId('continue')).toHaveCount(0);
  });

  test('without WebGL there is a 2D view from above', async ({ page }) => {
    await page.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => unknown;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        return this.classList.contains('scene') && type.startsWith('webgl') ? null : real.call(this, type, ...rest);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    await practice(page, 'fleet');
    await page.getByTestId('fight').tap();
    await settled(page);
    await expect(page.getByTestId('flat-view')).toBeVisible();
    await page.getByTestId('turn').tap();
    await settled(page);
    expect(await round(page)).toBe(1);
    await controls(page, '2D');
  });

  test('reduced motion: the camera jumps to a view', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await practice(page, 'fleet');
    await page.getByTestId('fight').tap();
    await settled(page);
    const camera = () => page.evaluate(() => (window as unknown as { __battle: { camera: { position: { toArray(): number[] } } } }).__battle.camera.position.toArray().map(Math.round).join());
    await page.getByRole('button', { name: 'View', exact: true }).tap();
    const before = await camera();
    await page.locator('[data-view="top"]').tap();
    const at = await camera();
    expect(at).not.toBe(before);
    await page.waitForTimeout(900);
    expect(await camera()).toBe(at);
  });
});

/** A save file of a game where the player's ships are about to meet an enemy. */
async function atWar(): Promise<Uint8Array> {
  const host = new Host();
  host.handle({ type: 'newGame', options: { empire: 0, size: 'Small', seed: 5 } as never });
  const S = newGame({ seed: 5, humans: [0], size: 'Small' });
  // where the computer gathers its ships on this map, so it does not move them away first
  const sector = 4 * S.w + 12;
  relMake(S, 0, 1).s = WAR;
  S.fleets = [];
  for (const [owner, key] of [[0, 'FED_CRUISER_III'], [1, 'KLING_CRUISER_III']] as const) {
    const d = ITEMS.findIndex(i => i.key === key);
    S.fleets.push({ id: S.nextId++, owner, x: sector % S.w, y: Math.floor(sector / S.w), order: null, cloak: false, ships: Array.from({ length: 5 }, () => ({ id: S.nextId++, d, hull: ITEMS[d].hull!, xp: 0 })) });
  }
  host.state = S;
  return encode(host.saveFile());
}

test.describe('a real game', () => {
  test.use(bare(devices['iPad Pro 11']));

  test('a battle is kept in the autosave and the game goes on after it', async ({ page }) => {
    const bytes = await atWar();
    await page.goto('./');
    await page.getByRole('button', { name: 'Load Game' }).tap();
    await page.getByTestId('import').setInputFiles({ name: 'war.json.gz', mimeType: 'application/gzip', buffer: Buffer.from(bytes) });
    const game = page.getByTestId('game');
    await expect(game).toBeVisible();
    const turn = Number(await game.getAttribute('data-turn'));
    await page.getByTestId('end-turn').tap();
    const anyway = page.getByTestId('end-anyway');
    await expect(anyway.or(page.getByTestId('initiate'))).toBeVisible();
    if (await anyway.isVisible()) await anyway.tap();
    await page.getByTestId('fight').tap();
    await settled(page);
    await page.getByTestId('turn').tap();
    await settled(page);
    expect(await round(page)).toBe(1);

    await page.reload();
    await page.getByTestId('continue').tap();
    await expect(battle(page)).toHaveAttribute('data-round', '1');
    await page.getByTestId('auto').tap();
    await page.getByTestId('turn').tap();
    await expect(battle(page)).toHaveAttribute('data-over', 'yes', { timeout: 150_000 });
    await page.getByTestId('turn').tap();
    await expect(game).toHaveAttribute('data-turn', String(turn + 1));
    await expect(game).toHaveAttribute('data-saved-turn', String(turn + 1));
  });
});

test.describe('computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('both fleets are listed and the keys work', async ({ page }) => {
    await practice(page, 'fleet', false);
    await page.getByTestId('fight').click();
    await settled(page);
    await expect(page.getByTestId('own-ships')).toBeVisible();
    await expect(page.getByTestId('enemy-ships')).toBeVisible();
    await controls(page, 'computer');
    await page.keyboard.press('2');
    await expect(page.getByTestId('group-card').nth(1)).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('v');
    await expect(page.locator('[data-order="evade"]')).toHaveAttribute('aria-pressed', 'true');
    for (const key of ['ArrowLeft', 'ArrowUp', 'i', 'o', 'Tab', '<', '>', '[', ']']) await page.keyboard.press(key);
    await page.keyboard.press(' ');
    await settled(page);
    expect(await round(page)).toBe(1);
  });
});
