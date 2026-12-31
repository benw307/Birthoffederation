# Birth of the Federation: technical design

This is how the game is built. The rules are in `docs/rules.md`, and the build order is in `docs/plan.md`.

## Goals

- **Devices:** it runs in the browser on iPhone, iPad and computer. The owner plays in Chrome on iPhone and iPad, which uses Apple's WebKit engine underneath, so WebKit is the engine that matters.
- **Play:** a full game of 300+ turns stays fast and fair.
- **Speed targets** (from the spec, iPhone / computer):

  | Target | iPhone | Computer |
  |---|---|---|
  | 95th percentile turn time at turn 50 | 250 ms | 100 ms |
  | 95th percentile turn time at turn 300 | 500 ms | 200 ms |

  Turn 300 must also take at most 2× turn 50. Other targets: 60 fps map panning, a compressed save at most 1 MB at turn 300, and memory growth from turn 100 to 500 at most 5%.
- **Saves** survive Safari's storage rules, and a save moves between devices with identical results.

## Stack

Versions were checked on npm on 2026-12-28. Pin them exactly, and update them only on purpose.

| Package | Version | License | Use |
|---|---|---|---|
| typescript | 7.1.2 | Apache-2.0 | strict type checks |
| vite | 8.4.6 | MIT | dev server and build |
| @vitejs/plugin-react | 6.4.0 | MIT | React in Vite |
| react, react-dom | 19.3.1 | MIT | panels, sheets, dialogs |
| pixi.js | 8.24.0 | MIT | galaxy map (WebGL) |
| three | 0.188.0 | MIT | 3D battle view (approved for Phase 4; no `@types/three`, so its types are declared by hand) |
| vitest | 5.1.2 | MIT | unit and balance tests |
| @playwright/test | 1.66.1 | Apache-2.0 | browser tests: WebKit plus phone and tablet emulation |
| idb | 8.0.4 | ISC | small IndexedDB wrapper |
| vite-plugin-pwa | 2.0.0 | MIT | offline install and service worker |

- **No library for compression:** saves use the browser's built-in CompressionStream (gzip), which works on iOS 16.4 and later. Node tools use `node:zlib`.
- **No library for messages to the worker:** a small typed `postMessage` protocol is enough.

## Folders

```
packages/data     BotF2 JSON (converted), rules.json (tunable values), build.ts -> game.json
packages/sim      rules, AI, combat. Pure TypeScript: no DOM, clock, network or Math.random
packages/worker   runs sim in a Web Worker; orders in, changes out
apps/web          Vite + React + PixiJS client, PWA
tools/botf2       converters from BotF2 (data and art)
tools/soak        AI-only games, speed gate, soak and balance runs
assets/botf2      cleared BotF2 art and music (CC BY-SA 2.0)
docs              spec, rules, design, plan, reports
```

## Simulation (packages/sim)

- **One entry point:** `resolveTurn(state, orders) -> { state, events }`. There is no other way to change state. Player and AI orders go through the same `legal()` check.
- **State** is plain, JSON-serializable data indexed by integer ids: systems, planets, empires, minor races, fleets and ships. Hot data uses typed arrays: per-empire distance and supply maps, sector owner and visibility. The state carries its own seeds.
- **Randomness:** separate seeded generators for the map, combat, AI and events. A battle's generator is derived from (game seed, turn, sector), so replaying a battle, or forecasting it, never disturbs the main streams.
- **Integer math**, rounding down. Percentages are stored as whole numbers.
- **Turn order** follows `docs/rules.md` section 11. Each phase is its own module with its own tests.
- **Events:** the last 30 turns keep full events; older turns keep summaries only. This bounds memory and save size.
- **Invariants:** `check(state)` runs after every turn in tests and soak runs (never in release play). It checks that population is within bounds, workers equal facilities staffed, no fleet stands outside supply range, ids are valid and totals add up.
- **Hash:** an FNV hash of the canonical state. Replay tests compare the final hash.

## Why it stays fast

The 1999 game slowed down from AI path searches per fleet across every sector (time grew with ships × sectors), task forces, and games that never converged. This design avoids all three:

- **Distance maps:** each empire has a precomputed distance map (breadth-first search on the sector grid within supply range). It is updated only when supply changes, so the AI never pathfinds inside loops.
- **Capped AI work:** at most 6 fronts per empire and 12 targets per fleet, and at most 2,000 evaluations per empire per turn. The AI is never capped by elapsed time, which would break determinism.
- **Slow decisions run rarely:** strategic posture every 10 turns, influence map every 5, settlement plans only on change or every 15 turns.
- **Fixed limits** on fleet size and event history, and a forced ending (`docs/rules.md` section 12), so work stops growing.
- **The speed gate** runs on every change after phase 3, in two parts. If either part fails, fix the cause; never raise the limit.
  - **Full caps:** a scenario that starts the Large map at full caps (every habitable system colonized near max population, every empire at its fleet limit, all at war). Turn-300 p95 must be at most 2× turn-50 p95. This measures slowdown from game history, which was the 1999 game's problem, separately from empire growth.
  - **Normal games:** AI-only Large games must meet the absolute targets at turns 50 and 300.

## Worker and messages

- The simulation runs in a Web Worker, so the map stays smooth while a turn resolves.
- **Messages from the screen:** `newGame(options)`, `load(bytes)`, `save`, `orders(list)`, `act(action)` (one choice on a screen), `query` (what one screen shows) `endTurn()`, `battle(act)` (hail, fight, auto, one turn, or end) and `forecast(orders)`.
- **Messages from the worker:** `changes` (diffs per system, fleet and empire since the last turn), `events`, `decisionsNeeded`, `acted`, `reply`, `loaded`, `turnDone`, `battle` (the battle waiting, one picture per turn) and `attacks` (what the Attack System orders did). A battle picture is built field by field: it never carries the battle's dice state or fortune, and enemy statistics and orders only with a scout.
- **Orders given during a turn:** the worker keeps the state at the start of the turn and the player's orders. Screens show a copy with the orders applied; the turn resolves from the start state. Human orders are applied before the computer's, so a task force formed on a screen keeps the same id when the turn resolves.
- **Diffs:** the worker keeps the previous view and sends only what changed, filtered by the player's visibility. The client never sees hidden state.

## Client (apps/web)

- **Map:** a PixiJS galaxy map with the sector grid, stars (BotF2 star sprites), ownership shading plus a border line and an insignia, so ownership never relies on color alone. Fleet markers show the owner's insignia and a count. It supports pinch, pan and zoom, and uses tile culling.
- **Screens, with the manual's names** (`docs/rules.md` section 16):
  - Main Menu
  - Main Galactic (the map, five map modes and overlay layers, Empire Info)
  - Solar System (planets, Production, Energy, Build List, Shipbuilding, Structures)
  - Technology (six sliders with locks, Field Database, Object Database)
  - Task forces (orders and Redeploy)
  - Diplomacy (Active, Propose, Event, Race Info)
  - Intelligence (sliders, Report, Empire Status)
  - Summary (Events, Relationships, Systems)
  - Tactical Combat
- **iPhone:** a full-screen map, a bottom sheet for the selected system or fleet, a large End Turn button, and screens as full-height sheets.
- **iPad:** the map plus a side panel. Battles use a side panel for the full ship list.
- **Computer:** the map, side panel and turn report, with keyboard shortcuts.
### Battle

- **Initiate Combat** comes first, with Hail, Fight and Auto. The Tactical Combat setting (Manual or Automatic) can skip it.
- **View:** 3D (three.js), lazy-loaded so the map stays light. The range bands are drawn faintly. Without WebGL, a 2D top view shows the same battle.
- **Camera:** drag to rotate and pinch to zoom, plus Top View, Chasing View (behind the selected group), Reverse Angle (from its front), From Target, Towards Target and Reset. Keys: arrows rotate, I and O zoom, Tab cycles all ships, `<` `>` own ships, `[` `]` enemy ships.
- **Radar:** a small mini map with the current field of view. The left side (yours) is green circles, the other red squares, so shape carries the meaning too. A battle has two sides, so there is no separate mark for allies.
- **Controls:** Turn (becomes End), Auto, Playback, the Tactical Events log, group cards and only the allowed orders. All at least 44 points.
- **Reduced motion:** ships and shots jump to their places, and the camera cuts instead of flying.
- The rules are in `docs/rules.md` section 7, and the mock is in `docs/mocks/battle3d`.

- **End Turn** lists only items needing a decision: idle fleets, empty build queues, proposals and battles.
- **Orders:** a tapped sector orders only a task force that has none. One with orders changes them through New destination, so a stray tap cannot replace them. The panel then offers the next idle task force, and shows the turns to arrive.
- **Told, not found out:** the turn report lists finished ships and buildings, and once per system that it has nothing left to build. A change by hand that switches a governor off says so and offers to turn it back on. A refused map order says why.
- **Task force numbers** are given once and never reused. They, the last turn's completions and the systems already reported are kept in the save beside the game state, which is unchanged.
- **Phones:** New Game folds the rarer choices under More options, research shows one short row per field, your own system shows its figures and build queue before its planets, the map view is a bottom sheet, and pinch replaces the zoom buttons.
- **Screens on a phone held upright:** a bottom bar with Map, Empire, Research, Diplomacy and More. On a tablet, Task forces sits beside the map and Diplomacy shows two columns where there is width.
- **Back** closes what is open before it leaves the game.
- **Advice** (`packages/worker/src/advice.ts`): it only reads the state and tells only what the player's empire knows. The one exception is the player's own share of all people and inhabited systems, which is the victory measure itself.
  - **Briefing:** the turn report ranks what is urgent (hunger, unrest, an empty treasury, war), then news with what it means and a button to act, then what waits for a decision. Routine news is folded away.
  - **Standing:** a line on the map shows progress to victory and opens how to win, known rivals and the trend.
  - **Choices:** a colony ship lists and numbers the best worlds it knows of. The Treasury (tap Credits) lists the best uses of credits. Buying leaves a governor on. Research can be chosen as a goal, and the sliders follow it until it is reached or moved by hand.
  - **First steps:** a new game opens on who you are, how to win and five goals, which can be put away for good.
- **Cheats (testing):** in the menu. Up to 100,000 credits a use; finish all construction (the head of each build queue); finish all research (one level in each field with a share); add 1 to 99 ships of any class of one's own at one of one's systems, at once, in task forces of at most 12 within the usual limit. Each takes effect like any order, at the end of the turn. It is a `cheat` order that only a human player can give. Task forces' outposts and terraforming are not hurried.
- **Orders that cannot be given** are folded under More orders.
- **Diplomacy:** powers you have met, and on the canon map the well-known races still to find. A power's window has Active, Propose, Event and Race Info, with every logged cause. Declare war is a button of its own that asks first, and can be taken back until the turn ends. The messages and leader aims are words only (`packages/data/ui.json`); they decide nothing.
- **First Contact:** each newly met power gets a window of its own. The list of those not yet seen is kept in the save.
- **Intelligence and Summary:** as in the manual. Rivals' figures show only what your spies have learned.
- **End of a game:** the result, score and Power Graph, then Keep playing, Retire or a new game. Ending a turn after a win also means playing on. Rivals' score history reaches the screen only once the game is over or you have retired.
- **Hall of Fame:** the ten best scores, one per game, on this device only. Cheated and practice games are not entered *(to be confirmed by the owner)*.
- **Diplomacy log:** what was offered, answered and remembered between you and others is kept in the state (`dlog`), outside the replay hash, so it changes no result.
- **Strategy practice:** under Practice, ready-made Diplomacy, Intelligence and ending games. They are never saved.
- **Range:** an open task force's own supply range is filled and drawn thick, and marked in the key; the other two fade.
- **Accessibility:**
  - Touch targets are at least 44 points, with no hover dependence.
  - The layout respects safe areas.
  - Text scales with the system text size.
  - Reduced motion turns off animations.
  - Never use color alone.
- **Look:** a dark starfield and rounded console panels inspired by the setting, with one accent theme per empire as in the 1999 game. Everything is drawn in CSS and SVG, with no art copied from the shows or the 1999 game.
- **Art:** ship, station, planet, star and insignia art comes from `assets/botf2`. Race portraits, building icons and sound effects need to be newly made; until then, show simple drawn icons.

### Look

- Planets are painted on the CPU from their flat pictures (`globe.ts`), a slice at a time, and cached.
- Map territory is traced from a blurred field of who holds each sector (`map/territory.ts`), only when holdings change. Each power keeps its own dash pattern, so ownership never depends on colour alone. The border glow and running light are left out while the map is dragged.
- A phone held upright floats the header and dock over a full-screen map; wider screens keep the side panel beside it, so nothing is drawn unseen.
- Rules that only change the look live in `look.css`, after `styles.css`.

## Saves

- **Format:** `{ format, version, rulesHash, state, player, pending, holds, locks, war, attacks, practice }` (and, when present, the screen's `numbers`, `notices`, `toldIdle`, `news`, `history`, `goal`, `steps`, `contacts`, `scores`, `cheated` and `retired`) as JSON, gzipped with CompressionStream: the start of the turn, the orders given in it, task forces told to hold, locked research sliders, and a battle under way. The exported file is JSON wrapping those bytes as base64.
- **Versions:** migrations run on load, one per version step, and are tested with stored old saves.
- **Autosave:** every turn, to 3 rotating IndexedDB slots. 12 named save slots are separate. When another game takes over those three, the newest autosave of the old one is kept in one of three "earlier game" slots.
- **A battle under way** (`war`, save version 3): once End Turn finds a battle, the turn's orders are fixed. The save holds the start of the turn, those orders, the computer's orders and the orders given in each battle turn. A battle's dice come from the game seed, turn, sector and powers, so replaying the logged orders gives the same battle. It is written before each result is shown, so closing the app loses nothing and reopening cannot reroll it. Loading an older save from before the turn ended does allow it to be fought again, with the same dice.
- **Practice games** (strategy) are not saved at all.
- **Practice battles** are saved only to their own slot, never to the game's autosaves.
- **Cloud copy (the artifact only):** every autosave and named save is also written to the artifact's database, under the viewer's own private path (`apps/web/src/cloud.ts`; capabilities `db` and `user`). Each device writes its own entries, one per game plus its named slots, so devices never overwrite each other. A save is split into parts under the 256 KiB limit, in two sets used in turn. The device stays the first home of a save: the game never waits for claude.ai, and nothing local is replaced without Load. The web build has no cloud panel; a host of our own is a to-do.
- **Export and import:** a file the player can AirDrop or email to themselves. Loading the same save on another device must give the same next-turn hash; that is a test.
- **Storage:**
  - Prompt to Add to Home Screen, since a home screen app keeps its storage much better than a Safari tab.
  - Call `navigator.storage.persist()` and show the result.
  - Remind the player to export every 25 turns.
  - Chrome on iOS runs on WebKit, so the same limits apply. Sources are in `docs/research.md`.

## Testing

| Level | Tool | Checks |
|---|---|---|
| Rules | Vitest | each phase module, balance checks, battle forecasts, invariants |
| Replay | Vitest | same seed and orders give the same final hash |
| AI | Vitest | every AI order passes `legal()` |
| Soak | tools/soak (Node) | 500 turns at full caps, the speed gate, save size, memory growth |
| Browser | Playwright | WebKit desktop, plus iPhone and iPad emulation in Chromium and WebKit: tap through a turn, battle, save, reload |
| Real devices | the owner | Chrome on iPhone and iPad: 50 turns, close and resume |

Playwright's WebKit build downloads from `cdn.playwright.dev`. If the cloud environment blocks that host, allow it, or use the WebKitGTK MiniBrowser with WebDriver as the proof of concept did.
