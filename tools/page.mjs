// Packs the one-page build into a single HTML file: apps/web/dist-page/game.html. Run by `npm run build:page`.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const dir = 'apps/web/dist-page', assets = readdirSync(`${dir}/assets`);
const read = end => assets.filter(f => f.endsWith(end)).map(f => readFileSync(`${dir}/assets/${f}`, 'utf8')).join('\n');
const about = 'A private, unofficial fan version of a turn-based space strategy game. Run your systems, research and task forces on a sector map by touch or mouse, fight fleet battles in a 3D view, end turns while computer empires expand, and save, load or export your game.';
const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Birth of the Federation</title>
<meta name="claude:search" content="${about}">
<style>${read('.css')}</style>
</head>
<body>
<div id="root"></div>
<script type="module">${read('.js').replaceAll('</script', '<\\/script')}</script>
</body>
</html>
`;
writeFileSync(`${dir}/game.html`, page);
console.log(`${dir}/game.html: ${(Buffer.byteLength(page) / 1048576).toFixed(1)} MiB, ${assets.length} built file(s)`);
