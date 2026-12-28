// Screen list shared by build.cjs (overview) and shoot.cjs.
const s = (page, title, devs, cap, hash = {}) => ({ title, cap, page, hash,
  shots: devs.split(' ').map(d => [d, `${page}-${d}`]) });
const c = (...a) => ({ group: 'Combat', ...s(...a) });
module.exports = [
  { page: 'setup', title: 'New game', hash: { 'iphone-more': 'more' }, cap: "The manual's options: empire, Civilization Level, galaxy size and shape, minor races, five difficulties, victory conditions with an optional turn limit, Random Events and Tactical Combat.",
    shots: [['iphone', 'setup-iphone'], ['iphone', 'setup-iphone-scrolled', 'iphone-more'], ['desktop', 'setup-desktop']] },
  s('map', 'Galaxy map', 'iphone ipad desktop', 'Ownership shows as tint, hatch pattern, border style and insignia. Tap a sector to select; End turn shows how many decisions are waiting.'),
  { page: 'system', title: 'System', hash: { 'iphone-more': 'more' }, cap: 'Workers move with 44px steppers and outputs sit beside them. The iPhone sheet is about 85% tall and scrolls (second shot); the iPad panel shows it all at once.',
    shots: [['iphone', 'system-iphone'], ['iphone', 'system-iphone-scrolled', 'iphone-more'], ['ipad', 'system-ipad']] },
  s('research', 'Research', 'iphone desktop', 'Six fields with level, progress and next unlock. Sliders (or the +/- buttons) always total 100%.'),
  s('fleet', 'Task force orders', 'iphone', "The manual's task force orders, Cloak and Redeploy over the range map. Unavailable orders say why."),
  s('endturn', 'End turn', 'iphone desktop', 'Only items that need a decision are listed, and each is tappable. End turn anyway is always offered.'),
  s('report', 'Turn report', 'iphone desktop', 'Events of the turn grouped by battles, colonies, research and diplomacy, each linking to its place.'),
  s('battle', 'Battle', 'iphone ipad desktop', 'Groups by ship class sit in Long, Medium and Close arcs. Tap a group, pick one of the ten orders and a target class, then Turn.'),
  { page: 'diplomacy', title: 'Diplomacy', hash: { ipad: 'korvath', 'iphone-minor': 'sereni' }, cap: "Sympathy in the manual's nine words, the Active, Propose, Event and Race Info tabs, the treaties for empires and for minor races, terms, and Send, Change Tone, Cancel. The iPad shot uses the Klingon theme.",
    shots: [['iphone', 'diplomacy-iphone'], ['iphone', 'diplomacy-iphone-minor', 'iphone-minor'], ['ipad', 'diplomacy-ipad']] },
  s('intel', 'Intelligence', 'iphone', 'Split points between security and operations, pick targets, and see the success chance before committing.'),
  s('saves', 'Saves and settings', 'iphone', 'Autosave slots, export and import, the backup reminder, storage advice and a few settings.'),
  // Combat flow, in the order a battle is played.
  c('combat-alert', 'Initiate Combat', 'iphone desktop', 'At turn resolution: both task forces, the forecast, and Hail, Fight or Auto.'),
  c('combat-deploy', 'Deployment', 'iphone ipad', 'Every group, one per ship class, starts at Long range. Pick a tactic and tap an enemy ship to target its class. Turn resolves; Auto hands over to the AI. Wider screens have the camera views.'),
  c('combat-round', 'Round in progress', 'iphone ipad desktop', 'Beams, torpedo trails, shield flares, damage numbers and a ship exploding, with Tactical Events, Playback, the camera views, Auto and Turn.'),
  { group: 'Combat', page: 'combat-cloak', title: 'Cloaked Romulan ambush', hash: {}, cap: 'A cloaked group is only an unknown marker and cannot be targeted. Giving it a tactic uncloaks it, and its first shots do 1.5 times damage.',
    shots: [['iphone', 'combat-cloak-iphone'], ['iphone', 'combat-decloak-iphone', 'iphone', 'combat-decloak']] },
  c('combat-order', 'Change orders', 'iphone', 'The ten orders, each with its range and a small diagram of the manoeuvre. The forecast moves before you confirm.'),
  { group: 'Combat', page: 'combat-retreat', title: 'Retreat and Open Hailing Frequencies', hash: {}, cap: 'A retreating group shows how many turns it still needs. When all sides hail the battle ends; war status does not change by itself.',
    shots: [['iphone', 'combat-retreat-iphone'], ['iphone', 'combat-hail-iphone', 'iphone', 'combat-hail']] },
  { group: 'Combat', page: 'combat-result', title: 'Battle result', hash: {}, cap: 'Headline, ships lost and damaged, rank changes, morale, automatic repair, then Playback or End. The second phone shot is a defeat.',
    shots: [['iphone', 'combat-result-iphone'], ['iphone', 'combat-loss-iphone', 'iphone', 'combat-loss'], ['desktop', 'combat-result-desktop']] },
  c('combat-invasion', 'Attack System', 'iphone ipad', 'The phone shot has batteries still up, so Invade is locked. The iPad shot is two rounds later: troop ranges, the landing chance, transport losses and the liberate or subjugate choice.'),
  c('combat-full', 'Full battle on a computer', 'desktop', 'Both fleets ship by ship, a large tactical view, the log as a side column and every action on a key.'),
];
