// Fifty AI-only turns, ended from the button, never hold up the screen for more than 50 ms.
import { test, expect, devices } from '@playwright/test';
import { start, endTurn } from './helpers.ts';

const { defaultBrowserType: _, ...device } = devices['iPhone 13'];
const sizes = ['Medium', 'Large'] as const;

for (const [name, use] of [['computer', { viewport: { width: 1440, height: 900 } }], ['iPhone 13', device]] as const) {
  test.describe(name, () => {
    test.use(use);
    for (const size of sizes) test(`50 AI-only turns, ${size} galaxy`, async ({ page }) => {
      await start(page, { query: '?autoplay', size });
      await page.waitForTimeout(1500);
      await page.evaluate(() => {
        const w = window as unknown as { __stall: { long: number[]; gap: number } };
        w.__stall = { long: [], gap: 0 };
        new PerformanceObserver(list => { for (const e of list.getEntries()) w.__stall.long.push(e.duration); }).observe({ type: 'longtask' });
        let last = performance.now();
        const tick = (now: number) => { w.__stall.gap = Math.max(w.__stall.gap, now - last); last = now; requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      });
      const began = Date.now();
      for (let i = 0; i < 50; i++) await endTurn(page);
      const seconds = (Date.now() - began) / 1000;
      const stall = await page.evaluate(() => (window as unknown as { __stall: { long: number[]; gap: number } }).__stall);
      const longest = Math.max(0, ...stall.long);
      console.log(`  ${name}, ${size}: 50 turns in ${seconds.toFixed(1)} s; long tasks ${stall.long.length}, longest ${longest.toFixed(0)} ms; longest gap between frames ${stall.gap.toFixed(0)} ms`);
      expect(longest).toBeLessThanOrEqual(50);
    });
  });
}
