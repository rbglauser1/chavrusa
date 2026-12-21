'use client';
// Dec 21: 💡 Explain as a bubble (Settings → The AI → The ✦ and its tools → Where 💡 Explain opens → In a bubble): it
// grows out of the Explain button, right where it is (below it, or above it when there's no room below), with all of
// Explain inside (This line / Whole move, the explanation, Talk it over, ask about it). Tap around it, ×, or Back
// closes it. The place is worked out once, when it opens, so it stays steady under the finger; long ones scroll inside.
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type Rect = { left: number; top: number; right: number; bottom: number };

export default function ExplainPop({ from, place, body, onClose }: { from: Rect | null; place: string; body: ReactNode; onClose: () => void }) {
  const [going, setGoing] = useState(false);
  const close = () => { if (going) return; setGoing(true); window.setTimeout(onClose, 170); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); });
  // The page behind doesn't scroll; the bubble's own words do.
  useEffect(() => {
    const stop = (e: TouchEvent) => { if (!(e.target as HTMLElement | null)?.closest?.('.xpp-body')) e.preventDefault(); };
    document.addEventListener('touchmove', stop, { passive: false });
    return () => document.removeEventListener('touchmove', stop);
  }, []);
  const [box] = useState(() => (typeof window === 'undefined' ? { vw: 390, vh: 800 } : { vw: window.innerWidth, vh: window.innerHeight }));
  if (typeof document === 'undefined') return null;
  const { vw, vh } = box;
  const w = Math.min(vw - 20, 420);
  const bx = from ? (from.left + from.right) / 2 : vw / 2;
  const left = Math.min(Math.max(10, bx - w / 2), vw - w - 10);
  const below = from ? vh - from.bottom - 16 : 0, above = from ? from.top - 16 : 0;
  const up = !!from && below < 300 && above > below; // little room below: open above, its point at the button
  const pos: Record<string, string> = from
    ? up ? { left: `${left}px`, bottom: `${vh - from.top + 8}px`, maxHeight: `${above - 8}px` } : { left: `${left}px`, top: `${from.bottom + 8}px`, maxHeight: `${below - 8}px` }
    : { left: `${(vw - w) / 2}px`, top: '14vh', maxHeight: '74vh' };
  const tipX = Math.min(Math.max(20, bx - left), w - 20);
  return createPortal(
    <div className={`xpp-back${going ? ' going' : ''}`} onClick={close} role="presentation">
      <div className={`xpp${up ? ' up' : ''}${going ? ' going' : ''}`} role="dialog" aria-label="Explain"
        style={{ ...pos, width: `${w}px`, transformOrigin: `${tipX}px ${up ? '100%' : '0'}`, ['--tip' as string]: `${tipX}px` }}
        onClick={(e) => e.stopPropagation()}>
        <div className="xpp-head"><span>💡 Explain<small>{place}</small></span><button type="button" onClick={close} aria-label="Close">×</button></div>
        <div className="xpp-body">{body}</div>
      </div>
    </div>,
    document.body,
  );
}
