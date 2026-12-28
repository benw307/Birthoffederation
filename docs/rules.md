# Birth of the Federation: game rules

Status: design for the proof of concept and for the implementation build. It follows the 1999 game's play, and it takes its numbers from BotF2's 2018 data (`packages/data/botf2/`, CC BY-SA 2.0) wherever BotF2 has them. Values marked *(tune)* are starting points that the balance tests may change. All values live in data files, never in rules code.

Where this file and `docs/spec.md` disagree, this file wins, because the owner moved from the original "Tidelight" spec to the Star Trek setting (`docs/spec-changes.md`). The engineering rules from the spec still apply: integer math, seeded randomness, `resolveTurn(state, orders)` as the only way to advance, and the speed targets.

## 1. Empires and minor races

| Empire | Race | Home | Trait (data-driven) |
|---|---|---|---|
| United Federation of Planets | Humans | Sol | Research +15%, morale bonus from peace treaties, intel −15% |
| Klingon Empire | Klingons | Qo'noS | Ship attack +15%, morale up on battle wins and down on long peace |
| Romulan Star Empire | Romulans | Romulus | Cloaking from the start, intel +25% |
| Cardassian Union | Cardassians | Cardassia | Industry +15%, subjugation costs no morale |
| Ferengi Alliance | Ferengi | Ferenginar | Credits +25%, trade routes +1 per system, bribery cheaper |

- The 1999 game had the Ferengi as an empire, so they replace BotF2's Dominion. BotF2 lists the Ferengi as a minor power with four buildings and three ships. The Ferengi empire tree reuses the Cardassian facility line, the Ferengi buildings and the "Marauder" line, plus generic scouts, colony ships, transports and outposts. The Dominion stays out of the default game (an option for a later phase).
- **Minor races:** up to 30, picked from BotF2's 147 non-empire civilizations (21 "ExpandingPower", 21 "DevelopingPower", 106 "MinorPower"), weighted toward the empires' home quadrants (Alpha and Beta). Each keeps its BotF2 home system, race description and unique buildings. Minor races never leave their home system. They build defenses and a few ships of their own from their BotF2 tech tree.
- **Race to planet fit:** a race's home planet type sets how it rates every other planet type, using BotF2's wheel: same type Ideal, one step Comfortable, two Marginal, three Hostile, further Uninhabitable. Gas giants, asteroids, crystalline and demon worlds are always uninhabitable. Rogue worlds are Hostile unless home.

## 2. Galaxy

- **Shape:** a square sector grid, as in 1999. Sizes in sectors: Small 16×12 (192), Medium 25×18 (450), Large 52×39 (2,028). These match the three sizes in the community timings of the 1999 game, so the speed gate measures the same scale. About one sector in four holds a star system *(tune)*.
- **Stars and planets:** star types, planet types, planet sizes and moons come from BotF2's `UniverseTables` (StarTypeDist, StarTypeModToPlanetTypeDist, SlotModToPlanetSizeDist, PlanetSizeModToMoonSizeDist and the rest). Black holes, wormholes, nebulae, pulsars and quasars are features without planets. Wormhole pairs link two far sectors.
- **Names:** star names from BotF2's `StarNames` list, nebula names from `NebulaNames`. Home systems and minor race homes use their BotF2 home system layouts.
- **Starts:** the five empires start in their own region, at least 30% of the map width apart *(tune)*. Regenerate if any two starts differ by more than 10% in "start worth": the summed max population and specials within 4 sectors.
- **Visibility:** unknown, charted (seen once, shown as last known) and observed (inside current scan range). Scan range comes from systems, outposts, stations and ships (`sensorRange`, `scanPower`). Cloaked ships are hidden unless the observer's scan power at that sector beats the cloak strength.
- **Supply range (1999 rule):** ships can only move within range of the owner's systems and outposts. Short range is 3 sectors, medium 4 and long 6 *(tune)*. Propulsion tech raises the range class (levels 0, 4, 8). Range is a precomputed per-empire distance map, updated only when a system or outpost changes hands.

## 3. Systems, population and facilities

This is the 1999 model with BotF2's numbers.

- **Population** is counted in millions. A system's max population is the sum of its inhabitable planets' max population, from BotF2's PlanetMaxPop table by size and environment, plus moon bonuses from buildings.
- **Growth:** each turn, if food is enough, pop grows by `ceil(pop × growthRate%)`, where growthRate comes from the best planet environment (BotF2 PlanetGrowthRate: Hostile 1% up to Ideal 5%), plus building bonuses, never past max. Starvation (food short) loses `floor(0.1 × sqrt(pop × deficit))`. A system at 0 pop is lost.
- **Workers:** every 10 pop is one worker, and each worker staffs one facility. Facility types are Food, Industry, Energy, Research and Intelligence. A system owns a number of facilities of each type, built over time, and the player (or governor) moves workers between types, as in 1999.
- **Facility output** per worker is BotF2's `UnitOutput` for that empire's current facility tier: for example, a primitive farm makes 10 food and a Type 1 Automated Farm 25. Tiers rise through research and are built as upgrades (`upgradeOptions`). Upgrading replaces every facility of that type in the system and costs BotF2's `buildCost` per facility.
- **Food:** each system feeds itself. Every 10 pop eat 10 food *(tune)*. Food does not move between systems, as in 1999. A surplus is stored in the system up to a cap of 10 turns' worth *(tune)*.
- **Industry** goes into the system's build queue each turn. It is local, and unused points are lost.
- **Energy** is local. Buildings with an `energyCost` (shields, batteries, many specials) are switched on only while the system's energy covers them, in queue order. The player can switch them off.
- **Research** and **intelligence** points are pooled empire-wide.
- **Credits** are the only stockpile. Each turn a system pays `pop × moraleFactor` in tax *(tune)*, plus trade income. Credits pay for maintenance, buying builds outright (1999 "buy": cost × 2 if the queue item has no progress, scaled down as it progresses *(tune)*), gifts, bribes and minor race membership.
- **Dilithium:** ships with a BotF2 `dilithium` cost can only be built in a system that has a Dilithium bonus or a trade route to one *(tune)*. Raw materials and deuterium from BotF2 are folded into build cost for now.
- **Colony ships** cost 60% of their BotF2 build cost *(tune)*, so expansion keeps pace.
- **Buildings:** BotF2's 308 buildings, with their `bonuses`, `restrictions` (OnePerSystem, OnePerEmpire, HomeSystem, NativeSystem, planet-type needs) and `energyCost`. Only bonus types the engine supports are active. The first set is Food, Industry, Energy, Research and Intelligence, plus their Percent forms, Morale, MoraleEmpireWide, Credits, PercentCredits, TradeRoutes, ScanRange, PercentGroundDefense, PlanetaryShielding, GrowthRate and MaxPopulationPerMoonSize. Unsupported bonus types are listed in the data report so nothing silently does nothing.
- **Build queue:** one item builds at a time per system, with a queue behind it. Items are facilities, facility upgrades, buildings, ships (needs a shipyard), orbital batteries, shields and outposts or stations (built by a construction ship on site).
- **Governor:** a system can be left to a governor that keeps food fed, then follows one focus: industry, research, credits, intel, or defense. Governors make the same orders a player could. This addresses the 1999 complaint that chores grow with the empire.

## 4. Morale

- Each system has morale from 0 to about 220 on BotF2's scale, with BotF2's `MoraleLabels`: Rebellious, Defiant, Disgruntled, Apathetic, Content, Pleased, Devoted, Loyal and Fanatic. That's nine bands to the 1999 game's eight, so the UI shows the BotF2 labels.
- Morale starts at the BotF2 base (110) and drifts 1 point a turn toward the empire's base (BotF2 `MoraleDriftRate`). Drift applies only in turns where nothing else changed it.
- Events shift morale by the per-empire `MoraleEventResults` table: battle won or lost, system colonized, conquered, lost, treaty signed, war declared and so on. Buildings add their Morale bonuses.
- **Effect on output:** Rebellious −50% and revolt after 3 turns (the system becomes independent), Defiant −30%, Disgruntled −15%, Apathetic −5%, Content 0, Pleased +5%, Devoted +10%, Loyal +15%, Fanatic +20% *(tune)*.
- **Cascade damping:** losing the capital applies its empire-wide morale hit once, not every turn. A revolt lowers morale only in systems within 4 sectors, by the ConquerSystem loss. Without this, one lost capital could make an 18-system empire collapse in 20 turns.
- Every change is logged with its cause, and the system panel shows the causes.

## 5. Research

- **Six fields**, as in 1999 and BotF2: BioTech, Energy, Computers, Propulsion, Construction and Weapons. Each has levels 0–12 with BotF2's names, descriptions and costs (`research.json`).
- Each empire's research points are split across fields by player sliders, evenly by default. Points carry over within a field. Empire traits and buildings add percent bonuses per field.
- **Unlocks:** a design becomes buildable when the empire meets every field level in its BotF2 `tech` requirement, meets one of its `prerequisites` groups, and has it in its own tech tree (`techTrees.json`). Upgrades obsolete older items (`obsoletedItems`).
- **Starting levels** by game option: Early 1, Developed 2, Sophisticated 4, Advanced 7, Supreme 10 (BotF2). The default is Early.
- **Science ships** parked at a star add research: `scanPower × scienceAbility% × 10`, doubled at a black hole and tripled at a wormhole (BotF2).

## 6. Ships and fleets

- **Designs** come from BotF2's 182 ships, filtered to each empire's tech tree. Stats used: buildCost, maintenanceCost, crew, hullStrength, shieldStrength, shieldRecharge, beamType (count, damage, refire%), torpedoType (count, damage), speed, range, maneuverability, scanPower, sensorRange, scienceAbility, cloakStrength where present, interceptAbility, evacuationLimit and workCapacity.
- **Roles** use BotF2's `shipType`: Scout, Colony, Construction, Transport, Science, Medical, FastAttack, Cruiser, StrikeCruiser, HeavyCruiser and Command.
- **Fleets:** ships in the same sector can join a fleet. A fleet moves at its slowest ship's speed, in sectors per turn, 8-way on the grid, and only inside supply range. Up to 12 ships per fleet and 24 fleets per power *(tune)*. At the cap, a new ship joins a fleet in its system or waits at the yard.
- **Orders**, which persist until done, failed or needing a decision: Move, Patrol (Guard), Explore, Colonize, Build Station, Raid (blockade trade), Escort, Invade/Bombard, Survey (science ship), Cloak and Decloak.
- **Maintenance:** each ship and building costs its BotF2 `maintenanceCost` in credits each turn. If credits run out, nothing new can be bought and morale falls by 1 a turn empire-wide *(tune)*.
- **Experience:** ships gain experience in battle. The ranks (Green, Regular, Veteran, Elite, Legendary), accuracy (0.5 to 1.0) and damage control (1.0 to 0.25) come from BotF2's `ShipTables`.

## 7. Battles

Each battle has its own generator from the game seed, turn, sector and the two powers. A battle starts when hostile fleets (at war, or one side raiding) are in the same sector at the end of movement. Systems with orbital batteries or stations join their owner's side. The rules are the same on every device; only the layout changes.

### Structure

- Battles are fought in simultaneous rounds, with a draw after 50 rounds, as in 1999.
- Each side's ships are split into **groups** by role: Command and HeavyCruiser, Cruiser and StrikeCruiser, FastAttack, Support (all non-combat roles), and Stations and batteries. Up to 5 groups per side.
- There are three distance bands, **Long, Medium and Close**, which stand in for 1999's free 3D movement. Every group pair starts at Long.

### Orders

Each round, each group gets one order. Orders persist until changed, so a player can set orders once and press **Resolve** to play the battle out.

| Order (1999 name) | Distance effect | Fire | Evasion | Notes |
|---|---|---|---|---|
| Engage (Charge) | moves one band closer to its target | full | normal | the default |
| Strafe (Flyby) | dashes to Close this round, back to Medium next | full at Close, then none | +30% | hit and run |
| Harry (Circle) | holds Medium | 86% | +35% | rewards maneuverability |
| Assault | moves one band closer to stations or batteries | full, at stations and batteries only | normal | breaks system defenses |
| Evade | holds or opens distance | none | +50% | shields recharge double |
| Retreat | opens distance | none | +40% | leaves after surviving 2 rounds; ships slower than the fastest pursuer need 3 |
| Ram | moves to Close; rams next round | special | none | one ship hits for its hull strength and is destroyed |
| Hail | none | none | normal | if both sides hail in the same round, the battle ends. A minor race always accepts unless at war |

Support and Stations groups can only Evade, Retreat (support only) or Hail. Stations never move.

### Firing, each round, everything simultaneous

1. **Targets:** each firing group picks a target group: the player's choice, otherwise the enemy group nearest in band, and on ties the one with the most attack.
2. **Band modifiers:**
   - Beams: Long 50%, Medium 100%, Close 125%.
   - Torpedoes: Long 100%, Medium 100%, Close 75%. Torpedoes fire every other round.
3. **Hit chance:** `accuracy(rank) × (1 − evasion)`, clamped to 10–95%. Evasion is the target's maneuverability × 5% plus its order bonus, and it is halved at Close *(tune)*.
4. **Hits:**
   - For each ship's beam bank, `hits = floor(count × refire% × hitChance + roll)`, where roll is 0–0.99 from the combat generator.
   - For torpedoes, `hits = floor(count × hitChance + roll)`.
   - Damage per hit is BotF2 damage × band modifier × empire attack trait.
5. **Damage:**
   - Damage goes to one ship of the target group at a time, the largest hull first. It goes to shields first, then hull.
   - Damage control reduces hull damage taken by the ship's rank modifier.
   - A ship at 0 hull is destroyed. Shields recharge by `shieldRecharge%` of their maximum at the end of each round.
6. **Cloak:**
   - A cloaked group can't be targeted until it fires.
   - The first round it fires from cloak, its damage is ×1.5.
   - After that it is decloaked for the rest of the battle.
7. **End:** the battle ends when one side has no ships left in the sector, both sides hail, or 50 rounds pass (a draw: both stay). Ships that survive gain experience by damage dealt.

### Forecast and auto-resolve

- **Forecast:** before the player commits, the game simulates 1,000 battles with the current orders and shows the win chance and likely losses. Over 10,000 battles, a forecast must be within 5 points of the real win rate.
- **Auto-resolve:** AI battles always auto-resolve, and so do player battles when the player chooses it. Auto-resolve uses the AI's order policy and is the same code path.

### Balance checks (tests)

| Check | Target |
|---|---|
| Equal fleets, equal orders | 45–55% |
| 12 against 10 identical ships | 65–85% |
| Every fixed combat order (Engage, Strafe, Harry, Assault, Evade) has a fixed counter order | counter wins at least 55% |
| Order-reading policy beats a fixed order | at least 55% |

- **Fortune:** each side gets one per-battle damage swing of plus or minus 45%, from the combat generator (`battle.fortunePct`). Without it, 12 identical ships beat 10 in every battle. This is an addition to the 1999 rules, pending the owner's approval.

### Invasion and bombardment

- **Invade:** transports land troops. Troop strength is the BotF2 transport's `workCapacity` × race combat bonus. Defenders are pop / 10 × ground defense bonuses (`PercentGroundDefense`, and so on). Each side rolls 85–115%. If the attackers win, the system changes owner, loses 25% pop and its morale is set to Defiant *(tune)*.
- **Bombard:** each round, bombardment kills pop and facilities, and planetary shields absorb damage first.
- Orbital batteries and shields must be destroyed or out of energy before troops can land.

### Layout per device (rules identical)

- **iPhone:** the battle map is on top, with the three bands shown as rings and a 2D view by default. Below it are up to five group cards, each with an order button. Tap a card, then an order. A large Resolve button and a Step button sit below.
- **iPad:** the same, with the full ship list in a side panel.
- **Computer:** both fleets are listed in full, with keyboard shortcuts (1–5 for groups, letters for orders, Space to step, R to resolve).
- **3D:** an optional view mode for the same battle. It is not in the first build.

## 8. Trade

- Each system with enough population gets trade routes: one per `TradeRoutePopReq` pop (BotF2: Federation 150, Klingons 160, Romulans 185, Cardassians 160; the Ferengi use 120 *(tune)*), plus TradeRoutes bonuses.
- A route links to a system of another power you have a trade treaty with, inside both sides' supply range. Income per turn is `source pop × 0.015 + target pop × 0.03` credits (BotF2's multipliers), plus percent bonuses.
- An enemy Raid order in the sector blocks routes through it.

## 9. Diplomacy

- **Regard** runs from 0 to 1,000 with BotF2's `RegardLevels`: TotalWar 100, ColdWar 300, Neutral 500, Friend 700, Allied 900, Unified 1000. Trust is a separate 0–1000 scale that moves with kept and broken promises.
- **Memories:** events add memories with BotF2's `RelationshipMemoryWeights`, for example DeclaredWarOnUs −30, AttackedUs −10, InvadedUs −30, SpiedOnUs −10, SabotagedUs −20, GaveGift +20, AcceptedTreaty +30 and RejectedTreaty −15. Memories fade by BotF2's `LeaderTables` MemoryDecays. Each change is logged with its cause.
- **Statuses** with empires: No Contact, War, Neutral, Non-Aggression, Friendship (open borders), Defense Alliance and Full Alliance.
- **Statuses** with minor races: No Contact, War, Neutral, Friendship, Affiliation, Membership and Subjugated.
- **Proposals:** treaties from BotF2's clause list (Non-Aggression, Open Borders, Trade Pact, Research Pact, Defensive Alliance, Full Alliance, Affiliation, Membership, Cease Fire, War Pact), plus gifts of credits, demands and declarations of war. A treaty lasts a set number of turns or forever *(tune)*. Breaking one costs trust and morale.
- **AI acceptance:** the AI accepts when regard ≥ the treaty's threshold, adjusted by its leader attitude (BotF2 `LeaderTables` AttitudeModifiers and AttitudeThresholds) and its current aims. It always gives a reason for a refusal, and its aims are visible to the player.
- **Minor races:**
  - Raise regard with gifts and treaties. At Allied regard plus an Affiliation, they accept **Membership**: the system and its unique buildings join the empire, as in 1999.
  - They can also be conquered (Subjugated). That costs morale for most empires, but not the Cardassians.
  - Bribes from rivals lower regard toward you; the Ferengi pay less for bribes.

## 10. Intelligence

- Intelligence points are split each turn between **Security** (defense) and **Espionage** or **Sabotage** against each known rival, with sliders.
- Each turn, for each rival targeted, `attempts = min(4, floor(attack / defence))`, where attack is the points sent and defence is the rival's security points, both after bonuses (BotF2 IntelHelper).
- Each attempt picks a target type:
  - **Espionage** steals research points, credits or a map.
  - **Sabotage** destroys facilities, damages shields, lowers morale or stokes unrest.
- Each attempt rolls success against `40% + 8% × (attackLevel − defenceLevel)`, clamped to 10–85%. The player sees this chance before choosing.
- A failed attempt can be traced back (30%): the victim gets a SpiedOnUs or SabotagedUs memory.

## 11. Turn order

The sequence fits the 1999 game and BotF2, in spec form:

1. Orders
2. Movement
3. Battles
4. Invasions
5. Population and food
6. Production and maintenance
7. Trade
8. Morale
9. Research
10. Intelligence
11. Diplomacy
12. Events
13. Victory check
14. Summary

Events start at turn 20 and use the events generator. The event set is to be designed; BotF2's scripted event list is a source, but its pictures are not used.

## 12. Ending the game

The owner hasn't decided on the endgame yet ("I'll get back to you"). Until they do:

- **Conquest:** the empire that eliminates every rival, or holds 60% of all population for 10 turns *(tune)*.
- **Alliance:** every surviving empire is in a Full Alliance with the winner, and the winner has Membership with at least half of the surviving minor races.
- **Score:** with a turn limit set (default 400 *(tune)*), the highest score wins. The score is population, systems, research levels, credits and members.
- **Surrender:** an AI empire below 10% of the leader's strength (strength = population / 2 + fleet attack, *(tune)*) for 15 turns asks to join its most trusted neighbor (from the spec).

The spec's later Endgame check (90% of AI-only games end before turn 240, and no victory path above 45% of wins) is kept as a target. The values will be tuned once the owner sets the endgame.

## 13. AI

The AI follows the same rules and visibility as the player. Any difficulty bonus is shown at setup. The AI does not see hidden information. It uses a utility-scoring design with a slow strategic layer.

- **Strategy**, every 10 turns: pick a posture of expand, build up, contest or close out, from relative strength, free land and threats.
- **Fronts:** an influence map, refreshed every 5 turns, marks borders and threats. The AI scores at most 6 fronts and at most 12 targets per fleet each turn, then assigns fleets greedily.
- **Colonies:** governor rules (section 3), with the AI's focus set per system from its posture.
- **Research:** field sliders weighted by posture.
- **Diplomacy:** proposals scored by regard, threat and aims, at most 2 proposals a turn.
- **Budget:** a cap of 2,000 evaluations per empire per turn, never capped by elapsed time.
- **Paths:** a precomputed per-empire distance map. The AI never pathfinds per fleet inside loops; that was the 1999 and BotF2 cost driver.
- **Legality:** every AI order must pass the same `legal()` check as a player order. This is a test.

## 14. Saves

- A save is the full state, versioned, compressed (gzip via CompressionStream), at most 1 MB at turn 300.
- Autosave every turn to 3 rotating IndexedDB slots. Export and import as a file, with a backup reminder every 25 turns.
- Make the game installable, prompt to Add to Home Screen, call `navigator.storage.persist()` and show the result.
- Migrations run on load.
