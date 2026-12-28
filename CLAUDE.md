# Birth of the Federation

Turn-based space strategy game for the browser on iPhone, iPad and computer.

Read first: `docs/spec-changes.md`, then `docs/rules.md`, then `docs/spec.md`.

- `docs/rules.md` is the rules. It wins over `docs/spec.md` on game rules.
- `docs/spec-changes.md` records the owner's decisions. It wins over `docs/spec.md`.
Current phase: Phase 1 in `docs/plan.md` (the proof of concept is done). Do not start another phase without the owner's OK.

## Working rules

- Work one phase at a time. Stop when its check passes or fails.
- Reuse open source code where the license allows. Keep notices and log each component in `THIRD_PARTY.md`.
- Setting and faction names follow the 1999 game (owner's decision, `docs/spec-changes.md`). Never copy files, art, sound, logos or text from that game or the shows.
- BotF2 (https://github.com/BotF2/BotF2, tag `Test20181118`) content may be reused. Credit BotF2. Copied data and art stay CC BY-SA 2.0.
- Leave out BotF2 files that are show screen captures, official logos or 1999 game assets. See `docs/assets.md`.
- Any file with code translated from BotF2 carries an MS-RL notice at the top and is listed in `THIRD_PARTY.md`.
- Art, text and sound that do not come from cleared sources are newly made.
- Keep all franchise names in data files, never in rules code, so they can be replaced.
- Rules code has no UI, clock or network use. Randomness is seeded. Balance values live in data files.
- Run tests and the speed gate before calling work done. If the gate fails, fix the cause; never raise the limit.
- Ask before adding a dependency or changing a rule. Never commit secrets.
- Say plainly what you did not test, such as real iPhone behavior.
- Delegate coding, testing and document edits to lower-cost sub-agents; keep design decisions and the final plan for the lead session.

## Repository

- This repository is private. The game is personal and will not be published. Never commit anything from `/vendor-trial/`.
- The engine is a new TypeScript build, not a port of BotF2's C#. BotF2 is the source of data, art and reference formulas.

## Commands

- Convert data: `python3 tools/botf2/convert.py vendor-trial/botf2-2018/SupremacyClient/Resources packages/data/botf2`
- Convert art and music: `python3 tools/botf2/art.py vendor-trial/botf2-2018/SupremacyClient/Resources assets/botf2` (needs Pillow and ffmpeg)
- Build engine data: `npm run data` (writes `packages/data/game.json` from the BotF2 JSON and `packages/data/rules.json`)
- Engine tests: `npm test` (Node 22.18+ runs the TypeScript directly; no dependencies)
- Web client: `npm run dev`, or `npm run build` then `npm run preview`
- Browser checks (after a build): `npm run e2e`; WebKit without Playwright's browsers: `npm run e2e:webkitgtk`. `CHROMIUM=<path>` uses an installed Chromium. Run the speed checks with nothing else running.
- AI-only soak and speed gate: `npm run soak -- <seed> <Small|Medium|Large> <turns> [csv]`
