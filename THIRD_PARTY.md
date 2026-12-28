# Third-party components

## Components

| Component | Where | Source | License | Notes |
|---|---|---|---|---|
| BotF2 data | `packages/data/botf2` | https://github.com/BotF2/BotF2, tag `Test20181118`, `SupremacyClient/Resources` | CC BY-SA 2.0 | Converted to JSON by `tools/botf2/convert.py`. The notice is `Resources/COPYING.TXT` |
| BotF2 data, engine form | `packages/data/game.json` | Built from `packages/data/botf2` by `packages/data/build.ts` | CC BY-SA 2.0 | Derived data, same license and credit |
| BotF2 art and music | `assets/botf2` | Same | CC BY-SA 2.0 | Shrunk and converted by `tools/botf2/art.py`. Credits are in `assets/botf2/README.md`. Choices are in `docs/assets.md` |
| BotF2 code | None yet | https://github.com/BotF2/BotF2 | MS-RL (its `LICENSE.md`) | Reference only so far. Any translated file will be listed here |

## License obligations

- **Attribution:** credit BotF2 and the people named in `assets/botf2/README.md`. Link to the license: https://creativecommons.org/licenses/by-sa/2.0/. Say what was changed.
- **Share-alike:** copies and changed versions of the CC BY-SA content stay under CC BY-SA 2.0.
- **MS-RL:** each file with translated BotF2 code carries an MS-RL notice at the top and stays under MS-RL.

## Looked at, not included

| Component | Source | Code license | Outcome |
|---|---|---|---|
| Birth of the Empires, libGDX port | https://bitbucket.org/sarkanyi/bote-libgdx | Reported as MPL 2.0, not confirmed | Source unavailable |
| gdx-teavm | https://github.com/xpenatan/gdx-teavm | Not checked | Not needed without the port |

For each component added, record its name, version or commit, source link, license, files used, changes made and where its notice is kept.
