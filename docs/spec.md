Your goal is to do an initial proof of concept and a test with the end goal of creating an implementation plan and design for Sonnet to execute.

You are building Tidelight, an original turn-based space strategy game that runs in the browser on iPhone, iPad and computer. This message is the full spec.

FIRST STEPS
1. Save this message as docs/spec.md. Create CLAUDE.md from "Working rules", docs/phase-0.md from "Phase 0", plus README.md, THIRD_PARTY.md and .gitignore. Show me the files before you push.
2. Give me a short plan for Phase 0 and wait for my OK.
3. Do Phase 0 only, then stop and report.

WORKING RULES
- Work one phase at a time. Stop when its check passes or fails.
- Reuse open source code where the license allows. Keep notices and log each component in THIRD_PARTY.md.
- Names, factions, art, text and sound are original. Do not import them from other games or franchises, including art bundled with reused code.
- Rules code has no UI, clock or network use. Randomness is seeded. Balance values live in data files.
- Run tests and the speed gate before calling work done. If the gate fails, fix the cause; never raise the limit.
- Ask before adding a dependency or changing a rule. Never commit secrets.
- Say plainly what you did not test, such as real iPhone behavior.

RESEARCH FINDINGS
Genre reference: Birth of the Federation (1999, Windows, closed source). Background only; do not copy its content.
- It had a sector-grid galaxy, five empires and up to 30 minor powers.
- Food, energy and industry stayed local. Only credits could be stockpiled.
- Every 10 population staffed one structure. Morale had eight levels.
- Research had six fields. Combat was simultaneous 3D turns, a draw after 50.
- Weak points: a player guide reports AI cheating at every difficulty, big fleets beat better ships, and chores grew with the empire.
- I found no source for its exact growth, combat or AI formulas.

Why it slowed down (community evidence, read as forum search excerpts):
- With 500+ ships, a turn took 25 s on 192 sectors, 60 s on 450 and 90 s on 2,028.
- A modder ties AI time to (AI ships x reachable sectors), raised to a power.
- Removing task forces sped turns up noticeably.
- Cutting memory from 60 MB to 20 MB made turns 4 s slower, so memory was not the main driver in that test.
- Patch 1.0.2 reportedly fixed the early leaks. Some players still blame a leak, so guard against both causes.
- Design cause: nothing made long games converge, so work kept growing.

Existing projects:
- Birth of the Empires, libGDX port: Windows, Linux, Android. Code reported as MPL 2.0, art terms unclear, downloads from 2018. Best reuse candidate. https://bitbucket.org/sarkanyi/bote-libgdx (I could not inspect it.)
- gdx-teavm: runs libGDX games in browsers. Limited reflection support. https://github.com/xpenatan/gdx-teavm
- Birth of the Empires, original: C++, Windows, MS-RL code, restrictive art terms. https://github.com/bote-team/bote
- BotF2: C#, .NET Framework 4.8, WPF and XNA, MS-RL. About 149,000 lines in its core; 40 of 418 core files touch Windows UI or XNA. Its AI finds routes per fleet inside loops. Too costly to port, and its franchise content is off limits. https://github.com/BotF2/BotF2

PHASE 0: REUSE TRIAL
Question: can the libGDX port supply the rules engine in a browser?
1. Get the source into /vendor-trial/, ignored by git. If Bitbucket is blocked, ask me to download it.
2. Confirm code, art and sound licenses. Stop if the code license is missing or different.
3. Build the unmodified desktop version.
4. Survey size, how far rules depend on screens, save format, and use of reflection, threads and files.
5. Try a gdx-teavm build. Fix small blockers and estimate large ones.
6. Time AI-only games on the largest map to turn 300 with 3 seeds. Profile the slowest turns.
7. Recommend reuse or the TypeScript build.
Reuse only if all four pass: license allows it; 50 turns complete in iPhone Safari (I will test); rules run without the old screens; any slowdown has a fixable cause.
Whichever engine wins, the game design, look, speed targets and closing act below apply.

GAME DESIGN (starting values for playtesting)
Setting: stars are joined by lanes of slow light called tides. The tides are failing, and five peoples must decide what comes next.

Factions:
- Orrery Compact: archivists in clockwork habitats. Every fourth project costs half. Resolve recovers at half speed.
- Vell Choir: a drifting reef organism. Wards grow 30% faster. Losing a system costs Resolve everywhere.
- Ashlar Freeholds: quarry families in hollowed asteroids. No penalty on barren worlds. Farms produce 25% less.
- Sable Wake: a nomad flotilla. Its capital can move. Limited to 10 systems.
- Iune Lattice: minds of patterned sunlight. Output rises near bright stars and falls near dim ones.

Map: 40, 70 or 110 systems, each with 1-4 worlds and 2-5 lanes. All reachable at the start. Regenerate if starting positions differ by over 10%. Visibility: unknown, charted, observed. Supply range runs from 3 to 8 lanes.

Settlements: population is counted in wards. Each ward staffs one district, up to 12 per system.
- Output: Farm 3 provisions, Foundry 3 industry, Reactor 4 power, Archive 2 insight, Exchange 2 credits, Relay 2 influence.
- Each ward eats 1 provision. Provisions are shared across friendly lanes. Foundries, archives and relays use 1 power each; power stays local.
- Growth per turn = 2 + surplus provisions (surplus capped at 6). Next ward costs 10 + 4 x current wards.
- A deficit stops growth and costs 3 Resolve a turn. After 5 turns, lose a ward.
- Governors run systems by default: grow, build, study, trade or defend.

Resolve: 0-100, moving 2 a turn toward 60. 0-19 no output, revolt after 3 turns; 20-39 output -25%; 40-69 normal; 70-89 +10%; 90-100 +20%. Show every cause.

Research: Cultivation, Works, Tides, Arms, Accord. Eight tiers each, pick one of two options per tier. Costs: 60, 93, 144, 223, 346, 537, 832, 1290 insight.

Fleets: limit = 6 + 1 per 3 systems + up to 6 from research, never above 24. Up to 12 ships per fleet.
Ships (industry / attack / hull / speed):
- Wayfinder 20/1/8/4, scouting
- Cutter 35/6/18/3, raiding and escort
- Lancer 60/14/30/2, main attack
- Bulwark 90/9/70/2, absorbs damage
- Hauler 45/0/24/2, landings and depots
- Seedship 80/0/20/2, new settlements
Missions: Explore, Guard, Strike, Settle, Escort. They continue until done, failed or needing a decision.
Upkeep per fleet in credits = ships + floor(ships squared / 24).

Combat: up to 6 simultaneous rounds.
- Stances (attack / damage taken): Press 125/115, Hold 100/80, Screen 90/90, Withdraw 40/100, all percent.
- Press beats Screen, Hold beats Press, Screen beats Hold.
- Damage = attack x stance attack x matchup (120% if favored, else 100%) x roll (85-115%) x target's damage taken.
- Bulwarks take damage first, then Lancers, Cutters, others.
- Withdrawing fleets leave after surviving 2 rounds.
- The first 8 ships attack in full, the rest at half.
- Before attacking, show win chance from 200 simulated battles and likely losses.

Diplomacy: Trust from -100 to 100, every change logged with its cause. Agreements: Truce, Open Lanes, Trade Pact, Shared Study, Alliance. A trade pact gives each side 1 credit per 4 wards of the smaller partner. AI leaders have visible aims and explain refusals.
Free Holds: 8-20 independent one-system powers, each with a unique project and two wishes. At 80 Trust a Hold can accept a Union.
Envoys: 1-4 per empire. They observe, copy research, disrupt, sow doubt or guard. Success = 40% + 8% x (skill - rival guard skill), kept within 10-85% and shown first.

Acts: First Light, turns 1-60, exploring. Crosscurrents, 61-140, rivalry. Ebb, 141-240, rim lanes fail with 10 turns' notice.
Victory:
- Dominion: 55% of all wards for 5 turns.
- Concord: backing of 60% of surviving Free Holds for 10 turns.
- Anchor: three Tide Anchors in different systems, progress visible to all.
- Legacy: highest score at turn 240.
An AI empire below 10% of the leader's strength for 15 turns asks to join its most trusted neighbor. Endless mode removes lane failure and Legacy.

ARCHITECTURE
If Phase 0 fails: strict TypeScript, Vite, PixiJS map, React panels, Vitest, Playwright with WebKit, static hosting. Check current stable versions and pin them.
Folders: packages/sim (rules, AI, combat), packages/data, packages/worker, apps/web, tools/soak.
- The simulation runs in a web worker. The screen sends orders and receives only changes.
- resolveTurn(state, orders) is the only way to advance.
- Integer math, rounding down. Separate seeded generators for map, combat, AI and events.
- Fixed-capacity typed arrays, referenced by index.
- Turn order: orders, movement, battles, landings, economy, growth, Resolve, research, envoys, diplomacy, victory, summary.
- Keep 30 turns of events, then store summaries.

AI: same rules and visibility as the player. Show any difficulty bonus at setup.
- Every 10 turns pick a posture: expand, build up, contest or close out.
- Every turn score at most 6 fronts and at most 12 targets per fleet, then assign greedily.
- Replan settlements only on change or every 15 turns.
- Cap at 2,000 evaluations per empire per turn. Never cap by elapsed time.
- Precompute lane distances (12,100 entries at 110 systems). Update only when lanes change.
- Maximum fleet scoring is 5 x 24 x 12 = 1,440 pairs, versus 225,000 for 500 ships x 450 sectors.

Speed targets (goals, not measurements), iPhone / computer:
- 95th percentile turn time at turn 50: 250 / 100 ms
- 95th percentile turn time at turn 300: 500 / 200 ms
- Turn 300 time at most 2x turn 50
- 60 fps map panning; compressed save at most 1 MB at turn 300
- Memory growth from turn 100 to 500 at most 5%
- Median player decisions per turn under 12

Saves: Safari storage can be deleted by default. Make the game installable, prompt for Add to Home Screen, call navigator.storage.persist() and show the result. Autosave every turn to 3 rotating IndexedDB slots. Offer export and import, with a backup reminder every 25 turns. Version saves and write migrations.

Screens: iPhone gets a full-screen map, bottom sheet and large End Turn button. iPad adds a side panel. Computer adds a turn report and shortcuts. Touch targets at least 44 points, no hover dependence. Support safe areas, larger text and reduced motion. Never show ownership by color alone. End Turn lists only items needing a decision.

Look: a modern paper chart. Deep ink blue, warm lantern stars, hand-inked lanes, woodcut-like faction marks. All original vector art. Avoid familiar science fiction ship outlines, insignia and interface styling.

LATER PHASES (adapt to the engine chosen)
1. Skeleton: same seed gives the same map in Chrome and Safari.
2. Headless game: 100 AI-only games reach turn 300 with no crash or invalid state.
3. Speed gate: at full caps, turn 300 is at most 2x turn 50. Runs on every later change.
4. First playable: 50 turns by touch on iPhone, resumed after closing.
5. Combat: forecasts within 5 points of real win rates over 10,000 battles.
6. Factions and diplomacy: each faction wins 12-28% of 500 AI-only games.
7. Endgame: 90% of AI-only games end before turn 240; no victory path above 45% of wins.
8. Finish: tutorial, accessibility, sound, offline install. A save moves from iPhone to computer with identical results.
9. Later: cloud sync and turn-by-turn multiplayer.
Always keep: replay tests with a final state hash, invariant checks, a 500-turn soak test at full caps, and a test that every AI order is legal for a player.

OPEN QUESTIONS FOR ME (ask when they matter)
Game length, how hands-on battles should be, automatic sync versus file transfer, oldest supported iPhone and iPad, and whether to include multiplayer.

Start now with First Steps
