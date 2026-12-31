// Diplomacy: everyone the player has met, what they think and why, what can be offered to them, what has passed
// between the two, and who they are.
import { useEffect, useState } from 'react';
import { client, useQuery } from '../client.ts';
import { insigniaUrl } from '../art.ts';
import { Portrait, useSkin } from './Portrait.tsx';
import { Screen, Confirm, signed } from './common.tsx';
import ui from '../../../../packages/data/ui.json' with { type: 'json' };
import type { Action, Contact, ContactView, DiploView, LogLine, OfferKind } from '../../../../packages/worker/src/protocol.ts';

const MESSAGES = ui.messages as Record<string, string[]>;
const TABS = ['Active', 'Propose', 'Event', 'Race Info'] as const;
export type DiploTab = typeof TABS[number];

/** Sympathy as the nine words and a bar. */
export function Sympathy({ value, word, label }: { value: number; word: string; label: string }) {
  return (
    <span className="symp">
      <span className="row between"><span className="dim">{label}</span><b>{word}</b></span>
      <span className="bar" role="img" aria-label={`${word}, ${value} of 1,000`}><i style={{ width: `${value / 10}%` }} /></span>
    </span>
  );
}

export function Diplomacy({ rev, start, onClose, onShow }: { rev: number; start?: number; onClose: () => void; onShow: (cell: number) => void }) {
  const data = useQuery<DiploView>({ q: 'diplomacy' }, rev);
  const [who, setWho] = useState<number | null>(start ?? null);
  const [showTrust, setShowTrust] = useState(false);
  const row = (c: Contact) => (
    <button key={c.id} className={`option contact ${wide && c.id === shown ? 'picked' : ''}`} aria-current={wide && c.id === shown || undefined} data-testid="contact" data-id={c.id} data-empire={c.empire} onClick={() => setWho(c.id)}>
      <img className="ins" src={insigniaUrl(c.insignia)} alt="" width={40} height={40} />
      <span className="grow">
        <b className="block">{c.name}{c.offers ? <span className="chip own"> {c.offers} offer{c.offers > 1 ? 's' : ''}</span> : null}</b>
        <span className={`note block ${c.war ? 'bad' : ''}`}>{c.relation}{c.until ? ` until turn ${c.until}` : ''}{c.mortal ? ' · mortal enemy' : ''}</span>
        {c.alive ? <Sympathy value={c.sympathy} word={c.word} label="Toward you" /> : null}
      </span>
      <span className="gold" aria-hidden="true">&#8250;</span>
    </button>
  );
  // a wide screen keeps the list beside the power chosen from it
  const wide = useWide();
  const shown = wide ? who !== null && data?.contacts.some(c => c.id === who) ? who : data?.contacts[0]?.id ?? null : who;
  // a power seen on the map but never met has no page
  if (!wide && who !== null && (!data || data.contacts.some(c => c.id === who))) return <Detail id={who} rev={rev} onBack={() => setWho(null)} onClose={onClose} onShow={onShow} />;
  const empires = data?.contacts.filter(c => c.empire) ?? [], minors = data?.contacts.filter(c => !c.empire) ?? [];
  return (
    <Screen id="diplomacy" title="Diplomacy" sub="Tap a power to talk, or to declare war" onClose={onClose}>
      {!data ? <p className="dim">Loading…</p> : <div className={wide ? 'split' : 'plain'}><div className="rows">
        <div className="panel" data-testid="trust">
          <div className="row between"><h2>Your word is trusted</h2><b>{data.trust} of 1,000</b></div>
          <span className="bar gold"><i style={{ width: `${data.trust / 10}%` }} /></span>
          <p className="note">Keeping treaties raises it. Breaking one costs it dearly, and others then ask more of you.</p>
          <button className="btn" aria-expanded={showTrust} onClick={() => setShowTrust(!showTrust)}>{showTrust ? 'Hide' : 'Why'}</button>
          {showTrust ? <>
            <div className="kv"><span>Where everyone starts</span><b>{data.trustStart}</b></div>
            {data.trustLog.map((t, i) => <div className="kv" key={i}><span>{t.label}<small className="dim block">Turn {t.turn}</small></span><b>{signed(t.w)}</b></div>)}
          </> : null}
        </div>
        <h2>Empires</h2>
        {empires.map(row)}
        {data.unmetEmpires ? <p className="dim">{data.unmetEmpires} empire{data.unmetEmpires > 1 ? 's' : ''} not yet met. Send scouts.</p> : null}
        <h2>Minor races</h2>
        {minors.map(row)}
        {!minors.length ? <p className="dim">None met yet. A scout that finds their system makes contact.</p> : null}
        {data.wanted.length ? <div className="panel" data-testid="wanted">
          <h2>Well-known races to find</h2>
          <p className="note">These have fixed homes on this map. Each has something only they can build, which becomes yours if they join.</p>
          {data.wanted.map(w => <div className="kv" key={w.name}>
            <span><img className="ins" src={insigniaUrl(w.insignia)} alt="" width={24} height={24} /> {w.name}<small className="dim block">{w.system ? `Their star, ${w.system}, is on your map: send a ship there.` : 'Not found yet.'}</small></span>
            {w.cell !== null ? <button className="btn" aria-label={`Show ${w.name} on the map`} onClick={() => onShow(w.cell!)}>Show</button> : null}
          </div>)}
        </div> : data.unmetMinors ? <p className="dim">{data.unmetMinors} more out there.</p> : null}
      </div>
        {wide && shown !== null ? <Detail key={shown} beside id={shown} rev={rev} onBack={() => setWho(null)} onClose={onClose} onShow={onShow} /> : null}
      </div>}
    </Screen>
  );
}

const WIDE = '(min-width:1000px) and (min-height:600px)';
function useWide() {
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => { const q = matchMedia(WIDE), f = () => setWide(q.matches); q.addEventListener('change', f); return () => q.removeEventListener('change', f); }, []);
  return wide;
}

function Detail({ id, rev, onBack, onClose, onShow, beside }: { beside?: boolean; id: number; rev: number; onBack: () => void; onClose: () => void; onShow: (cell: number) => void }) {
  const v = useQuery<ContactView>({ q: 'contact', id }, rev);
  const [tab, setTab] = useState<DiploTab>('Active');
  const [war, setWar] = useState(false);
  const [error, setError] = useState('');
  const act = (a: Action) => client.act(a).then(e => { setError(e ?? ''); return e; });
  const c = v?.contact;
  const skin = useSkin(id), theirs = skin ? `skin-${skin}` : '';
  const body = <>
      {!v || !c ? <p className="dim">Loading…</p> : <div className="rows">
        {error ? <p className="alert bad" role="alert">{error}</p> : null}
        <Portrait v={v} id={id} />
        {tab === 'Active' && v.incoming.length ? <Incoming v={v} act={act} /> : null}
        {v.warPending ? <p className="alert bad">War is declared. It takes effect when you end the turn.</p> : null}
        {v.warPending
          ? <button className="btn" data-testid="war-undo" onClick={() => void act({ a: 'withdraw', to: id, kind: 'war' })}>Take back the declaration</button>
          : v.warWhy ? <p className="note">{v.warWhy}</p>
            : <button className="btn warbtn" data-testid="declare-war" onClick={() => setWar(true)}>&#9876; Declare war</button>}
        <div className="tabs" role="tablist">{TABS.map(t => <button key={t} role="tab" aria-selected={t === tab} className={`btn ${t === tab ? 'on' : ''}`} onClick={() => setTab(t)}>{t}</button>)}</div>
        {tab === 'Active' ? <Active v={v} act={act} /> : tab === 'Propose' ? <Propose key={id} v={v} act={act} /> : tab === 'Event' ? <Events list={v.events} /> : <RaceDetail v={v} onShow={onShow} />}
      </div>}
      {war && v ? <Confirm text={`Declare war on the ${v.contact.name}? ${v.warNote.join(' ')}`} yes="Declare war" onNo={() => setWar(false)} onYes={() => { setWar(false); void act({ a: 'war', to: id }); }} /> : null}
  </>;
  if (beside) return <div className={`detail onscreen ${theirs}`} data-testid="diplo-detail">{body}</div>;
  return (
    <Screen id="diplomacy" title={c?.name ?? 'Diplomacy'} sub={c?.relation} onClose={onClose} className={`onscreen ${theirs}`}
      tools={<button className="btn" data-testid="diplo-back" onClick={onBack}>All powers</button>}>
      {body}
    </Screen>
  );
}

type Act = (a: Action) => Promise<string | undefined>;

/** What they have asked of you, answered in their own colours. */
function Incoming({ v, act }: { v: ContactView; act: Act }) {
  return (
    <>
      {v.incoming.map(q => <div className="answers" key={q.id} data-testid="incoming">
        <h3>{q.label}</h3>
        <p className="small">{[q.terms, q.means].filter(Boolean).join('. ')}</p>
        {v.warPending ? <p className="note">You are declaring war on them, so this cannot be accepted.</p> : null}
        <div className="two"><button className="btn pri" disabled={!q.can || v.warPending} onClick={() => void act({ a: 'reply', id: q.id, accept: true })}>Accept</button>
          <button className="btn" onClick={() => void act({ a: 'reply', id: q.id, accept: false })}>Refuse</button></div>
      </div>)}
    </>
  );
}

function Active({ v, act }: { v: ContactView; act: Act }) {
  const id = v.contact.id;
  return (
    <>
      {v.pending.length || v.giftPending ? <div className="panel">
        <h2>Sent this turn</h2>
        <p className="note">They answer when you end the turn.</p>
        {v.pending.map(p => <div className="kv" key={p.kind}><span>{p.label}<small className="dim block">{p.terms}</small></span><button className="btn" onClick={() => void act({ a: 'withdraw', to: id, kind: p.kind })}>Take back</button></div>)}
        {v.giftPending ? <div className="kv"><span>A gift</span><button className="btn" onClick={() => void act({ a: 'withdraw', to: id, kind: 'gift' })}>Take back</button></div> : null}
      </div> : null}
      <div className="panel">
        <h2>Between you now</h2>
        {v.active.map(line => <p key={line}>{line}</p>)}
      </div>
      {v.aims.length ? <div className="panel" data-testid="aims">
        <h2>What they are after</h2>
        {v.aims.map(line => <p key={line}>{line}</p>)}
      </div> : null}
      <div className="panel" data-testid="causes">
        <h2>Why they feel as they do</h2>
        {v.causes.map(x => <div className="kv" key={x.label}><span>{x.label}{x.times > 1 ? ` ×${x.times}` : ''}{x.turn ? <small className="dim block">Last on turn {x.turn}</small> : null}</span>
          <b className={x.turn === null && x.label.startsWith('Where') ? '' : x.w >= 0 ? 'ok' : 'bad'}>{x.label.startsWith('Where') ? x.w : signed(x.w)}</b></div>)}
        <p className="note">Feelings fade with time. The total stays between 0 and 1,000.</p>
      </div>
    </>
  );
}

function Propose({ v, act }: { v: ContactView; act: Act }) {
  const [kind, setKind] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const open = v.offers.find(o => o.kind === kind && !o.why);
  if (open) return <Compose v={v} offer={open} act={act} onDone={sent => { setKind(null); setSaid(sent); }} />;
  return (
    <>
      {said ? <p className="alert" role="status">{said}</p> : null}
      <div className="panel">
        <h2>What will you offer?</h2>
        {v.offers.map(o => <div key={o.kind} className="offer">
          <button className="btn" data-offer={o.kind} disabled={!!o.why} onClick={() => { setSaid(''); setKind(o.kind); }}>{o.label}</button>
          <span className="note">{o.why ?? o.means}</span>
        </div>)}
      </div>
    </>
  );
}

const CREDITS = [0, 250, 500, 1000, 2500, 5000];

function Compose({ v, offer, act, onDone }: { v: ContactView; offer: OfferKind; act: Act; onDone: (sent: string) => void }) {
  const { kind } = offer, to = v.contact.id, minor = !v.contact.empire;
  const [tone, setTone] = useState(0);
  const [third, setThird] = useState(offer.thirds?.[0]?.id);
  const [credits, setCredits] = useState(kind === 'gift' ? v.gift : kind === 'request' && minor && third !== undefined ? offer.price![third] : kind === 'request' ? 500 : 0);
  const [perTurn, setPerTurn] = useState(false);
  const [turns, setTurns] = useState(offer.turns);
  const [system, setSystem] = useState<number | undefined>(undefined);
  const [join, setJoin] = useState(false);
  const systems = kind === 'request' ? v.systems.demand : v.systems.give;
  const amounts = [...new Set([...CREDITS, credits])].filter(n => kind !== 'gift' || n).sort((a, b) => a - b);
  const message = MESSAGES[kind][tone % MESSAGES[kind].length];
  const send = () => {
    const action: Action = kind === 'gift'
      ? { a: 'gift', to, amount: credits, ...system !== undefined && { system } }
      : {
        a: 'propose', to, kind, ...offer.thirds && { third }, ...credits > 0 && { credits }, ...credits > 0 && perTurn && { perTurn },
        ...turns !== undefined && !minor && { turns }, ...system !== undefined && { system }, ...kind === 'warPact' && join && { join }
      };
    void act(action).then(e => { if (!e) onDone(`${offer.label} sent. ${kind === 'gift' ? 'It arrives' : 'They answer'} when you end the turn.`); });
  };
  const nothing = kind === 'gift' && !credits && system === undefined;
  return (
    <div className="panel compose" data-testid="compose">
      <h2>{offer.label}</h2>
      <p className="note">{offer.means}</p>
      <blockquote data-testid="message">“{message}”</blockquote>
      {offer.thirds ? <label className="field"><span>{minor ? 'Empire to drop' : 'Enemy'}</span>
        <select value={third} onChange={e => { const n = Number(e.target.value); setThird(n); if (kind === 'request' && minor) setCredits(offer.price![n]); }}>
          {offer.thirds.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label> : null}
      {kind !== 'ceaseFire' || !minor ? <label className="field"><span>{kind === 'request' && !minor ? 'Credits demanded' : 'Credits'}</span>
        <select value={credits} onChange={e => setCredits(Number(e.target.value))} aria-label="Credits">
          {amounts.map(n => <option key={n} value={n}>{n ? n.toLocaleString('en-US') : 'None'}</option>)}</select></label> : null}
      {credits && kind !== 'gift' && kind !== 'request' ? <label className="check"><input type="checkbox" checked={perTurn} onChange={() => setPerTurn(!perTurn)} />Pay each turn, not at once</label> : null}
      {!minor && systems.length ? <label className="field"><span>{kind === 'request' ? 'System demanded' : 'Territory'}</span>
        <select value={system ?? ''} onChange={e => setSystem(e.target.value === '' ? undefined : Number(e.target.value))}>
          <option value="">None</option>{systems.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label> : null}
      {turns !== undefined && !minor ? <label className="field"><span>Duration</span>
        <select value={turns} onChange={e => setTurns(Number(e.target.value))}>{v.durations.map(n => <option key={n} value={n}>{n ? `${n} turns` : 'No end date'}</option>)}</select></label> : null}
      {kind === 'warPact' ? <label className="check"><input type="checkbox" checked={join} onChange={() => setJoin(!join)} />Declare war on them too</label> : null}
      <p className="note">You have {v.credits.toLocaleString('en-US')} credits.</p>
      <div className="acts">
        <button className="btn pri" data-testid="send" disabled={nothing} onClick={send}>Send</button>
        <button className="btn" data-testid="tone" onClick={() => setTone(tone + 1)}>Change Tone</button>
        <button className="btn" data-testid="cancel-offer" onClick={() => onDone('')}>Cancel</button>
      </div>
    </div>
  );
}

export function Events({ list }: { list: LogLine[] }) {
  return (
    <div className="panel" data-testid="diplo-events">
      <h2>What has passed</h2>
      {list.map((e, i) => <div className="kv wraps" key={i}><span><b className={`block ${e.tone === 'good' ? 'ok' : e.tone === 'bad' ? 'bad' : ''}`}>{e.title}</b><small className="dim block">Turn {e.turn}{e.detail ? ` · ${e.detail}` : ''}</small></span></div>)}
      {!list.length ? <p className="dim">Nothing yet.</p> : null}
    </div>
  );
}

/** Who they are, and for a minor race the road to Membership. Also used by the First Contact window. */
export function RaceDetail({ v, onShow }: { v: ContactView; onShow?: (cell: number) => void }) {
  const r = v.race, path = r.path;
  return (
    <>
      {path ? <div className="panel" data-testid="path">
        <h2>The road to Membership</h2>
        <Sympathy value={path.now} word={path.word} label="Now" />
        <ol className="path">{path.steps.map(s => <li key={s.label} className={s.done ? 'done' : ''}>
          <b>{s.done ? '✓ ' : ''}{s.label}</b>{s.need && !s.done ? <span className="chip">about {s.need.word} ({s.need.value})</span> : null}
          <span className="note block">{s.how}</span></li>)}</ol>
        {path.blocked ? <p className="alert">{path.blocked}</p> : null}
        <p className="note">A gift of {path.giftCredits} credits raises their goodwill by {path.giftRaises}. Each leader is a little easier or harder to please than the number shown.</p>
      </div> : null}
      {r.buildings.length ? <div className="panel" data-testid="special">
        <h2>Only they can build</h2>
        {r.buildings.map(b => <div className="kv wraps" key={b.name}><span><b className="block">{b.name}</b><small className="dim block">{b.detail}</small></span></div>)}
        <p className="note">Yours to build in their system once they join you.</p>
      </div> : null}
      <div className="panel">
        <h2>{r.name}</h2>
        {path ? <div className="kv"><span>Home system</span>{r.home ? <b>{r.home}</b> : <span className="dim">not seen</span>}</div> : null}
        {r.homeCell !== null && onShow ? <button className="btn" onClick={() => onShow(r.homeCell!)}>&#8982; Show on map</button> : null}
        {r.text.split('\n').filter(Boolean).map((p, i) => <p className="small" key={i}>{p}</p>)}
      </div>
    </>
  );
}

const CROWD = 3;
/** Shown for each power met for the first time, one after another. */
export function FirstContact({ rev, onTalk, onShow }: { rev: number; onTalk: (id: number) => void; onShow: (cell: number) => void }) {
  const list = useQuery<ContactView[]>({ q: 'newContacts' }, rev);
  const [more, setMore] = useState(false);
  if (!list?.length) return null;
  // rival empires are introduced one by one; a crowd of minor races met at once shares a window
  const v = list.find(x => x.contact.empire) ?? list[0];
  const c = v.contact, done = () => { setMore(false); return client.act({ a: 'contactSeen', ids: [c.id] }); };
  if (!c.empire && list.length >= CROWD) {
    const all = () => client.act({ a: 'contactSeen', ids: list.map(x => x.contact.id) });
    return (
      <div className="veil" role="dialog" aria-label="First contacts" data-testid="first-contact">
        <div className="panel ask crowd">
          <div className="kicker">First contact</div><h2>You have met {list.length} minor races</h2>
          <p className="small">Win them with gifts and treaties and they may join you. All of them are listed under Diplomacy.</p>
          <div className="rows">
            {list.map(({ contact: m }) => (
              <div className="row" key={m.id}><img className="ins" src={insigniaUrl(m.insignia)} alt="" width={32} height={32} />
                <span className="grow"><b className="block">{m.name}</b><span className="note block">{m.word} toward you</span></span>
                <button className="btn" aria-label={`Talk to the ${m.name}`} onClick={() => { void all(); onTalk(m.id); }}>Talk</button></div>
            ))}
          </div>
          <button className="btn pri" data-testid="contact-ok" onClick={() => void all()}>Continue</button>
        </div>
      </div>
    );
  }
  return (
    <div className="veil" role="dialog" aria-label={`First contact: ${c.name}`} data-testid="first-contact">
      <div className="panel ask">
        <div className="row"><img className="ins" src={insigniaUrl(c.insignia)} alt="" width={56} height={56} />
          <div className="grow"><div className="kicker">First contact</div><h2>{v.race.name}</h2></div></div>
        <Sympathy value={c.sympathy} word={c.word} label="What they think of you" />
        <p className="small">{c.empire ? 'A rival empire. Offer them a treaty, watch their borders, or declare war, from Diplomacy.' : 'A minor race. Win them with gifts and treaties and they may join you.'}</p>
        {more ? <RaceDetail v={v} onShow={cell => { void done(); onShow(cell); }} /> : <button className="btn" onClick={() => setMore(true)}>Who are they?</button>}
        <div className="two">
          <button className="btn" data-testid="contact-talk" onClick={() => { void done(); onTalk(c.id); }}>Talk to them</button>
          <button className="btn pri" data-testid="contact-ok" onClick={() => void done()}>Continue</button>
        </div>
      </div>
    </div>
  );
}
