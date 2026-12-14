'use client';
// Dec 13: the Bartenura in its place: each comment set right after the words it explains (its dibur hamaschil) in the
// Mishnah itself, instead of below it. Always shown, or a small button there to open it; as a bubble that goes away,
// or in the text with an × (Settings → Learning, or Aa). The English is the library's; where it has none, a tap
// translates it (kept for good).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { stripNikud } from '@/lib/hebrew';

export type InPlaceMode = 'shown' | 'button';
export type InPlaceAs = 'bubble' | 'inline';
export type Piece = { he: string; en?: string };

// Compared without nikud and without the vav and yud that some write and some don't (לאכול / לֶאֱכֹל).
const norm = (w: string) => { const x = stripNikud(w).replace(/[^א-ת]/g, ''); return x.length > 2 ? x[0] + x.slice(1).replace(/[וי]/g, '') : x; };

/** The word after which each comment goes (its dibur hamaschil's last word in the line); -1 = the end of the line. */
export function anchorsOf(line: string, pieces: Piece[]): number[] {
  const words = line.split(/\s+/).filter(Boolean).map(norm);
  let from = 0;
  return pieces.map((c) => {
    const t = c.he.trim();
    // The dibur hamaschil: the words before the first period or colon (at most 8), else the first three words.
    const m = t.match(/^([^.:]{2,80}?)[.:]/);
    const dh = (m && m[1].split(/\s+/).length <= 8 ? m[1] : t.split(/\s+/).slice(0, 3).join(' ')).split(/[\s־]+/).map(norm).filter(Boolean);
    for (const len of [Math.min(dh.length, 6), 3, 2, 1]) {
      if (len < 1 || len > dh.length) continue;
      const want = dh.slice(0, len);
      for (const start of [from, 0]) {
        for (let k = start; k + len <= words.length; k++) {
          if (want.every((x, j) => words[k + j] === x || (x.length > 2 && words[k + j].endsWith(x)))) {
            // the end of the whole dibur hamaschil when it runs on in the text
            let end = k + len - 1;
            while (end + 1 < words.length && end - k + 1 < dh.length && words[end + 1] === dh[end - k + 1]) end++;
            from = k;
            return end;
          }
        }
      }
    }
    return -1;
  });
}

const tr = new Map<string, Promise<string>>();
function useTranslated(he: string, want: boolean) {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => {
    if (!want) return;
    let gone = false;
    if (!tr.has(he)) { const p = fetch('/api/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: he }) }).then((r) => r.json()).then((d) => String(d.translation ?? '')); tr.set(he, p); p.catch(() => tr.delete(he)); }
    tr.get(he)!.then((x) => { if (!gone) setT(x); }).catch(() => {});
    return () => { gone = true; };
  }, [he, want]);
  return t;
}

function Body({ c, name }: { c: Piece; name: string }) {
  const [ask, setAsk] = useState(false);
  const t = useTranslated(c.he, ask && !c.en);
  return (
    <>
      {(() => { const m = c.he.match(/^([^.:]{2,80}?[.:])(\s[\s\S]*)$/); return m && m[1].split(/\s+/).length <= 9
        ? <span className="cip-he rashi" dir="rtl"><b>{m[1]}</b>{m[2]}</span> // the dibur hamaschil in bold
        : <span className="cip-he rashi" dir="rtl">{c.he}</span>; })()}
      {c.en ? <span className="cip-en" dir="ltr">{c.en}</span>
        : ask ? <span className="cip-en" dir="ltr">{t ?? <span className="wait-dots"><span /><span /><span /></span>}</span>
        : <button className="cip-tr" onClick={(e) => { e.stopPropagation(); setAsk(true); }}>Translate the {name === 'ברטנורא' ? 'Bartenura' : name}</button>}
    </>
  );
}

/** One spot: the comments that go after one word. */
export function InPlace({ pieces, mode, as, name = 'ברטנורא' }: { pieces: Piece[]; mode: InPlaceMode; as: InPlaceAs; name?: string }) {
  const [open, setOpen] = useState(mode === 'shown');
  const mark = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number; up: boolean } | null>(null);
  useEffect(() => { setOpen(mode === 'shown'); }, [mode]);
  // A bubble opened from its button floats by it and goes away on a tap elsewhere or a scroll.
  const floating = open && as === 'bubble' && mode === 'button';
  useEffect(() => {
    if (!floating) return;
    const r = mark.current?.getBoundingClientRect();
    if (r) setAt({ x: r.left + r.width / 2, y: r.bottom, up: r.bottom > window.innerHeight * 0.6 });
    // Dec 13: a touch on the bubble itself (or scrolling inside it, to read a long Bartenura) keeps it open; only a
    // tap elsewhere, or the page itself moving well away, puts it away.
    const inside = (e: Event) => { const t = e.target as Node | null; return !!t && (!!pop.current?.contains(t) || !!mark.current?.contains(t)); };
    const close = (e: Event) => { if (!inside(e)) setOpen(false); };
    const start = new Map<EventTarget, number>();
    const posOf = (t: EventTarget | null) => (t instanceof HTMLElement ? t.scrollTop : window.scrollY);
    const onScroll = (e: Event) => {
      if (inside(e) || !e.target) return;
      if (!start.has(e.target)) { start.set(e.target, posOf(e.target)); return; }
      if (Math.abs(posOf(e.target) - start.get(e.target)!) > 140) setOpen(false);
    };
    const t = window.setTimeout(() => { window.addEventListener('pointerdown', close, true); window.addEventListener('scroll', onScroll, true); }, 0);
    return () => { window.clearTimeout(t); window.removeEventListener('pointerdown', close, true); window.removeEventListener('scroll', onScroll, true); };
  }, [floating]);
  const markBtn = (
    <button ref={mark} className={`cip-mark${open ? ' on' : ''}`} onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }} aria-label={`${name}: open`} aria-expanded={open}>{name === 'ברטנורא' ? 'ברט׳' : name}</button>
  );
  if (!open) return <>{' '}{markBtn}{' '}</>;
  if (floating) {
    return <>{' '}{markBtn}{' '}{at && createPortal(
      <div ref={pop} className={`cip-pop${at.up ? ' up' : ''}`} style={{ left: Math.max(12, Math.min(window.innerWidth - 12 - Math.min(340, window.innerWidth - 24), at.x - Math.min(340, window.innerWidth - 24) / 2)), top: at.up ? undefined : at.y + 8, bottom: at.up ? window.innerHeight - at.y + 34 : undefined }} role="dialog" aria-label={name}>
        <div className="cip-head"><b>{name}</b><button className="cip-x" onClick={() => setOpen(false)} aria-label="Close">×</button></div>
        {pieces.map((c, k) => <div key={k} className="cip-one"><Body c={c} name={name} /></div>)}
      </div>, document.body)}</>;
  }
  // In the text (or, always shown, a bubble set in the text): a box right here; × (or a tap on the bubble) puts it away.
  return (
    <span className={`cip-box${as === 'bubble' ? ' bubble' : ''}`} onClick={(e) => { e.stopPropagation(); if (as === 'bubble') setOpen(false); }}>
      <span className="cip-head"><b>{name}</b>{as === 'inline' && <button className="cip-x" onClick={(e) => { e.stopPropagation(); setOpen(false); }} aria-label="Close">×</button>}</span>
      {pieces.map((c, k) => <span key={k} className="cip-one"><Body c={c} name={name} /></span>)}
    </span>
  );
}

/** The line's Hebrew with the comments set in their places. `show` draws a stretch of Hebrew as the page does;
 *  `offset` is where this stretch starts in the line (for phrase by phrase, each phrase is a stretch). */
export function withInPlace(text: string, show: (s: string) => ReactNode, offset: number, anchors: number[], pieces: Piece[], mode: InPlaceMode, as: InPlaceAs, last: boolean): ReactNode {
  const words = text.split(/(\s+)/);
  const n = words.filter((w) => w.trim()).length;
  const at = new Map<number, Piece[]>();
  anchors.forEach((a, k) => {
    const w = a < 0 ? (last ? offset + n - 1 : -9) : a;
    if (w >= offset && w < offset + n) at.set(w - offset, [...(at.get(w - offset) ?? []), pieces[k]]);
  });
  if (!at.size) return show(text);
  const out: ReactNode[] = [];
  let buf = '', wi = -1;
  for (const w of words) {
    buf += w;
    if (w.trim()) { wi++; if (at.has(wi)) { out.push(<span key={`t${wi}`}>{show(buf)}</span>); out.push(<InPlace key={`c${wi}`} pieces={at.get(wi)!} mode={mode} as={as} />); buf = ''; } }
  }
  if (buf) out.push(<span key="end">{show(buf)}</span>);
  return <>{out}</>;
}
