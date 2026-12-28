# Ship class names by era: research and proposal

Status: proposal, waiting for the owner. Nothing in the game has changed.

The owner wants each era to bring new ships, to start with them, and to name each for its era.

## Where things stand
- Screens use the manual's names (`classNames` in `packages/data/rules.json`, rules section 6): one name per ship type at every level, so an improved model looks like the old one.
- The game data (BotF2) already has a different class name for almost every model (Hermes, Daedalus, Excelsior, Galaxy), which the screens do not use.
- A new game starts with two scouts and a colony ship of the oldest model (Advanced adds the oldest frigate).

## Eras
The show periods are our reading of the five Civilization Levels: Beginning (tech 1) as the 2150s, Early (2) the 2260s, Developed (3) the 2280s, Expanded (5) the 2340s, Advanced (8) the 2360s. Levels above 8 are reached only by research (the 2370s).

## Proposed names
`*` a web search supported the name and rough date. `~` on screen or in reference works as far as I know, not checked. `+` from the game data or made up, to fill a gap.

| Federation | Beginning | Early | Developed | Expanded | Advanced |
|---|---|---|---|---|---|
| Scout | Hermes + | Antares ~ | Oberth ~ | Soyuz ~ | Nova ~ |
| Escort | - | Saladin ~ | Miranda * | Constellation * | New Orleans ~ |
| Warship | NX * | Constitution * | Excelsior * | Ambassador * | Galaxy * |
| Strike | - | - | - | - | Nebula ~ |
| Colony | Conestoga ~ | DY-500 + | Sydney + | Edwards + | Olympic ~ |
| Transport | Y-class ~ | Ptolemy ~ | Sydney ~ | London + | Yorkshire + |

| Klingon | Beginning | Early | Developed | Expanded | Advanced |
|---|---|---|---|---|---|
| Scout | R'Kuf + | K3 + | B'rel * | B'rel * | B'rel * |
| Escort | - | Raptor ~ | Scorpion + | K'Vort * | Fek'lhr + |
| Warship | D5 ~ | D7 * | K't'inga * | K't'inga * | Vor'cha * |
| Strike | - | - | - | - | D12 ~ |

| Romulan | Beginning | Early | Developed | Expanded | Advanced |
|---|---|---|---|---|---|
| Scout | R'Mor + | T'Varo ~ | R'Mor II + | D'Kor + | R'Kovar + |
| Escort | - | T'Liss ~ | D'Raniden + | D'Rutura + | D'Rutura + |
| Warship | Drone ship ~ | Bird-of-Prey ~ | D7 (Romulan) ~ | D'Renedex + | D'Deridex * |
| Strike | - | - | - | - | R'Tan + |

| Cardassian | Beginning | Early | Developed | Expanded | Advanced |
|---|---|---|---|---|---|
| Scout | Drexoran + | Drexoran + | Komax + | Komax + | Hideki * |
| Escort | - | Trager + | Trager + | Konar + | Konar + |
| Warship | - | Kraxon + | Tekoran + | Kirol + | Galor * |
| Strike | - | - | - | - | Keldon * |

Ferengi: only the D'Kora Marauder is from the shows (Advanced flagship). Keep Ngort and Tokorn for earlier warships.

Colony ships and transports of the other empires keep the game data's names: the shows give almost nothing to use.

Dates that do not fit neatly: the Nova and Olympic belong to the 2370s, and the searches gave no firm dates for Klingon or Romulan ships of the 2150s.

## What building this would change (needs the owner's approval)
1. **Names:** one per model, replacing the manual's one per type (rules section 6).
2. **Starting fleet:** the newest model of each type the era allows, with the era's warship added at every level (rules section 15 gives an extra ship only at Advanced).
3. **What each era unlocks:** today nothing but scouts, colony ships and transports exist at Beginning, and Developed adds only a cruiser over Early. To give every era new ships, the models' tech requirements must move. That changes balance, so the computer-only test games must be rerun.

## Sources
- https://shiporama.org/starfleet-ship-classes/
- https://memory-alpha.fandom.com/wiki/Federation_starship_classes
- https://en.wikipedia.org/wiki/Klingon_starships
- https://ex-astris-scientia.org/schematics/klingon_ships.htm
- https://ex-astris-scientia.org/schematics/romulan_ships.htm
- https://ex-astris-scientia.org/schematics/cardassian_ships.htm
- https://memory-alpha.fandom.com/wiki/Star_Trek:_The_Next_Generation_-_Birth_of_the_Federation
