'use client';
// Nov 29: the reading screen's header on a computer or tablet (Claude's desktop design): how long you've been
// learning this sitting, today's goal (or where you are on the page), Tzuras Hadaf, and a thin progress line under
// the header. The page state comes from FocusHelp (the chavrusa-focus-state event). Shown from 1050px wide (app/desk.css).
import { useEffect, useState } from 'react';

type FocusState = { ref: string; cur: number; total: number; goal: string | null; goalAt: number; goalN: number };
const read = () => (window as unknown as { __chavrusaFocus?: FocusState }).__chavrusaFocus ?? null;

function useFocusState() {
  const [st, setSt] = useState<FocusState | null>(null);
  useEffect(() => {
    const on = () => setSt(read() ? { ...read()! } : null);
    on(); window.addEventListener('chavrusa-focus-state', on);
    return () => window.removeEventListener('chavrusa-focus-state', on);
  }, []);
  return st;
}

const clock = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
};

export function DeskStatus({ printed, onPrinted }: { printed?: string | null; onPrinted?: () => void }) {
  const st = useFocusState();
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    // Only time with the page in front of you counts (not another tab, or the computer asleep).
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') setSecs((s) => s + 1); }, 1000);
    return () => window.clearInterval(id);
  }, []);
  const goal = st?.goal ? (st.goal === 'step' ? (st.goalAt >= 1 ? 'Goal: a Step ✓' : 'Goal: one Step') : `Goal ${Math.min(st.goalAt, st.goalN)} of ${st.goalN} lines${st.goalAt >= st.goalN ? ' ✓' : ''}`) : null;
  const where = !goal && st && st.cur > 0 && st.total > 0 ? `Line ${st.cur} of ${st.total}` : null;
  return (
    <div className="desk-status">
      <span className="desk-chip" title="Time learning this sitting">⏱ {clock(secs)}</span>
      {(goal || where) && <span className={`desk-chip${goal ? ' goal' : ''}`}>{goal ?? where}</span>}
      {printed && onPrinted && <button className="desk-chip btn" onClick={onPrinted}>{printed}</button>}
    </div>
  );
}

export function DeskProgress() {
  const st = useFocusState();
  const pct = st && st.total > 0 && st.cur > 0 ? Math.min(100, Math.round((st.cur / st.total) * 100)) : 0;
  return <div className="desk-progress" role="progressbar" aria-label="Your place on this page" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>;
}
