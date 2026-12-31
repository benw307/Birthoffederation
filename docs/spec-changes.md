# Changes to the spec

`docs/spec.md` is the original message, saved word for word. Later instructions go here, and win where the two disagree.

## Owner's decisions (2026-12-28)

> Note this game will be called Birth of the Federation, and should follow that as much as possible.

Asked whether that covers only the rules and feel, or the Star Trek factions too:

> yes, everything as much as possible.

So:

- The title is Birth of the Federation. "Tidelight", its setting and its five factions are retired.
- The five empires are the Federation, Klingons, Romulans, Cardassians and Ferengi. Minor powers come from the same setting.
- Rules, screens and mood start from the 1999 game. This replaces "do not copy its content", "Names, factions ... are original" and the paper chart look.

## How this is being read

- **Names and setting:** used. They live only in data files, so they can be replaced.
- **Art, text and sound:** no files, art, sound, logos or text are copied from the 1999 game or the shows. Cleared BotF2 content may be reused (see "BotF2 content"). The rest is made new in the same spirit.
- **Numbers:** start from BotF2's data and are tuned by testing. The 1999 game's exact formulas are not known.

## Rules

| Area | Direction |
|---|---|
| Map | Square sector grid instead of lanes. Size cap set from proof of concept timings |
| Powers | Five empires, up to 30 minor powers |
| Economy | Food, energy and industry stay local. Only credits are stored |
| Staffing | 10 population runs one structure |
| Morale | Eight levels, with every cause shown |
| Research | Six fields |
| Combat | Simultaneous turns with orders, draw after 50. Shown in 2D first; 3D is an open question. See `battles.md` |

## Kept from the spec, where the 1999 game had problems

These differ from the 1999 game on purpose. The owner can overrule any of them.

- AI follows the same rules as the player.
- Fleets are capped. The spec's limits are the starting point.
- Governors handle routine work by default.
- Something forces long games to end. Lane failure needs a replacement that suits a grid.

Speed targets, seeded rules, saves, touch screens, accessibility and testing are unchanged.
The spec's AI budget assumed 110 systems joined by lanes, so it must be reworked for a grid.

## BotF2 content (2026-12-28)

- BotF2's data, art and music may be reused under CC BY-SA 2.0, with credit.
- Code translated from BotF2 is under MS-RL. Each such file carries the notice and is listed in `THIRD_PARTY.md`.
- BotF2 files that are show screen captures, official logos or 1999 game assets are excluded. See `assets.md`.
- The repository is private. The game is personal and will not be published.
- The Ferengi replace BotF2's Dominion as the fifth empire, as in 1999.
- The engine is a new TypeScript build.
- `rules.md` is the rules document. It wins over `spec.md` on game rules.

## Phase 2 dependencies (2026-12-28)

Asked to approve `vite`, `@vitejs/plugin-react`, `react`, `react-dom`, `pixi.js`, `idb`, `vite-plugin-pwa` and `@playwright/test` at the versions pinned in `design.md`:

> I'm fine with all those dependencies as long as it feel as a browser and browser game.

Read as: approved, provided the result plays as a game in the browser. It must work from a plain link in a browser tab; installing it to the home screen stays optional. This approves the dependencies, not the start of Phase 2.

## Follow the 1999 manual (2026-12-28)

The owner attached the 1999 manual; notes are in `docs/manual-notes.md`.
- Where the manual speaks, its rules, names and screens win over `docs/rules.md` and the mocks. BotF2 values stay only where the manual is silent.
- Kept as modern extras: the win forecast before battle, reduced motion, and auto-resolve.
- Victory: the manual's Domination, Vendetta and Team Play, plus an optional turn limit with a score winner so games can end. The spec's endgame targets (90% of AI games end by turn 240, no path above 45% of wins) apply to games with the turn limit on.

## Phase 2 start (2026-12-28)

- The owner approved these exact dependencies, at the versions pinned in `design.md`: vite, @vitejs/plugin-react, react, react-dom, pixi.js, idb, vite-plugin-pwa, @playwright/test. No others. (`idb` is not installed yet: nothing is saved until Phase 3.)
- The oldest supported iPhone and iPad software is iOS 17.
- The screens follow the modern mocks in `docs/mocks/modern/`. The owner: "Make sure you're using the right mocks, the modernized mocks."

## Playtesting on an iPhone (2026-12-28)

- The owner asked to run the game as a Claude artifact, to test it on an iPhone without a terminal. `npm run build:page` makes the one-page build (`apps/web/dist-page/game.html`). The artifact stays private to the owner.
- That build has no offline service worker and no Home Screen install.


## Phase 4 (2026-12-28)

- The owner approved three.js 0.188.0 as the only new dependency.
- Ship lines: the owner approved a class name per model in place of the manual's one per type, a starting fleet of the era's newest ships with a warship at every level, and new and re-levelled models so that every era has its own.
- Canon map: the owner approved fixed places for the empires, their named neighbours and ten well-known minor races, as the default with Random as the other choice. Small maps stay random.

## Phase 5 (2026-12-30)

- Balance: the owner asked that empires rank Federation, Romulans, Klingons, Cardassians, Ferengi in computer-only games on the canon map. Federation minor-race head start 100 to 57; Klingons gain industry +55%; Romulans gain industry +36%; Cardassian industry 15% to 8%; Ferengi credits 25% to 10% and no extra trade route.
- The owner left two questions to Claude: a gift to an empire now counts in proportion to its size, and a demand left unanswered counts as refused.
- **The last farmer (owner's decision):** any system with people and a farm can put one worker on it, however few they are, and only on the farm.
- **Resettle (owner's decision):** a colony ship ordered to one of its owner's systems with room unloads its colonists there (as many as it founds a colony with) and is used up. Computer empires send a spare colony ship to a world under 60 million.
- **Conquered and liberated systems staff their farms at once** (a bug fix): food is eaten before a governor next gives orders, so a system left with 10 million and no one farming fell below one worker and could never recover.
- **No surrender (owner's decision):** empires no longer surrender to a stronger one. A minor race affiliated with a human player and sympathetic enough asks to join, which the player may accept or refuse.
- **Development periods (owner's decision):** later Civilization Levels start with more worlds, nearby minor races as members (Bajor conquered by the Cardassians), and at Advanced two outposts and more ships. Developed and later have a developed homeworld, so none starts behind Early.
- **A race's world changing hands:** taking it (from the race, from the empire it joined or from another conqueror) leaves the race conquered by the taker. A member or conquered race that revolts takes its world back and is independent.
- **Shipyards:** a retired yard can still be built where the one before it stands, so upgrading stays possible late in a game.
- **Refineries:** a power with no deposit and not its homeworld may build one anywhere.
- **Starving a capital** to nothing costs the same morale as losing it in battle.
- **Task force size (owner's decision):** 30 ships, was 12.
- **Balance by period (owner's ranking):** Klingon industry +68%, Ferengi credits +13%. Developed, Expanded and Advanced also change how warmly minor races regard each empire (`edge` in packages/data/rules.json), because membership decides those games.
- **Young colonies (owner's decision to fix):** a world's people never grow past what its farms can feed, and a farm completed while food is short is staffed at once.
- **A broken rival is finished off (computer behaviour):** after turn 100, an empire down to 2% or less and four times weaker is offered no peace, and may be declared on even with another war in hand. Without this it could be left alone for good.
- **Early level balance (owner's ranking):** after the changes above the default level needed its own adjustment (`edge` on Early in packages/data/rules.json): Federation minor-race head start a further -25, Klingon industry -11, Romulan -2, Cardassian -3, Ferengi credits +30.
- **New look (owner approved the mock-ups):** the system screen is built around the world (`Globe`), the map draws territory as smooth regions with empire names and floating controls, diplomacy takes on the other side's colours, and battle opens face to face.

## Governor spending (approved)

Each empire has an optional credit reserve, off by default, set on the Treasury screen. While it is set, after the turn's orders and the governors' own, governed systems have the first item of their queue bought with any credits above the reserve, cheapest first. An item that industry finishes that turn anyway is left alone, and the normal buying rules apply (price, refineries, shipyard power). The turn report lists what was spent. Computer empires are unchanged: they already buy.
