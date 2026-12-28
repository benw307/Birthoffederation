# Build plan

This plan takes the proof of concept to a finished game, one phase at a time. Each phase has a prompt you can paste into a new Claude Code session on the lower-cost model, with this repository attached. Run one phase per session. The session stops when the phase's checks pass or fail, and reports back. Start the next phase only after reading the report.

## Where things stand (2026-12-28)

| Area | State |
|---|---|
| Rules | `docs/rules.md` is complete for the proof of concept. The endgame is still open (section 12) |
| Data | BotF2 data converted to `packages/data/botf2`, with engine data in `packages/data/game.json` |
| Art | `assets/botf2`: ships, stations, planets, stars, insignias and 3 music tracks. Portraits, building icons and sound effects still need making |
| Engine | `packages/sim`: TypeScript run by Node, no dependencies, 16 of 16 tests pass |
| Speed | Normal Large games: turn 50 p95 about 1.5 ms, turn 300 p95 6–8 ms, against targets of 100 ms and 200 ms. Full-caps gate ratio 0.5–1.3, limit 2. Measured on the build computer only, not on an iPhone |
| Battles | Every order has a counter, equal fleets win 49–51%, 12 ships beat 10 at 79%, forecasts within 5 points |
| Saves | 33 KB gzip at turn 300, limit 1 MB |
| Screens | Only the older battle prototype (`prototype/battle`) |

### Known gaps, to be fixed in phase 1

- The rebellion cascade damping and 1,000-run forecasts are in the rules but not in the code yet.
- Intelligence and random events are stubs. Treaties never expire, and allies don't join wars.
- Shipyard build slots are ignored and facility prerequisites aren't enforced. 24 BotF2 building bonus types are inactive.
- Raiding without a declared war isn't possible.
- Large games still leave some empires at 0–1 systems by turn 300.
- There's no TypeScript type check yet.

## Decisions the owner still needs to make

| Decision | Needed before | Proposal |
|---|---|---|
| Endgame and victory conditions | Phase 5 | Section 12 of `docs/rules.md`: conquest, alliance, or score at a turn limit |
| Per-battle luck swing of ±45% | Phase 4 | Keep it. Without it, the bigger fleet always wins |
| Dependencies (listed in `docs/design.md`) | Phase 1 and Phase 2 | Approve the list as pinned there |
| New art for race portraits, building icons and sound | Phase 6 | Drawn icons for now; commission or make art later |
| Oldest iPhone and iPad to support | Phase 2 | iOS 17 or later |
| Hands-on or automatic battles by default | Phase 4 | Ask each time, with "auto from now on" |

## Rules for every phase

These are already in `CLAUDE.md`, and every prompt repeats them:

- Read `CLAUDE.md`, `docs/spec-changes.md`, `docs/rules.md` and `docs/design.md` first.
- Work on the current phase only. Stop when its checks pass or fail, and report.
- Run the tests and the speed gate before calling the work done. Never loosen a target; fix the cause.
- Ask before changing a rule. If a rule doesn't work, write it in the report rather than changing `docs/rules.md`.
- Say plainly what wasn't tested, including real iPhone and iPad behavior.
- Commit on the session's working branch and push. Don't open a pull request unless asked. Never commit `vendor-trial/`.

---

## Phase 1: harden the engine

**Goal:** the engine is complete for single-player play and type-checked.

```
You are continuing "Birth of the Federation", a private, non-commercial Star Trek fan remake of the 1999 strategy game, in this repository. Read CLAUDE.md, docs/spec-changes.md, docs/rules.md, docs/design.md and docs/plan.md (Phase 1) first. Do Phase 1 only.

The owner approves adding these exact dev dependencies: typescript 7.1.2 and vitest 5.1.2. Pin them exactly. Add no others.

Tasks:
1. Add a strict tsconfig and an `npm run typecheck` script. Fix every type error in packages/sim, packages/data and tools/soak. Keep the code runnable by Node directly (erasable syntax only).
2. Move the tests from node:test to Vitest. Keep every check and its numbers.
3. Implement the rules that are in docs/rules.md but not in code:
   - the morale cascade damping (section 4)
   - 1,000-run forecasts (section 7)
   - intelligence (section 10)
   - treaty durations and expiry, allies joining wars, raiding without declared war (sections 7 and 9)
   - shipyard build slots and facility prerequisites (section 3)
   - the inactive building bonus types (`npm run data` lists them): implement each one, or record in packages/data/rules.json why it stays off
4. Random events: add an event system (turn 20 onward, its own seeded generator), with 10 events of your own design in data files, using new text. BotF2's ScriptedEvents can inspire the kinds of events, but don't copy their text.
5. Fix the late Large-game AI: no empire should drop to 0-1 systems while still being at peace with everyone.

Checks (all must pass):
- `npm run typecheck` is clean and `npm test` passes, including all section 7 battle checks.
- 100 AI-only games (Small and Medium mixed, seeds 1-100) reach turn 300 with no crash and no invariant failure.
- Every AI and governor order passes legal().
- Speed gate, both parts (docs/design.md): the full-caps ratio is at most 2 on Large seeds 1-3, with and without --refill, and normal Large games meet the absolute targets. Run the seeds one at a time.
- Same seed and orders give the same final hash.

Report the numbers for each check, the files changed, and anything you couldn't make work. Commit on your working branch and push. Do not open a pull request.
```

## Phase 2: web skeleton and map

**Goal:** the game runs in the browser, in a worker, with the galaxy map.

```
You are continuing "Birth of the Federation", a private Star Trek fan remake of the 1999 strategy game. Read CLAUDE.md, docs/spec-changes.md, docs/rules.md, docs/design.md and docs/plan.md (Phase 2) first. Do Phase 2 only.

The owner approves these exact dependencies, as pinned in docs/design.md: vite, @vitejs/plugin-react, react, react-dom, pixi.js, idb, vite-plugin-pwa, @playwright/test. Add no others.

Tasks:
1. Create apps/web (Vite, React, PixiJS) and packages/worker. The simulation runs in a Web Worker. Use the message protocol in docs/design.md, sending only visible changes to the screen.
2. Galaxy map in PixiJS:
   - sector grid, stars from assets/botf2/stars, systems, fleets
   - ownership shown by shading plus a border line and the owner's insignia, never by color alone
   - charted versus observed visibility
   - pinch, pan and zoom, with culling
3. New-game screen: map size, starting tech, minor race count, and empire choice (five empires with their insignias). The difficulty bonus, if any, must be shown.
4. PWA: installable, works offline, an Add to Home Screen prompt on iOS, and navigator.storage.persist() with its result shown.
5. Follow the screen mocks in docs/mocks/ (start with docs/mocks/index.html) for layout and look.
6. Layout shells for iPhone (full-screen map, bottom sheet, large End Turn button), iPad (map plus side panel) and computer (side panel plus turn report). Follow safe areas, 44-point touch targets, text scaling and reduced motion. No hover dependence.

Checks:
- The same seed gives the same map hash in Chromium and WebKit (Playwright). If cdn.playwright.dev is blocked, say so in the report, and test WebKit with the WebKitGTK MiniBrowser and WebDriver instead.
- Map panning holds 60 fps in Chromium on emulated iPhone 13 and iPad Pro 11, with 2,028 sectors and 500 fleets on the map. Report the measured fps.
- End Turn runs 50 AI-only turns in the browser with no main-thread stall over 50 ms.
- All Phase 1 checks still pass.

Report the numbers, screenshots of the iPhone, iPad and computer layouts, and what wasn't tested on real devices. Tell the owner the URL or steps to open it on an iPhone. Commit and push. No pull request.
```

## Phase 3: first playable

**Goal:** the owner can play 50 turns by touch on an iPhone, close the app and resume.

```
You are continuing "Birth of the Federation". Read CLAUDE.md, docs/spec-changes.md, docs/rules.md, docs/design.md and docs/plan.md (Phase 3) first. Do Phase 3 only. No new dependencies.

Tasks:
1. System screen: planets (assets/botf2/planets), population and food, moving workers between facility types, buildings with energy on and off, the build queue (add, reorder, buy with credits), and the governor focus.
2. Empire overview: all systems with key numbers and governor focus, sortable.
3. Research screen: six fields with sliders, current levels, and what the next level unlocks.
4. Fleets: select, form and split fleets, give orders (Move, Patrol, Explore, Colonize, Build Station, Raid, Escort, Invade, Survey, Cloak), and show a supply-range overlay.
5. End Turn lists only items needing a decision: idle fleets, empty queues, proposals and battles. Add a turn report.
6. Saves (docs/design.md): autosave every turn to 3 rotating IndexedDB slots, a manual save, export and import as a file, a backup reminder every 25 turns, versioned saves with a migration test.

Checks:
- Playwright with iPhone 13 emulation plays 50 turns by touch only (colonize, build, research, move a fleet), reloads the page, and resumes from autosave with an identical state hash.
- A save exported in Chromium and imported in WebKit gives the same next-turn hash.
- Median player decisions per turn under 12 over those 50 turns. Report the number.
- All earlier checks still pass.

Then stop. Ask the owner to play 50 turns in Chrome on their iPhone and iPad, close the app, reopen it and resume. Report what you tested and what only the owner can test. Commit and push. No pull request.
```

## Phase 4: battle screen

**Goal:** battles can be played by hand on every device.

```
You are continuing "Birth of the Federation". Read CLAUDE.md, docs/rules.md (section 7), docs/design.md and docs/plan.md (Phase 4) first. Do Phase 4 only. No new dependencies. prototype/battle has an older battle screen with ideas you may reuse, but its rules and names are out of date.

Tasks:
1. Battle screen using the player battle API in packages/sim:
   - startBattle, stepBattle, autoOrders, forecast, battleResult, previewBattles, and passing results to resolveTurn
   - the worker never sends the battle's dice state or fortune to the screen
2. 2D view: the three distance bands as rings, ship art from assets/botf2/ships, and each group's hull and shield bars.
3. Controls:
   - iPhone: group cards with order buttons, target selection, a forecast (win chance and likely losses), and large Step and Resolve buttons.
   - iPad: adds the full ship list in a side panel.
   - Computer: both fleets listed in full, with shortcuts (1-5 groups, letters for orders, Space to step, R to resolve).
4. Before each battle, ask "fight or auto-resolve", with an "auto from now on" option in settings.
5. Invasion and bombardment screens (section 7).

Checks:
- Playwright plays a full battle by touch on iPhone 13 and iPad Pro 11 emulation, with no undersized or cut-off controls in either orientation.
- Forecast against real outcome within 5 points over 10,000 battles (section 7).
- A battle stepped by hand with the AI's orders gives the same result as auto-resolve.
- All earlier checks still pass.

Report and stop. Ask the owner to play a few battles on iPhone and iPad. Commit and push. No pull request.
```

## Phase 5: diplomacy, minor races and endgame

**Goal:** the full strategic game. **Blocked** until the owner decides the endgame (section 12).

```
You are continuing "Birth of the Federation". Read CLAUDE.md, docs/spec-changes.md, docs/rules.md (sections 9, 10 and 12), docs/design.md and docs/plan.md (Phase 5) first. Do Phase 5 only. No new dependencies.

Tasks:
1. Diplomacy screen: empires and minor races, regard and trust with every logged cause, current treaties, proposals (sections 9's list), gifts, demands and war. AI leaders show their aims and explain refusals.
2. Minor race screens: home system, description (from packages/data/botf2), unique buildings, and the path to Membership.
3. Intelligence screen: security and espionage/sabotage sliders per rival, and the success chance shown before choosing.
4. The endgame exactly as the owner decided it in docs/rules.md section 12.

Checks:
- Each empire wins 12-28% of 500 AI-only Medium games.
- 90% of AI-only games end before the turn limit set for the endgame. No victory path above 45% of wins.
- A 500-turn soak at full caps: memory growth from turn 100 to 500 at most 5%, save at most 1 MB.
- All earlier checks still pass.

Report and stop. Commit and push. No pull request.
```

## Phase 6: finish

**Goal:** ready to play every day.

```
You are continuing "Birth of the Federation". Read CLAUDE.md, docs/design.md, docs/assets.md and docs/plan.md (Phase 6) first. Do Phase 6 only. Ask the owner before adding any dependency.

Tasks:
1. Tutorial: a short first game that teaches colonizing, building, research, fleets and one battle.
2. Accessibility pass: VoiceOver labels, text scaling, reduced motion, contrast, and no color-only signals.
3. Sound: the three music tracks in assets/botf2/music (loaded lazily, with a mute and volume setting) and simple new sound effects that you make yourself. Don't copy any from the shows or the 1999 game.
4. Art gaps from docs/assets.md: new drawn icons for buildings and race emblems where portraits are missing. Use no images from the shows.
5. Offline install check: airplane mode after install, play 10 turns, then reconnect.

Checks:
- A save moves from iPhone to computer (export and import) with identical results: the same hash after 10 more turns.
- All earlier checks still pass.

Report and stop. Commit and push. No pull request.
```

## Later (not planned in detail)

- An optional 3D view for the battle screen (rules unchanged)
- Cloud sync of saves
- Turn-by-turn multiplayer
- The Dominion as an optional sixth empire
