// What every full screen shares: its frame, its heading and a question asked inside the page.
import type { ReactNode } from 'react';
import { planetUrl } from '../art.ts';

export function Screen({ title, sub, onClose, children, id, tools, tabs, inline, className, foot }: { title: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode; id: string; tools?: ReactNode; tabs?: ReactNode; inline?: boolean; className?: string; foot?: ReactNode }) {
  return (
    <section className={`screen ${inline ? 'inline' : ''} ${className ?? ''}`} aria-label={typeof title === 'string' ? title : id} data-testid={`screen-${id}`}>
      <header className="screen-head">
        <div className="grow"><h1>{title}</h1>{sub ? <div className="small dim">{sub}</div> : null}</div>
        {tools}
        <button className="btn close" aria-label="Close" onClick={onClose}>&#10005;</button>
      </header>
      {tabs}
      <div className="screen-body">{children}</div>
      {foot}
    </section>
  );
}

/** The browser's own dialogs do not work inside an artifact, so questions are asked here. */
export function Confirm({ text, yes, onYes, onNo }: { text: string; yes: string; onYes: () => void; onNo: () => void }) {
  return (
    <div className="veil" role="alertdialog" aria-label={text}>
      <div className="panel ask">
        <p>{text}</p>
        <div className="two"><button className="btn" onClick={onNo}>Cancel</button><button className="btn pri" onClick={onYes}>{yes}</button></div>
      </div>
    </div>
  );
}

export const planetArt = (type: string) => planetUrl(type.replace(/ /g, ''));
export const turns = (n: number | null) => n === null ? '—' : `${n} turn${n === 1 ? '' : 's'}`;
export const signed = (n: number) => `${n >= 0 ? '+' : ''}${n.toLocaleString('en-US')}`;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
