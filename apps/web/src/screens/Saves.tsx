// Saves (docs/mocks/saves): the three autosaves, twelve named slots, and files in and out.
import { useEffect, useState } from 'react';
import { client, saveBytes, useClient } from '../client.ts';
import * as storage from '../storage.ts';
import { backUp, fetchSave, remove, useCloud } from '../cloud.ts';
import type { CloudEntry } from '../cloud.ts';
import { fromFile, fromText, saveFile, toText } from '../files.ts';
import { keepStorage, usePwa, STORAGE_TEXT } from '../pwa.ts';
import { Screen, Confirm } from './common.tsx';
import type { Record_ } from '../storage.ts';

export const STORAGE_NOTE = {
  opening: 'Opening storage…',
  kept: 'Saves are written to this device.',
  memory: 'This browser is not letting the game store anything. Saves will be lost when the page closes: export a file.'
};
/** A frame that may keep nothing is no loss while every save also goes to the player's account. */
export const storageNote = (state: keyof typeof STORAGE_NOTE, inCloud: boolean) =>
  state === 'memory' && inCloud ? 'This device keeps nothing between visits, so your saves go to your claude.ai account. Continue from there on the start screen.' : STORAGE_NOTE[state];
const when = (t: number) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const describe = (r: Record_) => `Turn ${r.turn} · ${r.empire} · ${r.size}`;

export async function exportGame(): Promise<string> {
  const s = await saveBytes();
  if (!s) return 'There is no game to export.';
  const result = await saveFile(`federation-turn-${s.info.turn}.json`, toText(s.bytes));
  if (result === 'saved') { await storage.setNote(`backup:${s.info.seed}`, s.info.turn); return `Exported turn ${s.info.turn}. Keep the file somewhere safe.`; }
  return result === 'declined' ? 'Nothing was saved.' : 'This view cannot save files. Use “Show as text” and copy it.';
}

export function Saves({ onClose, inGame }: { onClose: () => void; inGame: boolean }) {
  const snap = useClient();
  const pwa = usePwa();
  const [autos, setAutos] = useState<Record_[]>([]);
  const [earlier, setEarlier] = useState<Record_[]>([]);
  const [slots, setSlots] = useState<(Record_ | undefined)[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [text, setText] = useState<string | null>(null);
  const [paste, setPaste] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ text: string; yes: string; run: () => void } | null>(null);
  const [changed, setChanged] = useState(0);
  useEffect(() => {
    void storage.list(storage.AUTO_SLOTS).then(all => setAutos(all.filter((r): r is Record_ => !!r).sort((a, b) => b.seq - a.seq)));
    void storage.list(storage.PREV_SLOTS).then(all => setEarlier(all.filter((r): r is Record_ => !!r).sort((a, b) => b.when - a.when)));
    void storage.list(storage.NAMED_SLOTS).then(setSlots);
  }, [changed, snap.savedTurn, snap.storage]);

  const load = (bytes: Uint8Array) => void client.load(bytes).then(error => { if (error) setMessage(error); else onClose(); });
  const askLoad = (bytes: Uint8Array) => inGame ? setAsk({ text: 'Load this game? The one being played stays in the autosaves.', yes: 'Load', run: () => load(bytes) }) : load(bytes);
  const store = (slot: string, n: number) => void saveBytes().then(async s => {
    if (!s) return;
    const name = names[slot]?.trim() || `Save ${n}`;
    await storage.write(slot, name, s.info, s.bytes);
    void backUp(s.info, s.bytes, { key: slot, name });
    setChanged(changed + 1);
    setMessage(`Saved in slot ${n}.`);
  });
  const cloud = useCloud();
  const loadCloud = (e: CloudEntry) => void fetchSave(e).then(askLoad, (error: Error) => setMessage(error.message || 'That cloud save could not be read.'));
  const importFile = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void file.arrayBuffer().then(b => { try { askLoad(fromFile(new Uint8Array(b))); } catch (e) { setMessage((e as Error).message); } });
  };

  return (
    <Screen id="saves" title="Saves" onClose={onClose}>
      {message ? <p className="alert" role="status" data-testid="save-message">{message}</p> : null}
      <p className={`note ${snap.storage === 'memory' && !(cloud.state === 'ready' && !cloud.error) ? 'bad' : ''}`} data-testid="storage-state">{storageNote(snap.storage, cloud.state === 'ready' && !cloud.error)}</p>
      <div className="panel" data-testid="autosaves">
        <h2>Autosaves <em>every turn</em></h2>
        {autos.map(r => <div className="kv" key={r.slot}><span><b>Turn {r.turn}</b> <span className="note">{r.empire} · {when(r.when)}</span></span><button className="btn" onClick={() => askLoad(r.bytes)}>Load</button></div>)}
        {autos.length ? null : <p className="dim">None yet.</p>}
      </div>
      {earlier.length ? (
        <div className="panel" data-testid="earlier">
          <h2>Earlier games <em>last autosave of each</em></h2>
          {earlier.map(r => <div className="kv" key={r.slot}><span><b>{r.empire}, turn {r.turn}</b> <span className="note">{r.size} · {when(r.when)}</span></span><button className="btn" onClick={() => askLoad(r.bytes)}>Load</button></div>)}
        </div>
      ) : null}
      {cloud.state === 'ready' ? (
        <div className="panel" data-testid="cloud">
          <h2>Cloud saves <em>on claude.ai, private to you</em></h2>
          <p className={`note ${cloud.error ? 'bad' : ''}`} role="status">{cloud.error || (cloud.saving ? 'Copying to claude.ai…' : 'Every save is copied here. Your other devices can load it.')}</p>
          {cloud.entries.map(e => (
            <div className="slot" key={e.id}>
              <span className="grow"><b>{e.name}</b> <span className="note block">{e.empire}, turn {e.turn} · {e.size} · {e.device} · {when(e.when)}</span></span>
              <button className="btn" aria-label={`Load ${e.name}, turn ${e.turn}, from ${e.device}`} onClick={() => loadCloud(e)}>Load</button>
              <button className="btn" aria-label={`Delete ${e.name}, turn ${e.turn}, from ${e.device}`} onClick={() => setAsk({ text: `Delete the cloud copy of “${e.name}” (${e.empire}, turn ${e.turn}, ${e.device})?`, yes: 'Delete', run: () => void remove(e) })}>Delete</button>
            </div>
          ))}
          {cloud.entries.length ? null : <p className="dim">None yet.</p>}
        </div>
      ) : null}
      <div className="panel">
        <h2>Files</h2>
        <div className="two">
          <button className="btn" disabled={!inGame} data-testid="export" onClick={() => void exportGame().then(setMessage)}>&#8679; Export file</button>
          <label className="btn filebtn">&#8681; Import file<input type="file" accept=".json,application/json,.gz" data-testid="import" onChange={e => importFile(e.target)} /></label>
        </div>
        <div className="two">
          <button className="btn" disabled={!inGame} onClick={() => void saveBytes().then(s => setText(s ? toText(s.bytes) : null))}>Show as text</button>
          <button className="btn" onClick={() => setPaste(paste === null ? '' : null)}>Paste text</button>
        </div>
        {text !== null ? <>
          <textarea readOnly value={text} rows={4} aria-label="Save as text" />
          <button className="btn" onClick={() => void navigator.clipboard.writeText(text).then(() => setMessage('Copied.'), () => setMessage('Copying was refused: select the text and copy it.'))}>Copy</button>
        </> : null}
        {paste !== null ? <>
          <textarea value={paste} rows={4} aria-label="Paste a save here" placeholder="Paste a save here" onChange={e => setPaste(e.target.value)} />
          <button className="btn" disabled={!paste.trim()} onClick={() => { try { askLoad(fromText(paste)); } catch (e) { setMessage((e as Error).message); } }}>Load pasted save</button>
        </> : null}
      </div>
      <div className="panel" data-testid="slots">
        <h2>Named saves <em>12 slots</em></h2>
        {storage.NAMED_SLOTS.map((slot, i) => {
          const r = slots[i];
          return (
            <div className="slot" key={slot}>
              <input type="text" maxLength={40} aria-label={`Name of slot ${i + 1}`} placeholder={`Save ${i + 1}`} value={names[slot] ?? r?.name ?? ''} onChange={e => setNames({ ...names, [slot]: e.target.value })} />
              <span className="note grow">{r ? `${describe(r)} · ${when(r.when)}` : 'Empty'}</span>
              <button className="btn" aria-label={`Load slot ${i + 1}`} disabled={!r} onClick={() => askLoad(r!.bytes)}>Load</button>
              <button className="btn" aria-label={`Save to slot ${i + 1}`} disabled={!inGame} onClick={() => r ? setAsk({ text: `Replace “${r.name}” (turn ${r.turn})?`, yes: 'Replace', run: () => store(slot, i + 1) }) : store(slot, i + 1)}>Save</button>
            </div>
          );
        })}
      </div>
      <div className="panel">
        <h2>Storage</h2>
        <p className="note">{STORAGE_TEXT[pwa.storage]}</p>
        {pwa.storage === 'not-kept' ? <button className="btn" onClick={() => void keepStorage()}>Ask again</button> : null}
      </div>
      {ask ? <Confirm text={ask.text} yes={ask.yes} onNo={() => setAsk(null)} onYes={() => { ask.run(); setAsk(null); }} /> : null}
    </Screen>
  );
}
