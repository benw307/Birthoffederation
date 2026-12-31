# Birth of the Federation: game rules

Status: design for the proof of concept and for the implementation build. It follows the 1999 game's play, and it takes its numbers from BotF2's 2018 data (`packages/data/botf2/`, CC BY-SA 2.0) wherever BotF2 has them. Values marked *(tune)* are starting points that the balance tests may change. All values live in data files, never in rules code.

The owner decided to follow the 1999 manual wherever it speaks (`docs/spec-changes.md`, notes in `docs/manual-notes.md`). The manual gives names and behavior but almost no numbers, so the numbers here are ours or BotF2's. The win forecast, reduced motion and auto-resolve are kept as modern extras. The engine does not yet match all of this; `docs/plan.md` Phase 1b lists the work.

Where this file and `docs/spec.md` disagree, this file wins, because the owner moved from the original "Tidelight" spec to the Star Trek setting (`docs/spec-changes.md`). The engineering rules from the spec still apply: integer math, seeded randomness, `resolveTurn(state, orders)` as the only way to advance, and the speed targets.

## 1. Empires and minor races

| Empire | Race | Home | Advantages (manual) | Mortal enemies | Our numbers *(tune)* |
|---|---|---|---|---|---|
| United Federation of Planets | Humans | Sol | Diplomacy: credits go further in treaties, minor races like it more; strong shields and hulls; large bonus for liberating inhabited systems | Romulans, Cardassians | Research +15%, morale from peace treaties, intel −15% |
| Klingon Empire | Klingons | Qo'noS | Good ground combat; armed colony ships and troop transports; Birds of Prey cloak | Cardassians, Ferengi | Ship attack +15%, industry +55%, morale up on battle wins and down on long peace |
| Romulan Star Empire | Romulans | Romulus | Strong intelligence from special structures; all ships but colony ships and troop transports cloak; good targeting and powerful plasma torpedoes | Federation, Ferengi | Intel +25%, industry +36% |
| Cardassian Union | Cardassians | Cardassia | Special structures get much more from subjugated races; strong intelligence; powerful beams and strong hulls | Federation, Klingons | Industry +8%, subjugation costs no morale |
| Ferengi Alliance | Ferengi | Ferenginar | Trade routes without treaties; income structures; strong shields and several torpedoes | Klingons, Romulans | Credits +10%, bribery cheaper |

- The manual gives no percentages. The last column is ours; ship strengths (shields, hulls, beams, torpedoes) come from the BotF2 ship data.
- The new advantages use these starting values *(tune)*: Federation gifts and treaty payments raise sympathy 25% more, minor races start 57 points warmer, and liberating a system gives an empire-wide morale bonus; Klingon ground troops +25%; Cardassian output from subjugated systems +25%.
- The 1999 game had the Ferengi as an empire, so they replace BotF2's Dominion. BotF2 lists the Ferengi as a minor power with four buildings and three ships. The Ferengi empire tree reuses the Cardassian facility line, the Ferengi buildings and the "Marauder" line, plus generic scouts, colony ships, transports and outposts. The Dominion stays out of the default game (an option for a later phase).
- **Minor races:** up to 30, picked from BotF2's 147 non-empire civilizations (21 "ExpandingPower", 21 "DevelopingPower", 106 "MinorPower"), weighted toward the empires' home quadrants (Alpha and Beta). Each keeps its BotF2 home system, race description and unique buildings. Minor races never leave their home system. They build defenses and a few ships of their own from their BotF2 tech tree.
- **Race to planet fit:** a race's home planet type sets how it rates every other planet type, using BotF2's wheel: same type Ideal, one step Comfortable, two Marginal, three Hostile, further Uninhabitable. Gas giants, asteroids, crystalline and demon worlds are always uninhabitable. Rogue worlds are Hostile unless home.

## 2. Galaxy

- **Shape:** a square sector grid, as in 1999. Sizes in sectors: Small 16×12 (192), Medium 25×18 (450), Large 52×39 (2,028). These match the three sizes in the community timings of the 1999 game, so the speed gate measures the same scale. About one sector in four holds a star system *(tune)*.
- **Stars and planets:** star types, planet types, planet sizes and moons come from BotF2's `UniverseTables` (StarTypeDist, StarTypeModToPlanetTypeDist, SlotModToPlanetSizeDist, PlanetSizeModToMoonSizeDist and the rest). Black holes, wormholes, nebulae, pulsars and quasars are features without planets. Wormhole pairs link two far sectors.
- **Shapes:** Irregular (default), Elliptical, Ring or Spiral, as in the manual. The shape masks which sectors can hold stars; the grid size stays. A ring galaxy may force you to build outposts to expand.
- **Wormholes:** some are unstable and destroy every ship that enters. A player learns which only by trying. A starbase on the far side extends range.
- **Names:** star names from BotF2's `StarNames` list, nebula names from `NebulaNames`. Home systems and minor race homes use their BotF2 home system layouts.
- **Canon map** (approved; the default on Medium and Large maps, with **Random** as the other choice): the five homes, two named systems beside each, and ten well-known minor races sit in the same places with the same planets in every game. The rest of the galaxy is random. Small maps are too crowded for it and are always random. Data: `galaxy.canon` in rules.json.
  - Named systems: Alpha Centauri and Vega (Federation), Boreth and Ty'Gokor (Klingons), Rator and Unroth (Romulans), Septimus and Chin'toka (Cardassians), Clarus and Volchok (Ferengi). An empire owns them at the start only from the Expanded level up.
  - Minor races, in this order when there are fewer than ten: Vulcans, Andorians, Tellarites, Bajorans, Betazoids, Trill, Bolians, Gorn, Orions, Breen.
  - Positions are ours, loosely after the published star charts. To even the starts, only unnamed systems are changed.
- **Starts:** the five empires start in their own region, at least 30% of the map width apart *(tune)*. Regenerate if any two starts differ by more than 10% in "start worth": the summed max population and specials within 4 sectors.
- **Visibility:** unknown, charted (seen once, shown as last known) and observed (inside current scan range). Scan range comes from systems, outposts, stations and ships (`sensorRange`, `scanPower`). Cloaked ships are hidden unless the observer's scan power at that sector beats the cloak strength.
- **Supply range (1999 rule):** ships can only move within range of the owner's systems, outposts, starbases and shipyards (an affiliate's shipyards count too). Each ship class has its own range: short (3 sectors), medium (4) or long (6) *(tune)*; see section 6. A task force moves only as far as its shortest-ranged ship allows. Range is a precomputed per-empire distance map per range class, updated only when a supply point changes hands. The map overlay draws short green, medium yellow and long red, each with its own line style.

## 3. Systems, population and facilities

This is the 1999 model with BotF2's numbers.

- **Basic structures** carry each empire's names from the manual (food, industry, energy, intelligence, research: for example Federation automated farms, mass replicators, plasma reactors, databanks, universities).
- **Population** is counted in millions. A system's max population is the sum of its inhabitable planets' max population, from BotF2's PlanetMaxPop table by size and environment, plus moon bonuses from buildings.
- **Growth:** each turn, if food is enough, pop grows by `ceil(pop × growthRate%)`, where growthRate comes from the best planet environment (BotF2 PlanetGrowthRate: Hostile 1% up to Ideal 5%), plus building bonuses, never past max and never past what this turn's food can feed (so growth waits for the next farm). Starvation (food short) loses `floor(0.1 × sqrt(pop × deficit))`. A system at 0 pop is lost.
- **Workers:** every 10 pop is one worker, and each worker staffs one facility. Facility types are Food, Industry, Energy, Research and Intelligence. A system owns a number of facilities of each type, built over time, and the player (or governor) moves workers between types, as in 1999.
- **Facility output** per worker is BotF2's `UnitOutput` for that empire's current facility tier: for example, a primitive farm makes 10 food and a Type 1 Automated Farm 25. Tiers rise through research and are built as upgrades (`upgradeOptions`). Upgrading replaces every facility of that type in the system.
- **Upgrades and scrap:** upgrading charges the difference between the old and new cost for every structure of that type, used or not. Scrapping a structure refunds 50% *(tune)*.
- **Food:** each system feeds itself. Every 10 pop eat 10 food *(tune)*. Food does not move between systems, as in 1999. A surplus is stored in the system up to a cap of 10 turns' worth *(tune)*.
- **Industry** goes into the system's build queue each turn. It is local. With nothing else queued, the system makes **Trade Goods**, the default item, for credits: 1 credit per 2 industry *(tune; the manual gives no rate)*.
- **Energy** is local. Basic structures need none. Buildings with an `energyCost` (shields, batteries, shipyards, many specials) are switched on only while the system's energy covers them, in queue order. The player can switch them off and can set how many orbital batteries are active. Switching off a shipyard asks first, because it can strand ships.
- **Research** and **intelligence** points are pooled empire-wide.
- **Credits** are the only stockpile. Each turn a system pays `pop × moraleFactor` in tax *(tune)*, plus trade income. Credits pay for maintenance, buying builds outright (1999 "buy": 1 credit per remaining industry unit, finished in one turn), gifts, requests (bribes) and treaty payments.
- **Dilithium:** it cannot be stored. Each ship with a BotF2 `dilithium` cost needs one refinery or mine for each turn it is under construction, so the number of refineries limits how many yards can build such ships at once. Each homeworld starts with a refinery and a shipyard. Raw materials and deuterium from BotF2 are folded into build cost for now.
- **Colony ships** cost 60% of their BotF2 build cost *(tune)*, so expansion keeps pace.
- **Buildings:** BotF2's 308 buildings, with their `bonuses`, `restrictions` (OnePerSystem, OnePerEmpire, HomeSystem, NativeSystem, planet-type needs) and `energyCost`. Only bonus types the engine supports are active. The first set is Food, Industry, Energy, Research and Intelligence, plus their Percent forms, Morale, MoraleEmpireWide, Credits, PercentCredits, TradeRoutes, ScanRange, PercentGroundDefense, PlanetaryShielding, GrowthRate and MaxPopulationPerMoonSize. Unsupported bonus types are listed in the data report so nothing silently does nothing.
- **Build queue:** one item builds at a time per system, with a queue behind it. Items are facilities, facility upgrades, buildings, ships (needs a shipyard), orbital batteries, shields, Trade Goods and countermeasures against unrest (section 4). The queue holds the current item and four more. Outposts and starbases are built by troop transports on site (section 6).
- **Governor** (the manual's **Build** button): a system can be left to a governor that keeps food fed, then follows one focus: industry, research, credits, intel, or defense. Governors make the same orders a player could. This addresses the 1999 complaint that chores grow with the empire.

## 4. Morale

- Each system has morale from 0 to about 220 on BotF2's scale, in the manual's eight levels: Rebellious, Defiant, Disgruntled, Apathetic, Content, Pleased, Loyal and Fanatic. BotF2's ninth label, Devoted, is dropped and its band joins Pleased.
- Morale starts at the BotF2 base (110) and drifts 1 point a turn toward the empire's base (BotF2 `MoraleDriftRate`). Drift applies only in turns where nothing else changed it.
- Events shift morale by the per-empire `MoraleEventResults` table: battle won or lost, system colonized, conquered, lost, treaty signed, war declared and so on. Buildings add their Morale bonuses.
- **Effect on industry, research and intelligence output:** Rebellious −50% and revolt after 3 turns (the system becomes independent), Defiant −30%, Disgruntled −15%, Apathetic −5%, Content 0, Pleased +5%, Loyal +15%, Fanatic +20% *(tune)*.
- **Unrest events:** a Disgruntled or worse system can riot, which destroys structures. A Loyal or Fanatic system can have a construction boom (a free basic structure) or an economic boom (double credits for a turn). Countermeasures can be built against unrest. Chance per turn 5%, riot damage 2 structures, countermeasures halve the chance *(tune)*.
- **Cascade damping:** losing the capital applies its empire-wide morale hit once, not every turn. A revolt lowers morale only in systems within 4 sectors, by the ConquerSystem loss. Without this, one lost capital could make an 18-system empire collapse in 20 turns.
- Every change is logged with its cause, and the system panel shows the causes.

## 5. Research

- **Six fields**, as in 1999 and BotF2: Biotech, Energy, Computer, Propulsion, Construction and Weapons. Each has levels 0–12 with BotF2's names, descriptions and costs (`research.json`).
- Each empire's research points are split across fields by player sliders, evenly by default. Each slider has a lock, and the six always total 100%. Points carry over within a field. Empire traits and buildings add percent bonuses per field.
- **Unlocks:** a design becomes buildable when the empire meets every field level in its BotF2 `tech` requirement, meets one of its `prerequisites` groups, and has it in its own tech tree (`techTrees.json`). Upgrades obsolete older items (`obsoletedItems`).
- **Databases:** the Technology screen has a Field Database (every level of each field: text, cost, what it unlocks, how many levels away) and an Object Database (Research, Development, Food, Energy, Defence, Ships, with requirements).
- **Starting levels** come from the Civilization Level (section 15).
- **Science ships** parked at a star add research: `scanPower × scienceAbility% × 10`, doubled at a black hole and tripled at a wormhole (BotF2).

## 6. Ships and fleets

- **Designs** come from BotF2's 182 ships, filtered to each empire's tech tree. Stats used: buildCost, maintenanceCost, crew, hullStrength, shieldStrength, shieldRecharge, beamType (count, damage, refire%), torpedoType (count, damage), speed, range, maneuverability, scanPower, sensorRange, scienceAbility, cloakStrength where present, interceptAbility, evacuationLimit and workCapacity.
- **Ship types:** the manual's seven, plus two stations. BotF2's `shipType` maps to them:

| Type | BotF2 roles | Range | Cloaks |
|---|---|---|---|
| Command (leads warships; can target single ships) | Command | short | Romulan |
| Warship (best weapons, armor and shields) | Cruiser, HeavyCruiser | medium | Romulan; Klingon Birds of Prey |
| Strike Cruiser (heavy long-range torpedoes, bombardment) | StrikeCruiser | short | Romulan |
| Raider (fast escort) | FastAttack | medium | Romulan |
| Scout (better sensors; reveals enemy statistics in battle) | Scout | long | Romulan |
| Colony (terraforms and colonizes; unarmed except Klingon) | Colony | medium | no |
| Troop Transport (lands troops, builds outposts and starbases; unarmed except Klingon) | Transport | medium | no |
| Outpost (extends range, some defense; costs one troop transport) | station | - | - |
| Starbase (repairs, long-range scanners, extends range, strong defense; costs one troop transport, needs an outpost in the sector) | station | - | - |

- BotF2's Construction, Science and Medical ships have no type in the manual and are not built.
- **Ship lines** (approved in place of the manual's one name per type; data in `shipLines` of rules.json, research in `ship-classes.md`): every Civilization Level has its own models, and a newer model of the same type in a line replaces the older one. "Later" models come only from research. A model BotF2 lacks takes figures between its neighbours and uses a neighbour's picture.

| Federation | Beginning | Early | Developed | Expanded | Advanced | Later |
|---|---|---|---|---|---|---|
| Scout | Hermes | Antares | Oberth | Soyuz | Nova | Sabre |
| Escort | - | Saladin | Miranda | Constellation | New Orleans | Steamrunner, Defiant |
| Warship | NX | Constitution | Excelsior | Ambassador | Intrepid | Prometheus |
| Strike | - | - | - | - | Nebula | Niagara, Akira |
| Command | - | - | - | - | Galaxy | Galaxy-X, Sovereign |
| Colony | Conestoga | DY-500 | Deneva | Edwards | Olympic | Quebec |
| Transport | Y-class | Antares freighter | Ptolemy | London | Sydney | Yorkshire |

| Klingons | Beginning | Early | Developed | Expanded | Advanced | Later |
|---|---|---|---|---|---|---|
| Scout | Raptor | R'Kuf | K3 | K3 refit | B'Rel | - |
| Escort | - | Scorpion | B'Rel raider | Fek'lhr | K'Vort | Fireblade |
| Warship | D5 | D7 | K't'inga | K't'inga refit | Vor'cha | - |
| Strike | - | - | - | - | D12 | Qang |
| Command | - | - | - | - | Vor'cha flagship | Negh'Var, Negh'Var II |
| Colony | M'Char | Qo'taj | LI'wI' | toDuj | ghobchuq | - |
| Transport | Vor'Chang | Toron | Gavroh | CharghwI' | ChorghwI' | K'Toch |

| Romulans | Beginning | Early | Developed | Expanded | Advanced | Later |
|---|---|---|---|---|---|---|
| Scout | R'Mor | Vas Hatham | R'Mor II | D'Kor | Science | R'Kovar |
| Escort | - | D'Lokra | D'Raniden | T'Varo | D'Rutura | D'Xokra |
| Warship | T'Liss | Bird-of-Prey | D7 (Romulan) | D'Renedex | D'Deridex | D'Bora |
| Strike | - | - | - | - | R'Tan | D'Drexon, D'Idricon |
| Command | - | - | - | - | D'Deridex flagship | Norexan, Valdore |
| Colony | D'Trexor | D'Vaen | D'Saren | D'Retex | D'Lirus | D'Vetor |
| Transport | R'Deminor | R'Kaveth | R'Tovan | R'Daran | R'Selan | R'Jol |

| Cardassians | Beginning | Early | Developed | Expanded | Advanced | Later |
|---|---|---|---|---|---|---|
| Scout | Drexoran | Selek | Vetar | Komax | Hideki | Tra'Kor |
| Escort | - | Trager | Akril | Ulat | Konar | Jurdek |
| Warship | Kraxon | Tekoran | Kirol | Rakal | Galor | - |
| Strike | - | - | - | - | Irkon | Keldon |
| Command | - | - | - | - | Monak | Koronak, Ranor |
| Colony | Kureal | Orias | Athra | Ranol | Dorvan | Kornal |
| Transport | Ravinok | Groumall | Lakar | Toran | Vetta | Bok'Nor |

| Ferengi | Beginning | Early | Developed | Expanded | Advanced | Later |
|---|---|---|---|---|---|---|
| Scout | Bront | Nagus | Latinum | Zek | Gint | Gint II |
| Warship | Ngort | Goront | Ooron | Tokorn | D'Kora | - |
| Colony | Tomax | Lek | Sluggo | Vessel of Acquisition | Marab | Marab II |
| Transport | Frin | Daimon | Krax | Gral | Prax | Prax II |

- **Task forces:** ships in the same sector can join a task force (the manual's word for a fleet). **Redeploy** moves ships between task forces in one sector. A task force moves at its slowest ship's speed, in sectors per turn, 8-way on the grid, and only inside supply range. Up to 30 ships per task force (owner's decision, was 12) and 24 task forces per power *(tune)*. At the cap, a new ship joins a task force in its system or waits at the yard.
- **Orders** persist until done, failed or needing a decision. Moving is a click on the destination.

| Order | Effect |
|---|---|
| Attack System | Armed ships destroy batteries and shields, then bombard; transports then invade (needs a declared war) |
| Avoid | Keeps position or course and does not engage |
| Build Outpost | A troop transport becomes an outpost; vulnerable while building |
| Build Starbase | The same, for a starbase; needs a working outpost in the sector |
| Colonize | A colony ship becomes the colony; the planet must be habitable or terraformed |
| Engage | Fights any enemy met, while moving as told |
| Enter Wormhole | One turn to the other side |
| Intercept | Waits for a foreign ship to enter a sector it can reach in one turn, then moves to meet it; only in sectors you scan and control |
| Raid | Attacks an enemy system within one sector: takes its trade-route income and halts routes, takes trade goods and credits equal to its population; success depends on force size and the credits there; not for colony ships or transports |
| Scrap | Destroys the ships; in your own system you get credits (50% of cost *(tune)*) |
| Terraform | Colony ships terraform a chosen planet at 100 points a turn for the first colony ship, faster with more and better ships; a planet needs 500 points *(tune)* |
| Train Crew | Raises experience in your system with a training facility; does not fight meanwhile |

- **Cloak** is a separate button, offered only when every ship in the task force can cloak. Scanners may still see cloaked ships.
- **Maintenance:** each ship and building costs its BotF2 `maintenanceCost` in credits each turn. Population supports some ships free: 1 maintenance point per 20 population *(tune)*. If credits run out, nothing new can be bought and morale falls by 1 a turn empire-wide *(tune)*.
- **Upgrades:** existing ships and ships under construction upgrade automatically between turns once the tech is met, at an extra cost (the difference in build cost *(tune)*).
- **Repair:** damaged ships repair automatically, 10% of hull a turn, 25% at an outpost, starbase or shipyard, faster with better crews *(tune)*.
- **Experience:** ships gain experience in battle and by Train Crew. Only Klingons can train to Legendary; others reach it in combat. The ranks (Green, Regular, Veteran, Elite, Legendary), accuracy (0.5 to 1.0) and damage control (1.0 to 0.25) come from BotF2's `ShipTables`.

## 7. Battles

Each battle has its own generator from the game seed, turn, sector and the two powers. A battle starts when hostile task forces (at war, or one side raiding) are in the same sector at the end of movement. Outposts, starbases and powered orbital batteries join their owner's side. The rules are the same on every device; only the layout changes.

### Before the battle

- The **Initiate Combat** window describes the contact and offers **Hail**, **Fight** or **Auto**.
- **Hail:** if every side hails, there is no battle. A minor race accepts unless at war.
- **Fight:** opens the Tactical Combat screen. **Auto:** shows only the result.
- The game option **Tactical Combat** (Manual, the default, or Automatic) can skip the question.
- When two other powers fight in your inhabited system, you may watch but give no orders.

### Structure

- Battles are fought in simultaneous turns: give orders, press **Turn**, all resolve. Draw after 50 turns. The screen's Turn button becomes **End** when the battle is over.
- Each side's ships are split into **groups of the same class** (Galaxy, Miranda and so on). Outposts and starbases form their own groups. **Select Ship** gives one ship its own order; **Select Group** goes back to the class group.
- There are three range bands, **Long, Medium and Close**, which stand in for 1999's free 3D movement. Every pair of groups starts at Long.

### Orders

Each group gets one order a turn. Orders persist until changed. The names and ranges are the manual's; the numbers are ours *(tune)*.

| Order | Movement | Firing range | Fire | Evasion |
|---|---|---|---|---|
| Charge | approaches the target | Close | 100% | +0 |
| Assault | approaches the target | Medium | 100% | +0 |
| Strafe | flies past: Close one turn, Medium the next | Close | 100% on the Close turn, none on the other | +30% |
| Flyby | flies past: Medium one turn, Long the next | Medium | 100% on the Medium turn, none on the other | +30% |
| Harry | circles the target | Close | 86% | +35% |
| Circle | circles the target | Long | 86% | +35% |
| Evade | opens or holds range; does not leave | any | none, except at enemies at Close; shields recharge double | +50% |
| Retreat | leaves the battle | - | none | +40% |
| Ram | collision course | - | one ship hits for its hull strength and is destroyed | +0 |
| Open Hailing Frequencies | holds | - | none | +0 |

- A group moves one band a turn towards its order's range. Where both groups' orders pull the same pair, the two moves add up, at most one band. It fires from whatever band it is in on the way.
- **Retreat** takes 2 turns, or 3 for ships slower than the fastest pursuer. Retreating every group leaves the battle.
- **Open Hailing Frequencies:** if all participants hail in the same turn, the battle ends. A minor race accepts unless at war.
- **Which types may use which:** the manual says not every ship type has every tactic and starbases have only some, but not which. We keep: armed ships may use all ten; unarmed ships (colony ships and troop transports, except Klingon) may only Evade, Retreat or hail; outposts and starbases may only Evade or hail, never move, and fire normally while on Evade. The screen lists only allowed orders.

### Firing, each turn, everything simultaneous

1. **Targets:** choose a tactic, then an enemy ship: that ship **and all of its class** are the target. Command ships may instead target that single ship. With no choice, the nearest enemy group in band is used, and on ties the one with the most attack.
2. **Band modifiers:**
   - Beams: Long 50%, Medium 100%, Close 125%.
   - Torpedoes: Long 100%, Medium 100%, Close 75%. Torpedoes fire every other turn.
3. **Hit chance:** `accuracy(rank) × (1 − evasion)`, clamped to 10–95%. Evasion is the target's maneuverability × 5% plus its order bonus, and it is halved at Close *(tune)*.
4. **Hits:**
   - For each ship's beam bank, `hits = floor(count × refire% × hitChance + roll)`, where roll is 0–0.99 from the combat generator.
   - For torpedoes, `hits = floor(count × hitChance + roll)`.
   - Damage per hit is BotF2 damage × band modifier × empire attack trait.
5. **Damage:**
   - Damage goes to one ship of the target group at a time, the largest hull first. It goes to shields first, then hull.
   - Damage control reduces hull damage taken by the ship's rank modifier.
   - A ship at 0 hull is destroyed. Shields recharge by `shieldRecharge%` of their maximum at the end of each turn.
6. **Cloak:**
   - A group that was cloaked before the battle stays cloaked until it is given a tactic. While cloaked it holds position, does not fire and can't be targeted.
   - A tactic uncloaks it for the rest of the battle.
   - The first turn it fires after uncloaking, its damage is ×1.5 (ours; the manual gives no number).
7. **End:** the battle ends when one side has no ships left in the sector, all sides hail, or 50 turns pass (a draw: both stay). Ships that survive gain experience by damage dealt.

### Information, forecast and Auto

- **Enemy statistics** (hull, shields, weapons, experience, tactic) are shown only if one of your groups in the battle includes a Scout. Without one you see classes and numbers.
- **Forecast** (modern extra, can be turned off): before the player commits, the game simulates 1,000 battles with the current orders and shows the win chance and likely losses. Without a scout it shows only the win chance and your own losses. Over 10,000 battles, a forecast must be within 5 points of the real win rate.
- **Auto** hands your orders to the AI. It can be taken back before you press Turn; once a turn has run on Auto, it continues to the end. AI battles always auto-resolve. Auto uses the AI's order policy and is the same code path.
- **Playback:** to the start, back one turn, play or stop, forward one turn, to the current turn. A **Tactical Events** log lists every action.

### Balance checks (tests)

| Check | Target |
|---|---|
| Equal fleets, equal orders | 45–55% |
| 12 against 10 identical ships | 65–85% |
| Every fixed combat order (Charge, Assault, Strafe, Flyby, Harry, Circle, Evade) has a fixed order that beats it | the counter wins at least 55% |
| Order-reading policy beats a fixed order | at least 55% |

- **Fortune:** each side gets one per-battle damage swing of plus or minus 45%, from the combat generator (`battle.fortunePct`). Without it, 12 identical ships beat 10 in every battle. This is an addition to the 1999 rules, pending the owner's approval.

### Invasion and bombardment

- Ordered by **Attack System**; needs a declared war. Order of events: batteries and shields, then bombardment, then troops on habitable planets.
- **Invade:** transports land troops. Troop strength is the BotF2 transport's `workCapacity` × race combat bonus, raised by experience and tech. Defenders are pop / 10 × ground defense bonuses (`PercentGroundDefense`, and so on). Each side rolls 85–115%. If the attackers win, the system changes owner, loses 25% pop and its morale is set to Defiant *(tune)*.
- **Transport losses:** some transports are always lost, at least one per assault *(tune)*.
- **Liberate or subjugate:** when the system had been subjugated by the enemy, the attacker chooses. A liberated system's people may help the assault; it does not join you without diplomacy. The Federation gets its liberation bonus.
- **Bombard:** each round, bombardment kills pop and facilities, and planetary shields absorb damage first.
- Orbital batteries and shields must be destroyed or out of energy before troops can land.

### Layout per device (rules identical)

- **The view** is 3D, as in the manual, with a radar and the camera views Top View, Chasing View, Reverse Angle, From Target, Towards Target and Reset. The range bands are drawn faintly.
- **iPhone:** the view is on top. Below it are group cards, the orders the selected group may use, and large Turn and Auto buttons.
- **iPad:** the same, with the full ship list in a side panel.
- **Computer:** both fleets are listed in full, with keyboard shortcuts: 1–9 for groups, letters for orders, Space for Turn, and the manual's arrows (rotate), I and O (zoom), Tab, `<` `>` and `[` `]` (cycle ships).

## 8. Trade

- A route needs a **Friendship** or **Affiliation** treaty with the other empire or minor race. The Ferengi need no treaty. A member race pays tax instead and has no routes.
- Each system gets one route per `TradeRoutePopReq` pop (BotF2: Federation 150, Klingons 160, Romulans 185, Cardassians 160; the Ferengi use 125 *(tune)*), plus TradeRoutes bonuses. The player picks the start and end systems, inside both sides' supply range, one route per destination system.
- Income goes to the exporting system: `source pop × 0.015 + target pop × 0.03` credits per turn (BotF2's multipliers), plus percent bonuses. The receiver grows warmer to the exporter (+1 sympathy a turn *(tune)*).
- A raider takes all the route's credits while it stays.

## 9. Diplomacy

- **Sympathy** (regard) runs from 0 to 1,000 and is shown in the manual's nine words *(tune)*: Enraged (0–111), Hostile (112–222), Icy (223–333), Uncooperative (334–444), Neutral (445–555), Receptive (556–666), Cordial (667–777), Enthusiastic (778–888), Worshipful (889–1000). Trust is a separate 0–1000 scale that moves with kept and broken promises.
- **Memories:** events add memories with BotF2's `RelationshipMemoryWeights`, for example DeclaredWarOnUs −30, AttackedUs −10, InvadedUs −30, SpiedOnUs −10, SabotagedUs −20, GaveGift +20, AcceptedTreaty +30 and RejectedTreaty −15. Memories fade by BotF2's `LeaderTables` MemoryDecays. Each change is logged with its cause. A gift to an empire counts in proportion to its size (500 credits is one gift, at most 10 *(tune)*; a system counts as 1,000 credits). A demand on a player left unanswered counts as refused.
- **First contact** happens when one side enters the other's territory, or two ships meet in a third's.
- **Statuses** with empires: No Contact, War, Neutral, Non-Aggression, Friendship, Affiliation and Alliance.
- **Statuses** with minor races: No Contact, War, Neutral, Friendship, Affiliation, Membership and Subjugated.

| With empires | Meaning |
|---|---|
| Non-aggression (Peace Treaty) | Recognizes each other's territory; no ships into it |
| Friendship (Peace Treaty) | The same, plus trade routes |
| Affiliation (Peace Treaty) | Trade; ships may enter and use outposts, starbases and shipyards; no combat unless an outsider is involved |
| Alliance | Affiliation benefits, shared intelligence, shared victory; replaces all other treaties |
| War Pact | The partner declares war on a target (you may too); shares intelligence; other treaties stay |
| Request | Demands credits or territory; refusal risks war |
| Gift | Credits or territory to raise sympathy |
| Declare War | Ends all relations |
| Cease Fire | Ends a war (ours; the manual does not say how wars end) |

| With minor races | Meaning |
|---|---|
| Friendship | Trade; makes Affiliation or Membership more likely |
| Affiliation | Military alliance: trade, their shipyards for range, starbases in their sector; ends their tie with another empire |
| Membership | The race is yours to manage: tax, shipyard and special structure, no trade routes; ends their tie with another empire |
| Request | A bribe to end its relationship with another empire |
| Gift | Credits to raise sympathy |
| Declare War | Ends all relations |

- Friendship, Affiliation and Membership cannot be offered to a minor race already affiliated with or a member of another empire. No diplomacy with a subjugated race.
- **Terms:** Credit Payment (Immediately or Per Turn; the only term you can change with a minor race), Territory (yes or no), Duration (25, 50 or 100 turns, or Indefinite; an Alliance is always Indefinite), Enemy (for War Pact or Request) and Declare War (War Pact).
- **Screen:** Active, Propose, Event and Race Info; Send, **Change Tone** (changes the accompanying message only) and Cancel.
- Breaking a treaty lowers sympathy, may cause war, and lowers others' trust.
- **AI acceptance:** the AI accepts when sympathy ≥ the treaty's threshold, adjusted by its leader attitude (BotF2 `LeaderTables` AttitudeModifiers and AttitudeThresholds) and its current aims. It always gives a reason for a refusal, and its aims are visible to the player.
- **Minor races:** raise sympathy with gifts and treaties; at high sympathy plus an Affiliation they accept Membership, and ask a human player to take them in. A player may refuse; they ask again no sooner than 20 turns later. They can also be conquered (Subjugated). That costs morale for most empires, but not the Cardassians. A rival's Request lowers sympathy toward you; the Ferengi pay less for bribes.

## 10. Intelligence

- Intelligence points come from the active intelligence structures. Special structures and member races add percent bonuses to security, espionage, sabotage and the economy, science and military departments.
- Points are split between **Internal Security** and, for each known empire, one **Espionage** and one **Sabotage** slider, each with a lock.
- **Agent Specialty** per target: General, Economy, Science or Military. Training a new specialty takes 3 turns *(tune)*.

| Specialty | Espionage reports | Sabotage attacks |
|---|---|---|
| General | everything, including diplomacy and morale | everything, including diplomacy and morale |
| Economy | economic events | credits, trade and economic structures |
| Science | copies research; tech levels and direction | destroys or steals research; science structures |
| Military | ship and planetary defense strength, enemy intelligence work | ship construction, intelligence and defense structures; damages, destroys or steals ships |

- Sabotage can also hit population, diplomatic relations and starbases.
- Each turn, for each slider with points, `attempts = min(4, floor(attack / defence))`, where attack is the points sent and defence is the rival's security points, both after bonuses (BotF2 IntelHelper).
- Each attempt rolls success against `40% + 8% × (attackLevel − defenceLevel)`, clamped to 10–85%. The player sees this chance before choosing.
- A failed attempt can be traced back (30%): the victim gets a SpiedOnUs or SabotagedUs memory.
- **Frame:** after an especially damaging act, the player may name another empire to blame; if believed (50% *(tune)*), that empire gets the memory.
- **Report** keeps the last 30 reports (age, source, department, target, place), including attacks on you, tips from allies and allies' actions.
- **Empire Status** shows bars for Economic, Science, Military, Minor Race, System and Morale; unknown values are dark.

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

Events start at turn 20 and use the events generator. The set is in `packages/data/events.json`, with our own text. The game option Random Events turns them off, and difficulty scales how often and how hard they hit (section 15). Kinds follow the manual: population up or down, structures destroyed, relations better or worse, credits gained or lost, warp travel or trade blocked for a while, and set pieces such as the Borg and the Crystalline Entity (names in data).

## 12. Ending the game

The victory condition is chosen at setup.

- **Domination** (default): 60% of all population and 60% of inhabited systems. With an ally, 75% of both between you.
- **Vendetta:** eliminate your two mortal enemies (section 1).
- **Team Play** (multiplayer only): teams start allied, and a team needs 75%. Not built while the game is single player.
- Eliminating all other empires also wins. Alliance partners may share a victory. After winning you may continue playing.
- **Turn limit** (optional, off by default): with a limit set (default 400 *(tune)*), the highest score wins at the limit. The score is population, systems, research levels, credits and members.
- **No surrender** (owner's decision): neither an empire nor a minor race ever surrenders. A minor race may ask to join (section 9).

The spec's Endgame check (90% of AI-only games end by turn 240, and no victory path above 45% of wins) applies to games with the turn limit on.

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

## 15. Setup

| Option | Choices | Default |
|---|---|---|
| Empire | the five | Federation |
| Civilization Level (per empire) | Beginning, Early, Developed, Expanded, Advanced | Early |
| Galaxy Size | Small, Medium, Large | Medium |
| Galaxy Shape | Irregular, Elliptical, Ring, Spiral | Irregular |
| Minor Races | None, Few, Some, Many (0, 10, 20, 30 *(tune)*) | Many |
| Difficulty | Simple, Easy, Normal, Hard, Impossible | Normal |
| Random Events | On, Off | On |
| Tactical Combat | Manual, Automatic | Manual |
| Victory Conditions | Domination, Vendetta (Team Play in multiplayer) | Domination |
| Turn limit (ours) | Off, or a number of turns | Off |

| Civilization Level | Tech level, all fields | Start (owner's decision) |
|---|---|---|
| Beginning | 1 | one world |
| Early | 2 | one world, homeworld fully developed |
| Developed | 3 | two worlds and one race |
| Expanded | 5 | four worlds and two races, many credits |
| Advanced | 8 | six worlds and three races, two outposts, an escort and three more warships, many credits |

From Early on the homeworld is fully developed. A "race" is a minor race nearer this empire's home than any other's and within 6 sectors, a member from the start; the Cardassians hold the Bajorans conquered instead. Where there are not enough such races, the empire has a further world in place of each.

Every empire starts with two scouts, a colony ship and a warship of its level's row in the ship lines (section 6).

- "Many credits" is 5,000 *(tune)*. One control sets all empires at once.
- **Difficulty** changes the AI's credits, population and morale, and how often and hard random events strike. Starting values *(tune)*: AI bonus −30%, −15%, 0, +15%, +30%; event chance per turn 10%, 18%, 25%, 35%, 45%. Any AI bonus is shown at setup.
- The manual's turn timers and multiplayer (2 to 5 players) are not built.

## 16. Screens

- Screen names follow the manual: Main Menu, Main Galactic, Solar System, Intelligence, Diplomacy, Technology, Tactical Combat, plus the Summary (Events, Relationships, Systems).
- **Main Galactic** has five map modes (Map, Military, Events, Economic, Overlay) and overlay layers: Build Tasks, Defence, Population, Range, Ship Paths, System Bonus, System Names, Territory, Trade Routes. An Empire Info panel shows credits and credits per turn, dilithium (red when short), events this turn and turns left on the current build.
- **System name colors:** Federation blue, Romulan green, Cardassian purple, Klingon red, Ferengi yellow; uninhabited, minor or broken-away systems orange. Color is never the only cue: keep the insignias.
- **Solar System** has Production (with a labor pool), Energy, Build List, Shipbuilding and Structures, and marks planets that can be terraformed with a letter.
- Also: a First Contact window, Hall of Fame (top 10), Retire with the Power Graph, tutorials, 12 named save slots beside the autosaves, four volume sliders, Tool Tips and Autosave options.
- On a computer, F1–F5 switch screens, T ends the turn, I and O zoom, and right-click opens a screen menu. Touch screens get a screen switcher.
