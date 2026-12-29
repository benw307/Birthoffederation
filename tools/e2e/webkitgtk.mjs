// The same-seed check, and the import of a Chromium save, in WebKit without Playwright's own WebKit build: WebKitGTK's MiniBrowser over WebDriver.
// Needs `npm run build`, and on Linux: apt install webkit2gtk-driver xvfb
//   node tools/e2e/webkitgtk.mjs
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { Host } from '../../packages/worker/src/host.ts';
import { SETUP } from '../../packages/sim/src/index.ts';

const BROWSER = process.env.MINIBROWSER ?? '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
const APP = 'http://localhost:4174/', DRIVER = 'http://localhost:4444';
const sleep = ms => new Promise(done => setTimeout(done, ms));
const started = [
  spawn('Xvfb', [':99', '-screen', '0', '1440x900x24'], { stdio: 'ignore' }),
  spawn('node', ['node_modules/vite/bin/vite.js', 'preview', '--config', 'apps/web/vite.config.ts', '--port', '4174', '--strictPort'], { stdio: 'ignore' }),
  spawn('WebKitWebDriver', ['--port=4444'], { stdio: 'ignore', env: { ...process.env, DISPLAY: ':99' } })
];

async function call(method, path, body) {
  const r = await fetch(DRIVER + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const json = await r.json();
  if (!r.ok) throw new Error(`${path}: ${json.value?.message ?? r.status}`);
  return json.value;
}

let failed = 0;
try {
  await sleep(2500);
  // the browser does not try again if the server was not yet up, so wait until it answers
  for (let i = 0; i < 100 && !await fetch(APP).then(r => r.ok, () => false); i++) await sleep(100);
  const session = await call('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: BROWSER, args: ['--automation'] } } } });
  const id = session.sessionId;
  console.log(`WebKitGTK ${session.capabilities.browserVersion}`);
  const run = (script, ...args) => call('POST', `/session/${id}/execute/sync`, { script, args });
  const until = async (script, ...args) => {
    for (let i = 0; i < 600; i++) { const v = await run(script, ...args); if (v) return v; await sleep(50); }
    throw new Error(`waited too long for: ${script}`);
  };

  // a small window folds the less common choices away
  const allOptions = () => run(`const b = [...document.querySelectorAll('button')].find(b => b.textContent === 'More options'); if (b) b.click()`);
  for (const [seed, size] of [[1, 'Small'], [7, 'Medium'], [1999, 'Large']]) {
    const host = new Host();
    const node = host.handle({ type: 'newGame', options: { ...SETUP.defaults, empire: 0, size, seed, turnLimit: 0, autoplay: true } })[0];
    await call('POST', `/session/${id}/url`, { url: `${APP}?autoplay` });
    await until(`return !!document.querySelector('[data-testid=start]')`);
    await allOptions();
    await sleep(100);
    await run(`
      [...document.querySelectorAll('[aria-label="Galaxy Size"] button')].find(b => b.textContent.endsWith(arguments[0])).click();
      const input = document.querySelector('[data-testid=seed]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, arguments[1]);
      input.dispatchEvent(new Event('input', { bubbles: true }));`, size, String(seed));
    await sleep(200);
    await run(`document.querySelector('[data-testid=start]').click()`);
    const read = `const g = document.querySelector('[data-testid=game]'); return g && { turn: +g.dataset.turn, map: g.dataset.mapHash, state: g.dataset.stateHash }`;
    const at = await until(read);
    let same = at.map === node.mapHash && at.state === node.stateHash, last = at;
    for (let turn = 2; turn <= 11; turn++) {
      const done = host.handle({ type: 'endTurn' }).find(m => m.type === 'turnDone');
      await run(`document.querySelector('[data-testid=end-turn]').click()`);
      last = await until(`const g = document.querySelector('[data-testid=game]'); return +g.dataset.turn === arguments[0] && g.dataset.stateHash !== arguments[1] && { map: g.dataset.mapHash, state: g.dataset.stateHash }`, turn, last.state);
      same &&= last.state === done.stateHash;
    }
    if (!same) failed++;
    console.log(`  seed ${seed} ${size}: map ${last.map}, state at turn 11 ${last.state} ${same ? 'matches Node' : 'DIFFERS from Node'}`);
  }
  // a save exported by Chromium (e2e/phase3.spec.ts) is imported here and must lead to the same next turn
  if (existsSync('test-results/cross-save.json')) {
    const want = JSON.parse(readFileSync('test-results/cross-next.json', 'utf8'));
    await call('POST', `/session/${id}/url`, { url: `${APP}?autoplay` });
    await until(`return !!document.querySelector('[data-testid=start]')`);
    await run(`[...document.querySelectorAll('button')].find(b => b.textContent === 'Load Game').click()`);
    await until(`return !!document.querySelector('[data-testid=import]')`);
    await run(`
      const input = document.querySelector('[data-testid=import]'), data = new DataTransfer();
      data.items.add(new File([arguments[0]], 'save.json', { type: 'application/json' }));
      input.files = data.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));`, readFileSync('test-results/cross-save.json', 'utf8'));
    const loaded = await until(`const g = document.querySelector('[data-testid=game]'); return g && g.dataset.stateHash`);
    await run(`document.querySelector('[data-testid=end-turn]').click()`);
    const next = await until(`const g = document.querySelector('[data-testid=game]'); return g.dataset.stateHash !== arguments[0] && g.dataset.stateHash`, loaded);
    const same = loaded === want.state && next === want.next;
    if (!same) failed++;
    console.log(`  save from Chromium: state ${loaded} (Chromium ${want.state}), next turn ${next} (Chromium ${want.next}) ${same ? 'match' : 'DIFFER'}`);
  } else console.log('  save from Chromium: SKIPPED, run the phase3 test first');
  await sleep(1500);
  const map = await run(`return { frames: window.__map.frames, canvas: !!document.querySelector('[data-testid=map] canvas') }`);
  console.log(`  map canvas ${map.canvas ? 'present' : 'missing'}, ${map.frames} frames drawn`);
  if (!map.canvas || !map.frames) failed++;
  // a practice battle: the 3D view (or the 2D one without WebGL), a turn, and the battle kept over a reload
  const open = async () => { await call('POST', `/session/${id}/url`, { url: APP }); await until(`return !!document.querySelector('[data-testid=start]')`); };
  const press = async sel => { await until(`const b = document.querySelector(arguments[0]); return !!b && !b.disabled`, sel); await run(`document.querySelector(arguments[0]).click()`, sel); };
  const round = n => until(`const b = document.querySelector('[data-testid=battle]'); return b && b.dataset.busy === 'no' && b.dataset.round === arguments[0] && { flat: b.dataset.flat }`, String(n));
  await open();
  await press('[data-testid=practice-open]');
  await press('[data-practice=fleet]');
  await press('[data-testid=fight]');
  await until(`return !document.querySelector('[data-testid=initiate]')`);
  await press('[data-testid=turn]');
  const view = await round(1);
  await sleep(1500);
  const frames = await run(`return window.__battle ? window.__battle.frames : 0`);
  if (process.env.BATTLE_SHOT) (await import('node:fs')).writeFileSync(process.env.BATTLE_SHOT, await call('GET', `/session/${id}/screenshot`), 'base64');
  await open();
  await press('[data-testid=practice-open]');
  await press('[data-testid=practice-resume]');
  await round(1);
  console.log(`  battle: ${view.flat === 'yes' ? '2D view (no WebGL here)' : `3D view, ${frames} frames drawn`}, resumed at turn 1 after a reload`);
  if (view.flat === 'no' && !frames) failed++;
  const shot = await call('GET', `/session/${id}/screenshot`);
  if (process.env.SHOT) (await import('node:fs')).writeFileSync(process.env.SHOT, shot, 'base64');
  await call('DELETE', `/session/${id}`);
} finally {
  for (const p of started) p.kill();
}
console.log(failed ? 'FAIL' : 'PASS');
process.exitCode = failed ? 1 : 0;
