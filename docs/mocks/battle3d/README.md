# 3D battle mock

A playable 3D battle: Federation (or cloaked Romulans) against Klingons at Antares. Open `index.html` through a local web server (it uses ES modules).

It follows the 1999 manual: Initiate Combat with Hail, Fight or Auto; ten orders, limited by ship type; groups and targeting by ship class (command ships can single out one ship); the camera views Top View, Chasing View, Reverse Angle, From Target, Towards Target and Reset; a radar; Turn, then End; Auto; enemy statistics only with a scout. Not mocked: Select Ship, Playback, the status overlay and the watch-only view.

Keys: 1-5 group, C A S F H K V M T G orders, Space Turn, arrows rotate, I and O zoom, Tab, `<` `>`, `[` `]` cycle ships.

- `sim.js` is a simplified, seeded stand-in for the battle rules in `docs/rules.md` section 7. The real rules live in `packages/sim`.
- three.js 0.188.0 (MIT) loads from cdn.jsdelivr.net. The real game would bundle it; that dependency needs the owner's approval.
- `art/` holds ship renders, two insignias and a planet texture from BotF2 (CC BY-SA 2.0, credits in `assets/botf2/README.md`).
- `png/` holds screenshots at iPhone, iPad and computer sizes, taken in Chromium with software rendering.
