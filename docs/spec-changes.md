# Changes to the spec

`docs/spec.md` is the original message, saved word for word. Later instructions go here, and win where the two disagree.

## Owner's decisions (2026-12-28)

> Note this game will be called Birth of the Federation, and should follow that as much as possible.

Asked whether that covers only the rules and feel, or the Star Trek factions too:

> yes, everything as much as possible.

So:

- The title is Birth of the Federation. "Tidelight", its setting and its five factions are retired.
- The five empires are the Federation, Klingons, Romulans, Cardassians and Ferengi. Minor powers come from the same setting.
- Rules, screens and mood start from the 1999 game. This replaces "do not copy its content", "Names, factions ... are original" and the paper chart look.

## How this is being read

- **Names and setting:** used. They live only in data files, so they can be replaced.
- **Art, text and sound:** made new in the same spirit. No files, text, logos or audio are copied from the 1999 game, the shows or BotF2.
- **Numbers:** ours, tuned by testing. The original's exact formulas are not known.

## Rules

| Area | Direction |
|---|---|
| Map | Square sector grid instead of lanes. Size cap set from proof of concept timings |
| Powers | Five empires, up to 30 minor powers |
| Economy | Food, energy and industry stay local. Only credits are stored |
| Staffing | 10 population runs one structure |
| Morale | Eight levels, with every cause shown |
| Research | Six fields |
| Combat | Simultaneous turns with orders, draw after 50. Shown in 2D first; 3D is an open question. See `battles.md` |

## Kept from the spec, where the 1999 game had problems

These differ from the 1999 game on purpose. The owner can overrule any of them.

- AI follows the same rules as the player.
- Fleets are capped. The spec's limits are the starting point.
- Governors handle routine work by default.
- Something forces long games to end. Lane failure needs a replacement that suits a grid.

Speed targets, seeded rules, saves, touch screens, accessibility and testing are unchanged.
The spec's AI budget assumed 110 systems joined by lanes, so it must be reworked for a grid.
