// The cleared BotF2 art the screens use (CC BY-SA 2.0, see assets/botf2/README.md), as URLs the build hashes.
const named = (files: Record<string, unknown>) => new Map(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url as string]));
const insignias = named(import.meta.glob('../../../assets/botf2/insignias/*.webp', { eager: true, query: '?url', import: 'default' }));
const ships = named(import.meta.glob('../../../assets/botf2/ships/*.webp', { eager: true, query: '?url', import: 'default' }));
const shipyards = named(import.meta.glob('../../../assets/botf2/shipyards/*.webp', { eager: true, query: '?url', import: 'default' }));
const planets = named(import.meta.glob('../../../assets/botf2/planets/*.webp', { eager: true, query: '?url', import: 'default' }));
const stars = named(import.meta.glob('../../../assets/botf2/stars/{*,map/*}.webp', { eager: true, query: '?url', import: 'default' }));

const stations = named(import.meta.glob(['../../../assets/botf2/stations/*.webp', '../../../assets/botf2/batteries/*.webp'], { eager: true, query: '?url', import: 'default' }));
/** A ship, outpost, starbase or orbital battery, as a battle draws it. */
export const unitUrl = (name: string) => shipUrl(name) ?? stations.get(name) ?? stations.get(name + '_i') ?? stations.get(name.replace(/_i+$/, ''));

export const insigniaUrl = (name: string) => insignias.get(name) ?? insignias.get('__default')!;
export const shipUrl = (name: string) => ships.get(name) ?? ships.get(name + '_i');
export const planetUrl = (type: string) => planets.get(`${type}01`) ?? planets.get('barren01')!;

/** Worlds with a picture of their own: by system name, the type of the planet that carries it. */
const NAMED: Record<string, [string, string]> = {
  "Qo'noS": ['qonos', 'jungle'], Romulus: ['romulus', 'terran'], Cardassia: ['cardassia', 'desert'], Ferenginar: ['ferenginar', 'oceanic'],
  Vulcan: ['vulcan', ''], Andoria: ['andoria', ''], Trill: ['trill', ''], Betazed: ['betazed', ''], Benzar: ['benzar', ''], Talax: ['talax', ''],
  Tholia: ['tholia', ''], Denobula: ['denobula', ''], Coridan: ['coridan', ''], Ardana: ['ardana', ''], Aldea: ['aldea', ''], Remus: ['remus', '']
};
const SOL = ['mercury', 'venus', 'earth', 'mars', '', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
const count = new Map<string, number>();
for (const name of planets.keys()) { const m = /^(.*?)(\d\d)$/.exec(name); if (m) count.set(m[1], Math.max(count.get(m[1]) ?? 0, Number(m[2]))); }

/**
 * The picture of planet k of a system: its own where the art has one, else one of the pictures of its kind, the same
 * one every time.
 */
export function worldArt(system: string, list: { type: string }[], k: number, seed = 0): { url: string; name: string } {
  const type = list[k]?.type.replace(/ /g, '') ?? 'barren';
  let name = '';
  if (system === 'Sol' && list.length === SOL.length) name = SOL[k];
  const own = NAMED[system];
  if (own && !name && k === list.findIndex(p => own[1] ? p.type === own[1] : !['gas giant', 'asteroids', 'barren', 'volcanic', 'demon'].includes(p.type))) name = own[0];
  if (!name || !planets.has(name)) {
    const many = count.get(type) ?? 1;
    name = `${type}${String((seed * 7 + k * 3) % many + 1).padStart(2, '0')}`;
  }
  const url = planets.get(name) ?? planetUrl(type);
  return { url, name };
}
export const shipyardUrl = (art: string) => shipyards.get(art) ?? shipyards.get(`${art}_i`);
export const starUrl = (name: string) => stars.get(name) ?? stars.get('star4')!;

/** The ship and homeworld that stand for an empire when it is spoken to, by its skin. */
const COURT: Record<string, [ship: string, system: string, types: string[], k: number]> = {
  fed: ['fed_command_ship_iii', 'Sol', Array(10).fill('terran'), 2], kli: ['kling_command_ship_iii', "Qo'noS", ['jungle'], 0],
  rom: ['rom_command_ship_iii', 'Romulus', ['terran'], 0], car: ['card_command_ship_iii', 'Cardassia', ['desert'], 0],
  fer: ['ferengi_marauder_ii', 'Ferenginar', ['oceanic'], 0]
};
export const court = (skin: string) => {
  const [ship, system, types, k] = COURT[skin] ?? COURT.fed;
  return { ship: shipUrl(ship), world: worldArt(system, types.map(type => ({ type })), k).url };
};
