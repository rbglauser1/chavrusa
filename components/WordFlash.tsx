'use client';
// Dec 19: One word at a time. The text comes one word at a time, big, in the middle of a quiet screen; then its
// translation; then the next word. For focus: nothing else on the screen to take in, nothing to get lost in, and a
// small win every few words. A tap shows the meaning, the next tap the next word; or it plays by itself at the speed
// he sets. The line runs along the top, the word he's on lit, so he always sees where he is in it.
// The translations are the same taitch as Read & translate (the AI, word by word, made once and kept for everyone).
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '@/lib/back';
import { markLearned, streak } from '@/lib/focus';
import { getTaitch } from './TrInline';
import { fixedEn, useLineFix } from './useLineFix';

type Piece = { he: string; tr: string };
type Prefs = { speed: number; reveal: 'tap' | 'beat' | 'with'; mode?: 'one' | 'build' | 'line' };
const KEY = 'chavrusa-wordflash';
const SPEEDS = [4.2, 3.4, 2.7, 2.1, 1.7, 1.35, 1.05]; // seconds a word, playing by itself
const strip = (t: string) => t.replace(/<[^>]+>/g, '').replace(/[\u0002\u0003]/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const CHEERS = ['Nice!', 'Keep going!', 'Yasher koach!', 'Beautiful!', 'You’ve got it!', 'Klal gadol!'];

export default function WordFlash({ refText, he, en, enB, mode0, start, show, onClose, onLine }: {
  refText: string; he: string[]; en: string[]; enB?: (string | undefined)[]; mode0?: 'line'; start: number; show: (t: string) => string; onClose: () => void; onLine?: (n: number) => void;
}) {
  useBackLayer(true, onClose);
  const [p, setP] = useState<Prefs>(() => {
    let o: Prefs = { speed: 2, reveal: 'tap' };
    try { o = { ...o, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* optional */ }
    // Opened as Line by line: the falling line; opened as One word at a time: not the falling line.
    return mode0 === 'line' ? { ...o, mode: 'line' } : o.mode === 'line' ? { ...o, mode: 'one' } : o;
  });
  const set = (x: Partial<Prefs>) => setP((o) => { const n = { ...o, ...x }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* optional */ } return n; });
  const ref = refText.replace(/:\d+(-\d+)?$/, '');
  // Dec 20: Line by line here: the whole line falls into place a word at a time, then its English comes in (rising,
  // word after word). Opened from Aa → Line by line; or chosen under ⚙︎.
  const fix = useLineFix(refText, true); // each line's own English (the AI moves Sefaria's cut where it is off)
  const total = he.length;
  const [n, setN] = useState(Math.max(1, Math.min(total, start)));
  const [pieces, setPieces] = useState<Piece[] | null>(null);
  const [bad, setBad] = useState(false);
  const [k, setK] = useState(0);
  const [shown, setShown] = useState(p.reveal === 'with');
  const [auto, setAuto] = useState(false);
  const [count, setCount] = useState(0);
  const [cheer, setCheer] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [opts, setOpts] = useState(false);
  const goBack = useRef(false); // a step back into the line before: start at its last word

  const load = useCallback((line: number) => getTaitch({ refText: ref, n: line, he: strip(show(he[line - 1] ?? '')), en: strip(en[line - 1] ?? ''), by: 'word', quick: true }), [ref, he, en, show]);
  const lineMode = p.mode === 'line';
  useEffect(() => {
    if (lineMode) return;
    let gone = false; setPieces(null); setBad(false);
    load(n).then((x) => { if (gone) return; setPieces(x); setK(goBack.current ? x.length - 1 : 0); goBack.current = false; setShown(p.reveal === 'with'); }).catch(() => { if (!gone) setBad(true); });
    if (n < total) void load(n + 1).catch(() => {}); // the next line, ready before he gets there
    return () => { gone = true; };
  }, [n, load, lineMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── The falling line ──
  const heWords = lineMode ? strip(show(he[n - 1] ?? '')).split(/\s+/).filter(Boolean) : [];
  const enMarked = (() => { if (!lineMode) return ''; const f = fix?.[String(n)]; return f ? fixedEn(f).enB : (enB?.[n - 1] ?? en[n - 1] ?? ''); })();
  const enToks = (() => {
    const out: { w: string; b: boolean }[] = []; let on = false, cur = '';
    const push = () => { if (cur.trim()) out.push({ w: cur.trim(), b: on }); cur = ''; };
    for (const ch of enMarked.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ')) {
      if (ch === '\u0002' || ch === '\u0003') { push(); on = ch === '\u0002'; continue; }
      if (/\s/.test(ch)) push(); else cur += ch;
    }
    push();
    return out;
  })();
  const stepHe = SPEEDS[p.speed] * 0.11, stepEn = stepHe * 0.4;
  const heTotal = heWords.length * stepHe + 0.55, enStart = heTotal + 0.35, enEnd = enStart + enToks.length * stepEn + 0.5;
  const [skip, setSkip] = useState(false);
  const t0 = useRef(Date.now());
  useEffect(() => { setSkip(false); t0.current = Date.now(); }, [n, lineMode]);
  const lineNext = () => {
    if (!skip && Date.now() - t0.current < enEnd * 1000) { setSkip(true); return; } // still falling: show it all now
    const c = count + heWords.length; setCount(c);
    if (count === 0) markLearned();
    if (n < total) { if (n % 5 === 0) pop(`${CHEERS[(n / 5 - 1) % CHEERS.length]} ${n} lines${streak() > 1 ? ` · 🔥 ${streak()}` : ''}`); setN(n + 1); return; }
    setAuto(false); setDone(true);
  };
  const lineBack = () => { if (n > 1) setN(n - 1); };
  // Playing by itself: the line falls, its English comes, a moment to read it, the next line.
  useEffect(() => {
    if (!lineMode || !auto || done) return;
    const read = Math.max(1.2, enToks.length * SPEEDS[p.speed] * 0.07);
    const t = window.setTimeout(() => { setSkip(true); lineNextRef.current(); }, (skip ? read : enEnd + read) * 1000);
    return () => window.clearTimeout(t);
  }, [lineMode, auto, done, n, skip, p.speed]); // eslint-disable-line react-hooks/exhaustive-deps
  const lineNextRef = useRef(lineNext); lineNextRef.current = () => { setSkip(true); t0.current = 0; lineNext(); };

  const pop = (t: string) => { setCheer(t); window.setTimeout(() => setCheer((c) => (c === t ? null : c)), 1400); };
  const next = useCallback(() => {
    if (!pieces) return;
    if (!shown && p.reveal !== 'with') { setShown(true); return; }
    const c = count + 1; setCount(c);
    if (c === 1) markLearned();
    if (c % 20 === 0) pop(`${CHEERS[(c / 20 - 1) % CHEERS.length]} ${c} words${streak() > 1 ? ` · 🔥 ${streak()}` : ''}`);
    if (k + 1 < pieces.length) { setK(k + 1); setShown(p.reveal === 'with'); return; }
    if (n < total) { pop(`✓ Line ${n}`); setN(n + 1); return; }
    setAuto(false); setDone(true);
  }, [pieces, shown, p.reveal, count, k, n, total]);
  const back = () => {
    if (k > 0) { setK(k - 1); setShown(true); return; }
    if (n > 1) { goBack.current = true; setN(n - 1); }
  };

  // "After a beat": the meaning comes by itself a moment after the word.
  useEffect(() => {
    if (lineMode || p.reveal !== 'beat' || shown || auto || !pieces) return;
    const t = window.setTimeout(() => setShown(true), 1100);
    return () => window.clearTimeout(t);
  }, [p.reveal, shown, auto, pieces, k]);

  // Playing by itself: the word, then (unless shown with it) its meaning a little later, then the next word.
  useEffect(() => {
    if (!auto || !pieces || done || lineMode) return;
    const s = SPEEDS[p.speed] * 1000;
    const t = window.setTimeout(() => next(), shown || p.reveal === 'with' ? s * 0.55 : s * 0.45);
    return () => window.clearTimeout(t);
  }, [auto, pieces, k, shown, p.speed, p.reveal, done, next]);

  // Keys on a computer: → or space for next, ← back, Esc to leave.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowLeft' || e.key === 'Enter') { e.preventDefault(); if (lineMode) lineNext(); else next(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); if (lineMode) lineBack(); else back(); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  // A swipe: toward the left (the way Hebrew reads on) for the next word, toward the right for back.
  const sw = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const leave = () => { onLine?.(n); onClose(); };
  const cur = pieces?.[k];
  // Dec 19: "Build the phrase": the words of a phrase gather one by one, each staying with its meaning under it, until
  // the phrase ends (a comma, colon or period, or five words); then the screen clears for the next phrase.
  const build = p.mode === 'build';
  const groupStart = (() => {
    if (!pieces || !build) return k;
    let s0 = 0;
    for (let i = 0; i < k; i++) if (/[,.:;׃?!]$/.test(pieces[i].he.trim()) || i - s0 + 1 >= 5) s0 = i + 1;
    return s0;
  })();
  const pct = total ? ((n - 1 + (pieces?.length ? (k + 1) / pieces.length : 0)) / total) * 100 : 0;

  return createPortal(
    <div className="wf" role="dialog" aria-label="One word at a time"
      onPointerDown={(e) => { sw.current = { x: e.clientX, y: e.clientY }; }}
      onPointerUp={(e) => {
        const s = sw.current; sw.current = null; if (!s) return;
        const dx = e.clientX - s.x, dy = e.clientY - s.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) { swiped.current = true; window.setTimeout(() => { swiped.current = false; }, 0); setAuto(false); if (dx < 0) { if (lineMode) lineNext(); else next(); } else if (lineMode) lineBack(); else back(); }
      }}>
      <div className="wf-top">
        <button className="wf-x" onClick={leave} aria-label="Close">×</button>
        <div className="wf-where">{ref} · line {n} of {total}</div>
        <button className={`wf-gear${opts ? ' on' : ''}`} onClick={() => setOpts((v) => !v)} aria-label="Choices">⚙︎</button>
      </div>
      <div className="wf-bar"><span style={{ width: `${pct}%` }} /></div>
      {opts && (
        <div className="wf-opts" onPointerDown={(e) => e.stopPropagation()}>
          <label>On the screen</label>
          <span className="tt-seg">{([['one', 'One word'], ['build', 'Build the phrase'], ['line', 'The whole line falls in']] as const).map(([v, t]) => <button key={v} className={(p.mode ?? 'one') === v ? 'on' : ''} onClick={() => set({ mode: v })}>{t}</button>)}</span>
          {!lineMode && <><label>The meaning</label>
          <span className="tt-seg">{([['tap', 'On a tap'], ['beat', 'After a beat'], ['with', 'With the word']] as const).map(([v, t]) => <button key={v} className={p.reveal === v ? 'on' : ''} onClick={() => { set({ reveal: v }); setShown(v === 'with'); }}>{t}</button>)}</span></>}
          <label>Speed, playing by itself</label>
          <input type="range" min={0} max={SPEEDS.length - 1} step={1} value={p.speed} onChange={(e) => set({ speed: Number(e.target.value) })} aria-label="Speed" />
          <button className="tt-done" onClick={() => setOpts(false)}>Done</button>
        </div>
      )}
      {/* The line, small along the top: the word he's on lit, the ones read a little darker; tap one to go to it. */}
      {pieces && !lineMode && (
        <div className="wf-line" dir="rtl">
          {pieces.map((x, i) => <button key={i} className={i === k ? 'on' : i < k ? 'read' : ''} onClick={() => { setAuto(false); setK(i); setShown(p.reveal === 'with'); }}>{x.he}</button>)}
        </div>
      )}
      <div className="wf-stage" onClick={() => { if (swiped.current) return; if (lineMode) { setAuto(false); lineNext(); return; } if (p.reveal === 'beat' && !shown) { setShown(true); return; } next(); }}>
        {bad ? <div className="wf-msg">Couldn’t get this line’s words just now. <button className="linklike" onClick={() => setN(n)}>Try again</button></div>
          : done ? (
            <div className="wf-done">
              <div className="wf-done-big">✓</div>
              <b>{ref} — done!</b>
              <p className="muted">{count} words, one at a time.{streak() > 1 ? ` 🔥 ${streak()} days in a row.` : ''}</p>
              <button className="wf-btn" onClick={(e) => { e.stopPropagation(); leave(); }}>Back to the text</button>
            </div>
          )
          : lineMode ? (
            <div key={`lf-${n}`} className={`wf-lf${skip ? ' skip' : ''}`}>
              <div className={`wf-lf-he${heWords.length > 26 ? ' n-xl' : heWords.length > 18 ? ' n-long' : heWords.length > 10 ? ' n-mid' : ''}`} dir="rtl">{heWords.map((w, i) => <span key={i} className="wf-fall" style={{ animationDelay: `${skip ? 0 : i * stepHe}s` }}>{w}</span>)}</div>
              {enToks.length > 0 && <div className={`wf-lf-en${enToks.length > 40 ? ' n-long' : ''}`} dir="ltr">{enToks.map((t, i) => <span key={i} className={`wf-rise${t.b ? ' b' : ''}`} style={{ animationDelay: `${skip ? 0 : enStart + i * stepEn}s` }}>{t.w}</span>)}</div>}
            </div>
          )
          : !cur ? <span className="wait-dots"><span /><span /><span /></span>
          : (
            <>
              {build ? (
                <div className="wf-build" dir="rtl">
                  {pieces!.slice(groupStart, k + 1).map((x, i) => {
                    const last = groupStart + i === k;
                    return (
                      <span key={`${n}-${groupStart + i}`} className={`wf-cell${last ? ' new' : ''}`}>
                        <span className="wf-cell-he">{x.he}</span>
                        <span className={`wf-cell-tr${!last || shown ? ' on' : ''}`} dir="ltr">{!last || shown ? x.tr : (p.reveal === 'beat' ? '…' : '?')}</span>
                      </span>
                    );
                  })}
                </div>
              ) : <>
                <div key={`${n}-${k}`} className="wf-word" dir="rtl">{cur.he}</div>
                <div className={`wf-tr${shown ? ' on' : ''}`}>{shown ? cur.tr : (p.reveal === 'beat' ? '…' : 'tap for the meaning')}</div>
              </>}
            </>
          )}
        {cheer && <div className="wf-cheer">{cheer}</div>}
      </div>
      {!done && (
        <div className="wf-foot" onPointerDown={(e) => e.stopPropagation()}>
          {/* Dec 19: ‹ on the left goes on (the way Hebrew reads), › on the right goes back */}
          <button className="wf-nav" onClick={() => { setAuto(false); if (lineMode) lineNext(); else next(); }} aria-label="Next">‹</button>
          <button className={`wf-play${auto ? ' on' : ''}`} onClick={() => setAuto((v) => !v)}>{auto ? '❚❚ Pause' : '▶ Play'}</button>
          <button className="wf-nav" onClick={() => { setAuto(false); if (lineMode) lineBack(); else back(); }} aria-label="Back">›</button>
        </div>
      )}
      <div className="wf-count" aria-live="polite">{lineMode ? `Line ${n} of ${total}` : count > 0 ? `${count} word${count === 1 ? '' : 's'}` : 'Tap to begin'}</div>
    </div>,
    document.body,
  );
}
