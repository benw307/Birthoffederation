// The cleared BotF2 art the screens use (CC BY-SA 2.0, see assets/botf2/README.md), as URLs the build hashes.
const named = (files: Record<string, unknown>) => new Map(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url as string]));
const insignias = named(import.meta.glob('../../../assets/botf2/insignias/*.webp', { eager: true, query: '?url', import: 'default' }));
const ships = named(import.meta.glob('../../../assets/botf2/ships/*.webp', { eager: true, query: '?url', import: 'default' }));
const planets = named(import.meta.glob('../../../assets/botf2/planets/*.webp', { eager: true, query: '?url', import: 'default' }));
const stars = named(import.meta.glob('../../../assets/botf2/stars/{*,map/*}.webp', { eager: true, query: '?url', import: 'default' }));

const stations = named(import.meta.glob(['../../../assets/botf2/stations/*.webp', '../../../assets/botf2/batteries/*.webp'], { eager: true, query: '?url', import: 'default' }));
/** A ship, outpost, starbase or orbital battery, as a battle draws it. */
export const unitUrl = (name: string) => shipUrl(name) ?? stations.get(name) ?? stations.get(name + '_i') ?? stations.get(name.replace(/_i+$/, ''));

export const insigniaUrl = (name: string) => insignias.get(name) ?? insignias.get('__default')!;
export const shipUrl = (name: string) => ships.get(name) ?? ships.get(name + '_i');
export const planetUrl = (type: string) => planets.get(`${type}01`) ?? planets.get('barren01')!;
export const starUrl = (name: string) => stars.get(name) ?? stars.get('star4')!;
