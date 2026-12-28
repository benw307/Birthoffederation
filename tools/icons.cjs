// Draws the app icons: an orbit and a star, newly made.
const { chromium } = require('playwright');
const fs = require('fs');
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">
<defs><radialGradient id="bg" cx=".65" cy=".3" r="1"><stop offset="0" stop-color="#1b3470"/><stop offset="1" stop-color="#040816"/></radialGradient></defs>
<rect width="100" height="100" fill="url(#bg)"/>
<g transform="translate(50 50) scale(${pad}) translate(-50 -50)">
<ellipse cx="50" cy="50" rx="40" ry="17" fill="none" stroke="#8fc0ff" stroke-width="4" transform="rotate(-24 50 50)"/>
<path d="M50 22 L56 43 L78 50 L56 57 L50 78 L44 57 L22 50 L44 43 Z" fill="#f4c96b"/>
<circle cx="84" cy="33" r="5" fill="#fff"/></g></svg>`;
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}), p = await b.newPage();
  for (const [name, size, pad] of [['icon-180', 180, 1], ['icon-192', 192, 1], ['icon-512', 512, 1], ['icon-maskable-512', 512, 0.78]]) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<style>html,body{margin:0;height:100%}svg{display:block}</style>${svg(pad)}`);
    await p.screenshot({ path: `apps/web/public/icons/${name}.png` });
  }
  await b.close();
})();
