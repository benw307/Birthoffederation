// Screen list shared by build.cjs (overview) and shoot.cjs.
const s = (page, title, devs, cap, hash = {}) => ({ title, cap, page, hash,
  shots: devs.split(' ').map(d => [d, `${page}-${d}`]) });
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
];
