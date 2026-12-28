# Research notes

These notes collect the findings behind `docs/rules.md` and `docs/design.md`.

## How the 1999 game worked (background)

The manual and fan guide sites were blocked from the build machine, so these points come from search excerpts and community posts. Treat the numbers as unverified.

- **Galaxy:** a square sector grid. Five empires and up to 30 minor races.
- **Economy:**
  - Food, energy and industry stay in their system; only credits are stockpiled.
  - Every 10 population staffs one facility.
  - Morale has eight levels.
  - Research has six fields.
- **Battles:** simultaneous turns with orders such as charge, circle, strafe, evade, ram, retreat and hail. A battle is a draw after 50 rounds. Fights can be played or auto-resolved.
- **Common complaints:** the AI cheats at every difficulty, big fleets beat better ships, and chores grow with the empire.
- **Slowdown:** with 500+ ships, a turn took 25 s on 192 sectors, 60 s on 450, and 90 s on 2,028. A modder ties AI time to AI ships × reachable sectors. Removing task forces helped. Memory was not the main driver in that test.

## What BotF2 does (read in its code, tag Test20181118)

The 2018 version of BotF2 is a C# fan remake, with code under MS-RL and its Resources folder under CC BY-SA 2.0.

- **Turn order:**
  1. Pre-turn
  2. Fleet movement
  3. Diplomacy
  4. Combat
  5. Population
  6. Research
  7. Scrapping
  8. Maintenance
  9. Production
  10. Ship production
  11. Trade
  12. Intelligence
  13. Morale
  14. Map updates
  15. Post-turn

  Scripted events start at turn 20.
- **Population:**
  - Food reserves go up by the food made and down by the population.
  - When short, the population falls by `floor(0.1 × sqrt(pop × deficit))`. Otherwise it grows by `ceil(rate × pop)`.
  - The rate comes from the planet environment (1–5%) and health. Max population comes from the planet size × environment table.
  - A home colony starts at 60% of its max.
- **Research:**
  - Six fields with levels 0–12. Costs climb from 100 to 120,000–230,000 at level 12, depending on the field.
  - By default, points are split evenly across the fields.
  - A design unlocks when the empire has every field level it needs, meets one of its prerequisite groups, and the design is in that empire's tech tree.
- **Credits:** tax is pop × morale factor × efficiency, plus 3 × net industry. Trade routes come to one per 150–185 pop, depending on the empire; a route pays 1.5% of the source's pop plus 3% of the target's pop.
- **Morale:**
  - Nine labels from Rebellious to Fanatic, on a scale of 0–220, with a base of 110.
  - It drifts 1–3 points a turn, depending on the empire, and only on turns when nothing else changed it.
  - A per-empire event table sets the size of each shift.
- **Diplomacy:**
  - Regard runs from 0 to 1,000 with named levels. Memories of past events carry weights.
  - Treaties come from a clause list (non-aggression to full alliance and membership).
  - The 2018 AI accepts a treaty when regard passes a threshold.
- **Intelligence:** an attack-to-defence ratio gives up to 4 attempts a turn. Each attempt rolls an effect: morale, credits, or destroyed facilities.
- **Combat:**
  - There's no position or movement, only to-hit rolls by crew experience.
  - In a test, 12 ships beat 10 identical ships in every one of 120 battles.
  - Orders mostly didn't matter, which is why `docs/rules.md` adds the three distance bands.
- **AI (2018):**
  - Scouts go by an exploration value, and colony ships target max pop × growth.
  - The AI keeps one defence fleet at home and judges attacks by strength and firepower.
  - Colony management keeps food, energy and industry balanced.
  - The 2026 master branch has a larger AI (about 12,600 lines) with influence maps and goals.
- **Saves:** a custom binary serializer writes `.sav` and `.autosav` files.
- **Browser trial:** BotF2 ran in Chromium on .NET 8 after patches, as covered in `docs/phase-0-report.md`. The median turn took 842–1,124 ms there, too slow for iPhone and not repeatable on desktop, so the decision was to build new in TypeScript.

## Strategy-game AI (sources)

- Utility scoring, with strategy, planning and execution kept apart. The slow layers run rarely; the fast layer scores a capped set of options.
  - University of Michigan EECS 494 lecture on strategy AI: https://web.eecs.umich.edu/~sugih/courses/eecs494/fall06/lectures/lecture19-strategy.pdf
  - GameDev.net thread on utility AI with global objectives: https://gamedev.net/forums/topic/720234-in-a-turn-based-strategy-game-how-does-utility-ai-take-global-objectives-into-account/5475705/
- Influence maps find fronts where control changes sign, which caps the fronts the AI considers.
  - James Randall, "Teaching a computer to play 4X": https://www.jamesdrandall.com/posts/teaching-a-computer-to-play-4x/
- Designer notes on 4X AI fairness and pacing: https://www.designer-notes.com/?cat=14
- **Applied here:**
  - Posture every 10 turns and the influence map every 5.
  - At most 6 fronts per empire and 12 targets per fleet.
  - A budget of 2,000 evaluations per empire per turn.
  - Precomputed distance maps instead of path searches per fleet.

## Browser storage on iPhone and iPad (sources)

- WebKit deletes script-writable storage after 7 days without use in Safari tabs. Home screen web apps are exempt; they have their own counter based on days of use.
  - https://mjtsai.com/blog/2020/03/26/safari-13-1-third-party-cookie-blocking-and-7-day-script-writeable-storage/
- Since iOS 17, WebKit's storage policy gives a home screen app the same quota as the browser. `navigator.storage.persist()` is granted by heuristics, for example when the site is opened as a home screen app. Apps embedded in another app's web view get a smaller quota, and Chrome on iOS uses Apple's web view.
  - WebKit, "Updates to Storage Policy": https://webkit.org/?p=14403
  - https://bugs.webkit.org/show_bug.cgi?id=237350
- A home screen app's storage is separate from Safari's.
  - https://developer.apple.com/forums/thread/710157
- General storage quotas and eviction rules:
  - MDN: https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
  - web.dev: https://web.dev/articles/persistent-storage
- **Applied here:**
  - Prompt to Add to Home Screen.
  - Request persistence and show the result.
  - 3 rotating autosave slots.
  - Export and import, with a reminder every 25 turns.
  - Keep saves small (gzip, at most 1 MB).

## Sources not reachable from the build machine

- The BotF2 website, http://botf2.square7.ch, was blocked by the network policy.
- The 1999 game's manual and strategy guides weren't reachable either. Some rules in `docs/rules.md` are therefore marked *(tune)*, and should be checked against the owner's memory of the game.
