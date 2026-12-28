# Birth of the Federation

A turn-based space strategy game for the browser on iPhone, iPad and computer, modeled on the 1999 game of the same name.

This is a private, unofficial, non-commercial fan project. It is not affiliated with or endorsed by the makers of the original game or the owners of Star Trek, whose names and marks belong to them. It contains none of the original's code, art, text or sound.

Data, art and music come from [BotF2](https://github.com/BotF2/BotF2) under [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/).

**Status:** Phase 2 of [the plan](docs/plan.md) is done. The game runs in the browser with the galaxy map and setup screen. You can end turns, but not yet give orders or save (Phase 3).

## Run it

Needs Node 22.18 or later.

```
npm ci
npm run build
npm run preview          # http://localhost:4173 on this computer
```

`npm run dev` rebuilds as you edit. Browser checks, after a build: `npm run e2e` (and `npm run e2e:webkitgtk` for WebKit on Linux without Playwright's download).

- [Rules](docs/rules.md)
- [Spec](docs/spec.md) and [changes to it](docs/spec-changes.md)
- [Phase 0](docs/phase-0.md) and [its report](docs/phase-0-report.md)
- [Battles](docs/battles.md)
- [Third-party components](THIRD_PARTY.md)
- [Art and audio choices](docs/assets.md)
