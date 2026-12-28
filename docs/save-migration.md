# Saved state: version 1 to version 2 (Phase 1b)

`rules.json` `version` is now 2, and `newGame` stamps it on every state.

**Version 1 states cannot be converted and should be refused on load.** Item ids in `game.json` moved when ship
designs were removed and starbases added, so `Ship.d`, `Outpost.d`, `built`, `batteries` and queued items would
point at other objects, and the removed Construction, Science and Medical ships have no replacement. No released
build has ever written a save (the web client starts in Phase 2), so there is nothing to convert. Phase 3 should
refuse `v < 2` and start its migration steps from here.

## Removed

| Where | Field or value | Now |
|---|---|---|
| `Empire` | `popStreak` | gone with the old population victory |
| `Rel` | `trade`, `research`, `tradeUntil`, `researchUntil` | routes need Friendship or Affiliation; research pacts are gone |
| Treaty status | 5 (Defensive Alliance) | gone; Affiliation is 5, Membership 7, Subjugated 8 |
| Proposal kinds | `openBorders`, `fullAlliance`, `trade`, `researchPact`, `defensiveAlliance` | `friendship`, `alliance`; the last three are gone |
| Fleet orders | `station`, `invade`, `bombard`, `patrol`, `explore`, `escort`, `survey` | `buildOutpost`, `buildStarbase`, `attack`, `move` |
| Orders | `bribe` | a `request` proposal to the minor race |
| `winner.how` | `alliance` (old minor-member win) | `alliance` now means a shared Domination |

## Added

- `State`: `unstable`, `setup`, `playOn`, `blocks`.
- `System`: `routes`. `Planet`: `tf` (terraforming progress).
- `Fleet`: `avoid`. `FleetOrder`: `liberate`. `winner`: `allies`.
- `Empire`: `deadly`, `securityLock`, `trust`, `agents`, `seen`, `reports`, `frame`. `IntelOp`: `lock`.
- `Rel`: `pay`, `pact`. `Memory`: `on`. `Proposal`: `credits`, `perTurn`, `system`, `join`.
- Orders: `demolish`, `route`, `specialty`, `frame`, `continue`, and the new fleet orders.
- Two buildings at the end of the item list (refinery, countermeasures). Every homeworld starts with a refinery.

## Changed meaning

- `turnLimit`: 0 means no limit, and is the default.
- `FleetOrder.arg`: the planet index for `terraform`.
