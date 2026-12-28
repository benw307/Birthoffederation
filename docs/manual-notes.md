# Notes on the 1999 manual

A summary, in our own words, of *Birth of the Federation* (manual, first edition, May 1999). "p13" means the printed page number (PDF page = printed page + 12). Names and numbers are kept exactly. These notes change no rule; `docs/rules.md` is still the rules. The last two sections list the differences from our rules and from our screen mocks.

The manual gives no formulas for growth, combat, AI, research costs or intelligence odds, and no statistics table for ships or structures.

## 1. Game setup

| Option | Choices | Default | Page |
|---|---|---|---|
| Civilization Level (set per empire) | Beginning, Early, Developed, Expanded, Advanced | Early | p33 |
| Minor Races | None, Few, Some, Many (up to 30 per game) | Many | p8, p34 |
| Difficulty | Simple, Easy, Normal, Hard, Impossible | Normal | p35 |
| Strategic Timer | preset limits or None | None | p35 |
| Tactical Timer | preset limits or None | None | p35-36 |
| Random Events | On / Off | On | p36 |
| Tactical Combat | Manual / Automatic | Manual | p36 |
| Victory Conditions | Domination, Vendetta, Team Play (multiplayer only) | Domination | p36-37 |
| Galaxy Size | Small, Medium, Large | Medium | p37 |
| Galaxy Shape | Irregular, Elliptical, Ring, Spiral | Irregular | p37-38 |

Civilization Levels (p33):

| Level | Technology level | Start |
|---|---|---|
| Beginning | 1 | one system |
| Early | 2 | one system, homeworld fully developed |
| Developed | 3 | one system |
| Expanded | 5 | two systems, many credits |
| Advanced | 8 | three systems, an extra starship, many credits |

- Shift-click a level button sets all empires at once (p33).
- A larger galaxy means later contact and more advanced empires when they meet. A ring galaxy may force you to build outposts to expand (p37-38).
- The empire is chosen on the Empire Selection screen, which describes each one on hover (p38).
- Main Menu: Continue, New Single Player Game, New Multiplayer Game, Load Game, Save Game, Options, Hall of Fame, Retire, Quit Game (p26-30). Save has 12 slots, 4 used by tutorials; a slot's description shows the galaxy type (p28-29). Hall of Fame lists the top 10 games with empire, victory and score (p29). Retire shows the Power Graph comparing the empires (p30).
- Options screen (p134-136): volume sliders for Voice, Video Playback, Background Music and Sound Effects; Random Events, Tactical Combat, both timers; Tool Tips (default Yes); Autosave between strategic turns (default Yes).
- Multiplayer (p124-132): 2 to 5 players; the host sets options; connections are Network (TCP/IP or IPX), Modem or Serial; optional password up to 13 characters; chat window.

### Empires (p8, p20-24)

| Empire | Character and advantages | Mortal enemies (p10-11) |
|---|---|---|
| United Federation of Planets | Diplomacy: its credits work very well for treaties and minor races like it more. Strong shields and hulls. Large bonus for liberating inhabited systems | Romulans, Cardassians |
| Klingon Empire | Warriors: good ground combat; colony ships and troop transports are armed; Birds of Prey cloak | Cardassians, Ferengi |
| Romulan Star Empire | Secrecy: strong intelligence through special structures; all ships but colony ships and troop transports cloak; good targeting and powerful plasma torpedoes | Federation, Ferengi |
| Ferengi Alliance | Money: trade routes without treaties, income structures, strong shields and several torpedoes | Klingons, Romulans |
| Cardassian Union | Military and subjugation: special structures get much more out of subjugated races; strong intelligence; powerful beams and strong hulls | Federation, Klingons |

## 2. Screens and interface

Seven main screens (p11-12): Main Menu, Main Galactic, Tactical Combat, Solar System, Intelligence, Diplomacy, Technology.

- **Marker window** (p12-13): right-click brings up a six-button menu to the other screens (not on Tactical Combat, Summary or Redeployment).
- **Keys:** F1 Main Galactic, F2 Solar System, F3 Intelligence, F4 Technology, F5 Diplomacy (p13). T ends the turn (p48). Arrow keys scroll the map (p42). I zooms in, O zooms out (p44). Left and right arrows cycle systems on the Solar System screen (p77). Esc skips movies (p26, p40).
- **Cursors** (p9-10): General, Move (flashing green and purple square), Selection (crosshairs on the combat screen, different per empire), Wait.
- **Summary button**, on every screen but combat (p48-49): Events (since last turn), Relationships (known treaties), Systems (industry, food, morale, build lists; shortages in red, plenty in green).
- **How the empires' interfaces differ:** the manual only says each empire has its own icon, colour, intro movie and selection cursor (p10, p24, p40, p43). It does not describe different panel layouts.

### Galaxy map (Main Galactic screen)

- Parts (p40-41): map window (also shows First Contact and Redeployment), Turn button, Summary button, turn timer, Empire Info panel, a lower-left panel (Events, Task Force or Trade Routes) and a bottom information window (solar system or task force).
- Each grid square is a **sector** (p43). Click selects, double-click centres. The top line shows the sector's owner, grid position and scanning strength (p42-43). A visited system's tooltip gives name, star class, number of planets, defences and population (p43).
- System name colours (p43): blue Federation, green Romulan, purple Cardassian, red Klingon, yellow Ferengi, orange uninhabited, minor race or broken away.
- Five map buttons (p43-46): **Map** (Large Map shows all, Small Map enlarges part), **Military** (task forces, paths, ranges, starbases, outposts, territory in sensor range), **Events** (icons on sectors where things happened), **Economic** (trade routes, own and known foreign), **Overlay** (chooses layers).
- Overlay layers (p45-46): Build Tasks, Defence (OB orbital batteries, SH shields), Population, Range (green short, yellow medium, red long outlines), Ship Paths, System Bonus (dilithium, food, energy icons), System Names, Territory (empire colours; disputed sectors multicoloured), Trade Routes (green if it starts in your territory, yellow if not).
- **Empire Info panel** (p49): credits and credits per turn, dilithium balance (red when short), number of events this turn, turns left on the current build.
- **First Contact window** (p41-42): picture, the diplomat's report with the race's greeting, background notes and a Sympathy bar, with voice-over.
- **Solar System Information window** (p55-57): planet icons by size and type, owner icon, special resource marks; population, maximum, growth rate, active and total orbital batteries; per planet its name, type, maximum population, growth, race and habitability. Uninhabitable planets are marked "B". Planets that can be terraformed show a letter: P arctic, J barren, G desert, L jungle, O oceanic, M terrestrial, Y volcanic (yellow while being terraformed). Phenomena show a picture and description.

## 3. Systems and economy

### Resources (p13-17)

Eight: credits, dilithium, energy, food, industry, intelligence points, population, research.

- **Local, never stored or moved:** food, energy, industry (p14).
- **Pooled across the empire:** credits, dilithium, intelligence, research. Only credits can be saved up (p15).
- Food shortage starves population; a surplus helps growth up to the system maximum (p14).
- Industry: an item costing 200 takes two turns in a system making 100 (p14). Industry also sets the credits earned when a system makes goods for trade (p14-15).
- **Credits** come from population taxes and trade routes (p15). Part of each population supports starships free; the rest of the fleet's upkeep is paid from credits (p15, p17). Credits also buy builds at one credit per remaining industry unit, and pay gifts, bribes and treaty sweeteners (p15).
- **Dilithium** comes from dilithium refineries and cannot be stored: one mine or refinery is needed for each starship under construction in a turn (p16, p146, p148). Each homeworld starts with a refinery and a shipyard (p146-147).

### Population and work

- 10 population operate one basic structure (p17, p79).
- Population can work while also counting for tax and ship support (p17).
- Production screen (p78-79): a slider per type (food, industry, energy, intelligence, research); lit bars are 10 population each, unlit bars are idle structures; a Labour Pool slider shows the unemployed.

### Morale (p17)

- Per system. Eight levels, best to worst: fanatic, loyal, pleased, content, apathetic, disgruntled, defiant, rebellious.
- Reactions depend on the inhabitants: Klingons like a declaration of war, the Federation likes diplomatic success.
- Affects industry, research and intelligence output.
- Low morale can cause unrest events: riots that destroy structures, or rebellion. High morale can cause a construction boom (a free basic structure) or an economic boom (double credits for a turn).

### Solar System screen (p76-88)

Buttons: Systems (list of your systems), Production, Energy, Build List, Shipbuilding, Structures. A System Info box shows morale, inhabitants, credits, food, industry, energy, intelligence and research (p86).

- **Energy Management** (p80-81): basic structures need no energy. Special and defence structures can be switched on and off; a slider sets how many orbital batteries are active; a bar shows spare energy. Too little energy deactivates structures. Switching off a shipyard asks for confirmation because it can strand ships whose range it extends.
- **Build List** (p81-82): upgrades first, then basic structures (food, industry, energy, intelligence, research), then special ones alphabetically; sort by type or cost; shows industry cost and turns. Also builds **trade goods** and **countermeasures for unrest events**.
- **Ship List** (p82-83): alphabetical by class; shows cost, turns, purpose, hit points, shields, beams, torpedoes, speed, range, maintenance.
- **Build Queue** (p86-88): the current item plus four planned, with counts; **Buy** finishes it in one turn; **Build** switches to automatic, with the AI choosing structures; Trade Goods is the default item; Shift-click removes a whole stack.
- **Structures window** (p84-85): counts and stats; **Scrap** gives a partial refund. Upgrading charges the cost difference for every structure of that type, used or not; scrapped ones need no upgrade.

### Structures (p144-148)

| Basic type | Federation | Klingon | Romulan | Cardassian | Ferengi |
|---|---|---|---|---|---|
| Intelligence ("defence structures") | databanks | security centres | intel centres | shadow teams | data brokerages |
| Industry ("development") | mass replicators | foundries | fabricators | assembly yards | machining guilds |
| Energy | plasma reactors | matter furnaces | gravitic turbines | fusion plants | power exchanges |
| Food | automated farms | hunting grounds | organics plants | hydroponic farms | grower's markets |
| Research | universities | halls of learning | laboratories | science centres | research labs |

- Basic structures are self-powered and need 10 population each. Output depends on type, tech level, planet type and empire (p144). Morale also raises industry and research (p144, p146).
- Special structures need energy but no population (p146-148): Dilithium Refineries, Orbital Batteries (attack invading ships; the system is hard to invade until they are destroyed), Scanners (show ships in nearby sectors; higher levels may see cloaked ones), Shield Generators (reduce bombardment damage and the troops that can land), Shipyards (build ships, extend range, speed repair; need Construction research), and planet-dependent ones such as aquaculture centres.
- Each empire has five race-specific structures; each minor race has one, usable by whoever controls it (p148). Examples named: Utopia Planitia Shipyard, Romulan Astrophysics Academy, Andorian War College (trains crews), Bajoran Jalanda Forum (morale).

### Trade routes (p53-54)

- Need a Friendship Treaty with the other empire or minor race (Affiliation also allows them, p105, p107). The Ferengi need no treaty.
- One route per destination system. Population support per route is 125 to 200 depending on the empire (p17, p54). Routes become available as population grows; you pick the start and end system on the map (yellow path valid, red not).
- The exporting system earns the credits, and the receiver grows more sympathetic to the exporter.
- Raiders take all the route's credits while they stay.
- No trade routes with a minor race once it is a member; it pays tax instead (p107).

## 4. Ships, task forces and orders

### Ship types (p138-142)

Seven classes plus two stations.

| Class | Role | Range | Cloaks |
|---|---|---|---|
| Colony | terraforms and colonizes; unarmed except Klingon | medium | Romulan: no |
| Command | leads warships; faster and more agile; can target single enemy ships; battleships count here | short | Romulan: yes |
| Raider | fast escort; destroyers count here | medium | Romulan: yes |
| Scout | exploration, better sensors; shows enemy ship statistics in battle | long | Romulan: yes |
| Strike Cruiser | heavy long-range torpedoes, good for bombardment | short | Romulan: yes |
| Troop Transport | lands troops, builds outposts and starbases; unarmed except Klingon | medium | Romulan: no |
| Warship | best weapons, armour and shields; heavy destroyers and cruisers | medium | Romulan and Klingon Bird of Prey: yes |

| Class | Federation | Klingon | Romulan | Cardassian | Ferengi |
|---|---|---|---|---|---|
| Colony | Edward | LI'wI | D'retex | Ranol | Tomax |
| Command | Galaxy, Dreadnought | Vor'cha | D'Deridex Warbird | Galor | D'Kora Marauder |
| Raider | Miranda | May'Duj | D'ridren | Netel | Ngort, Tokorn |
| Scout | Oberth | B'rel | D'renet | Nerok | Bronta |
| Strike Cruiser | Nebula | Negh'Var | R'tan | Keldon | Ooron |
| Troop Transport | London | ChorghwI' | D'retex | Ranol | Tomax |
| Warship | Ambassador, Constellation, Galaxy-X | K'Vort, K't'inga | D'dredar, R'derex | Neterok, Telok | Goront |

- **Outpost** (p142): depot that extends range, some defence; costs one troop transport.
- **Starbase** (p142): repairs, long-range scanners, extends range, strong defence; costs one troop transport and an outpost in the sector.
- Ships upgrade automatically between turns once the tech is met, at an extra cost before use; ships under construction upgrade too (p83, p138).
- Damaged ships repair automatically, faster at outposts, starbases and shipyards and with better crews (p138-139, p148).
- Crew experience: green, regular, veteran, elite, legendary. Training reaches legendary only for Klingons; others reach it in combat (p60, p139).

### Task forces (p47-52, p57)

- A task force is one or more ships. Move by clicking it, then a sector; arrows show the path, and it cannot go beyond its maximum range.
- The **Redeploy** window moves ships between task forces in the same sector (needs two or more there).
- **Cloak** button works only if every ship can cloak; planetary scanners may still see them (p58).

### Task force orders (p58-60)

| Order | Effect |
|---|---|
| Attack System | Armed ships destroy orbital batteries and shields, then bombard; transports then invade |
| Avoid | Keeps position or course and does not engage |
| Build Outpost | A troop transport converts into an outpost; count and tech level set the time; vulnerable while building |
| Build Starbase | Same, for a starbase; needs a working outpost in the sector |
| Colonize | A colony ship becomes the colony |
| Engage | Fights any enemy met, while moving as told |
| Enter Wormhole | One turn to the other side; some wormholes are unstable and destroy all ships that enter; found only by trial; a starbase on the far side extends range |
| Intercept | Waits until a foreign ship enters a sector reachable in one turn, then moves to meet it; only in sectors you scan and control |
| Raid | Attacks an enemy system within one sector: takes trade-route credits and halts routes, takes trade goods and credits equal to the population; success depends on force size and the credits there; not for colony ships or transports |
| Scrap | Destroys the ships; in your own system you get credits |
| Terraform | Colony ships terraform a chosen planet; base rate 100 points per turn at the first colony-ship level; more and better ships are faster |
| Train Crew | Raises experience in your system with a training facility; does not fight meanwhile |

A planet must be habitable or terraformed before a colony can be set up, and before its resources or room for growth can be used (p57).

### Attacking a system (p52-53, p58)

- Needs a declared war.
- Order of events: batteries and shields, bombardment, then troops on habitable planets. Some transports are always lost in the ground fight or to batteries. Success depends on the task force's experience, tech level and size against the defences.
- Against a system an enemy has subjugated, you choose to liberate it (the inhabitants may help; it does not join you without diplomacy) or to subjugate it yourself.

## 5. Tactical combat (p62-74)

### Start

- When task forces meet in a sector, the Initiate Combat window describes the situation and offers **Hail**, **Fight** or **Auto** (p62). If everyone hails, there is no battle. Auto shows only the result.
- The screen also opens to watch two other races fight in your inhabited system; you cannot take part (p63).

### Turns

- Simultaneous tactical turns: give orders, press Turn, all resolve (p7-8, p66). The optional tactical timer pauses the strategic one.
- Task forces are regrouped into groups of the same class (p63). Click a ship to order its group; **Select Ship** orders one ship, **Select Group** goes back (p64-65).
- Choose a tactic, then click an enemy ship: that ship and all of its class are the target. Command-class ships can target a single enemy ship (p64-65).

### Orders (p64-65)

| Order | Movement | Firing range |
|---|---|---|
| Charge | approach the target | close |
| Assault | approach the target | medium |
| Strafe | fly past the target | close |
| Flyby | fly past the target | medium |
| Harry | circle the target | close |
| Circle | circle the target | long |
| Evade | evasive action, no retreat | only at enemies that come within range |
| Retreat | leave the battle | not stated |
| Ram | collision course | - |
| Open Hailing Frequencies | hail the target; the battle ends if all hail | not stated |

- Not every ship type has every tactic, and starbases have only some (p64-65). The manual does not say which.
- Hovering an order shows a diagram of the manoeuvre; success depends on the situation and on ship type, tech and experience on both sides (p65-66).
- **Cloak:** a group cloaked before combat uncloaks as soon as it is given a tactic (p64).

### Ending (p66, p74)

- With a clear winner the Turn button becomes **End**. It also ends when all sides hail, when you retreat, or as a draw after 50 turns.

### The 3D view (p67-73)

- Ships in 3D inside a sector. **Tactical** button: a mini radar sphere, green own, yellow allied, red enemy, with the current field of view outlined (p67-68).
- **Camera:** rotate up, down, left, right (buttons or arrow keys); zoom in and out (buttons or I and O); **Reset** returns to the panoramic view (p70-71).
- **Views** menu (p72): Top View (overhead), Chasing View (behind the selected ship), Reverse Angle (from its front), From Target (the enemy's viewpoint), Towards Target (the selected ship's target).
- Tab cycles all ships; < and > cycle friendly ships; [ and ] cycle enemy ships (p72).
- **Status** shows ship names, classes, hull (red) and shields (green). **Auto** lets the AI give orders (press again before Turn to take back; once a turn is run on Auto it continues to the end). **Fleets** and **Enemy** list the task forces (p73).
- **Ship statistics** on hover: name, class, current tactic, defences, crew experience, hit points, shields, phaser banks, photon torpedoes, damage control, special abilities. Enemy statistics need a scout in your group (p69).
- **Playback:** to the start, back one turn, play/stop, forward one turn, to the current turn; plays automatically when a battle is resolved (p67).
- **Tactical Events window:** a scrolling log of every action (p73-74).

## 6. Research (p114-121)

- Six fields: Biotech, Computer, Construction, Energy, Propulsion, Weapons.
- GRP (Gross Research Product) is the empire's total research from research structures; field bonuses come from special structures and member minor races (p115).
- Each field has a percentage slider with a lock; all six total 100%. It shows the current level, the level being researched and percent progress (p115-116).
- **Technology Field Database:** text for every level of each field (starting at level 0), its research cost, what it unlocks, and whether it is available or how many levels away (p117-121).
- **Object Database:** categories Research, Development, Food, Energy, Defence, Ships; description or statistics; requirements (some need several fields). Ship pictures can be rotated (p118-121).
- The manual gives no maximum level and no costs.

## 7. Diplomacy (p100-111)

- First contact happens when one side enters the other's territory, or two ships meet in a third's territory (p100). Trade routes and behaviour change how minor races see you (p34, p54).
- **Sympathy**, nine terms, best to worst: worshipful, enthusiastic, cordial, receptive, neutral, uncooperative, icy, hostile, enraged, plus a bar (p101).
- Windows: Active (treaties with text and duration), Propose, Event (history), Race Info (description; for minor races their special structures). A bottom summary lists treaty type, duration and status (p101-102, p109-111).
- Propose window buttons: **Send**, **Change Tone** (cycles the accompanying message), **Cancel** (p103-104).
- Breaking a treaty can lower sympathy or cause war, and lowers others' trust (p102-103).

### Treaties with empires (p104-105)

| Button | Meaning |
|---|---|
| Peace Treaty: Non-aggression | Recognizes each other's territory; no ships into it |
| Peace Treaty: Friendship | Same, plus trade routes |
| Peace Treaty: Affiliation | Trade routes; ships may enter and use outposts, starbases and shipyards; no combat unless an outsider is involved |
| Request | Demands credits or territory; refusal risks war |
| Gift | Pays credits or territory to raise sympathy |
| Alliance | Affiliation benefits, shared intelligence, shared victory; replaces all other treaties |
| War Pact | Partner declares war on a target (you may too); shares intelligence; leaves other treaties alone |
| Declare War | Ends all relations |

### Treaties with minor races (p106-107)

| Button | Meaning |
|---|---|
| Friendship | Trade route; makes Affiliation or Membership more likely |
| Request | A bribe to end its relationship with another empire |
| Gift | Credits to raise sympathy |
| Affiliation | Military alliance: trade, use of its shipyards for range, starbases in its sector; ends its relationship with another empire |
| Membership | It becomes yours to manage: tax, shipyard, special structure, no trade routes; ends its relationship with another empire |
| Declare War | Ends all relations |

- Friendship, Affiliation and Membership cannot be offered to a minor race already affiliated with or a member of another empire. No diplomacy with a subjugated race (p106-107).

### Terms (p107-109)

Credit Payment (the only term you can change with a minor race), Frequency (Immediately or Per Turn), Territory (Yes/No), Duration (25, 50 or 100 turns, or Indefinite; Alliance is always Indefinite), Enemy (one empire, for War Pact or bribe), Declare War (Yes/No, War Pact).

## 8. Intelligence and sabotage (p90-97)

- Intel Strength is the intelligence points from active defence structures. Percentage bonuses from special structures and member minor races: Int Security, Espionage, Sabotage, Economy Dept., Science Dept., Military Dept. (p91).
- **Internal Security** slider takes points away from attack. Each known empire has an **Espionage** and a **Sabotage** slider with a lock and percentage (p92-94).
- **Agent Specialty** per target: General, Economy, Science, Military. Training takes several turns (p94).

| Specialty | Espionage reports | Sabotage attacks |
|---|---|---|
| General | everything, including diplomacy and morale | everything, including diplomacy and morale |
| Economy | economic events | credits, trade and economic structures |
| Science | copies research; tech levels and research direction | destroys or steals research; science structures |
| Military | ship and planetary defence strength, enemy intelligence work | ship construction, intelligence and defence structures; damages, destroys or steals ships |

- Sabotage can also affect population, diplomatic relations, intelligence and starbases (p93).
- After an especially damaging act, a **Frame** box asks which other empire to blame (p96).
- **Report** window: the last 30 reports with age, source, department, target and place; includes attacks on you, tips from allies and allies' actions (p95).
- **Empire Status** window: bars for Economic, Science, Military, Minor Race (number allied), System (dilithium systems and total) and Morale (unrest); unknown values are dark (p96-97).

## 9. Random events (p35-36)

- Can raise or lower a system's population, destroy structures, improve or harm relations, add or take credits, or block warp travel or trade income for a while. Examples: the Crystalline Entity and the Borg.
- Higher difficulty makes them more frequent and severe.
- Separate from morale events (riots, rebellion, booms, p17).

## 10. Victory (p10-11, p36-37, p124)

- **Domination:** 60% of the population and of inhabited systems; with an ally, 75% between you. Eliminating all other empires also wins.
- **Vendetta:** eliminate your two mortal enemies (table in section 1).
- **Team Play** (multiplayer): teams start allied; a team needs 75%.
- After winning you may continue playing.
- Alliance partners can share a victory (p105).
- No turn limit is mentioned. A score exists for the Hall of Fame (p29); its formula is not given.

## 11. AI and difficulty

- The AI runs the other empires and all minor races, each empire following its own philosophy (p6, p32).
- Difficulty (p35): at Simple, random events are rare and mild and AI empires have little credit, population and morale; toward Impossible, events are frequent and severe and AI empires have high morale and much credit.
- Auto-resolve and the combat Auto button let the AI fight for you (p62, p73); the Build button lets it run a build queue (p87).

## Differences from docs/rules.md

Kind: **(a)** a name or interface change that only follows the manual. **(b)** a rule change that needs the owner's yes. "Keep" rows need nothing. Numbers that come from BotF2 data stay where the manual is silent. `docs/rules.md` was re-read after the Phase 1 merge. `docs/battles.md` treats Harry and Circle, and Strafe and Flyby, as single orders; the manual has four separate orders.

### Combat

| Topic | 1999 manual | Our rules now | Proposed change |
|---|---|---|---|
| Order count and names | Charge, Assault, Strafe, Flyby, Harry, Circle, Evade, Retreat, Ram, Open Hailing Frequencies (10) | Engage, Strafe, Harry, Assault, Evade, Retreat, Ram, Hail (8) | (a) Rename Engage to Charge and Hail to Open Hailing Frequencies. (b) Add Flyby and Circle |
| Range per order | Three pairs: approach (Charge close, Assault medium), pass (Strafe close, Flyby medium), circle (Harry close, Circle long) | Strafe doubles as "Flyby"; Harry doubles as "Circle" and holds Medium | (b) Set each order's range as in the manual; it fits our three bands |
| Assault | Approach and fire at medium range | Attacks stations and batteries only | (b) Make Assault a medium-range attack on any target |
| Targeting | Pick an enemy ship, which targets its whole class; command ships can pick one ship | Pick a target group, or automatic | (b) Add single-ship targeting for command groups |
| Groups and single ships | One group per ship class; single ships can get their own orders | Up to 5 role groups, one order each | (b) Group by class; allow ordering one ship |
| Order limits | Not every class or starbase has every tactic (which is not stated) | Support and stations limited | Manual silent on the list, keep |
| Cloak in battle | A cloaked group uncloaks when given a tactic | Untargetable until it fires; first shot ×1.5 | (b) Follow the manual, or keep ours as a deliberate change |
| Before battle | Hail, Fight, Auto; all must hail to call it off | Forecast, then fight or auto; Hail only as a round order | (a) Offer Hail, Fight, Auto before round 1 |
| Forecast, luck swing, range bands, hit formulas | None | Ours | Manual silent, keep |
| Turns and draw | Simultaneous; draw after 50 | Same | Keep |
| Watching others | Watch two races fight in your system | Not stated | (a) Add a watch-only battle view |
| View | 3D, rotate and zoom, radar sphere | 2D range rings; 3D later | (b) When to build 3D (owner's question; a 3D mock now exists) |
| Camera views | Top View, Chasing View, Reverse Angle, From Target, Towards Target, Reset | None | (a) Use these in the 3D view |
| Battle panels | Ship statistics (enemy needs a scout), Status, Auto, Fleets, Enemy, Playback, events log | Group cards, ship list, Step, Resolve | (a) Add Auto, Playback, events log, status overlay. (b) Hide enemy statistics without a scout |
| Keys | Arrows, I, O, Tab, < >, [ ] | 1-5, order letters, Space, R | (a) Add the manual's keys; keep ours |

### Galaxy, ships and fleets

| Topic | 1999 manual | Our rules now | Proposed change |
|---|---|---|---|
| Galaxy shape | Irregular (default), Elliptical, Ring, Spiral | Plain rectangle | (b) Add the four shapes to map generation |
| Galaxy size | Small, Medium (default), Large; sizes not given | Same names, our sector counts | Keep |
| Minor races option | None, Few, Some, Many (default) | Up to 30 | (a) Use the four names; counts per setting are ours |
| Term for a fleet | task force; Redeploy window | fleet | (a) Say "task force" and "Redeploy" |
| Orders | Attack System, Avoid, Build Outpost, Build Starbase, Colonize, Engage, Enter Wormhole, Intercept, Raid, Scrap, Terraform, Train Crew, plus click-to-move and Cloak | Move, Patrol, Explore, Colonize, Build Station, Raid, Escort, Invade/Bombard, Survey, Cloak, Decloak | (a) Rename Invade/Bombard to Attack System; split Build Station into Outpost and Starbase. (b) Add the missing orders; decide whether to keep Patrol, Explore, Escort, Survey |
| Terraforming | Needed before colonizing poor planets | None | (b) Add terraforming |
| Wormholes | Some are unstable and destroy ships | Linked pairs | (b) Add unstable wormholes |
| Who builds stations | Troop transports, used up | Construction ship | (b) Use transports and drop the construction role |
| Ship types | 7 classes plus Outpost, Starbase | 11 BotF2 roles | (a) Show the 7 class names by mapping roles. (b) Removing roles |
| Ship class names | Per-empire list in section 4 | BotF2 names | (a) Check names against the list |
| Range | Set by ship class (short, medium, long); shipyards, outposts and starbases extend it | One range per empire, raised by Propulsion | (b) Range per class |
| Range overlay colours | green, yellow, red | Not stated | (a) Use them, with line styles so color is not the only cue |
| Ship upgrades | Automatic, with an extra cost | Upgrades obsolete old designs | (b) Auto-upgrade existing ships |
| Repair | Automatic, faster at bases and with experience | Not stated | (b) Add this rule |
| Experience | green to legendary; Train Crew; only Klingons train to legendary | Same ranks, from battle only | (b) Comes with Train Crew |
| Raid | Steals credits and trade goods from a system within one sector | Blocks routes in the sector | (b) Add theft and the one-sector reach |
| Fleet limits | None mentioned | 12 ships, 24 fleets | Manual silent, keep (spec) |

### Economy and morale

| Topic | 1999 manual | Our rules now | Proposed change |
|---|---|---|---|
| Morale names | Eight: fanatic, loyal, pleased, content, apathetic, disgruntled, defiant, rebellious | Nine BotF2 labels, adds Devoted | (b) Drop Devoted and merge its band. `spec-changes.md` already says eight levels, so this mainly needs confirming |
| Morale effects | Riots, rebellion, construction boom, economic boom; countermeasures can be built | Output bonus or penalty, revolt | (b) Add riots, booms and countermeasures |
| Buy price | One credit per remaining industry unit | Cost ×2, scaled by progress | (b) 1 credit per unit (needs a balance test) |
| Ship upkeep | Population supports some ships free; the rest costs credits | Every ship and building costs credits | (b) Add free support from population |
| Idle industry | Trade goods, the default item, for credits (rate not given) | Unused points are lost | (b) Add Trade Goods |
| Dilithium | One refinery per ship under construction each turn | Needs a dilithium bonus or a route to one | (b) Refinery count limits how many yards build at once |
| Upgrades and scrap | Pay the difference per structure; scrap gives a partial refund | BotF2 build cost per facility; scrap not stated | (b) Pay the difference; add scrap refund |
| Auto build | Build button hands the queue to the AI | Governor with a focus | (a) Label the switch like the manual; keep focuses |
| Basic structure names | Per-empire names in section 3 | BotF2 names | (a) Check the labels against the table |
| Trade requirement | Friendship treaty; Ferengi need none | Trade treaty (Trade Pact) | (b) Friendship gives trade; Ferengi exempt |
| Trade effect and limits | Receiver warms to exporter; player places routes; one per destination | Not stated | (b) Add the sympathy effect and the limit |
| Growth, tax, output numbers | Not given | BotF2 / tuned | Manual silent, keep |

### Research, diplomacy, intelligence

| Topic | 1999 manual | Our rules now | Proposed change |
|---|---|---|---|
| Field names | Biotech, Computer | BioTech, Computers | (a) Use Biotech and Computer |
| Research screen | Locks on sliders, Field Database, Object Database | Sliders | (a) Add locks and the two databases |
| Levels and costs | Not given | 0-12, BotF2 | Manual silent, keep |
| Start levels | Beginning, Early, Developed, Expanded, Advanced (tech 1, 2, 3, 5, 8), per empire, with extra systems, ships and credits | Early, Developed, Sophisticated, Advanced, Supreme (1, 2, 4, 7, 10) | (a) Names. (b) Levels, starting assets and per-empire choice |
| Sympathy words | Nine: worshipful to enraged | Six BotF2 RegardLevels | (a) Show the nine words over our 0-1,000 scale |
| Empire treaty types | Non-aggression, Friendship, Affiliation, Request, Gift, Alliance, War Pact, Declare War | Non-Aggression, Open Borders, Trade Pact, Research Pact, Defensive Alliance, Full Alliance, Affiliation, Membership, Cease Fire, War Pact, gifts, demands, war | (a) Demand becomes Request. (b) Remove Open Borders, Trade Pact, Research Pact, Defensive Alliance; one Alliance |
| Border access | Only from Affiliation up | From Friendship | (b) Move to Affiliation |
| Ending a war | Not described | Cease Fire | Manual silent, keep |
| Minor treaties | Friendship, Request, Gift, Affiliation, Membership, Declare War; a rival's affiliation blocks them | Friendship, Affiliation, Membership, Subjugated, gifts, bribes | (a) Call the bribe "Request". (b) Add exclusivity, and Affiliation/Membership breaking rival ties |
| Membership requirement | Depends on sympathy and terms | Allied regard plus Affiliation | Manual silent on a threshold, keep |
| Terms | Credit Payment (once or Per Turn), Territory, Duration 25/50/100/Indefinite, Enemy, Declare War | Fixed turns or forever | (b) Add these terms |
| Change Tone | Message tone can be changed | None | (a) Add; the manual does not say it affects acceptance |
| Intelligence split | Security; Espionage and Sabotage per empire, with locks | Security; Espionage or Sabotage per rival | (a) Names and locks. (b) Two sliders per rival |
| Agent specialties | General, Economy, Science, Military, with training delay; department bonuses | None | (b) Add |
| Intelligence effects | Also copies research, reports on rivals, attacks population, diplomacy, ships, starbases | Steals research, credits, map; damages facilities, shields, morale, unrest | (b) Add the manual's targets |
| Framing | Blame another empire | Failed attempts can be traced | (b) Add Frame |
| Reports and status | Last 30 reports; six-bar Empire Status | Not stated | (a) Add both screens |
| Odds | Not given | Ours | Manual silent, keep |

### Invasion, events, victory, setup, interface

| Topic | 1999 manual | Our rules now | Proposed change |
|---|---|---|---|
| Liberation | Choose liberate or subjugate for a subjugated system; Federation bonus | Not stated | (b) Add |
| Transport losses | Some are always lost | Not stated | (b) Add, or keep ours |
| Random events | On/Off; scale with difficulty; include travel and trade blocks, Borg, Crystalline Entity | From turn 20; Phase 1 added 10 original events (`packages/data/events.json`) | (a) Add the On/Off option. (b) Scale by difficulty; add the manual's kinds of event |
| Victory | Domination (60% of population and systems, 75% allied, or elimination), Vendetta, Team Play; may keep playing | Conquest (60% population for 10 turns), Alliance, Score at turn 400, Surrender | (b) This can settle the open endgame question: Domination (default) and Vendetta. Decide whether to keep the score limit and surrender to force an end. Team Play only with multiplayer |
| Empire traits | Section 1 table | Own percentages, such as Federation intel −15% | (b) Align: minor-race and treaty bonus, liberation bonus, Klingon ground combat and armed support ships, Ferengi treaty-free trade, Cardassian subjugation output |
| Difficulty | Simple, Easy, Normal, Hard, Impossible; changes AI credits, population, morale and events | Bonus shown at setup; levels not named | (a) Use the five names. (b) The AI bonuses |
| Multiplayer and timers | Up to 5 players; two turn timers | Single player | (b) Out of scope unless the owner wants it |
| Save slots | 12 manual slots, autosave on by default | 3 autosave slots; export and import | (a) Offer 12 named slots |
| Extras | Hall of Fame, Retire with Power Graph, four tutorials, First Contact window | A tutorial (plan phase 6) | (a) Add them |
| Screens | Main Galactic, Solar System, Intelligence, Diplomacy, Technology, Tactical Combat, Main Menu, Summary | Map, System, Empire overview, Research, Fleets, Diplomacy, Intelligence, Turn report, Battle (`design.md`) | (a) Use the manual's names; Empire overview and Turn report become Summary's Systems and Events |
| Map modes | Map, Military, Events, Economic, Overlay and nine layers | Not stated | (a) Add them |
| Empire colours | Federation blue, Klingon red, Romulan green, Cardassian purple, Ferengi yellow, others orange | Accent per empire, colours not listed | (a) Use these, keeping insignias |
| Right-click menu and F1-F5 | Marker window, function keys | Shortcuts unspecified | (a) Add on computer; a screen switcher on touch |

## Mocks compared with the manual

Based on the screenshots in `docs/mocks/png/`, `docs/mocks/modern/png/` and `docs/mocks/battle3d/png/`, plus `battle3d/index.html` and `sim.js`. The 3D mock was not run live for this comparison. "3D" is that mock; "flow" is the `combat-*` set; "old" is the `battle-*` set. Changes that alter a rule, not just the mock, are marked **(rule)**.

### Battle

| Part | 1999 manual | What our mocks show | Match? | Change to the mock |
|---|---|---|---|---|
| How combat starts | Initiate Combat window with a description | Flow "Contact at Antares": both fleets, forecast. 3D starts already in battle | Partly | Call it Initiate Combat; open the 3D mock from it |
| Pre-battle choice | Hail, Fight, Auto | Fight, Auto-resolve, Retreat before battle. No Hail | No | Buttons Hail, Fight, Auto. Drop "Retreat before battle" (**rule** if wanted) |
| Manual or automatic | A game option, Tactical Combat: Manual / Automatic, default Manual; Auto button in battle that can be taken back before Turn | "Remember: auto-resolve if over 80% win"; Settings "Battles: Ask / Auto"; "Resolve" button | Partly | Name the setting Tactical Combat: Manual / Automatic; add an Auto toggle in battle; drop the 80% tick box |
| Watching | Watch other races fight in your system | None | No | Add a watch-only state with no order buttons |
| 3D view | 3D ships in a sector | 3D: ships on a flat disc with range rings and a planet. Flow and old: 2D | Partly | Make 3D the main battle view if the owner agrees; keep 2D as a fallback or radar |
| Camera: rotate and zoom | Four rotate buttons or arrows; zoom buttons or I/O; Reset | 3D: drag and pinch only; tilt is limited; no Reset, no keys | Partly | Keep drag and pinch; add Reset, arrows, I and O |
| Camera: views | Views menu: Top View, Chasing View, Reverse Angle, From Target, Towards Target | 3D: Top, Cine (slow auto-orbit), Follow | No | A Views button with the five names. Top maps to Top View; Follow becomes Chasing View; Cine becomes the Reset panorama without auto-orbit |
| Camera: ship cycling | Tab, < >, [ ] | None | No | Add keys, and previous/next ship buttons on touch |
| Radar | Tactical button, mini sphere: green own, yellow allied, red enemy | None | No | Add the Tactical toggle and radar, with shape cues as well as color |
| Selecting ships | Click a ship: its class group; Select Ship / Select Group | 3D: tap a ship, label or card to select a role group. No single ship. Desktop full lists ships but they take no orders | Partly | Add Select Ship and Select Group; name groups by class ("Constitution ×4") |
| Order list | Ten tactics (section 5) | Eight: Engage, Strafe, Harry, Assault, Evade, Retreat, Ram, Hail, in all three sets | No | Buttons Charge, Assault, Strafe, Flyby, Harry, Circle, Evade, Retreat, Ram, Open Hailing Frequencies, each with its range. **(rule)** |
| Order meaning | Assault is medium-range fire; Harry circles close; Circle circles long | "Assault: hit stations first"; "Harry: holds Medium" | No | New hint text to match section 5. **(rule)** |
| Which orders show | Only those the group may use | 3D offers all eight to Support, against our own rules; flow greys out Assault | Partly | List only allowed orders |
| Order help | A diagram of the manoeuvre | Flow order sheet: text plus "Strong vs Engage (59%)" | Partly | Replace the win percentages with a small diagram |
| Giving orders | Tactic first, then an enemy ship | Order and target in either order; an automatic target if none | Close | Keep; after picking a tactic, prompt "choose target" |
| Targeting by class | Target ship and its class; command ships can single out one | Target a role group; no single-ship targeting | Partly | Target by class; let command groups pick one ship (**rule**) |
| Cloak button | On the galaxy map, only if all ships can cloak; a cloaked group uncloaks when given a tactic | Fleet screen: Cloak order, disabled "Cannot cloak" (matches). Flow cloak/decloak: unknown blips, ×1.5 decloak strike. 3D: no cloak | Partly | Keep the map button. Cloak screens follow our rules, not the manual: change if the owner takes the manual's rule (**rule**) |
| Turn structure | Give orders, press Turn, all resolve; End when done; optional timer | Step, Play, Resolve, 1×/2×, "End" (skip), "Change orders" | Partly | Main button Turn; it becomes End at the finish. Play and skip become Auto and Playback |
| Events log | Tactical Events window | Logs in 3D and flow | Yes | Name it Tactical Events |
| Status and statistics | Status overlay; hover statistics; enemy only with a scout; Fleets and Enemy lists | Hull and shield bars; full enemy hull, shields and experience always shown | Partly | Add Status toggle, ship statistics card, Fleets and Enemy lists; hide enemy detail without a scout (**rule**) |
| Retreat | A tactic; retreat all to leave | Flow: round counter, Cancel retreat, Retreat all | Yes | Keep. The counter is our timing rule |
| Hail in battle | All participants must hail | Flow: ceasefire screen with "Propose Cease Fire". 3D: enemy never hails, so it cannot succeed | Partly | Rename the order; make the 3D stand-in able to accept |
| End of battle | Clear winner, all hail, retreat, or draw at 50; End button | Victory, Defeat, note on Draw; 3D dialog "Fight again" | Close | End button in 3D too; drop "Fight again" from the game screen |
| Replay | Playback: to start, back turn, play/stop, forward turn, to current; plays at resolution | "View replay" button only | Partly | Call it Playback and show the five controls |
| Results extras | Not described | Experience ranks, morale change, repair "draft idea" | Manual silent | Keep. Repair is in the manual (automatic), so the panel can stay once the rule is added (**rule**) |
| Invasion and bombardment | Attack System order on the map: batteries and shields, bombard, then troops; some transports lost; liberate or subjugate | Orbit screen: Invade, Bombard again, Leave orbit, landing forecast | Partly (no screen is described) | Title it Attack System; add the liberate/subjugate question; show transport losses. Keep the screen; the step-by-step choice is ours |

### Things our mocks show that the 1999 game did not have

| Item | Recommendation |
|---|---|
| Hail | The 1999 game did have it, as Hail before battle and Open Hailing Frequencies in battle. Keep, and add the pre-battle button |
| Long, Medium, Close rings | Keep: they make range readable on a phone and match the manual's close, medium and long. In 3D make them faint and optional. Replacing free movement is a change the owner should confirm |
| Forecast and likely losses | Keep as a modern addition, with an off switch. It must not reveal what a scout would be needed to see |
| Order presets (Aggressive, Balanced, Cautious, Hit and run) | Drop: Auto covers the need |
| Per-order win percentages | Drop |
| Retreat before battle | Drop |
| "Auto-resolve if likely to win" | Drop in favor of the Manual/Automatic option |
| Floating damage numbers, 1×/2× speed, reduced motion, large touch buttons | Keep: interface only |
| Draft repair and salvage panel | Keep repair only |

### Other screens

| Screen | 1999 manual | Our mock | Change |
|---|---|---|---|
| New game | Configuration screen then Empire Selection; all options in section 1 | One screen: empire, map size, starting tech, minor race count, Easy/Normal/Hard, "AI gets no bonuses" | Add shape, Random Events, Tactical Combat, Victory Conditions; Civilization Level names per empire; Minor Races None to Many; five difficulties. The bonus note must change if AI bonuses are adopted |
| Galaxy map | Map, Military, Events, Economic, Overlay; Turn and Summary buttons; Empire Info with dilithium; coloured system names; range outlines | Grid, territory, fleet counts, End turn, top tabs; modern adds trade routes and trails | Add the five map buttons and layers, dilithium and event count, system name colours, orange for minors and uninhabited, range outlines |
| Empire skins (modern) | Federation blue, Klingon red, Romulan green, Cardassian purple, Ferengi yellow | Cardassian amber and brown; others close | Make Cardassian territory and names purple |
| System | Solar System screen: Production, Energy, Build List, Shipbuilding, Structures; labour pool; battery slider; Buy and Build | One panel: planets, workers with +/-, queue, buildings, governor | Add the five section names, Trade Goods as default item, Build (auto) button, battery slider, scrap, terraform letters |
| Research | Technology screen: sliders with locks, two databases | Six cards with sliders; "Split evenly", "Focus one field" | Rename to Technology; add locks, Field Database, Object Database; Biotech and Computer |
| Fleet | Task Force panel, Orders menu, Redeploy | "1st Fleet" with our ten orders | Say task force; use the manual's order list (**rule** for new orders); add Redeploy |
| Diplomacy | Active, Propose, Event, Race Info; sympathy words and bar; Send, Change Tone, Cancel; terms | Regard number and scale, Why, Their aims, eight proposals, Path to Membership | Add the four tabs and nine words; six treaty buttons per race type and terms (**rule**); keep Why as the Event view and aims as an extra |
| Intelligence | Internal Security; two sliders with locks per empire; Agent Specialty; Report; Empire Status | One slider plus Espionage/Sabotage switch, a target menu, success odds, recent reports | Two sliders with locks, Agent Specialty (**rule**), Report and Empire Status tabs; keep odds as an extra |
| End turn check | Turn button only | List of items needing a decision | Keep as a modern addition |
| Turn report and digest | Summary (Events, Relationships, Systems) and the map's Events mode | Report list; story cards and map replay | Call it Summary with those three tabs; put event icons on the map; keep cards as optional |
| Saves and settings | 12 save slots, Autosave, Tool Tips, four volume sliders, Hall of Fame, Retire | 3 autosaves, 1 manual, export/import, battles, text size; modern sound and haptics | Add named slots, Options names (Tactical Combat, Random Events, Autosave), four volume sliders; keep export and accessibility |
| Missing screens | Main Menu, First Contact window, Redeployment, Hall of Fame, Power Graph | None | Mock the First Contact window and Main Menu first |
