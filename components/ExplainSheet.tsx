'use client';
// Nov 29: 💡 Explain "From the bottom" (Settings → The ✦ and its tools → Where 💡 Explain opens), in the look of the
// Sugya map and Learn with me: a blue band on top with the title, Simple / Plain / Whole move just under it (always in
// view), and the explanation and Ask below. Drag the top up or down to make it taller or shorter (kept on this
// device); drag it most of the way down, tap ✕, tap outside it, or go Back, and it closes.
import { useRef, useState, type ReactNode, type PointerEvent as RPointer } from 'react';
import { createPortal } from 'react-dom';


// Nov 30: also the sheet for 🔁 Catch me up (title, its own kept height, no depth switch).
export default function ExplainSheet({ place, seg, body, onClose, title = '💡 Explain', keyH = 'chavrusa-explain-h', startH = 55, label = 'Explain' }: { place: string; seg?: ReactNode; body: ReactNode; onClose: () => void; title?: string; keyH?: string; startH?: number; label?: string }) {
  const KEY = keyH;
  const [h, setH] = useState<number>(() => { try { return Number(localStorage.getItem(KEY)) || startH; } catch { return startH; } });
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ y: number; h: number; moved: boolean } | null>(null);
  const grab = {
    onPointerDown: (e: RPointer) => {
      if ((e.target as Element).closest('button')) return;
      drag.current = { y: e.clientY, h, moved: false };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setDragging(true);
    },
    onPointerMove: (e: RPointer) => {
      const d = drag.current; if (!d) return;
      if (Math.abs(e.clientY - d.y) > 3) d.moved = true;
      setH(Math.max(15, Math.min(94, d.h + ((d.y - e.clientY) / window.innerHeight) * 100)));
    },
    onPointerUp: () => {
      const d = drag.current; drag.current = null; setDragging(false);
      if (!d) return;
      if (h < 26) { onClose(); return; } // pulled most of the way down: closed
      const v = Math.round(h);
      try { localStorage.setItem(KEY, String(v)); } catch { /* optional */ }
    },
    onPointerCancel: () => { drag.current = null; setDragging(false); },
  };
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="sx-back" onClick={onClose}>
      <div className="sx-sheet" role="dialog" aria-label={label} onClick={(e) => e.stopPropagation()} style={{ height: `${h}dvh`, transition: dragging ? 'none' : 'height .2s ease' }}>
        <div className="sx-band" {...grab}>
          <span className="sx-grab" aria-hidden="true" />
          <div className="sx-band-row">
            <span className="sx-title">{title}<small>{place}</small></span>
            <button type="button" className="sx-close" onClick={onClose} aria-label="Close">×</button>
          </div>
        </div>
        {seg && <div className="sx-segrow">{seg}</div>}
        <div className="sx-body">{body}</div>
      </div>
    </div>,
    document.body,
  );
}
