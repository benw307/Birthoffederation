// Rebuilds the pages and screenshots them. Run: node docs/mocks/shoot.cjs [page ...]
// Needs a globally installed Playwright with Chromium. Also reports overflow and broken images.
require('./build.cjs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const SIZES = { iphone: [390, 844], ipad: [1180, 820], desktop: [1440, 900] };
(async () => {
  const only = process.argv.slice(2);
  const browser = await chromium.launch();
  for (const s of require('./screens.cjs')) {
    if (only.length && !only.includes(s.page) && !only.includes(s.group)) continue;
    for (const [d, f, key = d, html = s.page] of s.shots) {
      const [width, height] = SIZES[d];
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
      const url = pathToFileURL(path.join(__dirname, html + '.html')).href + (s.hash[key] ? '#' + s.hash[key] : '');
      await page.goto(url, { waitUntil: 'networkidle' });
      const problems = await page.evaluate(() => {
        const out = [];
        for (const i of document.images) if (!i.naturalWidth) out.push('broken ' + i.src);
        for (const e of document.querySelectorAll('.btn,.panel,.item,.gc,h1,h3,.rv,.set,.line,.fieldbox,.lg,.fr,.rs,.u,.chk,.verdict,.hailbox,.grow-row')) {
          const r = e.getBoundingClientRect();
          if (!r.width) continue;
          const name = e.className + ' "' + e.textContent.trim().slice(0, 30) + '"';
          if (r.bottom > innerHeight - (innerWidth < 500 ? 20 : 0) + 1 || r.right > innerWidth + 1) out.push('offscreen ' + name + ' b=' + Math.round(r.bottom));
          else if (e.matches('.btn') && (r.height < 43.5 || r.width < 43.5)) out.push('small ' + name + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
          if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) out.push('overflow ' + name);
        }
        // phone combat screens: flag text under 12px (field SVGs are drawn 1:1, so SVG sizes count too)
        if (innerWidth < 500 && document.querySelector('.cm,.os')) for (const e of document.querySelectorAll('body *')) {
          const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
          if (own && e.getBoundingClientRect().width && parseFloat(getComputedStyle(e).fontSize) < 12) out.push('tiny ' + e.textContent.trim().slice(0, 30));
        }
        return [...new Set(out)].slice(0, 20);
      });
      if (problems.length) console.log(f, problems);
      await page.screenshot({ path: path.join(__dirname, 'png', f + '.png') });
      await page.close();
    }
  }
  await browser.close();
})();
