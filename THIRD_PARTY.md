# Third-party components

## Components

| Component | Where | Source | License | Notes |
|---|---|---|---|---|
| BotF2 data | `packages/data/botf2` | https://github.com/BotF2/BotF2, tag `Test20181118`, `SupremacyClient/Resources` | CC BY-SA 2.0 | Converted to JSON by `tools/botf2/convert.py`. The notice is `Resources/COPYING.TXT` |
| BotF2 data, engine form | `packages/data/game.json` | Built from `packages/data/botf2` by `packages/data/build.ts` | CC BY-SA 2.0 | Derived data, same license and credit |
| BotF2 art and music | `assets/botf2` | Same | CC BY-SA 2.0 | Shrunk and converted by `tools/botf2/art.py`. Credits are in `assets/botf2/README.md`. Choices are in `docs/assets.md` |
| pixi.js 8.24.0 | `apps/web` (in the built game) | https://github.com/pixijs/pixijs | MIT | Unchanged. Notice in `node_modules/pixi.js/LICENSE` |
| react 19.3.1, react-dom 19.3.1 | `apps/web` (in the built game) | https://github.com/facebook/react | MIT | Unchanged |
| three.js 0.188.0 (with its `OrbitControls` add-on) | `apps/web` (in the built game) | https://github.com/mrdoob/three.js | MIT | Unchanged. Draws the 3D battle view. Notice in `node_modules/three/LICENSE` |
| idb 8.0.4 | `apps/web` (in the built game) | https://github.com/jakearchibald/idb | ISC | Unchanged. Notice in `node_modules/idb/LICENSE` |
| Workbox (used by vite-plugin-pwa) | The built service worker | https://github.com/GoogleChrome/workbox | MIT | Unchanged |
| vite 8.4.6, @vitejs/plugin-react 6.4.0, vite-plugin-pwa 2.0.0 | Build only | github.com/vitejs/vite, vitejs/vite-plugin-react, vite-pwa/vite-plugin-pwa | MIT | Unchanged |
| @playwright/test 1.66.1 | Tests only | https://github.com/microsoft/playwright | Apache-2.0 | Unchanged |
| typescript 7.1.2, vitest 5.1.2 | Build and tests only | github.com/microsoft/TypeScript, vitest-dev/vitest | Apache-2.0, MIT | Unchanged |
| BotF2 code | None yet | https://github.com/BotF2/BotF2 | MS-RL (its `LICENSE.md`) | Reference only so far. Any translated file will be listed here |

## License obligations

- **Attribution:** credit BotF2 and the people named in `assets/botf2/README.md`. Link to the license: https://creativecommons.org/licenses/by-sa/2.0/. Say what was changed.
- **Share-alike:** copies and changed versions of the CC BY-SA content stay under CC BY-SA 2.0.
- **MS-RL:** each file with translated BotF2 code carries an MS-RL notice at the top and stays under MS-RL.

## Looked at, not included

| Component | Source | Code license | Outcome |
|---|---|---|---|
| Birth of the Empires, libGDX port | https://bitbucket.org/sarkanyi/bote-libgdx | Reported as MPL 2.0, not confirmed | Source unavailable |
| gdx-teavm | https://github.com/xpenatan/gdx-teavm | Not checked | Not needed without the port |

For each component added, record its name, version or commit, source link, license, files used, changes made and where its notice is kept.
