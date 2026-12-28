# 3D battle mock

A playable 3D battle: Federation against Klingons at Antares. Open `index.html` through a local web server (it uses ES modules).

- `sim.js` is a simplified, seeded stand-in for the battle rules in `docs/rules.md` section 7. The real rules live in `packages/sim`.
- three.js 0.188.0 (MIT) loads from cdn.jsdelivr.net. The real game would bundle it; that dependency needs the owner's approval.
- `art/` holds ship renders, two insignias and a planet texture from BotF2 (CC BY-SA 2.0, credits in `assets/botf2/README.md`).
- `png/` holds screenshots at iPhone, iPad and computer sizes, taken in Chromium with software rendering.
