'use client';
// Pull down to refresh, for the app saved to the home screen (it has no browser bar, so no reload button and no
// built-in pull-to-refresh). Pull down from the top of whatever is scrolled (the page, the chat) past the mark, and
// let go: the app reloads. Not in the Sefer, where pulling down at the top brings in the amud before. Not while pinching or zooming, nor in the full-screen daf.
import { useEffect, useRef, useState } from 'react';

const NEED = 90; // how far to pull (px) before letting go reloads

function scrollerAt(el: Element | null): Element | null {
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    const st = getComputedStyle(e);
    if (/(auto|scroll)/.test(st.overflowY) && e.scrollHeight > e.clientHeight + 1) return e;
  }
  return null;
}

export function PullRefresh() {
  const [pull, setPull] = useState(0);
  const [going, setGoing] = useState(false);
  const start = useRef<{ y: number; x: number } | null>(null);
  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    let test = false; try { test = localStorage.getItem('chavrusa-ptr') === '1'; } catch { /* ignore */ }
    if (!standalone && !test) return; // in the browser, Safari's own pull-to-refresh does it (chavrusa-ptr=1 turns it on, for testing)
    const down = (e: TouchEvent) => {
      start.current = null;
      if (e.touches.length !== 1 || document.body.dataset.dafull || document.querySelector('.ht, .daf-full')) return;
      const t = e.target as Element;
      // Not in the Sefer: pulling down at the top there brings in the amud before.
      // The Home screens are marked no-pull to stop them bouncing; that doesn't stop the refresh (Nov 16).
      if (t.closest('input, textarea, select, [contenteditable], .no-pull:not(main), .smap')) return;
      // Nov 21: nor on Learn with me (the cards and their top bar, the panel, the sugya chart): pulling a card down
      // moves it, and it was reloading the app (which starts at Home).
      if (t.closest('.lwc, .lw-sheet, .sch, .tface')) return; // nor on the chavrusa's face (dragged around, Nov 22)
      // Nov 29: nor on a panel whose top is dragged to make it taller or shorter (Explain from the bottom, Read & translate):
      // pulling it down was reloading the app, which starts at Home.
      if (t.closest('.sx-sheet, .tt-grab, .tt')) return;
      // The Library opens inside the sefer's pane, but it isn't the sefer: pulling down there refreshes (Nov 16).
      if (t.closest('.sefer-body, .min-text') && !t.closest('.lib')) return;
      // Every box that scrolls, from the finger up, has to be at its top (a pixel or two of iPhone bounce is still
      // the top). The page itself counts only when nothing inside it scrolls (Nov 16: a stray page offset on the
      // iPhone was blocking the pull everywhere).
      let sc = scrollerAt(t), inner = false;
      for (; sc; sc = scrollerAt(sc.parentElement)) { inner = true; if (sc.scrollTop > 2) return; }
      if (!inner && window.scrollY > 2) return;
      start.current = { y: e.touches[0].clientY, x: e.touches[0].clientX };
    };
    const move = (e: TouchEvent) => {
      if (!start.current || e.touches.length !== 1) { if (start.current) { start.current = null; setPull(0); } return; }
      const dy = e.touches[0].clientY - start.current.y, dx = Math.abs(e.touches[0].clientX - start.current.x);
      if (dy <= 0 || dx > dy) { setPull(0); return; }
      setPull(Math.min(dy * 0.75, NEED * 1.4)); // about 120px of finger travel
    };
    const reset = () => { start.current = null; setPull(0); setGoing(false); };
    const up = (e: TouchEvent) => {
      // Only a real let-go reloads (a cancelled touch, e.g. iOS taking over the scroll, just resets).
      if (e.type === 'touchend' && start.current && pullRef.current >= NEED) {
        start.current = null;
        setGoing(true);
        try { window.location.reload(); } catch { /* fall through */ }
        // If the reload didn't happen (iOS sometimes ignores it in a home-screen app), go to the page fresh instead,
        // and never leave the sign hanging.
        window.setTimeout(() => { try { window.location.replace(window.location.pathname + window.location.search); } catch { /* ignore */ } }, 1500);
        window.setTimeout(reset, 4000);
        return;
      }
      reset();
    };
    const back = () => reset(); // coming back to the app (or from the page cache): no leftover sign
    window.addEventListener('pageshow', back);
    document.addEventListener('visibilitychange', back);
    document.addEventListener('touchstart', down, { passive: true });
    document.addEventListener('touchmove', move, { passive: true });
    document.addEventListener('touchend', up);
    document.addEventListener('touchcancel', up);
    return () => {
      document.removeEventListener('touchstart', down); document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', up); document.removeEventListener('touchcancel', up);
      window.removeEventListener('pageshow', back); document.removeEventListener('visibilitychange', back);
    };
  }, []);
  const pullRef = useRef(0);
  pullRef.current = pull;
  if (pull <= 4) return null;
  const ready = pull >= NEED;
  return (
    <div className="ptr" style={{ transform: `translate(-50%, ${Math.min(pull, NEED) - 44}px)`, opacity: Math.min(1, pull / NEED) }} aria-hidden="true">
      <span className={`ptr-arrow ${ready ? 'ready' : ''}`}>↓</span>
      <span>{going ? 'Refreshing…' : ready ? 'Let go to refresh' : 'Pull to refresh'}</span>
    </div>
  );
}
