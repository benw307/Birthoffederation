# Birth of the Federation

Turn-based space strategy game for the browser on iPhone, iPad and computer.

Read first: `docs/spec-changes.md`, then `docs/spec.md`. The changes file wins where they disagree, except items marked "Proposed".
Current phase: `docs/phase-0.md`. Do not start another phase without the owner's OK.

## Working rules

- Work one phase at a time. Stop when its check passes or fails.
- Reuse open source code where the license allows. Keep notices and log each component in `THIRD_PARTY.md`.
- Setting and faction names follow the 1999 game (owner's decision, `docs/spec-changes.md`). Art, text and sound are newly made. Never copy files, text, logos or audio from that game, the shows, BotF2, or art bundled with reused code.
- Keep all franchise names in data files, never in rules code, so they can be replaced.
- Rules code has no UI, clock or network use. Randomness is seeded. Balance values live in data files.
- Run tests and the speed gate before calling work done. If the gate fails, fix the cause; never raise the limit.
- Ask before adding a dependency or changing a rule. Never commit secrets.
- Say plainly what you did not test, such as real iPhone behavior.

## Repository

- This repository is public. Never commit anything from `/vendor-trial/`.
- BotF2 is a reference for how rules behave. Do not translate its code into this repository without asking: those files would have to carry its MS-RL license.
- No build or test commands exist yet. Add them here when they do.
