'use client';
// The Hebrew word by word (or phrase by phrase), each piece with its translation right under it, read right to left:
// the taitch, made once by the AI (Haiku by default) and kept for everyone. Used in Shnayim Mikra (Nov 29) and, since
// Dec 19, in the reader for any sefer (Aa → Translation under the Hebrew). The AI translates the Hebrew itself, so a
// library English with added words (Steinsaltz) doesn't matter; it is given only as a hint.
import { useEffect, useRef, useState, type ReactNode } from 'react';

// Nov 29: Read & translate inside Shnayim Mikra: under each pasuk, word by word or phrase by phrase, each piece with its
// meaning (the same taitch as Read & translate, made once and kept), fetched only as the pasuk comes into view.
const trGot = new Map<string, Promise<{ he: string; tr: string }[]>>();
/** Dec 19: the taitch of one line (word by word or phrase by phrase), made once and kept; shared by every screen. */
export function getTaitch(a: { refText: string; n: number; he: string; en: string; by: 'word' | 'phrase'; lang?: string; quick?: boolean; mid?: boolean }) {
  const lang = a.lang ?? 'en';
  const key = `${a.mid ? 'm' : a.quick ? 'q' : ''}${a.by}|${lang}|${a.refText}:${a.n}`;
  if (!trGot.has(key)) {
    const pr = fetch('/api/taitch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: a.refText, n: a.n, he: a.he, en: a.en, unit: a.by, lang, quick: !!a.quick, mid: !!a.mid }) })
      .then((r) => r.json()).then((d) => { if (!d.pieces?.length) throw new Error('none'); return d.pieces as { he: string; tr: string }[]; });
    trGot.set(key, pr); pr.catch(() => trGot.delete(key));
  }
  return trGot.get(key)!;
}
export default function TrInline({ refText, n, he, en, by, lang, quick, mid, size, lead, cls, heCls, trCls, plain }: { refText: string; n: number; he: string; en: string; by: 'word' | 'phrase'; lang: string; quick: boolean; mid?: boolean; size?: number; lead?: ReactNode; cls?: string; heCls?: string; trCls?: string; plain?: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [pieces, setPieces] = useState<{ he: string; tr: string }[] | null>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    const e = el.current; if (!e || seen) return;
    const io = new IntersectionObserver((xs) => { if (xs.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '600px 0px' });
    io.observe(e); return () => io.disconnect();
  }, [seen]);
  useEffect(() => {
    if (!seen) return;
    let gone = false; setPieces(null); setBad(false);
    const key = `${mid ? 'm' : quick ? 'q' : ''}${by}|${lang}|${refText}:${n}`;
    if (!trGot.has(key)) {
      const pr = fetch('/api/taitch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: refText, n, he, en, unit: by, lang, quick, mid: !!mid }) })
        .then((r) => r.json()).then((d) => { if (!d.pieces?.length) throw new Error('none'); return d.pieces; });
      trGot.set(key, pr); pr.catch(() => trGot.delete(key));
    }
    trGot.get(key)!.then((x) => { if (!gone) setPieces(x); }).catch(() => { if (!gone) setBad(true); });
    return () => { gone = true; };
  }, [seen, by, lang, quick, mid, refText, n]); // eslint-disable-line react-hooks/exhaustive-deps
  // Dec 21: in the reader the line itself always shows: until its words come, and when they can't (no internet, the AI is
  // down), the line and its English as usual. (It was three dots, then a dash, and the Gemara was gone.)
  if (plain && !pieces) return <div ref={el}>{plain}</div>;
  return (
    <div ref={el} className={`sm-tr${by === 'phrase' ? ' sm-ph' : ''}${cls ? ` ${cls}` : ''}`} dir="rtl" style={size ? { ['--tr-size' as string]: `${size}px` } : undefined}>
      {lead}{bad ? <span className="muted">—</span> : !pieces ? <span className="wait-dots"><span /><span /><span /></span>
        : pieces.map((x, i) => <span key={i} className="sm-tr-cell"><span className={`sm-tr-he${heCls ? ` ${heCls}` : ''}`}>{x.he}</span><span className={`sm-tr-tr${trCls ? ` ${trCls}` : ''}`} dir="auto">{x.tr}</span></span>)}
    </div>
  );
}

