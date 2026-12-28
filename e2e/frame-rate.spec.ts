// Panning the largest map with 500 task forces holds 60 frames a second.
import { test, expect, devices } from '@playwright/test';
import { start } from './helpers.ts';
import type { Page } from '@playwright/test';

/** Drags the map with real pointer events, one move each frame, and times what is drawn. */
async function pan(page: Page, ms: number) {
  return page.evaluate(ms => new Promise<{ fps: number; p95: number; worst: number }>(done => {
    const map = (window as unknown as { __map: { frames: number } }).__map, el = document.querySelector('[data-testid=map]')!;
    const box = el.getBoundingClientRect(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    const send = (type: string, x: number, y: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y, bubbles: true }));
    const gaps: number[] = [];
    let first = 0, last = 0, drawn = 0, frame = 0;
    send('pointerdown', cx, cy);
    const step = (now: number) => {
      if (!first) { first = now; drawn = map.frames; } else gaps.push(now - last);
      last = now;
      frame++;
      // a wide circle, so different parts of the galaxy come into view
      send('pointermove', cx + Math.cos(frame / 45) * box.width * 0.45, cy + Math.sin(frame / 45) * box.height * 0.35);
      if (now - first < ms) { requestAnimationFrame(step); return; }
      send('pointerup', cx, cy);
      gaps.sort((a, b) => a - b);
      done({ fps: (map.frames - drawn) * 1000 / (now - first), p95: gaps[Math.floor(gaps.length * 0.95)], worst: gaps[gaps.length - 1] });
    };
    requestAnimationFrame(step);
  }), ms);
}

for (const name of ['iPhone 13', 'iPad Pro 11'] as const) {
  const { defaultBrowserType: _, ...device } = devices[name];
  test.describe(name, () => {
    test.use(device);
    test('pans at 60 fps with 2,028 sectors and 500 task forces', async ({ page }) => {
      await start(page, { query: '?bench=500', size: 'Large' });
      await expect(page.getByTestId('game')).toHaveAttribute('data-fleets', '500');
      await page.waitForTimeout(2000);
      const views: [string, number][] = [['as opened', 1], ['zoomed half out', 0.5], ['whole galaxy', 0.02]];
      for (const [view, zoom] of views) {
        await page.evaluate(z => { const m = (window as unknown as { __map: { home(): void; zoomBy(f: number): void } }).__map; m.home(); m.zoomBy(z); }, zoom);
        await page.waitForTimeout(500);
        const r = await pan(page, 5000);
        console.log(`  ${name}, ${view}: ${r.fps.toFixed(1)} fps, 95th percentile frame ${r.p95.toFixed(1)} ms, worst ${r.worst.toFixed(1)} ms`);
        // a 60 Hz screen measured over five seconds; the half frame is timer rounding
        expect.soft(r.fps, `${view} fps`).toBeGreaterThanOrEqual(59.5);
      }
    });
  });
}
