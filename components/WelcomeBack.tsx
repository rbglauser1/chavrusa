'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

// Dec 1: ✨ Welcome back (Settings → Learning style): coming back to an amud he learned before, a card greets him
// with a headline for his spot, where the sugya stands, and one question to think about; "Let's learn" and he's in.
// The card appears only once it's ready (nothing pops in half-made); if it can't be made, nothing shows.
type Card = { title: string; where: string; question: string; hint: string };

export default function WelcomeBack({ refText, line, place, name, onClose }: { refText: string; line: number; place: string; name?: string; onClose: () => void }) {
  const [card, setCard] = useState<Card | null>(null);
  const [hint, setHint] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`/api/welcomeback?ref=${encodeURIComponent(refText)}&line=${line}`).then((r) => r.ok ? r.json() : null)
      .then((d) => { if (!live) return; if (d?.title && d?.question) setCard(d); else onClose(); }).catch(() => { if (live) onClose(); });
    return () => { live = false; };
  }, [refText, line]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!card) return null;
  const close = () => { setLeaving(true); window.setTimeout(onClose, 220); };
  return createPortal(
    <div className={leaving ? 'wb-overlay wb-leaving' : 'wb-overlay'} onClick={close}>
      <section className="wb-card" role="dialog" aria-label="Welcome back" onClick={(e) => e.stopPropagation()}>
        <button className="wb-x" onClick={close} aria-label="Close">×</button>
        <div className="wb-top"><span className="wb-spark" aria-hidden="true">✦</span><span>Welcome back{name ? `, ${name}` : ''}</span><span className="wb-place">{place}</span></div>
        <h2 className="wb-title">{card.title}</h2>
        {card.where && <p className="wb-where">{card.where}</p>}
        <div className="wb-q">
          <div className="wb-q-head"><span aria-hidden="true">🤔</span> Think about it</div>
          <p className="wb-q-text">{card.question}</p>
          {card.hint && (hint ? <p className="wb-hint">{card.hint}</p> : <button className="wb-hint-btn" onClick={() => setHint(true)}>A small hint</button>)}
        </div>
        <button className="wb-go" onClick={close}>Let&rsquo;s learn</button>
      </section>
    </div>,
    document.body,
  );
}

/** Each amud he's been on: when, and the line he was at. A return after half an hour or more gets the card. */
const BEEN = 'chavrusa-been';
type Been = Record<string, { t: number; line: number }>;
const readBeen = (): Been => { try { return JSON.parse(localStorage.getItem(BEEN) || '{}'); } catch { return {}; } };
export function markBeen(ref: string, line: number) {
  try { const b = readBeen(); b[ref] = { t: Date.now(), line }; const keys = Object.keys(b); if (keys.length > 400) keys.sort((x, y) => b[x].t - b[y].t).slice(0, keys.length - 400).forEach((k) => delete b[k]); localStorage.setItem(BEEN, JSON.stringify(b)); } catch { /* ignore */ }
}
/** Opening an amud: was he here before (half an hour ago or more)? Returns the line to greet him at, or null. */
export function cameBack(ref: string, focus?: number): number | null {
  const prev = readBeen()[ref];
  markBeen(ref, focus ?? prev?.line ?? 1);
  if (!prev || Date.now() - prev.t < 30 * 60 * 1000) return null;
  return focus ?? prev.line ?? 1;
}
