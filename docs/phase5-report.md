# Phase 5 report

## Built

- **Diplomacy:** empires and minor races with sympathy word and bar, trust and every logged cause; Active, Propose, Event and Race Info; the treaties and terms of rules section 9; Send, Change Tone, Cancel. Leaders show their aims and say why they refused. **Declare war** is its own button, asks first, and can be taken back until the turn ends.
- **First Contact** and **minor race** screens: home system, description, special structures, the road to Membership. On the canon map, the well-known races not yet met are listed.
- **Intelligence:** Internal Security, two sliders with locks per rival, Agent Specialty, success chance, frame, Report, Empire Status.
- **Summary:** Events, Relationships, Systems.
- **Endgame:** result, score, Power Graph, Keep playing, Retire, Hall of Fame. Domination, Vendetta and the turn limit were already in the engine.
- The briefing, Standing screen, End Turn list and first steps point to the new screens.
- **Practice:** ready-made Diplomacy, Intelligence and ending games, never saved.

## Checks

| Check | Result |
|---|---|
| Type check, 120 unit tests | Pass |
| A game saved by the previous version loads and plays on to the same next turn | Pass |
| 100 AI-only games to turn 300 | Pass: no crashes or invariant failures |
| Speed gate, Large seeds 1-3 (full caps, with refill, normal) | Pass |
| 500-turn soak: save at most 1 MB | Pass: about 40 KB |
| 500-turn soak: memory growth turn 100 to 500 at most 5% | **Not met.** The soak tool measures 8% (11% with refill). The previous version measures the same. Without the tool's own records: 3.6% (6.5% with refill). The game state is about 1 MB and does not grow |
| New screens by touch, iPhone 13 and iPad Pro 11, both orientations | Pass (Chromium emulation) |
| Other browser tests | Pass. "50 AI-only turns, Large, computer" failed once on a single 84 ms task (limit 50 ms); 3 reruns gave one 61 ms task. The previous version also had one over-limit task (56 ms) in 3 runs |
| Frame rate | **iPad misses 60 fps** (47-59), and so does the previous version on this machine (49-60) |
| Safari engine (WebKitGTK) | Pass. The test tool now waits for its local server before opening the browser |
| Each empire wins 12-28% | Canon map: pass. **Random map fails** (Federation 34%) |
| 90% of games end by turn 240 | **Fails** with the limit at its default 400 (under 3%) |
| No victory path above 45% | **Fails** |

## Balance

The owner asked for the win rates to rank Federation, Romulans, Klingons, Cardassians, Ferengi on the canon map. 500 to 1,500 AI-only Medium games, turn limit 400.

| | Federation | Klingons | Romulans | Cardassians | Ferengi |
|---|---|---|---|---|---|
| Before, canon map | 74.2 | 1.8 | 2.4 | 10.0 | 11.6 |
| **After, canon map (1,500 games)** | **27.5** | **18.5** | **25.1** | **14.9** | **14.1** |
| After, random map (500 games) | 34.0 | 19.6 | 17.4 | 12.2 | 16.8 |

| Trait | Before | After |
|---|---|---|
| Federation: minor races start warmer by | 100 | 57 |
| Klingons: industry | none | +55% |
| Romulans: industry | none | +36% |
| Cardassians: industry | +15% | +8% |
| Ferengi: credits | +25% | +10% |
| Ferengi: extra trade routes per system | 1 | none |

- The canon map passes: every empire wins 12-28%, in the order asked. Cardassians and Ferengi are under a point apart, so a smaller run can swap them.
- **The random map does not:** the Federation wins 34%, and the Romulans fall just behind the Klingons.
- The computer's games are what was measured; a person playing will find the empires differ in other ways.
- **90% of games ending by turn 240: not met** (0.1% at limit 400). A limit of 240 meets it, but then score decides about 97% of games.
- **No victory path above 45%: not met.** Score decides 66%, Domination 29%, conquest 5%.

## Review fixes

A second model reviewed the game. Fixed:

- Loading an older save replaced the newer autosaves. The newer line is now kept as "Earlier game".
- The Hall of Fame reloaded endlessly.
- Battles away from a star, raids and fallen or joined empires went unreported.
- Taking back an offer could cancel ship orders.
- A request left over from a practice game could reach the next game.
- An offer named a power you had not met.
- Intelligence stayed assigned to dead rivals.
- "Keep playing" was offered again; error messages stayed on screen; build times differed between screens.
- The map redrew behind full screens.
- The new-game buttons overlapped on iPhone, and scrolling over a slider moved it.

Two rule questions the owner left to Claude: a gift to an empire now counts in proportion to its size, and a demand left unanswered counts as refused.

Not fixed: the same credits can be promised in two offers; a member race whose world is lost still counts toward victory; the Research and Intel totals in the header leave out some bonuses; a failed lookup stays on "Loading…"; the Power Graph names empires never met.

## Layout changes the owner approved from mock-ups

- **iPhone upright:** one bottom bar (Map, Empire, Research, Diplomacy, More). Empire holds Systems and Task forces; Intelligence and Summary are under More. Victory progress is in the header, First steps is a badge, and the sector strip appears after a tap. Sideways is as before.
- **iPad:** Task forces opens in the side column with the map still showing. Diplomacy shows the list and the chosen power side by side when the screen is wide.
- **Task forces:** "Add ships here" brings ships from other forces in the sector into the open one; "Split off ships" does the reverse and replaces "Redeploy".
- **Also:** first contacts with several minor races share one window, the task force list leads with role and place, and research separates what a level unlocks now from what needs other fields too.

## Choices made without asking (say if you want them otherwise)

- **Cheated games stay out of the Hall of Fame.** Practice games too.
- The Hall of Fame is kept on each device; it is not in the cloud save.
- Ending a turn after a win means playing on.
- "Saves" is in the menu, not in the screen buttons.
- The Power Graph's empire colors are hard to tell apart for some color-blind viewers, so the lines also differ by dash pattern and have labels.

## Not tested

- A real iPhone or iPad, and Safari itself.
- The new screens in the Safari engine (its check covers the map, saves and battle).
- Playwright's own WebKit build.
- A long game played through by hand to a natural ending.

## Later changes: no surrender, last farmer, Resettle

These replace the balance figures above. Surrender is gone, a minor race asks to join, any people with a farm keep a farmer and colony ships can resettle. Retuned traits: Klingon industry +61%, Romulan +37%, Cardassian +9%, Ferengi credits +17%.
Canon map, 1,000 games (seeds 501 to 1500), limit 400: Federation 26.2%, Klingons 19.0%, Romulans 26.0%, Cardassians 14.6%, Ferengi 14.2%. Score decides 87% of games and about 0.1% end by turn 240. The random map was not re-measured.

## Later changes: task forces of 30, balance by period

Task forces hold 30 ships (was 12). At full caps on a Large map (about 2,200 ships) computer turns take 18 to 24 ms (p95 36 ms) and the save 43 KB.
AI-only Medium canon games, turn limit 400, Federation / Klingons / Romulans / Cardassians / Ferengi (400 to 500 games each, about 2 points of noise):
Early 23.8 / 16.8 / 21.5 / 18.3 / 19.8; Developed 27.6 / 12.6 / 27.8 / 16.6 / 15.4; Expanded 20.5 / 12.3 / 25.3 / 14.8 / 27.3; Advanced 16.3 / 17.5 / 18.5 / 22.0 / 25.8.
Every empire is within 12 to 28%. The owner's ranking is not held exactly. Score still decides about 90% of games and almost none end by turn 240. The random map was not re-measured.
