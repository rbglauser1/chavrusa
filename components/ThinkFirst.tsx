'use client';
// Dec 1: 🤔 Think first: on a kashya in the Gemara (a line whose English asks a question) and on a question in a
// meforesh's steps. Tapped: "How would you answer this?", a box to try, then Show the answer (it takes him there and
// lights it). If he wrote something, the chavrusa answers his try first, briefly (app/api/thinkfirst).
// Settings → Learning style → Think first buttons (on unless turned off).
import { useState, type MouseEvent } from 'react';

export default function ThinkFirst({ refText, question, answer, onReveal, who = 'the Gemara' }: {
  refText: string; question: string; answer?: string; onReveal: (from: HTMLElement) => void; who?: string;
}) {
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState('');
  const [fb, setFb] = useState<string | null | 'wait'>(null);
  const stop = (e: MouseEvent) => e.stopPropagation();
  const check = () => {
    if (!mine.trim()) return;
    setFb('wait');
    fetch('/api/thinkfirst', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: refText, question, answer, mine }) })
      .then((r) => r.json()).then((d) => setFb(d.text || d.error || 'Couldn’t look at it just now.')).catch(() => setFb('Couldn’t look at it just now.'));
  };
  return (
    <>
      <button type="button" className={`comm-btn tf-btn${open ? ' on' : ''}`} onClick={(e) => { stop(e); setOpen((v) => !v); }}>🤔 Think first</button>
      {open && (
        <span className="tf-box" onClick={stop}>
          <span className="tf-q">How would you answer this? Try before you look.</span>
          <textarea value={mine} onChange={(e) => setMine(e.target.value)} rows={2} placeholder="Your answer…" dir="auto" />
          {fb && <span className="tf-fb">{fb === 'wait' ? <><span className="wait-dots"><span /><span /><span /></span> Looking at your answer…</> : fb}</span>}
          <span className="tf-btns">
            {mine.trim() && fb === null && <button type="button" className="tf-check" onClick={check}>Check my answer</button>}
            <button type="button" className="tf-show" onClick={(e) => { onReveal(e.currentTarget); setOpen(false); }}>Show {who}’s answer ↓</button>
          </span>
        </span>
      )}
    </>
  );
}

/** A line of Gemara that asks: its English has a question mark (Sefaria's translation marks every kashya with one). */
export const asksQuestion = (en?: string) => !!en && /\?/.test(en.replace(/<[^>]+>/g, ''));

/** Take him to an element and light it for a moment. */
export function revealEl(el: Element | null | undefined) {
  if (!el) return;
  (el as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('tf-lit');
  setTimeout(() => el.classList.remove('tf-lit'), 2600);
}
