// The power being spoken to, face to face: their emblem, their flagship over their own world, what they are saying
// and how they feel about you.
import { court, insigniaUrl, worldArt } from '../art.ts';
import { Globe } from '../Globe.tsx';
import { useClient } from '../client.ts';
import ui from '../../../../packages/data/ui.json' with { type: 'json' };
import type { ContactView } from '../../../../packages/worker/src/protocol.ts';

const MESSAGES = ui.messages as Record<string, string[]>;
const AIR: Record<string, string> = { fed: '#7fb8ff', kli: '#ff7a4a', rom: '#6ff0bb', car: '#f0b546', fer: '#ff9a3c' };

/** The empire's own colours, or none for a minor race. */
export function useSkin(id: number) {
  return useClient().game?.powers.get(id)?.skin;
}

export function Portrait({ v, id }: { v: ContactView; id: number }) {
  const skin = useSkin(id), c = v.contact;
  const home = skin ? court(skin) : null;
  const world = home?.world ?? worldArt(v.race.home ?? c.name, [{ type: 'terran' }], 0, id).url;
  const offer = v.incoming[0];
  const greeting = ui.greetings[c.war ? 'war' : c.sympathy < 400 ? 'cold' : c.sympathy < 650 ? 'neutral' : 'warm'];
  return (
    <div className={`portrait ${skin ? 'major' : 'minor'}`}>
      <div className="sky" aria-hidden="true">
        {c.alive ? <Globe className="horizon" url={world} r={skin ? 190 : 130} clouds={.1} cities atmosphere={skin ? AIR[skin] : '#9fc6ff'} rotation={.15} light={[-.75, -.6, .35]} /> : null}
        {home?.ship && c.alive ? <img className="flagship" src={home.ship} alt="" /> : null}
      </div>
      <img className="emblem" src={insigniaUrl(c.insignia)} alt="" />
      <h2 className="who">{c.name}</h2>
      <p className="standing">{c.relation}{c.until ? ` until turn ${c.until}` : ''}{c.mortal ? ' · mortal enemy' : ''}</p>
      {c.alive ? <>
        <q>{offer ? MESSAGES[offer.kind]?.[0] ?? greeting : greeting}</q>
        <div className="mood" role="img" aria-label={`${c.word} toward you, ${c.sympathy} of 1,000`}><i style={{ left: `${Math.max(2, Math.min(98, c.sympathy / 10))}%` }} /></div>
        <div className="scale" aria-hidden="true"><span>War</span><b>{c.word} toward you</b><span>Alliance</span></div>
      </> : null}
    </div>
  );
}
