import { expect, test, devices } from '@playwright/test';
import type { Page } from '@playwright/test';
import { closeContacts, closeReport, endTurn, start } from './helpers.ts';

const bare = (d: (typeof devices)[string]) => { const { defaultBrowserType: _, ...rest } = d; return rest; };

/** Every control of what is on top: at least 44 points each way, whole, and not under anything. */
async function controls(page: Page, where: string) {
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const bad = await page.evaluate(() => {
    const open = [...document.querySelectorAll<HTMLElement>('[role=alertdialog], [role=dialog], .screen')].pop() ?? document.getElementById('root')!;
    const out: string[] = [];
    let n = 0;
    for (const el of open.querySelectorAll<HTMLElement>('button, select, input, label.check')) {
      if (el.matches('input') || !el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect(), name = `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.x)},${Math.round(r.y)}`;
      n++;
      if (r.width < 43.5 || r.height < 43.5) out.push(`small: ${name}`);
      if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(`off screen: ${name}`);
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!hit || !(el === hit || el.contains(hit))) out.push(`covered: ${name} by ${hit?.className}`);
      if (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 1) out.push(`text cut: ${name}`);
    }
    for (const el of open.querySelectorAll<HTMLElement>('.panel, .screen-body, .option'))
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== 'auto') out.push(`wider than its box: ${el.className} ${el.scrollWidth}>${el.clientWidth} ${el.textContent?.slice(0, 30)}`);
    if (document.documentElement.scrollWidth > innerWidth) out.push('page scrolls sideways');
    return n ? out : ['no controls found'];
  });
  expect(bad, where).toEqual([]);
}

const game = (page: Page) => page.getByTestId('game');
const idle = (page: Page) => expect(game(page)).toHaveAttribute('data-busy', 'no');

async function practice(page: Page, kind: string) {
  await page.goto('./');
  await page.getByTestId('practice-open').tap();
  await page.locator(`[data-practice=${kind}]`).tap();
  await expect(game(page)).toBeVisible();
  await expect(page.getByTestId('practice-banner')).toBeVisible();
}
/** The switcher, or on a phone on its side the same choices in the menu. */
async function open(page: Page, name: string | RegExp) {
  const bar = page.getByRole('navigation', { name: 'Screens' }).getByRole('button', { name, exact: true });
  if (await bar.isVisible()) { await bar.tap(); return; }
  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('navigation', { name: 'Go to' }).getByRole('button', { name, exact: true }).tap();
}
/** End Turn by touch, past the list of decisions if there is one. */
async function finishTurn(page: Page) {
  const turn = Number(await game(page).getAttribute('data-turn'));
  await page.getByTestId('end-turn').tap();
  const anyway = page.getByTestId('end-anyway');
  await expect.poll(async () => await anyway.count() > 0 || await game(page).getAttribute('data-busy') === 'yes' || Number(await game(page).getAttribute('data-turn')) > turn).toBe(true);
  if (await anyway.count()) await anyway.tap();
  await expect.poll(async () => Number(await game(page).getAttribute('data-turn'))).toBeGreaterThan(turn);
  await idle(page);
  // an attack on one of your systems is shown first
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const attacks = page.getByTestId('attack-done');
  if (await attacks.count()) await attacks.tap();
}
/** The six screen buttons beside or under the map: full size, whole and not squeezed into each other. */
async function switcher(page: Page) {
  const bad = await page.getByRole('navigation', { name: 'Screens' }).locator('button').evaluateAll(list => list.filter(b => b.getClientRects().length).flatMap(b => {
    const r = b.getBoundingClientRect();
    return r.width < 43.5 || r.height < 43.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || b.scrollWidth > b.clientWidth + 1 ? [`${b.textContent} ${Math.round(r.width)}x${Math.round(r.height)} ${b.scrollWidth}>${b.clientWidth}`] : [];
  }));
  expect(bad, 'the screen switcher').toEqual([]);
}
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/phase5/${name}.png` });

async function diplomacy(page: Page, at: string) {
  await practice(page, 'diplomacy');
  await expect(page.getByTestId('first-contact')).toBeVisible();
  await controls(page, 'first contact');
  await shot(page, `${at}-first-contact`);
  await page.getByRole('button', { name: 'Who are they?' }).tap();
  await expect(page.getByTestId('path')).toBeVisible();
  await controls(page, 'first contact, who they are');
  await closeContacts(page);
  await switcher(page);
  await shot(page, `${at}-map`);

  await open(page, 'Diplomacy');
  const screen = page.getByTestId('screen-diplomacy');
  await expect(screen.getByTestId('contact').first()).toBeVisible();
  await screen.getByTestId('trust').getByRole('button', { name: 'Why' }).tap();
  await controls(page, 'diplomacy list');
  await shot(page, `${at}-diplomacy`);
  await expect(screen.getByTestId('wanted')).toBeVisible();

  // an empire: what they think and why, their aims, their offer
  await screen.locator('[data-testid=contact][data-empire=true]').filter({ hasText: '1 offer' }).tap();
  await expect(screen.getByTestId('incoming')).toBeVisible();
  await expect(screen.getByTestId('causes')).toContainText('Where everyone starts');
  await expect(screen.getByTestId('aims')).toBeVisible();
  await controls(page, 'an empire, Active');
  await shot(page, `${at}-empire`);
  for (const tab of ['Event', 'Race Info', 'Propose']) {
    await screen.getByRole('tab', { name: tab }).tap();
    await controls(page, `an empire, ${tab}`);
  }
  await screen.locator('[data-offer=gift]').tap();
  const message = await screen.getByTestId('message').textContent();
  await screen.getByTestId('tone').tap();
  await expect(screen.getByTestId('message')).not.toHaveText(message!);
  await controls(page, 'composing');
  await shot(page, `${at}-compose`);
  await screen.getByTestId('cancel-offer').tap();
  await screen.locator('[data-offer=gift]').tap();
  await screen.getByTestId('send').tap();
  await screen.getByRole('tab', { name: 'Active' }).tap();
  await screen.getByRole('button', { name: 'Take back' }).tap();
  await expect(screen.getByRole('button', { name: 'Take back' })).toHaveCount(0);

  // war, with a confirmation, and taken back
  await screen.getByTestId('declare-war').tap();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText('Declare war on the');
  await controls(page, 'the war question');
  await shot(page, `${at}-war`);
  await ask.getByRole('button', { name: 'Cancel' }).tap();
  await expect(screen.getByTestId('war-undo')).toHaveCount(0);
  await screen.getByTestId('declare-war').tap();
  await ask.getByRole('button', { name: 'Declare war' }).tap();
  await expect(screen.getByTestId('war-undo')).toBeVisible();
  await controls(page, 'after declaring war');
  await screen.getByTestId('war-undo').tap();
  await expect(screen.getByTestId('declare-war')).toBeVisible();

  // a minor race: the road to membership, and an offer it answers when the turn ends
  // a wide screen keeps the list beside the page, so there is nothing to go back from
  if (await screen.getByTestId('diplo-back').count()) await screen.getByTestId('diplo-back').tap();
  await screen.locator('[data-testid=contact][data-empire=false]').first().tap();
  await screen.getByRole('tab', { name: 'Race Info' }).tap();
  await expect(screen.getByTestId('path')).toContainText('Membership');
  await expect(screen.getByTestId('special')).toBeVisible();
  await controls(page, 'a minor race, Race Info');
  await shot(page, `${at}-minor`);
  await screen.getByRole('tab', { name: 'Propose' }).tap();
  await screen.locator('[data-offer=membership]').tap();
  await controls(page, 'offering membership');
  await screen.getByTestId('send').tap();
  await expect(screen.getByRole('status')).toContainText('sent');
  await screen.getByRole('button', { name: 'Close' }).tap();

  await finishTurn(page);
  await expect(page.getByTestId('turn-report')).toBeVisible();
  await expect(page.getByTestId('turn-report')).toContainText(/accepted your membership offer|refused your membership offer/);
  await controls(page, 'the turn report');
  await shot(page, `${at}-report`);
  await closeReport(page);
  await closeContacts(page);
}

async function intelligence(page: Page, at: string) {
  await practice(page, 'intelligence');
  await closeContacts(page);
  await open(page, /^Intel(ligence)?$/);
  const screen = page.getByTestId('screen-intelligence');
  await expect(screen.getByTestId('rival').first()).toBeVisible();
  await controls(page, 'operations');
  await shot(page, `${at}-intelligence`);
  const rival = screen.getByTestId('rival').first();
  await expect(rival.getByTestId('chance')).toContainText('%');
  const share = rival.locator('.share').first().locator('.count');
  const before = Number((await share.textContent())!.replace('%', ''));
  await rival.getByRole('button', { name: /^More espionage/ }).tap();
  await expect(share).toHaveText(`${before + 5}%`);
  await rival.getByRole('button', { name: /^Lock espionage/ }).tap();
  await expect(rival.getByRole('button', { name: /^More espionage/ })).toBeDisabled();
  // the sliders still add to 100
  await expect.poll(async () => (await screen.locator('.share .count').allTextContents()).reduce((a, t) => a + Number(t.replace('%', '')), 0)).toBe(100);
  await rival.getByRole('combobox').selectOption('Military');
  await expect(rival).toContainText('Training: Military in 3 turns');
  await screen.getByTestId('frame').getByRole('button').first().tap();
  await expect(screen.getByTestId('frame')).toHaveCount(0);
  await screen.getByRole('tab', { name: 'Report' }).tap();
  await expect(screen.getByTestId('reports')).toContainText('Saboteurs struck');
  await controls(page, 'reports');
  await screen.getByRole('tab', { name: 'Empire Status' }).tap();
  await expect(screen.getByTestId('status').first()).toBeVisible();
  await expect(screen.locator('.bar.unknown').first()).toBeAttached();
  await controls(page, 'empire status');
  await shot(page, `${at}-status`);
  await screen.getByRole('button', { name: 'Close' }).tap();

  await open(page, 'Summary');
  const summary = page.getByTestId('screen-summary');
  for (const tab of ['Events', 'Relationships', 'Systems']) {
    await summary.getByRole('tab', { name: tab }).tap();
    await controls(page, `summary, ${tab}`);
    await shot(page, `${at}-summary-${tab.toLowerCase()}`);
  }
}

async function ending(page: Page, at: string) {
  await practice(page, 'ending');
  await closeContacts(page);
  await finishTurn(page);
  await closeReport(page);
  const end = page.getByTestId('screen-ending');
  await expect(end).toContainText('by Domination');
  await expect(end.getByTestId('power-graph')).toBeVisible();
  await expect(end.getByTestId('hall-note')).toContainText('practice');
  await controls(page, 'the end screen');
  await shot(page, `${at}-ending`);
  await end.getByTestId('power-graph').scrollIntoViewIfNeeded();
  await end.locator('svg.graph').tap({ position: { x: 40, y: 40 } });
  await shot(page, `${at}-power-graph`);
  await end.getByTestId('keep-playing').tap();
  await expect(end).toHaveCount(0);
  await finishTurn(page);
  await closeReport(page);
  await closeContacts(page);
  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByTestId('retire').tap();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Retire' }).tap();
  await expect(page.getByTestId('screen-ending')).toBeVisible();
  await controls(page, 'retired');
}

for (const name of ['iPhone 13', 'iPad Pro 11']) {
  for (const side of ['upright', 'sideways'] as const) {
    test.describe(`${name} ${side}`, () => {
      const d = bare(devices[name]), { width, height } = d.viewport;
      test.use({ ...d, viewport: side === 'upright' ? { width, height } : { width: height, height: width } });
      const at = `${name.split(' ')[0].toLowerCase()}-${side}`;
      test('Diplomacy and First Contact by touch', async ({ page }) => { await diplomacy(page, at); });
      test('Intelligence and Summary by touch', async ({ page }) => { await intelligence(page, at); });
      test('an ending, the Power Graph and Retire by touch', async ({ page }) => { await ending(page, at); });
    });
  }
}

test.describe('a real game', () => {
  test.use(bare(devices['iPhone 13']));
  test('retiring enters the Hall of Fame, a cheated game does not, and practice leaves the save alone', async ({ page }) => {
    await start(page, { seed: 5 });
    await page.getByRole('button', { name: 'Menu' }).tap();
    await page.getByTestId('retire').tap();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Retire' }).tap();
    const end = page.getByTestId('screen-ending');
    await expect(end.getByTestId('hall-note')).toContainText('Number 1');
    await expect(end.getByTestId('hall')).toContainText('Retired');
    await expect.poll(() => game(page).getAttribute('data-saved-turn')).toBe('1');
    await page.waitForTimeout(600);

    // practice in between: the saved game stays as it was
    await page.reload();
    await practice(page, 'ending');
    await page.reload();
    await expect(page.getByTestId('continue')).toContainText('turn 1');
    await page.getByTestId('hall-open').tap();
    await expect(page.getByTestId('hall')).toContainText('Retired');

    await page.reload();
    await start(page, { seed: 6 });
    await page.getByRole('button', { name: 'Menu' }).tap();
    await page.getByRole('button', { name: 'Cheats (testing)' }).tap();
    await page.getByRole('button', { name: '+1,000', exact: true }).tap();
    await page.getByTestId('screen-cheats').getByRole('button', { name: 'Close' }).tap();
    await page.getByRole('button', { name: 'Menu' }).tap();
    await page.getByTestId('retire').tap();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Retire' }).tap();
    await expect(end.getByTestId('hall-note')).toContainText('cheat');
    await expect(end.getByTestId('hall').locator('.kv')).toHaveCount(1);
  });
});

test.describe('loading an older save', () => {
  test.use(bare(devices['iPhone 13']));
  test('keeps the turns played after it', async ({ page }) => {
    await start(page, { seed: 9 });
    const saves = async () => {
      await page.getByRole('button', { name: 'Menu' }).tap();
      await page.getByRole('button', { name: 'Save, load and export' }).tap();
    };
    for (let i = 0; i < 4; i++) await endTurn(page);
    await expect.poll(() => game(page).getAttribute('data-saved-turn')).toBe('5');
    await saves();
    await page.getByTestId('autosaves').locator('.kv').filter({ hasText: 'Turn 3' }).getByRole('button', { name: 'Load' }).tap();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Load' }).tap();
    await expect(game(page)).toHaveAttribute('data-turn', '3');
    for (let i = 0; i < 3; i++) await endTurn(page);
    await expect.poll(() => game(page).getAttribute('data-saved-turn')).toBe('6');
    await saves();
    await expect(page.getByTestId('earlier')).toContainText('turn 5');
  });
});
