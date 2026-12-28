// All names and balance values. Rules code refers to keys only, never to names.
const DATA = {
  version: 1,
  sizes: { Small: 40, Medium: 70, Large: 110 }, holds: { Small: 8, Medium: 13, Large: 20 },
  factions: [
    { name: 'Orrery Compact', short: 'Orrery', color: '#ffc35c', mark: 'gear', about: 'Archivists in clockwork habitats. Every fourth project costs half, but Resolve recovers slowly.', aim: 'study', fourth: 1, slowResolve: 1 },
    { name: 'Vell Choir', short: 'Vell', color: '#f08a7b', mark: 'reef', about: 'A drifting reef organism. Wards grow 30% faster, but losing a system hurts everywhere.', aim: 'grow', growth: 30, grief: 8 },
    { name: 'Ashlar Freeholds', short: 'Ashlar', color: '#c9b6e4', mark: 'block', about: 'Quarry families in hollowed asteroids. At home on barren worlds, but farms give 25% less.', aim: 'build', barren: 1, farm: -25 },
    { name: 'Sable Wake', short: 'Sable', color: '#7fe0cf', mark: 'sail', about: 'A nomad flotilla. Cheaper fleets, but never more than 10 systems.', aim: 'trade', maxSystems: 10, upkeep: -30 },
    { name: 'Iune Lattice', short: 'Iune', color: '#9cc9ff', mark: 'star', about: 'Minds of patterned sunlight. Strong near bright stars, weak near dim ones.', aim: 'defend', sun: 1 },
  ],
  worlds: { Lush: 4, Mild: 3, Barren: 1 }, stars: ['Dim', 'Steady', 'Bright'],
  districts: { Farm: 3, Foundry: 3, Reactor: 4, Archive: 2, Exchange: 2, Relay: 2 },
  policies: { grow: ['Exchange', 'Foundry', 'Archive'], build: ['Foundry', 'Foundry', 'Exchange'], study: ['Archive', 'Archive', 'Exchange'], trade: ['Exchange', 'Relay', 'Exchange'], defend: ['Foundry', 'Exchange', 'Relay'] },
  growth: { base: 2, cap: 6, first: 10, step: 4 },
  ships: {
    Wayfinder: { cost: 20, attack: 1, hull: 8, speed: 4, reach: [100, 100, 100], group: 'Support', size: 0.6 },
    Cutter: { cost: 35, attack: 6, hull: 18, speed: 3, reach: [150, 100, 60], group: 'Cutter', size: 0.7 },
    Lancer: { cost: 60, attack: 14, hull: 30, speed: 2, reach: [70, 100, 115], group: 'Lancer', size: 1.1 },
    Bulwark: { cost: 90, attack: 9, hull: 70, speed: 2, reach: [100, 100, 70], group: 'Bulwark', size: 1.5 },
    Hauler: { cost: 45, attack: 0, hull: 24, speed: 2, reach: [0, 0, 0], group: 'Support', size: 1 },
    Seedship: { cost: 80, attack: 0, hull: 20, speed: 2, reach: [0, 0, 0], group: 'Support', size: 1.1 },
    Bastion: { cost: 70, attack: 12, hull: 60, speed: 0, reach: [100, 100, 100], group: 'Bulwark', size: 1.7 },
  },
  anchor: { cost: 600, tier: 6 },
  stances: {
    Press: { attack: 125, taken: 115, move: -1, beats: 'Screen' }, Hold: { attack: 95, taken: 88, move: 0, beats: 'Press' },
    Screen: { attack: 95, taken: 85, move: 1, beats: 'Hold' }, Withdraw: { attack: 40, taken: 100, move: 1, beats: null },
  },
  battle: { rounds: 6, full: 8, luck: 25 },
  tierCost: [60, 93, 144, 223, 346, 537, 832, 1290],
  // Each tier offers two discoveries: [name, effect, amount]. Percentages unless noted in EFFECTS.
  effects: { farm: 'provisions', foundry: 'industry', reactor: 'power', archive: 'insight', exchange: 'credits', relay: 'influence', growth: 'ward growth', room: 'wards per system', calm: 'resting Resolve', attack: 'ship attack', hull: 'ship hull', speed: 'lane speed', range: 'supply range', fleets: 'fleet limit', upkeep: 'fleet upkeep', repair: 'repair each turn', trust: 'Trust gained', landing: 'landing strength', wall: 'Bastion strength', cheap: 'ship cost' },
  plain: ['room', 'calm', 'speed', 'range', 'fleets'], // counted in units, not percent
  fields: {
    Cultivation: [[['Lantern gardens', 'farm', 10], ['Seed vaults', 'growth', 10]], [['Terrace farms', 'farm', 10], ['Deep cellars', 'room', 1]], [['Shared kitchens', 'calm', 3], ['Mist orchards', 'growth', 15]], [['Root cities', 'room', 1], ['Second harvest', 'farm', 15]], [['Quiet halls', 'calm', 4], ['Cradle wards', 'growth', 20]], [['Glass prairies', 'farm', 20], ['Hanging towns', 'room', 1]], [['Long tables', 'calm', 5], ['Tide-fed soil', 'growth', 25]], [['Living hulls', 'repair', 15], ['World gardens', 'room', 2]]],
    Works: [[['Jigs and patterns', 'foundry', 10], ['Bright coils', 'reactor', 15]], [['Tally houses', 'exchange', 10], ['Drop forges', 'foundry', 10]], [['Common berths', 'cheap', 8], ['Counterweights', 'reactor', 20]], [['Night shifts', 'foundry', 15], ['Toll bridges', 'exchange', 15]], [['Spare parts', 'upkeep', 10], ['Ringed slips', 'cheap', 10]], [['Heart furnaces', 'foundry', 20], ['Still reactors', 'reactor', 30]], [['Clearing houses', 'exchange', 20], ['Mended keels', 'repair', 10]], [['Star foundries', 'foundry', 30], ['Endless yards', 'cheap', 15]]],
    Tides: [[['Lane charts', 'range', 1], ['Listening buoys', 'archive', 10]], [['Trim sails', 'speed', 1], ['Way stations', 'range', 1]], [['Tide tables', 'archive', 10], ['Pilots guild', 'fleets', 1]], [['Deep moorings', 'range', 1], ['Undertow drives', 'upkeep', 10]], [['Lane singers', 'archive', 15], ['Convoy rules', 'fleets', 2]], [['Slipstreams', 'speed', 1], ['Far harbors', 'range', 2]], [['Tide mirrors', 'archive', 20], ['Admiralty', 'fleets', 3]], [['Still water', 'calm', 6], ['Open current', 'range', 2]]],
    Arms: [[['Ranged lamps', 'attack', 8], ['Ribbed hulls', 'hull', 8]], [['Drilled crews', 'attack', 8], ['Harbor walls', 'wall', 25]], [['Boarding ladders', 'landing', 25], ['Layered plate', 'hull', 10]], [['Paired lamps', 'attack', 10], ['Field yards', 'repair', 10]], [['Sworn marines', 'landing', 30], ['Braced frames', 'hull', 12]], [['Burning glass', 'attack', 15], ['Star forts', 'wall', 40]], [['Storm drills', 'landing', 40], ['Shell within shell', 'hull', 15]], [['White lamps', 'attack', 20], ['Unbroken line', 'hull', 20]]],
    Accord: [[['Open letters', 'relay', 10], ['Fair weights', 'exchange', 10]], [['Guest rights', 'trust', 15], ['Public ledgers', 'calm', 3]], [['Shared festivals', 'relay', 15], ['Market days', 'exchange', 10]], [['Sworn witnesses', 'trust', 20], ['Town voices', 'calm', 4]], [['Traveling courts', 'relay', 20], ['Study circles', 'archive', 10]], [['Common coin', 'exchange', 20], ['Old promises', 'trust', 25]], [['Chorus of holds', 'relay', 25], ['Civic guard', 'wall', 25]], [['One table', 'trust', 40], ['Long peace', 'calm', 8]]],
  },
  // Free Holds: [name, project, effect, amount]
  holdList: [['Marrow Bell', 'Bell foundry', 'foundry', 5], ['Quill', 'Paper moons', 'archive', 5], ['Saltmother', 'Brine gardens', 'farm', 5], ['Third Lamp', 'Eternal wick', 'reactor', 10], ['Hush', 'Silent order', 'calm', 2], ['Dovetail', 'Joiners hall', 'cheap', 4], ['Oxbow', 'Slow ferry', 'range', 1], ['Pell Market', 'Night bazaar', 'exchange', 5], ['Cairn', 'Stone oath', 'wall', 15], ['Wick and Daughter', 'Lamp school', 'attack', 4], ['Tamarisk', 'Shade houses', 'growth', 8], ['Lowtide', 'Tide clock', 'archive', 5], ['Pinion', 'Wheelwrights', 'upkeep', 5], ['Barley Star', 'Granary ring', 'farm', 5], ['Anvil Choir', 'Working songs', 'foundry', 5], ['Mirrorwell', 'Deep lens', 'archive', 5], ['Hearthlight', 'Open door', 'calm', 2], ['Tollhouse', 'Honest gate', 'exchange', 5], ['Shipwright Rest', 'Old slipway', 'repair', 5], ['Veil', 'Go-betweens', 'trust', 10]],
  wishes: { peace: 'You are at war with no one', gift: 'Gifts of influence', shield: 'A fleet of yours stands guard nearby', trade: 'You hold a trade pact', learn: 'You have 8 discoveries or more', calm: 'Your people average 65 Resolve or more' },
  pacts: { Truce: { trust: -100, text: 'Stop fighting' }, Trade: { trust: 10, text: '1 credit for every 4 wards of the smaller partner' }, Lanes: { trust: 20, text: 'Travel through each other’s space' }, Study: { trust: 35, text: '10% more insight each' }, Alliance: { trust: 65, text: 'Defend each other' } },
  starNames: ['Amber', 'Birch', 'Candle', 'Drift', 'Ember', 'Fathom', 'Gull', 'Hollow', 'Isle', 'Juniper', 'Keel', 'Loom', 'Mote', 'Needle', 'Otter', 'Pearl', 'Quarry', 'Reed', 'Sorrel', 'Thistle', 'Umber', 'Vesper', 'Willow', 'Yarrow', 'Zephyr'], starEnds: ['', ' Gate', ' Reach', ' Rest', ' Deep'],
  victory: { dominion: 55, dominionTurns: 5, concord: 60, concordTurns: 10, anchors: 3, last: 240 },
  ai: { fronts: 6, targets: 12, budget: 2000, posture: 10 },
};
if (typeof module !== 'undefined') module.exports = { DATA };
