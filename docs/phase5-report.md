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
| Type check, 118 unit tests | Pass |
| A game saved by the previous version loads and plays on to the same next turn | Pass |
| 100 AI-only games to turn 300 | Pass: no crashes or invariant failures |
| Speed gate, Large seeds 1-3 (full caps, with refill, normal) | Pass |
| 500-turn soak: save at most 1 MB | Pass: about 40 KB |
| 500-turn soak: memory growth turn 100 to 500 at most 5% | **Not met.** The soak tool measures 8% (11% with refill). The previous version measures the same. Without the tool's own records: 3.6% (6.5% with refill). The game state is about 1 MB and does not grow |
| New screens by touch, iPhone 13 and iPad Pro 11, both orientations | Pass (Chromium emulation) |
| Other browser tests | Pass. "50 AI-only turns, Large, computer" failed once on a single 84 ms task (limit 50 ms); 3 reruns gave one 61 ms task. The previous version also had one over-limit task (56 ms) in 3 runs |
| Frame rate | **iPad misses 60 fps** (47-59), and so does the previous version on this machine (49-60) |
| Safari engine (WebKitGTK) | Pass. The test tool now waits for its local server before opening the browser |
| Each empire wins 12-28% | **Fails** |
| 90% of games end by turn 240 | **Fails** with the limit at its default 400 (under 3%) |
| No victory path above 45% | **Fails** |

## Balance: your choice (no rule has been changed)

500 AI-only Medium games, turn limit on.

### Now (limit 400)

| Map | Federation | Klingons | Romulans | Cardassians | Ferengi |
|---|---|---|---|---|---|
| Canon | 74.2 | 1.8 | 2.4 | 10.0 | 11.6 |
| Random | 77.2 | 0.6 | 2.2 | 8.4 | 11.6 |

### Win rates

The cause is the Federation's "minor races start 100 points warmer". Its research bonus hardly matters (setting it to 0 gives Federation 73%).

| Option (win %, Fed / Kli / Rom / Car / Fer) | Canon, games 1-500 | Canon, games 501-1000 | Random | Win check |
|---|---|---|---|---|
| **A. Leave as is** | 74 / 2 / 2 / 10 / 12 | not run | 77 / 1 / 2 / 8 / 12 | Fails |
| **B. One change:** Federation minor-race head start 100 → 40 | 27 / 3 / 5 / 32 / 33 | not run | not run | Fails: Klingons and Romulans barely win |
| **C. Five changes** (below) | 19 / 15 / 16 / 24 / 27 | 15 / 13 / 19 / 29 / 25 | 22 / 12 / 14 / 21 / 31 | Borderline: passes the first run; the others miss by 1-3 points |

C is: Federation minor-race head start 100 → 25; Klingons gain +40% industry; Romulans gain +25% industry; Cardassian industry bonus 15% → 10%; Ferengi credits bonus 25% → 18%. The two industry bonuses would be new advantages. The Cardassian number is touchy: at 9% their win rate drops to about 16%.

### Turn 240 and victory paths

- A turn limit of 240 makes every game end by 240, but score then decides about 97% of games.
- With only two real paths (score and Domination; conquest about 3%), "no path above 45%" cannot be met by changing the limit.
- Vendetta at limit 240: Federation 49, Ferengi 34; Vendetta 77%, score 22%.

## Choices made without asking (say if you want them otherwise)

- **Cheated games stay out of the Hall of Fame.** Practice games too.
- The Hall of Fame is kept on each device; it is not in the cloud save.
- Ending a turn after a win means playing on.
- "Saves" left the row of screen buttons to make room; it is still in the menu.
- The Power Graph's empire colors are hard to tell apart for some color-blind viewers, so the lines also differ by dash pattern and have labels.

## Not tested

- A real iPhone or iPad, and Safari itself.
- The new screens in the Safari engine (its check covers the map, saves and battle).
- Playwright's own WebKit build.
- A long game played through by hand to a natural ending.
