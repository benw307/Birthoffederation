// Builds packages/data/game.json from the converted BotF2 data and rules.json.
import { readFileSync, writeFileSync } from 'node:fs';

const here = new URL('./', import.meta.url);
const read = (f: string): any => JSON.parse(readFileSync(new URL(f, here), 'utf8'));
const R = read('rules.json');
const civs = read('botf2/civilizations.json'), races = read('botf2/races.json'), homes = read('botf2/homeSystems.json');
const trees = read('botf2/techTrees.json'), research = read('botf2/research.json'), objects = read('botf2/techObjects.json');
const T = read('botf2/tables.json');

const FIELDS: string[] = research.map((f: any) => f.category);
const CATS = ['Food', 'Industry', 'Energy', 'Research', 'Intelligence'];
const SUPPORTED = new Set(['Food', 'Industry', 'Energy', 'Research', 'Intelligence', 'PercentFood', 'PercentIndustry', 'PercentEnergy', 'PercentResearch', 'PercentIntelligence', 'PercentResearchEmpireWide',
  'PercentBioTechResearch', 'PercentComputerResearch', 'PercentConstructionResearch', 'PercentEnergyResearch', 'PercentPropulsionResearch', 'PercentWeaponsResearch',
  'Morale', 'MoraleEmpireWide', 'Credits', 'PercentCredits', 'TradeRoutes', 'ScanRange', 'PercentGroundDefense', 'PlanetaryShielding', 'PercentPlanetaryShielding', 'GrowthRate', 'MaxPopulationPerMoonSize', 'Dilithium',
  'PercentRaiding', 'PercentScrapping', 'PercentInternalSecurity', 'PercentAntiCloak', 'PercentShipExperience', 'PercentGroundCombat', 'PercentInternalAffairs', 'PercentPopulationHealth', 'PercentTradeIncome',
  'PercentEconomicSecurity', 'PercentEconomicSabotage', 'PercentExternalAffairs', 'PercentGeneralIntelligence', 'PercentBribeResistanceEmpireWide', 'PercentShipBuilding',
  'PercentSabotage', 'PercentPoliticalSabotage', 'PercentMilitarySabotage', 'PercentTotalIntelligence', 'PercentTotalCredits', 'ShieldPerEnergyTech']);
const unsupported: Record<string, number> = {};

const RAW: Record<string, [string, any]> = {};
for (const [group, list] of Object.entries<any>(objects)) for (const [k, o] of Object.entries<any>(list)) RAW[k] = [group, o];

// ---- which objects each civilization can use
const lists: Record<string, Record<string, string[]>> = {};
const treeOf = (c: string) => trees[c] ?? {};
const empireKeys: string[] = R.empires.map((e: any) => e.key);
const civKeys = [...empireKeys, ...Object.keys(civs).filter(k => civs[k].civilizationType !== 'Empire' && !empireKeys.includes(k)).sort()];
const notes: string[] = [];
const isStation = (k: string) => k.includes('OUTPOST') || k.includes('STARBASE');
for (const c of civKeys) {
  const t = treeOf(c), conf = R.empires.find((e: any) => e.key === c)?.compose;
  const l: Record<string, string[]> = {
    ships: [...(t.Ships ?? [])], buildings: [...(t.Buildings ?? [])], yards: [...(t.Shipyards ?? [])],
    batteries: [...(t.OrbitalBatteries ?? [])], stations: [...(t.SpaceStations ?? [])].filter(isStation),
    facilities: [...(t.ProductionFacilities ?? [])]
  };
  if (conf) {
    l.facilities = [...treeOf(conf.facilitiesFrom).ProductionFacilities];
    l.stations = treeOf(conf.stationsFrom).SpaceStations.filter(isStation);
    const extra = treeOf(conf.shipsFrom).Ships.filter((k: string) => conf.shipRoles.includes(RAW[k]?.[1].shipType));
    l.ships.push(...extra);
    notes.push(`${c}: facilities and outposts from ${conf.facilitiesFrom}; ${extra.length} support ship designs from ${conf.shipsFrom}; own combat ships, buildings, shipyards and batteries`);
  }
  // designs with no ship type (construction, science and medical ships) are not in the game
  l.ships = l.ships.filter(k => R.shipTypes[RAW[k]?.[1].shipType]);
  if (!l.facilities.length) l.facilities = [...treeOf(R.minorFacilitiesFrom).ProductionFacilities];
  for (const k of Object.keys(l)) l[k] = l[k].filter(x => RAW[x] || x.startsWith('PRIMITIVE'));
  lists[c] = l;
}

// ---- items
const used = new Set<string>();
for (const c of civKeys) for (const v of Object.values(lists[c])) v.forEach(k => used.add(k));
const keys = [...used].filter(k => RAW[k]).sort();
const id: Record<string, number> = {};
keys.forEach((k, i) => { id[k] = i; });
const KIND: Record<string, string> = { Ships: 'ship', Buildings: 'building', Shipyards: 'yard', OrbitalBatteries: 'battery', SpaceStations: 'station', ProductionFacilities: 'facility' };
const items = keys.map(k => {
  const [group, o] = RAW[k], kind = KIND[group];
  const it: any = { key: k, kind, name: o.name ?? k.replace(/_/g, ' '), cost: o.buildCost ?? 0, tech: FIELDS.map(f => o.tech?.[f] ?? 0) };
  const pre = (o.prerequisites ?? []).map((g: string[]) => g.filter(p => p in id).map(p => id[p])).filter((g: number[]) => g.length);
  // facility prerequisites are the previous tier, enforced by upgrading one tier at a time
  if (pre.length && kind !== 'facility') it.pre = pre;
  const obs = (o.obsoletedItems ?? []).filter((p: string) => p in id).map((p: string) => id[p]);
  if (obs.length) it.obs = obs;
  const ups = (o.upgradeOptions ?? []).filter((p: string) => p in id).map((p: string) => id[p]);
  if (ups.length && kind !== 'facility') it.ups = ups;
  if (kind === 'facility') { it.cat = CATS.indexOf(o.productionCategory); it.out = o.unitOutput; }
  if (kind === 'ship' || kind === 'battery' || kind === 'station') {
    Object.assign(it, {
      hull: o.hullStrength ?? 1, shield: o.shieldStrength ?? 0, recharge: o.shieldRecharge ?? 0,
      beam: o.beamType ? [o.beamType.count, o.beamType.damage, o.beamType.refire] : [0, 0, 0],
      torp: o.torpedoType ? [o.torpedoType.count, o.torpedoType.damage] : [0, 0],
      maint: o.maintenanceCost ?? 0, scan: o.scanPower ?? 0, sensor: o.sensorRange ?? 0
    });
  }
  // colony ships and transports are unarmed, except for the powers the rules name
  if (kind === 'ship' && (o.shipType === 'Colony' || o.shipType === 'Transport') && !R.armedTransportsFor.some((c: string) => lists[c]?.ships.includes(k))) Object.assign(it, { beam: [0, 0, 0], torp: [0, 0] });
  if (kind === 'ship') Object.assign(it, { className: o.className, role: o.shipType, group: R.roleGroups[o.shipType], speed: o.speed ?? 2, man: o.maneuverability ?? 1, sci: o.scienceAbility ?? 0, cloak: o.cloakStrength ?? 0, work: o.workCapacity ?? 0, dil: o.dilithium ? 1 : 0 });
  // expansion pace is tuned here rather than in the converted data
  if (kind === 'ship' && o.shipType === 'Colony') it.cost = Math.floor(it.cost * R.economy.colonyShipCostPct / 100);
  if (kind === 'station') it.type = k.includes('STARBASE') ? 'Starbase' : 'Outpost';
  if (kind === 'battery') it.energy = o.unitEnergyCost ?? 0;
  if (kind === 'yard') Object.assign(it, { energy: o.energyCost ?? 0, slots: o.buildSlots ?? 1, slotEnergy: o.buildSlotEnergyCost ?? 0, slotOut: o.buildSlotOutput ?? 0 });
  if (kind === 'building') {
    it.energy = o.energyCost ?? 0;
    it.restrict = o.restrictions ?? [];
    it.bonus = [];
    for (const b of o.bonuses ?? []) {
      if (SUPPORTED.has(b.type)) it.bonus.push([b.type, b.amount]);
      else unsupported[b.type] = (unsupported[b.type] ?? 0) + 1;
    }
  }
  return it;
});

// ---- buildings the rules add to every civilization's list (rules sections 3 and 4)
const added: number[] = R.addedBuildings.map((a: any) => items.push({ kind: 'building', tech: FIELDS.map(() => 0), ...a }) - 1);

// ---- civilizations
const civOut = civKeys.map(c => {
  const civ = civs[c], home = homes[c], emp = R.empires.find((e: any) => e.key === c);
  const l = lists[c], map = (v: string[]) => v.filter(k => k in id).map(k => id[k]);
  const fac = CATS.map(cat => {
    const chain = l.facilities.filter(k => RAW[k]?.[1].productionCategory === cat);
    chain.sort((a, b) => RAW[a][1].unitOutput - RAW[b][1].unitOutput);
    // tier 0 is Type 1: every game starts at level 1 or higher, so the primitive farm is never used
    return map(chain);
  });
  const rename = emp?.compose?.rename;
  if (rename) for (const i of map([...l.ships, ...l.stations])) items[i].alias = { ...(items[i].alias ?? {}), [c]: items[i].name.replace(rename[0], rename[1]) };
  return {
    key: c, name: civ.longName, short: civ.shortName, type: civ.civilizationType, quadrant: civ.homeQuadrant,
    homeType: races[civ.race]?.homePlanetType ?? 'Terran', empire: !!emp,
    traits: emp?.traits ?? {}, tradePopReq: emp?.tradePopReq ?? T.ResourceTables.TradeRoutePopReq.rows[c]?.[0] ?? T.ResourceTables.TradeRoutePopReq.rows['(Default)'][0],
    moraleBase: (T.MoraleTables.BaseMoraleLevels.rows[c] ?? T.MoraleTables.BaseMoraleLevels.rows['(Default)'])[0],
    moraleDrift: (T.MoraleTables.MoraleDriftRate.rows[c] ?? T.MoraleTables.MoraleDriftRate.rows['(Default)'])[0],
    home: {
      name: home?.name ?? civ.homeSystemName, star: home?.star ?? 'Yellow', bonuses: home?.bonuses ?? [],
      planets: (home?.planets ?? []).map((p: any) => p.MinNumberOfPlanets ? { random: [Number(p.MinNumberOfPlanets), Number(p.MaxNumberOfPlanets)] } : { size: p.Size, type: p.Type, moons: p.moons?.length ?? 0 })
    },
    tree: { ships: map(l.ships), buildings: [...map(l.buildings), ...added], yards: map(l.yards), batteries: map(l.batteries), stations: map(l.stations), facilities: fac }
  };
}).filter(c => c.home.planets.length);

// ---- ship types and class names (rules section 6). A design shared by two civilizations keeps a name for each.
for (const c of civKeys) {
  if (!civOut.some(x => x.key === c)) continue;
  const seen: Record<string, number> = {};
  const ships = civOut.find(x => x.key === c)!.tree.ships.map(i => items[i]);
  // weakest first, so the names follow the line's progression
  ships.sort((a, b) => a.cost - b.cost || (a.key < b.key ? -1 : 1));
  for (const it of ships) {
    const type = R.shipTypes[it.role];
    if (!type) continue;
    it.type = type;
    const names: string[] | undefined = R.classNames[c]?.[type];
    if (!names) continue;
    const k = seen[type] ?? 0;
    seen[type] = k + 1;
    (it.cls ??= {})[c] = names[Math.min(k, names.length - 1)];
  }
}

// ---- tables
const rows = (t: any) => Object.fromEntries(Object.entries<any>(t.rows).map(([k, v]) => [k, v.length === 1 ? v[0] : v]));
const U = T.UniverseTables;
const dist = (name: string) => rows(U[name]);
const me = T.MoraleTables.MoraleEventResults;
const moraleEvents = civOut.map(c => {
  const col = Math.max(0, me.columns.indexOf(c.key));
  return Object.fromEntries(Object.entries<string>(R.morale.events).map(([k, row]) => [k, me.rows[row]?.[col] ?? 0]));
}).slice(0, R.empires.length);
// a label with no effect of its own is not a level: its band joins the one below
const labels = Object.values<any>(T.MoraleTables.MoraleLabels.rows).map(r => [r[0], r[1]]).sort((a, b) => a[0] - b[0]).filter(r => r[1] in R.morale.effects);
const sh = T.ShipTables;
const rankNames = Object.values<any>(sh.ExperienceRanks.rows).sort((a, b) => a[0] - b[0]);
const pct = (t: any, k: string) => Math.round(t.rows[k][0] * 100);

const game = {
  rules: R, fields: FIELDS, cats: CATS,
  research: research.map((f: any) => ({ name: f.name, cost: f.levels.map((l: any) => l.cost), levels: f.levels.map((l: any) => l.name) })),
  startLevels: T.GameOptionTables.StartingTechLevels.rows,
  items, civs: civOut,
  tables: {
    starTypes: rows(U.StarTypeDist), starSize: dist('StarTypeModToPlanetSizeDist'), starType: dist('StarTypeModToPlanetTypeDist'),
    slotSize: dist('SlotModToPlanetSizeDist'), slotType: dist('SlotModToPlanetTypeDist'), sizeType: dist('PlanetSizeModToPlanetTypeDist'),
    sizeMoon: dist('PlanetSizeModToMoonSizeDist'), typeMoon: dist('PlanetTypeModToMoonSizeDist'),
    sizeCols: U.SlotModToPlanetSizeDist.columns, typeCols: U.SlotModToPlanetTypeDist.columns,
    maxPop: { cols: U.PlanetMaxPop.columns, rows: rows(U.PlanetMaxPop) },
    growth: rows(U.PlanetGrowthRate), moraleEvents, moraleLabels: labels,
    accuracy: rankNames.map(r => pct(sh.AccuracyModifiers, r[1])),
    damageControl: rankNames.map(r => pct(sh.DamageControlModifiers, r[1])),
    ranks: rankNames.map(r => r[0]), rankNames: rankNames.map(r => r[1]),
    memory: Object.fromEntries(Object.entries<any>(T.DiplomacyTables.RelationshipMemoryWeights.rows).map(([k, v]) => [k, v])),
    regard: rows(T.DiplomacyTables.RegardLevels),
    // each row is a range: [most, least]
    attitude: rows(T.LeaderTables.AttitudeModifiers).BaseAttitude, refuseAttitude: rows(T.LeaderTables.AttitudeThresholds)
  },
  starNames: read('botf2/starNames.json'), nebulaNames: read('botf2/nebulaNames.json'),
  events: read('events.json'),
  report: { unsupportedBonuses: unsupported, notes }
};
const unexplained = Object.keys(unsupported).filter(k => !R.inactiveBonuses[k]);
if (unexplained.length) throw new Error(`bonus types neither active nor explained in rules.json: ${unexplained.join(', ')}`);
writeFileSync(new URL('game.json', here), JSON.stringify(game) + '\n');
console.log(`items ${items.length}, civs ${civOut.length}`);
console.log('unsupported building bonuses (inactive):', JSON.stringify(unsupported));
for (const n of notes) console.log(n);
for (const c of civOut.slice(0, 5)) {
  const war = c.tree.ships.map(i => items[i]).filter(s => s.group < 3).map(s => Math.max(...s.tech));
  console.log(c.key, 'ships', c.tree.ships.length, 'first warship tech', Math.min(...war), 'facility tiers', c.tree.facilities.map(f => f.length).join('/'));
}
