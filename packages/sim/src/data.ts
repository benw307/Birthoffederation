import game from '../../data/game.json' with { type: 'json' };

export type Item = {
  key: string; kind: 'facility' | 'ship' | 'building' | 'yard' | 'battery' | 'station'; name: string; cost: number; tech: number[];
  pre?: number[][]; obs?: number[]; ups?: number[]; cat?: number; out?: number; alias?: Record<string, string>;
  hull?: number; shield?: number; recharge?: number; beam?: number[]; torp?: number[]; maint?: number; scan?: number; sensor?: number;
  role?: string; type?: string; cls?: Record<string, string>; className?: string; art?: string; group?: number; speed?: number; man?: number; sci?: number; cloak?: number; work?: number; dil?: number;
  energy?: number; slots?: number; slotEnergy?: number; slotOut?: number; restrict?: string[]; bonus?: [string, number][];
};
/** `tf` is terraforming progress. */
export type Planet = { size: string; type: string; moons: number; tf?: number };
export type Civ = {
  key: string; name: string; short: string; type: string; quadrant: string; homeType: string; empire: boolean;
  traits: Record<string, number>; tradePopReq: number; moraleBase: number; moraleDrift: number;
  home: { name: string; star: string; bonuses: string[]; planets: (Planet & { random?: number[] })[] };
  start?: Record<string, number[]>; tree: { ships: number[]; buildings: number[]; yards: number[]; batteries: number[]; stations: number[]; facilities: number[][] };
};

export const G = game as any;
export const R = G.rules;
export const ITEMS = G.items as Item[];
export const CIVS = G.civs as Civ[];
export const TAB = G.tables;
export const NE: number = R.empires.length;
export const FIELDS = G.fields as string[];
export const FOOD = 0, INDUSTRY = 1, ENERGY = 2, RESEARCH = 3, INTEL = 4, NC = 5;
