// Screen list shared by build.cjs (overview) and shoot.cjs.
const s = (page, title, devs, cap, hash = {}) => ({ title, cap, page, hash,
  shots: devs.split(' ').map(d => [d, `${page}-${d}`]) });
const c = (...a) => ({ group: 'Combat', ...s(...a) });
module.exports = [
  { page: 'setup', title: 'New game', hash: { 'iphone-more': 'more' }, cap: 'Pick an empire, map size, starting tech, minor races and difficulty. The AI bonus line is stated outright; on iPhone it stays above Start while the settings scroll (second shot).',
    shots: [['iphone', 'setup-iphone'], ['iphone', 'setup-iphone-scrolled', 'iphone-more'], ['desktop', 'setup-desktop']] },
  s('map', 'Galaxy map', 'iphone ipad desktop', 'Ownership shows as tint, hatch pattern, border style and insignia. Tap a sector to select; End turn shows how many decisions are waiting.'),
  { page: 'system', title: 'System', hash: { 'iphone-more': 'more' }, cap: 'Workers move with 44px steppers and outputs sit beside them. The iPhone sheet is about 85% tall and scrolls (second shot); the iPad panel shows it all at once.',
    shots: [['iphone', 'system-iphone'], ['iphone', 'system-iphone-scrolled', 'iphone-more'], ['ipad', 'system-ipad']] },
  s('research', 'Research', 'iphone desktop', 'Six fields with level, progress and next unlock. Sliders (or the +/- buttons) always total 100%.'),
  s('fleet', 'Fleet orders', 'iphone', 'The map shows supply range and the dashed path with turn markers. Unavailable orders say why.'),
  s('endturn', 'End turn', 'iphone desktop', 'Only items that need a decision are listed, and each is tappable. End turn anyway is always offered.'),
  s('report', 'Turn report', 'iphone desktop', 'Events of the turn grouped by battles, colonies, research and diplomacy, each linking to its place.'),
  s('battle', 'Battle', 'iphone ipad desktop', 'Groups sit in Long, Medium and Close arcs. Tap a group, pick an order, then Step or Resolve; the forecast updates with the orders.'),
  { page: 'diplomacy', title: 'Diplomacy', hash: { ipad: 'korvath', 'iphone-minor': 'sereni' }, cap: 'Regard with named levels, the causes behind it, their aims and proposal buttons. A minor race shows its path to Membership. The iPad shot uses the Klingon theme.',
    shots: [['iphone', 'diplomacy-iphone'], ['iphone', 'diplomacy-iphone-minor', 'iphone-minor'], ['ipad', 'diplomacy-ipad']] },
  s('intel', 'Intelligence', 'iphone', 'Split points between security and operations, pick targets, and see the success chance before committing.'),
  s('saves', 'Saves and settings', 'iphone', 'Autosave slots, export and import, the backup reminder, storage advice and a few settings.'),
  // Combat flow, in the order a battle is played.
  c('combat-alert', 'Contact alert', 'iphone desktop', 'At turn resolution: both fleets, the forecast, and Fight, Auto-resolve or Retreat, with an option to auto-resolve likely wins. Retreat before battle is a proposal; the rules only define retreat during a battle.'),
  c('combat-deploy', 'Deployment', 'iphone ipad', 'Every group starts at Long range. One preset sets all groups; each can be overridden, and tapping an enemy group aims at it. Phone portrait uses lanes, wider screens use rings, both on a tilted plane.'),
  c('combat-round', 'Round in progress', 'iphone ipad desktop', 'Beams, torpedo trails, shield flares, damage numbers and a ship exploding, with the round log and pause, 1x, 2x and skip to end.'),
  { group: 'Combat', page: 'combat-cloak', title: 'Cloaked Romulan ambush', hash: {}, cap: 'A cloaked group is only an unknown marker and cannot be targeted. In the next round it decloaks and its first shots do 1.5 times damage.',
    shots: [['iphone', 'combat-cloak-iphone'], ['iphone', 'combat-decloak-iphone', 'iphone', 'combat-decloak']] },
  c('combat-order', 'Change orders between rounds', 'iphone', 'Each order with its effect and how it fares against what the target is doing. The forecast moves before you confirm.'),
  { group: 'Combat', page: 'combat-retreat', title: 'Retreat and hail', hash: {}, cap: 'A retreating group shows how many rounds it still needs. When both sides hail the battle ends; war status does not change by itself.',
    shots: [['iphone', 'combat-retreat-iphone'], ['iphone', 'combat-hail-iphone', 'iphone', 'combat-hail']] },
  { group: 'Combat', page: 'combat-result', title: 'Battle result', hash: {}, cap: 'Headline, ships lost and damaged, rank changes, morale and next steps. Repair and salvage are marked as a draft idea because the rules do not define them. The second phone shot is a defeat.',
    shots: [['iphone', 'combat-result-iphone'], ['iphone', 'combat-loss-iphone', 'iphone', 'combat-loss'], ['desktop', 'combat-result-desktop']] },
  c('combat-invasion', 'Invasion and bombardment', 'iphone ipad', 'The phone shot has batteries still up, so Invade is locked and bombardment losses are shown. The iPad shot is two rounds later: troop and defender ranges and the landing chance.'),
  c('combat-full', 'Full battle on a computer', 'desktop', 'Both fleets ship by ship, a large tactical view, the log as a side column and every action on a key.'),
];
