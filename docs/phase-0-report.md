# Phase 0 report

Date: 2026-12-28

**Result: not all four reuse conditions pass. Recommendation: build in TypeScript, and use BotF2 as a rules reference.**

Two engines were considered.

- **libGDX port of Birth of the Empires:** stopped at step 1. The source is unavailable, so its license cannot be confirmed.
- **BotF2:** tried at the owner's request. Its 2018 rules engine runs here without Windows or screens, and in a browser.

## BotF2 against the reuse conditions

| Condition | Result |
|---|---|
| License allows it | **Yes for the code** (MS-RL). Some bundled closed libraries were not checked |
| 50 turns in iPhone Safari | **Not tested.** 50 turns finished in Chromium on a computer |
| Rules run without the old screens | **Yes** |
| Any slowdown has a fixable cause | **Not shown.** The AI never built a busy late game to measure |

## What was tried

The trial used tag `Test20181118`, because the public copy of the game data was removed in December 2018. The current data is in a private Dropbox folder that the README says to email for.

To make it run:

- 20 lines changed in 12 source files, all for portability, none to the rules.
- Two small C++ helpers rewritten in C#.
- Windows display libraries repackaged, because the rules still load a few of them.
- Stand-ins for data the public copy lacks: wormhole rows, a limit of 30 minor powers, and seven starting ships per empire.

## Turn times

AI for every empire, 5 empires, 30 minor powers. The largest map is 80 x 80 sectors with 800 systems.

| Run | Median turn | 95th percentile |
|---|---|---|
| Computer, largest map, turns 41-60 (3 seeds) | 184-210 ms | 248-346 ms |
| Computer, largest map, turns 281-300 (3 seeds) | 168-172 ms | 212-220 ms |
| Computer, about 600 ships, turns 6-30 | 290 ms | not recorded |
| Browser, small map, 50 turns | 842 ms | 1,122 ms |
| Browser, largest map, 50 turns | 1,124 ms | 1,527 ms |
| Browser, largest map, about 600 ships, 50 turns | 1,219 ms | 1,811 ms |

- The browser is about ten times slower than the 100 ms computer target. The build was not speed-optimized, so this is not its best.
- The flat times do **not** prove late games stay fast. The three games ended with 35 to 38 ships in total, and most empires still had one colony. The 600 ships were added by hand.
- Several games ran at once, so times are approximate.
- The browser download is about 14 MB compressed, before any art.

## Other findings

- **Weak AI in this version.** One battle happened in three 300-turn games, and it did not finish correctly in the trial runner. The current version has about ten times more AI code, but could not be tested without its data.
- **Not repeatable on a computer.** The same seed diverged by turn 3 even on one thread. In the browser, repeated runs matched for the turns compared.
- **Built-in waiting.** The original server pauses 100 ms at each turn phase and runs AI at the same time as the turn.
- **Battles are decided by numbers.** 12 ships beat 10 identical ships in 120 of 120 battles. See `battles.md`.

## Why TypeScript

The parts that run well are the simpler ones. The AI, battles, repeatability and speed would all need major work, and those are the parts this project cares about most. Reuse would also bring old closed libraries, a large download and data that is not public.

This is a judgment, not a hard failure. If the owner obtains the current data, rerunning this trial on the current version would be worthwhile.

BotF2 is still valuable for turn order, building and technology structure, colony economy, diplomacy and invasion steps. Reading it for behavior is fine. Translating its code would put those files under MS-RL.

## Not tested

- iPhone or iPad, or any Safari.
- The current BotF2 version running.
- Save files, multiplayer, or a late game with wars.
- An optimized browser build.

The trial code is in the ignored `/vendor-trial/` folder and is not kept in this repository.

## Proposed next step: proof of concept

1. Seeded sector grid with five empires and up to 30 minor powers.
2. Basic economy, growth, morale, research, movement and AI that expands and fights.
3. The battle rules in `battles.md`, with a playable battle screen for iPhone, iPad and computer.
4. Three AI-only games to turn 300 on the largest map, comparing turn 50 with turn 300.

Dependencies needing approval: TypeScript, Vite and Vitest.

**Pass:** no crashes; the same seed gives the same result; turn 300 takes at most twice as long as turn 50; the battle checks pass; 50 turns and one battle complete on an iPhone.

Then: the design and phase-by-phase implementation plan for Sonnet, using measured numbers.
