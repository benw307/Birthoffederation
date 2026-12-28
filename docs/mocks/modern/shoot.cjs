// Rebuilds the modern mocks and screenshots them. Run: node docs/mocks/modern/shoot.cjs [page ...]
// Needs a globally installed Playwright with Chromium. Reports broken images, small buttons, small text and cut-off elements.
require('./build.cjs');
const path = require('path'), fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const SIZES = { iPhone: [390, 844], iPad: [1180, 820], Computer: [1440, 900] };
(async () => {
  const only = process.argv.slice(2);
  fs.mkdirSync(path.join(__dirname, 'png'), { recursive: true });
  const browser = await chromium.launch();
  for (const { after, device } of require('./pairs.json')) {
    const name = path.basename(after, '.png');
    if (only.length && !only.includes(name)) continue;
    const [width, height] = SIZES[device];
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    await page.goto(pathToFileURL(path.join(__dirname, name + '.html')).href, { waitUntil: 'networkidle' });
    const problems = await page.evaluate(async () => {
      const out = [], phone = innerWidth < 500;
      for (const i of document.images) if (!i.naturalWidth) out.push('broken ' + i.src);
      const urls = [...document.querySelectorAll('svg image')].map(e => e.getAttribute('href'))
        .concat([...document.querySelectorAll('.orb')].map(e => e.style.backgroundImage.slice(5, -2)));
      for (const u of new Set(urls)) await new Promise(ok => { const i = new Image(); i.onload = ok; i.onerror = () => { out.push('broken ' + u); ok(); }; i.src = u; });
      for (const e of document.querySelectorAll('.btn,.panel,h1,h2,h3,.ev,.rv,.wk,.q,.tag,.say,.tr,.why,.chip')) {
        const r = e.getBoundingClientRect();
        if (!r.width) continue;
        const n = e.className + ' "' + e.textContent.trim().slice(0, 30) + '"';
        if (r.bottom > innerHeight - (phone ? 34 : 0) + 1 || r.right > innerWidth + 1 || r.left < -1) out.push('offscreen ' + n + ' b=' + Math.round(r.bottom));
        if (e.matches('.btn') && (r.height < 43.5 || r.width < 43.5)) out.push('small ' + n + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
        if (!e.matches('.panel,.tag') && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 3)) out.push('overflow ' + n + ` ${e.scrollWidth}/${e.clientWidth} ${e.scrollHeight}/${e.clientHeight}`);
        if (e.matches('.panel') && e.scrollHeight > e.clientHeight + 3) out.push('panel clipped ' + n + ` ${e.scrollHeight}/${e.clientHeight}`);
      }
      if (phone) for (const e of document.querySelectorAll('body *')) {
        if ([...e.childNodes].some(c => c.nodeType === 3 && c.textContent.trim()) && e.tagName !== 'SCRIPT' && parseFloat(getComputedStyle(e).fontSize) < 12) out.push('tiny text ' + e.textContent.slice(0, 30));
      }
      return [...new Set(out)].slice(0, 14);
    });
    if (problems.length) console.log(name, problems);
    await page.screenshot({ path: path.join(__dirname, 'png', name + '.png') });
    await page.close();
  }
  await browser.close();
})();
