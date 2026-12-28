# Ship class names by era: research and proposal

Status: built. `rules.md` section 6 has the lineup in the game; this file records the research behind it. Where the build differs: Ulat, B'Rel raider, Scorpion and Qang reuse models that the plan below would have left without a place, and the Romulan D'Renedex is a new model while R'Derex became the D'Deridex.

The owner wants each era to bring new ships, to start with them, and to name each for its era.

## Where things stand
- Screens use the manual's names (`classNames` in `packages/data/rules.json`, rules section 6): one name per ship type at every level, so an improved model looks like the old one.
- The game data (BotF2) already has a different class name for almost every model (Hermes, Daedalus, Excelsior, Galaxy), which the screens do not use.
- A new game starts with two scouts and a colony ship of the oldest model (Advanced adds the oldest frigate).

## Eras
The show periods are our reading of the five Civilization Levels: Beginning (tech 1) as the 2150s, Early (2) the 2260s, Developed (3) the 2280s, Expanded (5) the 2340s, Advanced (8) the 2360s. Levels above 8 are reached only by research (the 2370s).

## The plan, ship by ship
Each cell says where the ship comes from:
- **R** an existing model, renamed. **M** an existing model, renamed and unlocked at this era instead of its present tech level (shown). **N** a new model.
- `*` a web search supports the name; `~` from the shows or reference works as far as I know, not checked; `+` from the game data; `!` invented by me.

A new model takes statistics halfway between its neighbours in the same line (or the neighbour's, plus or minus a step, at an end), uses the neighbour's picture, and is added to the end of the data so old saves still load.

Eras and tech levels: Beginning 1, Early 2, Developed 3, Expanded 5, Advanced 8.

### Federation
| Type | Beginning | Early | Developed | Expanded | Advanced | Later, by research |
|---|---|---|---|---|---|---|
| Scout | Hermes R+ | Antares N~ | Oberth N~ | Soyuz M~ (6) | Nova N~ | Sabre |
| Escort | - | Saladin M~ (2) | Miranda M* (4) | Constellation R* | New Orleans R~ | Steamrunner, Defiant |
| Warship | NX M* (2) | Constitution M* (3) | Excelsior M* (5) | Ambassador M* (7) | Intrepid M~ (11) | Prometheus |
| Strike | - | - | - | - | Nebula M~ (6) | Akira |
| Command | - | - | - | - | Galaxy M* (7) | Galaxy-X, Sovereign |
| Colony | Conestoga R* | DY-500 N~ | Deneva N! | Edwards R+ | Olympic N~ | Quebec |
| Transport | Y-class M* (1) | Antares freighter N~ | Ptolemy N~ | London R+ | Sydney N~ | Yorkshire |

### Klingon
| Type | Beginning | Early | Developed | Expanded | Advanced | Later |
|---|---|---|---|---|---|---|
| Scout | Raptor R* | R'Kuf N+ | K3 M+ (4) | K3 refit N! | B'Rel M* (7) | - |
| Escort | - | Scorpion M+ (4) | B'Rel strike N* | Fek'lhr M+ (8) | K'Vort M* (9) | Fireblade |
| Warship | D5 M~ (2) | D7 M* (3) | K't'inga M* (5) | K't'inga refit M! (7) | Vor'cha M* (10) | - |
| Strike | - | - | - | - | D12 R~ | Qang N! |
| Command | - | - | - | - | Vor'cha flagship M* (5) | Negh'Var |
| Colony | M'Char R+ | Qo'taj N! | LI'wI' M+ (7) | toDuj N! | ghobchuq N! | - |
| Transport | Vor'Chang R+ | Toron N! | Gavroh N! | CharghwI' R+ | ChorghwI' N+ | K'Toch |

### Romulan
| Type | Beginning | Early | Developed | Expanded | Advanced | Later |
|---|---|---|---|---|---|---|
| Scout | R'Mor R+ | Vas Hatham N~ | R'Mor II N! | D'Kor M+ (6) | Science class N* | R'Kovar |
| Escort | - | D'Lokra R+ | D'Raniden M+ (5) | T'Varo N* | D'Rutura R+ | D'Xokra |
| Warship | T'Liss M* (2) | Bird-of-Prey M~ (4) | D7 (Romulan) N* | D'Renedex M+ (7) | D'Deridex M* (10) | D'Bora |
| Strike | - | - | - | - | R'Tan R+ | D'Drexon, D'Idricon |
| Command | - | - | - | - | D'Deridex flagship M* (5) | Norexan, Valdore |
| Colony | D'Trexor R+ | D'Vaen N! | D'Saren N! | D'Retex R+ | D'Lirus N! | D'Vetor |
| Transport | R'Deminor R+ | R'Kaveth N! | R'Tovan N! | R'Daran R+ | R'Selan N! | R'Jol |

### Cardassian
The shows give nothing before the 2360s, so only Galor, Keldon and Hideki are theirs.

| Type | Beginning | Early | Developed | Expanded | Advanced | Later |
|---|---|---|---|---|---|---|
| Scout | Drexoran R+ | Selek N! | Vetar N! | Komax R+ | Hideki M* (5) | Tra'Kor |
| Escort | - | Trager R+ | Akril N! | Ulat N! | Konar R+ | Jurdek |
| Warship | Kraxon M+ (2) | Tekoran M+ (5) | Kirol M+ (8) | Rakal N! | Galor M* (10) | - |
| Strike | - | - | - | - | Irkon R+ | Keldon |
| Command | - | - | - | - | Monak R+ | Koronak, Ranor |
| Colony | Kureal R+ | Orias N! | Athra N! | Ranol R+ | Dorvan N! | Kornal |
| Transport | Ravinok R+ | Groumall N* | Lakar N! | Toran R+ | Vetta N! | Bok'Nor |

### Ferengi
Only the D'Kora is from the shows. Ferengi share the Cardassian hulls for scouts, colony ships and transports in the game data; they get their own names.

| Type | Beginning | Early | Developed | Expanded | Advanced |
|---|---|---|---|---|---|
| Scout | Bront R! | Nagus N! | Latinum N! | Zek N! | Gint N! |
| Warship | Ngort M+ (2) | Goront N+ | Ooron N+ | Tokorn R+ | D'Kora R* |
| Colony | Tomax R+ | Lek N! | Sluggo N! | Vessel of Acquisition N! | Marab N! |
| Transport | Frin R! | Daimon N! | Krax N! | Gral N! | Prax N! |

## Starting fleet
Two scouts, one colony ship and one warship, all of the era's row, at every level. Advanced adds an escort, as its "extra starship".

## Changes to my first proposal
- Galaxy is a command ship in the game, so the Federation's Advanced warship is now the Intrepid.
- The Raptor is a scout in Enterprise, so it moved to the Klingon Beginning scout.
- A search places the T'Liss in the 22nd century, so it replaces the unnamed drone ship.

## Sources
- https://shiporama.org/starfleet-ship-classes/
- https://memory-alpha.fandom.com/wiki/Federation_starship_classes
- https://en.wikipedia.org/wiki/Klingon_starships
- https://ex-astris-scientia.org/schematics/klingon_ships.htm
- https://ex-astris-scientia.org/schematics/romulan_ships.htm
- https://ex-astris-scientia.org/schematics/cardassian_ships.htm
- https://memory-alpha.fandom.com/wiki/Star_Trek:_The_Next_Generation_-_Birth_of_the_Federation
- https://memory-beta.fandom.com/wiki/T'Liss_class
- https://memory-beta.fandom.com/wiki/T'varo_class
- https://memory-alpha.fandom.com/wiki/D'Kora_class
- https://memory-beta.fandom.com/wiki/Raptor_class_(Klingon)
