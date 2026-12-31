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
  const it: any = { key: k, kind,
    // the source has no names for orbital batteries, only keys such as FED_ORBITAL_BATTERY_II
    name: o.name ?? k.replace(/^.*(?=ORBITAL)/, '').split('_').map((w: string) => /^I+V?$/.test(w) ? w : w[0] + w.slice(1).toLowerCase()).join(' '), cost: o.buildCost ?? 0, tech: FIELDS.map(f => o.tech?.[f] ?? 0) };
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

// ---- ship types
for (const c of civOut) for (const i of c.tree.ships) { const type = R.shipTypes[items[i].role]; if (type) items[i].type = type; }

// ---- ship lines (rules section 6): each empire's models era by era, with its own name for each.
// A model the source data lacks takes figures between its neighbours in the line and uses a neighbour's picture.
const ERAS: string[] = Object.keys(R.setup.levels);
const BETWEEN = ['cost', 'hull', 'shield', 'recharge', 'beam', 'torp', 'maint', 'scan', 'sensor', 'speed', 'man', 'sci', 'cloak', 'work'];
const scaled = (a: any, b: any, f: number): any => Array.isArray(a) ? a.map((v, k) => scaled(v, b[k], f)) : Math.round(a + (b - a) * f);
const times = (a: any, f: number): any => Array.isArray(a) ? a.map(v => times(v, f)) : Math.round(a * f);
/** A model's tech needs, moved so that it first appears in the given era. */
const inEra = (tech: number[], era: number): number[] => {
  const cap = R.setup.levels[ERAS[era]].tech, below = era ? R.setup.levels[ERAS[era - 1]].tech : 0, top = Math.max(...tech);
  if (top > below && top <= cap) return tech;
  return top > cap ? tech.map(v => Math.min(v, cap)) : tech.map(v => v === top ? cap : v);
};
for (const [civ, lines] of Object.entries<Record<string, [string, string, string][]>>(R.shipLines)) {
  const tree = civOut.find(x => x.key === civ)!.tree.ships;
  for (const cells of Object.values(lines)) {
    cells.forEach(([era, key, name], n) => {
      if (!(key in id)) {
        const before = cells.slice(0, n).map((c, k) => [c, k] as const).filter(([c]) => c[1] in RAW).pop();
        const after = cells.map((c, k) => [c, k] as const).find(([c, k]) => k > n && c[1] in RAW);
        const from = items[id[(before ?? after)![0][1]]], to = after && items[id[after[0][1]]];
        const it: any = { ...from, key, name, art: from.art ?? from.key.toLowerCase() };
        delete it.ups; delete it.cls; delete it.obs;
        for (const f of BETWEEN) it[f] = before && after ? scaled(from[f], to[f], (n - before[1]) / (after[1] - before[1])) : times(from[f], before ? 1.15 : 0.85);
        it.tech = inEra(from.tech, ERAS.indexOf(era));
        id[key] = items.push(it) - 1;
      } else if (era !== 'Later') items[id[key]].tech = inEra(items[id[key]].tech, ERAS.indexOf(era));
      if (!tree.includes(id[key])) tree.push(id[key]);
      (items[id[key]].cls ??= {})[civ] = name;
    });
  }
  const listed = new Set(Object.values(lines).flat().map(c => id[c[1]]));
  const missed = tree.filter(i => !listed.has(i));
  if (missed.length) throw new Error(`${civ}: no ship line holds ${missed.map(i => items[i].key).join(', ')}`);
}
// every model gives way to the later ones of its type in the same line
const later = new Map<number, Set<number>>();
for (const lines of Object.values<Record<string, [string, string, string][]>>(R.shipLines)) for (const cells of Object.values(lines)) {
  const line = cells.map(c => id[c[1]]);
  line.forEach((i, n) => { const set = later.get(i) ?? new Set<number>(); line.slice(n + 1).filter(u => items[u].type === items[i].type).forEach(u => set.add(u)); later.set(i, set); });
}
for (const [i, set] of later) { delete items[i].obs; if (set.size) items[i].ups = [...set]; else delete items[i].ups; }
// the ships each empire starts with, era by era
for (const c of civOut.filter(x => x.empire)) {
  const lines: Record<string, [string, string, string][]> = R.shipLines[c.key];
  const cell = (line: string, era: string) => { const found = lines[line]?.find(x => x[0] === era); return found && id[found[1]]; };
  (c as any).start = Object.fromEntries(ERAS.map((era, n) => {
    const ships = R.fleet.startShips.map((line: string) => cell(line, era));
    // an empire with no escort line takes the warship before its newest
    if (R.setup.levels[era].extraShip) ships.push(cell(R.fleet.extraShipLine, era) ?? cell('Warship', ERAS[n - 1]));
    return [era, ships.filter((i: number | undefined) => i !== undefined)];
  }));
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
