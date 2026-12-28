// Puts the battle rules inside the page. Run: node prototype/battle/build.cjs
const fs = require('fs'), p = f => require('path').join(__dirname, f);
fs.writeFileSync(p('index.html'), fs.readFileSync(p('page.html'), 'utf8').replace('/*SIM*/', () => fs.readFileSync(p('sim.js'), 'utf8')));
