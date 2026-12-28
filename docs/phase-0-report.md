# Phase 0 report

Date: 2026-12-28

**Result: reuse fails. Recommendation: the TypeScript build.**

## The libGDX port

Phase 0 stopped at step 1. The source could not be downloaded from here, the owner could not open the link, and no mirror was found. Without the source, the license cannot be confirmed, which is a stop condition in the spec.

| Condition for reuse | Result |
|---|---|
| License allows it | Fail: cannot be confirmed |
| 50 turns in iPhone Safari | Not tested |
| Rules run without the old screens | Not tested |
| Any slowdown has a fixable cause | Not tested |

If the source turns up, this can be reopened.

## BotF2, second look

The spec ruled BotF2 out partly for its franchise content. The owner's new direction removes that reason, so it was read again at commit `a0ecbf8`. Nothing was built or run.

- **License:** MS-RL. Any file containing its code must stay under MS-RL with source provided. Files that are entirely our own can use any license.
- **Size:** about 149,000 lines in the core. The turn engine file has 7,051 and fleet AI 5,893.
- **Missing data:** the code loads ship, technology and race files that are not in the repository. It cannot run a game from the repository alone, so its turn times could not be measured.
- **Windows ties:** targets .NET Framework 4.8. 40 core files mention `System.Windows`, and the core project references WPF and older closed libraries.
- **Repeatable games:** 16 core files read the clock and 48 mention threads or tasks. The spec needs seeded, repeatable turns.

**Conclusion:** too costly to port, but useful as a reference for how the systems fit together.

## Proposed next step: proof of concept

Small, disposable, and aimed at the riskiest question: can late turns stay fast?

1. Seeded sector grid with five empires and up to 30 minor powers.
2. Basic economy, growth, morale, research, movement and automatic combat, with AI for every empire.
3. Three AI-only games to turn 300 on the largest map. Compare turn 50 with turn 300, profile the slowest turns, and check that a repeated seed gives the same final state.
4. A plain touch page with a map and End Turn, for the owner to try 50 turns on an iPhone.

Dependencies needing approval: TypeScript, Vite and Vitest. No PixiJS or React yet.

**Pass:** no crashes or invalid states, the same seed gives the same result, turn 300 takes at most twice as long as turn 50, and 50 turns complete on an iPhone.

After that: the design and phase-by-phase implementation plan for Sonnet, using measured numbers.
