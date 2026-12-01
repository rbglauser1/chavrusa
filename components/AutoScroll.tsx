'use client';
// The continuous-scroll button (Quiet chat, beside Talk). Tap: start / stop. Press and hold: it grows into a
// speed picker; slide up for faster, down for slower, and let go to start at that speed. The speed is remembered.
// Nov 30: easier: while it scrolls, a small + / − with the speed shows right above the button; tap + or − to change
// the speed as it goes (no holding and sliding needed).
import { useEffect, useRef, useState } from 'react';

const SPEEDS = 5;
function savedSpeed() { try { return Math.min(SPEEDS, Math.max(1, Number(localStorage.getItem('autoscroll-speed')) || 2)); } catch { return 2; } }

export default function AutoScroll() {
  const [on, setOn] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [picking, setPicking] = useState(false);
  const hold = useRef<{ timer: number; y: number; start: number; picked: boolean; moved: boolean } | null>(null);
  useEffect(() => { setSpeed(savedSpeed()); }, []);
  // The text was touched (or the page changed): it stopped by itself.
  useEffect(() => {
    const off = () => setOn(false);
    window.addEventListener('chavrusa-autoscroll-stopped', off);
    return () => { window.removeEventListener('chavrusa-autoscroll-stopped', off); window.dispatchEvent(new CustomEvent('chavrusa-autoscroll', { detail: { speed: 0 } })); };
  }, []);
  const send = (v: number) => window.dispatchEvent(new CustomEvent('chavrusa-autoscroll', { detail: { speed: v } }));
  const start = (v: number) => { setOn(true); send(v); };
  const stop = () => { setOn(false); send(0); };
  const nudge = (d: number) => {
    const v = Math.min(SPEEDS, Math.max(1, speed + d));
    if (v === speed) return;
    setSpeed(v); send(v);
    try { localStorage.setItem('autoscroll-speed', String(v)); navigator.vibrate?.(6); } catch { /* optional */ }
  };
  const choose = (v: number) => {
    setSpeed(v); setPicking(false);
    try { localStorage.setItem('autoscroll-speed', String(v)); } catch { /* optional */ }
    start(v);
  };

  // No text selection while holding or choosing (a press-and-slide on a phone can select the whole page).
  const noSelect = (on: boolean) => {
    document.body.classList.toggle('no-select', on);
    if (!on) { try { window.getSelection()?.removeAllRanges(); } catch { /* optional */ } }
  };
  useEffect(() => { noSelect(picking); return () => noSelect(false); }, [picking]);
  function down(e: React.PointerEvent) {
    e.preventDefault();
    noSelect(true);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const s0 = speed;
    if (picking) return; // the picker is open: choose a dot (or tap outside to close)
    hold.current = { y: e.clientY, start: s0, picked: false, moved: false, timer: window.setTimeout(() => { if (hold.current) { hold.current.picked = true; setPicking(true); } }, 320) };
  }
  function move(e: React.PointerEvent) {
    const h = hold.current;
    if (!h?.picked) return;
    const v = Math.min(SPEEDS, Math.max(1, h.start + Math.round((h.y - e.clientY) / 26)));
    if (v !== speed) { h.moved = true; setSpeed(v); try { navigator.vibrate?.(6); } catch { /* optional */ } }
  }
  function up() {
    const h = hold.current;
    hold.current = null;
    if (!picking && !h?.picked) noSelect(false);
    if (!h) return;
    window.clearTimeout(h.timer);
    if (h.picked) {
      // Slid to a speed: start at it. Just held: the picker stays open, to tap a speed.
      if (h.moved) choose(speed);
      return;
    }
    if (on) stop(); else start(speed);
  }

  return (
    <div className={`ascroll ${on ? 'on' : ''} ${picking ? 'picking' : ''}`}>
      {picking && <div className="ascroll-scrim" onPointerDown={(e) => e.preventDefault()} onClick={() => setPicking(false)} aria-hidden="true" />}
      {picking && (
        <div className="ascroll-pick" role="radiogroup" aria-label="Scrolling speed">
          <span className="ascroll-word">Faster</span>
          {Array.from({ length: SPEEDS }, (_, k) => SPEEDS - k).map((v) => (
            <button key={v} role="radio" aria-checked={v === speed} aria-label={`Speed ${v}`} className="ascroll-tap" onPointerDown={(e) => e.preventDefault()} onClick={() => choose(v)}>
              <span className={`ascroll-dot ${v <= speed ? 'lit' : ''} ${v === speed ? 'cur' : ''}`} />
            </button>
          ))}
          <span className="ascroll-word">Slower</span>
        </div>
      )}
      {on && !picking && (
        <div className="ascroll-speed" role="group" aria-label="Scrolling speed">
          <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => nudge(1)} disabled={speed >= SPEEDS} aria-label="Faster">+</button>
          <span aria-live="polite">{speed}</span>
          <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => nudge(-1)} disabled={speed <= 1} aria-label="Slower">−</button>
        </div>
      )}
      <button
        className="ascroll-btn"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={on ? 'Stop scrolling' : `Scroll the text continuously (speed ${speed})`}
        aria-pressed={on}
      >
        {on ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" /><rect x="13.5" y="5" width="4" height="14" rx="1.2" /></svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 6l5 5 5-5M7 13l5 5 5-5" /></svg>
        )}
      </button>
    </div>
  );
}
