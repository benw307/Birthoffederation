# Modernized UX mocks

"After" versions of the mocks in `docs/mocks/`. Static pages, plain HTML, CSS and SVG, no libraries. Screenshots are in `png/`; `pairs.json` maps each one to its "before" screenshot (paths relative to `docs/mocks/`, `before` is null where there is no counterpart).

```
node docs/mocks/modern/shoot.cjs              # rebuild pages, pairs.json and all screenshots
node docs/mocks/modern/shoot.cjs map-iphone   # one screen
```

`shoot.cjs` needs a globally installed Playwright with Chromium. It reports broken images, buttons under 44px, phone text under 12px and cut-off elements.

| Page | Device | Shows |
|---|---|---|
| `skins.html` | computer | One system panel and buttons in five empire skins |
| `map-iphone.html`, `map-ipad.html`, `map-desktop.html` | all | Tilted grid, layered starfield, glowing borders, trade routes, fleet trails, turn replay |
| `map-klingon.html` | iPhone | The map in the Klingon skin |
| `system-iphone.html`, `system-ipad.html` | iPhone, iPad | Lit planets, moons and orbit lines |
| `digest-iphone.html`, `digest-desktop.html` | iPhone, computer | Turn digest story cards |
| `settings-iphone.html` | iPhone | Music, effects, haptics, reduced motion |
| `diplomacy-ipad.html` | iPad | Portrait stage with a placeholder bust |
| `research-desktop.html` | computer | Allocation ring and field cards |

`modern.css` holds the shared components and the five skins (`.skin-fed`, `.skin-kli`, `.skin-rom`, `.skin-car`, `.skin-fer`).

## Motion

Screenshots are still frames. In the pages, border pulses and trade route dots move, and both stop when the system asks for reduced motion. Fleet trails are drawn, not animated.

## Art and limits

- Insignias, ships, station, stars, planets and track names come from BotF2 (CC BY-SA 2.0, credits in `assets/botf2/README.md`). Stars are tinted in the page; the source sprites are grey.
- Planets are a flat texture clipped to a circle with shading, not a true spherical projection.
- The portrait is a placeholder. New portraits and effect sounds still need to be made.
- Browsers on iPhone do not offer web vibration, so the haptics toggles would do nothing there.
- Numbers, names of turn events and the diplomatic quote are illustrative.
- Checked in Chromium emulation only, not in WebKit or on a real iPhone or iPad.
