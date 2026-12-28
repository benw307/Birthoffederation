# Build plan

This plan takes the proof of concept to a finished game, one phase at a time. Each phase has a prompt you can paste into a new Claude Code session on the lower-cost model, with this repository attached. Run one phase per session. The session stops when the phase's checks pass or fail, and reports back. Start the next phase only after reading the report.

## Where things stand (2026-12-28)

| Area | State |
|---|---|
| Phase 1 | Done and merged: type checking, Vitest, cascade damping, 1,000-run forecasts, intelligence, treaty expiry, allies joining wars, shipyard slots, prerequisites, more building bonuses, 10 random events and the late-game AI fix |
| Rules | `docs/rules.md` now follows the 1999 manual (`docs/manual-notes.md`), including the endgame (section 12) |
| Engine vs rules | The engine still has the pre-manual rules: eight combat orders, role groups and the old treaties, endgame and setup. Phase 1b closes the gap |
| Data | BotF2 data converted to `packages/data/botf2`, with engine data in `packages/data/game.json` |
| Art | `assets/botf2`: ships, stations, planets, stars, insignias and 3 music tracks. Portraits, building icons and sound effects still need making |
| Screens | The game in `apps/web`: setup, map, system, technology, task forces, saves (Phases 2 and 3), and Tactical Combat with the Attack System screens (Phase 4, waiting for the owner's test battles) |

## Decisions the owner still needs to make

| Decision | Needed before | Proposal |
|---|---|---|
| Per-battle luck swing of ±45% | Phase 1b | Keep it. Without it, the bigger fleet always wins |
| Dependencies for the web client (listed in `docs/design.md`) | Phase 2 | Approve the list as pinned there |
| New art for race portraits, building icons and sound | Phase 6 | Drawn icons for now; commission or make art later |
| Oldest iPhone and iPad to support | Phase 2 | iOS 17 or later |
| Turn limit on or off by default | Phase 5 | Off, as in the manual |

Decided: follow the manual, with Domination, Vendetta and Team Play plus an optional turn limit; battles are hands-on by default (Tactical Combat: Manual).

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

## Phase 1b: follow the manual

**Goal:** the engine matches `docs/rules.md` as updated from the 1999 manual. It is large; if it doesn't fit one session, finish tasks in order, leave the checks green and report what is left.

```
You are continuing "Birth of the Federation", a private, non-commercial Star Trek fan remake of the 1999 strategy game, in this repository. Read CLAUDE.md, docs/spec-changes.md, docs/manual-notes.md, docs/rules.md, docs/design.md and docs/plan.md (Phase 1b) first. Do Phase 1b only. No new dependencies. Phase 1 (commit "Phase 1: type checking, Vitest, missing rules, ...") is done; build on it.

docs/rules.md is the target. Where it marks a number *(tune)*, put it in packages/data/rules.json.

Tasks, in this order:
1. Battles (section 7): the ten orders with their ranges; groups by ship class (not five roles); targeting by class, and single ships for command groups; orders for one ship; unarmed and station limits; the new cloak rule; pre-battle Hail, Fight, Auto; enemy statistics and forecast hidden without a scout; update the player battle API, autoPolicy and legal checks.
2. Ships and task forces (sections 2 and 6): the seven ship types mapped from BotF2 roles, class names per empire in data, no Construction, Science or Medical designs, transports build outposts and starbases, range per ship class, the manual's orders (drop Patrol, Explore, Escort and Survey), terraforming, unstable wormholes, auto-upgrade, repair, Train Crew, raid theft.
3. Economy and morale (sections 3 and 4): eight morale levels, unrest and boom events with countermeasures, buy price, free ship support, Trade Goods, refineries, upgrade difference and scrap refund.
4. Trade, diplomacy and intelligence (sections 8 to 10): the treaty lists, terms, minor-race exclusivity, nine sympathy words in data, trade by Friendship (Ferengi need none), two intelligence sliders per rival, Agent Specialty, Frame, reports and empire status data.
5. Victory and setup (sections 12 and 15): Domination, Vendetta, optional turn limit; Civilization Levels, galaxy shapes, minor race amounts, five difficulties, Random Events on/off; empire advantages (section 1); event kinds.
6. Keep the AI playing by the new rules, and remove saved-state fields that no longer exist, with a migration note.

Checks (all must pass):
- `npm run typecheck` is clean and `npm test` passes.
- Battle checks: equal fleets with equal orders 45-55%; 12 against 10 identical ships 65-85%; each of Charge, Assault, Strafe, Flyby, Harry, Circle and Evade has a fixed order that beats it at least 55%; the order-reading policy beats a fixed order at least 55%; forecasts within 5 points over 10,000 battles; a battle stepped with the AI's orders equals auto-resolve.
- 100 AI-only games (Small and Medium mixed, seeds 1-100, all four galaxy shapes) reach turn 300 with no crash and no invariant failure.
- Every AI and governor order passes legal().
- Speed gate, both parts (docs/design.md): the full-caps ratio is at most 2 on Large seeds 1-3, with and without --refill, and normal Large games meet the absolute targets. Run the seeds one at a time.
- Same seed and orders give the same final hash.

If the ten orders can't pass the battle checks by tuning numbers, report the failing matchups and stop; don't change which order does what. Report the numbers for each check, the files changed, and anything you couldn't make work. Commit on your working branch and push. Do not open a pull request.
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
3. New-game screen with every option in docs/rules.md section 15: empire (five, with insignias), Civilization Level per empire, galaxy size and shape, minor races, difficulty (any AI bonus shown), Random Events, Tactical Combat, victory condition and turn limit. The map follows section 16: the five map modes, overlay layers, system name colors and the Empire Info panel.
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
3. Technology screen: six fields with sliders and locks, the Field Database and the Object Database.
4. Task forces: select, form and Redeploy, give the orders in docs/rules.md section 6 and Cloak, and show the range overlay.
5. End Turn lists only items needing a decision: idle fleets, empty queues, proposals and battles. Add a turn report.
6. Saves (docs/design.md): autosave every turn to 3 rotating IndexedDB slots, 12 named save slots, export and import as a file, a backup reminder every 25 turns, versioned saves with a migration test.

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
You are continuing "Birth of the Federation". Read CLAUDE.md, docs/spec-changes.md, docs/rules.md (section 7), docs/design.md and docs/plan.md (Phase 4) first. Do Phase 4 only. The only new dependency is three.js 0.188.0; if the owner hasn't approved it, stop and ask. prototype/battle has an older battle screen with ideas you may reuse, but its rules and names are out of date.

Tasks:
1. Battle screen using the player battle API in packages/sim:
   - startBattle, stepBattle, autoOrders, forecast, battleResult, previewBattles, and passing results to resolveTurn
   - the worker never sends the battle's dice state or fortune to the screen
2. Before each battle, the Initiate Combat window: Hail, Fight, Auto. Tactical Combat: Automatic in settings skips it.
3. 3D view with three.js, following docs/mocks/battle3d: ship art from assets/botf2/ships, faint range bands, radar, and the camera views Top View, Chasing View, Reverse Angle, From Target, Towards Target and Reset. Keep a 2D top view when WebGL is missing. Reduced motion turns off camera movement.
4. Controls:
   - Turn (becomes End), Auto (can be taken back before Turn), Playback and the Tactical Events log.
   - Group cards by ship class, only the allowed orders, targeting by class (single ships for command groups), Select Ship and Select Group, a small diagram of each order, a cloak note for cloaked groups.
   - Ship statistics and status; enemy detail only with a scout. A forecast that can be turned off.
   - iPad adds the full ship list in a side panel. Computer lists both fleets, with the keys in docs/rules.md section 7.
   - A watch-only view for battles between other powers in your system.
5. Attack System screens (section 7): batteries and shields, bombardment, troops, transport losses, liberate or subjugate.

Checks:
- Playwright plays a full battle by touch on iPhone 13 and iPad Pro 11 emulation, with no undersized or cut-off controls in either orientation.
- Forecast against real outcome within 5 points over 10,000 battles (section 7).
- A battle stepped by hand with the AI's orders gives the same result as auto-resolve.
- All earlier checks still pass.

Report and stop. Ask the owner to play a few battles on iPhone and iPad. Commit and push. No pull request.
```

## Proposed: player experience (not approved yet)

From a playthrough as a new player (to turn 59). In order: a briefing that ranks the turn's news and offers the fix for each; a goal strip and a Standing screen showing progress to victory; a ranked colonize picker and a treasury screen of the best uses of credits (buying would leave the governor on, which changes docs/design.md, not the rules); opening goals for the first turns, brought forward from the Phase 6 tutorial; research chosen as goals. Also to check: a governor only picks a new item when its queue is empty, so a long item can leave a colony short of food (rules section 3 says it keeps food fed); governors building Martial Law in Content colonies; the system attack's "bombard this turn" wording.

## Phase 5: diplomacy, minor races and endgame

**Goal:** the full strategic game.

```
You are continuing "Birth of the Federation". Read CLAUDE.md, docs/spec-changes.md, docs/rules.md (sections 9, 10 and 12), docs/design.md and docs/plan.md (Phase 5) first. Do Phase 5 only. No new dependencies.

Tasks:
1. Diplomacy screen: empires and minor races with the sympathy words and bar, trust and every logged cause; Active, Propose, Event and Race Info; the treaty buttons and terms in section 9; Send, Change Tone and Cancel. AI leaders show their aims and explain refusals.
2. First Contact window, and minor race screens: home system, description (from packages/data/botf2), special structure and the path to Membership.
3. Intelligence screen: Internal Security, two sliders with locks per rival, Agent Specialty, the success chance, Report and Empire Status.
4. Summary (Events, Relationships, Systems).
5. The endgame in docs/rules.md section 12: Domination, Vendetta, the optional turn limit and score, continue after winning, Hall of Fame and Retire with the Power Graph. Team Play waits for multiplayer.

Checks:
- Each empire wins 12-28% of 500 AI-only Medium games with the turn limit on.
- With the turn limit on, 90% of AI-only games end by turn 240. No victory path above 45% of wins.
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

- Multiplayer with Team Play and turn timers, if the owner wants it
- Cloud sync of saves
- The Dominion as an optional sixth empire
